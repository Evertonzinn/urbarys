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
