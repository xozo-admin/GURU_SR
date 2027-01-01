uvicorn reportsall:app  --host 100.97.46.89 --port 8083 --reload




uvicorn app.main:app --reload --host 100.97.46.89 --port 8051


# Automation System API Documentation

Base URL prefix: `/api/v1`

## Health

### GET `/api/v1/health/health`
Check API availability.

Response:
```json
{
  "status": "healthy",
  "message": "Automation System API is running"
}
```

### GET `/api/v1/health/db-test`
Test SQL Server connectivity.

Response (success):
```json
{
  "status": "connected",
  "message": "Database connection successful",
  "database": "Automation_System_Unit2"
}
```

Response (failed):
```json
{
  "status": "disconnected",
  "message": "Database connection failed"
}
```

Response (error):
```json
{
  "status": "error",
  "message": "..."
}
```

## Automation

### POST `/api/v1/automation/live-data`
Get live data for blowroom/carding departments.

Request body:
```json
{
  "dep": "1",
  "machine": "",
  "filter_mode": "G",
  "shift_time": 1.0
}
```

Request fields:
- `dep` (string): Department code (`1=BR`, `10=CD`, `11=HP`, `14=PH`, `15=UT`).
- `machine` (string, optional): Machine number (used when `filter_mode` is not `G`).
- `filter_mode` (string): `G` for global, any other value for machine-level.
- `shift_time` (number): Shift time multiplier.

Response:
```json
{
  "data": [
    {
      "_Breaks": 0,
      "_BreaksA": 0,
      "_BreaksB": 0,
      "Avg_Doff_time": 0.0,
      "NetWeight_correction": 0.0,
      "Tgt_NetWeight": 0.0,
      "Util": 0.0,
      "NetWeight_Percent": 0.0,
      "Stop_Time": 0.0,
      "ukg": 0.0,
      "Power_kw": 0.0
    }
  ],
  "count": 1,
  "department": "1",
  "filter_mode": "G",
  "timestamp": "2026-02-06T00:00:00"
}
```

### GET `/api/v1/automation/blowroom`
Get blowroom UI values (production and KW).

Query params:
- `shift_time` (number, default `1.0`)

Response:
```json
{
  "production_kg": 0.0,
  "kw": 0.0
}
```

### POST `/api/v1/automation/blowroom-report`
Get blowroom report for BR/HP in shift-wise (`S`) or cumulative (`C`) mode.

Request body:
```json
{
  "dep": "BR",
  "report": "S",
  "from_date": "04/02/2026",
  "to_date": null,
  "machine": "",
  "group": "",
  "flow_factor": 1.0
}
```

Request fields:
- `dep` (string, default `BR`): `BR` or `HP`.
- `report` (string, default `S`): `S` for shift-wise, `C` for cumulative.
- `from_date` (string, required): Date in `dd/MM/yyyy`.
- `to_date` (string, optional): Required for cumulative report `C`.
- `machine` (string, optional): Comma-separated machine numbers (example: `B01,B02`).
- `group` (string, optional): Comma-separated group names.
- `flow_factor` (number, default `1.0`): Used only for cumulative report.

Shift-wise response example (`report=S`):
```json
{
  "dep": "BR",
  "report": "S",
  "from_date": "08/02/2026",
  "to_date": null,
  "machine_filter": ["B01", "B02"],
  "group_filter": ["G1"],
  "data": [
    {
      "group_name": "G1",
      "machines": [
        {
          "machine_number": "B01",
          "shift1_energy": 10.0,
          "shift2_energy": 11.0,
          "shift3_energy": 12.0,
          "total_energy": 33.0
        }
      ],
      "sub_total": {
        "shift1_energy": 10.0,
        "shift2_energy": 11.0,
        "shift3_energy": 12.0,
        "total_energy": 33.0
      },
      "average": {
        "shift1_energy": 10.0,
        "shift2_energy": 11.0,
        "shift3_energy": 12.0,
        "total_energy": 33.0
      }
    }
  ],
  "count": 1,
  "timestamp": "2026-02-08T00:00:00"
}
```

Cumulative response example (`report=C`):
```json
{
  "dep": "BR",
  "report": "C",
  "from_date": "01/02/2026",
  "to_date": "08/02/2026",
  "machine_filter": [],
  "group_filter": [],
  "data": [
    {
      "machine_number": "B01",
      "day_util": "01:10:00",
      "day_hanks": 123.0,
      "day_netweight": 120.0,
      "group_name": "G1"
    }
  ],
  "count": 1,
  "timestamp": "2026-02-08T00:00:00"
}
```

### GET `/api/v1/automation/carding`
Get carding UI values.

Query params:
- `dep` (string, default `10`): Department code (`10=CD`, `14=PH`, `15=UT`).
- `shift_time` (number, default `1.0`)
- `debug` (boolean, default `false`): If true, counts are computed server-side (not returned by default).

Response:
```json
{
  "production_kg": 0.0,
  "breaks": 0.0,
  "u_eff": 0.0,
  "ukg": 0.0,
  "down_time": 0.0,
  "kw": 0.0
}
```

### POST `/api/v1/automation/carding-report`
Get carding shift report with machine/count/group filters.

Request body:
```json
{
  "from_date": "04/02/2026",
  "shift": "1",
  "machine": "",
  "count": "",
  "group": ""
}
```

Request fields:
- `from_date` (string, required): Date in `dd/MM/yyyy`.
- `shift` (string, required): `1`, `2`, or `3`.
- `machine` (string, optional): Comma-separated machine numbers.
- `count` (string, optional): Comma-separated count descriptions.
- `group` (string, optional): Comma-separated group names.

Response:
```json
{
  "from_date": "04/02/2026",
  "shift": "1",
  "machine_filter": [],
  "count_filter": [],
  "group_filter": [],
  "data": [
    {
      "Machine_Number": "C01",
      "Sider": "/",
      "Hank": 0.0,
      "Speed_Mpm": 0.0,
      "Tgt_Hanks": 0.0,
      "Act_Hanks": 0.0,
      "Tgt_Kgs": 0.0,
      "Act_Kgs": 0.0,
      "PEffi": 0.0,
      "UtilPct": 0.0,
      "Waste_Kgs": 0.0,
      "Energy_kWh": 0.0,
      "UKG": 0.0,
      "Run_Time": "00:00",
      "Idle_Time": "00:00",
      "PF_Time": "00:00",
      "Stop_Time": "00:00",
      "Sliver_Break": 0,
      "EM_Time": "00:00",
      "Break_Per_Hr": 0.0,
      "StopReason": ""
    }
  ],
  "count": 1,
  "timestamp": "2026-02-08T00:00:00"
}
```

### GET `/api/v1/automation/breaker`
Get breaker UI values.

Query params:
- `dep` (string, default `9`): Department code (SL default).
- `shift_time` (number, default `1.0`)
- `prefix` (string, optional): Machine prefix.
- `no_prefix` (boolean, default `true`): Disable `LEFT(Machine_Number,1)=prefix` filter.

Response:
```json
{
  "production_kg": 0.0,
  "breaks_c": 0.0,
  "breaks_d": 0.0,
  "u_eff": 0.0,
  "ukg": 0.0,
  "down_time": 0.0,
  "kw": 0.0
}
```

### GET `/api/v1/automation/finisher`
Get finisher UI values.

Query params:
- `dep` (string, default `3`): Department code (DF default).
- `prefix` (string, optional): Machine prefix.
- `no_prefix` (boolean, default `true`): Disable `LEFT(Machine_Number,1)=prefix` filter.

Response:
```json
{
  "production_kg": 0.0,
  "breaks_c": 0.0,
  "breaks_d": 0.0,
  "u_eff": 0.0,
  "ukg": 0.0,
  "down_time": 0.0,
  "kw": 0.0
}
```

### GET `/api/v1/automation/speedframe`
Get speed frame UI values.

Query params:
- `dep` (string, default `6`): Department code (SF default).
- `prefix` (string, optional): Machine prefix.
- `no_prefix` (boolean, default `true`): Disable `LEFT(Machine_Number,1)=prefix` filter.

Response:
```json
{
  "production_kg": 0.0,
  "breaks_s": 0.0,
  "breaks_r": 0.0,
  "u_eff": 0.0,
  "ukg": 0.0,
  "down_time": 0.0,
  "kw": 0.0
}
```

### GET `/api/v1/automation/summary`
Get combined UI values from blowroom, carding, breaker, finisher, and speed frame in one response.

Query params:
- `shift_time` (number, default `1.0`): Applied to blowroom/carding/breaker.
- `carding_dep` (string, default `10`)
- `breaker_dep` (string, default `9`)
- `breaker_prefix` (string, optional)
- `breaker_no_prefix` (boolean, default `true`)
- `finisher_dep` (string, default `3`)
- `finisher_prefix` (string, optional)
- `finisher_no_prefix` (boolean, default `true`)
- `speedframe_dep` (string, default `6`)
- `speedframe_prefix` (string, optional)
- `speedframe_no_prefix` (boolean, default `true`)

Response:
```json
{
  "blowroom": {
    "production_kg": 0.0,
    "kw": 0.0
  },
  "carding": {
    "production_kg": 0.0,
    "breaks": 0.0,
    "u_eff": 0.0,
    "ukg": 0.0,
    "down_time": 0.0,
    "kw": 0.0
  },
  "breaker": {
    "production_kg": 0.0,
    "breaks_c": 0.0,
    "breaks_d": 0.0,
    "u_eff": 0.0,
    "ukg": 0.0,
    "down_time": 0.0,
    "kw": 0.0
  },
  "finisher": {
    "production_kg": 0.0,
    "breaks_c": 0.0,
    "breaks_d": 0.0,
    "u_eff": 0.0,
    "ukg": 0.0,
    "down_time": 0.0,
    "kw": 0.0
  },
  "speedframe": {
    "production_kg": 0.0,
    "breaks_s": 0.0,
    "breaks_r": 0.0,
    "u_eff": 0.0,
    "ukg": 0.0,
    "down_time": 0.0,
    "kw": 0.0
  },
  "timestamp": "2026-02-08T00:00:00"
}
```

### GET `/api/v1/automation/machines/{department}`
Get machine-level data for a specific department.

Path params:
- `department` (string): Department code.

Query params:
- `filter_mode` (string, default `M`): Should be `M` for machine-level data.
- `shift_time` (number, default `1.0`)

Response:
```json
{
  "department": "10",
  "count": 3,
  "machines": [
    {
      "Machine_Number": "C01",
      "Connection_Status": "Y",
      "Delivery": "0",
      "Speed": 0,
      "_Breaks": 0,
      "_BreaksA": 0,
      "_BreaksB": 0,
      "Avg_Doff_time": 0.0,
      "NetWeight_correction": 0.0,
      "Tgt_NetWeight": 0.0,
      "Util": 0.0,
      "NetWeight_Percent": 0.0,
      "Stop_Time": 0.0,
      "ukg": 0.0,
      "Power_kw": 0.0
    }
  ],
  "timestamp": "2026-02-06T00:00:00"
}
```
