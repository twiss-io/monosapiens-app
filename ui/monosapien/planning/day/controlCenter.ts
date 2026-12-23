import {icon,mark} from './craft';
import {release} from './release';
import {adminRoute,hudUrl} from './adminRoutes';

type Options = {
  api:(path:string,method?:string,payload?:object)=>Promise<any>
  show:(title:string,html:string,tag:string,cls:string)=>void
  escape:(s:string)=>string
  btn:(action:string,html:string,cls:string)=>string
  handle:(action:string)=>void
  isTrial:()=>boolean
  isRemote:()=>boolean
  isNative:()=>boolean
  macDesktop?:()=>boolean
  macPhone?:()=>boolean
  windowsSettings:()=>boolean
};
type Row = Record<string,any>;
type Option = [string,string];
type Model = {provider:string,model:string,label:string};
const subscription='openai-codex';
const hermesClaude='hermes-anthropic';
const managedAccount=(provider:string)=>provider===subscription||provider===hermesClaude;
const apiCredits='Eligible Claude Max, Ultra and Team plans can use monthly API credits with a key from their linked Claude Console organisation.';
const cpuModel='qwen2.5-1.5b-instruct';
const list=(x:any):Row[]=>Array.isArray(x)?x:[];
function modelLabel(s:Row,model:string){
  if(s.provider==='local'){
    if(model==='qwen3.5-4b-instruct')return 'On this PC · Qwen 3.5 4B';
    if(model===cpuModel)return 'On this PC · Qwen 2.5 1.5B (CPU, slower first load)';
    return 'On this PC · '+model;
  }
  if(s.provider===hermesClaude)return 'Claude via Hermes · '+model;
  if(s.provider==='anthropic')return 'Anthropic API · '+model;
  return (s.provider===subscription?'ChatGPT plan':s.label||s.provider)+' · '+model;
}
function choices(models:Row):Model[]{
  return list(models.subscriptions).flatMap(s=>Array.isArray(s.models)?
    [...new Set<string>(s.models)].filter(Boolean).map(model=>({provider:s.provider,model,label:modelLabel(s,model)})):[]);
}
const nice=(x:string)=>String(x||'').replace(/^ms-/,'').replace(/[-_]/g,' ').replace(/\b\w/g,s=>s.toUpperCase());
const number=(x:number)=>Number(x).toLocaleString();
const date=(s:number)=>s?new Date(s*1000).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'}):'';
const titles:Record<string,string>={
  settings:'Settings',preferences:'Preferences',appearance:'Appearance',connections:'Connections',providers:'AI providers',
  access:'Permissions',approvals:'Command approvals',health:'System health',usage:'Usage',backups:'Backups & export',update:'Updates',
  plugins:'Plugins',skills:'Skills',guild:'Agent Guild',tools:'Tools',addons:'Add-ons',schedules:'Scheduled work',hub:'Discover skills',
  connectors:'App connectors',mcp:'MCP servers',admin:'Advanced settings',keys:'API keys'
};
const macOnly=new Set(['providers','approvals','backups','update','hub','connectors','mcp','admin']);
const description:Record<string,string>={
  admin:'Manage accounts, credentials, backups and services on the connected Mac.',
  providers:'See accounts and choose which models to try if the main one fails.',
  approvals:'Choose when Hermes asks before running a risky command.',
  backups:'Review backup history, save the vault or download a private copy of all your notes.',
  update:'Check installed versions and available updates for Monosapiens and Hermes.',
  hub:'Search the Hermes catalogue and review each skill’s source before installing it.',
  connectors:'Connect accounts through Nous Portal and manage which apps Hermes can use.',
  mcp:'Connect external tools by adding a trusted web server.'
};

export function makeControlCenter({api,show,escape,btn,handle,isTrial,isRemote,isNative,windowsSettings,macDesktop=()=>false,macPhone=()=>false}:Options){
  const e=(s:unknown)=>escape(String(s??''));
  const trial=()=>isTrial()||(isRemote()&&!isNative());
  const title=(s:string)=>'<h3>'+e(s)+'</h3>';
  const note=(s:string)=>'<p class="ccNote">'+e(s)+'</p>';
  const group=(s:string)=>'<div class="ccGroup">'+s+'</div>';
  const bar=(s:string)=>'<div class="ccActions">'+s+'</div>';
  const text=(name:string,detail='')=>'<span class="ccText"><b>'+e(name)+'</b>'+(detail?'<small>'+e(detail)+'</small>':'')+'</span>';
  const stat=(name:string,value:any,detail='',on?:boolean)=>'<div class="ccLine">'+text(name,detail)+'<em'+
    (on===undefined?'':' class="'+(on?'ccOn':'ccOff')+'"')+'>'+e(value)+'</em></div>';
  const detail=(name:string,sub:string,content:string,lead='')=>'<details class="ccFold"><summary>'+lead+text(name,sub)+icon('down',17)+'</summary><div>'+content+'</div></details>';
  const link=(path:string,name:string)=>trial()||(isNative()&&!windowsSettings())||isRemote()?'':'<a class="ccLink" target="_blank" rel="noopener noreferrer" href="'+e(hudUrl(path))+'">'+e(name)+icon('open',16)+'</a>';
  const hermes=()=>windowsSettings()?'<a class="ccLink" target="_blank" rel="noopener noreferrer" href="/_hermes">Open Hermes dashboard'+icon('open',16)+'</a>':'';
  const to=(k:string,label?:string,glyph='chev')=>btn('cc-'+k,e(label||titles[k])+icon(glyph,15),'ccLink');
  const nav=(k:string,sub:string,glyph:string,name=titles[k])=>btn(Object.prototype.hasOwnProperty.call(titles,k)?'cc-'+k:k,
    icon(glyph,20)+text(name,sub)+icon('chev',15),'ccNav');
  const session=()=>release?nav('account-session',isRemote()?'Private link and access on this device':'Sign-in and access on this device','shield','Account & session'):'';
  const nativeTitles:Record<string,string>={guild:'Hermes',plugins:'Available tools',admin:'Access limits'};
  const heading=(key:string)=>windowsSettings()?(key==='connections'?'AI models':key==='guild'?'Hermes':titles[key]):isNative()&&nativeTitles[key]||titles[key];
  const card=(n:number,total:number,name:string,sub:string)=>'<div class="ccHero"><span class="ccRing" style="--arc:'+
    (total?360*n/total:0)+'deg"><strong>'+n+'<small>/'+total+'</small></strong></span>'+text(name,sub)+'</div>';
  const meter=(label:string,v:number,max=100)=>'<div class="ccMeter">'+stat(label,max===100?Math.round(v)+'%':number(v)+' / '+number(max))+
    '<progress aria-label="'+e(label)+'" max="'+max+'" value="'+v+'"></progress></div>';
  const input=(name:string,label:string,placeholder='',type='text',value='')=>'<label>'+e(label)+'<input name="'+e(name)+'" type="'+type+'" placeholder="'+
    e(placeholder)+'" value="'+e(value)+'" autocomplete="off"'+(type==='number'?' step="any"':'')+'></label>';
  const select=(name:string,label:string,options:Option[],current='',compact=false)=>'<label>'+(compact?'':e(label))+'<select aria-label="'+e(label)+'" name="'+e(name)+'">'+
    options.map(([v,t])=>'<option value="'+e(v)+'"'+(v===current?' selected':'')+'>'+e(t)+'</option>').join('')+'</select></label>';
  const filter=(rows:string[],label:string)=>rows.length?'<div class="ccList">'+(rows.length>4?input('filter','Find '+label,'Search by name or description','search'):'')+
    '<div class="ccGroup ccResults">'+rows.join('')+'</div><p hidden role="status">No matches. Try a different search.</p></div>':note('No '+label+' here yet.');
  const route=(s:string)=>{
    if(!s||s==='.'||s==='..'||s.includes('/'))throw Error('Select a valid item.');
    return encodeURIComponent(s);
  };
  let serial=0;
  // Remember how a panel was reached. Settings, the tool directory and the
  // personal menu can all open the same view.
  let trail:string[]=[],active='',origin='tools-all';
  let actions=new Map<string,(b:HTMLButtonElement)=>void>();
  let busy=false;
  const displayKey='ms.cockpit.reading';
  function reading(){
    try{return localStorage.getItem(displayKey)==='large'?'large':'normal'}catch{return 'normal'}
  }
  // Only change reading text in sheets, leaving the home scene and motion intact.
  document.getElementById('dialog')?.classList.toggle('ccLarge',reading()==='large');

  async function open(key:string,notice='',refresh=false,q=''){
    if(release&&trial()){
      show('Settings unavailable',note('Connect to your Monosapiens workspace to manage settings.'),'Monosapiens','controlCenter');
      return;
    }
    const demo=!release&&trial();
    active=key;
    const id='ccBody'+(++serial), parent=trail[trail.length-1];
    const callbacks=new Map<string,(b:HTMLButtonElement)=>void>();
    actions=callbacks;
    const back=btn(parent?'cc-'+parent:origin,icon('left',15)+(parent?heading(parent):origin==='personal'?'Your space':origin==='calendar'?'Calendar':'All tools'),'ccLink');
    show(heading(key),'<div class="ccPanel" id="'+id+'"><div class="ccBar">'+back+'</div><div class="ccStatus" role="status">'+
      e(notice||'Loading…')+'</div><div class="ccBody" aria-busy="true"></div></div>',isNative()?'Monosapiens · Windows':demo?'Trial workspace':'Monosapiens','controlCenter');
    const slot=document.getElementById(id);
    if(!slot)return;
    const body=slot.querySelector<HTMLElement>('.ccBody')!;
    const status=slot.querySelector<HTMLElement>('.ccStatus')!;
    const native=isNative(),remote=isRemote(),local=windowsSettings();
    const live=()=>slot.isConnected&&demo===trial()&&native===isNative()&&remote===isRemote()&&local===windowsSettings();
    const val=(name:string)=>slot.querySelector<HTMLInputElement>('[name="'+name+'"]')!.value.trim();
    function feedback(s:string,bad=false){
      status.textContent=s;
      status.classList.toggle('ccError',bad);
      if(s)status.scrollIntoView({block:'nearest'});
    }
    function act(label:string,run:(b:HTMLButtonElement)=>void,kind=''){
      const action='cc-do-'+serial+'-'+callbacks.size;
      callbacks.set(action,b=>{
        if(!live())return;
        if(busy)return feedback('Please wait for the previous change to finish.');
        try{run(b)}catch(error){feedback((error as Error).message,true)}
      });
      return btn(action,e(label),'ccBtn '+kind);
    }
    const retry=()=>act(local&&['connections','providers'].includes(key)?'Refresh providers':'Refresh',()=>void open(key,'',true,q),'ccRefresh');
    if(!['settings','admin'].includes(key)&&!(demo&&macOnly.has(key)))slot.querySelector('.ccBar')!.insertAdjacentHTML('beforeend',retry());
    // Every mutation is reached through a click on this sheet. Keep remote trial
    // requests inside its two preference keys, even during a workspace switch.
    async function save(path:string,data:Row,method='POST',success='Saved.',dest=key,onSuccess?:(result:Row)=>void){
      if(!live()||busy||(native&&!local))return;
      if(trial()&&!(path==='/api/settings/app'&&method==='PUT'&&['spoken_replies','reply_style'].includes(data.key)))return;
      busy=true;
      body.inert=true;
      feedback(path==='/api/connections/open-setup'?'Opening Hermes…':'Saving…');
      try{
        const r=await api(path,method,data);
        if(!live())return;
        if(onSuccess){onSuccess(r);return}
        if(dest!==key&&trail.includes(dest))trail=trail.slice(0,trail.indexOf(dest));
        const restart=local&&(r.restart||path==='/api/settings/keys'&&r.message?.includes('Restart Hermes')&&'hermes');
        void open(dest,restart?success+' Restart '+(restart==='hermes'?'Hermes':'the app')+' on this PC to apply it.':success);
      }catch(error){
        if(!live())return;
        // A provider may echo part of an invalid credential in its error.
        if(path==='/api/connections/open-setup'){
          feedback('Couldn’t open the Hermes terminal. Check the Windows app and try again.',true);
        }else if(local&&('key' in data&&path.endsWith('/key')||path==='/api/settings/keys'&&data.value)){
          feedback('Couldn’t save this key. Check the provider and key, then try again.',true);
        }else if(local&&error instanceof Error&&error.message&&error.message.length<220){
          feedback(error.message,true);
        }else feedback('Couldn’t confirm this change. Check the connection and refresh before trying again.',true);
      }finally{busy=false;body.inert=false}
    }
    function confirmChange(b:HTMLButtonElement,prompt:string,run:()=>void){
      const zone=b.parentElement!;
      body.querySelector('.ccConfirm')?.remove();
      const box=document.createElement('div');
      box.className='ccConfirm';box.setAttribute('role','group');box.setAttribute('aria-label','Confirm change');
      box.innerHTML=note(prompt)+bar(act('Cancel',()=>{box.remove();b.focus()})+
        act('Confirm',()=>{box.remove();run()},'ccPrimary'));
      zone.after(box);
      box.querySelector('button')!.focus();
    }
    function settings(){
      if(local)return title('Intelligence')+group(
        nav('connections','Choose a model for chat, voice and filing','star','AI models')+
        nav('providers','Connect a provider and choose backups','open')+
        nav('keys','Manage keys for AI and other services','shield'))+
        title('Personal')+group(nav('guide-profile','Name, time zone and personal context','pen','Your profile')+
          nav('devices','Pair a phone or remove browser access','shield','Paired devices')+
          nav('personal','Spoken replies and one-tap voice chat','mic','Voice & interaction')+
          nav('preferences','Speech, notifications and backups','sound')+
          nav('appearance','Reading size and classic dashboard display','moon')+session())+
        title('Workspace')+group(nav('access','Browser permissions and command approvals','shield')+
          nav('plugins','Skills, tools and app connectors','star')+nav('health','Services and devices','check')+
          nav('usage','Activity and consumption','time')+nav('backups','History and private download','note')+
          nav('update','Installed versions and update status','reset')+
          nav('admin','Hermes controls and the classic dashboard','open'))+
        bar(hermes()+btn('guide','Replay welcome'+icon('reset',16),'ccLink'));
      return group(session()+(macDesktop()?nav('devices','Pair a phone or remove browser access','shield','Paired devices'):'')+nav('guide-profile','Name, time zone and personal context','pen','Your profile')+
        nav('preferences',demo?'Spoken replies and answer length':'Speech, notifications and backups','sound')+
        nav('appearance','Reading size'+(demo?'':' and classic dashboard display'),'moon'))+
        title('Intelligence')+group(nav('connections','Models, voice and accounts','mic')+
        nav('access','Browser and agent permissions','shield')+nav('plugins','Skills, tools and app connectors','star')+nav('guild','Meet your active agents','sun'))+
        title('Workspace')+group(nav('health','Services and devices','check')+nav('usage','Activity and consumption','time')+
        nav('backups',demo?'Available on the connected Mac':'History and private download','note')+
        nav('update',demo?'Available on the connected Mac':'Monosapiens and Hermes','reset')+
        (demo?'':nav('admin','Accounts, API keys, vault and services','open')))+
        bar(btn('guide','Replay welcome'+icon('reset',16),'ccLink'));
    }
    function admin(){
      return (local?title('On this PC')+group(hermes()+link('settings/profile','Profile')+link('settings/usage','Usage'))+
        note('These pages open in a new tab. Refresh the panel here after changing something there.'):
        note('These controls open in the classic dashboard in a new tab. If asked, sign in there. Return here and refresh the relevant panel to see changes.'))+
        title('Accounts and access')+group(link('settings/providers','AI provider accounts')+
          link('settings/keys','API keys')+link('settings/connections','Models, voice and connected accounts')+
          link('plugins/connectors','App connectors'))+
        title('Workspace')+group(link('settings/app','Vault, backups and access settings')+
          link('settings/hermes','Hermes settings')+link('settings/system',local?'System and updates':'Restarts, updates and logs'))+
        bar(link('settings','All classic settings'));
    }
    function preferences(rows:Row[]){
      const appearance=key==='appearance';
      const myRows=rows.filter(s=>!(local?/key$|token$|password|secret/i:/^security\.|^monosapiens\.|key$|token$|password|secret/i).test(s.key)&&
        (demo?['spoken_replies','reply_style'].includes(s.key):true)&&appearance===s.key.startsWith('hud.'));
      const groups=new Map<string,string[]>();
      myRows.forEach((s,i)=>{
        const name='pref'+i,label=String(s.label||nice(s.key));
        const help=String(s.reason||s.help||'');
        const groupName=s.group||'Replies';
        if(!groups.has(groupName))groups.set(groupName,[]);
        if(local&&(s.readonly||s.disabled||/^security\.|^monosapiens\.|^hermes\.voice_(model|provider)$/.test(s.key))){
          const summary=s.type==='bool'?(s.value?'On':'Off'):String(s.value??'')||'Default';
          groups.get(groupName)!.push(detail(label,summary,note(help||'Managed by the Windows app.')+
            (/^hermes\.voice_/.test(s.key)?to('connections','Choose a voice model'):'')));
          return;
        }
        const choices:Option[]=s.type==='bool'?[['true','On'],['false','Off']]:
          (s.options||[]).map((v:string)=>[String(v),String(v)]);
        const value=Array.isArray(s.value)?s.value.join(', '):String(s.value??'');
        if(choices.length&&!choices.some(([v])=>v===value))choices.unshift([value,value?value+' (current)':'Choose a value']);
        const field=choices.length?select(name,label,choices,value):s.type==='longtext'?
          '<label>'+e(label)+'<textarea name="'+name+'" rows="5">'+e(value)+'</textarea></label>':
          input(name,label,'',s.type==='time'?'time':['int','float'].includes(s.type)?'number':'text',value);
        const sub=(v:string)=>(choices.find(([id])=>id===v)?.[1]||v||'Default').slice(0,80);
        const apply=act('Save',b=>{
          const v=val(name);
          if(!v&&(choices.length||['time','int','float'].includes(s.type)))throw Error('Enter a value before saving.');
          if(s.type==='int'&&!Number.isInteger(Number(v)))throw Error('Enter a whole number.');
          const value=s.type==='bool'?v==='true':v;
          const run=()=>save('/api/settings/app',{key:s.key,value},'PUT','Saved.',key,r=>{
            const fold=b.closest('details')!;
            fold.querySelector('summary small')!.textContent=sub(v);fold.open=false;
            fold.querySelector('summary')!.focus({preventScroll:true});
            const restart=r.restart||s.restart;
            feedback(restart?(local?'Saved. Restart Monosapiens on this PC to apply this change.':'Saved. Restart the voice server on the Mac to apply this change.'):label+' saved.');
            if(restart)status.insertAdjacentHTML('beforeend',link('settings/system',local?'Open system settings':'Open restart controls'));
          });
          if(['backup.push','chat.mirror_to_telegram','stt.provider','voice.provider'].includes(s.key))confirmChange(b,label+' · '+sub(v)+'. '+help,run);
          else void run();
        },'ccPrimary');
        groups.get(groupName)!.push(detail(label,sub(value),note(help)+field+bar(apply)));
      });
      if(appearance){
        const sizes:Option[]=[['normal','Standard'],['large','Large']];
        return title('This browser')+group(select('reading','Reading size in panels',sizes,reading())+
          '<p class="ccSample">'+e(document.getElementById('hello')?.textContent||'Welcome.')+' Choose a size that feels comfortable to read.</p>'+bar(act('Apply size',()=>{
            try{localStorage.setItem(displayKey,val('reading'))}catch{throw Error('This browser did not save your reading size. Allow site storage and try again.')}
            document.getElementById('dialog')?.classList.toggle('ccLarge',reading()==='large');
            feedback('Reading size saved on this device.');
          },'ccPrimary')))+
          (demo||native&&!local?'':title('Classic dashboard')+(groups.size?
            note('These display options apply only to the classic dashboard.')+group([...groups.values()].flat().join('')):
            note('Display options for the classic dashboard are unavailable. You can still change the reading size here.')+link('settings/app','Open display settings')));
      }
      return ([...groups].map(([name,parts])=>title(name)+group(parts.join(''))).join('')||note('No preferences are available.'))+
        (demo?note('These choices apply to replies in this trial workspace.'):bar(btn('tools-automations','Daily schedules'+icon('chev',15),'ccLink')+link('settings/app','Vault and security')));
    }
    function connections(d:Row){
      const m=d.models||{},v=d.elevenlabs, tg=d.telegram;
      function model(k:string,label:string){
        const current=m[k]||{}, name=current.model||(k==='voice'&&!demo?'Same as typing':'Not configured');
        if(demo)return m[k]?stat(label,name,current.provider):'';
        const picks=list(m.subscriptions).flatMap(s=>[...new Set([...(s.models||[]),...(s.provider===current.provider&&current.model?[current.model]:[])])]
          .map(model=>({provider:s.provider,model,label:(s.label||s.provider)+' · '+model})));
        if(k==='voice')picks.unshift({provider:'',model:'',label:'Same as typing'});
        if(!picks.length)return stat(label,name);
        const initial=String(picks.findIndex(p=>p.provider===(current.provider||'')&&p.model===(current.model||'')));
        const options:Option[]=picks.map((p,i)=>[String(i),p.label]);
        if(initial==='-1')options.unshift(['-1','Choose a model']);
        return detail(label,name,select(k,'Model',options,initial)+bar(act('Use model',b=>{
          const pick=picks[Number(val(k))];
          if(!pick)throw Error('Choose a model.');
          const {provider,model,label:choice}=pick;
          confirmChange(b,'Use '+choice+' for '+label.toLowerCase()+'? Future requests will use this selection.',()=>save('/api/connections/models',{[k]:{provider,model}}));
        },'ccPrimary')));
      }
      return title('Intelligence')+group(model('typing','Typed replies')+model('voice','Voice replies')+
        (v?stat('ElevenLabs',v.key?v.voice_name||'Key saved':'Not connected'): '')+(d.stt?stat('Speech recognition',d.stt.provider):'')+
        nav('providers','Accounts and fallback order','star'))+
        title('Linked services')+group(list(d.connections).map(c=>stat(c.name,c.connected?'Connected':'Offline',c.detail,c.connected)).join('')+
        (d.google?stat('Google',nice(d.google.state),'Mail, calendar and drive'):'')+
        (tg?stat('Telegram',tg.connected?'Connected':'Not linked',tg.copy_desk?'Receives copies of chats':'',tg.connected):'')+
        nav('connectors','Browse apps and manage access','open')+nav('access','Device and browser permissions','shield'))+
        (demo?note('Account setup and API keys stay on the connected Mac.'):bar(link('settings/connections','Manage sign-ins and voice')+link('settings/keys','API keys')));
    }
    function chatgpt(connected:boolean){
      const account=connected?'Choose a ChatGPT model':'Sign in with ChatGPT';
      return '<div class="ccGroup ccPlan">'+stat('ChatGPT subscription',connected?'Connected':'Optional',
        'Use Codex with an eligible ChatGPT plan for typed and voice replies.',connected)+
        note(connected?'Your plan limits apply to these replies.':
          'Sign in with ChatGPT in your browser, then return here to choose your model.')+
        bar('<button type="button" class="ccBtn ccPlanLink '+(connected?'':'ccPrimary')+'" data-plan="subscription">'+account+icon('chev',15)+'</button>')+'</div>';
    }
    function claude(connected:boolean){
      const manage=act('Manage in Hermes',b=>confirmChange(b,
        'Open a separate Hermes terminal on this PC to manage Claude? Complete sign-in there, then return and choose Refresh providers.',
        ()=>save('/api/connections/open-setup',{screen:hermesClaude},'POST','',key,()=>
          feedback('Finish in the Hermes terminal. Return here and choose Refresh providers to check your connection.'))),'ccPlanLink');
      return '<div class="ccGroup ccPlan">'+stat('Claude via Hermes',connected?'Connected':'Optional',
        'Use Claude from your Hermes profile for typed and voice replies.',connected)+
        note('Anthropic may charge for usage outside your plan. Check your account before sending.')+bar(manage)+'</div>';
    }
    function managedProviders(picks:Model[],data:Row={}){
      return chatgpt(data.chatgpt_connected??picks.some(p=>p.provider===subscription))+
        claude(data.hermes_anthropic_connected??picks.some(p=>p.provider===hermesClaude));
    }
    function pcModels(d:Row){
      const models=d.models||{},picks=choices(models);
      const roles=[['typing','Typed replies','Chat and questions','pen'],
        ['voice','Voice replies','The model that answers when you speak','mic'],
        ['extract','Background filing','Organise notes and extract details','note']].filter(([k])=>k!=='extract'||models.extract);
      const options:Option[]=picks.map((p,i)=>[String(i),p.label]);
      const current=(k:string)=>models[k]||{};
      const initial=(k:string)=>k==='voice'&&!current(k).provider?'follow':String(picks.findIndex(
        p=>p.provider===current(k).provider&&p.model===current(k).model));
      const picker=([k,label,help,glyph]:string[])=>{
        const opts=options.filter((_,i)=>k!=='extract'||!managedAccount(picks[i].provider)),value=initial(k);
        if(k==='voice')opts.unshift(['follow','Same as typed replies']);
        if(value==='-1')opts.unshift([value,current(k).model?current(k).model+' · unavailable':'Choose a model']);
        return '<div class="ccModel">'+icon(glyph,20)+'<div>'+text(label,help)+select(k,label+' model',opts,value,true)+'</div></div>';
      };
      const persist=act('Save models',b=>{
        const changes:Row={},summary:string[]=[],cloud=new Set<string>();
        const selected=(k:string)=>picks[Number(val(k))];
        for(const [k,label] of roles){
          if(val(k)===initial(k))continue;
          const follow=k==='voice'&&val(k)==='follow',pick=selected(follow?'typing':k);
          if(!pick||k==='extract'&&managedAccount(pick.provider))throw Error('Choose an available model for '+label.toLowerCase()+'.');
          changes[k]=follow?{provider:'',model:''}:{provider:pick.provider,model:pick.model};
          summary.push(label+' — '+(follow?'Same as typed replies · ':'')+pick.label);
          if(pick.provider!=='local')cloud.add(pick.provider);
        }
        if(!summary.length)throw Error('Choose a different model first.');
        if(changes.typing&&val('voice')==='follow'&&!changes.voice)summary.push('Voice will follow typed replies.');
        const privacy=cloud.size?'\n\nYour prompts and relevant context for these cloud models will be sent to '+
          [...cloud].map(id=>id===subscription?'ChatGPT (Codex)':id===hermesClaude?'Anthropic (Claude via Hermes)':id).join(', ')+'.'+
          (cloud.has(subscription)?' ChatGPT plan limits apply.':'')+
          (cloud.has(hermesClaude)?' Your Claude plan may not cover these requests. Anthropic may charge for usage.':'')+
          ([...cloud].some(id=>!managedAccount(id))?' API usage may incur charges. Failed API requests can go to your configured fallback models.':''):'';
        confirmChange(b,'Apply these models to future requests?\n\n'+summary.join('\n')+privacy,
          ()=>save('/api/connections/models',changes,'POST','Models saved for both dashboards.'));
      },'ccPrimary');
      const count=picks.filter(p=>p.provider==='local').length;
      return managedProviders(picks)+title('Choose your models')+(picks.length?
        group(roles.map(picker).join('')+bar(persist))+note(count===picks.length?
          'These models run on this PC. Connect an AI provider to add cloud models.':
          'Models marked “On this PC” run locally. Cloud models send prompts and relevant context to your chosen provider.'):
        note('No models are available. Check System health or connect an AI provider.'))+
        title('Connections')+group(nav('providers','Connect an account or change the fallback order','star')+
          nav('keys','Manage service credentials','shield')+
          nav('preferences','Speech recognition and voice preferences','sound')+
          nav('health','Check your vault, Hermes and voice service','check'))+
        bar(link('settings/connections','Open in classic dashboard'));
    }
    // Secrets are read only when confirmed. No input value is added to the
    // navigation history, success messages, browser storage or a returned row.
    function credential(field:string){
      const input=body.querySelector<HTMLInputElement>('[name="'+field+'"]')!;
      const secret=input.value.trim();
      if(!secret||secret.length>(field.startsWith('serviceKey')?4096:500)||/\s/.test(secret))throw Error('Enter one API key without spaces.');
      input.value='';
      return secret;
    }
    function keys(d:Row){
      return note('Keys are saved on this PC and hidden after saving. API usage has separate billing. '+apiCredits)+
        bar(to('connections','AI models')+to('providers','AI providers'))+
        filter(list(d.keys).map((a,i)=>{
          const name=String(a.name),field='serviceKey'+i;
          if(a.readonly||a.disabled)return stat(name,a.set?'Saved':'Not set',a.reason||a.help||'Managed by your app');
          const change=act(a.set?'Replace key':'Save key',b=>{
            if(!val(field))throw Error('Enter an API key first.');
            confirmChange(b,(a.set?'Replace ':'Save ')+name+' on this PC? AI provider keys will be verified with the provider.',()=>
              save('/api/settings/keys',{name,value:credential(field)},'PUT','Key saved.'));
          },'ccPrimary');
          const remove=a.set?act('Remove',b=>confirmChange(b,'Remove '+name+' from this PC? Services using this key may stop working.',
            ()=>save('/api/settings/keys',{name,value:''},'PUT','Key removed.'))):'';
          return detail(name,a.set?'Saved · hidden':'Not set',note(a.help||'')+input(field,a.set?'New key':'API key','','password')+bar(change+remove));
        }),'keys');
    }
    function pcProviders(d:Row,models:Row){
      const picks=choices(models),names=new Map(list(d.providers).map(p=>[p.id,p.name]));
      const providers=list(d.providers).filter(p=>p.id!=='local'&&!managedAccount(p.id));
      const accounts=Object.keys(d.accounts||{}).filter(k=>k!=='local'&&!managedAccount(k)).flatMap(pid=>
        list(d.accounts[pid]).map(a=>{
          const name=names.get(pid)||pid;
          return detail(name,[a.label,a.active?'In use':'Connected'].filter(Boolean).join(' · '),
            bar(act('Remove account',b=>confirmChange(b,'Remove this '+name+' account? Choose another model first if you use this account for replies or filing.',
              ()=>save('/api/providers/'+route(pid)+'/accounts/'+route(String(a.id)),{},'DELETE','Account removed.')))));
        }));
      const catalog=providers.map((p,i)=>{
        const field='providerKey'+i,label='providerLabel'+i,linked=list(d.accounts?.[p.id]).length>0;
        if(p.readonly||p.disabled||(p.oauth&&!p.key_env&&p.id!=='anthropic'))
          return stat(p.name,linked?'Connected':'Sign-in required',p.reason||p.help||'Manage sign-in through Hermes.');
        return detail(p.name,linked?'Connected · manage key':p.key_env||'Connect with an API key',
          (p.help?note(p.help):'')+input(field,'API key','','password')+input(label,'Account label','Optional')+
          bar(act(linked?'Update key':'Connect',b=>{
            if(!val(field))throw Error('Enter an API key first.');
            confirmChange(b,'Verify this key with '+p.name+' and save it on this PC? You can select a model after connecting.',()=>
              save('/api/providers/'+route(p.id)+'/key',{key:credential(field),label:val(label).slice(0,40)},'POST',
                'Provider saved. Choose a model in AI models.'));
          },'ccPrimary')));
      });
      const chain=list(d.fallbacks),available=picks.filter(p=>!managedAccount(p.provider)&&!chain.some(f=>f.provider===p.provider&&f.model===p.model));
      const update=(b:HTMLButtonElement,next:Row[])=>confirmChange(b,'Change the fallback order? Only failed API requests use these backups. '+
        'A cloud backup receives the original prompt and relevant context.\n\n'+
        (next.map(f=>(names.get(f.provider)||f.provider)+' · '+f.model).join('\n')||'No fallbacks will remain.'),
        ()=>save('/api/providers/fallbacks',{chain:next},'PUT','Fallback order saved.'));
      const backups=d.supports_fallbacks===false?'':title('If a provider API fails')+
        group(chain.map((f,i)=>stat((i+1)+'. '+(names.get(f.provider)||f.provider),f.model)+bar((i?act('Move up',b=>{
          const next=chain.slice();next.splice(i-1,2,chain[i],chain[i-1]);update(b,next);
        }):'')+act('Remove',b=>update(b,chain.filter((_,j)=>i!==j))))).join('')||note('No fallback models. Requests through local models, ChatGPT plans and Claude via Hermes skip this list.'))+
        (available.length&&chain.length<6?group(select('backupModel','Fallback model',available.map((p,i)=>[String(i),p.label]))+
          bar(act('Add fallback',b=>{
            const {model,provider}=available[Number(val('backupModel'))];
            update(b,[...chain,{provider,model}]);
          }))):'');
      return managedProviders(picks,d)+
        group(nav('connections',models.typing?.model||'Choose your models','star','AI models')+
        nav('keys','Other service credentials','shield'))+
        (accounts.length?title('Connected accounts')+group(accounts.join('')):'')+
        title('Connect with an API key')+note('Choosing a cloud model shares prompts and relevant context with its provider. API usage has separate billing. '+apiCredits)+
        filter(catalog,'providers')+backups+bar(hermes()+link('settings/providers','Open in classic dashboard'));
    }
    function providers(d:Row){
      const names=new Map(list(d.providers).map(p=>[p.id,p.name]));
      const entries=Object.keys(d.accounts||{}).filter(k=>d.accounts[k]?.length);
      const chain=list(d.fallbacks);
      const update=(b:HTMLButtonElement,next:Row[])=>confirmChange(b,'Replace the fallback order? Requests can be sent to these models if your primary model fails. '+
        (next.map(f=>f.provider+' / '+f.model).join(' → ')||'No fallbacks will remain.'),()=>save('/api/providers/fallbacks',{chain:next},'PUT'));
      return group(stat('Primary model',d.typing?.model||'Not set',d.typing?.provider)+
        entries.map(k=>stat(names.get(k)||k,d.accounts[k].length+' linked',list(d.accounts[k]).map(a=>a.label+(a.active?' · active':'')).join(', '))).join(''))+
        link('settings/providers','Manage provider accounts')+title('Fallback order')+
        group(chain.map((f,i)=>stat((i+1)+'. '+(names.get(f.provider)||f.provider),f.model)+bar((i?act('Move up',b=>{
          const next=chain.slice();next.splice(i-1,2,chain[i],chain[i-1]);update(b,next);
        }):'')+act('Remove',b=>update(b,chain.filter((_,j)=>i!==j))))).join('')||note('No fallback models yet.'))+
        (entries.length&&chain.length<6?group(select('provider','Connected provider',entries.map(k=>[k,names.get(k)||k]))+input('model','Model identifier')+
          bar(act('Add fallback',b=>{
            const provider=val('provider'),model=val('model');
            if(!model||chain.some(f=>f.provider===provider&&f.model===model))throw Error('Choose a new model identifier.');
            update(b,[...chain,{provider,model}]);
          },'ccPrimary'))):'')+title('Provider catalogue')+filter(list(d.providers).map(p=>stat(p.name,entries.includes(p.id)?'Linked':'Available',p.local?'On this Mac':p.oauth||'API key')),'providers');
    }
    async function access(){
      async function permission(name:string){
        try{
          const p=await navigator.permissions.query({name:name as PermissionName});
          return p.state==='prompt'?'Ask first':nice(p.state);
        }catch{return 'Check browser'}
      }
      const [mic,cam,alerts,d]=await Promise.all([permission('microphone'),permission('camera'),permission('notifications'),demo||isNative()?null:api('/api/connections').catch(()=>null)]);
      const apps=d?.apps;
      return title('This browser')+group(stat('Microphone',mic,'Talk and record meetings')+
        stat('Camera',cam,'Take a photo of a card')+stat('Notifications',alerts))+
        note('To change these permissions, open site settings in this browser.')+
        (isNative()?title('Agent access')+(isRemote()?note('Review agent requests in your signed-in cockpit on the Windows PC.'):
          (local?group(nav('approvals','Decide when Hermes must ask for permission','shield')):'')+
          bar(btn('queue','Review requests'+icon('chev',15),'ccLink'))):
        title('Agent access')+group(nav('approvals','Risky commands in Hermes','shield')+
          (!demo?btn('queue',icon('time',20)+text('Review requests','Pending decisions')+icon('chev',15),'ccNav'):'')+
          (apps?stat('Accessibility',apps.accessibility?'Allowed':'Off')+stat('Screen recording',apps.screen_recording?'Allowed':'Off'):'')+
          (d?.remote?stat('Remote access',d.remote.ready?'Ready':'Not ready'):'')+
          (d?.cloudflare?stat('Cloudflare',d.cloudflare.ready?'Ready':'Not ready'):''))+
        (demo?note('Mac permissions and Hermes approvals require a connected Mac.'):link('settings/connections','Manage Mac and remote access')));
    }
    function approvals(d:Row){
      const info:Record<string,string>={manual:'Ask me before running risky commands.',smart:'A reviewer decides and asks when unsure.',off:'Run risky commands without asking for approval.'};
      return note('This policy applies to Hermes commands across your workspace.')+group(
        (d.modes||['manual','smart','off']).map((mode:string)=>stat(nice(mode),d.mode===mode?'Current':'',info[mode])+
          (d.mode===mode?'':bar(act('Choose '+nice(mode),b=>confirmChange(b,'Switch to '+nice(mode)+'? '+info[mode],
            ()=>save('/api/settings/approvals',{mode},'PUT')))))).join(''))+
        bar(btn('queue','Review pending requests'+icon('chev',15),'ccLink'));
    }
    function health(d:Row,m:Row|null){
      const services:[string,boolean,string][]=[];
      const add=(name:string,x?:Row)=>{
        if(typeof x?.running==='boolean')services.push([name,x.running,x.running&&Number.isFinite(x.uptime_s)?'Up for '+Math.floor(x.uptime_s/60)+' min':'']);
      };
      if(!release)add('Trial server',d.trial);
      if(!demo)add('Hermes',d.hermes);add('Voice server',d.voice);
      if(d.vault)services.push(['Vault',!!d.vault.ok,d.vault.ok?'Readable':'Check vault']);
      if(d.telegram&&(!d.telegram.optional||d.telegram.connected))services.push(['Telegram',!!d.telegram.connected,'']);
      const on=services.filter(s=>s[1]).length;
      return (services.length?card(on,services.length,'Services online','Checked '+new Date().toLocaleTimeString(undefined,{hour:'2-digit',minute:'2-digit'})):
        note('No service status available.'))+
        group(services.map(([name,ok,sub])=>stat(name,ok?'Online':'Offline',sub,ok)).join('')+(demo?stat('Hermes','Mac only'):''))+
        title('Devices')+(list(m?.machines).map(a=>group(stat(a.name,a.online?'Online':'Offline','',a.online)+
          [['cpu','Processor'],['mem','Memory'],['disk','Storage']].map(([k,t])=>Number.isFinite(a[k])?meter(t,a[k]):'').join(''))).join('')||
          note(m?'No connected devices.':'Device readings are unavailable.'))+
        (local?note(d.message||'')+link('settings/system','System details'):
          demo?'':group(stat('Recent warnings',list(d.errors).length,'View details on the Mac dashboard.'))+link('settings/system','Service restarts and logs'))+
        bar(to('usage')+to('update'));
    }
    function usage(d:Row){
      const llm=d.llm||{},el=d.elevenlabs;
      const rows=(data:Row):string=>Object.entries(data).map(([name,v])=>{
        if(v===null||v===undefined||name==='ok')return '';
        if(typeof v==='object')return title(name==='local'?'On this PC':nice(name))+group(rows(v));
        const labels:Record<string,string>={llm_in:'Input tokens',llm_out:'Output tokens',turns:'Conversation turns',
          recent_main_turns:'Recent main chat turns',recent_voice_turns:'Recent voice turns',calendar_entries:'Calendar entries',automation_drafts:'Automation drafts'};
        return stat(labels[name]||nice(name),typeof v==='number'?number(v):v);
      }).join('');
      const periods=['today','total'].map(k=>{
        const section=llm[k], cost=llm[k+'_cost'];
        return section?title(k==='today'?'Today':'All time')+group(rows(section)+(typeof cost==='number'?stat('Estimated cost','$'+cost.toFixed(4)):'')):'';
      }).join('');
      const extra=Object.fromEntries(Object.entries(d).filter(([k])=>!['llm','elevenlabs','ok'].includes(k)));
      const voice=el?title('ElevenLabs')+group(stat('Plan',el.tier)+(el.limit>0?meter('Characters',el.used||0,el.limit):'')+
        stat('Remaining',el.remaining,el.resets_unix?'Resets '+date(el.resets_unix):'')):'';
      const local=d.local;
      const mix=local?.recent_main_turns>0?card(local.recent_voice_turns,local.recent_main_turns,'Voice turns','Share of recent main chat activity'):'';
      return (mix+periods+rows(extra)+voice||note('No usage has been recorded.'))+to('preferences','Reply preferences');
    }
    function backups(d:Row){
      const last=d.last;
      return group(stat('Last backup',last?(last.ok?'Complete':'Failed'):'None',date(last?.at))+
        stat('File changes',d.uncommitted)+stat('Vault history',d.has_history?'Enabled':'Not set',d.branch)+
        stat('Git remote',d.remote?'Configured':'None'))+
        bar(act('Back up now',b=>confirmChange(b,'Save the vault’s current changes to its history? If GitHub backup is enabled, this sends a copy to the configured remote.',
          ()=>save('/api/backup',{},'POST','Backup complete.')),'ccPrimary')+to('preferences','Backup settings'))+
        title('Private copy')+group(detail('Export your vault','ZIP archive with notes and links',note('This file includes every note and the full entity index. Download it only to a trusted device.')+
        '<a class="ccLink" href="/api/vault/export" download>Download private ZIP'+icon('open',16)+'</a>'));
    }
    function update(d:Row){
      const m=d.monosapiens||{},h=d.hermes||{},running=d.run?.status==='running';
      if(local)return group(stat('Monosapiens',m.commit||'Unknown',m.date)+stat('Hermes',h.installed||'Unknown'))+
        note(d.message||'Updates are managed on this PC.')+link('settings/system','System details');
      const available=m.behind>0||(h.installed&&h.tested&&h.installed!==h.tested);
      return group(stat('Monosapiens',m.commit||'Unknown',m.date)+stat('Hermes',h.installed||'Unknown',h.tested?'Tested with '+h.tested:'')+
        stat('Status',running?'Updating':m.dirty?'Paused':available?'Update available':m.behind===0?'Up to date':'Check on Mac')+
        (d.run?.status?stat('Last update',nice(d.run.status)):''))+
        note(m.dirty?'Save local changes before updating.':'Updates restart Monosapiens. Start an update from the Mac dashboard when you’re ready.')+
        link('settings/system','Open update controls');
    }
    function inventory(d:Row){
      const sources:Record<string,string>={skills:'skills',tools:'tools',addons:'plugins',schedules:'schedules',guild:'skills'};
      const count=(k:string)=>{
        if(demo&&k==='schedules')return 'Drafts on this PC';
        const all=list(d[sources[k]]);
        return all.length?all.filter(x=>x.enabled).length+' of '+all.length+' active':demo?'Mac only':'None installed';
      };
      if(key==='plugins'){
        const all=['skills','tools','plugins'].flatMap(t=>list(d[t]));
        return card(all.filter(x=>x.enabled).length,all.length,'Active capabilities',demo?'Available in this trial':'Managed by Hermes')+
          group(nav('skills',count('skills'),'star')+nav('tools',count('tools'),'edit')+nav('addons',count('addons'),'plus')+nav('schedules',count('schedules'),'time'))+
          title('Explore')+group(nav('hub',local?'Search skills on this PC':'Browse the Hermes catalogue','open')+nav('connectors','Accounts and integrations','shield')+
          nav('mcp','External tools and services','send')+nav('guild',local?'Agent status and conversations':'Capabilities and activity','sun',heading('guild')))+
          (local?hermes():'');
      }
      const source=sources[key],guild=key==='guild',items=list(d[source]).slice();
      const uses=(s:Row)=>Number(s.uses??String(s.note).match(/used (\d+)/i)?.[1]??0);
      items.sort((a,b)=>Number(!!b.enabled)-Number(!!a.enabled)||uses(b)-uses(a)||String(a.name).localeCompare(String(b.name)));
      const enabled=items.filter(s=>s.enabled).length;
      if(demo&&!items.length)return key==='schedules'?note('Scheduled jobs run on the Mac. You can prepare automation drafts in this trial.')+
        btn('tools-automations','Open drafts'+icon('chev',15),'ccLink'):
        note('This trial has no '+titles[key].toLowerCase()+'. Connect your Mac to manage Hermes here.')+to('plugins');
      return (guild?card(enabled,items.length,'Active agents',demo?'Trial capabilities':'Each agent represents a Hermes skill.'):'')+
        (source==='skills'?bar(to('hub','Discover skills','plus')+to('schedules')):'')+
        (demo?note('Open a capability to try it. This trial keeps the built-in set enabled.'):'')+
        filter(items.map(a=>{
          const name=String(a.name||a.id),n=uses(a);
          const assign=act('Draft a task',()=>{
            const field=document.getElementById('dcInput') as HTMLTextAreaElement;
            if(!field)return;
            handle('compose');
            field.value=('Use your '+name+' skill to '+field.value).slice(0,field.maxLength>0?field.maxLength:6000);
            field.dispatchEvent(new Event('input',{bubbles:true}));field.focus();
          },'ccPrimary');
          const toggle=act(a.enabled?'Pause':'Activate',b=>confirmChange(b,(a.enabled?'Pause ':'Enable ')+name+
            ' for the whole workspace?',()=>save('/api/plugins/toggle',{kind:source.slice(0,-1),id:a.id,enabled:!a.enabled})));
          const uninstall=source==='skills'&&!demo&&!a.enabled&&a.group==='user'&&/^[\w-]{1,60}$/.test(name)?
            act('Uninstall',b=>confirmChange(b,'Uninstall the paused skill '+name+' from Hermes? To restore it you’ll need to install it again.',
              ()=>save('/api/skills/hub/'+route(name),{},'DELETE','Skill removed.'))):'';
          const trialActions:Record<string,string>={filing:btn('capture','Add a record','ccBtn ccPrimary'),
            recall:btn('rec-people','Find a contact','ccBtn ccPrimary')+btn('rec-tasks','Review tasks','ccBtn'),
            voice:btn('talk','Try voice','ccBtn ccPrimary')};
          const progress=guild&&!demo?stat('Level '+(Math.floor(n/3)+1),n+' uses')+meter('Next level',n%3*10,30):'';
          return detail(guild?nice(name):name,[a.enabled?'Active':'Paused',a.group].filter(Boolean).join(' · '),
            note(a.description||a.note||'')+(a.description&&a.note?note(a.note):'')+progress+
            (demo?bar(trialActions[a.id]||''):local?(['skills','schedules'].includes(source)&&!a.readonly?bar(toggle):hermes()):
             bar((guild&&a.enabled?assign:'')+toggle+uninstall)),guild?'<span class="ccSeal" aria-hidden="true">'+mark+'</span>':'');
        }),guild?'agents':titles[key].toLowerCase())+
        (key==='schedules'?bar(btn('tools-automations','Edit automations'+icon('chev',15),'ccLink')):'');
    }
    function hub(d:Row){
      return input('query',local?'Installed skills':'Skill catalogue','Search by task or topic','search',q)+bar(act('Search',()=>{
        const q=val('query');
        if(q.length<2)throw Error('Enter at least two characters.');
        void open(key,'',false,q.slice(0,80));
      },'ccPrimary')+to('skills','Installed skills'))+
      (local?hermes():'')+(q?group(list(d.results).map(x=>detail(x.name,[x.source,x.trust].filter(Boolean).join(' · '),note(x.description)+(local?'':bar(
        act('Install skill',b=>confirmChange(b,'Install '+x.id+' from '+x.source+'? Skills can run code. Only install from sources you trust.',
          ()=>save('/api/skills/hub/install',{id:x.id},'POST','Skill installed.','skills'))))))).join('')||note('No matches. Try another search.')):'');
    }
    function mcp(d:Row){
      if(local)return note(d.message||'Manage external tools in Hermes. Refresh here after making changes.')+hermes()+
        filter(list(d.servers).map(s=>stat(s.name,s.kind==='url'?'Web server':'Command server')),'servers');
      return note(description.mcp)+group(list(d.servers).map(s=>detail(s.name,s.kind==='url'?'Web server':'Command server',
        bar(act('Remove server',b=>confirmChange(b,'Remove '+s.name+'? Its tools will be unavailable.',()=>save('/api/mcp/'+route(s.name),{},'DELETE')))))).join('')||note('No servers configured.'))+
        title('Add a server')+group(input('name','Server name','e.g. calendar')+input('url','HTTPS endpoint','https://example.org/mcp','url')+
        note('Use a trusted endpoint without embedded credentials or tokens.')+
        bar(act('Connect server',b=>{
          const name=val('name'),url=val('url');
          let endpoint:URL;
          try{endpoint=new URL(url)}catch{throw Error('Enter a valid HTTPS address.')}
          if(!/^[\w-]{1,60}$/.test(name)||list(d.servers).some(s=>s.name===name))throw Error('Use a unique name of up to 60 letters, digits, underscores or hyphens.');
          if(endpoint.protocol!=='https:'||endpoint.username||endpoint.password||endpoint.search||endpoint.hash)throw Error('Use HTTPS without credentials, query parameters or fragments.');
          confirmChange(b,'Allow Hermes to use external tools from '+endpoint.host+'? Only connect a server you trust.',()=>save('/api/mcp',{name,url}));
        },'ccPrimary')));
    }
    function connectors(d:Row){
      if(local)return note(d.message||'Connect accounts through Hermes, then refresh this list.')+hermes()+
        filter(list(d.connectors).map(c=>stat(nice(c.id),c.connected?'Connected':'Not linked')),'connectors');
      return (d.nous?note('Sign-in opens on your Mac. Refresh after connecting.'):note('Sign in to Nous Portal through the setup app on your Mac first.')+link('plugins/connectors','Open connector settings'))+
        filter(list(d.connectors).sort((a,b)=>Number(b.connected)-Number(a.connected)).map((c,i)=>{
          const label=nice(c.id);
          if(!d.nous)return stat(label,c.connected?'Linked':'Not connected');
          const actions=(op:string,t:string)=>act(t,b=>{
            const alias=val('alias'+i),to=op==='rename'?val('to'+i):'';
            if((alias&&!/^[\w-]{1,60}$/.test(alias))||(op==='rename'&&!/^[\w-]{1,60}$/.test(to)))throw Error('Account names use up to 60 letters, digits, hyphens and underscores.');
            const data=op==='rename'?{name:alias||'default',to}:{alias};
            confirmChange(b,t+' for '+label+' · '+(alias||'main account')+(to?' → '+to:'')+'?',()=>save('/api/connectors/'+route(c.id)+'/'+op,data,'POST',op==='connect'?'Finish sign-in on the Mac, then refresh.':'Saved.'));
          });
          return detail(label,c.connected?'Connected':'Not connected',input('alias'+i,'Account name','Leave blank for the main account')+
            bar(actions('connect',c.connected?'Add account':'Connect'))+(c.connected?input('to'+i,'New name','e.g. work')+
            bar(actions('rename','Rename')+actions('disconnect','Disconnect')):''));
        }),'apps');
    }
    // Older Windows servers and the remote client have no management routes.
    async function nativePanel(){
      const action=(k:string,name:string)=>btn(k,e(name)+icon('chev',15),'ccLink');
      if(key==='settings')return group(session()+
        nav('guide-profile','Name, time zone and personal context','pen','Your profile')+
        nav('personal','Spoken replies, one-tap voice chat and device options','sound','Voice & interaction')+
        nav('appearance','Reading size on this device','moon')+
        nav('access','Microphone, camera and notifications','shield'))+
        title('Workspace')+group(nav('connections','Windows vault, Hermes and voice','mic')+
          nav('plugins','Meeting notes, business cards and memory','star','Available tools')+
          nav('admin','What you can manage on Windows','shield','Access limits'))+
        bar(action('guide','Replay welcome'));
      if(key==='admin')return group(
        stat('Account setup and API keys','On the PC','Open Settings in the signed-in Windows app to manage models and accounts.')+
        stat('Backups and updates','On the PC','Use the Windows app to review local backups and installed versions.')+
        stat('Command approvals',isRemote()?'On the PC':'On this device',isRemote()?'Review requests in the signed-in Windows app.':'Review individual requests in Permissions.'))+
        bar(action('cc-access','Permissions')+action('cc-connections','Check connections'));
      if(key==='appearance')return preferences([]);
      if(key==='access')return access();
      if(key==='plugins')return title('Available here')+
        group(nav('guild','Check the Hermes connection','star')+
          nav('connections','Check the vault and voice','mic'))+
        bar(action('meeting','Meeting notes')+action('rec-scan','Scan a card')+action('rec-memory','Memory'))+
        note('Manage plugins and external accounts in the signed-in Windows app.');
      if(['connections','health','guild'].includes(key)){
        const s=await api('/api/sources');
        const agent=stat('Hermes',s.hermes?'Connected':'Offline','Conversation service',!!s.hermes);
        if(key==='guild')return group(agent)+
          note('Main chat shares your conversation with voice. Topic chats keep separate histories.')+
          bar(action('thread','Main chat')+action('tools-chat','All chats')+action('rec-memory','Memory'));
        return group(stat('Windows vault',s.vault?'Connected':'Offline','Your records and files',!!s.vault)+agent+
          stat('Voice',s.voice?'Active':'Idle',isRemote()?'Live voice sessions on the PC':'English transcription on the PC')+
          stat('Calendar',s.calendar?'Synced':'No sync','Google Calendar',!!s.calendar))+
          note('Voice is idle between conversations. External accounts cannot be connected here.')+
          (!s.hermes?note('Check that Hermes is running on the Windows PC, then refresh. Conversation replies need this service.'):'')+
          bar(action('rec-inventory','Vault inventory')+action('cc-access','Permissions'));
      }
      return note('Open the signed-in app on the Windows PC to manage this setting.')+bar(action('cc-admin','See access limits')+action('tools-settings','Settings'));
    }
    async function load():Promise<string>{
      if(macPhone()){
        const info=note('Your Mac keeps your data. Manage paired devices, services and AI settings there.');
        if(key==='appearance')return preferences([]);
        if(key==='settings')return group(session()+nav('personal','Voice and interaction','mic','On this device')+
          nav('guide-profile','Name, time zone and personal context','pen','Your profile'))+info;
        return info+bar(btn('tools-settings',e('Settings')+icon('chev',15),'ccLink'))
      }
      if(native&&(!local||key==='guild'))return nativePanel();
      if(demo&&macOnly.has(key))return '<div class="ccHero">'+icon('shield',26)+text('Connected Mac required',description[key])+'</div>'+
        note('This trial has no access to the Mac or its credentials.')+to('connections','View trial connections');
      const suffix=refresh&&!demo?'?refresh=1':'';
      switch(key){
        case 'settings':return settings();
        case 'admin':return admin();
        case 'appearance':return preferences(demo?[]:list((await api('/api/settings/app').catch(()=>null))?.settings));
        case 'preferences':return preferences(list((await api('/api/settings/app')).settings));
        case 'connections':return (local?pcModels:connections)(await api('/api/connections'+suffix));
        case 'providers':{
          if(!local)return providers(await api('/api/providers'));
          const [providersData,d]=await Promise.all([api('/api/providers'),api('/api/connections'+suffix)]);
          return pcProviders(providersData,d.models||{});
        }
        case 'keys':return local?keys(await api('/api/settings/keys')):admin();
        case 'access':return access();
        case 'approvals':return approvals(await api('/api/settings/approvals'));
        case 'health':return health(...await Promise.all([api('/api/system'),api('/api/machines').catch(()=>null)]));
        case 'usage':return usage(await api('/api/usage'));
        case 'backups':return backups(await api('/api/backup'));
        case 'update':return update(await api('/api/update'+suffix));
        case 'hub':return hub(q?await api('/api/skills/hub?q='+encodeURIComponent(q)):{});
        case 'mcp':return mcp(await api('/api/mcp'));
        case 'connectors':return connectors(await api('/api/connectors'));
        default:return inventory(await api('/api/plugins'+(!demo&&notice?'?refresh=1':suffix)));
      }
    }
    try{
      const html=await load();
      if(!live())return;
      body.innerHTML=html;
      if(local)body.addEventListener('input',()=>body.querySelector('.ccConfirm')?.remove());
      feedback(notice);
      const query=slot.querySelector<HTMLInputElement>('[name=query]');
      if(query)query.onkeydown=ev=>{
        if(ev.key==='Enter'){ev.preventDefault();body.querySelector<HTMLButtonElement>('.ccPrimary')?.click()}
      };
      const search=slot.querySelector<HTMLInputElement>('[name=filter]');
      if(search)search.oninput=()=>{
        const term=search.value.trim().toLowerCase();
        let matches=0;
        slot.querySelectorAll<HTMLElement>('.ccResults > *').forEach(row=>{
          row.hidden=!(row.textContent||'').toLowerCase().includes(term);
          if(!row.hidden)matches++;
        });
        slot.querySelector<HTMLElement>('.ccList p[role=status]')!.hidden=matches>0;
      };
    }catch{
      if(live()){
        feedback('Couldn’t load this view. Check your connection and try again.',true);
        body.innerHTML=(isNative()?note(isRemote()?'Keep the Windows PC awake and check that the private link is still active.':'Check that the Windows server is running.'):'')+
          bar(link(adminRoute(key),'Open in classic dashboard')+(release?btn('account-session','Check session'+icon('chev',15),'ccLink'):''));
      }
    }finally{body.removeAttribute('aria-busy')}
  }
  function action(k:string){
    if(k.startsWith('cc-do-')){
      const fn=actions.get(k);
      const button=fn&&document.querySelector<HTMLButtonElement>('.ccPanel [data-act="'+k+'"]');
      if(button)fn(button);
      return true;
    }
    if(!k.startsWith('cc-')&&!['tools-settings','tools-plugins','tools-guild'].includes(k))return false;
    const key=k.replace(/^(cc|tools)-/,'');
    if(!Object.prototype.hasOwnProperty.call(titles,key))return false;
    if(!document.querySelector('#dialog .ccPanel')||k.startsWith('tools-')){
      trail=windowsSettings()&&['connections','providers'].includes(key)&&!document.querySelector('#dialog .sheet')?['settings']:[];
      origin=document.querySelector('#dialog .personalSpace')?'personal':
        key==='connections'&&document.querySelector('#dialog .wfSheet')?'calendar':'tools-all';
    }else if(trail.includes(key)){
      trail=trail.slice(0,trail.indexOf(key));
    }else if(active&&active!==key){
      trail.push(active);
    }
    void open(key);
    return true;
  }
  return {action};
}
