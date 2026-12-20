import datetime as dt
from decimal import Decimal
import unittest
from actualizar import summarize, year_prior

class TestIndicators(unittest.TestCase):
 def setUp(self):
    self.last=dt.date(2026,1,4)
    self.series={self.last-dt.timedelta(weeks=i):Decimal(100) for i in range(53)}
 def result(self,value):
    self.series[self.last]=Decimal(str(value))
    return summarize(self.series,self.last)
 def test_10_percent(self):
    self.assertEqual(self.result(110)["trend"],"up")
    self.assertEqual(self.result(90)["trend"],"down")
    self.assertEqual(self.result(109.99)["trend"],"stable")
    self.assertEqual(self.result(90.01)["trend"],"stable")
 def test_min_max(self):
    self.assertEqual(self.result(110)["position"],100)
    self.assertEqual(self.result(90)["position"],0)
    self.assertEqual(self.result(100)["level"],"constant")
 def test_missing_previous(self):
    del self.series[self.last-dt.timedelta(days=7)]
    self.assertIsNone(self.result(110)["trend"])
 def test_insufficient(self):
    self.assertIsNone(summarize({self.last:Decimal(3)},self.last)["position"])
 def test_rolling(self):
    self.assertEqual(year_prior(dt.date(2024,2,29)),dt.date(2023,2,28))
    self.assertEqual(self.result(100)["windowStart"],"2025-01-04")
 def test_no_data(self):
    self.assertIsNone(summarize({},self.last))
if __name__=="__main__":unittest.main()
