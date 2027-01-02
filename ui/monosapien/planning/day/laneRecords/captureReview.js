// Plain DOM only: spoken text must never be interpreted as markup.
import {reviseDraft} from './companyFlow.js'
export function captureReview(parent,{records,actions},error,stop){
 const add=(target,tag,text)=>{
   const n=document.createElement(tag)
   if(text)n.textContent=text
   target.append(n);return n
 }
 const root=add(parent,'div');root.className='companyReview'
 root.style.cssText='display:grid;gap:10px;text-align:left;overflow-wrap:anywhere;min-width:0'
 const controls=[]
 for(const row of records||[]){
   const title=add(root,'details')
   title.style.cssText='border:1px solid #ecf3fa2b;padding:11px 13px;border-radius:15px;background:#15171970;font-size:13px;line-height:1.45'
   const closed=add(title,'summary')
   closed.style.cursor='pointer'
   const redraw=()=>{
     closed.textContent=[row.pillar,row.title,...['company','location','year','role','review'].map(k=>row.fields[k]).filter(v=>v&&!row.title.toLowerCase().includes(v.toLowerCase()))].join(' · ')
   }
   redraw()
   let titleText=row.title
   const initial={...row.fields},source={...row.fields},note=row.text
   for(const [key,label] of [['title','Title'],['company','Company'],['location','City or region'],['role','Role'],['year','Year'],...(row.pillar==='Work'?[['review','Review on']]:[])]){
     const wrap=add(title,'label',label)
     wrap.style.cssText='display:block;color:var(--pt-accent);margin-top:10px'
     const input=add(wrap,'input');input.type=key==='review'?'date':'text'
     input.value=key==='title'?row.title:row.fields[key]||''
     input.name=key;input.required=['title','company'].includes(key)
     input.maxLength=key==='title'?320:160
     if(key==='year'){input.pattern='[1-9][0-9]{3}';input.maxLength=4;input.inputMode='numeric'}
     input.style.cssText='display:block;min-width:0;width:100%;font:inherit;height:37px;background:#100f0f80;color:var(--pt-white);border:1px solid #e2e9f050;padding:6px 9px;border-radius:9px'
     controls.push(input)
     input.onfocus=stop
     input.oninput=()=>{
       const val=input.value.trim()
       if(key==='title'){
         row.title=titleText=val
         for(const k of Object.keys(initial))initial[k]=row.fields[k]
       }
       else{
         if(val)row.fields[key]=val;else delete row.fields[key]
         row.title=reviseDraft(titleText,initial,row.fields)
         row.text=reviseDraft(note,source,row.fields)
         title.querySelector('[name=title]').value=row.title
       }
       input.setCustomValidity(input.required&&!val?'Fill in this field.':'')
       redraw()
     }
   }
   title.ontoggle=()=>{if(title.open)stop()}
 }
 const buttons=add(root,'div');buttons.style.cssText='display:flex;gap:7px;flex-wrap:wrap'
 for(const [index,[text,run]] of (actions||[]).entries()){
   const button=add(buttons,'button',text);button.type='button'
   button.style.cssText='min-height:37px;border-radius:22px;padding:7px 15px;font:inherit;font-size:13px;border:1px solid #ebf1f842;cursor:pointer;'+(index===0?'background:var(--pt-face);color:var(--pt-ink)':'background:#191b1e;color:var(--pt-white)')
   button.onclick=async e=>{
     e.stopPropagation();stop()
     if(text==='Save'){
       const bad=controls.find(input=>!input.checkValidity())
       if(bad){bad.closest('details').open=true;bad.reportValidity();return}
     }
     button.disabled=true
     try{await run()}catch(e){error(e.message)}finally{button.disabled=false}
   }
 }
 return root
}
