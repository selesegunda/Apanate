#!/usr/bin/env python3
"""Una ejecución: fuentes activas, descubrimiento, normalización, unión e importación D1."""
import argparse, concurrent.futures, datetime as dt, json, os, re, sys
from pathlib import Path
from urllib.parse import urlsplit, unquote
from lxml import html
import captar as c
import ampliar as a

JUNTA='https://www.juntadeandalucia.es/organismos/culturapatrimoniohistoricoydeporte/areas/cultura/museos-arte/programacion-actividades.html'
ALAMILLO='https://www.juntadeandalucia.es/avra/opencms/parque-alamillo/contenido/noticias/index.html'
DISTRICT='https://www.sevilla.org/distritos/los-remedios/eventos'
VISIT='https://visitasevilla.es/ahora-en-sevilla/'
CAJASOL='https://fundacioncajasol.com/'
def index_links(url):
 node=html.fromstring(c.fetch(url))
 return [(c.txt(el),u) for el in node.xpath('//a[@href]') if (u:=c.https(el.get('href'),url)) and urlsplit(u).hostname==urlsplit(url).hostname]
def scoped(url,key,loader,year):
 """Use actual discovered URL, keeping existing parser and provenance."""
 original=a.SOURCES[key]
 try:
  a.SOURCES[key]=(original[0],url,original[2])
  return [e for e in loader(c.fetch(url),year) if e]
 finally:a.SOURCES[key]=original
def districts(data,y):
 node=html.fromstring(data)
 pic=node.xpath('//img[contains(@src,"navidad-distrito")]/@src')
 if not pic:return []
 return a.district(data,y,c.fetch(pic[0]))
def local_alamillo(data,url):
 node=html.fromstring(data)
 pubs=node.xpath('//*[contains(@class,"md-whiteframe-detail__extra")]')
 heads=node.xpath('//*[contains(@class,"md-detail__header__title")]')
 if not pubs or not heads:return []
 ds=c.dates(c.txt(pubs[0]));title=c.txt(heads[0])
 if not ds or not title:return []
 pub=dt.date.fromisoformat(ds[0])
 if not re.search(r'actividad|taller|feria|mercado|concierto|reales|carrera|gallery|visita|recital|fiesta|exposici',c.normalize(title)):return []
 for node in node.xpath('//*[not(self::script or self::style)][contains(text(),"próximo")]'):
  body=c.txt(node)
  if len(body)>1800:continue
  m=re.search(r'próximo (lunes|martes|miércoles|jueves|viernes|sábado|domingo)(?: día)? (\d{1,2})',body,re.I)
  if not m:continue
  week=['lunes','martes','miércoles','jueves','viernes','sábado','domingo']
  date=pub+dt.timedelta(days=(week.index(m[1].lower())-pub.weekday())%7 or 7)
  if date.day!=int(m[2]):continue
  hours=', '.join(dict.fromkeys(re.findall(r'\b\d{1,2}:\d{2}\b',body)))
  e=c.event(dict(id='alamillo',name='Agenda Junta · Parque del Alamillo',city='Sevilla',reuse='review'),title,date.isoformat(),None,url,'Parque del Alamillo',body,hour=hours)
  return [e] if e else []
 return []
def special(window):
 start,end=map(dt.date.fromisoformat,window)
 seasons={d.year if d.month!=1 else d.year-1 for d in (start,end)}
 season_now=any(d.month in (11,12,1) for d in (start,end))
 out=[];reports=[];seen=set()
 def attempt(group,url,func):
  if url in seen:return
  seen.add(url)
  try:
   rows=[e for e in func() if e and e['start']<=window[1] and e['end']>=window[0]]
   out.extend(rows);reports.append(dict(id=group,url=url,status='ok' if rows else 'sin_fichas_en_ventana',count=len(rows)))
  except Exception as exc:reports.append(dict(id=group,url=url,status='error',error=str(exc)[:240],count=0))
 def discover(group,index,predicate,loader,limit=20):
  try:links=index_links(index)
  except Exception as exc:
   reports.append(dict(id=group,url=index,status='error',error=str(exc)[:240],count=0));return
  found=[]
  for label,url in links:
   if url not in found and predicate(label,unquote(url)):found.append(url)
  if not found:reports.append(dict(id=group,url=index,status='sin_enlaces_reconocidos',count=0))
  for url in found[:limit]:attempt(group,url,lambda url=url:loader(url))
 # Programmes follow official page links, not guessed article IDs. A dated seed is only reused for its own edition.
 if season_now:
  for year in seasons:
   discover('cajasol-programas',CAJASOL,lambda t,u:'sevilla' in c.normalize(u) and 'gozos' in c.normalize(u) and u.lower().endswith('.pdf') and (str(year) in u or str(year)[-2:] in u),lambda u:scoped(u,'cajasol-pdf',a.cajasol,year),4)
   discover('junta-navidad',JUNTA,lambda t,u:'programacion-navidad-' + str(year) in u,lambda u:scoped(u,'junta-navidad',a.junta,year),3)
   discover('distrito-los-remedios',DISTRICT,lambda t,u:'navidad' in c.normalize(u) and str(year) in u and '/eventos/' in u,lambda u:scoped(u,'distrito-los-remedios',districts,year),3)
   # Annual municipal tourism file follows the observed folder pattern; failure is isolated.
   url=f'https://visitasevilla.es/wp-content/uploads/{year}/12/ES_NAVIDAD.pdf'
   attempt('turismo',url,lambda:scoped(url,'turismo',a.markets,year))
 # Only current-month programme PDF is interpreted; unidentified formats stay reviewable.
 month_years={(start.month,start.year),(end.month,end.year)}
 for month,year in sorted(month_years):
  discover('junta-museos',JUNTA,lambda t,u:c.MONTHS[month-1] in c.normalize(u+' '+t) and str(year) in u and u.lower().endswith('.pdf') and re.search(r'museo|conjunto',c.normalize(u+' '+t)),lambda u:scoped(u,'museos-dic',lambda data,y:a.museums_pdf(data,y,month),year),4)
 discover('alamillo',ALAMILLO,lambda t,u:re.search(r'/noticias/(?:'+str(start.year)+'|'+str(end.year)+r')/[^/]+\.html$',u) is not None,lambda u:local_alamillo(c.fetch(u),u),24)
 discover('turismo-eventos',VISIT,lambda t,u:'/evento/' in u and 'recoveco' in c.normalize(t+' '+u),lambda u:scoped(u,'recoveco',lambda data,y:a.recoveco(data),start.year),5)
 # Keep the already checked edition's precise links as fallbacks. Never assign old dates to a new edition.
 if 2026 in seasons and season_now:
  for key,(_,url,_) in list(a.SOURCES.items()):
   if key=='museos-dic':loader=lambda data,y:a.museums_pdf(data,y,12)
   elif key=='cajasol-pdf':loader=a.cajasol
   elif key=='junta-navidad':loader=a.junta
   elif key=='turismo':loader=a.markets
   elif key=='distrito-los-remedios':loader=districts
   elif key=='recoveco':loader=lambda data,y:a.recoveco(data)
   elif key.startswith('alamillo-'):loader=lambda data,y,key=key:a.alamillo(key,data)
   else:loader=lambda data,y,key=key:a.casa(key,data)
   attempt(key,url,lambda url=url,key=key,loader=loader:scoped(url,key,loader,2026))
 return out,reports
def remote_rows(path):
 if not path or not path.exists():return []
 result=json.loads(path.read_text())
 if not isinstance(result,list):raise ValueError('D1 no devolvió lista de resultados')
 return [dict(json.loads(r['datos']),first_seen=r.get('primera_vista'),last_seen=r.get('ultima_vista')) for batch in result for r in batch.get('results',[]) if 'datos' in r]
def consolidate(prior,raw,output,window,reports):
 stamp=dt.datetime.now(dt.timezone.utc).isoformat()
 for e in prior:
  e['first_seen']=e.get('first_seen') or '2026-12-19T00:00:00+00:00'
  e['last_seen']=e.get('last_seen') or e['first_seen']
 from captar import compatible
 # Prefer the short, precise institutional title for duplicate Alamillo articles.
 rows=a.merge(sorted(prior+raw,key=lambda e:0 if e.get('source_id','').startswith('alamillo-') else 1))
 accepted_keys={a.capture_key(e) for e in rows}
 aliases={a.aliases(e) for e in rows if a.aliases(e)}
 excluded={a.capture_key(e) for e in prior+raw if a.capture_key(e) not in accepted_keys and
           (a.invalid_capture(e) or (a.aliases(e) in aliases and a.aliases(e)[0]=='alamillo anuncio'))}
 for e in rows:
  if any(compatible(e,r) or (a.aliases(e) and a.aliases(e)==a.aliases(r)) for r in raw):
   e['last_seen']=stamp
  e.setdefault('first_seen',stamp);e.setdefault('last_seen',stamp)
 output.parent.mkdir(exist_ok=True,parents=True)
 total=a.persist(rows,output.with_suffix('.sqlite'),output.with_name('importar-d1.sql'),excluded)
 report=dict(version=3,generated=dt.datetime.now(dt.timezone.utc).isoformat(),window=window,previous=len(a.merge(prior)),new_raw=len(raw),total=len(rows),stored=total,excluded_keys=len(excluded),duplicates=len(prior)+len(raw)-len(rows),sources=reports,events=rows)
 c.write_json(output,report);return report
def main():
 p=argparse.ArgumentParser()
 today=dt.date.today()
 p.add_argument('--from',dest='start',default=str(today));p.add_argument('--to',dest='end',default=str(today+dt.timedelta(days=35)))
 p.add_argument('--output',type=Path,default=c.HERE/'salida'/'consolidada.json')
 p.add_argument('--remote-state',type=Path);p.add_argument('--seed',type=Path,default=c.HERE/'inventario-inicial.json')
 p.add_argument('--registry',type=Path,default=c.HERE/'fuentes.json')
 p.add_argument('--offline-report',type=Path,help='Sólo prueba local: utiliza captación comprobada, no hace red.')
 args=p.parse_args();d1,d2=dt.date.fromisoformat(args.start),dt.date.fromisoformat(args.end)
 if not 0<=(d2-d1).days<=45:p.error('ventana de 0 a 45 días')
 window=(args.start,args.end); prior=remote_rows(args.remote_state)
 if args.seed.exists():prior+=json.loads(args.seed.read_text())['events']
 if args.offline_report:
  d=json.loads(args.offline_report.read_text());raw=d['events'];reports=d.get('sources',[])
 else:
  sources=json.loads(args.registry.read_text());reports=[];raw=[]
  # One job per registered source; past failures and opt-outs remain visible as disabled rather than retried.
  with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
   jobs={pool.submit(c.run_source,s,window):s for s in sources if s['id'] not in ('cajasol-pdf','turismo')}
   for j in concurrent.futures.as_completed(jobs):
    r=j.result();reports.append(r);raw.extend(r['events']);print(r['id'],r['status'],len(r['events']),flush=True)
  extra,checks=special(window);raw.extend(extra);reports.extend(checks)
 # Never merge a generic programme pointer as a standalone activity.
 raw=[e for e in raw if not c.normalize(e['title']).startswith(('teatro alameda: programacion','programacion teatro','programacion espacio'))]
 if not raw and not args.offline_report:print('AVISO: ninguna actividad nueva; se conserva inventario anterior',file=sys.stderr)
 r=consolidate(prior,raw,args.output,window,reports)
 print(json.dumps({k:v for k,v in r.items() if k not in ('events','sources')},ensure_ascii=False),flush=True)
 # Same Wednesday workflow, same D1, separate regional table. Offline Sevilla
 # regression tests remain offline. A regional failure never blocks Sevilla.
 if not args.offline_report:
  try:
   import valenciana
   regional=valenciana.append_capture(args.output,window)
   r['valenciana']=regional
   c.write_json(args.output,r)
   print(json.dumps({'valenciana_total':regional['total'],'fuentes':regional['sources']},ensure_ascii=False),flush=True)
  except Exception as exc:
   print('::warning::Captación valenciana no completada: '+str(exc)[:240],file=sys.stderr,flush=True)
if __name__=='__main__':main()
