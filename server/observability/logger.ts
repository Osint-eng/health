export type LogLevel = 'info' | 'warn' | 'error';

export interface StructuredLogEntry {
  ts: string;
  level: LogLevel;
  event: string;
  [key: string]: unknown;
}

/**
 * Emits a single-line NDJSON structured log record to stdout/stderr.
 * Never pass raw user query text, transcripts, or session identifiers.
 */
export function logEvent(
  event: string,
  fields: Record<string, unknown>,
  level: LogLevel = 'info'
): StructuredLogEntry {
  const entry: StructuredLogEntry = {
    ts: new Date().toISOString(),
    level,
    event,
    ...fields,
  };
  const serialized = JSON.stringify(entry);
  if (level === 'error') {
    console.error(serialized);
  } else if (level === 'warn') {
    console.warn(serialized);
  } else {
    console.log(serialized);
  }
  return entry;
}
