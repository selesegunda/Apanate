#!/usr/bin/env python3
"""Lectura de programas oficiales y consolidación persistente; no publica."""
import argparse, datetime as dt, json, re, sqlite3, hashlib, subprocess, tempfile
from pathlib import Path
from lxml import html
from captar import clean, txt, dates, normalize, event, fetch, dedup, write_json, day, MONTHS, HERE, price

SOURCES = {
 'cajasol-pdf': ('Fundación Cajasol','https://fundacioncajasol.com/wp-content/uploads/Gozos-26-Sevilla-Programacion-Digital.pdf','cajasol.pdf'),
 'junta-navidad': ('Museos y bibliotecas de la Junta','https://www.juntadeandalucia.es/organismos/culturapatrimoniohistoricoydeporte/areas/cultura/museos-arte/programacion-actividades/paginas/programacion-navidad-2026.html','junta-navidad.html'),
 'distrito-los-remedios': ('Distrito Los Remedios','https://www.sevilla.org/distritos/los-remedios/eventos/navidad-distrito-los-remedios-2026','remedios.html'),
 'museos-dic': ('Museos y bibliotecas de la Junta','https://www.juntadeandalucia.es/sites/default/files/inline-files/2026/11/Programaci%C3%B3n_Diciembre_2026_Museos_y_Conjuntos_def.pdf','museos-dic.pdf'),
 'turismo': ('Mercadillos navideños','https://visitasevilla.es/wp-content/uploads/2026/12/ES_NAVIDAD.pdf','../navidad'),
 'alamillo-gallery': ('Agenda Junta · Parque del Alamillo','https://www.juntadeandalucia.es/avra/opencms/parque-alamillo/contenido/noticias/2026/20261214_ALAMILLO_LOCAL_GALLERY.html','20261214_ALAMILLO_LOCAL_GALLERY.html'),
 'alamillo-reales': ('Agenda Junta · Parque del Alamillo','https://www.juntadeandalucia.es/avra/opencms/parque-alamillo/contenido/noticias/2026/20261214_ALAMILLO_RECAUDADORES_REALES.html','20261214_ALAMILLO_RECAUDADORES_REALES.html'),
 'alamillo-aves': ('Agenda Junta · Parque del Alamillo','https://www.juntadeandalucia.es/avra/opencms/parque-alamillo/contenido/noticias/2026/20251214_ALAMILLO_TALLER_OBSERVA_AVES.html','20251214_ALAMILLO_TALLER_OBSERVA_AVES.html'),
 'recoveco': ('Mercadillos navideños','https://visitasevilla.es/evento/recoveco-market-ruta-artesanas-locales/','recoveco.html'),
 'casa-tres': ('Diputación y Casa de la Provincia','https://casadelaprovincia.es/actividades/detalle/index.html?idactividad=8327','casa-tres.html'),
 'casa-imprenta': ('Diputación y Casa de la Provincia','https://casadelaprovincia.es/actividades/detalle/index.html?idactividad=5095','casa-imprenta.html'),
}
def src(k):
 return dict(id=k,name=SOURCES[k][0],city='Sevilla',reuse='review')
def make(k,title,start,end=None,place='',evidence='',hour='',forced=None):
 return event(src(k),title,start,end,SOURCES[k][1],place,evidence,hour=hour,forced=forced)
def text_pdf(data):
 with tempfile.TemporaryDirectory() as d:
  p=Path(d)/'input.pdf';p.write_bytes(data)
  return subprocess.check_output(['pdftotext','-layout',str(p),'-'],timeout=45).decode()
def season_date(d,month,y):
 m=MONTHS.index(month)+1
 return day(y+(m==1),m,d)
def cajasol(data,y):
 t=text_pdf(data);current=None;title=[]
 for line in t.splitlines():
  s=line.strip()
  h=re.fullmatch(r'(\d{1,2}) (DIC|ENE)',s)
  if h:
   current=day(y+(h[2]=='ENE'),12 if h[2]=='DIC' else 1,h[1]);title=[];continue
  if s.startswith('Programación sujeta'):break
  if not s or not current or s.startswith('Entradas en'):continue
  if re.search(r'\b\d{1,2}\.\d{2}\s*(?:y\s*\d{1,2}\.\d{2}\s*)?h\b',s):
   if title:
    place='Teatro de la Maestranza' if s.startswith('Teatro de la Maestranza') else 'Fundación Cajasol'
    yield make('cajasol-pdf',clean(' '.join(title)),current,place=place,evidence=s,hour=s.split(' / ')[0] if place=='Fundación Cajasol' else s.split(' / ')[-1])
   title=[];continue
  if line.startswith(' ') and s not in ('DICIEMBRE','ENERO'):title.append(s)
 for page in t.split('\f'):
  if 'PAJE REAL' not in page or 'BELÉN' not in page:continue
  cols=['\n'.join(re.split(r' {10,}',line,maxsplit=1)[i] if len(re.split(r' {10,}',line,maxsplit=1))>i else '' for line in page.splitlines()) for i in range(2)]
  # Published PDF uses two columns. Group each heading with its actual dates.
  for column in cols:
   for m in re.finditer(r'(?m)^\s*(BELÉN|PAJE REAL|MÁS ALLÁ DE LA ILUSIÓN\.[\s\n]*HOUDINI, UN MUSICAL[\s\n]*MÁGICO|“LOS PORTALES REALES”)\s*\n(.*?)(?=\n\s*(?:BELÉN|PAJE REAL|MÁS ALLÁ|“LOS PORTALES)|\Z)',column,re.S):
    block=m[2]; ds=re.search(r'(\d+)\s+(?:de )?diciembre\s*[—–-]\s*(\d+)\s+(?:de )?enero',block)
    if not ds:continue
    title=clean(m[1]);title='Belén de Cajasol' if title=='BELÉN' else title
    forced='condicional' if 'Invitación' in block else None
    yield make('cajasol-pdf',title,day(y,12,ds[1]),day(y+1,1,ds[2]),'Fundación Cajasol',block,forced=forced)
def junta(data,y):
 n=html.fromstring(data)
 venues={'Biblioteca Provincial de Sevilla','Museo de Artes y Costumbres Populares de Sevilla','Museo de Bellas Artes de Sevilla','Real Orquesta Sinfónica de Sevilla'}
 for h in n.xpath('//h3'):
  if txt(h) not in venues or h.getnext() is None:continue
  for li in h.getnext().xpath('.//li'):
   f={}
   for s in li.itertext():
    s=clean(s)
    if ':' in s:
     k,v=s.split(':',1);f[normalize(k)]=v.strip()
   title=f.get('titulo actividad'); place=f.get('lugar')
   if not title or not place:continue
   def ds(v):return dates(re.sub(r'(\d{1,2}/\d{1,2}/)(\d{2})(?!\d)',r'\g<1>20\2',v))
   a=ds(f.get('fecha inicio',f.get('fecha','')));b=ds(f.get('fecha fin',''))
   if not a:continue
   cost=f.get('precio/entrada','');reserve=normalize(f.get('reserva/inscripcion',''))
   forced='condicional' if price(cost)=='gratis' and (reserve=='si' or reserve.startswith('es necesaria')) else price(cost)
   if re.search(r'\d+\s*(?:a\s*\d+\s*)?euros',cost):forced='pago'
   yield make('junta-navidad',title,a[0],b[0] if b else a[0],place,cost,hour=f.get('horario',''),forced=forced)
def museums_pdf(data,y,month=12):
 import calendar
 month_name=MONTHS[month-1];last=calendar.monthrange(y,month)[1]
 t=text_pdf(data)
 for venue in ('MUSEO DE ARTES Y COSTUMBRES POPULARES DE SEVILLA','MUSEO DE BELLAS ARTES DE SEVILLA'):
  sections=list(re.finditer(r'^'+venue+r'\s*$',t,re.M))
  if not sections:continue
  block=t[sections[-1].end():]
  stop=re.search(r'^MUSEO DE [A-ZÁÉÍÓÚ ]+\s*$',block,re.M)
  if stop:block=block[:stop.start()]
  for m in re.finditer(r'(?m)^\s*•\s+([^\n]+)\n(.*?)(?=^\s*•\s+|\Z)',block,re.S|re.M):
   title=clean(m[1]);body=m[2];fd=re.search(r'Fecha y hora:\s*(.*?)\s*Público:',body,re.S)
   if fd:
    info=clean(fd[1]);ds=dates(info)
    if ds:a,b=ds[0],ds[-1]
    elif month_name in normalize(info):
     before=normalize(info).split(month_name)[0]
     nums=[int(x) for x in re.findall(r'\b\d{1,2}\b',before) if 1<=int(x)<=31]
     for d in nums:
      e=make('museos-dic',title,day(y,month,d),place=venue.title(),evidence=re.sub(r'No es necesaria reserva previa','',body,flags=re.I),hour=info)
      if e:yield e
     continue
    else:
     a,b=day(y,month,1),day(y,month,last)
   else:a,b=day(y,month,1),day(y,month,last);info=''
   e=make('museos-dic',title,a,b,venue.title(),re.sub(r'No es necesaria reserva previa','',body,flags=re.I),hour=info)
   if e and (not fd or not ds):
    e['availability']='revisar';e['date_precision']='mes_programado_no_fecha_exacta'
   if e:yield e
def casa(key,data):
 n=html.fromstring(data);h=n.xpath('//h3[contains(.,"Exposición")]')
 if not h:return
 body=txt(n);m=re.search(r'Fecha de inicio\s*(\d{2}/\d{2}/\d{4})\s*Fecha de fin\s*(\d{2}/\d{2}/\d{4})',body)
 if m:yield make(key,txt(h[0]),dates(m[1])[0],dates(m[2])[0],'Casa de la Provincia')
def markets(data,y):
 pages=text_pdf(data).split('\f');inside=False
 for p in pages:
  if p.startswith('Mercadillos navideños'):inside=True;continue
  if not inside:continue
  if p.startswith('Restaurantes'):break
  lines=[clean(l) for l in p.splitlines() if clean(l)];i=next((i for i,l in enumerate(lines) if re.search(r'\b\d{1,2}\s+(?:de\s+)?(?:noviembre|diciembre|enero)',l,re.I)),None)
  if i is None or i==0:continue
  title=' '.join(lines[:i]);date_line=lines[i];place=lines[i+1] if i+1<len(lines) else ''
  if title.startswith('Mercado Navideño de Nervión'):title='Mercado Navideño de Nervión';place='Avenida Luis de Morales'
  elif title.startswith('Mercado de Navidad Alameda'):place='Alameda de Hércules'
  dd=re.findall(r'(\d{1,2})\s+(?:de\s+)?(noviembre|diciembre|enero)',date_line.split("(")[0],re.I)
  if not dd:continue
  a=season_date(int(dd[0][0]),dd[0][1].lower(),y);b=season_date(int(dd[-1][0]),dd[-1][1].lower(),y)
  if 'Días' in date_line:
   dm=re.search(r'Días (\d+) y (\d+) de (\w+)',date_line)
   if dm:
    for d in (dm[1],dm[2]):yield make('turismo',title,season_date(d,dm[3],y),place=place)
   continue
  yield make('turismo',title,a,b,place)
def alamillo(key,data):
 n=html.fromstring(data)
 pub=n.xpath('//*[contains(@class,"md-whiteframe-detail__extra")]')
 if not pub:return
 ds=dates(txt(pub[0]))
 if not ds:return
 published=dt.date.fromisoformat(ds[0])
 # A relative weekday is resolved against the explicitly dated article.
 patterns={'alamillo-gallery':('Local Gallery','Quiosco El Naranjal'),'alamillo-reales':('Recaudadores Reales','Salón de Actos'),'alamillo-aves':('Taller de observación de aves','Observatorio de aves')}
 title,place=patterns[key]
 for e in n.xpath('//*[not(self::script or self::style)][contains(text(),"próximo")]'):
  body=txt(e);m=re.search(r'próximo (lunes|martes|miércoles|jueves|viernes|sábado|domingo) día (\d{1,2})',body,re.I)
  if not m or len(body)>1500:continue
  weekday=['lunes','martes','miércoles','jueves','viernes','sábado','domingo'].index(m[1].lower())
  candidate=published+dt.timedelta(days=(weekday-published.weekday())%7 or 7)
  if candidate.day!=int(m[2]):continue
  hours=', '.join(dict.fromkeys(re.findall(r'\b\d{1,2}:\d{2}\b',body)))
  yield make(key,title,candidate.isoformat(),place='Parque del Alamillo, '+place,evidence=body,hour=hours)
  break
def recoveco(data):
 n=html.fromstring(data)
 for h in n.xpath('//h3[contains(.,"Fechas:")]'):
  lines=[clean(t) for t in h.itertext() if clean(t)]
  date=next((x for x in lines if 'Fechas:' in x),'')
  m=re.search(r'Fechas:\s*([\d, y]+) de (\w+) de (20\d{2})',date)
  if not m or m[2] not in MONTHS:continue
  days=sorted({int(x) for x in re.findall(r'\d+',m[1])});group=[]
  for d in days+[100]:
   if group and d!=group[-1]+1:
    yield make('recoveco',txt(n.xpath('//h1')[0]),day(m[3],MONTHS.index(m[2])+1,group[0]),day(m[3],MONTHS.index(m[2])+1,group[-1]),place=lines[1],hour=next((x.split('Horario:')[1].strip() for x in lines if 'Horario:' in x),''))
    group=[]
   group.append(d)
def district(data,y,image_data):
 from PIL import Image,ImageOps,ImageEnhance
 from io import BytesIO
 im=Image.open(BytesIO(image_data))
 if im.width/im.height < .65 or im.width/im.height > .85:raise ValueError('cartel de formato distinto: revisar OCR')
 for bounds in [(10,180,212,645),(359,180,570,645)]:
  b=tuple(round(x*(im.width/576 if i%2==0 else im.height/768)) for i,x in enumerate(bounds))
  crop=ImageOps.grayscale(im.crop(b)).resize(((b[2]-b[0])*4,(b[3]-b[1])*4))
  crop=ImageEnhance.Contrast(crop).enhance(2)
  with tempfile.TemporaryDirectory() as d:
   f=Path(d)/'ocr.png';crop.save(f)
   lang='spa' if 'spa' in subprocess.check_output(['tesseract','--list-langs']).decode().splitlines() else 'eng'
   t=subprocess.check_output(['tesseract',str(f),'stdout','-l',lang,'--psm','6'],stderr=subprocess.DEVNULL).decode()
  lines=[clean(s).strip('‘’') for s in t.splitlines() if clean(s)]
  title=[];i=0
  while i<len(lines):
   line=lines[i];i+=1
   m=re.match(r'(?:DEL )?(\d{1,2})[.,](\d{2})\s+(?:A\s*LAS|ALAS|AL\s+(\d{1,2})[.,](\d{2}))\s*(.*)',line,re.I)
   if not m:title.append(line);continue
   if not title or i>=len(lines):title=[];continue
   place=lines[i];i+=1
   start=day(y,int(m[2]),m[1]);end=day(y+(int(m[4])==1),m[4],m[3]) if m[3] else start
   hour=m[5] if not m[3] and re.match(r'^\d{1,2}:\d{2}',m[5]) else ''
   if '11300H' in m[5] and 'Taller de Adornos' in ' '.join(title):hour='11:00 H'
   label=' '.join(title).replace('Decoraci6n','Decoración').replace('Navidenia','Navideña').replace('Navidenas','Navideñas').replace('Navidenos','Navideños')
   e=make('distrito-los-remedios',label,start,end,place,hour=hour)
   if e:e['availability']='revisar';e['extraction']='ocr';yield e
   title=[]
def aliases(e):
 t=normalize(e['title'])
 p=normalize(e['place'])
 if e.get('source_id','').startswith('alamillo') and '/parque-alamillo/contenido/noticias/' in e.get('url',''):
  return ('alamillo anuncio',e['url'],e['start'],normalize(e.get('time','')))
 if t=='belen de cajasol':return ('belen cajasol',e['start'])
 if 'belen viviente' in t and 'sagrados corazones' in t:return ('belen colegio padres blancos',e['start'])
 if 'zambomba' in t and ('capuchinos' in p):return ('zambomba capuchinos',e['start'])
 if 'zambomba' in t and ('cigarreras' in t or 'colegio san jose ss.cc.' in p):return ('zambomba cigarreras colegio',e['start'])
 return None
def capture_key(e):
 return hashlib.sha256('|'.join(normalize(e.get(k,'')) for k in ('title','start','city','place','time')).encode()).hexdigest()
def invalid_capture(e):
 if e.get('source_reuse')=='excluded' or e.get('exclusion'):return True
 if e.get('source_id')=='lagoh':
  try:return (dt.date.fromisoformat(e['end'])-dt.date.fromisoformat(e['start'])).days>366
  except (ValueError,TypeError,KeyError):return True
 return False
def merge(rows):
 from captar import compatible
 out=[]
 for e in rows:
  if not e or invalid_capture(e):continue
  alias=aliases(e)
  old=next((x for x in out if (alias and aliases(x)==alias) or compatible(x,e)),None)
  refs=e.get('references',[])+[{'source':e['source'],'url':e['url']}]
  if old:
   old['references']=[dict(t) for t in {tuple(sorted(v.items())) for v in old['references']+refs}]
   if old['status']=='pendiente' and e['status']!='pendiente' and e.get('extraction')!='ocr':old['status']=e['status'];old['freeType']=e['freeType']
   elif e['status']!='pendiente' and old['status']!=e['status']:old['status']='pendiente';old['freeType']='pendiente'
  else:out.append(dict(e,references=refs if e.get('references') is None else list(e['references'])))
 return out
def persist(events,db,sqlpath,excluded=()):
 schema=(HERE/'d1-sevilla.sql').read_text();db.parent.mkdir(exist_ok=True,parents=True)
 con=sqlite3.connect(db);con.executescript(schema)
 stamp=dt.datetime.now(dt.timezone.utc).isoformat()
 queries=[]
 for e in events:
  key=capture_key(e)
  vals=(key,e['title'],e['start'],e['end'],e['city'],e['status'],e['source_reuse'],json.dumps(e,ensure_ascii=False),e.get('first_seen',stamp),e.get('last_seen',stamp))
  stmt='INSERT INTO sevilla_captacion (clave,titulo,inicio,fin,ciudad,estado,reutilizacion,datos,primera_vista,ultima_vista) VALUES (?,?,?,?,?,?,?,?,?,?) ON CONFLICT(clave) DO UPDATE SET fin=excluded.fin,estado=excluded.estado,reutilizacion=excluded.reutilizacion,datos=excluded.datos,ultima_vista=MAX(sevilla_captacion.ultima_vista,excluded.ultima_vista)'
  con.execute(stmt,vals)
  it=iter(vals);queries.append(re.sub(r'\?',lambda _: "'"+next(it).replace("'","''")+"'",stmt)+';')
 # Preserve original rows for audit; never delete from production.
 for key in sorted(set(excluded)):
  stmt="UPDATE sevilla_captacion SET reutilizacion='excluded', datos=json_set(datos,'$.source_reuse','excluded','$.availability','revisar','$.exclusion','duplicado o ficha sin fechas de actividad') WHERE clave=?"
  con.execute(stmt,(key,));queries.append(stmt.replace('?',"'"+key+"'")+';')
 con.commit();n=con.execute("select count(*) from sevilla_captacion where reutilizacion<>'excluded'").fetchone()[0];con.close()
 sqlpath.write_text(schema+'\n'+'\n'.join(queries)+'\n');return n
def main():
 p=argparse.ArgumentParser();p.add_argument('--from',dest='start',required=True);p.add_argument('--to',dest='end',required=True);p.add_argument('--cache',type=Path);p.add_argument('--prior',type=Path,nargs='*',default=[]);p.add_argument('--output',type=Path,default=HERE/'salida'/'consolidada.json');p.add_argument('--additional',type=Path,nargs='*',default=[]);p.add_argument('--reviewed',type=Path);a=p.parse_args()
 year=int(a.start[:4]);raw=[];reports=[]
 for key,(name,url,file) in SOURCES.items():
  if year!=2026:
   reports.append(dict(id=key,source=name,error='Edición 2026: actualizar URL',count=0));continue
  try:
   data=(a.cache/file).read_bytes() if a.cache else fetch(url)
   if key=='cajasol-pdf':rows=list(cajasol(data,year))
   elif key=='junta-navidad':rows=list(junta(data,year))
   elif key=='museos-dic':rows=list(museums_pdf(data,year))
   elif key=='turismo':rows=list(markets(data,year))
   elif key=='recoveco':rows=list(recoveco(data))
   elif key.startswith('alamillo-'):rows=list(alamillo(key,data))
   elif key=='distrito-los-remedios':
    pic=html.fromstring(data).xpath('//img[contains(@src,"navidad-distrito")]/@src')[0]
    rows=list(district(data,year,(a.cache/'remedios.jpg').read_bytes() if a.cache else fetch(pic)))
   else:rows=list(casa(key,data))
   rows=[e for e in rows if e and e['start']<=a.end and e['end']>=a.start];raw+=rows
   reports.append(dict(id=key,source=name,count=len(rows),events=rows))
  except Exception as e:reports.append(dict(id=key,source=name,count=0,error=str(e)[:250]))
 prior=[]
 for f in a.prior:
  prior.extend(e for e in json.loads(f.read_text())['events'] if e['start']<=a.end and e['end']>=a.start)
 base=merge(prior)
 for f in a.additional:
  d=json.loads(f.read_text());rows=[e for e in d['events'] if e['start']<=a.end and e['end']>=a.start and not normalize(e['title']).startswith('teatro alameda: programacion')]
  raw+=rows;reports.append(dict(id='icas',source='ICAS',count=len(rows),events=rows))
 manual=[]
 if a.reviewed:
  manual=[e for e in json.loads(a.reviewed.read_text()) if e['start']<=a.end and e['end']>=a.start]
 combined=merge(base+raw+manual)
 out=dict(window=[a.start,a.end],mode='obtained_http_samples' if a.cache else 'live',previous=len(base),new_raw=len(raw),reviewed_manual=len(manual),total=len(combined),net_new=len(combined)-len(base),duplicates=len(prior)+len(raw)+len(manual)-len(combined),sources=reports,events=combined)
 out['stored']=persist(combined,a.output.with_suffix('.sqlite'),a.output.with_name('importar-d1.sql'))
 write_json(a.output,out)
 print(json.dumps({k:v for k,v in out.items() if k not in ('events','sources')},ensure_ascii=False));print([(r['source'],r['count'],r.get('error')) for r in reports])
if __name__=='__main__':main()
