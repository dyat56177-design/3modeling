import {lazy,Suspense,useEffect,useMemo,useRef,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {Engine} from './engine';
import {KINDS,make,r6,Item,V} from './scene';
import {load,save} from './storage';
import {sample,setKey,transform,walk,LENGTH,FPS} from './anim';
import {materials,saveMaterial} from './materials';
import {editMesh,joinItems,separate,fromGeometry,primitive,Op} from './mesh';
import {run} from './commands';
import './style.css';
const McpPanel=lazy(()=>import('./McpPanel'));

type Mode='translate'|'rotate'|'scale';
const download=(blob:Blob,name:string)=>{const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);};

function App(){
 const [h,setH]=useState<{past:Item[][],now:Item[],next:Item[][]}>({past:[],now:[],next:[]});
 const [sel,setSel]=useState<string[]>([]),[mode,setMode]=useState<Mode>('translate'),[multi,setMulti]=useState(false);
 const [panel,setPanel]=useState(false),[ready,setReady]=useState(false),[note,setNote]=useState('');
 const host=useRef<HTMLDivElement>(null),engine=useRef<Engine>(),multiRef=useRef(multi);multiRef.current=multi;
 const [frame,setFrame]=useState(0),[playing,setPlaying]=useState(false),[loop,setLoop]=useState(true),[smooth,setSmooth]=useState(false);
 const frameRef=useRef(frame),smoothRef=useRef(smooth);frameRef.current=frame;smoothRef.current=smooth;
 const items=h.now;
 const shown=useMemo(()=>items.map(i=>({...i,...sample(i,frame,smooth)})),[items,frame,smooth]);
 const active=shown.find(i=>i.id===sel.at(-1)),keys=active?.keys??[];
 const commit=(fn:(x:Item[])=>Item[])=>setH(s=>({past:[...s.past.slice(-49),s.now],now:fn(s.now),next:[]}));
 const patch=(o:Partial<Item>)=>commit(x=>x.map(i=>i.id!==active?.id?i:o.p||o.r||o.s?transform(i,frame,smooth,o):{...i,...o}));
 const undo=()=>setH(s=>s.past.length?{past:s.past.slice(0,-1),now:s.past.at(-1)!,next:[s.now,...s.next]}:s);
 const redo=()=>setH(s=>s.next.length?{past:[...s.past,s.now],now:s.next[0],next:s.next.slice(1)}:s);
 const [edit,setEdit]=useState(false),[faces,setFaces]=useState([-1,0]),[ortho,setOrtho]=useState(false),[mcp,setMcp]=useState<boolean>();
 const face=faces[1],setFace=(f:number)=>setFaces(x=>[x[1],f]);
 const editRef=useRef<string>(),itemsRef=useRef(items);itemsRef.current=items;editRef.current=edit&&active?.mesh?active.id:undefined;
 const pick=(id:string|null,f?:number)=>id&&id===editRef.current&&f!==undefined?setFace(f):setSel(s=>!id?[]:multiRef.current?(s.includes(id)?s.filter(x=>x!==id):[...s,id]):[id]);
 const add=(list:Item[])=>{commit(x=>[...x,...list]);setSel(list.map(i=>i.id));};
 const duplicate=()=>{const g=new Map<string,string>();add(items.filter(i=>sel.includes(i.id)).map(i=>{if(i.group&&!g.has(i.group))g.set(i.group,crypto.randomUUID());return{...i,id:crypto.randomUUID(),group:i.group&&g.get(i.group),name:i.name+' copy',keys:i.keys?.map(k=>({...k,p:[k.p[0]+1,k.p[1],k.p[2]+1] as V})),p:[i.p[0]+1,i.p[1],i.p[2]+1] as V};}));};
 const remove=()=>{commit(x=>x.filter(i=>!sel.includes(i.id)));setSel([]);};
 const group=(on:boolean)=>{const g=on?crypto.randomUUID():undefined;commit(x=>x.map(i=>sel.includes(i.id)?{...i,group:g}:i));};

 const meshOp=(op:Op)=>{try{const n=editMesh(items.find(i=>i.id===active!.id)!,op,face,undefined,faces[0]);commit(x=>x.map(i=>i.id===n.id?n:i));}catch(e){setNote((e as Error).message);}};
 const attempt=(fn:()=>void)=>{try{fn();}catch(e){setNote((e as Error).message);}};
 const exec=(name:string,args:any)=>{
  if(['delete_object','join_objects'].includes(name)&&!confirm('Izinkan AI menghapus atau menyatukan objek?'))throw new Error('Ditolak pengguna');
  const out=run(itemsRef.current,name,args);
  if(out.items){const next=out.items;itemsRef.current=next;commit(()=>next);}
  return out.result;
 };
 useEffect(()=>{
  engine.current=new Engine(host.current!,pick,c=>commit(x=>x.map(i=>{const n=c.get(i.id);return n?transform(i,frameRef.current,smoothRef.current,n):i;})));
  load().then(now=>{setH({past:[],now,next:[]});setReady(true);}).catch(()=>setNote('Penyimpanan browser tidak bisa dibaca; autosave dimatikan.'));
  return()=>engine.current?.dispose();
 },[]);
 useEffect(()=>{engine.current?.sync(shown,sel,mode);engine.current?.highlight(edit?active:undefined,face);},[shown,sel,mode,edit,face]);
 useEffect(()=>{
  if(!playing)return;
  const from=frameRef.current>=LENGTH?0:frameRef.current,t0=performance.now();let id=0;
  const tick=(t:number)=>{let f=from+(t-t0)/1000*FPS;
   if(f>=LENGTH){if(!loop){setFrame(LENGTH);setPlaying(false);return;}f%=LENGTH;}
   setFrame(Math.max(0,Math.round(f)));id=requestAnimationFrame(tick);};
  id=requestAnimationFrame(tick);
  return()=>cancelAnimationFrame(id);
 },[playing,loop]);
 useEffect(()=>{if(ready)save(items).catch(()=>setNote('Gagal menyimpan.'));},[items,ready]);

 const exportAs=async(f:'glb'|'obj')=>{
  const w=engine.current!.warnings();if(items.some(i=>i.keys?.length))w.push(f==='obj'?'OBJ tidak menyimpan animasi.':'Animasi di GLB berupa gerak objek; tanpa rig belum bisa langsung jadi Animation Roblox.');
  setNote(w.join(' ')||`${f.toUpperCase()} diekspor.`);
  if(items.length)download(await engine.current!.export(f,items,smooth),`roboforge.${f}`);
 };
 const openFile=async(file?:File)=>{if(!file)return;try{
  const d=JSON.parse(await file.text());
  if(!Array.isArray(d)||!d.every(i=>i.id&&KINDS.includes(i.kind)&&[i,...(i.keys??[])].every(k=>[k.p,k.r,k.s].every(v=>Array.isArray(v)&&v.length===3))&&(!i.mesh||Array.isArray(i.mesh.v)&&Array.isArray(i.mesh.f))&&(i.keys??[]).every((k:{f:number})=>Number.isFinite(k.f))))throw 0;
  commit(()=>d);setSel([]);
 }catch{setNote('File bukan proyek RoboForge yang valid.');}};

 return <div className="app">
  <header>
   <strong>RoboForge 3D</strong>
   <button onClick={undo} disabled={!h.past.length}>Urungkan</button>
   <button onClick={redo} disabled={!h.next.length}>Ulangi</button>
   <button onClick={()=>{if(!items.length)return;commit(()=>[]);setSel([]);setNote('Proyek baru. Tekan Urungkan untuk memulihkan.');}}>Baru</button>
   <label className="btn">Buka<input type="file" accept=".json" hidden onChange={e=>{openFile(e.target.files?.[0]);e.target.value='';}}/></label>
   <button onClick={()=>download(new Blob([JSON.stringify(items)],{type:'application/json'}),'proyek.roboforge.json')}>Simpan file</button>
   <button onClick={()=>exportAs('glb')}>GLB</button>
   <button onClick={()=>exportAs('obj')}>OBJ</button>
   <button className={mcp?'on':''} onClick={()=>setMcp(!mcp)}>MCP</button>
  </header>
  <nav>
   {KINDS.map(k=><button key={k} onClick={()=>add([make(k)])}>+ {k}</button>)}
   <button onClick={()=>add(r6())}>+ Karakter R6</button>
  </nav>
  <main>
   <div className="view" ref={host} onPointerDown={()=>setPlaying(false)}/>
   <div className="tools">
    {(['translate','rotate','scale'] as Mode[]).map((m,n)=><button key={m} className={mode===m?'on':''} onClick={()=>setMode(m)}>{['Geser','Putar','Skala'][n]}</button>)}
    <button className={multi?'on':''} onClick={()=>setMulti(!multi)}>Multi</button>
    <button className={ortho?'on':''} onClick={()=>{engine.current?.setOrtho(!ortho);setOrtho(!ortho);}}>Orto</button>
    <button className="toggle" onClick={()=>setPanel(!panel)}>Panel</button>
   </div>
   {note&&<p className="note" onClick={()=>setNote('')}>{note}</p>}
   <aside className={panel?'open':''}>
    <h2>Hierarki</h2>
    {!items.length&&<p>Tambahkan objek dari bilah atas.</p>}
    <ul>{items.map(i=><li key={i.id}><button className={sel.includes(i.id)?'on':''} onClick={()=>i.group&&!multi?setSel(items.filter(x=>x.group===i.group&&x.id!==i.id).map(x=>x.id).concat(i.id)):pick(i.id)}>{i.group?'└ ':''}{i.name}</button></li>)}</ul>
    {active&&<>
     <div className="row"><button onClick={duplicate}>Duplikat</button><button onClick={remove}>Hapus</button><button onClick={()=>group(true)}>Grup</button><button onClick={()=>group(false)}>Lepas</button><button disabled={sel.length<2} onClick={()=>attempt(()=>{const n=joinItems(sel.map(id=>items.find(i=>i.id===id)!));commit(x=>x.filter(i=>i.id===n.id||!sel.includes(i.id)).map(i=>i.id===n.id?n:i));setSel([n.id]);})}>Join</button></div>
     <h2>Mesh</h2>
     <div className="row">
      {edit&&active.mesh?<><button onClick={()=>meshOp('extrude')}>Extrude</button><button onClick={()=>meshOp('inset')}>Inset</button><button onClick={()=>meshOp('delete')}>Hapus face</button><button onClick={()=>meshOp('bridge')}>Bridge</button><button onClick={()=>attempt(()=>{const[a,b]=separate(items.find(i=>i.id===active.id)!,face);commit(x=>x.flatMap(i=>i.id===a.id?[a,b]:[i]));})}>Pisahkan</button><button onClick={()=>setEdit(false)}>Selesai</button></>
      :<button onClick={()=>{if(!active.mesh)patch({mesh:fromGeometry(primitive(active.kind))});setFaces([-1,0]);setEdit(true);}}>Edit face</button>}
      <button onClick={()=>meshOp('subdivide')}>Subdivide</button><button onClick={()=>meshOp('solidify')}>Solidify</button><button onClick={()=>meshOp('merge')}>Gabung vertex</button>
     </div>
     <label>Mirror X<input type="checkbox" checked={!!active.mods?.mirror} onChange={e=>patch({mods:{...active.mods,mirror:e.target.checked}})}/></label>
     {([['array','Array',1,10],['subdiv','Subdivisi',0,2]] as const).map(([k,l,min,max])=><label key={k}>{l}<input type="number" min={min} max={max} value={active.mods?.[k]??min} onChange={e=>patch({mods:{...active.mods,[k]:Math.max(min,Math.min(max,Math.round(+e.target.value)))}})}/></label>)}
     <h2>Properti</h2>
     <label>Nama<input value={active.name} onChange={e=>patch({name:e.target.value})}/></label>
     {(['p','r','s'] as const).map((k,n)=><fieldset key={k}><legend>{['Posisi','Rotasi','Skala'][n]}</legend>{active[k].map((v,a)=><input key={a} type="number" step={k==='r'?15:.1} aria-label={'XYZ'[a]} value={+v.toFixed(2)} onChange={e=>{const nv=[...active[k]] as V;nv[a]=+e.target.value;patch({[k]:nv});}}/>)}</fieldset>)}
     <label>Material<select value="" onChange={e=>{const found=materials().find(x=>x.name===e.target.value);if(found){const{name,...look}=found;patch(look);}}}><option value="">Pilih...</option>{materials().map(x=><option key={x.name}>{x.name}</option>)}</select></label>
     <button onClick={()=>{const name=prompt('Nama material')?.trim();if(name){const{color,rough,metal,opacity}=active;saveMaterial({name,color,rough,metal,opacity});setNote('Material disimpan.');}}}>Simpan material</button>
     <label>Warna<input type="color" value={active.color} onChange={e=>patch({color:e.target.value})}/></label>
     {(['rough','metal','opacity'] as const).map((k,n)=><label key={k}>{['Kekasaran','Metalik','Opasitas'][n]}<input type="range" min="0" max="1" step=".05" value={active[k]} onChange={e=>patch({[k]:+e.target.value})}/></label>)}
    </>}
   </aside>
   {mcp!==undefined&&<div className="mcp" hidden={!mcp}><Suspense fallback="Memuat..."><McpPanel exec={exec}/></Suspense></div>}
  </main>
  <footer>
   <button onClick={()=>setPlaying(!playing)}>{playing?'Jeda':'Mainkan'}</button>
   <button onClick={()=>{setPlaying(false);setFrame(0);}}>Stop</button>
   <input type="range" aria-label="Frame" min="0" max={LENGTH} value={frame} onChange={e=>{setPlaying(false);setFrame(+e.target.value);}}/>
   <span>{frame}/{LENGTH}</span>
   <button disabled={!sel.length} onClick={()=>commit(x=>x.map(i=>sel.includes(i.id)?setKey(i,frame,smooth):i))}>+ Keyframe</button>
   <button disabled={!keys.some(k=>k.f===frame)} onClick={()=>commit(x=>x.map(i=>{if(!sel.includes(i.id))return i;const rest=i.keys?.filter(k=>k.f!==frame);return{...i,keys:rest?.length?rest:undefined};}))}>Hapus keyframe</button>
   {keys.map(k=><button key={k.f} className={k.f===frame?'on':''} onClick={()=>{setPlaying(false);setFrame(k.f);}}>{k.f}</button>)}
   <button onClick={()=>{if(!items.some(i=>walk(i)!==i)){setNote('Tambahkan Karakter R6 dulu.');return;}commit(x=>x.map(walk));setPlaying(true);}}>Jalan R6</button>
   <label><input type="checkbox" checked={loop} onChange={e=>setLoop(e.target.checked)}/>Ulang</label>
   <label><input type="checkbox" checked={smooth} onChange={e=>setSmooth(e.target.checked)}/>Halus</label>
  </footer>
 </div>;
}
createRoot(document.getElementById('root')!).render(<App/>);
