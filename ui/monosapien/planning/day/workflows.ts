import {assistant} from './assistantIdentity';
import {icon} from './craft';
import {replyText} from './replyText';
import {historyText} from './historyText';
import {calendarBounds} from './dayContext';
import {localDates} from './dailyInsight';
import {focusChat,mainComposer, type MainChat, type Message} from './mainChat';

type Context = {
  api:(path:string,method?:string,body?:object)=>Promise<any>
  show:(title:string,html:string,tag:string,cls:string)=>void
  escape:(v:string)=>string
  btn:(key:string,html:string,cls:string,label?:string,extra?:string)=>string
  handle:(key:string)=>void
  compose?:(input:string)=>void
  refresh:()=>unknown
  isTrial:()=>boolean
  isRemote:()=>boolean
  isNative:()=>boolean
  profileZone?:()=>string|undefined
  chat:MainChat
  main?:unknown; item?:unknown; small?:unknown; tone?:unknown; filed?:unknown
};
type Go=()=>void;
type Fields=Record<string,string>;
type Task={id:number,text:string,done:boolean,project?:string,tags?:string[],star?:boolean};
type Project={id:number,name:string,status:string,notes:string[],tag:string,tasks:Task[]};
type Portfolio={version:string,projects:Project[]};
type Venture={name:string,subtitle:string,items:string[]};
type Business={version:string,ventures:Venture[]};
type Job={id:string,name:string,prompt:string,script?:string,schedule:string,schedule_words:string,enabled:boolean,
  deliver:string,last_run_at?:string,next_run_at?:string,last_status?:string,last_error?:string,skills?:string[],preset?:Partial<Fields>};
import {chatDirectory,chatTimestamp,jumpToChatMessage,type ChatIndex,type ChatTarget,type Topic} from './chatDirectory';
type Entry={id:string,title:string,start:string,end:string,all_day:boolean,location?:string,description?:string,version?:string};
const PROJECTS='/api/vault/projects',TASKS='/api/vault/tasks',BUSINESS='/api/vault/business';
const CAL='/api/calendar',JOBS='/api/automations',CHATS='/api/chats';
const stages:Fields={todo:'To do',doing:'In progress',done:'Done'};
const days:Fields={sun:'Sunday',mon:'Monday',tue:'Tuesday',wed:'Wednesday',thu:'Thursday',fri:'Friday',sat:'Saturday'};
const pad=(n:number)=>String(n).padStart(2,'0');
const lines=(s:string)=>s.split('\n').map(t=>t.trim()).filter(Boolean);
const count=(n:number,word:string)=>n+' '+word+(n===1?'':'s');
const when=(value?:string|number)=>{
  if(!value)return '';
  const d=new Date(typeof value==='number'&&value<1e12?value*1000:value);
  return Number.isFinite(d.valueOf())?d.toLocaleString('en-GB',{dateStyle:'medium',timeStyle:'short'}):'';
};
const date=(d:Date)=>[d.getFullYear(),pad(d.getMonth()+1),pad(d.getDate())].join('-');
const clock=(d:Date)=>pad(d.getHours())+':'+pad(d.getMinutes());
const shift=(d:Date,n:number)=>new Date(d.getFullYear(),d.getMonth(),d.getDate()+n);
function offset(d:Date){
  const mins=-d.getTimezoneOffset();
  return (mins<0?'-':'+')+pad(Math.floor(Math.abs(mins)/60))+':'+pad(Math.abs(mins)%60);
}
function timestamp(d:Date){return date(d)+'T'+clock(d)+':00'+offset(d)}
function path(base:string,id:string|number){
  const value=String(id??'');
  if(!value||value==='.'||value==='..')throw Error('This record has no usable ID. Reopen the list.');
  return base+'/'+encodeURIComponent(value);
}
function presetFor(job?:Job):Partial<Fields>{
  if(job?.preset?.kind)return job.preset;
  if(!job)return {kind:'daily',time:'09:00'};
  const expr=String(job.schedule||'').trim();
  const m=expr.match(/^(\d+) (\d+) \* \* (\*|1-5|[0-6])$/);
  if(m)return {time:pad(+m[2])+':'+pad(+m[1]),kind:m[3]==='*'?'daily':m[3]==='1-5'?'weekdays':'weekly',day:Object.keys(days)[+m[3]]};
  const minutes=expr.match(/^\*\/(\d+) \* \* \* \*$/);
  const hours=expr.match(/^0 \*\/(\d+) \* \* \*$/);
  if(minutes||hours)return {kind:'every',minutes:minutes?.[1]||String(Number(hours?.[1])*60)};
  return {kind:'cron',expr};
}

export function makeWorkflows({api,show,escape,btn,refresh,handle,compose,isTrial,isRemote,isNative,profileZone,chat}:Context){
  const e=(v:unknown)=>escape(String(v??''));
  const local=()=>isTrial()||(isRemote()&&!isNative());
  const actions=new Map<string,Go>();
  let serial=0;
  const on=(fn:Go)=>{const k='wf-'+(++serial);actions.set(k,fn);return k};
  const button=(text:string,fn:Go,glyph='',cls='wfChip')=>btn(on(fn),(glyph?icon(glyph,16):'')+e(text),cls);
  const plus=(text:string,fn:Go)=>button(text,fn,'plus','wfChip wfAdd');
  const del=(fn:Go)=>button('Delete',fn,'','wfDanger');
  const ask=(question:string)=>compose?button('Ask Monosapiens',()=>compose(question),'pen'):'';
  const row=(title:string,sub:string,fn:Go,lead='',extra='')=>btn(on(fn),lead+'<span><b>'+e(title)+'</b><small>'+e(sub)+'</small>'+extra+'</span>'+icon('chev',16),'wfRow');
  const label=(s:string)=>'<h3>'+e(s)+'</h3>';
  const hint=(s:string)=>'<p class="wfHint">'+e(s)+'</p>';
  const empty=(s:string,glyph='star')=>'<div class="wfEmpty">'+icon(glyph,24)+hint(s)+'</div>';
  const bar=(...items:string[])=>'<div class="wfBar">'+items.join('')+'</div>';
  const plate=(s:string)=>'<div class="wfPlate">'+s+'</div>';
  const bullets=(xs:string[])=>xs.length?'<ul>'+xs.map(x=>'<li>'+e(x)+'</li>').join('')+'</ul>':'';
  const input=(name:string,title:string,v='',type='text',extra='')=>'<label>'+e(title)+'<input type="'+type+'" name="'+name+'" value="'+e(v)+'" '+extra+'></label>';
  const area=(name:string,title:string,v='',extra='')=>'<label>'+e(title)+'<textarea rows="4" name="'+name+'" '+extra+'>\n'+e(v)+'</textarea></label>';
  const select=(name:string,title:string,opts:Fields,v='')=>'<label>'+e(title)+'<select name="'+name+'">'+Object.entries(opts)
    .map(([k,t])=>'<option value="'+e(k)+'"'+(k===v?' selected':'')+'>'+e(t)+'</option>').join('')+'</select></label>';
  const pair=(a:string,b:string)=>'<div class="wfPair">'+a+b+'</div>';
  const home=()=>handle('tools-all');
  const current=()=>document.querySelector<HTMLElement>('#dialog .wfBody')!;
  // Form values stay in this sheet only. Main chat already mirrors its
  // composer on Overview, so leaving that conversation needs no prompt.
  const drafts=new WeakMap<HTMLElement,()=>boolean>();
  const dirty=()=>drafts.get(current())?.()??false;
  const saving=()=>current()?.getAttribute('aria-busy')==='true';
  const canLeave=()=>!saving()&&(!dirty()||window.confirm('Discard these unsaved changes? Choose Cancel to keep editing.'));
  const message=(err:unknown)=>err instanceof Error?err.message:'Unable to complete that request.';
  function error(root:HTMLElement,err:unknown){
    const output=root.querySelector<HTMLElement>('[role=alert]')!;
    output.textContent=message(err);
    output.scrollIntoView({block:'nearest'});
  }
  // Each screen owns its callbacks. Replacing the body invalidates pending reads and writes.
  function page(title:string,back:Go,body:()=>string,tag='Workspace',backText='Back'){
    actions.clear();
    const html='<div class="wfBody"'+(back===home?'':' data-subpage')+'>'+bar(button(back===home?'All tools':backText,back,'left','wfBack'),'<span role="status"></span>')+
      body()+'<div role="alert"></div></div>';
    const old=current();
    if(old){
      const sheet=old.closest<HTMLElement>('.sheet')!;
      sheet.querySelector('#sheetTitle')!.textContent=title;
      sheet.querySelector('.eyebrow')!.textContent=tag;
      old.outerHTML=html;
      sheet.scrollTop=0;
      const head=sheet.querySelector<HTMLElement>('#sheetTitle')!;
      head.tabIndex=-1;head.focus({preventScroll:true});
    }else show(e(title),html,e(tag),'wfSheet');
    return current();
  }
  function read<T>(title:string,get:()=>Promise<T>,render:(data:T)=>void,back:Go=home){
    const root=page(title,back,()=>'<div class="wfLoading" role="status">Loading…</div>');
    void get().then(data=>{
      if(!root.isConnected)return;
      const notice=root.querySelector<HTMLElement>('[role=status]')!.textContent;
      render(data);
      const status=current()?.querySelector<HTMLElement>('[role=status]');
      if(status&&notice)status.textContent=notice;
    }).catch(err=>{
      if(!root.isConnected)return;
      const retry=page(title,back,()=>button('Try again',()=>read(title,get,render,back),'reset'));
      error(retry,err);
    });
  }
  async function write<T>(save:()=>Promise<T>,next:(result:T)=>void,progress='Saving…',notice='Saved'){
    const root=current();
    if(!root||root.getAttribute('aria-busy')==='true')return;
    root.setAttribute('aria-busy','true');
    const close=root.closest('.sheet')?.querySelector<HTMLButtonElement>('.sheetTop [data-act=close]');
    if(close)close.disabled=true;
    const status=root.querySelector<HTMLElement>('[role=status]')!;
    const controls=root.querySelectorAll<HTMLInputElement>('button:enabled,input:enabled,textarea:enabled,select:enabled');
    controls.forEach(c=>c.disabled=true);
    root.querySelector<HTMLElement>('[role=alert]')!.textContent='';
    status.textContent=progress;
    try{
      const result=await save();
      if(root.isConnected){
        next(result);
        const feedback=current()?.querySelector<HTMLElement>('[role=status]');
        if(feedback)feedback.textContent=notice;
      }
      void refresh();
    }catch(err){
      if(root.isConnected){
        controls.forEach(c=>c.disabled=false);
        status.textContent='';root.removeAttribute('aria-busy');error(root,err);
      }
    }finally{if(close?.isConnected)close.disabled=false}
  }
  function confirm(title:string,body:string,choice:string,cancel:Go,yes:Go,danger=true){
    page(title,cancel,()=>plate(hint(body))+bar(button('Cancel',cancel),button(choice,yes,'',danger?'wfChip wfDelete':'wfChip wfAdd')),'Please confirm');
  }
  // These creates do not carry a stable request ID. A server may finish
  // after a lost reply, so require a deliberate second submit on this form.
  const uncertain=new WeakMap<HTMLElement,string>();
  async function create(url:string,body:object,what:string){
    const root=current();
    try{return await api(url,'POST',body)}
    catch(err){
      if(root?.isConnected)uncertain.set(root,what);
      throw err
    }
  }
  function bind(root:HTMLElement,submit:(fields:Fields)=>void){
    const form=root.querySelector('form')!;
    const snapshot=()=>JSON.stringify(Array.from(form.elements)
      .filter((v):v is HTMLInputElement|HTMLSelectElement|HTMLTextAreaElement=>v.matches('input,textarea,select'))
      .map(v=>[v.name,v.type==='checkbox'||v.type==='radio'?(v as HTMLInputElement).checked:v.value]));
    const baseline=snapshot();
    drafts.set(root,()=>snapshot()!==baseline);
    form.onsubmit=ev=>{
      ev.preventDefault();
      const pending=uncertain.get(root);
      if(pending&&!window.confirm('The previous request may have gone through. Try again and risk a duplicate '+pending+'?'))return;
      const f:Fields={};
      new FormData(form).forEach((v,k)=>{f[k]=String(v).trim()});
      submit(f);
    };
    return form;
  }
  function editor(title:string,back:Go,fields:string,save:(f:Fields)=>Promise<unknown>,after:Go,submit='Save changes'){
    const root=page(title,back,()=>'<form>'+fields+'<button type="submit" class="metal">'+e(submit)+icon('tick',17)+'</button></form>','Workspace');
    return bind(root,f=>void write(()=>save(f),after));
  }
  function sync(form:HTMLFormElement,key:string,toggle:(value:string)=>Fields){
    const control=form.elements.namedItem(key) as HTMLInputElement;
    const run=()=>{
      const values=toggle(control.type==='checkbox'?(control.checked?'yes':''):control.value);
      for(const [name,visible] of Object.entries(values)){
        const el=form.elements.namedItem(name) as HTMLInputElement;
        el.disabled=!visible;el.closest('label')!.hidden=!visible;
      }
    };
    control.onchange=run;run();
  }

  function calendar(selected?:Date,mode='month',focusDay=false){
    const zone=(isNative()&&profileZone?.())||Intl.DateTimeFormat().resolvedOptions().timeZone;
    const isoDate=localDates(zone);
    const todayDate=()=>new Date(isoDate(new Date())+'T12:00:00');
    const profileTime=(value:string)=>new Intl.DateTimeFormat('en-GB',{timeZone:zone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(value));
    selected??=todayDate();
    const year=selected.getFullYear(),month=selected.getMonth();
    const first=new Date(year,month,1);
    const start=shift(first,-((first.getDay()+6)%7));
    const end=shift(start,42);
    const load=()=>calendar(selected,mode);
    const boundary=(d:Date)=>isNative()?calendarBounds(d,zone,date(d)).start.toISOString():timestamp(d);
    const query=new URLSearchParams({start:boundary(start),end:boundary(end)});
    read('Calendar',()=>api(CAL+'?'+query),({events,connected,source,editable}:{events:Entry[],connected:boolean,source?:string,editable?:boolean})=>{
      const windows=isNative()&&source==='windows-local',readOnly=windows&&(isRemote()||editable!==true);
      const planner=windows||local();
      const sourceLabel=windows?'Monosapiens calendar':planner?'Local planner':'Google Calendar';
      const origin=windows?(readOnly?'Read only here. Edit events on the Windows PC. ':'Saved on this PC only. ')+'No Google sync, invitations or alerts.':planner?'Local planner · Saved on this PC only':'Google Calendar';
      const eventClock=(value:string)=>windows?profileTime(value):clock(new Date(value));
      if(isNative()&&!windows){
        page('Calendar',home,()=>(
          connected?label('Calendar · Read only')+(events.map(ev=>plate('<strong>'+e(ev.title)+'</strong>'+hint(ev.start))).join('')||empty('No events in this period.','calendar')):
          empty('Google Calendar is disconnected on the Windows server.','calendar'))+
          hint('Save a follow-up as a task in your vault. Tasks here do not send calendar alerts.')+
          bar(button('My tasks',()=>handle('rec-tasks'),'check'),button('Add task',()=>handle('rec-addTask'),'plus'),button('Refresh',load,'reset')));
        return
      }
      if(!connected&&!planner){
        page('Calendar',home,()=>empty('Connect Google Calendar in the setup app on your Mac, then refresh this view.','calendar')+
          bar(button('Open setup on Mac',()=>void write(()=>api('/api/connections/open-setup','POST',{screen:'google'}),load,'Opening…','Setup requested'),'open'),
            button('Connections',()=>handle('cc-connections'),'chev'),button('Refresh',load,'reset')));
        return;
      }
      const entries=(d:Date)=>events.filter(ev=>{
        if(ev.all_day)return ev.start.slice(0,10)<=date(d)&&date(d)<(ev.end?.slice(0,10)||ev.start.slice(0,10)+'Z');
        if(windows)return isoDate(ev.start)===date(d);
        const time=+new Date(ev.start);
        return time<+shift(d,1)&&(+new Date(ev.end)||time+1)>+shift(d,0);
      }).sort((a,b)=>Number(b.all_day)-Number(a.all_day)||a.start.localeCompare(b.start));
      const pivot=(d:Date,view=mode,focus=false)=>{
        if(d.getMonth()!==month||d.getFullYear()!==year)return calendar(d,view,focus);
        selected=d;mode=view;draw(focus);
      };
      const step=(amount:number)=>pivot(mode==='month'?new Date(year,month+amount,1):shift(selected,7*amount));
      function draw(focus=false){
        const today=date(todayDate()),week=mode==='week';
        const monday=week?shift(selected,-((selected.getDay()+6)%7)):start;
        const length=week?7:(shift(start,35).getMonth()===month?42:35);
        const agenda=entries(selected);
        const root=page('Calendar',home,()=>{
          const grid=Array.from({length},(_,i)=>{
            const d=shift(monday,i),key=date(d),n=entries(d).length,active=key===date(selected);
            const name=d.toLocaleDateString('en-GB',{dateStyle:'full'})+', '+count(n,'event');
            return btn(on(()=>pivot(d,mode,true)),String(d.getDate())+'<i>'+'•'.repeat(Math.min(n,3))+'</i>',
              'wfDay'+(d.getMonth()!==month?' wfOutside':'')+(key===today?' wfToday':''),name,
              'aria-pressed="'+active+'" tabindex="'+(active?0:-1)+'"');
          }).join('');
          const period=selected.toLocaleDateString('en-GB',{month:'long',year:'numeric'});
          const nav=(dir:number)=>btn(on(()=>step(dir)),icon(dir===1?'chev':'left',17),'wfArrow',(dir===1?'Next ':'Previous ')+mode);
          const heading=selected.toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short'});
          return plate(bar(nav(-1),'<strong>'+period+'</strong>',nav(1))+
            '<div class="wfDates">'+'MTWTFSS'.split('').map(v=>'<span>'+v+'</span>').join('')+grid+'</div>'+
            bar(button('Today',()=>pivot(todayDate())),button(week?'Show month':'Show week',()=>pivot(selected,week?'month':'week'),'calendar')))+
            bar(label(heading),readOnly?'':plus('New event',()=>editEvent()))+
            (agenda.map(ev=>row(ev.title,[ev.all_day?'All day':eventClock(ev.start)+' – '+eventClock(ev.end),ev.location].filter(Boolean).join(' · '),()=>editEvent(ev),'<i class="wfPin"></i>')).join('')||
              empty('Your schedule is clear.','sun'))+
            hint(origin+' · '+zone);
        },sourceLabel);
        const dates=root.querySelector<HTMLElement>('.wfDates')!;
        dates.onkeydown=ev=>{
          const move:Record<string,number>={ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7};
          if(move[ev.key]){ev.preventDefault();pivot(shift(selected,move[ev.key]),mode,true)}
        };
        if(focus)dates.querySelector<HTMLButtonElement>('[aria-pressed=true]')?.focus({preventScroll:true});
      }
      function editEvent(ev?:Entry){
        const d=ev?(ev.all_day?ev.start.slice(0,10):windows?isoDate(ev.start):date(new Date(ev.start))):date(selected);
        if(readOnly){
          if(ev)page(ev.title,()=>draw(),()=>plate(hint(d+' · '+(ev.all_day?'All day':eventClock(ev.start)+' – '+eventClock(ev.end)))+
           (ev.location?hint(ev.location):'')+(ev.description?hint(ev.description):''))+hint(origin+' · '+zone),sourceLabel);
          return
        }
        const requestId=windows&&!ev?crypto.randomUUID():'';
        const from=ev&&!ev.all_day?new Date(ev.start):new Date(d+'T09:00');
        const to=ev&&!ev.all_day?new Date(ev.end):new Date(d+'T10:00');
        const spansDays=ev?.all_day&&ev.end?.slice(0,10)>date(shift(from,1));
        let destination=selected;
        const back=()=>draw();
        const remove=()=>confirm('Delete event?',ev!.title+' will be removed from '+(planner?'this planner.':'your Google Calendar.'),'Delete event',()=>editEvent(ev),
          ()=>void write(()=>api(path(CAL,ev!.id)+(windows?'?version='+encodeURIComponent(ev!.version||''):''),'DELETE'),load,'Deleting…','Deleted'));
        const form=editor(ev?'Edit event':'New event',back,input('title','Event',ev?.title,'text','required')+
          (spansDays?hint('This event spans multiple days. To keep that duration, edit it in Google Calendar. You can also switch to specific times below.'):'')+
          '<label class="wfToggle"><input name="all_day" type="checkbox" '+(ev?.all_day?'checked':'')+'>All day</label>'+
          pair(input('date','Starts on',d,'date','required'),input('endDate','Ends on',date(to),'date','required'))+
          pair(input('start','From',ev&&!ev.all_day?eventClock(ev.start):clock(from),'time','required'),input('end','Until',ev&&!ev.all_day?eventClock(ev.end):clock(to),'time','required'))+
          input('location','Location',ev?.location)+area('description','Notes',ev?.description)+
          hint(origin+' · '+zone),
          async f=>{
            if(!f.title)throw Error('Give this event a name.');
            if(windows){
              destination=new Date(f.date+'T12:00');
              const times=f.all_day?{all_day:true,date:f.date}:{all_day:false,start:f.date+'T'+f.start,end:f.date+'T'+f.end};
              const data={source:'windows-local',tz:zone,title:f.title,location:f.location,description:f.description,...times};
              return ev?api(path(CAL,ev.id),'PUT',{...data,version:ev.version}):api(CAL,'POST',{...data,request_id:requestId});
            }
            if(spansDays&&f.all_day)throw Error('Only single-day all-day events can be saved here.');
            const start=new Date(f.date+'T'+(f.start||'00:00')),end=new Date(f.endDate+'T'+f.end);
            if(!f.all_day&&!(end>start))throw Error('The event must end after it begins.');
            destination=start;
            const times=f.all_day?{all_day:true,date:f.date,tz:offset(start)}:{start:timestamp(start),end:timestamp(end)};
            const data={title:f.title,location:f.location,description:f.description,...times};
            return ev?api(path(CAL,ev.id),'PUT',{...data,original:ev}):create(CAL,data,'event');
          },()=>calendar(destination,mode),ev?'Save event':'Add event');
        if(ev)form.insertAdjacentHTML('afterend',del(remove));
        sync(form,'all_day',v=>({start:v?'':'on',end:v?'':'on',endDate:v||windows?'':'on'}));
        const begin=form.elements.namedItem('date') as HTMLInputElement,finish=form.elements.namedItem('endDate') as HTMLInputElement;
        let previous=begin.value;
        begin.onchange=()=>{if(previous===finish.value||finish.value<begin.value)finish.value=begin.value;previous=begin.value};
      }
      draw(focusDay);
    });
  }

  const tag=(s:string)=>s.replace(/[^\p{L}\p{N}_-]+/gu,'-').replace(/^-+|-+$/g,'');
  function ring(p:Project){
    const n=p.tasks.length,percent=n?Math.round(100*p.tasks.filter(t=>t.done).length/n):p.status==='done'?100:0;
    return '<span class="wfRing" style="--wf-fill:'+percent+'%"><span>'+percent+'%</span></span>';
  }
  const progress=(p:Project)=>p.tasks.length?p.tasks.filter(t=>t.done).length+' of '+count(p.tasks.length,'task')+' complete':'No tasks yet';
  function projects(open='',filter='all'){
    read('Projects',()=>api(PROJECTS),(data:Portfolio)=>{
      const all=data.projects;
      const list=()=>page('Projects',home,()=>{
        const visible=all.filter(p=>filter==='all'||filter===p.status);
        return bar(label(count(all.filter(p=>p.status!=='done').length,'open project')),plus('New project',()=>edit()))+
          '<div class="wfStages">'+Object.entries({all:'All',...stages}).map(([k,v])=>
            btn(on(()=>{filter=k;list()}),v,'wfStage','','aria-pressed="'+(k===filter)+'"')).join('')+'</div>'+
          (visible.map(p=>row(p.name,stages[p.status]+' · '+progress(p),()=>detail(p),ring(p),
            p.notes[0]?'<span class="wfTeaser">'+e(p.notes[0])+'</span>':'')).join('')||empty(all.length?'No projects in this stage.':'Create your first project and add a task.'))+
          bar(button('All tasks',()=>handle('rec-tasks'),'check'),button('Business',()=>business(),'chev'));
      });
      function detail(p:Project){
        const reload=()=>projects(p.name,filter);
        const remove=()=>confirm('Delete project?',p.name+' will be removed. Its tasks will stay in your task list.','Delete project',()=>detail(p),
          ()=>void write(()=>api(path(PROJECTS,p.id)+'?'+new URLSearchParams({version:data.version,expect:p.name}),'DELETE'),()=>projects(),'Deleting…','Deleted'));
        const task=async (t?:Task,title?:string)=>{
          if(!t&&!title)throw Error('Enter a task first.');
          const {tasks,version}:{tasks:Task[],version:string}=await api(TASKS);
          if(!t)return create(TASKS,{title,project:p.name,version},'task');
          const fresh=tasks.find(x=>x.id===t.id);
          if(!fresh||fresh.text!==t.text||fresh.done!==t.done||fresh.project!==t.project||
            fresh.star!==t.star||JSON.stringify(fresh.tags)!==JSON.stringify(t.tags))throw Error('This task changed. Reopen Projects for the latest version.');
          return api(path(TASKS,t.id),'PATCH',{done:!t.done,expect:t.text,version});
        };
        const root=page(p.name,list,()=>plate('<div class="wfMeter">'+ring(p)+'<div>'+label(stages[p.status])+hint(progress(p))+'</div></div>'+
          '<div class="wfStages">'+Object.entries(stages).map(([k,v])=>
            btn(on(()=>{if(k!==p.status)void write(()=>api(path(PROJECTS,p.id),'PATCH',{status:k,expect:p.name,version:data.version}),()=>projects(p.name))}),
              v,'wfStage','','aria-pressed="'+(k===p.status)+'"')).join('')+'</div>')+
          bar(label('Tasks'),button('Edit project',()=>edit(p),'edit'))+
          '<form class="wfInline">'+input('task','','','text','aria-label="New task" placeholder="Add a task…" required')+'<button aria-label="Add task" type="submit">'+icon('plus',18)+'</button></form>'+
          p.tasks.map(t=>btn(on(()=>void write(()=>task(t),reload)),'<i>'+(t.done?icon('tick',14):'')+'</i><span>'+e(t.text)+'</span>','wfTask','','aria-pressed="'+!!t.done+'"')).join('')+
          (p.notes.length?label('Updates')+bullets(p.notes):'')+bar(ask('What should I do next on '+p.name+'?'),del(remove)),'Projects','Projects');
        bind(root,f=>void write(()=>task(undefined,f.task),reload));
      }
      function edit(p?:Project){
        let name='';
        editor(p?'Edit project':'New project',p?()=>detail(p):list,
          input('name','Project name',p?.name,'text','required')+select('status','Stage',stages,p?.status)+area('notes','Updates · one per line',p?.notes.join('\n')),
          async f=>{
            name=f.name;
            if(!tag(name)||name.includes('|'))throw Error('Use a project name with letters or numbers and no vertical bars.');
            if(all.some(x=>x!==p&&(x.tag||tag(x.name))===tag(name)))throw Error('That project name is already in use.');
            const body={name,status:f.status,notes:lines(f.notes),version:data.version};
            return p?api(path(PROJECTS,p.id),'PATCH',{...body,expect:p.name}):api(PROJECTS,'POST',body);
          },()=>projects(name),p?'Save project':'Create project');
      }
      const selected=all.find(p=>p.name===open);
      if(selected)detail(selected);else list();
    });
  }

  function business(){
    read('Business',()=>api(BUSINESS),({ventures,version}:Business)=>{
      const monogram=(v:Venture)=>'<span class="wfMonogram">'+e(v.name.trim().split(/\s+/).slice(0,2).map(n=>n[0]).join('').toUpperCase())+'</span>';
      const list=()=>page('Business',home,()=>bar(label(count(ventures.length,'venture')),plus('Add venture',()=>edit()))+
        (ventures.map(v=>row(v.name,[v.subtitle,count(v.items.length,'unit')].filter(Boolean).join(' · '),()=>detail(v),monogram(v))).join('')||
          empty('Add a venture to organise its brands and business units.'))+
        bar(button('Projects',()=>projects(),'chev'),button('People',()=>handle('rec-people'),'chev')));
      const save=(values:Venture[])=>api(BUSINESS,'PUT',{ventures:values.map(({name,subtitle,items})=>({name,subtitle,items})),version});
      function edit(v?:Venture){
        editor(v?'Edit venture':'New venture',v?()=>detail(v):list,
          input('name','Name',v?.name,'text','required')+input('subtitle','What does it do?',v?.subtitle)+
          area('items','Brands and units · one per line',v?.items.join('\n')),
          async f=>{
            if(!f.name||f.name.includes('|'))throw Error('Enter a name without vertical bars.');
            const next={name:f.name,subtitle:f.subtitle,items:lines(f.items)};
            return save(v?ventures.map(x=>x===v?next:x):[...ventures,next]);
          },business,'Save venture');
      }
      function detail(v:Venture){
        const remove=()=>confirm('Delete venture?',v.name+' and its list of units will be removed. Your other records stay in the vault.','Delete venture',()=>detail(v),
          ()=>void write(()=>save(ventures.filter(x=>x!==v)),business,'Deleting…','Deleted'));
        const root=page(v.name,list,()=>plate(bar(monogram(v),button('Edit venture',()=>edit(v),'edit'))+
          (v.subtitle?hint(v.subtitle):'')+bullets(v.items))+
          label('Related records')+'<div class="wfMatches">'+hint('Looking for matching names…')+'</div>'+
          bar(ask('What should I know about '+v.name+' today?'),del(remove)),'Business','Business');
        // Only use the summary lists. Avoid opening every private contact in the vault.
        const normalize=(s:string)=>String(s).toLowerCase().replace(/[-_]/g,' ');
        const names=[v.name,...v.items.map(s=>s.split(/[:(]/)[0])].map(s=>normalize(s).trim()).filter(s=>s.length>=3);
        const hit=(s:string)=>names.some(n=>normalize(s).includes(n));
        void Promise.all([PROJECTS,TASKS,'/api/vault/people','/api/vault/notes'].map(endpoint=>api(endpoint).catch(()=>null))).then(([ps,ts,pp,ns])=>{
          if(!root.isConnected)return;
          const matches:Project[]=(ps?.projects||[]).filter((p:Project)=>hit([p.name,p.tag,...p.notes].join(' ')));
          type Person={id:string,name:string,orgs?:string[],company?:string};
          type Note={id:string,title:string};
          const tasks:Task[]=(ts?.tasks||[]).filter((t:Task)=>hit(t.text)||matches.some(p=>p.tag&&p.tag===t.project));
          const people:Person[]=(pp?.people||[]).filter((p:Person)=>hit([p.name,p.orgs,p.company].join(' ')));
          const notes:Note[]=(ns?.notes||[]).filter((n:Note)=>hit(n.title));
          const result=matches.map(p=>row(p.name,'Project · '+progress(p),()=>projects(p.name),ring(p))).join('')+
            tasks.map(t=>row(t.text,t.done?'Completed task':'Open task',()=>handle('rec-task-'+t.id),icon(t.done?'check':'time',18))).join('')+
            people.map(p=>row(p.name,'Contact',()=>handle('rec-person-'+p.id),icon('star',18))).join('')+
            notes.map(n=>row(n.title,'Note',()=>handle('rec-note-'+n.id),icon('note',18))).join('');
          root.querySelector('.wfMatches')!.innerHTML=(result||hint('No matching names in the available records.'))+
            (![ps,ts,pp,ns].every(Boolean)?hint('Some lists could not be checked.'):'');
        });
      }
      list();
    });
  }

  function automations(){
    const draft=local();
    const readonly=isNative();
    const state=(job:Job)=>draft?'Draft':job.enabled?'Active':'Paused';
    const delivery=(job:Job)=>job.deliver==='telegram'?'Telegram':'Dashboard';
    function words(job:Job){
      const p=job.preset;
      if(p?.kind==='daily')return 'Every day at '+p.time;
      if(p?.kind==='weekdays')return 'Weekdays at '+p.time;
      if(p?.kind==='weekly')return days[p.day||'mon']+' at '+p.time;
      if(p?.kind==='every')return 'Every '+count(Number(p.minutes),'minute');
      return p?.expr||job.schedule_words||job.schedule||'Schedule pending';
    }
    const disclosure=readonly?hint('You can review schedules here. Creating, changing and running automations is disabled in this Windows cockpit.'):draft?hint('Drafts stay on this PC. Scheduling and delivery are off.'):'';
    read('Automations',()=>api(JOBS),({automations:jobs}:{automations:Job[]})=>{
      const list=()=>page('Automations',home,()=>bar(label(draft?count(jobs.length,'draft'):jobs.filter(j=>j.enabled).length+' active'),
        (readonly?button('Refresh',automations,'reset'):plus(draft?'New draft':'New automation',()=>edit())))+disclosure+
        (jobs.map(j=>row(j.name,state(j)+' · '+words(j),()=>detail(j),
          '<span class="wfTimer">'+icon(!draft&&j.enabled?'time':draft?'pen':'pause',20)+'</span>',
          j.last_error?'<small class="wfWarn">Last run needs attention</small>':'')).join('')||
          empty(readonly?'No schedules found.':'Start with a morning briefing or a weekly review.','time')));
      function detail(j:Job){
        const back=()=>detail(j);
        const remove=()=>confirm('Delete '+(draft?'draft':'automation')+'?',j.name+' will be removed permanently.','Delete',back,
          ()=>void write(()=>api(path(JOBS,j.id),'DELETE'),automations,'Deleting…','Deleted'));
        const change=(verb:string,choice:string)=>confirm(choice+'?',j.name+' · '+words(j)+' · '+delivery(j),choice,back,
          ()=>void write(()=>api(path(JOBS,j.id)+'/'+verb,'POST'),automations,'Requesting…',verb==='run'?'Run requested':'Updated'),false);
        page(j.name,list,()=>plate(label(state(j)+' · '+delivery(j))+'<strong>'+e(words(j))+'</strong>'+
          (j.enabled&&j.next_run_at?hint('Next run · '+when(j.next_run_at)):'')+
          (j.last_run_at?hint(['Last run',when(j.last_run_at),j.last_status].filter(Boolean).join(' · ')):'')+
          (j.last_error?'<p class="wfWarn">'+e(j.last_error)+'</p>':''))+
          disclosure+label('Instructions')+'<p class="wfText">'+e(j.prompt||'Runs a built-in script.')+'</p>'+
          (j.skills?.length?hint('Skills · '+j.skills.join(' · ')):'')+
          (draft||readonly?'':bar(button(j.enabled?'Pause':'Resume',()=>change(j.enabled?'pause':'resume',j.enabled?'Pause':'Resume'),j.enabled?'pause':'play'),
            button('Run now',()=>change('run','Run now'),'play','wfChip wfAdd')))+
          (readonly?'':bar(button(draft?'Edit draft':'Edit automation',()=>edit(j),'edit'),del(remove))),'Automations','Automations');
      }
      function edit(j?:Job){
        const p=presetFor(j),script=!!(j?.script&&!j.prompt);
        const form=editor((j?'Edit ':'New ')+(draft?'draft':'automation'),j?()=>detail(j):list,
          disclosure+input('name','Name',j?.name,'text','required maxlength="80"')+
          (script?hint('This automation uses a built-in script.'):area('prompt','What should Monosapiens do?',j?.prompt,'required placeholder="Review today’s meetings and flag anything I should prepare."'))+
          select('kind','Repeat',{daily:'Every day',weekdays:'Weekdays',weekly:'Weekly',every:'At intervals',cron:'Custom schedule'},p.kind)+
          pair(select('day','Day',days,p.day||'mon'),input('time','Time',p.time||'09:00','time','required'))+
          input('minutes','Interval in minutes',p.minutes||'30','number','min="1" max="720" required')+
          input('expr','Cron expression',p.expr,'text','required placeholder="30 7 * * 1-5"')+
          select('deliver',draft?'Planned delivery':'Deliver to',{local:'Dashboard',telegram:'Telegram'},j?.deliver)+
          (draft?'':hint('Times follow your agent’s clock. '+(j&&!j.enabled?'This automation will stay paused.':'The schedule takes effect when you save.'))),
          async f=>{
            if(!f.name||(!script&&!f.prompt))throw Error('Add a name and instructions first.');
            if(+f.minutes>=60&&+f.minutes%60)throw Error('For intervals of an hour or more, enter whole hours in minutes.');
            const preset={kind:f.kind,day:f.day,time:f.time,expr:f.expr,minutes:f.minutes?+f.minutes:undefined};
            const body={name:f.name,preset,deliver:f.deliver,...(script?{}:{prompt:f.prompt})};
            return j?api(path(JOBS,j.id),'PATCH',body):create(JOBS,body,'automation');
          },automations,draft?'Save draft':j?'Save automation':'Schedule');
        sync(form,'kind',k=>({time:['daily','weekdays','weekly'].includes(k)?'on':'',day:k==='weekly'?'on':'',minutes:k==='every'?'on':'',expr:k==='cron'?'on':''}));
      }
      list();
    });
  }

  function chats(open='',index:ChatIndex={topics:false,query:'',limit:30}){
    read('All chats',()=>api(CHATS),({main,chats:topics}:{main:Topic,chats:Topic[]})=>{
      const list=()=>{
        const root=page('All chats',home,()=>'<section class="chatDirectory" aria-label="Find a conversation"></section>','Conversations');
        root.querySelector('.wfBar')!.insertAdjacentHTML('beforeend',plus('New chat',()=>edit()));
        chatDirectory(root.querySelector('.chatDirectory')!,{
          index,main,topics,escape:e,zone:profileZone?.(),
          messages:local()?undefined:async()=>(await api(path(CHATS,main.id)+'/messages')).messages,
          open:(topic,target)=>topic===main&&local()?handle('thread'):thread(topic,undefined,target)
        })
      };
      function edit(t?:Topic){
        let id=t?.id;
        editor(t?'Rename chat':'New chat',t?()=>thread(t):list,input('title','Chat name',t?.title,'text','required maxlength="80"')+
          (!t?hint('This chat keeps its own history and shares your vault.'):''),
          async f=>{
            if(!f.title)throw Error('Enter a name for this chat.');
            if(t)return api(path(CHATS,t.id),'PATCH',{title:f.title});
            id=(await create(CHATS,{title:f.title},'chat')).id;
          },()=>chats(id),t?'Rename':'Create chat');
      }
      function thread(t:Topic,receipt?:string[],target?:ChatTarget){
        const shared=t.id==='main',reload=()=>thread(t);
        const remove=()=>confirm('Delete chat?',t.title+' and its messages will be removed permanently.','Delete chat',reload,
          ()=>void write(()=>api(path(CHATS,t.id),'DELETE'),()=>chats(),'Deleting…','Deleted'));
        read(t.title,async()=>api(path(CHATS,t.id)+'/messages'),({messages}:{messages:Message[]})=>{
          const render=(messages:Message[])=>messages.map((m,i)=>{
              const text=shared?m.content:historyText(m.content,m.role==='assistant',messages[i-1]?.content);
              const original=text===m.content?'':'<details><summary>Full message</summary><p class="wfText">'+e(m.content)+'</p></details>';
              const filed=m.filed?.length?m.filed:i===messages.length-1?receipt:undefined;
              const log=Array.isArray(filed)?filed.map(s=>'<div class="wfFiled">'+icon('check',16)+e(s)+'</div>').join(''):'';
              return '<article class="'+(m.role==='user'?'wfMe':'')+'"><small>'+
                e([m.role==='user'?'You':assistant(),m.unconfirmed?'Send unconfirmed':'',chatTimestamp(m.ts,profileZone?.()),m.via==='voice'?'Voice':m.via==='telegram'?'Telegram':m.via==='hud'||m.via==='chat'?'Typed':''].filter(Boolean).join(' · '))+'</small>'+
                (m.role==='assistant'?'<div class="wfText replyProse">'+replyText(text)+'</div>':'<p class="wfText">'+e(text)+'</p>')+original+log+'</article>';
            }).join('')||empty('What would you like to explore?','pen');
          const root=page(shared&&(!t.title||t.title==='Main')?'Main chat':t.title,()=>chats('',index),()=>bar(button('Rename',()=>edit(t),'edit'),shared?button('Vault changes',()=>handle('changes'),'note'):del(remove))+
            '<div class="wfLog" role="log" aria-label="Messages" tabindex="0">'+render(messages)+'</div>'+
            (shared?mainComposer():
              '<form class="wfInline"><textarea aria-label="Message" rows="2" name="input" placeholder="Message '+e(assistant())+'…" maxlength="6000" required></textarea>'+
              '<button type="submit" aria-label="Send message">'+icon('send',20)+'</button></form>'),shared?'Shared conversation':'Topic chat','All chats');
          const log=root.querySelector('.wfLog')!;
          log.scrollTop=log.scrollHeight;
          if(shared){
            chat.mount(root,messages,render);
            if(target)jumpToChatMessage(root,messages,target);
            return
          }
          const form=bind(root,fields=>void write(async()=>{
            if(!fields.input)throw Error('Type a message first.');
            try{return await create(path(CHATS,t.id)+'/send',{input:fields.input},'message')}
            catch{throw Error('No reply received. Reopen this chat before resending.')}
          },result=>thread(t,result.filed),'Waiting for a reply…','Sent'));
          // Existing topic sessions stay pinned to their original model.
          const keys=new AbortController();
          const watch=new MutationObserver(()=>{if(!root.isConnected){watch.disconnect();keys.abort()}});
          watch.observe(root.closest('#dialog')!,{childList:true,subtree:true});
          focusChat(form.querySelector('textarea')!,keys.signal);
          form.onkeydown=ev=>{
            if(ev.key==='Enter'&&!ev.shiftKey&&!ev.isComposing&&ev.keyCode!==229&&matchMedia('(pointer:fine)').matches){ev.preventDefault();form.requestSubmit()}
          };
        },list);
      }
      const selected=[main,...topics].find(t=>t.id===open);
      if(selected)thread(selected);else list();
    });
  }

  function action(k:string){
    if(k==='calendar')calendar();
    else if(/^calendar-\d{4}-\d\d-\d\d$/.test(k))calendar(new Date(k.slice(9)+'T12:00:00'));
    else if(k==='tools-projects')projects();
    else if(k==='tools-business')business();
    else if(k==='tools-automations')automations();
    else if(k==='chat-main')chats('main');
    else if(k==='tools-chat')chats();
    else if(k.startsWith('wf-')){if(current()&&canLeave())actions.get(k)?.()}
    else return false;
    return true;
  }
  return {action,canLeave,unsaved:()=>saving()||dirty()};
}
