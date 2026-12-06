export const currentRelease = {
  id: '2026-12-06-current-invoice-download-date',
  title: 'Fresh dates on invoice downloads',
  items: [
    'Each downloaded invoice PDF now uses the current date.',
    'PDF filenames use your last name, the client’s last name, and the download date in month-day-year format.',
  ],
};
// Every published deployment gets a fresh notice, even for a small follow-up fix.
export function releaseVersion() {
  return process.env.VERCEL_DEPLOYMENT_ID || process.env.VERCEL_URL || currentRelease.id;
}
