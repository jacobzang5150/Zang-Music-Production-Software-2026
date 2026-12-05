'use client';
import {Plus, Trash2} from 'lucide-react';
import {invoiceFooter, normalizePaymentLink, paymentHandle, paymentNames, paymentServices, type InvoiceSettings} from '@/lib/invoice-settings';
import './invoice-settings.css';

export default function InvoiceSettingsEditor({value, onChange, payee}: {value: InvoiceSettings; onChange: (value: InvoiceSettings) => void; payee: string}) {
  const preview = invoiceFooter(payee || 'Your name', value, true);
  return <div className="invoice-settings-editor">
    <fieldset><legend>Terms and Conditions</legend>
      <p className="invoice-settings-hint">Checked terms appear on your invoices. Use {'{payee}'} for your name.</p>
      {value.terms.map((term, index) => <div className="invoice-term-edit" key={term.id}>
        <input type="checkbox" aria-label={'Include term ' + (index + 1)} checked={term.enabled} onChange={e => onChange({...value, terms: value.terms.map(item => item.id === term.id ? {...item, enabled: e.target.checked} : item)})}/>
        <textarea aria-label={'Term ' + (index + 1)} rows={2} maxLength={1000} value={term.text} onChange={e => onChange({...value, terms: value.terms.map(item => item.id === term.id ? {...item, text: e.target.value} : item)})}/>
        <button type="button" aria-label={'Remove term ' + (index + 1)} onClick={() => onChange({...value, terms: value.terms.filter(item => item.id !== term.id)})}><Trash2 size={16}/></button>
      </div>)}
      <button type="button" className="invoice-settings-add" disabled={value.terms.length >= 30} onClick={() => onChange({...value, terms: [...value.terms, {id: crypto.randomUUID(), text: '', enabled: true}]})}><Plus size={16}/> Add term</button>
    </fieldset>
    <fieldset><legend>Payment accounts</legend>
      {paymentServices.map(service => {
        const payment = value.payments[service];
        const change = (patch: Partial<typeof payment>) => onChange({...value, payments: {...value.payments, [service]: {...payment, ...patch}}});
        return <section className="invoice-payment-account" key={service}>
          <h3>{paymentNames[service]}</h3>
          <label>Account link<input type="url" placeholder={{venmo: 'https://venmo.com/u/yourname', paypal: 'https://paypal.me/yourname', cashapp: 'https://cash.app/$yourname'}[service]} maxLength={500} value={payment.url} onChange={e => {const url=e.target.value;change({url, handle: paymentHandle(service, normalizePaymentLink(service,url)) || payment.handle})}} onBlur={e=>{const url=normalizePaymentLink(service,e.target.value);change({url,handle:payment.handle||paymentHandle(service,url)})}}/></label>
          <label>Handle<input maxLength={100} placeholder={service === 'cashapp' ? '$yourname' : '@yourname'} value={payment.handle} onChange={e => change({handle: e.target.value})}/></label>
          <label className="rr-check"><input type="checkbox" checked={payment.show} onChange={e => change({show: e.target.checked,handle:payment.handle||paymentHandle(service,normalizePaymentLink(service,payment.url))})}/>Show handle on invoices</label>
        </section>;
      })}
    </fieldset>
    <section className="invoice-footer-preview" aria-label="Invoice footer preview" aria-live="polite"><h3>Terms and Conditions</h3>{preview.length ? preview.map((line, index) => <p key={index} className={line.pending?'invoice-preview-pending':undefined}>{line.url?<a href={line.url} target="_blank" rel="noopener noreferrer">{line.text}</a>:line.text}</p>) : <p className="invoice-settings-hint">No terms or payment handles selected.</p>}</section>
    {preview.some(line=>line.pending)&&<p className="invoice-settings-hint" role="status">Complete the account link and handle above to include the selected payment accounts on your saved invoice.</p>}
  </div>;
}
