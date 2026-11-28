'use client';
import {useStudio} from './record-room';
import {useState} from 'react';
import {ReceiptText} from 'lucide-react';
import ProjectInvoice from './project-invoice';
import {playPaymentBurst} from '@/lib/payment-celebration';
import {paymentStatus,type Project} from '@/lib/projects';
type Saved=Project&{revision:number};
export default function DeliveryPanel({project,busy,today,onChange}:{project:Saved;busy:boolean;today:Date;onChange:(p:Saved,afterSave?:()=>Promise<boolean>)=>void}){
 const {settings}=useStudio();
 const status=paymentStatus(project,today);
 const [invoiceRequest,setInvoiceRequest]=useState(0);
 return <section className="delivery-panel"><div className="section-title"><h3>Delivery & payment</h3><span className={status.state==='overdue'?'late':''}>{status.state==='undelivered'?'Not delivered':status.state==='paid'?'Payment received':status.state==='overdue'?'Payment overdue':`${status.daysRemaining} days until payment is due`}</span></div><div className="delivery-checks"><button type="button" className="stage delivery-invoice-control" disabled={busy} onClick={()=>setInvoiceRequest(value=>value+1)}><ReceiptText size={20} aria-hidden="true"/><span>Invoice</span></button><label className="stage"><input type="checkbox" checked={!!project.deliveredAt} disabled={busy} onChange={e=>{if(!e.target.checked&&project.paymentReceivedAt&&!confirm('Undo delivery and clear the payment received check?'))return;onChange({...project,deliveredAt:e.target.checked?new Date().toISOString():null,paymentReceivedAt:e.target.checked?project.paymentReceivedAt:null})}}/><span>Delivered{project.deliveredAt&&<small>{new Date(project.deliveredAt).toLocaleDateString()}</small>}</span></label><label className="stage"><input type="checkbox" checked={!!project.paymentReceivedAt} disabled={busy||!project.deliveredAt} onChange={e=>{const checkbox=e.currentTarget;const checked=checkbox.checked;onChange({...project,paymentReceivedAt:checked?new Date().toISOString():null},checked&&settings.moneyExplosion?()=>playPaymentBurst(checkbox):undefined)}}/><span>Payment received<small>{project.paymentReceivedAt?new Date(project.paymentReceivedAt).toLocaleDateString():status.dueAt?`Due ${status.dueAt.toLocaleDateString()}`:'Available after delivery'}</small></span></label></div><ProjectInvoice project={project} openRequest={invoiceRequest}/></section>;
}
