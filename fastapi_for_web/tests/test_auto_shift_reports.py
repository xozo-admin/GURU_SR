from app.services.auto_shift_reports import _missing_expected_machines, _shift_summary


def test_b_mill_finisher_requires_both_machines() -> None:
    rows = [{"Machine_Number": "DF01", "Act_Kgs": 992.0}]

    assert _missing_expected_machines("Automation_System_Unit2", "DF", rows) == ["DF02"]


def test_b_mill_finisher_total_sums_both_machines() -> None:
    rows = [
        {"Machine_Number": "DF01", "Act_Kgs": 992.0},
        {"Machine_Number": "DF02", "Act_Kgs": 966.1},
    ]

    assert _missing_expected_machines("Automation_System_Unit2", "DF", rows) == []
    assert _shift_summary(rows)["total_production"] == "1,958.1"


def test_preparatory_downtime_sums_stop_pf_and_idle_time() -> None:
    rows = [
        {
            "Machine_Number": "DF01",
            "Act_Kgs": 992.0,
            "Stop_Time": "01:15",
            "PF_Time": "00:10",
            "Idle_Time": "00:49",
        },
        {
            "Machine_Number": "DF02",
            "Act_Kgs": 966.1,
            "Stop_Time": "01:26",
            "PF_Time": "00:00",
            "Idle_Time": "00:38",
        },
    ]

    assert _shift_summary(rows)["highest_downtime"] == "DF01 - 134"


def test_breaker_finisher_and_speed_frame_downtime_use_stop_time_only() -> None:
    rows = [
        {
            "Machine_Number": "SL01",
            "Stop_Time": "00:30",
            "PF_Time": "01:00",
            "Idle_Time": "01:00",
        },
        {
            "Machine_Number": "SL02",
            "Stop_Time": "00:45",
            "PF_Time": "00:00",
            "Idle_Time": "00:00",
        },
    ]

    for department in ("SL", "DF", "SF"):
        assert _shift_summary(rows, department)["highest_downtime"] == "SL02 - 45"
