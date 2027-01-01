"""Read-only SolarEdge past-day inverter reports for two local accounts."""
import csv
import io
import json
import logging
import queue
import re
import threading
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import urlparse
from zoneinfo import ZoneInfo

from flask import Blueprint, Response, jsonify, request
from solar_credentials import PATHS as CREDENTIAL_PATHS
from solar_credentials import load as load_credentials

ACCOUNTS = {
    'solar1': dict(label='Solar 1', site_id='1458577', table='solar_reports',
        profile='.solaredge-auto-session-v3', credential='solar1'),
    'solar2': dict(label='Solar 2', site_id='4874857', table='solar2_reports',
        profile='.solaredge-auto-session-solar2-v2', credential='solar2'),
}
INVERTER = re.compile(r'^(Inverter\s+\d+)\s*\(([A-Za-z0-9-]+)\)$')
LOGGER = logging.getLogger(__name__)
SOLAR_TIMEZONE = ZoneInfo('Asia/Kolkata')


def portal(site_id):
    return f'https://monitoring.solaredge.com/one#/commercial/digital-twin?siteId={site_id}'


def energy_kwh(text):
    match = re.search(r'\bTotal\s*:?\s*([\d,]+(?:\.\d+)?)\s*(kWh|MWh|Wh)\b', text, re.I)
    if not match:
        raise ValueError('The inverter energy total is not available. No readings were saved.')
    amount = float(match[1].replace(',', ''))
    return amount * {'wh': 0.001, 'kwh': 1, 'mwh': 1000}[match[2].lower()]


def selected_day(values, expected):
    for value in values:
        dates = re.findall(r'\b(\d{2}/\d{2}/\d{4})\b', value)
        if len(dates) == 2 and all(datetime.strptime(d, '%m/%d/%Y').date() == expected for d in dates):
            return True
    return False


def yesterday():
    return solar_today() - timedelta(days=1)


def solar_today():
    """Return today's date at the SolarEdge site's local timezone."""
    return datetime.now(SOLAR_TIMEZONE).date()


def parse_energy(payload, day, name, serial):
    import math
    total = payload.get('totalEnergy') if isinstance(payload, dict) else None
    bars = payload.get('energyBars') if isinstance(payload, dict) else None
    if isinstance(total, bool) or not isinstance(total, (int, float)) or not math.isfinite(total) or total < 0:
        raise ValueError(f'{name} has no valid energy reading for this date. No readings were saved.')
    if not isinstance(bars, list) or not bars:
        raise ValueError(f'{name} has no dated energy samples. No readings were saved.')
    for bar in bars:
        if not isinstance(bar, dict) or not str(bar.get('measurementTime', '')).startswith(day.isoformat()+'T'):
            raise ValueError(f'{name} returned a different reporting date. No readings were saved.')
        value = bar.get('energy')
        if value is not None and (isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value) or value < 0):
            raise ValueError(f'{name} returned invalid energy samples. No readings were saved.')
    return dict(name=name, serial=serial, energy_kwh=total/1000,
        hourly=[dict(time=bar['measurementTime'], energy_kwh=None if bar.get('energy') is None else bar['energy']/1000) for bar in bars])


class SolarLoginRequired(ValueError):
    pass


class SolarBrowser:
    def __init__(self, account, save_report, has_report):
        self.account = account
        self.save_report = save_report
        self.has_report = has_report
        self.jobs = queue.Queue()
        self.lock = threading.Lock()
        self.thread = None
        self.page = None
        self.state = dict(state='ready', message=f'{account["label"]} past-day sync is ready.', completed=0, total=0)

    def status(self):
        with self.lock:
            return dict(self.state)

    def update(self, **values):
        with self.lock:
            self.state.update(values)

    def start(self):
        if self.thread is None or not self.thread.is_alive():
            self.thread = threading.Thread(target=self.run, daemon=True)
            self.thread.start()

    def submit(self, day, force=False):
        with self.lock:
            if self.state['state'] == 'syncing':
                return False
            self.state.update(state='syncing', message=f'{self.account["label"]}: checking {day.isoformat()}...',
                completed=0, total=0, active_date=day.isoformat())
            self.start()
            self.jobs.put((day, force))
            return True

    def run(self):
        context = None
        try:
            from playwright.sync_api import sync_playwright
            with sync_playwright() as playwright:
                while True:
                    try:
                        day, force = self.jobs.get(timeout=900)
                    except queue.Empty:
                        day, force = yesterday(), False
                        # The timer only checks the local DB. SolarEdge is contacted
                        # after day-end only when the completed report is missing.
                        if not CREDENTIAL_PATHS[self.account['credential']].exists() or self.has_report(day.isoformat()):
                            continue
                        self.update(state='syncing', message=f'{self.account["label"]}: storing completed day {day.isoformat()}...',
                            completed=0, total=0, active_date=day.isoformat())
                    try:
                        if day >= solar_today():
                            raise ValueError('Solar reports are stored only after the day is complete. Select a past date.')
                        if not force and self.has_report(day.isoformat()):
                            self.update(state='ready', message=f'{self.account["label"]}: saved report already exists for {day.isoformat()}.',
                                completed=0, total=0, active_date=None)
                            continue
                        if context is None or not context.pages:
                            profile = Path(__file__).parent / self.account['profile']
                            context = playwright.chromium.launch_persistent_context(
                                str(profile), headless=True, viewport={'width': 1440, 'height': 950})
                            self.page = context.pages[0] if context.pages else context.new_page()
                        self.ensure_login()
                        try:
                            rows = self.read_day(day)
                        except SolarLoginRequired:
                            self.ensure_login(force=True)
                            rows = self.read_day(day)
                        self.save_report(self.account, day.isoformat(), rows)
                        self.update(state='ready', message=f'{self.account["label"]}: saved {len(rows)} inverter readings for {day.isoformat()}.',
                            completed=len(rows), total=len(rows), last_saved=day.isoformat(),
                            active_date=None, revision=datetime.now(timezone.utc).isoformat())
                    except Exception as error:
                        # Login and page-layout failures are reported as ValueError
                        # for the UI, but they can still leave a stale authenticated
                        # page behind. Always discard the context after a failed
                        # portal operation so the next retry starts cleanly.
                        if context is not None:
                            LOGGER.exception('%s past-day sync failed', self.account['label'])
                            try:
                                context.close()
                            except Exception:
                                LOGGER.debug('Unable to close failed SolarEdge context', exc_info=True)
                            context = None
                            self.page = None
                        message = str(error) if isinstance(error, ValueError) else (
                            f'{self.account["label"]}: automatic past-day sync failed '
                            f'({type(error).__name__}: {error}). Saved readings are retained.'
                        )
                        self.update(state='error', message=message, active_date=None)
        except Exception:
            self.update(state='error', message='Cannot open the SolarEdge browser. Install Playwright and run: python -m playwright install chromium', active_date=None)

    def ensure_login(self, force=False):
        page = self.page
        site_portal = portal(self.account['site_id'])
        if not force:
            page.goto(site_portal, wait_until='domcontentloaded', timeout=45000)
            try:
                page.get_by_text(INVERTER).first.wait_for(timeout=60000)
                return
            except Exception:
                pass
        self.update(message=f'{self.account["label"]}: signing in to SolarEdge...')
        page.goto('https://monitoring.solaredge.com/', wait_until='domcontentloaded', timeout=45000)
        try:
            page.wait_for_timeout(3000)
            if page.get_by_role('button', name='Log in', exact=True).count():
                page.get_by_role('button', name='Log in', exact=True).click()
                try:
                    page.wait_for_url('https://login.solaredge.com/**', timeout=30000)
                except Exception:
                    pass
                page.wait_for_timeout(3000)
            if not page.locator('input[name=username]').count():
                remembered = page.locator('button').filter(has_text=re.compile(r'^Sign in as ', re.I)).first
                if remembered.count():
                    remembered.click()
                    page.wait_for_timeout(10000)
                    page.goto(site_portal, wait_until='domcontentloaded', timeout=45000)
                    page.get_by_text(INVERTER).first.wait_for(timeout=60000)
                    return
            page.locator('input[name=username]').wait_for(timeout=20000)
            page.locator('input[name=password]').wait_for(timeout=20000)
            try:
                credentials = load_credentials(self.account['credential'])
            except RuntimeError as error:
                raise ValueError(
                    f'{self.account["label"]}: saved SolarEdge credentials cannot be '
                    f'unlocked for this Windows user. Re-save the credentials for the '
                    f'current Windows account. Saved readings are retained.'
                ) from error
            try:
                page.locator('input[name=username]').fill(credentials['username'])
                page.locator('input[name=password]').fill(credentials['password'])
            finally:
                credentials.clear()
            page.locator('input[name=password]').locator('xpath=ancestor::form').get_by_role('button', name='Sign in', exact=True).click()
            try:
                page.wait_for_url('https://monitoring.solaredge.com/**', timeout=60000)
            except Exception:
                pass
            page.goto(site_portal, wait_until='domcontentloaded', timeout=45000)
            page.get_by_text(INVERTER).first.wait_for(timeout=60000)
        except Exception:
            raise ValueError(f'{self.account["label"]}: SolarEdge sign-in or inverter list could not load. Saved readings are retained.')

    def read_day(self, day):
        page = self.page
        site_id = self.account['site_id']
        if urlparse(page.url).hostname != 'monitoring.solaredge.com' or f'siteId={site_id}' not in page.url:
            page.goto(portal(site_id), wait_until='domcontentloaded', timeout=45000)
        try:
            page.get_by_text(INVERTER).first.wait_for(timeout=60000)
        except Exception:
            raise SolarLoginRequired(f'{self.account["label"]}: inverter list did not load.')
        items = {}
        first = page.get_by_text(INVERTER).first
        first.evaluate("""node=>{let p=node.parentElement;while(p){if(p.scrollHeight>p.clientHeight+20 && ['auto','scroll'].includes(getComputedStyle(p).overflowY)){p.dataset.guruSolarTree='true';break;}p=p.parentElement;}}""")
        tree = page.locator('[data-guru-solar-tree=true]').first
        if tree.count():
            tree.evaluate('(e)=>e.scrollTop=0')
        for _ in range(100):
            page.wait_for_timeout(100)
            for label in page.get_by_text(INVERTER).all_text_contents():
                match = INVERTER.fullmatch(label.strip())
                if match:
                    items[match[2]] = match[1]
            if not tree.count():
                break
            at_end = tree.evaluate('(e)=>{const end=e.scrollTop+e.clientHeight>=e.scrollHeight-2;e.scrollTop+=Math.max(e.clientHeight-40,100);return end;}')
            if at_end:
                break
        if not items:
            raise ValueError(f'{self.account["label"]}: no inverters found for this site.')
        self.update(total=len(items))
        result = []
        for serial, name in items.items():
            response = page.evaluate("""async ({site,serial,day})=>{
                const query=new URLSearchParams({'chart-time-unit':'hours','start-date':day,'end-date':day,'inverter-serials':serial});
                const r=await fetch(`/services/layout/energy-graph/site/${site}/inverters?${query}`,{credentials:'include',signal:AbortSignal.timeout(20000)});
                return {status:r.status,data:r.ok?await r.json():null};
            }""", dict(site=site_id, serial=serial, day=day.isoformat()))
            if response['status'] in (401, 403):
                raise SolarLoginRequired(f'{self.account["label"]}: SolarEdge session expired.')
            if response['status'] == 429:
                raise ValueError('SolarEdge is limiting requests. Wait a few minutes before syncing again.')
            if response['status'] != 200:
                raise ValueError(f'SolarEdge could not return {name}. No readings were saved.')
            result.append(parse_energy(response['data'], day, name, serial))
            self.update(completed=len(result), message=f'{self.account["label"]}: reading {name} ({len(result)}/{len(items)})...')
        return result


def create_solar_blueprint(connect, execute):
    bp = Blueprint('solar', __name__)

    def initialize():
        db = connect()
        try:
            for account in ACCOUNTS.values():
                execute(db, f'CREATE TABLE IF NOT EXISTS {account["table"]} (report_day VARCHAR(10) PRIMARY KEY, payload TEXT NOT NULL)')
            execute(db, 'DROP TABLE IF EXISTS solar_live_reports')
            db.commit()
        finally:
            db.close()
        for key, browser in browsers.items():
            if CREDENTIAL_PATHS[ACCOUNTS[key]['credential']].exists():
                browser.start()

    def has_report(account_key, day):
        db = connect()
        try:
            found = execute(db, f'SELECT 1 FROM {ACCOUNTS[account_key]["table"]} WHERE report_day=?', (day,)).fetchone()
            return bool(found)
        finally:
            db.close()

    def save_report(account, day, rows):
        report = dict(date=day, site_id=account['site_id'], label=account['label'], rows=rows,
            synced_at=datetime.now(timezone.utc).isoformat(), source='SolarEdge portal')
        db = connect()
        try:
            execute(db, f'INSERT INTO {account["table"]} (report_day,payload) VALUES (?,?) ON CONFLICT (report_day) DO UPDATE SET payload=excluded.payload',
                (day, json.dumps(report)))
            db.commit()
        finally:
            db.close()

    browsers = {key: SolarBrowser(account, save_report, lambda day, key=key: has_report(key, day))
        for key, account in ACCOUNTS.items()}

    @bp.get('/api/solar/status')
    def status():
        return jsonify({key: browser.status() for key, browser in browsers.items()})

    @bp.post('/api/solar/<account_key>/sync')
    def command(account_key):
        if account_key not in browsers:
            return jsonify(error='Unknown solar account.'), 404
        if not request.is_json:
            return jsonify(error='Send a JSON request from the app.'), 400
        try:
            day = date.fromisoformat((request.get_json(silent=True) or {}).get('date', ''))
        except (ValueError, TypeError):
            return jsonify(error='Select a valid date.'), 400
        if day >= solar_today():
            return jsonify(error='Solar data is stored only after the day is complete. Select a past date.'), 400
        force = bool((request.get_json(silent=True) or {}).get('force'))
        if not force and has_report(account_key, day.isoformat()):
            return jsonify(message='Saved report already exists.'), 200
        if not browsers[account_key].submit(day, force):
            return jsonify(error='A SolarEdge operation is already running.'), 409
        return jsonify(message='SolarEdge past-day sync started.'), 202

    @bp.get('/api/solar/<account_key>/report')
    def report(account_key):
        if account_key not in ACCOUNTS:
            return jsonify(error='Unknown solar account.'), 404
        try:
            day = date.fromisoformat(request.args.get('date', '')).isoformat()
        except ValueError:
            return jsonify(error='Select a valid date.'), 400
        db = connect()
        try:
            found = execute(db, f'SELECT payload FROM {ACCOUNTS[account_key]["table"]} WHERE report_day=?', (day,)).fetchone()
        finally:
            db.close()
        result = json.loads(found[0]) if found else dict(date=day, site_id=ACCOUNTS[account_key]['site_id'],
            label=ACCOUNTS[account_key]['label'], rows=[], synced_at=None)
        if request.args.get('format') == 'csv':
            output = io.StringIO()
            writer = csv.writer(output)
            writer.writerow(['Date', 'Solar', 'Inverter', 'Serial number', 'Energy (kWh)', 'Synced at (UTC)'])
            for row in result['rows']:
                writer.writerow([day, result['label'], row['name'], row['serial'], row['energy_kwh'], result['synced_at']])
            return Response(output.getvalue(), mimetype='text/csv', headers={'Content-Disposition': f'attachment; filename={account_key}-{day}.csv'})
        result['total_kwh'] = sum(r['energy_kwh'] for r in result['rows']) if found else None
        return jsonify(result)

    return bp, initialize
