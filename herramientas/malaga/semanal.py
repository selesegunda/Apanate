"""Captación semanal de Málaga. No escribe en D1 directamente."""
import argparse, csv, hashlib, html, io, json, re, sqlite3, unicodedata
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta
from pathlib import Path
from urllib.request import Request, urlopen
from urllib.parse import urljoin, urlsplit
from zoneinfo import ZoneInfo
from lxml.html import fromstring

ROOT=Path(__file__).resolve().parent
cities=json.loads((ROOT/'municipios.json').read_text())
def norm(s):
    return ' '.join(''.join(c for c in unicodedata.normalize('NFD',s.lower()) if not unicodedata.combining(c)).split())

def plain(s):
    return ' '.join(re.sub('<[^>]*>',' ',html.unescape(s or '')).replace('\x00','').split())

def price(s):
    t=norm(plain(s))
    if re.fullmatch(r'(?:gratis|gratuit[ao]|free|entrada libre|0 ?€)[.]?',t): return 'gratis'
    if re.search(r'\b(?:gratis|gratuit[ao]s?|entrada libre|sin coste)\b',t):
        if re.search('solo |unicamente|excepto|domingo|menores|inscripcion|previa|acredit|para |euros|€|invitacion',t): return 'condicional'
        if re.match(r'^(?:precios?: ?|entrada:? ?|acceso |visita )?(?:gratuit[ao]|gratis|libre)\b',t): return 'gratis'
    if re.search(r'\b[1-9]\d*(?:[.,]\d+)? *(?:€|eur|euros?)',t):return 'pago'
    return 'pendiente'

def get(url):
    with urlopen(Request(url,headers={'User-Agent':'Apanate/1.0 (+https://apanate.pages.dev/)'}),timeout=35) as r:
        raw=r.read(16000001)
    if len(raw)>16000000: raise ValueError('Respuesta excesiva')
    return raw.decode('utf-8-sig',errors='replace')

def item(title,city,a,b,url,cost='',place='',time='',status=None):
    return dict(title=plain(title)[:240],city=city,start=a,end=b,url=url,place=plain(place)[:180],
                time=plain(time)[:300],price=plain(cost).split('http')[0][:140],
                status=status or price(cost),schedule_type='sesion' if a==b else 'programa')

def municipal(raw,url):
    reader=csv.DictReader(io.StringIO(raw))
    if not {'NOMBRE','F_INICIO','F_FIN','PRECIO','ID_ACTIVIDAD'}<=set(reader.fieldnames or []):raise ValueError('Formato CSV')
    def day(s):return datetime.strptime(s[:10],'%d/%m/%Y').date().isoformat()
    for r in reader:
        try:
            a=day(r['F_INICIO']);b=day(r['F_FIN'] or r['F_INICIO'])
        except (ValueError,TypeError):continue
        code=r['ID_ACTIVIDAD']
        if code in ('143137','149151'):continue # exposición antigua y ficha reemplazada
        cost=plain(r['PRECIO']).replace('¿','€')
        st={'139369':'gratis','144724':'condicional','145283':'condicional','149150':'gratis','145778':'condicional','149879':'condicional','150245':'condicional','150246':'condicional'}.get(code)
        if code=='145778':cost='Gratis los domingos desde las 16:00'
        link=r.get('DIRECCION_WEB') or ''
        if not re.fullmatch(r'https://[^\s<>"]+',link):link=url
        yield item(r['NOMBRE'],'Málaga',a,b,link,cost,r.get('EQP_DESCRIPCION') or r.get('OTROS_LUGARES'),r.get('HORARIO'),st)

def ateneo(raw,url):
    for e in fromstring(raw).xpath('//div[@class="event_post"]'):
        links=e.xpath('.//h2/a')
        if not links:continue
        t=' '.join(e.xpath('.//div[@class="time-event"]//text()'))
        m=re.search(r'\d{2}/\d{2}/\d{4}',t)
        if not m:continue
        day=datetime.strptime(m[0],'%d/%m/%Y').date().isoformat()
        yield item(links[0].text_content(),'Málaga',day,day,urljoin(url,links[0].get('href')),
                   'Gratis' if e.xpath('.//*[contains(@class,"btn-free")]') else '', 'Ateneo de Málaga',t[m.end():])

def ronda(raw,url):
    for e in fromstring(raw).xpath('//a[@class="vevent"]'):
        field=lambda name: e.xpath('string(.//*[@class="'+name+'"])').strip()
        city=field('location').split(',')[0].strip()
        if city not in cities:continue
        yield item(field('summary'),city,e.xpath('string(.//*[@class="dtstart"]/@title)')[:10],
                   e.xpath('string(.//*[@class="dtend"]/@title)')[:10],urljoin(url,e.get('href')))

def axarquia(raw,url):
    months='ene feb mar abr may jun jul ago sep oct nov dic'.split()
    for e in fromstring(raw).xpath('//a[@class="up-card"]'):
        meta=e.xpath('.//p[@class="up-meta"]/span')
        if len(meta)<2:continue
        t=meta[0].text_content().lower()
        dates=re.findall(r'(\d{1,2}) +([a-z]{3})[a-z]*',t)
        years=re.findall(r'20\d\d',t)
        if not years or not dates or any(m not in months for d,m in dates):continue
        d,m=dates[-1];b=date(int(years[-1]),months.index(m)+1,int(d))
        d,m=dates[0];a=date(b.year-int(months.index(m)+1>b.month),months.index(m)+1,int(d))
        yield item(e.xpath('string(.//h3)'),meta[1].text_content().strip().removeprefix('La '),str(a),str(b),urljoin(url,e.get('href')))

def tribe(raw,url):
    data=json.loads(raw)
    for x in data['events']:
        venue=x.get('venue') or {}
        if not isinstance(venue,dict):venue={}
        city=venue.get('city','')
        if city not in cities:
            text=norm(plain(x['title']))
            city=next((c for c in sorted(cities,key=len,reverse=True) if re.search(r'\b'+re.escape(norm(c))+r'\b',text) and c!='Málaga'),'')
            if 'puerto de la torre' in norm(x['title']):city='Málaga'
        if 'fycma.com' in url:city='Málaga'
        if 'teatroestepona.com' in url:city='Estepona'
        if 'fuengirola.es' in url:city='Fuengirola'
        a=x['start_date'];b=x['end_date']
        if 'teatroestepona.com' in url:
            visible=plain(x['title'])
            m=re.search(r'(\d+) de (\w+).*?(\d{1,2})[.:](\d\d)',visible)
            if not m or int(m[1])!=int(a[8:10]) or m[2].lower()!='enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre'.split()[int(a[5:7])-1]:continue
            a=a[:10]+' '+m[3]+':'+m[4]
            b=a
            x['title']=x['title'].split('<br')[0]
            if 'oh-happy-day-estepona' in x['url'] and a.startswith('2026-12-22'):x['cost']='Desde 46,20 €' 
        if not city and 'torre de la vela' in text and 'almogia' in norm(x['description']):city='Almogía'
        if not city:continue
        yield item(x['title'],city,a[:10],b[:10],x['url'],x.get('cost') or '',venue.get('venue',''),'' if x.get('all_day') else a[11:16])

def spanish_dates(text):
    months='ene feb mar abr may jun jul ago sep oct nov dic'.split()
    found=re.findall(r'\b(\d{1,2}) +([a-z]{3})[a-z]* +(20\d\d)\b',norm(text))
    return [date(int(y),months.index(m)+1,int(d)).isoformat() for d,m,y in found if m in months]

def marbella(raw,url):
    for e in fromstring(raw).xpath('//a[.//h3[contains(@class,"el-title")]]'):
        dates=spanish_dates(e.text_content())
        if not dates:continue
        link=urljoin(url,e.get('href'))
        title=e.xpath('string(.//h3)')
        if 'mercado-navideno.html' in link and dates[0]=='2026-12-01':continue
        yield item(title,'Marbella',dates[0],dates[-1],link)

def mucac(raw,url):
    for e in fromstring(raw).xpath('//a[@class="mucac-enlace-item"]'):
        if '/exposiciones/' not in e.get('href',''):continue
        dates=spanish_dates(e.xpath('string(.//p[@class="fecha-evento"])'))
        if len(dates)!=2:continue
        x=item(e.xpath('string(.//h4)'),'Málaga',*dates,urljoin(url,e.get('href')),'Gratis','MUCAC La Coracha')
        x['weekdays']=[1,2,3,4,5,6]
        yield x

def sources(start,end):
    for year in range(start.year-1 if start.month==1 else start.year,end.year+1):
        yield f'capital-{year}',f'https://datosabiertos.malaga.eu/recursos/cultura/agenda/{year}.csv',municipal
    yield 'MUCAC','https://mucacmalaga.eu/',mucac
    yield 'Marbella','https://turismo.marbella.es/agenda',marbella
    yield 'Ateneo','https://ateneomalaga.org/',ateneo
    yield 'Axarquía','https://www.axarquiacostadelsol.es/eventos',axarquia
    for page in range(1,4):
        yield f'Serranía-{page}',f'https://www.serraniaderonda.com/portal/es/eventos.php?pagina={page}',ronda
    for domain in ['valledelguadalhorce.org','www.fuengirola.es','fycma.com','teatroestepona.com','centrepompidou-malaga.eu']:
        yield domain,f'https://{domain}/wp-json/tribe/events/v1/events?start_date={start}&end_date={end}',tribe

def fetch(source):
    name,url,parse=source
    rows=[]
    try:
        for i in range(10):
            raw=get(url)
            rows.extend(parse(raw,url))
            if parse!=tribe:break
            nxt=json.loads(raw).get('next_rest_url')
            if not nxt:break
            if urlsplit(nxt).scheme!='https' or urlsplit(nxt).netloc!=name or i==9:raise ValueError('Paginación incompleta')
            url=nxt
        return name,rows,'ok' if rows else 'sin_fichas'
    except Exception as exc:
        return name,rows,'error '+str(exc)[:100]

def merge(groups,start,end):
    seen={}; report={}
    for name,rows,state in groups:
        report[name]=dict(estado=state,leidas=len(rows),aceptadas=0,repetidas=0,invalidas=0)
        for x in rows:
            try:
                a,b=map(date.fromisoformat,[x['start'],x['end']])
                if a>b or not x['title'] or x['city'] not in cities or not x['url'].startswith('https://'):raise ValueError()
            except (TypeError,ValueError,KeyError):
                report[name]['invalidas']+=1
                continue
            if b<start or a>end:continue
            t=norm(x['title'])
            if x['city']=='Málaga' and 'fiesta mayor de verdiales' in t:t='verdiales'
            if x['city']=='Fuengirola' and 'k-pop' in t:t='kpop'
            if x['city']=='Fuengirola' and ('reposteria' in t or 'resposteria' in t):t='reposteria'
            if x['city']=='Estepona' and 'navidad en-cantada' in t:t='en-cantada'
            if t.startswith('calendario de festejos'):continue
            if name=='www.fuengirola.es' and t.startswith(('campana','programa ','agenda ')):continue
            key=hashlib.sha256(f"{x['city']}|{t}|{a}|{b}".encode()).hexdigest()[:32]
            if name=='Marbella' and any(v['url']==x['url'] and v['end']==x['end'] for v in seen.values()):
                report[name]['repetidas']+=1
                continue
            if name=='MUCAC':
                matches=[k for k,v in seen.items() if v['city']=='Málaga' and v['end']==x['end'] and
                         (t[:11] in norm(v['title']) or ('verdiales de malaga' in t and 'verdiales de malaga' in norm(v['title'])))]
                if len(matches)==1:
                    seen[matches[0]].update(url=x['url'],weekdays=x['weekdays'],place=x['place'],status='gratis')
                    report[name]['repetidas']+=1
                    continue
            if key in seen:
                report[name]['repetidas']+=1
                prev=seen[key]
                if prev.get('time')!=x.get('time') and prev['source']==name and x.get('time'):
                    prev['time']=' / '.join(dict.fromkeys(prev['time'].split(' / ')+[x['time']]))[:300]
                if {prev['status'],x['status']}=={'gratis','condicional'}:prev['status']='condicional'
                elif prev['status']!=x['status'] and 'pendiente' not in (prev['status'],x['status']):prev['status']='pendiente'
                continue
            seen[key]=dict(x,source=name,province='Málaga')
            report[name]['aceptadas']+=1
    return seen,report

def quote(v):
    return "'"+str(v).replace("'","''").replace('\x00','')+"'"

def sql(rows,day):
    yield """CREATE TABLE IF NOT EXISTS malaga_captacion (clave TEXT PRIMARY KEY,inicio TEXT,fin TEXT,estado TEXT,datos TEXT,ultima_vista TEXT);"""
    yield 'CREATE INDEX IF NOT EXISTS malaga_fechas ON malaga_captacion(fin,inicio);'
    for k,x in rows.items():
        values=[k,x['start'],x['end'],x['status'],json.dumps(x,ensure_ascii=False),day]
        yield 'INSERT OR REPLACE INTO malaga_captacion VALUES ('+','.join(map(quote,values))+');'
    yield "DELETE FROM malaga_captacion WHERE fin < date("+quote(day)+",'-7 days') OR ultima_vista < date("+quote(day)+",'-14 days');"

def run(start,out,groups=None):
    end=start+timedelta(days=34)
    if groups is None:
        with ThreadPoolExecutor(5) as pool:
            groups=list(pool.map(fetch,sources(start,end)))
    seed=json.loads((ROOT/'revisadas.json').read_text())
    rows,report=merge([('Selección revisada',seed,'ok')]+groups,start,end)
    out.mkdir(exist_ok=True,parents=True)
    stats=dict(inicio=str(start),fin=str(end),total=len(rows),estados=Counter(x['status'] for x in rows.values()),
               municipios=Counter(x['city'] for x in rows.values()),fuentes=report)
    for name,data in [('resumen',stats),('actividades',list(rows.values()))]:
        (out/(name+'.json')).write_text(json.dumps(data,ensure_ascii=False,indent=2))
    script='\n'.join(sql(rows,start))
    with sqlite3.connect(':memory:') as db:
        db.executescript(script)
        db.executescript(script)
        assert db.execute('select count(*) from malaga_captacion').fetchone()[0]==len(rows)
    (out/'importar.sql').write_text(script)
    print(json.dumps(stats,ensure_ascii=False))
    if not any(report[n]['aceptadas'] for n,r,s in groups if s=='ok'):raise SystemExit('Sin datos nuevos de fuentes activas. Se conserva D1.')
    return stats

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--desde',type=date.fromisoformat,default=datetime.now(ZoneInfo('Europe/Madrid')).date())
    parser.add_argument('--salida',type=Path,default=ROOT/'salida')
    args=parser.parse_args()
    run(args.desde,args.salida)
