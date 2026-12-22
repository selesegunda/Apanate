import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const dir=JSON.parse(await fs.readFile(new URL('../planes-gratis/museos-directorio.json',import.meta.url),'utf8'));
const code=await fs.readFile(new URL('../functions/api/planes-gratis.js',import.meta.url),'utf8');
const {isPermanentMuseumVisit}=await import('data:text/javascript;base64,'+Buffer.from(code+'\nexport {isPermanentMuseumVisit};').toString('base64'));
test('cobertura nacional, identificadores únicos y precios sin inventar',()=>{
 const official=dir.museums.filter(x=>x.registryId);
 assert.equal(official.length,dir.officialCount);
 assert.equal(new Set(official.map(x=>x.registryId)).size,dir.officialCount);
 assert.equal(new Set(official.map(x=>x.province)).size,52);
 assert.ok(official.every(x=>x.title&&x.city&&x.url));
 assert.ok(official.filter(x=>x.status==='pendiente').length>0);
});
test('museos ordinarios únicamente, no exposiciones ni talleres',()=>{
 const x={title:'Museo de Cádiz',city:'Cádiz',province:'Cádiz',scheduleType:'recurrente'};
 assert.equal(isPermanentMuseumVisit(x),true);
 assert.equal(isPermanentMuseumVisit({...x,scheduleType:'sesion'}),false);
 assert.equal(isPermanentMuseumVisit({...x,title:'Exposición temporal en Museo de Cádiz'}),false);
 assert.equal(isPermanentMuseumVisit({...x,title:'Taller en Museo de Cádiz'}),false);
 assert.equal(isPermanentMuseumVisit({...x,title:'Visita guiada al Museo de Cádiz'}),false);
 assert.equal(isPermanentMuseumVisit({...x,title:'Museo Municipal de Algeciras',city:'Algeciras'}),true);
 assert.equal(isPermanentMuseumVisit({...x,title:'Sendero Salinas y Marismas de Trebujena'}),false);
});
