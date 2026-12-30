export function svg(parent,view='0 0 24 24'){
 const node=document.createElementNS('http://www.w3.org/2000/svg','svg')
 node.setAttribute('viewBox',view);node.setAttribute('aria-hidden','true');parent.append(node);return node
}
export function path(s,d,attr={}){
 const p=document.createElementNS(s.namespaceURI,'path');p.setAttribute('d',d)
 for(const [k,v] of Object.entries(attr))p.setAttribute(k,v)
 s.append(p)
}
