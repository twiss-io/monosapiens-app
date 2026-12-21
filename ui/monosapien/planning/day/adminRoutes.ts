export const hudPages=[
  ['','Home'],['chat','Chat'],['lifeos','Life OS'],['chronicle','Chronicle'],
  ['business','Business'],['projects','Projects'],['calendar','Calendar'],['tasks','Tasks'],
  ['people','People'],['knowledge','Knowledge'],['automations','Automations'],
  ['plugins','Plugins'],['guild','Agent Guild'],['settings','Settings']
];

// Paths are local to this installation. Never carry a sign-in fragment, remote
// ticket, query string or a caller-supplied host over to the admin dashboard.
export function hudUrl(route=''){
  const current=location.pathname.replace(/\/index\.html$/, '/').replace(/\/?$/, '/');
  const configured=document.querySelector<HTMLMetaElement>('meta[name="monosapiens-admin-path"]')?.content;
  const fallback=current==='/hud/'?'/hud/classic/':'/hud/';
  const base=configured&&/^\/hud\/(?:[a-zA-Z0-9_-]+\/)*$/.test(configured)&&
    !configured.startsWith('/hud/cockpit/')&&configured!==current?configured:fallback;
  return /^[a-z0-9_-]+(?:\/[a-z0-9_-]+)*$/i.test(route)?base+'#/'+route:base;
}

// A direct /hud/ visit stays in the cockpit after cutover. Only the existing
// HUD router's named bookmarks belong to the preserved dashboard. Its router
// decodes each segment separately, including note names with spaces.
export function forwardHudBookmark(){
  if(location.hash==='#/chat/main')return false;
  if(!/^\/hud(?:\/index\.html|\/)?$/.test(location.pathname))return false;
  const [page,...raw]=location.hash.replace(/^#\/?/,'').replace(/\/$/,'').split('/');
  if(!page||!hudPages.some(([id])=>id===page)||raw.length>4)return false;
  let parts:string[];
  try{parts=raw.map(decodeURIComponent)}catch{return false}
  if(parts.some(s=>s==='.'||s==='..'||!s.trim()||!/^[\p{L}\p{M}\p{N} _.-]{1,255}$/u.test(s)))return false;
  location.replace(hudUrl(page)+parts.map(s=>'/'+encodeURIComponent(s)).join(''));
  return true;
}

// Subpages supported by the installed HUD's settings.js and plugins.js.
const sections:Record<string,string>={
  settings:'settings',admin:'settings',preferences:'settings/app',appearance:'settings/app',
  connections:'settings/connections',access:'settings/connections',providers:'settings/providers',keys:'settings/keys',
  approvals:'settings/hermes',health:'settings/system',usage:'settings/usage',backups:'settings/app',
  update:'settings/system',plugins:'plugins',skills:'plugins/skills',tools:'plugins/tools',
  addons:'plugins/plugins',schedules:'automations',guild:'guild',hub:'plugins/hub',
  connectors:'plugins/connectors',mcp:'plugins/mcp'
};

export function adminRoute(key:string){
  return Object.prototype.hasOwnProperty.call(sections,key)?sections[key]:'settings';
}
