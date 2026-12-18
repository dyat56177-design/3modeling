export type V=[number,number,number];
export type Kind='cube'|'sphere'|'cylinder'|'cone'|'plane'|'torus'|'wedge';
export const KINDS:Kind[]=['cube','sphere','cylinder','cone','plane','torus','wedge'];
import type {Poly,Mods} from './mesh';
export interface Item{mesh?:Poly;mods?:Mods;id:string;name:string;kind:Kind;group?:string;p:V;r:V;s:V;color:string;rough:number;metal:number;opacity:number;keys?:{f:number;p:V;r:V;s:V}[]}
export const make=(kind:Kind,o:Partial<Item>={}):Item=>({id:crypto.randomUUID(),name:kind,kind,p:[0,1,0],r:[0,0,0],s:[1,1,1],color:'#a3a9b8',rough:.6,metal:0,opacity:1,...o});
export function r6():Item[]{
 const g=crypto.randomUUID();
 const part=(name:string,p:V,s:V,color:string)=>make('cube',{name,p,s:[s[0]/2,s[1]/2,s[2]/2],color,group:g});
 return [part('Head',[0,4.6,0],[1.2,1.2,1.2],'#f5cd30'),part('Torso',[0,3,0],[2,2,1],'#0d69ac'),
  part('Left Arm',[-1.5,3,0],[1,2,1],'#f5cd30'),part('Right Arm',[1.5,3,0],[1,2,1],'#f5cd30'),
  part('Left Leg',[-.5,1,0],[1,2,1],'#4b974b'),part('Right Leg',[.5,1,0],[1,2,1],'#4b974b')];
}
