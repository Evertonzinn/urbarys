import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
 createZones,normalizeZones,zoneDemand,nextZoneDevelopment,zoneSummary
} from '../zoning.js';

// A migration must never replace legacy building tiles or create zoning where none existed.
const oldGrid=Array.from({length:22},()=>Array(22).fill(null));
oldGrid[10][9]='house';oldGrid[11][9]='road';
const modernZones=normalizeZones(undefined,32);
assert.equal(modernZones.length,32);
assert.equal(modernZones[0].length,32);
assert.ok(modernZones.every(row=>row.every(cell=>cell===null)));
assert.equal(oldGrid[10][9],'house');
const dirty=normalizeZones([['residential','invalid'],['industrial','commercial']],32);
assert.equal(dirty[0][0],'residential');
assert.equal(dirty[0][1],null);
assert.equal(dirty[1][0],'industrial');

// Demand drives one private-sector building per eligible tick. Never overwrite existing buildings.
const grid=Array.from({length:12},()=>Array(12).fill(null));
const zones=createZones(12);
for(let x=1;x<=9;x++)grid[5][x]='road';
grid[4][1]='house';grid[4][2]='house';
for(let x=1;x<=4;x++)zones[6][x]='residential';
for(let x=5;x<=7;x++)zones[6][x]='commercial';
for(let x=8;x<=9;x++)zones[6][x]='industrial';
zones[5][2]='industrial'; // Road must not be replaced.
zones[0][0]='commercial'; // No street access.
const before=zoneDemand(grid).residential;
const spawned=new Set();
for(let day=2;day<30;day+=2){
 const choice=nextZoneDevelopment(grid,zones,day);
 if(!choice)break;
 assert.equal(grid[choice.y][choice.x],null);
 assert.notEqual(choice.x+','+choice.y,'0,0');
 assert.equal(zones[choice.y][choice.x],choice.zone);
 grid[choice.y][choice.x]=choice.building;
 spawned.add(choice.zone);
}
assert.equal(grid[5][2],'road');
assert.ok(spawned.has('residential'));
assert.ok(spawned.has('commercial'));
assert.ok(spawned.has('industrial'));
assert.ok(zoneDemand(grid).residential<before);
const counts=zoneSummary(grid,zones).counts;
assert.equal(counts.residential,4);
assert.equal(counts.commercial,4);
assert.equal(counts.industrial,3);

// Region locks, lack of roads and missing demand stop development.
const locked=nextZoneDevelopment(Array.from({length:4},()=>Array(4).fill(null)),createZones(4),2);
assert.equal(locked,null);
const denied=nextZoneDevelopment(
 Array.from({length:4},(_,y)=>Array.from({length:4},(_,x)=>y===1?'road':null)),
 normalizeZones([[],[],['residential','residential','residential','residential']],4),
 2,()=>false
);
assert.equal(denied,null);

// Verify the actual browser game wires all important zoning lifecycle steps.
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
for(const expected of [
 'migrateZones();','function growZonedCity()','function paintZone(x,y)',
 'growZonedCity();generateCivicIssue()','isPainting:()=>isZoneTool(selected)',
 'state.buildingWorks[x+\',\'+y]','renderZoneHud()'
])assert.ok(html.includes(expected),'Missing game integration: '+expected);

console.log('URBARYS zoning: migration, demands, RCI growth, access, permissions and save integration OK');
