"""Exportiert die Multiple-Choice-Fragen aus den beiden .apkg-Dateien nach src/lib/questions.json.
Aufruf: python3 -I tools/export_questions.py <entpackte exam collection.anki2> <entpackte practice collection.anki2> <out.json>"""
import sqlite3, json, re, sys, html

def clean(s):
    return re.sub(r'<(?!/?(b|i|ul|li|br)>)[^>]*>', '', s).strip()

def load(db, kind):
    c = sqlite3.connect(db)
    decks = {str(d['id']): d['name'] for d in json.loads(c.execute('select decks from col').fetchone()[0]).values()}
    out = []
    for nid, did, flds in c.execute('select n.id, c.did, n.flds from cards c join notes n on n.id=c.nid order by c.did, n.id'):
        q, opts, _marked, ans, why, src = flds.split('\x1f')
        deck = decks[str(did)].split('::')[-1]
        m = re.match(r'Week (\d+)', deck)
        topic, sub = (f'w{m.group(1)}', '') if m else ('g', re.sub(r'^Session \d+ - ', '', deck))
        options = [html.unescape(re.sub(r'<[^>]+>', '', x)).strip() for x in re.findall(r"</span>(.*?)</li>", opts)]
        letter = ans.strip()[0]
        out.append({
            'id': f'{kind[0]}{nid}', 'kind': kind, 'topic': topic, 'sub': sub,
            'q': clean(q), 'opts': options, 'ans': 'abcd'.index(letter),
            'why': clean(why), 'src': clean(re.sub(r' · Practice question.*', '', src)),
        })
    return out

qs = load(sys.argv[1], 'exam') + load(sys.argv[2], 'practice')
for x in qs:
    assert 3 <= len(x['opts']) <= 4 and x['ans'] < len(x['opts']), x['id']
json.dump(qs, open(sys.argv[3], 'w'), ensure_ascii=False, separators=(',', ':'))
print(len(qs), 'Fragen')
