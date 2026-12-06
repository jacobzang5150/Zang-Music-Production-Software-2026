import {invoiceTotals,type Invoice} from './invoice.ts';
import {invoiceFooter, type InvoiceSettings} from './invoice-settings.ts';
import {invoiceFontPaths,invoiceFontTheme,invoiceHeader} from './invoice-branding.ts';
export const invoiceTerms=['Payment due within 30 days of completion.'];
const escape=(value:unknown)=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]!));
export const invoiceMoney=(value:number)=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',minimumFractionDigits:value%1===0?0:2,maximumFractionDigits:2}).format(value);
export function invoiceDate(value:string,separator='.'){const parts=new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(value));return ['month','day','year'].map(key=>parts.find(part=>part.type===key)?.value).join(separator)}
export function invoiceFilename(invoice:Invoice,userLastName?:string){
 const lastNames=invoice.billTo.split(/\s*\/\s*/).map(name=>name.trim().replace(/,?\s+(?:jr\.?|sr\.?|ii|iii|iv)$/i,'').split(/\s+/).at(-1)||'Client').join(' & ');
 const safe=lastNames.replace(/[<>:"/\\|?*\u0000-\u001f]/g,'').trim()||'Client';
 const surname=userLastName?.trim()||invoice.payee.trim().replace(/,?\s+(?:jr\.?|sr\.?|ii|iii|iv)$/i,'').split(/\s+/).at(-1)||'Studio';
 const user=surname.replace(/[<>:"/\\|?*\u0000-\u001f]/g,'').replace(/\s+/g,' ').trim()||'Studio';
 return `${user} ${safe} Invoice ${invoiceDate(invoice.issuedAt,'-')}.pdf`;
}
/** Group visually for export; preserve every selected item's rate, hours and total. */
export function invoicePrintRows(invoice:Invoice){
 const selected=invoice.lines.filter(line=>line.included&&line.amount>0);
 const isPost=(line:Invoice['lines'][number])=>/post[\s_-]*production/i.test(line.section);
 const post=selected.filter(isPost);
 const rows:{section:string;descriptions:string[];rateLabel:string;quantityLabel:string;amount:number;shaded:boolean;note?:boolean}[]=[];
 let grouped=false,box=0;
 const add=(line:Invoice['lines'][number],section:string)=>rows.push({section,descriptions:[line.name,...(line.details?[line.details]:[])],rateLabel:invoiceMoney(line.rate)+'/'+(line.unit==='hour'?'hr':line.unit),quantityLabel:String(line.quantity),amount:line.amount,shaded:box%2===0});
 for(const line of selected){
  if(!isPost(line)){add(line,line.section);box++;continue;}
  if(grouped)continue;grouped=true;
  post.forEach((item,index)=>add(item,index===0?'Post production':''));box++;
 }
 for(const note of invoice.noteRows||[]){if(note.text.trim())rows.push({section:'',descriptions:note.text.split(/\r?\n/).filter(text=>text.trim()),rateLabel:'',quantityLabel:'',amount:0,shaded:box++%2===0,note:true})}
 return rows;
}
export function invoiceHtml(invoice:Invoice,paid=false,settings?:InvoiceSettings,accountEmail=''){
 const totals=invoiceTotals(invoice,paid),header=invoiceHeader(invoice.payee,settings),paths=invoiceFontPaths(accountEmail);
 const headingPath=invoiceFontTheme(accountEmail)==='classic'?'/invoice-fonts/copperplate-display.otf':paths.heading;
 const headerMarkup=`<header class="brand"><div class="brand-name">${escape(header.name)}</div>${header.subtitle?`<div class="brand-subtitle">${escape(header.subtitle)}</div>`:''}${header.contacts.length?`<div class="brand-contacts">${header.contacts.map(line=>`<span>${line.url?`<a href="${escape(line.url)}">${escape(line.text)}</a>`:escape(line.text)}</span>`).join('')}</div>`:''}</header>`;
 return `<!doctype html><html><head><meta charset="utf-8"><title>${escape(invoiceFilename(invoice).slice(0,-4))}</title><style>@page{size:letter;margin:36pt}*{box-sizing:border-box}@font-face{font-family:InvoiceBody;src:url(${paths.body})}@font-face{font-family:InvoiceHeading;src:url(${headingPath})}body{font:11pt InvoiceBody,sans-serif;color:#000;margin:0;line-height:1.4}.brand{display:block;width:100%;margin:16pt 0 40pt;text-align:center}.brand-name{font:28pt InvoiceHeading,serif}.brand-subtitle{font:italic 13pt InvoiceBody,sans-serif;margin-top:0pt}.brand-contacts{display:flex;flex-wrap:wrap;justify-content:center;gap:4pt 12pt;font:8pt InvoiceBody,sans-serif;margin-top:5pt}.brand a{color:inherit;text-decoration:none}.info{display:flex;justify-content:space-between;gap:30px;font:12pt InvoiceHeading,serif}.bill{max-width:52%}.project{font:11px Arial,sans-serif;margin-top:6pt}h1{font:28pt InvoiceHeading,serif;margin:22pt 0 48pt}table{width:100%;border-collapse:collapse;table-layout:fixed}th{font:12pt InvoiceHeading,serif;padding:8pt 4pt;text-align:center}td{padding:10pt 4pt;vertical-align:top}tbody tr:nth-child(odd){background:#ededed}th:first-child,td:first-child{width:38%;text-align:left}th:nth-child(2),td:nth-child(2){width:23%;text-align:center}th:nth-child(3),td:nth-child(3){width:17%;text-align:center}th:last-child,td:last-child{text-align:center}tr{break-inside:avoid}.item-section{display:block;font:11pt InvoiceHeading,serif}small{display:block;font-size:11pt;margin-top:3px}.totals{margin:25pt 0 0 auto;text-align:right;font:12pt InvoiceHeading,serif}.terms{break-inside:avoid;margin-top:0}.terms h2{font:12pt InvoiceHeading,serif;margin:0 0 4pt}.terms p{font-size:11pt;margin:2pt 0}</style></head><body>${headerMarkup}<div class="info"><div class="bill">Bill To: ${escape(invoice.billTo)}</div><div>Project: ${escape(invoice.projectTitle)}<br>Invoice No: ${escape(invoice.number)}<br>Invoice Date: ${escape(invoiceDate(invoice.issuedAt))}<br>Due Date: ${escape(invoiceDate(invoice.dueAt))}</div></div><h1>Invoice</h1><table><thead><tr><th>Description</th><th>Unit Price</th><th>Quantity</th><th>Total</th></tr></thead><tbody>${invoicePrintRows(invoice).map(line=>line.note?`<tr style="background:${line.shaded?'#ededed':'#fff'}"><td colspan="4" style="width:auto;text-align:left">${line.descriptions.map(text=>escape(text)).join('<br>')}</td></tr>`:`<tr style="background:${line.shaded?'#ededed':'#fff'}"><td>${line.section.trim()?`<span class="item-section">${escape(line.section)}</span>`:''}${line.descriptions.map(text=>escape(text)).join('<br>')}</td><td>${escape(line.rateLabel)}</td><td>${escape(line.quantityLabel)}</td><td>${escape(invoiceMoney(line.amount))}</td></tr>`).join('')}</tbody></table><div class="totals">Total: ${escape(invoiceMoney(totals.total))}${totals.received?`<br>Payments Received: ${escape(invoiceMoney(totals.received))}<br>Balance Due: ${escape(invoiceMoney(totals.balance))}`:''}${paid?'<br>PAID':''}</div>${invoiceFooter(invoice.payee,settings).length?`<div class="terms"><h2>Terms and Conditions</h2>${invoiceFooter(invoice.payee,settings).map(line=>`<p>${line.url?`<a style="color:inherit;text-decoration:none" href="${escape(line.url)}">${escape(line.text)}</a>`:escape(line.text)}</p>`).join('')}</div>`:''}</body></html>`;
}
