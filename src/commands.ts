import {make,r6,Item,V} from './scene';
import {saveMaterial} from './materials';
import {transform,walk,setKey} from './anim';
import {editMesh,joinItems,separate} from './mesh';
// layanan perintah untuk tool MCP
export function run(items:Item[],name:string,a:any):{items?:Item[],result:unknown}{
 const find=()=>{const i=items.find(x=>x.id===a.id);if(!i)throw new Error('Objek tidak ditemukan');return i;};
 const put=(n:Item)=>({items:items.map(x=>x.id===n.id?n:x),result:{id:n.id}});
 const add=(l:Item[])=>({items:[...items,...l],result:l.map(i=>({id:i.id,name:i.name}))});
 const{id,kind,...o}=a;
 switch(name){
  case 'inspect_scene':return{result:items.map(i=>({id:i.id,name:i.name,kind:i.kind,p:i.p,r:i.r,s:i.s,color:i.color,group:i.group,faces:i.mesh?.f.length}))};
  case 'create_object':return add([make(kind,o)]);
  case 'transform_object':return put(transform(find(),0,false,o));
  case 'modify_material':return put({...find(),...o});
  case 'duplicate_object':{const i=find();return add([{...i,id:crypto.randomUUID(),name:i.name+' copy'}]);}
  case 'delete_object':find();return{items:items.filter(x=>x.id!==id),result:'dihapus'};
  case 'create_character':return add(r6());
  case 'animate_walk':return{items:items.map(walk),result:'ok'};
  case 'edit_mesh':return put(editMesh(find(),a.op,a.face,a.amount,a.face2));
  case 'export_project':return{result:items};
  case 'create_animation':return put(a.keys.reduce((n:Item,{f,...k}:{f:number})=>setKey(n,f,false,k),find()));
  case 'create_material':{const m={name:a.name,color:a.color??'#a3a9b8',rough:a.rough??.6,metal:a.metal??0,opacity:a.opacity??1};saveMaterial(m);if(!id)return{result:m};const{name,...look}=m;return put({...find(),...look});}
  case 'join_objects':{
   const ids=[...new Set<string>(a.ids)],n=joinItems(ids.map(x=>{const i=items.find(y=>y.id===x);if(!i)throw new Error('Objek tidak ditemukan');return i;}));
   return{items:items.filter(x=>!ids.slice(1).includes(x.id)).map(x=>x.id===n.id?n:x),result:{id:n.id}};
  }
  case 'separate_face':{const[x,y]=separate(find(),a.face);return{items:items.flatMap(i=>i.id===x.id?[x,y]:[i]),result:{id:y.id}};}
  case 'modify_character':{
   const g=items.filter(i=>a.group&&i.group===a.group);if(!g.length)throw new Error('Grup karakter tidak ditemukan');
   const w=a.width??1,h=a.height??1,cx=g.reduce((t,i)=>t+i.p[0],0)/g.length,cz=g.reduce((t,i)=>t+i.p[2],0)/g.length,base=Math.min(...g.map(i=>i.p[1]-i.s[1]));
   const at=(v:V):V=>[cx+(v[0]-cx)*w,base+(v[1]-base)*h,cz+(v[2]-cz)*w],sc=(v:V):V=>[v[0]*w,v[1]*h,v[2]*w];
   return{items:items.map(i=>i.group!==a.group?i:{...i,p:at(i.p),s:sc(i.s),keys:i.keys?.map(k=>({...k,p:at(k.p),s:sc(k.s)})),color:a.part===i.name&&a.color?a.color:i.color}),result:'ok'};
  }
  default:throw new Error('Tool tidak dikenal');
 }
}
