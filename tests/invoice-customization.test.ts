import test from 'node:test';
import assert from 'node:assert/strict';
import {PDFDocument, PDFDict, PDFName} from 'pdf-lib';
import {createBudget} from '../lib/budget.ts';
import {createInvoice, InvoiceSchema, invoiceTotals} from '../lib/invoice.ts';
import {rebaseInvoiceEdits} from '../lib/invoice-autosave.ts';
import {invoiceHtml, invoicePrintRows} from '../lib/invoice-print.ts';
import {generateInvoicePdf} from '../lib/invoice-pdf.ts';
import {defaultInvoiceSettings, invoiceFooter, invoiceSettingsSchema, isPaymentLink, paymentHandle} from '../lib/invoice-settings.ts';
import {settingsSchema, defaults} from '../lib/rr-settings.ts';
import {newProject} from '../lib/projects.ts';

const project={...newProject(),client:'Client Example',name:'Record'};
const budget={...createBudget(project),revision:1};
const invoice={...createInvoice(project,budget),payee:'Jacob Zang',noteRows:[{id:'note-1',text:'Additional delivery note\nNo charge for this item.'}]};

test('note rows persist through validation, budget resync and autosave without changing totals',()=>{
  assert.deepEqual(InvoiceSchema.parse(invoice).noteRows,invoice.noteRows);
  assert.deepEqual(invoiceTotals(invoice),invoiceTotals({...invoice,noteRows:undefined}));
  assert.deepEqual(createInvoice(project,{...budget,revision:2},new Date(),invoice).noteRows,invoice.noteRows);
  const rebased=rebaseInvoiceEdits({...invoice,revision:1},{...invoice,noteRows:[],revision:2});
  assert.deepEqual(rebased.noteRows,invoice.noteRows);
  assert.equal(rebased.revision,2);
  assert.deepEqual(rebaseInvoiceEdits({...invoice,noteRows:[],revision:1},{...invoice,revision:2}).noteRows,[]);
});
test('note rows render at zero financial impact with empty amount columns',()=>{
  const note=invoicePrintRows(invoice).find(row=>row.note)!;
  assert(note);assert.equal(note.rateLabel,'');assert.equal(note.quantityLabel,'');
  const html=invoiceHtml({...invoice,noteRows:[{id:'n',text:'<script>unsafe</script>'}]});
  assert(html.includes('colspan="4"'));assert(html.includes('&lt;script&gt;unsafe&lt;/script&gt;'));assert(!html.includes('<script>'));
  assert(!InvoiceSchema.safeParse({...invoice,noteRows:[{id:'n',text:'x'.repeat(2001)}]}).success);
});
test('old studio settings receive defaults and invoice settings survive validation',()=>{
  const {invoiceSettings:_,...old}=defaults;
  assert.deepEqual(settingsSchema.parse({...old,first:'Test',last:'User'}).invoiceSettings,defaultInvoiceSettings);
  const custom=structuredClone(defaultInvoiceSettings);custom.terms[0].text='Custom term';
  assert.equal(settingsSchema.parse({...defaults,first:'Test',last:'User',invoiceSettings:custom}).invoiceSettings.terms[0].text,'Custom term');
});
test('payment links are validated and handles can be derived from supported account URLs',()=>{
  assert.equal(paymentHandle('venmo','https://venmo.com/u/Zang-Jacob'),'@Zang-Jacob');
  assert.equal(paymentHandle('paypal','https://www.paypal.me/example'),'@example');
  assert.equal(paymentHandle('cashapp','https://cash.app/$example'),'$example');
  assert.equal(paymentHandle('venmo','https://venmo.com/%E0%A4%A'),'');
  assert(!isPaymentLink('venmo','javascript:alert(1)'));
  assert(!isPaymentLink('venmo','https://venmo.com.evil.example/name'));
  assert(!isPaymentLink('paypal','https://user:pass@paypal.me/name'));
  const settings=structuredClone(defaultInvoiceSettings);settings.payments.venmo={url:'',handle:'@name',show:true};
  assert(!invoiceSettingsSchema.safeParse(settings).success);
});
test('only selected terms and payment handles print, with payee substitution',()=>{
  const settings=structuredClone(defaultInvoiceSettings);
  settings.terms[0].enabled=false;settings.terms[1].enabled=true;
  settings.payments.venmo={url:'https://venmo.com/u/Zang-Jacob',handle:'@Zang-Jacob',show:true};
  settings.payments.paypal={url:'https://paypal.me/hidden',handle:'@hidden',show:false};
  assert.deepEqual(invoiceFooter('Jacob Zang',settings).map(x=>x.text),['Checks made payable to Jacob Zang','Venmo: @Zang-Jacob']);
  const html=invoiceHtml(invoice,false,settings);
  assert(html.includes('href="https://venmo.com/u/Zang-Jacob"'));assert(!html.includes('@hidden'));assert(!html.includes('Payment due within'));
});
test('PDF supports multiple pages of notes and terms and embeds payment links',async()=>{
  const settings=structuredClone(defaultInvoiceSettings);
  settings.terms=Array.from({length:20},(_,i)=>({id:String(i),text:'Long custom condition '.repeat(20),enabled:true}));
  settings.payments.cashapp={url:'https://cash.app/$example',handle:'$example',show:true};
  const pdf=await PDFDocument.load(await generateInvoicePdf({...invoice,noteRows:[{id:'long',text:'N\n'.repeat(999)}]},false,undefined,undefined,settings));
  assert(pdf.getPageCount()>2);
  let linked=false;
  for(const page of pdf.getPages())for(const ref of page.node.Annots()?.asArray()||[]){const annotation=pdf.context.lookup(ref);if(annotation instanceof PDFDict&&annotation.get(PDFName.of('Subtype'))?.toString()==='/Link')linked=true;}
  assert(linked);
});
