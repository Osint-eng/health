import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut as firebaseSignOut,
  User,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  query,
  where,
  limit,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type { EmergencyMedicalId, Language } from '../types';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export async function signInWithGooglePopup(): Promise<User> {
  const cred = await signInWithPopup(auth, googleProvider);
  return cred.user;
}

export async function signOutFirebase(): Promise<void> {
  await firebaseSignOut(auth);
}

// Strict schema limits matching firebase-blueprint.json
const ID_REGEX = /^[a-zA-Z0-9_-]+$/;
const BOUND = (val: string | undefined, max: number): string | undefined => {
  if (typeof val !== 'string') return undefined;
  const trimmed = val.trim().slice(0, max);
  return trimmed.length > 0 ? trimmed : undefined;
};

export interface CloudUserProfile {
  uid: string;
  displayName: string;
  preferredLanguage: Language;
  bloodGroup?: string;
  allergies?: string;
  chronicConditions?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  abhaId?: string;
}

export type SavedRecordType = 'doc_analysis' | 'deep_research' | 'live_translation' | 'triage_log';

export interface CloudSavedRecord {
  recordId: string;
  ownerUid: string;
  recordType: SavedRecordType;
  title: string;
  summary: string;
  sourceName?: string;
  language: Language;
  status: 'active' | 'archived';
  createdAtMs: number;
  updatedAtMs: number;
}

export async function upsertCloudUserProfile(
  uid: string,
  input: {
    displayName: string;
    preferredLanguage: Language;
    medicalId?: EmergencyMedicalId;
  }
): Promise<void> {
  if (!ID_REGEX.test(uid) || uid.length > 128) {
    throw new Error('Invalid user identifier');
  }
  const path = `users/${uid}`;
  const docRef = doc(db, 'users', uid);

  const displayName = BOUND(input.displayName, 120) || 'Arogya Member';
  const preferredLanguage: Language = input.preferredLanguage === 'te' ? 'te' : 'en';

  const optionalFields: Record<string, string> = {};
  const bg = BOUND(input.medicalId?.blood_group, 16);
  const al = BOUND(input.medicalId?.allergies, 300);
  const cc = BOUND(input.medicalId?.chronic_conditions, 300);
  const ecn = BOUND(input.medicalId?.emergency_contact_name, 100);
  const ecp = BOUND(input.medicalId?.emergency_contact_phone, 30);
  const abha = BOUND(input.medicalId?.abha_id, 32);

  if (bg) optionalFields.bloodGroup = bg;
  if (al) optionalFields.allergies = al;
  if (cc) optionalFields.chronicConditions = cc;
  if (ecn) optionalFields.emergencyContactName = ecn;
  if (ecp) optionalFields.emergencyContactPhone = ecp;
  if (abha) optionalFields.abhaId = abha;

  let existingSnap;
  try {
    existingSnap = await getDoc(docRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  if (!existingSnap.exists()) {
    try {
      await setDoc(docRef, {
        uid,
        displayName,
        preferredLanguage,
        ...optionalFields,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  } else {
    try {
      await updateDoc(docRef, {
        displayName,
        preferredLanguage,
        ...optionalFields,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }
}

export async function getCloudUserProfile(uid: string): Promise<CloudUserProfile | null> {
  if (!ID_REGEX.test(uid)) return null;
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      uid: String(data.uid || uid),
      displayName: String(data.displayName || 'Arogya Member'),
      preferredLanguage: data.preferredLanguage === 'te' ? 'te' : 'en',
      bloodGroup: typeof data.bloodGroup === 'string' ? data.bloodGroup : undefined,
      allergies: typeof data.allergies === 'string' ? data.allergies : undefined,
      chronicConditions: typeof data.chronicConditions === 'string' ? data.chronicConditions : undefined,
      emergencyContactName: typeof data.emergencyContactName === 'string' ? data.emergencyContactName : undefined,
      emergencyContactPhone: typeof data.emergencyContactPhone === 'string' ? data.emergencyContactPhone : undefined,
      abhaId: typeof data.abhaId === 'string' ? data.abhaId : undefined,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveCloudRecord(
  uid: string,
  input: {
    recordType: SavedRecordType;
    title: string;
    summary: string;
    sourceName?: string;
    language: Language;
  }
): Promise<string> {
  if (!ID_REGEX.test(uid)) {
    throw new Error('Invalid owner UID');
  }
  const safeId = `rec_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const path = `users/${uid}/savedRecords/${safeId}`;
  const docRef = doc(db, 'users', uid, 'savedRecords', safeId);

  const payload: Record<string, unknown> = {
    recordId: safeId,
    ownerUid: uid,
    recordType: input.recordType,
    title: (BOUND(input.title, 200) || 'Saved Arogya Record'),
    summary: (BOUND(input.summary, 4000) || 'No details recorded.'),
    language: input.language === 'te' ? 'te' : 'en',
    status: 'active',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  const safeSource = BOUND(input.sourceName, 200);
  if (safeSource) {
    payload.sourceName = safeSource;
  }

  try {
    await setDoc(docRef, payload);
    return safeId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function listCloudSavedRecords(uid: string): Promise<CloudSavedRecord[]> {
  if (!ID_REGEX.test(uid)) return [];
  const path = `users/${uid}/savedRecords`;
  try {
    const q = query(
      collection(db, 'users', uid, 'savedRecords'),
      where('ownerUid', '==', uid),
      limit(40)
    );
    const snap = await getDocs(q);
    const toMs = (val: unknown): number => {
      if (val instanceof Timestamp) return val.toMillis();
      return Date.now();
    };
    const items: CloudSavedRecord[] = snap.docs.map((d) => {
      const data = d.data();
      return {
        recordId: String(data.recordId || d.id),
        ownerUid: String(data.ownerUid || uid),
        recordType: data.recordType as SavedRecordType,
        title: String(data.title || ''),
        summary: String(data.summary || ''),
        sourceName: typeof data.sourceName === 'string' ? data.sourceName : undefined,
        language: data.language === 'te' ? 'te' : 'en',
        status: data.status === 'archived' ? 'archived' : 'active',
        createdAtMs: toMs(data.createdAt),
        updatedAtMs: toMs(data.updatedAt),
      };
    });
    return items.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function archiveCloudSavedRecord(uid: string, recordId: string): Promise<void> {
  if (!ID_REGEX.test(uid) || !ID_REGEX.test(recordId)) return;
  const path = `users/${uid}/savedRecords/${recordId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'savedRecords', recordId), {
      status: 'archived',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCloudSavedRecord(uid: string, recordId: string): Promise<void> {
  if (!ID_REGEX.test(uid) || !ID_REGEX.test(recordId)) return;
  const path = `users/${uid}/savedRecords/${recordId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'savedRecords', recordId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
