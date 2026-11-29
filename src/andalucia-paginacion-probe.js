/** Diagnóstico HTTP de paginación, solo lectura. No toca D1. */
import {classifyAgendaUrl, findNextAgendaPage, agendaPageBounds} from './andalucia-html-auto.js';
const PROVINCES = new Set(['almeria','cadiz','cordoba','granada','huelva','jaen','malaga','sevilla']);
export async function probeAndaluciaPages(fetcher,{provincia='sevilla',maxPages=3}={}) {
  if(!PROVINCES.has(provincia)) throw new Error('Provincia no válida');
  if(!Number.isSafeInteger(maxPages)||maxPages<1||maxPages>3) throw new Error('pages debe estar entre 1 y 3');
  const base=`https://www.juntadeandalucia.es/cultura/agendaculturaldeandalucia/actividades/por-provincia/${provincia}?page=0`;
  const visited=new Set(),events=new Set(),pages=[];
  let url=base,stopReason='page_limit';
  for(let i=0;i<maxPages;i++){
    if(visited.has(url)){stopReason='repeated_page';break;}
    visited.add(url);
    let response,html;
    try {
      const controller=new AbortController();
      const timer=setTimeout(()=>controller.abort(),11000);
      try {
        response=await fetcher(url,{headers:{Accept:'text/html'},signal:controller.signal});
        if(!response.ok)throw new Error(`HTTP ${response.status}`);
        html=await response.text();
        if(html.length<100||html.length>3000000)throw new Error('Tamaño HTML inesperado');
      } finally {clearTimeout(timer);}
    }catch(e){pages.push({url,error:String(e?.message||e).slice(0,150)});stopReason='fetch_error';break;}
    const found=new Set();
    const anchors=html.matchAll(/<a\b[^>]*href\s*=\s*(['"])(.*?)\1/gi);
    for(const m of anchors){
      try{const item=classifyAgendaUrl(new URL(m[2].replace(/&amp;/g,'&'),url).href);
        if(item?.kind==='evento')found.add(item.url);
      }catch{}
    }
    for(const event of found)events.add(event);
    const next=findNextAgendaPage(html,url);
    pages.push({url,page:classifyAgendaUrl(url)?.page??i,eventsOnPage:found.size,uniqueEventsSoFar:events.size,declaredBounds:agendaPageBounds(html,url),nextPage:next?.url||null});
    if(!next){stopReason='no_next_link';break;}
    url=next.url;
  }
  return {ok:pages.every(p=>!p.error),readOnly:true,writesD1:false,provincia,maxPages,pagesRead:pages.length,uniqueEventLinks:events.size,stopReason,pages};
}
