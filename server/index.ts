import {createServer,type IncomingMessage,type ServerResponse} from 'node:http';
import {randomUUID,createHash,timingSafeEqual} from 'node:crypto';
import {McpServer} from '@modelcontextprotocol/sdk/server/mcp.js';
import {StreamableHTTPServerTransport} from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import {isInitializeRequest,type CallToolResult} from '@modelcontextprotocol/sdk/types.js';
import {z} from 'zod';
const TOKEN=process.env.MCP_TOKEN??'',PORT=+(process.env.PORT??3001);
if(TOKEN.length<16){console.error('Isi MCP_TOKEN minimal 16 karakter.');process.exit(1);}
const ORIGINS=(process.env.ALLOWED_ORIGINS??'http://localhost:5173').split(',');
const queue:{id:string,name:string,args:unknown}[]=[],pending=new Map<string,(r:{ok:boolean,data:unknown})=>void>();
let waiter:ServerResponse|undefined;
const json=(res:ServerResponse,code:number,body:unknown)=>res.writeHead(code,{'Content-Type':'application/json'}).end(JSON.stringify(body));
const flush=()=>{if(waiter&&queue.length){json(waiter,200,{commands:queue.splice(0)});waiter=undefined;}};
// perintah diteruskan ke aplikasi di browser, tempat scene berada
const forward=(name:string,args:unknown)=>new Promise<CallToolResult>(done=>{
 const id=randomUUID(),reply=(ok:boolean,data:unknown)=>{clearTimeout(timer);pending.delete(id);done({isError:!ok,content:[{type:'text',text:JSON.stringify(data)}]});};
 const timer=setTimeout(()=>{const n=queue.findIndex(c=>c.id===id);if(n>=0)queue.splice(n,1);reply(false,'RoboForge tidak merespons. Aktifkan jembatan di panel MCP.');},60000);
 pending.set(id,r=>reply(r.ok,r.data));queue.push({id,name,args});flush();
});
const id=z.string(),vec=z.array(z.number().finite()).length(3).optional(),unit=z.number().min(0).max(1).optional(),color=z.string().regex(/^#[0-9a-fA-F]{6}$/).optional();
const TOOLS:[string,string,z.ZodRawShape][]=[
 ['inspect_scene','Daftar objek di scene',{}],
 ['create_object','Buat primitive',{kind:z.enum(['cube','sphere','cylinder','cone','plane','torus','wedge']),name:z.string().max(80).optional(),p:vec,r:vec,s:vec,color}],
 ['transform_object','Ubah posisi, rotasi (derajat), skala',{id,p:vec,r:vec,s:vec}],
 ['duplicate_object','Gandakan objek',{id}],
 ['delete_object','Hapus objek',{id}],
 ['modify_material','Ubah material',{id,color,rough:unit,metal:unit,opacity:unit}],
 ['create_character','Buat karakter R6',{}],
 ['animate_walk','Animasi jalan R6',{}],
 ['edit_mesh','Extrude, inset, hapus face, atau subdivide',{id,op:z.enum(['extrude','inset','delete','subdivide','merge','solidify','bridge']),face2:z.number().int().min(0).optional(),face:z.number().int().min(0).optional(),amount:z.number().min(-5).max(5).optional()}],
 ['create_material','Simpan material, opsional terapkan ke objek',{name:z.string().min(1).max(40),id:id.optional(),color,rough:unit,metal:unit,opacity:unit}],
 ['modify_character','Ubah proporsi dan warna bagian karakter',{group:id,height:z.number().min(.25).max(4).optional(),width:z.number().min(.25).max(4).optional(),part:z.string().optional(),color}],
 ['create_animation','Tambah keyframe pada objek (frame 0-48)',{id,keys:z.array(z.object({f:z.number().int().min(0).max(48),p:vec,r:vec,s:vec})).min(1).max(49)}],
 ['export_project','Ambil data proyek JSON',{}],
 ['join_objects','Satukan beberapa objek',{ids:z.array(id).min(2).max(50)}],
 ['separate_face','Pisahkan face jadi objek baru',{id,face:z.number().int().min(0)}],
];
const sessions=new Map<string,StreamableHTTPServerTransport>(),hits=new Map<string,number>();
setInterval(()=>hits.clear(),60000).unref();
const hash=(s:string)=>createHash('sha256').update(s).digest();
async function read(req:IncomingMessage){let s='';for await(const c of req){s+=c;if(s.length>1e6)throw new Error('Terlalu besar');}return JSON.parse(s||'{}');}
createServer(async(req,res)=>{try{
 const origin=req.headers.origin;
 if(origin){
  if(!ORIGINS.includes(origin))return json(res,403,{error:'Origin ditolak'});
  res.setHeader('Access-Control-Allow-Origin',origin);res.setHeader('Access-Control-Expose-Headers','mcp-session-id');
  res.setHeader('Access-Control-Allow-Headers','authorization,content-type,mcp-session-id,mcp-protocol-version,last-event-id');
  res.setHeader('Access-Control-Allow-Methods','GET,POST,DELETE,OPTIONS');
 }
 if(req.method==='OPTIONS')return res.writeHead(204).end();
 const ip=req.socket.remoteAddress??'',n=(hits.get(ip)??0)+1;hits.set(ip,n);
 if(n>300)return json(res,429,{error:'Terlalu banyak permintaan'});
 if(!timingSafeEqual(hash(req.headers.authorization??''),hash('Bearer '+TOKEN)))return json(res,401,{error:'Token salah'});
 if(req.url==='/bridge'&&req.method==='POST'){
  const{results=[]}=await read(req);for(const r of results)pending.get(r.id)?.(r);
  if(waiter)json(waiter,200,{commands:[]});
  waiter=res;const t=setTimeout(()=>{if(waiter===res){waiter=undefined;json(res,200,{commands:[]});}},25000);
  res.on('close',()=>{clearTimeout(t);if(waiter===res)waiter=undefined;});
  return flush();
 }
 if(req.url!=='/mcp')return json(res,404,{error:'Tidak ada'});
 const sid=req.headers['mcp-session-id'] as string|undefined,body=req.method==='POST'?await read(req):undefined;
 let t=sid?sessions.get(sid):undefined;
 if(!t){
  if(sid||!isInitializeRequest(body))return json(res,sid?404:400,{error:'Sesi tidak valid'});
  if(sessions.size>=50)sessions.delete(sessions.keys().next().value!);
  const nt=new StreamableHTTPServerTransport({sessionIdGenerator:randomUUID,onsessioninitialized:s=>{sessions.set(s,nt);}});
  nt.onclose=()=>{if(nt.sessionId)sessions.delete(nt.sessionId);};
  const server=new McpServer({name:'roboforge',version:'0.1.0'});
  for(const[name,description,inputSchema]of TOOLS)server.registerTool(name,{description,inputSchema},(async(a:unknown)=>forward(name,a)) as any);
  await server.connect(nt);t=nt;
 }
 await t.handleRequest(req,res,body);
}catch(e){if(!res.headersSent)json(res,400,{error:(e as Error).message});}}).listen(PORT,()=>console.log('MCP siap di port '+PORT));
