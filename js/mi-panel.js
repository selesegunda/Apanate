(() => {
 'use strict';
 const M=window.ApanateMi,$=id=>document.getElementById(id);
 const groups=[['cocina','Recetas','/cocina/#buscador','Guarda una receta que te apetezca.'],['plantas','Plantas','/plantas/#mi-jardin','Añade plantas a tu jardín.'],['cine','Películas','/cine/?mi=1#filmoteca','Guarda una película para ver más adelante.'],['libros','Libros','/libros/?mi=1#ranking-heading','Añade lecturas pendientes a tu estantería.'],['planes','Planes, museos y carreras','/planes-gratis/#agenda','Guarda algo que quieras visitar o hacer.'],['viajes','Escapadas','/viajes/#descubrir','Guarda una idea de viaje para volver a ella.']];
 let filter='all';
 const node=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e;};
 const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 function link(href,text){const a=node('a',text);a.href=M.safeLink(href);if(new URL(a.href,location.origin).origin!==location.origin){a.target='_blank';a.rel='noopener noreferrer';}return a;}
 function render(){
  const all=M.all(),term=norm($('mi-search').value),container=$('mi-results');container.replaceChildren();$('mi-total').textContent=all.length;
  for(const b of document.querySelectorAll('[data-filter]')){const type=b.dataset.filter,count=type==='all'?all.length:all.filter(x=>x.type===type).length;const base=b.dataset.label||(b.dataset.label=b.textContent);b.textContent=base+' ('+count+')';b.classList.toggle('active',type===filter);b.setAttribute('aria-pressed',String(type===filter));}
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Madrid',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  for(const [type,title,href,empty] of groups){if(filter!=='all'&&filter!==type)continue;const section=node('section',null,'mi-group');section.dataset.type=type;const own=all.filter(x=>x.type===type);section.append(node('h3',title+' · '+own.length));const list=own.filter(x=>!term||norm(x.title+' '+x.detail).includes(term));
   if(!list.length)section.append(node('p',term?'No hay coincidencias con esa búsqueda.':empty,'mi-empty'));
   for(const item of list){const entry=node('article',null,'mi-entry'),text=node('div');text.append(node('strong',item.title));if(item.detail)text.append(node('p',item.detail));if(item.date&&item.date<today)text.append(node('p','Fecha pasada. Comprueba si hay una nueva edición.','expired'));
    text.append(link(item.href,type==='viajes'?'Volver a buscar':type==='cocina'?'Abrir receta':'Ver en la sección'));if(item.source)text.append(link(item.source,'Consultar fuente ↗'));
    const remove=node('button','Quitar');remove.type='button';remove.setAttribute('aria-label','Quitar '+item.title);remove.addEventListener('click',()=>{if(!M.remove(type,item.id)){M.notify('No se ha podido quitar el favorito.');return;}M.notify('Eliminado de Mi ¡Apáñate hoy!');render();});entry.append(text,remove);section.append(entry);
   }
   const a=link(href,'Ir a '+(type==='cocina'?'Cocina':type==='viajes'?'Viajes':title)+' →');a.className='mi-group-link';section.append(a);container.append(section);
  }
  const place=M.read(M.keys.place,{});$('mi-localidad').textContent=[place?.city,place?.province].filter(Boolean).join(' · ')||'Sin elegir';
  $('mi-warning').hidden=M.available();$('mi-warning').textContent='El navegador no permite guardar datos de forma permanente. Revisa sus permisos de almacenamiento.';
 }
 const prefs=M.prefs();for(const id of ['origen','presupuesto','ingredientes','notas'])$('pref-'+id).value=prefs[id]||'';
 $('mi-tabs').addEventListener('click',e=>{const b=e.target.closest('[data-filter]');if(!b)return;filter=b.dataset.filter;render();});
 $('mi-search').addEventListener('input',render);
 $('mi-pref-form').addEventListener('submit',e=>{e.preventDefault();const p=Object.fromEntries(new FormData(e.target));$('mi-pref-status').textContent=M.setPrefs(p)?'Preferencias guardadas en este navegador.':'No se han podido guardar las preferencias.';});
 window.addEventListener('storage',render);window.addEventListener('pageshow',render);render();
})();
