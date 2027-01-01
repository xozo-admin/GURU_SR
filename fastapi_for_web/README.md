# FastAPI + MSSQL Starter

## Repo structure

```
project/
  app/
    api/
      v1/
        endpoints/
          health.py
        api.py
    core/
      config.py
    crud/
      user.py
    db/
      base.py
      session.py
    models/
      user.py
    schemas/
      user.py
    main.py
  .env
  .env.example
  Dockerfile
  README.md
  requirements.txt
  requirements-dev.txt
```

## Run locally

1. Create and activate a virtualenv
2. Install dependencies

```
pip install -r requirements.txt
```

3. Configure environment

```
copy .env.example .env
```

4. Run the app

```
uvicorn app.main:app --reload
```

### MIS / Yarnstock provider setup

The Next.js MIS screens use this FastAPI application for MIS records, Yarnstock
summaries, RPT workbook readings, and Wind/Solar provider synchronization. For
a source installation, install the browser once under the worker's account.

```powershell
python -m playwright install chromium
```

Configure provider credentials from the Energy provider connection card in the
MIS screen. Credentials are stored with Windows DPAPI by the FastAPI process.
Set `DAILY_REPORT_DIR` to the folder containing `Daily_RPT*.xlsx` when the RPT
workbook is not in the default network folder.

### Windows executable deployment

From `fastapi_for_web`, build with the project virtual environment.

```powershell
.\venv\Scripts\python.exe -m PyInstaller --noconfirm gurutex-api.spec
```

The spec installs the matching Chromium build on the build machine and includes
it in `dist/gurutex-api.exe`. The packaged default uses this bundled browser.
If you set `PLAYWRIGHT_BROWSERS_PATH` to an external folder, keep that folder
and its matching browser revision on the server.

Stop the running API, replace its executable, then start it under the same
Windows account. Keep the deployment folder's `.env`, encrypted login files,
browser profiles, and `data` directory in place.

RPT can use the API account's existing access to the report folder. To save
a separate share login, run the following from the deployment directory as
the Windows account that runs the API. Enter the report-share account at the
prompt. Solar and Wind also accept `solar1`, `solar2`, or `wind` with the same
command.

```powershell
.\gurutex-api.exe --configure-login rpt
```

## MSSQL connection

Use either `DATABASE_URL` or the individual `DB_*` values in `.env`.

Example `DATABASE_URL`:

```
mssql+pyodbc://sa:YourStrong!Passw0rd@localhost:1433/master?driver=ODBC+Driver+17+for+SQL+Server&Encrypt=yes&TrustServerCertificate=yes
```

## Health check

```
GET /api/v1/health
```

