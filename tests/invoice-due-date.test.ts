import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createInvoice,defaultInvoiceDueDate,invoiceDateInput,invoiceDateFromInput,invoiceForDownload} from '../lib/invoice.ts';
import {createBudget} from '../lib/budget.ts';
import {newProject} from '../lib/projects.ts';
import {rebaseInvoiceEdits} from '../lib/invoice-autosave.ts';
const project={...newProject(),client:'Taylor Client',name:'Record',deliveredAt:'2026-10-01T12:00:00Z'};
const budget={...createBudget(project),revision:1};
test('preset is 30 calendar days from the current Central date, including month and daylight-saving boundaries',()=>{
 assert.equal(defaultInvoiceDueDate(new Date('2026-12-07T05:59:00Z')),'2027-01-05T12:00:00.000Z');
 assert.equal(defaultInvoiceDueDate(new Date('2026-12-07T06:01:00Z')),'2027-01-06T12:00:00.000Z');
 assert.equal(defaultInvoiceDueDate(new Date('2026-03-01T18:00:00Z')),'2026-03-31T12:00:00.000Z');
 const old=createInvoice(project,budget,new Date('2026-11-01T18:00:00Z'));
 const refreshed=createInvoice(project,budget,new Date('2026-12-06T18:00:00Z'),old);
 assert.equal(refreshed.dueAt,'2027-01-05T12:00:00.000Z');
});
test('a chosen due date survives budget synchronization, downloads and edits made during autosave',()=>{
 const invoice={...createInvoice(project,budget),dueDateMode:'custom' as const,dueAt:'2027-02-15T12:00:00.000Z',revision:1};
 assert.equal(createInvoice(project,{...budget,revision:2},new Date('2026-12-06T18:00:00Z'),invoice).dueAt,invoice.dueAt);
 assert.equal(invoiceForDownload(invoice,new Date('2026-12-06T18:00:00Z')).dueAt,invoice.dueAt);
 const rebased=rebaseInvoiceEdits(invoice,{...invoice,dueDateMode:'automatic',dueAt:'2027-01-05T12:00:00.000Z',revision:2});
 assert.equal(rebased.dueDateMode,'custom');assert.equal(rebased.dueAt,invoice.dueAt);
 const reset=createInvoice(project,budget,new Date('2026-12-06T18:00:00Z'),{...invoice,dueDateMode:'automatic'});
 assert.equal(reset.dueAt,'2027-01-05T12:00:00.000Z');
});
test('date picker values preserve the selected calendar day and reject invalid dates',()=>{
 assert.equal(invoiceDateFromInput('2027-02-15'),'2027-02-15T12:00:00.000Z');
 assert.equal(invoiceDateInput(invoiceDateFromInput('2027-07-15')!),'2027-07-15');
 for(const value of ['', 'bad', '2027-02-30'])assert.equal(invoiceDateFromInput(value),null);
});
