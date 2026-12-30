// Editor opcional de cenários. Não interfere nas missões oficiais do jogo.
const TYPES=new Set(['population','money','roads','buildings','points']);
const PINS=new Set(['mission','spawn','goal','alert','poi']);
const str=(v,max)=>typeof v==='string'?v.trim().slice(0,max):'';
export function normalizeEditor(input){
 const src=input&&typeof input==='object'&&!Array.isArray(input)?input:{};
 const points=Array.isArray(src.points)?src.points.slice(-60).filter(p=>p&&Number.isInteger(p.x)&&Number.isInteger(p.y)&&p.x>=0&&p.x<32&&p.y>=0&&p.y<32&&PINS.has(p.kind)&&str(p.name,64)).map(p=>({id:str(p.id,48)||'point-'+p.x+'-'+p.y,name:str(p.name,64),kind:p.kind,x:p.x,y:p.y,visited:p.visited===true})):[];
 const missions=Array.isArray(src.missions)?src.missions.slice(-40).filter(m=>m&&TYPES.has(m.type)&&str(m.name,70)&&Number.isSafeInteger(m.target)&&m.target>=1&&m.target<=1000000).map(m=>({id:str(m.id,48)||'mission-'+m.type,name:str(m.name,70),type:m.type,target:m.target})):[];
 const feedback=Array.isArray(src.feedback)?src.feedback.slice(-30).filter(f=>f&&Number.isInteger(f.rating)&&f.rating>=1&&f.rating<=5).map(f=>({rating:f.rating,comment:str(f.comment,500),createdAt:str(f.createdAt,40)})):[];
 return {missions,points,feedback};
}
export function editorMissionProgress(mission,state,metric){
 switch(mission.type){
  case 'population':return metric.population||0;
  case 'money':return state.money||0;
  case 'roads':return state.grid.reduce((n,row)=>n+row.filter(t=>t==='road').length,0);
  case 'buildings':return state.grid.reduce((n,row)=>n+row.filter(t=>t&&t!=='road').length,0);
  case 'points':return state.editor.points.filter(p=>p.visited).length;
  default:return 0;
 }
}
export const EDITOR_TYPES=Object.freeze({population:'População',money:'Caixa municipal',roads:'Ruas construídas',buildings:'Edifícios',points:'Pontos visitados'});
export const EDITOR_POINT_TYPES=Object.freeze({mission:'Missão',spawn:'Início',goal:'Objetivo',alert:'Alerta',poi:'Interesse'});
