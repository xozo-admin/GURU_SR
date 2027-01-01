# Guru yarn stock

## Solar energy

The Solar energy section supports completed past-day inverter reports for two SolarEdge logins. Install the browser once with `python -m playwright install chromium` after installing requirements.

1. Open Solar energy and choose **Solar 1** or **Solar 2**.
2. Select a completed past date. If that date is already saved, it loads from the database only.
3. If the date is missing, the app signs in to the matching SolarEdge account, fetches the completed-day report, and stores it in the matching report table.
4. The background worker checks the local database every 15 minutes. It contacts SolarEdge only when yesterday's completed report is missing. There is no live/today data view.

Solar 1 uses site `1458577` and stores reports in `solar_reports`. Solar 2 uses site `4874857` and stores reports in `solar2_reports`. The two logins are stored locally in `.solaredge-credentials` and `.solaredge-credentials-solar2` with Windows current-user DPAPI protection; browser sessions are stored in `.solaredge-auto-session-v2/` and `.solaredge-auto-session-solar2/`. These files are excluded from Git. Inventory data is unaffected.

This connector uses the English portal?s inverter list and its authenticated energy endpoint. It reads exact Wh values and converts them to kWh. A date mismatch, missing inverter total, expired login, or changed portal layout stops the batch without saving partial readings. Missing hourly samples remain ?Not reported?, not zero. It does not use an API key or fabricate readings when disconnected.

## Wind energy

The Wind energy section imports completed-day Panagudi reports from the Renom customer portal and stores them in `wind_reports`. It saves one JSON snapshot per date with each turbine's daily, monthly, and yearly generation plus PLF values. The worker checks for the previous completed day every 15 minutes and only contacts Renom when that date is missing.

The Renom login is stored in `.renom-credentials` using Windows current-user DPAPI protection. Wind reports use `https://customerportal.renom.in/daily-dgrreport`; the legacy SCADA wind source is no longer registered in the app.

Minimal Python / Flask inventory UI, based on `YARN STOCK 2025-2026.xlsx`.

## Run

```powershell
python -m pip install -r requirements.txt
python app.py
```

Open http://127.0.0.1:5000. The default database is PostgreSQL `guru`. On an empty inventory, the Stock overview offers a one-click workbook-shaped sample dataset. Historical workbook balances are not imported.

## PostgreSQL / pgAdmin

Start your PostgreSQL server, then run:

```powershell
$env:DB_ENGINE = "postgresql"
$env:DB_USER = "postgres"
$env:DB_PASSWORD = "12345"
python app.py
```

The database name is `guru`. The app creates the database and its tables if the user has the required privileges. `DB_HOST` defaults to `localhost`; `DB_PORT` defaults to `5432`. PostgreSQL mode fails explicitly if unavailable; it does not switch databases silently. Change DB_USER if your PostgreSQL username differs. These connection values are defaults, so `python app.py` alone is sufficient on this machine.

In pgAdmin, connect to the server and refresh **Databases > guru > Schemas > public > Tables** to see `records` and `write_lock`. pgAdmin manages PostgreSQL; the app connects directly to the PostgreSQL server.

SQLite is available only with explicit `DB_ENGINE=sqlite` (used by isolated tests). Existing `guru.db` data is separate and is not automatically migrated into PostgreSQL.

## Workflow

1. Create raw material masters with name, brand, variety and average price per kg.
2. Enter dated opening stock, then purchases (nos and average kg per unit). Consumption subtracts nos. Master prices fill automatically and are saved on each transaction.
3. Create product cards for Yarn or Fabric with count, variety, originating unit, lot, cones per bag, average cone weight in kg and price per kg. Net bag weight is calculated.
4. Record opening finished stock or production in full bags and additional loose cones. Stock is added to the product card's unit.
5. Open **Godown stock** to transfer a product from a unit into the godown, or back out again. Select the same product card and use consistent location spelling.
6. View or export raw material and finished stock from Stock overview.

Raw balance = opening + purchases - consumption. Bag equivalents = full bags + loose cones / cones per bag. Finished stock displays normalized bags and loose cones. Backdated entries are checked against the entire chronological ledger; same-day entries follow save order. Writes are transactional and serialized to prevent concurrent over-consumption or over-transfer.

The reference workbook has 875 sheets; the first is `31.08.2026 (2)`. The UI follows its count / mill / lot structure and bag-equivalent formula. Workbook figures are reference only, not automatically imported. Fabric currently uses the requested bag/cone packing model too. Raw material consumption is recorded separately from production; there is no automatic bill-of-material deduction.

This is a local, single-workspace application without login or editing. It binds to localhost. Use pgAdmin Backup or pg_dump for PostgreSQL backups. Font loading is optional; the UI falls back to a local sans-serif font when offline.

## Checks

```powershell
python -m unittest discover -s tests -v
```

Saved masters and transactions have a Delete action with confirmation. Masters in use cannot be deleted. Deleting stock entries is blocked if it would create a negative balance anywhere in the dated ledger.

SolarEdge live verification: all 25 site inverters synced for 10 and 11 September 2026. The 10 September total was 12,901.610 kWh. Daily report rendering, hourly details and CSV export were checked against saved live data.
