import {legacyReleaseViews} from './legacy-release-views.ts';

type Note = [topic: string, detail: string, text: string];
type Release = {id: string; notes: Note[]};
export type ReleaseDigest = {id: string; items: {topic: string; text: string}[]};

// Append releases in publication order. Reuse a detail key only when the new
// text fully supersedes the previous note about that detail.
const history: Release[] = [
  {id: '2026-12-05-invoice-settings', notes: [
    ['Invoices', 'rows', 'Add notes to invoices without entering a quantity or price.'],
    ['Invoice settings', 'footer', 'Customize your terms and choose which payment handles appear on invoices.'],
  ]},
  {id: '2026-12-05-invoice-settings-refined', notes: [
    ['Invoice settings', 'footer', 'Under Google Drive settings, customize your terms and add clickable Venmo, PayPal, or Cash App handles.'],
  ]},
  {id: '2026-12-05-live-invoice-preview', notes: [
    ['Invoice settings', 'preview', 'The footer preview updates as you select payment accounts.'],
  ]},
  {id: '2026-12-06-personal-invoice-headers', notes: [
    ['Invoice settings', 'header', 'Choose a subtitle and contact details for your invoice header. Settings stay open when you switch tabs.'],
  ]},
  {id: '2026-12-06-roomier-invoice-settings', notes: [
    ['Invoice settings', 'layout', 'Preview the header above the editing controls.'],
  ]},
  {id: '2026-12-06-current-invoice-download-date', notes: [
    ['Invoices', 'download', 'PDFs use the download date and include both last names in the filename.'],
  ]},
  {id: '2026-12-06-invoice-alignment', notes: [
    ['Invoices', 'due', 'Edit the payment due date in the invoice menu. It defaults to 30 days from today.'],
  ]},
  {id: '2026-12-06-consistent-theme-colors', notes: [
    ['Themes', 'colors', 'Icons and workspace accents follow your selected palette.'],
  ]},
  {id: '2026-12-06-restore-toolbar-sizing', notes: [
    ['Themes', 'buttons', 'Toolbar buttons use their original size across themes.'],
  ]},
  {id: '2026-12-06-completion-substages', notes: [
    ['Completion stages', 'progress', 'Use the three-dot menu to set a deadline or add a substage. Check the stage and its substages to earn its percentage.'],
  ]},
  {id: '2026-12-06-substage-alignment', notes: [
    ['Completion stages', 'layout', 'Indented substages align with their parent on desktop and mobile.'],
  ]},
  {id: '2026-12-06-substage-connectors', notes: [
    ['Completion stages', 'layout', 'A small connecting line groups each indented substage with its parent.'],
  ]},
  {id: '2026-12-07-project-timers', notes: [
    ['Project timers', 'tracking', 'Track time beneath Budget. Running and paused timers are saved when you close the browser.'],
  ]},
  {id: '2026-12-07-project-timer-dial', notes: [
    ['Project timers', 'dial', 'A clock hand tracks each minute alongside the digital readout.'],
  ]},
  {id: '2026-12-07-active-timer-list', notes: [
    ['Project timers', 'sidebar', 'Reopen running timers from the desktop sidebar.'],
  ]},
  {id: '2026-12-07-paused-timer-list', notes: [
    ['Project timers', 'sidebar', 'Reopen running or paused timers from the desktop sidebar, or from the project on mobile. Reset removes a timer from the list.'],
  ]},
  {id: '2026-12-07-smooth-timer-sweep', notes: [
    ['Project timers', 'dial', 'The clock hand sweeps smoothly through each minute.'],
  ]},
  {id: '2026-12-07-instant-timer-controls', notes: [
    ['Project timers', 'controls', 'Start, pause, resume, and reset respond immediately while your time saves in the background.'],
  ]},
  {id: '2026-12-08-personal-release-recap', notes: [
    ['What’s new', 'recap', 'When you return, one recap brings together the updates you missed.'],
  ]},
  {id: '2026-12-08-delivered-project-order', notes: [
    ['Home', 'ongoing-order', 'Delivered projects stay in the ongoing list below active work and above on-hold projects.'],
  ]},
  {id: '2026-12-08-compact-project-cards', notes: [
    ['Home', 'card-layout', 'Project and overdub cards place names at the top left and the type beside its icon at the top right. Choose client name or project name as the primary text in Settings.'],
  ]},
  {id: '2026-12-08-settings-close-first-save', notes: [
    ['Settings', 'save-close', 'Saving settings closes the window on the first successful save.'],
  ]},
  {id: '2026-12-08-reuse-exact-drive-folders', notes: [
    ['Google Drive', 'folder-creation', 'Automatic folder setup reuses folders with the exact expected name, preserving their files and creating only missing folders.'],
  ]},
  {id: '2026-12-09-project-and-overdub-templates', notes: [
    ['Projects', 'templates', 'Open Templates beside the close button in New Project or New Overdub. Save a reusable form and choose when to apply it. New forms open with their starter fields.'],
  ]},
  {id: '2026-12-09-template-saving-and-drive-storage', notes: [
    ['Projects', 'templates', 'Templates have clearer field spacing. Save updates the selected template, while Save as creates another.'],
    ['Google Drive', 'storage', 'The Drive window shows your Google storage usage, remaining space, and percentage used.'],
  ]},
  {id: '2026-12-09-template-renaming-and-substage-layout', notes: [
    ['Projects', 'templates', 'Rename saved templates with the Rename button. Save updates their contents, and Save as creates another template. Substage fields match the form theme and align with their parent’s name field.'],
    ['Google Drive', 'storage', 'The storage usage bar is centered in the Drive footer.'],
  ]},
  {id: '2026-12-09-template-back-navigation', notes: [
    ['Projects', 'template-navigation', 'Use the top back arrow or your mouse Back button to return from Templates to the new form. Rename is on the left side of the template footer. Substage inputs end at the right edge of the parent stage’s name field.'],
  ]},
  {id: '2026-12-09-template-action-order', notes: [
    ['Projects', 'template-actions', 'Template actions run left to right as Save, Save as, and Use template. Use template is the highlighted action on the right.'],
  ]},
  {id: '2026-12-09-mobile-header-layout', notes: [
    ['Mobile', 'header', 'Settings is at the top left. Drive, history, and notifications stay in a row at the top right, with the redundant workspace breadcrumb removed.'],
  ]},
  {id: '2026-12-09-light-header', notes: [
    ['Appearance', 'light-header', 'The header now uses a light surface with readable text in light mode across all palettes.'],
  ]},
  {id: '2026-12-09-mobile-session-order-heading', notes: [
    ['Mobile', 'queue-heading', 'Session order stays on one line beside the project search field.'],
  ]},
  {id: '2026-12-11-project-start-date', notes: [
    ['Projects', 'start-date', 'Set a start date beside Deadline when creating or editing a project or overdub. New projects default to today, and you can choose any past or future date for your records.'],
  ]},
  {id: '2026-12-11-client-profiles', notes: [
    ['Clients', 'profiles', 'Clients replaces Leads with an alphabetical list of your saved clients. Open a profile to save phone, email, company, website, address, and notes.'],
  ]},
  {id: '2026-12-11-delete-client-contact', notes: [
    ['Clients', 'delete', 'Delete a client’s contact details from the trash icon at the bottom right of their profile.'],
  ]},
  {id: '2026-12-12-drive-folder-drop', notes: [
    ['Google Drive', 'folder-upload', 'Drop entire folders into Google Drive to upload their files and preserve nested and empty folders.'],
  ]},
  {id: '2026-12-12-skip-mac-drive-sidecars', notes: [
    ['Google Drive', 'folder-upload', 'Folder uploads preserve the folder structure and skip Mac metadata files beginning with ._.'],
  ]},
  {id: '2026-12-12-quiet-drive-setup', notes: [
    ['Google Drive', 'background-setup', 'Drive folder setup and link sharing run quietly in the background. The Drive window shows a message if setup needs your attention.'],
  ]},
  {id: '2026-12-12-queue-completion-setting', notes: [
    ['Queue', 'completion-weight', 'Use Settings to choose whether completion affects Queue order. With the switch off, the Queue uses deadlines and priority.'],
  ]},
  {id: '2026-12-12-queue-song-count', notes: [
    ['Queue', 'completion-weight', 'Projects with more songs get extra Queue weight alongside deadlines and priority. The song-count boost applies whether completion weighting is on or off in Settings.'],
  ]},
  {id: '2026-12-12-clearer-queue-explanation', notes: [
    ['Queue', 'ordering-help', 'How is this ordered? now explains each ranking factor and shows how an album and a single are compared.'],
  ]},
  {id: '2026-12-12-substage-partial-completion', notes: [
    ['Completion stages', 'progress', 'Use the three-dot menu to set a deadline or add a substage. A stage with substages gives half its completion weight to the parent checkbox and splits the other half evenly across its substages.'],
  ]},
  {id: '2026-12-12-background-saves', notes: [
    ['Workspace', 'background-saves', 'Check off stages, edit projects and keep moving while changes save in the background. You can also close budgets and invoices while edits sync. If a save fails, use Retry to send it again.'],
  ]},
  {id: '2026-12-12-completed-start-date', notes: [
    ['Projects', 'start-date', 'Set a start date beside Deadline when creating or editing a project or overdub. New projects default to today. Completed cards now show the date you chose, even if you entered the project later.'],
  ]},
  {id: '2026-12-12-client-projects', notes: [
    ['Clients', 'projects', 'Open a client profile to see all their projects and overdubs below their contact details. Select a project to open it.'],
  ]},
  {id: '2026-12-14-project-client-link', notes: [
    ['Clients', 'project-link', 'Select the client name at the top of a project or overdub to see their contact details and other projects.'],
  ]},
  {id: '2026-12-14-notification-cards', notes: [
    ['Notifications', 'cards', 'Notifications appear above workspace cards and follow your preference for showing the client or project name first.'],
  ]},
  {id: '2026-12-16-drive-folder-cleanup', notes: [
    ['Google Drive', 'folder-cleanup', 'Deleted Drive folders stay deleted without setup warnings. Automatic folder setup, sharing and name sync stop once a project is delivered and paid.'],
  ]},
  {id: '2026-12-16-project-name-order', notes: [
    ['Projects', 'name-order', 'Open projects and overdubs now show your preferred name first, just like their cards. Select the client name on either line to open their profile.'],
  ]},
  {id: 'substage-deadlines', notes: [
    ['Completion stages', 'deadlines', 'Set a separate date and time for each substage using its clock button when editing a project. Parent and substage deadlines clear independently and appear in the Queue countdown.'],
  ]},
  {id: '2026-12-17-client-project-sharing', notes: [
    ['Projects', 'client-sharing', 'Share a live, read-only project link with your client. Choose whether to show the budget or other ongoing projects for that client, and revoke access at any time.'],
  ]},
  {id: '2026-12-17-sharing-preview-history', notes: [
    ['Projects', 'client-sharing', 'Share a live, read-only project link with a personalized message preview. Choose whether to show the budget or the client’s ongoing and past projects, and revoke access at any time.'],
  ]},
  {id: '2026-12-17-sharing-always-past-projects', notes: [
    ['Projects', 'client-sharing', 'Share a live, read-only project link with a personalized message preview. Past projects always appear in the client’s shared profile. Choose whether to share their other ongoing projects or this project’s budget, and revoke access at any time.'],
  ]},
  {id: '2026-12-17-sharing-all-client-projects', notes: [
    ['Projects', 'client-sharing', 'Share a live, read-only project link with a personalized message preview. The client’s ongoing and past projects are always included in their shared profile. Choose whether to show this project’s budget, and revoke access at any time.'],
  ]},
  {id: '2026-12-17-artist-view-label', notes: [
    ['Projects', 'client-sharing', 'Share a live, read-only project link with a personalized message preview. Artist view always includes the artist’s ongoing and past projects. Choose whether to show this project’s budget, and revoke access at any time.'],
  ]},
  {id: '2026-12-17-artist-drive-view', notes: [
    ['Projects', 'client-sharing', 'Share a live, read-only project link with a personalized message preview. Artist view includes the artist’s ongoing and past projects, plus a Record Room Google Drive browser with folder navigation and file previews. Choose whether to show this project’s budget, and revoke access at any time.'],
  ]},
  {id: '2026-12-17-artist-drive-no-login', notes: [
    ['Projects', 'client-sharing', 'Share a live, read-only project link with a personalized message preview. Artist view includes ongoing and past projects and a Record Room Drive browser for link-shared files without a Google sign-in. Choose whether to show the budget and revoke access at any time.'],
  ]},
  {id: '2026-12-17-artist-drive-automatic-access', notes: [
    ['Projects', 'client-sharing', 'Share a live, read-only project link with a personalized message preview. Artist view includes ongoing and past projects and a Record Room Drive browser that automatically uses the producer’s link-sharing setting, without a Google sign-in or extra approval. Choose whether to show the budget and revoke access at any time.'],
  ]},
  {id: '2026-12-17-artist-email-notifications', notes: [
    ['Projects', 'artist-email-notifications', 'Artists can opt in to email updates for a shared project. No email verification is required; Record Room sends an update when stages or substages are checked off. Artists can unsubscribe at any time.'],
  ]},
  {id: '2026-12-17-artist-email-header', notes: [
    ['Projects', 'artist-email-notifications', 'Artists can subscribe to optional email updates directly from the top of Artist View, above project progress. No email verification is required; Record Room sends an update when stages or substages are checked off, and artists can unsubscribe at any time.'],
  ]},
  {id: '2026-12-17-artist-email-card-width', notes: [
    ['Projects', 'artist-email-notifications', 'Artists can subscribe to optional email updates directly from the top of Artist View, above project progress, with a wider notification form on desktop. No email verification is required; Record Room sends an update when stages or substages are checked off, and artists can unsubscribe at any time.'],
  ]},
  // Owner-only releases keep their IDs for existing receipts but never appear in public recaps.
  {id: '2026-12-18-account-usage-dashboard', notes: []},
  {id: '2026-12-18-owner-only-account-usage', notes: []},
  {id: '2026-12-18-owner-account-list-fix', notes: []},
  {id: '2026-12-18-artist-notes', notes: [
    ['Projects', 'artist-notes', 'Artists can write and save notes at the bottom of Artist View without signing in. Their notes also appear in your project view, separate from your private studio notes.'],
  ]},
  {id: '2026-12-18-artist-note-notifications', notes: [
    ['Projects', 'artist-notes', 'Artists can write and save notes at the bottom of Artist View without signing in. Their notes also appear in your project view, separate from your private studio notes. When artists save new or updated notes, your notification bell alerts you; opening the bell marks those note notifications as read.'],
  ]},
  {id: '2026-12-19-payment-card-delivery-date', notes: [
    ['Projects', 'payment-card-status', 'Delivered project cards now show the actual delivery date separately from the payment countdown. Overdue payments display the number of overdue days on the card and in the delivery and payment panel.'],
  ]},
  {id: '2026-12-21-queue-search-removal', notes: [
    ['Queue', 'search', 'The Queue now always shows the full session order, without a search field. Search remains available on Home.'],
  ]},
  {id: '2026-12-29-artist-view-copy-budget', notes: [
    ['Projects', 'artist-view-copy-budget', 'Copy an Artist View link directly after changing budget visibility. Record Room saves the sharing preference before copying the link, without requiring a separate Save changes click.'],
  ]},
  {id: '2026-12-29-artist-view-linked-budget-names', notes: [
    ['Projects', 'artist-view-linked-budget-names', 'Artist View now lists the projects included in a linked budget next to the Budget heading.'],
  ]},
  {id: '2026-12-29-whole-dollar-format', notes: [
    ['Projects', 'currency-format', 'The master budget, invoice editor, PDF invoices and Artist View now omit unnecessary .00 cents on whole-dollar amounts and retain two decimal places when cents are present.'],
  ]},
  {id: '2026-12-29-year-recap-nonfinancial', notes: [
    ['Projects', 'yearly-recap', 'Yearly Wrapped now highlights delivered projects, most frequent clients and project duration without financial statistics, including in the downloadable PDF.'],
  ]},
  {id: '2026-12-29-yearly-wrapped-dec-30', notes: [
    ['Projects', 'yearly-recap', 'Yearly Wrapped opens on December 30 in your local time zone and appears once per year when you next open your workspace. It highlights delivered projects, most frequent clients and project duration without financial statistics, including in the downloadable PDF.'],
  ]},
  {id: '2026-12-29-yearly-wrapped-season', notes: [
    ['Projects', 'yearly-recap', 'Yearly Wrapped opens December 15–31 in your local time zone. Use the Yearly Wrapped button in the header to see refreshed statistics any time during that window, including current project workload, song entries and stage checkoffs. The recap and downloadable PDF exclude financial statistics.'],
  ]},
  {id: '2026-12-29-yearly-wrapped-poster', notes: [
    ['Projects', 'yearly-recap', 'Yearly Wrapped opens December 15–31 in your local time zone. Reopen it from the header to see refreshed delivery and workload statistics, including song entries and stage checkoffs. The final slide now previews a shareable, themed PDF recap card without financial statistics.'],
  ]},
  {id: '2026-12-30-drive-new-project-recovery', notes: [
    ['Google Drive', 'folder-creation', 'Automatic folder setup now recovers missing client directories for new projects, reuses matching existing folders, and retries incomplete setup in the background. Intentionally deleted folders for previously linked projects stay deleted.'],
  ]},
];

export const currentReleaseId = history[history.length - 1].id;

export function missedUpdates(receipts: string[], firstVisit: boolean): ReleaseDigest | null {
  const seen = new Set(receipts);
  const lastSeen = history.reduce((last, release, i) => {
    const aliases = legacyReleaseViews[i] || [];
    return seen.has(release.id) || aliases.some(alias => seen.has(alias)) ? i : last;
  }, -1);
  const missed = firstVisit && lastSeen < 0
    ? history.filter(release => release.notes.length > 0).slice(-1)
    : history.slice(lastSeen + 1).filter(release => release.notes.length > 0);
  if (!missed.length) return null;
  const topics = new Map<string, Map<string, string>>();
  for (const release of missed) {
    for (const [topic, detail, text] of release.notes) {
      const details = topics.get(topic) ?? new Map<string, string>();
      details.set(detail, text);
      topics.set(topic, details);
    }
  }
  return {id: currentReleaseId, items: Array.from(topics, ([topic, details]) => ({topic, text: [...details.values()].join(' ')}))};
}
