/** ¡Apáñate! · Agregador de planes gratuitos. Cloudflare Pages Function.
 * No infiere gratuidad de un recinto o del silencio del organizador.
 * Las tarjetas permanecen en nuestra web; solo el detalle incluye enlace al evento original.
 * Fuentes provinciales, autonómicas y municipales; las asociaciones de feriantes se incorporarán
 * únicamente cuando proporcionen fechas individualizadas y reutilizables, no páginas genéricas.
 */
const SOURCE={
  madrid:[
    // Agenda autonómica: abarca municipios fuera de Madrid capital. La fuente
    // es una página de eventos oficial, no un API de datos abiertos; el lector
    // valida título, fecha, enlace individual y gratuidad antes de publicar.
    {name:'Comunidad de Madrid · Actividades',parser:'comunidad-madrid',htmlPages:3,url:'https://www.comunidad.madrid/actividades'},
    {name:'Madrid · Agenda municipal',parser:'madrid',urls:[
      // Distribuciones oficiales del mismo conjunto de datos. CSV primero:
      // la distribución JSON puede incluir caracteres de control mal escapados.
      'https://datos.madrid.es/dataset/300107-0-agenda-actividades-eventos/resource/300107-2-agenda-actividades-eventos-csv/download/300107-0-agenda-actividades-eventos.csv',
      'https://datos.madrid.es/dataset/300107-0-agenda-actividades-eventos/resource/300107-5-agenda-actividades-eventos-json/download/300107-0-agenda-actividades-eventos.json'
    ]},
    {name:'Madrid · Bibliotecas gratuitas',parser:'madrid-library',freeByDataset:true,urls:[
      'https://datos.madrid.es/dataset/206717-0-agenda-eventos-bibliotecas/resource/206717-1-agenda-eventos-bibliotecas-json/download/206717-0-agenda-eventos-bibliotecas.json',
      'https://datos.madrid.es/id/id/dataset/206717-0-agenda-eventos-bibliotecas/resource/206717-1-agenda-eventos-bibliotecas-json/download/206717-1-agenda-eventos-bibliotecas-json.json'
    ]}
  ],
  // Barcelona capital: datos AUTORIZADOS y vigentes de Generalitat (Socrata),
  // más Agenda 500 municipal (HTML). Se elimina Open Data BCN agenda-diaria:
  // su cobertura termina en 2025 y su DataStore devolvía 404.
  barcelona:[
    // Una sola descarga paginada. JSON es el formato principal y CSV es el respaldo,
    // nunca dos copias simultáneas del mismo conjunto de datos.
    {name:'Barcelona · Generalitat cultural (JSON/CSV)',parser:'catalonia-json',dataset:'rhpv-yr4f'},
    {name:'Diputació de Barcelona · Agenda turística',parser:'diba-tourism',url:'https://do.diba.cat/api/dataset/actesturisme_ca/format/json/pag-ini/1/pag-fi/150'},
    {name:'Barcelona · Agenda 500 (acceso gratuito)',parser:'barcelona-html',
     url:'https://agenda500.barcelona.cat/es/llistat?ajax=search&canal=agenda500&cerca=*:*&d=mes&nr=60&pg=search&sort=popularity%2Cdesc&ticket=3&wtarget=agenda500&xout=1'}
  ],
  // Primera fase de municipios de la provincia de Barcelona. Cada fuente conserva
  // su municipio declarado: nunca se asignan localizaciones por defecto a terceros.
  barcelonaMunicipios:[
    // La fuente municipal oficial es prioritaria. Solo se mostrarán registros
    // si su CSV contiene fecha, título, enlace HTTPS y gratuidad contrastable.
    // La fuente provincial queda como alternativa, sin atribuirle otras ciudades.
    {name:'L’Hospitalet · Agenda municipal / Diputació',parser:'municipal-barcelona',municipio:'L’Hospitalet de Llobregat',dibaCode:'08101',municipalCsvUrl:'https://dadesobertes.seu-e.cat/dataset/a01d7e53-c4c8-40a1-83f2-4cff9ea8acf2/resource/fd1d251a-fa70-4522-b805-a964f063c6c8/download/agenda_actes.csv'},
    {name:'Badalona · Diputació de Barcelona',parser:'municipal-barcelona',municipio:'Badalona',dibaCode:'08015'},
    {name:'Santa Coloma · Agenda municipal',parser:'municipal-barcelona',municipio:'Santa Coloma de Gramenet',csv:true,url:'https://dadesobertes.seu-e.cat/csv/santacolomadegramenet/ADOvstActivitatsAgenda.csv'}
  ],
  cyl:[{name:'Castilla y León · Agenda cultural (D1)',parser:'cyl-d1'}],
  // Fuente común documentada: eventos organizados o participados por la Junta.
  // No equivale a toda la Agenda Cultural andaluza. No se reutiliza esta última sin licencia verificada.
  andalucia:[
    {name:'Junta de Andalucía · Eventos institucionales (datos abiertos)',parser:'andalucia-open-data'},
    {name:'Ayuntamiento de Sevilla · ICAS (agenda cultural)',parser:'sevilla-icas',url:'https://icas.sevilla.org/agenda'},
    {name:'Diputación de Sevilla · Agenda provincial',parser:'sevilla-diputacion',url:'https://www.dipusevilla.es/agenda-de-la-provincia/'}
  ],
  canarias:[{name:'Canarias · Agenda cultural',url:'https://datos.canarias.es/catalogos/general/dataset/11dc9d88-b456-4ae2-bcf9-07ad624fd025/resource/d179079c-a2ed-40dc-a748-7b64d093c342/download/agendaproxima.csv',parser:'canarias',csv:true}],
  // API cultural de Euskadi publicada oficialmente, validación de gratuidad estricta.
  euskadi:[{name:'Euskadi · Agenda cultural',url:'https://opendata.euskadi.eus/contenidos/ds_eventos/agenda_cultura_euskadi/es_kultura/adjuntos/kulturklik.geojson',parser:'euskadi'}],
  zaragoza:[{name:'Zaragoza · Agenda municipal',url:'https://www.zaragoza.es/sede/servicio/cultura/evento/portal.json?rows=300',parser:'zaragoza'}],
  malaga:[{name:'Málaga · Agenda municipal',url:'https://datosabiertos.malaga.eu/recursos/cultura/agenda/2026.csv',parser:'malaga',csv:true}],
  gijon:[{name:'Gijón · Agenda municipal',url:'https://opendata.gijon.es/descargar.php?id=728&tipo=JSON',parser:'gijon'}]
};
const REGIONS={cyl:'Ávila|Burgos|León|Palencia|Salamanca|Segovia|Soria|Valladolid|Zamora',andalucia:'Almería|Cádiz|Córdoba|Granada|Huelva|Jaén|Málaga|Sevilla',canarias:'Las Palmas|Santa Cruz de Tenerife',euskadi:'Álava|Bizkaia|Gipuzkoa'};
const norm=x=>String(x??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/<[^>]*>/g,' ').trim().toLowerCase();
const tidy=x=>{
 if(x===null||x===undefined)return '';
 if(Array.isArray(x))return tidy(x.map(tidy).filter(Boolean).join(', '));
 if(typeof x==='object'){
  for(const key of ['value','nombre','name','title','description','streetAddress','direccion','address','lugar','locality','addressLocality','city']){
   if(x[key]!==undefined&&x[key]!==x){const v=tidy(x[key]);if(v)return v;}
  }
  return '';
 }
 return String(x).replace(/<[^>]*>/g,' ').replace(/&nbsp;/ig,' ').replace(/&amp;/ig,'&').replace(/\s+/g,' ').trim().slice(0,750);
};
const get=(o,fields)=>{if(!o||typeof o!=='object')return '';for(const f of fields){let v=o[f];if(v!==undefined&&v!==null&&v!=='')return v;}return ''};
function secureLink(u){if(!u)return '';try{let s=String(u).trim();if(s.startsWith('http://') && /^http:\/\/(www\.madrid\.es|www\.zaragoza\.es|www\.gijon\.es|www\.cultura\.jcyl\.es)/.test(s))s='https://'+s.slice(7);let v=new URL(s);return v.protocol==='https:'?v.href:''}catch{return ''}}
function isoDate(x){if(!x)return '';if(typeof x==='object')return isoDate(get(x,['start','value','date','fecha']));let s=String(x),m=s.match(/(20\d\d)-(\d\d)-(\d\d)/);if(m)return m[0];m=s.match(/^(\d\d)[\/\-](\d\d)[\/\-](20\d\d)/);return m?`${m[3]}-${m[2]}-${m[1]}`:''}
// Clasificación conservadora: una ausencia de precio nunca se interpreta como gratuidad.
function priceSignal(value,asFlag=false){
 if(asFlag){
  if(value===true||value===1||/^(1|si|sí|true|gratis|gratuit|gratuita|gratuito)$/i.test(String(value??'').trim()))return 'free';
  if(value===false||value===0||/^(0|no|false)$/i.test(String(value??'').trim()))return 'paid';
  return 'unknown';
 }
 if(value===true)return 'free';if(value===false)return 'unknown';
 if(typeof value==='number')return value===0?'free':value>0?'paid':'unknown';
 const str=norm(value);if(!str)return 'unknown';
 if(/^(si|sí|true|gratis|gratuit|gratuito|gratuita|free|entrada libre|acceso libre|sin coste|0|0[.,]00\s*(?:€|euros)?)$/.test(str))return 'free';
 if(/^(no|false|de pagament|de pago|pago|entrada de pago)$/.test(str))return 'paid';
 const amount=str.match(/^(\d+(?:[.,]\d{1,2})?)\s*(?:€|euros?)$/);
 if(amount)return Number(amount[1].replace(',','.'))===0?'free':'paid';
 return 'unknown';
}
function classify(cost,description,title,asFlag=false){
 const full=norm(`${title} ${description}`), costStatus=priceSignal(cost,asFlag);
 const conditional=/(?:gratuit[ao]s?|gratis|entrada libre|acceso libre|sin coste)[^.;]{0,90}(?:para (?:menores|mayores|residentes|empadronados|jovenes|estudiantes|personas|ciudadan|familias|desempleados|miembros)|con (?:carnet|acreditacion|reserva)|solo (?:los|para|en)|excepto|hasta \d+ anos)|(?:residentes|empadronados|menores|mayores|jovenes|estudiantes|personas con discapacidad)[^.;]{0,80}(?:gratis|gratuit[ao]s?|entrada libre)/.test(full);
 const textFree=/(?:entrada|acceso|actividad|participacion|inscripcion|evento|visita|concierto|taller|espectaculo|asistencia|jornada)s?\s+(?:(?:totalmente|completamente)\s+)?(?:libre|gratuit[ao]s?|sin coste)|\bentrada\s+libre\b|\bacceso\s+libre\b|\bsin\s+coste\b|\bgratuit[ao]s?\b|\bgratuits?\b|\bgratis\b|\bentrada\s+lliure\b|\bactivitat\s+gratuita?\b/.test(full);
 const paidText=/(?:\bde pago\b|\bentrada[s]?\s+(?:de pago|desde \d+)|\bprecio\s*[:=]\s*[1-9]\d*|\btarifa\s*[:=]\s*[1-9]\d*|\bno\s+(?:es\s+)?gratuit[ao]|\bactivitat\s+(?:de\s+)?pagament|\bactividad\s+de\s+pago)/.test(full);
 // Cuando aparecen señales contradictorias, no anunciamos una entrada gratuita.
 if((costStatus==='paid'&&(textFree||conditional))||(paidText&&(costStatus==='free'||textFree)))return 'pendiente';
 if(conditional && (textFree||costStatus==='free'))return 'condicional';
 if(costStatus==='free'||(textFree&&!paidText))return 'gratis';
 if(costStatus==='paid'||paidText)return 'pago';
 return 'pendiente';
}
// Las categorías no son excluyentes: un cuentacuentos es cultura Y familia.
function kindsFor(title,description,category){
 const s=norm([title,description,category].join(' '));
 const kinds=[];
 if(/\b(feria|ferias|ferial|fira|fires|mercat artesanal|mercadillo|mercado artesanal|mercado medieval)\b/.test(s))kinds.push('ferias');
 if(/\b(fiesta patronal|fiestas patronales|festa major|festes majors|revetlla|romeria|verbena|fiesta popular|fiestas populares|carnaval|cabalgata|verbenas)\b/.test(s))kinds.push('fiestas');
 const family=/\b(familia|familiar|familias|infantil|infancia|cuentacuentos|contacontes|infants|nens|nenes|ninos|ninas|peques|bebes|juvenil)\b/.test(s);
 if(family)kinds.push('familia');
 // Cultura es una categoría amplia, también para propuestas familiares culturales.
 if(!kinds.includes('ferias')&&!kinds.includes('fiestas')||/teatro|teatre|musica|concert|concierto|dansa|danza|libro|llibre|lectura|biblioteca|conte|cuento|exposicio|exposicion|taller|cine|cinema|cultura|poesia|literatura|visita guiada/.test(s))kinds.push('cultura');
 return [...new Set(kinds.length?kinds:['cultura'])];
}
function eventKinds(e){
 const vals=[...(Array.isArray(e.kinds)?e.kinds:[]),e.kind];
 return [...new Set(vals.filter(Boolean).map(x=>{
  const v=norm(x);
  return v==='en familia'||v==='familiar'||v==='infantil'?'familia':v;
 }))];
}
const kind=s=>kindsFor(s,'','')[0];
function records(raw){if(Array.isArray(raw))return raw;if(Array.isArray(raw?.result?.records))return raw.result.records;for(const k of ['@graph','results','result','records','features','events','items','data','listado','elements','entries'])if(Array.isArray(raw?.[k]))return raw[k];if(Array.isArray(raw?.result?.records))return raw.result.records;if(Array.isArray(raw?.response?.docs))return raw.response.docs;return []}
function rowsFromCSV(txt){const first=(txt.replace(/^\uFEFF/,'').split(/\r?\n/)[0]||'');const sep=(first.match(/;/g)||[]).length>(first.match(/,/g)||[]).length?';':',';let arr=[],row=[],value='',quoted=false;for(let i=0;i<txt.length;i++){const c=txt[i];if(c==='"'){if(quoted&&txt[i+1]==='"'){value+='"';i++}else quoted=!quoted}else if(c===sep&&!quoted){row.push(value);value=''}else if((c==='\n'||c==='\r')&&!quoted){if(c==='\r'&&txt[i+1]==='\n')i++;row.push(value);if(row.some(v=>v.trim()))arr.push(row);row=[];value=''}else value+=c}row.push(value);if(row.some(v=>v.trim()))arr.push(row);const names=(arr.shift()||[]).map(x=>x.trim().replace(/^\uFEFF/,''));return arr.slice(0,30000).map(r=>Object.fromEntries(names.map((n,i)=>[n,r[i]||''])))}
const MAPPING={
 title:['NOM_ACTIVITAT','NOM','titol','ACTIVITAT','TITOL','TITULO','TITULO-ACTIVIDAD','titulo','title','nombre','name','titol','denominacion','nombre_evento','titulo_es','nombreActividad'],
 begin:['DATA_INICI','DATA','DATA_INI','DATA_INICI_ACTIVITAT','DATA_ACTE','DATA_INICI_ACTE','start_date','data_inici','FECHA','fecha_inicio','Fecha de inicio','dtstart','DTSTART','fechaInicio','FECHA-INICIO','fechainicio','startDate','date','fecha','inicio','start','fechas'],
 end:['DATA_FI','DATA_FINAL','data_fi','FECHA-FIN','fecha_fin','Fecha de fin','endDate','end','fechaFin'],
 cost:['GRATUIT','GRATUITAT','ES_GRATUIT','PREU','preu','preu_entrada','GRATUITO','gratuito','GRATUITA','free','gratis','gratuita','es_gratuito','freeAdmission','preu','precio','PRECIO','Precio','tarifa'],
 description:['DESCRIPCIO','descripcio','TEXT','TEXT_ACTIVITAT','DESCRIPCION','descripcion','description','texto','observaciones','condiciones','detalle','contenido','resumen','entradilla'],
 city:['MUNICIPI','NOM_MUNICIPI','municipi_nom','POBLACIO','municipi','nombre_localidad','Nombre Localidad','localidad','LOCALIDAD','municipio','poblacion','nombre_municipio','municipi_nom','city','ciudad','municipality','poblacion_nombre'],
 province:['PROVINCIA_NOM','NOM_PROVINCIA','nombre_provincia','Nombre Provincia','provincia','PROVINCIA','province','comarca_provincia'],
 place:['EQUIPAMENT','NOM_EQUIPAMENT','ESPAI','adreca_nom','LLOC','ADRECA','NOM_LLOC','lugar_celebracion','Lugar de celebración','NOMBRE-INSTALACION','nombre_instalacion','lugar','lugar_de_celebracion','address','direccion','ubicacion','nombre_lugar'],
 url:['URL','URL_ACTIVITAT','acte_url','ENLLAC','ENLLAC_ACTIVITAT','WEB','ENLACE','CONTENT-URL','URL-ACTIVIDAD','content-url','url_actividad','enlace_al_contenido','Enlace al contenido','enlace_evento','url','link','acte_url','enlace','web','id_url','url_evento','@id'],
 time:['HORA_INICI','hora_inici','HORA','hora_inicio','Hora inicio','hora','time']
};
// Diagnóstico por etapa. Los registros se cuentan ANTES de eliminarse del catálogo público.
function parse(raw,from,to,source,province,parser,diagnostic){
 const out=[];const all=records(raw);
 const d=diagnostic||{received:0,missingTitle:0,missingDate:0,outOfRange:0,missingPlace:0,wrongProvince:0,missingLink:0,accepted:0,classified:{gratis:0,condicional:0,pendiente:0,pago:0}};
 d.received=all.length;
 for(const obj of all){
  const e=obj.fields||obj.properties||obj;
  const title=tidy(get(e,MAPPING.title));if(!title){d.missingTitle++;continue;}
  const begin=isoDate(get(e,MAPPING.begin)),end=isoDate(get(e,MAPPING.end));
  if(!begin){d.missingDate++;continue;}
  if(begin>to||(end||begin)<from){d.outOfRange++;continue;}
  let location=e.location||e.ubicacion||{};if(Array.isArray(location))location=location[0]||{};
  const address=location.address||{};
  let city=tidy(get(e,MAPPING.city)||get(location,['name','locality','city','municipio'])||get(address,['addressLocality','city']));
  let prov=tidy(get(e,MAPPING.province)||get(address,['addressRegion','province']));
  if(parser==='diba-tourism')prov='Barcelona';
  const assumed={madrid:['Madrid','Madrid'],'madrid-library':['Madrid','Madrid'],barcelona:['Barcelona','Barcelona'],zaragoza:['Zaragoza','Zaragoza'],malaga:['Málaga','Málaga'],gijon:['Gijón','Asturias']};
  if(assumed[parser]){city=city||assumed[parser][0];prov=prov||assumed[parser][1];}
  if(!prov&&parser==='cyl')prov=tidy(get(e,['nombreprovincia','nombreProvincia','provincia_nombre']));
  if(!prov){d.missingPlace++;continue;} if(!city)d.missingPlace++;
  if(norm(prov)!==norm(province)){d.wrongProvince++;continue;}
  const desc=tidy(get(e,MAPPING.description));
  const hasFlag=['GRATUIT','GRATUITAT','ES_GRATUIT','GRATUITO','gratuito','GRATUITA','gratis','gratuita','es_gratuito','freeAdmission','free'].find(k=>Object.prototype.hasOwnProperty.call(e,k)&&e[k]!==''&&e[k]!==null);
  let price=hasFlag?e[hasFlag]:get(e,['precio','PRECIO','Precio','tarifa']);
  if((price===''||price===null||price===undefined)&&parser==='madrid-library')price=true;
  let status=classify(price,desc,title,!!hasFlag);
  let url=secureLink(get(e,MAPPING.url));
  if(!url&&parser==='zaragoza'){
   const id=String(get(e,['id'])).match(/^(?:acto-)?(\d+)$/);
   if(id)url=`https://www.zaragoza.es/sede/servicio/cultura/evento/${id[1]}`;
  }
  if(!url){d.missingLink++;continue;}
  const rawPlace=get(e,MAPPING.place)||get(location,['title','name','address'])||get(address,['streetAddress','street-address']);
  const place=tidy(rawPlace)||city;
  const hour=tidy(get(e,MAPPING.time)).slice(0,36);
  const category=tidy(get(e,['TEMATICA','CATEGORIA_ACTIVITAT','TIPUS','TIPO','TIPO-ACTIVIDAD','TIPO-ACTIVIDAD-NOMBRE','CATEGORIA','categoria','category','tipo','tipoActividad','TIPO_EVENTO']));
  const kinds=kindsFor(title,desc,category);
  out.push({title,start:begin<from?from:begin,end:end||'',city,province:prov,place,time:hour,kind:kinds[0],kinds,description:desc,source,url,freeType:status==='condicional'?'condicional':'confirmada',status});
  d.classified[status]++;d.accepted++;
 }
 return out;
}
// Escapa únicamente controles no permitidos dentro de cadenas JSON. No repara
// archivos truncados ni cadenas con comillas inválidas: esos casos fallan y
// quedan documentados como error de fuente.
function escapeJsonStringControls(text){
 let quoted=false,escaped=false,result='',changed=false;
 for(let i=0;i<text.length;i++){
  const c=text[i];
  if(escaped){result+=c;escaped=false;continue;}
  if(c==='\\'&&quoted){result+=c;escaped=true;continue;}
  if(c==='"'){quoted=!quoted;result+=c;continue;}
  if(quoted&&c.charCodeAt(0)<32){result+='\\u'+c.charCodeAt(0).toString(16).padStart(4,'0');changed=true;}
  else result+=c;
 }
 return changed?result:text;
}

// Lector conservador de la agenda autonómica de comunidad.madrid.
// Solo se publican fichas individuales con fecha, lugar y evidencia explícita
// de gratuidad. Una ausencia de la palabra «Gratis» NO implica precio cero.
const MADRID_MUNICIPIOS=['Alcalá de Henares','Alcobendas','Alcorcón','Aranjuez','Arganda del Rey','Boadilla del Monte','Collado Villalba','Colmenar Viejo','Coslada','Fuenlabrada','Getafe','Leganés','Majadahonda','Móstoles','Parla','Pinto','Pozuelo de Alarcón','Rivas-Vaciamadrid','Las Rozas','San Fernando de Henares','San Lorenzo de El Escorial','San Sebastián de los Reyes','Torrejón de Ardoz','Tres Cantos','Valdemoro','Villaviciosa de Odón','Los Molinos','Daganzo de Arriba','Navalcarnero','Madrid'];
function decodeHtml(x){return String(x||'').replace(/&#(\d+);/g,(_,n)=>String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi,(_,n)=>String.fromCodePoint(parseInt(n,16))).replace(/&(?:amp|quot|apos|lt|gt|nbsp|aacute|eacute|iacute|oacute|uacute|ntilde);/gi,m=>({'&amp;':'&','&quot;':'"','&apos;':"'",'&lt;':'<','&gt;':'>','&nbsp;':' ','&aacute;':'á','&eacute;':'é','&iacute;':'í','&oacute;':'ó','&uacute;':'ú','&ntilde;':'ñ'}[m.toLowerCase()]||m));}
function htmlText(x){return tidy(decodeHtml(String(x||'').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,' ').replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi,' ').replace(/<[^>]+>/g,' ')));}
const MONTHS={ene:1,enero:1,feb:2,febrero:2,mar:3,marzo:3,abr:4,abril:4,may:5,mayo:5,jun:6,junio:6,jul:7,julio:7,ago:8,agosto:8,sep:9,sept:9,septiembre:9,oct:10,octubre:10,nov:11,noviembre:11,dic:12,diciembre:12};
function spanishDate(text,yearHint){
 const clean=norm(text).replace(/\s+/g,' ');
 const m=clean.match(/\b(\d{1,2})\s*(?:-|al\s+\d{1,2}\s+)?\s*(?:de\s+)?(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre|ene|feb|mar|abr|may|jun|jul|ago|sep|sept|oct|nov|dic)\b(?:\s+(?:de\s+)?(20\d{2}))?/);
 if(!m)return '';
 const mm=MONTHS[m[2]],year=+(m[3]||yearHint);
 if(!mm||!year)return '';
 const date=`${year}-${String(mm).padStart(2,'0')}-${m[1].padStart(2,'0')}`;
 return !Number.isNaN(Date.parse(date))?date:'';
}
function regionalMadridEntries(html,from,to){
 // Se estudian las tarjetas con URL individual a /actividades/, no enlaces a
 // portadas, búsquedas, imágenes o páginas generales.
 const anchor=/<a\b([^>]*\bhref\s*=\s*(["'])(.*?)\2[^>]*)>([\s\S]*?)<\/a>/gi;
 const matches=[];let a;
 while((a=anchor.exec(html))){
  let url;try{url=new URL(decodeHtml(a[3]),'https://www.comunidad.madrid')}catch{continue}
  if(url.hostname!=='www.comunidad.madrid'||!/^\/actividades\/(?:20\d{2}\/)?[\w-]+\/?$/.test(url.pathname))continue;
  const title=htmlText(a[4]);
  if(title.length<8||title.length>180||/^(ver m[aá]s|m[aá]s informaci[oó]n|consulta|inscrib)/i.test(title))continue;
  matches.push({title,url:url.href,from:a.index,to:anchor.lastIndex});
 }
 const result=[];const seen=new Set();
 const yearHint=+(from.slice(0,4));
 for(let i=0;i<matches.length;i++){
  const hit=matches[i],prev=matches[i-1];
  // La ficha del evento contiene la fecha, el lugar y la gratuidad próximos
  // al enlace del título. Evitar mezclarla con la siguiente tarjeta.
  const previousStart=prev?prev.to:Math.max(0,hit.from-1200);
  const preceding=htmlText(html.slice(Math.max(previousStart,hit.from-600),hit.from));
  const next=matches[i+1];
  const tail=htmlText(html.slice(hit.to,Math.min(next?next.from:hit.to+1400,hit.to+1600)));
  const summary=(preceding+' '+tail).slice(0,1800);
  const date=spanishDate(tail,yearHint)||spanishDate(preceding,yearHint);
  if(!date||date<from||date>to)continue;
  const short=tail.slice(0,550);
  const status=/\b(gratis|gratuit[ao]s?|entrada libre|acceso libre)\b/i.test(short)?'gratis':'pendiente';
  const conditional=/(?:gratis|gratuit[ao])[^.]{0,70}(?:para|solo|residentes|menores|mayores)/i.test(short);
  const actualStatus=status==='gratis'&&conditional?'condicional':status;
  const matchCity=MADRID_MUNICIPIOS.find(x=>new RegExp('(?:^|[^a-záéíóúñ])'+norm(x).replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'(?:$|[^a-záéíóúñ])','i').test(norm(short)));
  const city=matchCity||'Comunidad de Madrid';
  // La localidad desconocida se declara autonómica, nunca se inventa «Madrid».
  const timeMatch=short.match(/\b(\d{1,2}:\d{2})\b/);
  let venue=short.replace(/^(?:\s|[-–|])+/,'').slice(0,220);
  const dateIndex=venue.search(/\b\d{1,2}\s+(?:de\s+)?(?:noviembre|octubre|diciembre|septiembre|enero|febrero|marzo|abril|mayo|junio|julio|agosto|nov|oct|dic|sep)\b/i);
  if(dateIndex>=0)venue=venue.slice(dateIndex).replace(/^.{0,110}?(?:\d{4}|\d{2}:\d{2})/,'').trim();
  venue=venue.replace(/\b(?:Gratis|Actividad gratuita|Requiere inscripción|Inscripciones cerradas)\b[\s\S]*$/i,'').replace(/^[-–|·,\s]+|[-–|·,\s]+$/g,'').slice(0,120);
  if(!venue||venue.length<4)venue='Lugar indicado en la ficha oficial';
  const key=norm(hit.title)+'|'+date+'|'+norm(venue);
  if(seen.has(key))continue;seen.add(key);
  const category=preceding.slice(-120);
  const kinds=kindsFor(hit.title,summary,category);
  result.push({title:hit.title,start:date,end:'',city,province:'Madrid',place:venue,time:timeMatch?.[1]||'',kind:kinds[0],kinds,description:summary.slice(0,320),source:'Comunidad de Madrid · Agenda de actividades',url:hit.url,freeType:actualStatus==='condicional'?'condicional':'confirmada',status:actualStatus});
 }
 return result;
}
async function readMadridRegional(job,from,to){
 const pages=Array.from({length:job.htmlPages||1},(_,i)=>i);
 const results=await Promise.all(pages.map(async page=>{
  const url=job.url+'?page='+page;
  const ctl=new AbortController();const timer=setTimeout(()=>ctl.abort(),11000);
  try{
   const res=await fetch(url,{signal:ctl.signal,headers:{accept:'text/html'},cf:{cacheEverything:true,cacheTtl:900}});
   if(!res.ok)throw Error('HTTP '+res.status);
   const content=await res.text();
   const parsed=regionalMadridEntries(content,'2020-01-01','2099-12-31');
   // Una página vacía no es un error si otras páginas aportan eventos.
   return {parsed,ok:true};
  }catch(e){return {parsed:[],ok:false,error:String(e.message||e)}}finally{clearTimeout(timer)}
 }));
 if(results.every(x=>!x.ok))throw Error('No respondió el buscador autonómico: '+results.map(x=>x.error).filter(Boolean).join('; '));
 const rawEvents=results.flatMap(x=>x.parsed);
 if(!rawEvents.length)throw Error('La fuente respondió, pero el lector no pudo extraer fichas fechadas. Revisión necesaria.');
 const events=rawEvents.filter(e=>e.start>=from&&e.start<=to);
 return {events,received:rawEvents.length,outOfRange:rawEvents.length-events.length,pageErrors:results.filter(x=>!x.ok).length};
}

// Conjuntos autonómicos vigentes: consultamos su esquema antes de pedir datos.
// Los campos Socrata cambian entre conjuntos; nunca suponemos que los campos
// de 2021 de Open Data BCN siguen vigentes.
const CT_API='https://analisi.transparenciacatalunya.cat';
const normalizedKey=s=>norm(s).replace(/[^a-z0-9]/g,'');
function fieldValue(e,regexes){
 for(const [key,value] of Object.entries(e||{})){
  if(regexes.some(r=>r.test(normalizedKey(key)))&&value!==null&&value!==undefined&&value!=='')return value;
 }
 return '';
}
async function fetchTimed(url,accept='application/json',ms=14000){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),ms);
 try{const res=await fetch(url,{signal:controller.signal,headers:{accept},cf:{cacheEverything:true,cacheTtl:900}});
  if(!res.ok)throw Error(`HTTP ${res.status}`);
  return res;
 }finally{clearTimeout(timer)}
}
function socrataDateColumn(columns){
 return columns.find(c=>/date|calendar_date/.test(c.dataTypeName||'')&&/data.*(inici|comenc|acte)|(?:fecha|date).*?(inicio|inici|start)|^data$|^datainici$/.test(normalizedKey(c.fieldName||c.name)))
  ||columns.find(c=>/date|calendar_date/.test(c.dataTypeName||'')&&/inici|start|comen/.test(normalizedKey(c.fieldName||c.name)))
  ||columns.find(c=>/date|calendar_date/.test(c.dataTypeName||''));
}
// Prioriza los eventos que continúan vigentes: inicio <= fin del intervalo y
// final >= inicio del intervalo. Una fecha final vacía exige inicio vigente.
// El filtro funciona únicamente con columnas de fecha reconocidas por Socrata.
function cataloniaDateFields(columns){
 const dated=columns.filter(c=>/date|calendar_date/i.test(c.dataTypeName||''));
 const start=dated.find(c=>/^datainici$/.test(normalizedKey(c.fieldName||c.name)))||socrataDateColumn(dated);
 const end=dated.find(c=>/^datafi$/.test(normalizedKey(c.fieldName||c.name)))||dated.find(c=>/data.*(fi|final)|enddate/.test(normalizedKey(c.fieldName||c.name)));
 return {start,end};
}
// Dos consultas independientes: cierres aún vigentes y nuevas aperturas.
// Un mismo registro puede aparecer en ambas. Se compara ANTES de clasificarlo.
function cataloniaRecordKey(record){
 const e=record?.fields||record||{};
 const id=tidy(fieldValue(e,[/^codi$/, /^acteid$/, /^eventid$/]));
 const beginning=isoDate(fieldValue(e,[/^datainici$/, /^data.*inici/, /^start.*date/]));
 const ending=isoDate(fieldValue(e,[/^datafi$/, /^data.*fi$/, /^end.*date/]));
 const location=norm(tidy(fieldValue(e,[/^comarcaimunicipi$/, /^municipi$/, /^nommunicipi$/, /^localitat$/])));
 const place=norm(tidy(fieldValue(e,[/^nomequip/, /^nomeespai/, /^nomlloc/, /^equipament/, /^espai/, /^lloc/, /^adreca/])))
 const time=norm(tidy(fieldValue(e,[/^horari$/, /^horainici$/, /^hora/])))
 const title=norm(tidy(fieldValue(e,[/^denominaci/, /^titol/, /^nom.*activ/, /^title$/])));
 // El identificador oficial solo permite fusionar la MISMA sesión y lugar.
 // Si falta ID, exigimos título y fecha además de localización/hora.
 return id?`id:${norm(id)}|${beginning}|${ending}|${location}|${place}|${time}`:
  title&&beginning?`event:${title}|${beginning}|${ending}|${location}|${place}|${time}`:'';
}
async function readCatalonia(job,from,to){
 const meta=await (await fetchTimed(`${CT_API}/api/views/${job.dataset}.json`)).json();
 const cols=(meta.columns||[]).filter(x=>x.fieldName&&!x.fieldName.startsWith(':'));
 if(!cols.length)throw Error('No fue posible consultar columnas del conjunto oficial');
 const {start,end}=cataloniaDateFields(cols);
 if(!start||!end||!/^[a-zA-Z_][a-zA-Z_0-9]*$/.test(start.fieldName)||!/^[a-zA-Z_][a-zA-Z_0-9]*$/.test(end.fieldName))
  throw Error('Las fechas de inicio y fin no están declaradas como columnas de fecha: se evita una descarga incompleta');
 const startDate=`'${from}T00:00:00'`,finishDate=`'${to}T23:59:59'`;
 const queries=[
  {name:'cierreVigente',where:`${end.fieldName} >= ${startDate} AND (${start.fieldName} <= ${finishDate} OR ${start.fieldName} IS NULL)`},
  {name:'aperturaEnPeriodo',where:`${start.fieldName} >= ${startDate} AND ${start.fieldName} <= ${finishDate}`}
 ];
 const PAGE=1000,MAX_PAGES=8;
 let lastError=null;
 // Si JSON falla, repetir AMBAS consultas en CSV. Nunca unir descargas parciales.
 for(const ext of ['json','csv']){
  const recordsByKey=new Map();const keyOrigins=new Map();
  let endpoint='',pages=0,partial=false,overlap=0,repeatedWithinQuery=0;
  const counts={cierreVigente:0,aperturaEnPeriodo:0};
  try{
   for(const query of queries){
    for(let page=0;page<MAX_PAGES;page++){
     const q=new URLSearchParams({'$where':query.where,'$order':`${start.fieldName} ASC, :id ASC`,'$limit':String(PAGE),'$offset':String(page*PAGE)});
     endpoint=`${CT_API}/resource/${job.dataset}.${ext}?${q}`;
     const response=await fetchTimed(endpoint,ext==='csv'?'text/csv':'application/json',18000);
     const body=await response.text();
     const chunk=ext==='csv'?rowsFromCSV(body):JSON.parse(body);
     if(!Array.isArray(chunk))throw Error('La respuesta no es una lista');
     counts[query.name]+=chunk.length;pages++;
     for(const record of chunk){
      const key=cataloniaRecordKey(record);
      // Registros sin identidad segura no se descartan ni se fusionan a ciegas.
      const stable=key||`unidentified:${query.name}:${page}:${recordsByKey.size}`;
      if(recordsByKey.has(stable)){
       if(keyOrigins.get(stable)!==query.name)overlap++;
       else repeatedWithinQuery++;
      }else {recordsByKey.set(stable,record);keyOrigins.set(stable,query.name);}
     }
     if(chunk.length<PAGE)break;
     if(page===MAX_PAGES-1)partial=true;
    }
   }
   return {raw:[...recordsByKey.values()],endpoint,pages,partial,format:ext,dateFiltered:true,
    queryCounts:counts,queryDuplicates:overlap,queryRepeated:repeatedWithinQuery};
  }catch(error){lastError=error; /* No unir registros incompletos de distintas consultas ni formatos. */}
 }
 throw Error(`Generalitat JSON y CSV fallaron: ${String(lastError?.message||lastError).slice(0,180)}`);
}
// Las comarcas permiten atribuir municipio y provincia sin adivinar por texto libre.
// Si la fuente no especifica provincia/comarca, solo se aceptan localidades
// de pertenencia conocida, en vez de asignar por defecto toda Cataluña a Barcelona.
const BCN_COMARQUES=new Set(['alt penedes','anoia','bages','baix llobregat','barcelones','bergueda','garraf','maresme','moianes','osona','valles occidental','valles oriental','llucanes']);
const BCN_KNOWN_MUNICIPALITIES=new Set([
 'barcelona','badalona','lhospitalet de llobregat','hospitalet de llobregat','santa coloma de gramenet',
 'sant adria de besos','sant boi de llobregat','cornella de llobregat','el prat de llobregat',
 'esplugues de llobregat','sant joan despi','sant just desvern','sant feliu de llobregat',
 'sant vicenc dels horts','sant andreu de la barca','palleja','molins de rei',
 'castelldefels','gava','viladecans','begues','torrelles de llobregat',
 'sant climent de llobregat','santa coloma de cervello','sant esteve sesrovires',
 'cervello','corbera de llobregat','la palma de cervello','sant cugat del valles',
 'cerdanyola del valles','ripollet','montcada i reixac','barbera del valles',
 'badia del valles','tiana','montgat','sabadell','terrassa','mataro','granollers',
 'manresa','vic','igualada','vilafranca del penedes','vilanova i la geltru',
 'sitges','sant pere de ribes','premia de mar','el masnou','arenys de mar',
 'calella','pineda de mar','santa susanna','malgrat de mar','cardedeu',
 'mollet del valles','parets del valles','la roca del valles','sant celoni',
 'berga','sant sadurni d anoia'
]);
function cataloniaLocation(e){
 const raw=tidy(fieldValue(e,[/^municipi$/, /^nommunicipi$/, /^comarcaimunicipi$/, /^poblacio$/, /^localitat$/, /^ciutat$/]));
 const explicitProvince=norm(tidy(fieldValue(e,[/^provincia$/, /^nomprovincia$/])));
 if(!raw||explicitProvince&&explicitProvince!=='barcelona')return '';
 const parts=raw.split(/\s*(?:\||\/|;|>|,| · | - )\s*/).map(x=>x.trim()).filter(Boolean);
 const comarca=parts.find(x=>BCN_COMARQUES.has(norm(x)));
 // La localidad debe ser distinta de la comarca y no ser únicamente un nombre provincial.
 const municipalities=parts.filter(x=>!BCN_COMARQUES.has(norm(x))&&norm(x)!=='provincia de barcelona');
 if(!municipalities.length)return '';
 const city=municipalities[municipalities.length-1];
 if(comarca||explicitProvince==='barcelona'||BCN_KNOWN_MUNICIPALITIES.has(norm(city).replace(/[’']/g,'')))return city;
 return '';
}
function cataloniaLink(e){
 const value=fieldValue(e,[/^urlactivitat$/, /^enllaos$/, /^enllacos$/, /^enllacos?$/, /^enllac1url$/, /^linkbotoentrades$/, /^url.*activ/, /^enllac/, /^web.*activ/, /^url$/, /^link$/]);
 if(Array.isArray(value)){
  for(const item of value){const u=cataloniaLink({urlactivitat:typeof item==='string'?item:(item?.url||item?.href||item?.enllac)});if(u)return u;}
  return '';
 }
 if(value&&typeof value==='object')return secureLink(value.url||value.href||value.enllac||value.value);
 const text=String(value||'');
 const matches=text.match(/https?:\/\/[^\s"'<>]+/g)||[];
 for(const candidate of matches){const u=secureLink(candidate.replace(/[),.;]+$/,''));if(u)return u;}
 return secureLink(text);
}
function cataloniaEvents(raw,from,to,source,diagnostic){
 diagnostic.received=raw.length;const events=[];
 diagnostic.fields=Object.keys(raw.find(x=>x&&typeof x==='object')||{}).slice(0,28).join(', ').slice(0,480);
 for(const record of raw){
  const e=record.fields||record;
  const title=tidy(fieldValue(e,[/^denominaci/,/^titol/,/^titul/,/^nom.*activ/,/^nom.*esdev/,/^activitat$/, /^nom$/, /^title$/, /^event.*name/]));
  const rawBegin=fieldValue(e,[/^datainici$/, /^data.*inici/, /^data.*comenc/, /^data.*celebr/, /^start.*date/, /^fecha.*inicio/, /^inici$/, /^dataacte/, /^fecha/]);
  const rawEnd=fieldValue(e,[/^datafi$/, /^datafinal/, /^data.*fi$/, /^data.*final/, /^end.*date/, /^finalitzacio/]);
  const start=isoDate(rawBegin),end=isoDate(rawEnd);
  if(!title){diagnostic.missingTitle++;continue;}
  if(!start){diagnostic.missingDate++;continue;}
  if(start>to||(end||start)<from){diagnostic.outOfRange++;continue;}
  const municipality=cataloniaLocation(e);
  if(!municipality){diagnostic.missingPlace++;continue;}
  const place=tidy(fieldValue(e,[/^nomequip/,/^nomeespai/,/^nomlocalitz/,/^nomlloc/,/^nomrecinte/,/^equipament/,/^espai/,/^lloc/,/^adrea/,/^adreca/,/^localitzacio/]))||municipality;
  const desc=tidy(fieldValue(e,[/^descripci/,/^resum/,/^text/,/^observacio/]));
  const explicitFlag=fieldValue(e,[/^gratuita$/, /^gratuit$/, /^esgratuit/, /^gratuitat$/]);
  const hasFlag=Object.keys(e).some(k=>/^(gratuita|gratuit|esgratuit|gratuitat)$/.test(normalizedKey(k)))&&explicitFlag!=='';
  const price=hasFlag?explicitFlag:fieldValue(e,[/^preu$/, /^cost$/, /^tarifa$/, /^entrades$/]);
  const status=classify(price,desc,title,hasFlag);
  const url=cataloniaLink(e);
  if(!url){diagnostic.missingLink++;continue;}
  const categories=tidy(fieldValue(e,[/^tagscategories$/, /^tagsmbits$/, /^tagsaltrescategories$/, /^categoria/, /^tematica/, /^tipus/, /^ambit/]));
  const kinds=kindsFor(title,desc,categories);
  events.push({title,start:start<from?from:start,end:end||'',city:municipality,province:'Barcelona',place,time:tidy(fieldValue(e,[/^horari$/, /^horainici$/, /^hora/])),kind:kinds[0],kinds,description:desc,source,url,status,freeType:status==='condicional'?'condicional':'confirmada'});
  diagnostic.classified[status]++;diagnostic.accepted++;
 }
 return events;
}

// Municipio siempre demostrado por la fuente específica (ayuntamiento) o por
// el campo geográfico explícito (Diputació). No inferir un municipio de un texto
// publicitario ni de una comarca. Las fuentes sin fecha/enlace no generan planes.
function municipalRecords(raw){
 if(Array.isArray(raw))return raw;
 const direct=records(raw);if(direct.length)return direct;
 for(const key of ['elements','items','resultats','actes','datasets','rows']){
  if(Array.isArray(raw?.[key]))return raw[key];
  if(Array.isArray(raw?.data?.[key]))return raw.data[key];
  if(Array.isArray(raw?.result?.[key]))return raw.result[key];
 }
 return [];
}
// La Diputació representa municipios como relaciones (a veces código 08015,
// otras como objeto/lista). Solo aceptar coincidencias expresas de código o nombre.
function dibaMunicipalityMatches(e,job){
 const raw=fieldValue(e,[/^municipinom$/, /^nommunicipi$/, /^relmunicipis$/, /^municipi$/]);
 const tokens=[];
 function visit(v,depth=0){
  if(depth>3||v===null||v===undefined)return;
  if(Array.isArray(v)){for(const item of v)visit(item,depth+1);return;}
  if(typeof v==='object'){
   for(const [k,x] of Object.entries(v))if(/^(?:id|codi|code|valor|value|nom|name|municipi|municipinom|relmunicipis)$/i.test(k))visit(x,depth+1);
   return;
  }
  tokens.push(String(v));
 }
 visit(raw);
 const expected=norm(job.municipio).replace(/[’']/g,'');
 return tokens.some(v=>{
  const n=norm(v).replace(/[’']/g,'');
  return n===expected||n===job.dibaCode||new RegExp('(?:^|[^0-9])'+job.dibaCode+'(?:[^0-9]|$)').test(n);
 });
}
function municipalBarcelonaEvents(raw,from,to,job,d){
 const items=municipalRecords(raw);
 d.received=items.length;
 d.fields=Object.keys(items.find(x=>x&&typeof x==='object')||{}).slice(0,30).join(', ').slice(0,480);
 const result=[];
 for(const original of items){
  const e=original?.properties||original?.fields||original;
  if(!e||typeof e!=='object'){d.missingTitle++;continue;}
  const val=patterns=>tidy(fieldValue(e,patterns));
  const isColoma=job.municipio==='Santa Coloma de Gramenet';
  const isHospitaletCsv=!!job.hospitaletCsv;
  const title=val(isHospitaletCsv?[/^titol$/, /^titolactivitat$/, /^nomactivitat$/, /^nomacte$/, /^activitat$/, /^denominacio$/, /^nom$/, /^title$/, /^descripcio$/]:isColoma?[/^descripcio$/, /^titol$/, /^nom$/]:[/^titol$/, /^titolact/, /^titolactiv/, /^titol.*act/, /^nomactiv/, /^activitat$/, /^activitatnom$/, /^denominaci/, /^nomacte/, /^title$/, /^nombre$/, /^nom$/, /^descripciobreu$/]);
  // Santa Coloma incluye fechas del registro y de la sesión; priorizar la sesión
  // solo cuando el valor sea una fecha válida, nunca cuando sea una hora.
  const start=(isColoma?isoDate(fieldValue(e,[/^inicievent$/])):'')||isoDate(fieldValue(e,[/^datainici$/, /^datainicial$/, /^datainicidela/, /^datainici/, /^dataacte$/, /^dataactivitat$/, /^diaactivitat$/, /^data$/, /^inici$/, /^fecha.*inicio/, /^startdate$/]));
  const end=(isColoma?isoDate(fieldValue(e,[/^fievent$/])):'')||isoDate(fieldValue(e,[/^dataacabament$/, /^datafi$/, /^datafinal$/, /^datafinalitzacio$/, /^datafinal/, /^enddate$/]))||start;
  if(!title){d.missingTitle++;continue;}
  if(!start){d.missingDate++;continue;}
  if(start>to||end<from){d.outOfRange++;continue;}
  if(job.dibaCode&&!isHospitaletCsv){
   if(!dibaMunicipalityMatches(e,job)){d.missingPlace++;continue;}
  }else{
   const declared=val([/^municipinom$/, /^nommunicipi$/, /^municipi$/, /^localitat$/, /^poblacio$/, /^ciutat$/, /^city$/]);
   if(declared&&norm(declared)!==norm(job.municipio)){d.wrongProvince++;continue;}
  }
  const place=val(isColoma?[/^centre$/, /^adrecanom$/, /^nomlloc$/, /^equipament$/, /^espai$/]:[/^adrecanom$/, /^nomlloc$/, /^nomequipament$/, /^equipament$/, /^espai$/, /^lloc$/, /^adreca$/, /^direccion$/, /^ubicacio$/])||job.municipio;
  const desc=val(isColoma?[/^descripcio$/, /^centre$/]:[/^descripcio$/, /^descripcioact/, /^descripcio.*activ/, /^resum$/, /^observaci/, /^contingut$/, /^text$/]);
  const rawUrl=fieldValue(e,isHospitaletCsv?[/^urlactivitat$/, /^urlacte$/, /^enllacactivitat$/, /^urlfitxa$/, /^url$/, /^enllac$/, /^web$/, /^link$/]:isColoma?[/^urll$/, /^url$/, /^enllac$/, /^link$/]:[/^urlacte$/, /^acteurl$/, /^urlactiv/, /^urlinscrip/, /^urlenllac/, /^enllacweb$/, /^enllac$/, /^url$/, /^web$/, /^link$/, /^enlace$/, /^urlgeneral$/, /^url.*general$/]);
  const link=secureLink(typeof rawUrl==='object'?(rawUrl?.url||rawUrl?.href||rawUrl?.value):rawUrl);
  if(!link){
   d.missingLink++;
   if(isColoma){
    const signal=classify(fieldValue(e,[/^preu$/, /^precio$/, /^cost$/, /^tarifa$/]),desc,title);
    if(signal==='gratis')d.missingLinkFree=(d.missingLinkFree||0)+1;
    else d.missingLinkUnverified=(d.missingLinkUnverified||0)+1;
   }
   continue;
  }
  const freeFlag=fieldValue(e,[/^gratuita$/, /^gratuit$/, /^esgratuita$/, /^esgratuit$/]);
  const hasFlag=freeFlag!==''&&freeFlag!==undefined&&freeFlag!==null;
  const cost=hasFlag?freeFlag:fieldValue(e,[/^preu$/, /^precio$/, /^cost$/, /^tarifa$/, /^entrades$/, /^preuentrada$/]);
  const status=classify(cost,desc,title,hasFlag);
  const categories=val([/^categoria$/, /^categories$/, /^tipus$/, /^tags$/, /^tematica$/, /^public$/]);
  const kinds=kindsFor(title,desc,categories);
  result.push({title,start:start<from?from:start,end:end===start?'':end,city:job.municipio,province:'Barcelona',place,
   time:val(isColoma?[/^horaevent$/, /^horari$/, /^hora$/]:[/^horari$/, /^horainici$/, /^hora$/, /^hores$/]),kind:kinds[0],kinds,description:desc,source:job.name,url:link,
   status,freeType:status==='condicional'?'condicional':'confirmada'});
  d.classified[status]++;d.accepted++;
 }
 return result;
}

// Agenda 500 · listado oficial filtrado por ticket=3 (Gratis).
// La vista a veces devuelve el menú y las cabeceras sin fichas: nunca convertir
// una página genérica en planes gratuitos ni fabricar enlaces /detall/.
function barcelonaHtmlEntries(html,from,to){
 const root='https://agenda500.barcelona.cat';
 const rawHtml=String(html||'').replace(/\\u002[fF]/g,'/').replace(/\\\//g,'/');
 const headings=[...rawHtml.matchAll(/<h[234]\b[^>]*>([\s\S]*?)<\/h[234]>/gi)];
 const anchor=/<a\b[^>]*\bhref\s*=\s*(?:(["'])([\s\S]*?)\1|([^\s>]+))[^>]*>([\s\S]*?)<\/a>/gi;
 const links=[...rawHtml.matchAll(anchor)];
 const details=[];
 const allowedLink=raw=>{
  try{
   const text=decodeHtml(raw||'').replace(/&amp;/g,'&').trim();
   const u=new URL(text,root);
   if(!['agenda500.barcelona.cat','guia.barcelona.cat'].includes(u.hostname)||!/(?:^|\/)detall\//i.test(u.pathname))return null;
   u.hash='';return u.href;
  }catch{return null;}
 };
 for(const a of links){
  const href=allowedLink(a[2]||a[3]);if(!href)continue;
  details.push({index:a.index,end:a.index+a[0].length,href,title:htmlText(a[4])});
 }
 const cards=[],seen=new Set();
 for(const h of headings){
  const title=htmlText(h[1]);
  if(title.length<5||title.length>230||/^(?:filtros|cu[aá]ndo|entrada|precio|distrito|ordenar por)$/i.test(title))continue;
  const inside=details.find(a=>a.index>=h.index&&a.end<=h.index+h[0].length);
  const near=inside||details.find(a=>Math.abs(a.index-h.index)<550&&a.index>=h.index-250);
  if(!near||seen.has(near.href))continue;
  seen.add(near.href);cards.push({title,url:near.href,startIndex:h.index,endIndex:h.index+h[0].length});
 }
 cards.sort((a,b)=>a.startIndex-b.startIndex);
 const parsed=[],cardResults=[];
 for(let i=0;i<cards.length;i++){
  const c=cards[i],next=cards[i+1];
  const block=htmlText(rawHtml.slice(c.endIndex,Math.min(rawHtml.length,next?next.startIndex:c.endIndex+2500,c.endIndex+2500)));
  const where=block.match(/(?:D[oó]nde|On|Where)\s*:?\s*(.*?)(?=\s+(?:Cu[aá]ndo|Quan|When)\s*:?|$)/i);
  const place=tidy(where?.[1]||'').slice(0,180);
  // Las fichas permanentes no llevan sesión fechada: identificarlas aparte,
  // nunca convertirlas en una actividad de hoy o sumar «fecha ilegible».
  const permanent=/(?:evento|esdeveniment|event)\s+permanent(?:e)?/i.test(block);
  const when=block.match(/(?:Cu[aá]ndo|Quan|When)\s*:?\s*(?:Del?\s+|De\s+|Des\s+de\s+)?(\d{1,2}[\/\-.]\d{1,2}[\/\-.]20\d{2})(?:\s+(?:a|al|fins al|hasta el|to|fins)\s+(\d{1,2}[\/\-.]\d{1,2}[\/\-.]20\d{2}))?/i);
  let reason='',ev=null;
  if(permanent)reason='permanent';
  else if(!when)reason='missingDate';
  else{
   const first=isoDate(when[1].replace(/[.\-]/g,'/'));
   const last=isoDate((when[2]||when[1]).replace(/[.\-]/g,'/'));
   if(!first||!last||last<first)reason='missingDate';
   else if(first>to||last<from)reason='outOfRange';
   else if(!place)reason='missingPlace';
   else{
    const kinds=kindsFor(c.title,block,'');
    // start se ajusta a la ventana para que se vea una actividad que
    // comenzó antes; las fechas oficiales completas quedan conservadas.
    ev={title:c.title,start:first<from?from:first,end:last,originalStart:first,originalEnd:last,
      city:'Barcelona',province:'Barcelona',place,time:'',kind:kinds[0],kinds,
      description:block.slice(0,320),source:'Barcelona · Agenda 500 (acceso gratuito)',
      url:c.url,status:'gratis',freeType:'confirmada'};
   }
  }
  cardResults.push({url:c.url,reason:reason||'valid',event:ev});
  if(ev)parsed.push(ev);
 }
 const sampleLinks=links.map(a=>{
  try{return new URL(decodeHtml(a[2]||a[3]||''),root).pathname.slice(0,65);}catch{return '';}
 }).filter(Boolean).filter((v,i,all)=>all.indexOf(v)===i).slice(0,5);
 const debug=cards.length?`Fichas ${cards.length}`:
  `Sin fichas /detall/: HTML ${html.length} caracteres; enlaces ${links.length}; H2-H4 ${headings.length}; rutas ${sampleLinks.join(', ')||'ninguna'}`;
 return {events:parsed,cardResults,received:cards.length,debug};
}
async function readBarcelonaHtml(job,from,to){
 // Agenda 500 ofrece resultados de 30 días. Filtramos por el intervalo elegido
 // sin inventar parámetros de búsqueda de fecha que no se han contrastado.
 const official=new URL('https://agenda500.barcelona.cat/es/llistat');
 for(const [key,value] of Object.entries({ajax:'search',canal:'agenda500',cerca:'*:*',d:'mes',nr:'10',pg:'search',sort:'namesort,asc',ticket:'3',wtarget:'agenda500',xout:'1'}))official.searchParams.set(key,value);
 const candidate=(size,extra={})=>{
  const u=new URL(official);u.searchParams.set('nr',String(size));
  for(const [key,value] of Object.entries(extra))u.searchParams.set(key,String(value));
  return u.href;
 };
 // Un registro diagnóstico por ficha individual, no por consulta HTTP.
 const cardsByUrl=new Map(),errors=[],seenResponses=new Set();
 const priority={valid:5,outOfRange:4,permanent:3,missingPlace:2,missingDate:1};
 let maxResponseCards=0;
 const fetchBatch=async urls=>{
  const results=await Promise.all(urls.map(async url=>{
   try{
    const response=await fetchTimed(url,'text/html',12000);
    const html=await response.text();
    return {url,result:barcelonaHtmlEntries(html,from,to)};
   }catch(error){return {url,error:String(error?.message||error).slice(0,90)};}
  }));
  for(const entry of results){
   if(entry.error){errors.push(entry.error);continue;}
   const r=entry.result;
   const fingerprint=r.cardResults.map(c=>c.url).sort().join('|');
   if(seenResponses.has(fingerprint))continue;
   seenResponses.add(fingerprint);
   maxResponseCards=Math.max(maxResponseCards,r.received);
   for(const card of r.cardResults){
    const old=cardsByUrl.get(card.url);
    if(!old||(priority[card.reason]||0)>(priority[old.reason]||0))cardsByUrl.set(card.url,card);
   }
   if(!r.received)errors.push(r.debug);
  }
 };
 await fetchBatch([candidate(60),candidate(30),candidate(10)]);
 if(maxResponseCards>0&&cardsByUrl.size<=10){
  await fetchBatch([candidate(10,{start:10}),candidate(10,{page:2})]);
 }
 if(!maxResponseCards)throw Error('Agenda 500: '+errors.join(' | ').slice(0,210));
 const all=[...cardsByUrl.values()];
 const events=all.filter(c=>c.reason==='valid').map(c=>c.event);
 const count=key=>all.filter(c=>c.reason===key).length;
 const outOfRange=count('outOfRange'),missingDate=count('missingDate');
 const missingPlace=count('missingPlace'),permanent=count('permanent');
 return {events,received:all.length,outOfRange,missingDate,missingPlace,permanent,
  debug:`Fichas únicas ${all.length}; válidas ${events.length}; permanentes ${permanent}; fecha no reconocida ${missingDate}; fuera de período ${outOfRange}; sin lugar ${missingPlace}; máximo por respuesta ${maxResponseCards}; consultas ${seenResponses.size}`};
}

async function readJob(job){
 const choices=job.urls||[job.url];const attempts=[];
 for(const url of choices){
  const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),12500);
  try{
   const asCsv=/\.csv(?:[?#]|$)/i.test(url) || (job.csv && !/\.json(?:[?#]|$)/i.test(url));
   const response=await fetch(url,{signal:ctrl.signal,headers:{accept:asCsv?'text/csv,text/plain,*/*':'application/json,*/*'},cf:{cacheEverything:true,cacheTtl:600}});
   if(!response.ok)throw new Error(`HTTP ${response.status}`);
   // El CSV de Madrid puede servirse como Windows-1252 (acentos y ordinales).
   // Decodificar bytes: nunca dejar que UTF-8 sustituya silenciosamente letras por �.
   const buffer=await response.arrayBuffer();
   let body;
   if(asCsv){
    try{body=new TextDecoder('utf-8',{fatal:true}).decode(buffer)}
    catch(_){body=new TextDecoder('windows-1252').decode(buffer)}
   }else body=new TextDecoder('utf-8').decode(buffer);
   let raw;
   if(asCsv){raw=rowsFromCSV(body);}else{
    // Los caracteres de control literales en cadenas rompen JSON.parse; se
    // escapan solo dentro de cadenas, sin alterar delimitadores ni estructura.
    try{raw=JSON.parse(body)}catch(firstError){
      const repaired=escapeJsonStringControls(body);
      if(repaired===body)throw firstError;
      raw=JSON.parse(repaired);
    }
   }
   if(!Array.isArray(raw)&&typeof raw!=='object')throw new Error('Formato de datos desconocido');
   if(!(job.parser==='municipal-barcelona'?municipalRecords(raw):records(raw)).length&&!job.allowEmpty)throw new Error('Respuesta sin registros reconocibles');
   return {raw,endpoint:url};
  }catch(err){attempts.push(`${new URL(url).pathname.split('/').pop()}: ${err?.name==='AbortError'?'tiempo de espera':String(err?.message||err).slice(0,100)}`)}
  finally{clearTimeout(timer)}
 }
 throw new Error(attempts.join('; '));
}
// UNA fuente oficial para las ocho provincias, sin inventar eventos, fechas ni gratuidad.
// Las fechas de inscripción no son necesariamente fechas de celebración; se excluyen.
function andaluciaRows(raw){
 const standard=records(raw);
 if(standard.length)return standard;
 for(const path of [raw?.hits?.hits,raw?.result?.items,raw?.result?.results,raw?.result?.data,raw?.response?.results,raw?.data?.items]){
  if(Array.isArray(path))return path;
 }
 return [];
}
function andaluciaObjects(raw){
 return andaluciaRows(raw).map(r=>{
  const e=r?._source?.data||r?._source||r?.fields||r?.properties?.data||r?.properties||r?.data||r;
  return e&&typeof e==='object'&&!Array.isArray(e)?e:{};
 });
}
function andaluciaValue(e,names){
 const normalized=new Map(Object.entries(e||{}).map(([k,v])=>[norm(k).replace(/[^a-z0-9]/g,''),v]));
 for(const k of names){const v=normalized.get(norm(k).replace(/[^a-z0-9]/g,''));if(v!==undefined&&v!==null&&v!=='')return v;}
 return '';
}
const ANDALUCIA_PROVINCES=['Almería','Cádiz','Córdoba','Granada','Huelva','Jaén','Málaga','Sevilla'];
const ANDALUCIA_CODES={'04':'Almería','11':'Cádiz','14':'Córdoba','18':'Granada','21':'Huelva','23':'Jaén','29':'Málaga','41':'Sevilla'};
function andaluciaProvince(raw){
 const value=tidy(raw);const n=norm(value);
 if(ANDALUCIA_CODES[value])return ANDALUCIA_CODES[value];
 const exact=ANDALUCIA_PROVINCES.find(p=>norm(p)===n);
 return exact||'';
}
function andaluciaEvents(raw,from,to,source,requestedProvince,d){
 const out=[];const items=andaluciaObjects(raw);d.received=items.length;
 d.fields=[...new Set(items.slice(0,8).flatMap(e=>Object.keys(e)))].slice(0,60).join(', ');
 d.missingEventDate=0;d.registrationDatesOnly=0;d.unknownProvince=0;
 for(const e of items){
  const val=(...keys)=>andaluciaValue(e,keys);
  const title=tidy(val('titulo','título','title','nombre','denominacion','denominación','nombre_evento','nombreActividad'));
  if(!title){d.missingTitle++;continue;}
  // No utilizar start_date_registration / end_date_registration: plazos de inscripción.
  const start=isoDate(val('fecha_inicio','fechaInicio','fechainicio','fecha_de_inicio','startDate','start_date','fecha_celebracion','event_start_date','fecha','inicio','date','f_inicio','fechaDesde'));
  const end=isoDate(val('fecha_fin','fechaFin','fechafin','fecha_de_fin','endDate','end_date','event_end_date','fin','f_fin','fechaHasta'));
  if(!start){d.missingDate++;d.missingEventDate++;if(val('start_date_registration','end_date_registration'))d.registrationDatesOnly++;continue;}
  if(start>to||(end||start)<from){d.outOfRange++;continue;}
  const location=e.ubicacion||e.location||e.lugar||{};
  const loc=typeof location==='object'&&location?location:{};
  const locAddress=typeof loc.address==='object'&&loc.address?loc.address:{};
  const city=tidy(val('municipio','localidad','poblacion','ciudad','municipality','nombreMunicipio','nombreLocalidad','town')||get(loc,['municipio','municipality','localidad','addressLocality','city','town'])||get(locAddress,['addressLocality','municipio','city']));
  const provinceRaw=val('provincia','nombreProvincia','nombre_provincia','province','provinciaNombre','province_code')||get(loc,['provincia','province','addressRegion'])||get(locAddress,['addressRegion','province']);
  const province=andaluciaProvince(provinceRaw);
  if(!province){d.unknownProvince++;d.missingPlace++;continue;}
  if(norm(province)!==norm(requestedProvince)){d.wrongProvince++;continue;}
  if(!city)d.missingPlace++;
  const linkValue=val('more_info_url','moreInfoUrl','url','enlace','enlace_evento','urlEvento','url_actividad','enlace_al_contenido','web','link','contentUrl','urlDetalle','url_detalle');
  const url=secureLink(linkValue);
  if(!url){d.missingLink++;continue;}
  const desc=tidy(val('descripcion','descripción','description','resumen','contenido','detalle'));
  const freeFlag=val('gratuito','gratuita','es_gratuito','esGratuito','freeAdmission','gratis');
  const hasFlag=freeFlag!=='';
  const cost=hasFlag?freeFlag:val('cost','precio','precioEntrada','precio_entrada','coste','tarifa','importe');
  const status=classify(cost,desc,title,hasFlag);
  const place=tidy(val('espacio','lugar_celebracion','lugarCelebracion','espacioNombre','nombreLugar','direccion','dirección','recinto')||get(loc,['nombre','name','lugar','direccion','address'])||get(locAddress,['streetAddress']))||city;
  const time=tidy(val('hora','hora_inicio','horaInicio','horario')).slice(0,36);
  const kinds=kindsFor(title,desc,tidy(val('categoria','categoría','tipo','tematica','temática')));
  out.push({title,start:start<from?from:start,end:end||'',city,province,place,time,kind:kinds[0],kinds,description:desc,source,url,freeType:status==='condicional'?'condicional':'confirmada',status});
  d.classified[status]++;d.accepted++;
 }
 return out;
}
async function readAndalucia(){
 const base='https://datos.juntadeandalucia.es/api/v0/schedule/all?format=';
 const attempts=[];
 for(const fmt of ['json','csv']){
  try{
   const dl=await readJob({parser:'andalucia-open-data',url:base+fmt,csv:fmt==='csv',allowEmpty:true});
   const items=andaluciaRows(dl.raw);
   // Una fuente que no devuelve registros reconocibles no se considera consulta satisfactoria.
   if(!items.length)throw Error('Respuesta sin registros reconocibles');
   return {...dl,format:fmt};
  }catch(e){attempts.push(fmt+': '+String(e?.message||e).slice(0,120));}
 }
 throw Error('La Junta no entregó registros reconocibles: '+attempts.join(' | '));
}

// Andalucía: proyección de SOLO LECTURA de los registros originales en D1.
// Clasificación editorial separada de la recolección. Los plazos de inscripción
// se tratan como fechas a verificar y nunca se declara gratuito por silencio.
export async function readAndaluciaD1(db,from,to,province,d){
 if(!db||typeof db.prepare!=='function')throw Error('Falta el binding ACTIVIDADES_DB');
 // La vista de toda Andalucía incluye registros sin provincia declarada.
 // En vistas provinciales nunca atribuimos una ficha sin provincia a una provincia concreta.
 const regional=norm(province)==='andalucia';
 const provinceName=regional?'':andaluciaProvince(province);
 if(!regional&&!provinceName)return [];
 const sql=`
  SELECT e.evento_id,e.titulo,e.descripcion_html,e.tematica,e.categoria,
         e.precio_original,e.nombre_localidad,e.nombre_provincia,
         e.lugar_celebracion,e.enlace_contenido,
         s.fecha_inicio,s.fecha_fin,s.hora_inicio,
         e.datos_originales_json
  FROM sesiones s JOIN eventos e
    ON s.fuente_clave=e.fuente_clave AND s.evento_id=e.evento_id
  WHERE s.fuente_clave='junta-andalucia-agenda'
    ${regional?'':'AND e.nombre_provincia=? COLLATE NOCASE'}
    AND substr(s.fecha_inicio,1,10)<=?
    AND substr(COALESCE(NULLIF(s.fecha_fin,''),s.fecha_inicio),1,10)>=?
  ORDER BY s.fecha_inicio,e.evento_id LIMIT 1500`;
 const query=db.prepare(sql);
 const result=regional?await query.bind(to,from).all():await query.bind(provinceName,to,from).all();
 const rows=result?.results||[];
 d.received=rows.length;d.sourceFormat='D1';d.endpoint='D1:apanate-actividades';
 const out=[],seen=new Set();
 for(const row of rows){
  const title=tidy(row.titulo),start=isoDate(row.fecha_inicio),end=isoDate(row.fecha_fin);
  if(!title){d.missingTitle++;continue;}
  if(!start){d.missingDate++;continue;}
  if(start>to||(end||start)<from){d.outOfRange++;continue;}
  const raw=(()=>{try{return JSON.parse(row.datos_originales_json||'{}')}catch{return {}}})();
  const desc=htmlText(row.descripcion_html||raw.description||'').slice(0,700);
  const city=tidy(row.nombre_localidad);
  const declaredProvince=tidy(row.nombre_provincia);
  const url=secureLink(row.enlace_contenido||raw.url||raw.more_info_url||raw.link);
  if(!city)d.missingPlace++;
  if(!url)d.missingLink++;
  const key=String(row.evento_id)+'|'+start;
  if(seen.has(key))continue;
  seen.add(key);
  const price=priceSignal(row.precio_original||raw.cost||'',false);
  const status=price==='free'?'gratis':price==='paid'?'pago':'pendiente';
  const kinds=kindsFor(title,desc,tidy(row.categoria||row.tematica||''));
  const warnings=[];
  if(!city)warnings.push('Municipio no indicado');
  if(!declaredProvince)warnings.push('Provincia no indicada');
  if(!url)warnings.push('Sin enlace individual');
  if(status==='pendiente')warnings.push('Precio no confirmado');
  out.push({title,start:start<from?from:start,end:end||'',
   city:city||'',province:declaredProvince||'Andalucía · Provincia no indicada',
   place:tidy(row.lugar_celebracion)||'',time:tidy(row.hora_inicio||raw.schedule||'').slice(0,36),
   kind:kinds[0],kinds,description:desc,source:'Junta de Andalucía · Agenda de eventos (D1)',
   url,missingOfficialLink:!url,missingData:warnings,
   freeType:status==='gratis'?'confirmada':'pendiente',status});
  d.classified[status]++;d.accepted++;
 }
 return out;
}

// CASTILLA Y LEÓN: consulta de solo lectura a los registros ya importados en D1.
// No se requiere enlace ni precio conocido para mostrar una actividad.
// Se conserva el valor original y no se inventan ni municipios ni URLs.
export async function readCastillaD1(db,from,to,province,d){
 if(!db||typeof db.prepare!=='function')throw Error('Falta el binding ACTIVIDADES_DB');
 const provinces=REGIONS.cyl.split('|');
 const provinceName=provinces.find(p=>norm(p)===norm(province));
 if(!provinceName)return [];
 const response=await db.prepare(`
  SELECT e.evento_id,e.titulo,e.descripcion_html,e.tematica,e.categoria,
         e.precio_original,e.nombre_localidad,e.nombre_provincia,
         e.lugar_celebracion,e.enlace_contenido,e.datos_originales_json,
         s.fecha_inicio,s.fecha_fin,s.hora_inicio
  FROM sesiones s JOIN eventos e
    ON s.fuente_clave=e.fuente_clave AND s.evento_id=e.evento_id
  WHERE s.fuente_clave='jcyl-agenda-cultural'
    AND e.nombre_provincia=? COLLATE NOCASE
    AND s.fecha_inicio<=?
    AND COALESCE(NULLIF(s.fecha_fin,''),s.fecha_inicio)>=?
  ORDER BY s.fecha_inicio,e.evento_id LIMIT 750
 `).bind(provinceName,to,from).all();
 const rows=response?.results||[];
 d.received=rows.length;d.sourceFormat='D1';d.endpoint='D1:apanate-actividades';
 const out=[],seen=new Set();
 for(const row of rows){
  const title=tidy(row.titulo),start=isoDate(row.fecha_inicio),end=isoDate(row.fecha_fin);
  if(!title){d.missingTitle++;continue;}
  if(!start){d.missingDate++;continue;}
  if(start>to||(end||start)<from){d.outOfRange++;continue;}
  const id=String(row.evento_id)+'|'+start;
  if(seen.has(id))continue;
  seen.add(id);
  const desc=htmlText(row.descripcion_html||'').slice(0,700);
  const city=tidy(row.nombre_localidad);
  const place=tidy(row.lugar_celebracion);
  if(!city&&!place)d.missingPlace++;
  const url=secureLink(row.enlace_contenido);
  if(!url)d.missingLink++;
  const signal=priceSignal(row.precio_original,false);
  const status=signal==='free'?'gratis':signal==='paid'?'pago':'pendiente';
  const kinds=kindsFor(title,desc,tidy(row.categoria||row.tematica||''));
  out.push({title,start:start<from?from:start,end:end||'',
   city:city||'Localidad no indicada',province:provinceName,
   place:place||'Lugar por confirmar',time:tidy(row.hora_inicio).slice(0,36),
   kind:kinds[0],kinds,description:desc,
   source:'Castilla y León · Agenda cultural (D1)',url,
   missingOfficialLink:!url,freeType:status==='gratis'?'confirmada':'pendiente',status});
  d.classified[status]++;d.accepted++;
 }
 return out;
}

// SEVILLA - fuentes oficiales HTML independientes de la Junta y de D1.
// No suponemos gratuidad, municipio ni fecha. Sin datos contrastables no publicamos.
// Esta lectura no escribe en D1 ni interfiere con el importador.
const SEVILLA_MONTHS={enero:1,febrero:2,marzo:3,abril:4,mayo:5,junio:6,julio:7,agosto:8,septiembre:9,setiembre:9,octubre:10,noviembre:11,diciembre:12};
function sevillaDates(txt){
 const values=[];
 // Priorizar fechas ISO declaradas en marcado HTML o en el contenido de las fichas.
 const iso=/(20\d\d)-(0[1-9]|1[012])-([012]\d|3[01])/g;
 for(const m of String(txt||'').matchAll(iso))values.push(m[0]);
 for(const m of String(txt||'').matchAll(/\b(\d{1,2})\s+de\s+(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre)\s+de\s+(20\d{2})\b/gi)){
  const day=Number(m[1]),month=SEVILLA_MONTHS[norm(m[2])];
  const date=`${m[3]}-${String(month).padStart(2,'0')}-${String(day).padStart(2,'0')}`;
  if(new Date(date+'T00:00:00Z').toISOString().slice(0,10)===date)values.push(date);
 }
 return [...new Set(values)];
}
function sevillaAbsolute(href,base,allowedHost){
 try{const u=new URL(String(href||'').replace(/&amp;/g,'&'),base);
  if(u.protocol!=='https:'||u.hostname!==allowedHost||!u.pathname.startsWith('/'))return '';
  u.hash='';return u.href;
 }catch{return ''}
}
function sevillaCandidates(html,job){
 const out=[],seen=new Set();
 const host=new URL(job.url).hostname;
 const pattern=job.parser==='sevilla-icas'?/\/agenda\/[^?#/]+\/?$/:/\/agenda-de-la-provincia\/[^?#/]+\/?$/;
 const tag=/<a\b[^>]*\bhref\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
 for(const m of String(html||'').matchAll(tag)){
  const url=sevillaAbsolute(m[1],job.url,host);
  if(!url||!pattern.test(new URL(url).pathname)||seen.has(url))continue;
  const title=htmlText(m[2]).trim();
  if(title.length<5||title.length>230||/^(?:ver todos|agenda|calendario|ir al|siguiente|anterior|volver|visitar web)$/i.test(title))continue;
  seen.add(url);
  const neighbor=htmlText(String(html).slice((m.index||0)+m[0].length,(m.index||0)+m[0].length+360));
  const locality=job.parser==='sevilla-diputacion'?neighbor.match(/Municipio\s*,\s*([^,]{2,70})\s*,\s*Temas/i)?.[1]||'':'';
  out.push({title,url,city:locality.trim()});
  if(out.length>=50)break;
 }
 return out;
}
function sevillaDetail(html,item,job,from,to){
 const body=String(html||'');
 // Los metadatos estructurados son preferibles a las fechas de publicación.
 const startMeta=body.match(/(?:itemprop=["']startDate["'][^>]*content=["']|["']startDate["']\s*:\s*["'])(20\d\d-\d\d-\d\d)/i)
  ||body.match(/(?:content=["']|datetime=["'])(20\d\d-\d\d-\d\d)[^"']*["'][^>]*itemprop=["']startDate["']/i);
 const endMeta=body.match(/(?:itemprop=["']endDate["'][^>]*content=["']|["']endDate["']\s*:\s*["'])(20\d\d-\d\d-\d\d)/i);
 // Contexto del bloque "Cuándo" (ICAS) o "Inicio" (Diputación), no toda la página:
 // fuera del bloque hay fechas de noticias y enlaces que NO son la actividad.
 const plain=htmlText(body).replace(/\s+/g,' ');
 const match=job.parser==='sevilla-icas'
  ?plain.match(/\bCu[aá]ndo\b\s*([^]{0,170}?)(?=\b(?:Espacio|Categor[ií]as|Venta de entradas|Web del Evento|Contacto|D[oó]nde)\b|$)/i)
  :plain.match(/\bInicio\s*:\s*([^]{0,130}?)(?=\b(?:Finalizaci[oó]n|HORA|Informaci[oó]n)\b|$)/i);
 const dates=sevillaDates(match?.[1]||'');
 const start=startMeta?.[1]||dates[0]||'';
 if(!start||start>to)return null;
 const endBlock=job.parser==='sevilla-diputacion'?plain.match(/\bFinalizaci[oó]n\s*:\s*([^]{0,85}?)(?=\b(?:HORA|Informaci[oó]n)\b|$)/i):null;
 const end=endMeta?.[1]||sevillaDates(endBlock?.[1]||'')[0]||dates[1]||'';
 if(end&&end<from)return null;
 if(!end&&start<from)return null;
 if(end&&end<start)return null;
 let city='';let place='';
 if(job.parser==='sevilla-icas'){
  city='Sevilla';
  const p=plain.match(/\bEspacio\s+(.{3,110}?)(?=\b(?:Categor[ií]as|Venta de entradas|Web del Evento|Contacto|Cu[aá]ndo)\b|$)/i);
  place=(p?.[1]||'').trim().slice(0,100);
 }else{
  // Nombre de municipio solo si está marcado en la ficha como enlace municipal.
  // No se asigna Sevilla capital a otros municipios de la provincia.
  const local=body.match(/<a\b[^>]*href=["'][^"']*\/municipios\/[^"']*["'][^>]*>([\s\S]*?)<\/a>/i)
   ||body.match(/<a\b[^>]*>([\s\S]*?)<\/a>\s*\/\s*<a\b[^>]*>\s*(?:Cultura|Deportes)/i);
  city=htmlText(local?.[1]||'').trim().slice(0,90)||item.city||'';
  if(!city){const crumb=plain.match(/Del\s+\d{1,2}[^/]{0,100}\/\s*([^/]{3,65})\s*\/\s*(?:Cultura|Deportes|Temas)/i);city=(crumb?.[1]||'').trim();}
  // Municipio desconocido: no inventar capital.
  if(!city)return null;
 }
 const title=item.title;
 if(/\b(?:convocatoria|subvenci[oó]n|licitaci[oó]n|plazo de inscripci[oó]n|resoluci[oó]n)\b/i.test(title))return null;
 const priceText=plain.match(/(?:entrada\s+gratuita|entrada\s+libre|acceso\s+gratuito|gratuito|gratis|entradas?\s+desde\s+\d+[.,]?\d*\s*€|precio\s*:\s*\d+[.,]?\d*\s*€)/i)?.[0]||'';
 const signal=priceSignal(priceText,false);
 const status=signal==='free'?'gratis':signal==='paid'?'pago':'pendiente';
 const kinds=kindsFor(title,plain.slice(0,450),'cultura');
 return {title,start,end,city,province:'Sevilla',place:place||city,time:'',kind:kinds[0],kinds,
  description:`Agenda oficial · ${job.name}. Precio ${status==='pendiente'?'por confirmar':'indicado en la fuente'}.`,
  source:job.name,url:item.url,freeType:status==='gratis'?'confirmada':'pendiente',status};
}
export async function readSevillaAgenda(job,from,to,province,d){
 // ICAS es exclusivamente Sevilla capital; Diputación tiene municipios de toda la provincia.
 if(norm(province)!=='sevilla')return [];
 const html=await (await fetchTimed(job.url,'text/html',12000)).text();
 const candidates=sevillaCandidates(html,job);
 d.received=candidates.length;d.accepted=0;d.outOfRange=0;d.missingDate=0;d.missingPlace=0;
 d.sourceFormat='HTML';d.endpoint=job.url;
 if(!candidates.length)throw Error('La agenda oficial no presenta enlaces a fichas reconocibles; revisar el lector.');
 const results=[];
 // Límite para que una fuente lenta no bloquee todas las agendas.
 for(let i=0;i<Math.min(candidates.length,24);i+=6){
  const batch=await Promise.all(candidates.slice(i,i+6).map(async item=>{
   try{const detail=await (await fetchTimed(item.url,'text/html',9000)).text();
    return sevillaDetail(detail,item,job,from,to);
   }catch{return null}
  }));
  for(const event of batch){if(event){results.push(event);d.classified[event.status]++;d.accepted++;}}
 }
 return results;
}

// Consultar primero fechas vigentes. Si falla la consulta filtrada, usar
// alternativas conservando la comprobación estricta del municipio y período.
// Las páginas vacías terminan la paginación sin marcar fallo.
// Conservar SIEMPRE la primera respuesta con registros, aunque todos se descarten:
// un 0 en actividades aceptadas no equivale a un 0 recibido de la fuente.
// La consulta antigua se mantiene como alternativa para evitar regresiones.
async function readDibaMunicipal(job,from,to){
 const base='https://do.diba.cat/api/dataset/actesturisme_ca';
 const attempts=[];
 const queries=[
  {name:'fecha vigente',path:`camp-rel_municipis-like/${job.dibaCode}/camp-data_fi-greaterequal/${from}/ord-data_fi/asc`,paged:true},
  {name:'municipio sin filtro (original)',path:`camp-rel_municipis-like/${job.dibaCode}`,paged:false},
  {name:'municipio alternativo (original)',path:`camp-municipi_nom/${encodeURIComponent(job.municipio)}`,paged:false},
  {name:'municipio ordenado',path:`camp-rel_municipis-like/${job.dibaCode}/ord-data_fi/desc`,paged:true}
 ];
 const perPage=150,maxPages=4;
 let best=null,successfulQueries=0,failedQueries=0;
 for(let index=0;index<queries.length;index++){
  const query=queries[index],merged=[];let failure='',pages=0,complete=false;
  for(let page=0;page<(query.paged?maxPages:1);page++){
   const start=page*perPage+1,end=start+perPage-1;
   const url=`${base}/format/json/pag-ini/${start}/pag-fi/${end}/${query.path}`;
   try{
    const chunk=await readJob({parser:'municipal-barcelona',url,allowEmpty:true});
    const rows=municipalRecords(chunk.raw);
    merged.push(...rows);pages++;
    if(rows.length<perPage){complete=true;break;}
   }catch(error){failure=String(error?.message||error).slice(0,120);break;}
  }
  const usable=merged.some(row=>{
   const e=row?.properties||row?.fields||row;
   if(!e||!dibaMunicipalityMatches(e,job))return false;
   const first=isoDate(fieldValue(e,[/^datainici$/]));
   const last=isoDate(fieldValue(e,[/^datafi$/]))||first;
   return !!first&&first<=to&&last>=from;
  });
  if(pages)successfulQueries++;
  if(failure)failedQueries++;
  attempts.push(`${query.name}: ${merged.length} recibido(s)${failure?'; '+failure:''}`);
  // Guardar evidencia de la fuente aunque los filtros locales descarten todo.
  if(merged.length&&(!best||merged.length>best.raw.length)){
   best={raw:merged,endpoint:`${base}/${query.path}`,pages,partial:!complete||!!failure,
    warning:failure,queryFallback:index>0};
  }
  if(usable){
   return {raw:merged,endpoint:`${base}/${query.path}`,pages,partial:!complete||!!failure,
    warning:failure,queryFallback:index>0,sourceAttempts:attempts,failedQueries};
  }
 }
 if(best)return {...best,sourceAttempts:attempts,failedQueries,noValidDibaEvents:true};
 // Una consulta que responde vacía no es un error de red. Diagnosticarla como tal.
 if(successfulQueries)
  return {raw:[],endpoint:base,pages:0,partial:failedQueries>0,warning:failedQueries?'Algunas consultas fallaron; ver sourceAttempts':'Todas las consultas respondieron sin registros',sourceAttempts:attempts,failedQueries};
 throw new Error(attempts.join(' | ').slice(0,500));
}
async function readMunicipalBarcelona(job,from,to){
 if(job.municipalCsvUrl){
  try{
   const csv=await readJob({parser:'municipal-barcelona',csv:true,url:job.municipalCsvUrl});
   // Usar solo campos reales; nunca atribuir a la fuente municipal
   // nombres de la API provincial ni inventar URL de actividad.
   const fields=Object.keys(municipalRecords(csv.raw)[0]||{});
   const normalized=fields.map(norm).map(x=>x.replace(/[^a-z0-9]/g,''));
   const hasDate=normalized.some(x=>/^(datainici|datainicial|inicievent|startdate|fecha.*inicio)$/.test(x));
   const hasTitle=normalized.some(x=>/^(titol|titolactivitat|nomactivitat|nomacte|activitat|denominacio|nom|title|descripcio)$/.test(x));
   if(hasDate&&hasTitle){
    const preview={received:0,missingTitle:0,missingDate:0,outOfRange:0,missingPlace:0,wrongProvince:0,missingLink:0,accepted:0,classified:{gratis:0,condicional:0,pendiente:0,pago:0}};
    const parsed=municipalBarcelonaEvents(csv.raw,from,to,{...job,hospitaletCsv:true},preview);
    if(parsed.length)return {...csv,municipalCsv:true};
   }
  }catch(_){ /* La fuente municipal puede cambiar: conservar alternativa provincial. */ }
 }
 return readDibaMunicipal(job,from,to);
}
function json(data,status=200){return new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'public, max-age=180, s-maxage=600','x-content-type-options':'nosniff'}})}
// Snapshot externo de captación. Activación explícita: no sustituye D1 ni las fuentes existentes.
export async function readSevillaSnapshot(assets,request,from,to,d){
 if(!assets||typeof assets.fetch!=='function')throw Error('Falta el binding ASSETS');
 const url=new URL('/planes-gratis/datos-sevilla.json',request.url);
 const res=await assets.fetch(new Request(url));
 if(!res.ok)throw Error('No hay snapshot Sevilla aprobado: HTTP '+res.status);
 const doc=await res.json();
 const validDate=v=>typeof v==='string'&&/^20\d{2}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
 if(doc.version!==1||!Array.isArray(doc.events)||!Array.isArray(doc.window)||!doc.window.every(validDate))throw Error('Snapshot Sevilla inválido');
 const age=Date.now()-Date.parse(doc.generated);
 if(!Number.isFinite(age)||age< -300000||age>72*3600000)throw Error('Snapshot Sevilla caducado o sin fecha válida');
 d.received=doc.events.length;d.sourceFormat='JSON';d.endpoint=url.pathname;
 d.paginationPartial=doc.window[0]>from||doc.window[1]<to;
 const events=[];
 for(const raw of doc.events){
  const title=tidy(raw.title),city=tidy(raw.city),link=secureLink(raw.url),start=raw.start,end=raw.end||start,status=raw.status;
  if(raw.source_reuse!=='approved'||raw.availability==='revisar'||!title||!link||norm(city)!=='sevilla'||norm(raw.province)!=='sevilla'||!validDate(start)||!validDate(end)||end<start||!['gratis','condicional','pendiente','pago'].includes(status))continue;
  if(start>to||end<from){d.outOfRange++;continue;}
  const place=tidy(raw.place),source=tidy(raw.source),kinds=kindsFor(title,'','cultura');
  events.push({title,start,end,city:'Sevilla',province:'Sevilla',place,time:tidy(raw.time),kind:kinds[0],kinds,status,
   freeType:status==='gratis'?'confirmada':status==='condicional'?'condicional':'pendiente',
   source,url:link,description:'Actividad captada de la fuente indicada. Consulta posibles cambios, horarios e inscripción.'});
  d.accepted++;d.classified[status]++;
 }
 return events;
}
// Captación semanal en la misma D1 del importador. La licencia de los
// contenidos no se confunde con los datos factuales de una actividad.
// "review" no autoriza a republicar textos, imágenes ni bases de datos completas:
// sólo proyectamos nombre, fechas, horario, lugar, precio, fuente y enlace.
// No se amplía aquí la captación ni se habilita la minería de prensa reservada.
// Portal oficial Junta: https://www.juntadeandalucia.es/informacion/legal.html
// CC BY 3.0 para textos de titularidad de la Junta; sólo datos esenciales de
// programas institucionales (no imágenes, textos descriptivos ni marcas).
const JUNTA_ATTRIBUTION='Información obtenida del Portal de la Junta de Andalucía';
const JUNTA_LICENSE='https://creativecommons.org/licenses/by/3.0/';
function juntaProgramLicense(raw){
 try{
  const u=new URL(raw.url);
  if(u.protocol!=='https:'||u.hostname!=='www.juntadeandalucia.es')return false;
  return raw.source_id==='junta-navidad' && /^\/organismos\/culturapatrimoniohistoricoydeporte\/areas\/cultura\/museos-arte\/programacion-actividades\/paginas\/programacion-navidad-20\d\d\.html$/.test(u.pathname) ||
   raw.source_id==='museos-dic' && /^\/sites\/default\/files\/inline-files\/20\d\d\/\d\d\//.test(u.pathname) && /programaci[oó]n.*museos.*conjuntos/i.test(decodeURIComponent(u.pathname));
 }catch{return false}
}
function validCaptureDate(v){
 return typeof v==='string'&&/^20\d{2}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
}
export async function readSevillaD1(db,from,to,d){
 if(!db||typeof db.prepare!=='function')throw Error('Falta el binding ACTIVIDADES_DB');
 const results=await db.prepare(`SELECT clave, estado, reutilizacion, datos FROM sevilla_captacion
 WHERE ciudad=? COLLATE NOCASE AND inicio<=? AND fin>=?
 AND reutilizacion IN ('approved','review')
 ORDER BY inicio,clave LIMIT 1000`).bind('Sevilla',to,from).all();
 const rows=results?.results||[];
 d.received=rows.length;d.sourceFormat='D1';d.endpoint='D1:apanate-actividades/sevilla_captacion';d.pendingReuse=0;d.pendingAvailability=0;d.factualOnly=0;
 const out=[];
 for(const row of rows){
  let raw;try{raw=JSON.parse(row.datos)}catch{continue}
  if(!raw||typeof raw!=='object'||!['review','approved'].includes(row.reutilizacion)||!['review','approved'].includes(raw.source_reuse))continue;
  const junta=juntaProgramLicense(raw);
  if(raw.availability==='revisar'||raw.exclusion){d.pendingAvailability++;continue;}
  const title=tidy(raw.title),city=tidy(raw.city),url=secureLink(raw.url),start=raw.start,end=raw.end||start,status=raw.status;
  if(!title||!url||norm(city)!=='sevilla'||norm(raw.province)!=='sevilla'||!validCaptureDate(start)||!validCaptureDate(end)||end<start||!['gratis','condicional','pendiente','pago'].includes(status))continue;
  if(start>to||end<from){d.outOfRange++;continue;}
  // Diario/ABC: hechos anotados manualmente, no resultados de minería de prensa.
  // Los registros con enlaces directos a organizadores conservan su procedencia.
  const host=new URL(url).hostname.toLowerCase();
  const press=/^(?:.*\.)?(?:diariodesevilla\.es|abc\.es)$/.test(host);
  if(press&&raw.extraction!=='manual_verified'){d.pendingReuse++;continue;}
  // Lagoh devolvía páginas permanentes como eventos 2024–2029; no son sesiones.
  if(raw.source_id==='lagoh'&&(Date.parse(end)-Date.parse(start))/86400000>366)continue;
  const place=tidy(raw.place),source=tidy(raw.source),kinds=kindsFor(title,'','cultura');
  const ev={title,start,end,city:'Sevilla',province:'Sevilla',place,time:tidy(raw.time),kind:kinds[0],kinds,status,
   freeType:status==='gratis'?'confirmada':status==='condicional'?'condicional':'pendiente',
   source,url,description:'Consulta en la fuente original las fechas, el precio, la disponibilidad y la inscripción.',
   ...(junta?{reuseAttribution:JUNTA_ATTRIBUTION,reuseLicense:JUNTA_LICENSE}:{})};
  // El mismo anuncio individual del Alamillo puede tener título corto y largo.
  // Nunca se aplica por URL a PDFs, listados o páginas con varios eventos.
  if(/^alamillo(?:-|$)/.test(raw.source_id||'')&&out.some(e=>e.url===url&&e.start===start&&e.time===ev.time))continue;
  out.push(ev);d.accepted++;d.classified[status]++;
  if(row.reutilizacion==='review'&&!junta)d.factualOnly++;
 }
 return out;
}
// Regional capture: same D1 binding, read-only and province-scoped.
function valencianaProvince(v){return ['Alicante','Castellón','Valencia'].find(x=>norm(x)===norm(v))||'';}
function valencianaCity(v){
 const n=norm(v);return ({'alacant':'alicante','alacant/alicante':'alicante','castello':'castellon de la plana','castellon':'castellon de la plana','castello de la plana':'castellon de la plana','castello de la plana/castellon de la plana':'castellon de la plana','elx':'elche','elx/elche':'elche','valencia/valencia':'valencia'})[n]||n;
}
export async function readValencianaD1(db,from,to,province,d){
 if(!db||typeof db.prepare!=='function')throw Error('Falta el binding ACTIVIDADES_DB');
 const p=valencianaProvince(province);if(!p)return [];
 const result=await db.prepare(`SELECT datos,ultima_vista FROM valenciana_captacion
 WHERE provincia=? COLLATE NOCASE AND inicio<=? AND fin>=? AND cancelada=0 ORDER BY inicio,clave LIMIT 2000`).bind(p,to,from).all();
 const rows=result?.results||[];
 d.received=rows.length;d.sourceFormat='D1';d.endpoint='D1:apanate-actividades/valenciana_captacion';
 const out=[];
 for(const r of rows){
  let x;try{x=JSON.parse(r.datos)}catch{continue}
  if(!x||x.cancelled||valencianaProvince(x.province)!==p)continue;
  const title=tidy(x.title),city=tidy(x.city),url=secureLink(x.url),start=x.start,end=x.end||start,status=x.status;
  if(!title||!city||!url||!validCaptureDate(start)||!validCaptureDate(end)||end<start||!['gratis','condicional','pago','pendiente'].includes(status))continue;
  if(start>to||end<from){d.outOfRange++;continue;}
  const scheduleType=['programa','recurrente','sesion'].includes(x.schedule_type)?x.schedule_type:'';
  // Una periodicidad contrastada limita la coincidencia a los días reales.
  if(scheduleType==='recurrente'&&Array.isArray(x.weekdays)&&x.weekdays.length&&x.weekdays.every(n=>Number.isInteger(n)&&n>=0&&n<=6)){
   const first=start>from?start:from,last=end<to?end:to;
   let matches=false;for(let t=Date.parse(first);t<=Date.parse(last);t+=86400000){if(x.weekdays.includes((new Date(t).getUTCDay()+6)%7)){matches=true;break;}}
   if(!matches){d.outOfRange++;continue;}
  }
  const place=tidy(x.place),source=tidy(x.source),kinds=kindsFor(title,'','cultura');
  const actualizacion=String(r.ultima_vista||'').slice(0,10);
  out.push({title,city,province:p,start,end,place,time:tidy(x.time),url,source,kind:kinds[0],kinds,status,scheduleType,
   freeType:status==='gratis'?'confirmada':status==='condicional'?'condicional':'pendiente',
   description:(scheduleType==='programa'?'Programa de actividades; el intervalo no significa que haya sesiones todos los días. Consulta cada fecha en origen. ':scheduleType==='recurrente'?'Plan de larga duración o recurrente; confirma días concretos, reservas y horario. ':'')+'Consulta fecha, precio, disponibilidad y posibles cambios en la fuente original.'+(validCaptureDate(actualizacion)?' Última captación: '+actualizacion+'.':'')+(x.source_id==='ivc'?' Fuente de datos: Institut Valencià de Cultura, CC BY.':'')});
  d.accepted++;d.classified[status]++;
 }
 try{
  const info=await db.prepare('SELECT fuente,datos,actualizacion FROM valenciana_fuentes').all();
  d.captureSources=(info?.results||[]).map(r=>{let v;try{v=JSON.parse(r.datos)}catch{return null}return {id:r.fuente,status:v.status,count:v.count,updated:r.actualizacion};}).filter(Boolean);
  d.paginationPartial=d.captureSources.some(x=>x.status!=='ok')||rows.length===2000;
 }catch{d.paginationPartial=true;}
 return out;
}
export async function readMalagaD1(db,from,to,d){
 const query=await db.prepare(`SELECT datos,ultima_vista FROM malaga_captacion
 WHERE inicio<=? AND fin>=? AND ultima_vista>=date('now','-14 days')
 ORDER BY inicio,clave LIMIT 2000`).bind(to,from).all();
 const rows=query?.results||[],out=[];
 d.endpoint='D1:malaga_captacion';d.received=rows.length;d.sourceFormat='D1';d.paginationPartial=rows.length===2000;
 for(const row of rows){
  let x;try{x=JSON.parse(row.datos)}catch{continue}
  if(!x||x.province!=='Málaga'||!validCaptureDate(x.start)||!validCaptureDate(x.end)||x.end<x.start)continue;
  const title=tidy(x.title),city=tidy(x.city),url=secureLink(x.url),status=x.status;
  if(!title||!city||!url||!['gratis','condicional','pago','pendiente'].includes(status))continue;
  const first=x.start>from?x.start:from,last=x.end<to?x.end:to;
  let match=false;
  for(let t=Date.parse(first);t<=Date.parse(last);t+=86400000){
   const day=new Date(t);
   if(x.exclude?.includes(day.toISOString().slice(0,10)))continue;
   if(!x.weekdays?.length||x.weekdays.includes((day.getUTCDay()+6)%7)){match=true;break;}
  }
  if(!match)continue;
  const kinds=kindsFor(title,'','cultura'),scheduleType=x.schedule_type;
  const note=scheduleType==='recurrente'?'Visita habitual. Confirma la apertura en festivos. ':scheduleType==='programa'?'Consulta los días y sesiones en origen. ':'';
  out.push({title,city,province:'Málaga',start:x.start,end:x.end,place:tidy(x.place||''),time:tidy(x.time||''),url,
   source:tidy(x.source).startsWith('capital-')?'Ayuntamiento de Málaga':tidy(x.source),kind:kinds[0],kinds,status,scheduleType,
   freeType:status==='gratis'?'confirmada':status==='condicional'?'condicional':'pendiente',
   description:note+tidy(x.price||'')});
  d.accepted++;d.classified[status]++;
 }
 return out;
}
export async function readCadizD1(db,from,to,d){
 const query=await db.prepare(`SELECT datos,ultima_vista FROM cadiz_captacion
 WHERE inicio<=? AND fin>=?
 ORDER BY inicio,clave LIMIT 2000`).bind(to,from).all();
 const rows=query?.results||[],out=[];
 d.endpoint='D1:cadiz_captacion';d.received=rows.length;d.sourceFormat='D1';d.paginationPartial=rows.length===2000;
 for(const row of rows){
  let x;try{x=JSON.parse(row.datos)}catch{continue}
  if(!x||x.province!=='Cádiz'||!validCaptureDate(x.start)||!validCaptureDate(x.end)||x.end<x.start)continue;
  const title=tidy(x.title),city=tidy(x.city),url=secureLink(x.url),status=x.status;
  if(!title||!city||!url||!['gratis','condicional','pago','pendiente'].includes(status))continue;
  const first=x.start>from?x.start:from,last=x.end<to?x.end:to;
  let match=false;
  for(let t=Date.parse(first);t<=Date.parse(last);t+=86400000){
   const day=new Date(t);
   if(x.exclude?.includes(day.toISOString().slice(0,10)))continue;
   if(!x.weekdays?.length||x.weekdays.includes((day.getUTCDay()+6)%7)){match=true;break;}
  }
  if(!match)continue;
  const kinds=kindsFor(title,'','cultura'),scheduleType=x.schedule_type;
  const note=scheduleType==='recurrente'?'Visita habitual. Confirma la apertura en festivos. ':scheduleType==='programa'?'Consulta los días y sesiones en origen. ':'';
  out.push({title,city,province:'Cádiz',start:x.start,end:x.end,place:tidy(x.place||''),time:tidy(x.time||''),url,
   source:tidy(x.source),kind:kinds[0],kinds,status,scheduleType,
   freeType:status==='pago'?'pago':status==='gratis'?'confirmada':status==='condicional'?'condicional':'pendiente',
   description:note+tidy(x.price||'')});
  d.accepted++;d.classified[status]++;
 }
 return out;
}
const inicioHuelva=[{"title":"Belén de la Fundación Cajasol","city":"Huelva","url":"https://www.huelvahoy.com/cultura/fundacion-cajasol-celebra-gozos-diciembre-actividades-todos-publicos/20261211202902409103.html","place":"El Comercial","time":"","price":"","status":"gratis","start":"2026-12-21","end":"2027-01-05","schedule_type":"programa","weekdays":[],"exclude":[],"source":"www.huelvahoy.com","province":"Huelva"},{"title":"Belén cofrade de las hermandades","city":"Huelva","url":"https://huelvatv.com/2026/12/un-belen-cofrade-reune-en-santa-fe-una-veintena-de-imagenes-de-la-semana-santa-h97b634cc33347b54/","place":"Santa Fe","time":"","price":"","status":"pendiente","start":"2026-12-21","end":"2027-01-04","schedule_type":"programa","weekdays":[],"exclude":[],"source":"huelvatv.com","province":"Huelva"},{"title":"Pista de hielo de Isla Chica","city":"Huelva","url":"https://www.huelva.cloud/agenda/pista-de-hielo-de-navidad-de-huelva-27-nov-2026","place":"Antiguo Estadio Colombino","time":"","price":"Consulta turnos y condiciones del material.","status":"gratis","start":"2026-12-21","end":"2027-01-06","schedule_type":"programa","weekdays":[],"exclude":[],"source":"www.huelvainformacion.es","province":"Huelva"},{"title":"Mercado de Navidad","city":"Huelva","url":"https://www.huelvainformacion.es/huelva/pista-hielo-isla-chica-plan-navidad-huelva_0_2008675966.html","place":"Plaza de las Monjas","time":"","price":"","status":"pendiente","start":"2026-12-21","end":"2026-12-22","schedule_type":"programa","weekdays":[],"exclude":[],"source":"www.huelvainformacion.es","province":"Huelva"},{"title":"Belén municipal","city":"Huelva","url":"https://navidad.huelva.es/es/belenes","place":"Patio del Ayuntamiento","time":"","price":"","status":"gratis","start":"2026-12-21","end":"2027-01-04","schedule_type":"programa","weekdays":[],"exclude":[],"source":"navidad.huelva.es","province":"Huelva"},{"title":"Belén de Playmobil","city":"Huelva","url":"https://navidad.huelva.es/es/belenes","place":"Santa Fe","time":"","price":"","status":"gratis","start":"2026-12-21","end":"2027-01-05","schedule_type":"programa","weekdays":[],"exclude":[],"source":"navidad.huelva.es","province":"Huelva"},{"title":"Belén del Perdón","city":"Huelva","url":"https://navidad.huelva.es/es/belenes","place":"Santa Teresa","time":"","price":"","status":"gratis","start":"2026-12-21","end":"2027-01-06","schedule_type":"programa","weekdays":[],"exclude":[],"source":"navidad.huelva.es","province":"Huelva"},{"title":"FLORA · exposición colectiva","city":"Huelva","url":"https://www.huelva.cloud/agenda/flora-diez-artistas-emergentes-en-espacio-0-3-dic","place":"Espacio 0","time":"","price":"","status":"gratis","start":"2026-12-21","end":"2027-01-15","schedule_type":"programa","weekdays":[],"exclude":[],"source":"espaciocerogaleria.es","province":"Huelva"},{"title":"En tierra de Roma · El metal de los césares","city":"Huelva","url":"https://www.juntadeandalucia.es/sites/default/files/inline-files/2026/11/Programaci%C3%B3n_Diciembre_2026_Museos_y_Conjuntos_def.pdf#page=26","place":"Museo de Huelva","time":"","price":"","status":"gratis","start":"2026-12-21","end":"2027-01-24","schedule_type":"programa","weekdays":[1,2,3,4,5,6],"exclude":["2026-12-24","2026-12-25","2026-12-31","2027-01-01","2027-01-06"],"source":"www.juntadeandalucia.es","province":"Huelva"},{"title":"Parque Estación Navidad","city":"Lepe","url":"https://teleonuba.es/la-tercera-edicion-del-parque-estacion-navidad-de-lepe-llega-con-propuestas-para-toda-la-familia/","place":"","time":"","price":"","status":"pendiente","start":"2026-12-21","end":"2027-01-02","schedule_type":"programa","weekdays":[],"exclude":[],"source":"teleonuba.es","province":"Huelva"},{"title":"Parque navideño","city":"Cartaya","url":"https://www.radiocartaya.es/cartaya-tv-mas-de-un-mes-de-fiestas-navidenas-en-cartaya-el-rompido-y-nuevo-portil/","place":"Pabellón de exposiciones","time":"","price":"","status":"pendiente","start":"2026-12-21","end":"2026-12-28","schedule_type":"programa","weekdays":[],"exclude":[],"source":"www.radiocartaya.es","province":"Huelva"},{"title":"NaviUmbría Park","city":"Punta Umbría","url":"https://www.diariodehuelva.es/provincia/punta-umbria-presenta-programacion-navidad/20261124124203342775.html","place":"","time":"","price":"","status":"pendiente","start":"2026-12-21","end":"2027-01-06","schedule_type":"programa","weekdays":[],"exclude":[],"source":"www.diariodehuelva.es","province":"Huelva"},{"title":"Parque Botánico José Celestino Mutis","city":"Palos de la Frontera","url":"https://www.diphuelva.es/Rabida/contenidos/Parque-Botanico-Jose-Celestino-Mutis","place":"La Rábida","time":"09:30–18:30","price":"","status":"gratis","start":"2026-12-21","end":"2027-03-20","schedule_type":"recurrente","weekdays":[1,2,3,4,5,6],"exclude":[],"source":"www.diphuelva.es","province":"Huelva"},{"title":"Paseo por el Muelle del Tinto","city":"Huelva","url":"https://andorreandoporelmundo.com/2019/11/que-visitar-ver-y-hacer-en-huelva-andalucia/","place":"","time":"","price":"","status":"gratis","start":"2026-12-21","end":"2027-03-20","schedule_type":"recurrente","weekdays":[],"exclude":[],"source":"andorreandoporelmundo.com","province":"Huelva"},{"title":"Centro de visitantes Anastasio Senra","city":"Huelva","url":"https://www.huelva.cloud/planes/con-ninos","place":"Marismas del Odiel","time":"","price":"","status":"gratis","start":"2026-12-21","end":"2027-03-20","schedule_type":"recurrente","weekdays":[],"exclude":[],"source":"www.huelva.cloud","province":"Huelva"},{"title":"Paseo por el barrio Reina Victoria","city":"Huelva","url":"https://turismo.huelva.es/rutas-y-monumentos/ruta-legado-britanico/barrio-reina-victoria/","place":"","time":"","price":"","status":"pendiente","start":"2026-12-21","end":"2027-03-20","schedule_type":"recurrente","weekdays":[],"exclude":[],"source":"turismo.huelva.es","province":"Huelva"},{"title":"Paseo Marismeño de El Rocío","city":"Almonte","url":"https://andorreandoporelmundo.com/2024/12/que-visitar-ver-y-hacer-en-el-rocio-huelva/","place":"","time":"","price":"","status":"gratis","start":"2026-12-21","end":"2027-03-20","schedule_type":"recurrente","weekdays":[],"exclude":[],"source":"andorreandoporelmundo.com","province":"Huelva"},{"title":"Centro de visitantes El Acebuche","city":"Almonte","url":"https://www.discoveringdonana.com/es/donana-info/centros-visitantes/","place":"","time":"","price":"","status":"gratis","start":"2026-12-21","end":"2027-03-20","schedule_type":"recurrente","weekdays":[],"exclude":[],"source":"www.discoveringdonana.com","province":"Huelva"},{"title":"Centro de visitantes La Rocina","city":"Almonte","url":"https://www.discoveringdonana.com/es/donana-info/centros-visitantes/","place":"","time":"","price":"","status":"gratis","start":"2026-12-21","end":"2027-03-20","schedule_type":"recurrente","weekdays":[],"exclude":[],"source":"www.discoveringdonana.com","province":"Huelva"},{"title":"Palacio del Acebrón","city":"Almonte","url":"https://turismodealmonte.es/tour-item/centro-de-visitantes-del-acebron/","place":"","time":"","price":"","status":"gratis","start":"2026-12-21","end":"2027-03-20","schedule_type":"recurrente","weekdays":[],"exclude":[],"source":"turismodealmonte.es","province":"Huelva"},{"title":"Visita guiada al centro histórico","city":"San Juan del Puerto","url":"https://turismo.sanjuandelpuerto.es/que-hacer/visitas-guiadas/","place":"","time":"","price":"Concertar visita","status":"condicional","start":"2026-12-21","end":"2027-03-20","schedule_type":"recurrente","weekdays":[],"exclude":[],"source":"turismo.sanjuandelpuerto.es","province":"Huelva"},{"title":"Visita guiada a las Salinas del Tinto","city":"San Juan del Puerto","url":"https://turismo.sanjuandelpuerto.es/que-hacer/visitas-guiadas/","place":"","time":"","price":"Concertar visita","status":"condicional","start":"2026-12-21","end":"2027-03-20","schedule_type":"recurrente","weekdays":[],"exclude":[],"source":"turismo.sanjuandelpuerto.es","province":"Huelva"},{"title":"Museo Vázquez Díaz","city":"Nerva","url":"https://www.andalucia.org/listing/museo-v%C3%A1zquez-d%C3%ADaz/15869102/","place":"","time":"","price":"","status":"gratis","start":"2026-12-21","end":"2027-03-20","schedule_type":"recurrente","weekdays":[],"exclude":[],"source":"www.andalucia.org","province":"Huelva"},{"title":"Enclave arqueológico de Turóbriga","city":"Aroche","url":"https://www.juntadeandalucia.es/aaiicc/agendaculturaldeandalucia/espacios/enclave-arqueologico-de-turobriga","place":"","time":"","price":"","status":"gratis","start":"2026-12-21","end":"2027-03-20","schedule_type":"recurrente","weekdays":[],"exclude":[],"source":"www.juntadeandalucia.es","province":"Huelva"},{"title":"Dolmen de Soto","city":"Trigueros","url":"https://www.ayto-trigueros.es/es/turismo-y-patrimonio/dolmen-de-soto/","place":"","time":"","price":"Visita libre gratuita. Guiada de pago.","status":"condicional","start":"2026-12-21","end":"2027-03-20","schedule_type":"recurrente","weekdays":[],"exclude":[],"source":"www.ayto-trigueros.es","province":"Huelva"},{"title":"Sendero deportivo de El Camaleón","city":"Lepe","url":"https://www.islantilla.es/sendero-deportivo-parque-el-camaleon/","place":"Islantilla","time":"","price":"","status":"pendiente","start":"2026-12-21","end":"2027-03-20","schedule_type":"recurrente","weekdays":[],"exclude":[],"source":"www.islantilla.es","province":"Huelva"},{"title":"Sendero del Río Piedras","city":"Cartaya","url":"https://www.cartaya.es/es/node/7425","place":"","time":"","price":"","status":"pendiente","start":"2026-12-21","end":"2027-03-20","schedule_type":"recurrente","weekdays":[],"exclude":[],"source":"www.cartaya.es","province":"Huelva"},{"title":"Vía Verde del Guadiana · El Almendro a El Granado","city":"El Almendro","url":"https://viasverdes.com/pdf/folletos/folleto_VVerdes-Andalucia.pdf#page=2","place":"","time":"","price":"","status":"pendiente","start":"2026-12-21","end":"2027-03-20","schedule_type":"recurrente","weekdays":[],"exclude":[],"source":"viasverdes.com","province":"Huelva"},{"title":"Vía Verde Tharsis–Odiel","city":"Huelva","url":"https://viasverdes.com/pdf/folletos/folleto_VVerdes-Andalucia.pdf#page=2","place":"","time":"","price":"","status":"pendiente","start":"2026-12-21","end":"2027-03-20","schedule_type":"recurrente","weekdays":[],"exclude":[],"source":"viasverdes.com","province":"Huelva"},{"title":"Vía Verde de los Molinos del Agua","city":"San Juan del Puerto","url":"https://viasverdes.com/pdf/folletos/folleto_VVerdes-Andalucia.pdf#page=2","place":"","time":"","price":"","status":"pendiente","start":"2026-12-21","end":"2027-03-20","schedule_type":"recurrente","weekdays":[],"exclude":[],"source":"viasverdes.com","province":"Huelva"},{"title":"Vía Verde del Río Tinto · El Campillo y Zalamea la Real","city":"El Campillo","url":"https://viasverdes.com/pdf/folletos/folleto_VVerdes-Andalucia.pdf#page=2","place":"","time":"","price":"","status":"pendiente","start":"2026-12-21","end":"2027-03-20","schedule_type":"recurrente","weekdays":[],"exclude":[],"source":"viasverdes.com","province":"Huelva"},{"title":"Sendero Galaroza a Castaño del Robledo","city":"Galaroza","url":"https://www.juntadeandalucia.es/medioambiente/web/Bloques_Tematicos/Publicaciones_Divulgacion_Y_Noticias/Documentos_Tecnicos/Senderos_Aracena/pdfs/senderos_aracena_2_15_1.pdf#page=5","place":"","time":"","price":"","status":"pendiente","start":"2026-12-21","end":"2027-03-20","schedule_type":"recurrente","weekdays":[],"exclude":[],"source":"www.juntadeandalucia.es","province":"Huelva"},{"title":"Sendero de Aracena a Corteconcepción","city":"Corteconcepción","url":"https://www.juntadeandalucia.es/medioambiente/web/Bloques_Tematicos/Publicaciones_Divulgacion_Y_Noticias/Documentos_Tecnicos/Senderos_Aracena/pdfs/senderos_aracena_3_1.pdf#page=44","place":"","time":"","price":"","status":"pendiente","start":"2026-12-21","end":"2027-03-20","schedule_type":"recurrente","weekdays":[],"exclude":[],"source":"www.juntadeandalucia.es","province":"Huelva"},{"title":"Sendero de la Sierra de los Gabrieles","city":"Arroyomolinos de León","url":"https://www.juntadeandalucia.es/medioambiente/web/Bloques_Tematicos/Publicaciones_Divulgacion_Y_Noticias/Documentos_Tecnicos/Senderos_Aracena/pdfs/senderos_aracena_2_03_1.pdf#page=1","place":"","time":"","price":"","status":"pendiente","start":"2026-12-21","end":"2027-03-20","schedule_type":"recurrente","weekdays":[],"exclude":[],"source":"www.juntadeandalucia.es","province":"Huelva"},{"title":"Sendero Linares de la Sierra a Alájar","city":"Linares de la Sierra","url":"https://www.juntadeandalucia.es/medioambiente/web/Bloques_Tematicos/Publicaciones_Divulgacion_Y_Noticias/Documentos_Tecnicos/Senderos_Aracena/pdfs/senderos_aracena_2_10.pdf#page=1","place":"","time":"","price":"","status":"pendiente","start":"2026-12-21","end":"2027-03-20","schedule_type":"recurrente","weekdays":[],"exclude":[],"source":"www.juntadeandalucia.es","province":"Huelva"},{"title":"Carril cicloturista Minas de Teuler","city":"Santa Olalla del Cala","url":"https://www.juntadeandalucia.es/medioambiente/portal/web/ventanadelvisitante/detalle-buscador-mapa/-/asset_publisher/Jlbxh2qB3NwR/content/dehesas-de-sierra-morena","place":"","time":"","price":"","status":"pendiente","start":"2026-12-21","end":"2027-03-20","schedule_type":"recurrente","weekdays":[],"exclude":[],"source":"www.juntadeandalucia.es","province":"Huelva"},{"title":"«Algo camina hacia el infinito», José Caballero","city":"Huelva","start":"2026-12-21","end":"2026-12-31","place":"Museo de Huelva","url":"https://www.huelva.cloud/agenda/algo-camina-hacia-el-infinito-jose-caballero-5-dic","status":"gratis","source":"Huelva.cloud","schedule_type":"programa","province":"Huelva"},{"title":"Belén de Autómatas de Navidad, plaza de la Merced de Huelva","city":"Huelva","start":"2026-12-21","end":"2027-01-06","place":"Plaza de la Merced, Huelva","url":"https://www.huelva.cloud/agenda/belen-de-automatas-de-navidad-plaza-de-la-merced-de-huelva-27-nov-2026","status":"pendiente","source":"Huelva.cloud","schedule_type":"programa","province":"Huelva"},{"title":"Mercadillo navideño de la calle Cuna, Ayamonte","city":"Ayamonte","start":"2026-12-21","end":"2027-01-04","place":"Calle Cuna, Ayamonte","url":"https://www.huelva.cloud/agenda/mercadillo-navideno-de-la-calle-cuna-ayamonte-4-dic-2026","status":"pendiente","source":"Huelva.cloud","schedule_type":"programa","province":"Huelva"},{"title":"Exposición de Antonio López, John Holland Gallery, Lepe","city":"Lepe","start":"2026-12-21","end":"2027-02-06","place":"John Holland Gallery, Lepe","url":"https://www.huelva.cloud/agenda/exposicion-de-antonio-lopez-john-holland-gallery-lepe-5-dic","status":"gratis","source":"Huelva.cloud","schedule_type":"programa","price":"Figura en la agenda gratuita. Comprueba aforo y reserva.","province":"Huelva"},{"title":"Exposición «Ignacio de Cepeda y El Rocío», Almonte","city":"Almonte","start":"2026-12-21","end":"2027-02-28","place":"Pinacoteca Municipal «Jorge Camacho», Almonte","url":"https://www.huelva.cloud/agenda/exposicion-ignacio-de-cepeda-y-el-rocio-almonte-18-dic","status":"gratis","source":"Huelva.cloud","schedule_type":"programa","price":"Figura en la agenda gratuita. Comprueba aforo y reserva.","province":"Huelva"},{"title":"Visita del Duende de la Navidad, Ayamonte","city":"Ayamonte","start":"2026-12-22","end":"2026-12-22","place":"Calle Galdames, barrio de La Villa, Ayamonte","url":"https://www.huelva.cloud/agenda/visita-del-duende-de-la-navidad-ayamonte-22-dic","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Concierto de Navidad de tres corales, La Palma del Condado","city":"La Palma del Condado","start":"2026-12-22","end":"2026-12-22","place":"Iglesia de San Juan Bautista, La Palma del Condado","url":"https://www.huelva.cloud/agenda/concierto-de-navidad-de-tres-corales-la-palma-del-condado-22-dic-2026","status":"gratis","source":"Huelva.cloud","schedule_type":"sesion","price":"Figura en la agenda gratuita. Comprueba aforo y reserva.","province":"Huelva"},{"title":"VI Torneo Benéfico «Ningún niñ@ sin juguete», Huelva","city":"Huelva","start":"2026-12-22","end":"2026-12-23","place":"Campo de rugby de El Torrejón, Huelva","url":"https://www.huelva.cloud/agenda/vi-torneo-benefico-ningun-nin-sin-juguete-huelva-22-dic-2026","status":"pendiente","source":"Huelva.cloud","schedule_type":"programa","province":"Huelva"},{"title":"Marea Roja de Papá Noel, Almonte","city":"Almonte","start":"2026-12-22","end":"2026-12-22","place":"Barrio Obrero y plaza Virgen del Rocío, Almonte","url":"https://www.huelva.cloud/agenda/marea-roja-de-papa-noel-almonte-22-dic","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Pasacalles y nevada en la Gran Vía de Isla Cristina","city":"Isla Cristina","start":"2026-12-22","end":"2026-12-22","place":"Gran Vía, Isla Cristina","url":"https://www.huelva.cloud/agenda/pasacalles-y-nevada-en-la-gran-via-de-isla-cristina-22-dic","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Visita del Cartero Real en Aroche","city":"Aroche","start":"2026-12-22","end":"2026-12-22","place":"Aroche","url":"https://www.huelva.cloud/agenda/visita-del-cartero-real-en-aroche-22-dic-2026","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"El show de Aladín, animación infantil en Ayamonte","city":"Ayamonte","start":"2026-12-22","end":"2026-12-22","place":"Plaza de la Laguna, Ayamonte","url":"https://www.huelva.cloud/agenda/el-show-de-aladin-animacion-infantil-en-ayamonte-22-dic","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Concierto de Navidad del Conservatorio, Nerva","city":"Nerva","start":"2026-12-22","end":"2026-12-22","place":"Ayuntamiento de Nerva","url":"https://www.huelva.cloud/agenda/concierto-de-navidad-del-conservatorio-nerva-22-dic-2026","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Cuentacuentos infantiles de Navidad, Rociana","city":"Rociana del Condado","start":"2026-12-22","end":"2026-12-22","place":"Casa de la Cultura Odón Betanzos, Rociana del Condado","url":"https://www.huelva.cloud/agenda/cuentacuentos-infantiles-de-navidad-rociana-22-dic-2026","status":"gratis","source":"Huelva.cloud","schedule_type":"sesion","price":"Figura en la agenda gratuita. Comprueba aforo y reserva.","province":"Huelva"},{"title":"Econavidad en La Antilla, talleres de reciclaje para niños","city":"Lepe","start":"2026-12-22","end":"2026-12-22","place":"Paseo marítimo, playa central de La Antilla","url":"https://www.huelva.cloud/agenda/econavidad-en-la-antilla-talleres-de-reciclaje-para-ninos-22-dic","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Cartas a Papá Noel con el Grinch, Corrales","city":"Aljaraque","start":"2026-12-22","end":"2026-12-22","place":"Club Lamiya","url":"https://www.huelva.cloud/agenda/cartas-a-papa-noel-con-el-grinch-corrales-22-dic","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Concierto de Navidad de la Banda Sinfónica Municipal de Huelva","city":"Huelva","start":"2026-12-22","end":"2026-12-22","place":"Auditorio de la Casa Colón, Huelva","url":"https://www.huelva.cloud/agenda/concierto-de-navidad-de-la-banda-sinfonica-municipal-22-dic-2026","status":"pago","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Gala «El tren de los sueños», Teatro Cardenio de Ayamonte","city":"Ayamonte","start":"2026-12-22","end":"2026-12-22","place":"Teatro Cardenio, Ayamonte","url":"https://www.huelva.cloud/agenda/gala-el-tren-de-los-suenos-teatro-cardenio-de-ayamonte-22-dic","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Ruta de Belenes de Moguer, 22 de diciembre","city":"Moguer","start":"2026-12-22","end":"2026-12-22","place":"Seis casas de Moguer","url":"https://www.huelva.cloud/agenda/ruta-de-belenes-de-moguer-22-de-diciembre-22-dic","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Muestra de artesanía","city":"Huelva","url":"https://www.huelvainformacion.es/huelva/pista-hielo-isla-chica-plan-navidad-huelva_0_2008675966.html","place":"Plaza de las Monjas","time":"","price":"","status":"pendiente","start":"2026-12-23","end":"2027-01-05","schedule_type":"programa","weekdays":[],"exclude":[],"source":"www.huelvainformacion.es","province":"Huelva"},{"title":"Una mirada de 50 años · Esculturas de Manuel Rodríguez Espiri","city":"Aracena","url":"https://www.aracena.es/es/areas-tematicas/cultura/actividades-y-eventos/EXPOSICION-DE-MANUEL-RODRIGUEZ-ESPIRI-Una-mirada-de-50-anos-00003/","place":"Teatro Sierra de Aracena","time":"","price":"","status":"gratis","start":"2026-12-23","end":"2027-01-10","schedule_type":"programa","weekdays":[],"exclude":[],"source":"www.aracena.es","province":"Huelva"},{"title":"Taller de cartas a los Reyes, San Silvestre de Guzmán","city":"San Silvestre de Guzmán","start":"2026-12-23","end":"2026-12-23","place":"Punto Vuela, San Silvestre de Guzmán","url":"https://www.huelva.cloud/agenda/taller-de-cartas-a-los-reyes-san-silvestre-de-guzman-23-dic","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Pasacalle de Princesas en Isla Cristina","city":"Isla Cristina","start":"2026-12-23","end":"2026-12-23","place":"Calles de Isla Cristina","url":"https://www.huelva.cloud/agenda/pasacalle-de-princesas-en-isla-cristina-23-dic","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Papá Noel y sus elfos en Ayamonte","city":"Ayamonte","start":"2026-12-23","end":"2026-12-23","place":"Paseo de la Ribera, Ayamonte","url":"https://www.huelva.cloud/agenda/papa-noel-y-sus-elfos-en-ayamonte-23-dic","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Taller infantil «Mosaicos romanos», Museo de Huelva","city":"Huelva","start":"2026-12-23","end":"2026-12-23","place":"Museo de Huelva","url":"https://www.huelva.cloud/agenda/taller-infantil-mosaicos-romanos-museo-de-huelva-23-dic","status":"condicional","source":"Huelva.cloud","schedule_type":"sesion","price":"Entrada gratuita con reserva previa.","time":"17:00","province":"Huelva"},{"title":"Zambomba flamenca «Regina» en Santa Ana la Real, 19:00","city":"Santa Ana la Real","start":"2026-12-23","end":"2026-12-23","place":"Plaza de España, Santa Ana la Real","url":"https://www.huelva.cloud/agenda/zambomba-flamenca-regina-en-santa-ana-la-real-19-00-23-dic-2026","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Visita de Papá Noel en Calañas","city":"Calañas","start":"2026-12-23","end":"2026-12-23","place":"Calañas","url":"https://www.huelva.cloud/agenda/visita-de-papa-noel-en-calanas-23-dic","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Zambomba «Un canto a la Navidad», Encinasola","city":"Encinasola","start":"2026-12-23","end":"2026-12-23","place":"Plaza Mayor, Encinasola","url":"https://www.huelva.cloud/agenda/zambomba-un-canto-a-la-navidad-encinasola-23-dic-2026","status":"gratis","source":"Huelva.cloud","schedule_type":"sesion","time":"18:00","province":"Huelva"},{"title":"Concierto de Navidad de la Banda Municipal de Valverde del Camino","city":"Valverde del Camino","start":"2026-12-23","end":"2026-12-23","place":"Parroquia de Nuestra Señora del Reposo, Valverde del Camino","url":"https://www.huelva.cloud/agenda/concierto-de-navidad-de-la-banda-municipal-de-valverde-23-dic-2026","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Gran Nevada en Aljaraque","city":"Aljaraque","start":"2026-12-23","end":"2026-12-23","place":"Plaza de Andalucía, Aljaraque","url":"https://www.huelva.cloud/agenda/gran-nevada-en-aljaraque-23-dic","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Tardebuena","city":"San Juan del Puerto","url":"https://www.huelvahoy.com/provincia/san-juan-puerto-da-conocer-programacion-fiestas-navidenas/20261201210505408522.html","place":"","time":"","price":"","status":"pendiente","start":"2026-12-24","end":"2026-12-24","schedule_type":"sesion","weekdays":[],"exclude":[],"source":"www.huelvahoy.com","province":"Huelva"},{"title":"Tardebuena con Lolo Chavero, San Silvestre de Guzmán","city":"San Silvestre de Guzmán","start":"2026-12-24","end":"2026-12-24","place":"Parque infantil, San Silvestre de Guzmán","url":"https://www.huelva.cloud/agenda/tardebuena-con-lolo-chavero-san-silvestre-de-guzman-24-dic-2026","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Taller familiar de árbol de hojaldre, Huelva","city":"Huelva","start":"2026-12-24","end":"2026-12-24","place":"Fundación Cajasol, calle Puerto 10, Huelva","url":"https://www.huelva.cloud/agenda/taller-familiar-de-arbol-de-hojaldre-huelva-24-dic","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Gran Fiesta de Navidad en 26 Mirador Ría, Punta Umbría","city":"Punta Umbría","start":"2026-12-24","end":"2026-12-24","place":"26 Mirador Ría, Punta Umbría","url":"https://www.huelva.cloud/agenda/gran-fiesta-de-navidad-en-26-mirador-ria-punta-umbria-24-dic-2026","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Zambomba navideña de Nochebuena, Valverde del Camino","city":"Valverde del Camino","start":"2026-12-24","end":"2026-12-24","place":"Plaza Ramón y Cajal, Valverde del Camino","url":"https://www.huelva.cloud/agenda/zambomba-navidena-de-nochebuena-valverde-del-camino-24-dic-2026","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Tardeo navideño en la carpa, Zalamea la Real","city":"Zalamea la Real","start":"2026-12-24","end":"2026-12-24","place":"Plaza de la Constitución, Zalamea la Real","url":"https://www.huelva.cloud/agenda/tardeo-navideno-en-la-carpa-zalamea-la-real-24-dic-2026","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Tardeo de Nochebuena, Lepe","city":"Lepe","start":"2026-12-24","end":"2026-12-24","place":"Calle Real, Lepe","url":"https://www.huelva.cloud/agenda/tardeo-de-nochebuena-lepe-24-dic","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Tardebuena navideña de Rociana del Condado","city":"Rociana del Condado","start":"2026-12-24","end":"2026-12-24","place":"Plaza de España, Rociana del Condado","url":"https://www.huelva.cloud/agenda/tardebuena-navidena-de-rociana-del-condado-24-dic-2026","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Belén Viviente de Beas","city":"Beas","start":"2026-12-25","end":"2026-12-27","place":"Recinto del Belén Viviente, Beas","url":"https://www.huelva.cloud/agenda/belen-viviente-de-beas-del-25-al-27-de-diciembre-25-dic-2026","status":"pago","source":"Huelva.cloud","schedule_type":"programa","province":"Huelva"},{"title":"Conciertos de Navidad en la plaza Ramón y Cajal, Valverde","city":"Valverde del Camino","start":"2026-12-25","end":"2026-12-25","place":"Plaza Ramón y Cajal, Valverde del Camino","url":"https://www.huelva.cloud/agenda/conciertos-de-navidad-en-la-plaza-ramon-y-cajal-valverde-25-dic-2026","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Cabalgata del Grinch, Corrales","city":"Aljaraque","start":"2026-12-25","end":"2026-12-25","place":"Corrales, Aljaraque","url":"https://www.huelva.cloud/agenda/cabalgata-del-grinch-corrales-25-dic-2026","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Tardeo de Navidad, Lepe","city":"Lepe","start":"2026-12-25","end":"2026-12-25","place":"Calle Real, Lepe","url":"https://www.huelva.cloud/agenda/tardeo-de-navidad-lepe-25-dic-2026","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Papá Noel en Las Cefiñas, Aroche","city":"Aroche","start":"2026-12-25","end":"2026-12-25","place":"Las Cefiñas, Aroche","url":"https://www.huelva.cloud/agenda/papa-noel-en-las-cefinas-aroche-25-dic","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Teatro infantil · La ratita presumida","city":"Huelva","url":"https://huelvatv.com/2026/12/%F0%9F%93%A3-y-si-la-ratita-presumida-no-quisiera-casarse-ha56b333cdc475cda/","place":"Plaza de las Monjas","time":"","price":"","status":"gratis","start":"2026-12-26","end":"2026-12-27","schedule_type":"programa","weekdays":[],"exclude":[],"source":"huelvatv.com","province":"Huelva"},{"title":"Videomapping con nevada, Lepe","city":"Lepe","url":"https://canalcostatv.es/lepe-ilumina-su-navidad-con-un-videomapping-renovado-y-sus-tradicionales-nevadas/","place":"Espadaña parroquial","time":"19:00","price":"","status":"pendiente","start":"2026-12-26","end":"2026-12-26","schedule_type":"sesion","weekdays":[],"exclude":[],"source":"canalcostatv.es","province":"Huelva"},{"title":"Carteros reales","city":"San Juan del Puerto","url":"https://www.huelvahoy.com/provincia/san-juan-puerto-da-conocer-programacion-fiestas-navidenas/20261201210505408522.html","place":"","time":"","price":"","status":"pendiente","start":"2026-12-26","end":"2026-12-26","schedule_type":"sesion","weekdays":[],"exclude":[],"source":"www.huelvahoy.com","province":"Huelva"},{"title":"Fiesta de artistas locales","city":"Cartaya","url":"https://www.radiocartaya.es/cartaya-tv-mas-de-un-mes-de-fiestas-navidenas-en-cartaya-el-rompido-y-nuevo-portil/","place":"","time":"","price":"","status":"pendiente","start":"2026-12-26","end":"2026-12-26","schedule_type":"sesion","weekdays":[],"exclude":[],"source":"www.radiocartaya.es","province":"Huelva"},{"title":"«Algo camina hacia el infinito», visita teatralizada","city":"Huelva","start":"2026-12-26","end":"2026-12-26","place":"Museo de Huelva","url":"https://www.huelva.cloud/agenda/algo-camina-hacia-el-infinito-visita-teatralizada-26-dic","status":"condicional","source":"Huelva.cloud","schedule_type":"sesion","price":"Entrada gratuita con reserva previa.","time":"18:00","province":"Huelva"},{"title":"«Dibújame una palabra», teatro familiar en Aracena","city":"Aracena","start":"2026-12-26","end":"2026-12-26","place":"Teatro Sierra de Aracena, Aracena","url":"https://www.huelva.cloud/agenda/dibujame-una-palabra-teatro-familiar-en-aracena-26-dic","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"San Silvestre Zalameña, Zalamea la Real","city":"Zalamea la Real","start":"2026-12-26","end":"2026-12-26","place":"Plaza de la Constitución, Zalamea la Real","url":"https://www.huelva.cloud/agenda/san-silvestre-zalamena-zalamea-la-real-26-dic-2026","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Carrera de Navidad de Valverde del Camino","city":"Valverde del Camino","start":"2026-12-26","end":"2026-12-26","place":"Plaza Ramón y Cajal, Valverde del Camino","url":"https://www.huelva.cloud/agenda/carrera-de-navidad-de-valverde-del-camino-26-dic-2026","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Precampanadas en Corrales, Aljaraque","city":"Aljaraque","start":"2026-12-26","end":"2026-12-26","place":"Plaza Cánovas, Corrales, Aljaraque","url":"https://www.huelva.cloud/agenda/precampanadas-en-corrales-aljaraque-26-dic","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Conciertos del 26 de diciembre en Valverde del Camino","city":"Valverde del Camino","start":"2026-12-26","end":"2026-12-26","place":"Plaza Ramón y Cajal, Valverde del Camino","url":"https://www.huelva.cloud/agenda/conciertos-del-26-de-diciembre-en-valverde-del-camino-26-dic","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Campanilleras de Punta del Moral en la Laguna, Ayamonte","city":"Ayamonte","start":"2026-12-26","end":"2026-12-26","place":"Plaza de la Laguna, Ayamonte","url":"https://www.huelva.cloud/agenda/campanilleras-de-punta-del-moral-en-la-laguna-ayamonte-26-dic","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"La Navidad musical en la plaza de las Angustias, Ayamonte","city":"Ayamonte","start":"2026-12-26","end":"2026-12-26","place":"Plaza de las Angustias y Muelle Gourmet, Ayamonte","url":"https://www.huelva.cloud/agenda/la-navidad-musical-en-la-plaza-de-las-angustias-ayamonte-26-dic","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"«Aires de Huelva en Navidad», Villanueva de las Cruces","city":"Villanueva de las Cruces","start":"2026-12-26","end":"2026-12-26","place":"Salón de la Hermandad de San Sebastián, Villanueva de las Cruces","url":"https://www.huelva.cloud/agenda/aires-de-huelva-en-navidad-villanueva-de-las-cruces-26-dic","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Coral Polifónica Padre Mirabent, San Silvestre de Guzmán","city":"San Silvestre de Guzmán","start":"2026-12-26","end":"2026-12-26","place":"Iglesia parroquial, San Silvestre de Guzmán","url":"https://www.huelva.cloud/agenda/coral-polifonica-padre-mirabent-san-silvestre-de-guzman-26-dic-2026","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"«Mayday», de Circocido, Rociana del Condado","city":"Rociana del Condado","start":"2026-12-26","end":"2026-12-26","place":"Plaza de España, Rociana del Condado","url":"https://www.huelva.cloud/agenda/mayday-de-circocido-rociana-del-condado-26-dic","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Zambombas en Punta Umbría y El Portil, 26 de diciembre","city":"Punta Umbría","start":"2026-12-26","end":"2026-12-26","place":"Punta Umbría y El Portil","url":"https://www.huelva.cloud/agenda/zambombas-en-punta-umbria-y-el-portil-26-de-diciembre-26-dic-2026","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Zambomba «Una zambomba de luz», Beas","city":"Beas","start":"2026-12-26","end":"2026-12-26","place":"Carpa del Belén Viviente, Beas","url":"https://www.huelva.cloud/agenda/zambomba-una-zambomba-de-luz-beas-26-dic-2026","status":"gratis","source":"Huelva.cloud","schedule_type":"sesion","time":"18:30","province":"Huelva"},{"title":"Orquesta Clásica de Huelva en Navidad, Isla Cristina","city":"Isla Cristina","start":"2026-12-26","end":"2026-12-26","place":"Confirmar iglesia con la organización","url":"https://www.huelva.cloud/agenda/orquesta-clasica-de-huelva-en-navidad-isla-cristina-26-dic","status":"gratis","source":"Huelva.cloud","schedule_type":"sesion","time":"20:00","province":"Huelva"},{"title":"Belén Viviente de Corrales","city":"Aljaraque","start":"2026-12-26","end":"2026-12-27","place":"Corrales, Aljaraque","url":"https://www.huelva.cloud/agenda/belen-viviente-de-corrales-26-y-27-de-diciembre-26-dic-2026","status":"pendiente","source":"Huelva.cloud","schedule_type":"programa","province":"Huelva"},{"title":"Macarena de la Torre, «Flor de Pascua» en Lepe","city":"Lepe","start":"2026-12-26","end":"2026-12-26","place":"Teatro Municipal Alcalde Juan Manuel Santana, Lepe","url":"https://www.huelva.cloud/agenda/macarena-de-la-torre-flor-de-pascua-en-lepe-26-dic","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"«La Navidad de los bebés», animación infantil en Ayamonte","city":"Ayamonte","start":"2026-12-26","end":"2026-12-26","place":"Plaza de la Laguna, Ayamonte","url":"https://www.huelva.cloud/agenda/la-navidad-de-los-bebes-animacion-infantil-en-ayamonte-26-dic","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Campanilleras en la Laguna de Ayamonte, 26 de diciembre","city":"Ayamonte","start":"2026-12-26","end":"2026-12-26","place":"Plaza de la Laguna, Ayamonte","url":"https://www.huelva.cloud/agenda/campanilleras-en-la-laguna-de-ayamonte-26-de-diciembre-26-dic","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Concierto de The Baton, El Cerro de Andévalo","city":"El Cerro de Andévalo","start":"2026-12-26","end":"2026-12-26","place":"Ermita de la Trinidad, El Cerro de Andévalo","url":"https://www.huelva.cloud/agenda/concierto-de-the-baton-el-cerro-de-andevalo-26-dic","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"«Mayday», de Circocido, Villarrasa","city":"Villarrasa","start":"2026-12-26","end":"2026-12-26","place":"Plaza de España, Villarrasa","url":"https://www.huelva.cloud/agenda/mayday-de-circocido-villarrasa-26-dic","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"San Silvestre Cartayera 2026","city":"Cartaya","start":"2026-12-26","end":"2026-12-26","url":"https://playasdecartaya.es/?post_type=pc20_event&p=10146","status":"pago","source":"Playas de Cartaya","time":"","province":"Huelva","price":"Confirma la hora de salida."},{"title":"Almonte Vive Doñana · Zona norte","city":"Almonte","url":"https://condavision.es/almonte-lanza-una-nueva-edicion-de-almonte-vive-donana/","place":"","time":"","price":"Consultar plazas y requisitos de residencia","status":"pendiente","start":"2026-12-27","end":"2026-12-27","schedule_type":"sesion","weekdays":[],"exclude":[],"source":"condavision.es","province":"Huelva"},{"title":"Precampanadas en Mazagón","city":"Moguer","url":"https://www.aytomoguer.es/export/sites/moguer/es/brilla-moguer-mazagon-2026-2027/Descargas/01.-Programacion-BRILLA-MOGUER-2026-2027.pdf#page=1","place":"Mazagón","time":"","price":"","status":"pendiente","start":"2026-12-27","end":"2026-12-27","schedule_type":"sesion","weekdays":[],"exclude":[],"source":"www.aytomoguer.es","province":"Huelva"},{"title":"«Mayday», de Circocido, Santa Bárbara de Casa","city":"Santa Bárbara de Casa","start":"2026-12-27","end":"2026-12-27","place":"Plaza Resolana, Santa Bárbara de Casa","url":"https://www.huelva.cloud/agenda/mayday-de-circocido-santa-barbara-de-casa-27-dic","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Concierto de The Baton, Aroche","city":"Aroche","start":"2026-12-27","end":"2026-12-27","place":"Iglesia de Nuestra Señora de la Asunción, Aroche","url":"https://www.huelva.cloud/agenda/concierto-de-the-baton-aroche-27-dic","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Coronación de los Reyes Magos de Bollullos","city":"Bollullos Par del Condado","start":"2026-12-27","end":"2026-12-27","place":"Plaza del Sagrado Corazón de Jesús, Bollullos Par del Condado","url":"https://www.huelva.cloud/agenda/coronacion-de-los-reyes-magos-de-bollullos-27-dic-2026","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Campanilleras de Punta del Moral en la plaza de la Laguna","city":"Ayamonte","start":"2026-12-27","end":"2026-12-27","place":"Plaza de la Laguna, Ayamonte","url":"https://www.huelva.cloud/agenda/campanilleras-de-punta-del-moral-en-la-plaza-de-la-laguna-27-dic","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Campanilleras en la Laguna de Ayamonte, 27 de diciembre","city":"Ayamonte","start":"2026-12-27","end":"2026-12-27","place":"Plaza de la Laguna, Ayamonte","url":"https://www.huelva.cloud/agenda/campanilleras-en-la-laguna-de-ayamonte-27-de-diciembre-27-dic","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Orquesta Clásica de Huelva en el Teatro Capitol, Cortegana","city":"Cortegana","start":"2026-12-27","end":"2026-12-27","place":"Teatro Capitol, Cortegana","url":"https://www.huelva.cloud/agenda/orquesta-clasica-de-huelva-en-el-teatro-capitol-cortegana-27-dic","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"«Cateura», circo y teatro en La Palma del Condado","city":"La Palma del Condado","start":"2026-12-27","end":"2026-12-27","place":"Teatro España, La Palma del Condado","url":"https://www.huelva.cloud/agenda/cateura-circo-y-teatro-en-la-palma-del-condado-27-dic","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Visita del Cartero Real a Villarrasa","city":"Villarrasa","start":"2026-12-27","end":"2026-12-27","place":"Villarrasa","url":"https://www.huelva.cloud/agenda/visita-del-cartero-real-a-villarrasa-27-dic-2026","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Zambomba «Sones de Navidad», de Abel Moreno, Villarrasa","city":"Villarrasa","start":"2026-12-27","end":"2026-12-27","place":"Plaza de España, Villarrasa","url":"https://www.huelva.cloud/agenda/zambomba-sones-de-navidad-de-abel-moreno-villarrasa-27-dic-2026","status":"gratis","source":"Huelva.cloud","schedule_type":"sesion","time":"18:30","province":"Huelva"},{"title":"Gran nevada en el paseo de la Ribera, Ayamonte","city":"Ayamonte","start":"2026-12-27","end":"2026-12-27","place":"Paseo de la Ribera, Ayamonte","url":"https://www.huelva.cloud/agenda/gran-nevada-en-el-paseo-de-la-ribera-ayamonte-27-dic","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"IV San Silvestre Immoderatus, Ayamonte","city":"Ayamonte","start":"2026-12-27","end":"2026-12-27","place":"Ayamonte","url":"https://www.huelva.cloud/agenda/iv-san-silvestre-immoderatus-ayamonte-27-dic-2026","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"«Aria», danza aérea de Navidad en la plaza de San Pedro","city":"Huelva","start":"2026-12-27","end":"2026-12-27","place":"Plaza de San Pedro, Huelva","url":"https://www.huelva.cloud/agenda/aria-danza-aerea-de-navidad-en-la-plaza-de-san-pedro-27-dic","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"XXII Cross San Silvestre de Guzmán","city":"San Silvestre de Guzmán","start":"2026-12-27","end":"2026-12-27","place":"Molino de Vilán, San Silvestre de Guzmán","url":"https://www.huelva.cloud/agenda/xxii-cross-san-silvestre-de-guzman-27-dic-2026","status":"gratis","source":"Huelva.cloud","schedule_type":"sesion","price":"Figura en la agenda gratuita. Comprueba aforo y reserva.","province":"Huelva"},{"title":"Minicampanadas de la gala Bendito Inocente, Lepe","city":"Lepe","start":"2026-12-28","end":"2026-12-28","place":"Plaza de España, Lepe","url":"https://www.huelva.cloud/agenda/minicampanadas-de-la-gala-bendito-inocente-lepe-28-dic","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Feria de la Infancia y Juventud de Aracena","city":"Aracena","start":"2026-12-28","end":"2026-12-30","place":"Pabellón Ferial Ciudad de Aracena, Aracena","url":"https://www.huelva.cloud/agenda/feria-de-la-infancia-y-juventud-de-aracena-28-dic-2026","status":"pendiente","source":"Huelva.cloud","schedule_type":"programa","province":"Huelva"},{"title":"Visita del Cartero Real a San Silvestre de Guzmán","city":"San Silvestre de Guzmán","start":"2026-12-28","end":"2026-12-28","place":"Plaza de España, San Silvestre de Guzmán","url":"https://www.huelva.cloud/agenda/visita-del-cartero-real-a-san-silvestre-de-guzman-28-dic-2026","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Christmas Camp 2026, Alosno","city":"Alosno","start":"2026-12-28","end":"2026-12-30","place":"Alosno","url":"https://www.huelva.cloud/agenda/christmas-camp-2026-alosno-28-dic","status":"pendiente","source":"Huelva.cloud","schedule_type":"programa","province":"Huelva"},{"title":"Ruta de Belenes de Moguer, 28 de diciembre","city":"Moguer","start":"2026-12-28","end":"2026-12-28","place":"Seis casas de Moguer","url":"https://www.huelva.cloud/agenda/ruta-de-belenes-de-moguer-28-de-diciembre-28-dic","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Encuentro de coros","city":"Isla Cristina","url":"https://islacristinaweb.org/2026/11/30/isla-cristina-presenta-una-amplia-programacion-navidena-que-auna-tradicion-cultura-solidaridad-y-apoyo-al-comercio-local/","place":"","time":"","price":"","status":"pendiente","start":"2026-12-29","end":"2026-12-29","schedule_type":"sesion","weekdays":[],"exclude":[],"source":"islacristinaweb.org","province":"Huelva"},{"title":"Fiesta de precampanadas del Grinch, Corrales","city":"Aljaraque","start":"2026-12-29","end":"2026-12-29","place":"Corrales, Aljaraque","url":"https://www.huelva.cloud/agenda/fiesta-de-precampanadas-del-grinch-corrales-29-dic-2026","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"«Tras la estrella de Belén», visita en el museo","city":"Huelva","start":"2026-12-29","end":"2026-12-29","place":"Museo de Huelva","url":"https://www.huelva.cloud/agenda/tras-la-estrella-de-belen-visita-en-el-museo-29-dic","status":"condicional","source":"Huelva.cloud","schedule_type":"sesion","price":"Entrada gratuita con reserva previa.","time":"11:00","province":"Huelva"},{"title":"Taller de baile K-pop y pintacaras, Fundación Cajasol, Huelva","city":"Huelva","start":"2026-12-29","end":"2026-12-29","place":"Sede de la Fundación Cajasol, calle Puerto 10, Huelva","url":"https://www.huelva.cloud/agenda/taller-de-baile-k-pop-y-pintacaras-fundacion-cajasol-huelva-29-dic","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Cantajuego «Yo quiero ser», Casa Colón de Huelva","city":"Huelva","start":"2026-12-29","end":"2026-12-29","place":"Auditorio de la Casa Colón, Huelva","url":"https://www.huelva.cloud/agenda/cantajuego-yo-quiero-ser-casa-colon-de-huelva-29-dic","status":"pago","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"«Gaia», teatro familiar de La Triple, Fundación Cajasol, Huelva","city":"Huelva","start":"2026-12-29","end":"2026-12-29","place":"Sede de la Fundación Cajasol, calle Puerto 10, Huelva","url":"https://www.huelva.cloud/agenda/gaia-teatro-familiar-de-la-triple-fundacion-cajasol-huelva-29-dic","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Orquesta Clásica de Huelva en la Catedral de la Merced","city":"Huelva","start":"2026-12-29","end":"2026-12-29","place":"Catedral de la Merced, Huelva","url":"https://www.huelva.cloud/agenda/orquesta-clasica-de-huelva-en-la-catedral-de-la-merced-29-dic","status":"gratis","source":"Huelva.cloud","schedule_type":"sesion","time":"20:00","province":"Huelva"},{"title":"Precampanadas con TeleValentín","city":"San Juan del Puerto","url":"https://www.huelvahoy.com/provincia/san-juan-puerto-da-conocer-programacion-fiestas-navidenas/20261201210505408522.html","place":"","time":"","price":"","status":"pendiente","start":"2026-12-30","end":"2026-12-30","schedule_type":"sesion","weekdays":[],"exclude":[],"source":"www.huelvahoy.com","province":"Huelva"},{"title":"Precampanadas y cotillón infantil","city":"Trigueros","url":"https://www.diariodehuelva.es/provincia/trigueros-prepara-mas-mes-actividades-navidenas/20261130132747342966.html","place":"Plaza de España","time":"","price":"","status":"pendiente","start":"2026-12-30","end":"2026-12-30","schedule_type":"sesion","weekdays":[],"exclude":[],"source":"www.diariodehuelva.es","province":"Huelva"},{"title":"Precampanadas","city":"Cartaya","url":"https://www.radiocartaya.es/cartaya-tv-mas-de-un-mes-de-fiestas-navidenas-en-cartaya-el-rompido-y-nuevo-portil/","place":"","time":"","price":"","status":"pendiente","start":"2026-12-30","end":"2026-12-30","schedule_type":"sesion","weekdays":[],"exclude":[],"source":"www.radiocartaya.es","province":"Huelva"},{"title":"Precampanadas de Moguer","city":"Moguer","url":"https://www.aytomoguer.es/export/sites/moguer/es/brilla-moguer-mazagon-2026-2027/Descargas/01.-Programacion-BRILLA-MOGUER-2026-2027.pdf#page=1","place":"","time":"","price":"","status":"pendiente","start":"2026-12-30","end":"2026-12-30","schedule_type":"sesion","weekdays":[],"exclude":[],"source":"www.aytomoguer.es","province":"Huelva"},{"title":"San Silvestre Onupolis, Huelva","city":"Huelva","start":"2026-12-30","end":"2026-12-30","place":"Plaza del Punto, junto a la Casa Colón, Huelva","url":"https://www.huelva.cloud/agenda/san-silvestre-onupolis-huelva-30-dic-2026","status":"pago","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Reparto de Berries de la Suerte, Lepe","city":"Lepe","start":"2026-12-30","end":"2026-12-30","place":"Ayuntamiento de Lepe","url":"https://www.huelva.cloud/agenda/reparto-de-berries-de-la-suerte-lepe-30-dic","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Concierto Sinfónico de Fin de Año, Almonte","city":"Almonte","start":"2026-12-30","end":"2026-12-30","place":"Teatro Municipal Salvador Távora, Almonte","url":"https://www.huelva.cloud/agenda/concierto-sinfonico-de-fin-de-ano-almonte-30-dic","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"«Baladas a la luz de las velas», Fundación Cajasol, Huelva","city":"Huelva","start":"2026-12-30","end":"2026-12-30","place":"Sede de la Fundación Cajasol, calle Puerto 10, Huelva","url":"https://www.huelva.cloud/agenda/baladas-a-la-luz-de-las-velas-fundacion-cajasol-huelva-30-dic","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Campanilleras en la Laguna de Ayamonte, 30 de diciembre","city":"Ayamonte","start":"2026-12-30","end":"2026-12-30","place":"Plaza de la Laguna, Ayamonte","url":"https://www.huelva.cloud/agenda/campanilleras-en-la-laguna-de-ayamonte-30-de-diciembre-30-dic","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"«El Cascanueces» del Ballet de Kiev, Casa Colón de Huelva","city":"Huelva","start":"2026-12-30","end":"2026-12-30","place":"Auditorio de la Casa Colón, Huelva","url":"https://www.huelva.cloud/agenda/el-cascanueces-del-ballet-de-kiev-casa-colon-de-huelva-30-dic","status":"pago","source":"Huelva.cloud","schedule_type":"sesion","time":"20:00","province":"Huelva"},{"title":"Premios de los concursos de belenes y fachadas de Trigueros","city":"Trigueros","start":"2026-12-30","end":"2026-12-30","place":"Plaza de España, Trigueros","url":"https://www.huelva.cloud/agenda/premios-de-los-concursos-de-belenes-y-fachadas-de-trigueros-30-dic","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"San Silvestre solidaria de Nerva","city":"Nerva","start":"2026-12-30","end":"2026-12-30","place":"Nerva","url":"https://www.huelva.cloud/agenda/san-silvestre-solidaria-de-nerva-30-dic-2026","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Adelanto de las campanadas en Lepe","city":"Lepe","start":"2026-12-30","end":"2026-12-30","place":"Lepe","url":"https://www.huelva.cloud/agenda/adelanto-de-las-campanadas-en-lepe-30-dic-2026","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Preuvas de fin de año en Punta Umbría","city":"Punta Umbría","start":"2026-12-30","end":"2026-12-30","place":"Plaza Joaquín Guisado Vides, Punta Umbría","url":"https://www.huelva.cloud/agenda/preuvas-de-fin-de-ano-en-punta-umbria-30-dic","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Preuvas de Isla Chica, Huelva","city":"Huelva","start":"2026-12-30","end":"2026-12-30","place":"Plaza Houston, Isla Chica, Huelva","url":"https://www.huelva.cloud/agenda/preuvas-de-isla-chica-huelva-30-dic","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Orquesta Clásica de Huelva en Hinojos","city":"Hinojos","start":"2026-12-30","end":"2026-12-30","place":"Casa de la Cultura, Hinojos","url":"https://www.huelva.cloud/agenda/orquesta-clasica-de-huelva-en-hinojos-30-dic","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Concierto de The Baton, Higuera de la Sierra","city":"Higuera de la Sierra","start":"2026-12-30","end":"2026-12-30","place":"Parroquia de San Sebastián, Higuera de la Sierra","url":"https://www.huelva.cloud/agenda/concierto-de-the-baton-higuera-de-la-sierra-30-dic","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Campanadas infantiles","city":"San Juan del Puerto","url":"https://www.huelvahoy.com/provincia/san-juan-puerto-da-conocer-programacion-fiestas-navidenas/20261201210505408522.html","place":"Plaza de España","time":"","price":"","status":"pendiente","start":"2026-12-31","end":"2026-12-31","schedule_type":"sesion","weekdays":[],"exclude":[],"source":"www.huelvahoy.com","province":"Huelva"},{"title":"Tarde con DJ","city":"San Juan del Puerto","url":"https://www.huelvahoy.com/provincia/san-juan-puerto-da-conocer-programacion-fiestas-navidenas/20261201210505408522.html","place":"Plaza de España","time":"","price":"","status":"pendiente","start":"2026-12-31","end":"2026-12-31","schedule_type":"sesion","weekdays":[],"exclude":[],"source":"www.huelvahoy.com","province":"Huelva"},{"title":"Tardevieja Navideña, Rociana del Condado","city":"Rociana del Condado","start":"2026-12-31","end":"2026-12-31","place":"Plaza de España, Rociana del Condado","url":"https://www.huelva.cloud/agenda/tardevieja-navidena-rociana-del-condado-31-dic-2026","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Campanadas y fiesta infantil en La Palma del Condado","city":"La Palma del Condado","start":"2026-12-31","end":"2026-12-31","place":"Plaza de España, La Palma del Condado","url":"https://www.huelva.cloud/agenda/campanadas-y-fiesta-infantil-en-la-palma-del-condado-31-dic-2026","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Campanadas de fin de año al pie de la Torre, Valverde del Camino","city":"Valverde del Camino","start":"2026-12-31","end":"2026-12-31","place":"Pie de la Torre, Valverde del Camino","url":"https://www.huelva.cloud/agenda/campanadas-de-fin-de-ano-al-pie-de-la-torre-valverde-31-dic-2026","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Zambomba de fin de año en 26 Mirador Ría, Punta Umbría","city":"Punta Umbría","start":"2026-12-31","end":"2026-12-31","place":"26 Mirador Ría, Punta Umbría","url":"https://www.huelva.cloud/agenda/zambomba-de-fin-de-ano-en-26-mirador-ria-punta-umbria-31-dic-2026","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Cotillón de fin de año de Galaroza","city":"Galaroza","start":"2026-12-31","end":"2026-12-31","place":"Galaroza","url":"https://www.huelva.cloud/agenda/cotillon-de-fin-de-ano-de-galaroza-31-dic-2026","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Taller familiar de cocina Pizza navideña, Huelva","city":"Huelva","start":"2026-12-31","end":"2026-12-31","place":"Sede de la Fundación Cajasol, calle Puerto 10, Huelva","url":"https://www.huelva.cloud/agenda/taller-familiar-de-cocina-pizza-navidena-huelva-31-dic","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"San Silvestre Solidaria de Isla Cristina","city":"Isla Cristina","start":"2026-12-31","end":"2026-12-31","place":"Plaza del Molino, Isla Cristina","url":"https://www.huelva.cloud/agenda/san-silvestre-solidaria-de-isla-cristina-31-dic-2026","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Tardeo de Fin de Año, Lepe","city":"Lepe","start":"2026-12-31","end":"2026-12-31","place":"Calle Real, Lepe","url":"https://www.huelva.cloud/agenda/tardeo-de-fin-de-ano-lepe-31-dic","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Concierto de Año Nuevo · Banda Municipal","city":"Aracena","url":"https://www.giglon.com/todos?idEvent=banda-municipal-de-musica-concierto-de-ano-nuevo-27","place":"Teatro Sierra de Aracena","time":"","price":"","status":"pago","start":"2027-01-01","end":"2027-01-01","schedule_type":"sesion","weekdays":[],"exclude":[],"source":"www.giglon.com","province":"Huelva"},{"title":"Fiesta ¡Hola 2027!","city":"San Juan del Puerto","url":"https://www.huelvahoy.com/provincia/san-juan-puerto-da-conocer-programacion-fiestas-navidenas/20261201210505408522.html","place":"Recinto ferial","time":"","price":"","status":"pendiente","start":"2027-01-01","end":"2027-01-01","schedule_type":"sesion","weekdays":[],"exclude":[],"source":"www.huelvahoy.com","province":"Huelva"},{"title":"Año Nuevo en la plaza Ramón y Cajal, Valverde del Camino","city":"Valverde del Camino","start":"2027-01-01","end":"2027-01-01","place":"Plaza Ramón y Cajal, Valverde del Camino","url":"https://www.huelva.cloud/agenda/ano-nuevo-en-la-plaza-ramon-y-cajal-valverde-del-camino-1-ene-2027","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Belén Viviente de Beas","city":"Beas","start":"2027-01-01","end":"2027-01-03","place":"Recinto del Belén Viviente, Beas","url":"https://www.huelva.cloud/agenda/belen-viviente-de-beas-del-1-al-3-de-enero-1-ene-2027","status":"pago","source":"Huelva.cloud","schedule_type":"programa","province":"Huelva"},{"title":"Videomapping con nevada, Lepe","city":"Lepe","url":"https://canalcostatv.es/lepe-ilumina-su-navidad-con-un-videomapping-renovado-y-sus-tradicionales-nevadas/","place":"Espadaña parroquial","time":"19:00","price":"","status":"pendiente","start":"2027-01-02","end":"2027-01-02","schedule_type":"sesion","weekdays":[],"exclude":[],"source":"canalcostatv.es","province":"Huelva"},{"title":"Heraldo Real a caballo","city":"Trigueros","url":"https://www.diariodehuelva.es/provincia/trigueros-prepara-mas-mes-actividades-navidenas/20261130132747342966.html","place":"","time":"","price":"","status":"pendiente","start":"2027-01-02","end":"2027-01-02","schedule_type":"sesion","weekdays":[],"exclude":[],"source":"www.diariodehuelva.es","province":"Huelva"},{"title":"Roscón y chocolatada","city":"Isla Cristina","url":"https://islacristinaweb.org/2026/11/30/isla-cristina-presenta-una-amplia-programacion-navidena-que-auna-tradicion-cultura-solidaridad-y-apoyo-al-comercio-local/","place":"","time":"","price":"","status":"pendiente","start":"2027-01-02","end":"2027-01-02","schedule_type":"sesion","weekdays":[],"exclude":[],"source":"islacristinaweb.org","province":"Huelva"},{"title":"Animación infantil «Reino Fantasía», Ayamonte","city":"Ayamonte","start":"2027-01-02","end":"2027-01-02","place":"Plaza de la Laguna, Ayamonte","url":"https://www.huelva.cloud/agenda/animacion-infantil-reino-fantasia-ayamonte-2-ene","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Arcángel en la Peña Flamenca de La Orden, Huelva","city":"Huelva","start":"2027-01-02","end":"2027-01-02","place":"Peña Flamenca de La Orden, Huelva","url":"https://www.huelva.cloud/agenda/arcangel-en-la-pena-flamenca-de-la-orden-huelva-2-ene","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Yincana «Detectives del pasado», Museo de Huelva","city":"Huelva","start":"2027-01-02","end":"2027-01-02","place":"Museo de Huelva","url":"https://www.huelva.cloud/agenda/yincana-detectives-del-pasado-museo-de-huelva-2-ene","status":"condicional","source":"Huelva.cloud","schedule_type":"sesion","price":"Entrada gratuita con reserva previa.","time":"12:00","province":"Huelva"},{"title":"Taller infantil «Monedas romanas», Museo de Huelva","city":"Huelva","start":"2027-01-02","end":"2027-01-02","place":"Museo de Huelva","url":"https://www.huelva.cloud/agenda/taller-infantil-monedas-romanas-museo-de-huelva-2-ene","status":"condicional","source":"Huelva.cloud","schedule_type":"sesion","price":"Entrada gratuita con reserva previa.","time":"17:00","province":"Huelva"},{"title":"Cantajuegos y conciertos del 2 de enero en Valverde del Camino","city":"Valverde del Camino","start":"2027-01-02","end":"2027-01-02","place":"Plaza Ramón y Cajal, Valverde del Camino","url":"https://www.huelva.cloud/agenda/cantajuegos-y-conciertos-del-2-de-enero-en-valverde-2-ene","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Gran Concierto de Año Nuevo de la Banda Sinfónica de Lepe","city":"Lepe","start":"2027-01-02","end":"2027-01-02","place":"Teatro Municipal de Lepe","url":"https://www.huelva.cloud/agenda/gran-concierto-de-ano-nuevo-de-la-banda-sinfonica-de-lepe-2-ene-2027","status":"pago","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Juegos de mesa","city":"San Juan del Puerto","url":"https://www.huelvahoy.com/provincia/san-juan-puerto-da-conocer-programacion-fiestas-navidenas/20261201210505408522.html","place":"","time":"","price":"","status":"pendiente","start":"2027-01-03","end":"2027-01-03","schedule_type":"sesion","weekdays":[],"exclude":[],"source":"www.huelvahoy.com","province":"Huelva"},{"title":"Heraldo Real","city":"Moguer","url":"https://www.aytomoguer.es/export/sites/moguer/es/brilla-moguer-mazagon-2026-2027/Descargas/01.-Programacion-BRILLA-MOGUER-2026-2027.pdf#page=1","place":"","time":"","price":"","status":"pendiente","start":"2027-01-03","end":"2027-01-03","schedule_type":"sesion","weekdays":[],"exclude":[],"source":"www.aytomoguer.es","province":"Huelva"},{"title":"Heraldo Real en La Palma del Condado","city":"La Palma del Condado","start":"2027-01-03","end":"2027-01-03","place":"Calles de La Palma del Condado","url":"https://www.huelva.cloud/agenda/heraldo-real-en-la-palma-del-condado-3-ene-2027","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"IV Carrera Popular de Villanueva de los Castillejos","city":"Villanueva de los Castillejos","start":"2027-01-03","end":"2027-01-03","place":"Antigua Fábrica de Harina, Villanueva de los Castillejos","url":"https://www.huelva.cloud/agenda/iv-carrera-popular-de-villanueva-de-los-castillejos-3-ene-2027","status":"condicional","source":"Huelva.cloud","schedule_type":"sesion","price":"Gratis hasta sub-16. Desde sub-18, 5 €.","province":"Huelva"},{"title":"Joana Jiménez, Teatro Puerta del Andévalo, Valverde del Camino","city":"Valverde del Camino","start":"2027-01-03","end":"2027-01-03","place":"Teatro Puerta del Andévalo, Valverde del Camino","url":"https://www.huelva.cloud/agenda/joana-jimenez-teatro-puerta-del-andevalo-valverde-del-camino-3-ene","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Llegada del Heraldo Real a Valverde del Camino","city":"Valverde del Camino","start":"2027-01-03","end":"2027-01-03","place":"Plaza Ramón y Cajal, Valverde del Camino","url":"https://www.huelva.cloud/agenda/llegada-del-heraldo-real-a-valverde-del-camino-3-ene-2027","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Pregón y coronación de Reyes, Nerva","city":"Nerva","start":"2027-01-03","end":"2027-01-03","place":"Nerva","url":"https://www.huelva.cloud/agenda/pregon-y-coronacion-de-reyes-nerva-3-ene","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Cortejo Estrella de la Ilusión, Ayamonte","city":"Ayamonte","start":"2027-01-03","end":"2027-01-03","place":"Plaza de España, Ayamonte","url":"https://www.huelva.cloud/agenda/cortejo-estrella-de-la-ilusion-ayamonte-3-ene","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Entrega de cartas a los Reyes","city":"Isla Cristina","url":"https://islacristinaweb.org/2026/11/30/isla-cristina-presenta-una-amplia-programacion-navidena-que-auna-tradicion-cultura-solidaridad-y-apoyo-al-comercio-local/","place":"","time":"","price":"","status":"pendiente","start":"2027-01-04","end":"2027-01-04","schedule_type":"sesion","weekdays":[],"exclude":[],"source":"islacristinaweb.org","province":"Huelva"},{"title":"Llegada de los Reyes Magos en barco a Punta Umbría","city":"Punta Umbría","start":"2027-01-04","end":"2027-01-04","place":"Muelle de las Canoas, Punta Umbría","url":"https://www.huelva.cloud/agenda/llegada-de-los-reyes-magos-en-barco-a-punta-umbria-4-ene-2027","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Cabalgata de Reyes Magos de Huelva","city":"Huelva","start":"2027-01-05","end":"2027-01-05","place":"Calles de Huelva capital","url":"https://www.huelva.cloud/agenda/cabalgata-de-reyes-magos-de-huelva-5-ene-2027","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Cabalgata de la Ilusión de Trigueros","city":"Trigueros","start":"2027-01-05","end":"2027-01-05","place":"Calles de Trigueros","url":"https://www.huelva.cloud/agenda/cabalgata-de-la-ilusion-de-trigueros-5-ene-2027","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Cabalgata de Reyes Magos de Galaroza","city":"Galaroza","start":"2027-01-05","end":"2027-01-05","place":"Galaroza","url":"https://www.huelva.cloud/agenda/cabalgata-de-reyes-magos-de-galaroza-5-ene-2027","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Cabalgata de Reyes Magos de El Rocío","city":"Almonte","start":"2027-01-05","end":"2027-01-05","place":"El Rocío, Almonte","url":"https://www.huelva.cloud/agenda/cabalgata-de-reyes-magos-de-el-rocio-5-ene-2027","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Cabalgata de Reyes Magos de Almonte","city":"Almonte","start":"2027-01-05","end":"2027-01-05","place":"Calles de Almonte","url":"https://www.huelva.cloud/agenda/cabalgata-de-reyes-magos-de-almonte-5-ene-2027","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Cabalgata de Reyes Magos de Aljaraque","city":"Aljaraque","start":"2027-01-05","end":"2027-01-05","place":"Calles de Aljaraque","url":"https://www.huelva.cloud/agenda/cabalgata-de-reyes-magos-de-aljaraque-5-ene-2027","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Cabalgata de Reyes Magos de Palos de la Frontera","city":"Palos de la Frontera","start":"2027-01-05","end":"2027-01-05","place":"Calles de Palos de la Frontera","url":"https://www.huelva.cloud/agenda/cabalgata-de-reyes-magos-de-palos-de-la-frontera-5-ene-2027","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Cabalgata de Reyes Magos de Higuera de la Sierra","city":"Higuera de la Sierra","start":"2027-01-05","end":"2027-01-05","place":"Higuera de la Sierra","url":"https://www.huelva.cloud/agenda/cabalgata-de-reyes-magos-de-higuera-de-la-sierra-5-ene-2027","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Cabalgata de Reyes Magos de Valverde del Camino","city":"Valverde del Camino","start":"2027-01-05","end":"2027-01-05","place":"Carretera de Calañas, Valverde del Camino","url":"https://www.huelva.cloud/agenda/cabalgata-de-reyes-magos-de-valverde-del-camino-5-ene-2027","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Cabalgata de Reyes Magos de Punta Umbría","city":"Punta Umbría","start":"2027-01-05","end":"2027-01-05","place":"Calles de Punta Umbría","url":"https://www.huelva.cloud/agenda/cabalgata-de-reyes-magos-de-punta-umbria-5-ene-2027","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Cabalgata de Reyes Magos de La Palma del Condado","city":"La Palma del Condado","start":"2027-01-05","end":"2027-01-05","place":"Calles de La Palma del Condado","url":"https://www.huelva.cloud/agenda/cabalgata-de-reyes-magos-de-la-palma-del-condado-5-ene-2027","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Cabalgata de Reyes Magos de Isla Cristina","city":"Isla Cristina","start":"2027-01-05","end":"2027-01-05","place":"Puerto pesquero, Isla Cristina","url":"https://www.huelva.cloud/agenda/cabalgata-de-reyes-magos-de-isla-cristina-5-ene-2027","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Cabalgata de Reyes Magos de Lepe","city":"Lepe","start":"2027-01-05","end":"2027-01-05","place":"Parque del V Centenario, Lepe","url":"https://www.huelva.cloud/agenda/cabalgata-de-reyes-magos-de-lepe-5-ene-2027","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Cabalgata de Reyes Magos de Bollullos Par del Condado","city":"Bollullos Par del Condado","start":"2027-01-05","end":"2027-01-05","place":"Calles de Bollullos Par del Condado","url":"https://www.huelva.cloud/agenda/cabalgata-de-reyes-magos-de-bollullos-par-del-condado-5-ene-2027","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Cabalgata de Reyes Magos de Rociana del Condado","city":"Rociana del Condado","start":"2027-01-05","end":"2027-01-05","place":"Rociana del Condado","url":"https://www.huelva.cloud/agenda/cabalgata-de-reyes-magos-de-rociana-del-condado-5-ene-2027","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Cabalgata de Reyes Magos de San Juan del Puerto","city":"San Juan del Puerto","start":"2027-01-05","end":"2027-01-05","place":"Avenida del Atlántico, San Juan del Puerto","url":"https://www.huelva.cloud/agenda/cabalgata-de-reyes-magos-de-san-juan-del-puerto-5-ene-2027","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Cabalgata de Reyes Magos de Mazagón","city":"Moguer","start":"2027-01-05","end":"2027-01-05","place":"Mazagón, Moguer","url":"https://www.huelva.cloud/agenda/cabalgata-de-reyes-magos-de-mazagon-5-ene-2027","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Cabalgata de Reyes Magos de Zalamea la Real","city":"Zalamea la Real","start":"2027-01-05","end":"2027-01-05","place":"Naves del Matadero, Zalamea la Real","url":"https://www.huelva.cloud/agenda/cabalgata-de-reyes-magos-de-zalamea-la-real-5-ene-2027","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Cabalgata de Reyes Magos de Moguer","city":"Moguer","start":"2027-01-05","end":"2027-01-05","place":"Moguer","url":"https://www.huelva.cloud/agenda/cabalgata-de-reyes-magos-de-moguer-5-ene-2027","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Cabalgata de Reyes Magos de San Silvestre de Guzmán","city":"San Silvestre de Guzmán","start":"2027-01-05","end":"2027-01-05","place":"Plaza de la Higuera, San Silvestre de Guzmán","url":"https://www.huelva.cloud/agenda/cabalgata-de-reyes-magos-de-san-silvestre-de-guzman-5-ene-2027","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Cabalgata de Reyes Magos de El Portil","city":"Punta Umbría","start":"2027-01-06","end":"2027-01-06","place":"El Portil, Punta Umbría","url":"https://www.huelva.cloud/agenda/cabalgata-de-reyes-magos-de-el-portil-6-ene-2027","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Cabalgata de Reyes Magos de Matalascañas","city":"Almonte","start":"2027-01-06","end":"2027-01-06","place":"Matalascañas, Almonte","url":"https://www.huelva.cloud/agenda/cabalgata-de-reyes-magos-de-matalascanas-6-ene-2027","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Millán Salcedo · Preguntamelón","city":"Aracena","url":"https://www.giglon.com/todos?idEvent=millan-salcedo-preguntamelon-festival-del-humor---pipiricana","place":"Teatro Sierra de Aracena","time":"","price":"","status":"pago","start":"2027-01-09","end":"2027-01-09","schedule_type":"sesion","weekdays":[],"exclude":[],"source":"www.giglon.com","province":"Huelva"},{"title":"XXVIII Carrera Nocturna San Antonio Abad, Trigueros","city":"Trigueros","start":"2027-01-09","end":"2027-01-09","place":"Plaza de la Constitución, Trigueros","url":"https://www.huelva.cloud/agenda/xxviii-carrera-nocturna-san-antonio-abad-trigueros-9-ene-2027","status":"gratis","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Almonte Vive Doñana · Zona norte","city":"Almonte","url":"https://condavision.es/almonte-lanza-una-nueva-edicion-de-almonte-vive-donana/","place":"","time":"","price":"Consultar plazas y requisitos de residencia","status":"pendiente","start":"2027-01-10","end":"2027-01-10","schedule_type":"sesion","weekdays":[],"exclude":[],"source":"condavision.es","province":"Huelva"},{"title":"Presentación de La inglesita andaluza","city":"Huelva","url":"https://www.uhu.es/eventos/presentacion-del-libro-la-inglesita-andaluza","place":"Universidad de Huelva","time":"19:30","price":"","status":"gratis","start":"2027-01-14","end":"2027-01-14","schedule_type":"sesion","weekdays":[],"exclude":[],"source":"www.uhu.es","province":"Huelva"},{"title":"FERAL en concierto","city":"Huelva","url":"https://www.entrees.es/evento/ext/huelva-rock-presenta-en-directo-a-feral-entradas","place":"Huelva Rock","time":"22:00","price":"","status":"pago","start":"2027-01-15","end":"2027-01-15","schedule_type":"sesion","weekdays":[],"exclude":[],"source":"www.entrees.es","province":"Huelva"},{"title":"Coronación de las reinas del Carnaval de Isla Cristina","city":"Isla Cristina","start":"2027-01-15","end":"2027-01-15","place":"Isla Cristina","url":"https://www.huelva.cloud/agenda/coronacion-de-las-reinas-del-carnaval-de-isla-cristina-15-ene-2027","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Paloma San Basilio · Dulcinea","city":"Aracena","url":"https://www.giglon.com/todos?idEvent=paloma-san-basilio-dulcinea-festival-del-humor-pipiricana","place":"Teatro Sierra de Aracena","time":"","price":"","status":"pago","start":"2027-01-16","end":"2027-01-16","schedule_type":"sesion","weekdays":[],"exclude":[],"source":"www.giglon.com","province":"Huelva"},{"title":"Almonte Vive Doñana · Zona sur","city":"Almonte","url":"https://condavision.es/almonte-lanza-una-nueva-edicion-de-almonte-vive-donana/","place":"","time":"","price":"Consultar plazas y requisitos de residencia","status":"pendiente","start":"2027-01-16","end":"2027-01-16","schedule_type":"sesion","weekdays":[],"exclude":[],"source":"condavision.es","province":"Huelva"},{"title":"Almonte Vive Doñana · Zona norte","city":"Almonte","url":"https://condavision.es/almonte-lanza-una-nueva-edicion-de-almonte-vive-donana/","place":"","time":"","price":"Consultar plazas y requisitos de residencia","status":"pendiente","start":"2027-01-17","end":"2027-01-17","schedule_type":"sesion","weekdays":[],"exclude":[],"source":"condavision.es","province":"Huelva"},{"title":"Pregón del Carnaval de Isla Cristina","city":"Isla Cristina","start":"2027-01-17","end":"2027-01-17","place":"Isla Cristina","url":"https://www.huelva.cloud/agenda/pregon-del-carnaval-de-isla-cristina-17-ene-2027","status":"pendiente","source":"Huelva.cloud","schedule_type":"sesion","province":"Huelva"},{"title":"Concurso de agrupaciones del Carnaval Colombino","city":"Huelva","start":"2027-01-19","end":"2027-01-30","place":"Gran Teatro de Huelva","url":"https://www.huelva.cloud/agenda/concurso-de-agrupaciones-del-carnaval-colombino-19-ene-2027","status":"pendiente","source":"Huelva.cloud","schedule_type":"programa","province":"Huelva"},{"title":"Concurso infantil y juvenil del Carnaval de Isla Cristina","city":"Isla Cristina","start":"2027-01-22","end":"2027-01-24","place":"Isla Cristina","url":"https://www.huelva.cloud/agenda/concurso-infantil-y-juvenil-del-carnaval-de-isla-cristina-22-ene-2027","status":"pendiente","source":"Huelva.cloud","schedule_type":"programa","province":"Huelva"},{"title":"Yllana · Gool","city":"Aracena","url":"https://www.giglon.com/todos?idEvent=yllana-gool-festival-del-humor-piiricana-aracena","place":"Teatro Sierra de Aracena","time":"","price":"","status":"pago","start":"2027-01-23","end":"2027-01-23","schedule_type":"sesion","weekdays":[],"exclude":[],"source":"www.giglon.com","province":"Huelva"},{"title":"Guelmi · Del revés","city":"Ayamonte","url":"https://www.giglon.com/todos?idEvent=guelmi---del-reves---ayamonte","place":"Teatro Cardenio","time":"19:00","price":"","status":"pago","start":"2027-01-23","end":"2027-01-23","schedule_type":"sesion","weekdays":[],"exclude":[],"source":"www.giglon.com","province":"Huelva"},{"title":"Almonte Vive Doñana · Zona sur","city":"Almonte","url":"https://condavision.es/almonte-lanza-una-nueva-edicion-de-almonte-vive-donana/","place":"","time":"","price":"Consultar plazas y requisitos de residencia","status":"pendiente","start":"2027-01-24","end":"2027-01-24","schedule_type":"sesion","weekdays":[],"exclude":[],"source":"condavision.es","province":"Huelva"}];
export async function readHuelvaD1(db,from,to,d){
 let rows=[];
 if(db)try{
 const query=await db.prepare(`SELECT datos,ultima_vista FROM huelva_captacion
 WHERE inicio<=? AND fin>=? AND ultima_vista>=date('now','-14 days')
 ORDER BY inicio,clave LIMIT 2000`).bind(to,from).all();
 rows=query?.results||[];
 }catch{d.paginationPartial=true;}
 const out=[];
 const snapshot=!rows.length && from<='2027-01-24' && to>='2026-12-21';
 if(snapshot)rows=inicioHuelva.filter(x=>x.start<=to&&x.end>=from).map(x=>({datos:JSON.stringify(x)}));
 d.endpoint=snapshot?'Huelva · selección inicial':'D1:huelva_captacion';d.received=rows.length;d.sourceFormat=snapshot?'JSON':'D1';d.paginationPartial=!!d.paginationPartial||rows.length===2000;
 for(const row of rows){
  let x;try{x=JSON.parse(row.datos)}catch{continue}
  if(!x||x.province!=='Huelva'||!validCaptureDate(x.start)||!validCaptureDate(x.end)||x.end<x.start)continue;
  const title=tidy(x.title),city=tidy(x.city),url=secureLink(x.url),status=x.status;
  if(!title||!city||!url||!['gratis','condicional','pago','pendiente'].includes(status))continue;
  const first=x.start>from?x.start:from,last=x.end<to?x.end:to;
  let match=false;
  for(let t=Date.parse(first);t<=Date.parse(last);t+=86400000){
   const day=new Date(t);
   if(x.exclude?.includes(day.toISOString().slice(0,10)))continue;
   if(!x.weekdays?.length||x.weekdays.includes((day.getUTCDay()+6)%7)){match=true;break;}
  }
  if(!match)continue;
  const kinds=kindsFor(title,'','cultura'),scheduleType=x.schedule_type;
  const note=scheduleType==='recurrente'?'Visita habitual. Confirma la apertura en festivos. ':scheduleType==='programa'?'Consulta los días y sesiones en origen. ':'';
  out.push({title,city,province:'Huelva',start:x.start,end:x.end,place:tidy(x.place||''),time:tidy(x.time||''),url,
   source:tidy(x.source).startsWith('capital-')?'Ayuntamiento de Huelva':tidy(x.source),kind:kinds[0],kinds,status,scheduleType,
   freeType:status==='pago'?'pago':status==='gratis'?'confirmada':status==='condicional'?'condicional':'pendiente',
   description:note+tidy(x.price||'')});
  d.accepted++;d.classified[status]++;
 }
 return out;
}
export async function onRequestGet({request,env={}}){
 const p=new URL(request.url).searchParams;const province=tidy(p.get('province')).slice(0,80),city=tidy(p.get('city')).slice(0,80);const from=p.get('from')||'',to=p.get('to')||'';
 if(!province||!/^20\d\d-\d\d-\d\d$/.test(from)||!/^20\d\d-\d\d-\d\d$/.test(to)||to<from||(Date.parse(to)-Date.parse(from))/864e5>45)return json({events:[],notice:'Elige provincia y hasta 45 días.'},400);
 const region=norm(province)==='andalucia'?'andalucia':Object.keys(REGIONS).find(k=>REGIONS[k].split('|').some(n=>norm(n)===norm(province)));
 const jobs=[...(SOURCE[region]||[])].filter(j=>!['sevilla-icas','sevilla-diputacion'].includes(j.parser)||norm(province)==='sevilla');
 const isValenciana=!!valencianaProvince(province);
 if(isValenciana&&env.VALENCIANA_D1_READ_ENABLED!=='0')jobs.push({name:'Comunitat Valenciana · Captación semanal (D1)',parser:'valenciana-d1'});
 if(norm(province)==='sevilla'&&env.SEVILLA_D1_READ_ENABLED!=='0')jobs.push({name:'Sevilla · Captación semanal (D1)',parser:'sevilla-d1'});
 if(norm(province)==='sevilla'&&env.SEVILLA_SNAPSHOT_ENABLED==='1')jobs.push({name:'Sevilla · Captación programada',parser:'sevilla-snapshot'});
 if(norm(province)==='madrid')jobs.push(...SOURCE.madrid);
 if(norm(province)==='barcelona')jobs.push(...SOURCE.barcelona,...SOURCE.barcelonaMunicipios);
 if(norm(province)==='zaragoza')jobs.push(...SOURCE.zaragoza);
 if(norm(province)==='huelva'&&env.HUELVA_D1_READ_ENABLED!=='0')jobs.push({name:'Huelva · Agenda provincial',parser:'huelva-d1'});
 if(norm(province)==='cadiz'&&env.CADIZ_D1_READ_ENABLED!=='0')jobs.push({name:'Cádiz · Captación provincial (D1)',parser:'cadiz-d1'});
 if(norm(province)==='malaga'){
  const job=SOURCE.malaga[0];
  jobs.push({...job,url:job.url.replace('2026.csv',from.slice(0,4)+'.csv'),malagaD1:true});
 }
 if(norm(province)==='asturias')jobs.push(...SOURCE.gijon);
 if(!jobs.length)return json({events:[],stats:null,sources:[],failed:false,notice:'Aún no hay una API de actividades gratuitas conectada para esta provincia. Estamos ampliando ayuntamientos, diputaciones y asociaciones; no significa que no existan planes.'});
 const settled=await Promise.all(jobs.map(async j=>{
   const diagnostic={received:0,missingTitle:0,missingDate:0,outOfRange:0,missingPlace:0,wrongProvince:0,missingLink:0,accepted:0,classified:{gratis:0,condicional:0,pendiente:0,pago:0}};
   try{
    if(j.parser==='cadiz-d1'){
      const events=await readCadizD1(env.ACTIVIDADES_DB,from,to,diagnostic);
      return {name:j.name,ok:true,events,diagnostic,endpoint:diagnostic.endpoint};
    }
    if(j.parser==='huelva-d1'){
      const events=await readHuelvaD1(env.ACTIVIDADES_DB,from,to,diagnostic);
      return {name:j.name,ok:true,events,diagnostic,endpoint:diagnostic.endpoint};
    }
    if(j.malagaD1 && env.ACTIVIDADES_DB && env.MALAGA_D1_READ_ENABLED!=='0'){
      try{
       const events=await readMalagaD1(env.ACTIVIDADES_DB,from,to,diagnostic);
       if(events.length)return {name:'Málaga · Captación provincial (D1)',ok:true,events,diagnostic,endpoint:diagnostic.endpoint};
      }catch{diagnostic.paginationPartial=true;}
    }
    if(j.parser==='valenciana-d1'){
      const events=await readValencianaD1(env.ACTIVIDADES_DB,from,to,province,diagnostic);
      return {name:j.name,ok:true,events,diagnostic,endpoint:diagnostic.endpoint};
    }
    if(j.parser==='sevilla-d1'){
      const events=await readSevillaD1(env.ACTIVIDADES_DB,from,to,diagnostic);
      return {name:j.name,ok:true,events,diagnostic,endpoint:diagnostic.endpoint};
    }
    if(j.parser==='sevilla-snapshot'){
      const events=await readSevillaSnapshot(env.ASSETS,request,from,to,diagnostic);
      return {name:j.name,ok:true,events,diagnostic,endpoint:diagnostic.endpoint};
    }
    if(j.parser==='cyl-d1'){
      diagnostic.sourceFormat='D1';diagnostic.endpoint='D1:apanate-actividades';
      diagnostic.bindingPresent=!!(env.ACTIVIDADES_DB&&typeof env.ACTIVIDADES_DB.prepare==='function');
      if(!diagnostic.bindingPresent)throw Error('Falta ACTIVIDADES_DB en Pages Functions');
      const events=await readCastillaD1(env.ACTIVIDADES_DB,from,to,province,diagnostic);
      return {name:j.name,ok:true,events,diagnostic,endpoint:'D1:apanate-actividades'};
    }
    if(j.parser==='andalucia-open-data'){
      // Andalucía utiliza exclusivamente la base D1 ya importada.
      // Nunca disimular un binding ausente recurriendo a la API antigua.
      diagnostic.sourceFormat='D1';
      diagnostic.endpoint='D1:apanate-actividades';
      diagnostic.bindingPresent=!!(env.ACTIVIDADES_DB && typeof env.ACTIVIDADES_DB.prepare==='function');
      if(!diagnostic.bindingPresent){
        throw new Error('ACTIVIDADES_DB no está disponible en esta ejecución de Pages Functions. Verifica el binding D1 en Production y publica un despliegue nuevo.');
      }
      const events=await readAndaluciaD1(env.ACTIVIDADES_DB,from,to,province,diagnostic);
      return {name:j.name,ok:true,events,diagnostic,endpoint:'D1:apanate-actividades'};
    }
    if(j.parser==='sevilla-icas'||j.parser==='sevilla-diputacion'){
      const events=await readSevillaAgenda(j,from,to,province,diagnostic);
      return {name:j.name,ok:true,events,diagnostic,endpoint:j.url};
    }
    if(j.parser==='barcelona-html'){
      const result=await readBarcelonaHtml(j,from,to);
      diagnostic.fields=result.debug||`Fichas con enlace detectadas: ${result.received}`;diagnostic.received=result.received;diagnostic.outOfRange=result.outOfRange;diagnostic.missingDate=result.missingDate||0;diagnostic.accepted=result.events.length;
      for(const ev of result.events)diagnostic.classified[ev.status]++;
      return {name:j.name,ok:true,events:result.events,diagnostic,endpoint:j.url};
    }
    if(j.parser==='catalonia-json'||j.parser==='catalonia-csv'){
      const source=await readCatalonia(j,from,to);
      const events=cataloniaEvents(source.raw,from,to,j.name,diagnostic);
      diagnostic.pages=source.pages;diagnostic.paginationPartial=source.partial;diagnostic.sourceFormat=source.format;
      diagnostic.queryCounts=source.queryCounts;diagnostic.queryDuplicates=source.queryDuplicates;diagnostic.queryRepeated=source.queryRepeated;
      return {name:j.name,ok:true,events,diagnostic,endpoint:source.endpoint};
    }
    if(j.parser==='municipal-barcelona'){
      const downloaded=j.dibaCode?await readMunicipalBarcelona(j,from,to):await readJob(j);
      const events=municipalBarcelonaEvents(downloaded.raw,from,to,{...j,hospitaletCsv:!!downloaded.municipalCsv},diagnostic);
      if(downloaded.pages)diagnostic.pages=downloaded.pages;
      if(downloaded.sourceAttempts)diagnostic.sourceAttempts=downloaded.sourceAttempts;
      if(downloaded.failedQueries)diagnostic.failedQueries=downloaded.failedQueries;
      if(downloaded.noValidDibaEvents)diagnostic.noValidDibaEvents=true;
      if(downloaded.queryFallback)diagnostic.queryFallback=true;
      if(downloaded.partial)diagnostic.paginationPartial=true;
      if(downloaded.warning)diagnostic.sourceWarning=downloaded.warning;
      diagnostic.endpoint=downloaded.endpoint;
      return {name:j.name,ok:true,events,diagnostic,endpoint:downloaded.endpoint};
    }
    if(j.parser==='comunidad-madrid'){
      const regional=await readMadridRegional(j,from,to);
      diagnostic.received=regional.received;
      diagnostic.outOfRange=regional.outOfRange;
      diagnostic.accepted=regional.events.length;
      for(const ev of regional.events)diagnostic.classified[ev.status]++;
      return {name:j.name,ok:true,events:regional.events,diagnostic,endpoint:j.url,pageErrors:regional.pageErrors};
    }
    const downloaded=j.jsonPaged?await readBarcelonaJson(j):await readJob(j);
    const events=parse(downloaded.raw,from,to,j.name,province,j.parser,diagnostic);
    return {name:j.name,ok:true,events,diagnostic,endpoint:downloaded.endpoint};
   }catch(error){return {name:j.name,ok:false,events:[],diagnostic,error:String(error?.message||error).slice(0,240)};}
 }));
 const paginationFailures=settled.filter(x=>x.diagnostic?.paginationPartial).length;
 const isMadrid=norm(province)==='madrid';
 const isPilot=isValenciana||isMadrid||norm(province)==='barcelona'||region==='andalucia'||region==='cyl';
 let all,duplicates=0,conflicts=0;
 if(isPilot){
 // Los duplicados se detectan antes de paginar. Un mismo título en dos
 // horarios o espacios distintos conserva sus sesiones por separado.
 const buckets=new Map();
 // Comparamos títulos tolerando una letra de sustitución U+FFFD procedente
 // de una copia antigua, pero manteniendo fecha, municipio, lugar y hora.
 const simple=v=>norm(v).replace(/[“”«»'’`]/g,'').replace(/\s+/g,' ').trim();
 const textEquivalent=(a,b)=>{
   const x=simple(a),y=simple(b);
   if(x===y)return true;
   if(x.length!==y.length||!x.includes('�')&&!y.includes('�'))return false;
   for(let i=0;i<x.length;i++)if(x[i]!==y[i]&&x[i]!=='�'&&y[i]!=='�')return false;
   return true;
 };
 const quality=v=>(String(v||'').match(/�/g)||[]).length;
 for(const ev of settled.flatMap(x=>x.events)){
  const group=ev.start+'|'+(isValenciana?valencianaCity(ev.city):norm(ev.city));
  const bucket=buckets.get(group)||[];
  const hour=norm(ev.time),place=norm(ev.place)===norm(ev.city)?'':norm(ev.place);
  const previous=bucket.find(old=>{
    if(!textEquivalent(ev.title,old.title))return false;
    if(isValenciana&&(['programa','recurrente'].includes(ev.scheduleType)||['programa','recurrente'].includes(old.scheduleType))&&ev.scheduleType!==old.scheduleType)return false;
    const oldHour=norm(old.time),oldPlace=norm(old.place)===norm(old.city)?'':norm(old.place);
    return (!hour||!oldHour||hour===oldHour) && (!place||!oldPlace||textEquivalent(place,oldPlace));
  });
  if(previous){
    duplicates++;
    if(previous.status!==ev.status){
      if(isValenciana&&(previous.status==='pendiente'||ev.status==='pendiente')){
        if(previous.status==='pendiente'){previous.status=ev.status;previous.freeType=ev.freeType;}
      }else{conflicts++;previous.status='pendiente';previous.freeType='pendiente';}
    }
    if(quality(ev.title)<quality(previous.title))previous.title=ev.title;
    if(!previous.time&&ev.time)previous.time=ev.time;
    if((!previous.place||norm(previous.place)===norm(previous.city)||quality(ev.place)<quality(previous.place))&&ev.place)previous.place=ev.place;
    if(!previous.description&&ev.description)previous.description=ev.description;
    if(ev.reuseAttribution){previous.reuseAttribution=ev.reuseAttribution;previous.reuseLicense=ev.reuseLicense;}
    previous.kinds=[...new Set([...eventKinds(previous),...eventKinds(ev)])];
    if(previous.kinds.includes('cultura'))previous.kind='cultura';
  }else bucket.push({...ev});
  buckets.set(group,bucket);
 }
 all=[...buckets.values()].flat();
 }else{
  // Mantener el comportamiento ya publicado para las demás provincias.
  const unique=new Map(),score={pendiente:0,pago:1,condicional:2,gratis:3};
  for(const ev of settled.flatMap(x=>x.events)){
   const id=norm(ev.title)+'|'+ev.start+'|'+norm(ev.city),prev=unique.get(id);
   if(prev&&prev.status!==ev.status){
    if(prev.status==='pendiente'||ev.status==='pendiente'||prev.status==='pago'||ev.status==='pago')unique.set(id,{...prev,status:'pendiente'});
    else unique.set(id,{...prev,status:'condicional',freeType:'condicional'});
    continue;
   }
   if(!prev||score[ev.status]>score[prev.status])unique.set(id,ev);
  }
  all=[...unique.values()];
 }
 const stats={total:all.length,gratis:0,condicional:0,pendiente:0,pago:0};
 for(const ev of all)stats[ev.status]++;
 // Orden cronológico primero, con la localidad elegida como desempate.
 const sortEvents=(a,b)=>a.start.localeCompare(b.start)||((norm(b.city)===norm(city)?1:0)-(norm(a.city)===norm(city)?1:0))||norm(a.title).localeCompare(norm(b.title),'es')||norm(a.time).localeCompare(norm(b.time));
 const checked=all.sort(sortEvents);
 const type=p.get('type')||'todos';
 // Filtrar sobre el conjunto completo antes de calcular total, offset y hasMore.
 // Los contadores superiores siguen describiendo la provincia y el periodo.
 const priceFilter=p.get('price')||'todos',locationFilter=p.get('location')||'todos';
 const cityKey=isValenciana?valencianaCity:norm;
 const selected=checked.filter(e=>{
  if(['cultura','ferias','fiestas','familia'].includes(type)&&!eventKinds(e).includes(type))return false;
  const price=e.status==='pago'?'pago':e.status==='pendiente'||e.freeType==='pendiente'?'dudoso':'gratis';
  if(priceFilter!=='todos'&&price!==priceFilter)return false;
  const location=!e.city?'indeterminada':city&&cityKey(e.city)===cityKey(city)?'localidad':'cerca';
  if(locationFilter!=='todos'&&locationFilter!==location)return false;
  if(p.get('scope')!=='province')return true;
  return norm(province)==='andalucia'?(e.source||'').includes('Andalucía')||norm(e.province)==='andalucia':norm(e.province)===norm(province);
 });
 const pageSize=24;
 const offset=Math.min(20000,Math.max(0,Number.parseInt(p.get('offset')||'0',10)||0));
 const events=selected.slice(offset,offset+pageSize);
 const displayed=events.length,confirmed=checked.length;
 const working=[...new Set(settled.filter(x=>x.ok).map(x=>x.name))];const failures=settled.filter(x=>!x.ok).length+settled.reduce((n,x)=>n+(x.pageErrors||0),0);
 return json({events,displayed,confirmed,requestedType:type,stats:working.length===0?null:stats,sources:working,sourceCount:jobs.length,failed:working.length===0,partial:failures>0||paginationFailures>0,
  pagination:{offset,limit:pageSize,total:selected.length,hasMore:offset+displayed<selected.length},
  deduplication:{duplicates,conflicts},
  diagnostic:isPilot?settled.map(({name,ok,diagnostic,error,pageErrors})=>({name,ok,...diagnostic,...(pageErrors?{error:`${pageErrors} página(s) de la agenda autonómica no respondieron`}:{}),...(error?{error}: {})})):undefined,
  notice:working.length===0?'No ha respondido ninguna fuente. No hay datos suficientes para contar actividades.':(failures||paginationFailures)?`Consulta parcial: ${failures} fuente(s) sin respuesta y ${paginationFailures} fuente(s) con ${isValenciana?'detalles o paginación incompletos':'paginación incompleta'}.`:events.length?'':'No hay actividades identificadas en las fuentes consultadas para este periodo.'});
}
