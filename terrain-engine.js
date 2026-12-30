// URBARYS World: seed fixa e relevo visual independente dos lotes salvos.
// Todas as funções são puras e executam sem Three.js.
export const WORLD_SIZE=192;
export const CITY_HALF=32;
export const WORLD_SEED=73129;
const clamp01=n=>Math.max(0,Math.min(1,n));
export const smoothstep=(a,b,x)=>{const t=clamp01((x-a)/(b-a));return t*t*(3-2*t);};
const mix=(a,b,t)=>a+(b-a)*t;
export function hash2(x,z,seed=WORLD_SEED){
 let h=Math.imul(x|0,374761393)+Math.imul(z|0,668265263)+Math.imul(seed|0,1442695041);
 h=Math.imul(h^(h>>>13),1274126177);
 return ((h^(h>>>16))>>>0)/4294967295;
}
export function valueNoise(x,z){
 const ix=Math.floor(x),iz=Math.floor(z),fx=x-ix,fz=z-iz;
 const u=fx*fx*(3-2*fx),v=fz*fz*(3-2*fz);
 return mix(mix(hash2(ix,iz),hash2(ix+1,iz),u),mix(hash2(ix,iz+1),hash2(ix+1,iz+1),u),v)*2-1;
}
export function fractalNoise(x,z){
 let f=.032,a=1,total=0,norm=0;
 for(let i=0;i<5;i++){total+=a*valueNoise(x*f,z*f);norm+=a;a*=.51;f*=2.06;}
 return total/norm;
}
export function riverCenter(z){
 return 62+7*Math.sin(z*.038)+3.3*Math.sin(z*.092+.5);
}
export function legacyElevation(x,z){
 return Math.sin(x*.13)*.22+Math.cos(z*.16)*.16+Math.sin((x+z)*.27)*.09;
}
export function terrainElevation(x,z){
 const original=legacyElevation(x,z),margin=Math.max(Math.abs(x),Math.abs(z));
 const blend=smoothstep(33,53,margin);
 if(blend===0)return original;
 const continental=3.3+fractalNoise(x+30,z-40)*7.6;
 const mountain=Math.pow(Math.abs(fractalNoise(x*1.2-93,z*1.15+13)),1.55)*5;
 let natural=Math.max(-.5,continental+mountain);
 const d=Math.abs(x-riverCenter(z));
 const river=smoothstep(1.7,13.5,d);
 natural=mix(-1.4,natural,river);
 const height=mix(original,natural,blend);
 // Litoral arredondado longe da cidade: não termina em uma plataforma quadrada.
 const coast=smoothstep(76,92,Math.hypot(x,z));
 return mix(height,-2.35,coast);
}
export function terrainTint(x,z){
 const h=terrainElevation(x,z),d=Math.abs(x-riverCenter(z));
 const slope=Math.hypot(terrainElevation(x+1.2,z)-h,terrainElevation(x,z+1.2)-h);
 const patch=fractalNoise(x*2,z*2);
 if(d<6&&Math.max(Math.abs(x),Math.abs(z))>44)return [0.73,0.68,0.54];
 if(slope>.85||h>8.1)return [0.79,0.83,0.79];
 if(h>4.4)return [0.72+patch*.07,0.77,0.68];
 return [0.86+patch*.07,0.93,0.82+patch*.07];
}
export function isOutsideCity(x,z,padding=6){
 return Math.max(Math.abs(x),Math.abs(z))>=CITY_HALF+padding;
}
export function coastlineRadius(angle){
 return 89.6+1.55*Math.sin(angle*5.3)+.85*Math.sin(angle*11.1+1.3);
}
export function scenicRiverPoint(z){
 return {x:riverCenter(z),y:-.95,z};
}
