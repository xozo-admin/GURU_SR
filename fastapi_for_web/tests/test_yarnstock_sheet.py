from datetime import date
from io import BytesIO

import pytest
from fastapi import HTTPException
from openpyxl import load_workbook
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.user_api.api.routes.yarnstock import (
    ProductionDayEntry, StockSheetExport, create_stock_batch, export_stock_sheet, save_production_day, stock_summary,
)
from app.user_api.db.models import MisRecord
from app.user_api.schemas.mis import MisRecordCreate


def entry(kind, **data):
    return MisRecordCreate(kind=kind, data=data)


def test_production_transfers_and_raw_stock_feed_the_dated_sheet():
    engine = create_engine("sqlite://")
    MisRecord.__table__.create(engine)
    with Session(engine) as db:
        product, material = create_stock_batch([
            entry("product_master", name="Yarn", count="56 PC", unit="B Mill", lot="390",
                  cones_per_bag=32, cone_weight=1.875, price=100),
            entry("materials", name="Cotton", brand="Mill", variety="COTTON",
                  average_weight=120, price=10),
        ], db).data
        create_stock_batch([
            entry("production", date="2026-11-30", product_id=product.id, bags=2, cones=""),
            entry("raw", date="2026-11-30", material_id=material.id, type="purchase", nos=8),
            entry("raw", date="2026-12-01", material_id=material.id, type="consumption", nos=3),
            entry("godown_stock", date="2026-12-01", product_id=product.id,
                  from_unit="B Mill", to_unit="Godown", bags=0, cones=16),
        ], db)
        before = stock_summary("2026-11-30", db)
        assert before["raw_stock"][0]["balance"] == 8
        assert len(before["product_stock"]) == 1
        after = stock_summary("2026-12-01", db)
        assert after["raw_stock"][0]["balance"] == 5
        mill, godown = sorted(after["product_stock"], key=lambda row: row["location"])
        assert (mill["workbook_bags"], mill["workbook_cones"]) == (1, 16)
        assert godown["equivalent"] == 0.5
        assert mill["weight"] + godown["weight"] == 120
        with pytest.raises(HTTPException):
            create_stock_batch([
                entry("production", date="2026-12-02", product_id=product.id, bags=1),
                entry("production", date="2026-12-02", product_id=-1, bags=2),
            ], db)
        assert stock_summary("2026-12-02", db)["product_stock"] == after["product_stock"]


def test_edit_production_day_updates_and_appends_atomically():
    engine = create_engine("sqlite://")
    MisRecord.__table__.create(engine)
    day = date(2026, 12, 26)
    with Session(engine) as db:
        product, = create_stock_batch([
            entry("product_master", name="Yarn", count="56 PC", unit="B Mill", lot="390",
                  cones_per_bag=32, cone_weight=1.875, price=100),
        ], db).data
        data = {"date": day.isoformat(), "product_id": product.id, "bags": 2}
        saved, = create_stock_batch([entry("production", **data)], db).data
        update = ProductionDayEntry(kind="production", id=saved.id, data={**data, "bags": 7})
        addition = ProductionDayEntry(kind="production", data=data)
        invalid = ProductionDayEntry(kind="production", data={**data, "product_id": -1})
        with pytest.raises(HTTPException):
            save_production_day(day, [update, addition, invalid], db)
        assert stock_summary(day.isoformat(), db)["product_stock"][0]["workbook_bags"] == 2
        updated, added = save_production_day(day, [update, addition], db).data
        assert updated.id == saved.id and updated.data["bags"] == 7
        assert added.id != saved.id and added.data["bags"] == 2
        assert db.query(MisRecord).filter_by(kind="production").count() == 2
        deletion = ProductionDayEntry(kind="production", id=saved.id, data={"date": day.isoformat()}, delete=True)
        with pytest.raises(HTTPException):
            save_production_day(day, [deletion, invalid], db)
        assert db.get(MisRecord, saved.id) is not None
        assert save_production_day(day, [deletion], db).data == []
        assert db.get(MisRecord, saved.id) is None
        assert db.get(MisRecord, added.id) is not None


def test_workbook_export_preserves_labels_and_literal_cell_values():
    request = StockSheetExport(report_date="2026-12-01", sections=[
        {"title": "GODOWN STOCK", "rows": [["Count", "Bag"], ["=example", "2"]]},
    ])
    sheet = load_workbook(BytesIO(export_stock_sheet(request).body)).active
    assert sheet.title == "Daily stock sheet"
    assert sheet["A5"].value == "=example"
    assert sheet["A5"].data_type == "s"


def test_daily_sheet_carries_godown_stock_and_keeps_mill_entries_date_specific():
    engine = create_engine("sqlite://")
    MisRecord.__table__.create(engine)
    with Session(engine) as db:
        product, material = create_stock_batch([
            entry("product_master", name="Yarn", count="56S PC", unit="A", lot="390",
                  cones_per_bag=32, cone_weight=1.875, price=100),
            entry("materials", name="Cotton", brand="A", variety="Cotton", average_weight=10, price=20),
        ], db).data
        for day, qty in [("2026-12-07", 50), ("2026-12-09", 80)]:
            create_stock_batch([
                entry("production", date=day, product_id=product.id, bags=qty),
                entry("raw", date=day, type="purchase", material_id=material.id, nos=qty),
                entry("godown_receipt", date=day, product_id=product.id, bags=qty),
            ], db)
        ninth = stock_summary(None, db, date(2026, 12, 9))
        assert ninth["entry_date"] == "2026-12-09"
        assert {row["location"]: row["workbook_bags"] for row in ninth["product_stock"]} == {"A": 0, "Godown": 130}
        assert [row["balance"] for row in ninth["raw_stock"]] == [130]
        assert [row["date"] for row in ninth["movements"]] == ["2026-12-09"]
        eighth = stock_summary(None, db, date(2026, 12, 8))
        assert [(row["location"], row["is_warehouse"], row["workbook_bags"]) for row in eighth["product_stock"]] == [("Godown", True, 50)]
        assert eighth["movements"] == []
        assert eighth["raw_stock_date"] == "2026-12-07"
        assert [row["balance"] for row in eighth["raw_stock"]] == [50]
        assert ninth["raw_stock_date"] == "2026-12-09"
        eleventh = stock_summary(None, db, date(2026, 12, 11))
        assert eleventh["raw_stock"] == ninth["raw_stock"]
        assert eleventh["raw_stock_date"] == "2026-12-09"
        sixth = stock_summary(None, db, date(2026, 12, 6))
        assert sixth["raw_stock"] == [] and sixth["raw_stock_date"] is None


def test_godown_receipts_and_dispatch_without_stock_entries():
    engine = create_engine("sqlite://")
    MisRecord.__table__.create(engine)
    with Session(engine) as db:
        product = create_stock_batch([
            entry("product_master", name="Yarn", count="58 PC", unit="B MILL", lot="344",
                  cones_per_bag=32, cone_weight=1.875, price=100)
        ], db).data[0]
        common = {"date": "2026-12-05", "product_id": product.id}
        dispatch = create_stock_batch([entry("godown_dispatch", **common, bags=9)], db).data[0]
        assert dispatch.data["bags"] == 9
        assert stock_summary(common["date"], db)["product_stock"] == []
        create_stock_batch([entry("godown_receipt", **common, bags=1, cones=16)], db)
        summary = stock_summary(common["date"], db)
        assert summary["yarn_stock"] == []
        assert [(row["location"], row["equivalent"]) for row in summary["product_stock"]] == [("Godown", 1.5)]
        create_stock_batch([entry("godown_dispatch", **common, bags=12)], db)
        assert stock_summary(common["date"], db) == summary

def test_full_godown_transfer_uses_existing_lot_balance_on_movement_date():
    engine = create_engine("sqlite://")
    MisRecord.__table__.create(engine)
    with Session(engine) as db:
        product = create_stock_batch([
            entry("product_master", name="Yarn", count="65 PC", unit="VVP", lot="550",
                  cones_per_bag=32, cone_weight=1.875, price=100)
        ], db).data[0]
        create_stock_batch([entry("production", date="2026-12-07", product_id=product.id, bags=50)], db)
        receipt = create_stock_batch([entry("godown_receipt", date="2026-12-09", product_id=product.id, bags=50)], db).data[0]
        assert receipt.data["from_unit"] == "VVP"
        for summary in (stock_summary(None, db, date(2026, 12, 9)), stock_summary("2026-12-09", db)):
            assert {row["location"]: row["equivalent"] for row in summary["product_stock"]} == {"VVP": 0, "Godown": 50}
