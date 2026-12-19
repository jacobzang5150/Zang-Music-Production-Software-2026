import {z} from 'zod';
export const artistNoteNotificationSchema=z.object({
 id:z.string().uuid(),projectId:z.string().min(1).max(80),client:z.string(),project:z.string(),updatedAt:z.string()
});
export type ArtistNoteNotification=z.infer<typeof artistNoteNotificationSchema>;
export const artistNoteNotificationsSchema=z.array(artistNoteNotificationSchema);
export const artistNoteAcknowledgmentSchema=z.object({ids:z.array(z.string().uuid()).min(1).max(100)}).strict();
export function mergeArtistNoteNotifications(previous:ArtistNoteNotification[],incoming:ArtistNoteNotification[]){
 // Keep one latest item per project, even if multiple saves arrive while open.
 const byProject=new Map<string,ArtistNoteNotification>();
 for(const note of [...previous,...incoming]){
  const old=byProject.get(note.projectId);
  if(!old||Date.parse(note.updatedAt)>=Date.parse(old.updatedAt))byProject.set(note.projectId,note);
 }
 return [...byProject.values()].sort((a,b)=>Date.parse(b.updatedAt)-Date.parse(a.updatedAt));
}
export function unreadArtistNotes(notes:ArtistNoteNotification[],dismissed:ReadonlySet<string>){
 return notes.filter(note=>!dismissed.has(note.id));
}
