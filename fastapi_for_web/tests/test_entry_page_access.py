from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.api.v1.api import api_router
from app.user_api.core.security import create_access_token
from app.user_api.db.models import Base, MisRecord, Role, RolePermission, User
from app.user_api.db.session import get_db


def test_scoped_entry_workflows_and_permission_changes():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        for role in ("super_admin", "user"):
            db.add(Role(name=role, label=role))
        admin = User(username="admin", role="super_admin", password_hash="unused")
        operator = User(username="operator", role="user", password_hash="unused")
        db.add_all([admin, operator, RolePermission(role_name="user", page_path="/mis", can_access=True)])
        db.add(MisRecord(kind="genset_details", payload='{"date":"2026-12-18"}'))
        db.commit()
        operator_id = operator.id
        admin_headers = {"Authorization": "Bearer " + create_access_token(admin)}
        staff_headers = {"Authorization": "Bearer " + create_access_token(operator)}

    app = FastAPI()
    app.include_router(api_router)

    def session():
        with Session(engine) as db:
            yield db

    app.dependency_overrides[get_db] = session
    client = TestClient(app)
    pages = client.get("/rbac/pages", headers=admin_headers).json()

    def assign(*allowed):
        permissions = [{"page_path": p["path"], "can_access": p["path"] in allowed} for p in pages]
        response = client.put(f"/rbac/users/{operator_id}/permissions", headers=admin_headers,
                              json={"permissions": permissions, "data_scopes": []})
        assert response.status_code == 200, response.text

    water = "/mis?tab=water_consumption"
    dashboard = "/yarn-dashboard"
    day = "2026-12-18"
    assign(water)
    assert client.get("/auth/me", headers=staff_headers).json()["allowed_pages"] == [water]
    assert client.get("/mis/water-consumption-fields", headers=staff_headers).status_code == 200
    saved = client.post("/mis/records", headers=staff_headers,
                        json={"kind": "water_consumption", "data": {"date": day, "back_wash": 5}})
    assert saved.status_code == 201, saved.text
    assert [r["kind"] for r in client.get("/mis/records", headers=staff_headers).json()["data"]] == ["water_consumption"]
    for route in ["/rbac/pages", "/mis/yarnstock/records", "/mis/vans", "/ultimo/dashboard",
                  "/mss/auto-coner-summary", "/live-machine/api/live/summary", "/yarn-dashboard?day=" + day]:
        assert client.get(route, headers=staff_headers).status_code == 403, route
    assert client.delete("/mis/records/1", headers=staff_headers).status_code == 403
    assert client.put("/mis/records/1", headers=staff_headers, json={"kind": "water_consumption", "data": {"date": day}}).status_code == 403
    assert client.post("/mis/water-consumption-fields", headers=staff_headers, json={"label": "New"}).status_code == 403
    mills = "/mis/mill-eb-fields"
    readings = f"/mis/mill-wise-eb/{day}"
    assign("/mis?tab=mill_eb_master")
    mill = client.post(mills, headers=staff_headers, json={"label": "Test Mill"})
    assert mill.status_code == 201, mill.text
    field = mill.json()
    mill_url = f"{mills}/{field['id']}"
    entry = {"mill": field["key"], "eb": 12.5}
    assign("/mis?tab=eb_details")
    assert client.get(mills, headers=staff_headers).status_code == 200
    assert client.delete(mill_url, headers=staff_headers).status_code == 403
    assert client.put(readings, headers=staff_headers, json=[entry]).status_code == 200
    for active in (False, True):
        assert client.put(mill_url, headers=admin_headers, json={"label": "Test Mill", "active": active}).status_code == 200
        assert client.put(readings, headers=staff_headers, json=entry).status_code == (200 if active else 409)
    assert client.delete(mill_url, headers=admin_headers).status_code == 200
    assert client.put(readings, headers=staff_headers, json=entry).status_code == 409
    assert client.get(readings, headers=staff_headers).json() == {field["key"]: 12.5}
    assign("/mis?tab=van_master")
    van = client.post("/mis/vans", headers=staff_headers, json={"name": "Bus A", "rate_per_km": 10})
    assert van.status_code == 201
    path = f"/mis/vans/{van.json()['id']}"
    assign("/mis?tab=van_reports")
    assert client.delete(path, headers=staff_headers).status_code == 403
    report = client.post("/mis/records", headers=staff_headers, json={
        "kind": "van_reports", "data": {"date": day, "rows": [{"vehicle": "Bus A", "rate_per_km": 10, "km": 5}]}
    })
    assert report.status_code == 201, report.text
    assign("/mis?tab=van_master")
    assert client.delete(path, headers=staff_headers).status_code == 204
    assert client.delete(path, headers=staff_headers).status_code == 404
    assert client.get("/mis/vans", headers=staff_headers).json() == []
    assign("/mis?tab=van_reports")
    assert client.get("/mis/records", headers=staff_headers).json()["data"][0]["data"] == report.json()["data"]

    waste = "/mis/waste-master"
    assign("/mis?tab=waste_details")
    assert client.delete(waste + "/FS?section=nn", headers=staff_headers).status_code == 403
    assign("/mis?tab=waste_master")
    rename = client.put(waste + "/FS", headers=staff_headers, json={"label": "Fibre", "section": "nn"})
    assert rename.status_code == 200
    fields = {s["key"]: s["types"][0] for s in rename.json()}
    assert fields["nn"] == {"key": "FS", "label": "Fibre"}
    assert fields["new_vvp"]["label"] == "FS"
    assert client.put(waste + "/FS", headers=staff_headers, json={"label": "sweep", "section": "nn"}).status_code == 409
    reading = client.post("/mis/records", headers=admin_headers, json={
        "kind": "waste_details", "data": {"date": day, "nn|FS|waste": 0}})
    assert reading.status_code == 201
    assert client.delete(waste + "/FS?section=nn", headers=staff_headers).status_code == 409
    assert client.delete(waste + "/FS?section=new_vvp", headers=staff_headers).status_code == 200
    section = client.post(waste, headers=staff_headers, json={"label": "Test section"}).json()["key"]
    field = client.post(waste, headers=staff_headers, json={"label": "Test type", "section": section}).json()["key"]
    assert client.delete(f"{waste}/{section}", headers=staff_headers).status_code == 409
    assert client.put(f"{waste}/{section}", headers=staff_headers, json={"label": "Renamed"}).json()[-1]["label"] == "Renamed"
    assert client.delete(f"{waste}/{field}?section={section}", headers=staff_headers).status_code == 200
    assert client.delete(f"{waste}/{section}", headers=staff_headers).status_code == 200
    product = client.post("/mis/yarnstock/records", headers=admin_headers, json={"kind": "product_master", "data": {
        "name": "Yarn", "count": "40s", "lot": "A", "unit": "Mill 1", "cones_per_bag": 20, "cone_weight": 2, "price": 100,
    }}).json()
    common = {"date": day, "product_id": product["id"]}
    batch = [
        {"kind": "production", "data": {**common, "bags": 5}},
        {"kind": "godown_receipt", "data": {**common, "bags": 2}},
        {"kind": "godown_dispatch", "data": {**common, "bags": 1}},
    ]
    assert client.post("/mis/yarnstock/records/batch", headers=admin_headers, json=batch).status_code == 201
    history_url = dashboard + "/history?start=2026-12-18&end=2026-12-18"
    assert client.get(history_url, headers=staff_headers).status_code == 403
    assign(water, dashboard)
    result = client.get(dashboard + "?day=" + day, headers=staff_headers)
    assert result.status_code == 200
    report = result.json()
    assert {r["location"]: r["bags"] for r in report["stock"]} == {"Mill 1": 3, "Godown": 2}
    assert sum(r["weight"] for r in report["stock"]) == 200
    assert [entry["bags"] for entry in report["movements"] if entry["type"] == "Dispatch"] == [1]
    assert client.get(dashboard + "?day=2026-12-17", headers=staff_headers).json()["stock"] == []
    assert client.get("/mis/yarnstock/records", headers=staff_headers).status_code == 403
    for entry_day, qty in [("2026-12-16", 30), ("2026-12-17", 0), (day, 10), (day, 2)]:
        response = client.post("/mis/records", headers=admin_headers, json={
            "kind": "mis_production", "data": {"date": entry_day, "mill": "Mill 1", "count": "40s", "production": qty}
        })
        assert response.status_code == 201, response.text
    result = client.get(history_url, headers=staff_headers)
    assert result.status_code == 200
    history = result.json()
    assert history["previous"] == "2026-12-17"
    by_day = {r["day"]: r for r in history["observations"]}
    assert set(by_day) == {"2026-12-17", day}
    assert by_day[day]["production"] == 12 and by_day[day]["dispatch"] == 1
    assert by_day["2026-12-17"]["production"] == 0 and "dispatch" not in by_day["2026-12-17"]
    assign()
    assert client.get("/mis/records", headers=staff_headers).status_code == 403
    assert client.get(dashboard + "?day=" + day, headers=admin_headers).status_code == 200
    engine.dispose()
