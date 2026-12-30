import {WORLD_SIZE,terrainElevation,riverCenter,hash2,fractalNoise,isOutsideCity} from './terrain-engine.js';

// Vegetação e rio são puramente cenográficos: nunca alteram grid, saves ou caminhos.
export function createScenicEnvironment(THREE,scene){
 const group=new THREE.Group();group.name='URBARYS Natural Surroundings';scene.add(group);
 const treePositions=[],bushPositions=[],rockPositions=[];
 const range=WORLD_SIZE/2-4;
 for(let z=-range;z<range;z+=3.9)for(let x=-range;x<range;x+=3.9){
  const dx=(hash2(Math.floor(x*3),Math.floor(z*4),932)-.5)*2.9;
  const dz=(hash2(Math.floor(x*4),Math.floor(z*2),203)-.5)*2.9;
  const xx=x+dx,zz=z+dz;
  if(!isOutsideCity(xx,zz,7)||Math.hypot(xx,zz)>78||Math.abs(xx-riverCenter(zz))<9)continue;
  const h=terrainElevation(xx,zz),slope=Math.abs(terrainElevation(xx+1,zz)-h)+Math.abs(terrainElevation(xx,zz+1)-h);
  const grove=fractalNoise(xx*.7+70,zz*.7-50);
  const n=hash2(Math.floor(x),Math.floor(z),8123);
  if(slope<.75&&grove>-.22&&n<.64)treePositions.push([xx,h,zz,n,hash2(Math.floor(x),Math.floor(z),77)]);
  else if(n<.44&&slope<1.1)bushPositions.push([xx,h,zz,n,0]);
  else if(n>.84&&slope>.25)rockPositions.push([xx,h,zz,n,0]);
 }
 const trunkGeo=new THREE.CylinderGeometry(.085,.13,.9,6),treeGeo=new THREE.ConeGeometry(.77,1.65,7);
 const brushGeo=new THREE.IcosahedronGeometry(.53,0),rockGeo=new THREE.DodecahedronGeometry(.46,0);
 const bark=new THREE.MeshStandardMaterial({color:0x6f5845,roughness:1});
 const leaf=new THREE.MeshStandardMaterial({color:0x346f4b,roughness:.93,flatShading:true});
 const shrub=new THREE.MeshStandardMaterial({color:0x447e55,roughness:.97,flatShading:true});
 const stone=new THREE.MeshStandardMaterial({color:0x9b9e8d,roughness:.97,flatShading:true});
 const meshes=[];
 function instances(geo,mat,items,kind){
  if(!items.length)return;
  const mesh=new THREE.InstancedMesh(geo,mat,items.length);mesh.count=items.length;
  mesh.castShadow=kind==='tree';mesh.receiveShadow=true;mesh.frustumCulled=false;
  const obj=new THREE.Object3D();
  items.forEach(([x,y,z,n,r],i)=>{
   const size=kind==='tree'?.85+r*1.1:kind==='bark'?.85+r*1.1:kind==='rock'?.7+n*1.3:.75+n*.9;
   obj.position.set(x,y+(kind==='tree'?1.48:kind==='bark'?.45:kind==='rock'?.25:.35)*size,z);
   obj.rotation.set(0,n*Math.PI*12,0);
   obj.scale.set(size,size,size);obj.updateMatrix();mesh.setMatrixAt(i,obj.matrix);
  });
  mesh.instanceMatrix.needsUpdate=true;group.add(mesh);meshes.push(mesh);
 }
 instances(trunkGeo,bark,treePositions,'bark');
 instances(treeGeo,leaf,treePositions,'tree');
 instances(brushGeo,shrub,bushPositions,'shrub');
 instances(rockGeo,stone,rockPositions,'rock');
 // Rio sinuoso fora do perímetro jogável; malha com índices compartilhados.
 const sections=240,vertices=new Float32Array((sections+1)*2*3),indices=[];
 for(let i=0;i<=sections;i++){
  const z=-range+(2*range*i/sections),x=riverCenter(z),w=2.75+.46*Math.sin(z*.072);
  for(let side=0;side<2;side++){
   const off=side===0?-w:w,k=(i*2+side)*3;
   vertices[k]=x+off;vertices[k+1]=-.91+.035*Math.sin(z*.13);vertices[k+2]=z;
  }
  if(i<sections&&Math.hypot(x,z)<86){const k=i*2;indices.push(k,k+1,k+2,k+1,k+3,k+2);}
 }
 const waterGeo=new THREE.BufferGeometry();
 waterGeo.setAttribute('position',new THREE.BufferAttribute(vertices,3));waterGeo.setIndex(indices);waterGeo.computeVertexNormals();
 const waterMat=new THREE.MeshStandardMaterial({color:0x237d94,roughness:.29,metalness:.13,transparent:true,opacity:.88,depthWrite:false,side:THREE.DoubleSide});
 const river=new THREE.Mesh(waterGeo,waterMat);river.receiveShadow=true;river.renderOrder=1;group.add(river);
 let last=-1;
 return {
  counts:{trees:treePositions.length,bushes:bushPositions.length,rocks:rockPositions.length},
  update(time){const phase=Math.floor(time/240);if(phase!==last){last=phase;waterMat.opacity=.87+.035*Math.sin(time*.0012);}},
  dispose(){
   scene.remove(group);group.clear();
   for(const mesh of meshes){mesh.dispose?.();}
   for(const geo of [trunkGeo,treeGeo,brushGeo,rockGeo,waterGeo])geo.dispose();
   for(const mat of [bark,leaf,shrub,stone,waterMat])mat.dispose();
  }
 };
}
