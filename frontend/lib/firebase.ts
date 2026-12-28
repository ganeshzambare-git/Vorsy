import { getApp, getApps, initializeApp, type FirebaseApp } from "firebase/app";
import {
  getAuth,
  GithubAuthProvider,
  GoogleAuthProvider,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  createUserWithEmailAndPassword,
  type Auth,
} from "firebase/auth";

export interface FirebaseAuthResult {
  idToken: string;
  uid: string;
  email: string;
  emailVerified: boolean;
  displayName: string | null;
  provider: "firebase_email" | "google" | "github";
}

export class FirebaseUiError extends Error {
  code: string;

  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

function getFirebaseConfig() {
  return {
    apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY ?? "",
    authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN ?? "",
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? "",
    appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID ?? "",
    messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID ?? undefined,
  };
}

export function isFirebaseConfigured(): boolean {
  const cfg = getFirebaseConfig();
  return Boolean(cfg.apiKey && cfg.authDomain && cfg.projectId && cfg.appId);
}

function getFirebaseClientAuth(): Auth {
  if (!isFirebaseConfigured()) {
    throw new FirebaseUiError(
      "FIREBASE_NOT_CONFIGURED",
      "Firebase Authentication is not configured in frontend environment variables.",
    );
  }
  const app: FirebaseApp = getApps().length > 0 ? getApp() : initializeApp(getFirebaseConfig());
  return getAuth(app);
}

function mapFirebaseError(err: unknown): FirebaseUiError {
  if (err instanceof FirebaseUiError) return err;
  const code =
    typeof err === "object" && err !== null && "code" in err
      ? String((err as { code?: unknown }).code)
      : "FIREBASE_AUTH_ERROR";

  switch (code) {
    case "auth/popup-closed-by-user":
    case "auth/cancelled-popup-request":
      return new FirebaseUiError(code, "Sign-in window was closed before completing.");
    case "auth/account-exists-with-different-credential":
      return new FirebaseUiError(
        code,
        "An account with this email already exists using a different sign-in method. Sign in with your original method first.",
      );
    case "auth/email-already-in-use":
      return new FirebaseUiError(code, "An account with this email already exists.");
    case "auth/weak-password":
      return new FirebaseUiError(code, "Choose a stronger password (at least 12 characters).");
    case "auth/too-many-requests":
      return new FirebaseUiError(code, "Too many attempts. Please wait a moment and try again.");
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
      return new FirebaseUiError(code, "Invalid email or password.");
    case "auth/unauthorized-domain":
      return new FirebaseUiError(
        code,
        "This domain is not authorized in Firebase Console (Authentication → Settings → Authorized domains).",
      );
    case "auth/operation-not-allowed":
    case "auth/configuration-not-found":
      return new FirebaseUiError(
        code,
        "This sign-in provider is not enabled yet in Firebase Console (Authentication → Sign-in method).",
      );
    case "auth/popup-blocked":
      return new FirebaseUiError(
        code,
        "Sign-in popup was blocked by your browser. Please allow popups for this site and try again.",
      );
    default:
      return new FirebaseUiError(code, `Authentication failed (${code}). Please try again.`);
  }
}

export async function signInWithFirebaseEmail(
  email: string,
  password: string,
): Promise<FirebaseAuthResult> {
  try {
    const auth = getFirebaseClientAuth();
    const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
    const idToken = await cred.user.getIdToken();
    return {
      idToken,
      uid: cred.user.uid,
      email: (cred.user.email ?? email).toLowerCase(),
      emailVerified: cred.user.emailVerified,
      displayName: cred.user.displayName,
      provider: "firebase_email",
    };
  } catch (err) {
    throw mapFirebaseError(err);
  }
}

export async function registerWithFirebaseEmail(
  email: string,
  password: string,
  fullName: string,
): Promise<FirebaseAuthResult> {
  try {
    const auth = getFirebaseClientAuth();
    const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
    if (fullName.trim()) {
      await updateProfile(cred.user, { displayName: fullName.trim() });
    }
    await sendEmailVerification(cred.user);
    const idToken = await cred.user.getIdToken();
    return {
      idToken,
      uid: cred.user.uid,
      email: (cred.user.email ?? email).toLowerCase(),
      emailVerified: cred.user.emailVerified,
      displayName: cred.user.displayName ?? fullName.trim(),
      provider: "firebase_email",
    };
  } catch (err) {
    throw mapFirebaseError(err);
  }
}

export async function refreshCurrentFirebaseUserToken(): Promise<FirebaseAuthResult | null> {
  if (!isFirebaseConfigured()) return null;
  const auth = getFirebaseClientAuth();
  if (!auth.currentUser) return null;
  await reload(auth.currentUser);
  const idToken = await auth.currentUser.getIdToken(true);
  return {
    idToken,
    uid: auth.currentUser.uid,
    email: (auth.currentUser.email ?? "").toLowerCase(),
    emailVerified: auth.currentUser.emailVerified,
    displayName: auth.currentUser.displayName,
    provider: "firebase_email",
  };
}

export async function resendFirebaseVerificationEmail(): Promise<boolean> {
  if (!isFirebaseConfigured()) return false;
  const auth = getFirebaseClientAuth();
  if (!auth.currentUser) return false;
  await sendEmailVerification(auth.currentUser);
  return true;
}

export async function sendFirebasePasswordReset(email: string): Promise<void> {
  try {
    const auth = getFirebaseClientAuth();
    await sendPasswordResetEmail(auth, email.trim());
  } catch (err) {
    throw mapFirebaseError(err);
  }
}

export async function signInWithGooglePopup(): Promise<FirebaseAuthResult> {
  try {
    const auth = getFirebaseClientAuth();
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account" });
    const cred = await signInWithPopup(auth, provider);
    const idToken = await cred.user.getIdToken();
    return {
      idToken,
      uid: cred.user.uid,
      email: (cred.user.email ?? "").toLowerCase(),
      emailVerified: cred.user.emailVerified,
      displayName: cred.user.displayName,
      provider: "google",
    };
  } catch (err) {
    throw mapFirebaseError(err);
  }
}

export async function signInWithGitHubPopup(): Promise<FirebaseAuthResult> {
  try {
    const auth = getFirebaseClientAuth();
    const provider = new GithubAuthProvider();
    provider.addScope("user:email");
    const cred = await signInWithPopup(auth, provider);
    const idToken = await cred.user.getIdToken();
    return {
      idToken,
      uid: cred.user.uid,
      email: (cred.user.email ?? "").toLowerCase(),
      emailVerified: cred.user.emailVerified,
      displayName: cred.user.displayName,
      provider: "github",
    };
  } catch (err) {
    throw mapFirebaseError(err);
  }
}

export async function signOutFirebase(): Promise<void> {
  if (!isFirebaseConfigured()) return;
  try {
    const auth = getFirebaseClientAuth();
    await signOut(auth);
  } catch {
    // Ignore client Firebase sign-out errors during VORKSY logout cleanup
  }
}
