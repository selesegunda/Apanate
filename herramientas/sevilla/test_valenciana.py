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
if __name__=='__main__':unittest.main()
