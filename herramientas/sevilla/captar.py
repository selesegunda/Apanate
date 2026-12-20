#!/usr/bin/env python3
"""Captación local. No publica ni escribe en D1. Los hallazgos son candidatos."""
import argparse, concurrent.futures as cf, datetime as dt, difflib, json, os, re, subprocess, tempfile, threading, time, unicodedata
from pathlib import Path
from urllib.parse import urljoin, urlsplit
from urllib.robotparser import RobotFileParser
from lxml import html, etree

HERE = Path(__file__).resolve().parent
UA = 'ApanateAgenda/1.0'
MONTHS = 'enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre'.split()
STATUS = ('gratis', 'condicional', 'pendiente', 'pago')
DETAIL_LIMIT=max(1,min(30,int(os.environ.get('APANATE_DETAIL_LIMIT','12'))))
SKIP = re.compile(r'^(?:programaci[oó]n|agenda|horario de|convocatoria|plazo de|reuni[oó]n|licitaci[oó]n|subvenci[oó]n|concurso escolar)\b', re.I)
LOCK = threading.Lock()
ROBOTS = {}
HOST_LOCKS = {}
LAST = {}

def normalize(s):
    return ''.join(c for c in unicodedata.normalize('NFD', str(s or '').lower()) if unicodedata.category(c) != 'Mn')

def clean(s):
    return ' '.join(str(s or '').split())

def txt(node):
    return clean(node.text_content()) if node is not None else ''

def first(node, xp):
    v = node.xpath(xp)
    return txt(v[0]) if v and hasattr(v[0], 'text_content') else clean(v[0]) if v else ''

def day(y,m,d):
    try: return dt.date(int(y),int(m),int(d)).isoformat()
    except (ValueError,TypeError): return ''

def dates(s):
    result=[]
    t=normalize(s)
    for m in re.finditer(r'\b(?:del )?(\d{1,2})\s+al\s+(\d{1,2})\s+de\s+('+'|'.join(MONTHS)+r')\s+de\s+(20\d\d)',t):
        for d in (m[1],m[2]):
            v=day(m[4],MONTHS.index(m[3])+1,d)
            if v:result.append((m.start(),v))
    for pat,conv in [
        (r'\b(20\d\d)-(\d\d)-(\d\d)(?=t|\b)',lambda m:day(*m.groups())),
        (r'\b(\d{1,2})/(\d{1,2})/(20\d\d)\b',lambda m:day(m[3],m[2],m[1])),
        (r'\b(\d{1,2})\s+(?:de\s+)?('+'|'.join(MONTHS)+r')[, ]+\s*(?:de\s+)?(20\d\d)\b',lambda m:day(m[3],MONTHS.index(m[2])+1,m[1]))]:
        for m in re.finditer(pat, normalize(s)):
            v=conv(m)
            if v:result.append((m.start(),v))
    return list(dict.fromkeys(v for _,v in sorted(result)))

def price(s):
    t=normalize(s)
    free=bool(re.search(r'\b(?:gratis|gratuit[oa]s?|entrada libre|acceso libre|sin coste)\b',t))
    paid=bool(re.search(r'\b(?:de pago|precio|entrada|entradas|donativo|desde|adultos|ninos)\s*[:=]?\s*(?:desde\s+)?[1-9]\d*(?:[.,]\d+)?\s*(?:€|euros?)|\b[1-9]\d*(?:[.,]\d+)?\s*(?:€|euros?)', t))
    restrictions=bool(re.search(r'\b(?:solo para|solo socios|socios?|acreditacion|ciudadanos de la ue|menores de|horario de culto|previa reserva|reserva previa|con reserva|invitacion|donativo)\b', t))
    if re.search(r'\b(?:no es gratis|no gratuit[oa])\b',t):return 'pago'
    if free and paid:return 'pendiente'
    if paid:return 'pago'
    if free and restrictions:return 'condicional'
    return 'gratis' if free else 'pendiente'

def https(url,base=''):
    u=urljoin(base,url or '')
    if u.startswith('http://www.caac.es/'):u='https://'+u[7:]
    return u.split('#')[0] if urlsplit(u).scheme=='https' and urlsplit(u).hostname else ''

def curl(url,limit=15):
    p=subprocess.run(['curl','-sS','--max-time',str(limit),'--max-filesize','18000000','-A',UA,'-L','--max-redirs','3','--proto','=https','--proto-redir','=https','-w','\n%{http_code}\n%{url_effective}',url],capture_output=True,timeout=limit+3)
    if p.returncode:raise RuntimeError('transporte: '+p.stderr.decode(errors='replace')[:140])
    body,code,final=p.stdout.rsplit(b'\n',2)
    return int(code),body,final.decode()

def fetch(url):
    u=urlsplit(url); host=u.netloc
    if u.scheme!='https' or not host:raise ValueError('URL no HTTPS')
    with LOCK: lock=HOST_LOCKS.setdefault(host,threading.Lock())
    with lock:
        if host not in ROBOTS:
            code,body,_=curl(f'https://{host}/robots.txt',10)
            if code==404:ROBOTS[host]=True
            elif code==200:
                rp=RobotFileParser();rp.parse(body.decode(errors='replace').splitlines());ROBOTS[host]=rp
            else:raise RuntimeError(f'robots.txt HTTP {code}; revisión necesaria')
        rule=ROBOTS[host]
        if rule is not True and not rule.can_fetch(UA,url):raise RuntimeError('robots.txt no permite esta ruta')
        delay=max(0.7, (rule.crawl_delay(UA) or rule.crawl_delay('*') or 0) if rule is not True else 0)
        if delay>15:raise RuntimeError('crawl-delay superior al límite; revisión necesaria')
        time.sleep(max(0,delay-(time.monotonic()-LAST.get(host,0))))
        code,body,final=curl(url)
        LAST[host]=time.monotonic()
        if code!=200:raise RuntimeError(f'HTTP {code}')
        if urlsplit(final).hostname!=u.hostname and urlsplit(final).hostname not in (u.hostname.removeprefix('www.'),'www.'+u.hostname):
            raise RuntimeError('redirección a otro dominio; revisar registro de fuentes')
        return body

def event(source,title,start,end,url,place='',evidence='',city=None,hour='',forced=None):
    city=city or source.get('city','')
    title=clean(title)
    if not title or not start or not url or city!='Sevilla' or SKIP.search(title) or re.match(r'^(?:viajes invierno|concurso postales)',normalize(title)):return None
    if end and end<start:return None
    status=forced or price(evidence)
    if re.search(r'\b(?:cancelad[oa]|suspendid[oa]|agotad[oa]s?)\b',normalize(evidence)):
        # No se transforma una cancelación o agotamiento en evento disponible.
        status='pendiente'
        availability='revisar'
    else:availability='no_verificada'
    return dict(title=title,start=start,end=end or start,city=city,province='Sevilla',place=clean(place),time=hour,
        status=status,freeType={'gratis':'confirmada','condicional':'condicional'}.get(status,'pendiente'),
        source=source['name'],source_id=source['id'],url=url,availability=availability,
        source_reuse=source.get('reuse','review'))

def ical(source,data):
    data=re.sub(r'\r?\n[ \t]','',data.decode(errors='replace'))
    if 'BEGIN:VCALENDAR' not in data:raise ValueError('respuesta no iCal')
    for block in re.findall(r'BEGIN:VEVENT\s*(.*?)END:VEVENT',data,re.S):
        f={}
        for line in block.splitlines():
            if ':' not in line:continue
            k,v=line.split(':',1); f[k.split(';')[0]]=v.replace('\\,',',').replace('\\;',';').replace('\\n',' ')
        if f.get('STATUS')=='CANCELLED' or f.get('RRULE'):continue
        def fmt(key):
            v=f.get(key,'');return day(v[:4],v[4:6],v[6:8])
        end=fmt('DTEND'); start=fmt('DTSTART')
        if end and re.search(r'DTEND[^\n]*VALUE=DATE:',block):end=(dt.date.fromisoformat(end)-dt.timedelta(days=1)).isoformat()
        hour=f.get('DTSTART','')[9:13];hour=hour[:2]+':'+hour[2:] if len(hour)==4 else ''
        yield event(source,f.get('SUMMARY'),start,end,https(f.get('URL')),f.get('LOCATION',''),f.get('DESCRIPTION',''),hour=hour)

def jsonld(source,node,url):
    def visit(o):
        if isinstance(o,list):
            for x in o:yield from visit(x)
        elif isinstance(o,dict):
            typ=o.get('@type',[]);typ=[typ] if isinstance(typ,str) else typ
            if any(str(t).split('/')[-1].endswith('Event') for t in typ):
                loc=o.get('location') or {};loc=loc if isinstance(loc,dict) else {}
                addr=loc.get('address') or {};addr=addr if isinstance(addr,dict) else {}
                city=addr.get('addressLocality') or source.get('city','')
                if normalize(city)=='sevilla':city='Sevilla'
                offers=o.get('offers') or [];offers=[offers] if isinstance(offers,dict) else offers
                costs=[x.get('price') for x in offers if isinstance(x,dict) and x.get('price') is not None]
                st=None
                if costs:
                    try:
                        vals=[float(str(x).replace(',','.')) for x in costs];st='gratis' if max(vals)==0 else 'pago' if min(vals)>0 else 'pendiente'
                    except (ValueError,TypeError):pass
                if o.get('isAccessibleForFree') is True and st is None:st='gratis'
                if 'cancel' in normalize(o.get('eventStatus')):return
                d=dates(str(o.get('startDate','')));e=dates(str(o.get('endDate','')))
                if d:yield event(source,o.get('name'),d[0],e[0] if e else '',https(o.get('url'),url) or url,loc.get('name',''),'',city,forced=st)
            for x in o.values():
                if isinstance(x,(list,dict)):yield from visit(x)
    for n in node.xpath('//script[@type="application/ld+json"]'):
        try:yield from visit(json.loads(n.text or '{}'))
        except (ValueError,TypeError,AttributeError):continue

def links(source,node,url):
    pattern=source.get('links','(?!)')
    seen=set()
    for a in node.xpath('//a[@href]'):
        uri=https(a.get('href'),url)
        if not uri or uri==url or urlsplit(uri).hostname!=urlsplit(url).hostname or uri in seen:continue
        if not re.search(pattern,urlsplit(uri).path,re.I):continue
        title=txt(a)
        if len(title)<5 or len(title)>230 or uri.startswith(url+'?') and source['parser']!='casa':continue
        seen.add(uri)
        yield title,uri

def belen(source,node,url):
    for strong in node.xpath('//strong[starts-with(normalize-space(.),"Belén") or starts-with(normalize-space(.),"Nacimiento") or starts-with(normalize-space(.),"IV Belén")]'):
        title=txt(strong); parts=[]
        for sibling in strong.itersiblings():
            if sibling.tag=='strong' and txt(sibling) not in ('Dónde:','Cuándo:','Horario:','Precio:','Cerrado:','Entradas:'):break
            parts.extend([txt(sibling),clean(sibling.tail)])
        block=' '.join(parts)
        datepart=re.search(r'Cuándo:\s*(.*?)(?:Horario:|Cerrado:|Precio:|$)',block)
        ds=dates(datepart[1]) if datepart else []
        loc=re.search(r'Dónde:\s*(.*?)Cuándo:',block)
        if not ds or not loc:continue
        # La guía anuncia gratuidad general, excepto condiciones y precios de cada ficha.
        explicit=price(block)
        if re.search(r'horario de culto',block,re.I):explicit='condicional'
        if explicit=='pendiente' and not re.search(r'Precio:|donativ|entradas|reserva|culto',block,re.I):explicit='gratis'
        yield event(source,title,ds[0],ds[-1],url,loc[1],block,forced=explicit)

def parse_listing(source,node,url,window):
    parser=source['parser']
    if parser=='belen':yield from belen(source,node,url)
    elif parser=='zambomba':
        for card in node.xpath('//article[contains(@class,"evento")]'):
            a=card.xpath('.//h3/a[@href]')
            if not a:continue
            href=https(a[0].get('href'),url)
            ds=dates(href)
            if not ds:continue
            block=txt(card)
            # No declarar gratis si la web lo marca como estimación.
            signal='pendiente' if re.search(r'estimad|inferid|por confirmar|sin menci[oó]n de entradas|libre por|no indica hora ni entradas|no indica entradas',normalize(block)) else price(block)
            place=first(card,'.//*[contains(@class,"lugar")]')
            hour=(re.match(r'\d{2}:\d{2}',block) or [''])[0]
            yield event(source,txt(a[0]),ds[0],'',href,place,block,hour=hour,forced=signal)
    elif parser=='caac':
        for a in node.xpath('//a[contains(@href,"/exposicion/")][.//h3]'):
            ds=dates(txt(a))
            if ds:yield event(source,first(a,'.//h3'),ds[0],ds[-1],https(a.get('href'),url),'CAAC',forced='pendiente')
    elif parser=='cajasol':
        seen=set()
        for a in node.xpath('//a[contains(@href,"/evento/")][.//*[contains(@class,"title h3")]]'):
            if len(seen)>=DETAIL_LIMIT:break
            block=txt(a)
            if normalize(first(a,'.//*[contains(@class,"place-col")]'))!='sevilla':continue
            href=https(a.get('href'),url);title=first(a,'.//*[contains(@class,"title h3")]')
            if not href or href in seen:continue
            dm=re.findall(r'(\d{1,2})\s*(ENE|FEB|MAR|ABR|MAY|JUN|JUL|AGO|SEP|OCT|NOV|DIC)\b',first(a,'.//*[contains(@class,"date-col")]'),re.I)
            if not dm:continue
            # Filtrar tarjetas anteriores a la ventana antes de descargar el detalle.
            abbrev=[m[:3].upper() for m in MONTHS]
            rough=[day(window[0][:4],abbrev.index(m.upper())+1,d) for d,m in dm]
            if not rough or len(rough)==1 and (rough[0]<window[0] or rough[0]>window[1]):continue
            # La tarjeta no incluye año: validar con la fecha editorial y el contexto de la ficha.
            seen.add(href)
            try:
                detail=html.fromstring(fetch(href))
                parsed=list(jsonld(source,detail,href))
                if parsed:yield from parsed;continue
                text=txt(detail)
                ds=dates(first(detail,'//*[contains(@class,"event-date")]')) or dates(first(detail,'//*[contains(@class,"fecha")]'))
                main_text=first(detail,'//main')
                if not ds:
                    # Fecha de publicación NO se usa como fecha del evento.
                    # Solo permite resolver el año de las fechas impresas en la tarjeta de temporada.
                    published=detail.xpath('string(//meta[@property="article:published_time"]/@content)')
                    pub=dates(published)
                    if pub and pub[0][:4]==window[0][:4] and re.search(r'\bSEVILLA\b',main_text):
                        y=int(pub[0][:4]); first_month=abbrev.index(dm[0][1].upper())+1
                        if first_month<int(pub[0][5:7]) and int(pub[0][5:7])-first_month>8:y+=1
                        ds=[day(y+(abbrev.index(m.upper())+1<first_month),abbrev.index(m.upper())+1,d) for d,m in dm]
                if ds:yield event(source,title,ds[0],ds[-1],href,'Fundación Cajasol',main_text)
            except Exception:continue
    elif parser in ('plone','casa'):
        for title,href in list(links(source,node,url))[:DETAIL_LIMIT]:
            if SKIP.search(title):continue
            try:
                detail=html.fromstring(fetch(href))
                structured=list(jsonld(source,detail,href))
                if structured:yield from structured;continue
                content=detail.xpath('//*[@id="content-core"]|//*[@id="content"]|//main')
                core=content[0] if content else detail
                plain=txt(core)
                if parser=='casa':
                    m=re.search(r'Fecha de inicio\s*(\d{2}/\d{2}/20\d\d).*?Fecha de fin\s*(\d{2}/\d{2}/20\d\d)',plain)
                    ds=dates(m[0]) if m else []
                else:
                    m=re.search(r'\bCuándo\b\s*(.{0,220}?)(?=\b(?:Dónde|Espacio|Categorías|Contacto|Venta de entradas)\b|$)',plain)
                    ds=dates(m[1]) if m else []
                    if not ds:
                        ds=dates(' '.join(core.xpath('.//*[@itemprop="startDate" or @itemprop="endDate"]/@content|.//*[@itemprop="startDate" or @itemprop="endDate"]/@datetime')))
                if not ds:continue
                place=first(core,'.//*[@itemprop="location"]') or (re.search(r'\b(?:Dónde|Espacio)\b\s*(.{3,90}?)(?=\b(?:Categorías|Contacto|Cuándo|Venta de entradas)\b|$)',plain) or ['', ''])[1]
                # Solamente precio del contenido principal, nunca texto de navegación.
                yield event(source,(first(detail,'//h3[contains(.,"Exposición")]') or title) if parser=='casa' else (first(detail,'//h1') or title),ds[0],ds[-1],href,'Casa de la Provincia' if parser=='casa' else place,plain)
            except Exception:continue
    elif parser=='discover':
        yield from jsonld(source,node,url)
        for title,href in list(links(source,node,url))[:4]:
            if href.lower().endswith('.pdf'):continue
            try:
                detail=html.fromstring(fetch(href))
                yield from jsonld(source,detail,href)
            except Exception:continue
    else:yield from jsonld(source,node,url)

def pdf_candidates(data):
    with tempfile.TemporaryDirectory(dir=HERE) as tmp:
        path=Path(tmp)/'source.pdf';path.write_bytes(data)
        p=subprocess.run(['pdftotext','-layout',str(path),'-'],capture_output=True,timeout=30,check=True)
        s=p.stdout.decode(errors='replace')
        had_text=bool(s.strip())
        if not had_text and os.environ.get('APANATE_OCR')=='1':
            try:
                subprocess.run(['pdftoppm','-f','1','-l','3','-r','150','-png',str(path),str(Path(tmp)/'page')],timeout=30,check=True,capture_output=True)
                for image in sorted(Path(tmp).glob('page-*.png')):
                    ocr=subprocess.run(['tesseract',str(image),'stdout','-l','spa'],timeout=20,check=True,capture_output=True)
                    s+='\n'+ocr.stdout.decode(errors='replace')
            except (OSError,subprocess.SubprocessError):pass
        return len([line for line in s.splitlines() if dates(line)]),had_text

def run_source(source,window,samples=None,discovery_only=False):
    url=source['url'].format(year=window[0][:4],next_year=int(window[0][:4])+1)
    report=dict(id=source['id'],name=source['name'],url=url,status='ok',events=[],leads=[])
    if source.get('only_year') and source['only_year']!=window[0][:4]:
        report.update(status='revision',error='Programa de otra edición; comprobar URL anual');return report
    if source.get('disabled'):
        report.update(status='bloqueada',error=source['disabled']);return report
    try:
        # --fixtures se utiliza solo en pruebas locales, nunca como sustituto silencioso de una descarga.
        data=(samples/source['id']).read_bytes() if samples else fetch(url)
        if source['parser']=='ical':raw=list(ical(source,data))
        elif source['parser']=='rss':
            root=etree.fromstring(data,parser=etree.XMLParser(resolve_entities=False,no_network=True))
            for item in root.xpath('//*[local-name()="item"]')[:60]:
                title=clean(item.xpath('string(./title)'));link=https(item.xpath('string(./link)'))
                if link and title:report['leads'].append(dict(title=title,url=link))
            report['status']='revision_rss';raw=[]
        elif source['parser']=='pdf':
            count,has_text=pdf_candidates(data)
            report.update(status='revision_pdf',dated_lines=count,has_text=has_text)
            raw=[]
        else:
            node=html.fromstring(data)
            raw=[] if discovery_only and source['parser'] in ('plone','casa','cajasol','discover') else list(parse_listing(source,node,url,window))
            report['leads']=[dict(title=t,url=u) for t,u in list(links(source,node,url))[:35]]
            if source['parser']=='rss-index':
                report['status']='revision_rss'
            if source['parser'] in ('press','press-links'):
                report['status']='revision_prensa'
                relevant=[lead for lead in report['leads'] if re.search(r'navidad|naviden|zambomba|concierto|taller|agenda|belen|planes|mercadillo|musical',normalize(lead['title']))]
                report['leads']=relevant
                report['review_items']=[]
                if not discovery_only and source['parser']=='press':
                    for lead in relevant[:4]:
                        try:
                            detail=html.fromstring(fetch(lead['url']))
                            for heading in detail.xpath('//article//h2|//article//h3|//main//article//h2'):
                                section=txt(heading)
                                if not section or len(section)>160:continue
                                next_words=[]
                                for sib in heading.itersiblings():
                                    if sib.tag in ('h2','h3'):break
                                    next_words.append(txt(sib))
                                    if sum(map(len,next_words))>1200:break
                                content=' '.join(next_words)
                                ds=dates(content)
                                if ds:report['review_items'].append(dict(title=section,dates=ds,url=lead['url'],status=price(content)))
                        except Exception:continue
                # Noticias son enlaces candidatos, no actividades: la fecha editorial no acredita lugar, fecha ni acceso.

            if not any(raw) and source['parser'] not in ('press','press-links'):report['status']='revision' if report['leads'] else 'sin_fichas_reconocibles'
        report['events']=[e for e in raw if e and e['start']<=window[1] and e['end']>=window[0]]
        if source['parser'] in ('plone','casa','cajasol','discover') and report['leads'] and report['events']:report['status']='parcial'
    except Exception as exc:report.update(status='error',error=str(exc)[:240])
    return report

def key(e):
    def norm_title(v):return re.sub(r'[^a-z0-9]+',' ',normalize(v)).strip()
    return norm_title(e['title']),e['start'],norm_title(e['city'])

def compatible(a,b):
    if a['start']!=b['start'] or normalize(a['city'])!=normalize(b['city']):return False
    if a['place'] and b['place'] and normalize(a['place'])!=normalize(b['place']):return False
    if a['time'] and b['time'] and a['time']!=b['time']:return False
    if key(a)==key(b):return True
    if a['place'] and b['place'] and a['time'] and b['time']:
        return difflib.SequenceMatcher(None,key(a)[0],key(b)[0]).ratio()>=0.94
    return False

def dedup(events):
    out=[]
    for e in events:
        prior=next((x for x in out if compatible(x,e)),None)
        if prior:
            prior['references'].append({'source':e['source'],'url':e['url']})
            if prior['status']!=e['status']:
                prior['status']='pendiente';prior['freeType']='pendiente'
            if e['source_reuse']!='approved':prior['source_reuse']='review'
        else:out.append(dict(e,references=[{'source':e['source'],'url':e['url']}]))
    return out

def write_json(path,o):
    path.parent.mkdir(parents=True,exist_ok=True)
    tmp=path.with_suffix(path.suffix+'.tmp')
    tmp.write_text(json.dumps(o,ensure_ascii=False,indent=2)+'\n');os.replace(tmp,path)

def main():
    p=argparse.ArgumentParser()
    today=dt.date.today()
    p.add_argument('--from',dest='start',default=str(today));p.add_argument('--to',dest='end',default=str(today+dt.timedelta(days=14)))
    p.add_argument('--sources',default=str(HERE/'fuentes.json'));p.add_argument('--only',nargs='*')
    p.add_argument('--output',type=Path,default=HERE/'salida'/'auditoria.json')
    p.add_argument('--fixtures',type=Path);p.add_argument('--snapshot',type=Path)
    p.add_argument('--workers',type=int,default=5)
    p.add_argument('--discovery-only',action='store_true',help='Verifica los listados pero no descarga fichas una a una')
    args=p.parse_args()
    start,end=dt.date.fromisoformat(args.start),dt.date.fromisoformat(args.end)
    if end<start or (end-start).days>45:p.error('ventana de 0 a 45 días')
    sources=json.loads(Path(args.sources).read_text())
    if args.only:sources=[s for s in sources if s['id'] in args.only]
    if not sources:p.error('sin fuentes')
    reports=[]
    with cf.ThreadPoolExecutor(max_workers=min(6,max(1,args.workers))) as pool:
        jobs=[pool.submit(run_source,s,(args.start,args.end),args.fixtures,args.discovery_only) for s in sources]
        for j in cf.as_completed(jobs):
            r=j.result();reports.append(r)
            print(r['id'],r['status'],len(r['events']),len(r['leads']),r.get('error',''),flush=True)
    reports.sort(key=lambda r:r['id'])
    raw=[e for r in reports for e in r['events']]
    events=dedup(raw)
    generated=dt.datetime.now(dt.timezone.utc).isoformat()
    report=dict(version=1,generated=generated,window=[args.start,args.end],fixtures=bool(args.fixtures),discovery_only=args.discovery_only,detail_limit=DETAIL_LIMIT,sources=reports,events=events,duplicates=len(raw)-len(events),counts={s:sum(e['status']==s for e in events) for s in STATUS})
    write_json(args.output,report)
    if args.snapshot:
        if args.fixtures or args.discovery_only or args.only:p.error('snapshot de producción exige ejecución completa en vivo')
        approved_ids={s['id'] for s in sources if s.get('reuse')=='approved'}
        if not approved_ids:p.error('No existe una fuente con autorización de reutilización registrada; snapshot anterior intacto')
        if any(r['id'] in approved_ids and r['status']!='ok' for r in reports):p.error('Hay fuentes aprobadas con lectura incompleta; snapshot anterior intacto')
        approved=[e for e in events if e['source_reuse']=='approved' and e['availability']!='revisar']
        write_json(args.snapshot,dict(version=1,generated=generated,window=report['window'],events=approved))
    print('TOTAL',len(events),'duplicados',report['duplicates'],report['counts'])

if __name__=='__main__':main()
