import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from "firebase/auth";
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from "firebase/firestore";
import {
  auth,
  db,
  extractFriendlyError,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from "../firebase";
import {
  DEFAULT_TIMEZONE,
  isValidTimezone,
  type UserProfile,
} from "../types/nutrition";

export interface AuthContextValue {
  authReady: boolean;
  user: User | null;
  profile: UserProfile | null;
  timezone: string;
  isDemoMode: boolean;
  authError: string | null;
  isSigningIn: boolean;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  updateTimezone: (nextTimezone: string) => Promise<void>;
  enterDemoMode: () => void;
  exitDemoMode: () => void;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const DEMO_TIMEZONE_KEY = "nutrisnap_demo_timezone_v1";

function loadDemoTimezone(): string {
  try {
    const saved = window.localStorage.getItem(DEMO_TIMEZONE_KEY);
    if (saved && isValidTimezone(saved)) return saved;
  } catch {
    // ignore
  }
  return DEFAULT_TIMEZONE;
}

async function ensureUserProfile(user: User): Promise<UserProfile> {
  const path = `users/${user.uid}`;
  const profileRef = doc(db, "users", user.uid);

  let existingSnap;
  try {
    existingSnap = await getDoc(profileRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }

  const cleanEmail = (user.email || "user@nutrisnap.app").slice(0, 254);
  const cleanName = (user.displayName || cleanEmail.split("@")[0] || "NutriSnap User").slice(0, 120);
  const cleanPhoto = (user.photoURL || "").slice(0, 1024);

  if (existingSnap.exists()) {
    const data = existingSnap.data();
    const tz =
      typeof data.timezone === "string" && isValidTimezone(data.timezone)
        ? data.timezone
        : DEFAULT_TIMEZONE;
    return {
      user_id: user.uid,
      display_name: typeof data.display_name === "string" ? data.display_name : cleanName,
      email: typeof data.email === "string" ? data.email : cleanEmail,
      photo_url: typeof data.photo_url === "string" ? data.photo_url : cleanPhoto,
      timezone: tz,
    };
  }

  const newProfile: UserProfile = {
    user_id: user.uid,
    display_name: cleanName,
    email: cleanEmail,
    photo_url: cleanPhoto,
    timezone: DEFAULT_TIMEZONE,
  };

  try {
    await setDoc(profileRef, {
      ...newProfile,
      created_at: serverTimestamp(),
      updated_at: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }

  return newProfile;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isDemoMode, setIsDemoMode] = useState(false);
  const [demoTimezone, setDemoTimezone] = useState<string>(() => loadDemoTimezone());
  const [authError, setAuthError] = useState<string | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setAuthError(null);
      if (!nextUser) {
        setUser(null);
        setProfile(null);
        setAuthReady(true);
        return;
      }

      setIsDemoMode(false);
      setUser(nextUser);
      try {
        const ensured = await ensureUserProfile(nextUser);
        setProfile(ensured);
      } catch (err) {
        setAuthError(
          extractFriendlyError(err, "Signed in, but could not initialize your profile.")
        );
      } finally {
        setAuthReady(true);
      }
    });

    return unsubscribe;
  }, []);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    setIsSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code = (err as { code?: string })?.code || "";
      if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") {
        setAuthError(null);
      } else if (code === "auth/popup-blocked") {
        setAuthError("Sign-in popup was blocked by your browser. Please allow popups and try again.");
      } else {
        setAuthError(
          extractFriendlyError(err, "Google sign-in failed. Please try again.")
        );
      }
    } finally {
      setIsSigningIn(false);
    }
  }, []);

  const signOutUser = useCallback(async () => {
    setAuthError(null);
    if (isDemoMode) {
      setIsDemoMode(false);
      return;
    }
    try {
      await signOut(auth);
      setProfile(null);
      setUser(null);
    } catch (err) {
      setAuthError(extractFriendlyError(err, "Failed to sign out."));
    }
  }, [isDemoMode]);

  const updateTimezone = useCallback(
    async (nextTimezone: string) => {
      if (!isValidTimezone(nextTimezone)) return;

      if (isDemoMode || !user) {
        setDemoTimezone(nextTimezone);
        try {
          window.localStorage.setItem(DEMO_TIMEZONE_KEY, nextTimezone);
        } catch {
          // ignore
        }
        return;
      }

      const path = `users/${user.uid}`;
      const profileRef = doc(db, "users", user.uid);
      try {
        await updateDoc(profileRef, {
          timezone: nextTimezone,
          updated_at: serverTimestamp(),
        });
        setProfile((prev) => (prev ? { ...prev, timezone: nextTimezone } : prev));
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [isDemoMode, user]
  );

  const enterDemoMode = useCallback(() => {
    setAuthError(null);
    setIsDemoMode(true);
  }, []);

  const exitDemoMode = useCallback(() => {
    setIsDemoMode(false);
  }, []);

  const clearAuthError = useCallback(() => {
    setAuthError(null);
  }, []);

  const timezone = profile?.timezone || demoTimezone || DEFAULT_TIMEZONE;

  const value = useMemo<AuthContextValue>(
    () => ({
      authReady,
      user,
      profile,
      timezone,
      isDemoMode,
      authError,
      isSigningIn,
      signInWithGoogle,
      signOutUser,
      updateTimezone,
      enterDemoMode,
      exitDemoMode,
      clearAuthError,
    }),
    [
      authReady,
      user,
      profile,
      timezone,
      isDemoMode,
      authError,
      isSigningIn,
      signInWithGoogle,
      signOutUser,
      updateTimezone,
      enterDemoMode,
      exitDemoMode,
      clearAuthError,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
