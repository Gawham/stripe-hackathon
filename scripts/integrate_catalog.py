"""Copy allowlisted pinned sources; only rewrite utility imports. Originals stay immutable."""
import hashlib
import json
import sqlite3
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SUPPORTED = {
    'shadcn-ui': ['button','card','badge','input','label','separator','skeleton','textarea','switch','progress'],
    'magicui': ['blur-fade','border-beam','animated-gradient-text','animated-shiny-text','aurora-text','dot-pattern','grid-pattern','marquee','number-ticker'],
    'motion-primitives': ['border-trail','spotlight'],
}
with sqlite3.connect(ROOT/'catalog/catalog.sqlite3') as db:
    provenance = []
    for pack, slugs in SUPPORTED.items():
        for slug in slugs:
            row = db.execute('SELECT source_path,sha256,source_url,license_path FROM component_catalog WHERE id=?',(f'{pack}/{slug}',)).fetchone()
            original = (ROOT/'catalog'/row[0]).read_bytes()
            assert hashlib.sha256(original).hexdigest() == row[1]
            source = original.decode().replace('from "cn"','from "@/lib/utils"')
            target = ROOT/'components/catalog'/pack/f'{slug}.tsx'
            target.parent.mkdir(parents=True,exist_ok=True)
            target.write_text(source)
            license_path = ROOT/'components/catalog'/pack/'LICENSE'
            license_path.write_bytes((ROOT/'catalog'/row[3]).read_bytes())
            provenance.append({'id':f'{pack}/{slug}','sha256':row[1],'url':row[2],'transform':'cn import -> @/lib/utils only'})
    (ROOT/'components/catalog/provenance.json').write_text(json.dumps(provenance,indent=2)+'\n')
print(f'Integrated {len(provenance)} pinned components; source snapshots unchanged.')
