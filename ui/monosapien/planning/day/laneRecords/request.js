// Keep one request boundary for the desktop and its offline test adapter.
export async function desktopRequest(path,options){
  return await fetch(path,options)
}
