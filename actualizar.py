"""Indicadores derivados de cotizaciones semanales MERCASA difundidas por MAPA."""
import argparse
import calendar
import datetime as dt
import io
import json
import math
import re
import urllib.request
from decimal import Decimal
from pathlib import Path
import openpyxl

SOURCE = "https://www.mapa.gob.es/dam/mapa/contenido/alimentacion/servicios/observatorio-de-precios-de-los-alimentos/sistema-de-informacion-de-precios-origen---destino/cuadro-de-precios-semanales.xlsx"
LANDING = "https://www.mapa.gob.es/es/alimentacion/temas/observatorio-cadena/cadenas-valor/sistema-de-precios-om"
LEGAL = "https://www.mapa.gob.es/es/atencion-al-ciudadano/aviso-legal"
ROOT = Path(__file__).resolve().parents[2]
# Explicit matching. Varieties/size are shown with the indicator, not hidden.
MAP = {
    "frutas-13": "Limón", "frutas-14": "Clementina",
    "frutas-16": "Manzana golden", "frutas-20": "Naranja tipo Navel",
    "frutas-24": "Pera de agua o blanquilla", "frutas-25": "Plátano",
    "hortalizas-1": "Acelga", "hortalizas-7": "Calabacín",
    "hortalizas-10": "Cebolla", "hortalizas-19": "Judía verde plana",
    "hortalizas-20": "Lechuga Romana", "hortalizas-23": "Pimiento verde",
    "hortalizas-28": "Tomate redondo liso", "hortalizas-29": "Zanahoria",
    "pescados-1": "Caballa", "pescados-3": "Trucha",
    "pescados-4": "Sardinas", "pescados-6": "Jurel",
    "pescados-11": "Merluza 2,5 a 5 kg. G.S.", "pescados-16": "Mejillón"
}

def clean(s):
    return " ".join(str(s or "").split()).casefold()

def year_prior(d):
    return d.replace(year=d.year-1, day=min(d.day,calendar.monthrange(d.year-1,d.month)[1]))

def read_series(blob, today):
    wb=openpyxl.load_workbook(io.BytesIO(blob),read_only=True,data_only=True)
    metadata=wb.properties.modified.isoformat() if wb.properties.modified else None
    data={name:{} for name in MAP.values()}
    names={clean(name):name for name in data}
    for year in range(today.year-2,today.year+1):
        if str(year) not in wb.sheetnames:
            continue
        rows=list(wb[str(year)].values)
        sections=[i for i,r in enumerate(rows) if len(r)>2 and clean(r[2])=="precios mercasa"]
        if len(sections)!=1:
            raise ValueError(f"{year}: sección PRECIOS MERCASA no identificada")
        header=rows[sections[0]+1]
        columns={i:int(m.group(1)) for i,v in enumerate(header) if (m:=re.fullmatch(r"S\s*(\d{1,2})",str(v or ""),re.I))}
        if len(columns)<52: raise ValueError(f"{year}: cabecera de semanas incompleta")
        seen=set()
        for row in rows[sections[0]+2:]:
            name=names.get(clean(row[2] if len(row)>2 else None))
            if name is None: continue
            if name in seen: raise ValueError(f"{year}: fila duplicada {name}")
            seen.add(name)
            unit=clean(row[3])
            if unit not in {"kg","unidad"}: raise ValueError(f"Unidad inesperada: {name}")
            for col,week in columns.items():
                v=row[col] if col<len(row) else None
                if isinstance(v,bool) or not isinstance(v,(int,float)) or not math.isfinite(v) or v<=0: continue
                try: day=dt.date.fromisocalendar(year,week,7)
                except ValueError: continue
                if day>today: continue
                data[name][day]=Decimal(str(v))
    wb.close()
    if not any(data.values()): raise ValueError("No se encontraron cotizaciones válidas")
    return data,metadata

def summarize(series, newest):
    # No trend with a missing immediately preceding week; null is not stable.
    if not series: return None
    last=max(series)
    start=year_prior(last)
    window={d:v for d,v in series.items() if start<=d<=last}
    value=window[last]
    prev=series.get(last-dt.timedelta(days=7))
    trend=None
    if prev is not None:
        change=(value-prev)/prev
        trend="up" if change>=Decimal(".10") else "down" if change<=Decimal("-.10") else "stable"
    lo,hi=min(window.values()),max(window.values())
    sufficient=len(window)>=40 and min(window)<=start+dt.timedelta(days=28)
    position=None
    level=None
    if sufficient:
        if hi==lo: position,level=50,"constant"
        else:
            ratio=(value-lo)/(hi-lo)
            position=round(float(ratio)*100,2)
            level="minimum" if value==lo else "maximum" if value==hi else "very-low" if ratio<Decimal(".20") else "low" if ratio<Decimal(".40") else "middle" if ratio<Decimal(".60") else "high" if ratio<Decimal(".80") else "very-high"
    return {"date":last.isoformat(),"windowStart":start.isoformat(),"observations":len(window),
            "trend":trend,"position":position,"level":level,"currentSeries":last==newest}

def build(blob,today):
    series,modified=read_series(blob,today)
    newest=max(d for values in series.values() for d in values)
    items={}
    for id,name in MAP.items():
        result=summarize(series[name],newest)
        if result is not None: items[id]={"reference":name,**result}
    if len(items)<len(MAP)*.8: raise ValueError("Cobertura inesperadamente baja: no se sustituye la memoria")
    return {"schema":1,"source":"MERCASA · MAPA","sourceUrl":LANDING,
            "downloadUrl":SOURCE,"reuseConditions":LEGAL,"workbookModified":modified,
            "latestWeekEnding":newest.isoformat(),"items":items}

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--input",type=Path,help="Libro local, para prueba sin red")
    parser.add_argument("--output",type=Path,default=ROOT/"de-temporada"/"indicadores-precios.json")
    parser.add_argument("--today",type=dt.date.fromisoformat,default=dt.date.today())
    args=parser.parse_args()
    if args.input: blob=args.input.read_bytes()
    else:
        request=urllib.request.Request(SOURCE,headers={"User-Agent":"Apanate/1.0 (weekly public statistics; https://apanate.pages.dev/)"})
        with urllib.request.urlopen(request,timeout=60) as response:
            if response.status!=200: raise ValueError(f"HTTP {response.status}")
            blob=response.read(12_000_001)
    if len(blob)>12_000_000: raise ValueError("Libro demasiado grande")
    payload=build(blob,args.today)
    if args.output.exists():
        previous=json.loads(args.output.read_text())
        if previous.get("latestWeekEnding","")>payload["latestWeekEnding"]:
            raise ValueError("Fuente anterior a la memoria: se conserva la versión previa")
    args.output.parent.mkdir(parents=True,exist_ok=True)
    temp=args.output.with_suffix(".tmp")
    temp.write_text(json.dumps(payload,ensure_ascii=False,indent=2)+"\n")
    temp.replace(args.output)
    print(f"{len(payload['items'])}/{len(MAP)} series; fecha de cierre de última semana {payload['latestWeekEnding']}")
if __name__=="__main__": main()
