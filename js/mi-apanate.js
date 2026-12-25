/* Favoritos locales compartidos. No envía datos ni requiere una cuenta. */
(() => {
 'use strict';
 const keys={new:'apanate-mi-favoritos-v1',prefs:'apanate-mi-preferencias-v1',plantas:'apanate-mi-jardin-v1',cine:'apanate-filmoteca-v1',libros:'apanate-libros-estanteria-v1',books:'apanate-libros-estanteria-fichas-v1',place:'apanate-planes-preferencia-v2'};
 const types=['cocina','planes','viajes'];
 const str=(v,max=400)=>typeof v==='string'?v.slice(0,max):'';
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 function read(key,fallback){try{const raw=localStorage.getItem(key);if(raw===null)return fallback;return JSON.parse(raw)??fallback;}catch(_){return fallback;}}
 const arr=v=>Array.isArray(v)?v:[];
 const obj=v=>v&&typeof v==='object'&&!Array.isArray(v)?v:{};
 function write(key,value){try{localStorage.setItem(key,JSON.stringify(value));return true;}catch(_){return false;}}
 function available(){try{const k='apanate-mi-prueba';localStorage.setItem(k,'1');localStorage.removeItem(k);return true;}catch(_){return false;}}
 function safeLink(v,fallback='/'){try{if(!v)return fallback;const u=new URL(v,location.origin);if(!['http:','https:'].includes(u.protocol)||u.username||u.password)return fallback;return u.origin===location.origin?u.pathname+u.search+u.hash:u.href;}catch(_){return fallback;}}
 function clean(item){
  if(!item||!types.includes(item.type)||!str(item.id,800)||!str(item.title,300))return null;
  const fallback={cocina:'/cocina/',planes:'/planes-gratis/#agenda',viajes:'/viajes/#descubrir'}[item.type];
  return {type:item.type,id:str(item.id,800),title:str(item.title,300),detail:str(item.detail,800),href:safeLink(item.href,fallback),source:safeLink(item.source,''),date:/^\d{4}-\d{2}-\d{2}$/.test(item.date||'')?item.date:'',savedAt:str(item.savedAt,40)};
 }
 function items(){return arr(read(keys.new,[])).map(clean).filter(Boolean);}
 function same(a,b){return a.type===b.type&&a.id===b.id;}
 function saved(item){return items().some(x=>same(x,item));}
 function toggle(item){const x=clean(item);if(!x)return false;const list=items(),exists=list.some(v=>same(v,x));const next=exists?list.filter(v=>!same(v,x)):[{...x,savedAt:new Date().toISOString()},...list];return write(keys.new,next);}
 function notify(message){let e=document.getElementById('mi-fav-status');if(!e){e=document.createElement('div');e.id='mi-fav-status';e.className='mi-fav-status';e.setAttribute('role','status');document.body.append(e);}e.textContent=message;e.hidden=false;clearTimeout(notify.timer);notify.timer=setTimeout(()=>{e.hidden=true;},3500);}
 const label=yes=>yes?'♥ Guardado':'♡ Guardar';
 function buttonHTML(raw){const item=clean(raw);if(!item)return '';const yes=saved(item);return '<button type="button" class="mi-fav" data-mi-item="'+esc(encodeURIComponent(JSON.stringify(item)))+'" aria-pressed="'+yes+'" aria-label="'+esc((yes?'Quitar ':'Guardar ')+item.title)+'">'+label(yes)+'</button>';}
 function button(raw){const wrap=document.createElement('span');wrap.innerHTML=buttonHTML(raw);return wrap.firstElementChild||document.createElement('span');}
 function decode(b){try{return clean(JSON.parse(decodeURIComponent(b.dataset.miItem)));}catch(_){return null;}}
 function sync(){const current=items();document.querySelectorAll('[data-mi-item]').forEach(b=>{const x=decode(b);if(!x)return;const yes=current.some(v=>same(v,x));b.textContent=label(yes);b.setAttribute('aria-pressed',String(yes));b.setAttribute('aria-label',(yes?'Quitar ':'Guardar ')+x.title);});}
 document.addEventListener('click',e=>{const b=e.target.closest?.('[data-mi-item]');if(!b)return;const item=decode(b);if(!item)return;if(!toggle(item)){notify('No se ha podido guardar. Comprueba el almacenamiento de tu navegador.');return;}sync();notify(saved(item)?'Guardado en Mi ¡Apáñate hoy!':'Eliminado de Mi ¡Apáñate hoy!');window.dispatchEvent(new Event('apanate-mi-change'));});
 window.addEventListener('storage',e=>{if(e.key===keys.new||e.key===null)sync();});
 window.addEventListener('pageshow',sync);
 function recipe(r,historical=false){const author=historical?r.source:'';const params=new URLSearchParams(historical?{historica:r.name,autor:author}:{receta:r.name});return {type:'cocina',id:JSON.stringify([historical?'historica':'moderna',r.name,author]),title:r.name,detail:historical?(author==='Eladia'?'Eladia Martorell · 1899':'Picadillo · 1913'):[r.category,r.time!=null?r.time+' min aprox.':''].filter(Boolean).join(' · '),href:'/cocina/?'+params+'#'+(historical?'recetarios-historicos':'receta-de-hoy')};}
 function plan(e,kind='plan',label='',url=''){const permanent=kind==='museo',date=permanent?'':(e.end||e.start||'');return {type:'planes',id:JSON.stringify([kind,e.title,e.city,e.province,e.place||'',permanent?'':e.start||'']),title:e.title,detail:[permanent?'Visita permanente':kind==='carrera'?'Carrera popular':'Actividad',e.city,e.province,permanent?'':e.start===e.end||!e.end?e.start:[e.start,e.end].filter(Boolean).join(' – '),label].filter(Boolean).join(' · '),href:'/planes-gratis/#'+(kind==='carrera'?'sal-corriendo':'agenda'),source:url||e.website||e.url||e.registryUrl||'',date};}
 const tripParams=['origen','presupuesto','personas','duracion','cuando','salida','regreso','transporte'];
 function trip(name,region,estimate,dates,far=false){const p=new URLSearchParams();for(const id of tripParams){const v=document.getElementById(id)?.value;if(v)p.set(id,v);}p.set('destino',name);if(far)p.set('lejos','1');return {type:'viajes',id:JSON.stringify([name,p.toString()]),title:name,detail:[region,'Desde '+(p.get('origen')||'tu origen'),dates,p.get('personas')+' viajeros','≈ '+new Intl.NumberFormat('es-ES',{style:'currency',currency:'EUR'}).format(estimate)+' (estimación, no oferta)'].filter(Boolean).join(' · '),href:'/viajes/?'+p.toString()+'#descubrir'};}
 function prefs(){return obj(read(keys.prefs,{}));}
 function setPrefs(p){return write(keys.prefs,{origen:str(p.origen,90),presupuesto: str(p.presupuesto,10),ingredientes:str(p.ingredientes,200),notas:str(p.notas,500)});}
 function restoreTrip(){const p=new URLSearchParams(location.search),values=p.get('preferencias')==='1'?prefs():Object.fromEntries(p);let used=false;
  for(const id of tripParams){const el=document.getElementById(id),v=values[id];if(!el||typeof v!=='string'||!v)continue;if(el.tagName==='SELECT'&&![...el.options].some(o=>o.value===v))continue;el.value=v;used=true;}
  if(used){document.getElementById('cuando')?.dispatchEvent(new Event('change'));document.getElementById('salida')?.dispatchEvent(new Event('change'));}
  const destino=p.get('destino');if(destino){const note=document.createElement('p');note.className='mi-restore-note';note.textContent='Escapada guardada: '+destino.slice(0,200)+'. Revisa las fechas y vuelve a buscar'+(p.get('lejos')==='1'?' con la opción de destinos lejanos':'')+'; los precios eran orientativos.';document.getElementById('descubrir')?.prepend(note);}
 }
 function legacy(){
  const plants=arr(read(keys.plantas,[])).filter(x=>x&&typeof x.id==='string'&&typeof x.name==='string').map(x=>({type:'plantas',id:x.id,title:x.name,detail:str(x.latin),href:'/plantas/#mi-jardin'}));
  const films=arr(read(keys.cine,[])).filter(x=>x&&typeof x.id==='string'&&typeof x.titulo==='string').map(x=>({type:'cine',id:x.id,title:x.titulo,detail:x.fuente==='tv'?'Guardada desde televisión':'Película guardada',href:'/cine/?mi=1#filmoteca'}));
  const snapshots=obj(read(keys.books,{})),cached=arr(obj(read('apanate-libros-ranking-verificado-v1',{})).libros);
  const norm=s=>String(s||'').toLocaleLowerCase('es').normalize('NFD').replace(/[\u0300-\u036f]/g,'');
  const books=[...new Set(arr(read(keys.libros,[])).filter(x=>typeof x==='string'))].map(id=>{const b=Object.hasOwn(snapshots,id)?snapshots[id]:cached.find(x=>x&&(x.isbn||'titulo-'+norm(x.titulo)+'-'+norm(x.autor))===id);return {type:'libros',id,title:str(b?.titulo)||(/^\d{10,13}$/.test(id)?'Libro · ISBN '+id:'Libro guardado'),detail:str(b?.autor)||'Abre tu estantería para consultar la ficha.',href:'/libros/?mi=1#ranking-heading'};});
  return [...plants,...films,...books];
 }
 function all(){return [...items(),...legacy()];}
 function remove(type,id){
  if(types.includes(type))return write(keys.new,items().filter(x=>!(x.type===type&&x.id===id)));
  if(!['plantas','cine','libros'].includes(type))return false;
  const raw=arr(read(keys[type],[]));
  const next=raw.filter(x=>type==='libros'?x!==id:x?.id!==id);
  if(!write(keys[type],next))return false;
  // No se borra la ficha de libros: puede ser útil si se vuelve a guardar.
  return true;
 }
 window.ApanateMi={keys,read,available,all,remove,buttonHTML,button,sync,recipe,plan,trip,prefs,setPrefs,restoreTrip,safeLink,notify};
})();
