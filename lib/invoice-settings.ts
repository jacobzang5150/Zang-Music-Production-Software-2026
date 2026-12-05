import {z} from 'zod';

export const paymentServices = ['venmo', 'paypal', 'cashapp'] as const;
export type PaymentService = typeof paymentServices[number];
export const paymentNames = {venmo: 'Venmo', paypal: 'PayPal', cashapp: 'Cash App'};

const hosts = {venmo: ['venmo.com'], paypal: ['paypal.me', 'paypal.com'], cashapp: ['cash.app']};
export function isPaymentLink(service: PaymentService, value: string) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password && hosts[service].includes(url.hostname.replace(/^www\./, '')) && url.pathname !== '/';
  } catch { return false; }
}
export function paymentHandle(service: PaymentService, value: string) {
  if (!isPaymentLink(service, value)) return '';
  const parts = new URL(value).pathname.split('/').filter(Boolean);
  let handle: string;
  try {handle = decodeURIComponent(parts.at(-1) || '').replace(/^[@$]/, '');} catch {return '';}
  return handle ? (service === 'cashapp' ? '$' : '@') + handle : '';
}
const paymentSchema = z.object({url: z.string().trim().max(500), handle: z.string().trim().max(100), show: z.boolean()});
export const invoiceSettingsSchema = z.object({
  terms: z.array(z.object({id: z.string().min(1).max(100), text: z.string().max(1000), enabled: z.boolean()})).max(30),
  payments: z.object({venmo: paymentSchema, paypal: paymentSchema, cashapp: paymentSchema}),
}).superRefine((value, ctx) => {
  for (const service of paymentServices) {
    const payment = value.payments[service];
    if (payment.url && !isPaymentLink(service, payment.url)) ctx.addIssue({code: 'custom', path: ['payments', service, 'url'], message: 'Enter a valid HTTPS ' + paymentNames[service] + ' account link.'});
    if (payment.show && (!payment.url || !payment.handle)) ctx.addIssue({code: 'custom', path: ['payments', service], message: 'Add an account link and handle for ' + paymentNames[service] + '.'});
  }
});
export type InvoiceSettings = z.infer<typeof invoiceSettingsSchema>;
export const defaultInvoiceSettings: InvoiceSettings = {
  terms: [
    {id: 'payment-due', text: 'Payment due within 30 days of completion.', enabled: true},
    {id: 'checks', text: 'Checks made payable to {payee}', enabled: false},
  ],
  payments: {
    venmo: {url: '', handle: '', show: false},
    paypal: {url: '', handle: '', show: false},
    cashapp: {url: '', handle: '', show: false},
  },
};
export function invoiceFooter(payee: string, settings: InvoiceSettings = defaultInvoiceSettings) {
  const terms = settings.terms.filter(term => term.enabled && term.text.trim()).map(term => ({text: term.text.trim().replaceAll('{payee}', payee), url: undefined as string | undefined}));
  const payments = paymentServices.flatMap(service => {
    const payment = settings.payments[service];
    return payment.show && payment.handle && isPaymentLink(service, payment.url) ? [{text: paymentNames[service] + ': ' + payment.handle, url: payment.url}] : [];
  });
  return [...terms, ...payments];
}
