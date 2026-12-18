export interface Material{name:string;color:string;rough:number;metal:number;opacity:number}
const M=(name:string,color:string,rough:number,metal=0,opacity=1):Material=>({name,color,rough,metal,opacity});
const BUILTIN=[M('Plastik','#a3a9b8',.6),M('Kayu','#a0714f',.85),M('Logam','#b8bcc4',.3,1),M('Emas','#e8b93c',.35,1),M('Kaca','#bfe9ff',.05,0,.35),M('Batu','#7d7f86',1)];
let mine:Material[]=[];
try{mine=JSON.parse(localStorage.getItem('rf-mat')??'[]');}catch{/* belum ada */}
export const materials=()=>[...BUILTIN,...mine];
export function saveMaterial(m:Material){mine=[...mine.filter(x=>x.name!==m.name),m];try{localStorage.setItem('rf-mat',JSON.stringify(mine));}catch{/* hanya sesi ini */}}
