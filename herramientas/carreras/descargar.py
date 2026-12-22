#!/usr/bin/env python3
"""¡Sal corriendo! Captación nacional de carreras; sin tocar D1 ni la web."""
import argparse, hashlib, io, json, re, sys, unicodedata
from collections import defaultdict, Counter
from datetime import date, datetime, timedelta
from pathlib import Path
from urllib.parse import urlparse
from urllib.request import Request, urlopen
from zoneinfo import ZoneInfo
import openpyxl

HERE = Path(__file__).resolve().parent
SOURCES = json.loads((HERE / 'fuentes.json').read_text(encoding='utf-8'))
INE = json.loads((HERE / 'municipios-ine.json').read_text(encoding='utf-8'))['provincias']
TZ = ZoneInfo('Europe/Madrid')
def norm(v):
    s = ''.join(c for c in unicodedata.normalize('NFD', str(v or '').lower()) if not unicodedata.combining(c))
    return ' '.join(re.findall(r'[a-z0-9]+', s))
def clean(v): return ' '.join(str(v or '').split())
def safe_url(v):
    v = clean(v)
    if v.startswith('www.'): v = 'https://' + v
    p = urlparse(v)
    return v if p.scheme in ('http','https') and p.netloc and not p.username and not p.password else ''
def variants(name):
    for x in name.split('/'):
        x = x.strip(); yield norm(x)
        if ',' in x:
            a,b = x.rsplit(',',1); yield norm(b+' '+a)
    yield norm(name)
INDEX=defaultdict(set)
for province, names in INE.items():
    for name in names:
        for key in variants(name): INDEX[key].add(province)
# Localidades no municipales, formas bilingües o variantes ortográficas documentadas.
ALIASES = {
 'la coruna':'A Coruña','castellon':'Castellón','castellon de la plana':'Castellón',
 'san sebastian':'Gipuzkoa','donostia':'Gipuzkoa','beasin':'Gipuzkoa','irun':'Gipuzkoa',
 'santurce':'Bizkaia','burjasot':'Valencia','onteniente':'Valencia','villa real':'Castellón',
 'vila real':'Castellón','villareal':'Castellón','terrasa':'Barcelona','crevillente':'Alicante',
 'gijon':'Asturias','logrono':'La Rioja','ibiza':'Illes Balears','eivissa':'Illes Balears',
 'colonia de sant jordi':'Illes Balears','saron':'Cantabria','ajo':'Cantabria',
 'galizano':'Cantabria','oruna de pielagos':'Cantabria','la cala del moral':'Málaga',
 'camporredondo de alba':'Palencia','candas':'Asturias','la palma':'Santa Cruz de Tenerife',
 'tenerife':'Santa Cruz de Tenerife','urretxu zumarraga':'Gipuzkoa','sevill':'Sevilla',
 'caldas de reis':'Pontevedra','caldas da reis':'Pontevedra',
 'barruelo de santullan branosera':'Palencia'
}
PROV_ALIASES={norm(x):x for x in INE}
PROV_ALIASES.update({'alacant':'Alicante','guipuzcoa':'Gipuzkoa','vizcaya':'Bizkaia','gerona':'Girona','lerida':'Lleida','mallorca':'Illes Balears','baleares':'Illes Balears','la coruna':'A Coruña','tenerife':'Santa Cruz de Tenerife','araba':'Álava'})
def resolve(city):
    city=clean(city)
    par=re.search(r'\(([^()]*)\)$',city)
    if par:
        labelled=PROV_ALIASES.get(norm(par.group(1)))
        if labelled: return city[:par.start()].strip(' -'),labelled
        if norm(par.group(1))!='i':return city,None
        city=city[:par.start()].strip()
    k=norm(city)
    if k in ALIASES:return city,ALIASES[k]
    matches=INDEX.get(k,set())
    return city,next(iter(matches)) if len(matches)==1 else None
def dates(v):
    if isinstance(v,datetime):return v.date(),v.date()
    if isinstance(v,date):return v,v
    s=clean(v)
    m=re.fullmatch(r'(\d{1,2})(?:\s*[-–]\s*(\d{1,2}))?/(\d{1,2})/(\d{4})',s)
    if m:
        a,b,mo,y=m.groups();return date(int(y),int(mo),int(a)),date(int(y),int(mo),int(b or a))
    if re.fullmatch(r'\d{2}/\d{2}/\d{4}\s*[-–]\s*\d{2}/\d{2}/\d{4}',s):
        a,b=re.split(r'\s*[-–]\s*',s);return datetime.strptime(a,'%d/%m/%Y').date(),datetime.strptime(b,'%d/%m/%Y').date()
    if re.match(r'^\d{4}-\d{2}-\d{2}',s):return date.fromisoformat(s[:10]),date.fromisoformat(s[:10])
    raise ValueError(f'Fecha no reconocida: {s}')
def distance(title):
    t=norm(title); t=clean(title).lower()
    values=[]
    for n in re.findall(r'(?<![\w\d])(\d+(?:[.,]\d+)?)\s*(?:km\b|k\b|kil[oó]metros?\b)',t):
        v=float(n.replace(',','.'))
        if 0<v<=500:values.append(v)
    n=norm(title)
    if re.search(r'\b(media|medio|mitja|half)\s+marat[oó]n?\b|\bhalf marathon\b',n):values.append(21.0975)
    elif re.search(r'\bmaraton\b|\bmarathon\b|\bmarato\b',n):values.append(42.195)
    return sorted(set(values))
def modality(title,discipline=''):
    t=norm(title+' '+discipline)
    if 'san silvestre' in t or 'sant silvestre' in t or 'san silbestre' in t:return 'san-silvestre'
    if 'trail' in t or 'montana' in t:return 'trail'
    if 'cross' in t or 'campo a traves' in t:return 'cross'
    if re.search(r'\b(media|medio|mitja) marato[n]?\b|\bhalf marathon\b',t):return 'media-maraton'
    if re.search(r'\bmarato[n]?\b|\bmarathon\b',t):return 'maraton'
    return 'popular'
def price_status(price):
    p=norm(price)
    if not p:return 'pendiente'
    if re.fullmatch(r'(?:inscripcion )?(?:gratuita|gratuito|gratis|0 euros?|0)',p):return 'gratis'
    if re.search(r'\d+(?:[,.]\d+)?\s*(?:€|euros?)',price,re.I):return 'pago'
    return 'pendiente'
def row(source,title,city,province,start,end,*,discipline='',dist='',url='',registration='',price='',time='',external_id='',publication=False,provisional=False):
    cfg=SOURCES[source]
    km=distance(dist or title)
    return {'title':clean(title),'city':clean(city),'province':province,'start':start.isoformat(),'end':end.isoformat(),
       'kind':'carreras','kinds':['carreras'],'schedule_type':'sesion','modality':modality(title,discipline),
       'distance_km':km,'distance_text':clean(dist),'time':clean(time),'status':price_status(price),'price':clean(price),
       'url':safe_url(url) or cfg['origen'],'registration_url':safe_url(registration) or None,
       'source':cfg['nombre'],'source_id':source,'source_url':cfg['origen'],'license':cfg.get('licencia'),
       'publicable':publication,'provisional':provisional,'external_id':str(external_id or ''),
       'tags':[tag for tag,pattern in [('solidaria',r'solidari|benefic'),('infantil',r'infantil|escolar|familiar')] if re.search(pattern,norm(title))]}
def xlsx(data):
    w=openpyxl.load_workbook(io.BytesIO(data),read_only=True,data_only=True)
    try:yield from w.active.values
    finally:w.close()
def fetch(url):
    req=Request(url,headers={'User-Agent':'Apanate-SalCorriendo/1.0 (calendar downloader)','Accept':'*/*'})
    with urlopen(req,timeout=25) as r:
        data=r.read(15_000_001)
        if len(data)>15_000_000:raise ValueError('Respuesta excesiva')
        return data
def parse_rfea(data,publication=False):
    rows=iter(xlsx(data)); head=next(rows)
    if [norm(x) for x in head[:5]]!=['fecha','disciplina','competicion','area','ciudad']:raise ValueError('Cabecera RFEA inesperada')
    out=[];unresolved=[];excluded=Counter()
    for vals in rows:
        day,disc,title,area,city=vals[:5]
        if disc not in ('Ruta','Cross','Trail Running') or not title:continue
        n=norm(title)
        if re.search(r'\b(cancelad[oa]|suspendid[oa]|aplazad[oa])\b',n):excluded['cancelada_o_aplazada']+=1;continue
        if re.match(r'^(campeonato|c[to]+|campionat|campionato|copa|universiada)\b',n):excluded['campeonato_sin_prueba_popular_explicita']+=1;continue
        try:a,b=dates(day)
        except (ValueError,TypeError):excluded['fecha_invalida']+=1;continue
        city,province=resolve(city)
        if not province:
            unresolved.append({'title':title,'city':city,'start':a.isoformat(),'reason':'Municipio ambiguo, extranjero o sin confirmar','source_id':'rfea'})
            continue
        out.append(row('rfea',title,city,province,a,b,discipline=disc,publication=publication,provisional=True))
    return out,unresolved,dict(excluded)
def parse_madrid(data):
    d=json.loads(data)
    if not isinstance(d.get('@graph'),list):raise ValueError('JSON Madrid sin @graph')
    out=[]
    for e in d['@graph']:
        if not e.get('title') or not e.get('dtstart') or e.get('recurrence'):continue
        try:
            a,_=dates(e['dtstart']);b,_=dates(e.get('dtend') or e['dtstart'])
        except (ValueError,TypeError):continue
        if b<a or (b-a).days>7:continue
        # El indicador gratuito de una agenda municipal puede ser para espectadores.
        # No se interpreta como gratuidad de la inscripción. Tampoco se presupone que el enlace sea inscripción.
        out.append(row('madrid',e['title'],'Madrid','Madrid',a,b,time=e.get('time'),url=e.get('link'),external_id=e.get('id'),publication=True))
    return out,[],{}
def parse_madrid_anual(data):
    rows=iter(xlsx(data)); head=next(rows)
    if [norm(x) for x in head[:2]]!=['acto','fecha']:raise ValueError('Cabecera Madrid anual inesperada')
    out=[]
    for vals in rows:
        title,day,weekday,dist,district,org=vals[:6]
        if not title or not day:continue
        try:a,b=dates(day)
        except (ValueError,TypeError):continue
        out.append(row('madrid-anual',title,'Madrid','Madrid',a,b,dist=dist,url=org,publication=True,provisional=True))
    return out,[],{}
def ics_unescape(s):
    return re.sub(r'\\([nN,;\\])',lambda m:'\n' if m[1].lower()=='n' else m[1],s)
def parse_ics(data,province):
    text=re.sub(r'\r?\n[ \t]','',data.decode('utf-8-sig'))
    if not text.startswith('BEGIN:VCALENDAR'):raise ValueError('Respuesta iCalendar inválida')
    out=[]
    for block in re.findall(r'BEGIN:VEVENT\r?\n(.*?)\r?\nEND:VEVENT',text,re.S):
        e={}
        for line in block.splitlines():
            if ':' not in line:continue
            k,v=line.split(':',1);e[k.split(';')[0]]=ics_unescape(v)
        if e.get('STATUS')=='CANCELLED' or not e.get('SUMMARY') or not e.get('DTSTART'):continue
        def dt(v):
            if re.fullmatch(r'\d{8}',v):return datetime.strptime(v,'%Y%m%d').date()
            parsed=datetime.strptime(v,'%Y%m%dT%H%M%SZ') if v.endswith('Z') else datetime.strptime(v,'%Y%m%dT%H%M%S')
            if v.endswith('Z'):
                from datetime import timezone
                parsed=parsed.replace(tzinfo=timezone.utc).astimezone(TZ)
            return parsed.date()
        try:
            a=dt(e['DTSTART']);b=dt(e.get('DTEND',e['DTSTART']))
            if len(e.get('DTEND',''))==8:b-=timedelta(days=1)
            b=max(a,b)
        except ValueError:continue
        city=clean(e.get('LOCATION','').split(',')[0])
        if not city:continue
        reg=safe_url(e.get('URL'))
        # No se importa texto descriptivo ni carteles; solo datos factuales.
        out.append(row('agenda-runner',e['SUMMARY'],city,province,a,b,registration=reg,url=reg,external_id=e.get('UID'),publication=True))
    return out,[],{}
def label_key(e):
    title=norm(e['title'])
    title=re.sub(r'^[ivxlcdm]+\s+(?=\w)','',title)
    title=re.sub(r'^\d+\s+[ao]\s+(?=\w)','',title)
    return (title,e['start'],norm(e['city']),norm(e['province']))
def dedup(rows):
    by={}
    for e in rows:
        key=label_key(e)
        if key not in by:
            e=dict(e);e['sources']=[{'source_id':e['source_id'],'name':e['source'],'url':e['url']}];by[key]=e
        else:
            old=by[key]
            old['sources'].append({'source_id':e['source_id'],'name':e['source'],'url':e['url']})
            if e['registration_url'] and not old['registration_url']:old['registration_url']=e['registration_url']
            if e['distance_km'] and not old['distance_km']:old['distance_km']=e['distance_km']
            if old['status']=='pendiente' and e['status']!='pendiente':old['status']=e['status'];old['price']=e['price']
            elif e['status']!='pendiente' and old['status']!=e['status']:old['status']='pendiente';old['price']=''
        by[key]['id']='carrera-'+hashlib.sha256('|'.join(key).encode()).hexdigest()[:20]
    return sorted(by.values(),key=lambda e:(e['start'],e['province'],e['city'],e['title']))
def atomic(path,obj):
    tmp=path.with_suffix(path.suffix+'.tmp')
    tmp.write_text(json.dumps(obj,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    tmp.replace(path)
def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--desde',type=date.fromisoformat,default=datetime.now(TZ).date())
    p.add_argument('--hasta',type=date.fromisoformat)
    p.add_argument('--salida',type=Path,default=HERE/'salida')
    p.add_argument('--permitir-rfea',action='store_true',help='Solo si existe autorización para publicar los datos RFEA.')
    p.add_argument('--permitir-agenda-runner',action='store_true',help='Solo con permiso para reutilizar los cuatro calendarios ICS.')
    p.add_argument('--cache-publico',type=Path,default=HERE.parents[1]/'planes-gratis/carreras-publicables.json')
    p.add_argument('--offline-fichas',type=Path,help='Directorio de fichas oficiales para pruebas reproducibles')
    p.add_argument('--offline',type=Path,help='Directorio de archivos de prueba: rfea-xlsx-26, madrid-json, etc.')
    args=p.parse_args()
    end=args.hasta or args.desde+timedelta(days=365)
    if end<args.desde or (end-args.desde).days>730:p.error('Intervalo máximo: 730 días')
    args.salida.mkdir(parents=True,exist_ok=True)
    records=[]; unresolved=[]; reports=[]
    def run(name,url,parser,filename):
        try:
            raw=(args.offline/filename).read_bytes() if args.offline else fetch(url)
            events,unknown,excluded=parser(raw)
            upcoming=[r for r in events if date.fromisoformat(r['start'])<=end and date.fromisoformat(r['end'])>=args.desde]
            records.extend(upcoming)
            unresolved.extend(e for e in unknown if args.desde.isoformat()<=e['start']<=end.isoformat())
            reports.append({'id':name,'url':url,'estado':'ok','leidos':len(events),'en_intervalo':len(upcoming),'sin_provincia':len(unknown),'excluidos':excluded})
        except Exception as exc:
            reports.append({'id':name,'url':url,'estado':'error','error':str(exc)[:400]})
    for year in range(args.desde.year,end.year+1):
        run(f'rfea-{year}',SOURCES['rfea']['url'].format(year=year),lambda b:parse_rfea(b,args.permitir_rfea),f'rfea-xlsx-{year%100:02d}')
    run('madrid',SOURCES['madrid']['url'],parse_madrid,'madrid-json')
    run('madrid-anual',SOURCES['madrid-anual']['url'],parse_madrid_anual,'madrid')
    if args.permitir_agenda_runner:
        for slug,province in SOURCES['agenda-runner']['provincias'].items():
            run('agenda-runner-'+slug,SOURCES['agenda-runner']['url'].format(slug=slug),lambda b,p=province:parse_ics(b,p),'ics-'+slug)
    # Los calendarios agregados siguen como descubrimiento. Publicar datos
    # factuales únicamente si se han contrastado con fichas oficiales individuales.
    from verificar import verify_rfea
    try:
        prev=json.loads(args.cache_publico.read_text()) if args.cache_publico.exists() else {'events':[]}
        cache={e['url']:e for e in prev.get('events',[]) if e.get('source_id')=='rfea-ficha' and e.get('publicable') is True}
        candidates=dedup([e for e in records if e['source_id']=='rfea'])
        verified,diag=verify_rfea(candidates,fetch,norm,resolve,offline=args.offline_fichas,cache=cache)
        records.extend(verified)
        reports.append({'id':'rfea-fichas','estado':'ok' if verified or not candidates else 'error',**diag})
    except Exception as exc:
        reports.append({'id':'rfea-fichas','estado':'error','error':str(exc)[:400]})
    # El ICS se utiliza como índice de enlaces, y no como catálogo publicable.
    # Cada carrera se contrasta en la ficha individual de su organizador/plataforma.
    try:
        from verificar import verify_levante
        leads=[];feed_errors=0
        for slug,province in SOURCES['agenda-runner']['provincias'].items():
            try:
                raw=(args.offline/('ics-'+slug)).read_bytes() if args.offline else fetch(SOURCES['agenda-runner']['url'].format(slug=slug))
                leads.extend(e for e in parse_ics(raw,province)[0] if args.desde.isoformat()<=e['start']<=end.isoformat())
            except Exception:
                feed_errors+=1
        prior=json.loads(args.cache_publico.read_text()) if args.cache_publico.exists() else {'events':[]}
        cache={e['url']:e for e in prior.get('events',[]) if e.get('source_id')=='organizador-enlace' and e.get('publicable') is True}
        verified,diag=verify_levante(leads,fetch,norm,offline=args.offline_fichas,cache=cache)
        records.extend(verified)
        reports.append({'id':'organizadores-levante','estado':'ok' if feed_errors<4 else 'error','feeds_fallidos':feed_errors,**diag})
    except Exception as exc:
        reports.append({'id':'organizadores-levante','estado':'error','error':str(exc)[:400]})
    for source in json.loads((HERE/'organizadores.json').read_text(encoding='utf-8')):
        for values in source['events']:
            day,title,*fields=values
            d=date.fromisoformat(day)
            if not args.desde<=d<=end:continue
            dist,price,time=(fields+['','',''])[:3]
            e=row('organizador',title,source['city'],source['province'],d,d,dist=dist,price=price,time=time,url=source['url'],publication=True,provisional=True)
            e.update(source=source['source'],source_url=source['url'],tags=source.get('tags',e['tags']))
            if 'resto gratuito' in norm(price):e['status']='condicional'
            records.append(e)
    reports.append({'id':'organizadores','estado':'ok','en_intervalo':sum(e['source_id']=='organizador' for e in records)})
    # Separar antes de deduplicar: nunca se mezclan datos no autorizados en la salida publicable.
    all_rows=dedup(sorted(records,key=lambda e:not e['publicable']));public_rows=dedup([e for e in records if e['publicable']])
    def payload(rows):
        return {'schema_version':1,'title':'¡Sal corriendo!','from':args.desde.isoformat(),'to':end.isoformat(),'total':len(rows),'provinces':dict(sorted(Counter(e['province'] for e in rows).items())),'events':rows}
    success=any(r['estado']=='ok' for r in reports)
    report={'desde':args.desde.isoformat(),'hasta':end.isoformat(),'captadas':len(all_rows),'publicables':len(public_rows),'provincias':payload(all_rows)['provinces'],'fuentes':reports,'pendientes_localizacion':unresolved}
    atomic(args.salida/'resumen.json',report)
    if not success:
        print('Ninguna fuente respondió correctamente; no se sustituye el catálogo previo.',file=sys.stderr);return 1
    atomic(args.salida/'carreras-revision.json',payload(all_rows))
    atomic(args.salida/'carreras-publicables.json',payload(public_rows))
    print(json.dumps({k:v for k,v in report.items() if k not in ('pendientes_localizacion','fuentes')},ensure_ascii=False))
    return 0
if __name__=='__main__':raise SystemExit(main())
