import type {InvoiceSettings} from './invoice-settings.ts';

export const headerFields = ['subtitle', 'address', 'phone', 'website', 'email'] as const;
export type InvoiceHeaderField = typeof headerFields[number];
export const headerLabels = {subtitle: 'Subtitle', address: 'Address', phone: 'Phone number', website: 'Website', email: 'Email address'};

// Use the signed-in account email, never the editable invoice contact email.
export function invoiceFontTheme(accountEmail = ''): 'classic' | 'record-room' {
  return accountEmail.trim().toLowerCase() === 'jacob@jacobzang.com' ? 'classic' : 'record-room';
}
export function invoiceFontPaths(accountEmail = '') {
  return invoiceFontTheme(accountEmail) === 'classic'
    ? {body: '/invoice-fonts/arian-lt-demi.ttf', heading: '/invoice-fonts/copperplate-pdf.otf'}
    : {body: '/invoice-fonts/dm-sans-regular.ttf', heading: '/invoice-fonts/space-grotesk-bold.ttf'};
}
export function invoiceWebsiteLink(value: string): string | undefined {
  try {
    const url = new URL(/^https?:\/\//i.test(value) ? value : 'https://' + value);
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password && url.hostname.includes('.') ? url.href : undefined;
  } catch {return undefined;}
}
export function invoiceHeader(payee: string, settings?: InvoiceSettings) {
  const header = settings?.header;
  const value = (field: InvoiceHeaderField) => header?.[field]?.show ? header[field].value.trim() : '';
  const subtitle = value('subtitle');
  const contacts = (['address', 'phone', 'website', 'email'] as const).flatMap(field => {
    const text = value(field).replace(/\s+/g, ' ');
    if (!text) return [];
    const url = field === 'website' ? invoiceWebsiteLink(text) : field === 'email' ? 'mailto:' + text : field === 'phone' && /\d/.test(text) ? 'tel:' + text.replace(/[^\d+]/g, '') : undefined;
    return [{field, text, url}];
  });
  return {name: payee, subtitle, contacts};
}
