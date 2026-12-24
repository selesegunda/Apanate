(() => {
  'use strict';
  const date = new Date();
  const dayFormat=new Intl.DateTimeFormat('sv-SE', {timeZone:'Europe/Madrid',year:'numeric',month:'2-digit',day:'2-digit'});const day = value => dayFormat.format(new Date(value));
  const today = day(date), month = Number(today.slice(5,7))-1;
  const seed = Math.floor(Date.parse(today+'T00:00:00Z')/864e5);
  const el = id => document.getElementById(id);
  const norm = s => String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
  const selection = (a, n=0) => a.length ? a[((seed+n)%a.length+a.length)%a.length] : null;
  const clockFormat=new Intl.DateTimeFormat('es-ES',{timeZone:'Europe/Madrid',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});const clock = value => clockFormat.format(new Date(value));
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
    const order=new Map(recipes.map((r,i)=>[r,i]));const index=new Map();for(const r of recipes){if(!r.name||!Array.isArray(r.ingredients))continue;for(const term of new Set(r.ingredients.map(norm))){if(!index.has(term))index.set(term,[]);index.get(term).push(r);}}
    const pairs=valid.map(food=>{
      const terms=aliases[norm(food.name)]||[norm(food.name)];
      return {food,recipes:[...new Set(terms.flatMap(term=>index.get(term)||[]))].sort((a,b)=>order.get(a)-order.get(b))};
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
      show('food',food.name,'En temporada este mes.','/de-temporada/?alimento='+encodeURIComponent(food.name)+'#market','Consultar temporada');
      get('/de-temporada/indicadores-precios.json').then(d=>{
        const item=d.schema===2&&d.items?.[food.id];
        if(!item||!item.currentSeries||!item.date||Date.parse(today)-Date.parse(item.date)>21*864e5)return;
        const level={minimum:'En su mínimo',maximum:'En su máximo','very-low':'Cerca de su mínimo',low:'Nivel bajo',middle:'Nivel intermedio',high:'Nivel alto','very-high':'Cerca de su máximo'}[item.level];
        if(level)show('food',food.name,'En temporada · '+level.toLowerCase()+' ('+(item.source==='mapa'?'origen':'minorista')+').','/de-temporada/?alimento='+encodeURIComponent(food.name)+'#market','Consultar temporada');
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
  async function plan(){
    let loc;
    try{loc=JSON.parse(localStorage.getItem('apanate-planes-preferencia-v2')||'null');}catch(_){}
    if(!loc?.city||!loc?.province)return;
    const city=String(loc.city).trim().slice(0,80),province=String(loc.province).trim().slice(0,80);
    if(!city||!province)return;
    show('plan','Buscando en '+city,'Consultando actividades gratuitas para hoy.','/planes-gratis/#agenda','Ver agenda');
    try{
      const qs=new URLSearchParams({tipo:'plan',city,province,dia:today});
      const data=await get('/api/hoy?'+qs,40000);
      const list=(data.events||[]).filter(e=>e.start===today&&norm(e.city)===norm(city)&&e.title&&e.url).filter(e=>{
        const match=/^(\d{1,2})[:.](\d{2})\s*(?:h)?$/.exec(String(e.time||'').trim());
        return !match||Number(match[1])*60+Number(match[2])>=Number(clock(Date.now()).slice(0,2))*60+Number(clock(Date.now()).slice(3,5));
      });
      const p=selection(list);
      if(p)show('plan',p.title,[p.city,p.place,p.time,'Gratis'].filter(Boolean).join(' · '),p.url,'Ver información oficial');
      else show('plan','Sin plan confirmado en '+city,'No hemos encontrado un plan gratuito verificable para hoy en tu localidad.','/planes-gratis/#agenda','Ampliar búsqueda');
    }catch(_){show('plan','Agenda no disponible','No se ha podido comprobar un plan en '+city+'.','/planes-gratis/#agenda','Consultar planes');}
  }
  kitchen().catch(()=>{});film().catch(()=>{});book().catch(()=>{});plan().catch(()=>{});
})();
