import type {Metadata} from 'next';
import {Check,ArrowLeft,ChevronRight} from 'lucide-react';
import {readShare} from '@/lib/project-share-store';
import SharedProjectRefresh from '@/components/shared-project-refresh';
import ArtistEmailNotifications from '@/components/artist-email-notifications';
import {artistNotificationsAvailable} from '@/lib/artist-notifications';
import ArtistDrive from '@/components/artist-drive-window';
import ArtistNotes from '@/components/artist-notes';
import {projectShareTitle,groupSharedProjects,type ProjectShareView} from '@/lib/project-share';
import './shared-project.css';

export const dynamic='force-dynamic';
type SharePageProps={params:Promise<{token:string}>;searchParams:Promise<{project?:string|string[];client?:string|string[]}>};
export async function generateMetadata({params,searchParams}:SharePageProps):Promise<Metadata>{
 const {token}=await params,query=await searchParams;
 const view=await readShare(token,typeof query.project==='string'?query.project:undefined).catch(()=>null);
 const title=view?projectShareTitle(view.project):'Project progress | Record Room';
 const description='View your project progress in Record Room.';
 const logo='https://recordroomhq.com/record-room.webp';
 return {title,description,robots:{index:false,follow:false},referrer:'no-referrer',
  openGraph:{title,description,siteName:'Record Room',type:'website',images:[{url:logo,alt:'Record Room'}]},
  twitter:{card:'summary',title,description,images:[logo]}};
}
const pct=(value:number)=>Math.round(value)+'%';
function Meter({value}:{value:number}){return <div className="client-meter" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value)}><span style={{width:pct(value)}}/></div>}
function Checkmark({checked}:{checked:boolean}){return <span className={'client-check'+(checked?' checked':'')} role="img" aria-label={checked?'Complete':'Incomplete'}>{checked&&<Check size={13} strokeWidth={3}/>}</span>}
const money=(n:number)=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(n);

function SharedBudget({view}:{view:ProjectShareView}){
 if(!view.showBudget)return null;
 return <section className="client-budget"><div className="client-budget-heading"><h2>Budget</h2>{view.budgetProjectNames.length>0&&<span className="client-muted">{view.budgetProjectNames.join(' · ')}</span>}</div>{!view.budget?
  <p className="client-muted">The budget is currently unavailable for this shared link.</p>:
  <>
  <div className="client-budget-total"><div><span>Project total</span><strong>{money(view.budget.total)}</strong></div>{view.budget.estimate!==null&&<div><span>Estimate</span><strong>{money(view.budget.estimate)}</strong></div>}</div>
  {view.budget.sections.map((section,i)=><section className="client-budget-section" key={i}><h3>{section.name}</h3><div className="client-budget-scroll"><table><thead><tr><th>Description</th><th>Unit price</th><th>Quantity</th><th>Total</th></tr></thead><tbody>{section.rows.map((row,j)=><tr key={j}><td>{row.name}{row.details&&<small>{row.details}</small>}</td><td>{row.rate===null?'—':money(row.rate)+'/'+row.unit}</td><td>{row.quantity??'—'}</td><td>{money(row.total)}</td></tr>)}</tbody></table></div></section>)}</>}
 </section>;
}

export default async function SharedProjectPage({params,searchParams}:SharePageProps){
 const {token}=await params,query=await searchParams;
 let view:ProjectShareView|null=null,unavailable=false;
 try{view=await readShare(token,typeof query.project==='string'?query.project:undefined)}catch{unavailable=true}
 if(!view)return <main className="client-share-page"><div className="client-share-header"><img src="/record-room.webp" alt="Record Room"/></div><div className="client-share-empty"><h1>{unavailable?'Project temporarily unavailable':'This shared link is unavailable'}</h1><p>{unavailable?'Please try again shortly.':'Ask your producer for an updated link.'}</p></div></main>;
 const p=view.project,base='/share/'+token;
 const directory=query.client==='1'&&view.canBrowseClient;
 const projectHref=(id:string)=>base+'?project='+encodeURIComponent(id);
 const groups=groupSharedProjects(view.projects);
 const groupList=(title:string,projects:ProjectShareView['projects'])=>projects.length>0&&<section className="client-project-directory"><h2>{title}</h2>{projects.map(project=><a className="client-project-item" href={projectHref(project.id)} key={project.id}><span><strong>{project.name}</strong><small>{project.type}{project.delivered?' · Delivered':''}</small></span><ChevronRight size={20}/></a>)}</section>;
 return <main className="client-share-page">
  <SharedProjectRefresh/>
  <div className="client-share-header"><img src="/record-room.webp" alt="Record Room"/><span>Artist view</span></div>
  {directory?<><a className="client-back" href={projectHref(p.id)}><ArrowLeft size={17}/> Back to project</a><h1>{p.client}</h1>{groupList("Ongoing projects",groups.ongoing)}{groupList("Past projects",groups.past)}</>:
  <>
   <div className="client-project-heading"><div className="client-project-title"><div className="client-eyebrow">{p.type}{p.delivered?' · Delivered':''}</div><h1>{view.canBrowseClient?<a href={projectHref(p.id)+'&client=1'}>{p.client}<ChevronRight size={22} aria-hidden="true"/></a>:p.client}</h1><p>{p.name}</p></div>
    {artistNotificationsAvailable()&&<ArtistEmailNotifications key={p.id} token={token} project={p.id}/>}
    {p.driveUrl&&<ArtistDrive key={p.id} token={token} project={p.id}/>}</div>
   <div className="client-overall"><div><span>Project progress</span><strong>{pct(p.progress)}</strong></div><Meter value={p.progress}/></div>
   <section className="client-songs"><h2>Completion stages</h2>
    <div className="client-song-grid">{p.songs.map(song=><article className="client-song" key={song.id}><div className="client-song-heading"><h3>{song.name}</h3><span>{pct(song.progress)}</span></div><Meter value={song.progress}/><div className="client-stages">{song.stages.map(stage=><div key={stage.id}><div className={'client-stage'+(stage.checked?' checked':'')}><Checkmark checked={stage.checked}/><span>{stage.name}</span></div>{stage.substages.map(child=><div key={child.id} className={'client-stage client-substage'+(child.checked?' checked':'')}><Checkmark checked={child.checked}/><span>{child.name}</span></div>)}</div>)}</div></article>)}</div>
   </section>
   <SharedBudget view={view}/>
   <ArtistNotes key={p.id} token={token} project={p.id}/>
  </>}
 </main>;
}
