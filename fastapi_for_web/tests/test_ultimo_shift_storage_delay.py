from datetime import datetime

from app.services import ultimo_dashboard


def test_finished_shift_waits_until_ten_minutes_after_shift_two_starts(monkeypatch) -> None:
    monkeypatch.setattr(ultimo_dashboard, "SHIFT_REPORT_STORE_DELAY_MINUTES", 10)

    assert (
        ultimo_dashboard.finished_shift_ready_for_storage(
            2026071402,
            datetime(2026, 7, 14, 14, 9, 59),
        )
        == 0
    )
    assert (
        ultimo_dashboard.finished_shift_ready_for_storage(
            2026071402,
            datetime(2026, 7, 14, 14, 10),
        )
        == 2026071401
    )


def test_finished_shift_waits_until_ten_minutes_after_shift_three_starts(monkeypatch) -> None:
    monkeypatch.setattr(ultimo_dashboard, "SHIFT_REPORT_STORE_DELAY_MINUTES", 10)

    assert (
        ultimo_dashboard.finished_shift_ready_for_storage(
            2026071403,
            datetime(2026, 7, 14, 22, 10),
        )
        == 2026071402
    )


def test_shift_one_stores_previous_dates_shift_three(monkeypatch) -> None:
    monkeypatch.setattr(ultimo_dashboard, "SHIFT_REPORT_STORE_DELAY_MINUTES", 10)

    assert (
        ultimo_dashboard.finished_shift_ready_for_storage(
            2026071501,
            datetime(2026, 7, 15, 6, 10),
        )
        == 2026071403
    )
