'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth, OWNER_EMAIL } from '@/lib/firebase';
import { AppErrorBoundary } from './AppErrorBoundary';

interface FirebaseContextValue {
  user: User | null;
  authReady: boolean;
  isOwner: boolean;
}

const FirebaseContext = createContext<FirebaseContextValue>({
  user: null,
  authReady: false,
  isOwner: false,
});

export function FirebaseProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  const isOwner = Boolean(
    user &&
      user.emailVerified &&
      user.email?.toLowerCase() === OWNER_EMAIL.toLowerCase()
  );

  return (
    <AppErrorBoundary>
      <FirebaseContext.Provider value={{ user, authReady, isOwner }}>
        {children}
      </FirebaseContext.Provider>
    </AppErrorBoundary>
  );
}

export function useFirebaseAuth() {
  return useContext(FirebaseContext);
}
