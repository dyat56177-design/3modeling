import type {Item,V} from './scene';
export const LENGTH=48,FPS=30;
export type Pose={p:V,r:V,s:V};
const pose=({p,r,s}:Pose):Pose=>({p,r,s});
export function sample(i:Item,f:number,smooth:boolean):Pose{
 const k=i.keys;
 if(!k?.length)return pose(i);
 const n=k.findIndex(x=>x.f>=f);
 if(n===0)return pose(k[0]);
 if(n<0)return pose(k[k.length-1]);
 const a=k[n-1],b=k[n];let t=(f-a.f)/(b.f-a.f);
 if(smooth)t=t*t*(3-2*t);
 const mix=(x:V,y:V)=>x.map((v,j)=>v+(y[j]-v)*t) as V;
 return{p:mix(a.p,b.p),r:mix(a.r,b.r),s:mix(a.s,b.s)};
}
export function setKey(i:Item,f:number,smooth:boolean,c:Partial<Pose>={}):Item{
 const key={...sample(i,f,smooth),...c,f};
 return{...i,keys:[...(i.keys??[]).filter(k=>k.f!==f),key].sort((a,b)=>a.f-b.f)};
}
// objek yang sudah punya keyframe merekam perubahan di frame aktif
export const transform=(i:Item,f:number,smooth:boolean,c:Partial<Pose>):Item=>i.keys?.length?setKey(i,f,smooth,c):{...i,...c};
const SWING:Record<string,number>={'Left Arm':1,'Right Arm':-1,'Left Leg':-1,'Right Leg':1};
export function walk(i:Item):Item{
 const dir=SWING[i.name];if(!dir)return i;
 const h=i.s[1]; // setengah tinggi: ayunan berporos di ujung atas
 return{...i,keys:Array.from({length:9},(_,n)=>{
  const a=Math.sin(n*Math.PI/4)*dir*35,t=a*Math.PI/180;
  return{f:n*6,p:[i.p[0],i.p[1]+h-h*Math.cos(t),i.p[2]-h*Math.sin(t)] as V,r:[a,0,0] as V,s:i.s};
 })};
}
