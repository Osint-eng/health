import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  auth,
  CloudSavedRecord,
  CloudUserProfile,
  archiveCloudSavedRecord,
  deleteCloudSavedRecord,
  getCloudUserProfile,
  listCloudSavedRecords,
  SavedRecordType,
  saveCloudRecord,
  signInWithGooglePopup,
  signOutFirebase,
  upsertCloudUserProfile,
} from '../lib/firebase';
import type { EmergencyMedicalId, Language } from '../types';

interface FirebaseContextValue {
  firebaseUser: User | null;
  authReady: boolean;
  cloudProfile: CloudUserProfile | null;
  savedRecords: CloudSavedRecord[];
  authLoading: boolean;
  authError: string | null;
  signInGoogle: (preferredLanguage?: Language) => Promise<User | null>;
  signOut: () => Promise<void>;
  syncProfileToCloud: (input: {
    displayName: string;
    preferredLanguage: Language;
    medicalId?: EmergencyMedicalId;
  }) => Promise<void>;
  saveRecordToCloud: (input: {
    recordType: SavedRecordType;
    title: string;
    summary: string;
    sourceName?: string;
    language: Language;
  }) => Promise<string | null>;
  archiveRecordInCloud: (recordId: string) => Promise<void>;
  deleteRecordInCloud: (recordId: string) => Promise<void>;
  refreshRecords: () => Promise<void>;
}

const FirebaseContext = createContext<FirebaseContextValue | null>(null);

export const FirebaseProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [cloudProfile, setCloudProfile] = useState<CloudUserProfile | null>(null);
  const [savedRecords, setSavedRecords] = useState<CloudSavedRecord[]>([]);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const loadUserCloudState = useCallback(async (user: User, preferredLanguage: Language = 'en') => {
    try {
      let profile = await getCloudUserProfile(user.uid);
      if (!profile) {
        await upsertCloudUserProfile(user.uid, {
          displayName: user.displayName || 'Arogya Member',
          preferredLanguage,
        });
        profile = await getCloudUserProfile(user.uid);
      }
      setCloudProfile(profile);
      const records = await listCloudSavedRecords(user.uid);
      setSavedRecords(records);
    } catch (err: any) {
      console.error('[Firebase] Failed loading cloud state:', err);
      setAuthError(err?.message || 'Unable to sync cloud profile');
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setAuthError(null);
      if (user) {
        await loadUserCloudState(user);
      } else {
        setCloudProfile(null);
        setSavedRecords([]);
      }
      setAuthReady(true);
    });
    return unsubscribe;
  }, [loadUserCloudState]);

  const signInGoogle = useCallback(
    async (preferredLanguage: Language = 'en'): Promise<User | null> => {
      setAuthLoading(true);
      setAuthError(null);
      try {
        const user = await signInWithGooglePopup();
        if (user) {
          await loadUserCloudState(user, preferredLanguage);
        }
        return user;
      } catch (err: any) {
        const msg = err?.code === 'auth/popup-closed-by-user'
          ? 'Google sign-in popup was closed.'
          : err?.message || 'Google sign-in failed.';
        setAuthError(msg);
        return null;
      } finally {
        setAuthLoading(false);
      }
    },
    [loadUserCloudState]
  );

  const signOut = useCallback(async () => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await signOutFirebase();
      setCloudProfile(null);
      setSavedRecords([]);
    } catch (err: any) {
      setAuthError(err?.message || 'Sign out failed');
    } finally {
      setAuthLoading(false);
    }
  }, []);

  const syncProfileToCloud = useCallback(
    async (input: {
      displayName: string;
      preferredLanguage: Language;
      medicalId?: EmergencyMedicalId;
    }) => {
      if (!firebaseUser) return;
      await upsertCloudUserProfile(firebaseUser.uid, input);
      const refreshed = await getCloudUserProfile(firebaseUser.uid);
      setCloudProfile(refreshed);
    },
    [firebaseUser]
  );

  const refreshRecords = useCallback(async () => {
    if (!firebaseUser) return;
    const records = await listCloudSavedRecords(firebaseUser.uid);
    setSavedRecords(records);
  }, [firebaseUser]);

  const saveRecordToCloud = useCallback(
    async (input: {
      recordType: SavedRecordType;
      title: string;
      summary: string;
      sourceName?: string;
      language: Language;
    }): Promise<string | null> => {
      if (!firebaseUser) return null;
      // Guarantee parent profile doc exists (Master Gate requirement)
      if (!cloudProfile) {
        await upsertCloudUserProfile(firebaseUser.uid, {
          displayName: firebaseUser.displayName || 'Arogya Member',
          preferredLanguage: input.language,
        });
      }
      const id = await saveCloudRecord(firebaseUser.uid, input);
      await refreshRecords();
      return id;
    },
    [firebaseUser, cloudProfile, refreshRecords]
  );

  const archiveRecordInCloud = useCallback(
    async (recordId: string) => {
      if (!firebaseUser) return;
      await archiveCloudSavedRecord(firebaseUser.uid, recordId);
      await refreshRecords();
    },
    [firebaseUser, refreshRecords]
  );

  const deleteRecordInCloud = useCallback(
    async (recordId: string) => {
      if (!firebaseUser) return;
      await deleteCloudSavedRecord(firebaseUser.uid, recordId);
      await refreshRecords();
    },
    [firebaseUser, refreshRecords]
  );

  return (
    <FirebaseContext.Provider
      value={{
        firebaseUser,
        authReady,
        cloudProfile,
        savedRecords,
        authLoading,
        authError,
        signInGoogle,
        signOut,
        syncProfileToCloud,
        saveRecordToCloud,
        archiveRecordInCloud,
        deleteRecordInCloud,
        refreshRecords,
      }}
    >
      {children}
    </FirebaseContext.Provider>
  );
};

export function useFirebase(): FirebaseContextValue {
  const ctx = useContext(FirebaseContext);
  if (!ctx) {
    throw new Error('useFirebase must be used inside FirebaseProvider');
  }
  return ctx;
}
