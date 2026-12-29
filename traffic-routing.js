// Rotas determinísticas de tráfego; funciona tanto no Canvas 2D quanto no Three.js.
// Não modifica o estado econômico nem cria entidades persistentes.
const SIZE_LIMIT=64;
const DIRECTIONS=[[0,-1],[1,0],[0,1],[-1,0]];
const key=(x,y)=>y*SIZE_LIMIT+x;
function neighbors(grid,x,y){
 const out=[];
 for(const [dx,dy] of DIRECTIONS){
  const nx=x+dx,ny=y+dy;
  if(grid[ny]?.[nx]==='road')out.push([nx,ny]);
 }
 return out;
}
function roadAccess(grid,x,y){
 return neighbors(grid,x,y).map(([rx,ry])=>({x:rx,y:ry}));
}
function shortestPath(grid,from,to){
 if(from.x===to.x&&from.y===to.y)return [from];
 const queue=[from],previous=new Map([[key(from.x,from.y),null]]),nodes=new Map([[key(from.x,from.y),from]]);
 let cursor=0,goal=key(to.x,to.y);
 while(cursor<queue.length){
  const cur=queue[cursor++];
  if(key(cur.x,cur.y)===goal)break;
  for(const [x,y] of neighbors(grid,cur.x,cur.y)){
   const k=key(x,y);
   if(previous.has(k))continue;
   previous.set(k,key(cur.x,cur.y));nodes.set(k,{x,y});queue.push({x,y});
  }
 }
 if(!previous.has(goal))return null;
 const path=[];
 for(let id=goal;id!==null;id=previous.get(id))path.push(nodes.get(id));
 return path.reverse();
}
function buildings(grid,types){
 const out=[];
 for(let y=0;y<grid.length;y++)for(let x=0;x<(grid[y]?.length||0);x++)
  if(types.includes(grid[y][x])&&roadAccess(grid,x,y).length)out.push({x,y,type:grid[y][x]});
 return out;
}
function routeFor(grid,origin,destinations,seed){
 const accesses=roadAccess(grid,origin.x,origin.y);
 if(!accesses.length)return null;
 const ordered=[...destinations].sort((a,b)=>{
  const ad=Math.abs(a.x-origin.x)+Math.abs(a.y-origin.y);
  const bd=Math.abs(b.x-origin.x)+Math.abs(b.y-origin.y);
  return ad-bd||a.y-b.y||a.x-b.x;
 });
 if(ordered.length>1){
  const offset=seed%Math.min(ordered.length,4);
  ordered.push(...ordered.splice(0,offset));
 }
 for(const destination of ordered){
  const exits=roadAccess(grid,destination.x,destination.y);
  for(const a of accesses)for(const z of exits){
   const path=shortestPath(grid,a,z);
   if(path&&path.length>=2)return path;
  }
 }
 return null;
}
export function planTraffic(grid,incident=null){
 if(!Array.isArray(grid)||!grid.length||grid.length>SIZE_LIMIT)return [];
 const homes=buildings(grid,['house','tower']);
 const destinations=buildings(grid,['shop','factory','workshop','school','hospital','park']);
 const parks=buildings(grid,['park','shop','school']);
 const police=buildings(grid,['police']),fire=buildings(grid,['fire']);
 const tasks=[];
 const add=(sources,targets,kind,limit,speed)=>{
  if(!sources.length||!targets.length)return;
  for(let i=0;i<Math.min(limit,sources.length);i++){
   const src=sources[i],path=routeFor(grid,src,targets,i);
   if(path)tasks.push({kind,path,speed,offset:(i*.23)%1,origin:[src.x,src.y]});
  }
 };
 add(homes,destinations,'car',12,.34);
 add(homes,parks,'pedestrian',10,.17);
 const stops=buildings(grid,['bus_stop','bus_terminal']);
 if(stops.length>=2){
  // Ônibus seguem paradas conectadas, não fachadas residenciais.
  const reachable=stops.filter(st=>roadAccess(grid,st.x,st.y).length);
  add(reachable,reachable.slice().reverse(),'bus',Math.min(3,Math.floor(reachable.length/2)),.27);
 }
 add(police,[...homes,...destinations],'police',Math.min(3,police.length),.4);
 if(incident&&Number.isInteger(incident.x)&&Number.isInteger(incident.y)){
  // Emergências são destinos reais na malha viária; não há teleporte.
  add(fire,[{x:incident.x,y:incident.y}],'fire',Math.min(3,fire.length),.52);
 }else add(fire,[...homes,...destinations],'fire',Math.min(2,fire.length),.38);
 return tasks;
}
export function positionOnRoute(route,elapsedSeconds){
 if(!route||route.path.length<2)return null;
 const distance=(elapsedSeconds*route.speed+route.offset*(route.path.length-1))%(2*(route.path.length-1));
 const point=distance<=route.path.length-1?distance:2*(route.path.length-1)-distance;
 const i=Math.min(route.path.length-2,Math.floor(point)),t=point-i;
 const start=route.path[i],end=route.path[i+1];
 const direction=distance<=route.path.length-1?1:-1;
 return {x:start.x+(end.x-start.x)*t,y:start.y+(end.y-start.y)*t,dx:(end.x-start.x)*direction,dy:(end.y-start.y)*direction};
}

/** Contagem de conexões: semáforo só aparece em interseções com três ou mais braços. */
export function hasSignal(grid,x,y){
 return grid[y]?.[x]==='road'&&neighbors(grid,x,y).length>=3;
}
export function signalGreen(grid,x,y,axis,clock){
 if(!hasSignal(grid,x,y))return true;
 const phase=(Math.floor(clock/6)+(x+y)%2)%2;
 return axis==='x'?phase===0:phase===1;
}
/** Congestionamento determinístico da infraestrutura; não representa telemetria de veículos reais. */
export function trafficReport(grid){
 let roads=0,houses=0,destinations=0,intersections=0;
 for(let y=0;y<grid.length;y++)for(let x=0;x<(grid[y]?.length||0);x++){
  const tile=grid[y][x];
  if(tile==='road'){roads++;if(hasSignal(grid,x,y))intersections++;}
  if(tile==='house'||tile==='tower')houses++;
  if(['shop','factory','workshop','school','hospital'].includes(tile))destinations++;
 }
 const demand=houses*2+destinations*2.5;
 const capacity=roads*.9+intersections*2.4;
 const congestion=roads&&destinations?Math.max(0,Math.min(95,Math.round(Math.max(0,demand-capacity*.35)/Math.max(1,capacity)*100))):0;
 return {congestion,flow:100-congestion,intersections,roads};
}
/** Estado individual por veículo. Avanço contínuo sem teleporte em sinais vermelhos. */
export function advanceTraffic(route,runtime,delta,clock,grid){
 if(!route?.path||route.path.length<2)return null;
 if(!Number.isFinite(runtime.leg)){
  const initial=(route.offset||0)*(route.path.length-1);
  runtime.leg=Math.min(route.path.length-2,Math.floor(initial));
  runtime.progress=initial-runtime.leg;
  runtime.direction=1;
 }
 let steps=Math.max(0,Math.min(.12,delta))*route.speed*(route.kind==='pedestrian'?1:.92);
 const path=route.path;
 while(steps>0){
  const startIndex=runtime.direction===1?runtime.leg:runtime.leg+1;
  const endIndex=runtime.direction===1?runtime.leg+1:runtime.leg;
  const start=path[startIndex],end=path[endIndex];
  const axis=start.x!==end.x?'x':'y';
  const green=route.kind==='pedestrian'||route.kind==='fire'||signalGreen(grid,end.x,end.y,axis,clock);
  const max=green?1:.76;
  const allowed=Math.max(0,max-runtime.progress);
  const advance=Math.min(steps,allowed);
  runtime.progress+=advance;steps-=advance;
  if(runtime.progress<1-1e-8||!green)break;
  if(runtime.direction===1&&runtime.leg===path.length-2)runtime.direction=-1;
  else if(runtime.direction===-1&&runtime.leg===0)runtime.direction=1;
  else runtime.leg+=runtime.direction;
  runtime.progress=0;
 }
 const from=path[runtime.direction===1?runtime.leg:runtime.leg+1];
 const to=path[runtime.direction===1?runtime.leg+1:runtime.leg];
 const t=runtime.progress;
 return {x:from.x+(to.x-from.x)*t,y:from.y+(to.y-from.y)*t,dx:to.x-from.x,dy:to.y-from.y,stopped:t>=.76&&!signalGreen(grid,to.x,to.y,from.x!==to.x?'x':'y',clock)};
}

/**
 * Advances all agents and applies simple same-direction headway on the same road.
 * Stop-and-go queueing is deterministic; opposite-way traffic occupies a separate lane.
 */
export function advanceFleet(actors,delta,clock,grid){
 const previous=actors.map(actor=>actor.position||null);
 const outcomes=[];
 for(let i=0;i<actors.length;i++){
  const actor=actors[i];
  const snapshot={...actor.runtime};
  const candidate=advanceTraffic(actor.route,actor.runtime,delta,clock,grid);
  if(!candidate){outcomes.push(null);continue;}
  const pedestrian=actor.route.kind==='pedestrian';
  const isEmergency=actor.route.kind==='fire';
  if(!pedestrian&&!isEmergency){
   const crowd=previous.some((other,j)=>{
    if(j===i||!other||actors[j].route.kind==='pedestrian')return false;
    if(Math.sign(other.dx)!==Math.sign(candidate.dx)||Math.sign(other.dy)!==Math.sign(candidate.dy))return false;
    const dx=other.x-candidate.x,dy=other.y-candidate.y;
    const forward=dx*candidate.dx+dy*candidate.dy;
    const lateral=Math.abs(dx*candidate.dy-dy*candidate.dx);
    return forward>=0&&forward<.4&&lateral<.15;
   });
   if(crowd&&previous[i]){
    Object.assign(actor.runtime,snapshot);
    outcomes.push({...previous[i],queued:true});
    continue;
   }
  }
  outcomes.push(candidate);
 }
 for(let i=0;i<actors.length;i++)actors[i].position=outcomes[i];
 return outcomes;
}

/** Demanda estimada por paradas atendidas, sem criar passageiros fictícios no save. */
export function transitReport(grid){
 const stops=buildings(grid,['bus_stop','bus_terminal']);
 const homes=buildings(grid,['house','tower']);
 const destinations=buildings(grid,['shop','school','hospital','factory','workshop']);
 if(stops.length<2)return {stops:stops.length,passengers:0,coverage:0,buses:0};
 const nearStop=point=>stops.some(st=>Math.abs(st.x-point.x)+Math.abs(st.y-point.y)<=5);
 const servedHomes=homes.filter(nearStop);
 const servedDestinations=destinations.filter(nearStop);
 const coverage=homes.length?Math.round(servedHomes.length/homes.length*100):0;
 const connectivity=planTraffic(grid).filter(x=>x.kind==='bus').length;
 const passengers=connectivity&&servedDestinations.length?Math.round(Math.min(160,servedHomes.length*6,servedDestinations.length*12)*(stops.some(x=>x.type==='bus_terminal')?1.25:1)):0;
 return {stops:stops.length,passengers,coverage,buses:connectivity};
}
