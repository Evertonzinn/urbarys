import * as THREE from 'https://esm.sh/three@0.188.0';
import {GLTFLoader} from 'https://esm.sh/three@0.188.0/examples/jsm/loaders/GLTFLoader.js';
import {planTraffic,advanceFleet,hasSignal,signalGreen} from './traffic-routing.js';
import {WORLD_SIZE,terrainElevation,terrainTint,coastlineRadius} from './terrain-engine.js';
import {createScenicEnvironment} from './environment-system.js';
import {createInfrastructureView} from './infrastructure-layers.js';

const N=32, S=2, HALF=N*S/2, MAX_PIXEL_RATIO=1.5;
const colors={house:0xd8bc97,tower:0x93bfce,shop:0xe6bd82,power:0xc7a35b,water:0x78c7d9,sewage:0xaf9dce,factory:0xb1b3ae,workshop:0xc8ae8b,police:0x577f9d,school:0xdfbc76,hospital:0xe1e8e5,fire:0xc56353};
const noise=(x,y)=>{let a=Math.sin(x*127.1+y*311.7)*43758.5453;return a-Math.floor(a);};
const elevation=terrainElevation;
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
export function createWorld({container,getState,onTile,onMessage,isPainting}){
 const scene=new THREE.Scene();scene.background=new THREE.Color(0xa5c7d1);
 scene.fog=new THREE.FogExp2(0xa5c7d1,.011);
 const camera=new THREE.PerspectiveCamera(48,1,.1,700);
 const target=new THREE.Vector3(-9,0,-9);
 // Enquadramento urbano: mais próximo da cidade inicial, sem perder navegação pelo mundo.
 camera.position.set(23,39,36);camera.lookAt(target);
 const orbit={yaw:Math.atan2(32,45),pitch:Math.atan2(39,Math.hypot(32,45)),dist:Math.hypot(32,39,45)};
 function positionCamera(){const cp=Math.cos(orbit.pitch);camera.position.set(target.x+orbit.dist*Math.sin(orbit.yaw)*cp,target.y+orbit.dist*Math.sin(orbit.pitch),target.z+orbit.dist*Math.cos(orbit.yaw)*cp);camera.lookAt(target);}
 const renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance',alpha:false});
 renderer.setPixelRatio(Math.min(devicePixelRatio||1,MAX_PIXEL_RATIO));
 renderer.outputColorSpace=THREE.SRGBColorSpace;
 renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.12;
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
 renderer.domElement.className='three-viewport';
 renderer.domElement.style.cssText='position:absolute;inset:0;width:100%;height:100%;touch-action:none;z-index:1';
 container.appendChild(renderer.domElement);
 const hemi=new THREE.HemisphereLight(0xcce7ff,0x283e26,2.0);scene.add(hemi);
 const sun=new THREE.DirectionalLight(0xfff3d5,3.0);sun.position.set(-35,55,20);sun.castShadow=true;
 sun.shadow.mapSize.set(1024,1024);sun.shadow.camera.left=-67;sun.shadow.camera.right=67;sun.shadow.camera.top=67;sun.shadow.camera.bottom=-67;
 sun.shadow.normalBias=.05;scene.add(sun);
 const geometry=new THREE.PlaneGeometry(WORLD_SIZE,WORLD_SIZE,256,256);geometry.rotateX(-Math.PI/2);
 const pts=geometry.attributes.position,terrainColors=new Float32Array(pts.count*3);
 for(let i=0;i<pts.count;i++){
  const x=pts.getX(i),z=pts.getZ(i),h=elevation(x,z),tint=terrainTint(x,z);
  pts.setY(i,h);terrainColors[i*3]=tint[0];terrainColors[i*3+1]=tint[1];terrainColors[i*3+2]=tint[2];
 }
 geometry.setAttribute('color',new THREE.BufferAttribute(terrainColors,3));
 // Recorta a silhueta exterior em uma costa irregular, sem cortar os 32x32 lotes.
 const triangleIndices=geometry.getIndex(),shoreTriangles=[];
 for(let i=0;i<triangleIndices.count;i+=3){
  const a=triangleIndices.getX(i),b=triangleIndices.getX(i+1),c=triangleIndices.getX(i+2);
  if([a,b,c].every(j=>Math.hypot(pts.getX(j),pts.getZ(j))<coastlineRadius(Math.atan2(pts.getZ(j),pts.getX(j)))))
   shoreTriangles.push(a,b,c);
 }
 geometry.setIndex(shoreTriangles);geometry.computeVertexNormals();
 const ground=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({...textureMaps(),vertexColors:true,metalness:0.0,roughness:.97,normalScale:new THREE.Vector2(.22,.22)}));
 ground.receiveShadow=true;scene.add(ground);
 const seaGeometry=new THREE.PlaneGeometry(WORLD_SIZE*4,WORLD_SIZE*4);seaGeometry.rotateX(-Math.PI/2);
 const seaMaterial=new THREE.MeshStandardMaterial({color:0x316d88,metalness:.16,roughness:.38});
 const sea=new THREE.Mesh(seaGeometry,seaMaterial);sea.position.y=-2.45;sea.receiveShadow=true;scene.add(sea);
 const scenery=createScenicEnvironment(THREE,scene);
 // Overlay adaptado ao relevo: uma textura viária contínua em vez de 1024 blocos.
 const roadCanvas=document.createElement('canvas');roadCanvas.width=roadCanvas.height=1024;
 const roadContext=roadCanvas.getContext('2d'),roadTexture=new THREE.CanvasTexture(roadCanvas);
 roadTexture.colorSpace=THREE.SRGBColorSpace;
 const roadGeometry=new THREE.PlaneGeometry(64,64,128,128);roadGeometry.rotateX(-Math.PI/2);
 const roadPositions=roadGeometry.attributes.position;
 for(let i=0;i<roadPositions.count;i++)roadPositions.setY(i,elevation(roadPositions.getX(i),roadPositions.getZ(i))+.065);
 roadGeometry.computeVertexNormals();
 const roadSurface=new THREE.Mesh(roadGeometry,new THREE.MeshStandardMaterial({map:roadTexture,transparent:true,roughness:.96,metalness:0,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1}));
 roadSurface.renderOrder=2;roadSurface.receiveShadow=true;scene.add(roadSurface);
 function paintRoads(grid){
  const ctx=roadContext,c=32;
  ctx.clearRect(0,0,1024,1024);
  ctx.fillStyle='#b2b8a9';
  for(let y=0;y<N;y++)for(let x=0;x<N;x++)if(grid[y]?.[x]==='road')ctx.fillRect(x*c+1,y*c+1,c-2,c-2);
  ctx.fillStyle='#394249';
  for(let y=0;y<N;y++)for(let x=0;x<N;x++)if(grid[y]?.[x]==='road'){
   // Canto levemente arredondado para não parecer uma placa retangular.
   const px=x*c+3,py=y*c+3,r=5,w=c-6;
   ctx.beginPath();ctx.roundRect(px,py,w,w,r);ctx.fill();
  }
  // Emendas abertas para uma via contínua entre os centros.
  for(let y=0;y<N;y++)for(let x=0;x<N;x++)if(grid[y]?.[x]==='road'){
   if(grid[y]?.[x+1]==='road'){
    ctx.fillStyle='#b2b8a9';ctx.fillRect(x*c+29,y*c+1,6,30);
    ctx.fillStyle='#394249';ctx.fillRect(x*c+29,y*c+3,6,26);
   }
   if(grid[y+1]?.[x]==='road'){
    ctx.fillStyle='#b2b8a9';ctx.fillRect(x*c+1,y*c+29,30,6);
    ctx.fillStyle='#394249';ctx.fillRect(x*c+3,y*c+29,26,6);
   }
  }
  ctx.lineWidth=1.2;ctx.strokeStyle='#d9c99e';ctx.setLineDash([6,6]);
  for(let y=0;y<N;y++)for(let x=0;x<N;x++)if(grid[y]?.[x]==='road'){
   if(grid[y]?.[x+1]==='road'){ctx.beginPath();ctx.moveTo(x*c+16,y*c+16);ctx.lineTo(x*c+48,y*c+16);ctx.stroke();}
   if(grid[y+1]?.[x]==='road'){ctx.beginPath();ctx.moveTo(x*c+16,y*c+16);ctx.lineTo(x*c+16,y*c+48);ctx.stroke();}
  }
  ctx.setLineDash([]);
  ctx.fillStyle='#e9e8da';
  for(let y=0;y<N;y++)for(let x=0;x<N;x++)if(grid[y]?.[x]==='road'&&
   [[1,0],[-1,0],[0,1],[0,-1]].filter(([dx,dy])=>grid[y+dy]?.[x+dx]==='road').length>=3){
   for(let k=0;k<4;k++)ctx.fillRect(x*c+7+k*5,y*c+4,3,9);
  }
  // Tampas de rua, pequenas marcações de borda e acabamento dos terminais.
  ctx.fillStyle='#52616a';
  for(let y=0;y<N;y++)for(let x=0;x<N;x++)if(grid[y]?.[x]==='road'){
   const n=[[1,0],[-1,0],[0,1],[0,-1]].filter(([dx,dy])=>grid[y+dy]?.[x+dx]==='road').length;
   if(n===1){ctx.beginPath();ctx.arc(x*c+16,y*c+16,3.2,0,Math.PI*2);ctx.fill();}
  }
  roadTexture.needsUpdate=true;
 }
 const built=new THREE.Group();scene.add(built);
 // Malha instanciada: milhares de lotes zoneados sem gerar milhares de draw calls.
 const zoningGeometry=new THREE.PlaneGeometry(1.75,1.75);
 zoningGeometry.rotateX(-Math.PI/2);
 const zoningTypes=['residential','commercial','industrial'],zoningMeshes={};
 for(const [kind,color] of [['residential',0x44bf90],['commercial',0x6eabef],['industrial',0xe0bc72]]){
  const material=new THREE.MeshBasicMaterial({color,transparent:true,opacity:.31,depthWrite:false,side:THREE.DoubleSide});
  const mesh=new THREE.InstancedMesh(zoningGeometry,material,N*N);
  mesh.count=0;mesh.frustumCulled=false;mesh.renderOrder=3;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(mesh);zoningMeshes[kind]=mesh;
 }
 const zoneTransform=new THREE.Object3D();
 function rebuildZoning(state,allowed){
  const counts={residential:0,commercial:0,industrial:0};
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){
   const kind=state.zones?.[y]?.[x];
   if(!Object.prototype.hasOwnProperty.call(zoningMeshes,kind)||state.grid[y]?.[x]!==null||!allowed(x,y))continue;
   const pos=locate(x,y);
   zoneTransform.position.set(pos.x,elevation(pos.x,pos.z)+.13,pos.z);
   zoneTransform.updateMatrix();
   zoningMeshes[kind].setMatrixAt(counts[kind]++,zoneTransform.matrix);
  }
  for(const kind of zoningTypes){
   const mesh=zoningMeshes[kind];
   mesh.count=counts[kind];mesh.instanceMatrix.needsUpdate=true;
  }
 }
 const trafficGroup=new THREE.Group();scene.add(trafficGroup);
 const incidentGroup=new THREE.Group();scene.add(incidentGroup);
 let incidentKey='',incidentFlame=null;
 function updateIncident(state,t){
  const fire=state.fireEvents?.active;
  const key=fire?fire.x+','+fire.y:'';
  if(key!==incidentKey){
   incidentKey=key;
   if(incidentFlame){incidentGroup.remove(incidentFlame);incidentFlame.traverse(o=>{if(o.isMesh){o.geometry.dispose();o.material.dispose();}});incidentFlame=null;}
   if(fire&&state.grid[fire.y]?.[fire.x]===fire.kind){
    const p=locate(fire.x,fire.y),h=elevation(p.x,p.z);
    incidentFlame=new THREE.Group();incidentFlame.position.set(p.x,h+.85,p.z);
    for(let i=0;i<3;i++){
     const color=[0xff752e,0xffcf4d,0xf04d27][i];
     const mesh=new THREE.Mesh(new THREE.ConeGeometry(.17-i*.03,.55-i*.09,6),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.76,depthWrite:false}));
     mesh.position.set((i-1)*.14,.35+i*.13,0);incidentFlame.add(mesh);
    }
    incidentGroup.add(incidentFlame);
   }
  }
  if(incidentFlame){incidentFlame.rotation.y=t*.0006;incidentFlame.scale.y=1+Math.sin(t*.009)*.1;}
 }

 let trafficActors=[];

 const cityModels=new Map(),modelTasks=new Map(),loader=new GLTFLoader();
 const constructionCranes=[],nightLamps=[],signalIndicators=[];
 let catalog={},assetsAlive=true;
 async function loadCatalog(){
  try{
   const response=await fetch('./assets/city3d/catalog.json',{cache:'no-store'});
   if(!response.ok)return;
   const value=await response.json();
   if(!value?.models||typeof value.models!=='object')return;
   catalog=value.models;
   signature='';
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

 function constructionPhase(state,x,y,now){
  const work=state.residences?.[x+','+y];
  if(!work||!Number.isFinite(work.readyAt)||work.readyAt<=now)return -1;
  const duration=[45,90,150][Math.min(2,Math.max(0,work.level||0))]*1000;
  const start=work.readyAt-duration,progress=Math.max(0,Math.min(1,(now-start)/duration));
  return Math.min(3,Math.floor(progress*4));
 }
 function buildConstruction(x,y,pos,h,phase,level){
  const footprint=1.7,frameHeight=.5+phase*.42;
  box(built,footprint,.09,footprint,pbr(0x8d8d7e,.96),pos.x,h+.085,pos.z,false);
  const siteLoaded=phase<=1&&attachModel('construction',level>=2?1:0,x,y,1.3,pos,h);
  // Foundation, rising walls, scaffolding and finishing crane.
  const slab=pbr(0xb4b6aa,.92),steel=pbr(0xe9bd54,.62,.26),scaffold=pbr(0x788c8c,.75,.22);
  if(phase>=1&&!siteLoaded)box(built,1.24,frameHeight,1.22,slab,pos.x,h+.1+frameHeight/2,pos.z);
  for(const dx of [-.78,.78])for(const dz of [-.78,.78]){
   box(built,.055,1.45,.055,scaffold,pos.x+dx,h+.78,pos.z+dz,false);
  }
  for(const y of [.35,.85,1.4]){
   for(const dz of [-.78,.78])box(built,1.62,.04,.045,scaffold,pos.x,h+y,pos.z+dz,false);
   for(const dx of [-.78,.78])box(built,.045,.04,1.62,scaffold,pos.x+dx,h+y,pos.z,false);
  }
  const tower=box(built,.1,2.5,.1,steel,pos.x+.76,h+1.3,pos.z-.65);
  const arm=new THREE.Group();arm.position.set(tower.position.x,h+2.48,tower.position.z);
  const boom=box(arm,2.5,.08,.09,steel,-.65,0,0,false);
  box(arm,.09,.35,.09,steel,-1.75,-.17,0,false);
  const cable=box(arm,.014,.65,.014,scaffold,-1.75,-.68,0,false);
  arm.userData.phase=phase;built.add(arm);constructionCranes.push(arm);
 }

 void loadCatalog();

 const materialCache=new Map();const pbr=(color,rough=.65,metal=.05)=>{const key=color+'/'+rough+'/'+metal;if(!materialCache.has(key))materialCache.set(key,new THREE.MeshStandardMaterial({color,roughness:rough,metalness:metal}));return materialCache.get(key);};
 const asphalt=pbr(0x323b42,.94),lane=pbr(0xd7c899,.86),locked=pbr(0x455668,.98);
 const lampGlass=new THREE.MeshStandardMaterial({color:0xffd696,emissive:0xffb955,emissiveIntensity:0.0,roughness:.28});
 const roof=pbr(0x4d6570,.73),glass=new THREE.MeshStandardMaterial({color:0x83bcca,metalness:.22,roughness:.18,transparent:true,opacity:.9});
 const utility=pbr(0xf3df9c,.44,.18);
 const box=(parent,w,h,d,material,x,y,z,shadow=true)=>{
  const o=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material);o.position.set(x,y,z);
  if(shadow){o.castShadow=true;o.receiveShadow=true;}parent.add(o);return o;
 };
 const locate=(x,y)=>({x:-HALF+S*(x+.5),z:-HALF+S*(y+.5)});
 const infrastructure=createInfrastructureView(THREE,scene,getState,locate,elevation);
 let weatherOverride='auto',viewLayer='surface';
 function setViewLayer(next){
  if(!infrastructure.setLayer(next))return false;
  viewLayer=next;
  const xray=next==='xray';
  ground.material.transparent=xray;ground.material.opacity=xray?.24:1;ground.material.depthWrite=!xray;ground.material.needsUpdate=true;
  roadSurface.visible=!xray;built.visible=!xray;trafficGroup.visible=!xray;
  for(const type of zoningTypes)zoningMeshes[type].visible=!xray;
  return true;
 }



 function placeBusStop(x,y,pos,h){
  box(built,1.6,.07,1.65,pbr(0xbfc6bb,.95),pos.x,h+.045,pos.z,false);
  if(attachModel('bus_stop',0,x,y,1.45,pos,h))return;
  const metal=pbr(0x456878,.62,.28),roofMat=pbr(0x3a5661,.7),seat=pbr(0x98734f,.8);
  for(const dx of [-.56,.56])for(const dz of [-.42,.42])
   box(built,.047,1.25,.047,metal,pos.x+dx,h+.68,pos.z+dz,false);
  box(built,1.32,.11,1.05,roofMat,pos.x,h+1.33,pos.z);
  box(built,1.03,.09,.27,seat,pos.x,h+.45,pos.z-.25,false);
  box(built,.1,.37,.32,metal,pos.x+.61,h+.34,pos.z+.4,false);
  const sign=new THREE.Mesh(new THREE.BoxGeometry(.23,.31,.04),pbr(0xe8c66b,.8));
  sign.position.set(pos.x+.61,h+1.14,pos.z+.4);built.add(sign);
 }
 function plantTree(x,y,pos,h){
  const n=noise(x*7+13,y*11+5),size=.7+n*.45;
  const trunk=pbr(0x77604c,.92),leaf=pbr(n>.55?0x50815a:0x3e765d,.94);
  const stem=new THREE.Mesh(new THREE.CylinderGeometry(.07,.10,.62*size,6),trunk);
  stem.position.set(pos.x,h+.32*size,pos.z);built.add(stem);
  const crown=new THREE.Mesh(new THREE.IcosahedronGeometry(.48*size,1),leaf);
  crown.position.set(pos.x,h+.8*size,pos.z);crown.castShadow=true;built.add(crown);
 }

 function placeStreetLamp(x,y,h,idx){
  const pos=locate(x,y),lx=pos.x+.76,lz=pos.z-.73;
  const requested=Array.isArray(catalog.streetlight)&&catalog.streetlight.length>0;
  const modelLoaded=requested&&attachModel('streetlight',0,x,y,1.45,{x:lx,z:lz},h);
  const metal=pbr(0x566b73,.48,.6);
  if(!modelLoaded){
   const post=new THREE.Mesh(new THREE.CylinderGeometry(.022,.036,1.55,7),metal);
   post.position.set(lx,h+.8,lz);built.add(post);
   box(built,.26,.05,.08,metal,lx-.11,h+1.55,lz,false);
  }
  const bulb=new THREE.Mesh(new THREE.BoxGeometry(.24,.045,.1),lampGlass);
  bulb.position.set(lx-.21,h+1.51,lz);built.add(bulb);
  nightLamps.push(bulb);
  if(idx%8===0){
   const glow=new THREE.PointLight(0xffc77e,0,2.8,1.9);
   glow.position.set(lx-.21,h+1.46,lz);scene.add(glow);temporaryLights.push(glow);
  }
 }
 const temporaryLights=[];



 function rebuildTraffic(state){
  for(const obj of [...trafficGroup.children]){
   trafficGroup.remove(obj);
   obj.traverse(child=>{if(child.isMesh){child.geometry.dispose();child.material.dispose();}});
  }
  trafficActors=[];
  const routes=planTraffic(state.grid,state.fireEvents?.active||null);
  routes.forEach((route,i)=>{
   const pedestrian=route.kind==='pedestrian';
   const model=new THREE.Group();
   const kind=route.kind;
   const tint=pedestrian?[0xe5c39d,0xa4c2cd,0xbf927e][i%3]:kind==='fire'?0xd95445:kind==='police'?0xe3e7ed:[0xc2c9be,0x9abcd2,0xe8c37b,0xc6a08b][i%4];
   const mat=new THREE.MeshStandardMaterial({color:tint,roughness:.7});
   const body=new THREE.Mesh(new THREE.BoxGeometry(pedestrian?.09:kind==='bus'?.63:.36,pedestrian?.24:kind==='bus'?.31:.2,pedestrian?.12:kind==='bus'?.29:.22),mat);
   body.position.y=pedestrian?.13:.14;model.add(body);
   if(pedestrian){
    const head=new THREE.Mesh(new THREE.SphereGeometry(.055,7,6),new THREE.MeshStandardMaterial({color:0xe5c5a1}));
    head.position.y=.3;model.add(head);
   }else{
    const glass=new THREE.Mesh(new THREE.BoxGeometry(.2,.07,.17),new THREE.MeshStandardMaterial({color:0x567f9a,roughness:.3}));
    glass.position.y=kind==='bus'?.33:.275;model.add(glass);
    const tyre=new THREE.MeshStandardMaterial({color:0x28333a,roughness:.96});
    const wheelRadius=kind==='bus'?.08:.064;
    for(const dx of (kind==='bus'?[-.21,.21]:[-.12,.12]))for(const dz of [-.12,.12]){
     const wheel=new THREE.Mesh(new THREE.CylinderGeometry(wheelRadius,wheelRadius,.045,10),tyre);
     wheel.rotation.x=Math.PI/2;wheel.position.set(dx,.085,dz);model.add(wheel);
    }
    if(kind==='bus'){
     const windows=new THREE.MeshStandardMaterial({color:0x7eaec3,metalness:.15,roughness:.26});
     for(const dx of [-.22,0,.22]){
      const w=new THREE.Mesh(new THREE.BoxGeometry(.14,.11,.012),windows);
      w.position.set(dx,.34,.15);model.add(w);
     }
    }
    if(kind==='fire'||kind==='police'){
     const beacon=new THREE.Mesh(new THREE.BoxGeometry(.14,.035,.07),
      new THREE.MeshBasicMaterial({color:kind==='fire'?0xeed8b0:0xcc4e47}));
     beacon.position.set(0,.34,0);model.add(beacon);
    }
   }
   trafficGroup.add(model);
   trafficActors.push({model,route,pedestrian,runtime:{}});
  });
 }
 function moveTraffic(time,dt){
  const grid=getState().grid,positions=advanceFleet(trafficActors,dt,time,grid);
  for(let i=0;i<trafficActors.length;i++){
   const actor=trafficActors[i],p=positions[i];
   if(!p)continue;
   const world=locate(p.x,p.y),x=world.x,z=world.z;
   actor.model.position.set(x+(actor.pedestrian?.65:0),elevation(x,z)+(actor.pedestrian?.1:.08),z+(actor.pedestrian?.6:0));
   actor.model.rotation.y=Math.atan2(p.dx,p.dy);
  }
 }

 function rebuild(){
  constructionCranes.length=0;nightLamps.length=0;
  for(const signal of signalIndicators)signal.mesh.material.dispose();signalIndicators.length=0;
  for(const light of temporaryLights)scene.remove(light);temporaryLights.length=0;
  for(const child of [...built.children]){built.remove(child);if(!child.userData.catalogModel)child.traverse(o=>{if(o.isMesh&&!cityModels.has(o.userData.modelUrl))o.geometry.dispose();});}
  const state=getState(),regions=state.unlockedRegions||[];
  const allowed=(x,y)=>x<22&&y<22||x>=22&&y>=22&&regions.includes('southeast')||x>=22&&regions.includes('east')&&y<22||y>=22&&x<22&&regions.includes('north');
  const grid=state.grid;
  rebuildZoning(state,allowed);
  paintRoads(grid);
  rebuildTraffic(state);
  infrastructure.redraw();
  const roadXY=[];
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){
   const pos=locate(x,y),h=elevation(pos.x,pos.z),t=grid[y]?.[x];
   if(!allowed(x,y))continue;
   if(t==='road'){roadXY.push({tx:x,ty:y,...pos,h});continue;}
   if(!t||t==='park'){
    if(!t&&!state.zones?.[y]?.[x]&&noise(x*13+4,y*17+9)>.91&&x>1&&y>1&&x<N-2&&y<N-2)plantTree(x,y,pos,h);
    if(t==='park'){if(attachModel('park',0,x,y,1.3,pos,h))continue;box(built,1.7,.06,1.7,pbr(0x71aa72,.93),pos.x,h+.04,pos.z,false);
      for(const [dx,dz] of [[-.5,-.5],[.5,.5]]){
       box(built,.12,.42,.12,pbr(0x684d38),pos.x+dx,h+.23,pos.z+dz);
       const tree=new THREE.Mesh(new THREE.IcosahedronGeometry(.45,0),pbr(0x287d57,.96));tree.position.set(pos.x+dx,h+.68,pos.z+dz);tree.castShadow=true;built.add(tree);
      }
    }continue;}
   const residence=t==='house'?(state.residences?.[x+','+y]?.level||0):0;const tower=t==='tower',level=tower?5:t==='house'?2+residence:1,height=tower?4.6:t==='house'?1.35+residence*.78:t==='shop'?1.15:t==='factory'?1.2:1.6;
   const work=state.publicWorks?.[x+','+y]||state.buildingWorks?.[x+','+y];
   if(work?.readyAt>Date.now()){
    const duration=work.durationMs||60000,fraction=1-(work.readyAt-Date.now())/duration;
    buildConstruction(x,y,pos,h,Math.min(3,Math.floor(Math.max(0,fraction)*4)),0);
    continue;
   }
   if(t==='house'){
    const phase=constructionPhase(state,x,y,Date.now());
    if(phase>=0){buildConstruction(x,y,pos,h,phase,residence);continue;}
   }
   if(t==='bus_stop'){placeBusStop(x,y,pos,h);continue;}
   if(t==='bus_terminal'){
    box(built,1.82,.08,1.82,pbr(0xc5c5b8,.93),pos.x,h+.05,pos.z,false);
    if(attachModel('bus_terminal',0,x,y,2.25,pos,h))continue;
    const terminalWall=pbr(0xb5c6c5,.74),terminalRoof=pbr(0x3c5f73,.72);
    box(built,1.48,.75,.95,terminalWall,pos.x,h+.46,pos.z-.27);
    box(built,1.73,.12,1.16,terminalRoof,pos.x,h+.94,pos.z-.27);
    box(built,1.52,.08,.44,pbr(0xd6d7c6,.91),pos.x,h+.09,pos.z+.61,false);
    for(const dx of [-.48,0,.48])
     box(built,.3,.3,.045,glass,pos.x+dx,h+.53,pos.z+.21,false);
    box(built,.43,.085,.08,pbr(0xd2aa55,.73),pos.x,h+1.07,pos.z+.25,false);
    continue;
   }
   // Piso regular e transição do gramado para o edifício.
   box(built,1.78,.075,1.74,pbr(0xb6beb2,.93),pos.x,h+.04,pos.z,false);
   if(attachModel(t,residence,x,y,height,pos,h))continue;
   const baseY=h+height/2+.07,color=colors[t]||0xbfc5bf;
   box(built,1.4,height,1.35,pbr(color,.62,tower?.19:.04),pos.x,baseY,pos.z);
   if(t==='house'&&residence<2){
    const material=pbr(residence===0?0xaf694e:0x6d7a78,.78);
    const geometry=new THREE.ConeGeometry(1.08,.76,4);geometry.rotateY(Math.PI/4);
    const top=new THREE.Mesh(geometry,material);top.position.set(pos.x,h+height+.48,pos.z);top.castShadow=true;built.add(top);
    box(built,.26,.55,.11,pbr(0x634e40,.8),pos.x,h+.36,pos.z+.71,false);
   }else box(built,1.48,.12,1.43,roof,pos.x,h+height+.13,pos.z);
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
  // Pontos editoriais compartilham a mesma referência de terreno e coordenadas.
  const pinColors={mission:0xe4ae4f,goal:0x9c83e8,spawn:0x62b8e7,alert:0xe77d6b,poi:0x51c7a3};
  for(const point of state.editor?.points||[]){
   if(!Number.isInteger(point.x)||!Number.isInteger(point.y)||point.x<0||point.y<0||point.x>=N||point.y>=N)continue;
   const pos=locate(point.x,point.y),h=elevation(pos.x,pos.z),color=pinColors[point.kind]||0x51c7a3;
   const marker=new THREE.Group();marker.position.set(pos.x,h+.1,pos.z);
   const post=new THREE.Mesh(new THREE.CylinderGeometry(.035,.055,.75,7),pbr(0x445c68,.62));
   post.position.y=.42;marker.add(post);
   const sphere=new THREE.Mesh(new THREE.SphereGeometry(.24,10,8),new THREE.MeshStandardMaterial({color,roughness:.36,emissive:color,emissiveIntensity:.13}));
   sphere.position.y=.91;sphere.castShadow=true;marker.add(sphere);
   built.add(marker);
  }
  // Semáforos compartilhados com a lógica de circulação; criados apenas em cruzamentos.
  const poleMetal=pbr(0x4b5c64,.6,.25);
  for(const road of roadXY)if(hasSignal(grid,road.tx,road.ty)){
   // Semáforos fora da faixa de rolamento e proporcionais aos edifícios.
   const lx=road.x+.83,lz=road.z+.79,h=road.h;
   const pole=new THREE.Mesh(new THREE.CylinderGeometry(.018,.024,.94,7),poleMetal);
   pole.position.set(lx,h+.49,lz);built.add(pole);
   box(built,.135,.23,.12,poleMetal,lx,h+.99,lz,false);
   for(const axis of ['x','y']){
    const mesh=new THREE.Mesh(new THREE.SphereGeometry(.036,7,7),new THREE.MeshBasicMaterial({color:0x48d18a}));
    mesh.position.set(lx+(axis==='x'?.072:0),h+1.02,lz+(axis==='y'?.067:0));
    built.add(mesh);signalIndicators.push({mesh,x:road.tx,y:road.ty,axis});
   }
  }
  // Pavimento e faixas são desenhados em paintRoads, com uma única malha.
  for(let i=0;i<roadXY.length;i+=5){
   const road=roadXY[i];placeStreetLamp(road.tx,road.ty,road.h,i);
  }
 }
 let signature='',frame=0,active=true,drag=null,lastTouch=0,lastWeather=-1,lastTrafficRender=0;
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
 surface.addEventListener('pointerdown',e=>{
  surface.setPointerCapture(e.pointerId);
  drag={x:e.clientX,y:e.clientY,button:e.button,moved:false,painted:false,lastTile:''};
  if(isPainting?.()){
   const tile=tileAt(e.clientX,e.clientY);
   if(tile){onTile(tile.x,tile.y);drag.lastTile=tile.x+','+tile.y;drag.painted=true;}
  }
 });
 surface.addEventListener('pointermove',e=>{
  if(!drag)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(Math.abs(dx)+Math.abs(dy)>2)drag.moved=true;
  if(isPainting?.()){
   const tile=tileAt(e.clientX,e.clientY),key=tile?tile.x+','+tile.y:'';
   if(tile&&key!==drag.lastTile){onTile(tile.x,tile.y);drag.lastTile=key;drag.painted=true;}
   return;
  }
  if(drag.button===2||e.shiftKey){orbit.yaw-=dx*.006;orbit.pitch=Math.max(.23,Math.min(1.28,orbit.pitch+dy*.005));positionCamera();drag.x=e.clientX;drag.y=e.clientY;return;}
  const f=orbit.dist*.62/camera.zoom/Math.max(surface.clientWidth,350);
  const right=new THREE.Vector3().subVectors(camera.position,target);right.y=0;right.normalize();
  const lateral=new THREE.Vector3(right.z,0,-right.x);
  const shift=lateral.multiplyScalar(-dx*f).add(right.multiplyScalar(-dy*f));
  target.add(shift);target.x=Math.max(-48,Math.min(48,target.x));target.z=Math.max(-48,Math.min(48,target.z));positionCamera();drag.x=e.clientX;drag.y=e.clientY;
 });
 surface.addEventListener('pointerup',e=>{if(drag&&!drag.moved&&!drag.painted){const tile=tileAt(e.clientX,e.clientY);if(tile)onTile(tile.x,tile.y);}drag=null;});
 surface.addEventListener('pointercancel',()=>{drag=null;});
 surface.addEventListener('contextmenu',e=>e.preventDefault());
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
   camera.aspect=aspect;camera.updateProjectionMatrix();
  }
  if(frame%18===0){const state=getState(),now=Date.now();
   const phases=Object.keys(state.residences||{}).map(key=>{const r=state.residences[key],p=key.split(',').map(Number);return r.readyAt>now?key+':'+constructionPhase(state,p[0],p[1],now):'';}).filter(Boolean).join(',');
   const publicPhases=Object.entries(state.publicWorks||{}).filter(([key,r])=>r.readyAt>now).map(([key,r])=>key+':'+Math.min(3,Math.floor(Math.max(0,1-(r.readyAt-now)/60000)*4))).join(',');
   const buildingPhases=Object.entries(state.buildingWorks||{}).filter(([key,r])=>r.readyAt>now).map(([key,r])=>key+':'+Math.min(3,Math.floor(Math.max(0,1-(r.readyAt-now)/(r.durationMs||45000))*4))).join(',');
   const next=JSON.stringify(state.grid)+'|'+JSON.stringify(state.editor?.points||[])+'|'+JSON.stringify(state.zones||[])+'|'+JSON.stringify(state.residences||{})+'|'+phases+'|'+publicPhases+'|'+buildingPhases+'|'+(state.unlockedRegions||[]).join(',')+'|'+(state.fireEvents?.active?state.fireEvents.active.x+','+state.fireEvents.active.y:'');
   if(next!==signature){signature=next;rebuild();}
  }
  const stage=weatherOverride==='auto'?Math.floor(Date.now()/90000)%4:({day:0,sunset:1,night:2,rain:3}[weatherOverride]??0);
  if(stage!==lastWeather){
   lastWeather=stage;const night=stage===2,sunset=stage===1,wet=stage===3;
   hemi.intensity=night?.38:wet?1.05:1.8;
   sun.intensity=night?.25:wet?.7:sunset?1.5:3;
   sun.color.set(night?0x98b5f5:sunset?0xffa25e:0xfff3d5);
   scene.background.set(night?0x0c1d38:wet?0x6e8799:sunset?0xe9a170:0xa5c7d1);
   scene.fog.color.copy(scene.background);rain.visible=wet;
   lampGlass.emissiveIntensity=night?1.7:sunset?.4:0;
   temporaryLights.forEach(light=>light.intensity=night?1.1:0);
  }
  if(rain.visible){const arr=rainGeo.attributes.position;for(let i=0;i<arr.count;i++){
    let y=arr.getY(i)-.24;if(y<.2)y=15;arr.setY(i,y);}arr.needsUpdate=true;}
  for(let i=0;i<constructionCranes.length;i++)constructionCranes[i].rotation.y=Math.sin(t*.00048+i)*.27;
  const trafficTime=t/1000,trafficDelta=lastTrafficRender?Math.min(.1,(t-lastTrafficRender)/1000):0;lastTrafficRender=t;
  moveTraffic(trafficTime,trafficDelta);
  for(const signal of signalIndicators)signal.mesh.material.color.setHex(signalGreen(getState().grid,signal.x,signal.y,signal.axis,trafficTime)?0x48d18a:0xeb5d57);
  updateIncident(getState(),t);
  scenery.update(t);
  renderer.render(scene,camera);
 }
 rebuild();requestAnimationFrame(animate);
 return {zoom(factor){camera.zoom=Math.max(.55,Math.min(3,camera.zoom*factor));camera.updateProjectionMatrix();},
 setLayer:setViewLayer,
 getLayer(){return viewLayer;},
 setWeather(next){if(!['auto','day','sunset','night','rain'].includes(next))return false;weatherOverride=next;lastWeather=-1;return true;},
 stats(){return {drawCalls:renderer.info.render.calls,triangles:renderer.info.render.triangles,textureCount:renderer.info.memory.textures};},
 destroy(){active=false;assetsAlive=false;surface.remove();infrastructure.dispose();scenery.dispose();scene.remove(sea);seaGeometry.dispose();seaMaterial.dispose();for(const type of zoningTypes){zoningMeshes[type].material.dispose();scene.remove(zoningMeshes[type]);}zoningGeometry.dispose();roadTexture.dispose();roadSurface.material.dispose();roadGeometry.dispose();for(const signal of signalIndicators)signal.mesh.material.dispose();
 trafficGroup.traverse(o=>{if(o.isMesh){o.geometry.dispose();o.material.dispose();}});trafficGroup.clear();if(incidentFlame)incidentFlame.traverse(o=>{if(o.isMesh){o.geometry.dispose();o.material.dispose();}});incidentGroup.clear();built.traverse(o=>{if(o.isMesh&&!o.parent?.userData.catalogModel)o.geometry.dispose();});for(const m of materialCache.values())m.dispose();for(const m of [roof,glass,utility,asphalt,lane,locked,lampGlass])m.dispose();for(const key of ['map','roughnessMap','normalMap'])ground.material[key]?.dispose();ground.material.dispose();ground.geometry.dispose();rainGeo.dispose();rain.material.dispose();renderer.dispose();}}
}
