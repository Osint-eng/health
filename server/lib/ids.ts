import crypto from 'crypto';

export function createUniqueId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID()}`;
}

export function truncateWithEllipsis(input: string, maxLen: number): string {
  const clean = input.trim();
  return clean.length > maxLen ? `${clean.slice(0, maxLen).trimEnd()}...` : clean;
}
