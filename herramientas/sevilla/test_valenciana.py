import json,sqlite3,unittest
import valenciana as v
W=('2026-12-20','2027-01-18')
class Tests(unittest.TestCase):
 def test_prices(self):
  self.assertEqual(v.price(''), 'pendiente')
  self.assertEqual(v.price('0 €'), 'gratis')
  self.assertEqual(v.price('Entrada gratuita previa reserva'),'condicional')
  self.assertEqual(v.price('4 €'),'pago')
 def test_geo(self):
  self.assertEqual(v.province('Castelló/Castellón'),'Castellón')
  self.assertEqual(v.city('Elx/Elche'),'Elche')
  self.assertIsNone(v.row('ivc','Taller','2026-12-20','','X','Madrid','https://x.test'))
 def test_sql(self):
  a=v.row('ivc',"Taller d'Art",'2026-12-20','','València','València','https://ivc.gva.es/test',identity='id')
  r=dict(generated='2026-12-20T10:00:00Z',events=[a],sources=[])
  db=sqlite3.connect(':memory:');db.execute('CREATE TABLE sevilla_captacion (id INTEGER)');db.execute('INSERT INTO sevilla_captacion VALUES (7)')
  db.executescript(v.sql(r));db.executescript(v.sql(r))
  self.assertEqual(db.execute('SELECT count(*) FROM valenciana_captacion').fetchone()[0],1)
  self.assertEqual(db.execute('SELECT id FROM sevilla_captacion').fetchone()[0],7)
  r['events']=[dict(a,cancelled=True)];db.executescript(v.sql(r))
  self.assertEqual(db.execute('SELECT cancelada FROM valenciana_captacion').fetchone()[0],1)
 def test_tourism_pages(self):
  towns=[dict(slug='viver',name='Viver',province='Castelló/Castellón')]+[dict(slug='dummy'+str(i),name='Dummy',province='València') for i in range(100)]
  e=dict(id=1,name="Feria",language='es',provincia='castello-castellon',municipio='viver',slug='feria',start_date=1797724800000,end_date=1797724800000)
  class Net:
   def get(self,url,form):
    if form['type_of_request']=='townships':return json.dumps(dict(townships=towns))
    page=form['item_number_value']
    return json.dumps(dict(item_number_value=page,summary_count=2,events=[dict(e,id=page+1,slug='feria-'+str(page))]))
  rows,d=v.tourism(Net(),W)
  self.assertEqual(len(rows),2);self.assertFalse(d['partial'])
  self.assertEqual(rows[0]['city'],'Viver')
  self.assertEqual(rows[0]['status'],'pendiente')
  self.assertFalse(list(v.tourist_rows({'events':[e]}, {},W)))
 def test_ua_ical(self):
  ics=b'BEGIN:VCALENDAR\nBEGIN:VEVENT\nUID:abc\nDTSTART:20261221T190000Z\nSUMMARY:Concierto\nLOCATION:Sede Ciudad de Alicante\nURL:https://web.ua.es/test\nEND:VEVENT\nEND:VCALENDAR'
  x=v.ua_ics(ics,'Alicante',W);self.assertEqual(x['time'],'20:00');self.assertEqual(x['start'],'2026-12-21')
 def test_elche_zero_not_free(self):
  x={'@type':'Event','name':'Cine','startDate':'2026-12-20','endDate':'2026-12-20','url':'https://elxcultura.es/agenda/cine','location':{'name':'Cines'},'offers':{'price':'0'}}
  data=('<script type="application/ld+json">'+json.dumps(x)+'</script>').encode()
  self.assertEqual(list(v.elx(data,W))[0]['status'],'pendiente')
class RecoveryTests(unittest.TestCase):
 def setUp(self):
  self.towns={'viver':dict(name='Viver',province='Castelló/Castellón')}
  self.x=dict(id=10,name='Programa de Navidad en Viver',language='es',provincia='castello-castellon',municipio='viver',slug='navidad',start_date=1797724800000,end_date=1799193600000)
 def detail(self,title,body):return ('<h1>'+title+'</h1><div id="description-resource-detail">'+body+'</div>').encode()
 def test_program_session_year_and_price(self):
  e,k=v.tourist_candidate(self.x,self.towns,W);self.assertEqual(k,'programa')
  doc=self.detail(e['title'],'<h3>20 de diciembre</h3><ul><li>10:00 horas – Taller. Centro Cultural. Entrada gratuita con invitación.</li><li>11:00 horas – Taller. Centro Cultural. Precio: 4€.</li></ul><h3>3 de enero</h3><p>18:30 – Concierto. Auditorio.</p><h3>Información adicional</h3><p>10:00 – No es sesión</p>')
  parent,children,r=v.tourist_detail(e,k,doc,W)
  self.assertEqual(len(children),3);self.assertEqual(children[-1]['start'],'2027-01-03');self.assertEqual([x['status'] for x in children],['condicional','pago','pendiente']);self.assertEqual(len(set(x['key'] for x in children)),3);self.assertEqual(parent['schedule_type'],'programa')
 def test_bad_date_requires_evidence(self):
  import datetime as dt
  x=dict(self.x,name='Campamento',start_date=int(dt.datetime(207,1,3,tzinfo=dt.timezone.utc).timestamp()*1000),end_date=int(dt.datetime(2027,1,5,tzinfo=dt.timezone.utc).timestamp()*1000))
  e,k=v.tourist_candidate(x,self.towns,W);self.assertEqual(k,'fecha_anomala');self.assertIsNone(v.tourist_detail(e,k,self.detail(e['title'],'<p>Sin horario</p>'),W)[0]);self.assertEqual(v.tourist_detail(e,k,self.detail(e['title'],'<p>3 de enero de 11:00 a 13:00</p>'),W)[0]['start'],'2027-01-03')
 def test_recurrent_and_storage(self):
  e,k=v.tourist_candidate(dict(self.x,name='Mercado semanal',start_date=1735689600000,end_date=1830297600000),self.towns,W);self.assertEqual(k,'recurrente')
  new,_,_=v.tourist_detail(e,k,self.detail(e['title'],'<p>Mercado tradicional de los viernes.</p>'),W);self.assertEqual(new['weekdays'],[4])
  db=sqlite3.connect(':memory:');r=dict(generated='2026-12-20',events=[new],sources=[],review=[dict(id='10',motivo='recurrente')]);db.executescript(v.sql(r));r['events']=[e];db.executescript(v.sql(r));self.assertEqual(json.loads(db.execute('SELECT datos FROM valenciana_captacion').fetchone()[0])['weekdays'],[4]);self.assertEqual(db.execute('SELECT count(*) FROM valenciana_revision').fetchone()[0],1)
 def test_calendar_overlap(self):
  towns=list(self.towns.values())+[dict(slug='dummy'+str(i),name='Dummy',province='València') for i in range(100)];towns[0]['slug']='viver'
  rows=[dict(self.x,id=i,name='Actividad '+str(i)) for i in range(251)]
  class Net:
   def get(self,url,form):
    if form['type_of_request']=='townships':return json.dumps(dict(townships=towns))
    page=form['item_number_value'];return json.dumps(dict(item_number_value=page,summary_count=len(rows),events=rows[page*9:page*9+50]))
  out,diag=v.tourism(Net(),W);self.assertEqual(len(out),251);self.assertEqual(diag['raw'],251);self.assertFalse(diag['partial'])
if __name__=='__main__':unittest.main()
