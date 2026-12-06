export const currentRelease = {
  id: '2026-12-06-personal-invoice-headers',
  title: 'Your invoice, from the top',
  items: [
    'Invoice settings stay open when you switch tabs and return.',
    'Choose an optional subtitle, address, phone number, website, and email for your invoice header.',
    'Invoice previews and PDFs now use consistent fonts.',
  ],
};
// Every published deployment gets a fresh notice, even for a small follow-up fix.
export function releaseVersion() {
  return process.env.VERCEL_DEPLOYMENT_ID || process.env.VERCEL_URL || currentRelease.id;
}
