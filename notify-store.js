/* Shared IndexedDB storage and atomic notification deduplication for tabs and SW. */
(function(root){'use strict';
 let opening;
 function db(){return opening||(opening=new Promise((resolve,reject)=>{
   const req=indexedDB.open('mihrab-notifications',1);
   req.onupgradeneeded=()=>{req.result.createObjectStore('values');req.result.createObjectStore('sent');};
   req.onsuccess=()=>resolve(req.result);req.onerror=()=>{opening=null;reject(req.error);};
 }));}
 async function get(key){const d=await db();return new Promise((resolve,reject)=>{const r=d.transaction('values').objectStore('values').get(key);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}
 async function set(key,value){const d=await db();return new Promise((resolve,reject)=>{const t=d.transaction('values','readwrite');t.objectStore('values').put(value,key);t.oncomplete=()=>resolve();t.onerror=()=>reject(t.error);});}
 async function claim(id,at){const d=await db();return new Promise((resolve,reject)=>{const t=d.transaction('sent','readwrite'),s=t.objectStore('sent');let taken=false;const r=s.get(id);r.onsuccess=()=>{if(r.result===undefined){s.put(at,id);taken=true;}};t.oncomplete=()=>resolve(taken);t.onerror=()=>reject(t.error);});}
 async function release(id){const d=await db();return new Promise((resolve,reject)=>{const t=d.transaction('sent','readwrite');t.objectStore('sent').delete(id);t.oncomplete=()=>resolve();t.onerror=()=>reject(t.error);});}
 async function prune(){const d=await db();const t=d.transaction('sent','readwrite'),s=t.objectStore('sent');const r=s.openCursor();r.onsuccess=()=>{const c=r.result;if(c){if(c.value<Date.now()-7*86400000)c.delete();c.continue();}};}
 async function display(reg,event,options={}){
   if(!await claim(event.id,Date.now()))return false;
   try{let played=false;try{if(options.playSound)played=await options.playSound(event);}catch(e){}await reg.showNotification(event.title,{body:event.body+(event.source==='local'?' (المواقيت محسوبة محلياً)':''),tag:'mihrab-'+event.id,icon:new URL('icon.svg',reg.scope).href,badge:new URL('icon.svg',reg.scope).href,lang:'ar',dir:'rtl',data:{url:reg.scope},timestamp:event.at,...(played?{silent:true}:{})});return true;}
   catch(error){await release(event.id);throw error;}
 }
 root.MihrabNotify={get,set,claim,display,prune};
})(globalThis);
