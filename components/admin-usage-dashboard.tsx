'use client';
import {useEffect,useMemo,useState} from 'react';
import {ArrowLeft,BarChart3,RefreshCw,Search,UserRound,ChevronRight} from 'lucide-react';
import {featureLabels,usageAccountMatches,type UsageAccount,type UsageSummary} from '@/lib/account-usage';
import './admin-usage-dashboard.css';

const number=(n:number)=>n.toLocaleString();
const date=(v:string|null|undefined)=>v?new Date(v).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'}):'Not recorded';
const time=(v:string|null|undefined)=>v?new Date(v).toLocaleString(undefined,{month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'}):'Not recorded';
function Stat({label,value}:{label:string;value:number|string}){return <div className="usage-stat"><small>{label}</small><strong>{typeof value==='number'?number(value):value}</strong></div>}
function UsageDetails({account,summary}:{account:UsageAccount;summary:UsageSummary}){
 const max=Math.max(1,...summary.daily.map(day=>day.checkoffs));
 return <div className="usage-detail-content">
  <div className="usage-detail-heading"><div><h2>{account.name.trim()||account.email}</h2><p>{account.email}</p></div><span className="usage-verified">{account.verified?'Verified':'Unverified'}</span></div>
  <div className="usage-dates"><div><small>Joined</small><strong>{date(account.createdAt)}</strong></div><div><small>Last recorded activity</small><strong>{time(summary.lastRecordedActivity)}</strong></div><div><small>Last sign-in</small><strong>{time(summary.lastSignIn)}</strong></div></div>
  <section className="usage-group"><h3>Workspace overview</h3><div className="usage-stat-grid"><Stat label="Total projects" value={summary.totalProjects}/><Stat label="In progress" value={summary.activeProjects}/><Stat label="On hold" value={summary.onHoldProjects}/><Stat label="Delivered" value={summary.deliveredProjects}/><Stat label="Songs" value={summary.songs}/><Stat label="Clients" value={summary.clients}/></div></section>
  <section className="usage-group"><h3>Activity <span>Last 30 days</span></h3><div className="usage-stat-grid usage-stat-grid-2"><Stat label="Recorded active days" value={summary.activeDays30}/><Stat label="Stage checkoffs" value={summary.checkoffs30}/></div>
   <div className="usage-chart" role="img" aria-label={`Thirty-day activity: ${summary.activeDays30} recorded active days and ${summary.checkoffs30} recorded stage checkoffs`}>{summary.daily.map(d=><div className="usage-chart-day" key={d.day} title={d.day+': '+d.checkoffs+' checkoffs'+(d.active?', workspace visited':'')}><div className="usage-chart-track"><span style={{height:d.checkoffs?Math.max(5,d.checkoffs/max*100)+'%':'0%'}}/></div><i className={d.active?'visited':''}/></div>)}</div>
   <div className="usage-chart-labels"><span>{summary.daily[0]?.day.slice(5)}</span><span>{summary.daily.at(-1)?.day.slice(5)}</span></div>
   <div className="usage-chart-legend"><span><i/> Stage checkoffs</span><span><i className="usage-visit-indicator"/> Active day</span></div>
   <p className="usage-help">Active days and feature visits are recorded starting December 18, 2026. Earlier checkoff history is included where available. Days use UTC.</p>
  </section>
  <section className="usage-group"><h3>Features <span>Days opened in the last 30 days</span></h3><div className="usage-feature-list">{Object.entries(featureLabels).map(([key,label])=>{const days=summary.featureDays[key as keyof typeof featureLabels]||0;return <div className="usage-feature" key={key}><span>{label}</span><div className="usage-feature-track"><i style={{width:days/30*100+'%'}}/></div><strong>{days}</strong></div>})}</div></section>
  <section className="usage-group"><h3>Saved feature records</h3><div className="usage-stat-grid"><Stat label="Budgets stored" value={summary.budgets}/><Stat label="Invoices stored" value={summary.invoices}/><Stat label="Artist links" value={summary.artistLinks}/><Stat label="Saved timers" value={summary.savedTimers}/><Stat label="Project templates" value={summary.templates}/><Stat label="Drive connection" value={summary.driveConnected?'Connected':'Not connected'}/></div></section>
 </div>
}
export default function AdminUsageDashboard({onBack}:{onBack:()=>void}){
 const [accounts,setAccounts]=useState<UsageAccount[]>([]),[query,setQuery]=useState(''),[selected,setSelected]=useState<string|null>(null),[summary,setSummary]=useState<UsageSummary|null>(null),[loading,setLoading]=useState(true),[detailLoading,setDetailLoading]=useState(false),[error,setError]=useState(''),[detailError,setDetailError]=useState(''),[refresh,setRefresh]=useState(0);
 useEffect(()=>{const controller=new AbortController();setLoading(true);setError('');void fetch('/api/admin/usage',{cache:'no-store',signal:controller.signal}).then(async r=>{if(!r.ok)throw Error(r.status===403?'Owner access required.':'Could not load accounts.');const result=await r.json() as {users:UsageAccount[]};setAccounts(result.users.sort((a,b)=>(a.name.trim()||a.email).localeCompare(b.name.trim()||b.email)))}).catch(e=>{if(!controller.signal.aborted)setError(e.message)}).finally(()=>{if(!controller.signal.aborted)setLoading(false)});return()=>controller.abort()},[refresh]);
 useEffect(()=>{if(!selected){setSummary(null);return;}const controller=new AbortController();setSummary(null);setDetailLoading(true);setDetailError('');void fetch('/api/admin/usage?id='+encodeURIComponent(selected),{cache:'no-store',signal:controller.signal}).then(async r=>{if(!r.ok)throw Error(r.status===404?'Account no longer exists.':'Could not load account usage.');const data=await r.json() as UsageSummary;if(!controller.signal.aborted)setSummary(data)}).catch(e=>{if(!controller.signal.aborted)setDetailError(e.message)}).finally(()=>{if(!controller.signal.aborted)setDetailLoading(false)});return()=>controller.abort()},[selected,refresh]);
 const filtered=useMemo(()=>accounts.filter(a=>usageAccountMatches(a,query)),[accounts,query]);
 const account=accounts.find(a=>a.id===selected);
 return <div className="usage-dashboard">
  <div className="usage-toolbar"><button type="button" onClick={onBack}><ArrowLeft size={16}/> Back to settings</button><button type="button" onClick={()=>setRefresh(v=>v+1)} aria-label="Refresh usage"><RefreshCw size={16}/> Refresh</button></div>
  <div className="usage-dashboard-grid"><aside className="usage-account-list"><div className="usage-list-heading"><h2>Accounts</h2><span>{accounts.length}</span></div><label className="usage-search"><Search size={16}/><input aria-label="Search accounts" placeholder="Search name or email" value={query} onChange={e=>setQuery(e.target.value)}/></label>
   {loading?<p className="usage-help" role="status">Loading accounts…</p>:error?<p role="alert">{error}</p>:filtered.length===0?<p className="usage-help">No matching accounts.</p>:<div className="usage-accounts">{filtered.map(a=><button key={a.id} type="button" className={'usage-account'+(a.id===selected?' selected':'')} aria-pressed={a.id===selected} onClick={()=>{if(a.id!==selected){setSummary(null);setDetailLoading(true);setSelected(a.id)}}}><UserRound size={18}/><span><strong>{a.name.trim()||a.email}</strong><small>{a.email}</small></span><ChevronRight size={16}/></button>)}</div>}
  </aside><div className="usage-detail">{!selected?<div className="usage-empty"><BarChart3 size={30}/><h2>Select an account</h2><p>View workspace statistics and feature usage.</p></div>:detailLoading?<p className="usage-help" role="status">Loading usage…</p>:detailError?<p role="alert">{detailError}</p>:account&&summary?<UsageDetails account={account} summary={summary}/>:null}</div></div>
  <p className="usage-help">Read-only aggregate statistics. Project names, client details, notes, Drive files and financial values are excluded. Account-detail access is audit-logged.</p>
 </div>
}
