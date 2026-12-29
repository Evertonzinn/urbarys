import assert from 'node:assert/strict';
import {planTraffic,advanceTraffic,advanceFleet,transitReport,trafficReport,hasSignal,signalGreen} from '../traffic-routing.js';

const grid=Array.from({length:7},()=>Array(7).fill(null));
for(let x=1;x<=5;x++)grid[3][x]='road';
for(let y=1;y<=5;y++)grid[y][3]='road';
grid[2][1]='house';
grid[2][5]='shop';

assert.equal(hasSignal(grid,3,3),true);
assert.equal(hasSignal(grid,2,3),false);
assert.equal(trafficReport(grid).intersections,1);
assert.notEqual(signalGreen(grid,3,3,'x',0),signalGreen(grid,3,3,'y',0));

const plan=planTraffic(grid);
assert.ok(plan.some(actor=>actor.kind==='car'));
for(const actor of plan)for(const point of actor.path)
 assert.equal(grid[point.y][point.x],'road');

const car={kind:'car',path:[{x:2,y:3},{x:3,y:3},{x:4,y:3}],speed:.6,offset:0};
const runtime={};
let stopped=false,resumed=false;
for(let frame=0;frame<420;frame++){
 const position=advanceTraffic(car,runtime,.05,frame*.05,grid);
 assert.ok(Number.isFinite(position.x)&&Number.isFinite(position.y));
 if(position.stopped)stopped=true;
 if(stopped&&position.x>3.05)resumed=true;
}
assert.equal(stopped,true,'Car must stop for a red signal');
assert.equal(resumed,true,'Car must resume after the signal opens');

// Multiple vehicles and buses must keep a headway rather than occupying the same position.
const queueGrid=Array.from({length:7},()=>Array(7).fill(null));
for(let x=1;x<=5;x++)queueGrid[3][x]='road';
queueGrid[2][1]='house';
queueGrid[2][2]='house';
queueGrid[2][5]='shop';
queueGrid[4][1]='bus_stop';
queueGrid[4][5]='bus_stop';
const fleet=planTraffic(queueGrid).map(route=>({route,runtime:{}}));
assert.ok(fleet.some(a=>a.route.kind==='bus'),'Built bus stops must create transit routes');
assert.ok(transitReport(queueGrid).passengers>0,'Bus stops must serve passengers near homes and destinations');
const withoutStops=queueGrid.map(row=>row.map(tile=>tile==='bus_stop'?null:tile));
assert.equal(transitReport(withoutStops).passengers,0,'No passengers without bus stops');
let queued=0;
for(let frame=0;frame<800;frame++){
 const positions=advanceFleet(fleet,.05,frame*.05,queueGrid);
 for(const p of positions)if(p){
  assert.ok(Number.isFinite(p.x)&&Number.isFinite(p.y));
  if(p.queued)queued++;
 }
}
assert.ok(queued>0,'Cars must form queues on a busy shared route');

grid[3][4]=null;
assert.equal(planTraffic(grid).some(actor=>actor.kind==='car'),false,'Disconnected roads must not carry traffic');
console.log('URBARYS traffic: signals, red/green, connectivity and congestion OK');
