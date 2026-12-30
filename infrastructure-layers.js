// URBARYS: modos visuais com dados existentes. Não cria redes físicas inexistentes.
export const SUPPORTED_LAYERS=Object.freeze(['surface','power','water','traffic','xray']);
const CARDINAL=[[1,0],[-1,0],[0,1],[0,-1]];
const key=(x,y)=>x+','+y;
function roadReach(grid,types,maxDistance){
 const queue=[],seen=new Set(),out=[];
 for(let y=0;y<grid.length;y++)for(let x=0;x<grid[y].length;x++){
  if(!types.includes(grid[y][x]))continue;
  for(const [dx,dy] of CARDINAL){const px=x+dx,py=y+dy,id=key(px,py);
   if(grid[py]?.[px]==='road'&&!seen.has(id)){seen.add(id);queue.push({x:px,y:py,d:0});}
  }
 }
 for(let i=0;i<queue.length;i++){
  const {x,y,d}=queue[i];out.push({x,y});
  if(d>=maxDistance)continue;
  for(const [dx,dy] of CARDINAL){const px=x+dx,py=y+dy,id=key(px,py);
   if(grid[py]?.[px]==='road'&&!seen.has(id)){seen.add(id);queue.push({x:px,y:py,d:d+1});}
  }
 }
 return out;
}
export function infrastructurePreview(grid,layer){
 if(layer==='surface')return [];
 if(layer==='power')return roadReach(grid,['power'],19).map(p=>({...p,color:0xf0c670}));
 if(layer==='water'){
  const a=roadReach(grid,['water'],16).map(p=>({...p,color:0x63b9ec}));
  const b=roadReach(grid,['sewage'],16).map(p=>({...p,color:0xae9cf1}));
  return [...a,...b];
 }
 if(layer==='traffic'){
  const roads=[];
  for(let y=0;y<grid.length;y++)for(let x=0;x<grid[y].length;x++)if(grid[y][x]==='road'){
   const arms=CARDINAL.filter(([dx,dy])=>grid[y+dy]?.[x+dx]==='road').length;
   if(arms>=3)roads.push({x,y,color:0xf6a86b});
  }
  return roads;
 }
 if(layer==='xray')return [
  ...roadReach(grid,['power'],19).map(p=>({...p,color:0xf0c670})),
  ...roadReach(grid,['water'],16).map(p=>({...p,color:0x63b9ec})),
  ...roadReach(grid,['sewage'],16).map(p=>({...p,color:0xae9cf1}))
 ];
 return [];
}
export function createInfrastructureView(THREE,scene,getState,locate,elevation){
 let layer='surface';
 const group=new THREE.Group();group.name='URBARYS Service Preview';scene.add(group);
 const geometry=new THREE.PlaneGeometry(1.76,1.76);geometry.rotateX(-Math.PI/2);
 const materials=new Map(),meshes=[];
 function clear(){
  for(const mesh of meshes){group.remove(mesh);mesh.dispose?.();}
  meshes.length=0;
 }
 function redraw(){
  clear();
  if(layer==='surface')return;
  const state=getState(),points=infrastructurePreview(state.grid,layer);
  const buckets=new Map();
  for(const point of points){
   const k=point.color;
   if(!buckets.has(k))buckets.set(k,[]);
   buckets.get(k).push(point);
  }
  for(const [color,items] of buckets){
   let mat=materials.get(color);
   if(!mat){mat=new THREE.MeshBasicMaterial({color,transparent:true,opacity:layer==='xray'?.55:.35,depthTest:false,depthWrite:false,side:THREE.DoubleSide});materials.set(color,mat);}
   mat.opacity=layer==='xray'?.55:.35;
   const mesh=new THREE.InstancedMesh(geometry,mat,items.length),obj=new THREE.Object3D();
   mesh.count=items.length;mesh.frustumCulled=false;mesh.renderOrder=11;
   items.forEach((p,i)=>{
    const at=locate(p.x,p.y);
    obj.position.set(at.x,elevation(at.x,at.z)+(layer==='xray'?.26:.19),at.z);
    obj.rotation.set(0,0,0);obj.scale.set(1,1,1);obj.updateMatrix();mesh.setMatrixAt(i,obj.matrix);
   });
   mesh.instanceMatrix.needsUpdate=true;group.add(mesh);meshes.push(mesh);
  }
 }
 return {
  getLayer:()=>layer,
  setLayer(next){if(!SUPPORTED_LAYERS.includes(next))return false;layer=next;redraw();return true;},
  redraw,
  dispose(){clear();scene.remove(group);geometry.dispose();for(const m of materials.values())m.dispose();materials.clear();}
 };
}
