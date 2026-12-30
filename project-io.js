import {normalizeEditor} from './mission-editor.js';
// URBARYS: JSON interoperável e importação em lista positiva de propriedades.
export const PROJECT_FORMAT='urbarys-city-v1';
const SIZE=32;
const TILES=new Set(['road','house','tower','shop','park','power','water','sewage','factory','workshop','police','school','hospital','fire','bus_stop','bus_terminal']);
const ZONES=new Set(['residential','commercial','industrial']);
const REGIONS=new Set(['north','east','southeast']);
const GOODS=['wood','metal','bricks','plastic','planks','tools','concrete','furniture'];
const safeInt=(v,min=0,max=1e9)=>Number.isSafeInteger(v)&&v>=min&&v<=max?v:min;
const safeNum=(v,min=0,max=1e12)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max?v:min;
const plain=v=>v&&typeof v==='object'&&!Array.isArray(v)?v:{};
const matrix=(source,pred)=>Array.from({length:SIZE},(_,y)=>Array.from({length:SIZE},(_,x)=>pred(source?.[y]?.[x])?source[y][x]:null));
const point=(key,grid)=>{const match=/^(\d{1,2}),(\d{1,2})$/.exec(key);if(!match)return null;const x=Number(match[1]),y=Number(match[2]);return x<SIZE&&y<SIZE?{x,y,tile:grid[y][x]}:null;};
function cleanWork(source,grid,types){
 const output={};
 for(const [k,w] of Object.entries(plain(source))){
  const p=point(k,grid);if(!p||!types.includes(p.tile))continue;
  const readyAt=safeNum(w?.readyAt,0,1e15),durationMs=safeNum(w?.durationMs,0,1e7);
  if(readyAt>0)output[k]={readyAt,durationMs};
 }
 return output;
}
export function serializeProject(state){
 return JSON.stringify({format:PROJECT_FORMAT,exportedAt:new Date().toISOString(),city:state},null,2);
}
export function parseProject(raw){
 if(typeof raw!=='string'||raw.length>2_000_000)throw new Error('Arquivo excede 2 MB ou formato inválido.');
 let doc;
 try{doc=JSON.parse(raw);}catch{throw new Error('O arquivo não contém JSON válido.');}
 if(doc?.format!==PROJECT_FORMAT||!doc.city)throw new Error('Formato do projeto não é URBARYS v1.');
 const input=plain(doc.city);
 if(!Array.isArray(input.grid)||input.grid.length!==SIZE||input.grid.some(r=>!Array.isArray(r)||r.length!==SIZE||r.some(t=>t!==null&&!TILES.has(t))))throw new Error('Grade incompatível: são necessários 32 × 32 lotes válidos.');
 if(!Number.isFinite(input.money)||input.money<0||!Number.isSafeInteger(input.day)||input.day<1)throw new Error('Saldo ou dia inválidos.');
 const grid=matrix(input.grid,t=>t===null||TILES.has(t));
 const zones=matrix(input.zones,t=>ZONES.has(t));
 const buildings=cleanWork(input.buildingWorks,grid,['house','shop','tower','factory','workshop']);
 const civic=plain(input.civic),progress=plain(input.progress),fire=plain(input.fireEvents);
 const cleanRequests=Array.isArray(civic.requests)?civic.requests.filter(r=>r&&['services','security','health','education','jobs','roads'].includes(r.type)&&['open','resolved','delayed'].includes(r.status)&&Number.isSafeInteger(r.id)).slice(-20).map(r=>({id:r.id,type:r.type,status:r.status,day:safeInt(r.day)})):[];
 const active=plain(fire.active),fx=safeInt(active.x,-1,SIZE-1),fy=safeInt(active.y,-1,SIZE-1);
 const incident=fx>=0&&fy>=0&&grid[fy][fx]===active.kind&&['house','tower','shop','factory','workshop'].includes(active.kind)?{x:fx,y:fy,kind:active.kind,day:safeInt(active.day),deadline:safeInt(active.deadline)}:null;
 const production={};
 for(const [k,tasks] of Object.entries(plain(input.production))){
  const p=point(k,grid);
  if(!p||!['factory','workshop'].includes(p.tile)||!Array.isArray(tasks))continue;
  production[k]=tasks.filter(t=>t&&GOODS.includes(t.good)&&Number.isFinite(t.readyAt)&&Number.isFinite(t.startedAt)).slice(0,3).map(t=>({good:t.good,readyAt:t.readyAt,startedAt:t.startedAt}));
 }
 const residence={};
 for(const [k,v] of Object.entries(plain(input.residences))){
  const p=point(k,grid);
  if(p?.tile==='house')residence[k]={level:safeInt(v?.level,0,3),readyAt:safeNum(v?.readyAt,0,1e15)};
 }
 const inventory=Object.fromEntries(GOODS.map(k=>[k,safeInt(input.inventory?.[k],0,1e6)]));
 return {
  grid,zones,money:safeNum(input.money,0,1e12),day:safeInt(input.day,1,1e9),
  unlockedRegions:Array.isArray(input.unlockedRegions)?[...new Set(input.unlockedRegions.filter(r=>REGIONS.has(r)))]:[],
  inventory,production,residences:residence,buildingWorks:buildings,
  publicWorks:cleanWork(input.publicWorks,grid,['police','school','hospital','fire']),
  civic:{approval:safeInt(civic.approval,0,100),lastDay:safeInt(civic.lastDay),serial:safeInt(civic.serial),funds:safeNum(civic.funds),requests:cleanRequests},
  progress:{dollars:safeInt(progress.dollars),gems:safeInt(progress.gems),rare:{blueprint:safeInt(progress.rare?.blueprint),alloy:safeInt(progress.rare?.alloy)},claimed:Array.isArray(progress.claimed)?progress.claimed.filter(v=>typeof v==='string'&&/^[a-z_]{1,50}$/.test(v)).slice(0,50):[]},
  fireEvents:{lastDay:safeInt(fire.lastDay),rescued:safeInt(fire.rescued),lost:safeInt(fire.lost),active:incident},
  zoning:{lastGrowthDay:safeInt(input.zoning?.lastGrowthDay),developed:safeInt(input.zoning?.developed)},
  editor:normalizeEditor(input.editor),
  productionGrantV7:input.productionGrantV7===true,utilityGrantV3:input.utilityGrantV3===true
 };
}
