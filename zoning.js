// URBARYS — núcleo determinístico de zoneamento urbano.
// Solo (zones) e ocupação construída (grid) são camadas independentes.
export const ZONE_TYPES=Object.freeze({
 residential:{label:'Residencial',building:'house',color:0x52be91},
 commercial:{label:'Comercial',building:'shop',color:0x6ea9ee},
 industrial:{label:'Industrial',building:'factory',color:0xe8bf65}
});
const clamp=(x)=>Math.max(0,Math.min(100,Math.round(x)));
export function createZones(size=32){
 return Array.from({length:size},()=>Array(size).fill(null));
}
export function normalizeZones(value,size=32){
 const clean=createZones(size);
 if(!Array.isArray(value))return clean;
 for(let y=0;y<Math.min(size,value.length);y++){
  if(!Array.isArray(value[y]))continue;
  for(let x=0;x<Math.min(size,value[y].length);x++){
   const t=value[y][x];
   clean[y][x]=Object.hasOwn(ZONE_TYPES,t)?t:null;
  }
 }
 return clean;
}
export function zoneDemand(grid){
 let houses=0,towers=0,shops=0,factories=0,workshops=0;
 for(const row of grid)for(const tile of row){
  if(tile==='house')houses++;
  if(tile==='tower')towers++;
  if(tile==='shop')shops++;
  if(tile==='factory')factories++;
  if(tile==='workshop')workshops++;
 }
 const industry=factories+workshops;
 return {
  residential:clamp(100+shops*14+industry*10-houses*11-towers*35),
  commercial:clamp(15+(houses*8+towers*22)-shops*38),
  industrial:clamp(25+houses*7+shops*8-factories*52-workshops*32),
  counts:{houses,towers,shops,factories,workshops}
 };
}
const adjoiningRoad=(grid,x,y)=>[[0,1],[0,-1],[-1,0],[1,0]].some(([dx,dy])=>grid[y+dy]?.[x+dx]==='road');
export function nextZoneDevelopment(grid,zones,day,eligible=()=>true){
 if(!Array.isArray(grid)||!Array.isArray(zones))return null;
 const demand=zoneDemand(grid);
 const candidates={residential:[],commercial:[],industrial:[]};
 for(let y=0;y<grid.length;y++)for(let x=0;x<(grid[y]?.length||0);x++){
  const t=zones[y]?.[x];
  if(!Object.hasOwn(candidates,t)||grid[y][x]!==null||!eligible(x,y)||!adjoiningRoad(grid,x,y))continue;
  candidates[t].push({x,y,zone:t,building:ZONE_TYPES[t].building});
 }
 const options=Object.keys(candidates).filter(t=>demand[t]>=40&&candidates[t].length);
 if(!options.length)return null;
 options.sort((a,b)=>demand[b]-demand[a]||a.localeCompare(b));
 const type=options[0],locations=candidates[type],index=Math.abs(Math.floor(day*7+locations.length*3))%locations.length;
 return {...locations[index],demand:demand[type]};
}
export function zoneSummary(grid,zones){
 const demand=zoneDemand(grid);
 const counts={residential:0,commercial:0,industrial:0};
 const available={residential:0,commercial:0,industrial:0};
 for(let y=0;y<zones.length;y++)for(let x=0;x<(zones[y]?.length||0);x++){
  const kind=zones[y][x];
  if(!Object.hasOwn(counts,kind))continue;
  counts[kind]++;
  if(grid[y]?.[x]===null&&adjoiningRoad(grid,x,y))available[kind]++;
 }
 return {demand,counts,available};
}
