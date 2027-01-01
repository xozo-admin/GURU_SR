import os
import tempfile
import unittest
from datetime import date, timedelta

os.environ['DB_ENGINE'] = 'sqlite'
import app as module


class InventoryTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        os.environ['SQLITE_PATH'] = os.path.join(self.temp.name, 'test.db')
        module.initialize()
        self.client = module.app.test_client()

    def tearDown(self):
        self.temp.cleanup()

    def post(self, kind, payload, status=201):
        response = self.client.post('/api/' + kind, json=payload)
        self.assertEqual(response.status_code, status, response.json)
        return response

    def state(self):
        return self.client.get('/api/data').json

    def test_material_ledger_and_backdated_shortage(self):
        m = dict(name='Cotton', brand='Gupta', variety='Combed', price=150, average_weight=25)
        self.post('materials', m)
        self.post('materials', m, 400)
        ident = self.state()['materials'][0]['id']
        entry = dict(material_id=ident, date='2026-09-01', type='opening', nos=10, average_weight=20)
        self.post('raw', entry)
        self.post('raw', dict(entry, type='purchase', nos=5, price=1))
        self.post('raw', dict(entry, type='consumption', nos=12))
        self.assertEqual(self.state()['raw_stock'][0]['balance'], 3)
        self.assertEqual(self.state()['raw'][1]['price'], 150)
        self.assertEqual(self.state()['raw'][1]['average_weight'], 25)
        self.post('raw', dict(entry, type='consumption', nos=4), 400)
        self.post('raw', dict(entry, type='consumption', nos=1, date='2026-08-31'), 400)
        self.assertEqual(len(self.state()['raw']), 3)

    def test_edit_records_recalculates_stock(self):
        self.post('materials', dict(name='Cotton', brand='Gupta', variety='Combed', price=150, average_weight=25))
        material_id = self.state()['materials'][0]['id']
        self.assertEqual(self.client.put(f'/api/materials/{material_id}', json=dict(name='Cotton', brand='GT', variety='Combed', price=160, average_weight=26)).status_code, 200)
        self.assertEqual(self.state()['materials'][0]['brand'], 'GT')
        self.post('raw', dict(material_id=material_id, date='2026-09-01', type='purchase', nos=10))
        raw_id = self.state()['raw'][0]['id']
        self.assertEqual(self.client.put(f'/api/raw/{raw_id}', json=dict(material_id=material_id, date='2026-09-01', type='purchase', nos=8)).status_code, 200)
        self.assertEqual(self.state()['raw_stock'][0]['balance'], 8)
        self.post('raw', dict(material_id=material_id, date='2026-09-02', type='consumption', nos=6))
        self.assertEqual(self.client.put(f'/api/raw/{raw_id}', json=dict(material_id=material_id, date='2026-09-01', type='purchase', nos=5)).status_code, 400)
        self.assertEqual(self.state()['raw_stock'][0]['balance'], 2)

    def test_production_and_transfer_conserve_stock(self):
        self.post('products', dict(name='Yarn', count='58 PC', variety='PC', unit='A Mill', lot='555', cones_per_bag=32, cone_weight=1.875, price=200))
        ident = self.state()['products'][0]['id']
        entry = dict(product_id=ident, date='2026-09-01', type='production', bags=2, cones=16)
        self.post('production', entry)
        move = dict(entry, from_unit='A Mill', to_unit='Gupta', bags=1, cones=0)
        self.post('movements', move)
        stock = self.state()['product_stock']
        self.assertEqual(sum(r['equivalent'] for r in stock), 2.5)
        self.assertEqual(sum(r['weight'] for r in stock), 150)
        self.post('movements', dict(move, bags=2), 400)
        self.post('movements', dict(move, to_unit='A Mill'), 400)
        self.post('movements', dict(move, from_unit='Gupta', to_unit='Godown'))
        self.assertEqual(sum(r['equivalent'] for r in self.state()['product_stock']), 2.5)
        self.assertEqual(self.client.get('/api/export/product').status_code, 200)

    def test_delete_preserves_ledger_and_master_references(self):
        self.post('materials', dict(name='Cotton', brand='Gupta', variety='PC', price=100))
        material_id = self.state()['materials'][0]['id']
        self.post('raw', dict(material_id=material_id, date='2026-09-01', type='purchase', nos=10, average_weight=1))
        self.post('raw', dict(material_id=material_id, date='2026-09-02', type='consumption', nos=4))
        purchase, consumption = self.state()['raw']
        self.assertEqual(self.client.delete(f'/api/materials/{material_id}').status_code, 400)
        self.assertEqual(self.client.delete(f'/api/raw/{purchase["id"]}').status_code, 400)
        self.assertEqual(self.state()['raw_stock'][0]['balance'], 6)
        self.assertEqual(self.client.delete(f'/api/raw/{consumption["id"]}').status_code, 200)
        self.assertEqual(self.state()['raw_stock'][0]['balance'], 10)
        self.assertEqual(self.client.delete(f'/api/raw/{consumption["id"]}').status_code, 404)
        self.assertEqual(self.client.delete(f'/api/raw/{purchase["id"]}').status_code, 200)
        self.assertEqual(self.client.delete(f'/api/materials/{material_id}').status_code, 200)

    def test_delete_production_and_dependent_movement(self):
        self.post('products', dict(name='Yarn', count='58 PC', variety='PC', unit='A', lot='1', cones_per_bag=32, cone_weight=1.875, price=100))
        pid = self.state()['products'][0]['id']
        self.post('production', dict(product_id=pid, date='2026-09-01', type='production', bags=2, cones=0))
        self.post('movements', dict(product_id=pid, date='2026-09-02', from_unit='A', to_unit='Gupta', bags=1, cones=0))
        self.post('movements', dict(product_id=pid, date='2026-09-03', from_unit='Gupta', to_unit='Godown', bags=1, cones=0))
        state = self.state()
        self.assertEqual(self.client.delete(f'/api/products/{pid}').status_code, 400)
        self.assertEqual(self.client.delete(f'/api/production/{state["production"][0]["id"]}').status_code, 400)
        first, second = state['movements']
        self.assertEqual(self.client.delete(f'/api/movements/{first["id"]}').status_code, 400)
        self.assertEqual(self.client.delete(f'/api/movements/{second["id"]}').status_code, 200)
        self.assertEqual(self.client.delete(f'/api/movements/{first["id"]}').status_code, 200)
        self.assertEqual(sum(r['equivalent'] for r in self.state()['product_stock']), 2)

    def test_editable_opening_is_saved_once_and_rolls_back_on_failure(self):
        self.post('materials', dict(name='Cotton', brand='Gupta', variety='PC', price=100))
        mid = self.state()['materials'][0]['id']
        entry = dict(material_id=mid, date='2026-09-01', type='consumption', nos=3, opening_stock=10)
        self.post('raw', entry)
        self.assertEqual(self.state()['raw_stock'][0]['balance'], 7)
        self.post('raw', entry)
        self.assertEqual(self.state()['raw_stock'][0]['opening'], 10)
        self.assertEqual(self.state()['raw_stock'][0]['balance'], 4)
        self.post('raw', dict(entry, opening_stock=20, nos=30), 400)
        self.assertEqual(self.state()['raw_stock'][0]['opening'], 10)
        self.post('raw', dict(entry, opening_stock=9, nos=1))
        self.assertEqual(self.state()['raw_stock'][0]['balance'], 2)

    def test_optional_production_quantities(self):
        self.post('products', dict(name='Yarn', count='56PC', unit='Mill', lot='1', cones_per_bag=32, cone_weight=1.875, price=100))
        pid = self.state()['products'][0]['id']
        base = dict(product_id=pid, date='2026-09-15', type='production')
        self.post('production', dict(base, bags='', cones=''))
        self.post('production', dict(base, bags='2', cones=''))
        self.post('production', dict(base, cones='16'))
        entries = self.state()['production']
        self.assertEqual([(r['bags'], r['cones']) for r in entries], [(0, 0), (2, 0), (0, 16)])
        self.assertEqual(self.state()['product_stock'][0]['equivalent'], 2.5)
        self.post('production', dict(base, bags='invalid'), 400)

    def test_validation_and_empty_pages(self):
        self.assertEqual(self.client.get('/').status_code, 200)
        self.post('materials', dict(name='X', brand='Y', variety='Z', price='NaN'), 400)
        self.post('production', dict(product_id=999, date='2026-09-01', bags=1, cones=0), 400)
        self.post('materials', dict(name='<script>', brand='Y', variety='Z', price=0))
        self.assertEqual(self.state()['materials'][0]['name'], '<script>')

    def test_sample_data_builds_workbook_stock_once(self):
        response = self.client.post('/api/sample-data')
        self.assertEqual(response.status_code, 201, response.json)
        state = self.state()
        self.assertEqual(len(state['materials']), 11)
        self.assertEqual(len(state['products']), 32)
        self.assertEqual(len(state['raw']), 15)
        self.assertEqual(len(state['production']), 35)
        self.assertEqual(len(state['movements']), 3)
        self.assertEqual(len(state['product_stock']), 35)
        before = (date.today() - timedelta(days=3)).isoformat()
        opening = self.client.get('/api/data?date=' + before).json
        self.assertEqual(len(opening['raw']), 0)
        self.assertEqual(len(opening['production']), 0)
        self.assertEqual(len(opening['movements']), 0)
        self.assertEqual(opening['product_stock'], [])
        dates = {row['date'] for kind in ['raw', 'production', 'movements'] for row in state[kind]}
        self.assertEqual(dates, {(date.today() - timedelta(days=i)).isoformat() for i in range(3)})
        self.assertEqual(self.client.post('/api/sample-data').status_code, 409)


if __name__ == '__main__':
    unittest.main()
