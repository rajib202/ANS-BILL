export const ALLOWED_EMAILS = [
  'rajibhussaindbr@gmail.com',
] as const;

export const ALLOWED_WORKSPACE_IDS = [
  'primary',
  'aqua-pets',
  'dcg',
  'prokrit',
] as const;

export type FirmWorkspaceId = (typeof ALLOWED_WORKSPACE_IDS)[number];

export const SHARED_WORKSPACE_ID: FirmWorkspaceId = 'primary';

export function isAuthorizedEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  const normalized = email.trim().toLowerCase();
  return (ALLOWED_EMAILS as readonly string[]).includes(normalized);
}

export function isValidWorkspaceId(val: string | null | undefined): val is FirmWorkspaceId {
  if (!val) return false;
  return (ALLOWED_WORKSPACE_IDS as readonly string[]).includes(val);
}
