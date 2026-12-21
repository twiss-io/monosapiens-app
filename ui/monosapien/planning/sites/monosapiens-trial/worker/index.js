// Worker for an owner-only Site. Only the PC service session can read jobs and
// reply. The browser requires a signed-in owner. No destination URLs are accepted.
const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY'};
const response=(s,n=200,type='text/plain;charset=utf-8')=>new Response(s,{status:n,headers:{...headers,'Content-Type':type}});
const binary='application/octet-stream';
const json=data=>response(JSON.stringify(data),200,'application/json');
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const offline=()=>response(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Monosapiens</title>
<style>body{margin:0;background:#09090b;color:#eee9e3;display:grid;place-items:center;min-height:100svh;font:16px/1.5 system-ui}main{width:min(26rem,86vw)}strong{font-size:14px;letter-spacing:.17em;text-transform:uppercase}h1{margin:1em 0 .3em;font:400 clamp(2.3rem,8vw,3rem)/1.1 Georgia,serif;letter-spacing:-.04em}p{color:#c8c4c0}a{display:inline-block;color:#171515;font-weight:550;text-decoration:none;padding:.75rem 1.6rem;border-radius:3rem;background:linear-gradient(120deg,#e3dbcf,#fff);margin-top:1rem}</style>
<main><strong>Monosapiens</strong><h1>Your private session is offline.</h1><p>Your records are on your Windows PC. Keep it awake and start a new private session if the previous one has expired.</p><a href="/">Reconnect</a></main></html>`,503,'text/html;charset=utf-8');
const digest=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
async function route(request,env) {
 const url=new URL(request.url),path=url.pathname,store=env.BUCKET;
 const owner=!!request.headers.get('oai-authenticated-user-id');
 const post=request.method==='POST';
 if(request.method!=='GET'&&!post)return response('Unsupported method',405);
 const length=Number(request.headers.get('content-length')||0);
 // Sites strips its service token and supplies no user identity on service
 // requests. The worker additionally requires the PC's per-session bearer.
 const secret=request.headers.get('x-pc-session')||'';
 const pc=!owner && !!env.PC_SESSION && secret===env.PC_SESSION;
 if(path.startsWith('/pc/')){
  if(!pc)return response('Private',403);
  if(path==='/pc/client-status'&&!post){
   const [entry,page,reader]=await Promise.all([store.get('session'),store.head('cockpit'),store.head('reader')]);
   const expires=entry?(await entry.json()).expires:0;
   return json({expires,html:page?.size||0,reader:reader?.size||0,sha256:page?.customMetadata?.sha256||''})
  }
  if(path==='/pc/reader'&&post&&length<7500000){
   const data=await request.arrayBuffer();
   if(!data.byteLength||data.byteLength>=7500000)return response('Size',413);
   await store.put('reader',data);return response('OK')
  }
  if(path==='/pc/app'&&post&&length<20000000){
   const html=await request.arrayBuffer();
   if(!html.byteLength||html.byteLength>=20000000)return response('Size',413);
   await store.put('cockpit',html,{customMetadata:{sha256:await digest(html)}});return response('OK')
  }
  if(path==='/pc/online'&&post&&length<1024){
   const {key,expires,session}=await request.json();
   if(typeof key!=='string'||key.length!==88||!/^[a-f0-9]{32}$/.test(session)||!Number.isSafeInteger(expires)
      || expires>Date.now()+4*3600000+90000 || expires<=Date.now())return response('Bad session',400);
   await store.put('session',JSON.stringify({key,expires,session}));return response('OK')
  }
 }else if(!owner)return response('Sign in to this private site.',403);
 const entry=await store.get('session');
 if(!entry)return path==='/'?offline():response('Session unavailable',410);
 const {key,expires,session}=await entry.json();
 if(expires<=Date.now())return path==='/'?offline():response('Session expired',410);
 const prefix=session+'/';
 if(pc&&request.headers.get('x-pc-id')!==session)return response('Session changed',409);
 const probe=pc&&path==='/pc/probe'&&post;
 if(pc&&!probe){
  if(path==='/pc/next'&&!post){
   const list=await store.list({prefix:prefix+'q/',limit:16});
   return json(list.objects.map(o=>o.key.slice(-32)));
  }
  const id=path.match(/^\/pc\/job\/([0-9a-f]{32})$/)?.[1];
  if(!id)return response('Missing',404);
  if(!post){
   const job=await store.get(prefix+'q/'+id);
   if(!job)return response('Missing',404);
   await store.delete(prefix+'q/'+id);
   if(Date.now()-job.uploaded.getTime()>40000)return response('Expired',410);
   return response(job.body,200,binary)
  }
  const reply=await request.arrayBuffer();
  if(reply.byteLength<28||reply.byteLength>8000000)return response('Size',413);
  await store.put(prefix+'a/'+id,reply);return response('OK')
 }
 if(path==='/'&&!post){
  const app=await store.get('cockpit');
  return app?response(app.body,200,'text/html;charset=utf-8'):offline()
 }
 if(path==='/session'&&!post)return json({key,expires});
 if(path==='/reader.json'&&!post){
  const reader=await store.get('reader');
  return reader?response(reader.body,200,'application/json'):response('Reader unavailable',404)
 }
 if(!probe&&(path!=='/jobs'||!post))return response('Missing',404);
 if((!probe&&request.headers.get('origin')!==url.origin)||request.headers.get('content-type')!==binary
    ||length>4200000)return response('Invalid job',400);
 const packet=await request.arrayBuffer();
 if(packet.byteLength<94||packet.byteLength>4200000)return response('Invalid packet',400);
 const id=crypto.randomUUID().replaceAll('-','');
 const req=prefix+'q/'+id,ans=prefix+'a/'+id;
 await store.put(req,packet);
 try{
  for(let j=0;j<40;j++){
   await wait(j<6?400:j<16?900:2000);
   const item=await store.get(ans);
   if(item)return response(await item.arrayBuffer(),200,binary)
  }
  return response('PC offline or busy. Check your conversation before resending.',504)
 }finally{await store.delete([req,ans])}
}
export default {async fetch(request,env){
 try{return await route(request,env)}
 catch{return response('Private session unavailable.',503)}
}};
