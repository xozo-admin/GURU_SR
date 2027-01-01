import unittest
from datetime import date
from solar import energy_kwh, selected_day, parse_energy


class SolarParsingTest(unittest.TestCase):
    def test_energy_units(self):
        self.assertAlmostEqual(energy_kwh('Total: 257.00Wh'), 0.257)
        self.assertEqual(energy_kwh('Total: 1,250.50 kWh'), 1250.5)
        self.assertEqual(energy_kwh('Total: 2 MWh'), 2000)
        self.assertEqual(energy_kwh('Total: 0 Wh'), 0)

    def test_missing_total_is_not_zero(self):
        with self.assertRaises(ValueError):
            energy_kwh('Inverter Energy Loading…')

    def test_only_verified_single_day(self):
        day = date(2026, 9, 11)
        self.assertTrue(selected_day(['09/11/2026 – 09/11/2026'], day))
        self.assertFalse(selected_day(['09/10/2026 – 09/11/2026'], day))
        self.assertFalse(selected_day(['09/11/2026'], day))
        self.assertFalse(selected_day(['09/12/2026 – 09/12/2026'], day))

    def test_exact_portal_response_and_missing_hours(self):
        payload = dict(totalEnergy=467571, energyBars=[
            dict(measurementTime='2026-09-10T06:00:00+05:30', energy=1000),
            dict(measurementTime='2026-09-10T07:00:00+05:30', energy=None)])
        row = parse_energy(payload, date(2026,9,10), 'Inverter 1', 'AAA')
        self.assertEqual(row['energy_kwh'], 467.571)
        self.assertIsNone(row['hourly'][1]['energy_kwh'])
        with self.assertRaises(ValueError):
            parse_energy(payload, date(2026,9,11), 'Inverter 1', 'AAA')
        with self.assertRaises(ValueError):
            parse_energy(dict(payload, totalEnergy=None), date(2026,9,10), 'Inverter 1', 'AAA')


if __name__ == '__main__':
    unittest.main()
