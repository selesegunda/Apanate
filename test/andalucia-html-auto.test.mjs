import {test} from 'node:test';
import assert from 'node:assert/strict';
import {classifyAgendaUrl,discoverAgendaTasks,normalizeHtmlEvent,collectAndaluciaHtml,findNextAgendaPage,SEEDS} from '../src/andalucia-html-auto.js';
const b='https://www.juntadeandalucia.es';
const a=(path,name)=>`<a href="${path}">${name}</a>`;
test('Seeds cubren las ocho provincias y los dos catálogos',()=>{
 assert.equal(SEEDS.length,10);
 assert.equal(SEEDS.filter(x=>x.includes('por-provincia')).length,8);
});
test('canoniza fichas entre alias y rechaza URLs ajenas',()=>{
 const a1=classifyAgendaUrl(b+'/cultura/agendaculturaldeandalucia/evento/expo');
 const a2=classifyAgendaUrl(b+'/aaiicc/agendaculturaldeandalucia/evento/expo');
 assert.equal(a1.url,a2.url);
 assert.equal(classifyAgendaUrl('http://www.juntadeandalucia.es/aaiicc/agendaculturaldeandalucia/evento/expo'),null);
 assert.equal(classifyAgendaUrl('https://example.com/aaiicc/agendaculturaldeandalucia/evento/expo'),null);
 assert.equal(classifyAgendaUrl(b+'/aaiicc/agendaculturaldeandalucia/evento/expo?other=1').kind,'evento');
});
test('descubre temas planes y eventos sin duplicar',()=>{
 const source=b+'/aaiicc/agendaculturaldeandalucia/actividades/por-temas';
 const html=a('/aaiicc/agendaculturaldeandalucia/actividades/por-temas/exposiciones','Exposiciones')+
 a('/aaiicc/agendaculturaldeandalucia/planes-de-ocio/talleres','Talleres')+
 a('/cultura/agendaculturaldeandalucia/evento/expo','Expo')+
 a('/aaiicc/agendaculturaldeandalucia/evento/expo','Expo');
 const items=discoverAgendaTasks(html,source).tasks;
 assert.equal(items.length,3);
 assert.deepEqual(items.map(x=>x.kind).sort(),['catalogo','evento','plan']);
});
test('fecha no confirmada y provincia no confirmada no se publican',()=>{
 const html='<h1>Exposición</h1><div>10 de diciembre de 2026 Precio: Gratis</div>';
 const e=normalizeHtmlEvent(html,{url:b+'/aaiicc/agendaculturaldeandalucia/evento/expo'},new Date('2026-11-29'));
 assert.equal(e.accepted,false);
 assert.equal(e.reason,'sin_titulo_o_provincia_confirmada');
});
test('rechaza eventos finalizados y permite precio desconocido sin marcar gratis',()=>{
 const link={url:b+'/aaiicc/agendaculturaldeandalucia/evento/expo'};
 const html='<h1>Exposición</h1><div>Sevilla, 10 de diciembre de 2026</div>';
 const e=normalizeHtmlEvent(html,link,new Date('2026-11-29'));
 assert.equal(e.accepted,true);
 assert.equal(e.price,null);
 assert.equal(e.priceStatus,'desconocido');
 assert.equal(normalizeHtmlEvent(html,link,new Date('2026-12-11')).reason,'finalizado');
});
test('interruptor apagado no consulta ni escribe base de datos',async()=>{
 const r=await collectAndaluciaHtml({prepare(){throw Error('No tocar D1');}},()=>{throw Error('No consultar');});
 assert.equal(r.state,'disabled');assert.equal(r.writesD1,false);
});

test('sigue Cargar más publicado y conserva la página real',()=>{
 const url=b+'/cultura/agendaculturaldeandalucia/actividades/por-provincia/sevilla?page=0';
 const html=a('/cultura/agendaculturaldeandalucia/evento/expo','Expo')+a('/cultura/agendaculturaldeandalucia/actividades/por-provincia/sevilla?page=1','Cargar más');
 assert.equal(findNextAgendaPage(html,url)?.page,1);
 assert.equal(discoverAgendaTasks(html,url).nextPage,b+'/cultura/agendaculturaldeandalucia/actividades/por-provincia/sevilla?page=1');
});
test('no inventa páginas cuando falta Cargar más',()=>{
 const url=b+'/cultura/agendaculturaldeandalucia/actividades/por-provincia/sevilla?page=2';
 const html=a('/cultura/agendaculturaldeandalucia/evento/expo','Expo');
 assert.equal(findNextAgendaPage(html,url),null);
 assert.equal(discoverAgendaTasks(html,url).nextPage,null);
});
test('rechaza retrocesos y enlaces de otras provincias',()=>{
 const url=b+'/cultura/agendaculturaldeandalucia/actividades/por-provincia/sevilla?page=2';
 const html=a('/cultura/agendaculturaldeandalucia/actividades/por-provincia/sevilla?page=1','Cargar más')+a('/cultura/agendaculturaldeandalucia/actividades/por-provincia/cadiz?page=3','Cargar más');
 assert.equal(findNextAgendaPage(html,url),null);
});
test('el catálogo temático puede continuar si publica Cargar más',()=>{
 const url=b+'/aaiicc/agendaculturaldeandalucia/actividades/por-temas';
 const html=a('/aaiicc/agendaculturaldeandalucia/actividades/por-temas?page=1','Cargar más');
 assert.equal(findNextAgendaPage(html,url)?.page,1);
});

// Paginación de total explícito: 502/50 requiere índices 0..10 (no 0..9).
import {lastAgendaPage,agendaPageBounds} from '../src/andalucia-html-auto.js';
test('cálculo de última página incluye los restos y evita página inexistente',()=>{
 assert.equal(lastAgendaPage(502,50),10);
 assert.equal(lastAgendaPage(500,50),9);
 assert.equal(lastAgendaPage(0,50),-1);
 assert.equal(lastAgendaPage(1,50),0);
 assert.equal(lastAgendaPage(50,0),null);
});
test('primera página limita Cargar más al último índice calculado',()=>{
 const base=b+'/cultura/agendaculturaldeandalucia/actividades/por-provincia/sevilla';
 const links=Array.from({length:50},(_,i)=>a(`/cultura/agendaculturaldeandalucia/evento/acto-${i}`,'Actividad')).join('');
 const html='<h2>502 Actividades</h2>'+links+a('/cultura/agendaculturaldeandalucia/actividades/por-provincia/sevilla?page=11','Cargar más');
 assert.deepEqual(agendaPageBounds(html,base+'?page=0'),{total:502,perPage:50,lastPage:10});
 assert.equal(findNextAgendaPage(html,base+'?page=0'),null);
 const good=html.replace('page=11','page=1');
 assert.equal(findNextAgendaPage(good,base+'?page=0')?.page,1);
});
test('sin total fiable conserva enlace Cargar más publicado',()=>{
 const base=b+'/cultura/agendaculturaldeandalucia/actividades/por-provincia/sevilla?page=0';
 assert.equal(agendaPageBounds('<h2>Espacios</h2>',base),null);
 assert.equal(findNextAgendaPage(a('/cultura/agendaculturaldeandalucia/actividades/por-provincia/sevilla?page=1','Cargar más'),base)?.page,1);
});
