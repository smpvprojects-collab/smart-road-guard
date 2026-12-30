import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import {
  getFirestore,
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  writeBatch,
  query,
  where,
  limit,
  serverTimestamp,
  Timestamp,
  onSnapshot,
  QuerySnapshot,
  DocumentData,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import {
  HazardReport,
  HazardSeverity,
  HazardSource,
  HazardStatus,
  HazardType,
  UserProfile,
  UserRole,
} from './types';
import { PILOT_SEED_HAZARDS } from './data/rajahmundry';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();

export const BOOTSTRAP_ADMIN_EMAIL = 'smpvprojects@gmail.com';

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
  path: string | null,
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
  console.error('Firestore Error:', JSON.stringify(errInfo));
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

export function isUserAdmin(user: User | null, profile: UserProfile | null): boolean {
  if (!user) return false;
  if (user.email === BOOTSTRAP_ADMIN_EMAIL && user.emailVerified) return true;
  return profile?.role === 'admin';
}

export async function signInWithGoogle(): Promise<User> {
  const cred = await signInWithPopup(auth, googleProvider);
  await ensureUserProfile(cred.user);
  return cred.user;
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

function toDateOrNull(val: unknown): Date | null {
  if (val instanceof Timestamp) return val.toDate();
  if (val instanceof Date) return val;
  return null;
}

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
}

export function mapHazardDoc(id: string, data: DocumentData): HazardReport {
  return {
    id,
    type: (data.type as HazardType) || 'pothole',
    severity: (data.severity as HazardSeverity) || 'medium',
    status: (data.status as HazardStatus) || 'pending',
    title: String(data.title || 'Road Hazard'),
    description: String(data.description || ''),
    area: String(data.area || 'Rajamahendravaram'),
    roadName: String(data.roadName || 'Main Road'),
    lat: Number(data.lat || 17.0005),
    lng: Number(data.lng || 81.804),
    photoUrl: typeof data.photoUrl === 'string' && data.photoUrl.length > 0 ? data.photoUrl : undefined,
    source: (data.source as HazardSource) || 'manual',
    aiConfidence: Number(data.aiConfidence || 0),
    aiSummary: String(data.aiSummary || ''),
    verificationCount: Number(data.verificationCount || 1),
    reporterId: String(data.reporterId || ''),
    reporterLabel: String(data.reporterLabel || 'Community Rider'),
    createdAt: toDateOrNull(data.createdAt),
    updatedAt: toDateOrNull(data.updatedAt),
  };
}

export function mapUserDoc(uid: string, data: DocumentData): UserProfile {
  return {
    uid,
    displayName: String(data.displayName || 'RoadGuard User'),
    role: (data.role as UserRole) || 'user',
    reportsCount: Number(data.reportsCount || 0),
    verificationsCount: Number(data.verificationsCount || 0),
    joinedAt: toDateOrNull(data.joinedAt),
    updatedAt: toDateOrNull(data.updatedAt),
  };
}

export async function ensureUserProfile(user: User): Promise<UserProfile | null> {
  if (!user.emailVerified) return null;
  const userPath = `users/${user.uid}`;
  const privatePath = `users/${user.uid}/private/info`;

  try {
    const snap = await getDoc(doc(db, 'users', user.uid));
    if (snap.exists()) {
      return mapUserDoc(user.uid, snap.data());
    }

    const displayName = (user.displayName || 'RoadGuard Rider').trim().slice(0, 60) || 'RoadGuard Rider';
    const role: UserRole = user.email === BOOTSTRAP_ADMIN_EMAIL ? 'admin' : 'user';
    const profilePayload = {
      uid: user.uid,
      displayName,
      role,
      reportsCount: 0,
      verificationsCount: 0,
      joinedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    const batch = writeBatch(db);
    batch.set(doc(db, 'users', user.uid), profilePayload);
    if (user.email) {
      batch.set(doc(db, 'users', user.uid, 'private', 'info'), {
        uid: user.uid,
        email: user.email.slice(0, 160),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();

    return {
      uid: user.uid,
      displayName,
      role,
      reportsCount: 0,
      verificationsCount: 0,
      joinedAt: new Date(),
      updatedAt: new Date(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${userPath} | ${privatePath}`);
  }
}

export function subscribeHazards(
  onData: (hazards: HazardReport[]) => void,
  onError: (err: Error) => void,
): () => void {
  const path = 'hazards';
  const q = query(
    collection(db, path),
    where('status', 'in', ['pending', 'verified', 'fixed']),
    limit(150),
  );
  return onSnapshot(
    q,
    (snapshot: QuerySnapshot<DocumentData>) => {
      const items = snapshot.docs.map((d) => mapHazardDoc(d.id, d.data()));
      items.sort((a, b) => (b.createdAt?.getTime() || 0) - (a.createdAt?.getTime() || 0));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    },
  );
}

export async function createHazardReport(input: {
  type: HazardType;
  severity: HazardSeverity;
  title: string;
  description: string;
  area: string;
  roadName: string;
  lat: number;
  lng: number;
  photoUrl?: string;
  source: HazardSource;
  aiConfidence: number;
  aiSummary: string;
  user: User;
  profile: UserProfile | null;
}): Promise<string> {
  const id = sanitizeId(`hz_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);
  const path = `hazards/${id}`;
  const reporterLabel = (input.user.displayName || 'Community Rider').trim().slice(0, 60) || 'Community Rider';

  const payload: Record<string, unknown> = {
    id,
    type: input.type,
    severity: input.severity,
    status: 'pending',
    title: input.title.trim().slice(0, 120),
    description: input.description.trim().slice(0, 600),
    area: input.area.trim().slice(0, 80),
    roadName: input.roadName.trim().slice(0, 120),
    lat: Number(input.lat.toFixed(6)),
    lng: Number(input.lng.toFixed(6)),
    source: input.source,
    aiConfidence: Math.max(0, Math.min(100, Number(input.aiConfidence) || 0)),
    aiSummary: input.aiSummary.trim().slice(0, 300),
    verificationCount: 1,
    reporterId: input.user.uid,
    reporterLabel,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (input.photoUrl && input.photoUrl.trim().length > 0) {
    payload.photoUrl = input.photoUrl.trim().slice(0, 500);
  }

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'hazards', id), payload);
    if (input.profile) {
      batch.update(doc(db, 'users', input.user.uid), {
        reportsCount: input.profile.reportsCount + 1,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function verifyExistingHazard(
  hazard: HazardReport,
  user: User,
  profile: UserProfile | null,
  note = 'Confirmed hazard on road.',
): Promise<{ alreadyVerified: boolean; newStatus: HazardStatus; newCount: number }> {
  const receiptRef = doc(db, 'hazards', hazard.id, 'verifications', user.uid);
  const hazardRef = doc(db, 'hazards', hazard.id);

  try {
    const existingReceipt = await getDoc(receiptRef);
    if (existingReceipt.exists()) {
      return {
        alreadyVerified: true,
        newStatus: hazard.status,
        newCount: hazard.verificationCount,
      };
    }

    const newCount = hazard.verificationCount + 1;
    const newStatus: HazardStatus =
      hazard.status === 'pending' && newCount >= 5 ? 'verified' : hazard.status;

    const batch = writeBatch(db);
    batch.set(receiptRef, {
      uid: user.uid,
      hazardId: hazard.id,
      note: note.trim().slice(0, 240),
      confirmedAt: serverTimestamp(),
    });
    batch.update(hazardRef, {
      verificationCount: newCount,
      status: newStatus,
      updatedAt: serverTimestamp(),
    });
    if (profile) {
      batch.update(doc(db, 'users', user.uid), {
        verificationsCount: profile.verificationsCount + 1,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();

    return { alreadyVerified: false, newStatus, newCount };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `hazards/${hazard.id}`);
  }
}

export async function adminUpdateHazardStatus(
  hazardId: string,
  status: HazardStatus,
  severity?: HazardSeverity,
): Promise<void> {
  const path = `hazards/${hazardId}`;
  const updates: Record<string, unknown> = {
    status,
    updatedAt: serverTimestamp(),
  };
  if (severity) {
    updates.severity = severity;
  }
  try {
    await updateDoc(doc(db, 'hazards', hazardId), updates);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteHazardReport(hazardId: string): Promise<void> {
  const path = `hazards/${hazardId}`;
  try {
    await deleteDoc(doc(db, 'hazards', hazardId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function seedPilotHazards(user: User): Promise<number> {
  const path = 'hazards';
  try {
    const batch = writeBatch(db);
    const admin = user.email === BOOTSTRAP_ADMIN_EMAIL && user.emailVerified;
    for (const item of PILOT_SEED_HAZARDS) {
      const ref = doc(db, 'hazards', item.id);
      batch.set(ref, {
        ...item,
        status: admin ? item.status : 'pending',
        verificationCount: admin ? item.verificationCount : 1,
        reporterId: user.uid,
        reporterLabel: 'Pilot Survey Team',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    return PILOT_SEED_HAZARDS.length;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function fetchAllUsersForAdmin(): Promise<UserProfile[]> {
  const path = 'users';
  try {
    const q = query(
      collection(db, path),
      where('role', 'in', ['user', 'contributor', 'admin']),
      limit(100),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapUserDoc(d.id, d.data()));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function adminUpdateUserRole(uid: string, role: UserRole): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      role,
      updatedAt: serverTimestamp(),
    });
    if (role === 'admin') {
      await setDoc(doc(db, 'admins', uid), {
        uid,
        grantedAt: serverTimestamp(),
      });
    } else {
      await deleteDoc(doc(db, 'admins', uid)).catch(() => {
        // Ignore if not present
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}
