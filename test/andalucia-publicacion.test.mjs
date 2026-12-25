import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const base = new URL('../functions/api/planes-gratis.js',import.meta.url);
const temp=mkdtempSync(join(tmpdir(),'apanate-publicacion-'));
try {
 const file=join(temp,'backend.mjs');writeFileSync(file,readFileSync(base));
 const {readAndaluciaD1}=await import(pathToFileURL(file).href);
 const row={evento_id:'a1',titulo:'Exposición de prueba',fecha_inicio:'2026-11-03',fecha_fin:'2026-12-20',nombre_provincia:null,nombre_localidad:null,precio_original:null,enlace_contenido:null,descripcion_html:'',datos_originales_json:'{}'};
 let bindings;
 const db={prepare(sql){return {bind(...args){bindings=args;return {async all(){return {results:args.length===2?[row]:[]}}}}}}};
 const diag=()=>({received:0,missingTitle:0,missingDate:0,outOfRange:0,missingPlace:0,missingLink:0,accepted:0,classified:{gratis:0,pago:0,pendiente:0}});
 const regional=await readAndaluciaD1(db,'2026-11-29','2026-12-15','Andalucía',diag());
 assert.equal(regional.length,1);assert.equal(regional[0].url,'');assert.equal(regional[0].status,'pendiente');assert.deepEqual(bindings,['2026-12-15','2026-11-29']);
 const province=await readAndaluciaD1(db,'2026-11-29','2026-12-15','Sevilla',diag());
 assert.deepEqual(bindings,['Sevilla','2026-12-15','2026-11-29']);
 // Una ficha sin provincia no se atribuye a Sevilla.
 assert.equal(province.length,0);
 console.log('OK: API Andalucía acepta registros incompletos y distingue consulta regional/provincial');
} finally {rmSync(temp,{recursive:true,force:true})}
