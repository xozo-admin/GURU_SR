import os
import json
import sys
import html
import re
import urllib.error
import urllib.request
from datetime import datetime
from pathlib import Path


# =========================
# CONFIG
# =========================

INPUT_FILE = "carding-report (1).xls"
OUTPUT_FILE = "AI_Carding_Deviation_Report.txt"

GROQ_MODEL = "openai/gpt-oss-20b"
GROQ_API_KEY = os.getenv("GROQ_API_KEY", "")
GROQ_RESPONSES_URL = "https://api.groq.com/openai/v1/responses"
DEBUG_LOGS = os.getenv("TEST3_DEBUG", "1").strip().lower() not in {"0", "false", "no"}


def _debug(message):
    if DEBUG_LOGS:
        print(f"[test3] {datetime.now().strftime('%Y-%m-%d %H:%M:%S')} - {message}", flush=True)


def _describe_url_error(exc):
    detail = str(exc)
    if isinstance(exc, urllib.error.HTTPError):
        try:
            body = exc.read().decode("utf-8", errors="replace")
        except Exception:
            body = ""
        if body:
            detail = f"{detail}: {body}"
    return detail


def _analysis_text_to_html(text):
    if not text:
        return "<p>No analysis text returned.</p>"

    lines = [line.rstrip() for line in str(text).splitlines()]
    html_parts = ['<div class="ai-report-html">']
    list_open = False

    def close_list():
        nonlocal list_open
        if list_open:
            html_parts.append("</ul>")
            list_open = False

    for line in lines:
        stripped = line.strip()
        if not stripped:
            close_list()
            continue

        heading_match = re.match(r"^(\d+)\.\s+(.+)$", stripped)
        if heading_match:
            close_list()
            number = html.escape(heading_match.group(1))
            title = html.escape(heading_match.group(2))
            html_parts.append(f"<h3>{number}. {title}</h3>")
            continue

        if stripped.startswith(("-", "*")):
            if not list_open:
                html_parts.append("<ul>")
                list_open = True
            html_parts.append(f"<li>{html.escape(stripped[1:].strip())}</li>")
            continue

        close_list()
        html_parts.append(f"<p>{html.escape(stripped)}</p>")

    close_list()
    html_parts.append("</div>")
    return "\n".join(html_parts)


def _records_to_html_table(title, rows, columns):
    if not rows:
        return (
            '<section class="ai-report-table-section">'
            f"<h3>{html.escape(title)}</h3>"
            '<p class="ai-report-empty">No data available.</p>'
            "</section>"
        )

    header_cells = "".join(f"<th>{html.escape(str(column))}</th>" for column in columns)
    body_rows = []
    for row in rows:
        cells = []
        for column in columns:
            value = row.get(column, "")
            if value is None:
                value = ""
            if isinstance(value, float):
                value = round(value, 2)
            cells.append(f"<td>{html.escape(str(value))}</td>")
        body_rows.append(f"<tr>{''.join(cells)}</tr>")

    return "\n".join(
        [
            '<section class="ai-report-table-section">',
            f"<h3>{html.escape(title)}</h3>",
            '<div class="ai-report-table-wrap">',
            "<table>",
            f"<thead><tr>{header_cells}</tr></thead>",
            f"<tbody>{''.join(body_rows)}</tbody>",
            "</table>",
            "</div>",
            "</section>",
        ]
    )


def _build_analysis_html(
    analysis,
    worst_machines,
    high_break_machines,
    high_stop_machines,
    high_energy_machines=None,
):
    sections = [
        _analysis_text_to_html(analysis),
        _records_to_html_table(
            "Production / Efficiency Attention",
            worst_machines,
            [
                "Machine",
                "Tgt Kgs",
                "Act Kgs",
                "Production",
                "Kg Deviation",
                "Kg Deviation %",
                "PEffi",
                "UtilPct",
                "Status",
            ],
        ),
        _records_to_html_table(
            "High Break Machines",
            high_break_machines,
            [
                "Machine",
                "Total Breaks",
                "Sliver Break",
                "Creel Break",
                "Draft Break",
                "Roving Break",
                "Break Per Hr",
                "PEffi",
                "UtilPct",
                "Status",
            ],
        ),
        _records_to_html_table(
            "High Stoppage Machines",
            high_stop_machines,
            ["Machine", "Stop Time", "Run Time", "Idle Time", "PF Time", "Tgt Kgs", "Act Kgs", "Kg Deviation %", "Status"],
        ),
    ]
    if high_energy_machines is not None:
        sections.append(
            _records_to_html_table(
                "High Energy Machines",
                high_energy_machines,
                ["Machine", "Energy", "Netweight", "Production", "UtilPct", "Status"],
            )
        )
    return "\n".join(sections)


def _import_pandas():
    _debug("Importing pandas")
    import pandas as pd

    _debug(f"pandas imported successfully: {pd.__version__}")
    return pd


# =========================
# READ CARDING XLS FILE
# =========================

def read_carding_file(file_path):
    path = Path(file_path)
    _debug(f"Reading carding file: {path}")
    if not path.exists():
        searched_path = path.resolve()
        raise FileNotFoundError(
            f"Input report file not found: {searched_path}\n"
            f"Place the report file in this folder or run: python test3.py \"C:\\path\\to\\report.xls\""
        )

    pd = _import_pandas()
    raw = pd.read_html(str(path))[0]
    _debug(f"Raw HTML/XLS table loaded with shape={raw.shape}")

    report_date = raw.iloc[1, 1]
    shift = raw.iloc[2, 1]
    mill = raw.iloc[3, 1]

    df = raw.iloc[7:].copy()
    df.columns = raw.iloc[6]
    df = df.reset_index(drop=True)
    df = df.dropna(how="all")
    _debug(
        "Carding file parsed: "
        f"rows={len(df)}, columns={len(df.columns)}, report_date={report_date}, shift={shift}, mill={mill}"
    )

    return df, report_date, shift, mill


# =========================
# CLEAN + CALCULATE DEVIATION
# =========================

def prepare_data(df):
    _debug(f"Preparing dataframe: rows={len(df)}, columns={list(df.columns)}")
    pd = _import_pandas()
    df.columns = [str(col).strip() for col in df.columns]

    numeric_cols = [
        "Tgt Hanks",
        "Act Hanks",
        "Tgt Kgs",
        "Act Kgs",
        "PEffi",
        "UtilPct",
        "Waste Kgs",
        "Energy KWh",
        "UKG",
        "Sliver Break",
        "Break Per Hr",
    ]

    for col in numeric_cols:
        if col in df.columns:
            df[col] = pd.to_numeric(df[col], errors="coerce").fillna(0)

    df["Kg Deviation"] = df["Act Kgs"] - df["Tgt Kgs"]

    df["Kg Deviation %"] = df.apply(
        lambda row: (row["Kg Deviation"] / row["Tgt Kgs"] * 100)
        if row["Tgt Kgs"] else 0,
        axis=1,
    )

    df["Hank Deviation"] = df["Act Hanks"] - df["Tgt Hanks"]

    df["Hank Deviation %"] = df.apply(
        lambda row: (row["Hank Deviation"] / row["Tgt Hanks"] * 100)
        if row["Tgt Hanks"] else 0,
        axis=1,
    )

    def get_status(row):
        dev = row["Kg Deviation %"]

        if dev <= -25:
            return "Critical"
        elif dev <= -10:
            return "Low"
        elif dev >= 5:
            return "Above Target"
        return "Normal"

    df["Status"] = df.apply(get_status, axis=1)

    def get_rule_remark(row):
        remarks = []

        if row["Kg Deviation %"] <= -25:
            remarks.append("Production critically below target")

        if row["PEffi"] < 60:
            remarks.append("Low production efficiency")

        if row["UtilPct"] < 65:
            remarks.append("Low machine utilization")

        if row["Sliver Break"] > 10:
            remarks.append("High sliver break")

        if row["Break Per Hr"] > 2:
            remarks.append("High break frequency")

        if not remarks:
            return "Normal performance"

        return ", ".join(remarks)

    df["Rule Based Remarks"] = df.apply(get_rule_remark, axis=1)
    _debug(
        "Prepared dataframe summary: "
        f"rows={len(df)}, total_tgt={round(df['Tgt Kgs'].sum(), 2) if 'Tgt Kgs' in df else 0}, "
        f"total_act={round(df['Act Kgs'].sum(), 2) if 'Act Kgs' in df else 0}"
    )

    return df


# =========================
# SUMMARY DATA
# =========================

def build_summary(df, report_date, shift, mill):
    _debug(f"Building summary for rows={len(df)}, report_date={report_date}, shift={shift}, mill={mill}")
    summary = {
        "Report Date": str(report_date),
        "Shift": str(shift),
        "Mill": str(mill),
        "Total Machines": len(df),
        "Total Target Kgs": round(df["Tgt Kgs"].sum(), 2),
        "Total Actual Kgs": round(df["Act Kgs"].sum(), 2),
        "Total Kg Deviation": round(df["Kg Deviation"].sum(), 2),
        "Total Kg Deviation %": round(
            (df["Kg Deviation"].sum() / df["Tgt Kgs"].sum() * 100)
            if df["Tgt Kgs"].sum() else 0,
            2,
        ),
        "Average PEffi": round(df["PEffi"].mean(), 2),
        "Average UtilPct": round(df["UtilPct"].mean(), 2),
        "Critical Machines": int((df["Status"] == "Critical").sum()),
        "Low Machines": int((df["Status"] == "Low").sum()),
        "Above Target Machines": int((df["Status"] == "Above Target").sum()),
        "Generated At": datetime.now().strftime("%d-%m-%Y %I:%M %p"),
    }

    _debug(f"Summary built: {summary}")
    return summary


# =========================
# BUILD AI INPUT
# =========================

def build_ai_input(df):
    _debug(f"Building AI input from dataframe rows={len(df)}")
    machine_col = "Mc.No"

    if machine_col not in df.columns:
        machine_col = df.columns[0]

    base_cols = [
        machine_col,
        "Tgt Kgs",
        "Act Kgs",
        "Kg Deviation",
        "Kg Deviation %",
        "PEffi",
        "UtilPct",
    ]

    if "Stop Time" in df.columns:
        base_cols.append("Stop Time")

    worst_machines = (
        df.sort_values("Kg Deviation %")
        .head(5)[base_cols]
        .to_dict(orient="records")
    )

    break_cols = [
        machine_col,
        "Sliver Break",
        "Break Per Hr",
        "PEffi",
        "UtilPct",
    ]

    high_break_machines = (
        df.sort_values("Sliver Break", ascending=False)
        .head(5)[break_cols]
        .to_dict(orient="records")
    )

    if "Stop Time" in df.columns:
        high_stop_machines = (
            df.sort_values("Stop Time", ascending=False)
            .head(5)
            .to_dict(orient="records")
        )
    else:
        high_stop_machines = []

    _debug(
        "AI input built: "
        f"worst={len(worst_machines)}, high_break={len(high_break_machines)}, high_stop={len(high_stop_machines)}"
    )
    return worst_machines, high_break_machines, high_stop_machines


# =========================
# GENERATE AI MANAGEMENT SUMMARY
# =========================

def _department_label(value):
    labels = {
        "blowroom": "Blow Room",
        "carding": "Carding",
        "breaker": "Breaker",
        "finisher": "Finisher",
        "speedframe": "Speed Frame",
        "compressor": "Compressor",
        "h_plant": "H-Plant",
    }
    key = str(value or "").strip().lower()
    return labels.get(key, key.replace("_", " ").title() if key else "Preparatory")


def generate_ai_summary(
    summary,
    worst_machines,
    high_break_machines,
    high_stop_machines,
    department="carding",
    high_energy_machines=None,
):
    department_name = _department_label(department or summary.get("Department"))
    _debug(
        "Calling Groq AI summary: "
        f"model={GROQ_MODEL}, department={department_name}, worst={len(worst_machines)}, "
        f"high_break={len(high_break_machines)}, high_stop={len(high_stop_machines)}, "
        f"high_energy={len(high_energy_machines or [])}"
    )
    if not GROQ_API_KEY:
        raise ValueError("GROQ_API_KEY environment variable is not set")

    prompt = f"""
You are an expert spinning mill preparatory process production analyst.

Create a professional Daily {department_name} Preparatory Process Report for management.

Use only the provided data. Do not invent values or machine numbers.
If a metric is zero or blank because it was not present in the source rows, do not treat it as a failure.
Return the final report only. Do not include planning notes, hidden reasoning, placeholders, approvals, prepared-by lines, or markdown tables.
Use plain ASCII punctuation and normal spaces so the web UI displays clean text.

REPORT SUMMARY:
{summary}

PRODUCTION / EFFICIENCY ATTENTION MACHINES:
{worst_machines}

HIGH BREAK MACHINES:
{high_break_machines}

HIGH STOPPAGE MACHINES:
{high_stop_machines}

HIGH ENERGY MACHINES:
{high_energy_machines or []}

Report format:

1. Executive Summary
2. Production / Energy Performance
3. Major Deviations and Loss Areas
4. Critical Machine Attention Required
5. Efficiency and Utilization Observation
6. Breakage / Quality Observation
7. Stoppage and Maintenance Observation
8. Recommended Corrective Actions
9. Final Management Remarks

Writing style:
- Professional factory reporting language
- Clear and impressive
- Short paragraphs
- Mention machine numbers where required
- Focus only on relevant metrics available for {department_name}: production, efficiency, utilization, stoppage, breaks, energy, and quality
- Highlight immediate corrective priorities for the shift in practical terms
- Keep each section concise: 2 to 4 sentences or bullets only
"""

    request = urllib.request.Request(
        GROQ_RESPONSES_URL,
        data=json.dumps({"model": GROQ_MODEL, "input": prompt}).encode("utf-8"),
        headers={
            "Authorization": f"Bearer {GROQ_API_KEY}",
            "Accept": "application/json",
            "Content-Type": "application/json",
            "User-Agent": "Gurutex-AI-Report/1.0",
        },
        method="POST",
    )
    with urllib.request.urlopen(request, timeout=60) as response:
        _debug(f"Groq response status={getattr(response, 'status', 'unknown')}")
        payload = json.loads(response.read().decode("utf-8") or "{}")

    if payload.get("output_text"):
        _debug(f"Groq output_text received: chars={len(str(payload['output_text']))}")
        return _clean_ai_text(str(payload["output_text"]))

    output = payload.get("output") or []
    text_parts = []
    for item in output:
        for content in item.get("content") or []:
            if content.get("text"):
                text_parts.append(str(content["text"]))
    ai_text = "\n".join(text_parts).strip()
    _debug(f"Groq structured output received: parts={len(text_parts)}, chars={len(ai_text)}")
    return _clean_ai_text(ai_text)


def _clean_ai_text(text):
    cleaned = str(text or "").strip()
    if not cleaned:
        return cleaned

    lines = cleaned.splitlines()
    first_heading_index = None
    for index, line in enumerate(lines):
        if re.match(r"^\s*1\.\s+", line):
            first_heading_index = index
            break

    if first_heading_index and first_heading_index > 0:
        prefix = " ".join(lines[:first_heading_index]).lower()
        if any(marker in prefix for marker in ("we need", "let's", "craft", "need to", "final answer")):
            lines = lines[first_heading_index:]

    blocked_patterns = (
        "prepared by:",
        "approved by:",
        "[name]",
        "[manager",
        "we need",
        "let's craft",
    )
    filtered = []
    for line in lines:
        normalized = line.strip().lower()
        if any(pattern in normalized for pattern in blocked_patterns):
            continue
        filtered.append(line)
    return "\n".join(filtered).strip()


def _force_bullets_under_headings(text):
    output = []
    for line in str(text or "").splitlines():
        stripped = line.strip()
        if not stripped:
            output.append("")
            continue
        if re.match(r"^\d+\.\s+", stripped):
            output.append(stripped)
            continue
        if stripped.startswith(("-", "*")):
            output.append(f"- {stripped[1:].strip()}")
            continue
        output.append(f"- {stripped}")
    return "\n".join(output).strip()


def _normalized_key(value):
    return "".join(char.lower() for char in str(value) if char.isalnum())


def _pick(row, *names, default=0):
    normalized = {_normalized_key(key): value for key, value in row.items()}
    for name in names:
        key = _normalized_key(name)
        if key in normalized:
            return normalized[key]
    return default


def _number(value):
    if value is None:
        return 0.0
    if isinstance(value, (int, float)):
        return float(value)
    text = str(value).strip().replace(",", "").replace("%", "")
    if ":" in text:
        parts = [float(part) for part in text.split(":") if part != ""]
        if len(parts) == 2:
            return parts[0] + (parts[1] / 60)
        if len(parts) >= 3:
            return parts[0] + (parts[1] / 60) + (parts[2] / 3600)
        return parts[0] if parts else 0.0
    try:
        return float(text)
    except ValueError:
        return 0.0


def _machine(row, index):
    value = _pick(
        row,
        "Mc.No",
        "Mc No",
        "Machine_Number",
        "Machine Number",
        "machine",
        "mc_no",
        "Machine",
        default="",
    )
    return str(value or f"Row {index + 1}")


def _has_value(row, *names):
    sentinel = object()
    return _pick(row, *names, default=sentinel) is not sentinel


def _optional_number(row, *names):
    if not _has_value(row, *names):
        return None
    return _number(_pick(row, *names, default=0))


def _present_average(rows, key):
    values = [row[key] for row in rows if row.get(key) is not None]
    return round(sum(values) / len(values), 2) if values else 0


def _present_sum(rows, key):
    values = [row[key] for row in rows if row.get(key) is not None]
    return round(sum(values), 2) if values else 0


def _prepare_json_rows(rows):
    _debug(f"Preparing JSON rows from frontend: rows={len(rows)}")
    prepared = []
    for index, row in enumerate(rows):
        target_kg = _optional_number(row, "Tgt Kgs", "Tgt_Kgs", "Target Kgs")
        actual_kg = _optional_number(row, "Act Kgs", "Act_Kgs", "Actual Kgs")
        target_hanks = _optional_number(row, "Tgt Hanks", "Tgt_Hanks", "Target Hanks")
        actual_hanks = _optional_number(row, "Act Hanks", "Act_Hanks", "Actual Hanks")
        peffi = _optional_number(row, "PEffi", "P Effi", "P_Effi", "Production Efficiency")
        util = _optional_number(row, "UtilPct", "Utilization", "U Eff", "U_Eff")
        waste = _optional_number(row, "Waste Kgs", "Waste_Kgs")
        ukg = _optional_number(row, "UKG")
        energy = _optional_number(
            row,
            "Energy",
            "Energy KWh",
            "Energy_kWh",
            "Day",
            "Day_Hanks",
            "Shift1_Energy",
            "Shift2_Energy",
            "Shift3_Energy",
            "Shift1_Hanks",
            "Shift2_Hanks",
            "Shift3_Hanks",
        )
        netweight = _optional_number(row, "Netweight", "Net Weight", "Day_Netweight", "Day Netweight")
        production = actual_kg if actual_kg is not None else netweight
        sliver_break = _optional_number(row, "Sliver Break", "Sliver_Break") or 0
        creel_break = _optional_number(row, "Creel Break", "Creel_Break") or 0
        draft_break = _optional_number(row, "Draft Break", "Draft_Break") or 0
        roving_break = _optional_number(row, "Roving Break", "Roving_Break") or 0
        total_breaks = sliver_break + creel_break + draft_break + roving_break
        break_per_hr = _optional_number(row, "Break Per Hr", "Break_Per_Hr") or 0
        run_time = _optional_number(row, "Run Time", "Run_Time")
        idle_time = _optional_number(row, "Idle Time", "Idle_Time")
        pf_time = _optional_number(row, "PF Time", "PF_Time")
        stop_time = _optional_number(row, "Stop Time", "Stop_Time", "Util", "Day_Util")

        kg_deviation = None
        kg_deviation_pct = None
        if target_kg is not None and actual_kg is not None:
            kg_deviation = actual_kg - target_kg
            kg_deviation_pct = (kg_deviation / target_kg * 100) if target_kg else 0

        hank_deviation = None
        hank_deviation_pct = None
        if target_hanks is not None and actual_hanks is not None:
            hank_deviation = actual_hanks - target_hanks
            hank_deviation_pct = (hank_deviation / target_hanks * 100) if target_hanks else 0

        if kg_deviation_pct is not None and kg_deviation_pct <= -25:
            status = "Critical"
        elif kg_deviation_pct is not None and kg_deviation_pct <= -10:
            status = "Low"
        elif kg_deviation_pct is not None and kg_deviation_pct >= 5:
            status = "Above Target"
        elif (peffi is not None and peffi < 50) or (util is not None and util < 50) or (stop_time is not None and stop_time >= 2) or total_breaks >= 20:
            status = "Critical"
        elif (peffi is not None and peffi < 60) or (util is not None and util < 65) or (stop_time is not None and stop_time >= 1) or total_breaks > 10 or break_per_hr > 2:
            status = "Low"
        else:
            status = "Normal"

        remarks = []
        if kg_deviation_pct is not None and kg_deviation_pct <= -25:
            remarks.append("Production critically below target")
        elif kg_deviation_pct is not None and kg_deviation_pct <= -10:
            remarks.append("Production below target")
        if peffi is not None and peffi < 60:
            remarks.append("Low production efficiency")
        if util is not None and util < 65:
            remarks.append("Low machine utilization")
        if sliver_break > 10:
            remarks.append("High sliver break")
        if creel_break > 10:
            remarks.append("High creel break")
        if draft_break > 10:
            remarks.append("High draft break")
        if roving_break > 10:
            remarks.append("High roving break")
        if break_per_hr > 2:
            remarks.append("High break frequency")
        if stop_time is not None and stop_time >= 1:
            remarks.append("High stoppage / idle time")

        prepared.append(
            {
                "Machine": _machine(row, index),
                "Report Date": _pick(row, "Report_Date", "Report Date", default=""),
                "Report Shift": _pick(row, "Report_Shift", "Report Shift", default=""),
                "Tgt Kgs": round(target_kg, 2) if target_kg is not None else None,
                "Act Kgs": round(actual_kg, 2) if actual_kg is not None else None,
                "Production": round(production, 2) if production is not None else None,
                "Tgt Hanks": round(target_hanks, 2) if target_hanks is not None else None,
                "Act Hanks": round(actual_hanks, 2) if actual_hanks is not None else None,
                "Kg Deviation": round(kg_deviation, 2) if kg_deviation is not None else None,
                "Kg Deviation %": round(kg_deviation_pct, 2) if kg_deviation_pct is not None else None,
                "Hank Deviation": round(hank_deviation, 2) if hank_deviation is not None else None,
                "Hank Deviation %": round(hank_deviation_pct, 2) if hank_deviation_pct is not None else None,
                "PEffi": round(peffi, 2) if peffi is not None else None,
                "UtilPct": round(util, 2) if util is not None else None,
                "Waste Kgs": round(waste, 2) if waste is not None else None,
                "UKG": round(ukg, 3) if ukg is not None else None,
                "Energy": round(energy, 2) if energy is not None else None,
                "Netweight": round(netweight, 2) if netweight is not None else None,
                "Sliver Break": round(sliver_break, 2),
                "Creel Break": round(creel_break, 2),
                "Draft Break": round(draft_break, 2),
                "Roving Break": round(roving_break, 2),
                "Total Breaks": round(total_breaks, 2),
                "Break Per Hr": round(break_per_hr, 2),
                "Run Time": round(run_time, 2) if run_time is not None else None,
                "Idle Time": round(idle_time, 2) if idle_time is not None else None,
                "PF Time": round(pf_time, 2) if pf_time is not None else None,
                "Stop Time": round(stop_time, 2) if stop_time is not None else None,
                "Status": status,
                "Rule Based Remarks": ", ".join(remarks) if remarks else "Normal performance",
            }
        )
    _debug(f"Prepared JSON rows: rows={len(prepared)}")
    if prepared:
        _debug(f"First prepared row sample: {prepared[0]}")
    return prepared


def _fallback_summary_text(summary, worst_machines, high_break_machines, high_stop_machines, high_energy_machines=None):
    _debug("Generating fallback summary text")
    department_name = _department_label(summary.get("Department"))
    return "\n".join(
        [
            "1. Executive Summary",
            f"{department_name} report analysed for {summary.get('Total Machines', 0)} machines / rows.",
            f"Total production: {summary.get('Total Production', 0)} kg. Total target: {summary.get('Total Target Kgs', 0)} kg. Total energy: {summary.get('Total Energy', 0)}.",
            "",
            "2. Critical Machine Attention Required",
            f"Critical machines: {summary.get('Critical Machines', 0)}. Low machines: {summary.get('Low Machines', 0)}.",
            "",
            "3. Major Production Deviations",
            f"Production / efficiency attention machines: {worst_machines}.",
            "",
            "4. Break / Quality Observation",
            f"High break machines: {high_break_machines}.",
            "",
            "5. Stoppage Observation",
            f"High stoppage machines: {high_stop_machines}.",
            "",
            "6. Energy Observation",
            f"High energy machines: {high_energy_machines or []}.",
            "",
            "7. Recommended Corrective Actions",
            "Review attention machines first, verify count setting, stop reason, utilization, break source, energy load, and maintenance condition.",
        ]
    )


def _chart_value(row, key):
    value = row.get(key)
    if value is None:
        return None
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    return round(number, 2)


def _chart_points(rows, metric, limit=8, absolute=False):
    points = []
    for row in rows:
        value = _chart_value(row, metric)
        if value is None:
            continue
        points.append(
            {
                "label": str(row.get("Machine", "")),
                "value": abs(value) if absolute else value,
                "status": row.get("Status", ""),
            }
        )
    return points[:limit]


def _build_dynamic_charts(worst_machines, high_break_machines, high_stop_machines, high_energy_machines):
    charts = []

    production_points = _chart_points(worst_machines, "Kg Deviation", absolute=True)
    if production_points:
        charts.append(
            {
                "id": "production_loss",
                "title": "Production Loss",
                "subtitle": "Largest target shortfalls by machine",
                "metric": "Kg loss",
                "color": "#ef4444",
                "data": production_points,
            }
        )

    break_points = _chart_points(high_break_machines, "Total Breaks")
    if break_points:
        charts.append(
            {
                "id": "breaks",
                "title": "Breaks",
                "subtitle": "Machines with highest break counts",
                "metric": "Breaks",
                "color": "#f59e0b",
                "data": break_points,
            }
        )

    stop_points = _chart_points(high_stop_machines, "Stop Time")
    if stop_points:
        charts.append(
            {
                "id": "stoppage",
                "title": "Stoppage",
                "subtitle": "Highest stop / idle time",
                "metric": "Hours",
                "color": "#6366f1",
                "data": stop_points,
            }
        )

    energy_points = _chart_points(high_energy_machines or [], "Energy")
    if energy_points:
        charts.append(
            {
                "id": "energy",
                "title": "Energy",
                "subtitle": "Highest energy consuming machines",
                "metric": "kWh",
                "color": "#0ea5e9",
                "data": energy_points,
            }
        )

    if not charts:
        generic_points = _chart_points(worst_machines, "Production") or _chart_points(high_energy_machines or [], "Netweight")
        if generic_points:
            charts.append(
                {
                    "id": "production",
                    "title": "Production",
                    "subtitle": "Available production values",
                    "metric": "Value",
                    "color": "#10b981",
                    "data": generic_points,
                }
            )

    return charts[:4]


def _prepare_comparison_rows(rows, column_labels=None):
    column_labels = column_labels or {}
    prepared = []
    for index, row in enumerate(rows):
        label = str(_pick(row, "comparison", "machine", "metric", default=f"Row {index + 1}"))
        metric = str(_pick(row, "metric", default="")).strip()
        left = _optional_number(row, "left", "base")
        right = _optional_number(row, "right")
        diff = _optional_number(row, "diff")

        targets = []
        for key, value in row.items():
            if str(key).startswith("target_"):
                target_value = _number(value)
                target_label = str(column_labels.get(key) or str(key).replace("_", " ").title())
                targets.append({"Target": target_label, "Value": round(target_value, 2)})

        if diff is None and left is not None and right is not None:
            diff = left - right

        if targets and left is not None:
            for target in targets:
                target_diff = left - target["Value"]
                prepared.append(
                    {
                        "Label": f"{label} vs {target['Target']}",
                        "Metric": metric,
                        "Left": round(left, 2),
                        "Right": target["Value"],
                        "Diff": round(target_diff, 2),
                        "Abs Diff": round(abs(target_diff), 2),
                        "Targets": [],
                    }
                )
            continue

        prepared.append(
            {
                "Label": label,
                "Metric": metric,
                "Left": round(left, 2) if left is not None else None,
                "Right": round(right, 2) if right is not None else None,
                "Diff": round(diff, 2) if diff is not None else None,
                "Abs Diff": round(abs(diff), 2) if diff is not None else None,
                "Targets": targets,
            }
        )
    return prepared


def _is_meaningful_diff(value):
    if value is None:
        return False
    try:
        return abs(float(value)) >= 0.01
    except (TypeError, ValueError):
        return False


def _comparison_point_label(row, include_label=True):
    parts = []
    if include_label and row.get("Label"):
        parts.append(str(row["Label"]))
    if row.get("Metric"):
        parts.append(str(row["Metric"]))
    return " - ".join(parts)[:48] or "Comparison"


def _build_comparison_charts(comparison_rows, left_label="Left", right_label="Right", compare_mode=""):
    rows_with_diff = [row for row in comparison_rows if _is_meaningful_diff(row.get("Abs Diff"))]
    if not rows_with_diff:
        return []

    charts = []
    sorted_rows = sorted(rows_with_diff, key=lambda row: row["Abs Diff"], reverse=True)
    aggregate_mode = str(compare_mode or "").lower() == "many_to_many" or len({row.get("Label") for row in rows_with_diff}) == 1

    diff_points = []
    paired_points = []
    signed_points = []
    for row in sorted_rows:
        abs_diff = row.get("Abs Diff")
        if not _is_meaningful_diff(abs_diff):
            continue
        label = _comparison_point_label(row, include_label=not aggregate_mode)
        diff_points.append(
            {
                "label": label,
                "value": abs_diff,
                "status": "Gap",
            }
        )
        if row.get("Left") is not None and row.get("Right") is not None:
            paired_points.append(
                {
                    "label": label,
                    "left": row["Left"],
                    "right": row["Right"],
                    "diff": row.get("Diff"),
                }
            )
        if row.get("Diff") is not None:
            signed_points.append(
                {
                    "label": label,
                    "value": row["Diff"],
                    "status": "Left higher" if row["Diff"] > 0 else "Right higher" if row["Diff"] < 0 else "Equal",
                }
            )

    charts.append(
        {
            "id": "comparison_top_gaps",
            "type": "bar",
            "title": "Biggest Gaps",
            "subtitle": (
                f"Highest average gaps between {left_label} and {right_label}"
                if aggregate_mode
                else "Largest absolute differences across selected comparison rows"
            ),
            "metric": "Difference",
            "color": "#8b5cf6",
            "data": diff_points[:8],
        }
    )

    if len(paired_points) >= 1:
        charts.append(
            {
                "id": "comparison_left_right",
                "type": "grouped_bar",
                "title": "Left vs Right",
                "subtitle": (
                    "Average values for the metrics with the biggest gaps"
                    if aggregate_mode
                    else "Actual values behind the biggest comparison gaps"
                ),
                "metric": "Value",
                "leftLabel": left_label or "Left",
                "rightLabel": right_label or "Right",
                "color": "#2563eb",
                "secondaryColor": "#10b981",
                "data": sorted(
                    paired_points,
                    key=lambda item: abs(float(item.get("diff") or 0)),
                    reverse=True,
                )[:8],
            }
        )

    metric_totals = {}
    metric_counts = {}
    for row in rows_with_diff:
        metric = str(row.get("Metric") or "Metric")
        metric_totals[metric] = metric_totals.get(metric, 0.0) + float(row.get("Abs Diff") or 0)
        metric_counts[metric] = metric_counts.get(metric, 0) + 1

    if len(metric_totals) > 1 and not aggregate_mode:
        metric_points = [
            {
                "label": metric[:36],
                "value": round(total, 2),
                "status": f"{metric_counts.get(metric, 0)} rows",
            }
            for metric, total in metric_totals.items()
        ]
        charts.append(
            {
                "id": "comparison_metric_gap",
                "type": "bar",
                "title": "Gap by Metric",
                "subtitle": "Total absolute difference grouped by metric",
                "metric": "Total gap",
                "color": "#f59e0b",
                "data": sorted(metric_points, key=lambda item: item["value"], reverse=True)[:8],
            }
        )

    if len(signed_points) >= 2:
        charts.append(
            {
                "id": "comparison_direction",
                "type": "signed_bar",
                "title": "Who Is Higher",
                "subtitle": f"Positive means {left_label} is higher, negative means {right_label} is higher",
                "metric": "Signed diff",
                "color": "#0ea5e9",
                "data": sorted(
                    signed_points,
                    key=lambda item: abs(float(item.get("value") or 0)),
                    reverse=True,
                )[:8],
            }
        )

    for chart in charts:
        chart["selection_reason"] = "Selected because these comparison rows have measurable differences."

    return charts[:4]


def _comparison_analysis_html(analysis, comparison_rows):
    top_rows = sorted(
        [row for row in comparison_rows if _is_meaningful_diff(row.get("Abs Diff"))],
        key=lambda row: row["Abs Diff"],
        reverse=True,
    )[:10]
    return "\n".join(
        [
            _analysis_text_to_html(analysis),
            _records_to_html_table(
                "Top Comparison Differences",
                top_rows,
                ["Label", "Metric", "Left", "Right", "Diff", "Abs Diff"],
            ),
        ]
    )


def _fallback_comparison_summary_text(summary, comparison_rows):
    top_rows = sorted(
        [row for row in comparison_rows if _is_meaningful_diff(row.get("Abs Diff"))],
        key=lambda row: row["Abs Diff"],
        reverse=True,
    )[:5]
    left_label = summary.get("Left Label") or "Left"
    right_label = summary.get("Right Label") or "Right"
    plain_gaps = []
    for row in top_rows:
        diff = row.get("Diff")
        if diff is None:
            direction = "differs"
        elif diff > 0:
            direction = f"{left_label} is higher"
        elif diff < 0:
            direction = f"{right_label} is higher"
        else:
            direction = "both sides are equal"
        plain_gaps.append(
            f"{row.get('Metric', 'Metric')}: {direction} by {row.get('Abs Diff', 0)}"
        )

    positive_rows = [row for row in top_rows if (row.get("Diff") or 0) > 0]
    negative_rows = [row for row in top_rows if (row.get("Diff") or 0) < 0]
    positive_metrics = ", ".join(str(row.get("Metric", "")) for row in positive_rows[:3]) or "None"
    negative_metrics = ", ".join(str(row.get("Metric", "")) for row in negative_rows[:3]) or "None"

    return "\n".join(
        [
            "1. Executive Summary",
            f"- {summary.get('Department', 'Preparatory')} comparison analysed: {summary.get('Compared Rows', 0)} rows.",
            f"- Meaningful differences found: {summary.get('Meaningful Differences', 0)}.",
            f"- Largest gap: {summary.get('Largest Difference', 0)}.",
            "",
            "2. Major Comparison Gaps",
            *(f"- {gap}" for gap in plain_gaps[:5]),
            *([] if plain_gaps else ["- No meaningful differences were found."]),
            "",
            "3. Operational Interpretation",
            f"- {left_label} higher metrics: {positive_metrics}.",
            f"- {right_label} higher metrics: {negative_metrics}.",
            "- Focus on the largest gaps first; ignore zero-difference metrics.",
            "",
            "4. Corrective Priorities",
            "- Check machine settings and stoppage history for the top gap metrics.",
            "- Compare operating speed, utilization, and break reasons between both sides.",
            "- Use the better-performing side as the benchmark.",
            "",
            "5. Final Management Remarks",
            "- The comparison shows where performance differs most clearly.",
            "- Action should start from the top gap chart and top difference table.",
        ]
    )


def generate_comparison_ai_summary(summary, comparison_rows):
    _debug(f"Calling Groq comparison AI summary: model={GROQ_MODEL}, rows={len(comparison_rows)}")
    if not GROQ_API_KEY:
        raise ValueError("GROQ_API_KEY environment variable is not set")

    prompt = f"""
You are an expert spinning mill preparatory process analyst.

Create a short management analysis for the selected report comparison data.

Use only the provided data. Do not invent machine numbers, metrics, or values.
Return the final report only. Do not include planning notes, markdown tables, placeholders, prepared-by lines, or approvals.
Use plain ASCII punctuation and normal spaces.

COMPARISON SUMMARY:
{summary}

COMPARISON ROWS:
{comparison_rows[:30]}

Report format:
1. Executive Summary
2. Biggest Comparison Gaps
3. Operational Interpretation
4. Corrective Priorities
5. Final Management Remarks

Output style:
- Use only short bullet points under each section.
- Do not write paragraph blocks.
- Every content line under a heading must start with "- ".
- Mention metric names and comparison labels where required.
- Keep each bullet under 18 words.
"""

    request = urllib.request.Request(
        GROQ_RESPONSES_URL,
        data=json.dumps({"model": GROQ_MODEL, "input": prompt}).encode("utf-8"),
        headers={
            "Authorization": f"Bearer {GROQ_API_KEY}",
            "Accept": "application/json",
            "Content-Type": "application/json",
            "User-Agent": "Gurutex-AI-Report/1.0",
        },
        method="POST",
    )
    with urllib.request.urlopen(request, timeout=60) as response:
        _debug(f"Groq comparison response status={getattr(response, 'status', 'unknown')}")
        payload = json.loads(response.read().decode("utf-8") or "{}")

    if payload.get("output_text"):
        return _force_bullets_under_headings(_clean_ai_text(str(payload["output_text"])))

    output = payload.get("output") or []
    text_parts = []
    for item in output:
        for content in item.get("content") or []:
            if content.get("text"):
                text_parts.append(str(content["text"]))
    return _force_bullets_under_headings(_clean_ai_text("\n".join(text_parts).strip()))


def analyze_comparison_report(payload):
    metadata = payload.get("metadata") or {}
    rows = payload.get("rows") or []
    comparison_rows = _prepare_comparison_rows(rows, metadata.get("compare_column_labels") or {})
    diff_values = [row["Abs Diff"] for row in comparison_rows if _is_meaningful_diff(row.get("Abs Diff"))]
    summary = {
        "Report Date": metadata.get("from_date", ""),
        "To Date": metadata.get("to_date", ""),
        "Shift": metadata.get("shift", ""),
        "Mill": metadata.get("mill", ""),
        "Department": _department_label(metadata.get("department", "")),
        "Analysis Mode": "Comparison",
        "Compare Mode": metadata.get("compare_mode", ""),
        "Left Label": metadata.get("compare_left_label", ""),
        "Right Label": metadata.get("compare_right_label", ""),
        "Compared Rows": len(comparison_rows),
        "Meaningful Differences": len(diff_values),
        "Compared Metrics": len({row.get("Metric") for row in comparison_rows if row.get("Metric")}),
        "Largest Difference": round(max(diff_values), 2) if diff_values else 0,
        "Average Difference": round(sum(diff_values) / len(diff_values), 2) if diff_values else 0,
        "Generated At": datetime.now().strftime("%d-%m-%Y %I:%M %p"),
    }
    charts = _build_comparison_charts(
        comparison_rows,
        metadata.get("compare_left_label", "Left"),
        metadata.get("compare_right_label", "Right"),
        metadata.get("compare_mode", ""),
    )

    try:
        analysis = generate_comparison_ai_summary(summary, comparison_rows)
    except (urllib.error.HTTPError, urllib.error.URLError, TimeoutError, ValueError, KeyError) as exc:
        error_detail = _describe_url_error(exc)
        _debug(f"Comparison AI summary failed, using fallback: {type(exc).__name__}: {error_detail}")
        analysis = _fallback_comparison_summary_text(summary, comparison_rows)

    return {
        "summary": summary,
        "analysis": analysis,
        "analysis_html": _comparison_analysis_html(analysis, comparison_rows),
        "worst_machines": [],
        "high_break_machines": [],
        "high_stop_machines": [],
        "high_energy_machines": [],
        "comparison_rows": comparison_rows,
        "charts": charts,
    }


def analyze_filtered_report(payload):
    metadata = payload.get("metadata") or {}
    rows = payload.get("rows") or []
    _debug(
        "analyze_filtered_report received: "
        f"department={metadata.get('department', '')}, rows={len(rows)}, "
        f"visible_columns={metadata.get('visible_columns', [])}"
    )
    if str(metadata.get("analysis_mode", "")).lower() == "comparison":
        return analyze_comparison_report(payload)

    if not rows:
        _debug("No rows received for analysis")
        analysis = "No filtered report rows were received for analysis."
        return {
            "summary": {},
            "analysis": analysis,
            "analysis_html": _build_analysis_html(analysis, [], [], []),
            "worst_machines": [],
            "high_break_machines": [],
            "high_stop_machines": [],
        }

    department = str(metadata.get("department", "") or "")
    prepared = _prepare_json_rows(rows)
    total_target = _present_sum(prepared, "Tgt Kgs")
    total_actual = _present_sum(prepared, "Act Kgs")
    total_production = _present_sum(prepared, "Production") or total_actual
    total_deviation = _present_sum(prepared, "Kg Deviation")
    total_energy = _present_sum(prepared, "Energy")
    total_breaks = _present_sum(prepared, "Total Breaks")
    total_stop_time = _present_sum(prepared, "Stop Time")
    summary = {
        "Report Date": metadata.get("from_date", ""),
        "To Date": metadata.get("to_date", ""),
        "Shift": metadata.get("shift", ""),
        "Mill": metadata.get("mill", ""),
        "Department": _department_label(department),
        "Visible Columns": ", ".join(str(column) for column in metadata.get("visible_columns", [])[:20]),
        "Total Machines": len(prepared),
        "Total Target Kgs": round(total_target, 2),
        "Total Actual Kgs": round(total_actual, 2),
        "Total Production": round(total_production, 2),
        "Total Kg Deviation": round(total_deviation, 2),
        "Total Kg Deviation %": round((total_deviation / total_target * 100) if total_target else 0, 2),
        "Average PEffi": _present_average(prepared, "PEffi"),
        "Average UtilPct": _present_average(prepared, "UtilPct"),
        "Total Breaks": round(total_breaks, 2),
        "Total Stop Time": round(total_stop_time, 2),
        "Total Energy": round(total_energy, 2),
        "Critical Machines": sum(1 for row in prepared if row["Status"] == "Critical"),
        "Low Machines": sum(1 for row in prepared if row["Status"] == "Low"),
        "Above Target Machines": sum(1 for row in prepared if row["Status"] == "Above Target"),
        "Generated At": datetime.now().strftime("%d-%m-%Y %I:%M %p"),
    }
    if any(row.get("Kg Deviation %") is not None for row in prepared):
        worst_machines = sorted(
            prepared,
            key=lambda row: row["Kg Deviation %"] if row.get("Kg Deviation %") is not None else 999999,
        )[:5]
    elif any(row.get("UtilPct") is not None or row.get("PEffi") is not None for row in prepared):
        worst_machines = sorted(
            prepared,
            key=lambda row: (
                row["UtilPct"] if row.get("UtilPct") is not None else 999999,
                row["PEffi"] if row.get("PEffi") is not None else 999999,
            ),
        )[:5]
    elif any(row.get("Production") is not None for row in prepared):
        worst_machines = sorted(
            prepared,
            key=lambda row: row["Production"] if row.get("Production") is not None else 999999,
        )[:5]
    else:
        worst_machines = []
    high_break_machines = sorted(
        [row for row in prepared if row.get("Total Breaks", 0) > 0],
        key=lambda row: row["Total Breaks"],
        reverse=True,
    )[:5]
    high_stop_machines = sorted(
        [row for row in prepared if row.get("Stop Time") is not None],
        key=lambda row: row["Stop Time"],
        reverse=True,
    )[:5]
    high_energy_machines = sorted(
        [row for row in prepared if row.get("Energy") is not None],
        key=lambda row: row["Energy"],
        reverse=True,
    )[:5]
    _debug(f"Filtered report summary built: {summary}")

    try:
        analysis = generate_ai_summary(
            summary,
            worst_machines,
            high_break_machines,
            high_stop_machines,
            department=department,
            high_energy_machines=high_energy_machines,
        )
    except (urllib.error.HTTPError, urllib.error.URLError, TimeoutError, ValueError, KeyError) as exc:
        error_detail = _describe_url_error(exc)
        _debug(f"AI summary failed, using fallback: {type(exc).__name__}: {error_detail}")
        analysis = _fallback_summary_text(
            summary,
            worst_machines,
            high_break_machines,
            high_stop_machines,
            high_energy_machines,
        )
        analysis += f"\n\nAI service note: {error_detail}"

    _debug(f"Analysis complete: chars={len(analysis)}")
    charts = _build_dynamic_charts(
        worst_machines,
        high_break_machines,
        high_stop_machines,
        high_energy_machines,
    )
    return {
        "summary": summary,
        "analysis": analysis,
        "analysis_html": _build_analysis_html(
            analysis,
            worst_machines,
            high_break_machines,
            high_stop_machines,
            high_energy_machines,
        ),
        "worst_machines": worst_machines,
        "high_break_machines": high_break_machines,
        "high_stop_machines": high_stop_machines,
        "high_energy_machines": high_energy_machines,
        "charts": charts,
    }


# =========================
# CREATE TEXT REPORT
# =========================

def create_text_report(df, summary, ai_summary):
    _debug(f"Creating text report: output={OUTPUT_FILE}, rows={len(df)}, ai_chars={len(ai_summary)}")
    pd = _import_pandas()
    low_production_df = df.sort_values("Kg Deviation %").head(5)

    high_break_df = df.sort_values(
        "Sliver Break",
        ascending=False
    ).head(5)

    if "Stop Time" in df.columns:
        high_stop_df = df.sort_values(
            "Stop Time",
            ascending=False
        ).head(5)
    else:
        high_stop_df = pd.DataFrame()

    with open(OUTPUT_FILE, "w", encoding="utf-8") as f:
        f.write("=" * 90 + "\n")
        f.write("AI DAILY CARDING DEVIATION REPORT\n")
        f.write("=" * 90 + "\n\n")

        f.write("SUMMARY\n")
        f.write("-" * 90 + "\n")

        for key, value in summary.items():
            f.write(f"{key}: {value}\n")

        f.write("\n\n")

        f.write("AI MANAGEMENT SUMMARY\n")
        f.write("-" * 90 + "\n")
        f.write(ai_summary)
        f.write("\n\n")

        f.write("TOP LOW PRODUCTION MACHINES\n")
        f.write("-" * 90 + "\n")
        f.write(low_production_df.to_string(index=False))
        f.write("\n\n")

        f.write("HIGH SLIVER BREAK MACHINES\n")
        f.write("-" * 90 + "\n")
        f.write(high_break_df.to_string(index=False))
        f.write("\n\n")

        f.write("HIGH STOPPAGE MACHINES\n")
        f.write("-" * 90 + "\n")

        if not high_stop_df.empty:
            f.write(high_stop_df.to_string(index=False))
        else:
            f.write("Stop Time column not available.")

        f.write("\n\n")

        f.write("FULL MACHINE DEVIATION DATA\n")
        f.write("-" * 90 + "\n")
        f.write(df.to_string(index=False))

    print("Text report generated successfully")
    print("File:", OUTPUT_FILE)
    _debug(f"Text report written: {OUTPUT_FILE}")


# =========================
# MAIN
# =========================

def main():
    _debug("Starting test3.py main")
    if len(sys.argv) > 1 and sys.argv[1] == "--json":
        if len(sys.argv) < 3:
            print('Usage: python test3.py --json "C:\\path\\to\\frontend-payload.json"')
            sys.exit(1)

        payload_path = Path(sys.argv[2])
        _debug(f"Loading frontend JSON payload: {payload_path}")
        if not payload_path.exists():
            print(f"Frontend JSON payload not found: {payload_path.resolve()}")
            sys.exit(1)

        with payload_path.open("r", encoding="utf-8") as payload_file:
            result = analyze_filtered_report(json.load(payload_file))
        print(json.dumps(result, indent=2, ensure_ascii=False))
        return

    input_file = sys.argv[1] if len(sys.argv) > 1 else os.getenv("CARDING_INPUT_FILE", INPUT_FILE)
    _debug(f"Using input file: {input_file}")
    try:
        df, report_date, shift, mill = read_carding_file(input_file)
    except FileNotFoundError as exc:
        if len(sys.argv) > 1 or os.getenv("CARDING_INPUT_FILE"):
            print(exc)
            sys.exit(1)

        print(
            "No XLS input file was found. This is OK for frontend AI Analyze.\n"
            "Frontend mode sends table rows to FastAPI, and FastAPI calls "
            "test3.analyze_filtered_report(payload) directly.\n"
            'For direct XLS testing, run: python test3.py "C:\\path\\to\\report.xls"\n'
            'For direct frontend-payload testing, run: python test3.py --json "C:\\path\\to\\payload.json"'
        )
        return

    df = prepare_data(df)

    summary = build_summary(df, report_date, shift, mill)

    worst_machines, high_break_machines, high_stop_machines = build_ai_input(df)

    ai_summary = generate_ai_summary(
        summary,
        worst_machines,
        high_break_machines,
        high_stop_machines,
    )

    create_text_report(df, summary, ai_summary)
    _debug("test3.py main completed")


if __name__ == "__main__":
    main()
