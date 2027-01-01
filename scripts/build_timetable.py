"""Validate schedules and build individual route files. Python 3.11+, no packages."""
import argparse
import csv
import hashlib
import io
import json
import math
import re
from datetime import date
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
COLUMNS = ('train_number train_name running_days service_type valid_from note travel_time classes '
           'source_url status_url checked_on sequence station_code station_name arrival departure '
           'arrival_day departure_day halt_minutes distance_km').split()
DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']


def check(condition, message):
    if not condition:
        raise ValueError(message)


def clock(value):
    match = re.fullmatch(r'([01]?[0-9]|2[0-3]):([0-5][0-9])(?::00)?', value)
    check(match, 'expected 24-hour HH:MM')
    return int(match[1]) * 60 + int(match[2])


def elapsed(minutes, pad=False):
    h, m = divmod(minutes, 60)
    return f'{h:02d}:{m:02d}' if pad else f'{h}:{m:02d}'


def service_days(value):
    if value.lower() == 'daily':
        return 'Daily'
    excluded = value.lower().startswith('except ')
    tokens = re.split(r'[,\s]+', value[7:] if excluded else value)
    names = {day.lower(): day[:3] for day in
             'Monday Tuesday Wednesday Thursday Friday Saturday Sunday'.split()}
    names.update({d.lower(): d for d in DAYS})
    check(all(x.lower() in names for x in tokens), 'invalid running_days')
    days = {names[x.lower()] for x in tokens}
    if excluded:
        days = set(DAYS) - days
    check(days, 'no running days')
    return 'Daily' if len(days) == 7 else ', '.join(d for d in DAYS if d in days)


def build(text):
    reader = csv.DictReader(io.StringIO(text.lstrip('\ufeff')), strict=True)
    check(reader.fieldnames and sorted(reader.fieldnames) == sorted(COLUMNS), 'CSV headers must match the template')
    groups = {}
    for raw in reader:
        line = reader.line_num
        check(None not in raw and None not in raw.values(), f'CSV line {line}: column count mismatch')
        row = {k: v.strip() for k, v in raw.items()}
        if not any(row.values()):
            continue
        check(all(not v.startswith(('=', '+', '-', '@')) for v in row.values()),
              f'CSV line {line}: use text or numbers, not spreadsheet formulas')
        n = row['train_number']
        check(re.fullmatch('[0-9]{5}', n), f'CSV line {line}: expected a five-digit train number')
        check(re.fullmatch('[0-9]{1,4}', row['sequence']), f'CSV line {line}: invalid sequence')
        groups.setdefault(n, []).append((int(row['sequence']), line, row))
    check(groups, 'No trains in timetable.csv')
    trains = []
    for number, rows in sorted(groups.items()):
        try:
            rows.sort(key=lambda x: x[0])
            _, line, first = rows[0]
            check(len(rows) >= 2, 'at least two stops required')
            for field in ['train_name', 'service_type', 'running_days', 'checked_on']:
                check(first[field], f'missing {field}')
            for field in ['valid_from', 'checked_on']:
                if first[field]:
                    check(date.fromisoformat(first[field]).isoformat() == first[field], f'use YYYY-MM-DD for {field}')
            for field in ['source_url', 'status_url']:
                url = first[field]
                if url:
                    parsed = urlsplit(url)
                    check(parsed.scheme == 'https' and parsed.hostname and not parsed.username, f'invalid HTTPS {field}')
            days = service_days(first['running_days'])
            route = []
            previous, km = 0, 0
            for index, (sequence, line, row) in enumerate(rows, 1):
                check(sequence == index, f'expected sequence {index}')
                for key in COLUMNS[:11]:
                    if key != 'travel_time':
                        check(row[key] == first[key], f'inconsistent {key} across stops')
                code = row['station_code'].upper()
                check(re.fullmatch('[A-Z0-9]{1,10}', code) and row['station_name'], 'missing or invalid station')
                distance = float(row['distance_km'])
                check(math.isfinite(distance) and distance >= km, 'distance must increase or remain equal')
                check(index != 1 or distance == 0, 'first station must be at 0 km')
                km = int(distance) if distance.is_integer() else distance
                stop = dict(sequence=index, code=code, name=row['station_name'])
                times = []
                for field, blank in [('arrival', index == 1), ('departure', index == len(rows))]:
                    day = int(row[field+'_day'])
                    check(1 <= day <= 9 and (index != 1 or day == 1), 'invalid journey day')
                    check((not row[field]) == blank, f'unexpected or missing {field} time')
                    minutes = None if blank else clock(row[field])
                    stop[field] = None if blank else elapsed(minutes, True)
                    if not blank:
                        stamp = (day - 1)*1440 + minutes
                        check(stamp >= previous, 'time goes backwards, check journey day')
                        times.append(stamp)
                        previous = stamp
                stop.update(arrival_day=int(row['arrival_day']), departure_day=int(row['departure_day']),
                            halt_minutes=times[1]-times[0] if len(times) == 2 else None, distance_km=km)
                route.append(stop)
            duration = previous - clock(route[0]['departure'])
            check(duration > 0, 'journey time must be positive')
            train = dict(number=number, name=first['train_name'], running_days=days,
                         service_type=first['service_type'], travel_time=elapsed(duration),
                         distance_km=km, route=route, source_url=first['source_url'],
                         status_url=first['status_url'], checked_on=first['checked_on'])
            for key in ['classes', 'valid_from', 'note']:
                if first[key]:
                    train[key] = first[key]
            trains.append(train)
        except ValueError as error:
            raise ValueError(f'Train {number}, CSV line {line}: {error}') from error
    return dict(edition='TA & Diary timetable', checked_on=max(t['checked_on'] for t in trains), trains=trains)


def digest(text):
    return hashlib.sha256(text.encode('utf-8')).hexdigest()


def read_trains(root):
    # The authoring workspace keeps its original master. Releases use one source per train.
    folder = root/'train-sources'
    if not folder.is_dir():
        return build((root/'timetable.csv').read_text(encoding='utf-8-sig'))['trains']
    trains = []
    for path in sorted(folder.glob('*.csv')):
        rows = build(path.read_text(encoding='utf-8-sig'))['trains']
        check(len(rows) == 1 and rows[0]['number'] == path.stem, f'Unexpected train in {path.name}')
        trains.extend(rows)
    check(trains, 'No train sources')
    return trains


def generate(root=ROOT, output=None):
    trains = read_trains(root)
    output = output or root
    folder = output/'schedules'
    folder.mkdir(parents=True, exist_ok=True)
    routes = []
    for train in trains:
        content = json.dumps(train, ensure_ascii=False, separators=(',', ':')) + '\n'
        number = train['number']
        (folder/f'{number}.json').write_bytes(content.encode('utf-8'))
        routes.append([number, digest(content)])
    version = dict(schema=2, version=digest(json.dumps(routes, separators=(',', ':'))), routes=routes,
                   trains=len(trains), stops=sum(len(t['route']) for t in trains))
    (output/'timetable-version.json').write_bytes((json.dumps(version, indent=2)+'\n').encode('utf-8'))
    print(f"Generated {version['trains']} trains and {version['stops']} stops, version {version['version'][:12]}")
    return version


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--output', type=Path, default=ROOT)
    generate(output=parser.parse_args().output)
