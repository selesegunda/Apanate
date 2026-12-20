"""Indicadores independientes de MAPA (origen) y Junta (minorista)."""
import argparse
import calendar
import datetime as dt
import io
import json
import re
import urllib.request
import urllib.parse
import zipfile
from decimal import Decimal, InvalidOperation
from html.parser import HTMLParser
from pathlib import Path
import openpyxl
import xlrd

ROOT = Path(__file__).resolve().parents[2]
MAPA = "https://www.mapa.gob.es/es/estadistica/temas/estadisticas-agrarias/economia/precios-medios-nacionales/"
JUNTA = "https://www.juntadeandalucia.es/organismos/agriculturapescaaguaydesarrollorural/servicios/estadistica-cartografia/estadisticas-pesqueras/paginas/evolucion-precios-pesca.html"
# Same named series and commercial position across years; no alternate varieties.
FRUIT = {
    1:"Aguacate",2:"Albaricoque",4:"Caqui",5:"Cereza, todas las variedades dulces, excepto picota",7:"Ciruela",9:"Fresa",10:"Granada",
    11:"Higos y brevas",13:"Limón",14:"Mandarina",16:"Manzana Golden",
    17:"Melocotón carne amarilla",18:"Melón Piel de Sapo",20:"Naranja",
    21:"Nectarina carne amarilla",22:"Níspero",23:"Paraguaya",
    24:"Pera Conferencia",25:"Plátano",27:"Sandía",28:"Uva de mesa con semillas"
}
VEG = {
    1:"Acelga",2:"Ajo seco",3:"Alcachofa",5:"Berenjena",6:"Brócoli",
    7:"Calabacín",10:"Cebolla",12:"Coliflor",14:"Escarola",16:"Espinaca",
    18:"Haba verde",19:"Judía verde tipo plana",20:"Lechuga romana",
    22:"Pepino",23:"Pimiento verde tipo italiano",24:"Puerro",
    27:"Col-repollo hoja lisa",28:"Tomate redondo liso",29:"Zanahoria"
}
AGRI = {**{f"frutas-{k}":v for k,v in FRUIT.items()}, **{f"hortalizas-{k}":v for k,v in VEG.items()}}
FISH = {
    "pescados-1":("CABALLA","Caballa"),
    "pescados-4":("SARDINA","Nacional"),
    "pescados-10":("LUBINA O ROBALO","Acuicultura <= 600gr."),
    "pescados-11":("MERLUZA","Grande/Pincho"),
    "pescados-18":("CHOCO O JIBIA O SEPIA","Entero sin limpiar"),
}
THRESHOLD = Decimal(".05")

def clean(s): return " ".join(str(s or "").split()).casefold()

def val(v):
    if isinstance(v,bool): return None
    try:
        x=Decimal(str(v).strip().replace(",","."))
        return x if x.is_finite() and x>0 else None
    except (InvalidOperation,ValueError): return None

def add(target,year,week,v,today):
    v=val(v)
    if v is None: return
    try: day=dt.date.fromisocalendar(year,week,7)
    except ValueError: return
    if day<=today: target[day]=v

def mapa_series(blob,year,today):
    w=openpyxl.load_workbook(io.BytesIO(blob),read_only=True,data_only=True)
    try: rows=list(w.active.values)
    finally: w.close()
    if rows[1][0]!=year or clean(rows[0][0])!="precios medios nacionales":
        raise ValueError(f"MAPA: año o cabecera incorrectos ({year})")
    cols={i:int(m[1]) for i,v in enumerate(rows[6]) if (m:=re.fullmatch(r"Semana\s+(\d{1,2})",str(v or ""),re.I))}
    if not cols: raise ValueError("MAPA: sin semanas")
    result={k:{} for k in AGRI}
    names={clean(v):k for k,v in AGRI.items()}
    seen=set()
    for row in rows[8:]:
        label=re.fullmatch(r"(.*?)\s*\(€/100\s*(kg|ud)\)\s*",str(row[2] or ""),re.I)
        if not label: continue
        key=names.get(clean(label[1]))
        if key is None: continue
        expected_unit="ud" if key in {"hortalizas-14","hortalizas-20"} else "kg"
        expected_stage="(12)" if key in {"frutas-13","frutas-14","frutas-20"} else "(13)"
        if key in seen or clean(label[2])!=expected_unit or clean(row[1])!=expected_stage:
            raise ValueError(f"MAPA: cambio de definición {key}")
        seen.add(key)
        for col,week in cols.items(): add(result[key],year,week,row[col],today)
    if len(seen)<len(AGRI)*.8: raise ValueError("MAPA: cobertura de referencias insuficiente")
    return result

def junta_series(blob,year,today):
    w=xlrd.open_workbook(file_contents=blob)
    s=w.sheet_by_name("PRECIOS SEMANALES")
    cols={i:int(v) for i,v in enumerate(s.row_values(7)) if i>=3 and isinstance(v,(int,float)) and 1<=v<=53 and v==int(v)}
    if not cols: raise ValueError("Junta: sin semanas")
    result={k:{} for k in FISH}
    names={tuple(map(clean,v)):k for k,v in FISH.items()}
    species=""
    seen=set()
    for i in range(8,s.nrows):
        row=s.row_values(i)
        if clean(row[1]): species=clean(row[1])
        key=names.get((species,clean(row[2])))
        if key is None: continue
        if key in seen: raise ValueError(f"Junta: referencia duplicada {key}")
        seen.add(key)
        for col,week in cols.items(): add(result[key],year,week,row[col],today)
    if len(seen)!=len(FISH): raise ValueError("Junta: referencias incompletas")
    return result

def year_prior(d):
    return d.replace(year=d.year-1,day=min(d.day,calendar.monthrange(d.year-1,d.month)[1]))

def summarize(series,newest):
    if not series: return None
    last=max(series)
    start=year_prior(last)
    window={d:v for d,v in series.items() if start<=d<=last}
    value=window[last]
    prev=series.get(last-dt.timedelta(days=7))
    trend=None
    if prev is not None:
        change=(value-prev)/prev
        trend="up" if change>=THRESHOLD else "down" if change<=-THRESHOLD else "stable"
    lo,hi=min(window.values()),max(window.values())
    position=level=None
    if len(window)>=40 and min(window)<=start+dt.timedelta(days=28):
        if hi==lo: position,level=50,"constant"
        else:
            ratio=(value-lo)/(hi-lo)
            position=round(float(ratio)*100,2)
            level="minimum" if value==lo else "maximum" if value==hi else "very-low" if ratio<Decimal(".20") else "low" if ratio<Decimal(".40") else "middle" if ratio<Decimal(".60") else "high" if ratio<Decimal(".80") else "very-high"
    return {"date":last.isoformat(),"windowStart":start.isoformat(),"observations":len(window),
            "trend":trend,"position":position,"level":level,"currentSeries":last==newest}

class Links(HTMLParser):
    def __init__(self): super().__init__(); self.links=[]; self.href=None; self.label=""
    def handle_starttag(self,tag,attrs):
        if tag=="a": self.href=dict(attrs).get("href"); self.label=""
    def handle_data(self,data):
        if self.href: self.label+=data
    def handle_endtag(self,tag):
        if tag=="a" and self.href: self.links.append((self.href,clean(self.label))); self.href=None

def download(url):
    req=urllib.request.Request(url,headers={"User-Agent":"Apanate/1.0 (public statistics; https://apanate.pages.dev/)"})
    with urllib.request.urlopen(req,timeout=60) as res:
        data=res.read(20_000_001)
    if len(data)>20_000_000: raise ValueError("Archivo demasiado grande")
    return data

def links(url):
    p=Links(); p.feed(download(url).decode("utf-8",errors="replace"))
    for href,label in p.links:
        full=urllib.parse.urljoin(url,href)
        if urllib.parse.urlsplit(full).netloc==urllib.parse.urlsplit(url).netloc:
            yield full,label

MONTHS="enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre".split()

def choose_mapa(links_,today):
    selected={}
    for url,_ in links_:
        m=re.search(r"precios_medios_nacionales_(\d{4})(?:-?s(\d{1,2}))?\.xlsx$",url,re.I)
        if m:
            year=int(m[1]); week=int(m[2] or 0)
            if today.year-1<=year<=today.year and (year not in selected or week>selected[year][0]):
                selected[year]=(week,url)
    return {y:x[1] for y,x in selected.items()}

def choose_junta(links_,today):
    selected={}
    for url,label in links_:
        m=re.search(r"precios pesqueros\s+(\w+)\s+(\d{4})",label)
        if m and m[1] in MONTHS and url.lower().endswith(".xls"):
            year=int(m[2]); month=MONTHS.index(m[1])+1
        else:
            m=re.search(r"año\s+(\d{4})\s*\(\.xls\)",label)
            if not m or not url.lower().endswith(".zip"): continue
            year=int(m[1]); month=13
        if today.year-1<=year<=today.year and (year not in selected or month>selected[year][0]):
            selected[year]=(month,url)
    return {y:x[1] for y,x in selected.items()}

def unpack_junta(blob):
    if not zipfile.is_zipfile(io.BytesIO(blob)): return blob
    with zipfile.ZipFile(io.BytesIO(blob)) as z:
        matches=[n for n in z.namelist() if n.lower().endswith(".xls") and "diciembre" in n.lower()]
        if len(matches)!=1 or z.getinfo(matches[0]).file_size>20_000_000:
            raise ValueError("Junta: archivo anual sin diciembre identificable")
        return z.read(matches[0])

def collect(selected,reader,today,unpack=lambda b:b):
    series={}
    if not selected or max(selected)<today.year-1: raise ValueError("No hay archivos recientes")
    for year,url in sorted(selected.items()):
        blob=Path(url).read_bytes() if isinstance(url,Path) else download(url)
        for k,values in reader(unpack(blob),year,today).items(): series.setdefault(k,{}).update(values)
    return series

def build(agri,fish):
    sources={}
    items={}
    for key,series,names,url,label in [
        ("mapa",agri,AGRI,MAPA,"MAPA · origen (España)"),
        ("junta",fish,{k:f"{a.title()} · {b}" for k,(a,b) in FISH.items()},JUNTA,"Junta · minorista (Andalucía)")]:
        dated=[d for values in series.values() for d in values]
        if not dated: raise ValueError(f"Sin datos de {key}")
        newest=max(dated)
        sources[key]={"label":label,"url":url,"latestWeekEnding":newest.isoformat()}
        for id,name in names.items():
            value=summarize(series.get(id,{}),newest)
            if value is not None: items[id]={"source":key,"reference":name,**value}
    return {"schema":2,"thresholdPercent":5,"sources":sources,"items":items}

def main():
    p=argparse.ArgumentParser()
    p.add_argument("--mapa",nargs="*",type=str,help="AÑO=ruta local")
    p.add_argument("--junta",nargs="*",type=str,help="AÑO=ruta local")
    p.add_argument("--output",type=Path,default=ROOT/"de-temporada"/"indicadores-precios.json")
    p.add_argument("--today",type=dt.date.fromisoformat,default=dt.date.today())
    a=p.parse_args()
    def local(values): return {int(y):Path(f) for y,f in (s.split("=",1) for s in values)}
    mapa=local(a.mapa) if a.mapa else choose_mapa(links(MAPA),a.today)
    junta=local(a.junta) if a.junta else choose_junta(links(JUNTA),a.today)
    payload=build(collect(mapa,mapa_series,a.today),collect(junta,junta_series,a.today,unpack_junta))
    if a.output.exists():
        previous=json.loads(a.output.read_text())
        if previous.get("schema")==2:
            for k,source in payload["sources"].items():
                if previous["sources"][k]["latestWeekEnding"]>source["latestWeekEnding"]:
                    raise ValueError(f"{k}: fuente retrocede; se conserva memoria")
            for k,old in previous["items"].items():
                if k not in payload["items"] or payload["items"][k]["date"]<old["date"]:
                    raise ValueError(f"{k}: pérdida de datos; se conserva memoria")
    a.output.parent.mkdir(parents=True,exist_ok=True)
    temp=a.output.with_suffix(".tmp")
    temp.write_text(json.dumps(payload,ensure_ascii=False,indent=2)+"\n")
    temp.replace(a.output)
    print(f"{len(payload['items'])} referencias",[(k,v["latestWeekEnding"]) for k,v in payload["sources"].items()])

if __name__=="__main__": main()
