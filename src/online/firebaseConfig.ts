// The Firebase project's web config, from the Firebase console (Project settings > Your apps).
// These values are public by design: what players may read and write is set by firestore.rules.
// null would mean no project: the game would save on this device only.
import type { FirebaseOptions } from 'firebase/app';

export const FIREBASE_CONFIG: FirebaseOptions | null = {
  apiKey: 'AIzaSyB5M3Q1tC9aRgCqV8qDyWAfnhmP382C3ig',
  authDomain: 'echo-5ac14.firebaseapp.com',
  projectId: 'echo-5ac14',
  storageBucket: 'echo-5ac14.firebasestorage.app',
  messagingSenderId: '992536698672',
  appId: '1:992536698672:web:a00a0ae6ad2ab06042f2f5',
};
