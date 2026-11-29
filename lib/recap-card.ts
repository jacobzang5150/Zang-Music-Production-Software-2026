import {PDFDocument,StandardFonts,rgb} from 'pdf-lib';
import type {Recap} from '@/components/year-recap';
export async function exportRecapCard(data:Recap,sample=false){
 const pdf=await PDFDocument.create(),page=pdf.addPage([960,600]),regular=await pdf.embedFont(StandardFonts.Helvetica),bold=await pdf.embedFont(StandardFonts.HelveticaBold);
 const ink=rgb(.96,.93,.94),muted=rgb(.65,.58,.62),accent=rgb(.98,.38,.47),panel=rgb(.13,.10,.12);
 const clean=(s:string)=>s.replace(/[^\x20-\x7e]/g,' - ');
 function text(value:string,x:number,y:number,size:number,color=ink,heavy=false,max=650){let s=clean(value);const font=heavy?bold:regular;while(font.widthOfTextAtSize(s,size)>max&&s.length>1)s=s.slice(0,-1);if(s!==clean(value))s=s.slice(0,-3)+'...';page.drawText(s,{x,y,size,font,color})}
 page.drawRectangle({x:0,y:0,width:960,height:600,color:rgb(.055,.045,.06)});
 page.drawRectangle({x:0,y:588,width:960,height:12,color:accent});
 text('RECORD ROOM',36,550,12,accent,true);text('YOUR YEAR, ON RECORD.',36,510,30,ink,true);text(String(data.year),765,510,58,accent,true,160);
 text(sample?'SAMPLE DATA / FICTIONAL STUDIO':'ANNUAL STUDIO RECAP',36,486,9,muted);
 const counts=[['SINGLES',data.counts.Single],['EPS',data.counts.EP],['LPS',data.counts.LP],['OVERDUBS',data.counts.Overdub]];
 counts.forEach(([label,n],i)=>{const x=36+i*222;page.drawRectangle({x,y:388,width:210,height:76,color:panel});text(String(n),x+14,419,29,accent,true,160);text(String(label),x+14,402,9,muted,true)});
 const duration=(r:Recap['fastest'])=>r?r.name+' / '+Math.round(r.days)+' days':'Not available - no recorded start dates';
 const money=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(data.fees);
 const rows=[['PRODUCTION INCOME',money+' / reimbursements excluded'],['MOST FREQUENT CLIENT',data.topClient],['HIGHEST-PAYING CLIENT',data.topPaying],['FASTEST PROJECT',duration(data.fastest)],['LONGEST PROJECT',duration(data.longest)]];
 rows.forEach(([label,value],i)=>{const y=340-i*47;if(i%2===0)page.drawRectangle({x:36,y:y-14,width:888,height:43,color:panel});text(label,50,y+2,9,muted,true,220);text(value,290,y,14,i===0?accent:ink,i===0,615)});
 text('Delivered projects in the local calendar year. Income: fee lines on fully paid invoices; shared invoices counted once.',36,74,9,muted,false,888);
 text('Duration: recorded creation to delivery. '+data.unknownDuration+' missing start dates; '+data.missing+' paid projects without invoices.',36,58,9,muted,false,888);
 text('© RECORD ROOM '+data.year,36,27,9,accent,true);text('YEAR ON RECORD',800,27,9,muted,true,124);
 return pdf.save();
}
