export const currentRelease = {
  id: '2026-12-05-live-invoice-preview',
  title: 'Invoice previews update as you edit',
  items: [
    'Selected payment accounts appear immediately in the footer preview.',
    'Incomplete account details are shown as placeholders, with a clear prompt to finish them.',
    'Account links pasted without https:// are completed automatically.',
  ],
};
// Every published deployment gets a fresh notice, even for a small follow-up fix.
export function releaseVersion() {
  return process.env.VERCEL_DEPLOYMENT_ID || process.env.VERCEL_URL || currentRelease.id;
}
