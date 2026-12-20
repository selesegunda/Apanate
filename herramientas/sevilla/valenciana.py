#!/usr/bin/env python3
"""Captación semanal de la Comunitat Valenciana: únicamente datos factuales.
Sin credenciales adicionales. Produce SQL D1 idempotente y diagnóstico por fuente.
"""
import csv, datetime as dt, hashlib, io, json, re, subprocess, time, unicodedata
from pathlib import Path
from urllib.parse import urlsplit, urljoin
from urllib.robotparser import RobotFileParser
from zoneinfo import ZoneInfo
from lxml import html, etree

TZ=ZoneInfo('Europe/Madrid')
UA='ApanateAgenda/1.0'
IVC='https://dadesobertes.gva.es/dataset/25cc4d21-e1dd-4d05-b057-dbcc44d4338c/resource/f76b5222-c09f-46cb-8bb0-4fbe377c611d/download/lista-de-actividades-culturales-programadas-por-el-ivc.csv'
VAL='https://www.valencia.es/cas/agenda-de-la-ciudad'
ALI='https://www.alicante.es/agenda.xml'
ELX='https://elxcultura.es/agenda-cultural-de-elche/'
CAST='https://castellonturismo.org/agenda/'
UAC='https://agenda.veu.ua.es/es/'
TOUR='https://www.comunitatvalenciana.com/es/web/guest/eventos?p_p_id=eventssearch&p_p_lifecycle=2&p_p_state=normal&p_p_mode=view&p_p_cacheability=cacheLevelPage&_eventssearch_'
NAMES={'ivc':'Institut Valencià de Cultura (CC BY)','valencia':'Ajuntament de València','alicante':'Ayuntamiento de Alicante','elche':'Elx Cultura','castellon':'Castellón Turismo','turisme':'Turisme Comunitat Valenciana','ua':'Universidad de Alicante · Agenda VEU'}
PROVINCES={'valencia':'Valencia','valencia/valencia':'Valencia','alicante':'Alicante','alacant':'Alicante','alacant/alicante':'Alicante','alacant-alicante':'Alicante','castellon':'Castellón','castello':'Castellón','castello/castellon':'Castellón','castello-castellon':'Castellón'}
CITIES={'valencia':'Valencia','valencia/valencia':'Valencia','alicante':'Alicante','alacant':'Alicante','alacant/alicante':'Alicante','castello':'Castellón de la Plana','castellon':'Castellón de la Plana','castello de la plana':'Castellón de la Plana','castello de la plana/castellon de la plana':'Castellón de la Plana','castellon de la plana':'Castellón de la Plana','elx':'Elche','elx/elche':'Elche','elche':'Elche','peniscola/peniscola':'Peñíscola','peniscola':'Peñíscola'}
MONTHS='ene feb mar abr may jun jul ago sep oct nov dic'.split()
CANCEL=re.compile(r'\b(?:cancelad[oa]s?|suspendid[oa]s?|anulad[oa]s?|cancel·lat|suspes|aplazad[oa]s?|ajornat)\b')
GENERIC=re.compile(r'\b(?:programaci[oó]n|programaci[oó]|agenda de|agenda cultural|abono|abonament|passaport del teatre|convocatoria|plazo de|exposicion permanente)\b')
def clean(s):return ' '.join(str(s or '').split())
def norm(s):return ''.join(c for c in unicodedata.normalize('NFD',clean(s).lower()) if unicodedata.category(c)!='Mn')
def province(s):return PROVINCES.get(norm(s),'')
def city(s):return CITIES.get(norm(s),clean(s))
def date(s):
 s=clean(s)
 for fmt in ('%Y-%m-%d','%d/%m/%Y'):
  try:return dt.datetime.strptime(s[:10],fmt).date().isoformat()
  except ValueError:pass
 m=re.fullmatch(r'(\d{1,2})\s+([a-záéíóú]{3})\s+(20\d\d)',norm(s))
 if m and m[2] in MONTHS:
  try:return dt.date(int(m[3]),MONTHS.index(m[2])+1,int(m[1])).isoformat()
  except ValueError:pass
 return ''
def millis(v):
 try:return dt.datetime.fromtimestamp(float(v)/1000,TZ).date().isoformat()
 except (ValueError,TypeError,OverflowError,OSError):return ''
def tourist_date(v):
 # API calendar serializes date at midnight UTC, not an instant of the event.
 try:return dt.datetime.fromtimestamp(float(v)/1000,dt.timezone.utc).date().isoformat()
 except (ValueError,TypeError,OverflowError,OSError):return ''
def price(s):
 t=norm(s)
 if not t:return 'pendiente'
 if re.search(r'\b(?:no gratuit|no es gratis|de pago)\b',t):return 'pago'
 free=bool(re.search(r'\b(?:gratis|gratuit[oa]s?|entrada libre|acceso libre|sin coste|entrada: libre|lliure|gratuit[ae]s?)\b',t) or re.fullmatch(r'0(?:[.,]0+)?\s*(?:€|eur|euros?)?',t))
 paid=bool(re.search(r'\b[1-9]\d*(?:[.,]\d+)?\s*(?:€|eur|euros?)',t))
 if free and paid:return 'pendiente'
 if paid:return 'pago'
 if free:return 'condicional' if re.search(r'reserv|inscrip|invitaci|aforo|acredit|donativ',t) else 'gratis'
 return 'pendiente'
def row(source,title,start,end,municipio,prov,url,place='',hour='',status='pendiente',identity='',cancelled=False):
 title=clean(title); municipio=city(municipio);prov=province(prov);start=date(start);end=date(end) or start
 if not title or len(title)>240 or not municipio or not prov or not start or not end or end<start:return
 if urlsplit(url).scheme!='https' or not urlsplit(url).hostname:return
 if GENERIC.search(norm(title)) or (dt.date.fromisoformat(end)-dt.date.fromisoformat(start)).days>370:return
 if not cancelled and CANCEL.search(norm(title)):cancelled=True
 # Stable provider ID where present. Never merge independent sessions from different dates.
 identity=identity or '|'.join([norm(re.sub(r'^\s*\([^)]*(?:cancel|suspend|anulad)[^)]*\)\s*','',title,flags=re.I)),start,norm(municipio),norm(place),norm(hour)])
 key=hashlib.sha256((source+'|'+identity).encode()).hexdigest()
 return dict(key=key,source_id=source,source=NAMES[source],title=title,start=start,end=end,city=municipio,province=prov,url=url,place=clean(place)[:220],time=clean(hour)[:120],status=status,cancelled=bool(cancelled))
def within(e,window):return e and e['start']<=window[1] and e['end']>=window[0]
def text(n,xp):
 xs=n.xpath(xp)
 return clean(xs[0].text_content() if xs and hasattr(xs[0],'text_content') else xs[0] if xs else '')
class Network:
 def __init__(self):self.rules={};self.last={}
 def get(self,url,form=None):
  u=urlsplit(url); host=u.hostname
  if u.scheme!='https' or not host:raise ValueError('URL no HTTPS')
  if host not in self.rules:
   code,body=self.request('https://'+host+'/robots.txt')
   self.last[host]=time.monotonic()
   if code==404:self.rules[host]=None
   elif code==200:
    p=RobotFileParser();p.parse(body.decode(errors='replace').splitlines());self.rules[host]=p
   else:raise RuntimeError('robots HTTP '+str(code))
  p=self.rules[host]
  if p is not None and not p.can_fetch(UA,url):raise RuntimeError('robots no permite esta ruta')
  delay=max(1,(p.crawl_delay(UA) or p.crawl_delay('*') or 0) if p is not None else 0)
  if delay>60:raise RuntimeError('crawl-delay superior a 60 segundos')
  time.sleep(max(0,delay-(time.monotonic()-self.last.get(host,0))))
  try:
   code,body=self.request(url,form)
   if code!=200:raise RuntimeError('HTTP '+str(code))
   return body
  finally:self.last[host]=time.monotonic()
 @staticmethod
 def request(url,form=None):
  cmd=['curl','-sS','--max-time','25','--max-filesize','18000000','-A',UA,'--proto','=https','--proto-redir','=https','-L','--max-redirs','2','-w','\n%{http_code}\n%{url_effective}']
  if form:
   from urllib.parse import urlencode
   cmd+=['--data',urlencode(form)]
  p=subprocess.run(cmd+[url],capture_output=True,timeout=30)
  if p.returncode:raise RuntimeError(p.stderr.decode(errors='replace')[:120])
  body,code,final=p.stdout.rsplit(b'\n',2)
  if urlsplit(final.decode()).hostname!=urlsplit(url).hostname:raise RuntimeError('redirección a otro dominio')
  return int(code),body
def ivc(data,window):
 reader=csv.DictReader(io.StringIO(data.decode('utf-8-sig')),delimiter=';')
 if not {'titulo_evento','fecha_inicio','municipio','provincia','web'}.issubset(reader.fieldnames or []):raise ValueError('columnas IVC cambiadas')
 for x in reader:
  e=row('ivc',x['titulo_evento'],x['fecha_inicio'],x['fecha_fin'],x['municipio'],x['provincia'],clean(x['web']),x['lugar_evento'],x['hora'],price(x['precio']))
  if within(e,window):yield e
def val_index(data,window):
 doc=html.fromstring(data.decode('utf-8'))
 scripts=[s for s in doc.xpath('//script/text()') if 'var eventosInicio =' in s]
 if not scripts:raise ValueError('No se encuentra calendario municipal')
 xs=json.JSONDecoder().raw_decode(scripts[0].split('var eventosInicio =',1)[1].lstrip())[0]
 for x in xs:
  slug=clean(x.get('url'))
  if not re.fullmatch(r'[\w%.-]+',slug):continue
  start=date(x.get('startDateSort'));end=millis(x.get('endDate')) or start
  if not start or not end:continue
  # Los listados de programación y los centros permanentes no son eventos.
  if x.get('content') in ('Catedral de València','Museo Fallero de València','Museo de la Semana Santa Marinera','Atarazanas del Grao','Museo Iluziona','CENTROS CULTURALES MUNICIPALES'):continue
  title=norm(x.get('content'))
  if re.search(r'(?: - actividades|: actividades| - visitas|^navidad en los (?:centros|museos)|^navidad en las (?:pedanias|bibliotecas)|^actividades navidenas|^conciertos de navidad$|^navidad en el palau)',title):continue
  if (dt.date.fromisoformat(end)-dt.date.fromisoformat(start)).days>180 and not title.startswith('exposicion'):continue
  e=row('valencia',x.get('content'),start,end,'Valencia','Valencia',VAL+'/-/content/'+slug,identity=str(x.get('id') or slug))
  if within(e,window):yield e
def val_detail(e,data):
 doc=html.fromstring(data.decode('utf-8'))
 blocks=doc.xpath('//*[contains(@class,"apartado-fecha-lugar")]')
 if not blocks:return e
 block=blocks[0]
 fields={}
 for line in block.xpath('.//p|.//div'):
  s=clean(line.text_content())
  if not s:continue
  m=re.match(r'^(FECHA|HORARIO|PRECIO|LUGAR):\s*(.*)$',s,re.I)
  if m and not re.search(r'\b(?:FECHA|HORARIO|PRECIO|LUGAR):',m[2]):fields[m[1].upper()]=m[2]
 # El bloque contiene etiquetas en línea: conservar sólo los límites de campo.
 if not fields or 'PRECIO' not in fields:
  s=clean(block.text_content())
  for m in re.finditer(r'(FECHA|HORARIO|PRECIO|LUGAR):\s*(.*?)(?=\s*(?:FECHA|HORARIO|PRECIO|LUGAR):|$)',s,re.I):fields[m[1].upper()]=m[2]
 e=dict(e)
 e['place']=fields.get('LUGAR','')[:220];e['time']=fields.get('HORARIO','')[:120];e['status']=price(fields.get('PRECIO',''))
 if CANCEL.search(norm(text(doc,'//*[contains(@class,"agenda-titulo")]'))):e['cancelled']=True
 return e
def ali(data,window):
 root=etree.fromstring(data,parser=etree.XMLParser(resolve_entities=False,no_network=True))
 if root.tag!='rss':raise ValueError('RSS no reconocido')
 for x in root.xpath('//item'):
  doc=html.fromstring(x.findtext('description') or '<div/>')
  dates=[date(q.get('content')) for q in doc.xpath('//*[contains(@class,"date-display")][@content]')]
  dates=[x for x in dates if x]
  if not dates:continue
  title=x.findtext('title');link=clean(x.findtext('link'))
  if norm(title).startswith('navidad cultural'):continue # programas compuestos sin desglosar
  if norm(title).startswith(('museo de belenes','edusiart','ven a conocer el espacio maker')):continue
  body=text(doc,'//*[contains(@class,"field-name-field-agenda-descripcion")]')
  evidence=' '.join(re.findall(r'(?:entrada|acceso|precio)\s*[:=]?\s*(?:libre|gratis|gratuit[oa]|[0-9]+(?:[,.][0-9]+)?\s*€)(?:[^.\n]{0,50})',body,re.I))
  hour=' '.join(clean(v.text_content()) for v in doc.xpath('//*[contains(@class,"field-name-field-agenda-hora-inicio") or contains(@class,"field-name-field-agenda-hora-fin")]'))
  e=row('alicante',title,dates[0],dates[-1],'Alicante','Alicante',link,hour=hour,status=price(evidence),identity=link,cancelled=bool(CANCEL.search(norm(title))))
  if within(e,window):yield e
def elx(data,window):
 doc=html.fromstring(data)
 for s in doc.xpath('//script[@type="application/ld+json"]/text()'):
  try:x=json.loads(s)
  except (ValueError,TypeError):continue
  if not isinstance(x,dict) or x.get('@type')!='Event':continue
  loc=x.get('location') or {}
  if not isinstance(loc,dict):continue
  link=clean(x.get('url'))
  # El portal usa 0 como valor por defecto incluso en espectáculos de taquilla.
  # No utilizar offers.price=0 para dar por confirmada la gratuidad.
  e=row('elche',x.get('name'),x.get('startDate'),x.get('endDate'),'Elche','Alicante',link,loc.get('name',''),status='pendiente',identity=link+'|'+clean(x.get('startDate')),cancelled=any(w in str(x.get('eventStatus')) for w in ('Cancelled','Postponed')))
  if within(e,window):yield e
def cast_links(data):
 doc=html.fromstring(data)
 return list(dict.fromkeys(u for u in doc.xpath('//a[@href]/@href') if re.fullmatch(r'https://castellonturismo\.org/agenda/[^/?#]+/?',u)))
def cast_detail(data,url,window):
 doc=html.fromstring(data)
 title=text(doc,'//h1')
 fields={}
 for n in doc.xpath('//*[contains(@class,"agenda-bento-meta-text")]'):
  key=text(n,'./strong');val=text(n,'./span');fields[key]=val
 dates=re.findall(r'\b\d{2}/\d{2}/20\d\d\b',fields.get('Fechas',''))
 # Distintas sesiones no deben convertirse en un intervalo continuo.
 if len(dates) not in (1,2) or '·' in fields.get('Fechas',''):return
 body=text(doc,'//*[contains(@class,"agenda-bento-text-content")]')
 if norm(title).startswith(('castellon es navidad','desembre al grau','navidad al port')):return
 evidence=' '.join(re.findall(r'(?:entrada|acceso|precio)\s*[:=]?\s*(?:libre|gratis|gratuit[oa]|[0-9]+(?:[,.][0-9]+)?\s*€)(?:[^.\n]{0,45})',body,re.I))
 e=row('castellon',title,dates[0],dates[-1],'Castellón de la Plana','Castellón',url,fields.get('Ubicación',''),status=price(evidence),identity=url,cancelled=bool(CANCEL.search(norm(title))))
 return e if within(e,window) else None
def tourist_rows(doc,towns,window):
 for x in doc.get('events',[]):
  loc=towns.get(x.get('municipio'))
  if not loc or province(loc.get('province'))!=province(x.get('provincia')):continue
  fields=[x.get(k) for k in ('language','provincia','municipio','slug')]
  if not all(isinstance(z,str) and re.fullmatch(r'[a-z0-9%-]+',z) for z in fields):continue
  lang,prov,mun,slug=fields
  if lang!='es':continue
  link=f'https://www.comunitatvalenciana.com/es/{prov}/{mun}/eventos/{slug}'
  start=tourist_date(x.get('start_date'));end=tourist_date(x.get('end_date')) or start
  title=x.get('name')
  # Fiestas con fechas globales son enlaces a programas, no sesiones.
  if norm(title).startswith(('programa de navidad','programacion de navidad','navidad en ','celebra la navidad en ')):continue
  e=row('turisme',title,start,end,loc['name'],loc['province'],link,identity=str(x.get('id') or link),cancelled=bool(CANCEL.search(norm(title))))
  if within(e,window):yield e
def tourism(net,window,max_pages=50):
 # Petición de búsqueda pública documentada por la propia página (sin login).
 doc=json.loads(net.get(TOUR,{'type_of_request':'townships','isFirstCalled':'true'}))
 towns={x['slug']:x for x in doc['townships'] if x.get('slug')}
 if len(towns)<100:raise ValueError('catálogo territorial incompleto')
 begin=dt.datetime.combine(dt.date.fromisoformat(window[0]),dt.time(),TZ)
 end=dt.datetime.combine(dt.date.fromisoformat(window[1])+dt.timedelta(days=1),dt.time(),TZ)
 found=[];ids=set();expected=None;errors=[];deadline=time.monotonic()+26*60
 for page in range(max_pages):
  if time.monotonic()>deadline:errors.append('límite temporal; se conserva captación parcial');break
  try:
   doc=json.loads(net.get(TOUR,{'type_of_request':'events','item_number_value':page,'date_init':int(begin.timestamp()*1000),'date_end':int(end.timestamp()*1000),'isFirstCalled':str(page==0).lower()}))
   if int(doc['item_number_value'])!=page:raise ValueError('página incorrecta')
   if expected is None:expected=int(doc['summary_count'])
   items=doc['events']
   if not items:break
   new={str(x.get('id') or x.get('slug')) for x in items}
   if new&ids:errors.append('paginación repetida');break
   ids.update(new);found.extend(tourist_rows(doc,towns,window))
   print('valenciana turisme página',page+1,'registros',len(ids),'de',expected,flush=True)
   if len(ids)>=expected:break
  except Exception as exc:errors.append(str(exc)[:180]);break
 return found,dict(raw=len(ids),advertised=expected,partial=bool(errors or expected is None or len(ids)<expected),error='; '.join(errors))
def ua_links(data):
 doc=html.fromstring(data)
 out={}
 for n in doc.xpath('//li[contains(concat(" ",normalize-space(@class)," ")," evento ")]'):
  x=text(n,'.//a[contains(@href,".ics")]/@href');title=text(n,'.//p[@class="titular"]');loc=text(n,'.//p[@class="lugar"]')
  if not re.fullmatch(r'/es/evento/\d+\.ics',x):continue
  if re.search(r'ultimos dias|plazo|convocatoria|online|en linea|concurso|curso de',norm(title)):continue
  m=re.match(r'localidad de (.+)',loc,re.I)
  if m:municipio=m[1]
  elif re.search(r'sede ciudad de alicante|adda alicante',norm(loc)):municipio='Alicante'
  elif re.search(r'campus san vicente|paraninfo de la ua|mua, museo de la universidad de alicante|biblioteca de geografia|biblioteca de la facultad de derecho|biblioteca de educacion',norm(loc)):municipio='San Vicente del Raspeig'
  else:continue
  out[urljoin(UAC,x)]=municipio
 return out
def ua_ics(data,municipio,window):
 s=re.sub(r'\r?\n[ \t]','',data.decode('utf-8-sig'))
 if 'BEGIN:VEVENT' not in s:return
 vals={}
 for line in s.splitlines():
  if ':' not in line:continue
  k,v=line.split(':',1);vals[k.split(';')[0]]=(k,v)
 def v(k):return vals.get(k,('',''))[1]
 def when(k):
  field,value=vals.get(k,('',''))
  if not re.match(r'^\d{8}',value):return '', ''
  if len(value)==8:
   return date(value[:4]+'-'+value[4:6]+'-'+value[6:8]),''
  try:
   t=dt.datetime.strptime(value.rstrip('Z'),'%Y%m%dT%H%M%S')
   if value.endswith('Z'):t=t.replace(tzinfo=dt.timezone.utc).astimezone(TZ)
   return t.date().isoformat(),t.strftime('%H:%M')
  except ValueError:return '', ''
 start,hour=when('DTSTART');end,_=when('DTEND')
 if end and 'VALUE=DATE' in vals.get('DTEND',('',''))[0]:end=(dt.date.fromisoformat(end)-dt.timedelta(days=1)).isoformat()
 title=v('SUMMARY').replace('\\,',',');place=v('LOCATION').replace('\\,',',')
 e=row('ua',title,start,end,municipio,'Alicante',v('URL'),place,hour,identity=v('UID'),cancelled=v('STATUS')=='CANCELLED')
 return e if within(e,window) else None
SCHEMA="""CREATE TABLE IF NOT EXISTS valenciana_captacion (
 clave TEXT PRIMARY KEY, provincia TEXT NOT NULL, ciudad TEXT NOT NULL,
 inicio TEXT NOT NULL, fin TEXT NOT NULL, cancelada INTEGER NOT NULL DEFAULT 0,
 datos TEXT NOT NULL, primera_vista TEXT NOT NULL, ultima_vista TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS idx_valenciana_fecha ON valenciana_captacion(provincia,inicio,fin);
CREATE TABLE IF NOT EXISTS valenciana_fuentes (fuente TEXT PRIMARY KEY, datos TEXT NOT NULL, actualizacion TEXT NOT NULL);"""
def q(x):return "'"+str(x).replace("'","''")+"'"
def sql(report):
 stamp=report['generated'];out=[SCHEMA]
 for e in report['events']:
  vals=[e['key'],e['province'],e['city'],e['start'],e['end'],int(e['cancelled']),json.dumps(e,ensure_ascii=False),stamp,stamp]
  out.append('INSERT INTO valenciana_captacion VALUES ('+','.join(q(x) for x in vals)+') ON CONFLICT(clave) DO UPDATE SET provincia=excluded.provincia,ciudad=excluded.ciudad,inicio=excluded.inicio,fin=excluded.fin,cancelada=excluded.cancelada,datos=excluded.datos,ultima_vista=excluded.ultima_vista;')
 for r in report['sources']:
  out.append('INSERT INTO valenciana_fuentes VALUES ('+','.join(q(x) for x in (r['id'],json.dumps(r,ensure_ascii=False),stamp))+') ON CONFLICT(fuente) DO UPDATE SET datos=excluded.datos,actualizacion=excluded.actualizacion;')
 return '\n'.join(out)+'\n'
def collect(window,net=None):
 net=net or Network();events=[];reports=[]
 def attempt(key,fn):
  try:
   rows,extra=fn()
   events.extend(rows);r=dict(id=key,count=len(rows),status='partial' if extra.get('partial') else 'ok' if rows else 'sin_resultados',**extra)
  except Exception as exc:r=dict(id=key,status='error',count=0,error=str(exc)[:240])
  reports.append(r);print('valenciana',key,r['status'],r['count'],flush=True)
 def val():
  rows=list(val_index(net.get(VAL),window));errors=0
  for i,e in enumerate(rows):
   try:rows[i]=val_detail(e,net.get(e['url']))
   except Exception:errors+=1
  return rows,dict(partial=bool(errors),detail_errors=errors)
 def cast():
  links=cast_links(net.get(CAST));out=[];errors=0
  for u in links[:40]:
   try:
    if (e:=cast_detail(net.get(u),u,window)):out.append(e)
   except Exception:errors+=1
  return out,dict(partial=bool(errors or len(links)>40 or not links),detail_errors=errors,discovered=len(links))
 def ua():
  links=ua_links(net.get(UAC));out=[];errors=0
  for u,municipio in list(links.items())[:40]:
   try:
    if (e:=ua_ics(net.get(u),municipio,window)):out.append(e)
   except Exception:errors+=1
  return out,dict(partial=bool(errors or len(links)>40 or not links),detail_errors=errors,discovered=len(links))
 # Each source independent; no source failure wipes previous rows.
 import concurrent.futures
 # One host per task. The rate limiter is isolated and source names remain stable.
 tasks={'ivc':lambda:(list(ivc(net.get(IVC),window)),{}),'valencia':val,'alicante':lambda:(list(ali(net.get(ALI),window)),{}),'elche':lambda:(list(elx(net.get(ELX),window)),{}),'castellon':cast,'ua':ua,'turisme':lambda:tourism(net,window)}
 with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
  list(pool.map(lambda p:attempt(*p),tasks.items()))
 rows={x['key']:x for x in events}
 return dict(generated=dt.datetime.now(dt.timezone.utc).isoformat(),window=list(window),total=len(rows),sources=sorted(reports,key=lambda r:r['id']),events=sorted(rows.values(),key=lambda x:(x['start'],x['province'],x['key'])))
def append_capture(output,window):
 report=collect(window)
 output=Path(output);sqlpath=output.with_name('importar-d1.sql')
 regional_sql=sql(report)
 # Verify on local SQLite before appending to the existing Sevilla import.
 import sqlite3
 with sqlite3.connect(output.with_suffix('.sqlite')) as db:db.executescript(regional_sql)
 with sqlpath.open('a',encoding='utf-8') as f:f.write('\n'+regional_sql)
 return report
