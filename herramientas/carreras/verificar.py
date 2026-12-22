"""Verifica candidatos de la RFEA contra fichas individuales del calendario oficial.
El export Excel sigue siendo una fuente de descubrimiento; los registros públicos
se construyen solo después de comprobar el enlace individual, título, fecha y sede.
"""
import calendar, concurrent.futures, html, json, re, time
from datetime import date
from pathlib import Path
from urllib.parse import urljoin, urlparse
MONTHS=['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre']
BASE='https://atletismorfea.es'
def plain(s): return ' '.join(html.unescape(re.sub(r'<[^>]+>',' ',s)).split())
def calendar_cards(text,year,month):
    if not re.search(r'<span>\s*'+MONTHS[month-1]+r'\s+'+str(year)+r'\s*</span>',text,re.I):raise ValueError('Mes de calendario inesperado')
    for b in re.split(r'<div class="calendar-day">',text)[1:]:
        day=re.search(r'class="monthday">\s*(\d+)',b)
        if not day:continue
        for a in re.finditer(r'<a href="(/calendario/campeonato/[^"]+)">\s*<article\b(.*?)</article>',b,re.S):
            title=re.search(r'class="event__title">(.*?)</p>',a[2],re.S)
            loc=re.search(r'class="event__location">(.*?)</span>',a[2],re.S)
            if title and loc:
                yield {'title':plain(title[1]),'city':plain(loc[1]),'start':date(year,month,int(day[1])).isoformat(),'url':urljoin(BASE,html.unescape(a[1]))}
def season_values(txt):
    match=re.search(r'<select[^>]+name="season"[^>]*>(.*?)</select>',txt,re.S)
    if not match:raise ValueError('No se pudo identificar la temporada RFEA')
    return {int(y):i for i,y in re.findall(r'<option\s+value="(\d+)"[^>]*>\s*(\d{4})\s*</option>',match[1])}
def verified_detail(text, candidate,norm,resolve,detail_url):
    title=re.search(r'class="c_e_title"[^>]*>(.*?)</h1>',text,re.S)
    dat=re.search(r'class="c_e_sub c_e_date"[^>]*>(.*?)</div>',text,re.S)
    loc=re.search(r'class="c_e_sub c_e_location"[^>]*>(.*?)</div>',text,re.S)
    if not (title and dat and loc):return None
    if norm(plain(title[1]))!=norm(candidate['title']):return None
    # La ficha individual puede mostrar solo el día y mes. El año se contrasta
    # con el listado mensual de temporada y con el Excel de la misma competición.
    day=date.fromisoformat(candidate['start'])
    dt=norm(plain(dat[1]))
    if str(day.day) not in re.findall(r'\b\d+\b',dt) or MONTHS[day.month-1] not in dt:return None
    loc_text=plain(loc[1])
    if norm(loc_text)!=norm(candidate['city']) and resolve(loc_text)[1]!=candidate['province']:return None
    official=re.search(r'<a\s+href="([^"]+)"[^>]+class="c_e_link"[^>]*>\s*Sitio oficial\s*</a>',text,re.I)
    out=dict(candidate)
    out.update(title=plain(title[1]),city=candidate['city'],url=detail_url,source_url=detail_url,
               publicable=True,source_id='rfea-ficha',source='RFEA · ficha oficial de la prueba',
               license=None,provisional=True,registration_url=None)
    if official:
        link=html.unescape(official[1]);p=urlparse(link)
        if p.scheme in ('http','https') and p.netloc:out['official_url']=link
    out.pop('sources',None)
    return out
def verify_rfea(candidates,fetch,norm,resolve,offline=None,cache=None):
    if not candidates:return [],{'candidatas':0,'verificadas':0,'sin_ficha':0}
    dates=sorted({date.fromisoformat(e['start']).replace(day=1) for e in candidates})
    cache=cache or {}
    if offline:
        seasons={2026:'464',2027:'482'}
    else:
        seasons=season_values(fetch(BASE+'/calendario/campeonato').decode(errors='replace'))
    jobs=[(d.year,d.month,disc) for d in dates for disc in (46,47,52) if d.year in seasons]
    def get_month(job):
        year,month,disc=job
        if offline:return list(calendar_cards((offline/f'{year}-{month:02d}-{disc}').read_text(),year,month))
        first=f'{year}-{month:02d}-01';last=f'{year}-{month:02d}-{calendar.monthrange(year,month)[1]:02d}'
        url=f'{BASE}/ajax/calendario/1/Deportivo/0/{disc}/0/0/{seasons[year]}/{first}/{last}/0'
        payload=json.loads(fetch(url));page=next(x['data'] for x in payload if x.get('command')=='insert')
        return list(calendar_cards(page,year,month))
    index={};errors=0
    # Ritmo conservador (secuencial). No insistir si el servidor aplica límites.
    for j in jobs:
        try:
            for c in get_month(j):index.setdefault((norm(c['title']),c['start']),set()).add(c['url'])
        except Exception as exc:
            errors+=1
            if '429' in str(exc):break
        if not offline:time.sleep(1)
    verified=[]; fresh=0; blocked=False
    for e in candidates:
        links=index.get((norm(e['title']),e['start']),set())
        if len(links)!=1:
            if errors:
                old=next((x for x in cache.values() if x.get('start')==e['start'] and norm(x['title'])==norm(e['title']) and norm(x['city'])==norm(e['city'])),None)
                if old:verified.append(old)
            continue
        link=next(iter(links));old=cache.get(link)
        if old and old.get('start')==e['start'] and norm(old['title'])==norm(e['title']) and norm(old['city'])==norm(e['city']):
            verified.append(old);continue
        if blocked or (not offline and fresh>=25):continue
        try:
            if offline:txt=(offline/'details'/e['id']).read_text(errors='replace')
            else:
                fresh+=1;time.sleep(2);txt=fetch(link).decode(errors='replace')
            result=verified_detail(txt,e,norm,resolve,link)
            if result:verified.append(result)
        except Exception as exc:
            if '429' in str(exc):blocked=True
    return verified,{'candidatas':len(candidates),'verificadas':len(verified),'sin_ficha':len(candidates)-len(verified),'meses_con_error':errors}

def verify_registration(text,candidate,norm):
    """Contrasta las pistas del calendario con la página individual de inscripción."""
    title=re.search(r'<title(?:\s[^>]*)?>(.*?)</title>',text,re.I|re.S)
    h1=re.search(r'<h1(?:\s[^>]*)?>(.*?)</h1>',text,re.I|re.S)
    headings=plain((title[1] if title else '')+' '+(h1[1] if h1 else ''))
    if not headings:return None
    words=set(norm(candidate['title']).split())-{'de','del','la','el','los','las','en','2026','2027','2028','popular','carrera'}
    words={w for w in words if len(w)>=3}
    actual=set(norm(headings).split())
    if not words or len(words&actual)<max(1,(len(words)+1)//2):return None
    day=date.fromisoformat(candidate['start'])
    # El enlace debe identificar la carrera y mostrar explícitamente su fecha.
    patterns=[rf'(?<!\d)0?{day.day}[/.-]0?{day.month}[/.-]{day.year}(?!\d)',rf'\b{day.isoformat()}\b',rf'\b0?{day.day}\s+de\s+{MONTHS[day.month-1]}\s+de\s+{day.year}\b']
    clean_text=plain(re.sub(r'<(?:style|script)\b[^>]*>.*?</(?:style|script)>',' ',text,flags=re.I|re.S))
    if not any(re.search(p,text,re.I) or re.search(p,clean_text,re.I) for p in patterns):return None
    # El municipio tiene que aparecer en el título o texto de esa ficha.
    if not candidate['city'] or norm(candidate['city']) not in norm(headings+' '+clean_text):return None
    url=candidate['url'];host=urlparse(url).netloc
    out=dict(candidate)
    out.update(publicable=True,source_id='organizador-enlace',source=host+' · ficha de la prueba',
               source_url=url,license=None,registration_url=None,provisional=True)
    # No heredar distancias, precios ni datos de inscripción no contrastados.
    out.update(distance_km=[],distance_text='',status='pendiente',price='',time='')
    out.pop('sources',None)
    return out

def verify_levante(candidates,fetch,norm,offline=None,cache=None):
    import hashlib
    cache=cache or {}
    verified=[];fresh=0;blocked=set();seen=set()
    for e in sorted(candidates,key=lambda x:(x['start'],x['province'],x['title'])):
        url=e['url'];host=urlparse(url).netloc
        if not host or url in seen or host=='agenda-runner.com':continue
        if re.search(r'\b(btt|ciclismo|cicloturista|duatlon|triatlon|acuatlon|natacion|hyrox|deka|senderismo|senderista|granfondo)\b',norm(e['title'])):continue
        allowed={'www.alcanzatumeta.es','www.valenciaciudaddelrunning.com','www.lineadesalida.net','sportmaniacs.com','www.chiplevante.com','inscripciones.cronorunner.com','www.cruzandolameta.es','www.babelsport.com','www.deporticket.com','inscripciones.chiplevante.com','www.toprun.es','clubatletismobenijofar.com','www.maratonmurcia.com','carreraspopulares.com','www.cronokult.com','deporteselda.es','sansilvestre.clubatletismosantapola.com','subidaalraco.com','elcidfalcoxtrem.com','inscripciones.gruponostresport.com','inscripciones.runrunsports.com','www.ultrahelike.com','mediaelche.es','elchenightrace.es','10ksantapola.com','granfondolanucia.com','www.dorsal21.com','acron10.es','www.dorsalchip.es'}
        if host not in allowed:continue
        seen.add(url)
        old=cache.get(url)
        if old and old.get('start')==e['start'] and norm(old['title'])==norm(e['title']) and norm(old['city'])==norm(e['city']):
            verified.append(old);continue
        if blocked and host in blocked:continue
        if not offline and fresh>=30:continue
        try:
            if offline:
                filename=hashlib.sha256(url.encode()).hexdigest()[:16]
                text=(offline/'ics-details'/filename).read_text(errors='replace')
            else:
                fresh+=1;time.sleep(2);text=fetch(url).decode(errors='replace')
            val=verify_registration(text,e,norm)
            if val:verified.append(val)
        except Exception as exc:
            if '429' in str(exc):blocked.add(host)
    return verified,{'candidatas':len(candidates),'verificadas':len(verified),'fuentes_limitadas':sorted(blocked)}
