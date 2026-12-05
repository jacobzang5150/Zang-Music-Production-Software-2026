export const currentRelease = {
  id: '2026-12-05-invoice-settings-refined',
  title: 'Invoice settings, refined',
  items: [
    'Find Invoice settings below Google Drive settings and above Save settings.',
    'Preview your invoice footer in the same Copperplate and Arian fonts as your PDF.',
    'Payment handles are clickable; account URLs stay hidden on invoices.',
  ],
};
// Every published deployment gets a fresh notice, even for a small follow-up fix.
export function releaseVersion() {
  return process.env.VERCEL_DEPLOYMENT_ID || process.env.VERCEL_URL || currentRelease.id;
}
