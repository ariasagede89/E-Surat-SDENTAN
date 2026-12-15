import React, { useState, useEffect } from 'react';
import {
  Home,
  Inbox,
  Send,
  Users,
  Filter,
  Settings,
  Sparkles,
  School,
  Menu,
  X,
  FileText,
  ShieldCheck,
  Check,
  Database,
  CheckCircle,
  AlertCircle,
  Cloud,
  Lock,
  LogOut,
  UserCheck,
  GraduationCap,
} from 'lucide-react';
import {
  isFirebaseConfigured,
  getStoredFirebaseConfig,
  validateFirestoreConnectionOnBoot,
} from './firebase/config';
import {
  subscribeToCollection,
  syncDocToFirestore,
  removeDocFromFirestore,
  syncSettingsToFirestore,
  subscribeToSettings,
  subscribeToAdminAuth,
  syncAdminAuthToFirestore,
  purgeDummyDocsFromFirestore,
  clearFirestoreCollection,
  syncAllLocalDataToFirestore,
  saveAttachmentChunksAndSyncDoc,
  deleteAttachmentChunksForDoc,
} from './firebase/firestoreService';
import {
  SuratMasuk,
  SuratKeluar,
  JenisSuratKeluar,
  ArsipSurat,
  Guru,
  Siswa,
  PengaturanSekolah,
  KlasifikasiMendagriItem,
  UserRole,
  Ekstrakurikuler,
  PresensiSiswaDoc,
  PresensiEkstraDoc,
  LokerPtkItem,
  LokerPtkAccess,
} from './types';
import {
  initialSekolah,
  initialSuratMasuk,
  initialSuratKeluar,
  initialArsipSurat,
  initialGuru,
  initialSiswa,
} from './data/initialData';
import { compareSuratKeluarDesc, compareSuratMasukDesc } from './utils/numberGenerator';
import { sortSiswa } from './utils/csvUtils';
import {
  getActiveUserRole,
  logoutAdmin,
  setCachedAdminCredentials,
  DEFAULT_ADMIN_USERNAME,
  DEFAULT_ADMIN_PASSWORD,
} from './utils/authUtils';
import { BerandaView } from './components/BerandaView';
import { SuratMasukView } from './components/SuratMasukView';
import { SuratKeluarView } from './components/SuratKeluarView';
import { GuruSiswaView } from './components/GuruSiswaView';
import { FilterSuratView } from './components/FilterSuratView';
import { PengaturanView } from './components/PengaturanView';
import { AutoNumberModal, AutoNumberEditContext } from './components/AutoNumberModal';
import { SuratModal } from './components/SuratModal';
import { AdminLoginModal } from './components/AdminLoginModal';

type MenuTab =
  | 'beranda'
  | 'surat_masuk'
  | 'surat_keluar'
  | 'data_ptk'
  | 'data_murid'
  | 'filter'
  | 'pengaturan';

function safeReadJsonFromStorage<T>(key: string, fallback: T): T {
  try {
    const saved = localStorage.getItem(key);
    if (!saved) return fallback;
    return JSON.parse(saved) as T;
  } catch {
    return fallback;
  }
}

function stripHeavyBase64ForCache(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => {
      if (item && typeof item === 'object') {
        const copy: Record<string, any> = { ...(item as Record<string, any>) };
        if (typeof copy.lampiranUrl === 'string' && copy.lampiranUrl.length > 350_000) {
          delete copy.lampiranUrl;
        }
        if (
          copy.dataKhusus &&
          typeof copy.dataKhusus === 'object' &&
          typeof copy.dataKhusus.lampiranUrl === 'string' &&
          copy.dataKhusus.lampiranUrl.length > 50_000
        ) {
          copy.dataKhusus = { ...copy.dataKhusus, lampiranUrl: '' };
        }
        if (typeof copy.fileUrl === 'string' && copy.fileUrl.length > 350_000) {
          delete copy.fileUrl;
        }
        return copy;
      }
      return item;
    });
  }
  if (value && typeof value === 'object') {
    const copy: Record<string, any> = { ...(value as Record<string, any>) };
    if (typeof copy.kopImageUrl === 'string' && copy.kopImageUrl.length > 100_000) {
      delete copy.kopImageUrl;
    }
    if (typeof copy.capSekolahUrl === 'string' && copy.capSekolahUrl.length > 100_000) {
      delete copy.capSekolahUrl;
    }
    if (typeof copy.ttdKepalaSekolahUrl === 'string' && copy.ttdKepalaSekolahUrl.length > 100_000) {
      delete copy.ttdKepalaSekolahUrl;
    }
    return copy;
  }
  return value;
}

function safeWriteJsonToStorage(key: string, value: unknown): void {
  try {
    const serialized = JSON.stringify(value);
    // Hindari menyimpan payload > 1.5MB pada satu key localStorage agar aman di bawah kuota 5MB browser
    if (serialized.length > 1_500_000) {
      const compact = JSON.stringify(stripHeavyBase64ForCache(value));
      if (compact.length <= 1_500_000) {
        localStorage.setItem(key, compact);
      }
      return;
    }
    localStorage.setItem(key, serialized);
  } catch {
    // Jika QuotaExceededError atau akses storage diblokir, coba simpan versi ringkas tanpa base64
    try {
      const compact = JSON.stringify(stripHeavyBase64ForCache(value));
      localStorage.setItem(key, compact);
    } catch {
      // Abaikan secara aman agar aplikasi tetap berjalan normal dengan state memori / Cloud Firestore
    }
  }
}

function safeRemoveFromStorage(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // ignore
  }
}

function normalizePTK(guru: Guru): Guru {
  if (!guru || typeof guru !== 'object') {
    return {
      id: 'ptk_' + Date.now(),
      nip: '-',
      nama: '-',
      jabatan: 'Guru',
      pangkatGol: '-',
      jenisPtk: 'guru',
      noHp: '',
      email: '',
    };
  }
  if (guru.jenisPtk) return guru;
  const jab = (guru.jabatan || '').toLowerCase();
  if (jab.includes('kepala sekolah')) {
    return { ...guru, jenisPtk: 'kepala_sekolah' };
  }
  if (
    jab.includes('tata usaha') ||
    jab.includes(' tu') ||
    jab.includes('operator') ||
    jab.includes('administrasi') ||
    jab.includes('penjaga') ||
    jab.includes('pustakawan')
  ) {
    return { ...guru, jenisPtk: 'tu' };
  }
  return { ...guru, jenisPtk: 'guru' };
}

export default function App() {
  const [activeTab, setActiveTab] = useState<MenuTab>('beranda');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Akses Pengguna: Bawaan 'guru' tanpa login saat web dibuka.
  // Akun Admin (Kepala Sekolah & TU) login dengan user: Admin, pass: Ariasa123
  const [userRole, setUserRole] = useState<UserRole>(() => getActiveUserRole());
  const [isAdminLoginModalOpen, setIsAdminLoginModalOpen] = useState(false);
  const [loginNoticeMessage, setLoginNoticeMessage] = useState<string>('');

  // Hardcoded template demo IDs to ignore when Firebase is active
  const DUMMY_IDS = new Set([
    'sm-1',
    'sm-2',
    'sk-1',
    'sk-2',
    'sk-3',
    'sk-4',
    'sk-5',
    'arsip-1',
    'arsip-2',
  ]);

  // Core Data States: If Firebase is connected, start clean and rely strictly on Firestore
  const [sekolah, setSekolah] = useState<PengaturanSekolah>(() => {
    const parsed = safeReadJsonFromStorage<Partial<PengaturanSekolah> | null>('simas_sekolah', null);
    if (parsed && typeof parsed === 'object') {
      const merged: PengaturanSekolah = { ...initialSekolah, ...parsed };
      if (merged.kepalaSekolah === 'I Wayan Sudiarta, S.Pd., M.Pd.') {
        merged.kepalaSekolah = 'Gede Ariasa, S.Pd';
        merged.nipKepalaSekolah = '198906232014031002';
        merged.email = 'sdnegeri1pekutatan@gmail.com';
        merged.instansiBaris3 = 'SATUAN PENDIDIKAN FORMAL';
        merged.alamat = 'Jalan Cempaka No. 2, Br. Dangin Pangkung, Desa Pekutatan (82262)';
        safeWriteJsonToStorage('simas_sekolah', merged);
      }
      return merged;
    }
    return initialSekolah;
  });

  const [suratMasukList, setSuratMasukList] = useState<SuratMasuk[]>(() => {
    if (isFirebaseConfigured()) {
      const parsed = safeReadJsonFromStorage<SuratMasuk[] | null>('simas_surat_masuk', null);
      return Array.isArray(parsed)
        ? parsed.filter((s: any) => s && !DUMMY_IDS.has(s.id)).sort(compareSuratMasukDesc)
        : [];
    }
    const items = safeReadJsonFromStorage<SuratMasuk[]>('simas_surat_masuk', initialSuratMasuk);
    return Array.isArray(items) ? [...items].sort(compareSuratMasukDesc) : [];
  });

  const [suratKeluarList, setSuratKeluarList] = useState<SuratKeluar[]>(() => {
    if (isFirebaseConfigured()) {
      const parsed = safeReadJsonFromStorage<SuratKeluar[] | null>('simas_surat_keluar', null);
      return Array.isArray(parsed)
        ? parsed.filter((s: any) => s && !DUMMY_IDS.has(s.id)).sort(compareSuratKeluarDesc)
        : [];
    }
    let items = safeReadJsonFromStorage<SuratKeluar[]>('simas_surat_keluar', initialSuratKeluar);
    if (Array.isArray(items)) {
      items = items.map((s: SuratKeluar) => {
        if (s.id === 'sk-5' && s.tglSurat === '2026-09-01') {
          return { ...s, tglSurat: '2026-09-11' };
        }
        if (s.id === 'sk-4' && (!s.dataKhusus?.tujuanList || s.dataKhusus.tujuanList.length <= 1)) {
          return {
            ...s,
            tujuan: '1. Dewan Guru SDN 1 Pekutatan\n2. Komite Sekolah SDN 1 Pekutatan\n3. Pengawas Sekolah Pembina',
            dataKhusus: {
              ...s.dataKhusus,
              tujuanList: [
                'Dewan Guru SDN 1 Pekutatan',
                'Komite Sekolah SDN 1 Pekutatan',
                'Pengawas Sekolah Pembina',
              ],
            },
          };
        }
        return s;
      });
      return items.sort(compareSuratKeluarDesc);
    }
    return [];
  });

  const [arsipList, setArsipList] = useState<ArsipSurat[]>(() => {
    if (isFirebaseConfigured()) {
      const parsed = safeReadJsonFromStorage<ArsipSurat[] | null>('simas_arsip', null);
      return Array.isArray(parsed)
        ? parsed.filter((s: any) => s && !DUMMY_IDS.has(s.id)).sort(compareSuratKeluarDesc)
        : [];
    }
    const items = safeReadJsonFromStorage<ArsipSurat[]>('simas_arsip', initialArsipSurat);
    return Array.isArray(items) ? [...items].sort(compareSuratKeluarDesc) : [];
  });

  const [guruList, setGuruList] = useState<Guru[]>(() => {
    const parsed = safeReadJsonFromStorage<Guru[] | null>('simas_guru', null);
    if (Array.isArray(parsed) && parsed.length > 0) {
      const normalized = parsed.map(normalizePTK);
      const hasTU = normalized.some((g) => g.jenisPtk === 'tu');
      if (!hasTU) {
        const tuDefaults = initialGuru.filter((g) => g.jenisPtk === 'tu');
        return [...normalized, ...tuDefaults];
      }
      return normalized;
    }
    return initialGuru.map(normalizePTK);
  });

  const [siswaList, setSiswaList] = useState<Siswa[]>(() => {
    if (isFirebaseConfigured()) {
      const parsed = safeReadJsonFromStorage<Siswa[] | null>('simas_siswa', null);
      return Array.isArray(parsed) ? sortSiswa(parsed) : [];
    }
    const items = safeReadJsonFromStorage<Siswa[]>('simas_siswa', initialSiswa);
    return Array.isArray(items) ? sortSiswa(items) : [];
  });

  const [ekstraList, setEkstraList] = useState<Ekstrakurikuler[]>(() => {
    const parsed = safeReadJsonFromStorage<Ekstrakurikuler[] | null>('simas_ekstra', null);
    return Array.isArray(parsed) ? parsed : [];
  });

  const [presensiSiswaList, setPresensiSiswaList] = useState<PresensiSiswaDoc[]>(() => {
    const parsed = safeReadJsonFromStorage<PresensiSiswaDoc[] | null>('simas_presensi_siswa', null);
    return Array.isArray(parsed) ? parsed : [];
  });

  const [presensiEkstraList, setPresensiEkstraList] = useState<PresensiEkstraDoc[]>(() => {
    const parsed = safeReadJsonFromStorage<PresensiEkstraDoc[] | null>('simas_presensi_ekstra', null);
    return Array.isArray(parsed) ? parsed : [];
  });

  const [lokerPtkList, setLokerPtkList] = useState<LokerPtkItem[]>(() => {
    const parsed = safeReadJsonFromStorage<LokerPtkItem[] | null>('simas_loker_ptk', null);
    return Array.isArray(parsed) ? parsed : [];
  });

  const [lokerPtkAccessList, setLokerPtkAccessList] = useState<LokerPtkAccess[]>(() => {
    const parsed = safeReadJsonFromStorage<LokerPtkAccess[] | null>('simas_loker_ptk_access', null);
    return Array.isArray(parsed) ? parsed : [];
  });

  // Modals & Navigation Helpers
  const [isAutoNumberModalOpen, setIsAutoNumberModalOpen] = useState(false);
  const [autoNumberEditContext, setAutoNumberEditContext] = useState<AutoNumberEditContext | null>(null);
  const [previewSuratKeluar, setPreviewSuratKeluar] = useState<SuratKeluar | null>(null);
  const [editingSuratMasuk, setEditingSuratMasuk] = useState<SuratMasuk | null>(null);
  const [selectedAutoNumber, setSelectedAutoNumber] = useState<{
    noSurat: string;
    klasifikasi: KlasifikasiMendagriItem;
    targetJenisSurat?: JenisSuratKeluar;
    mode?: 'template' | 'manual';
    tglSurat?: string;
  } | null>(null);

  // Real-time Cloud Sync Toast Notifications
  const [toastNotification, setToastNotification] = useState<{
    id: number;
    type: 'success' | 'info' | 'error';
    message: string;
  } | null>(null);

  const showToast = (message: string, type: 'success' | 'info' | 'error' = 'success') => {
    const id = Date.now();
    setToastNotification({ id, type, message });
    setTimeout(() => {
      setToastNotification((prev) => (prev?.id === id ? null : prev));
    }, 4500);
  };

  // Firebase Real-time State & Synchronization
  const [firebaseActive, setFirebaseActive] = useState<boolean>(() => isFirebaseConfigured());

  useEffect(() => {
    if (!isFirebaseConfigured()) {
      setFirebaseActive(false);
      return;
    }
    setFirebaseActive(true);

    // Validate connection to Firestore on boot
    validateFirestoreConnectionOnBoot().catch(() => {});

    // Purge any lingering dummy template documents from Firestore
    purgeDummyDocsFromFirestore().catch(() => {});

    // Real-time Firestore subscriptions: strictly display what is in Firestore (including empty [])
    const unsubSM = subscribeToCollection<SuratMasuk>('suratMasuk', (items) => {
      setSuratMasukList([...items].sort(compareSuratMasukDesc));
    });
    const unsubSK = subscribeToCollection<SuratKeluar>('suratKeluar', (items) => {
      setSuratKeluarList([...items].sort(compareSuratKeluarDesc));
    });
    const unsubArsip = subscribeToCollection<ArsipSurat>('arsipSurat', (items) => {
      setArsipList([...items].sort(compareSuratKeluarDesc));
    });
    const unsubGuru = subscribeToCollection<Guru>('guru', (items) => {
      setGuruList(items.map(normalizePTK));
    });
    const unsubSiswa = subscribeToCollection<Siswa>('siswa', (items) => {
      setSiswaList(sortSiswa(items));
    });
    const unsubEkstra = subscribeToCollection<Ekstrakurikuler>('ekstrakurikuler', (items) => {
      setEkstraList([...items].sort((a, b) => a.nama.localeCompare(b.nama)));
    });
    const unsubPresensiSiswa = subscribeToCollection<PresensiSiswaDoc>('presensiSiswa', (items) => {
      setPresensiSiswaList([...items].sort((a, b) => b.tanggal.localeCompare(a.tanggal)));
    });
    const unsubPresensiEkstra = subscribeToCollection<PresensiEkstraDoc>('presensiEkstra', (items) => {
      setPresensiEkstraList([...items].sort((a, b) => b.tanggal.localeCompare(a.tanggal)));
    });
    const unsubLokerPtk = subscribeToCollection<LokerPtkItem>('lokerPtk', (items) => {
      setLokerPtkList([...items].sort((a, b) => (b.tanggal || '').localeCompare(a.tanggal || '')));
    });
    const unsubLokerPtkAccess = subscribeToCollection<LokerPtkAccess>('lokerPtkAccess', (items) => {
      setLokerPtkAccessList(items);
    });
    const unsubSettings = subscribeToSettings((data) => {
      if (data && data.namaSekolah) {
        const merged: PengaturanSekolah = { ...initialSekolah, ...data };
        if (merged.kepalaSekolah === 'I Wayan Sudiarta, S.Pd., M.Pd.') {
          merged.kepalaSekolah = 'Gede Ariasa, S.Pd';
          merged.nipKepalaSekolah = '198906232014031002';
          merged.email = 'sdnegeri1pekutatan@gmail.com';
          merged.instansiBaris3 = 'SATUAN PENDIDIKAN FORMAL';
          merged.alamat = 'Jalan Cempaka No. 2, Br. Dangin Pangkung, Desa Pekutatan (82262)';
        }
        setSekolah(merged);
      }
    });

    const unsubAdminAuth = subscribeToAdminAuth((data) => {
      if (data && data.username && data.password) {
        // Otomatis migrasikan kredensial lama bawaan (admin / admin1234) ke kredensial baru (Admin / Ariasa123)
        if (data.username.toLowerCase() === 'admin' && data.password === 'admin1234') {
          syncAdminAuthToFirestore({
            username: DEFAULT_ADMIN_USERNAME,
            password: DEFAULT_ADMIN_PASSWORD,
            updatedAt: new Date().toISOString(),
          }).catch(() => {});
          setCachedAdminCredentials({
            username: DEFAULT_ADMIN_USERNAME,
            password: DEFAULT_ADMIN_PASSWORD,
          });
          return;
        }

        setCachedAdminCredentials({
          username: data.username,
          password: data.password,
        });
      }
    });

    return () => {
      unsubSM();
      unsubSK();
      unsubArsip();
      unsubGuru();
      unsubSiswa();
      unsubEkstra();
      unsubPresensiSiswa();
      unsubPresensiEkstra();
      unsubLokerPtk();
      unsubLokerPtkAccess();
      unsubSettings();
      unsubAdminAuth();
    };
  }, [firebaseActive]);

  // Sync to LocalStorage (offline resilient backup, safe against QuotaExceededError / iframe restrictions)
  useEffect(() => {
    safeWriteJsonToStorage('simas_sekolah', sekolah);
  }, [sekolah]);

  useEffect(() => {
    safeWriteJsonToStorage('simas_surat_masuk', suratMasukList);
  }, [suratMasukList]);

  useEffect(() => {
    safeWriteJsonToStorage('simas_surat_keluar', suratKeluarList);
  }, [suratKeluarList]);

  useEffect(() => {
    safeWriteJsonToStorage('simas_arsip', arsipList);
  }, [arsipList]);

  useEffect(() => {
    safeWriteJsonToStorage('simas_guru', guruList);
  }, [guruList]);

  useEffect(() => {
    safeWriteJsonToStorage('simas_siswa', siswaList);
  }, [siswaList]);

  useEffect(() => {
    safeWriteJsonToStorage('simas_ekstra', ekstraList);
  }, [ekstraList]);

  useEffect(() => {
    safeWriteJsonToStorage('simas_presensi_siswa', presensiSiswaList);
  }, [presensiSiswaList]);

  useEffect(() => {
    safeWriteJsonToStorage('simas_presensi_ekstra', presensiEkstraList);
  }, [presensiEkstraList]);

  useEffect(() => {
    safeWriteJsonToStorage('simas_loker_ptk', lokerPtkList);
  }, [lokerPtkList]);

  useEffect(() => {
    safeWriteJsonToStorage('simas_loker_ptk_access', lokerPtkAccessList);
  }, [lokerPtkAccessList]);

  // Handlers for Surat Masuk with Firestore Sync & Large Attachment Support
  const handleAddSuratMasuk = async (newItem: Omit<SuratMasuk, 'id' | 'createdAt'>) => {
    const id = 'sm_' + Date.now();
    const created: SuratMasuk = { ...newItem, id, createdAt: new Date().toISOString() };
    setSuratMasukList((prev) => [created, ...prev].sort(compareSuratMasukDesc));
    if (!firebaseActive) {
      showToast('Data disimpan di penyimpanan lokal browser', 'info');
      return;
    }
    const { ok, persistedItem, errorMessage } = await saveAttachmentChunksAndSyncDoc('suratMasuk', created);
    if (ok) {
      setSuratMasukList((prev) =>
        prev.map((s) => (s.id === persistedItem.id ? persistedItem : s)).sort(compareSuratMasukDesc)
      );
      showToast(
        created.kategori === 'surat_edaran'
          ? 'Surat Edaran / Peraturan berhasil disimpan ke Cloud Firestore'
          : 'Surat Masuk berhasil disimpan ke Cloud Firestore',
        'success'
      );
    } else {
      showToast(errorMessage || 'Gagal menyimpan ke Cloud Firestore', 'error');
    }
  };

  const handleUpdateSuratMasuk = async (updated: SuratMasuk) => {
    setSuratMasukList((prev) => prev.map((s) => (s.id === updated.id ? updated : s)).sort(compareSuratMasukDesc));
    if (!firebaseActive) {
      showToast('Perubahan disimpan di penyimpanan lokal browser', 'info');
      return;
    }
    const { ok, persistedItem, errorMessage } = await saveAttachmentChunksAndSyncDoc('suratMasuk', updated);
    if (ok) {
      setSuratMasukList((prev) =>
        prev.map((s) => (s.id === persistedItem.id ? persistedItem : s)).sort(compareSuratMasukDesc)
      );
      showToast(
        updated.kategori === 'surat_edaran'
          ? 'Perubahan Surat Edaran / Peraturan disimpan ke Cloud Firestore'
          : 'Perubahan Surat Masuk disimpan ke Cloud Firestore',
        'success'
      );
    } else {
      showToast(errorMessage || 'Gagal menyimpan perubahan ke Cloud Firestore', 'error');
    }
  };

  const handleDeleteSuratMasuk = async (id: string) => {
    setSuratMasukList((prev) => prev.filter((s) => s.id !== id));
    await removeDocFromFirestore('suratMasuk', id);
    await deleteAttachmentChunksForDoc('suratMasuk', id);
    showToast('Data surat dihapus dari Cloud Firestore', 'info');
  };

  // Handlers for Surat Keluar with Firestore Sync & Large Attachment Support
  const handleAddSuratKeluar = async (newItem: Omit<SuratKeluar, 'id' | 'createdAt'>) => {
    const id = 'sk_' + Date.now();
    const created: SuratKeluar = { ...newItem, id, createdAt: new Date().toISOString() };
    setSuratKeluarList((prev) => [created, ...prev].sort(compareSuratKeluarDesc));
    if (!firebaseActive) {
      showToast('Surat Keluar disimpan di penyimpanan lokal browser', 'info');
      return;
    }
    const { ok, persistedItem, errorMessage } = await saveAttachmentChunksAndSyncDoc('suratKeluar', created);
    if (ok) {
      setSuratKeluarList((prev) =>
        prev.map((s) => (s.id === persistedItem.id ? persistedItem : s)).sort(compareSuratKeluarDesc)
      );
      showToast('Surat Keluar berhasil disimpan ke Cloud Firestore', 'success');
    } else {
      showToast(errorMessage || 'Gagal menyimpan Surat Keluar ke Cloud Firestore', 'error');
    }
  };

  const handleUpdateSuratKeluar = async (updated: SuratKeluar) => {
    setSuratKeluarList((prev) => prev.map((s) => (s.id === updated.id ? updated : s)).sort(compareSuratKeluarDesc));
    setPreviewSuratKeluar((prev) => (prev && prev.id === updated.id ? updated : prev));
    if (!firebaseActive) {
      showToast('Perubahan Surat Keluar disimpan di penyimpanan lokal browser', 'info');
      return;
    }
    const { ok, persistedItem, errorMessage } = await saveAttachmentChunksAndSyncDoc('suratKeluar', updated);
    if (ok) {
      setSuratKeluarList((prev) =>
        prev.map((s) => (s.id === persistedItem.id ? persistedItem : s)).sort(compareSuratKeluarDesc)
      );
      setPreviewSuratKeluar((prev) => (prev && prev.id === persistedItem.id ? persistedItem : prev));
      showToast('Perubahan Surat Keluar disimpan ke Cloud Firestore', 'success');
    } else {
      showToast(errorMessage || 'Gagal menyimpan perubahan Surat Keluar ke Cloud Firestore', 'error');
    }
  };

  const handleDeleteSuratKeluar = async (id: string) => {
    setSuratKeluarList((prev) => prev.filter((s) => s.id !== id));
    await removeDocFromFirestore('suratKeluar', id);
    await deleteAttachmentChunksForDoc('suratKeluar', id);
    showToast('Surat Keluar dihapus dari Cloud Firestore', 'info');
  };

  // Handlers for Arsip with Firestore Sync & Large Attachment Support
  const handleAddArsip = async (newItem: Omit<ArsipSurat, 'id'>) => {
    const id = 'ar_' + Date.now();
    const created: ArsipSurat = { ...newItem, id };
    setArsipList((prev) => [created, ...prev].sort(compareSuratKeluarDesc));
    if (!firebaseActive) {
      showToast('Buku Arsip disimpan di penyimpanan lokal browser', 'info');
      return;
    }
    const { ok, persistedItem, errorMessage } = await saveAttachmentChunksAndSyncDoc('arsipSurat', created);
    if (ok) {
      setArsipList((prev) =>
        prev.map((a) => (a.id === persistedItem.id ? persistedItem : a)).sort(compareSuratKeluarDesc)
      );
      showToast('Buku Arsip berhasil disimpan ke Cloud Firestore', 'success');
    } else {
      showToast(errorMessage || 'Gagal menyimpan Arsip ke Cloud Firestore', 'error');
    }
  };

  const handleDeleteArsip = async (id: string) => {
    setArsipList((prev) => prev.filter((a) => a.id !== id));
    await removeDocFromFirestore('arsipSurat', id);
    await deleteAttachmentChunksForDoc('arsipSurat', id);
    showToast('Dokumen arsip dihapus dari Cloud Firestore', 'info');
  };

  const handleUpdateArsip = async (updated: ArsipSurat) => {
    setArsipList((prev) => prev.map((a) => (a.id === updated.id ? updated : a)).sort(compareSuratKeluarDesc));
    if (!firebaseActive) {
      showToast('Perubahan arsip disimpan di penyimpanan lokal browser', 'info');
      return;
    }
    const { ok, persistedItem, errorMessage } = await saveAttachmentChunksAndSyncDoc('arsipSurat', updated);
    if (ok) {
      setArsipList((prev) =>
        prev.map((a) => (a.id === persistedItem.id ? persistedItem : a)).sort(compareSuratKeluarDesc)
      );
      showToast('Perubahan arsip disimpan ke Cloud Firestore', 'success');
    } else {
      showToast(errorMessage || 'Gagal menyimpan perubahan arsip ke Cloud Firestore', 'error');
    }
  };

  // Dedicated data cleaning and sync actions
  const handleClearSuratMasukFirestore = async () => {
    await clearFirestoreCollection('suratMasuk');
    setSuratMasukList([]);
    safeWriteJsonToStorage('simas_surat_masuk', []);
    showToast('Semua data Surat Masuk di Firestore telah dibersihkan', 'info');
  };

  const handleClearSuratKeluarFirestore = async () => {
    await clearFirestoreCollection('suratKeluar');
    setSuratKeluarList([]);
    safeWriteJsonToStorage('simas_surat_keluar', []);
    showToast('Semua data Surat Keluar di Firestore telah dibersihkan', 'info');
  };

  const handlePurgeDummyData = async () => {
    await purgeDummyDocsFromFirestore();
    setSuratMasukList((prev) => prev.filter((s) => !DUMMY_IDS.has(s.id)));
    setSuratKeluarList((prev) => prev.filter((s) => !DUMMY_IDS.has(s.id)));
    setArsipList((prev) => prev.filter((a) => !DUMMY_IDS.has(a.id)));
    showToast('Data dummy contoh telah dibersihkan', 'info');
  };

  const handleResetLocalCache = () => {
    safeRemoveFromStorage('simas_surat_masuk');
    safeRemoveFromStorage('simas_surat_keluar');
    safeRemoveFromStorage('simas_arsip');
    setSuratMasukList([]);
    setSuratKeluarList([]);
    setArsipList([]);
    showToast('Cache browser telah direset', 'info');
  };

  // Handlers for Guru with Firestore Sync
  const handleAddGuru = async (item: Omit<Guru, 'id'>) => {
    const id = 'g_' + Date.now();
    const created = { ...item, id };
    setGuruList((prev) => [...prev, created]);
    const ok = await syncDocToFirestore('guru', created);
    if (ok) {
      showToast(`Data PTK ${created.nama} berhasil tersimpan ke Cloud Firestore!`, 'success');
    } else {
      showToast(`Data PTK ${created.nama} disimpan di penyimpanan lokal browser`, 'info');
    }
  };

  const handleUpdateGuru = async (item: Guru) => {
    setGuruList((prev) => prev.map((g) => (g.id === item.id ? item : g)));
    const ok = await syncDocToFirestore('guru', item);
    if (ok) {
      showToast(`Data PTK ${item.nama} berhasil diperbarui di Cloud Firestore!`, 'success');
    }

    // Jika PTK yang diperbarui adalah Kepala Sekolah, sinkronkan langsung ke Pengaturan Sekolah
    if (item.jenisPtk === 'kepala_sekolah' || /kepala\s+sekolah/i.test(item.jabatan || '')) {
      const updatedSekolah: PengaturanSekolah = {
        ...sekolah,
        kepalaSekolah: item.nama,
        nipKepalaSekolah: item.nip,
        pangkatKepalaSekolah: item.pangkatGol || sekolah.pangkatKepalaSekolah,
      };
      setSekolah(updatedSekolah);
      syncSettingsToFirestore(updatedSekolah);
    }
  };

  const handleDeleteGuru = async (id: string) => {
    setGuruList((prev) => prev.filter((g) => g.id !== id));
    await removeDocFromFirestore('guru', id);
    showToast('Data PTK dihapus dari Cloud Firestore', 'info');
  };

  const handleImportGuru = async (imported: Omit<Guru, 'id'>[]) => {
    const withIds: Guru[] = imported.map((g, idx) => ({ ...g, id: 'g_imp_' + Date.now() + '_' + idx }));
    setGuruList((prev) => [...prev, ...withIds]);
    showToast(`Menyimpan ${withIds.length} data PTK ke Cloud Firestore...`, 'info');
    let successCount = 0;
    for (const g of withIds) {
      const ok = await syncDocToFirestore('guru', g);
      if (ok) successCount++;
    }
    showToast(`Berhasil menyimpan ${successCount} dari ${withIds.length} PTK ke Cloud Firestore`, 'success');
  };

  // Handlers for Siswa with Firestore Sync
  const handleAddSiswa = async (item: Omit<Siswa, 'id'>) => {
    const id = 's_' + Date.now();
    const created = { ...item, id };
    setSiswaList((prev) => sortSiswa([...prev, created]));
    const ok = await syncDocToFirestore('siswa', created);
    if (ok) {
      showToast(`Data Siswa ${created.nama} berhasil tersimpan ke Cloud Firestore!`, 'success');
    } else {
      showToast(`Data Siswa ${created.nama} disimpan di penyimpanan lokal browser`, 'info');
    }
  };

  const handleUpdateSiswa = async (item: Siswa) => {
    setSiswaList((prev) => sortSiswa(prev.map((s) => (s.id === item.id ? item : s))));
    const ok = await syncDocToFirestore('siswa', item);
    if (ok) {
      showToast(`Data Siswa ${item.nama} berhasil diperbarui di Cloud Firestore!`, 'success');
    }
  };

  const handleDeleteSiswa = async (id: string) => {
    setSiswaList((prev) => prev.filter((s) => s.id !== id));
    await removeDocFromFirestore('siswa', id);
    showToast('Data Siswa dihapus dari Cloud Firestore', 'info');
  };

  const handleImportSiswa = async (
    imported: Omit<Siswa, 'id'>[],
    mode: 'merge' | 'replace' | 'append' = 'merge'
  ) => {
    if (mode === 'replace') {
      const withIds: Siswa[] = sortSiswa(imported.map((s, idx) => ({ ...s, id: 'siswa-' + (idx + 1) })));
      setSiswaList(withIds);
      showToast(`Mengganti data dengan ${withIds.length} siswa baru...`, 'info');

      await clearFirestoreCollection('siswa');
      let successCount = 0;
      for (const s of withIds) {
        const ok = await syncDocToFirestore('siswa', s);
        if (ok) successCount++;
      }
      showToast(`Berhasil memperbarui data dengan ${successCount} siswa`, 'success');
      return;
    }

    if (mode === 'merge') {
      const updatedList = [...siswaList];
      const itemsToSync: Siswa[] = [];

      imported.forEach((newItem, idx) => {
        const matchIdx = updatedList.findIndex(
          (existing) =>
            (newItem.nis && existing.nis === newItem.nis) ||
            (newItem.nisn && newItem.nisn !== '-' && existing.nisn === newItem.nisn)
        );

        if (matchIdx >= 0) {
          const merged: Siswa = {
            ...updatedList[matchIdx],
            ...newItem,
          };
          updatedList[matchIdx] = merged;
          itemsToSync.push(merged);
        } else {
          const created: Siswa = {
            ...newItem,
            id: 's_imp_' + Date.now() + '_' + idx,
          };
          updatedList.push(created);
          itemsToSync.push(created);
        }
      });

      setSiswaList(sortSiswa(updatedList));
      showToast(`Menyinkronkan ${itemsToSync.length} data siswa...`, 'info');
      let successCount = 0;
      for (const s of itemsToSync) {
        const ok = await syncDocToFirestore('siswa', s);
        if (ok) successCount++;
      }
      showToast(`Berhasil memperbarui / menambah ${successCount} data siswa`, 'success');
      return;
    }

    // append mode
    const withIds: Siswa[] = imported.map((s, idx) => ({ ...s, id: 's_imp_' + Date.now() + '_' + idx }));
    setSiswaList((prev) => sortSiswa([...prev, ...withIds]));
    showToast(`Menyimpan ${withIds.length} siswa ke basis data...`, 'info');
    let successCount = 0;
    for (const s of withIds) {
      const ok = await syncDocToFirestore('siswa', s);
      if (ok) successCount++;
    }
    showToast(`Berhasil menyimpan ${successCount} dari ${withIds.length} siswa`, 'success');
  };

  const handleClearAllSiswa = async () => {
    setSiswaList([]);
    await clearFirestoreCollection('siswa');
    showToast('Seluruh data siswa berhasil dikosongkan', 'info');
  };

  const handleResetSiswaDefault = async () => {
    setSiswaList(sortSiswa(initialSiswa));
    await clearFirestoreCollection('siswa');
    for (const s of initialSiswa) {
      await syncDocToFirestore('siswa', s);
    }
    showToast('Data siswa berhasil dikembalikan ke data awal SDN 1 Pekutatan', 'success');
  };

  // Handlers for Ekstrakurikuler & Presensi with Firestore Sync
  const handleAddEkstra = async (
    item: Omit<Ekstrakurikuler, 'id' | 'createdAt' | 'updatedAt'>
  ) => {
    const now = new Date().toISOString();
    const id = 'ekstra_' + Date.now();
    const created: Ekstrakurikuler = {
      id,
      nama: item.nama,
      pembina: item.pembina,
      hari: item.hari,
      waktu: item.waktu || '',
      tempat: item.tempat || '',
      keterangan: item.keterangan || '',
      pesertaIds: Array.isArray(item.pesertaIds) ? item.pesertaIds : [],
      createdAt: now,
      updatedAt: now,
    };
    setEkstraList((prev) => [...prev, created].sort((a, b) => a.nama.localeCompare(b.nama)));
    const ok = await syncDocToFirestore('ekstrakurikuler', created);
    showToast(
      ok
        ? `Ekstrakurikuler "${created.nama}" berhasil disimpan ke Cloud Firestore`
        : `Ekstrakurikuler "${created.nama}" disimpan di penyimpanan lokal`,
      ok ? 'success' : 'info'
    );
  };

  const handleUpdateEkstra = async (item: Ekstrakurikuler) => {
    const updated: Ekstrakurikuler = {
      id: item.id,
      nama: item.nama,
      pembina: item.pembina,
      hari: item.hari,
      waktu: item.waktu || '',
      tempat: item.tempat || '',
      keterangan: item.keterangan || '',
      pesertaIds: Array.isArray(item.pesertaIds) ? item.pesertaIds : [],
      createdAt: item.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    setEkstraList((prev) =>
      prev.map((e) => (e.id === updated.id ? updated : e)).sort((a, b) => a.nama.localeCompare(b.nama))
    );
    const ok = await syncDocToFirestore('ekstrakurikuler', updated);
    if (ok) {
      showToast(`Ekstrakurikuler "${updated.nama}" berhasil diperbarui`, 'success');
    }
  };

  const handleDeleteEkstra = async (id: string) => {
    setEkstraList((prev) => prev.filter((e) => e.id !== id));
    await removeDocFromFirestore('ekstrakurikuler', id);
    showToast('Ekstrakurikuler berhasil dihapus', 'info');
  };

  const handleSavePresensiSiswa = async (
    docInput: Omit<PresensiSiswaDoc, 'id' | 'updatedAt'> & { id?: string }
  ) => {
    const safeKelas = (docInput.kelas || 'Semua').replace(/[^a-zA-Z0-9_-]/g, '_');
    const safeTanggal = (docInput.tanggal || '').replace(/[^a-zA-Z0-9_-]/g, '_');
    const id = docInput.id && /^[a-zA-Z0-9_-]+$/.test(docInput.id)
      ? docInput.id
      : `ps_${safeKelas}_${safeTanggal}`;
    const savedDoc: PresensiSiswaDoc = {
      id,
      tanggal: docInput.tanggal,
      kelas: docInput.kelas,
      records: docInput.records || {},
      catatan: docInput.catatan || '',
      updatedAt: new Date().toISOString(),
    };
    setPresensiSiswaList((prev) => {
      const exists = prev.some((p) => p.id === savedDoc.id);
      const next = exists
        ? prev.map((p) => (p.id === savedDoc.id ? savedDoc : p))
        : [savedDoc, ...prev];
      return next.sort((a, b) => b.tanggal.localeCompare(a.tanggal));
    });
    const ok = await syncDocToFirestore('presensiSiswa', savedDoc);
    showToast(
      ok
        ? `Presensi Kelas ${savedDoc.kelas} tanggal ${savedDoc.tanggal} tersimpan ke Cloud Firestore`
        : `Presensi Kelas ${savedDoc.kelas} disimpan di penyimpanan lokal`,
      ok ? 'success' : 'info'
    );
  };

  const handleSavePresensiEkstra = async (
    docInput: Omit<PresensiEkstraDoc, 'id' | 'updatedAt'> & { id?: string }
  ) => {
    const safeEkstraId = (docInput.ekstraId || 'ekstra').replace(/[^a-zA-Z0-9_-]/g, '_');
    const safeTanggal = (docInput.tanggal || '').replace(/[^a-zA-Z0-9_-]/g, '_');
    const id = docInput.id && /^[a-zA-Z0-9_-]+$/.test(docInput.id)
      ? docInput.id
      : `pe_${safeEkstraId}_${safeTanggal}`;
    const savedDoc: PresensiEkstraDoc = {
      id,
      ekstraId: docInput.ekstraId,
      tanggal: docInput.tanggal,
      materi: docInput.materi || '',
      records: docInput.records || {},
      updatedAt: new Date().toISOString(),
    };
    setPresensiEkstraList((prev) => {
      const exists = prev.some((p) => p.id === savedDoc.id);
      const next = exists
        ? prev.map((p) => (p.id === savedDoc.id ? savedDoc : p))
        : [savedDoc, ...prev];
      return next.sort((a, b) => b.tanggal.localeCompare(a.tanggal));
    });
    const ok = await syncDocToFirestore('presensiEkstra', savedDoc);
    showToast(
      ok
        ? `Presensi Ekstrakurikuler tanggal ${savedDoc.tanggal} tersimpan ke Cloud Firestore`
        : `Presensi Ekstrakurikuler disimpan di penyimpanan lokal`,
      ok ? 'success' : 'info'
    );
  };

  const handleDeletePresensiEkstra = async (id: string) => {
    setPresensiEkstraList((prev) => prev.filter((p) => p.id !== id));
    await removeDocFromFirestore('presensiEkstra', id);
    showToast('Catatan presensi ekstra dihapus', 'info');
  };

  // Handlers for Loker Room PTK with Firestore Sync
  const handleAddLokerPtk = async (
    item: Omit<LokerPtkItem, 'id' | 'createdAt' | 'updatedAt'>
  ) => {
    const now = new Date().toISOString();
    const id = 'loker_' + Date.now();
    const created: LokerPtkItem = {
      ...item,
      id,
      createdAt: now,
      updatedAt: now,
    };
    setLokerPtkList((prev) => [created, ...prev]);
    const ok = await syncDocToFirestore('lokerPtk', created);
    showToast(
      ok
        ? `"${created.judul}" tersimpan ke Loker PTK (Cloud Firestore)`
        : `"${created.judul}" disimpan di penyimpanan lokal browser`,
      ok ? 'success' : 'info'
    );
  };

  const handleUpdateLokerPtk = async (item: LokerPtkItem) => {
    const updated: LokerPtkItem = {
      ...item,
      updatedAt: new Date().toISOString(),
    };
    setLokerPtkList((prev) => prev.map((x) => (x.id === updated.id ? updated : x)));
    const ok = await syncDocToFirestore('lokerPtk', updated);
    if (ok) {
      showToast(`"${updated.judul}" berhasil diperbarui di Loker PTK`, 'success');
    }
  };

  const handleDeleteLokerPtk = async (id: string) => {
    setLokerPtkList((prev) => prev.filter((x) => x.id !== id));
    await removeDocFromFirestore('lokerPtk', id);
    showToast('Item dihapus dari Loker Room PTK', 'info');
  };

  const handleSaveLokerPtkAccess = async (access: LokerPtkAccess) => {
    setLokerPtkAccessList((prev) => {
      const exists = prev.some((a) => a.ptkId === access.ptkId || a.id === access.id);
      return exists
        ? prev.map((a) => (a.ptkId === access.ptkId || a.id === access.id ? access : a))
        : [...prev, access];
    });
    const ok = await syncDocToFirestore('lokerPtkAccess', access);
    showToast(
      ok
        ? `Pengaturan akses Loker ${access.ptkNama} disimpan ke Cloud Firestore`
        : `Pengaturan akses Loker ${access.ptkNama} disimpan di penyimpanan lokal`,
      ok ? 'success' : 'info'
    );
  };

  const handleDeleteLokerLocker = async (ptkId: string) => {
    const itemsToDelete = lokerPtkList.filter((x) => x.ptkId === ptkId);
    const accessesToDelete = lokerPtkAccessList.filter((a) => a.ptkId === ptkId);
    const sanitizedAccessId = ptkId.replace(/[^a-zA-Z0-9_-]/g, '_');

    setLokerPtkList((prev) => prev.filter((x) => x.ptkId !== ptkId));
    setLokerPtkAccessList((prev) => prev.filter((a) => a.ptkId !== ptkId));

    const deleteTasks: Promise<boolean>[] = [];
    itemsToDelete.forEach((item) => {
      deleteTasks.push(removeDocFromFirestore('lokerPtk', item.id));
    });
    const deletedAccessIds = new Set<string>();
    accessesToDelete.forEach((acc) => {
      if (acc.id && !deletedAccessIds.has(acc.id)) {
        deletedAccessIds.add(acc.id);
        deleteTasks.push(removeDocFromFirestore('lokerPtkAccess', acc.id));
      }
    });
    if (sanitizedAccessId && !deletedAccessIds.has(sanitizedAccessId)) {
      deleteTasks.push(removeDocFromFirestore('lokerPtkAccess', sanitizedAccessId));
    }

    await Promise.all(deleteTasks);
    showToast('Loker PTK beserta seluruh isinya berhasil dihapus', 'info');
  };

  // Handler for Pengaturan Sekolah with Firestore Sync
  const handleSaveSekolah = async (updated: PengaturanSekolah) => {
    setSekolah(updated);
    const ok = await syncSettingsToFirestore(updated);
    if (ok) {
      showToast('Identitas dan Pengaturan Sekolah berhasil disimpan ke Cloud Firestore!', 'success');
    } else {
      showToast('Pengaturan disimpan di penyimpanan lokal browser', 'info');
    }

    // Sinkronkan data kepala sekolah ke PTK Kepala Sekolah
    const kepsekIndex = guruList.findIndex(
      (g) => g.jenisPtk === 'kepala_sekolah' || /kepala\s+sekolah/i.test(g.jabatan || '')
    );
    if (kepsekIndex >= 0) {
      const kepsekGuru = guruList[kepsekIndex];
      const updatedGuru: Guru = {
        ...kepsekGuru,
        nama: updated.kepalaSekolah || kepsekGuru.nama,
        nip: updated.nipKepalaSekolah || kepsekGuru.nip,
        pangkatGol: updated.pangkatKepalaSekolah || kepsekGuru.pangkatGol,
      };
      setGuruList((prev) => prev.map((g, idx) => (idx === kepsekIndex ? updatedGuru : g)));
      syncDocToFirestore('guru', updatedGuru);
    }
  };

  // Handler to bulk sync all local state to Cloud Firestore
  const handleSyncAllDataToCloud = async () => {
    showToast('Sedang menyinkronkan seluruh data lokal ke Cloud Firestore...', 'info');
    const res = await syncAllLocalDataToFirestore({
      suratMasuk: suratMasukList,
      suratKeluar: suratKeluarList,
      arsip: arsipList,
      guru: guruList,
      siswa: siswaList,
      sekolah,
      ekstrakurikuler: ekstraList,
      presensiSiswa: presensiSiswaList,
      presensiEkstra: presensiEkstraList,
      lokerPtk: lokerPtkList,
      lokerPtkAccess: lokerPtkAccessList,
    });
    if (res.errors === 0) {
      showToast(res.message, 'success');
    } else {
      showToast(res.message, res.totalSynced > 0 ? 'info' : 'error');
    }
    return res;
  };

  // Navigation from Beranda / Edit Surat Keluar (Ubah Kode)
  const handleOpenAutoNumber = (context?: AutoNumberEditContext) => {
    setAutoNumberEditContext(
      context && context.mode === 'ubah_kode' ? context : null
    );
    setIsAutoNumberModalOpen(true);
  };

  const handleSelectNumberForSurat = (
    noSurat: string,
    klasifikasi: KlasifikasiMendagriItem,
    targetJenisSurat?: JenisSuratKeluar,
    options?: {
      mode?: 'template' | 'manual';
      tglSurat?: string;
    }
  ) => {
    setSelectedAutoNumber({
      noSurat,
      klasifikasi,
      targetJenisSurat,
      mode: options?.mode,
      tglSurat: options?.tglSurat,
    });
    setActiveTab('surat_keluar');
  };

  const handleNavigateToDisposisi = (sm: SuratMasuk) => {
    setEditingSuratMasuk(sm);
    setActiveTab('surat_masuk');
  };

  // Handlers untuk Autentikasi Admin & Mode Guru
  const handleAdminLoginSuccess = () => {
    setUserRole('admin');
    setIsAdminLoginModalOpen(false);
    setActiveTab('beranda');
    showToast('Berhasil masuk sebagai Administrator (Kepala Sekolah & TU)', 'success');
  };

  const handleLogoutAdmin = () => {
    logoutAdmin();
    setUserRole('guru');
    if (activeTab === 'pengaturan') {
      setActiveTab('beranda');
    }
    showToast('Kembali ke Mode Guru (Tanpa Login). Menu Pengaturan dikunci.', 'info');
  };

  const handleNavigateTab = (tabId: MenuTab) => {
    if (tabId === 'pengaturan' && userRole !== 'admin') {
      setLoginNoticeMessage(
        'Menu Pengaturan hanya dapat diakses oleh Administrator (Kepala Sekolah & TU). Mode Guru tidak mengakses pengaturan.'
      );
      setIsAdminLoginModalOpen(true);
      return;
    }
    setActiveTab(tabId);
  };

  // Navigation item definitions
  const navItems = [
    { id: 'beranda' as const, label: 'Beranda', icon: Home, isLocked: false, count: null },
    { id: 'surat_masuk' as const, label: 'Surat Masuk', icon: Inbox, isLocked: false, count: suratMasukList.length },
    { id: 'surat_keluar' as const, label: 'Surat Keluar', icon: Send, isLocked: false, count: suratKeluarList.filter((s) => s.jenisSurat !== 'surat_ijin_guru').length },
    { id: 'data_ptk' as const, label: 'Data PTK', icon: Users, isLocked: false, count: guruList.length },
    { id: 'data_murid' as const, label: 'Data Murid', icon: GraduationCap, isLocked: false, count: siswaList.length },
    { id: 'filter' as const, label: 'Filter & Laporan', icon: Filter, isLocked: false, count: null },
    { id: 'pengaturan' as const, label: 'Pengaturan', icon: Settings, isLocked: userRole !== 'admin', count: null },
  ];

  const pageTitles: Record<MenuTab, string> = {
    beranda: 'Beranda',
    surat_masuk: 'Surat Masuk',
    surat_keluar: 'Surat Keluar',
    data_ptk: 'Data PTK',
    data_murid: 'Data Murid',
    filter: 'Filter & Laporan',
    pengaturan: 'Pengaturan',
  };

  return (
    <div className="min-h-screen bg-slate-100/70 text-slate-800 flex font-sans antialiased">
      {/* Mobile Overlay Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 bg-slate-950/60 z-40 md:hidden backdrop-blur-xs transition-opacity"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Sidebar: Navigasi Menu di Samping (Latar Putih Bersih) */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 lg:w-72 bg-white text-slate-800 flex flex-col border-r border-slate-200/90 shadow-2xl md:shadow-none transition-transform duration-300 ease-in-out md:translate-x-0 md:sticky md:top-0 md:h-screen shrink-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Brand Header */}
        <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center text-white shadow-sm shrink-0">
              <School className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <span className="font-extrabold text-base tracking-tight text-slate-900 block truncate">
                E-SURAT SDENTAN
              </span>
              <span className="text-[11px] text-slate-500 font-medium block truncate">
                SDN 1 Pekutatan
              </span>
            </div>
          </div>
          {/* Close button for mobile */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="md:hidden p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
            aria-label="Tutup Menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Quick Action Button: Minta No. Surat Otomatis (Warna Kalem & Elegan) */}
        <div className="p-3.5 border-b border-slate-100 shrink-0">
          <button
            onClick={() => {
              setMobileMenuOpen(false);
              handleOpenAutoNumber();
            }}
            className="w-full px-3.5 py-2.5 bg-slate-100 hover:bg-slate-200/90 text-slate-700 hover:text-slate-900 border border-slate-300/80 font-semibold text-xs rounded-xl shadow-2xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
            title="Minta Nomor Surat Baru"
          >
            <Sparkles className="w-4 h-4 text-slate-500 shrink-0" />
            <span>Minta No. Surat Otomatis</span>
          </button>
        </div>

        {/* Sidebar Navigation Menu */}
        <div className="flex-1 overflow-y-auto px-3 py-3 space-y-4">
          <nav className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    setMobileMenuOpen(false);
                    handleNavigateTab(item.id);
                  }}
                  className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-between transition-all cursor-pointer ${
                    isActive
                      ? 'bg-blue-600 text-white shadow-xs font-bold'
                      : item.isLocked
                      ? 'text-slate-500 hover:text-slate-800 hover:bg-slate-50'
                      : 'text-slate-700 hover:text-slate-950 hover:bg-slate-100/80'
                  }`}
                  title={
                    item.isLocked
                      ? 'Menu Pengaturan dikunci untuk Mode Guru. Klik untuk login Admin.'
                      : undefined
                  }
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        isActive ? 'text-white' : item.isLocked ? 'text-amber-500' : 'text-slate-500'
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0 ml-2">
                    {item.isLocked ? (
                      <span className="flex items-center gap-1 text-[10px] font-medium bg-amber-50 text-amber-700 px-1.5 py-0.5 rounded border border-amber-200">
                        <Lock className="w-2.5 h-2.5" />
                        <span>Admin</span>
                      </span>
                    ) : item.count !== null && item.count !== undefined ? (
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                          isActive
                            ? 'bg-white/20 text-white'
                            : 'bg-slate-100 text-slate-600 border border-slate-200/80'
                        }`}
                      >
                        {item.count}
                      </span>
                    ) : null}
                  </div>
                </button>
              );
            })}
          </nav>

          {/* Database / Cloud Status Card in Sidebar */}
          <div className="pt-2">
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70 space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wide">
                  Basis Data
                </span>
                <span
                  className={`w-2 h-2 rounded-full ${
                    firebaseActive ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'
                  }`}
                />
              </div>
              <div className="flex items-center gap-2">
                <Database className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                <span className="text-xs font-semibold text-slate-700 truncate">
                  {firebaseActive ? 'Firestore Online' : 'Penyimpanan Lokal'}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* User Role Card & Login / Logout in Sidebar Footer */}
        <div className="p-3.5 border-t border-slate-100 bg-slate-50/50 shrink-0">
          <div className="p-2.5 rounded-xl bg-white border border-slate-200/80 shadow-2xs flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                  userRole === 'admin'
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : 'bg-blue-50 text-blue-700 border border-blue-200'
                }`}
              >
                {userRole === 'admin' ? (
                  <ShieldCheck className="w-4 h-4" />
                ) : (
                  <UserCheck className="w-4 h-4" />
                )}
              </div>
              <div className="min-w-0">
                <span className="text-xs font-bold text-slate-900 block truncate">
                  {userRole === 'admin' ? 'Administrator' : 'Mode Guru'}
                </span>
                <span className="text-[10px] text-slate-500 block truncate">
                  {userRole === 'admin' ? 'Kepsek & TU' : 'Akses Terbatas'}
                </span>
              </div>
            </div>

            {userRole === 'admin' ? (
              <button
                type="button"
                onClick={handleLogoutAdmin}
                className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                title="Keluar Admin (Kembali ke Mode Guru)"
              >
                <LogOut className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setLoginNoticeMessage('');
                  setIsAdminLoginModalOpen(true);
                }}
                className="px-2.5 py-1 text-[11px] font-semibold bg-blue-600 text-white hover:bg-blue-700 rounded-lg shadow-2xs transition-colors cursor-pointer"
                title="Login Administrator"
              >
                Masuk
              </button>
            )}
          </div>
        </div>
      </aside>

      {/* Main Layout Area: Header Top Bar + Page Views + Footer */}
      <div className="flex-1 flex flex-col min-w-0 min-h-screen">
        {/* Mobile Header (Hanya tampil di ponsel/tablet untuk membuka menu samping) */}
        <div className="md:hidden bg-white border-b border-slate-200 px-4 py-3 flex items-center justify-between sticky top-0 z-30">
          <button
            onClick={() => setMobileMenuOpen(true)}
            className="p-1.5 rounded-lg text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
            aria-label="Buka Menu Samping"
          >
            <Menu className="w-5 h-5" />
          </button>
          <span className="text-xs font-bold text-slate-800 tracking-wide uppercase">
            SDN 1 Pekutatan
          </span>
          <div className="w-8" />
        </div>

        {/* Main Content Area */}
        <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 lg:p-8">
        {activeTab === 'beranda' && (
          <BerandaView
            suratMasukList={suratMasukList}
            suratKeluarList={suratKeluarList}
            sekolah={sekolah}
            userRole={userRole}
            onOpenAutoNumber={() => handleOpenAutoNumber()}
            onNavigateTab={(tab) => handleNavigateTab(tab as MenuTab)}
            onPreviewSuratKeluar={(sk) => setPreviewSuratKeluar(sk)}
            onEditSuratMasuk={handleNavigateToDisposisi}
            onOpenAdminLogin={() => {
              setLoginNoticeMessage('');
              setIsAdminLoginModalOpen(true);
            }}
          />
        )}

        {activeTab === 'surat_masuk' && (
          <SuratMasukView
            suratMasukList={suratMasukList}
            sekolah={sekolah}
            onAddSuratMasuk={handleAddSuratMasuk}
            onUpdateSuratMasuk={handleUpdateSuratMasuk}
            onDeleteSuratMasuk={handleDeleteSuratMasuk}
            editingItem={editingSuratMasuk}
            onClearEditing={() => setEditingSuratMasuk(null)}
          />
        )}

        {activeTab === 'surat_keluar' && (
          <SuratKeluarView
            suratKeluarList={suratKeluarList}
            arsipList={arsipList}
            guruList={guruList}
            siswaList={siswaList}
            sekolah={sekolah}
            onUpdateSekolah={handleSaveSekolah}
            onAddSuratKeluar={handleAddSuratKeluar}
            onUpdateSuratKeluar={handleUpdateSuratKeluar}
            onDeleteSuratKeluar={handleDeleteSuratKeluar}
            onAddArsip={handleAddArsip}
            onUpdateArsip={handleUpdateArsip}
            onDeleteArsip={handleDeleteArsip}
            onOpenAutoNumberModal={handleOpenAutoNumber}
            onPreviewSurat={(sk) => setPreviewSuratKeluar(sk)}
            initialSelectedNumber={selectedAutoNumber}
            onClearSelectedNumber={() => setSelectedAutoNumber(null)}
          />
        )}

        {(activeTab === 'data_ptk' || activeTab === 'data_murid') && (
          <GuruSiswaView
            mode={activeTab === 'data_ptk' ? 'guru' : 'siswa'}
            userRole={userRole}
            guruList={guruList}
            siswaList={siswaList}
            sekolah={sekolah}
            onAddGuru={handleAddGuru}
            onUpdateGuru={handleUpdateGuru}
            onDeleteGuru={handleDeleteGuru}
            onImportGuru={handleImportGuru}
            onAddSiswa={handleAddSiswa}
            onUpdateSiswa={handleUpdateSiswa}
            onDeleteSiswa={handleDeleteSiswa}
            onImportSiswa={handleImportSiswa}
            onClearAllSiswa={handleClearAllSiswa}
            onResetSiswaDefault={handleResetSiswaDefault}
            ekstraList={ekstraList}
            presensiSiswaList={presensiSiswaList}
            presensiEkstraList={presensiEkstraList}
            onAddEkstra={handleAddEkstra}
            onUpdateEkstra={handleUpdateEkstra}
            onDeleteEkstra={handleDeleteEkstra}
            onSavePresensiSiswa={handleSavePresensiSiswa}
            onSavePresensiEkstra={handleSavePresensiEkstra}
            onDeletePresensiEkstra={handleDeletePresensiEkstra}
            lokerPtkList={lokerPtkList}
            lokerPtkAccessList={lokerPtkAccessList}
            onAddLokerPtk={handleAddLokerPtk}
            onUpdateLokerPtk={handleUpdateLokerPtk}
            onDeleteLokerPtk={handleDeleteLokerPtk}
            onSaveLokerPtkAccess={handleSaveLokerPtkAccess}
            onDeleteLokerLocker={handleDeleteLokerLocker}
            suratKeluarList={suratKeluarList}
            arsipList={arsipList}
            onAddSuratKeluar={handleAddSuratKeluar}
            onUpdateSuratKeluar={handleUpdateSuratKeluar}
            onDeleteSuratKeluar={handleDeleteSuratKeluar}
            onPreviewSuratKeluar={(sk) => setPreviewSuratKeluar(sk)}
          />
        )}

        {activeTab === 'filter' && (
          <FilterSuratView
            suratMasukList={suratMasukList}
            suratKeluarList={suratKeluarList}
            sekolah={sekolah}
            onPreviewSuratKeluar={(sk) => setPreviewSuratKeluar(sk)}
          />
        )}

        {activeTab === 'pengaturan' &&
          (userRole === 'admin' ? (
            <PengaturanView
              sekolah={sekolah}
              onSaveSekolah={handleSaveSekolah}
              firebaseConfig={getStoredFirebaseConfig()}
              onSaveFirebaseConfig={(cfg) => {
                setFirebaseActive(isFirebaseConfigured(cfg));
              }}
              suratMasukCount={suratMasukList.length}
              suratKeluarCount={suratKeluarList.length}
              arsipCount={arsipList.length}
              guruCount={guruList.length}
              siswaCount={siswaList.length}
              onClearSuratMasukFirestore={handleClearSuratMasukFirestore}
              onClearSuratKeluarFirestore={handleClearSuratKeluarFirestore}
              onPurgeDummyData={handlePurgeDummyData}
              onResetLocalCache={handleResetLocalCache}
              onSyncAllLocalDataToFirestore={handleSyncAllDataToCloud}
              onLogoutAdmin={handleLogoutAdmin}
            />
          ) : (
            <div className="bg-white p-8 sm:p-12 rounded-2xl border border-slate-200/80 shadow-xs text-center max-w-xl mx-auto space-y-5 my-8">
              <div className="w-16 h-16 bg-amber-100 border border-amber-200 rounded-2xl mx-auto flex items-center justify-center text-amber-700 shadow-xs">
                <Lock className="w-8 h-8" />
              </div>
              <div className="space-y-2">
                <h2 className="text-xl font-bold text-slate-900">
                  Menu Pengaturan Terkunci
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  Saat ini aplikasi berjalan dalam <strong>Mode Guru</strong> (akses langsung tanpa login). Sesuai pengaturan hak akses, <strong>Mode Guru tidak mengakses pengaturan</strong>.
                </p>
                <p className="text-xs text-slate-500">
                  Untuk mengonfigurasi Profil Sekolah, Format Kop Surat Kedinasan, atau Akun Administrator, silakan masuk sebagai Admin (Kepala Sekolah & TU).
                </p>
              </div>

              <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => setActiveTab('beranda')}
                  className="w-full sm:w-auto px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl transition-all cursor-pointer"
                >
                  Kembali ke Beranda
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLoginNoticeMessage(
                      'Silakan masuk dengan akun Administrator (Kepala Sekolah & TU) untuk membuka menu Pengaturan.'
                    );
                    setIsAdminLoginModalOpen(true);
                  }}
                  className="w-full sm:w-auto px-6 py-2.5 bg-blue-800 hover:bg-blue-700 text-white text-xs font-bold rounded-xl shadow-xs flex items-center justify-center gap-2 transition-all cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4 text-amber-300" />
                  <span>Masuk Akun Admin</span>
                </button>
              </div>
            </div>
          ))}
      </main>

      {/* Real-time Cloud Sync Toast Banner */}
      {toastNotification && (
        <div
          id="sync-toast-notification"
          className="fixed bottom-6 right-6 z-50 max-w-md animate-fade-in shadow-xl rounded-2xl p-4 border flex items-start gap-3 transition-all duration-300 backdrop-blur-md bg-white/95"
          style={{
            borderColor:
              toastNotification.type === 'success'
                ? '#10b981'
                : toastNotification.type === 'error'
                ? '#f43f5e'
                : '#3b82f6',
          }}
        >
          <div
            className={`p-1.5 rounded-xl flex-shrink-0 ${
              toastNotification.type === 'success'
                ? 'bg-emerald-100 text-emerald-700'
                : toastNotification.type === 'error'
                ? 'bg-rose-100 text-rose-700'
                : 'bg-blue-100 text-blue-700'
            }`}
          >
            {toastNotification.type === 'success' ? (
              <CheckCircle className="w-5 h-5" />
            ) : toastNotification.type === 'error' ? (
              <AlertCircle className="w-5 h-5" />
            ) : (
              <Cloud className="w-5 h-5" />
            )}
          </div>
          <div className="flex-1 text-xs">
            <div className="font-bold text-slate-800 flex items-center justify-between">
              <span>
                {toastNotification.type === 'success'
                  ? 'Cloud Firestore Tersimpan'
                  : toastNotification.type === 'error'
                  ? 'Gagal Sinkronisasi'
                  : 'Status Sinkronisasi'}
              </span>
              <button
                type="button"
                onClick={() => setToastNotification(null)}
                className="text-slate-400 hover:text-slate-600 ml-2"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <p className="text-slate-600 mt-0.5 leading-relaxed">{toastNotification.message}</p>
          </div>
        </div>
      )}

      {/* Persistent Footer */}
      <footer className="bg-white border-t border-slate-200/80 py-4 mt-auto text-xs text-slate-500">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-2 text-center sm:text-left">
          <div>
            <span className="font-semibold text-slate-700">E-SURAT SDENTAN</span> — Sistem Informasi Administrasi Surat SDN 1 Pekutatan
          </div>
          <div className="flex items-center gap-4 text-[11px] text-slate-400">
            <span>Standar Permendagri No. 83 Th 2022</span>
            <span>•</span>
            <span>Kecamatan Pekutatan, Kab. Jembrana</span>
          </div>
        </div>
      </footer>
      </div>

      {/* Global Modal: Generator Nomor Surat Otomatis Permendagri 83/2022 */}
      <AutoNumberModal
        isOpen={isAutoNumberModalOpen}
        onClose={() => {
          setIsAutoNumberModalOpen(false);
          setAutoNumberEditContext(null);
        }}
        sekolah={sekolah}
        totalSuratKeluar={suratKeluarList.length}
        suratKeluarList={suratKeluarList}
        arsipList={arsipList}
        guruList={guruList}
        editContext={autoNumberEditContext}
        onSelectNumber={handleSelectNumberForSurat}
        onAddSuratKeluar={handleAddSuratKeluar}
        onAddArsip={handleAddArsip}
        onSuccessNotice={(msg) => showToast(msg, 'success')}
        onNavigateToSuratKeluar={() => setActiveTab('surat_keluar')}
      />

      {/* Global Modal: Pratinjau Surat & Cetak MS Word / PDF */}
      <SuratModal
        surat={previewSuratKeluar}
        sekolah={sekolah}
        guruList={guruList}
        siswaList={siswaList}
        userRole={userRole}
        onUpdateSuratKeluar={handleUpdateSuratKeluar}
        onClose={() => setPreviewSuratKeluar(null)}
      />

      {/* Global Modal: Login Administrator (Kepala Sekolah & TU) */}
      <AdminLoginModal
        isOpen={isAdminLoginModalOpen}
        onClose={() => setIsAdminLoginModalOpen(false)}
        onSuccess={handleAdminLoginSuccess}
        messageNotice={loginNoticeMessage}
      />
    </div>
  );
}
