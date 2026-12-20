import tempfile,unittest,sqlite3
from pathlib import Path
from ampliar import merge,persist,make
class Test(unittest.TestCase):
 def test_dedup_alias(self):
  a=make('cajasol-pdf','Belén de Cajasol','2026-12-04','2027-01-05','Fundación Cajasol','gratis')
  b=dict(a,place='Patio de Fundación Cajasol',source='Otra fuente',url='https://example.org')
  self.assertEqual(len(merge([a,b])),1)
  self.assertEqual(len(merge([a,b])[0]['references']),2)
 def test_almacenamiento_acumulativo(self):
  row=make('cajasol-pdf',"Actividad 'especial'",'2026-12-19',place='Sevilla',evidence='gratis')
  other=make('cajasol-pdf','Otra actividad','2026-12-26',place='Sevilla',evidence='3€')
  with tempfile.TemporaryDirectory() as d:
   db=Path(d)/'data.sqlite';sql=Path(d)/'d1.sql'
   self.assertEqual(persist([row],db,sql),1)
   self.assertEqual(persist([row],db,sql),1)
   self.assertEqual(persist([other],db,sql),2)
   con=sqlite3.connect(':memory:');con.executescript(sql.read_text());con.executescript(sql.read_text())
   self.assertEqual(con.execute('SELECT count(*) FROM sevilla_captacion').fetchone()[0],1)
 def test_distinct_sessions(self):
  a=make('cajasol-pdf','Taller','2026-12-19',place='Sevilla',hour='11:00')
  b=dict(a,time='17:00')
  self.assertEqual(len(merge([a,b])),2)
if __name__=='__main__':unittest.main()
