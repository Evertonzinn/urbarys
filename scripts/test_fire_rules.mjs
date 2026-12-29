import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const slice=(start,end)=>{
 const a=html.indexOf(start),b=html.indexOf(end,a);
 assert.ok(a>=0&&b>a,'Missing code: '+start);
 return html.slice(a,b);
};
const grid=Array.from({length:32},()=>Array(32).fill(null));
for(let x=1;x<15;x++)grid[5][x]='road';
for(let x=1;x<=6;x++)grid[4][x]='house';
grid[4][10]='fire';
const state={
 grid,day:20,money:8000,publicWorks:{},
 civic:{approval:70},
 fireEvents:{lastDay:1,rescued:0,lost:0,active:null}
};
let level=2,population=150;
const ctx={state,N:32,CIVIC_SERVICES:{fire:{radius:9}},stats:()=>({cityLevel:{level},population}),
 hasRoad:(x,y)=>[[0,-1],[0,1],[-1,0],[1,0]].some(([dx,dy])=>grid[y+dy]?.[x+dx]==='road'),
 notify:()=>{},Date};
vm.createContext(ctx);
const logic=(
 slice('const FIRE_RULES=Object.freeze(','function migrateFires(){')+
 slice('function runFireEvents(){','function dispatchFire(){')
).replace(/const FIRE_RULES=/,'globalThis.FIRE_RULES=');
vm.runInContext(logic,ctx);
assert.equal(ctx.fireReadiness().eligible,false,'No fires at level 2');
ctx.runFireEvents();
assert.equal(state.fireEvents.active,null);
level=3;
state.fireEvents.lastDay=1;
assert.equal(ctx.fireReadiness().eligible,true,'Level 3 with station and population should qualify');
ctx.runFireEvents();
assert.ok(state.fireEvents.active,'Expected fire with operational brigade');
assert.equal(state.fireEvents.active.deadline,23);
state.fireEvents.active=null;
state.fireEvents.lastDay=1;
state.publicWorks['10,4']={readyAt:Date.now()+60_000};
assert.equal(ctx.fireReadiness().eligible,false,'Building brigade not operational');
ctx.runFireEvents();
assert.equal(state.fireEvents.active,null);
delete state.publicWorks['10,4'];
population=90;
assert.equal(ctx.fireReadiness().eligible,false,'Population requirement');
population=150;
grid[4][10]=null;
assert.equal(ctx.fireReadiness().eligible,false,'No brigade');
console.log('URBARYS fire progression: level, population, operational brigade, construction and spawn OK');
