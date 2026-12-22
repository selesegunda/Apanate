import unittest
from descargar import norm,resolve
from verificar import verified_detail,verify_registration,calendar_cards
class TestVerificacion(unittest.TestCase):
 def setUp(self):
  self.race={'title':'Carrera Popular de Cádiz','city':'Cádiz','province':'Cádiz','start':'2027-01-17','end':'2027-01-17','url':'https://example.org/carrera','status':'pendiente','price':''}
 def test_ficha_federativa(self):
  html='<h1 class="c_e_title">Carrera Popular de Cádiz</h1><div class="c_e_sub c_e_date">17 de Enero</div><div class="c_e_sub c_e_location">Cádiz</div><a href="https://example.org" class="c_e_link">Sitio oficial</a>'
  r=verified_detail(html,self.race,norm,resolve,'https://atletismorfea.es/calendario/campeonato/prueba')
  self.assertTrue(r['publicable'])
  self.assertEqual(r['official_url'],'https://example.org')
  self.assertEqual(r['status'],'pendiente')
  self.assertIsNone(verified_detail(html.replace('17 de Enero','18 de Enero'),self.race,norm,resolve,'https://example.org'))
 def test_registro_directo(self):
  html='<title>Carrera Popular de Cádiz</title><p>Cádiz · 17/01/2027</p>'
  self.assertTrue(verify_registration(html,self.race,norm)['publicable'])
  self.assertIsNone(verify_registration(html.replace('17/01/2027','18/01/2027'),self.race,norm))
  self.assertIsNone(verify_registration(html.replace('Carrera Popular de Cádiz','Fiesta del pueblo'),self.race,norm))
 def test_calendario(self):
  html='<span>Enero 2027</span><div class="calendar-day"><div class="monthday">17</div><a href="/calendario/campeonato/cadiz"><article><p class="event__title">Carrera Popular de Cádiz</p><span class="event__location">Cádiz</span></article></a>'
  self.assertEqual(list(calendar_cards(html,2027,1))[0]['start'],'2027-01-17')
if __name__=='__main__':unittest.main()
