import type {Metadata} from 'next';
import ArtistEmailPreference from '@/components/artist-email-preference';
import {shareTokenSchema} from '@/lib/project-share';
import '../../share/[token]/shared-project.css';
export const metadata:Metadata={title:'Email notifications | Record Room',robots:{index:false,follow:false},referrer:'no-referrer'};
export const dynamic='force-dynamic';
export default async function NotificationPage({params}:{params:Promise<{confirmation:string}>;searchParams:Promise<{action?:string}>}){
 const {confirmation}=await params;
 return <main className="client-share-page"><div className="client-share-header"><img src="/record-room.webp" alt="Record Room"/><span>Email notifications</span></div>{shareTokenSchema.safeParse(confirmation).success?<ArtistEmailPreference confirmation={confirmation}/>:<h1>This link is unavailable</h1>}</main>;
}
