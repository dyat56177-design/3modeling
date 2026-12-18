import {useEffect,useRef,useState} from 'react';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
export default function McpPanel({exec}:{exec:(n:string,a:any)=>unknown}){
 const [url,setUrl]=useState('http://localhost:3001/mcp'),[token,setToken]=useState(''),[status,setStatus]=useState('Belum terhubung');
 const [tools,setTools]=useState<{name:string,inputSchema:{properties?:object}}[]>([]),[tool,setTool]=useState(''),[args,setArgs]=useState('{}'),[out,setOut]=useState(''),[bridge,setBridge]=useState(false);
 const client=useRef<Client>(),execRef=useRef(exec);execRef.current=exec;
 const headers:Record<string,string>=token?{Authorization:'Bearer '+token}:{};
 const fail=(e:unknown)=>setStatus('Gagal: '+(e as Error).message);
 const connect=async()=>{try{
  await client.current?.close();
  const c=new Client({name:'roboforge-web',version:'0.1.0'});
  await c.connect(new StreamableHTTPClientTransport(new URL(url),{requestInit:{headers}}));
  const list=(await c.listTools()).tools;client.current=c;setTools(list);setTool(list[0]?.name??'');setStatus(`Terhubung, ${list.length} tool`);
 }catch(e){fail(e);}};
 const call=async()=>{try{
  const a=JSON.parse(args);if(!confirm(`Jalankan ${tool}?`))return;
  setOut('Menjalankan...');setOut(JSON.stringify((await client.current!.callTool({name:tool,arguments:a})).content,null,2));
 }catch(e){setOut('');fail(e);}};
 useEffect(()=>{
  if(!bridge)return;const ac=new AbortController();
  (async()=>{let results:object[]=[];
   while(!ac.signal.aborted)try{
    const res=await fetch(url.replace(/\/mcp\/?$/,'/bridge'),{method:'POST',signal:ac.signal,headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({results})});
    if(!res.ok)throw new Error('HTTP '+res.status);
    setStatus('Jembatan aktif');
    results=(await res.json()).commands.map((c:{id:string,name:string,args:unknown})=>{try{return{id:c.id,ok:true,data:execRef.current(c.name,c.args)};}catch(e){return{id:c.id,ok:false,data:(e as Error).message};}});
   }catch(e){if(!ac.signal.aborted){fail(e);await new Promise(r=>setTimeout(r,3000));}}
  })();
  return()=>ac.abort();
 },[bridge,url,token]);
 return <>
  <h2>Server MCP</h2>
  <label>URL<input value={url} onChange={e=>setUrl(e.target.value)}/></label>
  <label>Token<input type="password" value={token} onChange={e=>setToken(e.target.value)}/></label>
  <div className="row"><button onClick={connect}>Hubungkan</button></div>
  <label>Izinkan AI mengubah scene<input type="checkbox" checked={bridge} onChange={e=>setBridge(e.target.checked)}/></label>
  <p>{status}</p>
  {tool&&<>
   <label>Tool<select value={tool} onChange={e=>setTool(e.target.value)}>{tools.map(t=><option key={t.name}>{t.name}</option>)}</select></label>
   <small>{JSON.stringify(tools.find(t=>t.name===tool)?.inputSchema.properties)}</small>
   <textarea rows={3} aria-label="Argumen JSON" value={args} onChange={e=>setArgs(e.target.value)}/>
   <button onClick={call}>Jalankan</button><pre>{out}</pre>
  </>}
 </>;
}
