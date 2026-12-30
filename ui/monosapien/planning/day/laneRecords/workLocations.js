import {cities,countries} from './workAtlasData.js'

// Natural Earth city coordinates and country *label* points, not business
// addresses. Never send private location names to a geocoder or infer a city
// from a broad region. Explicit country qualifiers override city popularity.
const key=s=>String(s||'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[.'’]/g,'').replace(/\s+/g,' ').trim()
const capitalised=(s)=>s.toUpperCase()===s
const towns=new Map(),states=new Map()
for(const [name,iso2,iso3,lon,lat] of countries){
 for(const alias of [name,iso2,iso3])if(alias&&alias!=='-99')states.set(key(alias),[iso2,lon,lat])
}
for(const [name,iso2,lon,lat,population] of cities){
 const city=key(name)
 if(!towns.has(city))towns.set(city,[])
 towns.get(city).push([iso2,lon,lat,population])
}
const aliases=new Map(Object.entries({
 'new york city':'new york',nyc:'new york',kl:'kuala lumpur',sg:'singapore',jb:'johor bahru',
 'sao paolo':'sao paulo','ho chi minh':'ho chi minh city',saigon:'ho chi minh city',hk:'hong kong',
 'hong kong sar':'hong kong','penang':'george town, my','bali':'denpasar, id','sydney cbd':'sydney, au',
 'sf':'san francisco, us','la':'los angeles, us','bangalore':'bengaluru','bombay':'mumbai',
 'pudong':'shanghai','seoul capital area':'seoul',uk:'gb',uae:'ae','united states':'us','south korea':'kr',
 'republic of korea':'kr',vietnam:'vn',turkiye:'tr','czech republic':'cz','ivory coast':'ci'
}))
const qualifiers=new Map([['uk','gb'],['uae','ae'],['united states','us'],['south korea','kr'],['turkiye','tr']])
export function locateWork(input){
 if(!input||typeof input!=='string')return null
 const place=key(input)
 const [name,country,...excess]=(aliases.get(place)||place).split(/\s*,\s*/)
 if(excess.length||!name)return null
 const state=country&&states.get(qualifiers.get(country)||country)
 if(country&&!state)return null
 const matches=towns.get(name)||towns.get(place)||[]
 const filtered=country?matches.filter(r=>r[0]===state[0]):matches
 // A dominant world city is the default (e.g. London). Require a country
 // rather than placing ambiguous smaller cities on the wrong continent.
 if(filtered.length){
   if(filtered.length>1&&filtered[0][3]<filtered[1][3]*4)return null
   return filtered[0].slice(1,3)
 }
 if(country)return null
 const region=states.get(name)
 if(region&&(name.length>3||capitalised(input.trim())||aliases.has(place)||['us','usa'].includes(name)))return region.slice(1)
 return null
}
