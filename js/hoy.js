(() => {
  'use strict';
  const date = new Date();
  const day = value => new Intl.DateTimeFormat('sv-SE', {timeZone:'Europe/Madrid',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(value));
  const today = day(date), month = Number(today.slice(5,7))-1;
  const seed = Math.floor(Date.parse(today+'T00:00:00Z')/864e5);
  const el = id => document.getElementById(id);
  const norm = s => String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
  const selection = (a, n=0) => a.length ? a[((seed+n)%a.length+a.length)%a.length] : null;
  const clock = value => new Intl.DateTimeFormat('es-ES',{timeZone:'Europe/Madrid',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(value));
  const fmtDay = s => /^\d{4}-\d{2}-\d{2}$/.test(s||'') ? s.split('-').reverse().join('/') : '';
  const safeUrl = (v, fallback) => {try{const u=new URL(v,location.origin);return ['http:','https:'].includes(u.protocol)?u.href:fallback;}catch(_){return fallback;}};
  function show(k,title,meta,href,label){
    const card=el('hoy-'+k); if(!card)return;
    card.querySelector('h3').textContent=title;
    card.querySelector('p').textContent=meta;
    const link=card.querySelector('a');
    link.href=safeUrl(href,link.getAttribute('href'));link.textContent=label+' ↗';
  }
  async function get(url,timeout=14000){
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),timeout);
    try{const r=await fetch(url,{signal:controller.signal,headers:{accept:'application/json'}});if(!r.ok)throw Error('HTTP '+r.status);return await r.json();}
    finally{clearTimeout(timer);}
  }
  const label=el('hoy-date');
  if(label)label.textContent=new Intl.DateTimeFormat('es-ES',{timeZone:'Europe/Madrid',weekday:'long',day:'numeric',month:'long'}).format(date);
  // Solo equivalencias explícitas: no confundir conserva con pescado fresco.
  const aliases={
    'fresa y freson':['fresa','fresas','freson'],'manzana':['manzana','manzana golden'],
    'acelga':['acelgas'],'ajo':['ajo'],'esparrago verde':['esparragos verdes'],
    'espinaca':['espinacas','espinacas baby'],'guisante':['guisantes'],
    'judia verde':['judias verdes'],'lechuga':['lechuga','lechuga romana'],
    'pimiento':['pimiento','pimiento verde','pimiento italiano','pimiento rojo'],
    'tomate':['tomate','tomate rosa','tomate verde','tomate cherry','tomates cherry'],
    'uva':['uvas'],'caballa / verdel':['caballa'],'almejas':['almejas'],'sepia':['sepia','choco','chocos']
  };
  function chooseFood(calendar,recipes){
    const valid=calendar.filter(f=>Array.isArray(f.months)&&f.months[month]===2);
    const pairs=valid.map(food=>{
      const terms=aliases[norm(food.name)]||[norm(food.name)];
      return {food,recipes:recipes.filter(r=>r.name&&Array.isArray(r.ingredients)&&r.ingredients.some(i=>terms.includes(norm(i))))};
    }).filter(p=>p.recipes.length);
    const pair=selection(pairs);
    return pair?{food:pair.food,recipe:selection(pair.recipes,Math.floor(seed/pairs.length))}:{food:selection(valid),recipe:selection(recipes)};
  }
  async function kitchen(){
    let cal=[],recipes=[];
    await Promise.allSettled([get('/de-temporada/calendario-hoy.json').then(d=>{if(Array.isArray(d))cal=d;}),get('/cocina/recetas.json').then(d=>{if(Array.isArray(d))recipes=d;})]);
    const {food,recipe}=chooseFood(cal,recipes);
    if(food){
      // La selección se basa en el calendario, no en oscilaciones del precio.
      show('food',food.name,'En temporada este mes.','/de-temporada/','Consultar temporada');
      get('/de-temporada/indicadores-precios.json').then(d=>{
        const item=d.schema===2&&d.items?.[food.id];
        if(!item||!item.currentSeries||!item.date||Date.parse(today)-Date.parse(item.date)>21*864e5)return;
        const level={minimum:'En su mínimo',maximum:'En su máximo','very-low':'Cerca de su mínimo',low:'Nivel bajo',middle:'Nivel intermedio',high:'Nivel alto','very-high':'Cerca de su máximo'}[item.level];
        if(level)show('food',food.name,'En temporada · '+level.toLowerCase()+' ('+(item.source==='mapa'?'origen':'minorista')+').','/de-temporada/','Consultar temporada');
      }).catch(()=>{});
    }
    if(recipe){
      const linked=food&&Array.isArray(recipe.ingredients)&&recipe.ingredients.some(i=>(aliases[norm(food.name)]||[norm(food.name)]).includes(norm(i)));
      const meta=[linked?'Con '+food.name.toLowerCase():recipe.category,Number.isFinite(recipe.time)?recipe.time+' min aprox.':''].filter(Boolean).join(' · ');
      show('recipe',recipe.name,meta,'/cocina/?receta='+encodeURIComponent(recipe.name)+'#receta-de-hoy','Ver receta');
    }
  }
  function isTonight(p){
    if(!p||!p.titulo||!p.canal||!Number.isFinite(Date.parse(p.inicio)))return false;
    return day(p.inicio)===today&&Date.parse(p.inicio)>Date.now()&&Number(clock(p.inicio).slice(0,2))>=19;
  }
  async function film(){
    try{
      const data=await get('/api/hoy?tipo=cine&dia='+today,41000);
      const p=selection((data.peliculas||[]).filter(isTonight));
      if(!p){show('film','Sin película confirmada','No hay una emisión de esta noche confirmada en las fuentes consultadas.','/cine/#gratis','Ver opciones gratuitas');return;}
      show('film',p.titulo,p.canal+' · '+clock(p.inicio)+' h · TDT en abierto','/cine/#tele','Ver programación');
    }catch(_){show('film','Cartelera no disponible','Consulta las opciones gratuitas de cine.','/cine/#gratis','Ver cine gratis');}
  }
  async function book(){
    let d;
    try{d=await get('/api/hoy?tipo=libros&dia='+today,28000);if(Array.isArray(d.libros)&&fmtDay(d.fecha)){try{localStorage.setItem('apanate-hoy-libros-v1',JSON.stringify(d));}catch(_){}}}
    catch(_){try{const candidates=['apanate-hoy-libros-v1','apanate-libros-ranking-verificado-v1'].map(k=>{try{return JSON.parse(localStorage.getItem(k)||'null');}catch(_){return null;}}).filter(x=>Array.isArray(x?.libros)&&fmtDay(x.fecha)).sort((a,b)=>b.fecha.localeCompare(a.fecha));d=candidates[0];}catch(_){}}
    const books=Array.isArray(d?.libros)?d.libros.filter(b=>b.titulo&&b.autor):[];
    const b=selection(books,3);
    if(b&&fmtDay(d.fecha))show('book',b.titulo,b.autor+' · Lista del '+fmtDay(d.fecha),'/libros/','Consultar libros y bibliotecas');
    else show('book','Descubre una lectura','Consulta las listas de libros y bibliotecas.','/libros/','Ver libros');
  }
  // Museos gratuitos del catálogo local de ¡Apáñate hoy! (24-12-2026).
  // Recomendación estable por día: no afirma que el museo esté abierto hoy.
  const museums = [["Museo Casa Natal de Jovellanos","Gijón","Asturias","https://www.gijon.es/es/directorio/museo-casa-natal-de-jovellanos"],["Museo del Ferrocarril de Asturias","Gijón","Asturias","https://www.gijon.es/es/directorio/museo-del-ferrocarril-de-asturias"],["Muséu del Pueblu d’Asturies","Gijón","Asturias","https://cabuenes.gijon.es/es/directorio/museu-del-pueblu-dasturies"],["Museo Arqueológico de Asturias","Oviedo","Asturias","https://museoarqueologico.asturias.es/visitanos"],["Museo de Bellas Artes de Asturias","Oviedo","Asturias","https://www.museobbaa.com/visita/horarios-y-precios/"],["Museo Municipal de Algeciras","Algeciras","Cádiz","https://www.andalucia.org/listing/museo-municipal-de-algeciras/16241102/"],["Museo de Chiclana","Chiclana de la Frontera","Cádiz","https://emsisa.chiclana.es/gestionamos/museo-de-chiclana"],["Museo Municipal de San Roque","San Roque","Cádiz","https://directoriomuseos.mcu.es/dirmuseos/generaPDF.do?id=367&tipoPDF=fichaDetalle"],["Museo Vázquez Díaz","Nerva","Huelva","https://www.andalucia.org/listing/museo-v%C3%A1zquez-d%C3%ADaz/15869102/"],["Museo de Historia de Madrid","Madrid","Madrid","https://www.madrid.es/portales/munimadrid/es/Inicio/Cultura-ocio-y-deporte/Cultura-y-ocio/Museo-de-Historia-de-Madrid/"],["Museo del Pan","Alhaurín el Grande","Málaga","https://www.museosdemalaga.com/museos/museo-del-pan/"],["Museo de la Pasa","Almáchar","Málaga","https://sipamuvapasamalaga.com/productos/museo-de-la-pasa-de-almachar/"],["Museo Municipal","Archidona","Málaga","https://archidonaturismo.com/cultura/"],["Museo Felipe Orlando","Benalmádena","Málaga","https://www.benalmadena.es/contenido.php?m=museo-informacion&s=ubicacion-contacto-y-servicios"],["Museo de Artes y Costumbres","Cómpeta","Málaga","https://sipamuvapasamalaga.com/productos/museo-de-artes-y-costumbres-de-competa/"],["Museo Paleontológico","Estepona","Málaga","https://turismo.estepona.es/lugares/museo-paleontologico/"],["Museo Aeronáutico","Málaga","Málaga","https://www.malaga.eu/la-ciudad/instalaciones-y-espacios/detalle-de-la-instalacion/?id=1680"],["Museo Jorge Rando","Málaga","Málaga","https://www.juntadeandalucia.es/cultura/agendaculturaldeandalucia/espacios/museo-jorge-rando"],["Museo Morisco","Sayalonga","Málaga","https://sipamuvapasamalaga.com/productos/museo-morisco-de-sayalonga/"],["Museo Histórico Municipal","Teba","Málaga","https://conoceteba.com/museos/museo-historico-municipal/"],["Museo de Vélez-Málaga","Vélez-Málaga","Málaga","https://culturamuseovelez.es/?page_id=420"],["Museo Francisco Sola","Yunquera","Málaga","https://www.yunquera.es/punto-de-informacion-yunquera-te-espera"],["Museo de la Autonomía de Andalucía","Coria del Río","Sevilla","https://www.museodelaautonomia.es/informacion-visitas"],["Museo Histórico Militar de Sevilla","Sevilla","Sevilla","https://patrimoniocultural.defensa.gob.es/es/centros/museo-sevilla/portada"]];
  function museumOfTheDay(city='',province=''){
    const local=city ? museums.filter(m=>norm(m[1])===norm(city)&&(!province||norm(m[2])===norm(province))) : [];
    const provincial=province ? museums.filter(m=>norm(m[2])===norm(province)) : [];
    const andalucia=['almeria','cadiz','cordoba','granada','huelva','jaen','malaga','sevilla','andalucia'];
    const regional=andalucia.includes(norm(province)) ? museums.filter(m=>andalucia.includes(norm(m[2]))) : [];
    const pool=local.length?local:provincial.length?provincial:regional.length?regional:museums;
    const m=selection(pool,7);
    if(m){
      const place=norm(m[1])===norm(m[2])?m[1]:m[1]+' ('+m[2]+')';
      show('plan',m[0],place+' · Museo recomendado · Consulta horarios y entrada.',m[3],'Ver información de visita');
    }
  }
  async function plan(){
    let loc;
    try{loc=JSON.parse(localStorage.getItem('apanate-planes-preferencia-v2')||'null');}catch(_){}
    const city=String(loc?.city||'').trim().slice(0,80),province=String(loc?.province||'').trim().slice(0,80);
    // Mostrar el museo inmediatamente; si aparece una actividad confirmada, tiene prioridad.
    museumOfTheDay(city,province);
    if(!city||!province)return;
    try{
      const qs=new URLSearchParams({tipo:'plan',city,province,dia:today});
      const data=await get('/api/hoy?'+qs,40000);
      const list=(data.events||[]).filter(e=>e.start===today&&norm(e.city)===norm(city)&&e.title&&e.url).filter(e=>{
        const match=/^(\d{1,2})[:.](\d{2})\s*(?:h)?$/.exec(String(e.time||'').trim());
        return !match||Number(match[1])*60+Number(match[2])>=Number(clock(Date.now()).slice(0,2))*60+Number(clock(Date.now()).slice(3,5));
      });
      const p=selection(list);
      if(p)show('plan',p.title,[p.city,p.place,p.time,'Gratis'].filter(Boolean).join(' · '),p.url,'Ver información oficial');
    }catch(_){/* Mantener el museo recomendado aunque la agenda no responda. */}
  }
  kitchen().catch(()=>{});film().catch(()=>{});book().catch(()=>{});plan().catch(()=>{});
})();
