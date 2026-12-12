#!/usr/bin/env python3
"""Standard-library-only SQLite catalogue. Downloads source; never executes it."""
import argparse
from datetime import datetime, timezone
import hashlib
import io
import json
from pathlib import Path
import re
import sqlite3
import urllib.request
import zipfile

ROOT = Path(__file__).resolve().parents[1]
CATALOG = ROOT / 'catalog'
DB = CATALOG / 'catalog.sqlite3'
PACKS = [
    dict(id='shadcn-ui', provider='maya-chen', name='Maya Chen', repo='shadcn-ui/ui',
         author='shadcn and contributors', sha='c666d3cf934de461faf5ebfb24717cf06ab3bbd5',
         folder='apps/v4/registry/new-york-v4/ui', license='LICENSE.md',
         package='apps/v4/package.json', category='interface', price=12,
         slugs='button card badge input label separator skeleton textarea switch progress'.split()),
    dict(id='magicui', provider='alex-rivera', name='Alex Rivera', repo='magicuidesign/magicui',
         author='Magic UI and contributors', sha='56da040f33c58a697d7c39bff9ea1d5eb50646d3',
         folder='apps/www/registry/magicui', license='LICENSE.md',
         package='apps/www/package.json', category='visual-effect', price=25,
         slugs='bento-grid blur-fade border-beam animated-gradient-text animated-shiny-text aurora-text dot-pattern grid-pattern marquee number-ticker'.split()),
    dict(id='motion-primitives', provider='sam-patel', name='Sam Patel', repo='ibelick/motion-primitives',
         author='ibelick and contributors', sha='120f64f6ca60348e251f929e9c81f11ccbe45eda',
         folder='components/core', license='LICENCE.md', package='package.json',
         category='animation', price=18,
         slugs='accordion animated-background animated-group animated-number border-trail infinite-slider magnetic spotlight text-effect text-shimmer'.split()),
]


def connect(path=DB):
    db = sqlite3.connect(path)
    db.row_factory = sqlite3.Row
    db.execute('PRAGMA foreign_keys = ON')
    return db


def relative(path):
    return path.relative_to(CATALOG).as_posix()


def seed(cache=None):
    CATALOG.mkdir(exist_ok=True)
    # Stage and validate every selected upstream file before changing the database.
    staged = []
    for pack in PACKS:
        if cache:
            matches = list((Path(cache) / {'shadcn-ui': 'ui', 'magicui': 'magicui', 'motion-primitives': 'motion'}[pack['id']]).glob('*'))
            if len(matches) != 1 or not matches[0].name.endswith(pack['sha']):
                raise ValueError('Cache must contain the pinned repository snapshot')
            base = matches[0]
            read = lambda path: (base / path).read_bytes()
        else:
            url = f"https://codeload.github.com/{pack['repo']}/zip/{pack['sha']}"
            request = urllib.request.Request(url, headers={'User-Agent': 'component-demo-catalog'})
            with urllib.request.urlopen(request, timeout=90) as response:
                archive = zipfile.ZipFile(io.BytesIO(response.read()))
            prefix = archive.namelist()[0].split('/')[0] + '/'
            read = lambda path: archive.read(prefix + path)
        files = {pack['license']: read(pack['license']), pack['package']: read(pack['package'])}
        text = files[pack['license']].decode()
        if 'MIT License' not in text or 'Permission is hereby granted' not in text:
            raise ValueError(f"Unrecognised licence for {pack['id']}")
        # Store utility source for later alias/dependency resolution too.
        utility = 'apps/v4/lib/utils.ts' if pack['id'] == 'shadcn-ui' else ('apps/www/lib/utils.ts' if pack['id'] == 'magicui' else 'lib/utils.ts')
        files[utility] = read(utility)
        for slug in pack['slugs']:
            path = f"{pack['folder']}/{slug}.tsx"
            files[path] = read(path)
        staged.append((pack, files))
    with connect() as db:
        db.executescript((CATALOG / 'schema.sql').read_text())
        for pack, files in staged:
            dest = CATALOG / 'sources' / pack['id'] / pack['sha']
            for path, data in files.items():
                out = dest / path
                out.parent.mkdir(parents=True, exist_ok=True)
                out.write_bytes(data)
            db.execute('INSERT INTO providers VALUES (?, ?, 1) ON CONFLICT(id) DO NOTHING',
                       (pack['provider'], pack['name']))
            db.execute('INSERT INTO packs VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO NOTHING',
                       (pack['id'], pack['provider'], pack['repo'], pack['author'], pack['sha'], 'MIT',
                        relative(dest / pack['license']), relative(dest / pack['package']), datetime.now(timezone.utc).isoformat()))
            for slug in pack['slugs']:
                path = f"{pack['folder']}/{slug}.tsx"
                data = files[path]
                imports = sorted(set(re.findall(r'''(?:from\s*|import\s*)["']([^"']+)["']''', data.decode())))
                db.execute('''INSERT INTO components
                  (id, pack_id, slug, name, description, category, source_path, upstream_path,
                   source_url, sha256, imports_json, demo_price_cents)
                  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                  ON CONFLICT(id) DO NOTHING''',
                  (pack['id'] + '/' + slug, pack['id'], slug, slug.replace('-', ' ').title(),
                   f"{slug.replace('-', ' ')} React component from {pack['id']}; stored upstream source, not yet integrated.",
                   pack['category'], relative(dest / path), path,
                   f"https://github.com/{pack['repo']}/blob/{pack['sha']}/{path}",
                   hashlib.sha256(data).hexdigest(), json.dumps(imports), pack['price']))
    verify()


def verify(path=DB):
    with connect(path) as db:
        assert db.execute('PRAGMA integrity_check').fetchone()[0] == 'ok'
        assert not db.execute('PRAGMA foreign_key_check').fetchall()
        for row in db.execute('SELECT * FROM components'):
            assert hashlib.sha256((CATALOG / row['source_path']).read_bytes()).hexdigest() == row['sha256'], row['id']
        for row in db.execute('SELECT * FROM packs'):
            assert (CATALOG / row['license_path']).is_file()
            assert (CATALOG / row['package_json_path']).is_file()
        counts = {table: db.execute(f'SELECT count(*) FROM {table}').fetchone()[0]
                  for table in ('providers', 'packs', 'components')}
    print(json.dumps({'verified': True, **counts}))


def search(query):
    with connect() as db:
        rows = db.execute('''SELECT id, name, provider_name, upstream_repo, category,
          demo_price_cents, source_path, readiness FROM component_catalog
          WHERE name LIKE ? OR description LIKE ? OR category LIKE ?
          ORDER BY id LIMIT 100''', ('%' + query + '%',) * 3).fetchall()
    return [dict(row) for row in rows]


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('command', choices=['seed', 'verify', 'search'])
    parser.add_argument('query', nargs='?', default='')
    parser.add_argument('--cache', help='Optional pre-downloaded pinned archives directory')
    args = parser.parse_args()
    if args.command == 'seed':
        seed(args.cache)
    elif args.command == 'verify':
        verify()
    else:
        print(json.dumps(search(args.query), indent=2))
