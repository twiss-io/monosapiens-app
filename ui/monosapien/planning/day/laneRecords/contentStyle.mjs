import {readFileSync} from 'node:fs'
const asset=name=>readFileSync(new URL('assets/'+name,import.meta.url))
const face=(subset,range='')=>'@font-face{font-family:Geist;src:url(data:font/woff2;base64,'+
 asset('geist-'+subset+'-wght-normal.woff2').toString('base64')+
 ') format("woff2");font-weight:100 900;font-style:normal;font-display:swap;'+range+'}'
export const geistCss='/* '+asset('OFL-Geist.txt').toString().replace(/[ \t]+$/gm,'')+' */\n'+
 face('latin-ext','unicode-range:U+0100-02FF,U+1D00-1DFF,U+1E00-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF;')+face('latin')+
 readFileSync(new URL('content.css',import.meta.url),'utf8')+
 readFileSync(new URL('glass.css',import.meta.url),'utf8')+
 readFileSync(new URL('boardGlass.css',import.meta.url),'utf8')+
 readFileSync(new URL('presenceGlass.css',import.meta.url),'utf8')
