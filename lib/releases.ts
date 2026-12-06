export const currentRelease = {
  id: '2026-12-06-invoice-alignment',
  title: 'Invoice due dates and spacing',
  items: [
    'Edit the payment due date in the invoice menu, with a preset of 30 days from today.',
    'Line totals are centered in their invoice column.',
    'The invoice name and subtitle sit slightly closer together.',
  ],
};
// Every published deployment gets a fresh notice, even for a small follow-up fix.
export function releaseVersion() {
  return process.env.VERCEL_DEPLOYMENT_ID || process.env.VERCEL_URL || currentRelease.id;
}
