import csv
import io
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from build_timetable import build, COLUMNS, digest, generate


def sample(**changes):
    output = io.StringIO()
    writer = csv.DictWriter(output, fieldnames=COLUMNS)
    writer.writeheader()
    common = dict(train_number='01234', train_name='Test, Local', running_days='Daily',
                  checked_on='2026-12-21', service_type='Passenger')
    writer.writerow(dict(common, sequence=1, station_code='AA', station_name='Alpha',
                         arrival_day=1, departure_day=1, departure='23:40', distance_km=0))
    row = dict(common, sequence=2, station_code='BB', station_name='Bravo', arrival='23:56',
               departure='00:05', arrival_day=1, departure_day=2, distance_km=17)
    writer.writerow({**row, **changes})
    writer.writerow(dict(common, sequence=3, station_code='CC', station_name='Charlie',
                         arrival_day=2, departure_day=2, arrival='00:25', distance_km=25))
    return output.getvalue()


class TimetableTests(unittest.TestCase):
    def test_pages_output(self):
        with TemporaryDirectory() as tmp:
            root = Path(tmp)
            sources = root/'train-sources'
            sources.mkdir()
            source = sources/'01234.csv'
            source.write_text(sample(), encoding='utf8')
            site = root/'_site'
            manifest = generate(root, site)
            self.assertEqual({p.name for p in site.iterdir()}, {'schedules', 'timetable-version.json'})
            route = (site/'schedules/01234.json').read_text(encoding='utf8')
            self.assertEqual(manifest['routes'], [['01234', digest(route)]])
            self.assertEqual(json.loads(route), build(sample())['trains'][0])
            source.rename(sources/'98765.csv')
            with self.assertRaisesRegex(ValueError, 'Unexpected train'):
                generate(root, site)

    def test_overnight(self):
        train = build('\ufeff' + sample())['trains'][0]
        self.assertEqual(train['number'], '01234')
        self.assertEqual(train['name'], 'Test, Local')
        self.assertEqual(train['route'][1]['halt_minutes'], 9)
        self.assertEqual(train['travel_time'], '0:45')
        self.assertEqual(train['route'][2]['arrival_day'], 2)

    def test_bad_edits(self):
        for change in [dict(sequence=1), dict(sequence=4), dict(station_code=''),
                       dict(departure_day=1), dict(arrival='28:00'), dict(arrival=''),
                       dict(distance_km='NaN'), dict(distance_km=50), dict(running_days='Fri'),
                       dict(station_name='=formula'), dict(train_number='1234')]:
            with self.subTest(change=change), self.assertRaises(ValueError):
                build(sample(**change))

    def test_empty_or_truncated_file(self):
        for text in ['', sample().splitlines()[0], '\n'.join(sample().splitlines()[:-1])]:
            with self.assertRaises(ValueError):
                build(text)
