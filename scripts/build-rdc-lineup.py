"""Build public/rdc-lineup-a26.json from data/source/a26-rdc-lineup.txt.

The source text is a pipe-separated dump of 'A26 RDC Lineup.xlsx' (La-Z-Boy US regional
distribution-centre stocking program, April 2026). Only the style name, pattern name and the
full RMS line (VSN column) are kept. US DC stocking columns, Wayfair/AAFES flags and A/B/C
categories are dropped: they describe US warehouse stock, not Canadian availability.
Cell colours (add/drop) are not in the dump, so a line here may already be dropped.
"""
import json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'data/source/a26-rdc-lineup.txt'
OUT = ROOT / 'public/rdc-lineup-a26.json'
SHEETS = {'VIGNETTES APR 26': 'Vignettes', 'RECLINERS APR 26': 'Recliners', 'SLEEPERS APR 26': 'Sleepers', 'DC APR 26': "Designer's Choice"}
RMS = re.compile(r'^([0-9A-Z]{3})([0-9]{3})\s+([A-Z]{1,3}[0-9]{6})\s+(.*)$')

groups, sheet, section, current = [], None, None, None
for raw in SRC.read_text().splitlines():
    if raw.startswith('## '):
        title = raw[3:].rsplit(' ', 2)[0]
        sheet = SHEETS.get(title)
        section, current = None, None
        continue
    if not sheet:
        continue
    cells = [c.strip() for c in raw.split('|')]
    line = next((re.sub(r'\s+', ' ', c) for c in cells if RMS.match(re.sub(r'\s+', ' ', c))), None)
    if not line:
        texts = [c for c in cells if c and c != '-']
        if len(texts) == 1 and texts[0].isupper() and not texts[0].startswith('='):
            section = texts[0].title()
        continue
    vig = cells[0] if sheet == 'Vignettes' else ''
    name = cells[1] if sheet == 'Vignettes' else cells[0]
    pattern = cells[5] if sheet == 'Vignettes' else cells[4]
    if name:
        current = {'sheet': sheet, 'section': section or sheet, 'vignette': vig or None, 'name': name.title(), 'lines': []}
        groups.append(current)
        last_pattern = None
    if current is None:
        continue
    m = RMS.match(line)
    pattern_no = m.group(3)[:-2]
    if pattern:
        last_pattern = (pattern_no, pattern.title())
    named = last_pattern[1] if last_pattern and last_pattern[0] == pattern_no else None
    current['lines'].append({'rms': line, 'prefix': m.group(1), 'model': m.group(2), 'cover': m.group(3), 'pattern': named})

groups = [g for g in groups if g['lines']]
out = {
    '_meta': {
        'title': 'A26 RDC lineup (US stocking program), RMS lines',
        'source': "A26 RDC Lineup.xlsx (La-Z-Boy, April 2026; change log to 2026-04-30)",
        'evidenceTier': 'A for the code strings; US market only',
        'note': "La-Z-Boy's US regional distribution-centre stocking program. It shows real, complete RMS lines (prefix + model, cover, finish, options) for floor vignettes. It is NOT a Canadian stocking or availability list, and add/drop colour flags were not carried over, so a line may already be dropped. Use it to learn how real orders are written, not to promise stock.",
        'built': 'scripts/build-rdc-lineup.py',
    },
    'groups': groups,
}
OUT.write_text(json.dumps(out, separators=(',', ':')))
print(len(groups), 'groups', sum(len(g['lines']) for g in groups), 'lines', OUT.stat().st_size, 'bytes', file=sys.stderr)
