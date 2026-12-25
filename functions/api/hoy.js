// Adaptador de portada. Reutiliza las fuentes y verificaciones existentes.
// Caché por tipo y día, nunca mezcla resultados de localidades distintas.
import {onRequestGet as cine} from './cine-tdt.js';
import {onRequestGet as libros} from './libros-ranking.js';
import {onRequestGet as planes} from './planes-gratis.js';
const day=(now=Date.now())=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Madrid',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(now));
const clean=s=>String(s||'').trim().slice(0,80);
const norm=s=>clean(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const reply=(data,ttl=0,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':ttl?'public, max-age='+ttl:'no-store','X-Content-Type-Options':'nosniff'}});
export async function onRequestGet(context){
  const u=new URL(context.request.url),type=u.searchParams.get('tipo'),today=day();
  if(!['cine','libros','plan'].includes(type))return reply({error:'Tipo no válido'},0,400);
  const city=clean(u.searchParams.get('city')),province=clean(u.searchParams.get('province'));
  if(type==='plan'&&(!city||!province))return reply({error:'Elige localidad y provincia'},0,400);
  const key=new URL('/api/hoy',u.origin);key.searchParams.set('tipo',type);key.searchParams.set('dia',today);
  if(type==='plan'){key.searchParams.set('city',norm(city));key.searchParams.set('province',norm(province));}
  const cache=globalThis.caches?.default,request=new Request(key);
  try{const hit=cache&&await cache.match(request);if(hit)return hit;}catch(_){}
  let result,ttl;
  try{
    if(type==='cine'){
      const r=await cine(context);if(!r.ok)throw Error('Cine no disponible');
      const d=await r.json();if(!Array.isArray(d.peliculas))throw Error('Respuesta inválida');
      result={date:today,peliculas:d.peliculas.filter(p=>p.titulo&&p.canal&&Number.isFinite(Date.parse(p.inicio))&&day(p.inicio)===today)};ttl=result.peliculas.length?900:300;
    }else if(type==='libros'){
      const r=await libros(context);if(!r.ok)throw Error('Libros no disponibles');
      const d=await r.json();if(!Array.isArray(d.libros)||!d.libros.length||!/^\d{4}-\d{2}-\d{2}$/.test(d.fecha))throw Error('Respuesta inválida');
      result={date:today,fecha:d.fecha,fuente:d.fuente,libros:d.libros.map(({titulo,autor,puesto,grupo})=>({titulo,autor,puesto,grupo}))};ttl=21600;
    }else{
      const url=new URL('/api/planes-gratis',u.origin);
      for(const [k,v] of Object.entries({city,province,from:today,to:today,type:'todos'}))url.searchParams.set(k,v);
      const r=await planes({...context,request:new Request(url)});if(!r.ok)throw Error('Agenda no disponible');
      const d=await r.json();if(d.failed||!Array.isArray(d.events))throw Error('Agenda no disponible');
      const events=d.events.filter(e=>e.status==='gratis'&&e.freeType==='confirmada'&&!e.dateUnverified&&norm(e.city)===norm(city)&&e.start===today&&(!e.end||e.end===today)&&!['programa','recurrente'].includes(e.scheduleType)&&e.title&&/^https?:\/\//i.test(e.url||''));
      result={date:today,events:events.map(({title,city,place,time,start,url,source})=>({title,city,place,time,start,url,source}))};ttl=events.length?1800:300;
    }
  }catch(_){return reply({error:'No hay datos verificables disponibles'},0,503);}
  const response=reply(result,ttl);
  if(cache){const task=cache.put(request,response.clone()).catch(()=>{});if(context.waitUntil)context.waitUntil(task);else await task;}
  return response;
}
