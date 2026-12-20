import datetime as dt
import unittest
from decimal import Decimal
from actualizar import summarize, val, choose_mapa, choose_junta, build, AGRI, FISH

class Tests(unittest.TestCase):
    def setUp(self): self.last=dt.date(2026,12,13)
    def trend(self,n):
        return summarize({self.last-dt.timedelta(days=7):Decimal("100"),self.last:Decimal(n)},self.last)["trend"]
    def test_threshold(self):
        for value,trend in [("105","up"),("95","down"),("104.999","stable"),("95.001","stable"),("100","stable")]:
            self.assertEqual(self.trend(value),trend)
    def test_missing_week(self):
        self.assertIsNone(summarize({self.last-dt.timedelta(days=14):Decimal("100"),self.last:Decimal("120")},self.last)["trend"])
    def test_rolling_year(self):
        s={self.last-dt.timedelta(weeks=i):Decimal(100+i) for i in range(53)}
        s[self.last-dt.timedelta(weeks=54)]=Decimal("1")
        r=summarize(s,self.last)
        self.assertEqual(r["position"],0); self.assertEqual(r["level"],"minimum")
    def test_no_history(self):
        self.assertIsNone(summarize({self.last:Decimal(10)},self.last)["position"])
    def test_values(self):
        self.assertEqual(val("12,5"),Decimal("12.5"))
        for v in ["-","",None,0,-1,"NaN",True]: self.assertIsNone(val(v))
    def test_sources(self):
        data=build({next(iter(AGRI)):{self.last:Decimal(10)}},{next(iter(FISH)):{self.last:Decimal(15)}})
        self.assertEqual(data["schema"],2);self.assertEqual(data["thresholdPercent"],5)
        self.assertEqual(set(x["source"] for x in data["items"].values()),{"mapa","junta"})
    def test_mapa_links(self):
        self.assertEqual(choose_mapa([("https://x/precios_medios_nacionales_2026-s36.xlsx",""),("https://x/precios_medios_nacionales_2026-s50.xlsx","")],self.last),{2026:"https://x/precios_medios_nacionales_2026-s50.xlsx"})
    def test_junta_links(self):
        self.assertEqual(choose_junta([("https://x/a.xls","precios pesqueros enero 2026 (.xls)"),("https://x/b.xls","precios pesqueros octubre 2026 (.xls)"),("https://x/c.zip","año 2025(.xls)")],self.last),{2026:"https://x/b.xls",2025:"https://x/c.zip"})
