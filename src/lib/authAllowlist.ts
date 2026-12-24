export const ALLOWED_EMAILS = [
  'assamnetsolutions@gmail.com',
  'rajibhussaindbr@gmail.com',
] as const;

export const SHARED_WORKSPACE_ID = 'primary';

export function isAuthorizedEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  const normalized = email.trim().toLowerCase();
  return (ALLOWED_EMAILS as readonly string[]).includes(normalized);
}
