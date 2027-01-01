from datetime import date

import pytest

from app.user_api.api.routes.mis import validate_data, validate_kind


def test_yarnstock_kinds_are_native_fastapi_contracts() -> None:
    assert validate_kind("product_master") == "product_master"
    assert validate_kind("yarn_stock") == "yarn_stock"
    assert validate_kind("godown_stock") == "godown_stock"


def test_yarn_stock_requires_date_mill_and_count() -> None:
    with pytest.raises(Exception):
        validate_data("yarn_stock", {"date": date.today().isoformat(), "mill": "", "count": ""})

    result = validate_data(
        "yarn_stock",
        {"date": date.today().isoformat(), "mill": "A MILL", "count": "56S PC", "opening_stock": 10, "receipt": 4, "issue": 3},
    )
    assert result["mill"] == "A MILL"
    assert result["closing_stock"] == 11


def test_product_master_requires_name() -> None:
    with pytest.raises(Exception):
        validate_data("product_master", {})
