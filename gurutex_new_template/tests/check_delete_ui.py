"""Run a real browser delete against an isolated inventory database."""
import os
import sys
import tempfile
import threading
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
os.environ['DB_ENGINE'] = 'sqlite'
import app
from werkzeug.serving import make_server
from playwright.sync_api import sync_playwright

with tempfile.TemporaryDirectory() as directory:
    os.environ['SQLITE_PATH'] = str(Path(directory) / 'test.db')
    app.initialize()
    client = app.app.test_client()
    client.post('/api/materials', json=dict(name='Test', brand='Test', variety='Test', price=1, average_weight=1))
    server = make_server('127.0.0.1', 0, app.app)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            page = browser.new_page()
            errors = []
            page.on('pageerror', lambda error: errors.append(str(error)))
            page.goto(f'http://127.0.0.1:{server.server_port}')
            page.locator('nav [data-page=materials]').click()
            page.locator('.delete-entry').click()
            page.locator('.alert-cancel').click()
            assert len(client.get('/api/data').json['materials']) == 1
            page.locator('.delete-entry').click()
            with page.expect_response(lambda response: response.request.method == 'DELETE') as result:
                page.locator('.alert-accept').click()
            assert result.value.status == 200
            assert client.get('/api/data').json['materials'] == []
            client.post('/api/products', json=dict(name='Yarn', count='56PC', variety='PC', unit='B MILL LOT NO.390', lot='390', cones_per_bag=32, cone_weight=1.875, price=218))
            pid = client.get('/api/data').json['products'][0]['id']
            client.post('/api/production', json=dict(product_id=pid, date='2026-09-12', type='opening', bags=187, cones=326))
            client.post('/api/production', json=dict(product_id=pid, date='2026-09-14', type='production', bags=10, cones=16))
            page.reload()
            page.locator('nav [data-page=production]').click()
            page.locator('.delete-entry').first.click()
            with page.expect_response(lambda response: response.request.method == 'DELETE') as result:
                page.locator('.alert-accept').click()
            assert result.value.status == 200
            remaining = client.get('/api/data').json
            assert len(remaining['production']) == 1
            assert remaining['product_stock'][0]['workbook_bags'] == 187
            assert not errors, errors
            browser.close()
            print('PASS: cancel preserves entry; confirm deletes entry.')
    finally:
        server.shutdown()
