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
MONTH_NAMES='enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre'.split()
DAY_HEADER=re.compile(r'^(?:(?:lunes|martes|miercoles|jueves|viernes|sabado|domingo)\s*,?\s*)?(\d{1,2})\s+de\s+('+'|'.join(MONTH_NAMES)+r')(?:\s+de\s+(20\d\d))?\s*[:.]?$')
HOUR_ITEM=re.compile(r'^((?:[01]?\d|2[0-3]):[0-5]\d(?:\s*(?:a|[-–])\s*(?:[01]?\d|2[0-3]):[0-5]\d)?)\s*(?:horas?|h\.?|h)?\s*[-–—:]\s*(.+)$',re.I)
WEEKDAYS='lunes martes miercoles jueves viernes sabado domingo'.split()
def valid_year(s):return bool(s and re.fullmatch(r'20\d\d-\d\d-\d\d',s) and date(s)==s)
def tourist_candidate(x,towns,window):
 loc=towns.get(x.get('municipio'));title=clean(x.get('name'));start=tourist_date(x.get('start_date'));end=tourist_date(x.get('end_date')) or start
 if not loc or not province(loc.get('province')) or province(loc.get('province'))!=province(x.get('provincia')):return None,'territorio_no_verificado'
 fields=[x.get(k) for k in ('language','provincia','municipio','slug')]
 if not all(isinstance(z,str) and re.fullmatch(r'[a-z0-9%-]+',z) for z in fields) or fields[0]!='es':return None,'enlace_o_idioma_no_valido'
 _,prov,mun,slug=fields;link=f'https://www.comunitatvalenciana.com/es/{prov}/{mun}/eventos/{slug}'
 if not title or len(title)>240:return None,'titulo_no_valido'
 key=hashlib.sha256(('turisme|'+str(x.get('id') or link)).encode()).hexdigest()
 e=dict(key=key,source_id='turisme',source=NAMES['turisme'],title=title,start=start,end=end,city=city(loc['name']),province=province(loc['province']),url=link,place='',time='',status='pendiente',cancelled=bool(CANCEL.search(norm(title))))
 if not valid_year(start) or not valid_year(end) or end<start:return e,'fecha_anomala'
 if not within(e,window):return e,'fuera_de_ventana'
 if norm(title).startswith(('programa de navidad','programacion de navidad','navidad en ','celebra la navidad en ')) or re.search(r'\b(?:programacion|programacio|agenda de|agenda cultural)\b',norm(title)):
  e.update(schedule_type='programa',time='Consultar fechas de las actividades');return e,'programa'
 if GENERIC.search(norm(title)) and not re.search(r'\bexposicion permanente\b',norm(title)):return e,'convocatoria_o_abono_sin_sesion'
 if re.search(r'\bexposicion permanente\b',norm(title)):
  e.update(schedule_type='recurrente',time='Consultar días y horarios');return e,'recurrente'
 if (dt.date.fromisoformat(end)-dt.date.fromisoformat(start)).days>370:
  e.update(schedule_type='recurrente',time='Consultar días y horarios');return e,'recurrente'
 return e,'actividad'
def tourist_rows(doc,towns,window):
 for x in doc.get('events',[]):
  e,kind=tourist_candidate(x,towns,window)
  if e and kind in ('actividad','programa','recurrente'):yield e

def program_day(label,start,end):
 m=DAY_HEADER.fullmatch(norm(label))
 if not m or not valid_year(start) or not valid_year(end):return ''
 d,month,y=m.groups();matches=[]
 for year in range(int(start[:4]),int(end[:4])+1):
  if y and year!=int(y):continue
  try:s=dt.date(year,MONTH_NAMES.index(month)+1,int(d)).isoformat()
  except ValueError:continue
  if start<=s<=end:matches.append(s)
 return matches[0] if len(matches)==1 else ''
def tourist_detail(e,kind,data,window):
 doc=html.fromstring(data.decode('utf-8'));containers=doc.xpath('//*[@id="description-resource-detail"]')
 if not containers:raise ValueError('ficha sin cuerpo reconocible')
 # Asegurar que un error/redirect de la ficha no resulte en actividades de otra localidad.
 if norm(text(doc,'//h1'))!=norm(e['title']):raise ValueError('titulo de ficha no coincide')
 root=containers[0];body=clean(' '.join(root.itertext()));plain=norm(body);e=dict(e)
 if kind=='fecha_anomala':
  # Solo reparar año imposible si el día y mes originales aparecen explícitamente
  # en el programa, el fin es válido y la fecha corregida queda a <=31 días.
  original=e['start'];end=e['end']
  if valid_year(original) or not valid_year(end) or not re.fullmatch(r'\d{4}-\d{2}-\d{2}',original or ''):return None,[],'fecha pendiente'
  try:
   day=int(original[-2:]);month=int(original[5:7]);enddate=dt.date.fromisoformat(end)
   dates=[dt.date(y,month,day) for y in (enddate.year-1,enddate.year)]
   candidates=[d for d in dates if 0<=(enddate-d).days<=31 and re.search(r'\b'+str(day)+r'\s+de\s+'+MONTH_NAMES[month-1]+r'\b',plain)]
  except (ValueError,IndexError):return None,[],'fecha pendiente'
  if len(candidates)!=1:return None,[],'fecha pendiente'
  e.update(start=candidates[0].isoformat(),schedule_type='programa',time='Fechas contrastadas en el programa; consultar horario')
  return (e if within(e,window) else None),[],'fecha reparada con ficha'
 if kind=='recurrente':
  e['weekdays']=[]
  # Sólo inferir día cuando el texto lo vincula explícitamente al propio mercado
  # o indica una periodicidad inequívoca. No usar horarios de otras atracciones.
  if 'mercado' in norm(e['title']):
   days=set(re.findall(r'\bmercado(?:\s+\w+){0,3}\s+de los ('+'|'.join(WEEKDAYS)+r')\b',plain))
   if len(days)==1:
    weekday=days.pop();e['weekdays']=[WEEKDAYS.index(weekday)];e['time']='Cada '+('miércoles' if weekday=='miercoles' else 'sábado' if weekday=='sabado' else weekday)+'; consultar horario'
  return e,[],'periodicidad verificada' if e.get('weekdays') else 'horarios en origen'
 if kind!='programa':return e,[],'sin desglose'
 if e['cancelled']:return e,[],'programa cancelado'
 children=[];current=''
 # Fechas encabezadas y sesiones delimitadas por hora. No inventar títulos ni horas
 # de una descripción libre, ni convertir un intervalo en sesiones diarias.
 for node in root.xpath('.//h2|.//h3|.//h4|.//h5|.//p|.//li'):
  if node.tag=='p' and node.xpath('ancestor::li'):continue
  value=clean(node.text_content())
  if node.tag in ('h2','h3','h4','h5') or DAY_HEADER.fullmatch(norm(value)):
   current=program_day(value,e['start'],e['end']);continue
  if node.tag=='p' and node.xpath('./strong|./b') and not HOUR_ITEM.fullmatch(value) and not re.search(r'\d{1,2}:\d{2}',value):
   current='';continue
  if not current or not window[0]<=current<=window[1]:continue
  m=HOUR_ITEM.fullmatch(value)
  if not m:continue
  hour,rest=m.groups();pieces=re.split(r'\.\s+|\.(?=[A-ZÁÉÍÓÚ])',rest,maxsplit=1);title=clean(pieces[0]).rstrip('.');tail=pieces[1] if len(pieces)>1 else ''
  if len(title)<3 or len(title)>200:continue
  # Sólo precio expresamente asociado a la entrada/actividad; no parking ni consumiciones.
  evidence=' '.join(re.findall(r'(?:precio|entrada|acceso)\s*:?\s*(?:gratuit[oa]|libre|gratis|\d+(?:[,.]\d+)?\s*€)(?:\s+con\s+(?:invitacion|reserva|inscripcion))?',norm(tail),re.I))
  place=clean(re.split(r'\b(?:Precio|Entrada|Entradas|Reservas?|Inscripci[oó]n)\b',tail,flags=re.I)[0]).strip(' .;')[:180]
  # Evitar publicar un número de teléfono o texto promocional como lugar.
  if re.search(r'\d{3}\s*\d{3}\s*\d{3}|https?://|www\.',place):place=''
  ident=e['key']+'|'+current+'|'+norm(title)+'|'+norm(hour)+'|'+norm(place)
  child=dict(e,key=hashlib.sha256(ident.encode()).hexdigest(),title=title,start=current,end=current,place=place,time=hour,status=price(evidence),schedule_type='sesion',cancelled=bool(CANCEL.search(norm(title))))
  children.append(child)
 return e,list({r['key']:r for r in children}.values()),'sesiones extraidas' if children else 'programa consultable sin sesiones estructuradas'

def tourism(net,window,max_pages=50,max_details=60):
 doc=json.loads(net.get(TOUR,{'type_of_request':'townships','isFirstCalled':'true'}));towns={x['slug']:x for x in doc['townships'] if x.get('slug')}
 if len(towns)<100:raise ValueError('catálogo territorial incompleto')
 begin=dt.datetime.combine(dt.date.fromisoformat(window[0]),dt.time(),TZ);end=dt.datetime.combine(dt.date.fromisoformat(window[1])+dt.timedelta(days=1),dt.time(),TZ)
 a=int(begin.timestamp()*1000);b=int(end.timestamp()*1000);deadline=time.monotonic()+34*60
 def pages(monthly):
  rows={};expected=None;page=0;previous=[];errors=[]
  for _ in range(max_pages):
   if time.monotonic()>deadline-120:errors.append('límite temporal');break
   try:
    form={'type_of_request':'events','item_number_value':page,'date_init':a,'date_end':b,'isFirstCalled':str(page==0).lower()}
    if monthly:form.update(isMonthlyEventsCall='true',date_init_month=a,date_end_month=b)
    d=json.loads(net.get(TOUR,form));items=d['events'];ids=[str(x.get('id') or x.get('slug')) for x in items]
    if int(d['item_number_value'])!=page:raise ValueError('página incorrecta')
    advertised=int(d['summary_count'])
    if expected is None:expected=advertised
    if advertised!=expected:raise ValueError('total cambió durante paginación')
    if not ids:break
    if len(set(ids))!=len(ids):raise ValueError('IDs repetidos dentro de página')
    common=set(ids)&set(previous)
    if previous and monthly and len(previous)>9 and (not common or common!=set(ids[:len(common)]) or common!=set(previous[-len(common):])):raise ValueError('solapamiento calendario no verificable')
    if not (set(ids)-rows.keys()):raise ValueError('paginación repetida')
    rows.update(zip(ids,items));print('valenciana turisme página',page+1,'registros',len(rows),'de',expected,flush=True)
    if len(rows)>=expected:break
    previous=ids;page+=max(1,(len(ids)-5)//9) if monthly and len(ids)>9 else 1
   except Exception as exc:errors.append(str(exc)[:180]);break
  if expected is None or len(rows)!=expected:errors.append('paginación incompleta')
  return rows,expected,errors
 raw,expected,errors=pages(True)
 if errors and time.monotonic()<deadline-120:
  alternative,n,err=pages(False)
  if not err or len(alternative)>len(raw):raw,expected,errors=alternative,n,err
 found=[];review=[];priority=[];recurrent=[]
 for ident,x in raw.items():
  e,kind=tourist_candidate(x,towns,window)
  if kind=='actividad' and e:found.append(e);continue
  audit=dict(id=ident,motivo=kind,titulo=clean(x.get('name')),municipio=clean(x.get('municipio')),provincia=clean(x.get('provincia')),inicio=tourist_date(x.get('start_date')),fin=tourist_date(x.get('end_date')),url=e['url'] if e else '',resultado='pendiente',sesiones=0)
  review.append(audit)
  if kind in ('programa','recurrente','fecha_anomala') and e:
   (recurrent if kind=='recurrente' else priority).append((e,kind,audit))
  else:audit['resultado']='no publicado: '+kind
 # Primero fechas anómalas y programas; rotación semanal para los recurrentes
 # que no quepan. La ficha marco se publica aunque no se pueda desglosar.
 priority.sort(key=lambda t:(t[1]!='fecha_anomala',t[0]['end'],t[0]['key']))
 recurrent.sort(key=lambda t:('mercado' not in norm(t[0]['title']),t[0]['key']))
 if len(recurrent)>1:
  shift=(dt.date.fromisoformat(window[0]).toordinal()//7)%len(recurrent);recurrent=recurrent[shift:]+recurrent[:shift]
 tried=0;detail_errors=0;deferred=0;session_count=0
 for e,kind,audit in priority+recurrent:
  parent=e if kind!='fecha_anomala' else None;children=[]
  if tried<max_details and time.monotonic()<deadline-60:
   tried+=1
   try:parent,children,audit['resultado']=tourist_detail(e,kind,net.get(e['url']),window)
   except Exception as exc:detail_errors+=1;audit['resultado']='detalle pendiente: '+str(exc)[:100]
  else:deferred+=1;audit['resultado']='detalle pendiente: límite de tiempo'
  if parent:found.append(parent);audit['publicado']=True
  else:audit['publicado']=False
  audit['sesiones']=len(children);session_count+=len(children);found.extend(children)
 from collections import Counter
 return list({e['key']:e for e in found}.values()),dict(raw=len(raw),advertised=expected,partial=bool(errors or detail_errors or deferred),error='; '.join(errors),detail_errors=detail_errors,details_checked=tried,details_pending=deferred,sessions=session_count,review_counts=dict(Counter(r['motivo'] for r in review)),review=review)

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
CREATE TABLE IF NOT EXISTS valenciana_fuentes (fuente TEXT PRIMARY KEY, datos TEXT NOT NULL, actualizacion TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS valenciana_revision (clave TEXT PRIMARY KEY, datos TEXT NOT NULL, actualizacion TEXT NOT NULL);"""
def q(x):return "'"+str(x).replace("'","''")+"'"
def sql(report):
 stamp=report['generated'];out=[SCHEMA]
 for e in report['events']:
  vals=[e['key'],e['province'],e['city'],e['start'],e['end'],int(e['cancelled']),json.dumps(e,ensure_ascii=False),stamp,stamp]
  out.append('INSERT INTO valenciana_captacion VALUES ('+','.join(q(x) for x in vals)+""") ON CONFLICT(clave) DO UPDATE SET provincia=excluded.provincia,ciudad=excluded.ciudad,inicio=excluded.inicio,fin=excluded.fin,cancelada=excluded.cancelada,datos=CASE WHEN json_extract(excluded.datos,'$.schedule_type')='recurrente' AND json_type(excluded.datos,'$.weekdays') IS NULL AND json_type(valenciana_captacion.datos,'$.weekdays') IS NOT NULL THEN json_set(excluded.datos,'$.weekdays',json_extract(valenciana_captacion.datos,'$.weekdays'),'$.time',json_extract(valenciana_captacion.datos,'$.time')) ELSE excluded.datos END,ultima_vista=excluded.ultima_vista;""")
 for r in report.get('review',[]):
  out.append('INSERT INTO valenciana_revision VALUES ('+','.join(q(x) for x in ('turisme|'+r['id'],json.dumps(r,ensure_ascii=False),stamp))+') ON CONFLICT(clave) DO UPDATE SET datos=excluded.datos,actualizacion=excluded.actualizacion;')
 for r in report['sources']:
  out.append('INSERT INTO valenciana_fuentes VALUES ('+','.join(q(x) for x in (r['id'],json.dumps(r,ensure_ascii=False),stamp))+') ON CONFLICT(fuente) DO UPDATE SET datos=excluded.datos,actualizacion=excluded.actualizacion;')
 return '\n'.join(out)+'\n'
def collect(window,net=None):
 net=net or Network();events=[];reports=[];review=[]
 def attempt(key,fn):
  try:
   rows,extra=fn()
   review.extend(extra.pop('review',[]))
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
 return dict(generated=dt.datetime.now(dt.timezone.utc).isoformat(),window=list(window),total=len(rows),sources=sorted(reports,key=lambda r:r['id']),review=review,events=sorted(rows.values(),key=lambda x:(x['start'],x['province'],x['key'])))
def append_capture(output,window):
 report=collect(window)
 output=Path(output);sqlpath=output.with_name('importar-d1.sql')
 regional_sql=sql(report)
 # Verify on local SQLite before appending to the existing Sevilla import.
 import sqlite3
 with sqlite3.connect(output.with_suffix('.sqlite')) as db:db.executescript(regional_sql)
 with sqlpath.open('a',encoding='utf-8') as f:f.write('\n'+regional_sql)
 return report
