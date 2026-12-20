import unittest
from lxml import html
import captar as c

S={'id':'test','name':'Test','city':'Sevilla','reuse':'review'}
class Tests(unittest.TestCase):
    def test_dates(self):
        self.assertEqual(c.dates('del 22 al 30 de diciembre de 2026'),['2026-12-22','2026-12-30'])
        self.assertEqual(c.dates('31/02/2026'),[])
        self.assertEqual(c.dates('2026-12-19T10:00:00+01:00'),['2026-12-19'])
    def test_prices(self):
        for text,expected in [('Sin información','pendiente'),('Entrada gratuita','gratis'),('Entrada gratuita previa reserva','condicional'),('Precio: 5 €','pago'),('Entrada gratuita; entrada 5 €','pendiente')]:
            self.assertEqual(c.price(text),expected)
    def test_ical(self):
        data=b'BEGIN:VCALENDAR\nBEGIN:VEVENT\nSUMMARY:Taller de ceramica\nDTSTART;VALUE=DATE:20261219\nDTEND;VALUE=DATE:20261221\nDESCRIPTION:Entrada libre\nURL:https://test.example/event\nEND:VEVENT\nEND:VCALENDAR'
        e=list(c.ical(S,data))[0]
        self.assertEqual((e['start'],e['end'],e['status']),('2026-12-19','2026-12-20','gratis'))
        self.assertEqual(e['source_reuse'],'review')
    def test_jsonld_reject_news(self):
        node=html.fromstring('<script type="application/ld+json">{"@type":"NewsArticle","datePublished":"2026-12-19","name":"Agenda"}</script>')
        self.assertEqual(list(c.jsonld(S,node,'https://test.example/news')),[])
    def test_wrong_city(self):
        self.assertIsNone(c.event(S,'Taller','2026-12-19','','https://test.example','',city='Dos Hermanas'))
    def test_dedup(self):
        a=c.event(S,'Belén de prueba','2026-12-19','','https://test.example/a','Sala','Entrada libre')
        b=c.event(S,'Belen de prueba','2026-12-19','','https://test.example/b','Sala','Precio: 5 €')
        result=c.dedup([a,b])
        self.assertEqual(len(result),1)
        self.assertEqual(result[0]['status'],'pendiente')
        self.assertEqual(len(result[0]['references']),2)
    def test_different_venue(self):
        a=c.event(S,'Taller','2026-12-19','','https://test.example/a','Sala A')
        b=c.event(S,'Taller','2026-12-19','','https://test.example/b','Sala B')
        self.assertEqual(len(c.dedup([a,b])),2)
if __name__=='__main__':unittest.main()
