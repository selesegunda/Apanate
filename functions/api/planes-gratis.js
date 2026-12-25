/** ¡Apáñate hoy! · Agregador de planes gratuitos. Cloudflare Pages Function.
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
 d.excludedAdministrative=0;d.excludedUnclear=0;d.dateNeedsVerification=0;
 d.wrongProvince=0;
 // Solo señales inequívocas en el título. Un evento cultural no se excluye
 // porque mencione inscripciones o premios en su descripción.
 const administrative=/^(?:convocatorias?\b|(?:concesion de |solicitud de )?(?:subvenciones?|ayudas?|becas?)\b|licitaciones?\b|oposiciones?\b|ofertas? de empleo\b|presentacion de candidaturas\b|jornadas? tecnicas?\b|premios? andalucia joven(?:\s+20\d{2})?$)/;
 const unclear=/^(?:consulta de expedientes|tramites administrativos|informacion administrativa|gestion de expedientes)(?:\s*[:.-].*)?$/;
 for(const row of rows){
  const title=tidy(row.titulo),start=isoDate(row.fecha_inicio),end=isoDate(row.fecha_fin);
  if(!title){d.missingTitle++;continue;}
  if(!start){d.missingDate++;continue;}
  if(start>to||(end||start)<from){d.outOfRange++;continue;}
  const declaredProvince=tidy(row.nombre_provincia);
  if(!regional&&norm(declaredProvince)!==norm(provinceName)){d.wrongProvince++;continue;}
  const titleKey=norm(title);
  if(administrative.test(titleKey)){d.excludedAdministrative++;continue;}
  if(unclear.test(titleKey)){d.excludedUnclear++;continue;}
  const raw=(()=>{try{return JSON.parse(row.datos_originales_json||'{}')||{}}catch{return {}}})();
  const desc=htmlText(row.descripcion_html||raw.description||'').slice(0,700);
  const city=tidy(row.nombre_localidad);
  const url=secureLink(row.enlace_contenido||raw.url||raw.more_info_url||raw.link);
  if(!city)d.missingPlace++;
  if(!url)d.missingLink++;
  const key=JSON.stringify([row.evento_id,start,end,tidy(row.hora_inicio||raw.schedule||''),tidy(row.lugar_celebracion)]);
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
  warnings.push('Fecha por confirmar');
  d.dateNeedsVerification++;
  out.push({title,start:start<from?from:start,end:end||'',
   city:city||'',province:declaredProvince||'Andalucía · Provincia no indicada',
   place:tidy(row.lugar_celebracion)||'',time:tidy(row.hora_inicio||raw.schedule||'').slice(0,36),
   kind:kinds[0],kinds,description:[desc,'Fecha por confirmar con la Junta.'].filter(Boolean).join(' · '),dateUnverified:true,source:'Junta de Andalucía · Agenda de eventos (D1)',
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
// BEGIN MUSEOS PERMANENTES (generado)
const permanentMuseumKeys=new Set(["a coruna|betanzos|museo das marinas","a coruna|boiro|centro arqueoloxico do barbanza","a coruna|capela a|museo etnografico da capela","a coruna|carral|coleccion do castro das travesas","a coruna|cedeira|museo mares de cedeira","a coruna|cee|coleccion fernando blanco de lema","a coruna|cerceda|museo do moucho","a coruna|coruna a|casa das ciencias domus","a coruna|coruna a|casa museo emilia pardo bazan","a coruna|coruna a|coleccion de arte da fundacion maria jose jove","a coruna|coruna a|coleccion de relojes","a coruna|coruna a|mega mundo estrella galicia","a coruna|coruna a|museo arqueoloxico e historico castelo santo anton a coruna","a coruna|coruna a|museo de arte sacro de santa maria del campo","a coruna|coruna a|museo de bellas artes de la coruna","a coruna|coruna a|museo historico militar de a coruna","a coruna|coruna a|museo nacional de ciencia y tecnologia muncyt sede a coruna","a coruna|fene|museo del humor de fene","a coruna|ferrol|museo da construccion naval del ferrol","a coruna|ferrol|museo naval de ferrol","a coruna|laxe|museo do mar de laxe","a coruna|melide|museo da terra de melide","a coruna|padron|casa museo da fundacion camilo jose cela","a coruna|padron|casa museo rosalia de castro","a coruna|pobra do caraminal a|casa museo valle inclan","a coruna|ribeira|coleccion visitable fundacion museo de artes","a coruna|sada|museo galego de arte contemporaneo","a coruna|santiago de compostela|centro gallego de arte contemporaneo cgac","a coruna|santiago de compostela|coleccion de anestesiologia y reanimacion","a coruna|santiago de compostela|coleccion de los gabinetes de ciencias del antiguo instituto de santiago","a coruna|santiago de compostela|museo casa de la troya","a coruna|santiago de compostela|museo catedral de santiago de compostela","a coruna|santiago de compostela|museo das peregrinacions e de santiago","a coruna|santiago de compostela|museo de historia natural luis iglesias de la universidad de santiago de compostela","a coruna|santiago de compostela|museo de la colegiata de sar","a coruna|santiago de compostela|museo de tierra santa","a coruna|santiago de compostela|museo del monasterio de san paio de antealtares","a coruna|santiago de compostela|museo do pobo galego","a coruna|santiago de compostela|museo granell","a coruna|santiago de compostela|museo pedagogico de galicia","alava|artziniega|museo etnografico de artziniega","alava|iruna de oca|ciudad romana de iruna veleia","alava|laguardia|museo de la hoya","alava|vitoria gasteiz|artium museoa museo de arte contemporaneo del pais vasco","alava|vitoria gasteiz|bibat museo de arqueologia y museo fournier de naipes","alava|vitoria gasteiz|museo ciencias naturales de alava","alava|vitoria gasteiz|museo de armeria de alava","alava|vitoria gasteiz|museo de bellas artes de alava","alava|vitoria gasteiz|museo de la policia vasca","alava|vitoria gasteiz|museo diocesano de arte sacro","albacete|abengibre|exposicion arqueologica de abengibre","albacete|albacete|coleccion del ies bachiller sabuco de albacete","albacete|albacete|museo de albacete","albacete|albacete|museo del helado","albacete|albacete|museo del nino de castilla la mancha juan peralta","albacete|albacete|museo municipal de albacete","albacete|albacete|museo municipal de la cuchilleria","albacete|alcaraz|coleccion museografica de la parroquia de la santisima trinidad","albacete|almansa|museo abierto de escultura contemporanea jose luis sanchez","albacete|almansa|museo de la batalla de almansa","albacete|bonillo el|museo parroquial","albacete|caudete|museo de la acuarela rafael requena","albacete|caudete|sala de mantos cofradia nuestra senora de gracia","albacete|chinchilla de monte aragon|museo de ceramica la penuela","albacete|chinchilla de monte aragon|museo parroquial de santa maria del salvador","albacete|fuensanta|museo etnologico popular parroquia santuario de la fuensanta","albacete|gineta la|museo etnografico la gineta","albacete|hellin|museo de arte contemporaneo de castilla la mancha","albacete|hellin|museo de la semana santa y tamborada rafael sanchez hortelano muss","albacete|hoya gonzalo|museo etnologico camino de la cruz","albacete|lezuza|coleccion museografica libisosa","albacete|lezuza|museo etnologico de tiriez","albacete|lietor|coleccion parroquial iglesia santiago apostol","albacete|molinicos|museo etnografico la fragua","albacete|molinicos|museo micologico","albacete|munera|museo etnologico la molineta","albacete|ossa de montiel|museo etnografico ossa de montiel","albacete|riopar|museo de las reales fabricas de san juan de alcaraz","albacete|roda la|museo etnografico municipal de la roda coleccion antonio martinez","albacete|tobarra|museo del tambor y de la semana santa","albacete|yeste|museo etnologico de yeste","alicante|agost|museu de cantereria d agost","alicante|alcoy alcoi|coleccion museografica paleontologica y de las ciencias isurus","alicante|alcoy alcoi|museo arqueologico municipal camil visedo molto","alicante|alcoy alcoi|museu alcoia de la festa maf","alicante|alcoy alcoi|museu de l oliva farcida d anxova","alicante|alcoy alcoi|museu de la ciencia pare eduard vitoria ies pare eduard vitoria","alicante|alfas del pi l|museu a l aire lliure vil la romana de l albir","alicante|alicante alacant|museo arqueologico provincial de alicante marq","alicante|alicante alacant|museo the ocean race","alicante|alicante alacant|museu d art contemporani d alacant maca","alicante|alicante alacant|museu de la ciutat d alacant musa","alicante|alicante alacant|museu nova tabarca","alicante|aspe|museo historico de aspe centro casa el cisco","alicante|banyeres de mariola|museo de la alpargata de banyeres de mariola","alicante|banyeres de mariola|museu arqueologic municipal torre de la font bona","alicante|banyeres de mariola|museu valencia del paper de banyeres de mariola","alicante|biar|museu municipal de biar","alicante|callosa d en sarria|museu d etnologia i arqueologia","alicante|callosa de segura|museo arqueologico municipal","alicante|callosa de segura|museo etnologico municipal del canamo y huerta","alicante|calpe calp|museu d historia de calp","alicante|calpe calp|museu etnologic casa del coco","alicante|castalla|col leccio museografica del castell de castalla","alicante|castell de castells|col leccio museografica municipal","alicante|cocentaina|museu arqueologic i etnologic del comtat","alicante|cocentaina|museu municipal de cocentaina palau comtal","alicante|crevillente|museo municipal mariano benlliure","alicante|crevillente|museu arqueologic de crevillent","alicante|crevillente|museu de la setmana santa de crevillent","alicante|crevillente|museu pintor julio quesada","alicante|denia|museu arqueologic de denia","alicante|denia|museu etnologic de denia","alicante|elche elx|centro de cultura tradicional museo escolar de pusol","alicante|elche elx|col leccio museografica de l associacio alacantina d amics del ferrocarril","alicante|elche elx|museo paleontologico de elche","alicante|elche elx|museu arqueologic i d historia d elx alejandro ramos folques mahe","alicante|elche elx|museu d art contemporani d elx mace","alicante|elche elx|museu de la mare de deu de l assumpcio patrona d elx","alicante|elche elx|museu monografic de l alcudia d elx","alicante|elche elx|museu municipal de la festa","alicante|elda|coleccion etnologica mosaico de elda","alicante|elda|museo arqueologico de elda","alicante|elda|museo del calzado","alicante|finestrat|museu de finestrat","alicante|gata de gorgos|col leccio museografica municipal de gata de gorgos","alicante|gata de gorgos|coleccion museografica permanente solerbags artesania local","alicante|guadalest|museu etnologic guadalest","alicante|guardamar del segura|mag museo arqueologico de guardamar del segura","alicante|ibi|museu de la biodiversitat","alicante|ibi|museu valencia del joguet","alicante|jalon xalo|museu etnologic de xalo","alicante|javea xabia|museu arqueologic i etnografic soler blasco","alicante|jijona xixona|museu del torro","alicante|monforte del cid|ibero museo de historia de la villa de monforte del cid","alicante|monovar monover|coleccion museografica permanente de artes y oficios de monovar","alicante|muro de alcoy|museu viu de muro","alicante|mutxamel|col leccio museografica permanent d art bizanti del monestir de la trinitat","alicante|novelda|museo historico artistico de la ciudad de novelda","alicante|onil|col leccio museografica de la nina de l ajuntament d onil","alicante|onil|coleccion de arte contemporaneo certamen de pintura eusebio sempere","alicante|orba|coleccion museografica de alfareria del ayuntamiento de orba","alicante|orihuela|museo arqueologico comarcal de orihuela","alicante|orihuela|museo didactico e interactivo de la vega baja del segura","alicante|pego|museu d art contemporani de pego","alicante|pego|museu etnologic de pego","alicante|petrer|museu arqueologic i etnologic damaso navarro","alicante|pilar de la horadada|museo arqueologico etnologico municipal gratiniano baches","alicante|polop|casa museu gabriel miro","alicante|relleu|museu de relleu","alicante|rojales|museo arqueologico y paleontologico municipal","alicante|rojales|museo de la huerta","alicante|san vicente del raspeig sant vicent del raspeig|museu de la universitat d alacant mua","alicante|santa pola|museu de la mar i de la pesca","alicante|tarbena|museu etnologic de tarbena","alicante|torrevieja|museo del mar y de la sal","alicante|villajoyosa vila joiosa la|casa museo de la barbera del aragones","alicante|villajoyosa vila joiosa la|museu valencia del xocolate","alicante|villajoyosa vila joiosa la|vilamuseu","alicante|villena|museo de villena","alicante|villena|museo escultor navarro santafe","alicante|villena|museo festero","almeria|almeria|centro andaluz de la fotografia","almeria|almeria|conjunto monumental alcazaba de almeria","almeria|almeria|museo de almeria","almeria|arboleas|museo pedro gilabert","almeria|cuevas del almanzora|museo antonio manuel campoy","almeria|ejido el|coleccion arqueologica de el ejido","almeria|olula del rio|museo casa ibanez de olula del rio","almeria|terque|museo historico municipal de terque","almeria|velez rubio|museo comarcal velezano miguel guirao","almeria|viator|coleccion museografica de la legion viator","asturias|aviles|museo de la historia urbana de aviles","asturias|bimenes|casa de las radios","asturias|boal|casa de la apicultura","asturias|boal|centro de interpretacion de la artesania del hierro","asturias|boal|centro de interpretacion de la emigracion e instruccion publica","asturias|cabranes|museo de la escuela rural de asturias","asturias|cangas de onis|museo de covadonga","asturias|cangas del narcea|museo del vino cangas del narcea","asturias|carreno|centro de escultura de candas museo anton","asturias|caso|museo de la apicultura","asturias|caso|museo de la madera","asturias|coana|aula didactica del castro de coana","asturias|colunga|museo del jurasico de asturias","asturias|gijon|museo barjola","asturias|gijon|museo casa natal de jovellanos","asturias|gijon|museo de las termas romanas de campo valdes","asturias|gijon|museo del ferrocarril de asturias","asturias|gijon|museo del pueblo de asturias","asturias|gijon|museo evaristo valle","asturias|gijon|museo nicanor pinole","asturias|gijon|museu del pueblu d asturies","asturias|gijon|parque arqueologico natural de la campa torres","asturias|gijon|villa romana de veranes","asturias|gozon|museo maritimo de asturias","asturias|grado|museo etnografico y de historia de grado","asturias|grandas de salime|museo castro de chao de samartin","asturias|grandas de salime|museo etnografico de grandas de salime pepe el ferreiro","asturias|langreo|museo de la siderurgia de asturias","asturias|langreo|pinacoteca municipal de langreo eduardo urculo","asturias|llanes|museo etnografico del oriente de asturias","asturias|morcin|museo etnografico de la lecheria","asturias|nava|museo de la sidra de asturias","asturias|navia|museo etnografico juan perez villamil","asturias|oviedo|museo arqueologico de asturias","asturias|oviedo|museo de bellas artes de asturias","asturias|oviedo|museo de geologia","asturias|oviedo|museo de la iglesia","asturias|penamellera baja|museo de los bolos de asturias","asturias|pesoz|museo etnologico de pesoz","asturias|quiros|museo etnografico de quiros","asturias|salas|museo prerromanico san martin de salas","asturias|san martin del rey aurelio|museo de la mineria y de la industria de asturias","asturias|santa eulalia de oscos|museo casa natal del marques de sargadelos","asturias|siero|museo el taller de titeres","asturias|somiedo|ecomuseo de somiedo","asturias|taramundi|casa del agua de bres","asturias|taramundi|museo etnografico de esquios","asturias|tineo|museo del oro de asturias","asturias|tineo|museo vaqueiro de asturias","asturias|valdes|coleccion museografica municipal valdesana museo jesus villapastur","asturias|villaviciosa|coleccion permanente sidra el gaitero","asturias|villaviciosa|exposicion permanente semana santa de villaviciosa","avila|adrada la|museo historico castillo de la adrada c i valle del tietar","avila|arevalo|museo de la historia de arevalo arevalorum","avila|avila|coleccion museografica de intendencia","avila|avila|museo de avila","avila|avila|museo de la policia","avila|avila|palacio de superunda coleccion caprotti","avila|candeleda|museo arqueologico municipal el raso","avila|candeleda|museo historico municipal de candeleda","avila|cebreros|museo adolfo suarez y la transicion","avila|madrigal de las altas torres|museo mexicano tata vasco","avila|navalperal de pinares|museo etnologico el lavadero","avila|solana de rioalmar|estancia de recuerdos y objetos del pasado","avila|sotalvo|museo riatas","badajoz|albuera la|centro de interpretacion de la batalla de la albuera","badajoz|almendralejo|museo de las ciencias del vino de almendralejo","badajoz|azuaga|museo etnografico de azuaga","badajoz|badajoz|consorcio museo etnografico extremeno gonzalez santana","badajoz|badajoz|museo arqueologico provincial badajoz","badajoz|badajoz|museo de la ciudad luis de morales de badajoz","badajoz|badajoz|museo del carnaval de badajoz","badajoz|badajoz|museo extremeno e iberoamericano de arte contemporaneo meiac","badajoz|badajoz|museo provincial de bellas artes","badajoz|badajoz|museo santa iglesia catedral","badajoz|burguillos del cerro|centro de interpretacion de la arquitectura popular en extremadura","badajoz|cabeza del buey|centro de interpretacion de la pintura rupestre","badajoz|campanario|centro de intrepretacion del yacimiento arqueologico la mata de campanario","badajoz|castuera|museo del turron","badajoz|don benito|museo etnografico de don benito","badajoz|fuente de cantos|centro de interpretacion museo pintor zurbaran","badajoz|higuera la real|centro de interpretacion del castrejon de capote","badajoz|hinojosa del valle|centro de interpretacion de la vida tradicional de hinojosa del valle","badajoz|jerez de los caballeros|museo de arte sacro","badajoz|maguilla|museo de pintura rogelio garcia vazquez","badajoz|medellin|centro de interpretacion de medellin","badajoz|merida|centro de interpretacion de la iglesia de santa eulalia","badajoz|merida|centro de interpretacion de las vii sillas","badajoz|merida|centro de interpretacion del circo romano","badajoz|merida|centro de interpretacion general de la via de la plata en merida","badajoz|merida|centro de interpretacion mundo funerario romano los columbarios","badajoz|merida|museo de geologia","badajoz|merida|museo de prehistoria","badajoz|merida|museo del ferrocarril","badajoz|merida|museo nacional de arte romano","badajoz|monesterio|centro de interpretacion general de la via de la plata en monesterio","badajoz|monterrubio de la serena|museo del aceite","badajoz|penalsordo|exposicion museografica permanente octava del corpus","badajoz|quintana de la serena|museo del granito y centro de interpretacion de hijovejo","badajoz|ribera del fresno|centro de interpretacion del yacimiento arqueologico de hornachuelos","badajoz|salvatierra de los barros|museo de la alfareria","badajoz|san vicente de alcantara|museo del corcho","badajoz|zafra|centro de interpretacion de los conjuntos historicos en extremadura","badajoz|zafra|museo santa clara","badajoz|zalamea de la serena|centro de interpretacion de cancho roano","badajoz|zarza capilla|museo de los auroros","barcelona|arenys de mar|museu d arenys de mar museu mares de la punta","barcelona|argentona|museu del cantir d argentona","barcelona|badalona|museu de badalona","barcelona|barcelona|fundacio antoni tapies","barcelona|barcelona|fundacio joan miro","barcelona|barcelona|museu d arqueologia de catalunya","barcelona|barcelona|museu d art contemporani de barcelona","barcelona|barcelona|museu d historia de catalunya","barcelona|barcelona|museu d historia de la ciutat de barcelona","barcelona|barcelona|museu de ciencies naturals de barcelona","barcelona|barcelona|museu de l institut botanic de barcelona","barcelona|barcelona|museu de la musica","barcelona|barcelona|museu de la xocolata","barcelona|barcelona|museu del disseny de barcelona","barcelona|barcelona|museu del futbol club barcelona","barcelona|barcelona|museu etnologic de barcelona","barcelona|barcelona|museu frederic mares","barcelona|barcelona|museu geologic del seminari de barcelona","barcelona|barcelona|museu maritim de barcelona","barcelona|barcelona|museu monestir de pedralbes","barcelona|barcelona|museu nacional d art de catalunya","barcelona|barcelona|museu picasso","barcelona|berga|museu comarcal de berga","barcelona|caldes d estrac|fundacio palau centre d art","barcelona|caldes de montbui|thermalia museu de caldes de montbui","barcelona|calella|museu arxiu municipal de calella josep m codina i bague","barcelona|capellades|museu moli paperer de capellades","barcelona|cardedeu|museu arxiu tomas balvey","barcelona|castellbisbal|museu municipal de la pagesia","barcelona|cercs|museu de les mines de cercs","barcelona|cerdanyola del valles|museu d art de cerdanyola mac can domenech","barcelona|cerdanyola del valles|museu i poblat iberic de ca n oliver museu d historia de cerdanyola","barcelona|esplugues de llobregat|museu can tinture","barcelona|folgueroles|casa museu verdaguer","barcelona|gava|museu de gava","barcelona|granollers|museu de granollers","barcelona|hospitalet de llobregat l|museu de l hospitalet","barcelona|igualada|museu de la pell d igualada i comarcal de l anoia","barcelona|manlleu|museu industrial del ter can sanglas","barcelona|manresa|museu comarcal de manresa","barcelona|manresa|museu de l aigua i el textil","barcelona|martorell|l enrajolada casa museu santacana","barcelona|martorell|museu municipal vicenc ros","barcelona|masnou el|museu municipal de nautica del masnou","barcelona|mataro|museu arxiu de santa maria","barcelona|mataro|museu de mataro","barcelona|mollet del valles|museu municipal joan abello","barcelona|monistrol de montserrat|museu de montserrat","barcelona|montmelo|museu municipal de montmelo","barcelona|premia de dalt|museu de premia de dalt","barcelona|premia de mar|museu de l estampacio de premia de mar","barcelona|sabadell|museu d art de sabadell","barcelona|sabadell|museu d historia de sabadell","barcelona|sabadell|museu de l institut de paleontologia miquel crusafont","barcelona|sant adria de besos|museu d historia de la immigracio de catalunya","barcelona|sant cugat del valles|museu de sant cugat","barcelona|santa coloma de gramenet|museu torre balldovina","barcelona|sitges|museu del cau ferrat","barcelona|sitges|museu maricel","barcelona|sitges|museu romantic can llopis","barcelona|terrassa|centre de documentacio i museu textil de terrassa","barcelona|terrassa|museu de la ciencia i de la tecnica de catalunya","barcelona|terrassa|museu de terrassa","barcelona|vic|museu episcopal de vic","barcelona|vilafranca del penedes|vinseum museu de les cultures del vi de catalunya","barcelona|vilanova i la geltru|biblioteca museu victor balaguer","barcelona|vilanova i la geltru|museu del ferrocarril de catalunya","barcelona|vilanova i la geltru|museu romantic can papiol","bizkaia|abanto y ciervana abanto zierbena|museo de la mineria del pais vasco","bizkaia|balmaseda|museo boinas la encartada","bizkaia|barakaldo|orkonera lutxana centro de patrimonio industrial de euskadi","bizkaia|bermeo|museo del pescador","bizkaia|berriz|museo margarita maria de berriz al mundo","bizkaia|bilbao|museo de arqueologia de bizkaia","bizkaia|bilbao|museo de arte sacro eleizmuseoa bizkaia","bizkaia|bilbao|museo de bellas artes de bilbao","bizkaia|bilbao|museo de reproducciones artisticas de bilbao","bizkaia|bilbao|museo del athletic club","bizkaia|bilbao|museo del nacionalismo vasco","bizkaia|bilbao|museo guggenheim bilbao","bizkaia|bilbao|museo maritimo ria de bilbao","bizkaia|bilbao|museo vasco de bilbao","bizkaia|dima|antzasti","bizkaia|durango|museo de arte e historia de durango","bizkaia|gernika lumo|museo de la paz de gernika","bizkaia|gernika lumo|museo euskal herria","bizkaia|leioa|museo vasco de historia de la medicina y de la ciencia","bizkaia|manaria|fundacion hontza museoa","bizkaia|muskiz|ferreria de el pobal","bizkaia|orozko|museo de orozko","bizkaia|portugalete|rialia museo de la industria","bizkaia|sopuerta|museo de las encartaciones","bizkaia|ziortza bolibar|simon bolivar museoa","burgos|belorado|museo internacional de radiocomunicacion inocencio bocanegra","burgos|burgos|monasterio de santa maria la real de las huelgas","burgos|burgos|museo de burgos","burgos|burgos|museo de la evolucion humana","burgos|burgos|museo historico militar de burgos seccion delegada del museo historico militar de a coruna","burgos|hacinas|centro de visitantes del arbol fosil","burgos|medina de pomar|museo historico de las merindades","burgos|salas de los infantes|museo de los dinosaurios","caceres|alcuescar|centro de interpretacion de santa lucia del trampal","caceres|aliseda|centro de interpretacion del tesoro de aliseda","caceres|banos de montemayor|centro de interpretacion general de la via de la plata en banos de montemayor","caceres|cabezuela del valle|museo de la cereza","caceres|caceres|centro de interpretacion campamento romano de caceres el viejo","caceres|caceres|centro de interpretacion de la cueva de maltravieso","caceres|caceres|centro de interpretacion de la mineria en la mina abundancia en aldea moret","caceres|caceres|museo de arte contemporaneo helga de alvear","caceres|caceres|museo de caceres","caceres|caceres|museo de historia y cultura casa pedrilla y casa guayasamin","caceres|caceres|sala exposicion permanente municipal ciudad de caceres","caceres|casar de caceres|museo del queso","caceres|cilleros|museo etnografico de cilleros","caceres|cuacos de yuste|monasterio de san jeronimo de yuste","caceres|hervas|centro de interpretacion del ferrocarril en extremadura","caceres|hervas|museo de la moto clasica de hervas","caceres|hervas|museo perez comendador leroux","caceres|jaraiz de la vera|museo del pimenton","caceres|malpartida de caceres|museo vostell malpartida","caceres|oliva de plasencia|centro de interpretacion de la ciudad romana de caparra","caceres|pasaron de la vera|museo fundacion pecharroman","caceres|plasencia|centro de interpretacion de la ciudad medieval de plasencia torre lucia","caceres|plasencia|museo etnografico textil perez enciso","caceres|plasencia|museo santa iglesia catedral","caceres|serradilla|museo etnografico serradillano","caceres|valverde de la vera|museo del empalao","cadiz|algeciras|museo municipal de algeciras","cadiz|cadiz|museo de cadiz","cadiz|chiclana de la frontera|museo de chiclana","cadiz|chiclana de la frontera|museo de la ciudad de chiclana","cadiz|espera|museo arqueologico municipal de espera","cadiz|jerez de la frontera|museo arqueologico municipal de jerez de la frontera","cadiz|jerez de la frontera|museo del arte ecuestre","cadiz|jerez de la frontera|museo del enganche","cadiz|linea de la concepcion la|museo cruz herrera","cadiz|medina sidonia|museo arqueologico de medina sidonia","cadiz|puerto de santa maria el|casa museo pedro munoz seca","cadiz|puerto de santa maria el|museo fundacion rafael alberti","cadiz|puerto de santa maria el|museo municipal de el puerto de santa maria","cadiz|puerto real|museo el dique","cadiz|san fernando|coleccion museografica del real observatorio de la armada","cadiz|san fernando|museo historico municipal de san fernando","cadiz|san fernando|museo naval de san fernando","cadiz|san fernando|panteon de marinos ilustres","cadiz|san roque|museo municipal de san roque","cadiz|tarifa|conjunto arqueologico de baelo claudia","cadiz|vejer de la frontera|coleccion museografica de historia y arqueologia de vejer de la frontera","cadiz|vejer de la frontera|fundacion nmac montenmedio de arte contemporaneo","cadiz|villamartin|museo historico municipal de villamartin","cantabria|cabezon de la sal|museo de la naturaleza de cantabria","cantabria|camargo|museo etnografico de cantabria casa velarde","cantabria|santander|coleccion universidad de cantabria","cantabria|santander|museo de arte moderno y contemporaneo de santander y cantabria mas","cantabria|santander|museo de prehistoria y arqueologia de cantabria","cantabria|santander|museo maritimo del cantabrico","cantabria|santillana del mar|museo de altamira","cantabria|santillana del mar|museo diocesano regina coeli","cantabria|santillana del mar|museo etnografico de cantabria casas del aguila y la parra","cantabria|santillana del mar|museo fundacion jesus otero","cantabria|santillana del mar|museo nacional y centro de investigacion de altamira","cantabria|tudanca|casona de tudanca casa museo jose maria de cossio","cantabria|vega de liebana|centro etnografico casa de las donas","cantabria|vega de pas|museo etnografico de las tres villas pasiegas","castellon|ain|coleccion museografica del ayuntamiento de ain","castellon|alcala de chivert|col leccio de l esglesia parroquial de sant joan baptiste","castellon|alcora alcora l|museu de ceramica de l alcora","castellon|almazora almassora|museu municipal d almassora","castellon|altura|coleccion museografica cartuja de valldecrist","castellon|bejis|museu municipal d arqueologia i etnologia de bejis","castellon|benasal|museu arqueologic de l alt maestrat","castellon|benicarlo|museu ciutat benicarlo cc convent de sant francesc","castellon|betxi|museu etnologic municipal","castellon|borriol|col leccio museografica municipal de borriol","castellon|burriana|museu arqueologic municipal de burriana","castellon|castellon de la plana castello de la plana|col leccio d art bizanti del monestir de la transfiguracio del senyor","castellon|castellon de la plana castello de la plana|museo de la ciudad de castellon mucc","castellon|castellon de la plana castello de la plana|museu de belles arts","castellon|cervera del maestre|molino del aceite","castellon|cinctorres|col leccio museografica permanent","castellon|cirat|col leccio museografica municipal de cirat","castellon|coves de vinroma les|coleccion museografica de la villa","castellon|forcall|col leccio museografica permanent de forcall","castellon|gaibiel|coleccion museografica municipal","castellon|jerica|museo de jerica","castellon|montanejos|fundacion de turismo de montanejos de la cv","castellon|morella|museus de morella","castellon|nules|museu d historia de nules","castellon|nules|museu de medallistica enrique giner","castellon|onda|col leccio municipal de paleontologia i minerologia","castellon|onda|museo de ciencias naturales el carmen","castellon|onda|museu d arqueologia i historia","castellon|onda|museu del taulell manolo safont","castellon|oropesa del mar orpesa|museu municipal d arqueologia i etnologia","castellon|pavias|museo municipal de pavias","castellon|peniscola|museu de la mar","castellon|pina de montalgrao|coleccion museografica permanente del patrimonio etnologico rural de pina de montalgrao","castellon|ribesalbes|col leccio museografica museu de la baronia","castellon|sant mateu|col leccio de la parroquia arxiprestal","castellon|sant mateu|col leccio de paleontologia juan cano forner","castellon|sant mateu|col leccio municipal de sant mateu","castellon|segorbe|museo municipal de arqueologia y etnologia de segorbe","castellon|sierra engarceran|col leccio museografica bisbe bertran","castellon|soneja|museo del yeso","castellon|tales|museu etnologic de tales","castellon|tirig|museu de la valltorta","castellon|traiguera|col leccio museografica permanent del santuari de la font de la salut","castellon|vall d uixo la|museu arqueologic municipal","castellon|vilafames|museu d art contemporani vicente aguilera cerni vilafames macvac","castellon|villafranca del cid|museu local de vilafranca la pedra en sec","castellon|villarreal vila real|museu de la ciutat casa de polo","castellon|villavieja|coleccion museografica de la vilavella","ceuta|ceuta|coleccion museografica de la legion ceuta","ceuta|ceuta|coleccion museografica de regulares","ceuta|ceuta|museo de ceuta basilica tardorromana","ceuta|ceuta|museo de ceuta murallas reales","ceuta|ceuta|museo historico militar de ceuta","ciudad real|alcazar de san juan|formma museo de la alfareria manchega","ciudad real|alcazar de san juan|museo casa del hidalgo","ciudad real|alcazar de san juan|museo municipal de alcazar de san juan","ciudad real|alcazar de san juan|museo nacional ferroviario sede de alcazar de san juan","ciudad real|alhambra|museo arqueologico municipal de alhambra","ciudad real|alhambra|museo etnografico municipal","ciudad real|almaden|museo del minero real hospital de mineros de san rafael","ciudad real|almaden|museo historico minero francisco pablo holgado","ciudad real|almaden|museo waldo ferrer","ciudad real|almagro|espacio de arte contemporaneo de almagro","ciudad real|almagro|museo etnografico campo de calatrava","ciudad real|almagro|museo municipal del encaje y la blonda","ciudad real|almagro|museo nacional de artes escenicas","ciudad real|almodovar del campo|museo del maestro palmero","ciudad real|campo de criptana|museo casa cueva la despensa","ciudad real|campo de criptana|museo eloy teno","ciudad real|campo de criptana|museo municipal el posito","ciudad real|campo de criptana|museo sara montiel","ciudad real|ciudad real|ies maestro juan de avila museo de ciencias naturales julia muela","ciudad real|ciudad real|museo de ciudad real convento de la merced","ciudad real|ciudad real|museo diocesano de ciudad real","ciudad real|ciudad real|museo elisa cendrero","ciudad real|ciudad real|museo municipal del quijote","ciudad real|ciudad real|museo municipal manuel lopez villasenor","ciudad real|daimiel|museo comarcal de daimiel","ciudad real|horcajo de los montes|museo etnografico de horcajo de los montes y centro de informacion del parque nacional de cabaneros","ciudad real|manzanares|archivo museo ignacio sanchez mejias","ciudad real|manzanares|el molino grande de manzanares","ciudad real|manzanares|museo del queso manchego","ciudad real|manzanares|museo manuel pina","ciudad real|moral de calatrava|museo ruta cervantina museo etnografico de moral de calatrava","ciudad real|puertollano|museo cristina garcia rodero","ciudad real|puertollano|museo municipal de la mineria","ciudad real|puertollano|museo municipal de puertollano","ciudad real|tomelloso|museo de arte contemporaneo infanta elena","ciudad real|tomelloso|museo del carro y aperos de labranza","ciudad real|tomelloso|museo municipal antonio lopez torres","ciudad real|torre de juan abad|casa museo francisco de quevedo","ciudad real|valdepenas|fundacion museo del vino de valdepenas","ciudad real|valdepenas|museo de los molinos de gregorio prieto y de la ciudad de valdepenas","ciudad real|valdepenas|museo gregorio prieto","ciudad real|valdepenas|museo municipal de valdepenas","ciudad real|villanueva de la fuente|museo etnologico del agua y del aceite","ciudad real|villanueva de los infantes|museo de arte contemporaneo el mercado","ciudad real|villarrubia de los ojos|museo etnografico san isidro","ciudad real|viso del marques|archivo museo don alvaro de bazan","ciudad real|viso del marques|museo de ciencias naturales avan","cordoba|alcaracejos|museo de la matanza","cordoba|almedinilla|museo historico de almedinilla ecomuseo del rio caicena","cordoba|baena|museo historico municipal de baena","cordoba|belmez|museo historico de belmez y del territorio minero","cordoba|bujalance|museo historico local el hombre y su medio","cordoba|cabra|museo aguilar y eslava","cordoba|cabra|museo arqueologico municipal de cabra","cordoba|cabra|museo del aceite de oliva","cordoba|canete de las torres|museo historico municipal de canete de las torres","cordoba|carcabuey|museo historico municipal de carcabuey","cordoba|cordoba|conjunto arqueologico madinat al zahra","cordoba|cordoba|museo arqueologico de cordoba","cordoba|cordoba|museo de bellas artes de cordoba","cordoba|cordoba|museo julio romero de torres","cordoba|cordoba|museo municipal taurino de cordoba","cordoba|cordoba|museo vivo de al andalus torre de la calahorra","cordoba|dona mencia|museo historico arqueologico de dona mencia","cordoba|fuente tojar|museo historico municipal de fuente tojar","cordoba|lucena|museo arqueologico y etnologico de lucena","cordoba|luque|museo municipal de luque tierra de fronteras","cordoba|montemayor|museo de ulia","cordoba|montilla|museo garnelo","cordoba|montilla|museo historico local de montilla","cordoba|montoro|museo municipal de montoro","cordoba|monturque|museo historico local de monturque","cordoba|obejo|museo del cobre","cordoba|palma del rio|museo municipal de palma del rio","cordoba|penarroya pueblonuevo|museo geologico minero de penarroya pueblonuevo","cordoba|priego de cordoba|museo adolfo lozano sidro","cordoba|priego de cordoba|museo casa natal y museo niceto alcala zamora y torres","cordoba|priego de cordoba|museo de artes y costumbres populares de castil de campos","cordoba|priego de cordoba|museo de la almendra de la aldea de zamoranos","cordoba|priego de cordoba|museo historico municipal de priego de cordoba","cordoba|puente genil|museo historico local de puente genil","cordoba|rambla la|casa museo alfonso ariza","cordoba|rambla la|museo de ceramica de la rambla","cordoba|rute|museo del anis de rute","cordoba|santaella|museo historico municipal de santaella","cordoba|torrecampo|museo prasa torrecampo","cordoba|villa del rio|museo historico municipal de villa del rio","cordoba|villanueva de cordoba|museo de historia local de villanueva de cordoba","cordoba|villaralto|museo del pastor","cordoba|zuheros|museo de costumbres y artes populares juan fernandez cruz","cuenca|alarcon|centro de arte pintura mural de jesus mateo","cuenca|alberca de zancara la|museo etnografico","cuenca|aliaguilla|museo antropologico etnologico","cuenca|belmonte|casa bellomonte","cuenca|belmonte|museo de la colegiata","cuenca|beteta|museo etnologico de la laguna grande","cuenca|buendia|museo del carro","cuenca|canete|museo de la cultura popular","cuenca|canizares|museo regional de los gancheros y la madera","cuenca|chillaron de cuenca|museo etnografico de arqueologia industrial","cuenca|cuenca|espacio torner","cuenca|cuenca|fundacion provincial de cultura antonio perez","cuenca|cuenca|i e s alfonso viii","cuenca|cuenca|museo de arte abstracto espanol","cuenca|cuenca|museo de cuenca","cuenca|cuenca|museo de la semana santa de cuenca","cuenca|cuenca|museo de las ciencias de castilla la mancha","cuenca|cuenca|museo de paleontologia de castilla la mancha","cuenca|cuenca|museo internacional de electrografia digital","cuenca|cuenca|museo tesoro catedral de cuenca","cuenca|hontecillas|museo de la memoria","cuenca|huete|museo de arte sacro","cuenca|huete|museo de fotografia de huete","cuenca|huete|museo de la fragua","cuenca|huete|museo etnografico de huete","cuenca|huete|museo florencio de la fuente","cuenca|iniesta|museo arqueologico de iniesta","cuenca|palomares del campo|museo de arte sacro museo parroquial ntra sra de la asuncion","cuenca|priego|museo etnografico de artes populares y costumbres","cuenca|provencio el|bodega museo del doctor plaza","cuenca|provencio el|museo del comic de el provencio","cuenca|provencio el|museo etnografico el provencio","cuenca|san clemente|museo de artes decorativas navidenas san clemente","cuenca|san clemente|museo de labranza de la torre vieja","cuenca|san clemente|museo de obra grafica de san clemente","cuenca|santa maria del campo rus|museo centro de estudios manriqueno","cuenca|tarancon|museo casa parada","cuenca|valeras las|lapidarium museo de epigrafia","cuenca|valeras las|museo parroquial de valeria","cuenca|villamayor de santiago|museo etnografico el labrador","gipuzkoa|astigarraga|sagardoetxea museo de la sidra vasca","gipuzkoa|azpeitia|museo vasco del ferrocarril","gipuzkoa|beasain|conjunto monumental de igartza","gipuzkoa|bergara|museo laboratorium","gipuzkoa|donostia san sebastian|aquarium donostia san sebastian","gipuzkoa|donostia san sebastian|eureka zientzia museoa","gipuzkoa|donostia san sebastian|museo de la educacion de la universidad del pais vasco","gipuzkoa|donostia san sebastian|museo san telmo","gipuzkoa|donostia san sebastian|museum cemento rezola","gipuzkoa|donostia san sebastian|untzi museoa museo naval","gipuzkoa|eibar|museo de la industria armera","gipuzkoa|elgoibar|museo de maquina herramienta","gipuzkoa|eskoriatza|museo ibarraundi","gipuzkoa|ezkio itsaso|caserio museo igartubeiti","gipuzkoa|getaria|museo cristobal balenciaga","gipuzkoa|irun|museo romano oiasso","gipuzkoa|legazpi|museo territorio lenbur","gipuzkoa|leintz gatzaga|museo salino de leintz gatzaga","gipuzkoa|oiartzun|luberri oiartzungo ikasgune geologikoa","gipuzkoa|oiartzun|soinuenea herri musikaren txokoa","gipuzkoa|ormaiztegi|museo zumalakarregi","gipuzkoa|pasaia|albaola la factoria maritima vasca","gipuzkoa|pasaia|barco museo mater centro de interpretacion de la pesca","gipuzkoa|tolosa|topic","gipuzkoa|zarautz|museo de arte e historia de zarautz","gipuzkoa|zarautz|photomuseum argazki zinema museoa","gipuzkoa|zerain|zerain paisaje cultural","gipuzkoa|zestoa|ekainberri","gipuzkoa|zestoa|palacio lili","girona|arbucies|museu etnologic del montseny la gabella","girona|banyoles|museu arqueologic comarcal de banyoles","girona|banyoles|museu darder espai d interpretacio de l estany","girona|bisbal d emporda la|terracota museu de terrissa i ceramica industrial de la bisbal","girona|breda|museu municipal josep aragay","girona|castello d empuries|ecomuseu farinera de castello d empuries","girona|escala l|museu de l anxova i de la sal","girona|figueres|museo historico militar de figueres","girona|figueres|museu de l emporda","girona|figueres|museu del joguet de catalunya","girona|figueres|teatre museu dali","girona|girona|museu d art de girona","girona|girona|museu d historia de girona","girona|girona|museu d historia dels jueus","girona|girona|museu del cinema col leccio tomas mallol","girona|girona|tresor de la catedral de girona","girona|llivia|museu municipal de llivia","girona|lloret de mar|museu del mar lloret de mar","girona|olot|museu comarcal de la garrotxa","girona|olot|museu dels sants d olot","girona|palafrugell|museu del suro de palafrugell","girona|palamos|el cau de la costa brava museu de la pesca","girona|ripoll|museu etnografic de ripoll antic museu folkloric parroquial","girona|sant feliu de guixols|museu d historia de la ciutat","girona|torroella de montgri|can quintana centre cultural de la mediterrania","granada|atarfe|museo de ciencias naturales de atarfe","granada|baza|museo municipal de baza","granada|fuente vaqueros|museo casa natal federico garcia lorca","granada|galera|museo de galera","granada|granada|archivo manuel de falla","granada|granada|casa museo manuel de falla","granada|granada|centro jose guerrero","granada|granada|fundacion publica andaluza rodriguez acosta","granada|granada|huerta de san vicente casa museo de federico garcia lorca","granada|granada|museo arqueologico y etnologico de granada","granada|granada|museo cajagranada memoria de andalucia","granada|granada|museo casa de los tiros","granada|granada|museo cuevas del sacromonte","granada|granada|museo de bellas artes de granada","granada|granada|museo de ciencias naturales del i e s padre suarez de granada","granada|granada|parque de las ciencias","granada|granada|patronato de la alhambra y el generalife","granada|loja|museo historico municipal de la alcazaba de loja","granada|orce|museo de prehistoria y paleontologia de orce","granada|santa fe|museo instituto de america centro damian bayon","granada|valderrubio|casa museo federico garcia lorca de valderrubio","guadalajara|abanades|museo historico municipal de abanades","guadalajara|alcolea del pinar|museo maximo rojo","guadalajara|atienza|museo de arte religioso y palenteologico de san bartolome","guadalajara|atienza|museo de la trinidad","guadalajara|atienza|museo de san gil","guadalajara|azuqueca de henares|colecciones apiculturas del mundo","guadalajara|azuqueca de henares|ecomuseo municipal de las apiculturas del mundo","guadalajara|baides|museo del ferrocarril de baides","guadalajara|brihuega|museo de miniaturas","guadalajara|checa|museo de la ganaderia tradicional en el alto tajo","guadalajara|cifuentes|centro de arte de santo domingo","guadalajara|guadalajara|centro de la fotografia y de la imagen historica de guadalajara","guadalajara|guadalajara|instituto brianda de mendoza coleccion historica","guadalajara|guadalajara|museo de guadalajara","guadalajara|guadalajara|museo francisco sobrino","guadalajara|hita|casa museo del arcipreste de hita","guadalajara|jadraque|museo de la guarnicioneria fundacion perlado verdugo","guadalajara|masegoso de tajuna|museo del pastor y del labrador","guadalajara|molina de aragon|museo comarcal de molina","guadalajara|pastrana|museo parroquial de tapices colegiata de pastrana","guadalajara|penalver|museo de la miel","guadalajara|siguenza|museo diocesano de arte antiguo","guadalajara|tendilla|museo etnologico de tendilla","guadalajara|torija|museo de cela y el viaje a la alcarria","guadalajara|trillo|museo etnologico municipal de trillo","guadalajara|trillo|prometeion","guadalajara|valverde de los arroyos|museo etnografico de valverde de los arroyos","huelva|aroche|coleccion arqueologica municipal de aroche","huelva|cerro de andevalo el|museo etnografico de el cerro de andevalo","huelva|huelva|museo de huelva","huelva|minas de riotinto|museo ernest lluch","huelva|moguer|casa museo zenobia y juan ramon jimenez","huelva|nerva|centro de arte moderno y contemporaneo daniel vazquez diaz","huelva|nerva|museo vazquez diaz","huelva|valverde del camino|museo casa direccion de valverde del camino","huesca|abizanda|museo de creencias y religiosidad popular del pirineo central","huesca|alquezar|museo exposicion permanente parroquial de alquezar","huesca|anso|museo del traje","huesca|barbastro|museo diocesano barbastro monzon","huesca|bielsa|museo de bielsa jose maria escalona","huesca|campo|museo de juegos tradicionales","huesca|fonz|casa museo de los barones de valdeolivos","huesca|huesca|cdan centro de arte y naturaleza fundacion beulas","huesca|huesca|museo de huesca","huesca|huesca|museo diocesano de huesca","huesca|huesca|museo pedagogico de aragon","huesca|isabena|museo de la catedral de roda de isabena","huesca|jaca|centro de visitantes del monasterio de san juan de la pena monasterio alto","huesca|jaca|centro de visitantes del monasterio de san juan de la pena monasterio bajo","huesca|jaca|coleccion museografica de las unidades de montana y operaciones especiales","huesca|jaca|consorcio castillo de san pedro","huesca|jaca|museo diocesano de jaca","huesca|sabinanigo|museo angel orensanz y artes de serrablo","huesca|sabinanigo|museo de dibujo julio gavin castillo de larres","illes balears|alcudia mallorca|museo parroquial de alcudia","illes balears|alcudia mallorca|museo sa bassa blanca fundacion yannick i ben jakober","illes balears|alcudia mallorca|museu monografic de pol lentia","illes balears|algaida mallorca|museo del aula de gramatica ramon llull","illes balears|algaida mallorca|museu del vidre mallorqui gordiola","illes balears|binissalem mallorca|fundacio mallorca literaria casa llorenc villalonga","illes balears|bunyola mallorca|col leccio museografica d alfabia","illes balears|castell es menorca|museo historico militar de menorca seccion delegada del museo historico militar de san carlos","illes balears|ciutadella de menorca menorca|museu municipal de ciutadella can saura","illes balears|deia mallorca|la casa de robert graves fundacion robert graves","illes balears|eivissa|museu arqueologic d eivissa i formentera","illes balears|eivissa|museu d art contemporani d eivissa","illes balears|eivissa|museu monografic puig des molins","illes balears|escorca mallorca|museu del santuari de lluc museu de lluc","illes balears|esporles|col leccion museografica imedea","illes balears|felanitx mallorca|coleccion museografica fundacion cosme bauca","illes balears|formentera|museu d etnografia de formentera","illes balears|inca mallorca|arxiu i museu de l educacio de les illes balears","illes balears|inca mallorca|museu del calcat i de la industria","illes balears|mahon menorca|ca n oliver col leccio hernandez sanz hernandez mora","illes balears|mahon menorca|museu de menorca","illes balears|manacor mallorca|museu d historia de manacor","illes balears|marratxi|museu del fang","illes balears|montuiri|museu arqueologic de son fornes","illes balears|muro mallorca|museu etnologic de muro","illes balears|palma mallorca|caixaforum palma","illes balears|palma mallorca|can balaguer","illes balears|palma mallorca|castell de bellver museu d historia de la ciutat de palma","illes balears|palma mallorca|col leccio la porciuncula","illes balears|palma mallorca|col leccion museografica del consell de mallorca","illes balears|palma mallorca|es baluard museu d art modern i contemporani de palma","illes balears|palma mallorca|fundacio miro mallorca","illes balears|palma mallorca|museo de arte sacro de mallorca","illes balears|palma mallorca|museo fundacion joan march","illes balears|palma mallorca|museo historico militar de san carlos","illes balears|palma mallorca|museu capitular de la catedral de mallorca","illes balears|palma mallorca|museu de mallorca","illes balears|palma mallorca|palacio real de la almudaina","illes balears|palma mallorca|palau march museu","illes balears|petra mallorca|museu i centre d estudis juniperians","illes balears|pollenca mallorca|fundacio marti vicenc","illes balears|pollenca mallorca|museu de pollenca","illes balears|pollenca mallorca|museu dionis bennassar","illes balears|porreres mallorca|museu i fons artistic de porreres","illes balears|sant joan|casa museu pare ginard museu de la paraula","illes balears|sant joan|col leccio museografica els calderers","illes balears|sant lluis|museu etnologic moli de dalt","illes balears|santa eulalia del rio elvissa|museu d etnografia d eivissa","illes balears|santanyi|casa blai bonet centro de poesia","illes balears|soller mallorca|museo maritimo de mallorca","illes balears|soller mallorca|museo modernista can prunera fundacion tren del arte","illes balears|soller mallorca|museu balear de ciencies naturals","illes balears|valldemosa|col leccio museografica frederic chopin i george sand","illes balears|valldemosa|fundacio cultural coll bardolet","jaen|alcala la real|museo de alcala la real y centro de interpretacion del territorio","jaen|andujar|museo arqueologico profesor sotomayor","jaen|arjona|coleccion museografica ciudad de arjona","jaen|baeza|museo ciudad de baeza","jaen|carolina la|museo de la carolina capital de las nuevas poblaciones","jaen|castellar|museo iberico de castellar","jaen|cazorla|museo de artes y costumbres populares del alto guadalquivir","jaen|jaen|museo de jaen","jaen|jaen|museo ibero","jaen|linares|conjunto arqueologico de castulo","jaen|porcuna|museo arqueologico municipal de obulco","jaen|quesada|museo rafael zabaleta","jaen|santisteban del puerto|museo de escultura jacinto higueras","jaen|ubeda|museo arqueologico de ubeda","jaen|ubeda|museo de alfareria paco tito memoria de lo cotidiano","jaen|villatorres|museo cerezo moreno","la rioja|agoncillo|museo wurth la rioja","la rioja|aldeanueva de ebro|museo del vino de aldeanueva de ebro","la rioja|alfaro|sala museografica graccurris","la rioja|arnedo|museo de ciencias naturales santiago jimenez de arnedo","la rioja|briones|la casa encantada seccion de etnografia del museo de la rioja","la rioja|briones|museo vivanco de la cultura del vino","la rioja|calahorra|museo de la romanizacion de calahorra","la rioja|calahorra|museo de la verdura","la rioja|calahorra|museo diocesano y catedralicio","la rioja|enciso|museo cretacico de la rioja","la rioja|haro|museo del torreon seccion de arte contemporaneo del museo de la rioja","la rioja|igea|centro de interpretacion paleontologica de la rioja","la rioja|logrono|museo de la rioja","la rioja|najera|fundacion museo historico arqueologico najerillense","la rioja|santo domingo de la calzada|catedral de santo domingo de la calzada","las palmas|arrecife|museo internacional de arte contemporaneo miac","las palmas|arucas|museo municipal de arucas","las palmas|betancuria|museo arqueologico de fuerteventura","las palmas|galdar|casa museo antonio padron","las palmas|galdar|museo y parque arqueologico cueva pintada","las palmas|moya|casa museo tomas morales","las palmas|oliva la|museo del grano la cilla","las palmas|palmas de gran canaria las|casa de colon","las palmas|palmas de gran canaria las|casa museo perez galdos","las palmas|palmas de gran canaria las|centro atlantico de arte moderno","las palmas|palmas de gran canaria las|el museo canario","las palmas|palmas de gran canaria las|fundacion canaria museo elder de la ciencia y la tecnologia","las palmas|palmas de gran canaria las|museo diocesano de arte sacro","las palmas|palmas de gran canaria las|museo naval de las palmas de gran canaria","las palmas|puerto del rosario|casa museo doctor mena","las palmas|puerto del rosario|casa museo unamuno","las palmas|puerto del rosario|ecomuseo de la alcogida","las palmas|san nicolas de tolentino|museo vivo la aldea","las palmas|santa lucia|museo la fortaleza","las palmas|tahiche|museo de la fundacion cesar manrique","las palmas|tejeda|museo de esculturas abraham cardenes","las palmas|telde|casa museo leon y castillo","leon|astorga|museo del chocolate de astorga","leon|astorga|museo romano de astorga","leon|astorga|palacio gaudi museo de los caminos","leon|baneza la|coleccion museografica de la cofradia de nuestro padre jesus nazareno","leon|baneza la|museo fabrica de harinas la unica","leon|bembibre|museo alto bierzo","leon|cacabelos|museo arqueologico municipal de cacabelos","leon|leon|musac museo de arte contemporaneo de castilla y leon","leon|leon|museo casa botines gaudi","leon|leon|museo de leon","leon|leon|museo sierra pambley","leon|mansilla de las mulas|museo de los pueblos leoneses","leon|ponferrada|la fabrica de luz museo de la energia","leon|ponferrada|museo de la radio luis del olmo","leon|ponferrada|museo del bierzo","leon|ponferrada|museo del ferrocarril de ponferrada","leon|sabero|museo de la siderurgia y la mineria de castilla y leon","leon|santa elena de jamuz|museo alfar de jimenez de jamuz","leon|santiago millas|museo de la arrieria maragata","leon|truchas|museo y centro didactico del encaje de castilla y leon truchas","leon|val de san lorenzo|batan museo y c i textil la comunal","leon|valencia de don juan|museo del castillo de valencia de don juan","leon|villafranca del bierzo|museo de ciencias naturales y etnografico de los padres paules","leon|villagaton|museo del ferrocarril transporte comunicaciones y mineria de branuelas","leon|villar del monte|museo del encaje de villar del monte","lleida|balaguer|museu de la noguera","lleida|cervera|museu comarcal de cervera","lleida|esterri d aneu|ecomuseu de les valls d aneu","lleida|guissona|museu de guissona eduard camps i cava","lleida|isona i conca della|museu de la conca della","lleida|lleida|morera museo de arte moderno y contemporaneo de lleida","lleida|lleida|museu de lleida diocesa i comarcal","lleida|seu d urgell la|museu diocesa d urgell","lleida|solsona|museu diocesa i comarcal de solsona","lleida|talarn|coleccion museografica de la academia general basica de suboficiales","lleida|tarrega|museu comarcal de l urgell","lleida|torre de cabdella la|museu hidroelectric de capdella","lleida|vielha e mijaran|museu dera val d aran","lugo|burela|coleccion visitable do barco museo boniteiro reina del carmen","lugo|castro de rei|museo do castro de viladonga","lugo|cervantes|palloza casa do sesto","lugo|cervo|museo historico de sargadelos","lugo|cervo|museo provincial do mar","lugo|fonsagrada a|museo comarcal da fonsagrada","lugo|friol|museo etnografico e da historia de san paio de narla","lugo|lancara|muvicla coleccion museografica viva e integrada do campo e a locomocion agraria","lugo|lourenza|museo de arte sacra de vilanova de lourenza","lugo|lugo|museo diocesano y catedralicio de lugo","lugo|lugo|museo provincial de lugo","lugo|lugo|obradoiro e arquivo de documentacion musical do centro de artesania e deseno","lugo|mondonedo|museo diocesano e catedralicio de mondonedo","lugo|monforte de lemos|museo de arte sacro de las clarisas de monforte","lugo|monforte de lemos|museo de nuestra senora de la antigua","lugo|pedrafita do cebreiro|museo etnografico do cebreiro","lugo|savinao o|ecomuseo de arxeriz","lugo|vilalba|museo de prehistoria e arqueoloxia de vilalba","lugo|viveiro|coleccion etnografica y de ceramica regal xunqueira","madrid|alcala de henares|casa hippolytus parque arqueologico ciudad romana de complutum","madrid|alcala de henares|centro de interpretacion del burgo de santiuste","madrid|alcala de henares|el antiquarium y el paso arqueologico del palacio arzobispal","madrid|alcala de henares|foro romano de complutum","madrid|alcala de henares|museo arqueologico y paleontologico de la comunidad de madrid","madrid|alcala de henares|museo casa natal de cervantes","madrid|alcobendas|centro de arte alcobendas","madrid|alcobendas|museo nacional de ciencia y tecnologia muncyt sede alcobendas","madrid|alcorcon|museo de arte en vidrio de alcorcon mava","madrid|alpedrete|museo cantero","madrid|aranjuez|casa del labrador","madrid|aranjuez|museo de faluas reales","madrid|aranjuez|palacio real de aranjuez","madrid|berrueco el|museo de la canteria al aire libre","madrid|boadilla del monte|coleccion banco santander","madrid|buitrago del lozoya|museo picasso coleccion eugenio arias","madrid|cabrera la|gabinete artistico la cabrera","madrid|chinchon|museo etnologico la posada","madrid|colmenar de oreja|museo municipal ulpiano checa","madrid|colmenar viejo|casa museo de la villa","madrid|colmenar viejo|coleccion museografica de farmacia militar","madrid|colmenar viejo|coleccion museografica de las unidades de helicopteros","madrid|escorial el|casita del principe","madrid|fresnedillas de la oliva|museo lunar centro de interpretacion espacial","madrid|hiruela la|museo etnografico la hiruela","madrid|horcajo de la sierra|museo etnologico de horcajuelo de la sierra","madrid|hoyo de manzanares|coleccion museografica de la academia de ingenieros","madrid|leganes|museo de escultura de leganes","madrid|madrid|biblioteca nacional de espana","madrid|madrid|calcografia nacional","madrid|madrid|casa museo fuente del rey fundacion amyc fran daurel","madrid|madrid|casa museo lope de vega","madrid|madrid|casita del principe el pardo","madrid|madrid|castillo de la alameda","madrid|madrid|coleccion de escultura contemporanea adif","madrid|madrid|coleccion de escultura contemporanea renfe operadora","madrid|madrid|coleccion del real observatorio de madrid","madrid|madrid|coleccion museografica de la guardia real","madrid|madrid|coleccion museografica de material pesado","madrid|madrid|coleccion museografica de sanidad militar","madrid|madrid|coleccion museografica de veterinaria militar","madrid|madrid|coleccion museografica del cuerpo militar de intervencion","madrid|madrid|coleccion museografica del real conservatorio superior de musica de madrid","madrid|madrid|coleccion telefonica","madrid|madrid|ermita de san antonio de la florida","madrid|madrid|fundacion enaire","madrid|madrid|fundacion infante de orleans","madrid|madrid|fundacion maria cristina masaveu peterson","madrid|madrid|fundacion real fabrica de tapices","madrid|madrid|galeria de las colecciones reales","madrid|madrid|imprenta municipal artes del libro","madrid|madrid|monasterio de las descalzas reales","madrid|madrid|museo africano mundo negro","madrid|madrid|museo arqueologico nacional","madrid|madrid|museo casa de la moneda","madrid|madrid|museo cerralbo","madrid|madrid|museo de aeronautica y astronautica","madrid|madrid|museo de america","madrid|madrid|museo de anatomia comparada de vertebrados","madrid|madrid|museo de arte contemporaneo madrid","madrid|madrid|museo de artes y tradiciones populares centro cultural la corrala universidad autonoma de madrid","madrid|madrid|museo de astronomia y geodesia","madrid|madrid|museo de bomberos de madrid","madrid|madrid|museo de cera","madrid|madrid|museo de escultura al aire libre de la castellana","madrid|madrid|museo de historia de la comunidad judia de madrid","madrid|madrid|museo de historia de madrid","madrid|madrid|museo de la etsi de telecomunicacion upm profesor joaquin serna","madrid|madrid|museo de la farmacia hispana","madrid|madrid|museo de la guardia civil","madrid|madrid|museo de la real academia de bellas artes de san fernando","madrid|madrid|museo de la real academia nacional de farmacia","madrid|madrid|museo de san isidro los origenes de madrid","madrid|madrid|museo de zoologia iberica antonio notario upm","madrid|madrid|museo del ferrocarril de madrid","madrid|madrid|museo del prado","madrid|madrid|museo del romanticismo","madrid|madrid|museo del traje centro de investigacion del patrimonio etnologico","madrid|madrid|museo geominero instituto geologico y minero de espana","madrid|madrid|museo historico minero don felipe de borbon y grecia","madrid|madrid|museo ico","madrid|madrid|museo lazaro galdiano","madrid|madrid|museo nacional centro de arte reina sofia","madrid|madrid|museo nacional de antropologia","madrid|madrid|museo nacional de artes decorativas","madrid|madrid|museo nacional de ciencia y tecnologia muncyt sede madrid delicias","madrid|madrid|museo nacional de ciencias naturales","madrid|madrid|museo nacional del prado","madrid|madrid|museo nacional del romanticismo","madrid|madrid|museo nacional thyssen bornemisza","madrid|madrid|museo naval","madrid|madrid|museo pedagogico de arte infantil","madrid|madrid|museo postal y telegrafico","madrid|madrid|museo sorolla","madrid|madrid|museo taurino de la plaza de las ventas de madrid","madrid|madrid|museo tecnologico","madrid|madrid|museo tiflologico de la once","madrid|madrid|palacio de liria","madrid|madrid|palacio real de el pardo","madrid|madrid|palacio real de madrid","madrid|madrid|panteon de hombres ilustres","madrid|madrid|real armeria","madrid|madrid|real jardin botanico csic","madrid|madrid|real monasterio de la encarnacion","madrid|madrid|templo de debod","madrid|madrid|territorio atleti","madrid|madrid|tour bernabeu museo real madrid","madrid|manzanares el real|coleccion museografica del castillo de manzanares el real","madrid|miraflores de la sierra|espacio para la poesia vicente aleixandre","madrid|morata de tajuna|ambaja amigos del museo de la batalla del jarama","madrid|mostoles|casa museo andres torrejon","madrid|mostoles|museo centro de arte dos de mayo","madrid|mostoles|museo de la ciudad de mostoles","madrid|navas del rey|museo del guardia civil coleccion privada de d angel bravo","madrid|nuevo baztan|centro de interpretacion de nuevo baztan","madrid|olmeda de las fuentes|coleccion de pintura de olmeda de las fuentes","madrid|paracuellos de jarama|coleccion museografica de las unidades paracaidistas","madrid|san lorenzo de el escorial|basilica de la santa cruz del valle de los caidos","madrid|san lorenzo de el escorial|casita del infante","madrid|san lorenzo de el escorial|real monasterio de san lorenzo de el escorial","madrid|san martin de la vega|coleccion museografica del instituto tecnologico de la maranosa","madrid|san sebastian de los reyes|museo etnografico el caseron","madrid|serranillos del valle|museo al aire libre","madrid|tielmes|museo casa y escuela rural","madrid|torrejon de ardoz|coleccion museografica del automovil","madrid|torrejon de ardoz|la casa grande museo de iconos","madrid|torrejon de ardoz|museo de la ciudad","madrid|torremocha de jarama|museo de la agricultura","madrid|tres cantos|museo de metrologia museo de pesas y medidas","madrid|valdemanco|coleccion de arte fundacion berrutti","madrid|valdemorillo|cueva museo de ceramica y vidrio de valdemorillo","madrid|valdemorillo|museo eduardo barreiros","madrid|valdemorillo|museo taurino de valdemorillo","madrid|villaconejos|museo del melon","madrid|villamanta|museo etnologico casa del tio breva","madrid|villarejo de salvanes|museo del cine","madrid|villarejo de salvanes|museo etnografico de la casa de la tercia","malaga|alhaurin el grande|museo del pan","malaga|almachar|museo de la pasa","malaga|alora|museo municipal de alora rafael leria","malaga|alora|museo municipal rafael leria","malaga|antequera|conjunto arqueologico de los dolmenes de antequera","malaga|antequera|museo de la ciudad de antequera","malaga|archidona|museo municipal","malaga|benalauria|museo de benalauria","malaga|benalauria|museo del molino de antonio almagro","malaga|benalmadena|museo felipe orlando","malaga|cartama|coleccion museografica","malaga|casares|casa natal de blas infante","malaga|colmenar|museo de historia y tradiciones de colmenar y los montes de malaga","malaga|colmenar|museo de la miel","malaga|competa|museo de artes y costumbres","malaga|estepona|museo etnografico","malaga|estepona|museo municipal de estepona","malaga|estepona|museo paleontologico","malaga|frigiliana|museo arqueologico de frigiliana","malaga|genalguacil|museo de arte contemporaneo","malaga|malaga|centro de arte contemporaneo de malaga","malaga|malaga|coleccion museografica del vidrio y cristal de malaga","malaga|malaga|museo aeronautico","malaga|malaga|museo carmen thyssen","malaga|malaga|museo carmen thyssen malaga","malaga|malaga|museo casa natal picasso","malaga|malaga|museo de bordados de la trinidad","malaga|malaga|museo de malaga","malaga|malaga|museo del automovil y de la moda de malaga","malaga|malaga|museo del patrimonio municipal de malaga","malaga|malaga|museo del vino","malaga|malaga|museo interactivo de la musica de malaga","malaga|malaga|museo jorge rando","malaga|malaga|museo picasso malaga","malaga|malaga|museo revello de toro","malaga|manilva|museo arqueologico municipal de manilva","malaga|marbella|museo del grabado espanol contemporaneo","malaga|marbella|museo ralli","malaga|mijas|carromato de mijas museo de miniaturas","malaga|mijas|centro de arte contemporaneo","malaga|mijas|museo historico etnologico","malaga|mijas|museo historico etnologico de mijas","malaga|mollina|museo de belenes","malaga|nerja|museo de nerja","malaga|periana|museo del aceite de mondron","malaga|pizarra|museo municipal de pizarra","malaga|riogordo|museo etnografico","malaga|ronda|museo joaquin peinado","malaga|ronda|museo joaquin peinado de ronda","malaga|ronda|museo lara de ronda","malaga|ronda|museo municipal de ronda","malaga|ronda|palacio de mondragon","malaga|sayalonga|museo morisco","malaga|teba|museo historico municipal","malaga|teba|museo historico municipal de teba","malaga|tolox|museo de arte y tradiciones populares","malaga|velez malaga|cac francisco hernandez","malaga|velez malaga|museo de semana santa","malaga|velez malaga|museo de velez malaga","malaga|velez malaga|museo de velez malaga mvvel","malaga|villanueva de algaidas|sistema museo berrocal","malaga|yunquera|museo francisco sola","melilla|melilla|asociacion de estudios melillenses","melilla|melilla|coleccion permente de arte sacro","melilla|melilla|museo casa del reloj","melilla|melilla|museo de arqueologia e historia de melilla","melilla|melilla|museo de fosiles y minerales de melilla","melilla|melilla|museo egipcio de melilla m e m","melilla|melilla|museo electrico de melilla","melilla|melilla|museo etnografico de las culturas amazigh y sefardi","melilla|melilla|museo historico militar de melilla","murcia|abaran|coleccion museografica de abaran","murcia|aguilas|museo arqueologico municipal y centro de interpretacion del mar","murcia|alcantarilla|museo etnologico de la huerta de murcia","murcia|alhama de murcia|museo arqueologico los banos","murcia|archena|museo de archena","murcia|blanca|fundacion pedro cano","murcia|bullas|museo del vino de bullas","murcia|calasparra|museo arqueologico la encomienda","murcia|caravaca de la cruz|museo arqueologico municipal de la soledad","murcia|caravaca de la cruz|museo de arte sacro de la vera cruz","murcia|caravaca de la cruz|museo de la musica etnica de barranda","murcia|cartagena|museo arqueologico municipal de cartagena enrique escudero de castro","murcia|cartagena|museo del foro romano molinete","murcia|cartagena|museo historico militar de cartagena seccion delegada del museo historico militar de sevilla","murcia|cartagena|museo nacional de arqueologia subacuatica arqva","murcia|cartagena|museo naval de cartagena","murcia|cartagena|museo regional de arte moderno","murcia|cartagena|museo teatro romano de cartagena","murcia|cehegin|museo arqueologico municipal de cehegin","murcia|cieza|museo de siyasa","murcia|jumilla|museo jesus nazareno de jumilla","murcia|jumilla|museo municipal jeronimo molina","murcia|lorca|mass museo azul de semana santa","murcia|lorca|mubbla museo de bordados paso blanco","murcia|lorca|museo arqueologico municipal de lorca","murcia|mazarron|museo arqueologico municipal factoria romana de salazones","murcia|molina de segura|museo del enclave de la muralla mudem","murcia|mula|museo ciudad de mula","murcia|mula|museo de arte iberico el cigarralejo","murcia|murcia|coleccion museografica casa del belen de puente tocinos","murcia|murcia|coleccion museografica casa museo de los caballos del vino","murcia|murcia|coleccion museografica de las ciencias y del patrimonio instituto alfonso x","murcia|murcia|coleccion museografica de moros y cristianos de murcia","murcia|murcia|museo arqueologico de murcia","murcia|murcia|museo de bellas artes de murcia","murcia|murcia|museo de la ciencia y el agua","murcia|murcia|museo de la ciudad de murcia","murcia|murcia|museo de la universidad de murcia","murcia|murcia|museo de salzillo","murcia|murcia|museo de santa clara la real","murcia|murcia|museo hidraulico de los molinos del rio","murcia|murcia|museo ramon gaya","murcia|ojos|coleccion museografica de belenes del mundo de ojos","murcia|puerto lumbreras|coleccion museografica de grafologia augusto vels","murcia|san pedro del pinatar|coleccion museografica palacio baron de benifayo","murcia|union la|museo minero","murcia|yecla|museo arqueologico municipal cayetano de mergelina","navarra|arteta|museo etnografico del reino de pamplona","navarra|berbinzana|museo y yacimiento arqueologico las eretas berbinzana","navarra|egues|fundacion museo jorge oteiza","navarra|estella lizarra|museo del carlismo","navarra|estella lizarra|museo gustavo de maeztu","navarra|irurre|centro henri lenaerts","navarra|javier|museo del castillo de javier","navarra|pamplona iruna|museo de navarra","navarra|pamplona iruna|museo universidad de navarra","navarra|roncal|casa museo julian gayarre","navarra|tudela|museo de tudela","navarra|tudela|museo munoz sola de arte moderno","navarra|tulebras|museo del monasterio de tulebras","navarra|zubieta|ecomuseo zubietako errota molino de zubieta","ourense|allariz|museo de arte sacro de santa clara real monasterio de santa clara","ourense|allariz|museo gallego do xoguete","ourense|allariz|parque etnografico do rio arnoia museo do coiro","ourense|amoeiro|fundacion cultural otero pedrayo","ourense|ourense|museo arqueologico provincial de ourense","ourense|ourense|museo catedralicio de ourense","ourense|ourense|museo municipal de ourense","ourense|ribadavia|museo del vino de galicia","ourense|ribadavia|museo etnologico ribadavia","ourense|vilar de santos|museo etnografico de la limia","palencia|aguilar de campoo|museo de escultura ursi","palencia|aguilar de campoo|museo rom romanico y territorio","palencia|ampudia|coleccion eugenio fontaneda castillo de ampudia","palencia|ampudia|museo de arte sacro de ampudia","palencia|astudillo|coleccion museografica palacio de pedro i convento de santa clara","palencia|baltanas|museo del cerrato castellano","palencia|becerril de campos|museo parroquial provincial santa maria","palencia|cervera de pisuerga|museo etnografico piedad isla","palencia|fuentes de valdepero|museo narciso maisterra","palencia|palencia|fundacion diaz caneja","palencia|palencia|museo de palencia","palencia|palencia|museo jeronimo arroyo","palencia|palenzuela|museo de palenzuela","palencia|saldana|museo de la villa romana de la olmeda","pontevedra|baiona|casa da navegacion","pontevedra|bueu|museo masso","pontevedra|cambados|coleccion etnografica e do vino de cambados","pontevedra|guarda a|museo arquelogico de santa trega masat","pontevedra|lalin|coleccion casa do patron","pontevedra|lalin|museo municipal ramon maria aller ulloa","pontevedra|marin|museo municipal manuel torres","pontevedra|ponteareas|museo municipal de ponteareas","pontevedra|pontevedra|museo provincial de pontevedra","pontevedra|tui|museo catedralicio de tui","pontevedra|tui|museo diocesano de tui","pontevedra|valga|museo da historia de valga","pontevedra|vigo|museo anfaco de la industria conservera","pontevedra|vigo|museo do mar de galicia","pontevedra|vigo|museo liste vigo","pontevedra|vigo|museo municipal de vigo quinones de leon","pontevedra|vigo|sala museo laxeiro","pontevedra|vilanova de arousa|casa museo valle inclan","salamanca|bejar|legado valeriano salas","salamanca|bejar|museo judio david melul","salamanca|bejar|museo municipal mateo hernandez","salamanca|bejar|museo textil de bejar","salamanca|ciudad rodrigo|coleccion museografica catedral de ciudad rodrigo","salamanca|doninos de salamanca|museo angel mateos mam","salamanca|guijuelo|museo de la industria chacinera guijuelo","salamanca|lumbrales|espacio museistico casa del conde","salamanca|salamanca|casa museo unamuno","salamanca|salamanca|casa museo zacarias gonzalez","salamanca|salamanca|museo art nouveau art deco casa lis","salamanca|salamanca|museo de historia de la automocion de salamanca","salamanca|salamanca|museo de salamanca","salamanca|salamanca|museo del comercio y la industria de salamanca","salamanca|salamanca|museo taurino de salamanca","salamanca|san cristobal de la cuesta|museo de antropologia giner abati","santa cruz de tenerife|frontera|ecomuseo y parque cultural de guinea","santa cruz de tenerife|garachico|castillo fortaleza de san miguel","santa cruz de tenerife|granadilla de abona|museo etnografico del instituto de granadilla de abona","santa cruz de tenerife|guia de isora|sala museo manuel martin gonzalez","santa cruz de tenerife|hermigua|museo etnografico de la gomera","santa cruz de tenerife|laguna la|lm arte coleccion","santa cruz de tenerife|laguna la|museo de historia y antropologia de tenerife","santa cruz de tenerife|laguna la|museo de la ciencia y el cosmos","santa cruz de tenerife|llanos de aridane los|museo arqueologico benahorita","santa cruz de tenerife|orotava la|entorno etnografico museo pajar","santa cruz de tenerife|orotava la|museo de artesania iberoamericana de tenerife","santa cruz de tenerife|puerto de la cruz|museo arqueologico del puerto de la cruz","santa cruz de tenerife|san sebastian de la gomera|museo arqueologico de la gomera","santa cruz de tenerife|santa cruz de la palma|museo insular de la palma","santa cruz de tenerife|santa cruz de tenerife|museo de ciencias naturales de tenerife","santa cruz de tenerife|santa cruz de tenerife|museo historico militar de canarias","santa cruz de tenerife|santa cruz de tenerife|museo municipal de bellas artes","santa cruz de tenerife|santa cruz de tenerife|tea tenerife espacio de las artes","santa cruz de tenerife|tijarafe|centro etnografico casa del maestro","santa cruz de tenerife|villa de mazo|parque arqueologico de belmaco","segovia|ayllon|museo obispo vellosillo","segovia|navas de riofrio|palacio real de riofrio","segovia|san ildefonso|museo tecnologico del vidrio","segovia|san ildefonso|palacio real de la granja de san ildefonso","segovia|segovia|coleccion museografica de la academia de artilleria","segovia|segovia|museo de arte contemporaneo esteban vicente","segovia|segovia|museo de segovia","segovia|segovia|museo de zuloaga","segovia|segovia|museo del alcazar de segovia","segovia|segovia|torreon de lozoya","segovia|sepulveda|museo de los fueros","sevilla|alcala de guadaira|museo de la ciudad de alcala de guadaira","sevilla|carmona|conjunto arqueologico de carmona","sevilla|carmona|museo de la ciudad de carmona","sevilla|casariche|coleccion museografica del mosaico romano de casariche jose herrera rodas","sevilla|castilblanco de los arroyos|museo etnografico y de arte contemporaneo de castilblanco de los arroyos","sevilla|coria del rio|museo de la autonomia de andalucia","sevilla|ecija|museo historico municipal de ecija","sevilla|gilena|coleccion museografica de gilena","sevilla|osuna|museo de osuna","sevilla|puebla de cazalla la|museo de arte contemporaneo jose maria moreno galvan","sevilla|rinconada la|museo de la rinconada colecciones arqueologicas y paleontologicas en memoria de francisco sousa","sevilla|santiponce|conjunto arqueologico de italica","sevilla|santiponce|museo municipal de santiponce fernando marmolejo","sevilla|sevilla|antiquarium de sevilla","sevilla|sevilla|archivo general de indias","sevilla|sevilla|casa fabiola coleccion mariano bellver","sevilla|sevilla|centro andaluz de arte contemporaneo","sevilla|sevilla|centro andaluz de arte contemporaneo caac","sevilla|sevilla|centro ceramica triana","sevilla|sevilla|espacio santa clara","sevilla|sevilla|museo arqueologico de sevilla","sevilla|sevilla|museo de artes y costumbres populares","sevilla|sevilla|museo de artes y costumbres populares de sevilla","sevilla|sevilla|museo de bellas artes de sevilla","sevilla|sevilla|museo de carruajes","sevilla|sevilla|museo del baile flamenco","sevilla|sevilla|museo historico militar de sevilla","sevilla|sevilla|museo maritimo de la torre del oro","sevilla|sevilla|patrimonium hispalense coleccion municipal de sevilla","sevilla|sevilla|real alcazar de sevilla","sevilla|valencina de la concepcion|museo de valencina monografico del yacimiento prehistorico","soria|agreda|museo de arte sacro de agreda iglesia de nuestra senora de la pena","soria|almarza|museo etnologico de san andres de soria","soria|caltojar|ermita de san baudelio de berlanga","soria|garray|yacimiento museo arqueologico de numancia","soria|mino de medinaceli|yacimiento museo arqueologico de ambrona","soria|montejo de tiermes|museo monografico de tiermes","soria|oncala|museo de tapices iglesia de san millan","soria|soria|monasterio de san juan de duero seccion medieval","soria|soria|museo numantino de soria","tarragona|alcover|museu d alcover","tarragona|amposta|museu de les terres de l ebre","tarragona|cambrils|museu d historia de cambrils","tarragona|espluga de francoli l|museu de la vida rural","tarragona|montblanc|museu comarcal de la conca de barbera","tarragona|reus|museu salvador vilaseca","tarragona|tarragona|museu d art modern de tarragona","tarragona|tarragona|museu diocesa de tarragona","tarragona|tarragona|museu nacional arqueologic de tarragona","tarragona|tortosa|museu de tortosa historic i arqueologic de les terres de l ebre","tarragona|valls|museu de valls","tarragona|vendrell el|fundacio apel les fenosa","tarragona|vendrell el|museu deu","tarragona|vendrell el|vil la casals museu pau casals","teruel|albarracin|museo aragones de paleontologia centro satelite de albarracin","teruel|albarracin|museo de albarracin","teruel|albarracin|museo de juguetes","teruel|albarracin|museo diocesano de albarracin","teruel|andorra|museo minero mwinas","teruel|arino|museo aragones de paleontologia sede valcaria","teruel|calaceite|museo juan cabre","teruel|calamocha|museo del jamon y la cultura popular","teruel|calanda|centro bunuel calanda","teruel|cantavieja|museo de las guerras carlistas de cantavieja","teruel|castellote|museo aragones de paleontologia centro satelite de castellote","teruel|escucha|centro minero pozo pilar de escucha","teruel|escucha|museo minero","teruel|galve|museo aragones de paleontologia sede legendark","teruel|guadalaviar|museo de la trashumancia","teruel|mas de las matas|museo de mas de las matas","teruel|molinos|museo del parque cultural de molinos coleccion eleuterio blasco ferrer","teruel|monreal del campo|museo del azafran","teruel|penarroya de tastavins|centro de interpretacion del porcino","teruel|penarroya de tastavins|museo aragones de paleontologia sede inhospitak","teruel|riodeva|museo aragones de paleontologia sede titania","teruel|rubielos de mora|fundacion museo salvador victoria","teruel|rubielos de mora|museo aragones de paleontologia sede region ambarina","teruel|teruel|museo aragones de paleontologia","teruel|teruel|museo de arte sacro de teruel","teruel|teruel|museo de teruel","teruel|utrillas|parque tematico de la mineria y el ferrocarril","toledo|ajofrin|museo jacinto guerrero","toledo|consuegra|asociacion cultural santisimo cristo de la vera cruz","toledo|consuegra|museo de arte sacro santo cristo de la vera cruz","toledo|consuegra|museo municipal de consuegra","toledo|esquivias|casa de cervantes","toledo|guadamur|museo de costumbres y artes populares de los montes de toledo","toledo|herreruela de oropesa|fundacion museo etnologico de herreruela","toledo|illescas|hospital santuario de nuestra sra de la caridad","toledo|lagartera|museo municipal marcial moreno pascual","toledo|madridejos|museo del azafran y etnografico","toledo|madridejos|museo etnologico silo del tio zoquete","toledo|menasalbas|museo etnologico de menasalbas","toledo|mora|museo del aceite","toledo|navalcan|museo etnografico","toledo|ocana|museo porticum salutis","toledo|orgaz|museo de la cultura visigoda de arisgotas","toledo|puebla de montalban la|museo la celestina","toledo|romeral el|museo del esparto","toledo|romeral el|museo etnografico","toledo|santa cruz de la zarza|coleccion permanente amalia avia","toledo|talavera de la reina|museo de ceramica ruiz de luna","toledo|talavera de la reina|museo de la sanidad","toledo|talavera de la reina|museo etnografico","toledo|toboso el|museo casa de dulcinea el toboso","toledo|toboso el|museo cervantino de el toboso","toledo|toboso el|museo de humor grafico dulcinea","toledo|toboso el|museo trinitarias","toledo|toledo|coleccion museografica de la academia de infanteria","toledo|toledo|coleccion roberto polo centro de arte moderno y contemporaneo de castilla la mancha","toledo|toledo|convento de santo domingo el antiguo","toledo|toledo|hospital de san juan bautista","toledo|toledo|ies el greco","toledo|toledo|museo de los concilios y de la cultura visigoda","toledo|toledo|museo de santa cruz","toledo|toledo|museo de tapices y textiles de la catedral","toledo|toledo|museo del convento de santa isabel de los reyes","toledo|toledo|museo del ejercito","toledo|toledo|museo del greco","toledo|toledo|museo del tesoro de la catedral de toledo","toledo|toledo|museo parroquia de santo tome","toledo|toledo|museo sefardi","toledo|toledo|museo taller del moro","toledo|toledo|real fundacion de toledo museo victorio macho","toledo|villacanas|casa museo de la tia sandalia","toledo|villacanas|museo etnografico de villacanas","toledo|villacanas|museo etnografico del silo","toledo|yebenes los|museo de ciencias naturales los yebenes","toledo|yebenes los|museo de la caza y la naturaleza","toledo|yuncos|museo de coches del cine","valencia|agullent|museu moli fariner d agullent","valencia|aielo de malferit|col leccio museografica permanent nino bravo","valencia|aielo de malferit|coleccion ceramica elvira aparicio","valencia|aielo de malferit|coleccion historia local aielo de malferit","valencia|alaquas|castell palau d alaquas","valencia|albaida|casa museu segrelles","valencia|albaida|museo internacional del toque manual de campanas de albaida","valencia|albaida|museu internacional de titelles d albaida","valencia|aldaia|museo del abanico","valencia|alginet|museo valenciano d historia natural","valencia|almoines|museo del ferrocarril alcoy gandia y puerto","valencia|alpuente|museo etnologico de alpuente","valencia|alpuente|museo paleontologico santa barbara mupal","valencia|alzira|museu municipal d alzira muma","valencia|aras de alpuente|ecomuseo de aras de los olmos","valencia|atzeneta d albaida|museo de las artesanias de atzeneta","valencia|benaguasil|museu etnologic","valencia|benetusser|museu historia de benetusser","valencia|benisoda|col leccio museografica d etnografia i costums de la vall d albaida","valencia|bicorp|ecomuseo de bicorp","valencia|bocairent|museo antonio ferri","valencia|bocairent|museu arqueologic municipal vicent casanova","valencia|bocairent|museu parroquial","valencia|bunol|coleccion museografica permanente de bunol","valencia|burjassot|coleccion museografica permanente de tecnologias de la informacion y la comunicacion de la universidad de valencia","valencia|burjassot|museu de geologia de la universitat de valencia","valencia|camporrobles|coleccion museografica raul gomez","valencia|caudete de las fuentes|coleccion museografica permanente luis garcia de fuentes","valencia|chelva|coleccion museografica arqueologica de chelva","valencia|chera|centro de divulgacion cultural coleccion museografica geologica","valencia|cofrentes|museo del castillo de cofrentes","valencia|cullera|museu municipal d historia i arqueologia","valencia|enguera|casa de la cultura de enguera","valencia|estivella|museu parroquial dels sants joans","valencia|font de la figuera la|col leccio museografica permanent de la font de la figuera","valencia|fuenterrobles|coleccion museografica de la vida rural y etnografia de fuenterrobles","valencia|gandia|museu arqueologic de gandia maga","valencia|gandia|museu faller de gandia","valencia|genoves|museu de la pilota","valencia|llanera de ranes|col leccio museografica d etnologia lluis perales","valencia|llanera de ranes|col leccio museografica de l acuarel la rafael boluda","valencia|lliria|museu arqueologic de lliria","valencia|llosa de ranes|casa del pozo","valencia|manises|museo de fotografia mumaf carlos sanchis garcia","valencia|manises|museu de ceramica de manises","valencia|massamagrell|col leccio de castes i races de bous de toreig","valencia|meliana|mosmel","valencia|millares|coleccion jose martinez royo","valencia|mislata|museo de historia de valencia","valencia|mogente moixent|museo arqueologico de moixent","valencia|moncada|museu arqueologic municipal de moncada","valencia|montesa|museu parroquial de montesa","valencia|montroy|museo valenciano de la miel","valencia|oliva|museu arqueologic d oliva","valencia|olleria l|col leccio museografica del vidre de l olleria","valencia|olocau|coleccion museografica casa de la senyoria de la villa de olocau","valencia|ontinyent|museu arqueologic d ontinyent i la vall d albaida","valencia|paiporta|museu de la rajoleria de paiporta","valencia|paterna|col leccio museografica permanent de l observatori astronomic de l universitat de valencia","valencia|paterna|museu municipal de ceramica de paterna","valencia|pedralba|pedralba dos mil museo de arte contemporaneo","valencia|pobla de vallbona la|col leccio museografica permanent la casa gran","valencia|potries|museu etnologic cassoleria d angel dominguez","valencia|puig|museu de la impremta i de les arts grafiques","valencia|quartell|moli nou","valencia|requena|caserio rural de sisternas","valencia|requena|museo de arte contemporaneo florencio de la fuente","valencia|requena|museo municipal de requena","valencia|riba roja de turia|museo de ceramica del castillo muca","valencia|riba roja de turia|museo visigodo del pla de nadal mupla","valencia|sagunto sagunt|centro arqueologico saguntino","valencia|sagunto sagunt|col leccio de la confraria de la purissima sang del nostre senyor jesus","valencia|sagunto sagunt|museo arqueologico de sagunto","valencia|silla|museu d historia i arqueologia de silla mars","valencia|sot de chera|almazara del conde","valencia|sueca|casa museo joan fuster","valencia|torrella|museu etnologic municipal de torrella","valencia|torrent|col leccio museografica de la setmana santa","valencia|torrent|col leccio museografica permanent de l hort de trenor","valencia|torrent|museu comarcal de l horta sud josep ferris march","valencia|utiel|coleccion museografica casa alamanzon","valencia|valencia|art major de la seda","valencia|valencia|casa museo de blasco ibanez","valencia|valencia|casa museu jose benlliure","valencia|valencia|centro arqueologico de la almoina","valencia|valencia|col leccio cientifico medica del institut interuniversitari lopez pinero de la universitat de valencia","valencia|valencia|coleccion manaut","valencia|valencia|coleccion museografica de grabado esmalte a fuego y escultura","valencia|valencia|coleccion museografica de las escuelas de artesanos","valencia|valencia|institut valencia d art modern ivam","valencia|valencia|jardi botanic","valencia|valencia|l etno museu valencia d etnologia","valencia|valencia|la nau museu de la universitat de valencia","valencia|valencia|museo campus escultorico de la universitat politecnica de valencia mucaes upv","valencia|valencia|museo de historia de la telecomunicacion vicente miralles segarra","valencia|valencia|museo de informatica","valencia|valencia|museo de la semana santa marinera salvador caurin","valencia|valencia|museo del valencia cf","valencia|valencia|museo fallero","valencia|valencia|museo historico militar de valencia","valencia|valencia|museo mariano de valencia muma","valencia|valencia|museo nacional de ceramica y artes suntuarias","valencia|valencia|museo nacional de ceramica y artes suntuarias gonzalez marti","valencia|valencia|museo taurino de valencia","valencia|valencia|museu de belles arts de valencia","valencia|valencia|museu de ciencies naturals","valencia|valencia|museu de la ciutat de valencia","valencia|valencia|museu de les ciencies","valencia|valencia|museu de prehistoria","valencia|valencia|museu del conjunt hospitalari de sant joan de l hospital","valencia|valencia|museu del patriarca","valencia|valencia|museu valencia de la il lustracio i de la modernitat muvim","valencia|vallada|museu arqueologic municipal de vallada","valencia|villar del arzobispo|coleccion museografica permanente casa de los cinteros","valencia|xativa|museu de l almodi","valladolid|cogeces del monte|museo del ayer","valladolid|iscar|museo mariemma","valladolid|medina de rioseco|museo de san francisco","valladolid|medina de rioseco|museo de semana santa","valladolid|medina del campo|museo de las ferias","valladolid|mucientes|aula museo paco diez","valladolid|penafiel|museo comarcal de arte sacro de penafiel","valladolid|santovenia de pisuerga|coleccion museografica de medios pesados del regimiento farnesio","valladolid|tordehumos|ecomuseo de tordehumos","valladolid|tordesillas|museo y centro didactico del encaje de castilla y leon","valladolid|tordesillas|real monasterio de santa clara","valladolid|uruena|fundacion centro etnografico joaquin diaz","valladolid|uruena|museo de la musica luis delgado","valladolid|valladolid|casa jose zorrilla","valladolid|valladolid|coleccion museografica de la academia de caballeria","valladolid|valladolid|museo casa de cervantes","valladolid|valladolid|museo de arte africano arellano alonso de la uva","valladolid|valladolid|museo de la ciencia de valladolid","valladolid|valladolid|museo de la real academia de bellas artes de la purisima concepcion","valladolid|valladolid|museo de la universidad de valladolid","valladolid|valladolid|museo de san joaquin y santa ana","valladolid|valladolid|museo de valladolid","valladolid|valladolid|museo nacional de escultura","valladolid|valladolid|museo oriental","valladolid|valladolid|museo patio herreriano de arte contemporaneo espanol","zamora|morales de toro|museo del vino de pagos del rey s l","zamora|moreruela de tabara|museo etnografico comarcal santa eulalia de tabara","zamora|muelas del pan|museo de arqueologia y alfareria de muelas del pan","zamora|santibanez de vidriales|coleccion museografica de los campamentos romanos de petavonium","zamora|toro|museo de arte sacro de san salvador de los caballeros","zamora|toro|museo de arte sacro monasterio sancti spiritus","zamora|zamora|museo de zamora","zamora|zamora|museo diocesano de zamora","zamora|zamora|museo etnografico de castilla y leon","zaragoza|aguaron|museo de pintura contemporanea marin bosqued","zaragoza|alagon|museo de arte contemporaneo hispano mexicano","zaragoza|calatayud|coleccion museografica de la academia logistica","zaragoza|calatayud|museo de calatayud","zaragoza|calatayud|museo de la colegiata de santa maria","zaragoza|carinena|museo del vino de la d o p carinena","zaragoza|ejea de los caballeros|fundacion aquagraria","zaragoza|fabara|museo virgilio albiac","zaragoza|fayon|maria pilar burges espacio fayon","zaragoza|fayon|museo de la batalla del ebro","zaragoza|mequinenza|museos de mequinenza","zaragoza|utebo|centro cultural mariano mesonada museo orus","zaragoza|velilla de ebro|museo de zaragoza centro monografico de la colonia celsa","zaragoza|vera de moncayo|museo del vino de la d o campo de borja","zaragoza|zaragoza|alma mater museum museo diocesano","zaragoza|zaragoza|coleccion museografica de la academia general militar","zaragoza|zaragoza|coleccion museografica de la brigada de caballeria ii","zaragoza|zaragoza|emoz escuela museo origami zaragoza","zaragoza|zaragoza|instituto aragones de arte y cultura contemporaneos iaacc pablo serrano","zaragoza|zaragoza|museo de ciencias naturales de la universidad de zaragoza","zaragoza|zaragoza|museo de la cerveza la zaragozana","zaragoza|zaragoza|museo de las termas publicas de caesaraugusta","zaragoza|zaragoza|museo de zaragoza","zaragoza|zaragoza|museo de zaragoza seccion ceramica","zaragoza|zaragoza|museo de zaragoza seccion etnologia","zaragoza|zaragoza|museo del foro de caesaraugusta","zaragoza|zaragoza|museo del fuego y de los bomberos","zaragoza|zaragoza|museo del puerto fluvial de caesaraugusta","zaragoza|zaragoza|museo del teatro de caesaraugusta","zaragoza|zaragoza|museo goya coleccion ibercaja museo camon aznar","zaragoza|zaragoza|museo pablo gargallo"]);
// END MUSEOS PERMANENTES
const museumKeyPart=s=>norm(s).replace(/[^a-z0-9]+/g,' ').trim();
function isPermanentMuseumVisit(e){
 if(e.scheduleType!=='recurrente')return false;
 const prefix=[e.province,e.city].map(museumKeyPart).join('|')+'|';
 const title=museumKeyPart(e.title);
 return permanentMuseumKeys.has(prefix+title);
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
 // Una visita ordinaria ya catalogada no es una actividad temporal; las exposiciones y talleres conservan sus fechas.
 all=all.filter(e=>!isPermanentMuseumVisit(e));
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
