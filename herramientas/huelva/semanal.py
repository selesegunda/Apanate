"""Agenda provincial. Las páginas de prensa se revisan aparte."""
import re,json,unicodedata,hashlib,sqlite3,argparse
from pathlib import Path
from datetime import date,datetime,timedelta
from zoneinfo import ZoneInfo
from urllib.request import urlopen,Request
from urllib.parse import urljoin,urlsplit
from collections import Counter
from lxml import html
ROOT=Path(__file__).parent
def norm(s):
    return ' '.join(re.sub('[^a-z0-9]+',' ',unicodedata.normalize('NFD',s.lower()).encode('ascii','ignore').decode()).split())
cities=json.loads((ROOT/'municipios.json').read_text())
names={norm(x):x for x in cities}
names.update({'la antilla':'Lepe','corrales':'Aljaraque','el portil':'Punta Umbría','el rocio':'Almonte','matalascanas':'Almonte'})
def city(s):
    v=' '+norm(s)+' '
    return next((names[k] for k in sorted(names,key=len,reverse=True) if ' '+k+' ' in v),None)
months='enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre'.split()
days='lunes martes miercoles jueves viernes sabado domingo'.split()
def dates(s,base):
    s=norm(s)
    s=re.sub(r"^(\w+ \d+) y (\w+ \d+ de .*)$",r"del \1 al \2",s)
    m=re.fullmatch(r'(?:(del) (\w+) (\d+) al |hasta el )?(\w+) (\d+) de (\w+)(?: de (20\d\d))?',s)
    if not m:return
    rng,d1,n1,d2,n2,mo,y=m.groups()
    b=date(int(y or base.year),months.index(mo)+1,int(n2))
    if days[b.weekday()]!=d2:return
    a=date(b.year,b.month,int(n1)) if rng else base if s.startswith('hasta') else b
    if rng and days[a.weekday()]!=d1:return
    if a<=b:return str(a),str(b)
def agenda(doc,url):
    stamp=date.fromisoformat(doc.xpath('//*[@data-hoy]/@data-hoy')[0])
    for a in doc.xpath('//a[.//span[contains(@class,"ficha-evento-titulo")]]'):
        href=a.get('href','')
        if not re.fullmatch('/agenda/[a-zA-Z0-9_-]+',href):continue
        title=a.xpath('string(.//span[contains(@class,"ficha-evento-titulo")])').strip()
        meta=a.xpath('.//span[contains(@class,"ficha-evento-datos")]')
        if not meta:continue
        place=meta[0].xpath('string(./span[last()])').strip()
        town=city(place) or city(title)
        try:ab=dates(meta[0].text or '',stamp)
        except ValueError:continue
        if not ab or not town:continue
        yield dict(title=title,city=town,start=ab[0],end=ab[1],place=place,url=urljoin(url,href),status='pendiente',source='Huelva.cloud',schedule_type='programa' if ab[0]!=ab[1] else 'sesion')
def sport(doc,url):
    for a in doc.xpath('//article[.//time]'):
        parts=[s.strip() for s in a.itertext() if s.strip()]
        town=city(next((s for s in parts if s.startswith('📍')),''))
        if not town or len(parts)<3 or not a.xpath('.//a/@href'):continue
        stamp=a.xpath('string(.//time/@datetime)')
        if not re.match(r'^\d{4}-\d\d-\d\dT',stamp):continue
        link=urljoin(url,a.xpath('.//a/@href')[0])
        if urlsplit(link).hostname!='playasdecartaya.es':continue
        yield dict(title=parts[1],city=town,start=stamp[:10],end=stamp[:10],url=link,status='pendiente',source='Playas de Cartaya',time=stamp[11:16])
sources=[('https://www.huelva.cloud/agenda',agenda),('https://playasdecartaya.es/eventos/',sport)]
def read(url):
    with urlopen(Request(url,headers={'User-Agent':'Apanate/1.0 (+https://apanate.pages.dev/)'}),timeout=30) as f:
        return html.fromstring(f.read(5000000).decode('utf8','replace'))
def quote(v):
    return "'"+str(v).replace("'","''").replace('\x00','')+"'"

def sql(rows,day):
    yield """CREATE TABLE IF NOT EXISTS huelva_captacion (clave TEXT PRIMARY KEY,inicio TEXT,fin TEXT,estado TEXT,datos TEXT,ultima_vista TEXT);"""
    yield 'CREATE INDEX IF NOT EXISTS huelva_fechas ON huelva_captacion(fin,inicio);'
    for k,x in rows.items():
        values=[k,x['start'],x['end'],x['status'],json.dumps(x,ensure_ascii=False),day]
        yield 'INSERT OR REPLACE INTO huelva_captacion VALUES ('+','.join(map(quote,values))+');'
    yield "DELETE FROM huelva_captacion WHERE fin < date("+quote(day)+",'-7 days') OR ultima_vista < date("+quote(day)+",'-14 days');"

def run(day,folder,cache=None):
    last=day+timedelta(days=34)
    fixes=json.loads((ROOT/'ajustes.json').read_text())
    rows={}; report={}; errors=[]
    def add(x):
        a,b=date.fromisoformat(x['start']),date.fromisoformat(x['end'])
        if a>last or b<day or a>b:return
        assert x['city'] in cities and x['status'] in ['gratis','pago','condicional','pendiente'] and x['url'].startswith('https://')
        x['province']='Huelva'
        title=norm(x['title'])
        if x['source']=='Playas de Cartaya':
            tags=['onupolis','san antonio abad','carrera popular','san silvestre']
            if any(y['city']==x['city'] and y['start']==x['start'] and any(t in title and t in norm(y['title']) for t in tags) for y in rows.values()):return
            if (x['city'],x['start']) in [('Cartaya','2026-12-26'),('Huelva','2026-12-30')]:
                x.update(status='pago')
                if x['city']=='Cartaya':x.update(time='',price='Confirma la hora de salida.')
            elif (x['city'],x['start'])==('Trigueros','2027-01-09'):x.update(status='gratis')
            elif (x['city'],x['start'])==('Villanueva de los Castillejos','2027-01-03'):
                x.update(status='condicional',price='Gratis hasta sub-16. Desde sub-18, 5 €.')
        key=hashlib.sha256(f"{x['city']}|{title}|{b}".encode()).hexdigest()[:32]
        rows.setdefault(key,x)
    for x in json.loads((ROOT/'seleccion.json').read_text()):add(x)
    free=set()
    try:
        # Solo el bloque de resultados filtrado. El calendario inferior incluye también planes de pago.
        doc=html.fromstring((cache/'hFree').read_text()) if cache else read(sources[0][0]+'?cuando=semana&gratis=1')
        if not doc.xpath('//button[contains(.,"Gratis") and @aria-pressed="true"]'):
            raise ValueError('Filtro sin confirmar')
        free={urljoin(sources[0][0],u) for u in doc.xpath('//a[.//span[@class="hora-pueblo"]]/@href')}
    except Exception as exc:
        errors.append(['Filtro de precio',str(exc)[:150]])
    for url,parser in sources:
        try:
            doc=html.fromstring((cache/(urlsplit(url).hostname+'.h')).read_text()) if cache else read(url)
            data=list(parser(doc,url))
            if not data:raise ValueError('Sin fichas reconocibles')
            before=len(rows)
            for x in data:
                if x['start']<'2027-03-01':x.update(fixes.get(x['url'],{}))
                if x['url'] in free and x['status']=='pendiente':
                    x.update(status='gratis',price='Figura en la agenda gratuita. Comprueba aforo y reserva.')
                if not x.get('omitir'):add(x)
            report[url]=[len(data),len(rows)-before]
        except Exception as exc:
            errors.append([url,str(exc)[:180]])
            print('::warning::',url,exc)
    folder.mkdir(exist_ok=True,parents=True)
    stats=dict(inicio=str(day),fin=str(last),total=len(rows),municipios=Counter(x['city'] for x in rows.values()),estados=Counter(x['status'] for x in rows.values()),fuentes=report,errores=errors)
    print(json.dumps(stats,ensure_ascii=False))
    for name,value in [('resumen',stats),('actividades',sorted(rows.values(),key=lambda x:x['start']))]:
        (folder/(name+'.json')).write_text(json.dumps(value,ensure_ascii=False,indent=1))
    if not rows or not report:raise SystemExit('Sin captación fiable. Se mantiene la tabla anterior.')
    script='\n'.join(sql(rows,day))
    with sqlite3.connect(':memory:') as db:
        db.executescript(script)
        db.executescript(script)
        assert db.execute('select count(*) from huelva_captacion').fetchone()[0]==len(rows)
    (folder/'importar.sql').write_text(script)
if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('--desde',type=date.fromisoformat,default=datetime.now(ZoneInfo('Europe/Madrid')).date())
    run(p.parse_args().desde,ROOT/'salida')
