"""Captación semanal de Cádiz: fechas explícitas, sin inferir gratuidad."""
import argparse, html as stdhtml, hashlib, json, re, sqlite3, unicodedata
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta
from pathlib import Path
from urllib.parse import urljoin, urlsplit
from urllib.request import Request, urlopen
from zoneinfo import ZoneInfo
from lxml import html
ROOT=Path(__file__).parent
CITIES=json.loads((ROOT/'municipios.json').read_text())
def norm(s):
    return ' '.join(re.sub('[^a-z0-9]+',' ',unicodedata.normalize('NFD',str(s).lower()).encode('ascii','ignore').decode()).split())
NAMES={norm(c):c for c in CITIES}
NAMES.update({'jerez':'Jerez de la Frontera','chiclana':'Chiclana de la Frontera','sanlucar':'Sanlúcar de Barrameda','la linea':'La Línea de la Concepción','el puerto':'El Puerto de Santa María','vejer':'Vejer de la Frontera','conil':'Conil de la Frontera','arcos':'Arcos de la Frontera','castellar':'Castellar de la Frontera','jimena':'Jimena de la Frontera','setenil':'Setenil de las Bodegas','benalup':'Benalup-Casas Viejas','zahara de la sierra':'Zahara','sotogrande':'San Roque','palmones':'Los Barrios','facinas':'Tarifa','tahivilla':'Tarifa','bolonia':'Tarifa','almarchal':'Tarifa','la zarzuela':'Tarifa','jedula':'Arcos de la Frontera','benamahoma':'Grazalema','coto de bornos':'Bornos','zahara de los atunes':'Barbate'})
def town(s):
    n=' '+norm(s)+' '
    return next((NAMES[k] for k in sorted(NAMES,key=len,reverse=True) if ' '+k+' ' in n),None)
def clean(s):return ' '.join(str(s or '').split())
def txt(el,x):return clean(el.xpath('string('+x+')'))
def cls(c):return 'contains(concat(" ",normalize-space(@class)," ")," '+c+' ")'
def read(url):
    with urlopen(Request(url,headers={'User-Agent':'Apanate/1.0 (+https://apanate.pages.dev/)'}),timeout=25) as f:return f.read(8_000_000).decode('utf8','replace')
def page(url):return html.fromstring(read(url))
def dte(s):
    for fmt in ('%Y-%m-%d','%d-%m-%Y','%d/%m/%Y','%Y%m%d'):
        try:return datetime.strptime(s[:10] if fmt!='%Y%m%d' else s[:8],fmt).date()
        except ValueError:pass
    return None
def status(text):
    n=norm(text)
    if re.search(r'\b(?:entrada|acceso|actividad|inscripcion) (?:es )?(?:libre y )?gratuit[ao]\b|\bentrada libre\b',n):
        if re.search(r'\b(?:reserva|inscripcion|aforo|hasta completar|plazas)\b',n):return 'condicional'
        return 'gratis'
    if re.search(r'\b(?:precio|entrada|inscripcion)(?: general)?\s*[:=]?\s*\d+(?:[.,]\d+)?\s*(?:€|euros?)',text,re.I) and not re.search(r'\b0\s*€',text):return 'pago'
    return 'pendiente'
def row(title,city,a,b,url,source,place='',time='',price='',state='pendiente',**kw):
    if not a or not b or not city or not title or not url:return
    return dict(title=clean(title),city=city,start=str(a),end=str(b),url=url,source=source,place=clean(place),time=clean(time),price=clean(price),status=state,province='Cádiz',schedule_type='programa' if a!=b else 'sesion',**kw)
def campo(day,last):
    found={}
    start=day.replace(day=1)
    while start<=last:
        url=f'https://eventoscampodegibraltar.com/agenda/{start.year}/{start.month}'
        doc=page(url)
        sections=doc.xpath('//section['+cls('calendar-list__day')+']')
        if not sections:raise ValueError('Calendario no reconocido '+url)
        for sec in sections:
            a=dte(sec.get('aria-labelledby','').removeprefix('dia-'))
            if not a:continue
            for el in sec.xpath('.//a['+cls('calendar-list__row')+']'):
                href=urljoin(url,el.get('href',''));title=txt(el,'.//span['+cls('calendar-list__title')+']')
                place=txt(el,'.//span['+cls('calendar-list__place')+']');city=town(place.split('·')[-1]) or town(title)
                if not city:continue
                t=txt(el,'.//span['+cls('calendar-list__time')+']')
                if not re.fullmatch(r'\d\d:\d\d',t):t=''
                if href not in found:found[href]=[title,city,place,t,set()]
                found[href][-1].add(a)
        start=(start.replace(day=28)+timedelta(days=4)).replace(day=1)
    candidates=[]
    for href,(title,city,place,t,dates) in found.items():
        if max(dates)>=day and min(dates)<=last:candidates.append(href)
    # Consulta limitada de fichas Schema.org; rotación semanal para repartir carga.
    candidates.sort(key=lambda href:hashlib.sha256((str(day.isocalendar()[:2])+href).encode()).hexdigest())
    def details(href):
        try:
            for node in page(href).xpath('//script[@type="application/ld+json"]'):
                obj=json.loads(node.text or '{}')
                if obj.get('@type')!='Event':continue
                if str(obj.get('eventStatus','')).endswith(('EventCancelled','EventPostponed')):return href,('omitir','')
                offer=obj.get('offers') or {};price=offer.get('price') if isinstance(offer,dict) else None
                if obj.get('isAccessibleForFree') is True or str(price) in ('0','0.0','0.00'):
                    desc=norm(obj.get('description',''))
                    return href,('condicional' if re.search(r'\b(reserva|inscripcion|aforo|plazas)\b',desc) else 'gratis','')
                try:
                    if float(price)>0:return href,('pago',str(price)+' €')
                except (TypeError,ValueError):pass
        except Exception:pass
        return href,('pendiente','')
    with ThreadPoolExecutor(max_workers=3) as pool:
        classified=dict(pool.map(details,candidates[:24]))
    for href,(title,city,place,t,dates) in found.items():
        a,b=min(dates),max(dates);exclude=[str(a+timedelta(days=i)) for i in range((b-a).days+1) if a+timedelta(days=i) not in dates]
        state,price=classified.get(href,('pendiente',''))
        if state!='omitir':
            yield row(title,city,a,b,href,'Eventos Campo de Gibraltar',place,t,exclude=exclude,state=state,price=price)
def sierra(day,last):
    url='https://grazalemaconencanto.com/eventos.ics'
    raw=re.sub(r'\r?\n[ \t]','',read(url))
    if 'BEGIN:VCALENDAR' not in raw:raise ValueError('iCalendar no reconocido')
    def unescape(s):return s.replace(r'\n',' ').replace(r'\N',' ').replace(r'\,',',').replace(r'\;',';').replace(r'\\','\\')
    for block in raw.split('BEGIN:VEVENT')[1:]:
        data={}
        for line in block.split('END:VEVENT')[0].splitlines():
            if ':' not in line:continue
            k,v=line.split(':',1);data[k.split(';')[0]]=unescape(v)
        if data.get('STATUS')=='CANCELLED':continue
        start=data.get('DTSTART','');end=data.get('DTEND',start);a,b=dte(start),dte(end)
        if not a or not b:continue
        if len(end)==8 and end!=start:b-=timedelta(days=1)
        title=data.get('SUMMARY','');place=data.get('LOCATION','');city=town(place) or town(title)
        href=data.get('URL','');desc=data.get('DESCRIPTION','');t=start[9:11]+':'+start[11:13] if 'T' in start else ''
        yield row(title,city,a,b,href,'Grazalema con Encanto (iCalendar)',place,t,state=status(desc))
def cadiz(day,last):
    root='https://institucional.cadiz.es/eventos'
    for i in range(7):
        url=root+(f'?page={i}' if i else '')
        doc=page(url);cards=doc.xpath('//div['+cls('views-row')+']')
        if not cards:break
        for el in cards:
            dates=el.xpath('.//span[@property="dc:date"]/@content')
            if not dates:continue
            a,b=dte(dates[0]),dte(dates[-1])
            title=txt(el,'.//div['+cls('views-field-title')+']')
            href=el.xpath('.//div['+cls('views-field-view-node')+']//a/@href')
            if not href:continue
            place=txt(el,'.//div['+cls('views-field-field-direccion')+']//div['+cls('field-content')+']')
            desc=txt(el,'.//div['+cls('views-field-body')+']')
            yield row(title,'Cádiz',a,b,urljoin(url,href[0]),'Ayuntamiento de Cádiz',place,state=status(desc))
        if not doc.xpath('//ul['+cls('pager')+']//a[contains(@href,"page='+str(i+1)+'")]'):break
def jerez(day,last):
    root='https://www.jerez.es/eventos';url=root;seen=set()
    for _ in range(6):
        doc=page(url)
        for el in doc.xpath('//div['+cls('articletype-0')+' and .//time]'):
            ael=el.xpath('.//a[contains(@href,"/eventos/detalle/")]')
            if not ael:continue
            x=ael[0];s=txt(el,'.//time');a=dte(s)
            title=clean(x.text_content());href=urljoin(url,x.get('href'))
            time=s[11:16] if len(s)>=16 else ''
            yield row(title,'Jerez de la Frontera',a,a,href,'Ayuntamiento de Jerez',time=time)
        seen.add(url);links=[urljoin(url,h) for h in doc.xpath('//ul['+cls('f3-widget-paginator')+']//a/@href')]
        nxt=[h for h in links if h not in seen and 'currentPage' in h]
        if not nxt:break
        url=nxt[0]
def chiclana(day,last):
    url='https://www.chiclana.es/agenda-de-eventos/'
    doc=page(url)
    for el in doc.xpath('//div['+cls('card-news__content')+' and .//time]'):
        ael=el.xpath('.//h3/a[@href]')
        if not ael:continue
        ael=ael[0];start=el.xpath('.//time['+cls('card-news__date--start')+']/@datetime');end=el.xpath('.//time['+cls('card-news__date--end')+']/@datetime')
        t=el.xpath('.//time['+cls('card-news__date--hourstart')+']/@datetime')
        if not start:continue
        a=dte(start[0]);b=dte(end[0]) if end else a
        yield row(ael.text_content(),'Chiclana de la Frontera',a,b,urljoin(url,ael.get('href')),'Ayuntamiento de Chiclana',txt(el,'.//div['+cls('card-news__location')+']'),t[0] if t else '')
def guia(day,last):
    url='https://guiadecadiz.com/es/agenda-mas-eventos/'
    doc=page(url)
    for el in doc.xpath('//a[.//div['+cls('short_info')+'] and contains(@href,"/es/agenda/")]'):
        city=town(txt(el,'.//small[1]'));dates=re.findall(r'\d\d/\d\d/20\d\d',txt(el,'.//small['+cls('sig')+']'))
        if not dates:continue
        yield row(txt(el,'.//h3'),city,dte(dates[0]),dte(dates[-1]),urljoin(url,el.get('href')),'Guía de Cádiz')
def carnaval(day,last):
    base='https://www.carnavaldecadiz.com/wp-json/tribe/events/v1/events'
    for n in range(1,6):
        url=f'{base}?start_date={day}&end_date={last}&per_page=50&page={n}'
        data=json.loads(read(url))
        for x in data.get('events',[]):
            if x.get('status')!='publish':continue
            v=x.get('venue') or {};city=town(v.get('city',''))
            if not city:continue
            a,b=dte(x.get('start_date','')),dte(x.get('end_date',''))
            cost=clean(stdhtml.unescape(x.get('cost') or ''))
            state='pendiente'
            values=(x.get('cost_details') or {}).get('values') or []
            try:
                amounts=[float(v) for v in values]
                if amounts and min(amounts)>0:state='pago'
                elif amounts and max(amounts)==0:state='gratis'
                elif amounts and min(amounts)==0:state='condicional'
            except (TypeError,ValueError):pass
            if norm(cost) in ('gratis','gratuito','entrada libre'):state='gratis'
            yield row(stdhtml.unescape(x.get('title','')),city,a,b,x.get('url',''),'Carnaval de Cádiz (API JSON)',v.get('venue',''),'' if x.get('all_day') else x.get('start_date','')[11:16],cost,state)
        if n>=data.get('total_pages',1):break
SOURCES=[campo,sierra,cadiz,jerez,chiclana,guia,carnaval]
def quote(v):return "'"+str(v).replace("'","''").replace('\x00','')+"'"
def sql(rows,day):
    yield 'CREATE TABLE IF NOT EXISTS cadiz_captacion (clave TEXT PRIMARY KEY,inicio TEXT,fin TEXT,estado TEXT,datos TEXT,ultima_vista TEXT);'
    yield 'CREATE INDEX IF NOT EXISTS cadiz_fechas ON cadiz_captacion(fin,inicio);'
    for k,x in rows.items():
        yield 'INSERT INTO cadiz_captacion VALUES ('+','.join(map(quote,[k,x['start'],x['end'],x['status'],json.dumps(x,ensure_ascii=False),day]))+") ON CONFLICT(clave) DO UPDATE SET inicio=excluded.inicio,fin=excluded.fin,estado=CASE WHEN excluded.estado='pendiente' AND cadiz_captacion.fin=excluded.fin THEN cadiz_captacion.estado ELSE excluded.estado END,datos=CASE WHEN excluded.estado='pendiente' AND cadiz_captacion.fin=excluded.fin AND cadiz_captacion.estado<>'pendiente' THEN cadiz_captacion.datos ELSE excluded.datos END,ultima_vista=excluded.ultima_vista;"
    yield 'DELETE FROM cadiz_captacion WHERE fin < date('+quote(day)+",'-7 days');"
def run(day,folder):
    last=day+timedelta(days=34);rows={}; urls={};report={};errors=[]
    def add(x):
        if not x:return
        a,b=dte(x['start']),dte(x['end'])
        if not a or not b or a>b or a>last or b<day or x['city'] not in CITIES or not x['url'].startswith('https://'):return
        key=hashlib.sha256(f"{norm(x['city'])}|{norm(x['title'])}|{x['url'] if x['source']=='Eventos Campo de Gibraltar' else x['start']}|{x.get('time','')}".encode()).hexdigest()[:32]
        u=(x['url'],x['start'],norm(x['title']))
        old=rows.get(key)
        if old is not None and old['status']!='pendiente':return
        if u in urls and urls[u]!=key:return
        rows[key]=x;urls[u]=key
    for x in json.loads((ROOT/'seleccion.json').read_text()):add(x)
    for source in SOURCES:
        try:
            records=list(source(day,last)); before=len(rows)
            for x in records:add(x)
            report[source.__name__]={'recibidos':sum(x is not None for x in records),'nuevos':len(rows)-before}
            if not any(records):raise ValueError('Sin registros reconocidos')
        except Exception as exc:
            errors.append([source.__name__,str(exc)[:200]]);print('::warning::',source.__name__,exc,flush=True)
    stats=dict(inicio=str(day),fin=str(last),total=len(rows),municipios=Counter(x['city'] for x in rows.values()),estados=Counter(x['status'] for x in rows.values()),fuentes=report,errores=errors)
    folder.mkdir(exist_ok=True,parents=True)
    for n,v in [('resumen',stats),('actividades',sorted(rows.values(),key=lambda x:x['start']))]:(folder/(n+'.json')).write_text(json.dumps(v,ensure_ascii=False,indent=2))
    print(json.dumps(stats,ensure_ascii=False),flush=True)
    if not rows:raise SystemExit('Sin registros; no se modifica D1.')
    script='\n'.join(sql(rows,day))
    with sqlite3.connect(':memory:') as db:
        db.executescript(script);db.executescript(script)
        assert db.execute('select count(*) from cadiz_captacion').fetchone()[0]==len(rows)
    (folder/'importar.sql').write_text(script)
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--desde',type=date.fromisoformat,default=datetime.now(ZoneInfo('Europe/Madrid')).date());p.add_argument('--salida',type=Path,default=ROOT/'salida')
    a=p.parse_args();run(a.desde,a.salida)
