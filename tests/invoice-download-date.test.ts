import test from 'node:test';
import assert from 'node:assert/strict';
import {PDFDocument} from 'pdf-lib';
import {createInvoice,invoiceForDownload} from '../lib/invoice.ts';
import {createBudget} from '../lib/budget.ts';
import {newProject} from '../lib/projects.ts';
import {invoiceDate,invoiceFilename} from '../lib/invoice-print.ts';
import {generateInvoicePdf} from '../lib/invoice-pdf.ts';

const project={...newProject(),client:'Sample Artist',name:'Record'};
const saved={...createInvoice(project,{...createBudget(project),revision:1},new Date('2026-11-01T15:00:00Z')),number:'1234',revision:4,noteRows:[{id:'note',text:'Keep this note'}]};
test('successive downloads receive fresh dates and matching filenames',()=>{
 const first=invoiceForDownload(saved,new Date('2026-12-06T18:00:00Z'));
 const second=invoiceForDownload(saved,new Date('2026-12-07T18:00:00Z'));
 assert.equal(invoiceDate(first.issuedAt),'12.06.2026');
 assert.equal(invoiceDate(second.issuedAt),'12.07.2026');
 assert(invoiceFilename(first).endsWith('12-06-2026.pdf'));
 assert(invoiceFilename(second).endsWith('12-07-2026.pdf'));
 assert.equal(saved.issuedAt,'2026-11-01T15:00:00.000Z');
 assert.equal(second.number,saved.number);assert.equal(invoiceDate(second.dueAt),'01.06.2027');
 assert.deepEqual(second.lines,saved.lines);assert.deepEqual(second.noteRows,saved.noteRows);
});
test('download dates follow the invoice timezone around midnight',()=>{
 const late=invoiceForDownload(saved,new Date('2026-12-07T05:59:00Z'));
 const nextDay=invoiceForDownload(saved,new Date('2026-12-07T06:01:00Z'));
 assert.equal(invoiceDate(late.issuedAt),'12.06.2026');
 assert.equal(invoiceDate(nextDay.issuedAt),'12.07.2026');
});
test('PDF metadata uses the same refreshed date as its download filename',async()=>{
 const downloaded=invoiceForDownload(saved,new Date('2026-12-06T18:00:00Z'));
 const pdf=await PDFDocument.load(await generateInvoicePdf(downloaded));
 assert.equal(pdf.getTitle(),invoiceFilename(downloaded).slice(0,-4));
});
test('PDF filenames use user surname, client surname, and the current month-day-year date',()=>{
 const downloaded=invoiceForDownload({...saved,payee:'Jacob Zang',billTo:'Taylor Frick'},new Date('2026-12-06T18:00:00Z'));
 assert.equal(invoiceFilename(downloaded,'Zang'),'Zang Frick Invoice 12-06-2026.pdf');
 assert.equal(invoiceFilename(downloaded),'Zang Frick Invoice 12-06-2026.pdf');
 assert.equal(invoiceFilename({...downloaded,payee:'Eddie Van Halen'},'Van Halen'),'Van Halen Frick Invoice 12-06-2026.pdf');
 assert.equal(invoiceFilename({...downloaded,billTo:'Taylor Frick Jr.'},'Zang'),'Zang Frick Invoice 12-06-2026.pdf');
});
test('PDF title respects the surname from the user profile',async()=>{
 const downloaded=invoiceForDownload({...saved,payee:'Eddie Van Halen'},new Date('2026-12-06T18:00:00Z'));
 const pdf=await PDFDocument.load(await generateInvoicePdf(downloaded,false,undefined,undefined,undefined,'eddie@example.com','Van Halen'));
 assert.equal(pdf.getTitle(),invoiceFilename(downloaded,'Van Halen').slice(0,-4));
});
