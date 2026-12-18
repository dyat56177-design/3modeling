import * as THREE from 'three';
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js';
import {TransformControls} from 'three/examples/jsm/controls/TransformControls.js';
import {GLTFExporter} from 'three/examples/jsm/exporters/GLTFExporter.js';
import {OBJExporter} from 'three/examples/jsm/exporters/OBJExporter.js';
import type {Item,V} from './scene';
import {build,faceMap} from './mesh';
import {sample,LENGTH,FPS} from './anim';

type Mesh=THREE.Mesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>;

export class Engine{
 private renderer=new THREE.WebGLRenderer({antialias:true});
 private scene=new THREE.Scene();
 private camera:THREE.PerspectiveCamera|THREE.OrthographicCamera=new THREE.PerspectiveCamera(50,1,.1,500);
 private host:HTMLElement;
 private orbit:OrbitControls;
 private gizmo:TransformControls;
 private content=new THREE.Group();
 private meshes=new Map<string,Mesh>();
 private built=new WeakMap<Mesh,unknown[]>();
 private outline=new THREE.LineLoop(new THREE.BufferGeometry(),new THREE.LineBasicMaterial({color:0x46d5e8,depthTest:false}));
 private selected:string[]=[];
 private observer:ResizeObserver;
 constructor(host:HTMLElement,onPick:(id:string|null,face?:number)=>void,onMove:(changes:Map<string,{p:V,r:V,s:V}>)=>void){
  this.host=host;
  const el=this.renderer.domElement;el.style.touchAction='none';host.appendChild(el);
  this.renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));
  this.scene.background=new THREE.Color('#171a22');
  this.camera.position.set(9,8,12);
  this.orbit=new OrbitControls(this.camera,el);this.orbit.target.set(0,2,0);
  this.gizmo=new TransformControls(this.camera,el);
  const sun=new THREE.DirectionalLight(0xffffff,2);sun.position.set(5,10,7);
  this.scene.add(new THREE.HemisphereLight(0xdfe6ff,0x303040,1.6),sun,new THREE.GridHelper(40,40,0x7c5cff,0x343946),new THREE.AxesHelper(3),this.content,this.gizmo.getHelper());
  let start=new THREE.Vector3();
  this.gizmo.addEventListener('dragging-changed',e=>{
   const m=this.gizmo.object as Mesh|undefined;if(!m)return;
   this.orbit.enabled=!e.value;
   if(e.value){start=m.position.clone();return;}
   const delta=m.position.clone().sub(start),out=new Map<string,{p:V,r:V,s:V}>();
   for(const id of this.selected){
    const x=this.meshes.get(id)!;if(x!==m)x.position.add(delta);
    out.set(id,{p:x.position.toArray() as V,r:[x.rotation.x,x.rotation.y,x.rotation.z].map(THREE.MathUtils.radToDeg) as V,s:x.scale.toArray() as V});
   }
   onMove(out);
  });
  let down=[0,0],onGizmo=false;
  el.addEventListener('pointerdown',e=>{down=[e.clientX,e.clientY];onGizmo=!!this.gizmo.axis;});
  el.addEventListener('pointerup',e=>{
   if(onGizmo||Math.hypot(e.clientX-down[0],e.clientY-down[1])>6)return;
   const b=el.getBoundingClientRect(),ray=new THREE.Raycaster();
   ray.setFromCamera(new THREE.Vector2((e.clientX-b.left)/b.width*2-1,-(e.clientY-b.top)/b.height*2+1),this.camera);
   const hit=ray.intersectObjects(this.content.children)[0];
   onPick(hit?.object.userData.id??null,hit&&faceMap.get((hit.object as Mesh).geometry)?.[hit.faceIndex!]);
  });
  this.observer=new ResizeObserver(()=>this.fit());
  this.observer.observe(host);
  this.renderer.setAnimationLoop(()=>this.renderer.render(this.scene,this.camera));
 }
 sync(items:Item[],selected:string[],mode:'translate'|'rotate'|'scale'){
  this.selected=selected;
  for(const [id,m] of this.meshes)if(!items.some(i=>i.id===id)){this.content.remove(m);m.geometry.dispose();m.material.dispose();this.meshes.delete(id);}
  for(const i of items){
   let m=this.meshes.get(i.id);
   if(!m){m=new THREE.Mesh(build(i),new THREE.MeshStandardMaterial());m.userData.id=i.id;this.meshes.set(i.id,m);this.content.add(m);this.built.set(m,[i.mesh,i.mods]);}
   const old=this.built.get(m)!;
   if(old[0]!==i.mesh||old[1]!==i.mods){m.geometry.dispose();m.geometry=build(i);this.built.set(m,[i.mesh,i.mods]);}
   m.name=i.name;m.position.set(...i.p);m.scale.set(...i.s);
   m.rotation.set(...(i.r.map(THREE.MathUtils.degToRad) as V));
   const mt=m.material;mt.color.set(i.color);mt.roughness=i.rough;mt.metalness=i.metal;mt.opacity=i.opacity;mt.transparent=i.opacity<1;
   mt.emissive.set(selected.includes(i.id)?'#153f4a':'#000000');
  }
  const primary=this.meshes.get(selected.at(-1)??'');
  if(primary){this.gizmo.attach(primary);this.gizmo.setMode(mode);}else this.gizmo.detach();
 }
 private fit(){
  const{clientWidth:w,clientHeight:h}=this.host;if(!w||!h)return;this.renderer.setSize(w,h);
  const c=this.camera;
  if(c instanceof THREE.PerspectiveCamera)c.aspect=w/h;else{c.left=-9*w/h;c.right=9*w/h;c.top=9;c.bottom=-9;}
  c.updateProjectionMatrix();
 }
 setOrtho(on:boolean){
  if(on===this.camera instanceof THREE.OrthographicCamera)return;
  const next=on?new THREE.OrthographicCamera(-1,1,1,-1,.1,500):new THREE.PerspectiveCamera(50,1,.1,500);
  next.position.copy(this.camera.position);next.quaternion.copy(this.camera.quaternion);
  this.camera=next;this.orbit.object=next;this.gizmo.camera=next;this.fit();this.orbit.update();
 }
 highlight(i:Item|undefined,face:number){
  const f=i?.mesh?.f[face],m=i&&this.meshes.get(i.id);
  this.outline.visible=!!(f&&m);if(!f||!m)return;
  this.scene.add(this.outline);this.outline.geometry.dispose();
  this.outline.geometry=new THREE.BufferGeometry().setFromPoints(f.map(n=>new THREE.Vector3(...i!.mesh!.v[n])));
  this.outline.position.copy(m.position);this.outline.rotation.copy(m.rotation);this.outline.scale.copy(m.scale);
 }
 async export(format:'glb'|'obj',items:Item[],smooth:boolean):Promise<Blob>{
  // salinan tanpa sorotan seleksi
  const copy=this.content.clone(true);
  copy.traverse(o=>{if(o instanceof THREE.Mesh){o.material=o.material.clone();o.material.emissive.set(0);}});
  copy.updateMatrixWorld(true);
  if(format==='obj')return new Blob([new OBJExporter().parse(copy)],{type:'text/plain'});
  const tracks:THREE.KeyframeTrack[]=[];
  for(const o of copy.children){
   const i=items.find(x=>x.id===o.userData.id);if(!i?.keys?.length)continue;
   const times:number[]=[],p:number[]=[],q:number[]=[],s:number[]=[];
   for(let f=0;f<=LENGTH;f++){
    const k=sample(i,f,smooth);times.push(f/FPS);p.push(...k.p);s.push(...k.s);
    q.push(...new THREE.Quaternion().setFromEuler(new THREE.Euler(...(k.r.map(THREE.MathUtils.degToRad) as V))).toArray());
   }
   tracks.push(new THREE.VectorKeyframeTrack(o.uuid+'.position',times,p),new THREE.QuaternionKeyframeTrack(o.uuid+'.quaternion',times,q),new THREE.VectorKeyframeTrack(o.uuid+'.scale',times,s));
  }
  const data=await new GLTFExporter().parseAsync(copy,{binary:true,animations:tracks.length?[new THREE.AnimationClip('anim',-1,tracks)]:[]});
  return new Blob([data as ArrayBuffer],{type:'model/gltf-binary'});
 }
 warnings():string[]{
  const out:string[]=[];
  if(!this.meshes.size)out.push('Scene kosong.');
  for(const m of this.meshes.values()){
   const g=m.geometry,tris=(g.index?g.index.count:g.attributes.position.count)/3;
   if(tris>20000)out.push(`${m.name}: ${tris} segitiga, melebihi batas MeshPart Roblox (20.000).`);
   if(m.material.opacity<1)out.push(`${m.name}: transparansi perlu diatur ulang di Roblox Studio.`);
   if(g.type==='PlaneGeometry')out.push(`${m.name}: plane tidak punya ketebalan.`);
  }
  return out;
 }
 dispose(){this.observer.disconnect();this.renderer.setAnimationLoop(null);this.gizmo.dispose();this.orbit.dispose();this.meshes.forEach(m=>{m.geometry.dispose();m.material.dispose();});this.renderer.dispose();this.renderer.domElement.remove();}
}
