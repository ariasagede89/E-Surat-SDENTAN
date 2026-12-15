import {
  collection,
  doc,
  setDoc,
  deleteDoc,
  onSnapshot,
  getDocs,
  getDoc,
  writeBatch,
  query,
  where,
} from 'firebase/firestore';
import { getFirebaseInstance } from './config';
import {
  SuratMasuk,
  SuratKeluar,
  ArsipSurat,
  Guru,
  Siswa,
  PengaturanSekolah,
  Ekstrakurikuler,
  PresensiSiswaDoc,
  PresensiEkstraDoc,
  LokerPtkItem,
  LokerPtkAccess,
} from '../types';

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
) {
  const errMsg = error instanceof Error ? error.message : String(error);
  const isOfflineOrUnavailable =
    errMsg.includes('unavailable') ||
    errMsg.includes('offline') ||
    errMsg.includes('Could not reach Cloud Firestore') ||
    errMsg.includes('failed-precondition');

  const errInfo: FirestoreErrorInfo = {
    error: errMsg,
    authInfo: {
      userId: null,
      email: null,
      emailVerified: null,
      isAnonymous: null,
      tenantId: null,
      providerInfo: [],
    },
    operationType,
    path,
  };

  if (isOfflineOrUnavailable) {
    console.warn(`[Firestore Offline Cache Active] (${operationType} at ${path}): Operasi beralih ke penyimpanan lokal browser.`);
  } else {
    console.error('Firestore Error: ', JSON.stringify(errInfo));
  }
  return errInfo;
}

/**
 * Subscribe to a collection in Firestore with real-time updates.
 */
export function subscribeToCollection<T extends { id: string }>(
  collectionName: string,
  onUpdate: (data: T[]) => void,
  onError?: (err: any) => void
): () => void {
  const { db, isOnline } = getFirebaseInstance();
  if (!db || !isOnline) {
    return () => {};
  }

  const colRef = collection(db, collectionName);
  const unsubscribe = onSnapshot(
    colRef,
    (snapshot) => {
      const items: T[] = [];
      snapshot.forEach((docSnap) => {
        items.push({ ...(docSnap.data() as T), id: docSnap.id });
      });
      // Exclude hardcoded dummy/template sample IDs so only real data from Firebase is displayed
      const DUMMY_IDS = new Set(['sm-1', 'sm-2', 'sk-1', 'sk-2', 'sk-3', 'sk-4', 'sk-5', 'arsip-1', 'arsip-2']);
      const sanitized = items.filter((item) => !DUMMY_IDS.has(item.id));
      onUpdate(sanitized);
    },
    (error) => {
      const errMsg = error?.message || String(error);
      const isUnavailable = errMsg.includes('unavailable') || errMsg.includes('offline') || errMsg.includes('Could not reach Cloud Firestore');
      if (isUnavailable) {
        console.warn(`[Firestore Offline Cache] ${collectionName}: Beroperasi dengan cache lokal selagi mencoba menyambung ke server.`);
        return;
      }
      handleFirestoreError(error, OperationType.GET, collectionName);
      if (onError) onError(error);
    }
  );

  return unsubscribe;
}

/**
 * Recursively strips undefined values from objects before writing to Firestore,
 * preventing 'Unsupported field value: undefined' errors.
 */
export function sanitizeForFirestore<T>(data: T): T {
  if (data === null || data === undefined) {
    return data;
  }
  if (Array.isArray(data)) {
    return data
      .filter((item) => item !== undefined)
      .map((item) => sanitizeForFirestore(item)) as unknown as T;
  }
  if (typeof data === 'object' && !(data instanceof Date)) {
    const sanitized: Record<string, any> = {};
    for (const [key, value] of Object.entries(data as Record<string, any>)) {
      if (value !== undefined) {
        sanitized[key] = sanitizeForFirestore(value);
      }
    }
    return sanitized as T;
  }
  return data;
}

/**
 * Save or update a single document in Firestore
 */
export async function syncDocToFirestore<T extends { id: string }>(
  collectionName: string,
  item: T
): Promise<boolean> {
  const { db, isOnline } = getFirebaseInstance();
  if (!db || !isOnline) return false;

  const path = `${collectionName}/${item.id}`;
  try {
    const docRef = doc(db, collectionName, item.id);
    const sanitizedItem = sanitizeForFirestore(item);
    await setDoc(docRef, sanitizedItem, { merge: true });
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
    return false;
  }
}

/**
 * Delete a document from Firestore
 */
export async function removeDocFromFirestore(
  collectionName: string,
  id: string
): Promise<boolean> {
  const { db, isOnline } = getFirebaseInstance();
  if (!db || !isOnline) return false;

  const path = `${collectionName}/${id}`;
  try {
    const docRef = doc(db, collectionName, id);
    await deleteDoc(docRef);
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
    return false;
  }
}

export const CHUNKED_ATTACHMENT_PREFIX = '__chunked__:';
const MAX_INLINE_ATTACHMENT_CHARS = 520_000;
const ATTACHMENT_CHUNK_SIZE = 450_000;
const resolvedAttachmentCache = new Map<string, string>();

export function isChunkedAttachmentUrl(url?: string): boolean {
  return typeof url === 'string' && url.startsWith(CHUNKED_ATTACHMENT_PREFIX);
}

/**
 * Mengambil dan menyatukan kembali potongan lampiran berukuran besar dari koleksi lampiranChunks.
 */
export async function resolveAttachmentUrl(fileUrl?: string): Promise<string | undefined> {
  if (!fileUrl) return undefined;
  if (!isChunkedAttachmentUrl(fileUrl)) return fileUrl;

  const cached = resolvedAttachmentCache.get(fileUrl);
  if (cached) return cached;

  const parts = fileUrl.slice(CHUNKED_ATTACHMENT_PREFIX.length).split(':');
  if (parts.length < 4) return undefined;
  const [parentCol, parentId, version, totalStr] = parts;
  const total = parseInt(totalStr, 10);
  if (!parentCol || !parentId || !version || !Number.isFinite(total) || total <= 0 || total > 50) {
    return undefined;
  }

  const { db, isOnline } = getFirebaseInstance();
  if (!db || !isOnline) return undefined;

  try {
    const chunkSnaps = await Promise.all(
      Array.from({ length: total }, (_, idx) => {
        const chunkId = `${parentCol}_${parentId}_${version}_${idx}`;
        return getDoc(doc(db, 'lampiranChunks', chunkId));
      })
    );

    const joinedParts: string[] = [];
    for (let idx = 0; idx < chunkSnaps.length; idx++) {
      const snap = chunkSnaps[idx];
      if (!snap.exists()) {
        console.warn(`[Attachment] Potongan lampiran hilang: ${parentCol}_${parentId}_${version}_${idx}`);
        return undefined;
      }
      const dataStr = snap.data()?.data;
      if (typeof dataStr !== 'string') return undefined;
      joinedParts.push(dataStr);
    }

    const fullDataUrl = joinedParts.join('');
    resolvedAttachmentCache.set(fileUrl, fullDataUrl);
    return fullDataUrl;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `lampiranChunks/${parentCol}_${parentId}`);
    return undefined;
  }
}

/**
 * Menghapus potongan lampiran lama atau milik dokumen yang dihapus.
 */
export async function deleteAttachmentChunksForDoc(
  parentCol: 'suratMasuk' | 'suratKeluar' | 'arsipSurat' | 'lokerPtk',
  parentId: string,
  keepVersion?: string
): Promise<void> {
  const { db, isOnline } = getFirebaseInstance();
  if (!db || !isOnline || !parentId) return;

  try {
    const q = query(
      collection(db, 'lampiranChunks'),
      where('parentCol', '==', parentCol),
      where('parentId', '==', parentId)
    );
    const snap = await getDocs(q);
    if (snap.empty) return;

    const toDelete = snap.docs.filter((d) => !keepVersion || d.data()?.version !== keepVersion);
    for (let i = 0; i < toDelete.length; i += 400) {
      const batch = writeBatch(db);
      toDelete.slice(i, i + 400).forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }
  } catch (err) {
    console.warn('[Attachment] Gagal membersihkan potongan lampiran lama:', err);
  }
}

/**
 * Menyimpan dokumen Surat Masuk / Surat Keluar / Arsip beserta lampirannya ke Firestore.
 * Jika lampiran berukuran besar (> ~390KB biner / >520rb karakter Base64), otomatis dipecah ke lampiranChunks
 * agar tidak pernah gagal menembus batas 1MB per dokumen Firestore.
 */
export async function saveAttachmentChunksAndSyncDoc<
  T extends { id: string; lampiranUrl?: string; dataKhusus?: Record<string, any> }
>(
  collectionName: 'suratMasuk' | 'suratKeluar' | 'arsipSurat',
  item: T
): Promise<{ ok: boolean; persistedItem: T; errorMessage?: string }> {
  // Hindari duplikasi payload base64 besar di dalam dataKhusus (cukup di root item.lampiranUrl)
  let cleanItem: T = { ...item };
  if (
    cleanItem.dataKhusus &&
    typeof cleanItem.dataKhusus === 'object' &&
    typeof cleanItem.dataKhusus.lampiranUrl === 'string' &&
    cleanItem.dataKhusus.lampiranUrl.length > 0
  ) {
    cleanItem = {
      ...cleanItem,
      dataKhusus: {
        ...cleanItem.dataKhusus,
        lampiranUrl: '',
      },
    };
  }

  const { db, isOnline } = getFirebaseInstance();
  if (!db || !isOnline) {
    return {
      ok: false,
      persistedItem: cleanItem,
      errorMessage: 'Firestore tidak aktif / sedang offline. Data disimpan sementara di browser.',
    };
  }

  const rawUrl = typeof cleanItem.lampiranUrl === 'string' ? cleanItem.lampiranUrl : '';
  let persistedItem: T = { ...cleanItem };
  let activeVersion: string | undefined;

  try {
    if (rawUrl.startsWith('data:') && rawUrl.length > MAX_INLINE_ATTACHMENT_CHARS) {
      const totalChunks = Math.ceil(rawUrl.length / ATTACHMENT_CHUNK_SIZE);
      if (totalChunks > 50) {
        return {
          ok: false,
          persistedItem: cleanItem,
          errorMessage: 'Ukuran berkas terlalu besar untuk disimpan. Maksimal sekitar 10 MB.',
        };
      }

      const version = String(Date.now());
      activeVersion = version;
      const nowIso = new Date().toISOString();

      // Tulis bertahap maksimal 8 chunk (~3.6 MB) per batch agar aman di bawah batas 10 MB per batch Firestore
      for (let startIdx = 0; startIdx < totalChunks; startIdx += 8) {
        const batch = writeBatch(db);
        const endIdx = Math.min(startIdx + 8, totalChunks);
        for (let idx = startIdx; idx < endIdx; idx++) {
          const chunkId = `${collectionName}_${cleanItem.id}_${version}_${idx}`;
          const chunkData = rawUrl.slice(idx * ATTACHMENT_CHUNK_SIZE, (idx + 1) * ATTACHMENT_CHUNK_SIZE);
          batch.set(doc(db, 'lampiranChunks', chunkId), {
            id: chunkId,
            parentCol: collectionName,
            parentId: cleanItem.id,
            version,
            index: idx,
            total: totalChunks,
            data: chunkData,
            createdAt: nowIso,
          });
        }
        await batch.commit();
      }

      const chunkPointer = `${CHUNKED_ATTACHMENT_PREFIX}${collectionName}:${cleanItem.id}:${version}:${totalChunks}`;
      resolvedAttachmentCache.set(chunkPointer, rawUrl);
      persistedItem = {
        ...cleanItem,
        lampiranUrl: chunkPointer,
      };
    } else if (isChunkedAttachmentUrl(rawUrl)) {
      const parts = rawUrl.slice(CHUNKED_ATTACHMENT_PREFIX.length).split(':');
      activeVersion = parts[2];
    }

    const docRef = doc(db, collectionName, persistedItem.id);
    const sanitized = sanitizeForFirestore(persistedItem);
    await setDoc(docRef, sanitized, { merge: true });

    // Bersihkan chunk versi lama secara asinkron tanpa menghalangi UI
    deleteAttachmentChunksForDoc(collectionName, persistedItem.id, activeVersion).catch(() => {});

    return { ok: true, persistedItem };
  } catch (error: any) {
    handleFirestoreError(error, OperationType.WRITE, `${collectionName}/${cleanItem.id}`);
    const errMsg = error?.message || String(error);
    let userMessage = 'Gagal menyimpan berkas lampiran ke Cloud Firestore.';
    if (errMsg.includes('permission-denied') || errMsg.includes('insufficient permissions')) {
      userMessage = 'Izin penyimpanan Firestore ditolak. Pastikan aturan keamanan sudah diperbarui.';
    } else if (errMsg.includes('exceeds the maximum allowed size') || errMsg.includes('too large')) {
      userMessage = 'Ukuran berkas melebihi batas dokumen Firestore.';
    } else if (errMsg.includes('unavailable') || errMsg.includes('offline')) {
      userMessage = 'Koneksi ke server database terputus saat mengunggah lampiran.';
    }
    return {
      ok: false,
      persistedItem: cleanItem,
      errorMessage: userMessage,
    };
  }
}

/**
 * Sync Pengaturan Sekolah to /settings/identitas
 */
export async function syncSettingsToFirestore(
  settings: PengaturanSekolah
): Promise<boolean> {
  const { db, isOnline } = getFirebaseInstance();
  if (!db || !isOnline) return false;

  const path = 'settings/identitas';
  try {
    const docRef = doc(db, 'settings', 'identitas');
    const sanitizedSettings = sanitizeForFirestore(settings);
    await setDoc(docRef, sanitizedSettings, { merge: true });
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
    return false;
  }
}

/**
 * Subscribe to Pengaturan Sekolah
 */
export function subscribeToSettings(
  onUpdate: (settings: PengaturanSekolah) => void
): () => void {
  const { db, isOnline } = getFirebaseInstance();
  if (!db || !isOnline) return () => {};

  const docRef = doc(db, 'settings', 'identitas');
  return onSnapshot(
    docRef,
    (snapshot) => {
      if (snapshot.exists()) {
        onUpdate(snapshot.data() as PengaturanSekolah);
      }
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, 'settings/identitas');
    }
  );
}

export interface AdminAuthDoc {
  username: string;
  password: string;
  updatedAt?: string;
}

/**
 * Sync Admin credentials to /settings/adminAuth in Cloud Firestore
 */
export async function syncAdminAuthToFirestore(auth: AdminAuthDoc): Promise<boolean> {
  const { db, isOnline } = getFirebaseInstance();
  if (!db || !isOnline) return false;

  const path = 'settings/adminAuth';
  try {
    const docRef = doc(db, 'settings', 'adminAuth');
    const sanitized = sanitizeForFirestore(auth);
    await setDoc(docRef, sanitized, { merge: true });
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
    return false;
  }
}

/**
 * Subscribe to Admin credentials from /settings/adminAuth
 */
export function subscribeToAdminAuth(
  onUpdate: (auth: AdminAuthDoc) => void
): () => void {
  const { db, isOnline } = getFirebaseInstance();
  if (!db || !isOnline) return () => {};

  const docRef = doc(db, 'settings', 'adminAuth');
  return onSnapshot(
    docRef,
    (snapshot) => {
      if (snapshot.exists()) {
        const data = snapshot.data() as AdminAuthDoc;
        if (data && data.username && data.password) {
          onUpdate(data);
        }
      }
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, 'settings/adminAuth');
    }
  );
}

/**
 * Fetch Admin credentials directly from /settings/adminAuth
 */
export async function getAdminAuthFromFirestore(): Promise<AdminAuthDoc | null> {
  const { db, isOnline } = getFirebaseInstance();
  if (!db || !isOnline) return null;

  try {
    const docRef = doc(db, 'settings', 'adminAuth');
    const snapshot = await getDoc(docRef);
    if (snapshot.exists()) {
      const data = snapshot.data() as AdminAuthDoc;
      if (data && data.username && data.password) {
        return data;
      }
    }
  } catch (e) {
    handleFirestoreError(e, OperationType.GET, 'settings/adminAuth');
  }
  return null;
}

/**
 * Permanently purge demo/dummy documents that might have been seeded to Firestore previously
 */
export async function purgeDummyDocsFromFirestore(): Promise<number> {
  const { db, isOnline } = getFirebaseInstance();
  if (!db || !isOnline) return 0;

  const dummyMapping: Record<string, string[]> = {
    suratMasuk: ['sm-1', 'sm-2'],
    suratKeluar: ['sk-1', 'sk-2', 'sk-3', 'sk-4', 'sk-5'],
    arsipSurat: ['arsip-1', 'arsip-2'],
  };

  let count = 0;
  try {
    const batch = writeBatch(db);
    for (const [colName, ids] of Object.entries(dummyMapping)) {
      for (const id of ids) {
        const dRef = doc(db, colName, id);
        batch.delete(dRef);
        count++;
      }
    }
    await batch.commit();
    return count;
  } catch (err) {
    console.warn('[Firebase] Purge dummy docs:', err);
    return 0;
  }
}

/**
 * Delete all documents in a collection in Firestore
 */
export async function clearFirestoreCollection(collectionName: string): Promise<number> {
  const { db, isOnline } = getFirebaseInstance();
  if (!db || !isOnline) return 0;

  try {
    const colRef = collection(db, collectionName);
    const snap = await getDocs(colRef);
    if (snap.empty) return 0;

    const batch = writeBatch(db);
    let count = 0;
    snap.docs.forEach((docSnap) => {
      batch.delete(docSnap.ref);
      count++;
    });
    await batch.commit();
    return count;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, collectionName);
    return 0;
  }
}

/**
 * Upload and sync all local data to Cloud Firestore
 */
export async function syncAllLocalDataToFirestore(data: {
  suratMasuk?: SuratMasuk[];
  suratKeluar?: SuratKeluar[];
  arsip?: ArsipSurat[];
  guru?: Guru[];
  siswa?: Siswa[];
  sekolah?: PengaturanSekolah;
  ekstrakurikuler?: Ekstrakurikuler[];
  presensiSiswa?: PresensiSiswaDoc[];
  presensiEkstra?: PresensiEkstraDoc[];
  lokerPtk?: LokerPtkItem[];
  lokerPtkAccess?: LokerPtkAccess[];
}): Promise<{ totalSynced: number; errors: number; message: string }> {
  const { db, isOnline } = getFirebaseInstance();
  if (!db || !isOnline) {
    return {
      totalSynced: 0,
      errors: 1,
      message: 'Firestore tidak terhubung atau offline. Pastikan koneksi dan konfigurasi aktif.',
    };
  }

  let total = 0;
  let errCount = 0;

  try {
    // 1. Settings
    if (data.sekolah) {
      const ok = await syncSettingsToFirestore(data.sekolah);
      if (ok) total++;
      else errCount++;
    }

    // 2. Surat Masuk
    if (data.suratMasuk && data.suratMasuk.length > 0) {
      for (const sm of data.suratMasuk) {
        const ok = await syncDocToFirestore('suratMasuk', sm);
        if (ok) total++;
        else errCount++;
      }
    }

    // 3. Surat Keluar
    if (data.suratKeluar && data.suratKeluar.length > 0) {
      for (const sk of data.suratKeluar) {
        const ok = await syncDocToFirestore('suratKeluar', sk);
        if (ok) total++;
        else errCount++;
      }
    }

    // 4. Arsip Surat
    if (data.arsip && data.arsip.length > 0) {
      for (const ar of data.arsip) {
        const ok = await syncDocToFirestore('arsipSurat', ar);
        if (ok) total++;
        else errCount++;
      }
    }

    // 5. Guru / PTK
    if (data.guru && data.guru.length > 0) {
      for (const g of data.guru) {
        const ok = await syncDocToFirestore('guru', g);
        if (ok) total++;
        else errCount++;
      }
    }

    // 6. Siswa
    if (data.siswa && data.siswa.length > 0) {
      for (const s of data.siswa) {
        const ok = await syncDocToFirestore('siswa', s);
        if (ok) total++;
        else errCount++;
      }
    }

    // 7. Ekstrakurikuler
    if (data.ekstrakurikuler && data.ekstrakurikuler.length > 0) {
      for (const ek of data.ekstrakurikuler) {
        const ok = await syncDocToFirestore('ekstrakurikuler', ek);
        if (ok) total++;
        else errCount++;
      }
    }

    // 8. Presensi Siswa
    if (data.presensiSiswa && data.presensiSiswa.length > 0) {
      for (const ps of data.presensiSiswa) {
        const ok = await syncDocToFirestore('presensiSiswa', ps);
        if (ok) total++;
        else errCount++;
      }
    }

    // 9. Presensi Ekstra
    if (data.presensiEkstra && data.presensiEkstra.length > 0) {
      for (const pe of data.presensiEkstra) {
        const ok = await syncDocToFirestore('presensiEkstra', pe);
        if (ok) total++;
        else errCount++;
      }
    }

    // 10. Loker Room PTK
    if (data.lokerPtk && data.lokerPtk.length > 0) {
      for (const lk of data.lokerPtk) {
        const ok = await syncDocToFirestore('lokerPtk', lk);
        if (ok) total++;
        else errCount++;
      }
    }

    // 11. Pengaturan Akses & Password Loker PTK
    if (data.lokerPtkAccess && data.lokerPtkAccess.length > 0) {
      for (const acc of data.lokerPtkAccess) {
        const ok = await syncDocToFirestore('lokerPtkAccess', acc);
        if (ok) total++;
        else errCount++;
      }
    }

    return {
      totalSynced: total,
      errors: errCount,
      message: `Sinkronisasi selesai: ${total} dokumen berhasil disimpan ke Cloud Firestore${
        errCount > 0 ? `, ${errCount} gagal` : ''
      }.`,
    };
  } catch (err: any) {
    return {
      totalSynced: total,
      errors: errCount + 1,
      message: `Terjadi kendala saat sinkronisasi: ${err?.message || String(err)}`,
    };
  }
}
