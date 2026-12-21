// Johannsen's upload endpoint returns a relative filesystem path. Use a single
// representation for note headings on both Windows and Mac.
export function uploadPath(value:unknown):string{
 const path=typeof value==='string'?value.replaceAll('\\','/'):'';
 return /^inbox\/files\/(?!\.{1,2}$)[^/\r\n]+$/.test(path)?path:''
}
