"""Read-only completed-day wind reports from the Renom customer portal."""
import csv
import io
import json
import logging
import queue
import re
import threading
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

from flask import Blueprint, Response, jsonify, request
from solar_credentials import PATHS as CREDENTIAL_PATHS
from solar_credentials import load as load_credentials
from solar_credentials import store as store_credentials

LOCATIONS = ('DHARAPURAM', 'PANAGUDI', 'PASUVANTHANAI')
ACCOUNT = dict(label='Renom Wind - all locations', site='All locations', table='wind_reports', credential='wind')
PORTAL = 'https://customerportal.renom.in'
REPORT_PATH = '/daily-dgrreport'
TZ = ZoneInfo('Asia/Kolkata')
LOGGER = logging.getLogger(__name__)


def today():
    return datetime.now(TZ).date()


def parse_number(value, field):
    text = re.sub(r'[^0-9.-]', '', str(value or ''))
    try:
        number = float(text)
    except ValueError as error:
        raise ValueError(f'Wind report has an invalid {field}. No readings were saved.') from error
    if number < 0:
        raise ValueError(f'Wind report has an invalid {field}. No readings were saved.')
    return int(number) if number.is_integer() else number


def report_date(value):
    text = str(value or '').strip()
    if not text:
        return set()
    candidates = [text[:10], text.split('T', 1)[0], text.split(' ', 1)[0]]
    parsed = set()
    for candidate in candidates:
        for pattern in ('%Y-%m-%d', '%d/%m/%Y', '%m/%d/%Y', '%d-%m-%Y'):
            try:
                parsed.add(datetime.strptime(candidate, pattern).date())
            except ValueError:
                pass
    return parsed


def response_rows(payload):
    """Extract report rows from the different JSON envelopes used by Renom."""
    if isinstance(payload, list):
        return [row for row in payload if isinstance(row, dict)]
    if not isinstance(payload, dict):
        return []
    preferred = ('data', 'rows', 'result', 'results', 'records', 'items', 'report')
    for key in preferred:
        if key in payload:
            rows = response_rows(payload[key])
            if rows:
                return rows
    if any(key in payload for key in ('dailyDGR', 'daily_generation', 'dailyGeneration', 'dgr', 'generationKwh')):
        return [payload]
    for value in payload.values():
        rows = response_rows(value)
        if rows:
            return rows
    return []


def parse_rows(row_data, expected, selected_site=None):
    rows = []
    for cells in row_data:
        def field(*names, default=None):
            for name in names:
                if name in cells and cells[name] not in (None, ''): return cells[name]
            normalized = {re.sub(r'[^a-z0-9]', '', str(key).lower()): value for key, value in cells.items()}
            for name in names:
                value = normalized.get(re.sub(r'[^a-z0-9]', '', name.lower()))
                if value not in (None, ''): return value
            return default
        raw_date = field('date', 'reportdate', 'reportDate', 'readingdate', 'report_date', 'generationdate', 'dgrdate')
        parsed_dates = report_date(raw_date)
        if parsed_dates and expected not in parsed_dates:
            raise ValueError(f'Renom returned a different reporting date ({raw_date}) for selected date {expected.isoformat()}.')
        if raw_date and not parsed_dates:
            LOGGER.warning('Renom returned an unrecognized date value %r; using the selected report date.', raw_date)
        def clock(value, duration=False):
            if value is None: return None
            text = str(value)
            if 'T' in text:
                if not duration: return text[11:16]
                try:
                    hours = int((datetime.fromisoformat(text.replace('Z', '+00:00')) - datetime.combine(expected, datetime.min.time()).replace(tzinfo=timezone.utc)).total_seconds() // 3600)
                    return f'{hours:02d}:00'
                except ValueError: return text
            return text
        remarks = field('remark', 'remarks')
        if isinstance(remarks, list): remarks = ', '.join(str(value) for value in remarks)
        daily_value = field(
            'dailydgr', 'dailyDgr', 'dailyGeneration', 'daily_generation',
            'dailyGenerationKwh', 'daily_generation_kwh', 'dailyGen',
            'daily_generation_value', 'dailyEnergy', 'daily_energy',
            'dailyKwh', 'daily_kwh', 'generation', 'generationKwh',
            'energy', 'dgr', 'dgrvaldaily',
        )
        if daily_value in (None, ''):
            normalized = {
                re.sub(r'[^a-z0-9]', '', str(key).lower()): value
                for key, value in cells.items()
            }
            for key, value in normalized.items():
                if value not in (None, '') and (
                    ('daily' in key and any(token in key for token in ('dgr', 'generation', 'energy', 'kwh')))
                    or key in ('dgrkwh', 'generationkwh', 'energykwh')
                ):
                    daily_value = value
                    break
        def numeric_or(value, fallback):
            cleaned = re.sub(r'[^0-9.-]', '', str(value or ''))
            if not cleaned:
                return fallback
            try:
                return float(cleaned)
            except ValueError:
                return fallback
        if daily_value in (None, ''):
            LOGGER.warning(
                'Renom returned a row without daily generation; keys=%s; skipping row for %s.',
                ', '.join(str(key) for key in cells.keys()), selected_site or ACCOUNT['site'],
            )
            continue
        daily_generation = parse_number(daily_value, 'daily generation')
        monthly_generation = numeric_or(field('monthlydgr', 'monthlyGeneration', 'monthly_generation', 'monthlyGenerationKwh', 'monthly_generation_kwh', 'monthlyGen', 'dgrvalmonthly', default=daily_generation), daily_generation)
        yearly_generation = numeric_or(field('yearlydgr', 'yearlyGeneration', 'yearly_generation', 'yearlyGenerationKwh', 'yearly_generation_kwh', 'yearlyGen', 'dgrvalyearly', default=daily_generation), daily_generation)
        site = field('site', 'sitename', 'siteName', 'location', 'locationname', default=selected_site or ACCOUNT['site'])
        rows.append(dict(date=expected.isoformat(), customer=field('customer', 'customername', 'customerName', default=''), site=site,
            turbine=field('turbinename', 'turbine', 'turbineName', 'turbine_no', 'turbineno', 'turbineid', 'turbineserial', 'unit', 'unitname', 'wtg', 'wtgno', default=''),
            make=field('make', 'manufacturer', 'manufacturername', 'turbine_make', 'make_name', 'wtgmake', default=''),
            model=field('model', 'modelname', 'model_name', 'turbine_model', 'wtgmodel', default=''),
            daily_generation_kwh=daily_generation,
            monthly_generation_kwh=parse_number(monthly_generation, 'monthly generation'),
            yearly_generation_kwh=parse_number(yearly_generation, 'yearly generation'),
            daily_plf=field('dailyplf', 'dailyPLF', 'daily_plf', 'dailyplfpercent', 'dailyplfpercentage', 'plf', 'plfdaily'), monthly_plf=field('monthlyplf', 'monthlyPLF', 'monthly_plf', 'plfmonthly'), yearly_plf=field('yearlyplf', 'yearlyPLF', 'yearly_plf', 'plfyearly'),
            daily_ma=field('dailyma', 'dailyMA'), monthly_ma=field('monthlyma', 'monthlyMA'), yearly_ma=field('yearlyma', 'yearlyMA'),
            gf=field('gf'), fm=clock(field('fm')), usb=clock(field('usbd', 'usb')), sm=clock(field('sbd', 'sm')),
            grid_ok_hrs=field('gh', 'gridokhrs'), grid_availability=field('ga', 'gridavailability', 'gridavailabilityhrs'), operating_hours=clock(field('ophrs', 'operatinghours', 'operatinghourshrs', 'operatinghrs', 'operationhours'), True),
            mttr=field('mttr'), mtbf=field('mtbf'),
            wind_speed=field('WindSpeed', 'windSpeed', 'wind_speed', 'windspeed'), remarks=remarks))
    if not rows:
        raise ValueError('Wind portal returned no rows for this date. No readings were saved.')
    return rows


class WindBrowser:
    def __init__(self, save_report, has_report):
        self.save_report, self.has_report = save_report, has_report
        self.jobs, self.lock, self.thread, self.page = queue.Queue(), threading.Lock(), None, None
        self.state = dict(state='ready', message='Wind past-day sync is ready.', completed=0, total=0)

    def status(self):
        with self.lock: return dict(self.state)

    def update(self, **values):
        with self.lock: self.state.update(values)

    def start(self):
        if self.thread is None or not self.thread.is_alive():
            self.thread = threading.Thread(target=self.run, daemon=True); self.thread.start()

    def submit(self, day, force=False):
        with self.lock:
            if self.state['state'] == 'syncing': return False
            self.state.update(state='syncing', message=f'Wind: checking {day.isoformat()}...', active_date=day.isoformat())
        self.start(); self.jobs.put((day, force)); return True

    def run(self):
        context = None
        try:
            from playwright.sync_api import sync_playwright
            with sync_playwright() as playwright:
                while True:
                    try: day, force = self.jobs.get(timeout=900)
                    except queue.Empty:
                        day, force = today() - timedelta(days=1), False
                        if not CREDENTIAL_PATHS['wind'].exists() or self.has_report(day.isoformat()): continue
                    try:
                        if day >= today(): raise ValueError('Wind reports are stored only after the day is complete.')
                        if not force and self.has_report(day.isoformat()): continue
                        if context is None or not context.pages:
                            context = playwright.chromium.launch_persistent_context(str(Path(__file__).parent / '.renom-auto-session'), headless=True, viewport={'width': 1440, 'height': 950})
                            self.page = context.pages[0] if context.pages else context.new_page()
                        rows = self.read_day(day)
                        self.save_report(day.isoformat(), rows)
                        self.update(state='ready', message=f'Wind: saved {len(rows)} turbine readings for {day.isoformat()}.', completed=len(rows), total=len(rows), last_saved=day.isoformat(), active_date=None, revision=datetime.now(timezone.utc).isoformat())
                    except Exception as error:
                        LOGGER.exception('Wind sync failed')
                        if context is not None:
                            try: context.close()
                            except Exception: pass
                            context = self.page = None
                        self.update(state='error', message=str(error), active_date=None)
        except Exception:
            self.update(state='error', message='Cannot open the wind browser. Install Playwright and Chromium.', active_date=None)

    def read_day(self, day):
        page = self.page
        page.goto(PORTAL + REPORT_PATH, wait_until='domcontentloaded', timeout=60000)
        if page.locator('input[type="password"]').count():
            try: credentials = load_credentials('wind')
            except Exception as error: raise ValueError('Wind portal credentials are not configured for this Windows user.') from error
            try:
                password = page.locator('input[type="password"]').first
                username = None
                for index in range(page.locator('input').count()):
                    candidate = page.locator('input').nth(index)
                    if candidate.is_visible() and (candidate.get_attribute('type') or '').lower() != 'password':
                        username = candidate
                        break
                if username is None:
                    raise ValueError(f'Renom login page has no visible username field (URL: {page.url}, title: {page.title()}).')
                username.fill(credentials['username']); password.fill(credentials['password'])
                login = page.get_by_role('button', name=re.compile(r'^(sign\s*in|log\s*in|login|submit)$', re.I))
                if login.count():
                    login.first.click()
                else:
                    password.press('Enter')
                page.wait_for_load_state('networkidle', timeout=60000)
            finally: credentials.clear()
        page.goto(PORTAL + REPORT_PATH, wait_until='networkidle', timeout=60000)
        from_date = page.get_by_label(re.compile(r'from\s*date', re.I)).first
        to_date = page.get_by_label(re.compile(r'to\s*date', re.I)).first
        if not from_date.count() or not to_date.count():
            from_date = page.locator('input[name=fromdate], input[formcontrolname*=from i], input[placeholder*=from i]').first
            to_date = page.locator('input[name=todate], input[formcontrolname*=to i], input[placeholder*=to i]').first
        if not from_date.count() or not to_date.count():
            date_inputs = page.locator('input[type="date"]')
            if date_inputs.count() >= 2:
                from_date, to_date = date_inputs.nth(0), date_inputs.nth(1)
        if not from_date.count() or not to_date.count():
            visible_inputs = []
            for index in range(page.locator('input').count()):
                candidate = page.locator('input').nth(index)
                if candidate.is_visible() and (candidate.get_attribute('type') or '').lower() not in ('hidden', 'password', 'search'):
                    visible_inputs.append(candidate)
            if len(visible_inputs) >= 2:
                from_date, to_date = visible_inputs[-2], visible_inputs[-1]
        if not from_date.count() or not to_date.count():
            raise ValueError(f'Renom report page has no date range fields (URL: {page.url}, title: {page.title()}).')
        # Renom parses text date fields as MM/DD/YYYY. For example,
        # November 3, 2026 must be submitted as 11/03/2026.
        date_value = day.strftime('%m/%d/%Y')
        for date_input in (from_date, to_date):
            value = day.isoformat() if (date_input.get_attribute('type') or '').lower() == 'date' else date_value
            date_input.fill(value)
            date_input.dispatch_event('input')
            date_input.dispatch_event('change')
            date_input.press('Tab')
        all_rows = []
        for location in LOCATIONS:
            combobox = page.get_by_role('combobox').first
            if combobox.count() and combobox.is_visible():
                combobox.click()
                option = page.get_by_role('option', name=location, exact=True).last
                if not option.count(): option = page.get_by_text(location, exact=True).last
                if option.count(): option.click()
            else:
                location_select = page.locator('select').first
                if location_select.count() and location_select.is_visible():
                    location_select.select_option(label=location)
            with page.expect_response(
                lambda response: response.request.resource_type in ('xhr', 'fetch')
                and any(token in response.url.lower() for token in ('report', 'dgr')),
                timeout=30000,
            ) as captured:
                report_button = page.get_by_role('button', name=re.compile(r'get\s*report|load\s*data|search|submit', re.I))
                if report_button.count():
                    report_button.first.click()
                else:
                    page.locator('form').first.locator('button, input[type="submit"]').last.click()
            response = captured.value
            if response.status in (401, 403): raise ValueError('Wind portal session expired.')
            try:
                data = response.json()
            except Exception as error:
                raise ValueError(f'Renom report request returned non-JSON data from {response.url}.') from error
            if response.status != 200:
                data = []
            else:
                data = response_rows(data)
            try:
                # The portal's rendered table reflects the selected location/date.
                # Its intercepted API response can contain cached or aggregate rows,
                # so prefer the visible table and use the API only as a fallback.
                visible_rows = self.read_visible_rows(page, location)
                parsed = parse_rows(visible_rows, day, location) if visible_rows else []
                if not parsed:
                    parsed = parse_rows(data, day, location) if data else []
                all_rows.extend(parsed)
            except ValueError as error:
                if not any(message in str(error) for message in ('different reporting date', 'no rows')):
                    raise
                LOGGER.warning('Renom returned no usable rows for %s; skipping that location.', location)
        if not all_rows: raise ValueError('Wind portal returned no readings for any location. No readings were saved.')
        return all_rows

    def read_visible_rows(self, page, location):
        """Fallback for the current Angular page when its API response is empty/wrapped."""
        tables = page.locator('table')
        if not tables.count(): return []
        table = tables.last
        headers = [text.strip() for text in table.locator('thead th').all_inner_texts()]
        output = []
        for row in table.locator('tbody tr').all():
            values = [text.strip() for text in row.locator('td').all_inner_texts()]
            if len(values) != len(headers): continue
            item = {headers[index]: value for index, value in enumerate(values)}
            item['site'] = location
            output.append(item)
        return output


def create_wind_blueprint(connect, execute):
    bp = Blueprint('wind', __name__)
    def initialize():
        db = connect()
        try: execute(db, 'CREATE TABLE IF NOT EXISTS wind_reports (report_day VARCHAR(10) PRIMARY KEY, payload TEXT NOT NULL)'); db.commit()
        finally: db.close()
        if CREDENTIAL_PATHS['wind'].exists(): browser.start()
    def has_report(day):
        db = connect()
        try: return bool(execute(db, 'SELECT 1 FROM wind_reports WHERE report_day=?', (day,)).fetchone())
        finally: db.close()
    def save_report(day, rows):
        payload = dict(date=day, label=ACCOUNT['label'], site=ACCOUNT['site'], rows=rows, synced_at=datetime.now(timezone.utc).isoformat(), source='Renom customer portal')
        db = connect()
        try: execute(db, 'INSERT INTO wind_reports (report_day,payload) VALUES (?,?) ON CONFLICT (report_day) DO UPDATE SET payload=excluded.payload', (day, json.dumps(payload))); db.commit()
        finally: db.close()
    browser = WindBrowser(save_report, has_report)
    @bp.get('/api/wind/status')
    def status(): return jsonify(browser.status())
    @bp.get('/api/wind/credentials')
    def credentials_status():
        configured = CREDENTIAL_PATHS['wind'].exists()
        username = None
        if configured:
            try:
                saved = load_credentials('wind'); username = saved.get('username'); saved.clear()
            except Exception:
                configured = False
        return jsonify(configured=configured, username=username)
    @bp.post('/api/wind/credentials')
    def save_credentials():
        payload = request.get_json(silent=True) or {}
        username, password = str(payload.get('username', '')).strip(), str(payload.get('password', ''))
        if not username or not password:
            return jsonify(error='Enter both the Renom username and password.'), 400
        try:
            store_credentials(username, password, 'wind')
            browser.update(state='ready', message='Wind credentials saved. Ready to sync Renom reports.')
            return jsonify(message='Wind credentials saved securely.', username=username)
        except Exception as error:
            LOGGER.exception('Unable to save wind credentials')
            return jsonify(error=f'Unable to save wind credentials: {error}'), 500
    @bp.post('/api/wind/sync')
    def sync():
        try: day = date.fromisoformat((request.get_json(silent=True) or {}).get('date', ''))
        except (ValueError, TypeError): return jsonify(error='Select a valid date.'), 400
        if day >= today(): return jsonify(error='Wind data is stored only after the day is complete.'), 400
        force = bool((request.get_json(silent=True) or {}).get('force'))
        if not force and has_report(day.isoformat()): return jsonify(message='Saved report already exists.'), 200
        if not browser.submit(day, force): return jsonify(error='A wind operation is already running.'), 409
        return jsonify(message='Wind past-day sync started.'), 202
    @bp.get('/api/wind/report')
    def report():
        try: day = date.fromisoformat(request.args.get('date', '')).isoformat()
        except ValueError: return jsonify(error='Select a valid date.'), 400
        db = connect()
        try: found = execute(db, 'SELECT payload FROM wind_reports WHERE report_day=?', (day,)).fetchone()
        finally: db.close()
        result = json.loads(found[0]) if found else dict(date=day, label=ACCOUNT['label'], site=ACCOUNT['site'], rows=[], synced_at=None)
        if request.args.get('format') == 'csv':
            output = io.StringIO(); writer = csv.writer(output); writer.writerow(['Date','Customer','Turbine','Daily generation (kWh)','Monthly generation (kWh)','Yearly generation (kWh)','Daily PLF','Monthly PLF','Yearly PLF'])
            for r in result['rows']: writer.writerow([r['date'],r['customer'],r['turbine'],r['daily_generation_kwh'],r['monthly_generation_kwh'],r['yearly_generation_kwh'],r['daily_plf'],r['monthly_plf'],r['yearly_plf']])
            return Response(output.getvalue(), mimetype='text/csv', headers={'Content-Disposition': f'attachment; filename=wind-{day}.csv'})
        result['total_daily_generation_kwh'] = sum(r['daily_generation_kwh'] for r in result['rows']) if found else None
        return jsonify(result)
    return bp, initialize
