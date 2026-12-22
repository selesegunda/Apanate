import io, json, unittest
from datetime import date
import openpyxl
from descargar import dates, distance, resolve, parse_rfea, parse_madrid, parse_ics, dedup, label_key
def excel(rows):
    w=openpyxl.Workbook()
    for r in rows:w.active.append(r)
    b=io.BytesIO();w.save(b);return b.getvalue()
class CaptacionTest(unittest.TestCase):
    def test_fecha_y_distancia(self):
        self.assertEqual(dates('19-21/02/2027'),(date(2027,2,19),date(2027,2,21)))
        self.assertEqual(dates('30/04/2027 - 03/05/2027'),(date(2027,4,30),date(2027,5,3)))
        self.assertEqual(distance('Media maratón y 10K'),[10,21.0975])
    def test_localizacion(self):
        self.assertEqual(resolve('Chiclana de la Frontera')[1],'Cádiz')
        self.assertEqual(resolve('San Sebastián')[1],'Gipuzkoa')
        self.assertEqual(resolve('Tallahassee - (USA)')[1],None)
        self.assertEqual(resolve('A designar')[1],None)
    def test_rfea(self):
        data=excel([['Fecha','Disciplina','Competición','Area','Ciudad'],
         ['11/04/2027','Ruta','Media Maratón Ciudad de Chiclana','RFEA','Chiclana de la Frontera'],
         ['11/04/2027','Ruta','Carrera popular (CANCELADA)','RFEA','Madrid'],
         ['11/04/2027','Ruta','Carrera popular','RFEA','Tallahassee - (USA)'],
         ['11/04/2027','Pista Aire libre','Meeting','RFEA','Madrid']])
        rows,unknown,excluded=parse_rfea(data)
        self.assertEqual(len(rows),1)
        self.assertEqual(rows[0]['status'],'pendiente')
        self.assertFalse(rows[0]['publicable'])
        self.assertIsNone(rows[0]['registration_url'])
        self.assertEqual(len(unknown),1)
        self.assertEqual(excluded['cancelada_o_aplazada'],1)
        self.assertTrue(parse_rfea(data,True)[0][0]['publicable'])
    def test_madrid(self):
        data={'@graph':[{'title':'San Silvestre','dtstart':'2027-12-31 16:00:00','free':1,'link':'https://www.madrid.es/'},
        {'title':'Programa semanal','dtstart':'2027-12-31','recurrence':{'frequency':'WEEKLY'}}]}
        rows,_,_=parse_madrid(json.dumps(data).encode())
        self.assertEqual(len(rows),1)
        self.assertTrue(rows[0]['publicable'])
        self.assertEqual(rows[0]['status'],'pendiente') # gratis como público no garantiza inscripción gratuita
    def test_ics(self):
        data=b'BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nSUMMARY:Carrera 10K\r\nLOCATION:Valencia\\, Valencia\r\nDTSTART;VALUE=DATE:20270101\r\nDTEND;VALUE=DATE:20270102\r\nURL:https://example.org/inscrip\r\n cion\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n'
        r=parse_ics(data,'Valencia')[0][0]
        self.assertEqual(r['start'],r['end'])
        self.assertEqual(r['registration_url'],'https://example.org/inscripcion')
    def test_no_fusion_distancias(self):
        base={'city':'Madrid','province':'Madrid','start':'2027-01-01'}
        self.assertNotEqual(label_key({**base,'title':'5 km Carrera de invierno'}),label_key({**base,'title':'10 km Carrera de invierno'}))
if __name__=='__main__':unittest.main()
