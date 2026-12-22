import fs from 'node:fs';
import assert from 'node:assert/strict';
const js=fs.readFileSync(new URL('../../functions/api/planes-gratis.js',import.meta.url));
const {onRequestGet,readHuelvaD1}=await import('data:text/javascript;base64,'+js.toString('base64'));
async function page(q='',env={}){
 const request=new Request('https://apanate.pages.dev/api/planes-gratis?province=Huelva&from=2026-12-21&to=2027-01-24&scope=province'+q);
 return (await onRequestGet({request,env})).json();
}
let list=[],p;
do{
 p=await page('&offset='+list.length);
 assert(p.events.length>0&&p.events.length<=24);
 list.push(...p.events);
}while(p.pagination.hasMore);
assert.equal(list.length,p.pagination.total);
assert(list.length>150);
assert.equal(new Set(list.map(x=>[x.title,x.city,x.start].join('|'))).size,list.length);
for(const [price,statuses] of Object.entries({gratis:['gratis','condicional'],dudoso:['pendiente'],pago:['pago']})){
 const res=await page('&price='+price);
 assert.equal(res.pagination.total,list.filter(x=>statuses.includes(x.status)).length);
 assert(res.events.every(x=>statuses.includes(x.status)));
}
const sample={...list[0],title:'Ejemplo',province:'Huelva',status:'gratis',weekdays:[0]};
const db={prepare(q){assert.match(q,/FROM huelva_captacion/);return {bind(){return {all:async()=>({results:[{datos:JSON.stringify(sample)}]})}}}}};
const check=day=>readHuelvaD1(db,day,day,{accepted:0,classified:{gratis:0}});
assert.equal((await check('2026-12-21')).length,1);
assert.equal((await check('2026-12-22')).length,0);
console.log(list.length,p.stats,new Set(list.map(x=>x.city)).size);
