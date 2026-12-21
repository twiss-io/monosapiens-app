import type embedded from './pack.json';
import workerText from './worker.js?raw';
import apache from './LICENSE.txt?raw';
import notice from './NOTICE.txt?raw';

export type Card = {name:string; company:string; role:string; email:string; phone:string; website:string; raw:string};

// Unpack only when the person chooses a real photograph.
async function unzip(payload:string) {
  const bin = atob(payload);
  const bytes = new Uint8Array(bin.length);
  for(let i=0;i<bytes.length;i++) bytes[i] = bin.charCodeAt(i);
  return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}

async function raster(file:File) {
  const source = await createImageBitmap(file,{imageOrientation:'from-image'});
  const scale = Math.min(2,1600/Math.max(source.width,source.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(source.width*scale);
  canvas.height = Math.round(source.height*scale);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = 'white';
  ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source,0,0,canvas.width,canvas.height);
  source.close();
  // Convert to monochrome, flipping dark stock to light to aid line detection.
  const raw = ctx.getImageData(0,0,canvas.width,canvas.height);
  const a = raw.data;
  let avg = 0;
  for (let i=0; i<a.length; i+=64) avg+=a[i+1];
  const dark = avg*64/a.length < 105;
  for(let i=0;i<a.length;i+=4){
    const v = (.299*a[i]+.587*a[i+1]+.114*a[i+2]-128)*1.18;
    a[i]=a[i+1]=a[i+2]=128+(dark?-v:v);
  }
  ctx.putImageData(raw,0,0);
  const blob = await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('Image conversion failed.')),'image/png'));
  return blob.arrayBuffer();
}

export function parseCard(source:string):Card {
  const raw=source.replace(/\r/g,'').replace(/\n{2,}/g,'\n').trim().slice(0,4096);
  const email = raw.replace(/[ \t]*@[ \t]*/g,'@').match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i)?.[0]??'';
  const website = raw.replace(/[a-z0-9._%+-]+\s*@\s*[a-z0-9.-]+/gi,'').match(/\b(?:https?:\/\/)?(?:www\.)?(?:[a-z0-9\-]+\.)+(?:co\.uk|com\.sg|com|sg|io|ai|co|hk|uk|my|org|net|me|tech|xyz|dev|au|in|us|asia|example|id|ph|cn|tw|jp|de|fr|ch|app|design|group|global|finance|solutions|tv|us|biz|studio)\b(?:\/[^\s]*)?/i)?.[0]??'';
  const phone = (raw.match(/(?:\+?\(?\d[\d \t().-]{5,}\d)/g)??[]).find(m=>{const len=m.replace(/\D/g,'').length; return len>=7&&len<=15})??'';
  const rolePattern=/\b(?:[cC][efomtpri][oO]|chief|founder|owner|cofounder|director|head|lead|partner|principal|chair(?:man|person|woman)?|executive|business development|president|vp|marketing|sales|engineer|architect|manager|consultant|officer|designer|realtor|developer|advisor|adviser|lawyer|accountant|associate|broker|agent|specialist|representative|analyst|strategist|scientist|producer|recruiter|professor|physician|coordinator)\b/i;
  const companyPattern=/\b(?:pte|ltd|inc|limited|llc|llp|plc|partners|capital|systems|solutions|global|group|consulting|enterprises|asia|creatives|ventures|international|technologies|labs|holdings|associates|industries|studio|design|digital|media|advisory|company|corp|corporation|investments|bank|services)\b/i;
  const normal=(s:string)=>s.toLowerCase().replace(/[^a-z]/g,'');
  const companyHint=normal((email.split('@')[1]||website.replace(/^(?:https?:\/\/)?(?:www\.)?/i,'')).split('.')[0]);
  const username=normal(email.split('@')[0]);
  const lines=raw.split(/\n|\s+[|•·]\s+/).map(l=>l.replace(/^[^a-zA-ZÀ-ÿ0-9]+/,'').replace(/^(?:name|company|role|position|title)\s*:\s*/i,'').trim()).filter(l=>
    l.length>1&&l.length<82&&!/[@:]|\d{3}|^www\.|\b(?:e?mail|address|mobile|office|fax|tel|website|phone|street|ave|floor|road|building|postal|district|www)\b/i.test(l)&&l!==website);
  const role=lines.find(l=>rolePattern.test(l)&&!/\b(?:pte|ltd|llc|inc)\b/i.test(l))??'';
  const candidates=lines.filter(l=>l!==role);
  const matches=(line:string,hint:string)=>hint.length>=3&&normal(line).length>=3&&(normal(line).includes(hint)||hint.includes(normal(line)));
  let company=candidates.find(l=>matches(l,companyHint))??candidates.find(l=>companyPattern.test(l))??'';
  const names=candidates.filter(l=>l!==company&&l.length<=50&&!/\d/.test(l)&&l.split(/\s+/).length<=6);
  const name=names.find(l=>matches(l,username))??names.find(l=>l.includes(' '))??names[0]??'';
  if(!company)company=candidates.find(l=>l!==name&&!rolePattern.test(l))??'';
  return {name,company,role,email,phone,website,raw};
}

export async function readImageText(file:File):Promise<string> {
  // The standalone file embeds everything. On the hosted preview only the
  // reader is downloaded on demand. A photograph never leaves this device.
  if(!import.meta.env.HOSTED&&document.readyState==='loading')await new Promise(resolve=>document.addEventListener('DOMContentLoaded',resolve,{once:true}));
  const pack:typeof embedded=import.meta.env.HOSTED
    ? await window.fetch('./reader.json').then(r=>{if(!r.ok)throw Error('Could not load the card reader.');return r.json()})
    : JSON.parse(document.getElementById('readerData')!.textContent!);
  const [card,english,core] = await Promise.all([raster(file),unzip(pack.english),unzip(pack.code)]);
  const url=URL.createObjectURL(new Blob(['/*\n',notice,apache,'\n*/\n',core,'\n',workerText],{type:'text/javascript'}));
  let worker:Worker|undefined, timer:number|undefined;
  try {
    worker = new Worker(url);
    const ocr=worker;
    const text = await new Promise<string>((resolve,reject)=>{
      timer=window.setTimeout(()=>reject(Error('Reading the card took too long.')),35000);
      ocr.onerror=e=>reject(Error(e.message||'Could not start card reader.'));
      ocr.onmessage=({data})=>data.error?reject(Error(data.error)):resolve(data.text);
      ocr.postMessage({english,card},[english,card]);
    });
    return text.trim();
  } finally {
    window.clearTimeout(timer);
    worker?.terminate();
    URL.revokeObjectURL(url);
  }
}

export async function scanCard(file:File):Promise<Card> {
  const info=parseCard(await readImageText(file));
  if(!info.email&&!info.phone&&!info.website&&(!info.name||(!info.company&&!info.role)))throw Error('No contact details detected.');
  return info;
}
