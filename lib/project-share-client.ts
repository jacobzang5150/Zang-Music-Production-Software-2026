// Reserve clipboard access during the original click, even though the latest
// sharing settings must be confirmed by the server before we can copy the link.
export async function copyShareAfterSave(
 saveLink:()=>Promise<string>,
 clipboard:Pick<Clipboard,'write'|'writeText'>|undefined,
 Item:typeof ClipboardItem|undefined
):Promise<boolean>{
 const confirmed=saveLink();
 let deferred:Promise<boolean>|undefined;
 if(clipboard?.write&&Item){
  const blob=confirmed.then(url=>new Blob([url],{type:'text/plain'}));
  // Some browsers throw before consuming the blob promise.
  void blob.catch(()=>{});
  try{
   deferred=clipboard.write([new Item({'text/plain':blob})]).then(()=>true,()=>false);
  }catch{/* Fall back to writeText after saving. */}
 }
 // Do not report copy success (or fall back to an older link) if saving fails.
 const url=await confirmed;
 if(deferred&&await deferred)return true;
 try{
  if(!clipboard)return false;
  await clipboard.writeText(url);
  return true;
 }catch{return false}
}
