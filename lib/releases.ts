export const currentRelease = {
  id: '2026-12-06-restore-toolbar-sizing',
  title: 'Toolbar button sizing restored',
  items: ['Project and header buttons are back to their original sizes in every theme.'],
};
// Every published deployment gets a fresh notice, even for a small follow-up fix.
export function releaseVersion() {
  return process.env.VERCEL_DEPLOYMENT_ID || process.env.VERCEL_URL || currentRelease.id;
}
