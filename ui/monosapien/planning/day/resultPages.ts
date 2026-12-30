// Filter the full set of summaries. Only the visible page needs controls,
// icons or DOM nodes. Source indexes remain stable across search and paging.
export const pageSize=16;
export function resultPages(list:HTMLElement,labels:string[],render:(index:number)=>string){
 const terms=labels.map(label=>label.toLocaleLowerCase());
 let results:number[]=[],start=0;
 function controls(){
  const nav=document.createElement('div');
  nav.className='recordPages';
  nav.innerHTML='<button type="button" aria-label="Previous results">Previous</button><span role="status"></span><button type="button" aria-label="Next results">Next</button>';
  nav.querySelectorAll('button').forEach((button,i)=>button.onclick=()=>{
   list.dataset.pageTurn=i?'next':'back';
   start+=i?pageSize:-pageSize;
   show();
   const next=above.querySelectorAll('button');
   (next[i].disabled?next[1-i]:next[i]).focus({preventScroll:true});
   above.scrollIntoView({block:'nearest',behavior:'instant'})
  });
  return nav
 }
 const above=controls(),below=controls();
 list.before(above);list.after(below);
 below.querySelector('span')!.removeAttribute('role');
 function show(){
  const count=results.length,end=Math.min(count,start+pageSize);
  for(const bar of [above,below]){
   bar.hidden=count<=pageSize;
   const buttons=bar.querySelectorAll('button');
   buttons[0].disabled=!start;buttons[1].disabled=end>=count;
   bar.querySelector('span')!.textContent=(start+1)+'–'+end+' of '+count
  }
  list.innerHTML=results.slice(start,end).map(render).join('');
  list.querySelectorAll<HTMLElement>('b').forEach(title=>title.title=title.textContent||'')
 }
 return (query='',matches:(index:number)=>boolean=()=>true)=>{
  const term=query.trim().toLocaleLowerCase();
  delete list.dataset.pageTurn;
  results=[];start=0;
  terms.forEach((label,i)=>{if(label.includes(term)&&matches(i))results.push(i)});
  show();
  return results.length
 }
}
