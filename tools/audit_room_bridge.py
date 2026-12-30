"""Read/write audit of two local stores. Synthetic data only."""
from pathlib import Path
import sys, tempfile, json
from datetime import date
sys.path.insert(0, str(Path.cwd()/'server'))
sys.path.insert(0, str(Path.cwd()/'ui/monosapien/planning/integration'))
if sys.platform == 'win32':
    import native_host
    native_host.windows_lock()
import entities as E, pages_api
from fastapi import FastAPI
from fastapi.testclient import TestClient
from contextlib import contextmanager
@contextmanager
def fresh():
 with tempfile.TemporaryDirectory() as root:
    v=Path(root)
    (v/'.system').mkdir()
    (v/'.system/vault.yaml').write_text('name: Synthetic\n')
    (v/'pillars/00-core').mkdir(parents=True)
    for pid,k in E.load_schema()['pillars'].items():
        p=v/'pillars'/(pid+'-'+k.lower())
        p.mkdir()
        (p/'README.md').write_text('---\nupdated: 2026-01-01\n---\n')
    app=FastAPI()
    app.include_router(pages_api.make_router(lambda:v))
    with TestClient(app) as c:
        yield v,c
today=date(2026,12,30)
day=today.isoformat()
with fresh() as (v,c):
 for i in range(6):
    E.upsert(v,"event","Short workout "+str(i),dict(kind="workout",status='done',date=day,duration_min=10),source="you")
 print('Six 10 min workouts', E.Index(v).measures(today)['hours_by_pillar'])
 E.upsert(v,"event","Cancelled session",dict(kind="workout",status='cancelled',date=day,duration_min=60),source="you")
 print('With a cancelled hour', E.Index(v).measures(today)['hours_by_pillar'])
 for unit in ['SGD','USD']:
    E.upsert(v,"money","Subscription "+unit,dict(kind="expense",tier="needs",frequency="monthly",currency=unit,amount=100),source="you")
 print('100 SGD + 100 USD', E.Index(v).measures(today)['money_by_currency'])
with fresh() as (v,c):
 for key in ('Identity','Health','Time','Learning','Career','Brand','Work','Finance','Lifestyle','Legacy'):
    pid=next(p for p,k in E.load_schema()['pillars'].items() if k==key)
    title=(key+' · '+day+' · Audit example' if key!='Learning' else 'Certificate · Frame 1 · Audit example')
    res=c.post('/api/vault/notes',json=dict(folder=pid+'-'+key.lower(),title=title,body='Memory Lane · 1798603200000\n\n> synthetic sample'))
    assert res.status_code==200,res.text
 print('Room notes',len(c.get('/api/vault/notes').json()['notes']),'entities',len(E.Index(v).entities))
 E.upsert(v,'credential','Example certificate',dict(kind='certificate',date=day),source="you")
 print('Credential in Learning', [p['name'] for p in c.get('/api/pillars/06').json()['entities']])
 print('Credential among wall candidates',any(n['title']=='Example certificate' and n.get('kind')=='certificate' for n in c.get('/api/vault/notes?view=rooms').json()['roomRows']))
 print('Number of schema types',len(E.load_schema()['types']))
 print('Measure descriptions',sum(len(m.get('measures',[])) for m in E.load_schema()['pillar_model'].values()))

sys.path.insert(0,str(Path.cwd()/'profile/plugins/monosapiens'))
import filer
from unittest.mock import patch
with fresh() as (v,c):
 def sample(*args,said,**kw):
    return dict(entries=[], notes=[],questions=['Follow up on '+said+'?'],dropped=[])
 with patch.object(filer.life,'vault_path',return_value=v),patch.object(filer.extract,'extract',side_effect=sample):
    for t in ['First turn','Second turn']:
        assert filer.run('Synthetic',t) is not None
    print('After two filings with questions',filer.last_filed('Synthetic'), 'next',repr(filer.last_filed('Synthetic')))
