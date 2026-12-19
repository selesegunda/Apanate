// Ficha pública consultada por ISBN. Devuelve únicamente datos factuales y URL externa.
const TTL='https://www.todostuslibros.com';
const clean=s=>String(s||'').replace(/[^0-9X]/gi,'');
const valid=s=>/^97[89]\d{10}$/.test(s)&&[...s].reduce((a,c,i)=>a+Number(c)*(i%2?3:1),0)%10===0;
function result(body,status=200,ttl=86400){return new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':ttl?'public, max-age='+ttl:'no-store','X-Content-Type-Options':'nosniff'}})}
export function parseFicha(html,isbn,url){
  const u=new URL(url);if(u.origin!==TTL||!u.pathname.startsWith('/libros/')||clean(u.pathname.split('_').at(-1))!==isbn)return null;
  const scripts=[...html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)].map(m=>m[1]);
  const data=scripts.find(x=>/"workExample"\s*:/.test(x)&&[...x.matchAll(/"isbn"\s*:\s*"([\d-]+)"/gi)].some(m=>clean(m[1])===isbn));
  if(!data)return null;
  const offers=data.match(/"offers"\s*:\s*\[\s*\{([\s\S]*?)"priceCurrency"\s*:\s*"EUR"/i);
  const p=offers?.[1].match(/"price"\s*:\s*"?(\d+(?:\.\d{1,2})?)"?/i);
  const n=p?Number(p[1]):null;
  const price=n!==null&&Number.isFinite(n)&&n>0&&n<10000?n:null;
  let img='';
  for(const [tag] of html.matchAll(/<meta\b[^>]*>/gi)){
    if(!/property\s*=\s*["']og:image["']/i.test(tag))continue;
    const src=tag.match(/content\s*=\s*["']([^"']+)["']/i)?.[1];
    try{const x=new URL(src);if(x.protocol==='https:'&&x.hostname==='static.cegal.es'&&x.pathname.startsWith('/imagenes/marcadas/')&&x.pathname.split('/').at(-1).startsWith(isbn.slice(0,12))&&isbn!=='9791399081862')img=x.href;}catch(_){}
  }
  return {isbn,precio:price,portada:img,ficha:u.href,consultado:new Date().toISOString().slice(0,10)};
}
export async function onRequestGet({request,waitUntil}){
  const isbn=new URL(request.url).searchParams.get('isbn')||'';
  if(!valid(isbn))return result({error:'ISBN no válido'},400,0);
  const key=new Request(new URL('/api/libros-ficha-ttl?isbn='+isbn,request.url));
  const cache=globalThis.caches?.default;
  try{const found=await cache?.match(key);if(found)return found;}catch(_){}
  try{
    const r=await fetch(TTL+'/isbn/'+isbn,{redirect:'follow',signal:AbortSignal.timeout(9000),headers:{Accept:'text/html'}});
    if(!r.ok)return result({error:'Ficha no disponible'},r.status===404?404:503,900);
    const parsed=parseFicha(await r.text(),isbn,r.url);
    if(!parsed)return result({error:'Edición no verificada'},404,900);
    const response=result(parsed);
    if(cache&&waitUntil)waitUntil(cache.put(key,response.clone()).catch(()=>{}));
    return response;
  }catch(_){return result({error:'Consulta temporalmente no disponible'},503,900);}
}
