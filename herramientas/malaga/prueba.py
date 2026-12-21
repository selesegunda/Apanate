import semanal as m
from datetime import date
import sqlite3,json
start,end=date(2026,12,21),date(2027,1,24)
assert len(set(m.cities))==103
assert [m.price(v) for v in ['','8 euros','Gratuito','Entrada gratuita para menores']]==['pendiente','pago','gratis','condicional']
assert len([n for n,u,p in m.sources(start,end) if p==m.municipal])==2
s=json.loads((m.ROOT/'revisadas.json').read_text())
x=m.item("L'art\ncontemporáneo",'Málaga',str(start),str(end),'https://example.org','Gratis')
rows,r=m.merge([('base',s,'ok'),('extra',[x,x],'ok')],start,end)
assert r['base']['invalidas']==0 and r['extra']['repetidas']==1
db=sqlite3.connect(':memory:')
db.execute('create table sevilla_captacion(dummy)')
db.execute('create table valenciana_captacion(dummy)')
for _ in range(2): db.executescript('\n'.join(m.sql(rows,start)))
assert db.execute('select count(*) from malaga_captacion').fetchone()[0]==len(rows)
for table in ['sevilla','valenciana']:assert not db.execute('select * from '+table+'_captacion').fetchall()
print('Pruebas de Málaga correctas')
