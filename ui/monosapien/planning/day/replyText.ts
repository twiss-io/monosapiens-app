/// <reference path="../../cockpit/node_modules/vite/client.d.ts" />
import styles from './replyText.css?inline';

const escape=(s:string)=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
 .replaceAll('"','&quot;').replaceAll("'","&#39;");

// Only fixed tags are introduced after escaping. URLs, image syntax and
// embedded HTML stay ordinary text, including inside emphasis and code.
function inline(line:string){
 return escape(line).replace(/`([^`]+)`|\*\*([^*]+)\*\*|\*([^*]+)\*/g,(raw,code,bold,italic)=>{
  if(code)return '<code>'+code+'</code>';
  if(bold)return '<strong>'+bold+'</strong>';
  return italic.trim()===italic?'<em>'+italic+'</em>':raw
 })
}

// Render into a .replyProse container. The caller retains the original
// text for copying, narration and history.
export function replyText(text:string):string{
 if(typeof document!=='undefined'&&!document.getElementById('replyProseStyle')){
  const style=document.createElement('style');
  style.id='replyProseStyle';style.textContent=styles;document.head.append(style)
 }
 const blocks:string[]=[],lines=String(text??'').replace(/\r\n?/g,'\n').split('\n');
 const paragraph:string[]=[];
 let list:''|'ul'|'ol'='';
 function flush(){
  if(list){blocks.push('</li></'+list+'>');list=''}
  if(paragraph.length){
   blocks.push('<p dir="auto">'+paragraph.join('<br>')+'</p>');
   paragraph.length=0
  }
 }
 for(let i=0;i<lines.length;i++){
  const line=lines[i];
  if(!line.trim()){flush();continue}
  const fence=line.match(/^ {0,3}(`{3,}|~{3,})/);
  if(fence){
   flush();
   const start=++i;
   for(;i<lines.length;i++){
    const end=lines[i].match(/^ {0,3}(`{3,}|~{3,})\s*$/);
    if(end?.[1].startsWith(fence[1]))break
   }
   blocks.push('<pre dir="ltr"><code>'+escape(lines.slice(start,i).join('\n'))+'</code></pre>');
   continue
  }
  const heading=line.match(/^ {0,3}(#{1,6})\s+(.+)/);
  if(heading){
   flush();
   // The enclosing conversation already has a page title and section title.
   const tag='h'+Math.min(6,heading[1].length+2);
   blocks.push('<'+tag+' dir="auto">'+inline(heading[2])+'</'+tag+'>');
   continue
  }
  const item=line.match(/^\s*(?:[-+*•]|(\d{1,9})[.)])\s+(.+)/);
  if(item){
   const kind=item[1]?'ol':'ul';
   if(list!==kind){
    flush();list=kind;
    const start=item[1]&&Number(item[1])!==1?' start="'+Number(item[1])+'"':'';
    blocks.push('<'+kind+' dir="auto"'+start+'>')
   }else blocks.push('</li>');
   blocks.push('<li dir="auto">'+inline(item[2]));
   continue
  }
  if(list&&/^\s/.test(line)){blocks.push('<br>'+inline(line.trimStart()));continue}
  if(list)flush();
  paragraph.push(inline(line))
 }
 flush();
 return blocks.join('')
}
