import type {Item} from './scene';
const open=()=>new Promise<IDBDatabase>((ok,no)=>{const q=indexedDB.open('roboforge',1);q.onupgradeneeded=()=>q.result.createObjectStore('p');q.onsuccess=()=>ok(q.result);q.onerror=()=>no(q.error);});
export async function load():Promise<Item[]>{const db=await open();return new Promise((ok,no)=>{const q=db.transaction('p').objectStore('p').get('auto');q.onsuccess=()=>ok(q.result??[]);q.onerror=()=>no(q.error);});}
export async function save(items:Item[]){const db=await open();db.transaction('p','readwrite').objectStore('p').put(items,'auto');}
