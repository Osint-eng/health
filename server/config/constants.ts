import crypto from 'crypto';
import path from 'path';
import { fileURLToPath } from 'url';
import type { UserPreferences } from '../../src/types/index.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const ROOT_DIR =
  path.basename(__dirname) === 'dist'
    ? path.resolve(__dirname, '..')
    : path.basename(__dirname) === 'config' && path.basename(path.dirname(__dirname)) === 'server'
    ? path.resolve(__dirname, '..', '..')
    : __dirname;

export const PORT = 3000;
export const MAX_MESSAGE_LENGTH = 1000;
export const MAX_ADMIN_DOC_LENGTH = 50000;
export const DEFAULT_GEMINI_MODEL = 'gemini-4-hydrogen';
export const MIN_ADMIN_TOKEN_LENGTH = 12;
export const MAX_PREFERENCE_SESSIONS = 5000;
export const VALID_CONVERSATION_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

// Persistent Disk Storage Paths (Atomic Snapshot + Append-Only Message WAL)
export const DATA_DIR = path.join(ROOT_DIR, 'data');
export const STORE_PATH = path.join(DATA_DIR, 'arogya_store.json');
export const WAL_PATH = path.join(DATA_DIR, 'messages_wal.ndjson');

// Cryptographic key for signing anonymous session cookies & admin session Bearer tokens
const envSessionSecret = process.env.SESSION_SECRET?.trim();
if (!envSessionSecret) {
  console.warn(
    '[Security] SESSION_SECRET is not set; using an ephemeral random signing key. Session cookies and admin tokens will not survive server restarts.'
  );
}
export const SESSION_SIGNING_SECRET = envSessionSecret || crypto.randomBytes(32).toString('hex');

export const DEFAULT_PREFERENCES: UserPreferences = {
  language: 'en',
  playback_speed: 1.0,
  text_size: 'normal',
  save_history: true,
  retain_audio: false,
  contribute_recordings: false,
  speech_engine: 'browser_native',
};
