import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
 WORLD_SIZE,CITY_HALF,hash2,terrainElevation,legacyElevation,
 terrainTint,riverCenter,coastlineRadius
} from '../terrain-engine.js';
import {infrastructurePreview} from '../infrastructure-layers.js';
import {serializeProject,parseProject} from '../project-io.js';
import {normalizeEditor,editorMissionProgress} from '../mission-editor.js';

// Preserva todas as posições e elevações dos lotes existentes.
assert.equal(WORLD_SIZE,192);
assert.equal(CITY_HALF,32);
for(let z=-32;z<=32;z+=2)for(let x=-32;x<=32;x+=2){
 assert.equal(terrainElevation(x,z),legacyElevation(x,z));
}
let low=Infinity,high=-Infinity;
for(let z=-90;z<=90;z+=2)for(let x=-90;x<=90;x+=2){
 const h=terrainElevation(x,z),color=terrainTint(x,z);
 assert.ok(Number.isFinite(h)&&color.every(v=>v>=0&&v<=1));
 low=Math.min(low,h);high=Math.max(high,h);
}
assert.ok(high-low>5,'Visual world must have significant height variation');
assert.equal(hash2(12,8),hash2(12,8),'Terrain seed must be deterministic');
assert.ok(coastlineRadius(0)>80);
for(let z=-80;z<=80;z+=10)assert.ok(riverCenter(z)>40,'River cannot cross the city');

// As camadas refletem instalações reais, sem criar tubulações ou rede de fibra.
const g=Array.from({length:8},()=>Array(8).fill(null));
for(let x=1;x<=6;x++)g[3][x]='road';
g[2][1]='power';g[2][6]='water';g[4][5]='sewage';
assert.equal(infrastructurePreview(g,'surface').length,0);
assert.ok(infrastructurePreview(g,'power').length>0);
assert.ok(infrastructurePreview(g,'water').length>0);
assert.ok(infrastructurePreview(g,'xray').length>0);
assert.equal(infrastructurePreview(g,'fiber').length,0);

// Importação não altera o save atual e rejeita grades inválidas.
const state={grid:Array.from({length:32},()=>Array(32).fill(null)),
 zones:Array.from({length:32},()=>Array(32).fill(null)),
 money:15700,day:25,editor:{missions:[{id:'m-1',name:'Primeiro bairro',type:'roads',target:10}],points:[{id:'p-1',name:'Prefeitura',kind:'poi',x:10,y:8}]}};
state.grid[8][10]='road';state.grid[9][10]='house';state.zones[9][10]='residential';
const restored=parseProject(serializeProject(state));
assert.equal(restored.money,15700);
assert.equal(restored.grid[9][10],'house');
assert.equal(restored.zones[9][10],'residential');
assert.equal(restored.editor.missions[0].target,10);
assert.equal(restored.editor.points[0].name,'Prefeitura');
assert.throws(()=>parseProject('{"format":"urbarys-city-v1","city":{}}'));
const sanitized=normalizeEditor({missions:[{name:'Valid',id:'a',type:'money',target:10}],points:[{id:'bad',name:'Outside',kind:'poi',x:90,y:90}]});
assert.equal(sanitized.points.length,0);
assert.equal(editorMissionProgress(sanitized.missions[0],state,{population:1}),15700);

// Contratos de integração: a interface e o renderer usam os novos módulos.
const page=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const renderer=readFileSync(new URL('../renderer3d.js',import.meta.url),'utf8');
assert.ok(page.includes('premium-ui.css')&&page.includes('mission-editor.js')&&page.includes('project-io.js'));
assert.ok(renderer.includes('createScenicEnvironment')&&renderer.includes('createInfrastructureView')&&renderer.includes('coastlineRadius'));
console.log('URBARYS World v27: stable terrain, organic coastline, infrastructure views, safe JSON and editor OK');
