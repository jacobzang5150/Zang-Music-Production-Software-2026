'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import {artistNoteNotificationsSchema,mergeArtistNoteNotifications,unreadArtistNotes,type ArtistNoteNotification} from '@/lib/artist-note-notifications';

export function useArtistNoteNotifications(){
 const [unread,setUnread]=useState<ArtistNoteNotification[]>([]);
 const [seenWhileOpen,setSeenWhileOpen]=useState<ArtistNoteNotification[]>([]);
 const opened=useRef(false),loaded=useRef(false),unreadRef=useRef<ArtistNoteNotification[]>([]);
 const dismissed=useRef(new Set<string>()),pending=useRef(new Set<string>()),flushing=useRef(false);
 const flush=useCallback(async()=>{
  if(flushing.current||!pending.current.size)return;
  flushing.current=true;
  try{
   while(pending.current.size){
    const ids=[...pending.current].slice(0,100);
    const response=await fetch('/api/artist-note-notifications',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ids}),keepalive:true});
    if(!response.ok)break;
    for(const id of ids)pending.current.delete(id);
   }
  }catch{/* Retry on the next background refresh. */}
  finally{flushing.current=false}
 },[]);
 const acknowledge=useCallback((notes:ArtistNoteNotification[])=>{
  const fresh=unreadArtistNotes(notes,dismissed.current);
  if(!fresh.length)return;
  for(const note of fresh){dismissed.current.add(note.id);pending.current.add(note.id)}
  unreadRef.current=unreadArtistNotes(unreadRef.current,dismissed.current);
  setUnread(unreadRef.current);
  if(opened.current)setSeenWhileOpen(previous=>mergeArtistNoteNotifications(previous,fresh));
  void flush();
 },[flush]);
 const toggle=useCallback((open:boolean)=>{
  if(open===opened.current)return;
  opened.current=open;
  if(open){setSeenWhileOpen([]);acknowledge(unreadRef.current)}
  else setSeenWhileOpen([]);
 },[acknowledge]);
 useEffect(()=>{
  const controller=new AbortController();
  let loading=false;
  const refresh=async()=>{
   if(document.visibilityState!=='visible'||loading)return;
   void flush();loading=true;
   try{
    const response=await fetch('/api/artist-note-notifications',{cache:'no-store',signal:controller.signal});
    if(!response.ok)return;
    const parsed=artistNoteNotificationsSchema.safeParse(await response.json());
    if(!parsed.success||controller.signal.aborted)return;
    const list=unreadArtistNotes(parsed.data,dismissed.current);
    unreadRef.current=list;setUnread(list);
    // If the user opened the bell before its initial list arrived, treat that
    // first visible list as read. Later arrivals remain unread until the user
    // opens the bell again or clicks their notification.
    if(opened.current&&!loaded.current)acknowledge(list);
    loaded.current=true;
   }catch{/* Poll quietly; the latest known list remains usable. */}
   finally{loading=false}
  };
  void refresh();
  const timer=setInterval(refresh,15000);
  window.addEventListener('focus',refresh);document.addEventListener('visibilitychange',refresh);
  return()=>{controller.abort();clearInterval(timer);window.removeEventListener('focus',refresh);document.removeEventListener('visibilitychange',refresh)};
 },[acknowledge,flush]);
 return {unread,visible:mergeArtistNoteNotifications(seenWhileOpen,unread),toggle,acknowledge};
}
