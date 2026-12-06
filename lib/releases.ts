export const currentRelease = {
  id: '2026-12-06-roomier-invoice-settings',
  title: 'A clearer invoice preview',
  items: [
    'Invoice settings now opens in a wider panel.',
    'The header preview sits directly below Back to settings, above the editing controls.',
    'Subtitle previews stay on one line, and the address is a single-line field without resize handles.',
  ],
};
// Every published deployment gets a fresh notice, even for a small follow-up fix.
export function releaseVersion() {
  return process.env.VERCEL_DEPLOYMENT_ID || process.env.VERCEL_URL || currentRelease.id;
}
