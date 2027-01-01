"""Read-only completed-day Wind 2 reports from the SCADA portal."""
import csv, io, json, logging, queue, re, threading
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo
from flask import Blueprint, Response, jsonify, request
from solar_credentials import PATHS as CREDENTIAL_PATHS, load as load_credentials

TZ=ZoneInfo('Asia/Kolkata'); LOGGER=logging.getLogger(__name__)
ACCOUNT=dict(label='Wind 2 - Sankaraperi', table='wind2_reports', credential='scada', machine='SF 279')
LOGIN='https://www.scadasolution.co.in/scada-login/'
REPORT='http://www.scadasolution.co.in/scada/garden/reports/'

def today(): return datetime.now(TZ).date()
def number(value):
    try: return float(value)
    except ValueError: raise ValueError('SCADA returned an invalid numeric value. No readings were saved.')

def parse_report(text, expected, machine='SF 279'):
    day=expected.strftime('%d-%m-%Y')
    match=re.search(rf'\d+\s+{re.escape(day)}\s+{re.escape(machine)}\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)', text)
    if not match: raise ValueError('SCADA returned no daily report for this date. No readings were saved.')
    vals=[number(v) for v in match.groups()]
    return [dict(date=expected.isoformat(), site='Sankaraperi', machine=machine, daily_generation_kwh=vals[0], monthly_generation_kwh=vals[1], yearly_generation_kwh=vals[2], daily_plf=vals[3], monthly_plf=vals[4], yearly_plf=vals[5], daily_ma=None, monthly_ma=None, yearly_ma=None, gf=vals[7], fm=None, usb=None, sm=None, grid_ok_hrs=None, grid_availability=vals[6], operating_hours=vals[9], wind_speed=None, remarks=None, bd=vals[8])]

class ScadaBrowser:
    def __init__(self, save, exists): self.save,self.exists=save,exists; self.jobs=queue.Queue(); self.lock=threading.Lock(); self.thread=None; self.page=None; self.state=dict(state='ready',message='Wind 2 past-day sync is ready.',completed=0,total=0)
    def status(self):
        with self.lock:return dict(self.state)
    def update(self,**v):
        with self.lock:self.state.update(v)
    def start(self):
        if self.thread is None or not self.thread.is_alive(): self.thread=threading.Thread(target=self.run,daemon=True); self.thread.start()
    def submit(self,day,force=False):
        with self.lock:
            if self.state['state']=='syncing':return False
            self.state.update(state='syncing',message=f'Wind 2: checking {day.isoformat()}...',active_date=day.isoformat())
        self.start();self.jobs.put((day,force));return True
    def run(self):
        context=None
        try:
            from playwright.sync_api import sync_playwright
            with sync_playwright() as p:
                while True:
                    try: day,force=self.jobs.get(timeout=900)
                    except queue.Empty:
                        day,force=today()-timedelta(days=1),False
                        if not CREDENTIAL_PATHS['scada'].exists() or self.exists(day.isoformat()):continue
                    try:
                        if day>=today():raise ValueError('Wind 2 reports are stored only after the day is complete.')
                        if not force and self.exists(day.isoformat()):continue
                        if context is None or not context.pages:
                            context=p.chromium.launch_persistent_context(str(Path(__file__).parent/'.scada-auto-session'),headless=True,viewport={'width':1440,'height':950});self.page=context.pages[0] if context.pages else context.new_page()
                        page=self.page;page.goto(LOGIN,wait_until='domcontentloaded',timeout=60000)
                        if page.locator('input[name=uname]').count():
                            credentials=load_credentials('scada')
                            try: page.locator('input[name=uname]').fill(credentials['username']);page.locator('input[name=password]').fill(credentials['password']);page.locator('input[type=submit]').click();page.wait_for_timeout(1500)
                            finally: credentials.clear()
                        page.goto(REPORT,wait_until='domcontentloaded',timeout=60000);page.locator('#rep_typ').select_option('4');page.locator('#rmac_id').select_option(label='SF 279')
                        page.locator('#date1_in_id').evaluate("(e,d)=>{e.removeAttribute('disabled');e.removeAttribute('readonly');e.value=d}",day.strftime('%Y-%m-%d'));page.locator('#date2_in_id').evaluate("(e,d)=>{e.removeAttribute('disabled');e.removeAttribute('readonly');e.value=d}",day.strftime('%Y-%m-%d'));page.locator('#rep1').evaluate('(e)=>e.removeAttribute("disabled")');page.locator('input[name=submitted1]').click();page.wait_for_timeout(1500)
                        rows=parse_report(page.locator('body').inner_text(),day,'SF 279')
                        self.save(day.isoformat(),rows);self.update(state='ready',message=f'Wind 2: saved {len(rows)} machine readings for {day.isoformat()}.',completed=len(rows),total=len(rows),last_saved=day.isoformat(),active_date=None,revision=datetime.now(timezone.utc).isoformat())
                    except Exception as error:
                        LOGGER.exception('Wind 2 sync failed');self.update(state='error',message=str(error),active_date=None)
        except Exception:self.update(state='error',message='Cannot open the Wind 2 browser. Install Playwright and Chromium.',active_date=None)

def create_scada_blueprint(connect,execute):
    bp=Blueprint('scada',__name__)
    def exists(day):
        db=connect()
        try:return bool(execute(db,'SELECT 1 FROM wind2_reports WHERE report_day=?',(day,)).fetchone())
        finally:db.close()
    def save(day,rows):
        payload=dict(date=day,label=ACCOUNT['label'],site='Sankaraperi',rows=rows,synced_at=datetime.now(timezone.utc).isoformat(),source='SCADA portal')
        db=connect()
        try:execute(db,'INSERT INTO wind2_reports (report_day,payload) VALUES (?,?) ON CONFLICT (report_day) DO UPDATE SET payload=excluded.payload',(day,json.dumps(payload)));db.commit()
        finally:db.close()
    def initialize():
        db=connect()
        try:execute(db,'CREATE TABLE IF NOT EXISTS wind2_reports (report_day VARCHAR(10) PRIMARY KEY,payload TEXT NOT NULL)');db.commit()
        finally:db.close()
        if CREDENTIAL_PATHS['scada'].exists():browser.start()
    browser=ScadaBrowser(save,exists)
    @bp.get('/api/wind2/status')
    def status():return jsonify(browser.status())
    @bp.post('/api/wind2/sync')
    def sync():
        try:day=date.fromisoformat((request.get_json(silent=True) or {}).get('date',''))
        except (ValueError,TypeError):return jsonify(error='Select a valid date.'),400
        if day>=today():return jsonify(error='Wind 2 data is stored only after the day is complete.'),400
        force=bool((request.get_json(silent=True) or {}).get('force'))
        if not force and exists(day.isoformat()):return jsonify(message='Saved report already exists.'),200
        if not browser.submit(day,force):return jsonify(error='A Wind 2 operation is already running.'),409
        return jsonify(message='Wind 2 past-day sync started.'),202
    @bp.get('/api/wind2/report')
    def report():
        try:day=date.fromisoformat(request.args.get('date','')).isoformat()
        except ValueError:return jsonify(error='Select a valid date.'),400
        db=connect()
        try:found=execute(db,'SELECT payload FROM wind2_reports WHERE report_day=?',(day,)).fetchone()
        finally:db.close()
        result=json.loads(found[0]) if found else dict(date=day,label=ACCOUNT['label'],site='Sankaraperi',rows=[],synced_at=None)
        result['total_daily_generation_kwh']=sum(r['daily_generation_kwh'] for r in result['rows']) if found else None
        if request.args.get('format')=='csv':
            output=io.StringIO();writer=csv.writer(output);writer.writerow(['Date','Site','Machine','Daily generation (kWh)','Monthly generation (kWh)','Yearly generation (kWh)','Daily PLF','Monthly PLF','Yearly PLF','Availability','GF','BD','Operating hours'])
            for r in result['rows']:writer.writerow([r[k] for k in ('date','site','machine','daily_generation_kwh','monthly_generation_kwh','yearly_generation_kwh','daily_plf','monthly_plf','yearly_plf','availability','gf','bd','operating_hours')])
            return Response(output.getvalue(),mimetype='text/csv',headers={'Content-Disposition':f'attachment; filename=wind2-{day}.csv'})
        return jsonify(result)
    return bp,initialize
