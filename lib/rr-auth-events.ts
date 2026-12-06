type SessionUser = {id: string; email_confirmed_at?: string | null};
/** Reconfirmation on tab focus must not reopen/reset an existing workspace. */
export function authWorkspaceAction(event: string, previousIdentity: string | undefined, user: SessionUser | undefined): 'redirect' | 'enter' | 'none' {
  if (event === 'SIGNED_OUT' || previousIdentity && user && user.id !== previousIdentity) return 'redirect';
  if (event === 'SIGNED_IN' && user?.email_confirmed_at && user.id !== previousIdentity) return 'enter';
  return 'none';
}
