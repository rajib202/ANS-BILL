/**
 * Helpers for storing and rendering a two-line business/card address inside the
 * existing newline-delimited `address` field (no Firestore schema expansion needed).
 */

export function splitAddressLines(address?: string | null): [string, string] {
  const parts = String(address ?? '').replace(/\r\n/g, '\n').split('\n');
  const line1 = parts[0] ?? '';
  const line2 = parts
    .slice(1)
    .map((s) => s.trim())
    .filter(Boolean)
    .join(', ');
  return [line1, line2];
}

export function getFilledAddressLines(address?: string | null): string[] {
  const [line1, line2] = splitAddressLines(address);
  return [line1.trim(), line2.trim()].filter(Boolean);
}

export function joinAddressLines(
  line1: string,
  line2: string,
  options: { trimEmpty?: boolean } = {}
): string {
  const l1 = String(line1 ?? '').replace(/\r?\n/g, ' ');
  const l2 = String(line2 ?? '').replace(/\r?\n/g, ' ');
  if (options.trimEmpty) {
    return [l1.trim(), l2.trim()].filter(Boolean).join('\n');
  }
  return l2.length > 0 ? `${l1}\n${l2}` : l1;
}

export function formatSingleLineAddress(address?: string | null, separator = ', '): string {
  return getFilledAddressLines(address).join(separator);
}
