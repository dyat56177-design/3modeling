import * as THREE from 'three';
import type {Item,Kind,V} from './scene';
export type Poly={v:V[],f:number[][]};
export type Mods={mirror?:boolean;array?:number;subdiv?:number};
export type Op='extrude'|'inset'|'delete'|'subdivide'|'merge'|'solidify'|'bridge';
export const faceMap=new WeakMap<THREE.BufferGeometry,number[]>();
export function primitive(k:Kind):THREE.BufferGeometry{
 switch(k){
  case 'sphere':return new THREE.SphereGeometry(1,32,20);
  case 'cylinder':return new THREE.CylinderGeometry(1,1,2,32);
  case 'cone':return new THREE.ConeGeometry(1,2,32);
  case 'plane':return new THREE.PlaneGeometry(2,2).rotateX(-Math.PI/2);
  case 'torus':return new THREE.TorusGeometry(.75,.25,16,40);
  case 'wedge':{
   const s=new THREE.Shape([new THREE.Vector2(-1,-1),new THREE.Vector2(1,-1),new THREE.Vector2(-1,1)]);
   return new THREE.ExtrudeGeometry(s,{depth:2,bevelEnabled:false}).translate(0,0,-1).rotateY(Math.PI/2);
  }
  default:return new THREE.BoxGeometry(2,2,2);
 }
}
const add=(a:V,b:V,k=1)=>a.map((x,n)=>x+b[n]*k) as V;
const mean=(p:V[])=>p.reduce((a,b)=>add(a,b),[0,0,0] as V).map(x=>x/p.length) as V;
const normal=(p:V[])=>{const n=new THREE.Vector3();p.forEach((a,i)=>{const b=p[(i+1)%p.length];n.x+=(a[1]-b[1])*(a[2]+b[2]);n.y+=(a[2]-b[2])*(a[0]+b[0]);n.z+=(a[0]-b[0])*(a[1]+b[1]);});return n.normalize();};
export function fromGeometry(g:THREE.BufferGeometry):Poly{
 const pos=g.attributes.position,v:V[]=[],ids=new Map<string,number>(),tris:number[][]=[],f:number[][]=[];
 const id=(i:number)=>{const p:V=[pos.getX(i),pos.getY(i),pos.getZ(i)],k=p.map(x=>Math.round(x*1e4)).join();let t=ids.get(k);if(t===undefined){t=v.push(p)-1;ids.set(k,t);}return t;};
 const count=g.index?g.index.count:pos.count;
 for(let i=0;i<count;i+=3){const t=[0,1,2].map(j=>id(g.index?g.index.getX(i+j):i+j));if(new Set(t).size===3)tris.push(t);}
 const nm=(t:number[])=>normal(t.map(i=>v[i]));
 for(let i=0;i<tris.length;i++){
  const a=tris[i],b=tris[i+1],e=b?a.findIndex((x,j)=>b.includes(x)&&b.includes(a[(j+1)%3])):-1;
  if(e>=0&&nm(a).dot(nm(b))>.99){const q=[...a];q.splice(e+1,0,b.find(x=>!a.includes(x))!);f.push(q);i++;}else f.push(a);
 }
 g.dispose();return{v,f};
}
function faceOp(m:Poly,i:number,op:Op,amount:number):Poly{
 const face=m.f[i];if(!face)throw new Error('Pilih face dulu.');
 if(op==='delete')return{v:m.v,f:m.f.filter((_,j)=>j!==i)};
 const p=face.map(x=>m.v[x]),c=mean(p),n=normal(p).toArray() as V;
 const v=[...m.v,...p.map(q=>op==='extrude'?add(q,n,amount):add(q,add(c,q,-1),amount))];
 const top=face.map((_,j)=>m.v.length+j);
 const sides=face.map((a,j)=>{const k=(j+1)%face.length;return[a,face[k],top[k],top[j]];});
 return{v,f:[...m.f.map((x,j)=>j===i?top:x),...sides]};
}
function subdivide(m:Poly):Poly{
 if(m.f.length>5000)throw new Error('Mesh terlalu padat untuk disubdivisi.');
 const v=[...m.v],mid=new Map<string,number>(),f:number[][]=[];
 for(const face of m.f){
  const c=v.push(mean(face.map(i=>m.v[i])))-1;
  const e=face.map((a,j)=>{const b=face[(j+1)%face.length],k=a<b?a+','+b:b+','+a;let t=mid.get(k);if(t===undefined){t=v.push(mean([m.v[a],m.v[b]]))-1;mid.set(k,t);}return t;});
  face.forEach((a,j)=>f.push([a,e[j],c,e[(j+face.length-1)%face.length]]));
 }
 return{v,f};
}
const dist=(a:V,b:V)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
function merge(m:Poly,d:number):Poly{
 if(m.v.length>5000)throw new Error('Mesh terlalu padat.');
 const v:V[]=[],map=m.v.map(p=>{const n=v.findIndex(x=>dist(x,p)<=d);return n<0?v.push(p)-1:n;});
 return{v,f:m.f.map(f=>f.map(i=>map[i]).filter((x,j,a)=>x!==a[(j+1)%a.length])).filter(f=>new Set(f).size>2)};
}
function solidify(m:Poly,t:number):Poly{
 const ns=m.v.map(()=>new THREE.Vector3());
 for(const f of m.f){const n=normal(f.map(i=>m.v[i]));f.forEach(i=>ns[i].add(n));}
 const o=m.v.length,v=[...m.v,...m.v.map((p,i)=>add(p,ns[i].normalize().toArray() as V,-t))];
 const edges=new Set(m.f.flatMap(f=>f.map((a,j)=>a+'>'+f[(j+1)%f.length])));
 const sides=m.f.flatMap(f=>f.flatMap((a,j)=>{const b=f[(j+1)%f.length];return edges.has(b+'>'+a)?[]:[[b,a,a+o,b+o]];}));
 return{v,f:[...m.f,...m.f.map(f=>f.map(i=>i+o).reverse()),...sides]};
}
function bridge(m:Poly,a:number,b:number):Poly{
 const A=m.f[a],B=m.f[b];
 if(!A||!B||a===b||A.length!==B.length)throw new Error('Bridge: ketuk dua face berbeda dengan jumlah sudut sama.');
 const r=[...B].reverse(),n=A.length,cost=(s:number)=>A.reduce((t,x,j)=>t+dist(m.v[x],m.v[r[(j+s)%n]]),0);
 let best=0;for(let s=1;s<n;s++)if(cost(s)<cost(best))best=s;
 const c=A.map((_,j)=>r[(j+best)%n]);
 return{v:m.v,f:[...m.f.filter((_,j)=>j!==a&&j!==b),...A.map((x,j)=>{const k=(j+1)%n;return[x,A[k],c[k],c[j]];})]};
}
const matrix=(i:Item)=>new THREE.Matrix4().compose(new THREE.Vector3(...i.p),new THREE.Quaternion().setFromEuler(new THREE.Euler(...(i.r.map(THREE.MathUtils.degToRad) as V))),new THREE.Vector3(...i.s));
export function joinItems(list:Item[]):Item{
 if(list.length<2)throw new Error('Pilih minimal dua objek.');
 const inv=matrix(list[0]).invert();
 const mesh=list.map(i=>{const m=evaluate(i.mesh??fromGeometry(primitive(i.kind)),i.mods??{}),x=inv.clone().multiply(matrix(i));return{v:m.v.map(p=>new THREE.Vector3(...p).applyMatrix4(x).toArray() as V),f:m.f};}).reduce(join);
 return{...list[0],mesh,mods:undefined};
}
export function separate(i:Item,face:number):[Item,Item]{
 const m=i.mesh,f=m?.f[face];if(!m||!f)throw new Error('Pilih face dulu.');
 return[{...i,mesh:faceOp(m,face,'delete',0)},{...i,id:crypto.randomUUID(),name:i.name+' bagian',group:undefined,mods:undefined,keys:undefined,mesh:{v:f.map(n=>m.v[n]),f:[f.map((_,n)=>n)]}}];
}
export function editMesh(i:Item,op:Op,face=0,amount=({inset:.25,merge:.05,solidify:.1} as Record<string,number>)[op]??.5,face2=-1):Item{
 const m=i.mesh??fromGeometry(primitive(i.kind));
 return{...i,mesh:op==='subdivide'?subdivide(m):op==='merge'?merge(m,Math.abs(amount)):op==='solidify'?solidify(m,amount):op==='bridge'?bridge(m,face2,face):faceOp(m,face,op,amount)};
}
const join=(a:Poly,b:Poly):Poly=>({v:[...a.v,...b.v],f:[...a.f,...b.f.map(f=>f.map(i=>i+a.v.length))]});
function evaluate(m:Poly,mods:Mods):Poly{
 let out=m;const range=()=>{const x=out.v.map(p=>p[0]);return[Math.min(...x),Math.max(...x)];};
 if(mods.mirror){const[min]=range();out=join(out,{v:out.v.map(p=>[2*min-p[0],p[1],p[2]] as V),f:out.f.map(f=>[...f].reverse())});}
 if((mods.array??1)>1){const base=out,[a,b]=range();for(let k=1;k<Math.min(mods.array!,10);k++)out=join(out,{v:base.v.map(p=>add(p,[(b-a)*1.25,0,0],k)),f:base.f});}
 for(let k=0;k<Math.min(mods.subdiv??0,2);k++)out=subdivide(out);
 return out;
}
export function build(i:Item):THREE.BufferGeometry{
 if(!i.mesh&&!i.mods)return primitive(i.kind);
 let m=i.mesh??fromGeometry(primitive(i.kind));
 try{m=evaluate(m,i.mods??{});}catch{/* terlalu padat: tampilkan mesh dasar */}
 const pos:number[]=[],faceOf:number[]=[];
 m.f.forEach((f,n)=>{for(let j=1;j<f.length-1;j++){pos.push(...m.v[f[0]],...m.v[f[j]],...m.v[f[j+1]]);faceOf.push(n);}});
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.computeVertexNormals();faceMap.set(g,faceOf);return g;
}
