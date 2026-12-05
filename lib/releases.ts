export const currentRelease = {
  id: '2026-12-05-invoice-settings',
  title: 'A more personal invoice',
  items: [
    'Add note rows to an invoice without quantities or prices.',
    'Choose and edit your Terms and Conditions in Settings → Invoice settings.',
    'Add Venmo, PayPal, and Cash App links, and choose which handles appear on invoices.',
    'See what changed once after each Record Room update.',
  ],
};
// Every published deployment gets a fresh notice, even for a small follow-up fix.
export function releaseVersion() {
  return process.env.VERCEL_DEPLOYMENT_ID || process.env.VERCEL_URL || currentRelease.id;
}
