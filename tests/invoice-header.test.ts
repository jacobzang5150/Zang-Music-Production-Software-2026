import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PDFDocument, PDFDict, PDFName} from 'pdf-lib';
import {authWorkspaceAction} from '../lib/rr-auth-events.ts';
import {invoiceFontPaths, invoiceFontTheme, invoiceHeader, invoiceWebsiteLink} from '../lib/invoice-branding.ts';
import {defaultInvoiceSettings, invoiceSettingsSchema} from '../lib/invoice-settings.ts';
import {createInvoice} from '../lib/invoice.ts';
import {createBudget} from '../lib/budget.ts';
import {newProject} from '../lib/projects.ts';
import {generateInvoicePdf} from '../lib/invoice-pdf.ts';
import {invoiceHtml} from '../lib/invoice-print.ts';

const user={id:'same-user',email_confirmed_at:'2026-12-01T00:00:00Z'};
test('tab-focus sign-in reconfirmation and token refresh preserve the open workspace',()=>{
  assert.equal(authWorkspaceAction('SIGNED_IN',user.id,user),'none');
  assert.equal(authWorkspaceAction('TOKEN_REFRESHED',user.id,user),'none');
  assert.equal(authWorkspaceAction('INITIAL_SESSION',undefined,user),'none');
  assert.equal(authWorkspaceAction('SIGNED_IN',undefined,user),'enter');
  assert.equal(authWorkspaceAction('SIGNED_IN',undefined,{id:'unconfirmed'}),'none');
  assert.equal(authWorkspaceAction('SIGNED_OUT',user.id,undefined),'redirect');
  assert.equal(authWorkspaceAction('SIGNED_IN',user.id,{...user,id:'different-user'}),'redirect');
});
test('existing invoice preferences receive optional empty header fields',()=>{
  const {header:_,...old}=structuredClone(defaultInvoiceSettings);
  const parsed=invoiceSettingsSchema.parse(old);
  assert.deepEqual(parsed.header,defaultInvoiceSettings.header);
  assert.deepEqual(invoiceHeader('Name',parsed),{name:'Name',subtitle:'',contacts:[]});
});
const settings=structuredClone(defaultInvoiceSettings);
for(const [field,value] of Object.entries({subtitle:'Producer / Engineer',address:'123 Studio Lane\nNashville, TN 37203',phone:'615-555-0147',website:'www.example.com',email:'alex@example.com'}))settings.header[field as keyof typeof settings.header]={value,show:true};
test('only enabled header details appear and website/email/phone links are safe',()=>{
  const header=invoiceHeader('Alex Morgan',settings);
  assert.equal(header.subtitle,'Producer / Engineer');assert.equal(header.contacts.length,4);
  assert.equal(header.contacts[0].text,'123 Studio Lane Nashville, TN 37203');
  assert.equal(header.contacts[1].url,'tel:6155550147');
  assert.equal(header.contacts[2].url,'https://www.example.com/');
  assert.equal(header.contacts[3].url,'mailto:alex@example.com');
  const hidden=structuredClone(settings);hidden.header.email.show=false;hidden.header.subtitle.show=false;
  assert.equal(invoiceHeader('Alex Morgan',hidden).subtitle,'');
  assert(!invoiceHeader('Alex Morgan',hidden).contacts.some(x=>x.field==='email'));
  assert.equal(invoiceWebsiteLink('javascript:alert(1)'),undefined);
  assert.equal(invoiceWebsiteLink('https://user:password@example.com'),undefined);
});
test('only the authenticated Jacob email selects Copperplate and Arian',()=>{
  assert.equal(invoiceFontTheme(' jacob@jacobzang.com '),'classic');
  assert.equal(invoiceFontTheme('JACOB@JACOBZANG.COM'),'classic');
  assert.equal(invoiceFontTheme('jacobzang5150@gmail.com'),'record-room');
  assert.equal(invoiceFontTheme('alex@example.com'),'record-room');
  assert.equal(invoiceFontTheme(),'record-room');
  assert(invoiceFontPaths('jacob@jacobzang.com').heading.includes('copperplate'));
  assert(invoiceFontPaths('alex@example.com').heading.includes('space-grotesk'));
});
const project={...newProject(),client:'Sample Artist',name:'Demo EP'};
const invoice={...createInvoice(project,{...createBudget(project),revision:1}),payee:'Alex Morgan'};
test('HTML uses the same selected header, optional fields, and account font policy',()=>{
  const html=invoiceHtml(invoice,false,settings,'alex@example.com');
  assert(html.includes('dm-sans-regular.ttf'));assert(html.includes('space-grotesk-bold.ttf'));
  assert(html.includes('Producer / Engineer'));assert(html.includes('alex@example.com'));
  const altered=structuredClone(settings);altered.header.email.value='jacob@jacobzang.com';
  assert(invoiceHtml(invoice,false,altered,'alex@example.com').includes('space-grotesk-bold.ttf'));
  assert(invoiceHtml(invoice,false,settings,'jacob@jacobzang.com').includes('copperplate-display.otf'));
  altered.header.email.show=false;
  assert(!invoiceHtml(invoice,false,altered,'alex@example.com').includes('jacob@jacobzang.com'));
});
test('PDF embeds Record Room fonts for other users and classic fonts for Jacob',async()=>{
  for(const email of ['alex@example.com','jacob@jacobzang.com']){
    const paths=invoiceFontPaths(email),fonts={body:new Uint8Array(await readFile('public'+paths.body)),heading:new Uint8Array(await readFile('public'+paths.heading))};
    const pdf=await PDFDocument.load(await generateInvoicePdf(invoice,false,undefined,fonts,settings,email));
    const names=[] as string[];
    for(const [,object] of pdf.context.enumerateIndirectObjects())if(object instanceof PDFDict&&object.has(PDFName.of('FontName')))names.push(object.get(PDFName.of('FontName'))!.toString());
    if(email==='alex@example.com'){assert(names.some(x=>x.includes('SpaceGrotesk')));assert(names.some(x=>x.includes('DMSans')));assert(!names.some(x=>x.includes('Copperplate')));}
    else{assert(names.some(x=>x.includes('Copperplate')));assert(names.some(x=>x.includes('Arian')));}
    assert.equal(pdf.getPageCount(),1);
    assert((pdf.getPage(0).node.Annots()?.size()||0)>=3);
  }
});
