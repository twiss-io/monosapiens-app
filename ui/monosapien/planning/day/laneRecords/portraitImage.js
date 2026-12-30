// Miniatures use the same illuminated sculpture as Overview. Key the
// unlit pixels to alpha so glass and light surfaces show through the art.
export function portraitImage(image){
 const id='monoPortraitAlpha'
 if(!document.getElementById(id)){
   const ns='http://www.w3.org/2000/svg'
   const svg=document.createElementNS(ns,'svg')
   svg.setAttribute('aria-hidden','true')
   svg.setAttribute('width','0');svg.setAttribute('height','0')
   svg.style.position='absolute'
   const filter=document.createElementNS(ns,'filter')
   filter.id=id
   filter.setAttribute('color-interpolation-filters','sRGB')
   const color=document.createElementNS(ns,'feColorMatrix')
   color.setAttribute('values','1.12 0 0 0 .03  0 1.12 0 0 .03  0 0 1.12 0 .03  .8 2.6 .3 0 -.12')
   filter.append(color);svg.append(filter)
   document.body.append(svg)
 }
 image.style.filter='url(#'+id+')'
 image.style.mixBlendMode='normal'
 image.style.background='transparent'
 return image
}
