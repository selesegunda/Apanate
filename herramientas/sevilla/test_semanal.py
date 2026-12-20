import json,sqlite3,tempfile,unittest
from pathlib import Path
from semanal import consolidate,remote_rows
from ampliar import make
class WeeklyTest(unittest.TestCase):
 def test_d1_previous_state_and_idempotence(self):
  with tempfile.TemporaryDirectory() as td:
   d=Path(td);p=d/'report.json';remote=d/'prior.json'
   e=make('cajasol-pdf','Ejemplo','2026-12-19',place='Sevilla',evidence='gratis')
   remote.write_text(json.dumps([{'results':[{'datos':json.dumps(e),'primera_vista':'2026-12-18T01:00:00+00:00','ultima_vista':'2026-12-18T01:00:00+00:00'}]}]))
   r=consolidate(remote_rows(remote),[e],p,['2026-12-19','2026-12-26'],[])
   self.assertEqual(r['total'],1)
   con=sqlite3.connect(':memory:')
   sql=(d/'importar-d1.sql').read_text()
   con.executescript(sql);con.executescript(sql)
   self.assertEqual(con.execute('SELECT count(*) FROM sevilla_captacion').fetchone()[0],1)
   self.assertEqual(con.execute('SELECT primera_vista FROM sevilla_captacion').fetchone()[0],'2026-12-18T01:00:00+00:00')
if __name__=='__main__':unittest.main()
