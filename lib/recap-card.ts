import {PDFDocument} from 'pdf-lib';
import type {Recap} from './year-recap.ts';
import {posterWidth,posterHeight,renderRecapPoster} from './recap-poster.ts';

export async function exportRecapCard(data:Recap,sample=false,preview?:HTMLCanvasElement){
 const canvas=preview||document.createElement('canvas');
 if(!preview)await renderRecapPoster(canvas,data,sample);
 const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(value=>value?resolve(value):reject(Error('Unable to export recap artwork.')),'image/png'));
 const pdf=await PDFDocument.create();
 pdf.setTitle('Record Room '+data.year+' Yearly Wrapped'+(sample?' — Sample':''));
 const page=pdf.addPage([posterWidth,posterHeight]),art=await pdf.embedPng(await blob.arrayBuffer());
 page.drawImage(art,{x:0,y:0,width:posterWidth,height:posterHeight});
 return pdf.save();
}
