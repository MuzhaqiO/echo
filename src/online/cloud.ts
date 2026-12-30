// The account's copy of the save in Firebase: anonymous sign-in for guests and one Firestore
// document per player, users/{uid}. Loaded only when needed (dynamic imports), so boot and
// offline play don't wait for it.
import type { FirebaseOptions } from 'firebase/app';

/** The account's saved copy. `save` is the save's JSON: Firestore forbids nested arrays. */
export interface CloudDoc {
  readonly name: string;
  readonly save: string;
  readonly savedAt: number;
}

export interface Cloud {
  /** Signs in (a guest the first time; the same account after a reload). Returns the user id. */
  signIn(): Promise<string>;
  load(uid: string): Promise<CloudDoc | null>;
  store(uid: string, doc: CloudDoc): Promise<void>;
}

/** Firebase as a Cloud. */
export async function firebaseCloud(config: FirebaseOptions): Promise<Cloud> {
  const [{ initializeApp }, authLib, store] = await Promise.all([import('firebase/app'), import('firebase/auth'), import('firebase/firestore')]);
  const app = initializeApp(config);
  // The browser default keeps the signed-in user in IndexedDB.
  const auth = authLib.getAuth(app);
  const db = store.getFirestore(app);
  return {
    async signIn() {
      await auth.authStateReady();
      if (auth.currentUser) return auth.currentUser.uid;
      const credential = await authLib.signInAnonymously(auth);
      return credential.user.uid;
    },
    async load(uid) {
      const snap = await store.getDoc(store.doc(db, 'users', uid));
      if (!snap.exists()) return null;
      const data = snap.data();
      if (typeof data.save !== 'string') return null;
      return { name: typeof data.name === 'string' ? data.name : '', save: data.save, savedAt: typeof data.savedAt === 'number' ? data.savedAt : 0 };
    },
    async store(uid, doc) {
      await store.setDoc(store.doc(db, 'users', uid), { name: doc.name, save: doc.save, savedAt: doc.savedAt, version: 1 });
    },
  };
}
