import {icon} from './craft';

type Row={name?:string,title?:string,type?:string,id:string};
type Note={id:string,title:string};
const pageSize=3;

// Keep a long goal available in place without pushing all the activity
// below it off screen. Escape both representations, including the excerpt.
export function goalText(value:string,escape:(text:string)=>string){
 const text=String(value);
 const excerpt=Array.from(text).slice(0,92).join('');
 if(text===excerpt)return escape(text);
 return '<details class="psLongGoal"><summary><span>'+escape(excerpt)+'…</span>'+
  '<span>Read full goal</span><span>Collapse goal</span></summary>'+escape(text)+'</details>'
}

// The pillar API provides names and titles, not timestamps or note bodies.
// Keep the server's order and search both lists, including off-page rows.
export function mountPillarHistory(root:HTMLElement,entries:Row[],notes:Note[],
 renderRecord:(row:Row)=>string,renderNote:(row:Note)=>string){
 const host=root.querySelector<HTMLElement>('.psActivity')!;
 const search=document.createElement('input');
 search.type='search';search.className='psFind';search.autocomplete='off';
 search.placeholder='Find a record or note';
 search.setAttribute('aria-label','Search record names, types and note titles');
 host.append(search);
 function group<T extends Row>(label:string,rows:T[],render:(row:T)=>string){
  const section=document.createElement('div');
  section.className=label==='Notes'?'psNotes':'psFiled';
  section.innerHTML='<div class="psRange"><h3 aria-live="polite"></h3>'+
   '<button type="button" aria-label="Previous '+label.toLowerCase()+'">'+icon('left',16)+'</button>'+
   '<button type="button" aria-label="Next '+label.toLowerCase()+'">'+icon('chev',16)+'</button></div><div></div>';
  host.append(section);
  const heading=section.querySelector('h3')!;
  const [prev,next]=section.querySelectorAll('button');
  const list=section.lastElementChild!;
  // recLink registers a navigation callback. Reuse it across searches.
  const cache=new WeakMap<T,string>();
  let start=0,found:T[]=[];
  function paint(){
   const end=Math.min(start+pageSize,found.length);
   section.hidden=!end;
   const count=document.createElement('span');
   count.textContent=(found.length>pageSize?(start+1)+'–'+end+' of ':'')+found.length;
   heading.replaceChildren(label+' ',count);
   prev.hidden=next.hidden=found.length<=pageSize;
   prev.disabled=!start;next.disabled=end===found.length;
   list.innerHTML=found.slice(start,end).map(row=>{
    if(!cache.has(row))cache.set(row,render(row));
    return cache.get(row)
   }).join('')
   if(label==='Records')list.querySelectorAll('.item').forEach((el,i)=>{
    const type=found[start+i]?.type;
    const glyph=type==='person'?'chat':type==='credential'||type==='skill'?'star':type==='goal'?'rise':type==='habit'||type==='task'?'check':type==='event'?'calendar':type==='activity'?'time':'note';
    el.insertAdjacentHTML('afterbegin',icon(glyph,17))
   });
   list.querySelectorAll<HTMLElement>('.item b').forEach(title=>title.title=title.textContent||'')
  }
  prev.onclick=()=>{list.setAttribute('data-page-turn','back');start-=pageSize;paint()};
  next.onclick=()=>{list.setAttribute('data-page-turn','next');start+=pageSize;paint()};
  return (term:string)=>{
   found=term?rows.filter(row=>[row.title,row.name,row.type?.replaceAll('_',' ')].some(v=>v?.toLowerCase().includes(term))):rows;
   list.removeAttribute('data-page-turn');start=0;paint();
   return found.length
  }
 }
 const saved=notes.slice();
 const records=group('Records',entries,renderRecord),personal=group('Notes',saved,renderNote);
 const empty=document.createElement('p');
 empty.className='psLine';empty.setAttribute('role','status');empty.textContent='No matching titles. Try another word.';
 host.append(empty);
 function filter(){
  search.hidden=entries.length<=pageSize&&saved.length<=pageSize;
  const term=search.value.trim().toLowerCase();
  const total=records(term)+personal(term);
  empty.hidden=!term||total>0
 }
 search.oninput=filter;
 search.onkeydown=e=>{
  if(e.key==='Escape'&&search.value&&!e.isComposing){e.preventDefault();search.value='';filter()}
 };
 filter();
 return (note:Note)=>{
  host.querySelector('.psEmpty')?.remove();
  saved.unshift(note);
  search.value='';filter()
 }
}
