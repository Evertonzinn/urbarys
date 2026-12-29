import * as THREE from 'https://esm.sh/three@0.188.0';
import {GLTFLoader} from 'https://esm.sh/three@0.188.0/examples/jsm/loaders/GLTFLoader.js';

const N=32, S=2, HALF=N*S/2, MAX_PIXEL_RATIO=1.5;
const colors={house:0xd8bc97,tower:0x93bfce,shop:0xe6bd82,power:0xc7a35b,water:0x78c7d9,sewage:0xaf9dce,factory:0xb1b3ae,workshop:0xc8ae8b};
const noise=(x,y)=>{let a=Math.sin(x*127.1+y*311.7)*43758.5453;return a-Math.floor(a);};
const elevation=(x,z)=>Math.sin(x*.13)*.22+Math.cos(z*.16)*.16+Math.sin((x+z)*.27)*.09;
function textureMaps(){
 const n=96,albedo=document.createElement('canvas'),rough=document.createElement('canvas'),normal=document.createElement('canvas');
 for(const c of [albedo,rough,normal]){c.width=n;c.height=n;}
 const a=albedo.getContext('2d'),r=rough.getContext('2d'),m=normal.getContext('2d');
 const ia=a.createImageData(n,n),ir=r.createImageData(n,n),im=m.createImageData(n,n);
 const sample=(x,y)=>noise((x+n)%n,(y+n)%n);
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const q=4*(y*n+x),v=sample(x,y),shade=Math.round(v*30);
  ia.data[q]=77+shade;ia.data[q+1]=127+shade;ia.data[q+2]=82+shade;ia.data[q+3]=255;
  const rr=Math.round(195+v*55);ir.data[q]=rr;ir.data[q+1]=rr;ir.data[q+2]=rr;ir.data[q+3]=255;
  const nx=(sample(x-1,y)-sample(x+1,y))*.13,ny=(sample(x,y-1)-sample(x,y+1))*.13;
  im.data[q]=128+Math.round(nx*127);im.data[q+1]=128+Math.round(ny*127);im.data[q+2]=254;im.data[q+3]=255;
 }
 a.putImageData(ia,0,0);r.putImageData(ir,0,0);m.putImageData(im,0,0);
 const make=c=>{const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(14,14);return t;};
 const map=make(albedo);map.colorSpace=THREE.SRGBColorSpace;
 return {map,roughnessMap:make(rough),normalMap:make(normal)};
}
export function createWorld({container,getState,onTile,onMessage}){
 const scene=new THREE.Scene();scene.background=new THREE.Color(0xa5c7d1);
 scene.fog=new THREE.FogExp2(0xa5c7d1,.011);
 const camera=new THREE.OrthographicCamera(-29,29,20,-20,.1,500);
 const target=new THREE.Vector3(0,0,0);
 camera.position.set(55,75,75);camera.lookAt(target);
 const renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance',alpha:false});
 renderer.setPixelRatio(Math.min(devicePixelRatio||1,MAX_PIXEL_RATIO));
 renderer.outputColorSpace=THREE.SRGBColorSpace;
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
 renderer.domElement.className='three-viewport';
 renderer.domElement.style.cssText='position:absolute;inset:0;width:100%;height:100%;touch-action:none;z-index:1';
 container.appendChild(renderer.domElement);
 const hemi=new THREE.HemisphereLight(0xcce7ff,0x283e26,2.0);scene.add(hemi);
 const sun=new THREE.DirectionalLight(0xfff3d5,3.0);sun.position.set(-35,55,20);sun.castShadow=true;
 sun.shadow.mapSize.set(1024,1024);sun.shadow.camera.left=-67;sun.shadow.camera.right=67;sun.shadow.camera.top=67;sun.shadow.camera.bottom=-67;
 sun.shadow.normalBias=.05;scene.add(sun);
 const geometry=new THREE.PlaneGeometry(64,64,128,128);geometry.rotateX(-Math.PI/2);
 const pts=geometry.attributes.position;
 for(let i=0;i<pts.count;i++)pts.setY(i,elevation(pts.getX(i),pts.getZ(i)));
 geometry.computeVertexNormals();
 const ground=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({...textureMaps(),metalness:0.02,roughness:.95,normalScale:new THREE.Vector2(.28,.28)}));
 ground.receiveShadow=true;scene.add(ground);
 const built=new THREE.Group();scene.add(built);

 const cityModels=new Map(),modelTasks=new Map(),loader=new GLTFLoader();
 let catalog={},assetsAlive=true;
 async function loadCatalog(){
  try{
   const response=await fetch('./assets/city3d/catalog.json',{cache:'no-store'});
   if(!response.ok)return;
   const value=await response.json();
   if(!value?.models||typeof value.models!=='object')return;
   catalog=value.models;
   for(const files of Object.values(catalog))if(Array.isArray(files))for(const url of files.slice(0,4)){
    if(typeof url==='string'&&url.startsWith('./assets/city3d/')&&url.endsWith('.glb'))loadModel(url);
   }
  }catch(error){console.info('URBARYS: catálogo 3D opcional indisponível');}
 }
 function loadModel(url){
  if(cityModels.has(url)||modelTasks.has(url))return;
  const promise=loader.loadAsync(url).then(gltf=>{
   if(!assetsAlive)return;
   const root=gltf.scene;
   root.traverse(obj=>{if(obj.isMesh){obj.castShadow=true;obj.receiveShadow=true;}});
   cityModels.set(url,root);signature='';
  }).catch(error=>{console.warn('Modelo 3D indisponível',url,error);});
  modelTasks.set(url,promise);
 }
 function attachModel(type,level,x,y,height,pos,h){
  const paths=catalog[type];
  if(!Array.isArray(paths)||!paths.length)return false;
  const url=paths[Math.min(type==='house'?level:0,paths.length-1)];
  const source=cityModels.get(url);
  if(!source){loadModel(url);return false;}
  const clone=source.clone(true);
  const limits=new THREE.Box3().setFromObject(clone),size=limits.getSize(new THREE.Vector3());
  if(size.x<.001||size.y<.001||size.z<.001)return false;
  const factor=Math.min(1.65/size.x,1.65/size.z,Math.max(1,height)/size.y);
  clone.scale.setScalar(factor);
  const bbox=new THREE.Box3().setFromObject(clone);
  const center=bbox.getCenter(new THREE.Vector3());
  clone.position.set(pos.x-center.x,h+.08-bbox.min.y,pos.z-center.z);
  clone.userData.catalogModel=true;
  built.add(clone);
  return true;
 }
 void loadCatalog();

 const materialCache=new Map();const pbr=(color,rough=.65,metal=.05)=>{const key=color+'/'+rough+'/'+metal;if(!materialCache.has(key))materialCache.set(key,new THREE.MeshStandardMaterial({color,roughness:rough,metalness:metal}));return materialCache.get(key);};
 const asphalt=pbr(0x303943,.95),lane=pbr(0xd7c899,.86),locked=pbr(0x455668,.98);
 const roof=pbr(0x4d6570,.73),glass=new THREE.MeshStandardMaterial({color:0x83bcca,metalness:.22,roughness:.18,transparent:true,opacity:.9});
 const utility=pbr(0xf3df9c,.44,.18);
 const box=(parent,w,h,d,material,x,y,z,shadow=true)=>{
  const o=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material);o.position.set(x,y,z);
  if(shadow){o.castShadow=true;o.receiveShadow=true;}parent.add(o);return o;
 };
 const locate=(x,y)=>({x:-HALF+S*(x+.5),z:-HALF+S*(y+.5)});
 function rebuild(){
  for(const child of [...built.children]){built.remove(child);if(!child.userData.catalogModel)child.traverse(o=>{if(o.isMesh)o.geometry.dispose();});}
  const state=getState(),regions=state.unlockedRegions||[];
  const allowed=(x,y)=>x<22&&y<22||x>=22&&y>=22&&regions.includes('southeast')||x>=22&&regions.includes('east')&&y<22||y>=22&&x<22&&regions.includes('north');
  const grid=state.grid;
  const roadXY=[],lockedTiles=[];
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){
   const pos=locate(x,y),h=elevation(pos.x,pos.z),t=grid[y]?.[x];
   if(!allowed(x,y)){lockedTiles.push({x:pos.x,y:h+.013,z:pos.z});continue;}
   if(t==='road'){roadXY.push({tx:x,ty:y,...pos,h});continue;}
   if(!t||t==='park'){
    if(t==='park'){box(built,1.7,.06,1.7,pbr(0x71aa72,.93),pos.x,h+.04,pos.z,false);
      for(const [dx,dz] of [[-.5,-.5],[.5,.5]]){
       box(built,.12,.42,.12,pbr(0x684d38),pos.x+dx,h+.23,pos.z+dz);
       const tree=new THREE.Mesh(new THREE.IcosahedronGeometry(.45,0),pbr(0x287d57,.96));tree.position.set(pos.x+dx,h+.68,pos.z+dz);tree.castShadow=true;built.add(tree);
      }
    }continue;}
   const residence=t==='house'?(state.residences?.[x+','+y]?.level||0):0;const tower=t==='tower',level=tower?5:t==='house'?2+residence:1,height=tower?4.6:t==='house'?1.35+residence*.78:t==='shop'?1.15:t==='factory'?1.2:1.6;
   if(attachModel(t,residence,x,y,height,pos,h))continue;
   const baseY=h+height/2+.07,color=colors[t]||0xbfc5bf;
   box(built,1.4,height,1.35,pbr(color,.62,tower?.19:.04),pos.x,baseY,pos.z);
   box(built,1.48,.12,1.43,roof,pos.x,h+height+.13,pos.z);
   for(let floor=0;floor<level;floor++)for(let side=0;side<2;side++)for(let v=-1;v<=1;v++){
    const yy=h+.35+floor*(height/level),offset=v*.33;
    if(side===0)box(built,.24,.22,.035,glass,pos.x+offset,yy,pos.z+.69,false);
    else box(built,.035,.22,.24,glass,pos.x+.72,yy,pos.z+offset,false);
   }
   if(['power','water','sewage','factory'].includes(t)){
    const cylinder=new THREE.Mesh(new THREE.CylinderGeometry(.33,.33,.75,12),utility);
    cylinder.position.set(pos.x-.43,h+height+.58,pos.z-.33);cylinder.castShadow=true;built.add(cylinder);
   }
  }
  if(lockedTiles.length){
   const mesh=new THREE.InstancedMesh(new THREE.BoxGeometry(1.99,.014,1.99),new THREE.MeshStandardMaterial({color:0x9cc2ac,transparent:true,opacity:.12,roughness:1,depthWrite:false}),lockedTiles.length);
   const matrix=new THREE.Matrix4();lockedTiles.forEach((p,i)=>{matrix.makeTranslation(p.x,p.y,p.z);mesh.setMatrixAt(i,matrix);});
   mesh.instanceMatrix.needsUpdate=true;mesh.receiveShadow=true;built.add(mesh);
  }
  // Ruas conectadas geometricamente, com cruzamentos sem peças sobrepostas.
  for(const road of roadXY){
   box(built,1.92,.065,1.92,asphalt,road.x,road.h+.06,road.z,false);
   for(const [dx,dy] of [[1,0],[0,1]])if(grid[road.ty+dy]?.[road.tx+dx]==='road'){
    const to=locate(road.tx+dx,road.ty+dy),yy=(road.h+elevation(to.x,to.z))/2+.085;
    if(dx)box(built,2.05,.035,.11,lane,(road.x+to.x)/2,yy,(road.z+to.z)/2,false);
    else box(built,.11,.035,2.05,lane,(road.x+to.x)/2,yy,(road.z+to.z)/2,false);
   }
  }
 }
 let signature='',frame=0,active=true,drag=null,lastTouch=0,lastWeather=-1;
 const raycaster=new THREE.Raycaster(),ndc=new THREE.Vector2(),intersect=new THREE.Vector3();
 const surface=renderer.domElement;
 function tileAt(clientX,clientY){
  const b=surface.getBoundingClientRect();
  ndc.set((clientX-b.left)/b.width*2-1,-((clientY-b.top)/b.height*2-1));
  raycaster.setFromCamera(ndc,camera);
  const hits=raycaster.intersectObject(ground,false);
  if(!hits.length)return null;const p=hits[0].point;
  return {x:Math.floor((p.x+HALF)/S),y:Math.floor((p.z+HALF)/S)};
 }
 surface.addEventListener('pointerdown',e=>{surface.setPointerCapture(e.pointerId);drag={x:e.clientX,y:e.clientY,moved:false};});
 surface.addEventListener('pointermove',e=>{
  if(!drag)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(Math.abs(dx)+Math.abs(dy)>2)drag.moved=true;
  const f=42/camera.zoom/Math.max(surface.clientWidth,350);
  const right=new THREE.Vector3().subVectors(camera.position,target);right.y=0;right.normalize();
  const lateral=new THREE.Vector3(right.z,0,-right.x);
  const shift=lateral.multiplyScalar(-dx*f).add(right.multiplyScalar(-dy*f));
  target.add(shift);camera.position.add(shift);camera.lookAt(target);drag.x=e.clientX;drag.y=e.clientY;
 });
 surface.addEventListener('pointerup',e=>{if(drag&&!drag.moved){const tile=tileAt(e.clientX,e.clientY);if(tile)onTile(tile.x,tile.y);}drag=null;});
 surface.addEventListener('pointercancel',()=>{drag=null;});
 surface.addEventListener('wheel',e=>{e.preventDefault();camera.zoom=Math.max(.55,Math.min(3,camera.zoom*(e.deltaY<0?1.12:.89)));camera.updateProjectionMatrix();},{passive:false});
 const rainPoints=new Float32Array(850*3);
 for(let i=0;i<850;i++){rainPoints[i*3]=(noise(i,1)-.5)*64;rainPoints[i*3+1]=2+noise(i,2)*15;rainPoints[i*3+2]=(noise(i,3)-.5)*64;}
 const rainGeo=new THREE.BufferGeometry();rainGeo.setAttribute('position',new THREE.BufferAttribute(rainPoints,3));
 const rain=new THREE.Points(rainGeo,new THREE.PointsMaterial({color:0xc8e9ff,size:.065,transparent:true,opacity:.65,depthWrite:false}));
 rain.visible=false;scene.add(rain);
 let lastSize='';
 function animate(t){
  if(!active)return;requestAnimationFrame(animate);frame++;
  const rect=container.getBoundingClientRect(),sz=Math.round(rect.width)+'x'+Math.round(rect.height);
  if(rect.width>0&&rect.height>0&&sz!==lastSize){
   lastSize=sz;renderer.setSize(rect.width,rect.height,false);const aspect=rect.width/rect.height;
   camera.left=-25*aspect;camera.right=25*aspect;camera.top=25;camera.bottom=-25;camera.updateProjectionMatrix();
  }
  if(frame%18===0){const state=getState(),next=JSON.stringify(state.grid)+'|'+JSON.stringify(state.residences||{})+'|'+(state.unlockedRegions||[]).join(',');
   if(next!==signature){signature=next;rebuild();}
  }
  const stage=Math.floor(Date.now()/90000)%4;
  if(stage!==lastWeather){
   lastWeather=stage;const night=stage===2,sunset=stage===1,wet=stage===3;
   hemi.intensity=night?.38:wet?1.05:1.8;
   sun.intensity=night?.25:wet?.7:sunset?1.5:3;
   sun.color.set(night?0x98b5f5:sunset?0xffa25e:0xfff3d5);
   scene.background.set(night?0x0c1d38:wet?0x6e8799:sunset?0xe9a170:0xa5c7d1);
   scene.fog.color.copy(scene.background);rain.visible=wet;
  }
  if(rain.visible){const arr=rainGeo.attributes.position;for(let i=0;i<arr.count;i++){
    let y=arr.getY(i)-.24;if(y<.2)y=15;arr.setY(i,y);}arr.needsUpdate=true;}
  renderer.render(scene,camera);
 }
 rebuild();requestAnimationFrame(animate);
 return {zoom(factor){camera.zoom=Math.max(.55,Math.min(3,camera.zoom*factor));camera.updateProjectionMatrix();},
 destroy(){active=false;assetsAlive=false;surface.remove();built.traverse(o=>{if(o.isMesh&&!o.parent?.userData.catalogModel)o.geometry.dispose();});for(const m of materialCache.values())m.dispose();for(const m of [roof,glass,utility,asphalt,lane,locked])m.dispose();for(const key of ['map','roughnessMap','normalMap'])ground.material[key]?.dispose();ground.material.dispose();ground.geometry.dispose();rainGeo.dispose();rain.material.dispose();renderer.dispose();}}
}
