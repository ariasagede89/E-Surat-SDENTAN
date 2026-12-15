import React, { useState } from 'react';
import {
  Send,
  Plus,
  Search,
  Sparkles,
  Printer,
  FileText,
  Eye,
  Edit,
  Trash2,
  Archive,
  X,
  UserCheck,
  GraduationCap,
  Calendar,
  Check,
  Users,
  Award,
  FileSpreadsheet,
  RefreshCw,
  ArrowUpDown,
  Upload,
  Paperclip,
  Copy,
  ChevronUp,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  Table,
  Layers,
  ListPlus,
  Settings2,
  Columns,
  AlignLeft,
  AlignCenter,
  AlignRight,
  ListOrdered,
  ExternalLink,
  Stamp,
  PenTool,
  Link2,
  AlertCircle,
} from 'lucide-react';
import {
  SuratKeluar,
  ArsipSurat,
  PengaturanSekolah,
  JenisSuratKeluar,
  StatusSuratKeluar,
  Guru,
  Siswa,
  KlasifikasiMendagriItem,
  SubjekKeteranganItem,
  SkPointItem,
  RekomendasiSiswaItem,
  RekomendasiPtkItem,
  SptSiswaItem,
  SkLampiranRow,
  SkLampiranItem,
  SkLampiranData,
  SkTableColumn,
  SkUraianItem,
  PaperSize,
} from '../types';
import {
  formatTanggalIndonesia,
  exportToWord,
  buildSuratHtml,
  formatNamaSekolahIsi,
  resolveKepalaSekolahData,
  extractTujuanRecipients,
} from '../utils/exportUtils';
import {
  generateNomorSurat,
  refreshNomorUrut,
  getNextNomorUrut,
  getHighestNomorUrut,
  extractNomorUrut,
  formatNomorUrut,
  compareSuratKeluarDesc,
  compareSuratKeluarAsc,
  getKodeDefaultByJenis,
} from '../utils/numberGenerator';
import { formatDiktumLabel, getIndonesianOrdinalWord } from '../utils/diktumUtils';
import { readFileAsDataUrl } from '../utils/fileUtils';
import { stripRichTags } from '../utils/richTextUtils';
import { RichTextField } from './RichTextField';
import {
  KalenderKecilInput,
  KalenderKecilHariTanggalInput,
  KalenderKecilTriggerButton,
} from './KalenderKecilPicker';
import {
  DocumentLinkPreviewModal,
  PreviewDocumentTarget,
} from './DocumentLinkPreviewModal';

import type { AutoNumberEditContext } from './AutoNumberModal';

function normalizeSafeHttpUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^(javascript|data|vbscript|file):/i.test(trimmed)) return null;
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.href;
    }
  } catch {
    return null;
  }
  return null;
}

interface SuratKeluarViewProps {
  suratKeluarList: SuratKeluar[];
  arsipList: ArsipSurat[];
  guruList: Guru[];
  siswaList: Siswa[];
  sekolah: PengaturanSekolah;
  onUpdateSekolah?: (updated: PengaturanSekolah) => void;
  onAddSuratKeluar: (surat: Omit<SuratKeluar, 'id' | 'createdAt'>) => void;
  onUpdateSuratKeluar: (surat: SuratKeluar) => void;
  onDeleteSuratKeluar: (id: string) => void;
  onAddArsip: (arsip: Omit<ArsipSurat, 'id'>) => void;
  onUpdateArsip?: (arsip: ArsipSurat) => void;
  onDeleteArsip: (id: string) => void;
  onOpenAutoNumberModal: (context?: AutoNumberEditContext) => void;
  onPreviewSurat: (surat: SuratKeluar) => void;
  initialSelectedNumber?: {
    noSurat: string;
    klasifikasi: KlasifikasiMendagriItem;
    targetJenisSurat?: JenisSuratKeluar;
    mode?: 'template' | 'manual';
    tglSurat?: string;
  } | null;
  onClearSelectedNumber?: () => void;
}

const DEFAULT_LOKASI_ARSIP: string[] = [
  'Ordner 2026 / Lemari A',
  'Lemari Arsip B / Rak 1',
  'Box File Tata Usaha',
  'Map Khusus Kepsek',
];

const LEGACY_AUTO_ARSIP_KETERANGAN_SET = new Set([
  'Surat dibuat manual dengan nomor otomatis & terhubung otomatis ke Arsip Surat Keluar',
  'Surat dibuat secara manual menggunakan nomor surat otomatis.',
]);

// Default konsideran SK
const defaultSkMenimbangList: SkPointItem[] = [
  {
    id: '1',
    poin: 'a.',
    isi: 'bahwa dalam rangka memperlancar proses belajar mengajar dan ketertiban administrasi di SD Negeri 1 Pekutatan, dipandang perlu menetapkan pembagian tugas guru;',
  },
  {
    id: '2',
    poin: 'b.',
    isi: 'bahwa berdasarkan pertimbangan sebagaimana dimaksud pada huruf a, perlu menetapkan Keputusan Kepala Sekolah.',
  },
];

const defaultSkMengingatList: SkPointItem[] = [
  {
    id: '1',
    poin: '1.',
    isi: 'Undang-Undang Nomor 20 Tahun 2003 tentang Sistem Pendidikan Nasional;',
  },
  {
    id: '2',
    poin: '2.',
    isi: 'Undang-Undang Nomor 14 Tahun 2005 tentang Guru dan Dosen;',
  },
  {
    id: '3',
    poin: '3.',
    isi: 'Permendagri Nomor 83 Tahun 2022 tentang Kode Klasifikasi Arsip di Lingkungan Kementerian Dalam Negeri dan Pemerintah Daerah;',
  },
  {
    id: '4',
    poin: '4.',
    isi: 'Program Kerja SD Negeri 1 Pekutatan Tahun Ajaran 2026/2027.',
  },
];

const defaultSkMemperhatikanList: SkPointItem[] = [
  {
    id: '1',
    poin: '1.',
    isi: 'Hasil Rapat Dewan Guru SD Negeri 1 Pekutatan;',
  },
  {
    id: '2',
    poin: '2.',
    isi: 'Kalender Pendidikan Provinsi Bali Tahun Ajaran 2026/2027.',
  },
];

const defaultSkLampiranTabel: SkLampiranRow[] = [
  {
    id: '1',
    no: '1',
    nama: 'Ni Luh Made Sukarini, S.Pd.SD.\nNIP. 19790412 200604 2 018',
    nip: '19790412 200604 2 018',
    pangkatGol: 'Pembina, IV/a',
    jabatan: 'Guru Kelas I',
    nipOrJabatan: 'Pembina, IV/a',
    tugas: 'Guru Kelas I (Fase A)',
    keterangan: '24 Jam / Koordinator P5 Kelas I',
    cols: {
      c_no: '1',
      c_nama: 'Ni Luh Made Sukarini, S.Pd.SD.\nNIP. 19790412 200604 2 018',
      c_pangkat: 'Pembina, IV/a',
      c_jabatan: 'Guru Kelas I',
      c_tugas: 'Guru Kelas I (Fase A)',
      c_keterangan: '24 Jam / Koordinator P5 Kelas I',
    },
  },
  {
    id: '2',
    no: '2',
    nama: 'I Wayan Agus Pratama, S.Pd.\nNIP. 19840810 200902 1 005',
    nip: '19840810 200902 1 005',
    pangkatGol: 'Penata Tk.I, III/d',
    jabatan: 'Guru Kelas IV',
    nipOrJabatan: 'Penata Tk.I, III/d',
    tugas: 'Guru Kelas IV (Fase B)',
    keterangan: '24 Jam / Pembina Pramuka Siaga',
    cols: {
      c_no: '2',
      c_nama: 'I Wayan Agus Pratama, S.Pd.\nNIP. 19840810 200902 1 005',
      c_pangkat: 'Penata Tk.I, III/d',
      c_jabatan: 'Guru Kelas IV',
      c_tugas: 'Guru Kelas IV (Fase B)',
      c_keterangan: '24 Jam / Pembina Pramuka Siaga',
    },
  },
  {
    id: '3',
    no: '3',
    nama: 'Ni Kadek Dwi Yuliani, S.Pd.\nNIP. 19910214 201903 2 014',
    nip: '19910214 201903 2 014',
    pangkatGol: 'Penata Muda, III/a',
    jabatan: 'Guru Kelas VI',
    nipOrJabatan: 'Penata Muda, III/a',
    tugas: 'Guru Kelas VI (Fase C)',
    keterangan: '24 Jam / Pembina UKS & Dokter Kecil',
    cols: {
      c_no: '3',
      c_nama: 'Ni Kadek Dwi Yuliani, S.Pd.\nNIP. 19910214 201903 2 014',
      c_pangkat: 'Penata Muda, III/a',
      c_jabatan: 'Guru Kelas VI',
      c_tugas: 'Guru Kelas VI (Fase C)',
      c_keterangan: '24 Jam / Pembina UKS & Dokter Kecil',
    },
  },
  {
    id: '4',
    no: '4',
    nama: 'I Gusti Ngurah Putu Arta, S.Pd.\nNIP. 19881125 201502 1 003',
    nip: '19881125 201502 1 003',
    pangkatGol: 'Penata, III/c',
    jabatan: 'Guru PJOK',
    nipOrJabatan: 'Penata, III/c',
    tugas: 'Guru PJOK Kelas I - VI',
    keterangan: '24 Jam / Pembina Olahraga & Prestasi',
    cols: {
      c_no: '4',
      c_nama: 'I Gusti Ngurah Putu Arta, S.Pd.\nNIP. 19881125 201502 1 003',
      c_pangkat: 'Penata, III/c',
      c_jabatan: 'Guru PJOK',
      c_tugas: 'Guru PJOK Kelas I - VI',
      c_keterangan: '24 Jam / Pembina Olahraga & Prestasi',
    },
  },
];

const toRomanNumerals = (num: number): string => {
  const roman = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV'];
  return roman[num - 1] || String(num);
};

const angkaKeKataIndonesia = (num: number): string => {
  const kata = ['nol', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan', 'sepuluh', 'sebelas', 'dua belas'];
  return kata[num] || String(num);
};

export const defaultSkColumns: SkTableColumn[] = [
  { id: 'c_no', label: 'No', width: '5%', align: 'center', key: 'no' },
  { id: 'c_nama', label: 'Nama / NIP', width: '25%', align: 'left', key: 'nama' },
  { id: 'c_pangkat', label: 'Pangkat / Golongan', width: '14%', align: 'left', key: 'pangkatGol' },
  { id: 'c_jabatan', label: 'Jabatan', width: '15%', align: 'left', key: 'jabatan' },
  { id: 'c_tugas', label: 'Tugas Mengajar / Kelas Yang Diampu', width: '23%', align: 'left', key: 'tugas' },
  { id: 'c_keterangan', label: 'Tugas Tambahan & Beban Kerja', width: '18%', align: 'left', key: 'keterangan' },
];

const defaultSkLampiranList: SkLampiranItem[] = [
  {
    id: 'lampiran-1',
    label: 'LAMPIRAN I',
    subjudul: 'RINCIAN PEMBAGIAN TUGAS GURU DALAM PROSES BELAJAR MENGAJAR DAN TUGAS TAMBAHAN TAHUN AJARAN 2026/2027',
    pengantar: '',
    mode: 'tabel',
    columns: defaultSkColumns,
    tabelHeader: {
      col1: 'No',
      col2: 'Nama / NIP',
      col3: 'Pangkat / Golongan',
      col4: 'Jabatan',
      col5: 'Tugas Mengajar / Kelas Yang Diampu',
    },
    tabel: defaultSkLampiranTabel,
    isiTeks: '',
    catatan: 'Keputusan pembagian tugas ini wajib dilaksanakan dengan penuh rasa tanggung jawab sejak tanggal ditetapkan.',
  },
];

export interface SpDokumenItem {
  id: string;
  uraian: string;
  namaBerkas?: string;
  jumlah: string;
  keterangan: string;
}

export const TEMPLATE_SURAT_PENGANTAR_DOKUMEN = [
  {
    id: 'bosp',
    nama: 'LPJ BOSP (Dana BOS)',
    badge: 'Keuangan',
    perihal: 'Surat Pengantar Laporan Pertanggungjawaban (LPJ) BOSP Tahap I',
    tujuan: 'Kepala Dinas Pendidikan Kepemudaan dan Olahraga Kab. Jembrana',
    kalimatPengantar: 'Bersama ini kami kirimkan dengan hormat berkas Laporan Pertanggungjawaban (LPJ) Bantuan Operasional Satuan Pendidikan (BOSP) sebagaimana daftar di bawah ini:',
    items: [
      {
        uraian: 'Laporan Pertanggungjawaban (LPJ) Bantuan Operasional Satuan Pendidikan (BOSP) Tahap I Tahun 2026',
        jumlah: '1 (satu) Berkas',
        keterangan: 'Disampaikan dengan hormat untuk diverifikasi dan disahkan.',
      },
      {
        uraian: 'Buku Kas Umum (BKU), Buku Pembantu Kas, dan Buku Pembantu Bank Bulan Januari s.d. Juni 2026',
        jumlah: '1 (satu) Gabung',
        keterangan: 'Sebagai bukti fisik pembukuan keuangan.',
      },
      {
        uraian: 'Rekening Koran Bank dan Surat Pernyataan Tanggung Jawab Mutlak (SPTJM)',
        jumlah: '1 (satu) Set',
        keterangan: 'Lampiran kelengkapan berkas LPJ.',
      },
    ],
  },
  {
    id: 'kgb_pangkat',
    nama: 'Usulan Kenaikan Pangkat / KGB',
    badge: 'Kepegawaian',
    perihal: 'Surat Pengantar Usulan Berkas Kenaikan Pangkat / KGB Guru',
    tujuan: 'Kepala Dinas Pendidikan Kepemudaan dan Olahraga Kab. Jembrana',
    kalimatPengantar: 'Bersama ini kami sampaikan dengan hormat berkas usulan administrasi kepegawaian Pendidik dan Tenaga Kependidikan sebagaimana daftar di bawah ini:',
    items: [
      {
        uraian: 'Berkas Usulan Kenaikan Pangkat Pendidik dan Tenaga Kependidikan (PTK) Periode 2026',
        jumlah: '1 (satu) Berkas',
        keterangan: 'Disampaikan dengan hormat untuk diproses sesuai ketentuan yang berlaku.',
      },
      {
        uraian: 'Salinan Penilaian Kinerja Guru (PKG) dan SK Pangkat Terakhir yang telah dilegalisir',
        jumlah: '1 (satu) Rangkap',
        keterangan: 'Sebagai lampiran persyaratan administrasi kepegawaian.',
      },
    ],
  },
  {
    id: 'laporan_bulanan',
    nama: 'Laporan Bulanan Keadaan Sekolah',
    badge: 'Rutin',
    perihal: 'Surat Pengantar Laporan Bulanan Keadaan Sekolah',
    tujuan: 'Koordinator Wilayah (Korwil) Bidang Pendidikan Kecamatan Pekutatan',
    kalimatPengantar: 'Bersama ini kami kirimkan dengan hormat laporan berkala keadaan sekolah bulan berjalan sebagaimana daftar di bawah ini:',
    items: [
      {
        uraian: 'Laporan Bulanan Keadaan Sekolah (Rekapitulasi PTK, Peserta Didik, dan Sarana Prasarana)',
        jumlah: '1 (satu) Eksemplar',
        keterangan: 'Disampaikan dengan hormat sebagai laporan rutin bulanan sekolah.',
      },
      {
        uraian: 'Rekapitulasi Kehadiran / Presensi Pendidik dan Tenaga Kependidikan Bulan Berjalan',
        jumlah: '1 (satu) Gabung',
        keterangan: 'Untuk menjadi periksa.',
      },
    ],
  },
  {
    id: 'blanko_ijazah',
    nama: 'Blanko Ijazah / Mutasi Siswa',
    badge: 'Kesiswaan',
    perihal: 'Surat Pengantar Permohonan Blanko Ijazah Tambahan/Pengganti',
    tujuan: 'Kepala Dinas Pendidikan Kepemudaan dan Olahraga Kab. Jembrana',
    kalimatPengantar: 'Bersama ini kami ajukan dengan hormat berkas permohonan blanko ijazah peserta didik sebagaimana daftar di bawah ini:',
    items: [
      {
        uraian: 'Surat Permohonan dan Berita Acara Kerusakan / Penggantian Blanko Ijazah',
        jumlah: '1 (satu) Berkas',
        keterangan: 'Disampaikan untuk mendapatkan penerbitan blanko pengganti.',
      },
      {
        uraian: 'Fisik Blanko Ijazah Rusak beserta Fotokopi Akta Kelahiran dan Kartu Keluarga',
        jumlah: '1 (satu) Set',
        keterangan: 'Lampiran bukti fisik pendukung permohonan.',
      },
    ],
  },
  {
    id: 'pip',
    nama: 'Usulan PIP Peserta Didik',
    badge: 'Kesiswaan',
    perihal: 'Surat Pengantar Usulan Peserta Didik Penerima Program Indonesia Pintar (PIP)',
    tujuan: 'Kepala Dinas Pendidikan Kepemudaan dan Olahraga Kab. Jembrana',
    kalimatPengantar: 'Bersama ini kami kirimkan dengan hormat data usulan peserta didik calon penerima PIP tahun berjalan sebagaimana daftar di bawah ini:',
    items: [
      {
        uraian: 'Daftar Nominasi Usulan Peserta Didik Penerima Program Indonesia Pintar (PIP) Tahun 2026',
        jumlah: '1 (satu) Berkas',
        keterangan: 'Disampaikan dengan hormat untuk diproses dalam SK Nominasi PIP.',
      },
      {
        uraian: 'Fotokopi KIP/KKS/PKH atau Surat Keterangan Tidak Mampu (SKTM) dari Desa',
        jumlah: '1 (satu) Bundel',
        keterangan: 'Berkas lampiran dokumen pendukung yang diusulkan.',
      },
    ],
  },
  {
    id: 'umum',
    nama: 'Pengantar Dokumen Kedinasan Umum',
    badge: 'Umum',
    perihal: 'Surat Pengantar Pengiriman Berkas Kedinasan',
    tujuan: 'Kepala Dinas Pendidikan Kepemudaan dan Olahraga Kab. Jembrana',
    kalimatPengantar: 'Bersama ini kami kirimkan dengan hormat berkas / dokumen sebagaimana daftar di bawah ini:',
    items: [
      {
        uraian: 'Berkas Dokumen Laporan Kedinasan Satuan Pendidikan',
        jumlah: '1 (satu) Berkas',
        keterangan: 'Disampaikan dengan hormat untuk diketahui dan ditindaklanjuti.',
      },
    ],
  },
];

export interface TemplateIntiSuratKeterangan {
  id: string;
  judul: string;
  badge: 'Guru/PTK' | 'Siswa' | 'Umum';
  kategori: 'guru' | 'siswa' | 'umum';
  deskripsi: string;
  generateTeks: (namaSekolah: string) => string;
}

export const TEMPLATE_INTI_SURAT_KETERANGAN: TemplateIntiSuratKeterangan[] = [
  {
    id: 'ptk_aktif_berkelakuan_baik',
    judul: 'Pendidik / Tendik Aktif & Berkelakuan Baik (Default Guru)',
    badge: 'Guru/PTK',
    kategori: 'guru',
    deskripsi: 'Pendidik/tenaga kependidikan aktif serta berkelakuan baik dan taat segala tata tertib sekolah',
    generateTeks: (namaSekolah: string) =>
      `Adalah benar pendidik / tenaga kependidikan aktif pada ${namaSekolah} Tahun Ajaran 2026/2027 dan berkelakuan baik serta mentaati segala tata tertib sekolah.`,
  },
  {
    id: 'ptk_tugas_pembelajaran',
    judul: 'Melaksanakan Beban Kerja & Tugas Pembelajaran',
    badge: 'Guru/PTK',
    kategori: 'guru',
    deskripsi: 'Keterangan aktif melaksanakan proses belajar mengajar dan memenuhi beban kerja jam mengajar',
    generateTeks: (namaSekolah: string) =>
      `Adalah benar yang bersangkutan secara aktif melaksanakan tugas pokok pembelajaran / bimbingan pada ${namaSekolah} dan memenuhi beban kerja yang ditentukan pada Tahun Ajaran 2026/2027.`,
  },
  {
    id: 'ptk_bebas_hukuman_disiplin',
    judul: 'Bebas Hukuman Disiplin Pegawai (PNS / PPPK / Honorer)',
    badge: 'Guru/PTK',
    kategori: 'guru',
    deskripsi: 'Keterangan tidak pernah dijatuhi sanksi hukuman disiplin sedang maupun berat',
    generateTeks: (namaSekolah: string) =>
      `Adalah benar yang bersangkutan selama menjalankan tugas sebagai pendidik / tenaga kependidikan pada ${namaSekolah} tidak pernah dijatuhi hukuman disiplin tingkat sedang maupun berat, serta senantiasa menjunjung tinggi integritas profesi dan mematuhi peraturan perundang-undangan.`,
  },
  {
    id: 'ptk_masa_pengabdian',
    judul: 'Masa Kerja & Pengabdian Terus-Menerus',
    badge: 'Guru/PTK',
    kategori: 'guru',
    deskripsi: 'Keterangan masa pengabdian tugas secara terus-menerus di satuan pendidikan',
    generateTeks: (namaSekolah: string) =>
      `Adalah benar yang bersangkutan telah melaksanakan tugas pengabdian secara terus-menerus sebagai pendidik / tenaga kependidikan pada ${namaSekolah} terhitung sejak awal penugasan sampai dengan saat ini dengan dedikasi dan loyalitas yang baik.`,
  },
  {
    id: 'ptk_dispensasi_tugas_luar',
    judul: 'Dispensasi / Tugas Kedinasan Luar',
    badge: 'Guru/PTK',
    kategori: 'guru',
    deskripsi: 'Keterangan izin dispensasi mengikuti agenda kedinasan resmi di luar sekolah',
    generateTeks: (namaSekolah: string) =>
      `Adalah benar yang bersangkutan merupakan pendidik aktif pada ${namaSekolah} yang diberikan izin / dispensasi tugas dinas luar untuk mengikuti kegiatan kedinasan resmi dan peningkatan mutu pendidikan.`,
  },
  {
    id: 'siswa_aktif_berkelakuan_baik',
    judul: 'Peserta Didik Aktif & Berkelakuan Baik (Default Siswa)',
    badge: 'Siswa',
    kategori: 'siswa',
    deskripsi: 'Siswa terdaftar aktif tahun ajaran berjalan, berkelakuan baik dan taat tata tertib',
    generateTeks: (namaSekolah: string) =>
      `Adalah benar peserta didik yang terdaftar aktif pada ${namaSekolah} Tahun Ajaran 2026/2027 dan berkelakuan baik serta mentaati segala tata tertib sekolah.`,
  },
  {
    id: 'siswa_pip_simpel',
    judul: 'Penerima Bantuan PIP & Rekening SimPel',
    badge: 'Siswa',
    kategori: 'siswa',
    deskripsi: 'Pengurusan rekening SimPel dan pencairan dana bantuan Program Indonesia Pintar (PIP)',
    generateTeks: (namaSekolah: string) =>
      `Adalah benar nama tersebut di atas merupakan peserta didik aktif pada ${namaSekolah} Tahun Ajaran 2026/2027 yang diusulkan / tercatat sebagai penerima bantuan Program Indonesia Pintar (PIP) dan belum pernah melakukan aktivasi buku rekening SimPel.`,
  },
  {
    id: 'siswa_mutasi_pindah',
    judul: 'Pindah Sekolah / Mutasi Keluar Siswa',
    badge: 'Siswa',
    kategori: 'siswa',
    deskripsi: 'Keterangan siswa mutasi keluar dan tidak sedang menjalani sanksi pelanggaran tata tertib',
    generateTeks: (namaSekolah: string) =>
      `Adalah benar peserta didik tersebut di atas pernah bersekolah dan terdaftar aktif pada ${namaSekolah} sampai dengan surat ini dikeluarkan, serta tidak sedang menjalani sanksi pelanggaran tata tertib sekolah.`,
  },
  {
    id: 'siswa_rekomendasi_prestasi',
    judul: 'Siswa Berprestasi & Rekomendasi Lomba',
    badge: 'Siswa',
    kategori: 'siswa',
    deskripsi: 'Rekomendasi mengikuti kompetisi, olimpiade, lomba, atau beasiswa berprestasi',
    generateTeks: (namaSekolah: string) =>
      `Adalah benar yang bersangkutan merupakan peserta didik berprestasi pada ${namaSekolah} dengan rekam jejak akademik dan sikap terpuji, serta direkomendasikan secara penuh untuk mengikuti ajang kegiatan / seleksi tersebut.`,
  },
  {
    id: 'siswa_ekonomi_prasejahtera',
    judul: 'Kondisi Ekonomi Prasejahtera (Keringanan Biaya)',
    badge: 'Siswa',
    kategori: 'siswa',
    deskripsi: 'Keterangan siswa prasejahtera untuk pertimbangan bantuan atau beasiswa daerah',
    generateTeks: (namaSekolah: string) =>
      `Adalah benar peserta didik tersebut di atas berasal dari keluarga dengan kondisi ekonomi prasejahtera dan layak mendapatkan pertimbangan khusus bantuan biaya pendidikan dari instansi / pihak terkait.`,
  },
  {
    id: 'siswa_tunjangan_anak',
    judul: 'Tunjangan Anak / Masih Bersekolah (KP4)',
    badge: 'Siswa',
    kategori: 'siswa',
    deskripsi: 'Lampiran pengurusan tunjangan anak PNS/PPPK/Karyawan (belum menikah/bekerja)',
    generateTeks: (namaSekolah: string) =>
      `Adalah benar anak tersebut di atas masih aktif bersekolah pada ${namaSekolah}, belum menikah, belum bekerja, dan masih menjadi tanggungan penuh orang tua untuk keperluan pengurusan tunjangan keluarga (KP4).`,
  },
  {
    id: 'siswa_pengganti_dokumen',
    judul: 'Pengganti Sementara Dokumen / Ijazah Hilang',
    badge: 'Umum',
    kategori: 'umum',
    deskripsi: 'Keterangan alumni/siswa sebagai bukti pengganti sementara dokumen yang hilang/rusak',
    generateTeks: (namaSekolah: string) =>
      `Adalah benar yang bersangkutan adalah lulusan / pernah menempuh pendidikan pada ${namaSekolah} berdasarkan arsip catatan buku induk sekolah, dan surat ini diterbitkan sebagai keterangan resmi pengganti sementara dokumen yang hilang/rusak.`,
  },
  {
    id: 'bebas_administrasi_perpus',
    judul: 'Bebas Tanggungan Perpustakaan & Administrasi',
    badge: 'Umum',
    kategori: 'umum',
    deskripsi: 'Keterangan telah menyelesaikan kewajiban administrasi dan tidak ada pinjaman buku',
    generateTeks: (namaSekolah: string) =>
      `Adalah benar yang bersangkutan telah menyelesaikan seluruh kewajiban administrasi sekolah, tidak memiliki tanggungan pinjaman buku perpustakaan maupun kewajiban lainnya pada ${namaSekolah}.`,
  },
];

export const SuratKeluarView: React.FC<SuratKeluarViewProps> = ({
  suratKeluarList,
  arsipList,
  guruList,
  siswaList,
  sekolah,
  onUpdateSekolah,
  onAddSuratKeluar,
  onUpdateSuratKeluar,
  onDeleteSuratKeluar,
  onAddArsip,
  onUpdateArsip,
  onDeleteArsip,
  onOpenAutoNumberModal,
  onPreviewSurat,
  initialSelectedNumber,
  onClearSelectedNumber,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<'buat_surat' | 'arsip_surat'>('buat_surat');
  const [showFormModal, setShowFormModal] = useState(false);
  const [showArsipModal, setShowArsipModal] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterJenis, setFilterJenis] = useState<string>('Semua');
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');
  const [downloadWordTarget, setDownloadWordTarget] = useState<SuratKeluar | null>(null);
  const [wordTempelTtd, setWordTempelTtd] = useState<boolean>(false);
  const [wordTempelCap, setWordTempelCap] = useState<boolean>(false);
  const [wordPaperSize, setWordPaperSize] = useState<PaperSize>('A4');
  const [previewAttachmentTarget, setPreviewAttachmentTarget] =
    useState<PreviewDocumentTarget | null>(null);

  // Form State for Surat Keluar
  const [editingId, setEditingId] = useState<string | null>(null);
  const [jenisSurat, setJenisSurat] = useState<JenisSuratKeluar>('surat_tugas');
  const [noSurat, setNoSurat] = useState('');
  const [kodeKlasifikasi, setKodeKlasifikasi] = useState('893');
  const [namaKlasifikasi, setNamaKlasifikasi] = useState('Surat Perintah Tugas (SPT)');
  const [tglSurat, setTglSurat] = useState(new Date().toISOString().slice(0, 10));
  const [tujuan, setTujuan] = useState('');
  const [perihal, setPerihal] = useState('');
  const [status, setStatus] = useState<StatusSuratKeluar>('Konsep');

  // Khusus: Surat Ijin Guru
  const [ijinNamaGuru, setIjinNamaGuru] = useState('');
  const [ijinNipGuru, setIjinNipGuru] = useState('');
  const [ijinPangkat, setIjinPangkat] = useState('');
  const [ijinJabatan, setIjinJabatan] = useState('');
  const [ijinAlasan, setIjinAlasan] = useState('');
  const [ijinTglMulai, setIjinTglMulai] = useState('');
  const [ijinTglSelesai, setIjinTglSelesai] = useState('');
  const [ijinGuruPengganti, setIjinGuruPengganti] = useState('');
  const [ijinTipeDurasi, setIjinTipeDurasi] = useState<'satu_hari' | 'rentang'>('satu_hari');

  // Khusus: Surat Keterangan
  const [ketJenisSubjek, setKetJenisSubjek] = useState<'siswa' | 'guru'>('siswa');
  const [ketNama, setKetNama] = useState('');
  const [ketNisnNip, setKetNisnNip] = useState('');
  const [ketKelasJabatan, setKetKelasJabatan] = useState('');
  const [ketTempatTglLahir, setKetTempatTglLahir] = useState('');
  const [ketNamaOrtu, setKetNamaOrtu] = useState('');
  const [ketAlamat, setKetAlamat] = useState('');
  const [ketKeperluan, setKetKeperluan] = useState('');
  const [ketSubjekList, setKetSubjekList] = useState<SubjekKeteranganItem[]>([]);
  const [ketIntiSurat, setKetIntiSurat] = useState('');
  const [ketFilterKategoriTemplate, setKetFilterKategoriTemplate] = useState<'sesuai' | 'guru' | 'siswa' | 'semua'>('sesuai');

  // Khusus: Surat Undangan
  const [undHariTanggal, setUndHariTanggal] = useState('');
  const [undWaktu, setUndWaktu] = useState('09.00 WITA - Selesai');
  const [undTempat, setUndTempat] = useState('Ruang Aula Serbaguna SDN 1 Pekutatan');
  const [undAgendaList, setUndAgendaList] = useState<string[]>(['']);
  const [undCatatan, setUndCatatan] = useState('');
  const [undKataPengantar, setUndKataPengantar] = useState(
    'Sehubungan dengan rencana pelaksanaan kegiatan dan evaluasi program pembelajaran sekolah, dengan ini kami mengharap kehadiran Bapak/Ibu/Saudara pada pertemuan dinas yang akan dilaksanakan pada:'
  );
  const [undKalimatPenutup, setUndKalimatPenutup] = useState(
    'Mengingat sangat pentingnya acara tersebut di atas, kami sangat mengharapkan kehadiran Bapak/Ibu tepat pada waktunya. Atas perhatian dan kerja samanya kami ucapkan terima kasih.'
  );
  const [undTujuanList, setUndTujuanList] = useState<string[]>(['Dewan Guru SDN 1 Pekutatan']);

  // Khusus: SK Kepala Sekolah
  const [skTentang, setSkTentang] = useState('');
  const [skMenimbangList, setSkMenimbangList] = useState<SkPointItem[]>(defaultSkMenimbangList);
  const [skMengingatList, setSkMengingatList] = useState<SkPointItem[]>(defaultSkMengingatList);
  const [skMemperhatikanList, setSkMemperhatikanList] = useState<SkPointItem[]>(defaultSkMemperhatikanList);
  const [skDiktumList, setSkDiktumList] = useState<Array<{ id: string; label: string; isi: string }>>([
    { id: '1', label: 'Kesatu', isi: 'Menugaskan dan memberlakukan keputusan ini sebagaimana terlampir dalam lampiran keputusan ini.' },
    { id: '2', label: 'Kedua', isi: 'Segala biaya yang timbul akibat pelaksanaan keputusan ini dibebankan pada anggaran yang sesuai.' },
    { id: '3', label: 'Ketiga', isi: 'Keputusan ini berlaku sejak tanggal ditetapkan, dengan ketentuan apabila terdapat kekeliruan di kemudian hari akan diadakan perbaikan sebagaimana mestinya.' },
  ]);

  // Lampiran SK Kepala Sekolah (Mendukung Banyak Lampiran)
  const [skAdaLampiran, setSkAdaLampiran] = useState<boolean>(true);
  const [skLampiranKeterangan, setSkLampiranKeterangan] = useState<string>('1 (satu) Berkas');
  const [skLampiranNomor, setSkLampiranNomor] = useState<string>('');
  const [skLampiranTentang, setSkLampiranTentang] = useState<string>('');
  const [skLampiranList, setSkLampiranList] = useState<SkLampiranItem[]>(defaultSkLampiranList);
  const [skActiveLampiranIndex, setSkActiveLampiranIndex] = useState<number>(0);
  const [showSkColumnSettings, setShowSkColumnSettings] = useState<boolean>(false);
  const [skUraianViewMode, setSkUraianViewMode] = useState<'daftar' | 'manual'>('daftar');

  const currentActiveLampiran: SkLampiranItem = skLampiranList[skActiveLampiranIndex] || skLampiranList[0] || {
    id: '1',
    label: 'LAMPIRAN I',
    subjudul: '',
    pengantar: '',
    mode: 'tabel',
    columns: defaultSkColumns,
    tabelHeader: {
      col1: 'No',
      col2: 'Nama / NIP',
      col3: 'Pangkat / Golongan / Jabatan',
      col4: 'Tugas Mengajar / Kelas Yang Diampu',
      col5: 'Tugas Tambahan & Beban Mengajar',
    },
    tabel: [],
    isiTeks: '',
    catatan: '',
  };

  const updateActiveLampiran = (patch: Partial<SkLampiranItem>) => {
    setSkLampiranList((prev) => {
      const copy = [...prev];
      const targetIdx = skActiveLampiranIndex < copy.length ? skActiveLampiranIndex : 0;
      if (copy[targetIdx]) {
        copy[targetIdx] = { ...copy[targetIdx], ...patch };
      }
      return copy;
    });
  };

  // Khusus: Surat Tugas
  const [sptTipePenerima, setSptTipePenerima] = useState<'guru' | 'siswa'>('guru');
  const [sptFormatPembuka, setSptFormatPembuka] = useState<'ttd_kepsek' | 'dasar'>('ttd_kepsek');
  const [sptDasar, setSptDasar] = useState('');
  const [sptKeperluan, setSptKeperluan] = useState('');
  const [sptTempat, setSptTempat] = useState('');
  const [sptTglMulai, setSptTglMulai] = useState('');
  const [sptTglSelesai, setSptTglSelesai] = useState('');
  const [sptWaktu, setSptWaktu] = useState('');
  const [sptPegawai, setSptPegawai] = useState<any[]>([]);
  const [sptSiswa, setSptSiswa] = useState<SptSiswaItem[]>([]);

  // Khusus: Surat Pengantar
  const [spSubJenis, setSpSubJenis] = useState<'dokumen' | 'siswa' | 'ptk'>('dokumen');
  const [spTempatTujuan, setSpTempatTujuan] = useState('Tempat');
  const [spTembusan, setSpTembusan] = useState('1. Yang bersangkutan\n2. Arsip');
  const [spKalimatPengantar, setSpKalimatPengantar] = useState('');
  const [spDaftarDokumen, setSpDaftarDokumen] = useState<SpDokumenItem[]>([
    {
      id: '1',
      uraian: 'Berkas Pengajuan Beasiswa S2 Guru a.n\n1. SITI SWAIBATUN, S.Pd.\nNIP. 19860203 201001 2 011',
      namaBerkas: 'Berkas Pengajuan Beasiswa S2 Guru',
      jumlah: '1 bendel',
      keterangan: 'Disampaikan dengan hormat sebagai permohonan dan atas perhatiannya disampaikan terima kasih',
    },
  ]);
  const [spKeperluanSiswa, setSpKeperluanSiswa] = useState(
    'Mengikuti Festival dan Lomba Seni Siswa Nasional (FLS2N) SD Tingkat Kecamatan Pekutatan Tahun 2026'
  );
  const [spTempatKegiatanSiswa, setSpTempatKegiatanSiswa] = useState('Aula Korwil Kecamatan Pekutatan');
  const [spTglKegiatanSiswa, setSpTglKegiatanSiswa] = useState(new Date().toISOString().slice(0, 10));
  const [spGuruPendamping, setSpGuruPendamping] = useState('');
  const [spDaftarSiswa, setSpDaftarSiswa] = useState<
    Array<{ id: string; nama: string; nisn: string; kelas: string; jk: string; keterangan: string }>
  >([]);
  const [spKeperluanPtk, setSpKeperluanPtk] = useState('Pengusulan Berkas Kenaikan Pangkat Pendidik Periode Oktober 2026');
  const [spDaftarPtk, setSpDaftarPtk] = useState<
    Array<{ id: string; nama: string; nip: string; pangkatGol: string; jabatan: string; berkasKeterangan: string }>
  >([]);

  // Khusus: Surat Rekomendasi
  const [rekSubJenis, setRekSubJenis] = useState<'siswa' | 'ptk'>('siswa');
  // Daftar Siswa & PTK (Multi Subjek)
  const [rekDaftarSiswa, setRekDaftarSiswa] = useState<RekomendasiSiswaItem[]>([]);
  const [rekDaftarPtk, setRekDaftarPtk] = useState<RekomendasiPtkItem[]>([]);
  // Siswa
  const [rekSiswaNama, setRekSiswaNama] = useState('');
  const [rekSiswaNisn, setRekSiswaNisn] = useState('');
  const [rekSiswaKelas, setRekSiswaKelas] = useState('');
  const [rekSiswaTtl, setRekSiswaTtl] = useState('');
  const [rekSiswaOrtu, setRekSiswaOrtu] = useState('');
  const [rekSiswaAlamat, setRekSiswaAlamat] = useState('');
  const [rekSiswaKeperluan, setRekSiswaKeperluan] = useState(
    'Penerimaan Bantuan Beasiswa Program Indonesia Pintar (PIP) Tahun 2026'
  );
  const [rekSiswaPertimbangan, setRekSiswaPertimbangan] = useState(
    'Bahwa peserta didik tersebut di atas berkelakuan baik, berprestasi, aktif dalam kegiatan pembelajaran di sekolah, dan layak diberikan rekomendasi.'
  );
  // PTK
  const [rekPtkNama, setRekPtkNama] = useState('');
  const [rekPtkNip, setRekPtkNip] = useState('');
  const [rekPtkNuptk, setRekPtkNuptk] = useState('');
  const [rekPtkPangkatGol, setRekPtkPangkatGol] = useState('');
  const [rekPtkJabatan, setRekPtkJabatan] = useState('');
  const [rekPtkUnitKerja, setRekPtkUnitKerja] = useState('SD Negeri 1 Pekutatan');
  const [rekPtkKeperluan, setRekPtkKeperluan] = useState(
    'Mengikuti Seleksi Program Pendidikan Profesi Guru (PPG) Guru Tertentu / Calon Guru Penggerak'
  );
  const [rekPtkPertimbangan, setRekPtkPertimbangan] = useState(
    'Bahwa yang bersangkutan memiliki loyalitas, integritas, kedisiplinan yang tinggi, serta rekam jejak kinerja yang sangat baik dan tidak sedang menjalani sanksi hukuman disiplin kedinasan.'
  );

  // Khusus: Surat Permohonan
  const [permLampiran, setPermLampiran] = useState('-');
  const [permTempatTujuan, setPermTempatTujuan] = useState('Tempat');
  const [permTujuanList, setPermTujuanList] = useState<string[]>(['']);
  const [permPembukaan, setPermPembukaan] = useState(
    'Dengan hormat,\nSehubungan dengan pelaksanaan program kegiatan sekolah di SDN 1 Pekutatan Tahun Ajaran 2026/2027, bersama ini kami mengajukan permohonan kepada Bapak/Ibu agar berkenan untuk:'
  );
  const [permYangDimohon, setPermYangDimohon] = useState('');
  const [permSertakanKegiatan, setPermSertakanKegiatan] = useState(false);
  const [permHariTanggal, setPermHariTanggal] = useState('');
  const [permWaktu, setPermWaktu] = useState('');
  const [permTempat, setPermTempat] = useState('');
  const [permPenutup, setPermPenutup] = useState(
    'Demikian surat permohonan ini kami sampaikan. Atas perhatian, bantuan, dan kerja sama Bapak/Ibu kami ucapkan terima kasih.'
  );

  // Khusus: Surat Lainnya
  const [eksternalKeterangan, setEksternalKeterangan] = useState('');
  const [eksternalTempatArsip, setEksternalTempatArsip] = useState('Ordner 2026 / Lemari A');
  const [eksternalLampiranNama, setEksternalLampiranNama] = useState('');
  const [eksternalLampiranUrl, setEksternalLampiranUrl] = useState('');
  const [eksternalLampiranUkuran, setEksternalLampiranUkuran] = useState('');
  const [eksternalLampiranTipe, setEksternalLampiranTipe] = useState('');
  const [isUploadingEksternalDoc, setIsUploadingEksternalDoc] = useState(false);

  // 2 Jendela Pilihan setelah Nomor, Tanggal, Tujuan, Status & Perihal:
  // 'detail' (Isi Detail Surat) | 'upload_dokumen' (Upload Dokumen Surat Manual -> Auto Arsip) | null (belum diklik)
  const [activeFormWindow, setActiveFormWindow] = useState<'detail' | 'upload_dokumen' | null>(null);
  const [formWindowError, setFormWindowError] = useState('');
  const [manualDocNama, setManualDocNama] = useState('');
  const [manualDocUrl, setManualDocUrl] = useState('');
  const [manualDocUkuran, setManualDocUkuran] = useState('');
  const [manualDocTipe, setManualDocTipe] = useState('');
  const [manualLinkUrl, setManualLinkUrl] = useState('');
  const [manualLokasiArsip, setManualLokasiArsip] = useState('Ordner 2026 / Lemari A');
  const [manualKeterangan, setManualKeterangan] = useState('');
  const [isUploadingManualDoc, setIsUploadingManualDoc] = useState(false);

  // Delete Confirmation Modal State
  const [deleteConfirm, setDeleteConfirm] = useState<{
    type: 'surat' | 'arsip';
    id: string;
    noSurat: string;
  } | null>(null);

  // Arsip Form State
  const [editingArsipId, setEditingArsipId] = useState<string | null>(null);
  const [arsipNoSurat, setArsipNoSurat] = useState('');
  const [arsipKode, setArsipKode] = useState('');
  const [arsipPerihal, setArsipPerihal] = useState('');
  const [arsipTujuan, setArsipTujuan] = useState('');
  const [arsipTglSurat, setArsipTglSurat] = useState('');
  const [arsipTglArsip, setArsipTglArsip] = useState(new Date().toISOString().slice(0, 10));
  const [arsipLokasi, setArsipLokasi] = useState('Ordner 2026 / Lemari A');
  const [arsipKategori, setArsipKategori] = useState('Surat Keluar');
  const [arsipKeterangan, setArsipKeterangan] = useState('');
  const [arsipLampiranNama, setArsipLampiranNama] = useState('');
  const [arsipLampiranUrl, setArsipLampiranUrl] = useState('');
  const [arsipLampiranUkuran, setArsipLampiranUkuran] = useState('');
  const [arsipLampiranTipe, setArsipLampiranTipe] = useState('');
  const [isUploadingArsipDoc, setIsUploadingArsipDoc] = useState(false);

  // Manajemen Daftar Nama Lokasi Fisik Arsip + Copy No Surat
  const lokasiArsipOptions = Array.isArray(sekolah.lokasiArsipList)
    ? sekolah.lokasiArsipList
    : DEFAULT_LOKASI_ARSIP;
  const [copiedNoSurat, setCopiedNoSurat] = useState(false);
  const [showManageLokasiModal, setShowManageLokasiModal] = useState(false);
  const [newLokasiNama, setNewLokasiNama] = useState('');
  const [editingLokasiOld, setEditingLokasiOld] = useState<string | null>(null);
  const [editingLokasiVal, setEditingLokasiVal] = useState('');
  const [lokasiManageError, setLokasiManageError] = useState('');

  const handleCopyNoSurat = async () => {
    const text = noSurat.trim();
    if (!text) return;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopiedNoSurat(true);
      setTimeout(() => setCopiedNoSurat(false), 2000);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
        setCopiedNoSurat(true);
        setTimeout(() => setCopiedNoSurat(false), 2000);
      } finally {
        document.body.removeChild(ta);
      }
    }
  };

  const persistLokasiArsipList = (nextList: string[]) => {
    if (onUpdateSekolah) {
      onUpdateSekolah({
        ...sekolah,
        lokasiArsipList: nextList,
      });
    }
  };

  const handleAddLokasiArsip = () => {
    const trimmed = newLokasiNama.trim();
    if (!trimmed) {
      setLokasiManageError('Nama lokasi fisik tidak boleh kosong.');
      return;
    }
    if (lokasiArsipOptions.some((l) => l.toLowerCase() === trimmed.toLowerCase())) {
      setLokasiManageError('Nama lokasi fisik tersebut sudah ada di daftar.');
      return;
    }
    const nextList = [...lokasiArsipOptions, trimmed];
    persistLokasiArsipList(nextList);
    setNewLokasiNama('');
    setLokasiManageError('');
  };

  const handleRenameLokasiArsip = (oldName: string, rawNewName: string) => {
    const trimmedNew = rawNewName.trim();
    if (!trimmedNew) {
      setLokasiManageError('Nama lokasi fisik baru tidak boleh kosong.');
      return;
    }
    if (
      trimmedNew.toLowerCase() !== oldName.toLowerCase() &&
      lokasiArsipOptions.some((l) => l.toLowerCase() === trimmedNew.toLowerCase())
    ) {
      setLokasiManageError('Nama lokasi fisik tersebut sudah digunakan.');
      return;
    }

    const nextList = lokasiArsipOptions.map((l) => (l === oldName ? trimmedNew : l));
    persistLokasiArsipList(nextList);

    if (oldName !== trimmedNew) {
      if (onUpdateArsip) {
        arsipList.forEach((ar) => {
          if ((ar.lokasiFisik || '').trim() === oldName) {
            onUpdateArsip({ ...ar, lokasiFisik: trimmedNew });
          }
        });
      }
      suratKeluarList.forEach((sk) => {
        if ((sk.tempatArsip || '').trim() === oldName) {
          onUpdateSuratKeluar({ ...sk, tempatArsip: trimmedNew });
        }
      });
      if (arsipLokasi.trim() === oldName) setArsipLokasi(trimmedNew);
      if (manualLokasiArsip.trim() === oldName) setManualLokasiArsip(trimmedNew);
      if (eksternalTempatArsip.trim() === oldName) setEksternalTempatArsip(trimmedNew);
    }

    setEditingLokasiOld(null);
    setEditingLokasiVal('');
    setLokasiManageError('');
  };

  const handleDeleteLokasiArsip = (targetName: string) => {
    const nextList = lokasiArsipOptions.filter((l) => l !== targetName);
    persistLokasiArsipList(nextList);

    if (onUpdateArsip) {
      arsipList.forEach((ar) => {
        if ((ar.lokasiFisik || '').trim() === targetName) {
          onUpdateArsip({ ...ar, lokasiFisik: '' });
        }
      });
    }
    suratKeluarList.forEach((sk) => {
      if ((sk.tempatArsip || '').trim() === targetName) {
        onUpdateSuratKeluar({ ...sk, tempatArsip: '' });
      }
    });
    if (arsipLokasi.trim() === targetName) setArsipLokasi('');
    if (manualLokasiArsip.trim() === targetName) setManualLokasiArsip('');
    if (eksternalTempatArsip.trim() === targetName) setEksternalTempatArsip('');
    if (editingLokasiOld === targetName) {
      setEditingLokasiOld(null);
      setEditingLokasiVal('');
    }
    setLokasiManageError('');
  };

  // Helper untuk generate nomor otomatis sesuai Permendagri No. 83 Tahun 2022
  const hitungNomorOtomatis = (jenis: JenisSuratKeluar, tglVal: string = tglSurat) => {
    if (jenis === 'surat_ijin_guru') {
      return {
        nomor: '-',
        kode: '800.1.11.5',
        nama: 'Cuti Alasan Penting / Permohonan Izin Tidak Masuk Sekolah',
      };
    }

    const def = getKodeDefaultByJenis(jenis);
    const kode = def.kode;
    const nama = def.nama;

    // Hitung nomor urut berikutnya dari data yang ada (Terkoneksi dengan Arsip Surat Keluar & Reset per tahun)
    const dateObj = tglVal ? new Date(tglVal) : new Date();
    const targetYear = dateObj.getFullYear();
    const nextSeq = getNextNomorUrut(suratKeluarList, arsipList, targetYear);
    const nomor = generateNomorSurat(kode, nextSeq, sekolah.kodeSuratSekolah || 'SDN1PKT', dateObj);

    return { nomor, kode, nama };
  };

  // Check if opened with pre-selected auto number
  React.useEffect(() => {
    if (initialSelectedNumber) {
      setEditingId(null);
      setNoSurat(initialSelectedNumber.noSurat);
      setKodeKlasifikasi(initialSelectedNumber.klasifikasi.kode);
      setNamaKlasifikasi(initialSelectedNumber.klasifikasi.uraian);
      if (initialSelectedNumber.tglSurat) {
        setTglSurat(initialSelectedNumber.tglSurat);
      }
      if (initialSelectedNumber.mode === 'manual') {
        setTujuan('');
        setPerihal('');
        setStatus('Terkirim');
        setActiveFormWindow('upload_dokumen');
      } else if (initialSelectedNumber.mode === 'template') {
        if (initialSelectedNumber.targetJenisSurat) {
          setJenisSurat(initialSelectedNumber.targetJenisSurat);
        }
        setActiveFormWindow('detail');
      } else {
        if (initialSelectedNumber.targetJenisSurat) {
          setJenisSurat(initialSelectedNumber.targetJenisSurat);
          if (initialSelectedNumber.targetJenisSurat === 'surat_eksternal') {
            setPerihal('Surat Lainnya');
          }
        }
        setActiveFormWindow(null);
      }
      setFormWindowError('');
      setManualDocNama('');
      setManualDocUrl('');
      setManualDocUkuran('');
      setManualDocTipe('');
      setManualLinkUrl('');
      setManualLokasiArsip(lokasiArsipOptions[0] || '');
      setManualKeterangan('');
      setCopiedNoSurat(false);
      setShowFormModal(true);
      if (onClearSelectedNumber) onClearSelectedNumber();
    }
  }, [initialSelectedNumber]);

  // Helper Resolusi Kolom Lampiran Aktif
  const getActiveLampiranColumns = (lamp: SkLampiranItem): SkTableColumn[] => {
    if (Array.isArray(lamp.columns) && lamp.columns.length > 0) {
      return lamp.columns;
    }
    const h = lamp.tabelHeader;
    return [
      { id: 'c_no', label: h?.col1 || 'No', width: '6%', align: 'center', key: 'no' },
      { id: 'c_nama', label: h?.col2 || 'Nama / NIP', width: '26%', align: 'left', key: 'nama' },
      { id: 'c_jabatan', label: h?.col3 || 'Pangkat / Golongan / Jabatan', width: '22%', align: 'left', key: 'nipOrJabatan' },
      { id: 'c_tugas', label: h?.col4 || 'Uraian Tugas / Kelas', width: '26%', align: 'left', key: 'tugas' },
      { id: 'c_keterangan', label: h?.col5 || 'Keterangan', width: '20%', align: 'left', key: 'keterangan' },
    ];
  };

  // Helper Baca Nilai Sel Kolom
  const getLampiranCellValue = (row: SkLampiranRow, col: SkTableColumn, rowIdx: number): string => {
    if (row.cols && row.cols[col.id] !== undefined) {
      return row.cols[col.id];
    }
    if (col.key && (row as any)[col.key] !== undefined) {
      return String((row as any)[col.key] ?? '');
    }
    if (col.id === 'c_no' || col.key === 'no' || /^(no|nomor)\.?$/i.test(col.label.trim())) {
      return row.no !== undefined && row.no !== '' ? String(row.no) : String(rowIdx + 1);
    }
    if (row.cols && row.cols[col.label] !== undefined) {
      return row.cols[col.label];
    }
    return '';
  };

  // Helper Pengelolaan Multi-Lampiran SK
  const handleTambahLampiran = () => {
    const nextNum = skLampiranList.length + 1;
    const roman = toRomanNumerals(nextNum);
    const newItem: SkLampiranItem = {
      id: String(Date.now() + Math.random()),
      label: `LAMPIRAN ${roman}`,
      subjudul: `RINCIAN LAMPIRAN ${roman} KEPUTUSAN KEPALA SEKOLAH`,
      pengantar: '',
      mode: 'tabel',
      columns: defaultSkColumns,
      tabelHeader: {
        col1: 'No',
        col2: 'Nama / NIP',
        col3: 'Pangkat / Golongan / Jabatan',
        col4: 'Uraian Tugas / Rincian',
        col5: 'Keterangan',
      },
      tabel: [
        {
          id: String(Date.now()),
          no: '1',
          nama: '',
          nipOrJabatan: '',
          tugas: '',
          keterangan: '',
          cols: {
            c_no: '1',
            c_nama: '',
            c_jabatan: '',
            c_tugas: '',
            c_keterangan: '',
          },
        },
      ],
      isiTeks: '',
      catatan: '',
    };
    setSkLampiranList((prev) => [...prev, newItem]);
    setSkActiveLampiranIndex(skLampiranList.length);
    setSkLampiranKeterangan(`${nextNum} (${angkaKeKataIndonesia(nextNum)}) Berkas`);
  };

  const handleHapusLampiran = (idxToDelete: number) => {
    if (skLampiranList.length <= 1) {
      alert('Surat Keputusan minimal harus memiliki 1 lembar lampiran jika opsi lampiran aktif.');
      return;
    }
    const updated = skLampiranList.filter((_, i) => i !== idxToDelete);
    setSkLampiranList(updated);
    if (skActiveLampiranIndex >= updated.length) {
      setSkActiveLampiranIndex(updated.length - 1);
    }
    const count = updated.length;
    setSkLampiranKeterangan(count === 1 ? '1 (satu) Berkas' : `${count} (${angkaKeKataIndonesia(count)}) Berkas`);
  };

  const handleDuplikatLampiran = (idxToDuplicate: number) => {
    const target = skLampiranList[idxToDuplicate];
    if (!target) return;
    const nextNum = skLampiranList.length + 1;
    const roman = toRomanNumerals(nextNum);
    const duplicated: SkLampiranItem = {
      ...target,
      id: String(Date.now() + Math.random()),
      label: `LAMPIRAN ${roman}`,
      subjudul: target.subjudul ? `${target.subjudul} (SALINAN)` : `RINCIAN LAMPIRAN ${roman}`,
      columns: Array.isArray(target.columns) ? [...target.columns] : defaultSkColumns,
      tabel: Array.isArray(target.tabel)
        ? target.tabel.map((r, i) => ({
            ...r,
            id: String(Date.now() + i + Math.random()),
            cols: r.cols ? { ...r.cols } : undefined,
          }))
        : [],
    };
    setSkLampiranList((prev) => [...prev, duplicated]);
    setSkActiveLampiranIndex(skLampiranList.length);
    setSkLampiranKeterangan(`${nextNum} (${angkaKeKataIndonesia(nextNum)}) Berkas`);
  };

  const handleGeserLampiran = (idx: number, direction: 'prev' | 'next') => {
    const targetIdx = direction === 'prev' ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= skLampiranList.length) return;
    const updated = [...skLampiranList];
    const temp = updated[idx];
    updated[idx] = updated[targetIdx];
    updated[targetIdx] = temp;
    setSkLampiranList(updated);
    setSkActiveLampiranIndex(targetIdx);
  };

  // Helper Pengelolaan Kolom Dinamis Tabel Lampiran SK
  const handleTambahKolomSkLampiran = () => {
    const currentCols = getActiveLampiranColumns(currentActiveLampiran);
    const newColId = `col_${Date.now()}`;
    const newColNumber = currentCols.length + 1;
    const newCol: SkTableColumn = {
      id: newColId,
      label: `Kolom ${newColNumber}`,
      align: 'left',
      width: 'auto',
    };
    const updatedCols = [...currentCols, newCol];
    updateActiveLampiran({
      columns: updatedCols,
      tabelHeader: {
        col1: updatedCols[0]?.label || 'No',
        col2: updatedCols[1]?.label || '',
        col3: updatedCols[2]?.label || '',
        col4: updatedCols[3]?.label || '',
        col5: updatedCols[4]?.label || '',
      },
    });
  };

  const handleHapusKolomSkLampiran = (colId: string) => {
    const currentCols = getActiveLampiranColumns(currentActiveLampiran);
    if (currentCols.length <= 1) {
      alert('Tabel lampiran minimal harus memiliki 1 kolom.');
      return;
    }
    const updatedCols = currentCols.filter((c) => c.id !== colId);
    updateActiveLampiran({
      columns: updatedCols,
      tabelHeader: {
        col1: updatedCols[0]?.label || 'No',
        col2: updatedCols[1]?.label || '',
        col3: updatedCols[2]?.label || '',
        col4: updatedCols[3]?.label || '',
        col5: updatedCols[4]?.label || '',
      },
    });
  };

  const handleUpdateKolomSkLampiran = (colId: string, updates: Partial<SkTableColumn>) => {
    const currentCols = getActiveLampiranColumns(currentActiveLampiran);
    const updatedCols = currentCols.map((c) => (c.id === colId ? { ...c, ...updates } : c));
    updateActiveLampiran({
      columns: updatedCols,
      tabelHeader: {
        col1: updatedCols[0]?.label || 'No',
        col2: updatedCols[1]?.label || '',
        col3: updatedCols[2]?.label || '',
        col4: updatedCols[3]?.label || '',
        col5: updatedCols[4]?.label || '',
      },
    });
  };

  const handleGeserKolomSkLampiran = (colIdx: number, direction: 'left' | 'right') => {
    const currentCols = getActiveLampiranColumns(currentActiveLampiran);
    const targetIdx = direction === 'left' ? colIdx - 1 : colIdx + 1;
    if (targetIdx < 0 || targetIdx >= currentCols.length) return;
    const updatedCols = [...currentCols];
    const temp = updatedCols[colIdx];
    updatedCols[colIdx] = updatedCols[targetIdx];
    updatedCols[targetIdx] = temp;
    updateActiveLampiran({
      columns: updatedCols,
      tabelHeader: {
        col1: updatedCols[0]?.label || 'No',
        col2: updatedCols[1]?.label || '',
        col3: updatedCols[2]?.label || '',
        col4: updatedCols[3]?.label || '',
        col5: updatedCols[4]?.label || '',
      },
    });
  };

  const handleAutoBalanceColumnWidths = () => {
    const currentCols = getActiveLampiranColumns(currentActiveLampiran);
    if (currentCols.length === 0) return;
    const total = currentCols.reduce((sum, c) => sum + (parseFloat(c.width || '20') || 20), 0);
    if (total <= 0) return;
    const updated = currentCols.map((c) => {
      const cur = parseFloat(c.width || '20') || 20;
      const pct = Math.round((cur / total) * 100);
      return { ...c, width: `${pct}%` };
    });
    // Menyelaraskan sisa pembulatan agar tepat 100%
    const newSum = updated.reduce((sum, c) => sum + (parseInt(c.width || '0', 10) || 0), 0);
    const diff = 100 - newSum;
    if (diff !== 0 && updated.length > 1) {
      const targetIdx = updated.findIndex((c) => (c.key === 'tugas' || c.key === 'nama')) !== -1 
        ? updated.findIndex((c) => (c.key === 'tugas' || c.key === 'nama')) 
        : updated.length - 1;
      const currentVal = parseInt(updated[targetIdx].width || '0', 10) || 0;
      updated[targetIdx].width = `${currentVal + diff}%`;
    }
    updateActiveLampiran({
      columns: updated,
    });
  };

  const handleTerapkanPresetKolomSkLampiran = (preset: 'standar_6' | 'standar_5' | 'detail_6' | 'panitia_4' | 'rombel_4' | 'sederhana_3') => {
    let newCols: SkTableColumn[] = [];
    if (preset === 'standar_6') {
      newCols = [
        { id: 'c_no', label: 'No', width: '5%', align: 'center', key: 'no' },
        { id: 'c_nama', label: 'Nama / NIP', width: '25%', align: 'left', key: 'nama' },
        { id: 'c_pangkat', label: 'Pangkat / Golongan', width: '14%', align: 'left', key: 'pangkatGol' },
        { id: 'c_jabatan', label: 'Jabatan', width: '15%', align: 'left', key: 'jabatan' },
        { id: 'c_tugas', label: 'Tugas Mengajar / Kelas Yang Diampu', width: '23%', align: 'left', key: 'tugas' },
        { id: 'c_keterangan', label: 'Tugas Tambahan & Beban Kerja', width: '18%', align: 'left', key: 'keterangan' },
      ];
    } else if (preset === 'standar_5') {
      newCols = [
        { id: 'c_no', label: 'No', width: '5%', align: 'center', key: 'no' },
        { id: 'c_nama', label: 'Nama / NIP', width: '28%', align: 'left', key: 'nama' },
        { id: 'c_pangkat', label: 'Pangkat / Golongan', width: '15%', align: 'left', key: 'pangkatGol' },
        { id: 'c_tugas', label: 'Tugas Mengajar / Kelas Yang Diampu', width: '28%', align: 'left', key: 'tugas' },
        { id: 'c_keterangan', label: 'Tugas Tambahan & Beban Kerja', width: '24%', align: 'left', key: 'keterangan' },
      ];
    } else if (preset === 'detail_6') {
      newCols = [
        { id: 'c_no', label: 'No', width: '5%', align: 'center', key: 'no' },
        { id: 'c_nama', label: 'Nama / NIP', width: '25%', align: 'left', key: 'nama' },
        { id: 'c_pangkat', label: 'Pangkat / Golongan', width: '14%', align: 'left', key: 'pangkatGol' },
        { id: 'c_jabatan', label: 'Jabatan Pokok', width: '15%', align: 'left', key: 'jabatan' },
        { id: 'c_tugas', label: 'Mata Pelajaran / Rombel', width: '23%', align: 'left', key: 'tugas' },
        { id: 'c_keterangan', label: 'Beban Jam (JP) / Ket', width: '18%', align: 'left', key: 'keterangan' },
      ];
    } else if (preset === 'panitia_4') {
      newCols = [
        { id: 'c_no', label: 'No', width: '6%', align: 'center', key: 'no' },
        { id: 'c_nama', label: 'Nama / NIP', width: '32%', align: 'left', key: 'nama' },
        { id: 'c_jabatan', label: 'Jabatan Dalam Panitia', width: '24%', align: 'left', key: 'nipOrJabatan' },
        { id: 'c_tugas', label: 'Uraian Tugas & Tanggung Jawab', width: '38%', align: 'left', key: 'tugas' },
      ];
    } else if (preset === 'rombel_4') {
      newCols = [
        { id: 'c_no', label: 'No', width: '6%', align: 'center', key: 'no' },
        { id: 'c_tugas', label: 'Kelas / Rombel', width: '16%', align: 'center', key: 'tugas' },
        { id: 'c_nama', label: 'Nama Wali Kelas / NIP', width: '44%', align: 'left', key: 'nama' },
        { id: 'c_pangkat', label: 'Pangkat / Golongan', width: '34%', align: 'left', key: 'pangkatGol' },
      ];
    } else if (preset === 'sederhana_3') {
      newCols = [
        { id: 'c_no', label: 'No', width: '8%', align: 'center', key: 'no' },
        { id: 'c_nama', label: 'Nama / Uraian Rincian', width: '54%', align: 'left', key: 'nama' },
        { id: 'c_keterangan', label: 'Keterangan', width: '38%', align: 'left', key: 'keterangan' },
      ];
    }

    updateActiveLampiran({
      columns: newCols,
      tabelHeader: {
        col1: newCols[0]?.label || 'No',
        col2: newCols[1]?.label || '',
        col3: newCols[2]?.label || '',
        col4: newCols[3]?.label || '',
        col5: newCols[4]?.label || '',
      },
    });
  };

  // Helper Ubah Nilai Sel Baris Sesuai Kolom
  const handleUbahSelSkLampiran = (rowIdx: number, col: SkTableColumn, val: string) => {
    const currentRows = [...(currentActiveLampiran.tabel || [])];
    const targetRow = { ...currentRows[rowIdx] };
    const currentColsMap = { ...(targetRow.cols || {}) };
    currentColsMap[col.id] = val;
    targetRow.cols = currentColsMap;

    // Sinkronisasi otomatis ke properti baris
    if (col.key === 'no' || col.id === 'c_no' || /^(no|nomor)\.?$/i.test(col.label.trim())) {
      targetRow.no = val;
    } else if (col.key === 'nama' || col.id === 'c_nama' || /nama/i.test(col.label)) {
      targetRow.nama = val;
    } else if (col.key === 'pangkatGol' || col.id === 'c_pangkat' || (/pangkat|golongan/i.test(col.label) && !/jabatan/i.test(col.label))) {
      targetRow.pangkatGol = val;
      targetRow.nipOrJabatan = val;
    } else if (col.key === 'jabatan' || col.id === 'c_jabatan' || (/jabatan/i.test(col.label) && !/pangkat/i.test(col.label))) {
      targetRow.jabatan = val;
    } else if (col.key === 'nipOrJabatan') {
      targetRow.nipOrJabatan = val;
    } else if (col.key === 'tugas' || col.id === 'c_tugas' || /tugas|mapel|uraian/i.test(col.label)) {
      targetRow.tugas = val;
    } else if (col.key === 'keterangan' || col.id === 'c_keterangan' || /ket|keterangan|beban|jam|jp/i.test(col.label)) {
      targetRow.keterangan = val;
    }

    currentRows[rowIdx] = targetRow;
    updateActiveLampiran({ tabel: currentRows });
  };

  const handleTambahBarisSkLampiran = () => {
    const currentTabel = currentActiveLampiran.tabel || [];
    const currentCols = getActiveLampiranColumns(currentActiveLampiran);
    const rowCols: Record<string, string> = {};
    currentCols.forEach((c) => {
      if (c.id === 'c_no' || c.key === 'no' || /^(no|nomor)\.?$/i.test(c.label.trim())) {
        rowCols[c.id] = String(currentTabel.length + 1);
      } else {
        rowCols[c.id] = '';
      }
    });

    const newRow: SkLampiranRow = {
      id: String(Date.now() + Math.random()),
      no: String(currentTabel.length + 1),
      nama: '',
      nip: '',
      pangkatGol: '',
      jabatan: '',
      nipOrJabatan: '',
      tugas: '',
      keterangan: '',
      cols: rowCols,
    };
    updateActiveLampiran({ tabel: [...currentTabel, newRow] });
  };

  const handlePilihGuruKeSkLampiran = (guruId: string) => {
    const g = guruList.find((x) => x.id === guruId);
    if (!g) return;
    const currentTabel = currentActiveLampiran.tabel || [];
    const currentCols = getActiveLampiranColumns(currentActiveLampiran);
    const rowCols: Record<string, string> = {};

    const noVal = String(currentTabel.length + 1);
    const namaNipVal = g.nip ? `${g.nama}\nNIP. ${g.nip}` : `${g.nama}\n-`;
    const pangkatVal = g.pangkatGol || '-';
    const jabatanVal = g.jabatan || 'Guru';
    const tugasVal = g.jabatan.includes('Guru') ? `${g.jabatan}` : 'Tenaga Administrasi / Kependidikan';
    const ketVal = '24 Jam Tatap Muka';

    currentCols.forEach((c) => {
      if (c.id === 'c_no' || c.key === 'no' || /^(no|nomor)\.?$/i.test(c.label.trim())) {
        rowCols[c.id] = noVal;
      } else if (c.id === 'c_nama' || /nama.*nip|nip.*nama/i.test(c.label) || (c.key === 'nama' && /nip/i.test(c.label))) {
        rowCols[c.id] = namaNipVal;
      } else if (c.key === 'nama' || /nama/i.test(c.label)) {
        rowCols[c.id] = g.nama;
      } else if (c.id === 'c_pangkat' || c.key === 'pangkatGol' || (/pangkat|golongan/i.test(c.label) && !/jabatan/i.test(c.label))) {
        rowCols[c.id] = pangkatVal;
      } else if (c.id === 'c_jabatan' || c.key === 'jabatan' || (/jabatan/i.test(c.label) && !/pangkat/i.test(c.label))) {
        rowCols[c.id] = jabatanVal;
      } else if (/pangkat|gol/i.test(c.label) && /jabatan/i.test(c.label)) {
        rowCols[c.id] = `${pangkatVal} (${jabatanVal})`;
      } else if (c.id === 'c_tugas' || c.key === 'tugas' || /tugas|mapel|uraian/i.test(c.label)) {
        rowCols[c.id] = tugasVal;
      } else if (c.id === 'c_keterangan' || c.key === 'keterangan' || /ket|keterangan|beban|jam|jp/i.test(c.label)) {
        rowCols[c.id] = ketVal;
      } else {
        rowCols[c.id] = '';
      }
    });

    const newRow: SkLampiranRow = {
      id: String(Date.now() + Math.random()),
      no: noVal,
      nama: namaNipVal,
      nip: g.nip || '',
      pangkatGol: pangkatVal,
      jabatan: jabatanVal,
      nipOrJabatan: pangkatVal,
      tugas: tugasVal,
      keterangan: ketVal,
      cols: rowCols,
    };
    updateActiveLampiran({ tabel: [...currentTabel, newRow] });
  };

  const handleMuatSemuaGuruKeSkLampiran = () => {
    if (guruList.length === 0) return;
    const currentCols = getActiveLampiranColumns(currentActiveLampiran);
    const rows: SkLampiranRow[] = guruList.map((g, idx) => {
      const noVal = String(idx + 1);
      const namaNipVal = g.nip ? `${g.nama}\nNIP. ${g.nip}` : `${g.nama}\n-`;
      const pangkatVal = g.pangkatGol || '-';
      const jabatanVal = g.jabatan || 'Guru';
      const tugasVal = g.jabatan.includes('Guru') ? `${g.jabatan}` : 'Tenaga Administrasi Sekolah';
      const ketVal = '24 Jam / Tugas Terkait';

      const rowCols: Record<string, string> = {};
      currentCols.forEach((c) => {
        if (c.id === 'c_no' || c.key === 'no' || /^(no|nomor)\.?$/i.test(c.label.trim())) {
          rowCols[c.id] = noVal;
        } else if (c.id === 'c_nama' || /nama.*nip|nip.*nama/i.test(c.label) || (c.key === 'nama' && /nip/i.test(c.label))) {
          rowCols[c.id] = namaNipVal;
        } else if (c.key === 'nama' || /nama/i.test(c.label)) {
          rowCols[c.id] = g.nama;
        } else if (c.id === 'c_pangkat' || c.key === 'pangkatGol' || (/pangkat|golongan/i.test(c.label) && !/jabatan/i.test(c.label))) {
          rowCols[c.id] = pangkatVal;
        } else if (c.id === 'c_jabatan' || c.key === 'jabatan' || (/jabatan/i.test(c.label) && !/pangkat/i.test(c.label))) {
          rowCols[c.id] = jabatanVal;
        } else if (/pangkat|gol/i.test(c.label) && /jabatan/i.test(c.label)) {
          rowCols[c.id] = `${pangkatVal} (${jabatanVal})`;
        } else if (c.id === 'c_tugas' || c.key === 'tugas' || /tugas|mapel|uraian/i.test(c.label)) {
          rowCols[c.id] = tugasVal;
        } else if (c.id === 'c_keterangan' || c.key === 'keterangan' || /ket|keterangan|beban|jam|jp/i.test(c.label)) {
          rowCols[c.id] = ketVal;
        } else {
          rowCols[c.id] = '';
        }
      });

      return {
        id: String(Date.now() + idx),
        no: noVal,
        nama: namaNipVal,
        nip: g.nip || '',
        pangkatGol: pangkatVal,
        jabatan: jabatanVal,
        nipOrJabatan: pangkatVal,
        tugas: tugasVal,
        keterangan: ketVal,
        cols: rowCols,
      };
    });
    updateActiveLampiran({ tabel: rows });
  };

  const handleTemplatePanitiaSkLampiran = () => {
    const panitiaCols: SkTableColumn[] = [
      { id: 'c_no', label: 'No', width: '6%', align: 'center', key: 'no' },
      { id: 'c_nama', label: 'Nama Lengkap & Gelar', width: '30%', align: 'left', key: 'nama' },
      { id: 'c_jabatan', label: 'Kedudukan Dalam Panitia', width: '28%', align: 'left', key: 'nipOrJabatan' },
      { id: 'c_tugas', label: 'Uraian Tugas & Tanggung Jawab', width: '36%', align: 'left', key: 'tugas' },
    ];

    const panitiaRoles = [
      { peran: 'Penanggung Jawab', nama: sekolah.kepalaSekolah || 'Kepala Sekolah', ket: 'Kebijakan Umum & Pengarah' },
      { peran: 'Ketua Panitia', nama: guruList[0]?.nama || 'Guru Senior', ket: 'Koordinasi Pelaksanaan Kegiatan' },
      { peran: 'Sekretaris', nama: guruList[1]?.nama || 'Guru / Staf TU', ket: 'Administrasi & Notula Kegiatan' },
      { peran: 'Bendahara', nama: guruList[2]?.nama || 'Bendahara Sekolah', ket: 'Pengelolaan Anggaran & LPJ' },
      { peran: 'Seksi Acara & Kegiatan', nama: guruList[3]?.nama || 'Dewan Guru', ket: 'Penyusunan Jadwal & Rundown' },
      { peran: 'Seksi Perlengkapan & Tempat', nama: guruList[4]?.nama || 'Dewan Guru', ket: 'Sarana Prasarana & Tempat' },
      { peran: 'Seksi Konsumsi', nama: guruList[5]?.nama || 'Dewan Guru', ket: 'Akomodasi & Konsumsi Peserta' },
    ];
    const rows: SkLampiranRow[] = panitiaRoles.map((p, idx) => ({
      id: String(Date.now() + idx),
      no: String(idx + 1),
      nama: p.nama,
      nipOrJabatan: p.peran,
      tugas: `Pelaksana Seksi / Bagian ${p.peran} (${p.ket})`,
      keterangan: p.ket,
      cols: {
        c_no: String(idx + 1),
        c_nama: p.nama,
        c_jabatan: p.peran,
        c_tugas: `Pelaksana Seksi / Bagian ${p.peran} (${p.ket})`,
      },
    }));
    updateActiveLampiran({
      subjudul: 'SUSUNAN PANITIA PELAKSANA KEGIATAN SEKOLAH TAHUN 2026',
      columns: panitiaCols,
      tabelHeader: {
        col1: 'No',
        col2: 'Nama Lengkap & Gelar',
        col3: 'Kedudukan Dalam Panitia',
        col4: 'Uraian Tugas & Tanggung Jawab',
        col5: '',
      },
      tabel: rows,
    });
  };

  // Helper Konversi Butir Uraian Teks ke String isiTeks
  const serializeUraianListToText = (list: SkUraianItem[]): string => {
    return list
      .map((item) => {
        const header = item.judul && item.judul.trim() ? `[${item.judul.trim()}]\n` : '';
        const prefix = item.nomor && item.nomor.trim() ? `${item.nomor.trim()} ` : '';
        const body = (item.teks || '').trim();
        if (!body && !header) return '';
        return `${header}${prefix}${body}`.trim();
      })
      .filter((t) => t.length > 0)
      .join('\n\n');
  };

  // Helper Baca / Ekstraksi Butir Uraian Lampiran
  const getActiveLampiranUraianList = (lamp: SkLampiranItem): SkUraianItem[] => {
    if (Array.isArray(lamp.uraianList) && lamp.uraianList.length > 0) {
      return lamp.uraianList;
    }
    // Jika belum ada array uraianList tapi ada isiTeks, parsing otomatis paragraf
    if (lamp.isiTeks && lamp.isiTeks.trim().length > 0) {
      const blocks = lamp.isiTeks.split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);
      if (blocks.length > 0) {
        return blocks.map((b, idx) => {
          let judul = '';
          let rest = b;
          const judulMatch = rest.match(/^\[(.*?)\]\s*\n?(.*)$/s);
          if (judulMatch) {
            judul = judulMatch[1].trim();
            rest = judulMatch[2].trim();
          }
          const numMatch = rest.match(/^(\d+\.|\w+\.|\-|\*|\([0-9a-zA-Z]+\))\s+(.*)$/s);
          if (numMatch) {
            return {
              id: `u_${idx}_${Date.now()}`,
              nomor: numMatch[1],
              judul,
              teks: numMatch[2],
            };
          }
          return {
            id: `u_${idx}_${Date.now()}`,
            nomor: `${idx + 1}.`,
            judul,
            teks: rest,
          };
        });
      }
    }
    return [];
  };

  // Helper Tambah Butir Uraian Teks Baru
  const handleTambahUraianTeks = (tipe: 'angka' | 'huruf' | 'strip' | 'paragraf' = 'angka') => {
    const currentList = getActiveLampiranUraianList(currentActiveLampiran);
    let nextNomor = '';
    if (tipe === 'angka') {
      nextNomor = `${currentList.length + 1}.`;
    } else if (tipe === 'huruf') {
      const charCode = 97 + (currentList.length % 26);
      nextNomor = `${String.fromCharCode(charCode)}.`;
    } else if (tipe === 'strip') {
      nextNomor = '-';
    } else if (tipe === 'paragraf') {
      nextNomor = '';
    }

    const newItem: SkUraianItem = {
      id: `u_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      nomor: nextNomor,
      judul: '',
      teks: '',
    };
    const updatedList = [...currentList, newItem];
    const newIsiTeks = serializeUraianListToText(updatedList);
    updateActiveLampiran({
      uraianList: updatedList,
      isiTeks: newIsiTeks,
    });
  };

  // Helper Perbarui Butir Uraian Teks
  const handleUpdateUraianTeks = (id: string, patch: Partial<SkUraianItem>) => {
    const currentList = getActiveLampiranUraianList(currentActiveLampiran);
    const updatedList = currentList.map((item) => (item.id === id ? { ...item, ...patch } : item));
    const newIsiTeks = serializeUraianListToText(updatedList);
    updateActiveLampiran({
      uraianList: updatedList,
      isiTeks: newIsiTeks,
    });
  };

  // Helper Hapus Butir Uraian Teks
  const handleHapusUraianTeks = (id: string) => {
    const currentList = getActiveLampiranUraianList(currentActiveLampiran);
    const updatedList = currentList.filter((item) => item.id !== id);
    const newIsiTeks = serializeUraianListToText(updatedList);
    updateActiveLampiran({
      uraianList: updatedList,
      isiTeks: newIsiTeks,
    });
  };

  // Helper Geser Posisi Butir Uraian
  const handleGeserUraianTeks = (idx: number, direction: 'up' | 'down') => {
    const currentList = getActiveLampiranUraianList(currentActiveLampiran);
    const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= currentList.length) return;
    const updatedList = [...currentList];
    const temp = updatedList[idx];
    updatedList[idx] = updatedList[targetIdx];
    updatedList[targetIdx] = temp;
    const newIsiTeks = serializeUraianListToText(updatedList);
    updateActiveLampiran({
      uraianList: updatedList,
      isiTeks: newIsiTeks,
    });
  };

  // Helper Duplikat Butir Uraian
  const handleDuplikatUraianTeks = (idx: number) => {
    const currentList = getActiveLampiranUraianList(currentActiveLampiran);
    const target = currentList[idx];
    if (!target) return;
    const duplicated: SkUraianItem = {
      ...target,
      id: `u_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      nomor: target.nomor ? (target.nomor.match(/^\d+\.?$/) ? `${currentList.length + 1}.` : target.nomor) : '',
    };
    const updatedList = [...currentList];
    updatedList.splice(idx + 1, 0, duplicated);
    const newIsiTeks = serializeUraianListToText(updatedList);
    updateActiveLampiran({
      uraianList: updatedList,
      isiTeks: newIsiTeks,
    });
  };

  // Helper Terapkan Template Uraian SK
  const handleTerapkanTemplateUraian = (jenis: 'tugas' | 'ketentuan' | 'panitia') => {
    let templateItems: SkUraianItem[] = [];
    if (jenis === 'tugas') {
      templateItems = [
        { id: `u_1_${Date.now()}`, nomor: '1.', judul: 'Kewajiban Pokok Mengajar', teks: 'Melaksanakan proses belajar mengajar dan membimbing peserta didik sesuai jadwal kurikulum yang berlaku secara efektif dan disiplin.' },
        { id: `u_2_${Date.now()}`, nomor: '2.', judul: 'Perangkat Administrasi Pembelajaran', teks: 'Menyusun dan mempersiapkan perangkat administrasi pembelajaran (Alur Tujuan Pembelajaran / Silabus, Modul Ajar / RPP, dan Program Semester/Tahunan) sebelum pelaksanaan KBM dimulai.' },
        { id: `u_3_${Date.now()}`, nomor: '3.', judul: 'Evaluasi & Tindak Lanjut', teks: 'Melakukan evaluasi hasil belajar, analisis ketuntasan asesmen sumatif maupun formatif, serta menyelenggarakan kegiatan remedial dan pengayaan kepada peserta didik.' },
        { id: `u_4_${Date.now()}`, nomor: '4.', judul: 'Tugas Tambahan & Pelaporan', teks: 'Melaksanakan tugas tambahan yang diamanatkan dengan penuh tanggung jawab dan memberikan laporan pelaksanaan tugas secara tertulis kepada Kepala Sekolah pada akhir semester.' },
      ];
    } else if (jenis === 'ketentuan') {
      templateItems = [
        { id: `u_1_${Date.now()}`, nomor: '1.', judul: 'Keberlakuan Keputusan', teks: 'Keputusan ini mulai berlaku terhitung sejak tanggal ditetapkan sampai dengan berakhirnya tahun ajaran berjalan.' },
        { id: `u_2_${Date.now()}`, nomor: '2.', judul: 'Tanggung Jawab Individu', teks: 'Masing-masing pendidik dan tenaga kependidikan bertanggung jawab penuh atas pelaksanaan tugas pokok dan fungsi sebagaimana tercantum dalam lampiran ini.' },
        { id: `u_3_${Date.now()}`, nomor: '3.', judul: 'Beban Anggaran', teks: 'Segala biaya yang timbul sebagai akibat pelaksanaan keputusan ini dibebankan pada anggaran sekolah yang sah dan relevan (BOS/BOSP).' },
        { id: `u_4_${Date.now()}`, nomor: '4.', judul: 'Klausul Pembetulan', teks: 'Apabila di kemudian hari ternyata terdapat kekeliruan dalam penetapan keputusan ini, akan diadakan pembetulan dan perbaikan sebagaimana mestinya.' },
      ];
    } else if (jenis === 'panitia') {
      templateItems = [
        { id: `u_1_${Date.now()}`, nomor: '1.', judul: 'Tugas Pokok Panitia', teks: 'Merencanakan, mempersiapkan, mengoordinasikan, dan melaksanakan seluruh rangkaian kegiatan sesuai dengan petunjuk teknis yang telah disetujui.' },
        { id: `u_2_${Date.now()}`, nomor: '2.', judul: 'Koordinasi Lintas Seksi', teks: 'Setiap seksi kepanitiaan wajib melakukan koordinasi intensif dengan Ketua Panitia dan Penanggung Jawab demi kelancaran kegiatan.' },
        { id: `u_3_${Date.now()}`, nomor: '3.', judul: 'Laporan Pertanggungjawaban (LPJ)', teks: 'Panitia pelaksana berkewajiban menyusun dan menyerahkan laporan pertanggungjawaban (LPJ) administrasi dan keuangan paling lambat 14 (empat belas) hari kalender setelah kegiatan berakhir.' },
      ];
    }
    const newIsiTeks = serializeUraianListToText(templateItems);
    updateActiveLampiran({
      uraianList: templateItems,
      isiTeks: newIsiTeks,
    });
  };

  const openNewSurat = () => {
    setEditingId(null);
    const todayStr = new Date().toISOString().slice(0, 10);
    setTglSurat(todayStr);
    setJenisSurat('surat_tugas');

    // Penomoran otomatis langsung terisi tanpa harus membuka generator modal
    const auto = hitungNomorOtomatis('surat_tugas', todayStr);
    setNoSurat(auto.nomor);
    setKodeKlasifikasi(auto.kode);
    setNamaKlasifikasi(auto.nama);

    setTujuan('Dewan Guru SDN 1 Pekutatan');
    setPerihal('Surat Perintah Tugas Mengikuti Kegiatan Kedinasan');
    setStatus('Konsep');

    // Reset fields
    setIjinNamaGuru(guruList[0]?.nama || '');
    setIjinNipGuru(guruList[0]?.nip || '');
    setIjinPangkat(guruList[0]?.pangkatGol || '');
    setIjinJabatan(guruList[0]?.jabatan || 'Guru Kelas');
    setIjinAlasan('Upacara Adat / Yadnya di Pura');
    setIjinTglMulai(todayStr);
    setIjinTglSelesai(todayStr);
    setIjinTipeDurasi('satu_hari');
    setIjinGuruPengganti(guruList[1]?.nama || '');

    setKetJenisSubjek('siswa');
    setKetNama('');
    setKetNisnNip('');
    setKetKelasJabatan('');
    setKetTempatTglLahir('');
    setKetNamaOrtu('');
    setKetAlamat('');
    setKetKeperluan('Syarat Pencairan Beasiswa PIP');
    setKetSubjekList([]);
    const defaultSchoolName = formatNamaSekolahIsi(sekolah?.namaSekolah);
    setKetIntiSurat(
      `Adalah benar peserta didik yang terdaftar aktif pada ${defaultSchoolName} Tahun Ajaran 2026/2027 dan berkelakuan baik serta mentaati segala tata tertib sekolah.`
    );

    setUndHariTanggal('Senin, 14 September 2026');
    setUndWaktu('09.00 WITA - Selesai');
    setUndTempat('Ruang Pertemuan SDN 1 Pekutatan');
    setUndAgendaList(['Rapat Koordinasi Evaluasi Pembelajaran']);
    setUndCatatan('Dimohon hadir tepat waktu.');
    setUndKataPengantar(
      'Sehubungan dengan rencana pelaksanaan kegiatan dan evaluasi program pembelajaran sekolah, dengan ini kami mengharap kehadiran Bapak/Ibu/Saudara pada pertemuan dinas yang akan dilaksanakan pada:'
    );
    setUndKalimatPenutup(
      'Mengingat sangat pentingnya acara tersebut di atas, kami sangat mengharapkan kehadiran Bapak/Ibu tepat pada waktunya. Atas perhatian dan kerja samanya kami ucapkan terima kasih.'
    );
    setUndTujuanList(['Dewan Guru SDN 1 Pekutatan']);

    setSkTentang('PEMBAGIAN TUGAS GURU TAHUN AJARAN 2026/2027');
    setSkMenimbangList(defaultSkMenimbangList);
    setSkMengingatList(defaultSkMengingatList);
    setSkMemperhatikanList(defaultSkMemperhatikanList);
    setSkDiktumList([
      { id: '1', label: 'Kesatu', isi: 'Menugaskan dan memberlakukan keputusan ini sebagaimana terlampir dalam lampiran keputusan ini.' },
      { id: '2', label: 'Kedua', isi: 'Segala biaya yang timbul akibat pelaksanaan keputusan ini dibebankan pada anggaran yang sesuai.' },
      { id: '3', label: 'Ketiga', isi: 'Keputusan ini berlaku sejak tanggal ditetapkan, dengan ketentuan apabila terdapat kekeliruan di kemudian hari akan diadakan perbaikan sebagaimana mestinya.' },
    ]);
    setSkAdaLampiran(true);
    setSkLampiranKeterangan('1 (satu) Berkas');
    setSkLampiranNomor('');
    setSkLampiranTentang('');
    setSkLampiranList(defaultSkLampiranList);
    setSkActiveLampiranIndex(0);

    setSptTipePenerima('guru');
    setSptFormatPembuka('ttd_kepsek');
    setSptDasar('Surat Dinas Pendidikan Kepemudaan dan Olahraga Kab. Jembrana');
    setSptKeperluan('Mengikuti Workshop Peningkatan Mutu Pembelajaran');
    setSptTempat('Kecamatan Pekutatan');
    setSptTglMulai(todayStr);
    setSptTglSelesai(todayStr);
    setSptWaktu('08.30 WITA - Selesai');
    setSptPegawai(
      guruList.length > 0
        ? [{ nama: guruList[0].nama, nip: guruList[0].nip, pangkatGol: guruList[0].pangkatGol, jabatan: guruList[0].jabatan }]
        : []
    );
    setSptSiswa(
      siswaList.length > 0
        ? [
            {
              nama: siswaList[0].nama,
              nisn: siswaList[0].nisn || siswaList[0].nis || '-',
              kelas: siswaList[0].kelas || 'Kelas IV',
              sekolah: formatNamaSekolahIsi(sekolah.namaSekolah),
              keterangan: 'Peserta Kegiatan',
            },
          ]
        : []
    );

    // Default Surat Pengantar
    setSpSubJenis('dokumen');
    setSpTempatTujuan('Tempat');
    setSpTembusan('1. Yang bersangkutan\n2. Arsip');
    setSpKalimatPengantar('');
    setSpDaftarDokumen([
      {
        id: '1',
        uraian: 'Berkas Pengajuan Beasiswa S2 Guru a.n\n1. SITI SWAIBATUN, S.Pd.\nNIP. 19860203 201001 2 011',
        namaBerkas: 'Berkas Pengajuan Beasiswa S2 Guru',
        jumlah: '1 bendel',
        keterangan: 'Disampaikan dengan hormat sebagai permohonan dan atas perhatiannya disampaikan terima kasih',
      },
    ]);
    setSpKeperluanSiswa('Mengikuti Festival dan Lomba Seni Siswa Nasional (FLS2N) SD Tingkat Kecamatan Pekutatan Tahun 2026');
    setSpTempatKegiatanSiswa('Aula Korwil Kecamatan Pekutatan');
    setSpTglKegiatanSiswa(todayStr);
    setSpGuruPendamping(guruList[0]?.nama ? `${guruList[0].nama} (Guru Pembina)` : 'Guru Pembina SDN 1 Pekutatan');
    setSpDaftarSiswa(
      siswaList.length > 0
        ? [
            {
              id: '1',
              nama: siswaList[0].nama,
              nisn: siswaList[0].nisn || siswaList[0].nis || '-',
              kelas: siswaList[0].kelas || 'Kelas IV',
              jk: siswaList[0].jenisKelamin === 'Perempuan' ? 'P' : 'L',
              keterangan: 'Peserta Lomba Seni Tari',
            },
          ]
        : []
    );
    setSpKeperluanPtk('Pengusulan Berkas Kenaikan Pangkat Pendidik Periode Oktober 2026');
    setSpDaftarPtk(
      guruList.length > 0
        ? [
            {
              id: '1',
              nama: guruList[0].nama,
              nip: guruList[0].nip || guruList[0].nuptk || '-',
              pangkatGol: guruList[0].pangkatGol || '-',
              jabatan: guruList[0].jabatan || 'Guru Kelas',
              berkasKeterangan: '1 Berkas Portofolio Lengkap',
            },
          ]
        : []
    );

    // Default Surat Rekomendasi
    setRekSubJenis('siswa');
    const initSiswaItem: RekomendasiSiswaItem = siswaList.length > 0
      ? {
          id: '1',
          nama: siswaList[0].nama,
          nisn: siswaList[0].nisn || siswaList[0].nis || '',
          kelas: siswaList[0].kelas || 'Kelas IV',
          tempatTglLahir: (siswaList[0] as any).tempatTanggalLahir || (siswaList[0].tempatLahir ? `${siswaList[0].tempatLahir}, ${siswaList[0].tglLahir}` : 'Pekutatan, 12 Mei 2015'),
          namaOrtu: siswaList[0].namaOrtu || (siswaList[0] as any).namaOrangTua || 'I Wayan Sudarta',
          alamat: siswaList[0].alamat || 'Desa Pekutatan, Jembrana',
        }
      : {
          id: '1',
          nama: '',
          nisn: '',
          kelas: 'Kelas IV',
          tempatTglLahir: '',
          namaOrtu: '',
          alamat: '',
        };
    setRekDaftarSiswa([initSiswaItem]);
    setRekSiswaNama(initSiswaItem.nama);
    setRekSiswaNisn(initSiswaItem.nisn);
    setRekSiswaKelas(initSiswaItem.kelas);
    setRekSiswaTtl(initSiswaItem.tempatTglLahir || '');
    setRekSiswaOrtu(initSiswaItem.namaOrtu || '');
    setRekSiswaAlamat(initSiswaItem.alamat || '');
    setRekSiswaKeperluan('Penerimaan Bantuan Beasiswa Program Indonesia Pintar (PIP) Tahun 2026');
    setRekSiswaPertimbangan('');

    const initPtkItem: RekomendasiPtkItem = guruList.length > 0
      ? {
          id: '1',
          nama: guruList[0].nama,
          nip: guruList[0].nip || guruList[0].nuptk || '-',
          nuptk: guruList[0].nuptk || '-',
          pangkatGol: guruList[0].pangkatGol || '-',
          jabatan: guruList[0].jabatan || 'Guru Kelas',
          unitKerja: 'SD Negeri 1 Pekutatan',
        }
      : {
          id: '1',
          nama: '',
          nip: '',
          nuptk: '',
          pangkatGol: '',
          jabatan: 'Guru Kelas',
          unitKerja: 'SD Negeri 1 Pekutatan',
        };
    setRekDaftarPtk([initPtkItem]);
    setRekPtkNama(initPtkItem.nama);
    setRekPtkNip(initPtkItem.nip);
    setRekPtkNuptk(initPtkItem.nuptk || '-');
    setRekPtkPangkatGol(initPtkItem.pangkatGol);
    setRekPtkJabatan(initPtkItem.jabatan);
    setRekPtkUnitKerja(initPtkItem.unitKerja || 'SD Negeri 1 Pekutatan');
    setRekPtkKeperluan('Mengikuti Seleksi Program Pendidikan Profesi Guru (PPG) Guru Tertentu / Calon Guru Penggerak');
    setRekPtkPertimbangan('');
    setPermLampiran('-');
    setPermTempatTujuan('Tempat');
    setPermTujuanList(['']);
    setPermPembukaan(
      'Dengan hormat,\nSehubungan dengan pelaksanaan program kegiatan sekolah di SDN 1 Pekutatan Tahun Ajaran 2026/2027, bersama ini kami mengajukan permohonan kepada Bapak/Ibu agar berkenan untuk:'
    );
    setPermYangDimohon('');
    setPermSertakanKegiatan(false);
    setPermHariTanggal('');
    setPermWaktu('');
    setPermTempat('');
    setPermPenutup(
      'Demikian surat permohonan ini kami sampaikan. Atas perhatian, bantuan, dan kerja sama Bapak/Ibu kami ucapkan terima kasih.'
    );
    setEksternalKeterangan('');
    setEksternalTempatArsip('Ordner 2026 / Lemari A');
    setEksternalLampiranNama('');
    setEksternalLampiranUrl('');
    setEksternalLampiranUkuran('');
    setEksternalLampiranTipe('');

    setActiveFormWindow(null);
    setFormWindowError('');
    setManualDocNama('');
    setManualDocUrl('');
    setManualDocUkuran('');
    setManualDocTipe('');
    setManualLinkUrl('');
    setManualLokasiArsip(lokasiArsipOptions[0] || '');
    setManualKeterangan('');
    setCopiedNoSurat(false);

    setShowFormModal(true);
  };

  const openEditSurat = (sk: SuratKeluar) => {
    setEditingId(sk.id);
    setJenisSurat(sk.jenisSurat);
    setNoSurat(sk.noSurat);
    setKodeKlasifikasi(sk.kodeKlasifikasi);
    setNamaKlasifikasi(sk.namaKlasifikasi);
    setTglSurat(sk.tglSurat);
    setTujuan(sk.tujuan);
    setPerihal(sk.perihal);
    setStatus(sk.status);
    setFormWindowError('');

    const d = sk.dataKhusus || {};
    const isManualMode =
      d.modeInput === 'upload_dokumen' ||
      Boolean(d.isManualUpload) ||
      (sk.jenisSurat === 'surat_eksternal' && Boolean(sk.lampiranUrl || d.lampiranUrl));
    setActiveFormWindow(isManualMode ? 'upload_dokumen' : 'detail');

    const rawExistingUrl = sk.lampiranUrl || d.lampiranUrl || '';
    const existingIsHttpLink = /^https?:\/\//i.test(String(rawExistingUrl).trim());
    setManualDocNama(sk.lampiranNama || d.lampiranNama || '');
    setManualDocUrl(existingIsHttpLink ? '' : rawExistingUrl);
    setManualDocUkuran(sk.lampiranUkuran || d.lampiranUkuran || '');
    setManualDocTipe(sk.lampiranTipe || d.lampiranTipe || '');
    setManualLinkUrl(existingIsHttpLink ? String(rawExistingUrl).trim() : '');
    setManualLokasiArsip(sk.tempatArsip || d.tempatArsip || 'Ordner 2026 / Lemari A');
    setManualKeterangan(d.keteranganManual || d.keterangan || sk.isiSurat || '');
    if (sk.jenisSurat === 'surat_ijin_guru') {
      setIjinNamaGuru(d.namaGuru || '');
      setIjinNipGuru(d.nipGuru || '');
      setIjinPangkat(d.pangkatGol || '');
      setIjinJabatan(d.jabatan || '');
      setIjinAlasan(d.alasan || '');
      setIjinTglMulai(d.tglMulai || '');
      setIjinTglSelesai(d.tglSelesai || '');
      const isMultiple = Boolean(d.tglSelesai && d.tglMulai && d.tglSelesai !== d.tglMulai);
      setIjinTipeDurasi(isMultiple ? 'rentang' : 'satu_hari');
      setIjinGuruPengganti(d.guruPengganti || '');
    } else if (sk.jenisSurat === 'surat_keterangan') {
      const isGuru = d.jenisSubjek === 'guru';
      const defaultSchoolName = formatNamaSekolahIsi(sekolah?.namaSekolah);
      const defaultInti = isGuru
        ? `Adalah benar pendidik / tenaga kependidikan aktif pada ${defaultSchoolName} Tahun Ajaran 2026/2027 dan berkelakuan baik serta mentaati segala tata tertib sekolah.`
        : `Adalah benar peserta didik yang terdaftar aktif pada ${defaultSchoolName} Tahun Ajaran 2026/2027 dan berkelakuan baik serta mentaati segala tata tertib sekolah.`;

      setKetJenisSubjek(d.jenisSubjek || 'siswa');
      setKetNama(d.namaSubjek || '');
      setKetNisnNip(d.nisnNip || '');
      setKetKelasJabatan(d.kelasJabatan || '');
      setKetTempatTglLahir(d.tempatTglLahir || '');
      setKetNamaOrtu(d.namaOrtu || '');
      setKetAlamat(d.alamat || '');
      setKetKeperluan(d.keperluan || '');
      setKetIntiSurat(d.intiSurat || defaultInti);
      if (Array.isArray(d.subjekList) && d.subjekList.length > 0) {
        setKetSubjekList(d.subjekList);
      } else if (d.namaSubjek) {
        setKetSubjekList([
          {
            id: '1',
            nama: d.namaSubjek,
            nisnNip: d.nisnNip || '',
            kelasJabatan: d.kelasJabatan || '',
            tempatTglLahir: d.tempatTglLahir || '',
            namaOrtu: d.namaOrtu || '',
            alamat: d.alamat || '',
          },
        ]);
      } else {
        setKetSubjekList([]);
      }
    } else if (sk.jenisSurat === 'surat_undangan') {
      setUndHariTanggal(d.hariTanggal || '');
      setUndWaktu(d.waktu || '');
      setUndTempat(d.tempat || '');
      if (Array.isArray(d.agendaList) && d.agendaList.length > 0) {
        setUndAgendaList(d.agendaList);
      } else if (d.acara && stripRichTags(String(d.acara)).trim().length > 0) {
        const rawAcaraLines = String(d.acara)
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter((l) => stripRichTags(l).trim().length > 0);
        if (
          rawAcaraLines.length > 1 &&
          rawAcaraLines.every((l) => /^\d+[\.\)]\s+/.test(stripRichTags(l).trim()))
        ) {
          setUndAgendaList(rawAcaraLines.map((l) => l.replace(/^\d+[\.\)]\s+/, '').trim()));
        } else {
          setUndAgendaList([String(d.acara)]);
        }
      } else {
        setUndAgendaList(['']);
      }
      setUndCatatan(d.catatanTambahan || '');
      setUndKataPengantar(
        d.kataPengantar ||
          'Sehubungan dengan rencana pelaksanaan kegiatan dan evaluasi program pembelajaran sekolah, dengan ini kami mengharap kehadiran Bapak/Ibu/Saudara pada pertemuan dinas yang akan dilaksanakan pada:'
      );
      setUndKalimatPenutup(
        d.kalimatPenutup ||
          'Mengingat sangat pentingnya acara tersebut di atas, kami sangat mengharapkan kehadiran Bapak/Ibu tepat pada waktunya. Atas perhatian dan kerja samanya kami ucapkan terima kasih.'
      );
      if (Array.isArray(d.tujuanList) && d.tujuanList.length > 0) {
        setUndTujuanList(d.tujuanList);
      } else if (sk.tujuan) {
        const extracted = extractTujuanRecipients(sk.tujuan);
        setUndTujuanList(extracted.length > 0 ? extracted : [sk.tujuan]);
      } else {
        setUndTujuanList(['Dewan Guru SDN 1 Pekutatan']);
      }
    } else if (sk.jenisSurat === 'surat_keputusan') {
      setSkTentang(d.tentang || '');

      // Menimbang
      if (Array.isArray(d.menimbangList) && d.menimbangList.length > 0) {
        setSkMenimbangList(d.menimbangList);
      } else if (d.menimbang) {
        const lines = d.menimbang.split('\n').map((l: string) => l.trim()).filter(Boolean);
        if (lines.length > 0) {
          setSkMenimbangList(
            lines.map((l: string, i: number) => {
              const m = l.match(/^([a-z0-9]+[\.\)])\s*(.*)$/i);
              return {
                id: String(Date.now() + i),
                poin: m ? m[1] : `${String.fromCharCode(97 + i)}.`,
                isi: m ? m[2] : l,
              };
            })
          );
        } else {
          setSkMenimbangList(defaultSkMenimbangList);
        }
      } else {
        setSkMenimbangList(defaultSkMenimbangList);
      }

      // Mengingat
      if (Array.isArray(d.mengingatList) && d.mengingatList.length > 0) {
        setSkMengingatList(d.mengingatList);
      } else if (d.mengingat) {
        const lines = d.mengingat.split('\n').map((l: string) => l.trim()).filter(Boolean);
        if (lines.length > 0) {
          setSkMengingatList(
            lines.map((l: string, i: number) => {
              const m = l.match(/^([a-z0-9]+[\.\)])\s*(.*)$/i);
              return {
                id: String(Date.now() + i + 10),
                poin: m ? m[1] : `${i + 1}.`,
                isi: m ? m[2] : l,
              };
            })
          );
        } else {
          setSkMengingatList(defaultSkMengingatList);
        }
      } else {
        setSkMengingatList(defaultSkMengingatList);
      }

      // Memperhatikan
      if (Array.isArray(d.memperhatikanList) && d.memperhatikanList.length > 0) {
        setSkMemperhatikanList(d.memperhatikanList);
      } else if (d.memperhatikan) {
        const lines = d.memperhatikan.split('\n').map((l: string) => l.trim()).filter(Boolean);
        if (lines.length > 0) {
          setSkMemperhatikanList(
            lines.map((l: string, i: number) => {
              const m = l.match(/^([a-z0-9]+[\.\)])\s*(.*)$/i);
              return {
                id: String(Date.now() + i + 20),
                poin: m ? m[1] : `${i + 1}.`,
                isi: m ? m[2] : l,
              };
            })
          );
        } else {
          setSkMemperhatikanList(defaultSkMemperhatikanList);
        }
      } else {
        setSkMemperhatikanList([]);
      }

      if (Array.isArray(d.diktumList) && d.diktumList.length > 0) {
        setSkDiktumList(
          d.diktumList.map((item: any, idx: number) => ({
            ...item,
            label: formatDiktumLabel(item.label, idx),
          }))
        );
      } else {
        setSkDiktumList([
          { id: '1', label: 'Kesatu', isi: d.memutuskan || 'Menugaskan dan memberlakukan keputusan ini sebagaimana terlampir dalam lampiran keputusan ini.' },
          { id: '2', label: 'Kedua', isi: 'Segala biaya yang timbul akibat pelaksanaan keputusan ini dibebankan pada anggaran yang sesuai.' },
          { id: '3', label: 'Ketiga', isi: 'Keputusan ini berlaku sejak tanggal ditetapkan, dengan ketentuan apabila terdapat kekeliruan di kemudian hari akan diadakan perbaikan sebagaimana mestinya.' },
        ]);
      }

      // Lampiran SK (Multi-Lampiran)
      const hasLampiran = d.adaLampiran !== undefined
        ? Boolean(d.adaLampiran)
        : Boolean(
            (Array.isArray(d.lampiranList) && d.lampiranList.length > 0) ||
            (Array.isArray(d.lampiranTabel) && d.lampiranTabel.length > 0) ||
            d.lampiranIsiTeks ||
            d.lampiranSubjudul
          );
      setSkAdaLampiran(hasLampiran);
      setSkLampiranKeterangan(d.lampiranKeterangan || (hasLampiran ? '1 (satu) Berkas' : '-'));
      setSkLampiranNomor(d.lampiranNomor || '');
      setSkLampiranTentang(d.lampiranTentang || d.tentang || '');

      if (Array.isArray(d.lampiranList) && d.lampiranList.length > 0) {
        setSkLampiranList(d.lampiranList);
      } else {
        // Normalisasi format lampiran tunggal sebelumnya
        setSkLampiranList([
          {
            id: 'lampiran-1',
            label: 'LAMPIRAN I',
            subjudul: d.lampiranSubjudul || 'RINCIAN PEMBAGIAN TUGAS GURU DALAM PROSES BELAJAR MENGAJAR DAN TUGAS TAMBAHAN TAHUN AJARAN 2026/2027',
            pengantar: d.lampiranPengantar || '',
            mode: d.lampiranMode || (Array.isArray(d.lampiranTabel) && d.lampiranTabel.length > 0 ? 'tabel' : d.lampiranIsiTeks ? 'teks' : 'tabel'),
            tabelHeader: d.lampiranTabelHeader || {
              col1: 'No',
              col2: 'Nama / NIP',
              col3: 'Pangkat / Golongan / Jabatan',
              col4: 'Tugas Mengajar / Kelas Yang Diampu',
              col5: 'Tugas Tambahan & Beban Mengajar',
            },
            tabel: Array.isArray(d.lampiranTabel) ? d.lampiranTabel : defaultSkLampiranTabel,
            isiTeks: d.lampiranIsiTeks || '',
            catatan: d.lampiranCatatan || 'Keputusan pembagian tugas ini wajib dilaksanakan dengan penuh rasa tanggung jawab sejak tanggal ditetapkan.',
          },
        ]);
      }
      setSkActiveLampiranIndex(0);
    } else if (sk.jenisSurat === 'surat_tugas') {
      const isSiswaTarget = d.tipePenerima === 'siswa' || (Array.isArray(d.siswaDitugaskan) && d.siswaDitugaskan.length > 0 && (!d.pegawaiDitugaskan || d.pegawaiDitugaskan.length === 0));
      setSptTipePenerima(isSiswaTarget ? 'siswa' : 'guru');
      setSptFormatPembuka(d.formatPembuka || (d.dasarTugas ? 'dasar' : 'ttd_kepsek'));
      setSptDasar(d.dasarTugas || '');
      setSptKeperluan(d.tujuanTugas || '');
      setSptTempat(d.tempatTugas || '');
      setSptTglMulai(d.tglMulai || '');
      setSptTglSelesai(d.tglSelesai || '');
      setSptWaktu(d.waktu || '');
      setSptPegawai(d.pegawaiDitugaskan || []);
      setSptSiswa(d.siswaDitugaskan || []);
    } else if (sk.jenisSurat === 'surat_pengantar') {
      setSpSubJenis(d.subJenisPengantar || 'dokumen');
      setSpTempatTujuan(d.tempatTujuan || 'Tempat');
      setSpTembusan(d.tembusan !== undefined ? d.tembusan : '1. Yang bersangkutan\n2. Arsip');
      setSpKalimatPengantar(d.kalimatPengantar || '');
      setSpDaftarDokumen(
        Array.isArray(d.daftarDokumen) && d.daftarDokumen.length > 0
          ? d.daftarDokumen.map((doc: any, i: number) => ({
              id: doc.id || String(i + 1),
              uraian: doc.uraian || doc.namaBerkas || '',
              namaBerkas: doc.uraian || doc.namaBerkas || '',
              jumlah: doc.jumlah || '1 bendel',
              keterangan: doc.keterangan || 'Disampaikan dengan hormat sebagai permohonan dan atas perhatiannya disampaikan terima kasih',
            }))
          : [
              {
                id: '1',
                uraian: sk.perihal || 'Berkas Pengajuan Kedinasan',
                namaBerkas: sk.perihal || 'Berkas Pengajuan Kedinasan',
                jumlah: '1 bendel',
                keterangan: 'Disampaikan dengan hormat sebagai permohonan dan atas perhatiannya disampaikan terima kasih',
              },
            ]
      );
      setSpKeperluanSiswa(d.keperluan || '');
      setSpTempatKegiatanSiswa(d.tempatKegiatan || '');
      setSpTglKegiatanSiswa(d.tglKegiatan || '');
      setSpGuruPendamping(d.guruPendamping || '');
      setSpDaftarSiswa(Array.isArray(d.daftarSiswa) ? d.daftarSiswa : []);
      setSpKeperluanPtk(d.keperluan || '');
      setSpDaftarPtk(Array.isArray(d.daftarPtk) ? d.daftarPtk : []);
    } else if (sk.jenisSurat === 'surat_rekomendasi') {
      setRekSubJenis(d.subJenisRekomendasi || 'siswa');
      if (d.subJenisRekomendasi === 'ptk') {
        const loadedPtkList: RekomendasiPtkItem[] = Array.isArray(d.daftarPtk) && d.daftarPtk.length > 0
          ? d.daftarPtk
          : [
              {
                id: '1',
                nama: d.nama || '',
                nip: d.nip || '',
                nuptk: d.nuptk || '',
                pangkatGol: d.pangkatGol || '',
                jabatan: d.jabatan || '',
                unitKerja: d.unitKerja || 'SD Negeri 1 Pekutatan',
              },
            ];
        setRekDaftarPtk(loadedPtkList);
        setRekPtkNama(d.nama || loadedPtkList[0]?.nama || '');
        setRekPtkNip(d.nip || loadedPtkList[0]?.nip || '');
        setRekPtkNuptk(d.nuptk || loadedPtkList[0]?.nuptk || '');
        setRekPtkPangkatGol(d.pangkatGol || loadedPtkList[0]?.pangkatGol || '');
        setRekPtkJabatan(d.jabatan || loadedPtkList[0]?.jabatan || '');
        setRekPtkUnitKerja(d.unitKerja || loadedPtkList[0]?.unitKerja || 'SD Negeri 1 Pekutatan');
        setRekPtkKeperluan(d.keperluanRekomendasi || sk.perihal || '');
        setRekPtkPertimbangan(d.dasarPertimbangan || '');
      } else {
        const loadedSiswaList: RekomendasiSiswaItem[] = Array.isArray(d.daftarSiswa) && d.daftarSiswa.length > 0
          ? d.daftarSiswa
          : [
              {
                id: '1',
                nama: d.nama || '',
                nisn: d.nisn || '',
                kelas: d.kelas || '',
                tempatTglLahir: d.tempatTglLahir || '',
                namaOrtu: d.namaOrtu || '',
                alamat: d.alamat || '',
              },
            ];
        setRekDaftarSiswa(loadedSiswaList);
        setRekSiswaNama(d.nama || loadedSiswaList[0]?.nama || '');
        setRekSiswaNisn(d.nisn || loadedSiswaList[0]?.nisn || '');
        setRekSiswaKelas(d.kelas || loadedSiswaList[0]?.kelas || '');
        setRekSiswaTtl(d.tempatTglLahir || loadedSiswaList[0]?.tempatTglLahir || '');
        setRekSiswaOrtu(d.namaOrtu || loadedSiswaList[0]?.namaOrtu || '');
        setRekSiswaAlamat(d.alamat || loadedSiswaList[0]?.alamat || '');
        setRekSiswaKeperluan(d.keperluanRekomendasi || sk.perihal || '');
        setRekSiswaPertimbangan(d.dasarPertimbangan || '');
      }
    } else if (sk.jenisSurat === 'surat_permohonan') {
      setPermLampiran(d.lampiran || '-');
      setPermTempatTujuan(d.tempatTujuan || 'Tempat');
      if (Array.isArray(d.tujuanList) && d.tujuanList.length > 0) {
        setPermTujuanList(d.tujuanList);
      } else if (sk.tujuan) {
        const extracted = extractTujuanRecipients(sk.tujuan);
        setPermTujuanList(extracted.length > 0 ? extracted : [sk.tujuan]);
      } else {
        setPermTujuanList(['']);
      }
      setPermPembukaan(
        d.pembukaan ||
          'Dengan hormat,\nSehubungan dengan pelaksanaan program kegiatan sekolah di SDN 1 Pekutatan Tahun Ajaran 2026/2027, bersama ini kami mengajukan permohonan kepada Bapak/Ibu agar berkenan untuk:'
      );
      setPermYangDimohon(d.yangDimohon || '');
      const hasKegiatan = Boolean(
        d.sertakanKegiatan || d.hariTanggal || d.waktu || d.tempat
      );
      setPermSertakanKegiatan(hasKegiatan);
      setPermHariTanggal(d.hariTanggal || '');
      setPermWaktu(d.waktu || '');
      setPermTempat(d.tempat || '');
      setPermPenutup(
        d.penutup ||
          'Demikian surat permohonan ini kami sampaikan. Atas perhatian, bantuan, dan kerja sama Bapak/Ibu kami ucapkan terima kasih.'
      );
    } else if (sk.jenisSurat === 'surat_eksternal') {
      const d = sk.dataKhusus || {};
      setEksternalKeterangan(d.keterangan || sk.isiSurat || '');
      setEksternalTempatArsip(sk.tempatArsip || d.tempatArsip || 'Ordner 2026 / Lemari A');
      setEksternalLampiranNama(sk.lampiranNama || d.lampiranNama || '');
      setEksternalLampiranUrl(sk.lampiranUrl || d.lampiranUrl || '');
      setEksternalLampiranUkuran(sk.lampiranUkuran || d.lampiranUkuran || '');
      setEksternalLampiranTipe(sk.lampiranTipe || d.lampiranTipe || '');
    }

    setShowFormModal(true);
  };

  const handleSaveSurat = (e: React.FormEvent) => {
    e.preventDefault();

    if (!activeFormWindow) {
      setFormWindowError(
        'Silakan klik salah satu jendela pilihan terlebih dahulu: "Isi Detail Surat" atau "Upload Dokumen Surat".'
      );
      return;
    }

    if (activeFormWindow === 'upload_dokumen') {
      let finalLampiranNama = manualDocNama.trim();
      let finalLampiranUrl = manualDocUrl;
      let finalLampiranUkuran = manualDocUkuran;
      let finalLampiranTipe = manualDocTipe;

      if (!finalLampiranUrl && manualLinkUrl.trim()) {
        const normalizedLink = normalizeSafeHttpUrl(manualLinkUrl);
        if (!normalizedLink) {
          setFormWindowError(
            'Format Link URL dokumen tidak valid. Gunakan tautan yang diawali https:// atau http://'
          );
          return;
        }
        finalLampiranUrl = normalizedLink;
        finalLampiranNama = finalLampiranNama || 'Link Dokumen Surat';
        finalLampiranUkuran = 'Tautan URL';
        finalLampiranTipe = 'link';
      }

      const resolvedKepsek = resolveKepalaSekolahData(sekolah, guruList);
      const lokasiArsipFinal = manualLokasiArsip.trim();
      const ketFinal = manualKeterangan.trim();
      const labelKategoriMap: Record<JenisSuratKeluar, string> = {
        surat_ijin_guru: 'Surat Ijin Guru',
        surat_keterangan: 'Surat Keterangan',
        surat_undangan: 'Surat Undangan Dinas',
        surat_keputusan: 'Surat Keputusan (SK)',
        surat_tugas: 'Surat Tugas (SPT)',
        surat_pengantar: 'Surat Pengantar',
        surat_rekomendasi: 'Surat Rekomendasi',
        surat_permohonan: 'Surat Permohonan',
        surat_eksternal: 'Surat Lainnya',
      };
      const kategoriArsip = labelKategoriMap[jenisSurat] || 'Surat Keluar';

      const manualDataKhusus: Record<string, any> = {
        modeInput: 'upload_dokumen',
        isManualUpload: true,
        keteranganManual: ketFinal,
        keterangan: ketFinal,
        tempatArsip: lokasiArsipFinal,
        lampiranNama: finalLampiranNama,
        lampiranUkuran: finalLampiranUkuran,
        lampiranTipe: finalLampiranTipe,
        pangkatPenandatangan: resolvedKepsek.pangkat,
        pangkatKepalaSekolah: resolvedKepsek.pangkat,
      };

      const existingSurat = editingId ? suratKeluarList.find((s) => s.id === editingId) : undefined;
      if (existingSurat) {
        onUpdateSuratKeluar({
          ...existingSurat,
          jenisSurat,
          noSurat,
          kodeKlasifikasi,
          namaKlasifikasi,
          tglSurat,
          tujuan,
          perihal,
          isiSurat: ketFinal,
          dataKhusus: manualDataKhusus,
          tempatArsip: lokasiArsipFinal,
          lampiranNama: finalLampiranNama,
          lampiranUrl: finalLampiranUrl,
          lampiranUkuran: finalLampiranUkuran,
          lampiranTipe: finalLampiranTipe,
          status,
          penandatangan: resolvedKepsek.nama,
          nipPenandatangan: resolvedKepsek.nip,
          jabatanPenandatangan: resolvedKepsek.jabatan,
        });
      } else {
        onAddSuratKeluar({
          jenisSurat,
          noSurat,
          kodeKlasifikasi,
          namaKlasifikasi,
          tglSurat,
          tujuan,
          perihal,
          isiSurat: ketFinal,
          dataKhusus: manualDataKhusus,
          tempatArsip: lokasiArsipFinal,
          lampiranNama: finalLampiranNama,
          lampiranUrl: finalLampiranUrl,
          lampiranUkuran: finalLampiranUkuran,
          lampiranTipe: finalLampiranTipe,
          status,
          penandatangan: resolvedKepsek.nama,
          nipPenandatangan: resolvedKepsek.nip,
          jabatanPenandatangan: resolvedKepsek.jabatan,
        });
      }

      // Sinkron otomatis ke menu Arsip Surat Keluar (tanpa keterangan bawaan)
      const matchedArsip = arsipList.find(
        (a) =>
          a.noSurat.trim() === noSurat.trim() ||
          (existingSurat && a.noSurat.trim() === existingSurat.noSurat.trim())
      );

      if (matchedArsip && onUpdateArsip) {
        const cleanedExistingKet = LEGACY_AUTO_ARSIP_KETERANGAN_SET.has((matchedArsip.keterangan || '').trim())
          ? ''
          : matchedArsip.keterangan;
        onUpdateArsip({
          ...matchedArsip,
          noSurat,
          kodeKlasifikasi,
          perihal: stripRichTags(perihal),
          tujuan: stripRichTags(tujuan),
          tglSurat,
          lokasiFisik: lokasiArsipFinal,
          kategori: kategoriArsip,
          keterangan: ketFinal || cleanedExistingKet || '',
          lampiranNama: finalLampiranNama,
          lampiranUrl: finalLampiranUrl,
          lampiranUkuran: finalLampiranUkuran,
          lampiranTipe: finalLampiranTipe,
        });
      } else {
        onAddArsip({
          noSurat,
          kodeKlasifikasi,
          perihal: stripRichTags(perihal),
          tujuan: stripRichTags(tujuan),
          tglSurat,
          tglArsip: new Date().toISOString().slice(0, 10),
          lokasiFisik: lokasiArsipFinal,
          kategori: kategoriArsip,
          keterangan: ketFinal,
          lampiranNama: finalLampiranNama,
          lampiranUrl: finalLampiranUrl,
          lampiranUkuran: finalLampiranUkuran,
          lampiranTipe: finalLampiranTipe,
        });
      }

      setFormWindowError('');
      setShowFormModal(false);
      return;
    }

    let finalTujuan = tujuan;
    let finalPerihal = perihal;
    let dataKhusus: any = {};

    if (jenisSurat === 'surat_ijin_guru') {
      const finalTglSelesai = ijinTipeDurasi === 'satu_hari' ? ijinTglMulai : (ijinTglSelesai || ijinTglMulai);
      dataKhusus = {
        namaGuru: ijinNamaGuru,
        nipGuru: ijinNipGuru,
        pangkatGol: ijinPangkat,
        jabatan: ijinJabatan,
        alasan: ijinAlasan,
        tglMulai: ijinTglMulai,
        tglSelesai: finalTglSelesai,
        guruPengganti: (ijinGuruPengganti || '').trim(),
      };
      finalTujuan = tujuan?.trim() || `Kepala ${formatNamaSekolahIsi(sekolah.namaSekolah)}`;
      finalPerihal = 'Permohonan Izin Tidak Masuk Sekolah';
    } else if (jenisSurat === 'surat_keterangan') {
      const activeSubjekList =
        ketSubjekList.length > 0
          ? ketSubjekList
          : ketNama
          ? [
              {
                id: '1',
                nama: ketNama,
                nisnNip: ketNisnNip,
                kelasJabatan: ketKelasJabatan,
                tempatTglLahir: ketTempatTglLahir,
                namaOrtu: ketNamaOrtu,
                alamat: ketAlamat,
              },
            ]
          : [];

      dataKhusus = {
        jenisSubjek: ketJenisSubjek,
        namaSubjek: activeSubjekList[0]?.nama || ketNama,
        nisnNip: activeSubjekList[0]?.nisnNip || ketNisnNip,
        kelasJabatan: activeSubjekList[0]?.kelasJabatan || ketKelasJabatan,
        tempatTglLahir: activeSubjekList[0]?.tempatTglLahir || ketTempatTglLahir,
        namaOrtu: activeSubjekList[0]?.namaOrtu || ketNamaOrtu,
        alamat: activeSubjekList[0]?.alamat || ketAlamat,
        keperluan: ketKeperluan,
        intiSurat: ketIntiSurat,
        subjekList: activeSubjekList,
      };

      if (activeSubjekList.length > 0) {
        finalTujuan = activeSubjekList.map((s) => s.nama).join(', ');
      }
    } else if (jenisSurat === 'surat_undangan') {
      const cleanTujuan = undTujuanList.map((t) => t.trim()).filter(Boolean);
      const activeTujuanList = cleanTujuan.length > 0 ? cleanTujuan : [tujuan || 'Dewan Guru SDN 1 Pekutatan'];
      const cleanAgenda = undAgendaList
        .map((a) => a.trim())
        .filter((a) => stripRichTags(a).trim().length > 0);
      const serializedAcara =
        cleanAgenda.length === 0
          ? ''
          : cleanAgenda.length === 1
            ? cleanAgenda[0]
            : cleanAgenda.map((a, idx) => `${idx + 1}. ${a}`).join('\n');
      dataKhusus = {
        hariTanggal: undHariTanggal,
        waktu: undWaktu,
        tempat: undTempat,
        acara: serializedAcara,
        agendaList: cleanAgenda,
        catatanTambahan: undCatatan,
        kataPengantar: undKataPengantar,
        kalimatPenutup: undKalimatPenutup,
        tujuanList: activeTujuanList,
      };
      finalTujuan = activeTujuanList.length > 1
        ? activeTujuanList.map((t, idx) => `${idx + 1}. ${t}`).join('\n')
        : activeTujuanList[0];
    } else if (jenisSurat === 'surat_keputusan') {
      const menimbangText = skMenimbangList.map((item) => `${item.poin} ${item.isi}`).join('\n');
      const mengingatText = skMengingatList.map((item) => `${item.poin} ${item.isi}`).join('\n');
      const memperhatikanText = skMemperhatikanList.map((item) => `${item.poin} ${item.isi}`).join('\n');

      const formattedDiktumList = skDiktumList.map((item, idx) => ({
        ...item,
        label: formatDiktumLabel(item.label, idx),
      }));

      dataKhusus = {
        nomorSK: noSurat,
        tentang: skTentang,
        menimbang: menimbangText,
        menimbangList: skMenimbangList,
        mengingat: mengingatText,
        mengingatList: skMengingatList,
        memperhatikan: memperhatikanText,
        memperhatikanList: skMemperhatikanList,
        diktumList: formattedDiktumList,
        memutuskan: formattedDiktumList[0]?.isi || '',
        // ISIAN LAMPIRAN SK (MULTI-LAMPIRAN)
        adaLampiran: skAdaLampiran,
        lampiranKeterangan: skAdaLampiran ? skLampiranKeterangan : '',
        lampiranNomor: skLampiranNomor,
        lampiranTentang: skLampiranTentang || skTentang,
        lampiranList: skAdaLampiran ? skLampiranList : [],
        // Bidang warisan untuk kompatibilitas penuh:
        lampiranSubjudul: skLampiranList[0]?.subjudul || '',
        lampiranPengantar: skLampiranList[0]?.pengantar || '',
        lampiranMode: skLampiranList[0]?.mode || 'tabel',
        lampiranTabelHeader: skLampiranList[0]?.tabelHeader || {
          col1: 'No',
          col2: 'Nama / NIP',
          col3: 'Pangkat / Golongan / Jabatan',
          col4: 'Tugas Mengajar / Kelas Yang Diampu',
          col5: 'Tugas Tambahan & Beban Mengajar',
        },
        lampiranTabel: skAdaLampiran ? (skLampiranList[0]?.tabel || []) : [],
        lampiranIsiTeks: skAdaLampiran ? (skLampiranList[0]?.isiTeks || '') : '',
        lampiranCatatan: skAdaLampiran ? (skLampiranList[0]?.catatan || '') : '',
      };
    } else if (jenisSurat === 'surat_tugas') {
      dataKhusus = {
        tipePenerima: sptTipePenerima,
        formatPembuka: sptFormatPembuka,
        dasarTugas: sptDasar,
        tujuanTugas: sptKeperluan,
        tempatTugas: sptTempat,
        tglMulai: sptTglMulai,
        tglSelesai: sptTglSelesai,
        waktu: sptWaktu,
        pegawaiDitugaskan: sptTipePenerima === 'guru' ? sptPegawai : [],
        siswaDitugaskan: sptTipePenerima === 'siswa' ? sptSiswa : [],
      };
    } else if (jenisSurat === 'surat_pengantar') {
      if (spSubJenis === 'dokumen') {
        const doc0 = spDaftarDokumen[0] || {
          id: '1',
          uraian: perihal || 'Berkas Pengajuan Kedinasan',
          namaBerkas: perihal || 'Berkas Pengajuan Kedinasan',
          jumlah: '1 bendel',
          keterangan: 'Disampaikan dengan hormat sebagai permohonan dan atas perhatiannya disampaikan terima kasih',
        };
        const rawUraian = (doc0.uraian || doc0.namaBerkas || perihal || 'Berkas Pengajuan Kedinasan').trim();
        const docs = [
          {
            id: '1',
            uraian: rawUraian,
            namaBerkas: rawUraian,
            jumlah: (doc0.jumlah || '1 bendel').trim(),
            keterangan: (doc0.keterangan || 'Disampaikan dengan hormat sebagai permohonan dan atas perhatiannya disampaikan terima kasih').trim(),
          },
        ];
        dataKhusus = {
          subJenisPengantar: 'dokumen',
          tempatTujuan: spTempatTujuan || 'Tempat',
          tembusan: spTembusan || '1. Yang bersangkutan\n2. Arsip',
          kalimatPengantar: spKalimatPengantar || '',
          daftarDokumen: docs,
        };
      } else if (spSubJenis === 'siswa') {
        dataKhusus = {
          subJenisPengantar: 'siswa',
          keperluan: spKeperluanSiswa,
          tempatKegiatan: spTempatKegiatanSiswa,
          tglKegiatan: spTglKegiatanSiswa,
          guruPendamping: spGuruPendamping,
          daftarSiswa: spDaftarSiswa,
        };
      } else {
        dataKhusus = {
          subJenisPengantar: 'ptk',
          keperluan: spKeperluanPtk,
          daftarPtk: spDaftarPtk,
        };
      }
    } else if (jenisSurat === 'surat_rekomendasi') {
      if (rekSubJenis === 'siswa') {
        const cleanSiswaList = rekDaftarSiswa.filter((s) => s.nama && s.nama.trim() !== '');
        const finalSiswaList: RekomendasiSiswaItem[] =
          cleanSiswaList.length > 0
            ? cleanSiswaList
            : [
                {
                  id: '1',
                  nama: rekSiswaNama,
                  nisn: rekSiswaNisn,
                  kelas: rekSiswaKelas,
                  tempatTglLahir: rekSiswaTtl,
                  namaOrtu: rekSiswaOrtu,
                  alamat: rekSiswaAlamat,
                },
              ];

        dataKhusus = {
          subJenisRekomendasi: 'siswa',
          nama: finalSiswaList[0]?.nama || rekSiswaNama,
          nisn: finalSiswaList[0]?.nisn || rekSiswaNisn,
          kelas: finalSiswaList[0]?.kelas || rekSiswaKelas,
          tempatTglLahir: finalSiswaList[0]?.tempatTglLahir || rekSiswaTtl,
          namaOrtu: finalSiswaList[0]?.namaOrtu || rekSiswaOrtu,
          alamat: finalSiswaList[0]?.alamat || rekSiswaAlamat,
          keperluanRekomendasi: rekSiswaKeperluan,
          dasarPertimbangan: rekSiswaPertimbangan,
          daftarSiswa: finalSiswaList,
        };

        if (finalSiswaList.length > 1) {
          finalTujuan = finalSiswaList.map((s) => s.nama).join(', ');
        } else if (finalSiswaList[0]?.nama) {
          finalTujuan = finalSiswaList[0].nama;
        }
      } else {
        const cleanPtkList = rekDaftarPtk.filter((p) => p.nama && p.nama.trim() !== '');
        const finalPtkList: RekomendasiPtkItem[] =
          cleanPtkList.length > 0
            ? cleanPtkList
            : [
                {
                  id: '1',
                  nama: rekPtkNama,
                  nip: rekPtkNip,
                  nuptk: rekPtkNuptk,
                  pangkatGol: rekPtkPangkatGol,
                  jabatan: rekPtkJabatan,
                  unitKerja: rekPtkUnitKerja,
                },
              ];

        dataKhusus = {
          subJenisRekomendasi: 'ptk',
          nama: finalPtkList[0]?.nama || rekPtkNama,
          nip: finalPtkList[0]?.nip || rekPtkNip,
          nuptk: finalPtkList[0]?.nuptk || rekPtkNuptk,
          pangkatGol: finalPtkList[0]?.pangkatGol || rekPtkPangkatGol,
          jabatan: finalPtkList[0]?.jabatan || rekPtkJabatan,
          unitKerja: finalPtkList[0]?.unitKerja || rekPtkUnitKerja,
          keperluanRekomendasi: rekPtkKeperluan,
          dasarPertimbangan: rekPtkPertimbangan,
          daftarPtk: finalPtkList,
        };

        if (finalPtkList.length > 1) {
          finalTujuan = finalPtkList.map((p) => p.nama).join(', ');
        } else if (finalPtkList[0]?.nama) {
          finalTujuan = finalPtkList[0].nama;
        }
      }
    } else if (jenisSurat === 'surat_permohonan') {
      const cleanTujuan = permTujuanList.map((t) => t.trim()).filter(Boolean);
      const activeTujuanList = cleanTujuan.length > 0 ? cleanTujuan : (tujuan.trim() ? [tujuan.trim()] : []);
      if (activeTujuanList.length > 0) {
        finalTujuan =
          activeTujuanList.length > 1
            ? activeTujuanList.map((t, idx) => `${idx + 1}. ${t}`).join('\n')
            : activeTujuanList[0];
      }
      dataKhusus = {
        lampiran: permLampiran.trim() || '-',
        tempatTujuan: permTempatTujuan.trim() || 'Tempat',
        tujuanList: activeTujuanList,
        pembukaan: permPembukaan.trim(),
        yangDimohon: permYangDimohon.trim(),
        sertakanKegiatan: permSertakanKegiatan,
        hariTanggal: permSertakanKegiatan ? permHariTanggal.trim() : '',
        waktu: permSertakanKegiatan ? permWaktu.trim() : '',
        tempat: permSertakanKegiatan ? permTempat.trim() : '',
        penutup: permPenutup.trim(),
      };
    } else if (jenisSurat === 'surat_eksternal') {
      dataKhusus = {
        isEksternal: true,
        keterangan: eksternalKeterangan || '',
        tempatArsip: eksternalTempatArsip || '',
        lampiranNama: eksternalLampiranNama || '',
        lampiranUrl: '',
        lampiranUkuran: eksternalLampiranUkuran || '',
        lampiranTipe: eksternalLampiranTipe || '',
      };
    }

    const resolvedKepsek = resolveKepalaSekolahData(sekolah, guruList);
    const finalDataKhusus = {
      ...dataKhusus,
      modeInput: 'detail',
      pangkatPenandatangan: resolvedKepsek.pangkat,
      pangkatKepalaSekolah: resolvedKepsek.pangkat,
    };

    if (editingId) {
      const existing = suratKeluarList.find((s) => s.id === editingId);
      if (existing) {
        onUpdateSuratKeluar({
          ...existing,
          jenisSurat,
          noSurat,
          kodeKlasifikasi,
          namaKlasifikasi,
          tglSurat,
          tujuan: finalTujuan,
          perihal: finalPerihal,
          dataKhusus: finalDataKhusus,
          tempatArsip: jenisSurat === 'surat_eksternal' ? eksternalTempatArsip : existing.tempatArsip,
          lampiranNama: jenisSurat === 'surat_eksternal' ? (eksternalLampiranNama || '') : (existing.lampiranNama || ''),
          lampiranUrl: jenisSurat === 'surat_eksternal' ? (eksternalLampiranUrl || '') : (existing.lampiranUrl || ''),
          lampiranUkuran: jenisSurat === 'surat_eksternal' ? (eksternalLampiranUkuran || '') : (existing.lampiranUkuran || ''),
          lampiranTipe: jenisSurat === 'surat_eksternal' ? (eksternalLampiranTipe || '') : (existing.lampiranTipe || ''),
          status,
          penandatangan: resolvedKepsek.nama,
          nipPenandatangan: resolvedKepsek.nip,
          jabatanPenandatangan: resolvedKepsek.jabatan,
        });
      }
    } else {
      onAddSuratKeluar({
        jenisSurat,
        noSurat,
        kodeKlasifikasi,
        namaKlasifikasi,
        tglSurat,
        tujuan: finalTujuan,
        perihal: finalPerihal,
        dataKhusus: finalDataKhusus,
        tempatArsip: jenisSurat === 'surat_eksternal' ? eksternalTempatArsip : '',
        lampiranNama: jenisSurat === 'surat_eksternal' ? (eksternalLampiranNama || '') : '',
        lampiranUrl: jenisSurat === 'surat_eksternal' ? (eksternalLampiranUrl || '') : '',
        lampiranUkuran: jenisSurat === 'surat_eksternal' ? (eksternalLampiranUkuran || '') : '',
        lampiranTipe: jenisSurat === 'surat_eksternal' ? (eksternalLampiranTipe || '') : '',
        status,
        penandatangan: resolvedKepsek.nama,
        nipPenandatangan: resolvedKepsek.nip,
        jabatanPenandatangan: resolvedKepsek.jabatan,
      });
    }

    setShowFormModal(false);
  };

  const handleOpenArsipModal = (sk?: SuratKeluar, existingArsip?: ArsipSurat) => {
    if (existingArsip) {
      setEditingArsipId(existingArsip.id);
      setArsipNoSurat(existingArsip.noSurat);
      setArsipKode(existingArsip.kodeKlasifikasi);
      setArsipPerihal(existingArsip.perihal);
      setArsipTujuan(existingArsip.tujuan || '');
      setArsipTglSurat(existingArsip.tglSurat);
      setArsipTglArsip(existingArsip.tglArsip || new Date().toISOString().slice(0, 10));
      setArsipKategori(existingArsip.kategori || 'Surat Keluar');
      setArsipLokasi(existingArsip.lokasiFisik ?? '');
      setArsipKeterangan(
        LEGACY_AUTO_ARSIP_KETERANGAN_SET.has((existingArsip.keterangan || '').trim())
          ? ''
          : existingArsip.keterangan || ''
      );
      setArsipLampiranNama(existingArsip.lampiranNama || '');
      setArsipLampiranUrl(existingArsip.lampiranUrl || '');
      setArsipLampiranUkuran(existingArsip.lampiranUkuran || '');
      setArsipLampiranTipe(existingArsip.lampiranTipe || '');
    } else if (sk) {
      setEditingArsipId(null);
      setArsipNoSurat(sk.noSurat);
      setArsipKode(sk.kodeKlasifikasi);
      setArsipPerihal(stripRichTags(sk.perihal));
      setArsipTujuan(stripRichTags(sk.tujuan));
      setArsipTglSurat(sk.tglSurat);
      setArsipTglArsip(new Date().toISOString().slice(0, 10));
      setArsipKategori(sk.jenisSurat.replace(/_/g, ' ').toUpperCase());
      setArsipLokasi(sk.tempatArsip || lokasiArsipOptions[0] || '');
      setArsipKeterangan('Arsip resmi salinan SDN 1 Pekutatan');
      setArsipLampiranNama(sk.lampiranNama || '');
      setArsipLampiranUrl(sk.lampiranUrl || '');
      setArsipLampiranUkuran(sk.lampiranUkuran || '');
      setArsipLampiranTipe(sk.lampiranTipe || '');
    } else {
      setEditingArsipId(null);
      const today = new Date().toISOString().slice(0, 10);
      const targetYear = new Date(today).getFullYear();
      const nextSeq = getNextNomorUrut(suratKeluarList, arsipList, targetYear);
      const defaultKode = '400.3.5';
      const autoNo = generateNomorSurat(defaultKode, nextSeq, sekolah.kodeSuratSekolah || 'SDN1PKT', new Date());
      setArsipNoSurat(autoNo);
      setArsipKode(defaultKode);
      setArsipPerihal('');
      setArsipTujuan('');
      setArsipTglSurat(today);
      setArsipTglArsip(today);
      setArsipKategori('Surat Keluar');
      setArsipLokasi(lokasiArsipOptions[0] || '');
      setArsipKeterangan('');
      setArsipLampiranNama('');
      setArsipLampiranUrl('');
      setArsipLampiranUkuran('');
      setArsipLampiranTipe('');
    }
    setShowArsipModal(true);
  };

  const handleSaveArsip = (e: React.FormEvent) => {
    e.preventDefault();
    if (!arsipNoSurat || !arsipPerihal) {
      alert('Nomor surat dan perihal arsip wajib diisi!');
      return;
    }

    if (editingArsipId && onUpdateArsip) {
      const existing = arsipList.find((a) => a.id === editingArsipId);
      if (existing) {
        onUpdateArsip({
          ...existing,
          noSurat: arsipNoSurat,
          kodeKlasifikasi: arsipKode,
          perihal: arsipPerihal,
          tujuan: arsipTujuan,
          tglSurat: arsipTglSurat,
          tglArsip: arsipTglArsip,
          lokasiFisik: arsipLokasi,
          kategori: arsipKategori,
          keterangan: arsipKeterangan,
          lampiranNama: arsipLampiranNama || '',
          lampiranUrl: arsipLampiranUrl || '',
          lampiranUkuran: arsipLampiranUkuran || '',
          lampiranTipe: arsipLampiranTipe || '',
        });
      }
    } else {
      onAddArsip({
        noSurat: arsipNoSurat,
        kodeKlasifikasi: arsipKode,
        perihal: arsipPerihal,
        tujuan: arsipTujuan,
        tglSurat: arsipTglSurat,
        tglArsip: arsipTglArsip,
        lokasiFisik: arsipLokasi,
        kategori: arsipKategori,
        keterangan: arsipKeterangan,
        lampiranNama: arsipLampiranNama || '',
        lampiranUrl: arsipLampiranUrl || '',
        lampiranUkuran: arsipLampiranUkuran || '',
        lampiranTipe: arsipLampiranTipe || '',
      });
    }

    setShowArsipModal(false);
  };

  const filteredSuratKeluar = suratKeluarList
    .filter((sk) => {
      if (sk.jenisSurat === 'surat_ijin_guru') return false;

      const matchesSearch =
        sk.noSurat.toLowerCase().includes(searchTerm.toLowerCase()) ||
        stripRichTags(sk.perihal).toLowerCase().includes(searchTerm.toLowerCase()) ||
        stripRichTags(sk.tujuan).toLowerCase().includes(searchTerm.toLowerCase());

      const matchesJenis = filterJenis === 'Semua' || sk.jenisSurat === filterJenis;
      return matchesSearch && matchesJenis;
    })
    .sort(sortOrder === 'desc' ? compareSuratKeluarDesc : compareSuratKeluarAsc);

  const sortedArsipList = [...arsipList].sort(
    sortOrder === 'desc' ? compareSuratKeluarDesc : compareSuratKeluarAsc
  );

  return (
    <div className="space-y-6">
      {/* View Header & Sub-Tabs */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <Send className="w-5 h-5 text-emerald-700" />
            Manajemen Surat Keluar & Arsip
          </h1>
        </div>

        {/* Sub-tab switcher */}
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
          <button
            onClick={() => setActiveSubTab('buat_surat')}
            className={`px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-all flex items-center gap-1.5 ${
              activeSubTab === 'buat_surat'
                ? 'bg-white text-emerald-950 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <FileText className="w-4 h-4" />
            <span>a. Buat Surat Keluar</span>
          </button>
          <button
            onClick={() => setActiveSubTab('arsip_surat')}
            className={`px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-all flex items-center gap-1.5 ${
              activeSubTab === 'arsip_surat'
                ? 'bg-white text-indigo-950 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Archive className="w-4 h-4" />
            <span>b. Arsip Surat Keluar</span>
          </button>
        </div>
      </div>

      {activeSubTab === 'buat_surat' ? (
        /* SUB-TAB A: BUAT SURAT KELUAR */
        <div className="space-y-4">
          {/* Centered Top Action Buttons: BUAT SURAT KELUAR & Minta No Surat (Lebar & Center Point) */}
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 sm:gap-4 pt-2 pb-1 px-2 w-full max-w-xl sm:max-w-2xl mx-auto">
            <button
              onClick={openNewSurat}
              className="w-full sm:flex-1 py-4 sm:py-4.5 px-6 sm:px-8 bg-emerald-700 hover:bg-emerald-600 text-white font-extrabold text-base sm:text-lg rounded-2xl shadow-lg hover:shadow-xl transition-all flex items-center justify-center gap-3 active:scale-[0.99] cursor-pointer tracking-wide"
            >
              <Plus className="w-6 h-6 stroke-[2.5]" />
              <span>BUAT SURAT KELUAR</span>
            </button>

            <button
              onClick={() => onOpenAutoNumberModal()}
              className="w-full sm:w-auto py-4 sm:py-4.5 px-6 sm:px-8 bg-white hover:bg-slate-50 text-slate-800 hover:text-slate-900 border-2 border-slate-300 font-bold text-base sm:text-lg rounded-2xl shadow-md hover:shadow-lg transition-all flex items-center justify-center gap-2.5 active:scale-[0.99] cursor-pointer shrink-0"
              title="Minta Nomor Surat Permendagri No. 83 Tahun 2022"
            >
              <Sparkles className="w-5 h-5 sm:w-6 sm:h-6 text-amber-500" />
              <span>Minta No Surat</span>
            </button>
          </div>

          {/* Action Bar with Search & Filter */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-white p-3.5 rounded-xl border border-slate-200/80 shadow-xs">
            <div className="flex items-center gap-2 flex-1">
              <div className="relative flex-1 max-w-sm">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Cari nomor, perihal, tujuan..."
                  className="w-full text-xs sm:text-sm pl-9 pr-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-600 focus:outline-none"
                />
              </div>

              <select
                value={filterJenis}
                onChange={(e) => setFilterJenis(e.target.value)}
                className="text-xs border border-slate-300 rounded-lg px-2.5 py-2 focus:ring-2 focus:ring-emerald-600 focus:outline-none bg-white hidden md:block"
              >
                <option value="Semua">Semua Jenis Surat</option>
                <option value="surat_keterangan">Surat Keterangan</option>
                <option value="surat_undangan">Surat Undangan Dinas</option>
                <option value="surat_keputusan">Surat Keputusan (SK)</option>
                <option value="surat_tugas">Surat Tugas (SPT)</option>
                <option value="surat_pengantar">Surat Pengantar</option>
                <option value="surat_rekomendasi">Surat Rekomendasi</option>
                <option value="surat_permohonan">Surat Permohonan</option>
                <option value="surat_eksternal">Surat Lainnya</option>
              </select>

              <button
                type="button"
                onClick={() => setSortOrder((prev) => (prev === 'desc' ? 'asc' : 'desc'))}
                className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 transition-colors shrink-0 shadow-xs"
                title={
                  sortOrder === 'desc'
                    ? 'Urutan saat ini: Nomor urut tertinggi / surat terbaru di atas (Klik untuk membalik)'
                    : 'Urutan saat ini: Nomor urut terkecil / surat terlama di atas (Klik untuk membalik)'
                }
              >
                <ArrowUpDown className="w-3.5 h-3.5 text-emerald-600" />
                <span className="hidden sm:inline">
                  {sortOrder === 'desc' ? 'No. Tertinggi / Terbaru di Atas' : 'No. Terkecil / Terlama di Atas'}
                </span>
                <span className="sm:hidden">
                  {sortOrder === 'desc' ? 'Terbaru' : 'Terlama'}
                </span>
              </button>
            </div>
          </div>

          {/* List of Surat Keluar */}
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-[11px] sm:text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold text-[10.5px] uppercase tracking-wider">
                    <th className="py-2.5 px-3 w-10 text-center">No</th>
                    <th
                      className="py-2.5 px-3 cursor-pointer hover:bg-slate-100 transition-colors select-none"
                      onClick={() => setSortOrder((prev) => (prev === 'desc' ? 'asc' : 'desc'))}
                      title="Klik untuk mengubah urutan nomor urut surat"
                    >
                      <div className="flex items-center gap-1.5">
                        <span>Jenis & Nomor Surat</span>
                        <ArrowUpDown className="w-3 h-3 text-emerald-700" />
                        <span className="text-[9.5px] font-normal text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded">
                          {sortOrder === 'desc' ? 'Terbaru' : 'Terlama'}
                        </span>
                      </div>
                    </th>
                    <th className="py-2.5 px-3">Perihal & Tujuan</th>
                    <th className="py-2.5 px-3">Tgl Surat</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3 text-center w-40">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredSuratKeluar.map((sk, idx) => {
                    const labelJenisMap: Record<JenisSuratKeluar, string> = {
                      surat_ijin_guru: 'Surat Ijin Guru',
                      surat_keterangan: 'Surat Keterangan',
                      surat_undangan: 'Surat Undangan Dinas',
                      surat_keputusan: 'Surat Keputusan (SK)',
                      surat_tugas: 'Surat Tugas (SPT)',
                      surat_pengantar: 'Surat Pengantar',
                      surat_rekomendasi: 'Surat Rekomendasi',
                      surat_permohonan: 'Surat Permohonan',
                      surat_eksternal: 'Surat Lainnya',
                    };

                    const isEksternal = sk.jenisSurat === 'surat_eksternal';

                    return (
                      <tr key={sk.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-2.5 px-3 text-center font-medium text-slate-400">
                          {idx + 1}
                        </td>
                        <td className="py-2.5 px-3">
                          <span
                            className={`text-[9.5px] font-bold px-1.5 py-0.5 rounded-md border flex items-center gap-1 w-max ${
                              isEksternal
                                ? 'bg-indigo-100 text-indigo-900 border-indigo-200'
                                : 'bg-emerald-100 text-emerald-800 border-emerald-200'
                            }`}
                          >
                            {isEksternal && <ExternalLink className="w-2.5 h-2.5" />}
                            <span>{labelJenisMap[sk.jenisSurat] || sk.jenisSurat}</span>
                            {sk.jenisSurat === 'surat_tugas' && (
                              <span className="text-[9px] font-medium text-emerald-800 bg-white/70 px-1 py-0.2 rounded border border-emerald-300">
                                {sk.dataKhusus?.tipePenerima === 'siswa' || (Array.isArray(sk.dataKhusus?.siswaDitugaskan) && sk.dataKhusus?.siswaDitugaskan.length > 0) ? 'Siswa' : 'Guru'}
                              </span>
                            )}
                            {sk.jenisSurat === 'surat_keputusan' && Boolean(
                              (Array.isArray(sk.dataKhusus?.lampiranList) && sk.dataKhusus.lampiranList.length > 0) ||
                              sk.dataKhusus?.adaLampiran ||
                              (Array.isArray(sk.dataKhusus?.lampiranTabel) && sk.dataKhusus?.lampiranTabel.length > 0) ||
                              sk.dataKhusus?.lampiranIsiTeks
                            ) && (
                              <span className="text-[9px] font-medium text-emerald-900 bg-emerald-200/80 px-1 py-0.2 rounded border border-emerald-300 flex items-center gap-0.5" title="Memiliki Lembar Lampiran SK">
                                <Paperclip className="w-2.5 h-2.5" />
                                <span>{Array.isArray(sk.dataKhusus?.lampiranList) && sk.dataKhusus.lampiranList.length > 1 ? `${sk.dataKhusus.lampiranList.length} Lampiran` : 'Terlampir'}</span>
                              </span>
                            )}
                            {sk.dataKhusus?.modeInput === 'upload_dokumen' && (
                              <span className="text-[9px] font-semibold text-indigo-800 bg-indigo-50 px-1.5 py-0.2 rounded border border-indigo-200">
                                Manual • Terarsip
                              </span>
                            )}
                          </span>
                          <span className="font-mono text-[11px] font-bold text-slate-900 block mt-0.5">
                            {sk.noSurat}
                          </span>
                          <span className="text-[10px] text-slate-400">
                            Klasifikasi: {sk.kodeKlasifikasi}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 max-w-xs">
                          <p className="font-semibold text-slate-900 leading-snug text-[11.5px]">
                            {stripRichTags(sk.perihal)}
                          </p>
                          <p className="text-[11px] text-slate-600 mt-0.5">
                            Tujuan: <span className="font-medium text-slate-800 whitespace-pre-line">{stripRichTags(sk.tujuan) || '-'}</span>
                          </p>
                          {(sk.tempatArsip || sk.dataKhusus?.tempatArsip) && (
                            <p className="text-[10px] text-slate-500 mt-0.5 flex items-center gap-1 font-medium">
                              <Archive className="w-3 h-3 text-emerald-700 shrink-0" />
                              <span>Arsip: {sk.tempatArsip || sk.dataKhusus?.tempatArsip}</span>
                            </p>
                          )}
                          {(sk.lampiranUrl || sk.dataKhusus?.lampiranUrl) && (
                            <p className="text-[10px] text-indigo-700 mt-0.5 flex items-center gap-1 font-medium">
                              <Paperclip className="w-3 h-3 text-indigo-600 shrink-0" />
                              <button
                                type="button"
                                onClick={() =>
                                  setPreviewAttachmentTarget({
                                    title: sk.noSurat || sk.lampiranNama || sk.dataKhusus?.lampiranNama || 'Lampiran Surat Keluar',
                                    subtitle: sk.perihal || undefined,
                                    fileName: sk.lampiranNama || sk.dataKhusus?.lampiranNama || 'Berkas',
                                    fileUrl: sk.lampiranUrl || sk.dataKhusus?.lampiranUrl,
                                    fileType: sk.lampiranTipe || sk.dataKhusus?.lampiranTipe,
                                    fileSize: sk.lampiranUkuran || sk.dataKhusus?.lampiranUkuran,
                                  })
                                }
                                className="underline hover:text-indigo-900 truncate max-w-[170px] cursor-pointer"
                                title="Pratinjau berkas lampiran"
                              >
                                {sk.lampiranNama || sk.dataKhusus?.lampiranNama || 'Berkas Terlampir'}
                              </button>
                            </p>
                          )}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap text-[11px] text-slate-600">
                          {formatTanggalIndonesia(sk.tglSurat)}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span
                            className={`text-[9.5px] font-bold px-2 py-0.5 rounded-full ${
                              sk.status === 'Terkirim'
                                ? 'bg-emerald-100 text-emerald-800'
                                : sk.status === 'Disetujui'
                                ? 'bg-blue-100 text-blue-800'
                                : sk.status === 'Diarsipkan'
                                ? 'bg-indigo-100 text-indigo-800'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {sk.status}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-center whitespace-nowrap">
                          <div className="flex items-center justify-center gap-1">
                            {/* Tombol Lihat & Cetak Word/PDF */}
                            <button
                              onClick={() => onPreviewSurat(sk)}
                              className="p-1 text-blue-700 hover:bg-blue-50 rounded-md transition-colors"
                              title="Lihat Pratinjau & Cetak PDF"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>

                            {/* Tombol Export MS Word (Dengan pilihan Tempel TTD & Cap) */}
                            <button
                              onClick={() => {
                                setWordTempelTtd(false);
                                setWordTempelCap(false);
                                setWordPaperSize('A4');
                                setDownloadWordTarget(sk);
                              }}
                              className="p-1 text-emerald-700 hover:bg-emerald-50 rounded-md transition-colors cursor-pointer"
                              title="Download MS Word (.doc)"
                            >
                              <FileSpreadsheet className="w-3.5 h-3.5" />
                            </button>

                            {/* Tombol Arsipkan */}
                            <button
                              onClick={() => handleOpenArsipModal(sk)}
                              className="p-1 text-indigo-700 hover:bg-indigo-50 rounded-md transition-colors"
                              title="Simpan ke Arsip Surat Keluar"
                            >
                              <Archive className="w-3.5 h-3.5" />
                            </button>

                            {/* Tombol Edit */}
                            <button
                              onClick={() => openEditSurat(sk)}
                              className="p-1 text-slate-600 hover:bg-slate-100 rounded-md transition-colors"
                              title="Edit Surat"
                            >
                              <Edit className="w-3.5 h-3.5" />
                            </button>

                            {/* Tombol Hapus */}
                            <button
                              onClick={() => {
                                setDeleteConfirm({
                                  type: 'surat',
                                  id: sk.id,
                                  noSurat: sk.noSurat || stripRichTags(sk.perihal),
                                });
                              }}
                              className="p-1 text-rose-600 hover:bg-rose-50 rounded-md transition-colors"
                              title="Hapus Surat"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}

                  {filteredSuratKeluar.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-xs text-slate-400">
                        Belum ada data surat keluar yang dibuat.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        /* SUB-TAB B: ARSIP SURAT KELUAR */
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between bg-white p-4 rounded-xl border border-slate-200/80 shadow-xs gap-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Daftar Arsip Fisik & Digital Surat Keluar
              </h2>
              <p className="text-xs text-slate-500">
                Pencatatan penataan fisik di lemari, rak, box ordner, serta data ringkas dokumen
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
              <button
                type="button"
                onClick={() => {
                  setLokasiManageError('');
                  setEditingLokasiOld(null);
                  setShowManageLokasiModal(true);
                }}
                className="px-3.5 py-2 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 font-semibold text-xs sm:text-sm rounded-xl shadow-2xs flex items-center gap-1.5 transition-colors cursor-pointer"
                title="Tambah, ubah, atau hapus daftar nama lokasi fisik penyimpanan arsip"
              >
                <Settings2 className="w-4 h-4 text-amber-700" />
                <span>Kelola Lokasi Fisik ({lokasiArsipOptions.length})</span>
              </button>
              <button
                onClick={() => handleOpenArsipModal()}
                className="px-4 py-2 bg-indigo-700 hover:bg-indigo-600 text-white font-semibold text-xs sm:text-sm rounded-xl shadow-xs flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Tambah Arsip Baru</span>
              </button>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-[11px] sm:text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold text-[10.5px] uppercase tracking-wider">
                    <th className="py-2.5 px-3 w-10 text-center">No</th>
                    <th
                      className="py-2.5 px-3 cursor-pointer hover:bg-slate-100 transition-colors select-none"
                      onClick={() => setSortOrder((prev) => (prev === 'desc' ? 'asc' : 'desc'))}
                      title="Klik untuk mengubah urutan arsip surat keluar"
                    >
                      <div className="flex items-center gap-1.5">
                        <span>Nomor & Kode Arsip</span>
                        <ArrowUpDown className="w-3 h-3 text-indigo-700" />
                        <span className="text-[9.5px] font-normal text-indigo-700 bg-indigo-50 border border-indigo-200 px-1.5 py-0.5 rounded">
                          {sortOrder === 'desc' ? 'Terbaru' : 'Terlama'}
                        </span>
                      </div>
                    </th>
                    <th className="py-2.5 px-3">Perihal & Tujuan</th>
                    <th className="py-2.5 px-3">Tgl Surat & Arsip</th>
                    <th className="py-2.5 px-3">Lokasi Fisik (Rak/Box)</th>
                    <th className="py-2.5 px-3 text-center w-20">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {sortedArsipList.map((ar, idx) => (
                    <tr key={ar.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-2.5 px-3 text-center font-medium text-slate-400">
                        {idx + 1}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-mono text-[11px] font-bold text-indigo-950">
                            {ar.noSurat}
                          </span>
                          {(() => {
                            const seq = extractNomorUrut(ar.noSurat);
                            return seq !== null ? (
                              <span className="text-[9.5px] bg-indigo-50 text-indigo-700 font-bold px-1.5 py-0.5 rounded border border-indigo-200 font-mono">
                                Urut #{formatNomorUrut(seq)}
                              </span>
                            ) : null;
                          })()}
                        </div>
                        <span className="text-[10px] bg-slate-100 px-1.5 py-0.5 rounded text-slate-600 font-mono inline-block mt-0.5">
                          Kode: {ar.kodeKlasifikasi}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 max-w-xs">
                        <p className="font-semibold text-slate-900 leading-snug text-[11.5px]">
                          {stripRichTags(ar.perihal)}
                        </p>
                        <p className="text-[11px] text-slate-600 mt-0.5">
                          Tujuan: <span className="font-medium">{stripRichTags(ar.tujuan) || '-'}</span>
                        </p>
                        {ar.keterangan && !LEGACY_AUTO_ARSIP_KETERANGAN_SET.has(ar.keterangan.trim()) && (
                          <p className="text-[10px] text-slate-500 italic mt-0.5">
                            {ar.keterangan}
                          </p>
                        )}
                        {/* Dokumen Lampiran Arsip */}
                        {ar.lampiranUrl ? (
                          <div className="mt-1 flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                setPreviewAttachmentTarget({
                                  title: ar.noSurat || ar.lampiranNama || 'Dokumen Arsip',
                                  subtitle: ar.perihal || undefined,
                                  fileName: ar.lampiranNama || 'Dokumen_Arsip',
                                  fileUrl: ar.lampiranUrl!,
                                  fileType: ar.lampiranTipe,
                                  fileSize: ar.lampiranUkuran,
                                })
                              }
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-indigo-50 border border-indigo-200 text-indigo-900 text-[10px] font-semibold hover:bg-indigo-100 transition-colors cursor-pointer"
                              title="Pratinjau / Unduh Dokumen Arsip"
                            >
                              <Paperclip className="w-3 h-3 text-indigo-700" />
                              <span className="truncate max-w-[130px] sm:max-w-[170px]">{ar.lampiranNama || 'Dokumen Terlampir'}</span>
                              <Eye className="w-3 h-3 text-indigo-600" />
                            </button>
                          </div>
                        ) : (
                          <div className="mt-1">
                            <label className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-50 border border-slate-200 text-slate-600 hover:text-indigo-900 hover:border-indigo-300 hover:bg-indigo-50/50 text-[9.5px] font-medium transition-colors cursor-pointer">
                              <Upload className="w-2.5 h-2.5 text-slate-400" />
                              <span>Upload Dokumen</span>
                              <input
                                type="file"
                                accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,.webp"
                                className="hidden"
                                onChange={async (e) => {
                                  const file = e.target.files?.[0];
                                  if (!file || !onUpdateArsip) return;
                                  try {
                                    const res = await readFileAsDataUrl(file);
                                    onUpdateArsip({
                                      ...ar,
                                      lampiranNama: res.name,
                                      lampiranUrl: res.url,
                                      lampiranUkuran: res.size,
                                      lampiranTipe: res.type,
                                    });
                                  } catch (err: any) {
                                    alert(err.message || 'Gagal membaca file');
                                  } finally {
                                    e.target.value = '';
                                  }
                                }}
                              />
                            </label>
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap text-[11px] text-slate-600">
                        <div>Surat: {formatTanggalIndonesia(ar.tglSurat)}</div>
                        <div className="text-[10px] text-indigo-700 font-medium mt-0.5">
                          Diarsip: {formatTanggalIndonesia(ar.tglArsip)}
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        {ar.lokasiFisik && ar.lokasiFisik.trim() ? (
                          <span className="inline-block bg-amber-50 text-amber-900 border border-amber-200 px-2 py-0.5 rounded-md text-[10.5px] font-medium">
                            {ar.lokasiFisik}
                          </span>
                        ) : (
                          <span className="text-[10.5px] text-slate-400 italic">Belum ditentukan</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-center whitespace-nowrap">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleOpenArsipModal(undefined, ar)}
                            className="p-1 text-indigo-700 hover:bg-indigo-50 rounded-md transition-colors cursor-pointer"
                            title="Edit Data Arsip"
                          >
                            <Edit className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setDeleteConfirm({
                                type: 'arsip',
                                id: ar.id,
                                noSurat: ar.noSurat || stripRichTags(ar.perihal),
                              });
                            }}
                            className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                            title="Hapus Arsip"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}

                  {arsipList.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-xs text-slate-400">
                        Belum ada surat yang diarsipkan.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* MODAL FORM: BUAT / EDIT SURAT KELUAR (5 FORMAT DINAS RESMI) */}
      {showFormModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-3 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-[96vw] max-w-[96vw] min-h-[88vh] overflow-hidden flex flex-col max-h-[95vh]">
            {/* Modal Header */}
            <div className="bg-emerald-950 px-6 sm:px-8 py-5 text-white flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Send className="w-5 h-5 text-emerald-400" />
                <div>
                  <h2 className="text-base sm:text-lg font-bold">
                    {editingId ? 'Edit Surat Keluar' : 'Buat Surat Keluar Baru'}
                  </h2>
                  <p className="text-xs text-emerald-200">
                    Format resmi kedinasan sekolah siap cetak Word (.doc) & PDF
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowFormModal(false)}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Form Body */}
            <form onSubmit={handleSaveSurat} className="p-6 sm:p-8 overflow-y-auto flex-1 space-y-5 text-sm">
              {/* Selector Jenis Surat */}
              <div className="p-4 bg-emerald-50/70 border border-emerald-200 rounded-xl space-y-2.5">
                <label className="block font-bold text-emerald-950 text-xs sm:text-sm uppercase tracking-wide">
                  Pilih Format Surat yang Ingin Dibuat:
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {[
                    { id: 'surat_keterangan', label: '1. Surat Keterangan' },
                    { id: 'surat_undangan', label: '2. Surat Undangan Dinas' },
                    { id: 'surat_keputusan', label: '3. Surat Keputusan (SK)' },
                    { id: 'surat_tugas', label: '4. Surat Perintah Tugas (SPT)' },
                    { id: 'surat_pengantar', label: '5. Surat Pengantar' },
                    { id: 'surat_rekomendasi', label: '6. Surat Rekomendasi' },
                    { id: 'surat_permohonan', label: '7. Surat Permohonan' },
                    { id: 'surat_eksternal', label: '8. Surat Lainnya' },
                  ].map((fmt) => (
                    <button
                      type="button"
                      key={fmt.id}
                      onClick={() => {
                        const newJenis = fmt.id as JenisSuratKeluar;
                        setJenisSurat(newJenis);

                        if (!editingId) {
                          // Otomatisasi penomoran surat saat memilih jenis surat (hanya saat buat surat baru)
                          const auto = hitungNomorOtomatis(newJenis, tglSurat);
                          setNoSurat(auto.nomor);
                          setKodeKlasifikasi(auto.kode);
                          setNamaKlasifikasi(auto.nama);

                          if (newJenis === 'surat_ijin_guru') {
                            setPerihal('Permohonan Izin Tidak Masuk Sekolah');
                            setTujuan('Kepala SDN 1 Pekutatan');
                          } else if (newJenis === 'surat_keterangan') {
                            setPerihal('Surat Keterangan Aktif Belajar Peserta Didik');
                          } else if (newJenis === 'surat_undangan') {
                            setPerihal('Undangan Rapat Dinas Dewan Guru');
                          } else if (newJenis === 'surat_keputusan') {
                            setPerihal('Keputusan Kepala Sekolah tentang Pembagian Tugas Mengajar');
                          } else if (newJenis === 'surat_tugas') {
                            setPerihal('Surat Perintah Tugas Mengikuti Kegiatan Kedinasan');
                          } else if (newJenis === 'surat_pengantar') {
                            if (spSubJenis === 'dokumen') {
                              setPerihal('Surat Pengantar Pengiriman Berkas Laporan BOSP');
                              setTujuan('Kepala Dinas Pendidikan Kepemudaan dan Olahraga Kab. Jembrana');
                            } else if (spSubJenis === 'siswa') {
                              setPerihal('Surat Pengantar Peserta Lomba Siswa');
                              setTujuan('Panitia Pelaksana Kegiatan');
                            } else {
                              setPerihal('Surat Pengantar Usulan Berkas PTK');
                              setTujuan('Kepala Dinas Pendidikan Kepemudaan dan Olahraga Kab. Jembrana');
                            }
                          } else if (newJenis === 'surat_rekomendasi') {
                            if (rekSubJenis === 'siswa') {
                              setPerihal('Surat Rekomendasi Peserta Didik');
                              setTujuan(rekSiswaNama || 'Peserta Didik');
                            } else {
                              setPerihal('Surat Rekomendasi Pendidik dan Tenaga Kependidikan');
                              setTujuan(rekPtkNama || 'PTK');
                            }
                          } else if (newJenis === 'surat_permohonan') {
                            setPerihal('Permohonan Bantuan / Dukungan Kegiatan Sekolah');
                            setTujuan(permTujuanList[0] || '');
                          } else if (newJenis === 'surat_eksternal') {
                            setPerihal('Surat Lainnya');
                            setTujuan('');
                          }
                        }
                      }}
                      className={`py-2.5 px-3 text-xs sm:text-sm font-semibold rounded-xl text-left transition-all border cursor-pointer ${
                        jenisSurat === fmt.id
                          ? 'bg-emerald-700 text-white border-emerald-700 shadow-xs'
                          : 'bg-white text-slate-700 border-slate-200 hover:border-emerald-300'
                      }`}
                    >
                      {fmt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Nomor Surat & Tombol Segarkan Nomor Otomatis */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="font-semibold text-slate-700 text-sm">
                      {jenisSurat === 'surat_ijin_guru'
                        ? 'Nomor Surat (Pribadi)'
                        : editingId
                        ? 'Nomor Surat (Mode Edit) *'
                        : 'Nomor Surat (Otomatis) *'}
                    </label>
                    {jenisSurat !== 'surat_ijin_guru' && (
                      editingId ? (
                        <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-lg border border-emerald-200">
                          No. Surat Lama Dipertahankan
                        </span>
                      ) : (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              const dateObj = tglSurat ? new Date(tglSurat) : new Date();
                              const targetYear = dateObj.getFullYear();
                              const nextSeq = getNextNomorUrut(suratKeluarList, arsipList, targetYear);
                              const defaultKode = getKodeDefaultByJenis(jenisSurat).kode;
                              const refreshed = refreshNomorUrut(
                                noSurat,
                                kodeKlasifikasi || defaultKode,
                                nextSeq,
                                sekolah.kodeSuratSekolah || 'SDN1PKT',
                                dateObj
                              );
                              setNoSurat(refreshed);
                            }}
                            className="text-xs text-emerald-700 hover:text-emerald-900 font-bold flex items-center gap-1 bg-emerald-50 hover:bg-emerald-100 px-2.5 py-1 rounded-lg border border-emerald-200 transition-colors cursor-pointer"
                            title="Segarkan nomor urut surat otomatis tersinkronisasi dengan Surat Keluar & Arsip (kode klasifikasi tetap dipertahankan)"
                          >
                            <RefreshCw className="w-3 h-3 text-emerald-600" />
                            <span>Segarkan Urut</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onOpenAutoNumberModal({
                                mode: 'ubah_kode',
                                noSurat,
                                kodeKlasifikasi,
                                namaKlasifikasi,
                                tglSurat,
                                onApply: (result) => {
                                  setNoSurat(result.noSurat);
                                  setKodeKlasifikasi(result.kodeKlasifikasi);
                                  setNamaKlasifikasi(result.namaKlasifikasi);
                                  if (result.tglSurat) {
                                    setTglSurat(result.tglSurat);
                                  }
                                },
                              })
                            }
                            className="text-xs text-slate-500 hover:text-slate-800 underline cursor-pointer"
                            title="Ubah Kode Klasifikasi atau Nomor Urut Surat"
                          >
                            Ubah Kode
                          </button>
                        </div>
                      )
                    )}
                  </div>
                  {jenisSurat === 'surat_ijin_guru' ? (
                    <div className="bg-slate-100 border border-slate-200 rounded-xl px-4 py-2.5 sm:py-3 text-xs text-slate-600 italic">
                      Surat permohonan izin pribadi tidak menggunakan kop dinas dan nomor register surat dinas.
                    </div>
                  ) : (
                    <input
                      type="text"
                      required
                      value={noSurat}
                      onChange={(e) => setNoSurat(e.target.value)}
                      className="w-full border border-slate-300 rounded-xl px-4 py-2.5 sm:py-3 font-mono font-bold text-sm sm:text-base text-slate-900 focus:ring-2 focus:ring-emerald-600 focus:outline-none shadow-2xs"
                    />
                  )}
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 text-sm mb-1.5">
                    Tanggal Surat *
                  </label>
                  <KalenderKecilInput
                    required
                    value={tglSurat}
                    accentColor="emerald"
                    title="Pilih Tanggal Surat"
                    onChange={(newTgl) => {
                      setTglSurat(newTgl);
                      if (!editingId && jenisSurat !== 'surat_ijin_guru') {
                        const auto = hitungNomorOtomatis(jenisSurat, newTgl);
                        setNoSurat(auto.nomor);
                      }
                    }}
                    className="sm:py-3 shadow-2xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 text-sm mb-1.5">
                    {jenisSurat === 'surat_ijin_guru'
                      ? 'Tujuan Permohonan Izin *'
                      : jenisSurat === 'surat_permohonan'
                      ? 'Kepada Yth. (Tujuan Surat) *'
                      : 'Tujuan / Penerima Surat *'}
                  </label>
                  <input
                    type="text"
                    required
                    placeholder={
                      jenisSurat === 'surat_ijin_guru'
                        ? `Kepala ${formatNamaSekolahIsi(sekolah.namaSekolah)}`
                        : jenisSurat === 'surat_permohonan'
                        ? 'Contoh: Kepala Dinas Pendidikan / Ketua Komite / Camat Pekutatan'
                        : 'Contoh: Kepala Dinas / Nama Siswa / Bapak/Ibu Wali Murid'
                    }
                    value={tujuan}
                    onChange={(e) => {
                      const val = e.target.value;
                      setTujuan(val);
                      if (jenisSurat === 'surat_permohonan') {
                        setPermTujuanList((prev) => {
                          if (prev.length <= 1) return [val];
                          const next = [...prev];
                          next[0] = val;
                          return next;
                        });
                      }
                    }}
                    className="w-full border border-slate-300 rounded-xl px-4 py-2.5 sm:py-3 text-sm focus:ring-2 focus:ring-emerald-600 focus:outline-none shadow-2xs bg-white"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 text-sm mb-1.5">
                    Status Surat
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as StatusSuratKeluar)}
                    className="w-full border border-slate-300 rounded-xl px-4 py-2.5 sm:py-3 text-sm focus:ring-2 focus:ring-emerald-600 focus:outline-none bg-white shadow-2xs"
                  >
                    <option value="Konsep">Konsep (Draft)</option>
                    <option value="Disetujui">Disetujui Kepala Sekolah</option>
                    <option value="Terkirim">Terkirim Resmi</option>
                    <option value="Diarsipkan">Diarsipkan</option>
                  </select>
                </div>
              </div>

              {jenisSurat !== 'surat_ijin_guru' && (
                <div>
                  <label className="block font-semibold text-slate-700 text-sm mb-1.5">
                    Perihal Surat *
                  </label>
                  <RichTextField
                    multiline={false}
                    required
                    value={perihal}
                    onChange={setPerihal}
                    placeholder="Tuliskan perihal surat..."
                  />
                </div>
              )}

              {/* PILIHAN 2 JENDELA LANJUTAN (MUNCUL SETELAH DIKLIK) */}
              <div className="space-y-3 pt-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="block font-bold text-slate-800 text-xs sm:text-sm uppercase tracking-wide">
                    Pilih Jendela Pengisian Surat Keluar:
                  </label>
                  <span className="text-[11px] text-slate-500">
                    Klik salah satu jendela di bawah untuk membuka isian
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* JENDELA 1: ISI DETAIL SURAT */}
                  <button
                    type="button"
                    onClick={() => {
                      setFormWindowError('');
                      setActiveFormWindow((prev) => (prev === 'detail' ? null : 'detail'));
                    }}
                    className={`p-4 rounded-xl border-2 text-left transition-all cursor-pointer flex items-start gap-3 ${
                      activeFormWindow === 'detail'
                        ? 'bg-emerald-50 border-emerald-600 shadow-sm ring-2 ring-emerald-600/20'
                        : 'bg-white border-slate-200 hover:border-emerald-400 hover:bg-emerald-50/30'
                    }`}
                  >
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                        activeFormWindow === 'detail'
                          ? 'bg-emerald-700 text-white'
                          : 'bg-emerald-100 text-emerald-700'
                      }`}
                    >
                      <FileText className="w-5 h-5" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-sm text-slate-900">
                          1. Isi Detail Surat
                        </span>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            activeFormWindow === 'detail'
                              ? 'bg-emerald-700 text-white'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {activeFormWindow === 'detail' ? 'Terbuka' : 'Klik untuk Buka'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                        Lengkapi format &amp; isi naskah surat resmi langsung di sistem (siap pratinjau, cetak PDF, dan MS Word).
                      </p>
                    </div>
                  </button>

                  {/* JENDELA 2: UPLOAD DOKUMEN SURAT (MANUAL -> OTOMATIS KE ARSIP) */}
                  <button
                    type="button"
                    onClick={() => {
                      setFormWindowError('');
                      setActiveFormWindow((prev) =>
                        prev === 'upload_dokumen' ? null : 'upload_dokumen'
                      );
                    }}
                    className={`p-4 rounded-xl border-2 text-left transition-all cursor-pointer flex items-start gap-3 ${
                      activeFormWindow === 'upload_dokumen'
                        ? 'bg-indigo-50 border-indigo-600 shadow-sm ring-2 ring-indigo-600/20'
                        : 'bg-white border-slate-200 hover:border-indigo-400 hover:bg-indigo-50/30'
                    }`}
                  >
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                        activeFormWindow === 'upload_dokumen'
                          ? 'bg-indigo-700 text-white'
                          : 'bg-indigo-100 text-indigo-700'
                      }`}
                    >
                      <Upload className="w-5 h-5" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-sm text-slate-900">
                          2. Upload Dokumen Surat
                        </span>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            activeFormWindow === 'upload_dokumen'
                              ? 'bg-indigo-700 text-white'
                              : 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                          }`}
                        >
                          {activeFormWindow === 'upload_dokumen' ? 'Terbuka' : 'Terhubung ke Arsip'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                        Digunakan jika hanya mengambil no. surat otomatis &amp; membuat surat manual. Tersimpan otomatis ke Arsip Surat Keluar.
                      </p>
                    </div>
                  </button>
                </div>

                {formWindowError && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{formWindowError}</span>
                  </div>
                )}

                {!activeFormWindow && (
                  <div className="p-4 rounded-xl bg-slate-50 border border-dashed border-slate-300 text-center text-xs text-slate-500">
                    Klik jendela <strong>&quot;1. Isi Detail Surat&quot;</strong> atau <strong>&quot;2. Upload Dokumen Surat&quot;</strong> di atas untuk menampilkan formulir isian.
                  </div>
                )}
              </div>

              {/* JENDELA 2 CONTENT: UPLOAD DOKUMEN SURAT (MANUAL + OTOMATIS ARSIP) */}
              {activeFormWindow === 'upload_dokumen' && (
                <div className="p-4 sm:p-5 bg-indigo-50/40 border-2 border-indigo-200 rounded-xl space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-indigo-200">
                    <div className="flex items-center gap-2 text-indigo-950 font-bold text-xs sm:text-sm uppercase tracking-wide">
                      <Archive className="w-4 h-4 text-indigo-700" />
                      <span>Upload Dokumen Surat (Pembuatan Manual &amp; Arsip Otomatis)</span>
                    </div>
                    <span className="text-[11px] font-bold bg-indigo-100 text-indigo-800 border border-indigo-200 px-2.5 py-0.5 rounded-full flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Otomatis Masuk ke Arsip Surat Keluar</span>
                    </span>
                  </div>

                  {/* Upload File atau Link URL */}
                  <div className="p-3.5 bg-white border border-slate-200 rounded-xl space-y-3">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                        <Paperclip className="w-4 h-4 text-indigo-700" />
                        <span>Upload File Dokumen Surat Manual / Scan PDF</span>
                      </label>
                      <span className="text-[10px] font-semibold bg-slate-100 text-slate-600 px-2 py-0.5 rounded-md">
                        PDF, Word, Gambar, atau Link URL
                      </span>
                    </div>

                    {manualDocUrl || manualDocNama ? (
                      <div className="flex items-center justify-between p-2.5 bg-indigo-50/50 border border-indigo-200 rounded-lg gap-2">
                        <div className="flex items-center gap-2 overflow-hidden">
                          <div className="w-8 h-8 rounded-lg bg-indigo-100 text-indigo-800 flex items-center justify-center shrink-0">
                            <FileText className="w-4 h-4" />
                          </div>
                          <div className="overflow-hidden">
                            <p
                              className="text-xs font-bold text-slate-800 truncate max-w-[220px] sm:max-w-md"
                              title={manualDocNama}
                            >
                              {manualDocNama || 'Dokumen Surat Terlampir'}
                            </p>
                            <p className="text-[10px] text-slate-500">
                              {manualDocUkuran || 'Berkas Terlampir'}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewAttachmentTarget({
                                title: noSurat || manualDocNama || 'Dokumen Surat Keluar',
                                subtitle: perihal || undefined,
                                fileName: manualDocNama || 'Dokumen_Surat_Keluar',
                                fileUrl: manualDocUrl,
                                fileType: manualDocTipe,
                                fileSize: manualDocUkuran,
                              })
                            }
                            className="px-2.5 py-1 text-xs font-semibold bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-lg transition-colors flex items-center gap-1 cursor-pointer"
                            title="Pratinjau / Unduh Dokumen"
                          >
                            <Eye className="w-3.5 h-3.5 text-indigo-700" />
                            <span>Lihat</span>
                          </button>
                          <label className="px-2.5 py-1 text-xs font-semibold bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-lg transition-colors cursor-pointer flex items-center gap-1">
                            <Upload className="w-3.5 h-3.5 text-indigo-700" />
                            <span>Ganti</span>
                            <input
                              type="file"
                              accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png,.webp"
                              disabled={isUploadingManualDoc}
                              className="hidden"
                              onChange={async (e) => {
                                const file = e.target.files?.[0];
                                if (!file) return;
                                try {
                                  setIsUploadingManualDoc(true);
                                  setFormWindowError('');
                                  const res = await readFileAsDataUrl(file);
                                  setManualDocNama(res.name);
                                  setManualDocUrl(res.url);
                                  setManualDocUkuran(res.size);
                                  setManualDocTipe(res.type);
                                  setManualLinkUrl('');
                                } catch (err: any) {
                                  setFormWindowError(err?.message || 'Gagal membaca file dokumen.');
                                } finally {
                                  setIsUploadingManualDoc(false);
                                  e.target.value = '';
                                }
                              }}
                            />
                          </label>
                          <button
                            type="button"
                            onClick={() => {
                              setManualDocNama('');
                              setManualDocUrl('');
                              setManualDocUkuran('');
                              setManualDocTipe('');
                            }}
                            className="p-1 text-rose-500 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                            title="Hapus Dokumen"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ) : (
                      <label className="flex flex-col items-center justify-center border-2 border-dashed border-slate-300 hover:border-indigo-500 hover:bg-indigo-50/30 rounded-xl p-4 cursor-pointer transition-colors bg-slate-50/50">
                        <Upload className="w-6 h-6 text-indigo-500 mb-1.5" />
                        <span className="text-xs font-bold text-slate-800">
                          {isUploadingManualDoc
                            ? 'Memproses dokumen...'
                            : 'Klik untuk Pilih / Upload Dokumen Surat'}
                        </span>
                        <span className="text-[11px] text-slate-500 mt-0.5 text-center">
                          PDF, Word (.doc/.docx), Excel, atau Foto/Scan Surat (Opsional jika menggunakan link atau menyusul)
                        </span>
                        <input
                          type="file"
                          accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png,.webp"
                          disabled={isUploadingManualDoc}
                          className="hidden"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            try {
                              setIsUploadingManualDoc(true);
                              setFormWindowError('');
                              const res = await readFileAsDataUrl(file);
                              setManualDocNama(res.name);
                              setManualDocUrl(res.url);
                              setManualDocUkuran(res.size);
                              setManualDocTipe(res.type);
                              setManualLinkUrl('');
                            } catch (err: any) {
                              setFormWindowError(err?.message || 'Gagal membaca file dokumen.');
                            } finally {
                              setIsUploadingManualDoc(false);
                              e.target.value = '';
                            }
                          }}
                        />
                      </label>
                    )}

                    {/* Atau Masukkan Link URL */}
                    {!manualDocUrl && (
                      <div className="pt-1">
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1 flex items-center gap-1">
                          <Link2 className="w-3.5 h-3.5 text-indigo-600" />
                          <span>Atau Masukkan Link URL Dokumen (Google Drive / Cloud):</span>
                        </label>
                        <input
                          type="text"
                          value={manualLinkUrl}
                          onChange={(e) => {
                            setFormWindowError('');
                            setManualLinkUrl(e.target.value);
                          }}
                          placeholder="https://drive.google.com/file/d/..."
                          className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs bg-white focus:ring-2 focus:ring-indigo-600 focus:outline-none"
                        />
                      </div>
                    )}
                  </div>

                  {/* Lokasi Fisik Arsip */}
                  <div className="p-3.5 bg-white border border-slate-200 rounded-xl space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                        <Archive className="w-4 h-4 text-indigo-700" />
                        <span>Lokasi Penyimpanan Fisik (Arsip Surat Keluar)</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setLokasiManageError('');
                          setEditingLokasiOld(null);
                          setShowManageLokasiModal(true);
                        }}
                        className="text-[11px] font-bold text-indigo-700 hover:text-indigo-900 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 px-2.5 py-0.5 rounded-md flex items-center gap-1 transition-colors cursor-pointer"
                      >
                        <Settings2 className="w-3 h-3" />
                        <span>Kelola Lokasi</span>
                      </button>
                    </div>
                    {lokasiArsipOptions.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {lokasiArsipOptions.map((lokasi) => (
                          <button
                            key={lokasi}
                            type="button"
                            onClick={() => setManualLokasiArsip(lokasi)}
                            className={`px-2.5 py-1 text-[11px] rounded-lg border font-medium transition-all cursor-pointer ${
                              manualLokasiArsip === lokasi
                                ? 'bg-indigo-700 text-white border-indigo-700 shadow-2xs'
                                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                            }`}
                          >
                            {lokasi}
                          </button>
                        ))}
                      </div>
                    )}
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={manualLokasiArsip}
                        onChange={(e) => setManualLokasiArsip(e.target.value)}
                        placeholder="Pilih lokasi di atas atau ketik nama lokasi fisik..."
                        className="flex-1 bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs font-semibold text-slate-800 focus:bg-white focus:ring-1 focus:ring-indigo-600 focus:outline-none"
                      />
                      {manualLokasiArsip && (
                        <button
                          type="button"
                          onClick={() => setManualLokasiArsip('')}
                          className="px-2.5 py-2 text-[11px] font-semibold text-rose-600 hover:bg-rose-50 border border-rose-200 rounded-lg transition-colors cursor-pointer"
                          title="Kosongkan lokasi fisik"
                        >
                          Hapus
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Catatan / Keterangan Tambahan */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Keterangan / Catatan Arsip <span className="text-slate-400 font-normal">(Opsional)</span>
                    </label>
                    <textarea
                      rows={2}
                      value={manualKeterangan}
                      onChange={(e) => setManualKeterangan(e.target.value)}
                      placeholder="Contoh: Surat dibuat manual menggunakan MS Word dan sudah ditandatangani Kepala Sekolah..."
                      className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs bg-white focus:ring-2 focus:ring-indigo-600 focus:outline-none"
                    />
                  </div>
                </div>
              )}

              {/* JENDELA 1 CONTENT: ISIAN KHUSUS BERDASARKAN JENIS SURAT */}
              {activeFormWindow === 'detail' && (
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                {/* 1. SURAT PERMOHONAN TIDAK MASUK SEKOLAH (IJIN GURU) */}
                {jenisSurat === 'surat_ijin_guru' && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="font-bold text-slate-900 text-xs uppercase flex items-center gap-1.5 text-emerald-800">
                        <UserCheck className="w-4 h-4" />
                        Surat Permohonan Tidak Masuk Sekolah
                      </h3>
                      <span className="text-[11px] bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded font-medium">
                        Permohonan Pribadi Guru ke Instansi
                      </span>
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Pilih Guru yang Memohon Izin (Dari Database)
                      </label>
                      <select
                        onChange={(e) => {
                          const g = guruList.find((x) => x.id === e.target.value);
                          if (g) {
                            setIjinNamaGuru(g.nama);
                            setIjinNipGuru(g.nip);
                            setIjinPangkat(g.pangkatGol);
                            setIjinJabatan(g.jabatan);
                          }
                        }}
                        className="w-full border border-slate-300 rounded-lg px-3 py-2 bg-white focus:ring-2 focus:ring-emerald-600 focus:outline-none"
                      >
                        <option value="">-- Pilih Guru Pemohon dari Database --</option>
                        {guruList.map((g) => (
                          <option key={g.id} value={g.id}>
                            {g.nama} ({g.jabatan} - NIP: {g.nip})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Nama Pemohon *</label>
                        <input
                          type="text"
                          required
                          value={ijinNamaGuru}
                          onChange={(e) => setIjinNamaGuru(e.target.value)}
                          className="w-full border border-slate-300 rounded-lg px-3 py-2 bg-white focus:ring-2 focus:ring-emerald-600 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">NIP / NUPTK</label>
                        <input
                          type="text"
                          value={ijinNipGuru}
                          onChange={(e) => setIjinNipGuru(e.target.value)}
                          className="w-full border border-slate-300 rounded-lg px-3 py-2 bg-white focus:ring-2 focus:ring-emerald-600 focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Pangkat / Golongan</label>
                        <input
                          type="text"
                          value={ijinPangkat}
                          onChange={(e) => setIjinPangkat(e.target.value)}
                          className="w-full border border-slate-300 rounded-lg px-3 py-2 bg-white focus:ring-2 focus:ring-emerald-600 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Jabatan / Tugas</label>
                        <input
                          type="text"
                          value={ijinJabatan}
                          onChange={(e) => setIjinJabatan(e.target.value)}
                          className="w-full border border-slate-300 rounded-lg px-3 py-2 bg-white focus:ring-2 focus:ring-emerald-600 focus:outline-none"
                        />
                      </div>
                    </div>

                    {/* Pilihan Durasi Izin */}
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1.5">Pilihan Durasi Izin</label>
                      <div className="grid grid-cols-2 gap-3 mb-2">
                        <button
                          type="button"
                          onClick={() => {
                            setIjinTipeDurasi('satu_hari');
                            setIjinTglSelesai(ijinTglMulai);
                          }}
                          className={`flex items-center justify-center gap-2 py-2 px-3 rounded-lg border text-sm font-medium transition-all ${
                            ijinTipeDurasi === 'satu_hari'
                              ? 'bg-emerald-50 border-emerald-600 text-emerald-800 shadow-sm ring-1 ring-emerald-600'
                              : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <span className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center ${ijinTipeDurasi === 'satu_hari' ? 'border-emerald-600' : 'border-slate-400'}`}>
                            {ijinTipeDurasi === 'satu_hari' && <span className="w-2 h-2 rounded-full bg-emerald-600" />}
                          </span>
                          <span>Izin 1 Hari (Satu Hari)</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setIjinTipeDurasi('rentang')}
                          className={`flex items-center justify-center gap-2 py-2 px-3 rounded-lg border text-sm font-medium transition-all ${
                            ijinTipeDurasi === 'rentang'
                              ? 'bg-emerald-50 border-emerald-600 text-emerald-800 shadow-sm ring-1 ring-emerald-600'
                              : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <span className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center ${ijinTipeDurasi === 'rentang' ? 'border-emerald-600' : 'border-slate-400'}`}>
                            {ijinTipeDurasi === 'rentang' && <span className="w-2 h-2 rounded-full bg-emerald-600" />}
                          </span>
                          <span>Lebih dari 1 Hari (Rentang)</span>
                        </button>
                      </div>
                    </div>

                    {ijinTipeDurasi === 'satu_hari' ? (
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Tanggal Izin *</label>
                        <KalenderKecilInput
                          required
                          value={ijinTglMulai}
                          accentColor="emerald"
                          title="Pilih Tanggal Izin"
                          onChange={(val) => {
                            setIjinTglMulai(val);
                            setIjinTglSelesai(val);
                          }}
                          className="rounded-lg py-2"
                        />
                        <p className="text-xs text-slate-500 mt-1">
                          Redaksi surat otomatis disesuaikan (menampilkan hari & tanggal izin tanpa rentang tanggal berulang).
                        </p>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">Tanggal Mulai Izin *</label>
                          <KalenderKecilInput
                            required
                            value={ijinTglMulai}
                            accentColor="emerald"
                            title="Pilih Tanggal Mulai Izin"
                            onChange={setIjinTglMulai}
                            className="rounded-lg py-2"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">Tanggal Selesai Izin *</label>
                          <KalenderKecilInput
                            required
                            value={ijinTglSelesai}
                            accentColor="emerald"
                            title="Pilih Tanggal Selesai Izin"
                            onChange={setIjinTglSelesai}
                            className="rounded-lg py-2"
                          />
                        </div>
                      </div>
                    )}

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Alasan Izin / Keperluan</label>
                      <RichTextField
                        multiline={false}
                        placeholder="Contoh: Menghadiri Upacara Adat / Yadnya di Pura Desa Pekutatan"
                        value={ijinAlasan}
                        onChange={setIjinAlasan}
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="block font-semibold text-slate-700">Guru Pengganti (Opsional)</label>
                        <span className="text-[11px] text-slate-500 italic">Kosongkan jika tidak ada rekan guru pengganti</span>
                      </div>
                      <select
                        value={guruList.find((g) => g.nama === ijinGuruPengganti)?.id || ''}
                        onChange={(e) => {
                          if (!e.target.value) {
                            setIjinGuruPengganti('');
                            return;
                          }
                          const gp = guruList.find((g) => g.id === e.target.value);
                          if (gp) {
                            setIjinGuruPengganti(gp.nama);
                          }
                        }}
                        className="w-full border border-slate-300 rounded-lg px-3 py-2 bg-white focus:ring-2 focus:ring-emerald-600 focus:outline-none mb-2"
                      >
                        <option value="">-- Tanpa Guru Pengganti (Tidak Ada) --</option>
                        {guruList
                          .filter((g) => g.nama !== ijinNamaGuru)
                          .map((g) => (
                            <option key={g.id} value={g.id}>
                              {g.nama} ({g.jabatan})
                            </option>
                          ))}
                      </select>
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          placeholder="Atau ketik nama guru pengganti (kosongkan jika tanpa guru pengganti)"
                          value={ijinGuruPengganti}
                          onChange={(e) => setIjinGuruPengganti(e.target.value)}
                          className="w-full border border-slate-300 rounded-lg px-3 py-2 bg-white focus:ring-2 focus:ring-emerald-600 focus:outline-none text-xs"
                        />
                        {ijinGuruPengganti && (
                          <button
                            type="button"
                            onClick={() => setIjinGuruPengganti('')}
                            className="px-2.5 py-2 text-xs text-rose-600 hover:bg-rose-50 border border-rose-200 rounded-lg transition-colors whitespace-nowrap"
                            title="Hapus Guru Pengganti"
                          >
                            Hapus
                          </button>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1">
                        Jika dikosongkan, bagian keterangan pelimpahan tugas kepada guru pengganti tidak akan ditampilkan pada surat izin.
                      </p>
                    </div>
                  </div>
                )}

                {/* 2. SURAT KETERANGAN SISWA & GURU */}
                {jenisSurat === 'surat_keterangan' && (
                  <div className="space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 pb-2">
                      <h3 className="font-bold text-slate-900 text-xs uppercase flex items-center gap-1.5 text-emerald-800">
                        <Award className="w-4 h-4" />
                        Detail Surat Keterangan
                      </h3>

                      <div className="flex gap-4 items-center">
                        <label className="font-semibold text-slate-700 text-xs">Subjek:</label>
                        <label className="flex items-center gap-1.5 cursor-pointer text-xs">
                          <input
                            type="radio"
                            name="ketJenis"
                            checked={ketJenisSubjek === 'siswa'}
                            onChange={() => {
                              setKetJenisSubjek('siswa');
                              const schoolName = formatNamaSekolahIsi(sekolah?.namaSekolah);
                              const defGuru = `Adalah benar pendidik / tenaga kependidikan aktif pada ${schoolName} Tahun Ajaran 2026/2027 dan berkelakuan baik serta mentaati segala tata tertib sekolah.`;
                              if (!ketIntiSurat.trim() || ketIntiSurat.trim() === defGuru.trim()) {
                                setKetIntiSurat(`Adalah benar peserta didik yang terdaftar aktif pada ${schoolName} Tahun Ajaran 2026/2027 dan berkelakuan baik serta mentaati segala tata tertib sekolah.`);
                              }
                            }}
                          />
                          <span className="font-medium">Siswa</span>
                        </label>
                        <label className="flex items-center gap-1.5 cursor-pointer text-xs">
                          <input
                            type="radio"
                            name="ketJenis"
                            checked={ketJenisSubjek === 'guru'}
                            onChange={() => {
                              setKetJenisSubjek('guru');
                              const schoolName = formatNamaSekolahIsi(sekolah?.namaSekolah);
                              const defSiswa = `Adalah benar peserta didik yang terdaftar aktif pada ${schoolName} Tahun Ajaran 2026/2027 dan berkelakuan baik serta mentaati segala tata tertib sekolah.`;
                              if (!ketIntiSurat.trim() || ketIntiSurat.trim() === defSiswa.trim()) {
                                setKetIntiSurat(`Adalah benar pendidik / tenaga kependidikan aktif pada ${schoolName} Tahun Ajaran 2026/2027 dan berkelakuan baik serta mentaati segala tata tertib sekolah.`);
                              }
                            }}
                          />
                          <span className="font-medium">Guru / PTK</span>
                        </label>
                      </div>
                    </div>

                    {/* Subjek Manager: 1 atau lebih orang */}
                    <div className="space-y-3 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <span className="font-bold text-xs text-slate-800 uppercase tracking-wide">
                            Daftar {ketJenisSubjek === 'siswa' ? 'Siswa / Peserta Didik' : 'Guru / Tendik'} yang Diterangkan
                          </span>
                          <span className="ml-2 text-[11px] bg-emerald-100 text-emerald-800 font-bold px-2 py-0.5 rounded-full">
                            {ketSubjekList.length > 0 ? `${ketSubjekList.length} Orang` : '1 Orang'}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const newId = String(Date.now());
                            if (ketSubjekList.length === 0) {
                              setKetSubjekList([
                                {
                                  id: '1',
                                  nama: ketNama || (ketJenisSubjek === 'siswa' ? 'Nama Siswa 1' : 'Nama Guru 1'),
                                  nisnNip: ketNisnNip,
                                  kelasJabatan: ketKelasJabatan,
                                  tempatTglLahir: ketTempatTglLahir,
                                  namaOrtu: ketNamaOrtu,
                                  alamat: ketAlamat,
                                },
                                {
                                  id: newId,
                                  nama: '',
                                  nisnNip: '',
                                  kelasJabatan: '',
                                  tempatTglLahir: '',
                                  namaOrtu: '',
                                  alamat: '',
                                },
                              ]);
                            } else {
                              setKetSubjekList([
                                ...ketSubjekList,
                                {
                                  id: newId,
                                  nama: '',
                                  nisnNip: '',
                                  kelasJabatan: '',
                                  tempatTglLahir: '',
                                  namaOrtu: '',
                                  alamat: '',
                                },
                              ]);
                            }
                          }}
                          className="text-xs bg-emerald-700 hover:bg-emerald-600 text-white font-semibold px-2.5 py-1 rounded-lg flex items-center gap-1 transition-colors shadow-xs w-max"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>+ Tambah {ketJenisSubjek === 'siswa' ? 'Siswa' : 'Guru'} (Bisa &gt; 1 Orang)</span>
                        </button>
                      </div>

                      {ketSubjekList.length === 0 ? (
                        <div className="space-y-3 bg-white p-3 rounded-lg border border-slate-200">
                          {ketJenisSubjek === 'siswa' ? (
                            <div>
                              <label className="block font-semibold text-slate-700 mb-1 text-xs">
                                Pilih Siswa dari Database (Otomatis Mengisi Form di Bawah)
                              </label>
                              <select
                                onChange={(e) => {
                                  const s = siswaList.find((x) => x.id === e.target.value);
                                  if (s) {
                                    setKetNama(s.nama);
                                    setKetNisnNip(`${s.nisn} / NIS: ${s.nis}`);
                                    setKetKelasJabatan(`Kelas ${s.kelas}`);
                                    setKetTempatTglLahir(`${s.tempatLahir}, ${formatTanggalIndonesia(s.tglLahir)}`);
                                    setKetNamaOrtu(s.namaOrtu);
                                    setKetAlamat(s.alamat);
                                    setTujuan(s.nama);
                                  }
                                }}
                                className="w-full border border-slate-300 rounded-lg px-3 py-2 bg-white focus:ring-2 focus:ring-emerald-600 focus:outline-none text-xs"
                              >
                                <option value="">-- Pilih Siswa dari Database --</option>
                                {siswaList.map((s) => (
                                  <option key={s.id} value={s.id}>
                                    {s.nama} (Kelas {s.kelas} - NISN: {s.nisn})
                                  </option>
                                ))}
                              </select>
                            </div>
                          ) : (
                            <div>
                              <label className="block font-semibold text-slate-700 mb-1 text-xs">
                                Pilih Guru / PTK dari Database (Otomatis Mengisi Form di Bawah)
                              </label>
                              <select
                                onChange={(e) => {
                                  const g = guruList.find((x) => x.id === e.target.value);
                                  if (g) {
                                    setKetNama(g.nama);
                                    setKetNisnNip(g.nip ? `NIP. ${g.nip}` : `NUPTK. ${g.nuptk || '-'}`);
                                    setKetKelasJabatan(g.jabatan || 'Guru Kelas');
                                    setKetTempatTglLahir(g.pendidikan ? `Pendidikan: ${g.pendidikan}` : '-');
                                    setKetNamaOrtu('-');
                                    setKetAlamat(sekolah.alamat || 'SDN 1 Pekutatan');
                                    setTujuan(g.nama);
                                  }
                                }}
                                className="w-full border border-slate-300 rounded-lg px-3 py-2 bg-white focus:ring-2 focus:ring-emerald-600 focus:outline-none text-xs"
                              >
                                <option value="">-- Pilih Guru dari Database --</option>
                                {guruList.map((g) => (
                                  <option key={g.id} value={g.id}>
                                    {g.nama} - {g.jabatan} (NIP: {g.nip})
                                  </option>
                                ))}
                              </select>
                            </div>
                          )}

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="block font-semibold text-slate-700 mb-1 text-xs">Nama Lengkap *</label>
                              <input
                                type="text"
                                required
                                value={ketNama}
                                onChange={(e) => setKetNama(e.target.value)}
                                className="w-full border border-slate-300 rounded-lg px-3 py-2 bg-white focus:ring-2 focus:ring-emerald-600 focus:outline-none"
                              />
                            </div>
                            <div>
                              <label className="block font-semibold text-slate-700 mb-1 text-xs">
                                {ketJenisSubjek === 'siswa' ? 'NISN / NIS' : 'NIP / NUPTK'}
                              </label>
                              <input
                                type="text"
                                value={ketNisnNip}
                                onChange={(e) => setKetNisnNip(e.target.value)}
                                className="w-full border border-slate-300 rounded-lg px-3 py-2 bg-white focus:ring-2 focus:ring-emerald-600 focus:outline-none"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="block font-semibold text-slate-700 mb-1 text-xs">Kelas / Jabatan</label>
                              <input
                                type="text"
                                value={ketKelasJabatan}
                                onChange={(e) => setKetKelasJabatan(e.target.value)}
                                className="w-full border border-slate-300 rounded-lg px-3 py-2 bg-white focus:ring-2 focus:ring-emerald-600 focus:outline-none"
                              />
                            </div>
                            <div>
                              <label className="block font-semibold text-slate-700 mb-1 text-xs">Tempat, Tanggal Lahir / Keterangan</label>
                              <input
                                type="text"
                                value={ketTempatTglLahir}
                                onChange={(e) => setKetTempatTglLahir(e.target.value)}
                                className="w-full border border-slate-300 rounded-lg px-3 py-2 bg-white focus:ring-2 focus:ring-emerald-600 focus:outline-none"
                              />
                            </div>
                          </div>

                          {ketJenisSubjek === 'siswa' && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <div>
                                <label className="block font-semibold text-slate-700 mb-1 text-xs">Nama Orang Tua / Wali</label>
                                <input
                                  type="text"
                                  value={ketNamaOrtu}
                                  onChange={(e) => setKetNamaOrtu(e.target.value)}
                                  className="w-full border border-slate-300 rounded-lg px-3 py-2 bg-white focus:ring-2 focus:ring-emerald-600 focus:outline-none"
                                />
                              </div>
                              <div>
                                <label className="block font-semibold text-slate-700 mb-1 text-xs">Alamat Domisili</label>
                                <input
                                  type="text"
                                  value={ketAlamat}
                                  onChange={(e) => setKetAlamat(e.target.value)}
                                  className="w-full border border-slate-300 rounded-lg px-3 py-2 bg-white focus:ring-2 focus:ring-emerald-600 focus:outline-none"
                                />
                              </div>
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="space-y-3">
                          {ketSubjekList.map((subj, index) => (
                            <div key={subj.id || index} className="p-3.5 bg-white border border-slate-200 rounded-xl space-y-3 shadow-2xs">
                              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                                <span className="font-bold text-xs text-emerald-800 flex items-center gap-1.5">
                                  <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-800 flex items-center justify-center text-[10px] font-bold">
                                    {index + 1}
                                  </span>
                                  Data {ketJenisSubjek === 'siswa' ? 'Siswa' : 'Guru'} #{index + 1}
                                </span>

                                <div className="flex items-center gap-2">
                                  {ketJenisSubjek === 'siswa' ? (
                                    <select
                                      onChange={(e) => {
                                        const s = siswaList.find((x) => x.id === e.target.value);
                                        if (s) {
                                          const updated = [...ketSubjekList];
                                          updated[index] = {
                                            ...updated[index],
                                            nama: s.nama,
                                            nisnNip: `${s.nisn} / NIS: ${s.nis}`,
                                            kelasJabatan: `Kelas ${s.kelas}`,
                                            tempatTglLahir: `${s.tempatLahir}, ${formatTanggalIndonesia(s.tglLahir)}`,
                                            namaOrtu: s.namaOrtu,
                                            alamat: s.alamat,
                                          };
                                          setKetSubjekList(updated);
                                        }
                                      }}
                                      className="text-xs border border-slate-300 rounded-md px-2 py-1 bg-slate-50 focus:ring-1 focus:ring-emerald-600"
                                    >
                                      <option value="">-- Ambil dari DB Siswa --</option>
                                      {siswaList.map((s) => (
                                        <option key={s.id} value={s.id}>
                                          {s.nama} ({s.kelas})
                                        </option>
                                      ))}
                                    </select>
                                  ) : (
                                    <select
                                      onChange={(e) => {
                                        const g = guruList.find((x) => x.id === e.target.value);
                                        if (g) {
                                          const updated = [...ketSubjekList];
                                          updated[index] = {
                                            ...updated[index],
                                            nama: g.nama,
                                            nisnNip: g.nip ? `NIP. ${g.nip}` : `NUPTK. ${g.nuptk || '-'}`,
                                            kelasJabatan: g.jabatan || 'Guru Kelas',
                                            tempatTglLahir: g.pendidikan ? `Pendidikan: ${g.pendidikan}` : '-',
                                            namaOrtu: '-',
                                            alamat: sekolah.alamat || 'SDN 1 Pekutatan',
                                          };
                                          setKetSubjekList(updated);
                                        }
                                      }}
                                      className="text-xs border border-slate-300 rounded-md px-2 py-1 bg-slate-50 focus:ring-1 focus:ring-emerald-600"
                                    >
                                      <option value="">-- Ambil dari DB Guru --</option>
                                      {guruList.map((g) => (
                                        <option key={g.id} value={g.id}>
                                          {g.nama} ({g.jabatan})
                                        </option>
                                      ))}
                                    </select>
                                  )}

                                  <button
                                    type="button"
                                    onClick={() => {
                                      const updated = ketSubjekList.filter((_, i) => i !== index);
                                      setKetSubjekList(updated);
                                      if (updated.length === 1) {
                                        setKetNama(updated[0].nama);
                                        setKetNisnNip(updated[0].nisnNip);
                                        setKetKelasJabatan(updated[0].kelasJabatan);
                                        setKetTempatTglLahir(updated[0].tempatTglLahir);
                                        setKetNamaOrtu(updated[0].namaOrtu || '');
                                        setKetAlamat(updated[0].alamat || '');
                                      }
                                    }}
                                    className="p-1 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded"
                                    title="Hapus Orang Ini"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                  <label className="block font-semibold text-slate-700 mb-1 text-xs">Nama Lengkap *</label>
                                  <input
                                    type="text"
                                    required
                                    value={subj.nama}
                                    onChange={(e) => {
                                      const updated = [...ketSubjekList];
                                      updated[index] = { ...updated[index], nama: e.target.value };
                                      setKetSubjekList(updated);
                                    }}
                                    className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white text-xs focus:ring-2 focus:ring-emerald-600 focus:outline-none"
                                  />
                                </div>
                                <div>
                                  <label className="block font-semibold text-slate-700 mb-1 text-xs">
                                    {ketJenisSubjek === 'siswa' ? 'NISN / NIS' : 'NIP / NUPTK'}
                                  </label>
                                  <input
                                    type="text"
                                    value={subj.nisnNip}
                                    onChange={(e) => {
                                      const updated = [...ketSubjekList];
                                      updated[index] = { ...updated[index], nisnNip: e.target.value };
                                      setKetSubjekList(updated);
                                    }}
                                    className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white text-xs focus:ring-2 focus:ring-emerald-600 focus:outline-none"
                                  />
                                </div>
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                  <label className="block font-semibold text-slate-700 mb-1 text-xs">Kelas / Jabatan</label>
                                  <input
                                    type="text"
                                    value={subj.kelasJabatan}
                                    onChange={(e) => {
                                      const updated = [...ketSubjekList];
                                      updated[index] = { ...updated[index], kelasJabatan: e.target.value };
                                      setKetSubjekList(updated);
                                    }}
                                    className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white text-xs focus:ring-2 focus:ring-emerald-600 focus:outline-none"
                                  />
                                </div>
                                <div>
                                  <label className="block font-semibold text-slate-700 mb-1 text-xs">Tempat, Tanggal Lahir / Keterangan</label>
                                  <input
                                    type="text"
                                    value={subj.tempatTglLahir}
                                    onChange={(e) => {
                                      const updated = [...ketSubjekList];
                                      updated[index] = { ...updated[index], tempatTglLahir: e.target.value };
                                      setKetSubjekList(updated);
                                    }}
                                    className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white text-xs focus:ring-2 focus:ring-emerald-600 focus:outline-none"
                                  />
                                </div>
                              </div>

                              {ketJenisSubjek === 'siswa' && (
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                  <div>
                                    <label className="block font-semibold text-slate-700 mb-1 text-xs">Nama Orang Tua / Wali</label>
                                    <input
                                      type="text"
                                      value={subj.namaOrtu || ''}
                                      onChange={(e) => {
                                        const updated = [...ketSubjekList];
                                        updated[index] = { ...updated[index], namaOrtu: e.target.value };
                                        setKetSubjekList(updated);
                                      }}
                                      className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white text-xs focus:ring-2 focus:ring-emerald-600 focus:outline-none"
                                    />
                                  </div>
                                  <div>
                                    <label className="block font-semibold text-slate-700 mb-1 text-xs">Alamat Domisili</label>
                                    <input
                                      type="text"
                                      value={subj.alamat || ''}
                                      onChange={(e) => {
                                        const updated = [...ketSubjekList];
                                        updated[index] = { ...updated[index], alamat: e.target.value };
                                        setKetSubjekList(updated);
                                      }}
                                      className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white text-xs focus:ring-2 focus:ring-emerald-600 focus:outline-none"
                                    />
                                  </div>
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Inti Surat / Kalimat Pernyataan Keterangan */}
                    <div className="bg-emerald-50/60 border border-emerald-200 rounded-xl p-3.5 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <label className="block font-bold text-slate-900 text-xs uppercase tracking-wide flex items-center gap-1.5 text-emerald-900">
                            <FileText className="w-4 h-4 text-emerald-600" />
                            Inti Surat / Kalimat Pernyataan Keterangan *
                          </label>
                          <p className="text-[11px] text-slate-600 mt-0.5">
                            Pilih salah satu template resmi di bawah atau edit kalimat pernyataan ini secara bebas sesuai keperluan instansi.
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            const schoolName = formatNamaSekolahIsi(sekolah?.namaSekolah);
                            if (ketJenisSubjek === 'guru') {
                              setKetIntiSurat(
                                `Adalah benar pendidik / tenaga kependidikan aktif pada ${schoolName} Tahun Ajaran 2026/2027 dan berkelakuan baik serta mentaati segala tata tertib sekolah.`
                              );
                            } else {
                              setKetIntiSurat(
                                `Adalah benar peserta didik yang terdaftar aktif pada ${schoolName} Tahun Ajaran 2026/2027 dan berkelakuan baik serta mentaati segala tata tertib sekolah.`
                              );
                            }
                          }}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-emerald-800 bg-white border border-emerald-300 rounded-lg hover:bg-emerald-100/80 transition-colors shadow-xs shrink-0 self-start sm:self-auto cursor-pointer"
                          title="Kembalikan kalimat inti ke template standar default"
                        >
                          <RefreshCw className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Reset Default ({ketJenisSubjek === 'guru' ? 'Guru' : 'Siswa'})</span>
                        </button>
                      </div>

                      {/* Dropdown Menu Pilihan Lengkap Semua Template */}
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <label className="text-[11px] font-semibold text-slate-700 flex items-center gap-1">
                            <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                            <span>Pilih dari Daftar Template Inti Surat:</span>
                          </label>
                          <span className="text-[10px] text-slate-500">
                            Tersedia {TEMPLATE_INTI_SURAT_KETERANGAN.length} template siap pakai
                          </span>
                        </div>
                        <select
                          className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white text-xs text-slate-800 focus:ring-2 focus:ring-emerald-600 focus:outline-none"
                          onChange={(e) => {
                            const found = TEMPLATE_INTI_SURAT_KETERANGAN.find((t) => t.id === e.target.value);
                            if (found) {
                              const schoolName = formatNamaSekolahIsi(sekolah?.namaSekolah);
                              setKetIntiSurat(found.generateTeks(schoolName));
                            }
                          }}
                          value=""
                        >
                          <option value="" disabled>-- Klik untuk memilih template inti surat --</option>
                          <optgroup label="📋 Template Pendidik / Guru & Tenaga Kependidikan (PTK)">
                            {TEMPLATE_INTI_SURAT_KETERANGAN.filter((t) => t.kategori === 'guru').map((t) => (
                              <option key={t.id} value={t.id}>
                                [Guru] {t.judul}
                              </option>
                            ))}
                          </optgroup>
                          <optgroup label="🎓 Template Siswa / Peserta Didik">
                            {TEMPLATE_INTI_SURAT_KETERANGAN.filter((t) => t.kategori === 'siswa').map((t) => (
                              <option key={t.id} value={t.id}>
                                [Siswa] {t.judul}
                              </option>
                            ))}
                          </optgroup>
                          <optgroup label="🏛️ Template Dokumen & Keterangan Umum">
                            {TEMPLATE_INTI_SURAT_KETERANGAN.filter((t) => t.kategori === 'umum').map((t) => (
                              <option key={t.id} value={t.id}>
                                [Umum] {t.judul}
                              </option>
                            ))}
                          </optgroup>
                        </select>
                      </div>

                      {/* Tombol Cepat Pilihan Template Sesuai Subjek */}
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-bold text-emerald-950 uppercase tracking-wider">
                            Tombol Cepat Template ({ketJenisSubjek === 'guru' ? 'Guru / PTK' : 'Siswa'}):
                          </span>
                          <div className="flex items-center gap-1 text-[10px]">
                            <button
                              type="button"
                              onClick={() => setKetFilterKategoriTemplate('sesuai')}
                              className={`px-1.5 py-0.5 rounded ${
                                ketFilterKategoriTemplate === 'sesuai' ? 'bg-emerald-600 text-white font-bold' : 'text-slate-600 hover:bg-slate-200'
                              }`}
                            >
                              Sesuai Subjek
                            </button>
                            <button
                              type="button"
                              onClick={() => setKetFilterKategoriTemplate('guru')}
                              className={`px-1.5 py-0.5 rounded ${
                                ketFilterKategoriTemplate === 'guru' ? 'bg-emerald-600 text-white font-bold' : 'text-slate-600 hover:bg-slate-200'
                              }`}
                            >
                              Semua Guru
                            </button>
                            <button
                              type="button"
                              onClick={() => setKetFilterKategoriTemplate('siswa')}
                              className={`px-1.5 py-0.5 rounded ${
                                ketFilterKategoriTemplate === 'siswa' ? 'bg-emerald-600 text-white font-bold' : 'text-slate-600 hover:bg-slate-200'
                              }`}
                            >
                              Semua Siswa
                            </button>
                            <button
                              type="button"
                              onClick={() => setKetFilterKategoriTemplate('semua')}
                              className={`px-1.5 py-0.5 rounded ${
                                ketFilterKategoriTemplate === 'semua' ? 'bg-emerald-600 text-white font-bold' : 'text-slate-600 hover:bg-slate-200'
                              }`}
                            >
                              Tampilkan Semua
                            </button>
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto p-1 bg-white/70 rounded-lg border border-emerald-100">
                          {TEMPLATE_INTI_SURAT_KETERANGAN
                            .filter((t) => {
                              if (ketFilterKategoriTemplate === 'sesuai') {
                                return ketJenisSubjek === 'guru'
                                  ? t.kategori === 'guru' || t.kategori === 'umum'
                                  : t.kategori === 'siswa' || t.kategori === 'umum';
                              }
                              if (ketFilterKategoriTemplate === 'guru') return t.kategori === 'guru';
                              if (ketFilterKategoriTemplate === 'siswa') return t.kategori === 'siswa';
                              return true;
                            })
                            .map((t) => {
                              const schoolName = formatNamaSekolahIsi(sekolah?.namaSekolah);
                              const isCurrent = ketIntiSurat.trim() === t.generateTeks(schoolName).trim();
                              return (
                                <button
                                  key={t.id}
                                  type="button"
                                  onClick={() => setKetIntiSurat(t.generateTeks(schoolName))}
                                  className={`text-[11px] px-2.5 py-1 rounded-md border transition-all text-left flex items-center gap-1.5 cursor-pointer ${
                                    isCurrent
                                      ? 'bg-emerald-600 text-white border-emerald-700 shadow-xs font-semibold'
                                      : 'bg-white text-slate-700 border-slate-200 hover:bg-emerald-50 hover:border-emerald-300'
                                  }`}
                                  title={t.deskripsi}
                                >
                                  {isCurrent && <Check className="w-3 h-3 text-white shrink-0" />}
                                  <span>{t.judul}</span>
                                </button>
                              );
                            })}
                        </div>
                      </div>

                      {/* Textarea Isian Inti Surat (Bisa Diedit Bebas) */}
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="text-xs font-semibold text-slate-800">
                            Isi Kalimat Inti Surat (Bisa Diedit Bebas):
                          </label>
                          <span className="text-[10px] text-slate-500 font-mono">
                            {stripRichTags(ketIntiSurat).length} karakter
                          </span>
                        </div>
                        <RichTextField
                          rows={4}
                          required
                          value={ketIntiSurat}
                          onChange={setKetIntiSurat}
                          placeholder="Contoh: Adalah benar pendidik / tenaga kependidikan aktif pada SDN 1 Pekutatan..."
                          className="border-emerald-300"
                          editorClassName="font-serif"
                        />
                        <p className="text-xs text-slate-500 mt-1.5 italic">
                          * Teks di atas akan dicetak tepat di bawah data identitas dan sebelum kalimat keperluan. Anda dapat mengedit teks ini secara bebas, memformat kata (Tebal / Miring / Garis Bawah), atau menekan Enter bila ingin membuat paragraf baru.
                        </p>
                      </div>
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 text-sm mb-1.5">Keperluan Pembuatan Keterangan *</label>
                      <RichTextField
                        multiline={false}
                        required
                        placeholder="Contoh: Pengurusan Rekening SimPel Beasiswa PIP / Kenaikan Pangkat / Pemberkasan Dinas"
                        value={ketKeperluan}
                        onChange={setKetKeperluan}
                      />
                    </div>
                  </div>
                )}

                {/* 3. SURAT UNDANGAN DINAS */}
                {jenisSurat === 'surat_undangan' && (
                  <div className="space-y-4">
                    <h3 className="font-bold text-slate-900 text-xs uppercase flex items-center gap-1.5 text-emerald-800">
                      <Users className="w-4 h-4" />
                      Detail Surat Undangan Dinas
                    </h3>

                    {/* Penerima Lebih dari 1 Orang */}
                    <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <label className="font-bold text-xs text-slate-800 uppercase tracking-wide">
                            Daftar Tujuan / Penerima Undangan (Kepada Yth.)
                          </label>
                          <span className="ml-2 text-[11px] bg-emerald-100 text-emerald-800 font-bold px-2 py-0.5 rounded-full">
                            {undTujuanList.length} Penerima
                          </span>
                        </div>

                        <div className="flex items-center gap-2">
                          <select
                            onChange={(e) => {
                              if (e.target.value) {
                                const g = guruList.find((x) => x.id === e.target.value);
                                if (g) {
                                  setUndTujuanList([...undTujuanList, `${g.nama} (${g.jabatan})`]);
                                }
                                e.target.value = '';
                              }
                            }}
                            className="text-xs border border-slate-300 rounded-lg px-2 py-1 bg-white focus:ring-1 focus:ring-emerald-600"
                          >
                            <option value="">+ Tambah Guru / Tendik</option>
                            {guruList.map((g) => (
                              <option key={g.id} value={g.id}>
                                {g.nama} ({g.jabatan})
                              </option>
                            ))}
                          </select>

                          <button
                            type="button"
                            onClick={() => {
                              setUndTujuanList([...undTujuanList, '']);
                            }}
                            className="text-xs bg-emerald-700 hover:bg-emerald-600 text-white font-semibold px-2.5 py-1 rounded-lg flex items-center gap-1 shadow-xs transition-colors"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Tambah Penerima</span>
                          </button>
                        </div>
                      </div>

                      <div className="space-y-2">
                        {undTujuanList.map((tuj, idx) => (
                          <div key={idx} className="flex items-center gap-2">
                            <span className="text-xs font-mono font-bold text-slate-400 w-6 text-center">
                              {idx + 1}.
                            </span>
                            <input
                              type="text"
                              required={idx === 0}
                              placeholder="Contoh: Dewan Guru SDN 1 Pekutatan / Komite Sekolah / Tokoh Masyarakat"
                              value={tuj}
                              onChange={(e) => {
                                const updated = [...undTujuanList];
                                updated[idx] = e.target.value;
                                setUndTujuanList(updated);
                              }}
                              className="flex-1 border border-slate-300 rounded-lg px-3 py-1.5 bg-white text-xs focus:ring-2 focus:ring-emerald-600 focus:outline-none"
                            />
                            {undTujuanList.length > 1 && (
                              <button
                                type="button"
                                onClick={() => {
                                  setUndTujuanList(undTujuanList.filter((_, i) => i !== idx));
                                }}
                                className="p-1.5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded transition-colors"
                                title="Hapus Penerima Ini"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                      <p className="text-[11px] text-slate-500 italic">
                        * Jika penerima lebih dari 1, cetakan surat otomatis menyusun daftar penerima menggunakan nomor angka (1., 2., 3., dst.) tanpa kalimat &quot;Bapak/Ibu/Saudara:&quot;.
                      </p>
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Template Kata Pengantar Surat (Bisa Diedit)
                      </label>
                      <RichTextField
                        rows={2}
                        value={undKataPengantar}
                        onChange={setUndKataPengantar}
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Hari & Tanggal *</label>
                        <KalenderKecilHariTanggalInput
                          required
                          placeholder="Contoh: Sabtu, 19 September 2026"
                          value={undHariTanggal}
                          onChange={setUndHariTanggal}
                          accentColor="emerald"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Waktu *</label>
                        <input
                          type="text"
                          required
                          placeholder="Contoh: 09.00 WITA s.d. Selesai"
                          value={undWaktu}
                          onChange={(e) => setUndWaktu(e.target.value)}
                          className="w-full border border-slate-300 rounded-lg px-3 py-2 bg-white focus:ring-2 focus:ring-emerald-600 focus:outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Tempat Acara *</label>
                      <RichTextField
                        multiline={false}
                        required
                        value={undTempat}
                        onChange={setUndTempat}
                      />
                    </div>

                    {/* Daftar Agenda / Acara (Bisa Lebih dari 1 Agenda) */}
                    <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <label className="font-bold text-xs text-slate-800 uppercase tracking-wide">
                            Agenda / Acara <span className="text-slate-400 font-normal normal-case">(Opsional)</span>
                          </label>
                          <span className="ml-2 text-[11px] bg-emerald-100 text-emerald-800 font-bold px-2 py-0.5 rounded-full">
                            {undAgendaList.filter((a) => stripRichTags(a).trim().length > 0).length} Agenda
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => setUndAgendaList([...undAgendaList, ''])}
                          className="text-xs bg-emerald-700 hover:bg-emerald-600 text-white font-semibold px-2.5 py-1 rounded-lg flex items-center gap-1 shadow-xs transition-colors self-start sm:self-auto"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Tambah Agenda</span>
                        </button>
                      </div>

                      <div className="space-y-2">
                        {undAgendaList.map((agendaItem, idx) => (
                          <div key={idx} className="flex items-start gap-2">
                            <span className="text-xs font-mono font-bold text-slate-400 w-6 text-center pt-2.5">
                              {idx + 1}.
                            </span>
                            <div className="flex-1 min-w-0">
                              <RichTextField
                                multiline={false}
                                placeholder={
                                  idx === 0
                                    ? 'Kosongkan jika tidak ingin menampilkan baris Acara / Agenda di surat'
                                    : `Tuliskan agenda ke-${idx + 1}...`
                                }
                                value={agendaItem}
                                onChange={(val) => {
                                  const updated = [...undAgendaList];
                                  updated[idx] = val;
                                  setUndAgendaList(updated);
                                }}
                              />
                            </div>
                            {undAgendaList.length > 1 && (
                              <button
                                type="button"
                                onClick={() => setUndAgendaList(undAgendaList.filter((_, i) => i !== idx))}
                                className="p-1.5 mt-1 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded transition-colors"
                                title="Hapus Agenda Ini"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                      <p className="text-[11px] text-slate-500 italic">
                        * Klik &quot;Tambah Agenda&quot; untuk menambahkan lebih dari 1 agenda acara. Jika lebih dari 1, cetakan surat otomatis menampilkan daftar bernomor (1., 2., 3., dst.).
                      </p>
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Catatan Tambahan</label>
                      <RichTextField
                        multiline={false}
                        placeholder="Contoh: Dimohon hadir tepat waktu dan tidak diwakilkan"
                        value={undCatatan}
                        onChange={setUndCatatan}
                      />
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Template Kalimat Penutup Surat (Bisa Diedit)
                      </label>
                      <RichTextField
                        rows={2}
                        value={undKalimatPenutup}
                        onChange={setUndKalimatPenutup}
                      />
                    </div>
                  </div>
                )}

                {/* 4. SURAT KEPUTUSAN (SK) */}
                {jenisSurat === 'surat_keputusan' && (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-100 pb-2">
                      <h3 className="font-bold text-slate-900 text-xs uppercase flex items-center gap-1.5 text-emerald-800">
                        <FileText className="w-4 h-4" />
                        Detail Surat Keputusan (SK)
                      </h3>
                      <span className="text-[11px] font-medium text-slate-600 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                        Style: <strong>Bookman Old Style</strong> 12pt (Nomor SK 10pt)
                      </span>
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1 text-xs">
                        Tentang (Perihal Ketetapan SK)
                      </label>
                      <RichTextField
                        multiline={false}
                        placeholder="PEMBAGIAN TUGAS GURU TAHUN AJARAN 2026/2027"
                        value={skTentang}
                        onChange={setSkTentang}
                        editorClassName="font-bold text-sm"
                      />
                    </div>

                    {/* Konsideran Menimbang */}
                    <div className="space-y-2 bg-slate-50/80 p-3 rounded-lg border border-slate-200">
                      <div className="flex items-center justify-between">
                        <label className="block font-semibold text-slate-800 text-xs flex items-center gap-1">
                          <span>Konsideran Menimbang</span>
                          <span className="text-[10px] text-slate-500 font-normal">({skMenimbangList.length} butir)</span>
                        </label>
                        <button
                          type="button"
                          onClick={() => {
                            const nextPoin = `${String.fromCharCode(97 + skMenimbangList.length)}.`;
                            setSkMenimbangList([
                              ...skMenimbangList,
                              { id: String(Date.now()), poin: nextPoin, isi: '' },
                            ]);
                          }}
                          className="text-xs text-emerald-700 hover:text-emerald-900 font-bold flex items-center gap-1 bg-white hover:bg-emerald-50 px-2.5 py-1 rounded border border-emerald-200 transition-colors shadow-2xs cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Tambah Menimbang</span>
                        </button>
                      </div>

                      <div className="space-y-2">
                        {skMenimbangList.map((item, idx) => (
                          <div key={item.id} className="flex gap-2 items-start bg-white p-2 rounded-lg border border-slate-200 shadow-2xs">
                            <input
                              type="text"
                              value={item.poin}
                              onChange={(e) => {
                                const updated = [...skMenimbangList];
                                updated[idx].poin = e.target.value;
                                setSkMenimbangList(updated);
                              }}
                              className="w-14 text-center font-bold text-xs border border-slate-300 rounded px-1 py-1.5 focus:ring-1 focus:ring-emerald-500 focus:outline-none bg-slate-50"
                              title="Poin / Huruf (misal a., b.)"
                            />
                            <div className="flex-1">
                              <RichTextField
                                rows={2}
                                value={item.isi}
                                onChange={(val) => {
                                  const updated = [...skMenimbangList];
                                  updated[idx].isi = val;
                                  setSkMenimbangList(updated);
                                }}
                                placeholder="bahwa dalam rangka memperlancar proses pembelajaran..."
                              />
                            </div>
                            {skMenimbangList.length > 1 && (
                              <button
                                type="button"
                                onClick={() => setSkMenimbangList(skMenimbangList.filter((_, i) => i !== idx))}
                                className="text-slate-400 hover:text-rose-600 p-1 transition-colors cursor-pointer"
                                title="Hapus Poin Menimbang"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Dasar Hukum Mengingat */}
                    <div className="space-y-2 bg-slate-50/80 p-3 rounded-lg border border-slate-200">
                      <div className="flex items-center justify-between">
                        <label className="block font-semibold text-slate-800 text-xs flex items-center gap-1">
                          <span>Dasar Hukum Mengingat</span>
                          <span className="text-[10px] text-slate-500 font-normal">({skMengingatList.length} butir)</span>
                        </label>
                        <button
                          type="button"
                          onClick={() => {
                            const nextPoin = `${skMengingatList.length + 1}.`;
                            setSkMengingatList([
                              ...skMengingatList,
                              { id: String(Date.now()), poin: nextPoin, isi: '' },
                            ]);
                          }}
                          className="text-xs text-emerald-700 hover:text-emerald-900 font-bold flex items-center gap-1 bg-white hover:bg-emerald-50 px-2.5 py-1 rounded border border-emerald-200 transition-colors shadow-2xs cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Tambah Mengingat</span>
                        </button>
                      </div>

                      <div className="space-y-2">
                        {skMengingatList.map((item, idx) => (
                          <div key={item.id} className="flex gap-2 items-start bg-white p-2 rounded-lg border border-slate-200 shadow-2xs">
                            <input
                              type="text"
                              value={item.poin}
                              onChange={(e) => {
                                const updated = [...skMengingatList];
                                updated[idx].poin = e.target.value;
                                setSkMengingatList(updated);
                              }}
                              className="w-14 text-center font-bold text-xs border border-slate-300 rounded px-1 py-1.5 focus:ring-1 focus:ring-emerald-500 focus:outline-none bg-slate-50"
                              title="Nomor Urut Dasar Hukum"
                            />
                            <div className="flex-1">
                              <RichTextField
                                rows={2}
                                value={item.isi}
                                onChange={(val) => {
                                  const updated = [...skMengingatList];
                                  updated[idx].isi = val;
                                  setSkMengingatList(updated);
                                }}
                                placeholder="Undang-Undang / Peraturan terkait..."
                              />
                            </div>
                            {skMengingatList.length > 1 && (
                              <button
                                type="button"
                                onClick={() => setSkMengingatList(skMengingatList.filter((_, i) => i !== idx))}
                                className="text-slate-400 hover:text-rose-600 p-1 transition-colors cursor-pointer"
                                title="Hapus Poin Mengingat"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Konsideran Memperhatikan */}
                    <div className="space-y-2 bg-slate-50/80 p-3 rounded-lg border border-slate-200">
                      <div className="flex items-center justify-between">
                        <label className="block font-semibold text-slate-800 text-xs flex items-center gap-1">
                          <span>Konsideran Memperhatikan</span>
                          <span className="text-[10px] text-slate-500 font-normal">({skMemperhatikanList.length} butir)</span>
                        </label>
                        <button
                          type="button"
                          onClick={() => {
                            const nextPoin = `${skMemperhatikanList.length + 1}.`;
                            setSkMemperhatikanList([
                              ...skMemperhatikanList,
                              { id: String(Date.now()), poin: nextPoin, isi: '' },
                            ]);
                          }}
                          className="text-xs text-emerald-700 hover:text-emerald-900 font-bold flex items-center gap-1 bg-white hover:bg-emerald-50 px-2.5 py-1 rounded border border-emerald-200 transition-colors shadow-2xs cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Tambah Memperhatikan</span>
                        </button>
                      </div>

                      <div className="space-y-2">
                        {skMemperhatikanList.map((item, idx) => (
                          <div key={item.id} className="flex gap-2 items-start bg-white p-2 rounded-lg border border-slate-200 shadow-2xs">
                            <input
                              type="text"
                              value={item.poin}
                              onChange={(e) => {
                                const updated = [...skMemperhatikanList];
                                updated[idx].poin = e.target.value;
                                setSkMemperhatikanList(updated);
                              }}
                              className="w-14 text-center font-bold text-xs border border-slate-300 rounded px-1 py-1.5 focus:ring-1 focus:ring-emerald-500 focus:outline-none bg-slate-50"
                              title="Nomor Urut"
                            />
                            <div className="flex-1">
                              <RichTextField
                                rows={2}
                                value={item.isi}
                                onChange={(val) => {
                                  const updated = [...skMemperhatikanList];
                                  updated[idx].isi = val;
                                  setSkMemperhatikanList(updated);
                                }}
                                placeholder="1. Hasil Rapat Dinas Dewan Guru..."
                              />
                            </div>
                            <button
                              type="button"
                              onClick={() => setSkMemperhatikanList(skMemperhatikanList.filter((_, i) => i !== idx))}
                              className="text-slate-400 hover:text-rose-600 p-1 transition-colors cursor-pointer"
                              title="Hapus Poin Memperhatikan"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        ))}
                        {skMemperhatikanList.length === 0 && (
                          <p className="text-xs text-slate-500 italic p-2 text-center bg-white rounded border border-dashed border-slate-300">
                            Belum ada konsideran memperhatikan. Klik tombol &quot;+ Tambah Memperhatikan&quot; di atas jika dibutuhkan.
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Diktum Memutuskan */}
                    <div className="space-y-2 bg-slate-50/80 p-3 rounded-lg border border-slate-200">
                      <div className="flex items-center justify-between">
                        <label className="block font-semibold text-slate-800 text-xs flex items-center gap-1">
                          <span>Diktum Memutuskan (Fleksibel)</span>
                          <span className="text-[10px] text-slate-500 font-normal">({skDiktumList.length} diktum)</span>
                        </label>
                        <button
                          type="button"
                          onClick={() => {
                            const nextLabel = getIndonesianOrdinalWord(skDiktumList.length + 1);
                            setSkDiktumList([
                              ...skDiktumList,
                              { id: String(Date.now()), label: nextLabel, isi: '' },
                            ]);
                          }}
                          className="text-xs text-emerald-700 hover:text-emerald-900 font-bold flex items-center gap-1 bg-white hover:bg-emerald-50 px-2.5 py-1 rounded border border-emerald-200 transition-colors shadow-2xs cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Tambah Diktum</span>
                        </button>
                      </div>

                      <div className="space-y-2">
                        {skDiktumList.map((diktum, idx) => (
                          <div key={diktum.id} className="flex gap-2 items-start bg-white p-2.5 rounded-lg border border-slate-200 shadow-2xs">
                            <input
                              type="text"
                              value={diktum.label}
                              onChange={(e) => {
                                const updated = [...skDiktumList];
                                updated[idx].label = e.target.value;
                                setSkDiktumList(updated);
                              }}
                              onBlur={() => {
                                const updated = [...skDiktumList];
                                updated[idx].label = formatDiktumLabel(updated[idx].label, idx);
                                setSkDiktumList(updated);
                              }}
                              placeholder="Keenam"
                              className="w-28 text-xs font-bold border border-slate-300 rounded px-2 py-1.5 focus:ring-1 focus:ring-emerald-500 focus:outline-none bg-slate-50"
                              title="Penamaan Diktum (Contoh: Keenam)"
                            />
                            <div className="flex-1">
                              <RichTextField
                                rows={2}
                                value={diktum.isi}
                                onChange={(val) => {
                                  const updated = [...skDiktumList];
                                  updated[idx].isi = val;
                                  setSkDiktumList(updated);
                                }}
                                placeholder="Isi ketetapan diktum..."
                              />
                            </div>
                            {skDiktumList.length > 1 && (
                              <button
                                type="button"
                                onClick={() => setSkDiktumList(skDiktumList.filter((_, i) => i !== idx))}
                                className="text-slate-400 hover:text-rose-600 p-1 transition-colors cursor-pointer"
                                title="Hapus Diktum"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* ISIAN LAMPIRAN SURAT KEPUTUSAN */}
                    <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-3.5 space-y-3 shadow-2xs">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-200/80 pb-2.5">
                        <div className="flex items-center gap-2">
                          <span className="p-1.5 rounded-lg bg-emerald-700 text-white shadow-2xs">
                            <Paperclip className="w-4 h-4" />
                          </span>
                          <div>
                            <h4 className="font-bold text-slate-900 text-xs sm:text-sm flex items-center gap-1.5 text-emerald-950">
                              <span>Isian Lampiran Surat Keputusan (SK)</span>
                              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-200 text-emerald-900">
                                Permendagri / Naskah Dinas
                              </span>
                            </h4>
                            <p className="text-[11px] text-slate-500 mt-0.5">
                              Rincian penetapan (tabel pembagian tugas guru / susunan panitia / narasi) pada lembar lampiran terpisah
                            </p>
                          </div>
                        </div>

                        {/* Toggle Sertakan Lampiran */}
                        <label className="flex items-center gap-2 cursor-pointer bg-white px-3 py-1.5 rounded-lg border border-emerald-300 shadow-2xs hover:bg-emerald-50/60 transition-colors">
                          <input
                            type="checkbox"
                            checked={skAdaLampiran}
                            onChange={(e) => setSkAdaLampiran(e.target.checked)}
                            className="w-4 h-4 text-emerald-600 rounded focus:ring-emerald-500 cursor-pointer"
                          />
                          <span className="text-xs font-bold text-slate-800">
                            {skAdaLampiran ? 'Sertakan Lembar Lampiran' : 'Tanpa Lampiran'}
                          </span>
                        </label>
                      </div>

                      {skAdaLampiran ? (
                        <div className="space-y-3.5">
                          {/* 1. Pengaturan Global Lampiran di Naskah Utama */}
                          <div className="bg-white p-3 rounded-xl border border-emerald-100 shadow-2xs space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                                <Layers className="w-3.5 h-3.5 text-emerald-700" />
                                <span>Keterangan Lampiran di Naskah Penetapan SK:</span>
                              </label>
                              <div className="flex flex-wrap items-center gap-1">
                                <span className="text-[10px] text-slate-400 font-medium">Pilihan Cepat:</span>
                                <button
                                  type="button"
                                  onClick={() => setSkLampiranKeterangan('1 (satu) Berkas')}
                                  className="text-[10px] px-2 py-0.5 rounded bg-slate-100 hover:bg-emerald-100 text-slate-700 font-semibold cursor-pointer border border-slate-200"
                                >
                                  1 (satu) Berkas
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setSkLampiranKeterangan(`${skLampiranList.length} (${angkaKeKataIndonesia(skLampiranList.length)}) Berkas`)}
                                  className="text-[10px] px-2 py-0.5 rounded bg-slate-100 hover:bg-emerald-100 text-slate-700 font-semibold cursor-pointer border border-slate-200"
                                >
                                  {skLampiranList.length} Berkas
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setSkLampiranKeterangan('Terlampir')}
                                  className="text-[10px] px-2 py-0.5 rounded bg-slate-100 hover:bg-emerald-100 text-slate-700 font-semibold cursor-pointer border border-slate-200"
                                >
                                  Terlampir
                                </button>
                              </div>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                              <div>
                                <input
                                  type="text"
                                  value={skLampiranKeterangan}
                                  onChange={(e) => setSkLampiranKeterangan(e.target.value)}
                                  placeholder="1 (satu) Berkas / Terlampir"
                                  className="w-full text-xs border border-slate-300 rounded px-2.5 py-1.5 focus:ring-1 focus:ring-emerald-500 focus:outline-none"
                                />
                                <span className="text-[10px] text-slate-400">Tercantum pada kepala naskah SK</span>
                              </div>
                              <div className="sm:col-span-2">
                                <input
                                  type="text"
                                  value={skLampiranTentang}
                                  onChange={(e) => setSkLampiranTentang(e.target.value)}
                                  placeholder={stripRichTags(skTentang) || 'TENTANG PEMBAGIAN TUGAS GURU... (Opsional)'}
                                  className="w-full text-xs border border-slate-300 rounded px-2.5 py-1.5 focus:ring-1 focus:ring-emerald-500 focus:outline-none uppercase"
                                />
                                <span className="text-[10px] text-slate-400">Perihal/Tentang pada header lampiran (default mengikuti perihal SK)</span>
                              </div>
                            </div>
                          </div>

                          {/* 2. TAB NAVIGASI BANYAK LAMPIRAN (MULTI-LAMPIRAN) */}
                          <div className="bg-white p-3 rounded-xl border border-emerald-200 shadow-2xs space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                              <div className="flex items-center gap-1.5">
                                <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                                  <span>Daftar Lembar Lampiran SK</span>
                                  <span className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-900 font-bold border border-emerald-300">
                                    Total: {skLampiranList.length} Lembar
                                  </span>
                                </span>
                              </div>

                              <button
                                type="button"
                                onClick={handleTambahLampiran}
                                className="px-3 py-1.5 text-xs font-bold bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg shadow-2xs flex items-center gap-1.5 transition-colors cursor-pointer"
                                title="Tambah Lembar Lampiran Baru (Lampiran II, III, dst.)"
                              >
                                <Plus className="w-4 h-4" />
                                <span>Tambah Lampiran Baru</span>
                              </button>
                            </div>

                            {/* Daftar Tab Lampiran */}
                            <div className="flex flex-wrap items-center gap-2">
                              {skLampiranList.map((lampItem, lIdx) => {
                                const isActive = lIdx === skActiveLampiranIndex;
                                const barisCount = Array.isArray(lampItem.tabel) ? lampItem.tabel.length : 0;
                                return (
                                  <div
                                    key={lampItem.id || lIdx}
                                    className={`flex items-center rounded-lg border transition-all ${
                                      isActive
                                        ? 'bg-emerald-700 text-white border-emerald-800 shadow-sm ring-2 ring-emerald-500/20'
                                        : 'bg-slate-50 hover:bg-emerald-50/60 text-slate-700 border-slate-300'
                                    }`}
                                  >
                                    <button
                                      type="button"
                                      onClick={() => setSkActiveLampiranIndex(lIdx)}
                                      className="px-3 py-1.5 text-xs font-bold flex items-center gap-1.5 text-left cursor-pointer"
                                    >
                                      <span
                                        className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ${
                                          isActive
                                            ? 'bg-white text-emerald-800'
                                            : 'bg-emerald-200 text-emerald-900'
                                        }`}
                                      >
                                        {toRomanNumerals(lIdx + 1)}
                                      </span>
                                      <span>{lampItem.label || `Lampiran ${toRomanNumerals(lIdx + 1)}`}</span>
                                      {lampItem.mode !== 'teks' && (
                                        <span
                                          className={`text-[10px] px-1.5 py-0.2 rounded-full font-medium ${
                                            isActive ? 'bg-emerald-800 text-emerald-100' : 'bg-slate-200 text-slate-700'
                                          }`}
                                        >
                                          {barisCount} baris
                                        </span>
                                      )}
                                    </button>
                                  </div>
                                );
                              })}
                            </div>

                            {/* Toolbar Kontrol Lampiran yang Aktif */}
                            <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-slate-800">
                                  Sedang Mengedit: <span className="text-emerald-800">{currentActiveLampiran.label || `Lampiran ${toRomanNumerals(skActiveLampiranIndex + 1)}`}</span>
                                </span>
                                <span className="text-[10px] text-slate-500 font-medium">
                                  (Halaman Lampiran #{skActiveLampiranIndex + 1})
                                </span>
                              </div>

                              <div className="flex flex-wrap items-center gap-1.5">
                                {/* Geser Kiri / Kanan */}
                                <button
                                  type="button"
                                  onClick={() => handleGeserLampiran(skActiveLampiranIndex, 'prev')}
                                  disabled={skActiveLampiranIndex === 0}
                                  className={`p-1 rounded border text-xs flex items-center gap-0.5 ${
                                    skActiveLampiranIndex === 0
                                      ? 'text-slate-300 border-slate-200 cursor-not-allowed'
                                      : 'text-slate-600 hover:text-slate-900 border-slate-300 bg-white hover:bg-slate-100 cursor-pointer'
                                  }`}
                                  title="Geser Urutan Lembar Ke Depan"
                                >
                                  <ChevronLeft className="w-3.5 h-3.5" />
                                  <span className="text-[10px]">Geser Kiri</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => handleGeserLampiran(skActiveLampiranIndex, 'next')}
                                  disabled={skActiveLampiranIndex === skLampiranList.length - 1}
                                  className={`p-1 rounded border text-xs flex items-center gap-0.5 ${
                                    skActiveLampiranIndex === skLampiranList.length - 1
                                      ? 'text-slate-300 border-slate-200 cursor-not-allowed'
                                      : 'text-slate-600 hover:text-slate-900 border-slate-300 bg-white hover:bg-slate-100 cursor-pointer'
                                  }`}
                                  title="Geser Urutan Lembar Ke Belakang"
                                >
                                  <span className="text-[10px]">Geser Kanan</span>
                                  <ChevronRight className="w-3.5 h-3.5" />
                                </button>

                                {/* Duplikat */}
                                <button
                                  type="button"
                                  onClick={() => handleDuplikatLampiran(skActiveLampiranIndex)}
                                  className="px-2 py-1 rounded border border-blue-300 bg-blue-50 hover:bg-blue-100 text-blue-800 text-[11px] font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                                  title="Salin seluruh isi lembar lampiran ini sebagai lampiran baru"
                                >
                                  <Copy className="w-3.5 h-3.5" />
                                  <span>Duplikat</span>
                                </button>

                                {/* Hapus */}
                                {skLampiranList.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={() => handleHapusLampiran(skActiveLampiranIndex)}
                                    className="px-2 py-1 rounded border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-700 text-[11px] font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                                    title="Hapus lembar lampiran ini"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    <span>Hapus Lembar Ini</span>
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>

                          {/* 3. ISIAN RINCIAN LEMBAR LAMPIRAN AKTIF */}
                          <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs space-y-3">
                            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                              {/* Label Lampiran (misal: LAMPIRAN I) */}
                              <div className="sm:col-span-4">
                                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                                  Label / Nomor Lembar Lampiran *
                                </label>
                                <input
                                  type="text"
                                  value={currentActiveLampiran.label || `LAMPIRAN ${toRomanNumerals(skActiveLampiranIndex + 1)}`}
                                  onChange={(e) => updateActiveLampiran({ label: e.target.value })}
                                  placeholder="LAMPIRAN I"
                                  className="w-full text-xs font-bold border border-slate-300 rounded px-2.5 py-1.5 focus:ring-1 focus:ring-emerald-500 focus:outline-none uppercase"
                                />
                                <span className="text-[10px] text-slate-400">Tercetak pada header kanan atas lampiran</span>
                              </div>

                              {/* Subjudul Rincian */}
                              <div className="sm:col-span-8">
                                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                                  Subjudul / Judul Rincian Lampiran *
                                </label>
                                <input
                                  type="text"
                                  value={currentActiveLampiran.subjudul || ''}
                                  onChange={(e) => updateActiveLampiran({ subjudul: e.target.value })}
                                  placeholder="RINCIAN PEMBAGIAN TUGAS GURU TAHUN AJARAN 2026/2027"
                                  className="w-full text-xs font-bold border border-slate-300 rounded px-2.5 py-1.5 focus:ring-1 focus:ring-emerald-500 focus:outline-none uppercase"
                                />
                                <span className="text-[10px] text-slate-400">Judul rincian pokok di tengah naskah lembar lampiran</span>
                              </div>
                            </div>

                            {/* Pilihan Format Mode Lampiran */}
                            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100">
                              <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                                <Table className="w-3.5 h-3.5 text-emerald-700" />
                                <span>Format Isi Lembar Ini:</span>
                              </label>
                              <div className="inline-flex rounded-lg border border-emerald-300 bg-white p-0.5 text-xs font-semibold shadow-2xs">
                                <button
                                  type="button"
                                  onClick={() => updateActiveLampiran({ mode: 'tabel' })}
                                  className={`px-3 py-1 rounded-md transition-all ${
                                    (currentActiveLampiran.mode || 'tabel') === 'tabel'
                                      ? 'bg-emerald-700 text-white shadow-2xs'
                                      : 'text-slate-600 hover:text-emerald-800'
                                  }`}
                                >
                                  Tabel Rincian Data
                                </button>
                                <button
                                  type="button"
                                  onClick={() => updateActiveLampiran({ mode: 'teks' })}
                                  className={`px-3 py-1 rounded-md transition-all ${
                                    currentActiveLampiran.mode === 'teks'
                                      ? 'bg-emerald-700 text-white shadow-2xs'
                                      : 'text-slate-600 hover:text-emerald-800'
                                  }`}
                                >
                                  Uraian Teks Bebas
                                </button>
                                <button
                                  type="button"
                                  onClick={() => updateActiveLampiran({ mode: 'kombinasi' })}
                                  className={`px-3 py-1 rounded-md transition-all ${
                                    currentActiveLampiran.mode === 'kombinasi'
                                      ? 'bg-emerald-700 text-white shadow-2xs'
                                      : 'text-slate-600 hover:text-emerald-800'
                                  }`}
                                >
                                  Kombinasi (Teks & Tabel)
                                </button>
                              </div>
                            </div>

                            {/* Pengantar Lampiran (Opsional) */}
                            {(currentActiveLampiran.mode === 'kombinasi' || currentActiveLampiran.pengantar) && (
                              <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-200">
                                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                                  Teks Pengantar Lampiran (Opsional)
                                </label>
                                <RichTextField
                                  rows={2}
                                  value={currentActiveLampiran.pengantar || ''}
                                  onChange={(val) => updateActiveLampiran({ pengantar: val })}
                                  placeholder="Berikut rincian pembagian tugas mengajar bagi dewan guru dan tenaga kependidikan tahun ajaran 2026/2027:"
                                />
                              </div>
                            )}

                            {/* TABEL RINCIAN LAMPIRAN */}
                            {((currentActiveLampiran.mode || 'tabel') === 'tabel' || currentActiveLampiran.mode === 'kombinasi') && (
                              <div className="bg-slate-50/70 p-3 rounded-xl border border-slate-200 space-y-3">
                                {/* Toolbar Tabel & Konten Dinamis */}
                                {(() => {
                                    const activeColumns = getActiveLampiranColumns(currentActiveLampiran);
                                    return (
                                      <>
                                        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
                                          <div className="flex items-center gap-1.5">
                                            <span className="text-xs font-bold text-slate-800">
                                              Tabel Rincian ({currentActiveLampiran.label || `Lampiran ${skActiveLampiranIndex + 1}`})
                                            </span>
                                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-semibold border border-emerald-200">
                                              {currentActiveLampiran.tabel?.length || 0} baris
                                            </span>
                                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 font-semibold border border-indigo-200">
                                              {activeColumns.length} kolom
                                            </span>
                                          </div>

                                          <div className="flex flex-wrap items-center gap-1.5">
                                            {/* Tambah Baris */}
                                            <button
                                              type="button"
                                              onClick={handleTambahBarisSkLampiran}
                                              className="text-xs text-emerald-800 bg-emerald-50 hover:bg-emerald-100 font-bold flex items-center gap-1 px-2.5 py-1 rounded border border-emerald-300 transition-colors shadow-2xs cursor-pointer"
                                              title="Tambah baris baru ke tabel lampiran ini"
                                            >
                                              <Plus className="w-3.5 h-3.5" />
                                              <span>Tambah Baris</span>
                                            </button>

                                            {/* Tambah Kolom Baru */}
                                            <button
                                              type="button"
                                              onClick={handleTambahKolomSkLampiran}
                                              className="text-xs text-indigo-800 bg-indigo-50 hover:bg-indigo-100 font-bold flex items-center gap-1 px-2.5 py-1 rounded border border-indigo-300 transition-colors shadow-2xs cursor-pointer"
                                              title="Tambah kolom baru ke tabel lampiran ini"
                                            >
                                              <Columns className="w-3.5 h-3.5" />
                                              <span>+ Tambah Kolom</span>
                                            </button>

                                            {/* Toggle Pengaturan Kolom */}
                                            <button
                                              type="button"
                                              onClick={() => setShowSkColumnSettings(!showSkColumnSettings)}
                                              className={`text-xs font-bold flex items-center gap-1 px-2.5 py-1 rounded border transition-colors shadow-2xs cursor-pointer ${
                                                showSkColumnSettings
                                                  ? 'bg-slate-800 text-white border-slate-900 ring-2 ring-slate-400/30'
                                                  : 'text-slate-700 bg-white hover:bg-slate-100 border-slate-300'
                                              }`}
                                              title="Buka pengaturan rincian & preset kolom tabel"
                                            >
                                              <Settings2 className="w-3.5 h-3.5" />
                                              <span>Pengaturan Kolom ({activeColumns.length})</span>
                                            </button>

                                            {/* Dropdown Pilih Guru dari Database */}
                                            <div className="relative">
                                              <select
                                                value=""
                                                onChange={(e) => {
                                                  if (e.target.value) {
                                                    handlePilihGuruKeSkLampiran(e.target.value);
                                                  }
                                                }}
                                                className="text-xs text-slate-700 bg-white border border-slate-300 rounded px-2 py-1 font-semibold focus:ring-1 focus:ring-emerald-500 focus:outline-none cursor-pointer"
                                              >
                                                <option value="">+ Pilih Guru (Database)...</option>
                                                {guruList.map((g) => (
                                                  <option key={g.id} value={g.id}>
                                                    {g.nama} ({g.jabatan})
                                                  </option>
                                                ))}
                                              </select>
                                            </div>

                                            {/* Template Otomatis */}
                                            <button
                                              type="button"
                                              onClick={handleMuatSemuaGuruKeSkLampiran}
                                              className="text-[11px] text-blue-700 hover:text-blue-900 bg-blue-50 hover:bg-blue-100 px-2 py-1 rounded border border-blue-200 font-semibold transition-colors cursor-pointer"
                                              title="Muat seluruh data dewan guru ke tabel lampiran ini"
                                            >
                                              Muat Semua Guru ({guruList.length})
                                            </button>

                                            <button
                                              type="button"
                                              onClick={handleTemplatePanitiaSkLampiran}
                                              className="text-[11px] text-amber-800 hover:text-amber-950 bg-amber-50 hover:bg-amber-100 px-2 py-1 rounded border border-amber-200 font-semibold transition-colors cursor-pointer"
                                              title="Muat susunan panitia kegiatan standar (4 Kolom)"
                                            >
                                              Template Panitia
                                            </button>
                                          </div>
                                        </div>

                                        {/* PANEL PENGATURAN KOLOM TABEL (BISA DITAMBAH, DIUBAH, DIHAPUS, DIGESER) */}
                                        {showSkColumnSettings && (
                                          <div className="bg-slate-100/90 p-3 rounded-xl border border-indigo-200 space-y-3 animate-in fade-in duration-150">
                                            <div className="flex flex-wrap items-center justify-between gap-2">
                                              <div>
                                                <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                                                  <Columns className="w-4 h-4 text-indigo-700" />
                                                  Pengaturan Kolom Tabel ({activeColumns.length} Kolom Aktif)
                                                </span>
                                                <p className="text-[10px] text-slate-500 mt-0.5">
                                                  Anda dapat menambah, menghapus, mengubah judul kolom, mengatur perataan (align), atau memilih template preset di bawah ini.
                                                </p>
                                              </div>
                                              <button
                                                type="button"
                                                onClick={handleTambahKolomSkLampiran}
                                                className="text-xs font-bold bg-indigo-700 hover:bg-indigo-800 text-white px-3 py-1 rounded-md shadow-2xs flex items-center gap-1 cursor-pointer transition-colors"
                                              >
                                                <Plus className="w-3.5 h-3.5" />
                                                <span>Tambah Kolom Baru</span>
                                              </button>
                                            </div>

                                            {/* Template Preset Kolom Cepat */}
                                            <div className="flex flex-wrap items-center gap-1.5 pt-1">
                                              <span className="text-[10px] font-bold text-slate-600 uppercase tracking-wide mr-1">
                                                Template Preset:
                                              </span>
                                              <button
                                                type="button"
                                                onClick={() => handleTerapkanPresetKolomSkLampiran('standar_6')}
                                                className="text-[10px] font-bold bg-emerald-100 hover:bg-emerald-200 text-emerald-950 border border-emerald-300 rounded px-2.5 py-1 transition-colors cursor-pointer shadow-2xs"
                                                title="No (5%), Nama/NIP (25%), Pangkat/Golongan (14%), Jabatan (15%), Tugas Mengajar (23%), Keterangan (18%)"
                                              >
                                                ⭐ 6 Kolom SK Tugas Resmi (Standar)
                                              </button>
                                              <button
                                                type="button"
                                                onClick={() => handleTerapkanPresetKolomSkLampiran('standar_5')}
                                                className="text-[10px] font-semibold bg-white hover:bg-indigo-50 text-slate-700 hover:text-indigo-800 border border-slate-300 rounded px-2 py-0.5 transition-colors cursor-pointer"
                                                title="No, Nama/NIP, Pangkat/Golongan/Jabatan, Uraian Tugas, Keterangan"
                                              >
                                                5 Kolom SK Tugas (Standar)
                                              </button>
                                              <button
                                                type="button"
                                                onClick={() => handleTerapkanPresetKolomSkLampiran('detail_6')}
                                                className="text-[10px] font-semibold bg-white hover:bg-indigo-50 text-slate-700 hover:text-indigo-800 border border-slate-300 rounded px-2 py-0.5 transition-colors cursor-pointer"
                                                title="No, Nama PTK, NIP/Gol, Jabatan Pokok, Mapel/Rombel, Beban JP"
                                              >
                                                6 Kolom Detail (dengan JP)
                                              </button>
                                              <button
                                                type="button"
                                                onClick={() => handleTerapkanPresetKolomSkLampiran('panitia_4')}
                                                className="text-[10px] font-semibold bg-white hover:bg-indigo-50 text-slate-700 hover:text-indigo-800 border border-slate-300 rounded px-2 py-0.5 transition-colors cursor-pointer"
                                                title="No, Nama/NIP, Jabatan Panitia, Uraian Tugas"
                                              >
                                                4 Kolom Panitia
                                              </button>
                                              <button
                                                type="button"
                                                onClick={() => handleTerapkanPresetKolomSkLampiran('rombel_4')}
                                                className="text-[10px] font-semibold bg-white hover:bg-indigo-50 text-slate-700 hover:text-indigo-800 border border-slate-300 rounded px-2 py-0.5 transition-colors cursor-pointer"
                                                title="No, Kelas/Rombel, Nama Wali Kelas, NIP/Golongan"
                                              >
                                                4 Kolom Rombel & Wali Kelas
                                              </button>
                                              <button
                                                type="button"
                                                onClick={() => handleTerapkanPresetKolomSkLampiran('sederhana_3')}
                                                className="text-[10px] font-semibold bg-white hover:bg-indigo-50 text-slate-700 hover:text-indigo-800 border border-slate-300 rounded px-2 py-0.5 transition-colors cursor-pointer"
                                                title="No, Uraian, Keterangan"
                                              >
                                                3 Kolom Sederhana
                                              </button>
                                            </div>

                                            {/* Baris Ringkasan Total Persentase Kolom & Tombol Seimbangkan Otomatis */}
                                            {(() => {
                                              const totalPct = activeColumns.reduce((sum, c) => sum + (parseInt(c.width || "20", 10) || 0), 0);
                                              const isPerfect = totalPct === 100;
                                              return (
                                                <div className={`p-2.5 rounded-lg border flex flex-wrap items-center justify-between gap-2 text-xs ${
                                                  isPerfect ? "bg-emerald-50 border-emerald-300 text-emerald-900" : "bg-amber-50 border-amber-300 text-amber-900"
                                                }`}>
                                                  <div className="flex items-center gap-2">
                                                    <span className={`w-2.5 h-2.5 rounded-full ${isPerfect ? "bg-emerald-600 ring-2 ring-emerald-300" : "bg-amber-500 ring-2 ring-amber-300"}`} />
                                                    <span className="font-bold">
                                                      Total Ukuran Kolom: <strong className="text-sm font-extrabold">{totalPct}%</strong>
                                                    </span>
                                                    {isPerfect ? (
                                                      <span className="text-[11px] text-emerald-800 font-semibold bg-emerald-100/90 px-2 py-0.5 rounded-full">
                                                        ✓ Pas 100% Sempurna (Sesuai Ukuran Tabel)
                                                      </span>
                                                    ) : (
                                                      <span className="text-[11px] text-amber-900 font-semibold bg-amber-100/90 px-2 py-0.5 rounded-full">
                                                        {totalPct < 100 ? `Kurang ${100 - totalPct}% agar penuh` : `Kelebihan ${totalPct - 100}%`}
                                                      </span>
                                                    )}
                                                  </div>
                                                  <button
                                                    type="button"
                                                    onClick={handleAutoBalanceColumnWidths}
                                                    className="px-3 py-1 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg font-bold text-xs text-slate-800 shadow-2xs transition-colors cursor-pointer flex items-center gap-1.5"
                                                    title="Seimbangkan otomatis proporsi kolom agar pas 100%"
                                                  >
                                                    ⚖️ Seimbangkan Otomatis ke 100%
                                                  </button>
                                                </div>
                                              );
                                            })()}

                                            {/* Daftar Kartu Kolom */}
                                            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2 pt-1">
                                              {activeColumns.map((col, cIdx) => (
                                                <div
                                                  key={col.id || cIdx}
                                                  className="p-2.5 bg-white rounded-lg border border-slate-300 shadow-2xs space-y-1.5"
                                                >
                                                  <div className="flex items-center justify-between text-[11px] font-bold text-slate-700">
                                                    <span className="flex items-center gap-1">
                                                      <span className="w-4 h-4 rounded-full bg-indigo-100 text-indigo-800 flex items-center justify-center text-[10px] font-bold">
                                                        {cIdx + 1}
                                                      </span>
                                                      <span>Kolom #{cIdx + 1}</span>
                                                    </span>
                                                    <div className="flex items-center gap-0.5">
                                                      <button
                                                        type="button"
                                                        onClick={() => handleGeserKolomSkLampiran(cIdx, 'left')}
                                                        disabled={cIdx === 0}
                                                        className={`p-0.5 rounded ${
                                                          cIdx === 0
                                                            ? 'text-slate-200 cursor-not-allowed'
                                                            : 'text-slate-500 hover:text-slate-800 hover:bg-slate-100 cursor-pointer'
                                                        }`}
                                                        title="Geser ke Kiri"
                                                      >
                                                        <ChevronLeft className="w-3.5 h-3.5" />
                                                      </button>
                                                      <button
                                                        type="button"
                                                        onClick={() => handleGeserKolomSkLampiran(cIdx, 'right')}
                                                        disabled={cIdx === activeColumns.length - 1}
                                                        className={`p-0.5 rounded ${
                                                          cIdx === activeColumns.length - 1
                                                            ? 'text-slate-200 cursor-not-allowed'
                                                            : 'text-slate-500 hover:text-slate-800 hover:bg-slate-100 cursor-pointer'
                                                        }`}
                                                        title="Geser ke Kanan"
                                                      >
                                                        <ChevronRight className="w-3.5 h-3.5" />
                                                      </button>
                                                      {activeColumns.length > 1 && (
                                                        <button
                                                          type="button"
                                                          onClick={() => handleHapusKolomSkLampiran(col.id)}
                                                          className="p-0.5 text-slate-400 hover:text-rose-600 rounded hover:bg-rose-50 cursor-pointer transition-colors"
                                                          title="Hapus Kolom Ini"
                                                        >
                                                          <Trash2 className="w-3.5 h-3.5" />
                                                        </button>
                                                      )}
                                                    </div>
                                                  </div>

                                                  <div>
                                                    <label className="block text-[10px] font-bold text-slate-500 mb-0.5">
                                                      Judul Kolom:
                                                    </label>
                                                    <input
                                                      type="text"
                                                      value={col.label}
                                                      onChange={(e) => handleUpdateKolomSkLampiran(col.id, { label: e.target.value })}
                                                      placeholder={`Judul Kolom ${cIdx + 1}`}
                                                      className="w-full text-xs font-bold border border-slate-300 rounded px-2 py-1 bg-slate-50 focus:bg-white focus:ring-1 focus:ring-indigo-500 focus:outline-none"
                                                    />
                                                  </div>

                                                  {/* OPSI MENGATUR PERSENTASE UKURAN KOLOM */}
                                                  <div className="bg-slate-50 p-2 rounded-lg border border-slate-200 space-y-1.5">
                                                    <div className="flex items-center justify-between text-[10px] font-bold text-slate-600">
                                                      <span>Persentase Ukuran:</span>
                                                      <span className="text-indigo-700 font-extrabold text-xs">{col.width || "20%"}</span>
                                                    </div>
                                                    <div className="flex items-center gap-1.5">
                                                      <input
                                                        type="number"
                                                        min={3}
                                                        max={85}
                                                        value={parseInt(col.width || "20", 10) || 20}
                                                        onChange={(e) => {
                                                          const val = Math.max(2, Math.min(95, parseInt(e.target.value, 10) || 5));
                                                          handleUpdateKolomSkLampiran(col.id, { width: `${val}%` });
                                                        }}
                                                        className="w-14 text-xs font-bold border border-slate-300 rounded px-1.5 py-0.5 text-center bg-white focus:ring-1 focus:ring-indigo-500"
                                                      />
                                                      <span className="text-xs font-bold text-slate-600">%</span>
                                                      <div className="flex items-center gap-0.5 ml-auto">
                                                        <button
                                                          type="button"
                                                          onClick={() => {
                                                            const cur = parseInt(col.width || "20", 10) || 20;
                                                            handleUpdateKolomSkLampiran(col.id, { width: `${Math.max(3, cur - 1)}%` });
                                                          }}
                                                          className="px-1.5 py-0.5 text-[10px] font-bold bg-white hover:bg-slate-100 text-slate-700 rounded border border-slate-300 cursor-pointer"
                                                          title="Kurangi 1%"
                                                        >
                                                          -1%
                                                        </button>
                                                        <button
                                                          type="button"
                                                          onClick={() => {
                                                            const cur = parseInt(col.width || "20", 10) || 20;
                                                            handleUpdateKolomSkLampiran(col.id, { width: `${Math.min(90, cur + 1)}%` });
                                                          }}
                                                          className="px-1.5 py-0.5 text-[10px] font-bold bg-white hover:bg-slate-100 text-slate-700 rounded border border-slate-300 cursor-pointer"
                                                          title="Tambah 1%"
                                                        >
                                                          +1%
                                                        </button>
                                                      </div>
                                                    </div>
                                                    <div className="flex flex-wrap gap-1 pt-0.5">
                                                      {["5%", "10%", "14%", "15%", "18%", "23%", "25%", "28%"].map((wPreset) => (
                                                        <button
                                                          key={wPreset}
                                                          type="button"
                                                          onClick={() => handleUpdateKolomSkLampiran(col.id, { width: wPreset })}
                                                          className={`text-[9px] px-1.5 py-0.2 rounded border transition-colors cursor-pointer ${
                                                            (col.width || "20%") === wPreset
                                                              ? "bg-indigo-700 text-white border-indigo-800 font-bold"
                                                              : "bg-white hover:bg-indigo-50 text-slate-600 border-slate-200"
                                                          }`}
                                                        >
                                                          {wPreset}
                                                        </button>
                                                      ))}
                                                    </div>
                                                  </div>

                                                  <div className="flex items-center justify-between gap-1 pt-1 border-t border-slate-100">
                                                    <span className="text-[10px] text-slate-500 font-medium">Perataan:</span>
                                                    <div className="flex items-center gap-0.5 bg-slate-100 p-0.5 rounded border border-slate-200">
                                                      <button
                                                        type="button"
                                                        onClick={() => handleUpdateKolomSkLampiran(col.id, { align: 'left' })}
                                                        className={`p-1 rounded ${
                                                          (col.align || 'left') === 'left' ? 'bg-white text-indigo-700 shadow-2xs font-bold' : 'text-slate-400 hover:text-slate-700'
                                                        }`}
                                                        title="Rata Kiri"
                                                      >
                                                        <AlignLeft className="w-3 h-3" />
                                                      </button>
                                                      <button
                                                        type="button"
                                                        onClick={() => handleUpdateKolomSkLampiran(col.id, { align: 'center' })}
                                                        className={`p-1 rounded ${
                                                          col.align === 'center' ? 'bg-white text-indigo-700 shadow-2xs font-bold' : 'text-slate-400 hover:text-slate-700'
                                                        }`}
                                                        title="Rata Tengah"
                                                      >
                                                        <AlignCenter className="w-3 h-3" />
                                                      </button>
                                                      <button
                                                        type="button"
                                                        onClick={() => handleUpdateKolomSkLampiran(col.id, { align: 'right' })}
                                                        className={`p-1 rounded ${
                                                          col.align === 'right' ? 'bg-white text-indigo-700 shadow-2xs font-bold' : 'text-slate-400 hover:text-slate-700'
                                                        }`}
                                                        title="Rata Kanan"
                                                      >
                                                        <AlignRight className="w-3 h-3" />
                                                      </button>
                                                    </div>
                                                  </div>
                                                </div>
                                              ))}
                                            </div>
                                          </div>
                                        )}

                                        {/* TABEL RESPONSIVE MULTI-KOLOM (OTOMATIS MENYESUAIKAN KOLOM & WRAP TEXT) */}
                                        <div className="overflow-x-auto border border-slate-300 rounded-lg bg-white shadow-2xs">
                                          <table className="w-full border-collapse text-xs min-w-[620px]">
                                            {/* Header Tabel Dinamis */}
                                            <thead>
                                              <tr className="bg-slate-100 border-b border-slate-300 text-slate-700 font-bold">
                                                <th className="p-2 border-r border-slate-200 text-center w-14 bg-slate-200/60 text-[11px]">
                                                  No/Aksi
                                                </th>
                                                {activeColumns.map((col, cIdx) => (
                                                  <th
                                                    key={col.id || cIdx}
                                                    className="p-1.5 border-r border-slate-200 text-left align-top min-w-[130px]"
                                                    style={{ width: col.width || "auto" }}
                                                  >
                                                    <div className="space-y-1">
                                                      <div className="flex items-center justify-between gap-1">
                                                        <span className="text-[10px] text-slate-500 font-semibold uppercase tracking-wider">
                                                          Kolom {cIdx + 1}
                                                        </span>
                                                        <div className="flex items-center gap-0.5">
                                                          {cIdx > 0 && (
                                                            <button
                                                              type="button"
                                                              onClick={() => handleGeserKolomSkLampiran(cIdx, 'left')}
                                                              className="p-0.5 text-slate-400 hover:text-slate-800 rounded hover:bg-slate-200"
                                                              title="Geser Kolom ke Kiri"
                                                            >
                                                              <ChevronLeft className="w-3 h-3" />
                                                            </button>
                                                          )}
                                                          {cIdx < activeColumns.length - 1 && (
                                                            <button
                                                              type="button"
                                                              onClick={() => handleGeserKolomSkLampiran(cIdx, 'right')}
                                                              className="p-0.5 text-slate-400 hover:text-slate-800 rounded hover:bg-slate-200"
                                                              title="Geser Kolom ke Kanan"
                                                            >
                                                              <ChevronRight className="w-3 h-3" />
                                                            </button>
                                                          )}
                                                          {activeColumns.length > 1 && (
                                                            <button
                                                              type="button"
                                                              onClick={() => handleHapusKolomSkLampiran(col.id)}
                                                              className="p-0.5 text-slate-400 hover:text-rose-600 rounded hover:bg-rose-50"
                                                              title="Hapus Kolom Ini"
                                                            >
                                                              <Trash2 className="w-3 h-3" />
                                                            </button>
                                                          )}
                                                        </div>
                                                      </div>
                                                      <input
                                                        type="text"
                                                        value={col.label}
                                                        onChange={(e) => handleUpdateKolomSkLampiran(col.id, { label: e.target.value })}
                                                        placeholder={`Judul Kolom ${cIdx + 1}`}
                                                        className="w-full text-xs font-bold border border-slate-300 rounded px-1.5 py-1 bg-white focus:ring-1 focus:ring-emerald-500 focus:outline-none"
                                                      />
                                                      {/* Pengatur Ukuran Persentase Langsung pada Header Kolom */}
                                                      <div className="flex items-center justify-between gap-1 pt-0.5 text-[10px]">
                                                        <span className="text-slate-400 font-medium">Lebar:</span>
                                                        <div className="flex items-center gap-0.5">
                                                          <input
                                                            type="number"
                                                            min={3}
                                                            max={85}
                                                            value={parseInt(col.width || "20", 10) || 20}
                                                            onChange={(e) => {
                                                              const val = Math.max(2, Math.min(95, parseInt(e.target.value, 10) || 5));
                                                              handleUpdateKolomSkLampiran(col.id, { width: `${val}%` });
                                                            }}
                                                            className="w-11 text-[11px] font-bold border border-slate-300 rounded px-1 py-0.2 text-center bg-slate-50 hover:bg-white focus:bg-white focus:ring-1 focus:ring-indigo-500"
                                                            title="Ubah persentase lebar kolom ini"
                                                          />
                                                          <span className="font-bold text-slate-500">%</span>
                                                        </div>
                                                      </div>
                                                    </div>
                                                  </th>
                                                ))}
                                              </tr>
                                            </thead>

                                            {/* Body Tabel Dinamis */}
                                            <tbody className="divide-y divide-slate-200">
                                              {(currentActiveLampiran.tabel || []).map((row, rIdx) => (
                                                <tr key={row.id || rIdx} className="hover:bg-slate-50/80 transition-colors">
                                                  {/* Kontrol Baris & Nomor */}
                                                  <td className="p-1.5 border-r border-slate-200 text-center align-middle bg-slate-50/50 w-14">
                                                    <div className="flex flex-col items-center justify-center gap-0.5">
                                                      <span className="text-[10px] font-bold text-slate-500">#{rIdx + 1}</span>
                                                      <div className="flex items-center gap-0.5">
                                                        {rIdx > 0 && (
                                                          <button
                                                            type="button"
                                                            onClick={() => {
                                                              const currentRows = [...(currentActiveLampiran.tabel || [])];
                                                              const temp = currentRows[rIdx - 1];
                                                              currentRows[rIdx - 1] = currentRows[rIdx];
                                                              currentRows[rIdx] = temp;
                                                              updateActiveLampiran({ tabel: currentRows });
                                                            }}
                                                            className="p-0.5 text-slate-400 hover:text-slate-700"
                                                            title="Geser Baris Ke Atas"
                                                          >
                                                            <ChevronUp className="w-3 h-3" />
                                                          </button>
                                                        )}
                                                        {rIdx < (currentActiveLampiran.tabel?.length || 0) - 1 && (
                                                          <button
                                                            type="button"
                                                            onClick={() => {
                                                              const currentRows = [...(currentActiveLampiran.tabel || [])];
                                                              const temp = currentRows[rIdx + 1];
                                                              currentRows[rIdx + 1] = currentRows[rIdx];
                                                              currentRows[rIdx] = temp;
                                                              updateActiveLampiran({ tabel: currentRows });
                                                            }}
                                                            className="p-0.5 text-slate-400 hover:text-slate-700"
                                                            title="Geser Baris Ke Bawah"
                                                          >
                                                            <ChevronDown className="w-3 h-3" />
                                                          </button>
                                                        )}
                                                      </div>
                                                      <button
                                                        type="button"
                                                        onClick={() => {
                                                          const currentRows = (currentActiveLampiran.tabel || []).filter((_, i) => i !== rIdx);
                                                          updateActiveLampiran({ tabel: currentRows });
                                                        }}
                                                        className="p-0.5 text-slate-400 hover:text-rose-600 transition-colors cursor-pointer"
                                                        title="Hapus Baris Ini"
                                                      >
                                                        <Trash2 className="w-3 h-3" />
                                                      </button>
                                                    </div>
                                                  </td>

                                                  {/* Sel Dinamis Untuk Setiap Kolom (Wrap-Text Otomatis) */}
                                                  {activeColumns.map((col, cIdx) => {
                                                    const cellValue = getLampiranCellValue(row, col, rIdx);
                                                    const isNoCol = cIdx === 0 && (col.id === 'c_no' || col.key === 'no' || /^(no|nomor)\.?$/i.test(col.label.trim()));
                                                    return (
                                                      <td key={col.id || cIdx} className="p-1.5 border-r border-slate-200 align-top">
                                                        <textarea
                                                          rows={isNoCol ? 1 : 2}
                                                          value={cellValue}
                                                          onChange={(e) => handleUbahSelSkLampiran(rIdx, col, e.target.value)}
                                                          placeholder={col.label}
                                                          className={`w-full text-xs border border-slate-300 rounded px-2 py-1.5 bg-white focus:ring-1 focus:ring-emerald-500 focus:outline-none resize-y ${
                                                            isNoCol
                                                              ? 'text-center font-bold'
                                                              : col.align === 'center'
                                                              ? 'text-center'
                                                              : col.align === 'right'
                                                              ? 'text-right'
                                                              : 'text-left'
                                                          }`}
                                                          style={{ minWidth: isNoCol ? '45px' : '110px' }}
                                                        />
                                                      </td>
                                                    );
                                                  })}
                                                </tr>
                                              ))}

                                              {(!currentActiveLampiran.tabel || currentActiveLampiran.tabel.length === 0) && (
                                                <tr>
                                                  <td
                                                    colSpan={activeColumns.length + 1}
                                                    className="p-6 text-center text-slate-500 text-xs italic bg-slate-50"
                                                  >
                                                    Belum ada baris dalam tabel lampiran ini. Klik &quot;+ Tambah Baris&quot; atau &quot;Muat Semua Guru&quot; di atas untuk mengisi data.
                                                  </td>
                                                </tr>
                                              )}
                                            </tbody>
                                          </table>
                                        </div>
                                      </>
                                    );
                                  })()}
                              </div>
                            )}

                            {/* URAIAN TEKS BEBAS & BUTIR RINCIAN */}
                            {(currentActiveLampiran.mode === 'teks' || currentActiveLampiran.mode === 'kombinasi') && (() => {
                              const activeUraianList = getActiveLampiranUraianList(currentActiveLampiran);
                              return (
                                <div className="bg-slate-50/70 p-3.5 rounded-xl border border-slate-200 space-y-3">
                                  {/* Header & Toolbar Uraian Teks */}
                                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-200">
                                    <div className="flex items-center gap-2">
                                      <div className="w-7 h-7 rounded-lg bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
                                        <FileText className="w-4 h-4" />
                                      </div>
                                      <div>
                                        <div className="flex items-center gap-1.5">
                                          <span className="text-xs font-bold text-slate-800">
                                            Uraian Teks / Narasi ({currentActiveLampiran.label || `Lampiran ${skActiveLampiranIndex + 1}`})
                                          </span>
                                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-semibold border border-emerald-200">
                                            {activeUraianList.length} Butir Teks
                                          </span>
                                        </div>
                                        <p className="text-[10px] text-slate-500">
                                          Tuliskan uraian butir keputusan, petunjuk teknis, wewenang, hak & kewajiban dalam format butir terstruktur.
                                        </p>
                                      </div>
                                    </div>

                                    {/* Action Buttons: Tambah Uraian Teks */}
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      {/* Tombol Utama Tambah Uraian Teks */}
                                      <button
                                        type="button"
                                        onClick={() => handleTambahUraianTeks('angka')}
                                        className="text-xs text-white bg-emerald-700 hover:bg-emerald-800 font-bold flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors shadow-2xs cursor-pointer"
                                        title="Tambah butir uraian teks bernomor baru (1., 2., dst.)"
                                      >
                                        <Plus className="w-4 h-4" />
                                        <span>+ Tambah Uraian Teks</span>
                                      </button>

                                      {/* Pilihan Gaya Penomoran */}
                                      <div className="flex items-center bg-white border border-slate-300 rounded-lg p-0.5 shadow-2xs">
                                        <button
                                          type="button"
                                          onClick={() => handleTambahUraianTeks('huruf')}
                                          className="text-[11px] text-slate-700 hover:text-emerald-700 hover:bg-emerald-50 px-2 py-1 rounded font-semibold transition-colors cursor-pointer"
                                          title="Tambah butir huruf (a., b., c., dst.)"
                                        >
                                          + Butir a, b
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => handleTambahUraianTeks('strip')}
                                          className="text-[11px] text-slate-700 hover:text-emerald-700 hover:bg-emerald-50 px-2 py-1 rounded font-semibold transition-colors cursor-pointer"
                                          title="Tambah butir strip (-)"
                                        >
                                          + Strip (-)
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => handleTambahUraianTeks('paragraf')}
                                          className="text-[11px] text-slate-700 hover:text-emerald-700 hover:bg-emerald-50 px-2 py-1 rounded font-semibold transition-colors cursor-pointer"
                                          title="Tambah paragraf narasi tanpa nomor"
                                        >
                                          + Paragraf
                                        </button>
                                      </div>

                                      {/* Toggle Mode: Format Butir vs Teks Utuh */}
                                      <div className="flex items-center bg-slate-200 p-0.5 rounded-lg text-xs font-semibold">
                                        <button
                                          type="button"
                                          onClick={() => setSkUraianViewMode('daftar')}
                                          className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer flex items-center gap-1 ${
                                            skUraianViewMode === 'daftar'
                                              ? 'bg-white text-emerald-800 shadow-2xs font-bold'
                                              : 'text-slate-600 hover:text-slate-900'
                                          }`}
                                          title="Tampilkan dalam bentuk kartu butir rincian terpisah"
                                        >
                                          <ListOrdered className="w-3.5 h-3.5" />
                                          <span>Mode Butir</span>
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => setSkUraianViewMode('manual')}
                                          className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer flex items-center gap-1 ${
                                            skUraianViewMode === 'manual'
                                              ? 'bg-white text-emerald-800 shadow-2xs font-bold'
                                              : 'text-slate-600 hover:text-slate-900'
                                          }`}
                                          title="Tampilkan dalam editor teks multiline utuh"
                                        >
                                          <FileText className="w-3.5 h-3.5" />
                                          <span>Editor Bebas</span>
                                        </button>
                                      </div>
                                    </div>
                                  </div>

                                  {/* Baris Template Instan */}
                                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] bg-white p-2 rounded-lg border border-slate-200">
                                    <span className="font-bold text-slate-600 flex items-center gap-1 mr-1">
                                      <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                                      Template Cepat:
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => handleTerapkanTemplateUraian('tugas')}
                                      className="px-2 py-0.5 rounded border border-blue-200 bg-blue-50 text-blue-800 hover:bg-blue-100 font-semibold cursor-pointer transition-colors"
                                    >
                                      Rincian Tugas Guru & Administrasi
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleTerapkanTemplateUraian('ketentuan')}
                                      className="px-2 py-0.5 rounded border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 font-semibold cursor-pointer transition-colors"
                                    >
                                      Ketentuan Umum SK & Klausul
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleTerapkanTemplateUraian('panitia')}
                                      className="px-2 py-0.5 rounded border border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100 font-semibold cursor-pointer transition-colors"
                                    >
                                      Uraian Tanggung Jawab Panitia
                                    </button>
                                  </div>

                                  {/* TAMPILAN MODE 1: BUTIR-BUTIR TERSTRUKTUR (KARTU PER POIN/PARAGRAF) */}
                                  {skUraianViewMode === 'daftar' && (
                                    <div className="space-y-2.5">
                                      {activeUraianList.length > 0 ? (
                                        <div className="space-y-2 max-h-[440px] overflow-y-auto pr-1">
                                          {activeUraianList.map((item, idx) => (
                                            <div
                                              key={item.id || idx}
                                              className="p-2.5 bg-white rounded-xl border border-slate-300 hover:border-emerald-400 transition-colors shadow-2xs space-y-2"
                                            >
                                              {/* Baris Kontrol Atas Butir */}
                                              <div className="flex flex-wrap items-center justify-between gap-1.5 text-xs">
                                                <div className="flex items-center gap-1.5 flex-1 min-w-[200px]">
                                                  <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-800 font-bold flex items-center justify-center text-[10px] shrink-0">
                                                    {idx + 1}
                                                  </span>
                                                  {/* Nomor / Prefix Butir */}
                                                  <input
                                                    type="text"
                                                    value={item.nomor || ''}
                                                    onChange={(e) => handleUpdateUraianTeks(item.id, { nomor: e.target.value })}
                                                    placeholder="No (1.)"
                                                    className="w-14 text-center font-bold text-xs border border-slate-300 rounded px-1.5 py-1 bg-slate-50 focus:bg-white focus:ring-1 focus:ring-emerald-500 focus:outline-none"
                                                    title="Label penomoran (misal: 1., 2., a., -, atau kosongkan jika berupa narasi)"
                                                  />
                                                  {/* Sub-judul Butir (Opsional) */}
                                                  <input
                                                    type="text"
                                                    value={item.judul || ''}
                                                    onChange={(e) => handleUpdateUraianTeks(item.id, { judul: e.target.value })}
                                                    placeholder="Sub-topik / Pokok Bahasan (opsional, contoh: Kewajiban Pokok)..."
                                                    className="flex-1 text-xs font-semibold border border-slate-300 rounded px-2.5 py-1 bg-slate-50 focus:bg-white focus:ring-1 focus:ring-emerald-500 focus:outline-none"
                                                    title="Sub-judul butir yang akan dicetak tebal sebelum teks (opsional)"
                                                  />
                                                </div>

                                                {/* Tombol Geser, Duplikat & Hapus */}
                                                <div className="flex items-center gap-1 shrink-0">
                                                  <button
                                                    type="button"
                                                    onClick={() => handleGeserUraianTeks(idx, 'up')}
                                                    disabled={idx === 0}
                                                    className={`p-1 rounded ${
                                                      idx === 0
                                                        ? 'text-slate-200 cursor-not-allowed'
                                                        : 'text-slate-500 hover:text-slate-800 hover:bg-slate-100 cursor-pointer'
                                                    }`}
                                                    title="Geser Butir ke Atas"
                                                  >
                                                    <ChevronUp className="w-3.5 h-3.5" />
                                                  </button>
                                                  <button
                                                    type="button"
                                                    onClick={() => handleGeserUraianTeks(idx, 'down')}
                                                    disabled={idx === activeUraianList.length - 1}
                                                    className={`p-1 rounded ${
                                                      idx === activeUraianList.length - 1
                                                        ? 'text-slate-200 cursor-not-allowed'
                                                        : 'text-slate-500 hover:text-slate-800 hover:bg-slate-100 cursor-pointer'
                                                    }`}
                                                    title="Geser Butir ke Bawah"
                                                  >
                                                    <ChevronDown className="w-3.5 h-3.5" />
                                                  </button>
                                                  <button
                                                    type="button"
                                                    onClick={() => handleDuplikatUraianTeks(idx)}
                                                    className="p-1 text-slate-500 hover:text-indigo-700 hover:bg-indigo-50 rounded cursor-pointer transition-colors"
                                                    title="Duplikat Butir Ini"
                                                  >
                                                    <Copy className="w-3.5 h-3.5" />
                                                  </button>
                                                  <button
                                                    type="button"
                                                    onClick={() => handleHapusUraianTeks(item.id)}
                                                    className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded cursor-pointer transition-colors ml-0.5"
                                                    title="Hapus Butir Ini"
                                                  >
                                                    <Trash2 className="w-3.5 h-3.5" />
                                                  </button>
                                                </div>
                                              </div>

                                              {/* Textarea Isi Butir Uraian */}
                                              <RichTextField
                                                rows={2}
                                                value={item.teks || ''}
                                                onChange={(val) => handleUpdateUraianTeks(item.id, { teks: val })}
                                                placeholder="Tuliskan isi rincian uraian, butir ketentuan, atau petunjuk pelaksanaan tugas di sini..."
                                              />
                                            </div>
                                          ))}
                                        </div>
                                      ) : (
                                        <div className="p-6 text-center border-2 border-dashed border-slate-300 rounded-xl bg-white text-slate-500 space-y-2">
                                          <FileText className="w-8 h-8 text-slate-400 mx-auto" />
                                          <p className="text-xs font-semibold text-slate-700">
                                            Belum ada butir uraian teks pada lampiran ini.
                                          </p>
                                          <p className="text-[11px] text-slate-500 max-w-md mx-auto">
                                            Klik tombol &quot;+ Tambah Uraian Teks&quot; di atas atau pilih salah satu template instan untuk mulai menambahkan isi narasi.
                                          </p>
                                        </div>
                                      )}

                                      {/* Tombol Tambah Butir di Bagian Bawah */}
                                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-200">
                                        <button
                                          type="button"
                                          onClick={() => handleTambahUraianTeks('angka')}
                                          className="text-xs text-emerald-800 bg-white hover:bg-emerald-50 border border-emerald-300 font-bold flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors shadow-2xs cursor-pointer"
                                        >
                                          <Plus className="w-4 h-4 text-emerald-600" />
                                          <span>+ Tambah Uraian Teks Baru</span>
                                        </button>
                                        <div className="flex items-center gap-1 text-[11px] text-slate-500">
                                          <span>Otomatis terformat rapi sesuai tata naskah dinas.</span>
                                        </div>
                                      </div>
                                    </div>
                                  )}

                                  {/* TAMPILAN MODE 2: EDITOR TEKS BEBAS UTUH (MULTILINE) */}
                                  {skUraianViewMode === 'manual' && (
                                    <div className="space-y-2">
                                      <div className="flex items-center justify-between text-[11px] text-slate-500">
                                        <span>Edit seluruh teks narasi secara langsung:</span>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            const currentText = currentActiveLampiran.isiTeks || '';
                                            const nextNum = (currentText.match(/^\d+\./gm)?.length || 0) + 1;
                                            const appendStr = currentText ? `\n\n${nextNum}. ` : `${nextNum}. `;
                                            const newText = currentText + appendStr;
                                            updateActiveLampiran({ isiTeks: newText });
                                          }}
                                          className="text-emerald-700 hover:text-emerald-900 font-bold flex items-center gap-1 cursor-pointer"
                                        >
                                          <Plus className="w-3.5 h-3.5" />
                                          <span>+ Sisipkan Poin Baru di Akhir</span>
                                        </button>
                                      </div>
                                      <RichTextField
                                        rows={7}
                                        value={currentActiveLampiran.isiTeks || ''}
                                        onChange={(val) => {
                                          updateActiveLampiran({ isiTeks: val, uraianList: undefined });
                                        }}
                                        placeholder="Tuliskan uraian lampiran, butir-butir pasal, petunjuk teknis pelaksanaan keputusan, atau rincian penetapan dalam bentuk narasi..."
                                        editorClassName="font-serif"
                                      />
                                    </div>
                                  )}
                                </div>
                              );
                            })()}

                            {/* Catatan Kaki Lampiran */}
                            <div className="bg-slate-50/70 p-2.5 rounded-lg border border-slate-200">
                              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                                Catatan Kaki Lampiran Ini (Opsional, Tercetak Sebelum Tanda Tangan)
                              </label>
                              <RichTextField
                                multiline={false}
                                value={currentActiveLampiran.catatan || ''}
                                onChange={(val) => updateActiveLampiran({ catatan: val })}
                                placeholder="Keputusan pembagian tugas ini wajib dilaksanakan dengan penuh rasa tanggung jawab sejak tanggal ditetapkan."
                                editorClassName="italic text-slate-700"
                              />
                            </div>
                          </div>

                          {/* Info Format Cetak & Tanda Tangan Lampiran */}
                          <div className="bg-emerald-100/70 border border-emerald-300 rounded-xl p-3 text-[11px] text-emerald-950 flex items-start gap-2.5">
                            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                            <div className="space-y-0.5">
                              <strong className="block font-bold">Otomatis Terformat Rapi Sesuai Margin & Tata Naskah Kedinasan</strong>
                              <p className="text-emerald-900/90 leading-relaxed">
                                Setiap lembar lampiran dicetak pada <strong>halaman tersendiri</strong> dengan Header Lampiran di sisi kanan atas, kolom tabel dengan <em>wrap-text otomatis</em> agar teks tidak keluar kolom dan presisi dengan margin surat (Kiri 2cm, Kanan 2cm, Atas 1cm, Bawah 2cm), serta pengesahan Tanda Tangan Kepala Sekolah di sisi kanan bawah.
                              </p>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="p-3 bg-white rounded-lg border border-dashed border-emerald-300 text-center text-xs text-slate-500">
                          Lampiran dinonaktifkan. Surat Keputusan akan diterbitkan hanya berupa naskah penetapan utama.
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* 5. SURAT TUGAS (SPT) */}
                {jenisSurat === 'surat_tugas' && (
                  <div className="space-y-3">
                    <h3 className="font-bold text-slate-900 text-xs uppercase flex items-center gap-1.5 text-emerald-800">
                      <Send className="w-4 h-4" />
                      Detail Surat Perintah Tugas (SPT)
                    </h3>

                    {/* Pilihan Sasaran / Penerima Tugas */}
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1.5">Penerima Perintah Tugas (SPT)</label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setSptTipePenerima('guru');
                          }}
                          className={`flex items-center gap-2.5 px-3 py-2.5 rounded-lg border text-left text-xs font-semibold transition-all ${
                            sptTipePenerima === 'guru'
                              ? 'bg-emerald-50 border-emerald-600 text-emerald-900 shadow-xs ring-1 ring-emerald-600'
                              : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <span className={`w-4 h-4 rounded-full border flex-shrink-0 flex items-center justify-center ${sptTipePenerima === 'guru' ? 'border-emerald-600' : 'border-slate-400'}`}>
                            {sptTipePenerima === 'guru' && <span className="w-2 h-2 rounded-full bg-emerald-600" />}
                          </span>
                          <div className="flex items-center gap-1.5 text-slate-900">
                            <UserCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                            <span>Guru / Tenaga Kependidikan</span>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSptTipePenerima('siswa');
                            if (sptSiswa.length === 0 && siswaList.length > 0) {
                              setSptSiswa([
                                {
                                  nama: siswaList[0].nama,
                                  nisn: siswaList[0].nisn || siswaList[0].nis || '-',
                                  kelas: siswaList[0].kelas || 'Kelas IV',
                                  sekolah: formatNamaSekolahIsi(sekolah.namaSekolah),
                                  keterangan: 'Peserta Kegiatan / Perlombaan',
                                },
                              ]);
                            }
                            if (!tujuan || tujuan.includes('Guru') || tujuan.includes('Workshop') || tujuan.includes('SD Negeri 1 Pekutatan')) {
                              if (siswaList.length > 0) {
                                setTujuan(siswaList[0].nama);
                              }
                            }
                            if (perihal === 'Surat Perintah Tugas Mengikuti Kegiatan Kedinasan' || perihal === 'Surat Perintah Tugas Mengikuti Workshop Penyusunan Modul Ajar KKG Gugus Pekutatan') {
                              setPerihal('Surat Perintah Tugas Mengikuti Kegiatan / Perlombaan Siswa');
                            }
                            if (sptKeperluan === 'Mengikuti Workshop Peningkatan Mutu Pembelajaran') {
                              setSptKeperluan('Mengikuti Perlombaan / Festival Siswa Tingkat Kecamatan Pekutatan');
                            }
                          }}
                          className={`flex items-center gap-2.5 px-3 py-2.5 rounded-lg border text-left text-xs font-semibold transition-all ${
                            sptTipePenerima === 'siswa'
                              ? 'bg-emerald-50 border-emerald-600 text-emerald-900 shadow-xs ring-1 ring-emerald-600'
                              : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <span className={`w-4 h-4 rounded-full border flex-shrink-0 flex items-center justify-center ${sptTipePenerima === 'siswa' ? 'border-emerald-600' : 'border-slate-400'}`}>
                            {sptTipePenerima === 'siswa' && <span className="w-2 h-2 rounded-full bg-emerald-600" />}
                          </span>
                          <div className="flex items-center gap-1.5 text-slate-900">
                            <GraduationCap className="w-4 h-4 text-emerald-700 shrink-0" />
                            <span>Siswa / Peserta Didik</span>
                          </div>
                        </button>
                      </div>
                    </div>

                    {/* Pilihan Model Pembuka Surat Tugas */}
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1.5">Model Format Pembuka Surat Tugas</label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setSptFormatPembuka('ttd_kepsek')}
                          className={`flex items-center gap-2.5 px-3 py-2.5 rounded-lg border text-left text-xs font-semibold transition-all ${
                            sptFormatPembuka === 'ttd_kepsek'
                              ? 'bg-emerald-50 border-emerald-600 text-emerald-900 shadow-xs ring-1 ring-emerald-600'
                              : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <span className={`w-4 h-4 rounded-full border flex-shrink-0 flex items-center justify-center ${sptFormatPembuka === 'ttd_kepsek' ? 'border-emerald-600' : 'border-slate-400'}`}>
                            {sptFormatPembuka === 'ttd_kepsek' && <span className="w-2 h-2 rounded-full bg-emerald-600" />}
                          </span>
                          <span className="text-slate-900">Format Kepala Sekolah Langsung</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setSptFormatPembuka('dasar')}
                          className={`flex items-center gap-2.5 px-3 py-2.5 rounded-lg border text-left text-xs font-semibold transition-all ${
                            sptFormatPembuka === 'dasar'
                              ? 'bg-emerald-50 border-emerald-600 text-emerald-900 shadow-xs ring-1 ring-emerald-600'
                              : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <span className={`w-4 h-4 rounded-full border flex-shrink-0 flex items-center justify-center ${sptFormatPembuka === 'dasar' ? 'border-emerald-600' : 'border-slate-400'}`}>
                            {sptFormatPembuka === 'dasar' && <span className="w-2 h-2 rounded-full bg-emerald-600" />}
                          </span>
                          <span className="text-slate-900">Format Berdasarkan Surat (Dasar)</span>
                        </button>
                      </div>
                    </div>

                    {sptFormatPembuka === 'dasar' && (
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Dasar Surat / Instruksi Tugas *</label>
                        <RichTextField
                          multiline={false}
                          placeholder="Contoh: Surat Undangan dari Dinas Dikpora Kab. Jembrana No: 400.3.12/..."
                          value={sptDasar}
                          onChange={setSptDasar}
                        />
                      </div>
                    )}

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Untuk Keperluan / Menghadiri</label>
                      <RichTextField
                        multiline={false}
                        placeholder="Contoh: Mengikuti Bimbingan Teknis Kurikulum Merdeka Jenjang SD"
                        value={sptKeperluan}
                        onChange={setSptKeperluan}
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Tempat Pelaksanaan Tugas</label>
                        <RichTextField
                          multiline={false}
                          placeholder="Contoh: Aula Dinas Dikpora Jembrana"
                          value={sptTempat}
                          onChange={setSptTempat}
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Waktu Pelaksanaan</label>
                        <input
                          type="text"
                          placeholder="Contoh: 08.30 WITA s.d. Selesai"
                          value={sptWaktu}
                          onChange={(e) => setSptWaktu(e.target.value)}
                          className="w-full border border-slate-300 rounded-lg px-3 py-2 bg-white focus:ring-2 focus:ring-emerald-600 focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Tanggal Mulai Tugas</label>
                        <KalenderKecilInput
                          allowClear
                          value={sptTglMulai}
                          onChange={setSptTglMulai}
                          accentColor="emerald"
                          title="Pilih Tanggal Mulai Tugas"
                          className="rounded-lg py-2"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Tanggal Selesai Tugas</label>
                        <KalenderKecilInput
                          allowClear
                          value={sptTglSelesai}
                          onChange={setSptTglSelesai}
                          accentColor="emerald"
                          title="Pilih Tanggal Selesai Tugas"
                          className="rounded-lg py-2"
                        />
                      </div>
                    </div>

                    {/* Pegawai yang ditugaskan */}
                    {sptTipePenerima === 'guru' && (
                      <div className="border-t border-slate-200 pt-3">
                        <div className="flex items-center justify-between mb-2">
                          <div>
                            <label className="font-bold text-slate-800 text-xs sm:text-sm">Daftar Guru yang Ditugaskan:</label>
                            <p className="text-[11px] text-slate-500">Lengkapi identitas: Nama, NIP/NIPPPK, Pangkat/Golongan, dan Jabatan.</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              const defaultGuru = guruList[0];
                              setSptPegawai([
                                ...sptPegawai,
                                {
                                  nama: defaultGuru?.nama || '',
                                  nip: defaultGuru?.nip || defaultGuru?.nuptk || '-',
                                  pangkatGol: defaultGuru?.pangkatGol || '-',
                                  jabatan: defaultGuru?.jabatan || 'Guru SD Negeri 1 Pekutatan',
                                },
                              ]);
                            }}
                            className="px-2.5 py-1 text-xs bg-emerald-50 text-emerald-800 border border-emerald-300 hover:bg-emerald-100 rounded-lg font-bold transition-all shadow-2xs"
                          >
                            + Tambah Guru
                          </button>
                        </div>

                        {sptPegawai.length === 0 ? (
                          <div className="p-3 text-center bg-slate-50 border border-dashed border-slate-300 rounded-xl text-slate-500 text-xs">
                            Belum ada guru yang ditugaskan. Silakan klik <strong>+ Tambah Guru</strong>.
                          </div>
                        ) : (
                          <div className="space-y-3">
                            {sptPegawai.map((p, idx) => (
                              <div key={idx} className="bg-slate-50/70 p-3 rounded-xl border border-slate-200 space-y-2.5">
                                <div className="flex items-center justify-between gap-2 border-b border-slate-200/80 pb-2">
                                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700">
                                    <span className="w-5 h-5 rounded-full bg-emerald-800 text-white flex items-center justify-center text-[11px] font-bold">
                                      {idx + 1}
                                    </span>
                                    Guru / Pegawai #{idx + 1}
                                  </span>

                                  <div className="flex items-center gap-2">
                                    <select
                                      value=""
                                      onChange={(e) => {
                                        const selected = guruList.find((g) => g.id === e.target.value);
                                        if (selected) {
                                          const updated = [...sptPegawai];
                                          updated[idx] = {
                                            nama: selected.nama,
                                            nip: selected.nip || selected.nuptk || '-',
                                            pangkatGol: selected.pangkatGol || '-',
                                            jabatan: selected.jabatan || 'Guru SD Negeri 1 Pekutatan',
                                          };
                                          setSptPegawai(updated);
                                        }
                                      }}
                                      className="text-[11px] bg-white border border-slate-300 rounded-lg px-2 py-1 focus:outline-none focus:ring-1 focus:ring-emerald-600 text-slate-600"
                                    >
                                      <option value="">-- Pilih dari Data Guru --</option>
                                      {guruList.map((g) => (
                                        <option key={g.id} value={g.id}>
                                          {g.nama} ({g.nip ? `NIP. ${g.nip}` : g.jabatan})
                                        </option>
                                      ))}
                                    </select>

                                    <button
                                      type="button"
                                      onClick={() => {
                                        setSptPegawai(sptPegawai.filter((_, i) => i !== idx));
                                      }}
                                      className="text-rose-500 hover:text-rose-700 hover:bg-rose-50 p-1 rounded transition-colors"
                                      title="Hapus Guru"
                                    >
                                      <X className="w-4 h-4" />
                                    </button>
                                  </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                                  <div>
                                    <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Nama & Gelar *</label>
                                    <input
                                      type="text"
                                      value={p.nama || ''}
                                      placeholder="Nama Lengkap dan Gelar"
                                      onChange={(e) => {
                                        const updated = [...sptPegawai];
                                        updated[idx] = { ...updated[idx], nama: e.target.value };
                                        setSptPegawai(updated);
                                      }}
                                      className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 focus:ring-1 focus:ring-emerald-600 focus:outline-none"
                                    />
                                  </div>

                                  <div>
                                    <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">NIP / NIPPPK *</label>
                                    <input
                                      type="text"
                                      value={p.nip || ''}
                                      placeholder="NIP / NIPPPK atau tanda -"
                                      onChange={(e) => {
                                        const updated = [...sptPegawai];
                                        updated[idx] = { ...updated[idx], nip: e.target.value };
                                        setSptPegawai(updated);
                                      }}
                                      className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 focus:ring-1 focus:ring-emerald-600 focus:outline-none"
                                    />
                                  </div>

                                  <div>
                                    <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Pangkat / Golongan *</label>
                                    <input
                                      type="text"
                                      value={p.pangkatGol || ''}
                                      placeholder="Contoh: Pembina / IV/a atau IX atau -"
                                      onChange={(e) => {
                                        const updated = [...sptPegawai];
                                        updated[idx] = { ...updated[idx], pangkatGol: e.target.value };
                                        setSptPegawai(updated);
                                      }}
                                      className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 focus:ring-1 focus:ring-emerald-600 focus:outline-none"
                                    />
                                  </div>

                                  <div>
                                    <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Jabatan *</label>
                                    <input
                                      type="text"
                                      value={p.jabatan || ''}
                                      placeholder="Contoh: Guru Kelas IV / Guru PJOK"
                                      onChange={(e) => {
                                        const updated = [...sptPegawai];
                                        updated[idx] = { ...updated[idx], jabatan: e.target.value };
                                        setSptPegawai(updated);
                                      }}
                                      className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 focus:ring-1 focus:ring-emerald-600 focus:outline-none"
                                    />
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Siswa yang ditugaskan */}
                    {sptTipePenerima === 'siswa' && (
                      <div className="border-t border-slate-200 pt-3">
                        <div className="flex items-center justify-between mb-2">
                          <div>
                            <label className="font-bold text-slate-800 text-xs sm:text-sm flex items-center gap-1.5">
                              <GraduationCap className="w-4 h-4 text-emerald-700" />
                              Daftar Siswa yang Ditugaskan:
                            </label>
                            <p className="text-[11px] text-slate-500">
                              Lengkapi identitas: Nama, NISN/NIS, Kelas, dan Asal Sekolah.
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              const defaultSiswa = siswaList[sptSiswa.length % (siswaList.length || 1)];
                              setSptSiswa([
                                ...sptSiswa,
                                {
                                  nama: defaultSiswa?.nama || '',
                                  nisn: defaultSiswa?.nisn || defaultSiswa?.nis || '-',
                                  kelas: defaultSiswa?.kelas || 'Kelas IV',
                                  sekolah: formatNamaSekolahIsi(sekolah.namaSekolah),
                                },
                              ]);
                            }}
                            className="px-2.5 py-1 text-xs bg-emerald-50 text-emerald-800 border border-emerald-300 hover:bg-emerald-100 rounded-lg font-bold transition-all shadow-2xs flex items-center gap-1"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            Tambah Siswa
                          </button>
                        </div>

                        {sptSiswa.length === 0 ? (
                          <div className="p-4 text-center bg-slate-50 border border-dashed border-slate-300 rounded-xl text-slate-500 text-xs">
                            <p className="mb-2">Belum ada siswa yang ditugaskan.</p>
                            <button
                              type="button"
                              onClick={() => {
                                const defaultSiswa = siswaList[0];
                                setSptSiswa([
                                  {
                                    nama: defaultSiswa?.nama || '',
                                    nisn: defaultSiswa?.nisn || defaultSiswa?.nis || '-',
                                    kelas: defaultSiswa?.kelas || 'Kelas IV',
                                    sekolah: formatNamaSekolahIsi(sekolah.namaSekolah),
                                  },
                                ]);
                              }}
                              className="px-3 py-1.5 text-xs bg-emerald-600 text-white rounded-lg font-bold hover:bg-emerald-700 transition-colors inline-flex items-center gap-1.5 shadow-xs"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              + Tambah Siswa Pertama
                            </button>
                          </div>
                        ) : (
                          <div className="space-y-3">
                            {sptSiswa.map((s, idx) => (
                              <div key={idx} className="bg-slate-50/70 p-3 rounded-xl border border-slate-200 space-y-2.5">
                                <div className="flex items-center justify-between gap-2 border-b border-slate-200/80 pb-2">
                                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700">
                                    <span className="w-5 h-5 rounded-full bg-emerald-800 text-white flex items-center justify-center text-[11px] font-bold">
                                      {idx + 1}
                                    </span>
                                    Siswa #{idx + 1}
                                  </span>

                                  <div className="flex items-center gap-2">
                                    <select
                                      value=""
                                      onChange={(e) => {
                                        const selected = siswaList.find((item) => item.id === e.target.value);
                                        if (selected) {
                                          const updated = [...sptSiswa];
                                          updated[idx] = {
                                            nama: selected.nama,
                                            nisn: selected.nisn || selected.nis || '-',
                                            kelas: selected.kelas || 'Kelas IV',
                                            sekolah: formatNamaSekolahIsi(sekolah.namaSekolah),
                                          };
                                          setSptSiswa(updated);
                                          if (idx === 0) {
                                            setTujuan(updated.length > 1 ? `${selected.nama}, dkk.` : selected.nama);
                                          }
                                        }
                                      }}
                                      className="text-[11px] bg-white border border-slate-300 rounded-lg px-2 py-1 focus:outline-none focus:ring-1 focus:ring-emerald-600 text-slate-600 max-w-[200px]"
                                    >
                                      <option value="">-- Pilih dari Data Siswa --</option>
                                      {siswaList.map((item) => (
                                        <option key={item.id} value={item.id}>
                                          {item.nama} ({item.kelas || 'Siswa'})
                                        </option>
                                      ))}
                                    </select>

                                    <button
                                      type="button"
                                      onClick={() => {
                                        setSptSiswa(sptSiswa.filter((_, i) => i !== idx));
                                      }}
                                      className="text-rose-500 hover:text-rose-700 hover:bg-rose-50 p-1 rounded transition-colors"
                                      title="Hapus Siswa"
                                    >
                                      <X className="w-4 h-4" />
                                    </button>
                                  </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                                  <div>
                                    <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Nama Siswa *</label>
                                    <input
                                      type="text"
                                      value={s.nama || ''}
                                      placeholder="Nama Lengkap Siswa"
                                      onChange={(e) => {
                                        const updated = [...sptSiswa];
                                        updated[idx] = { ...updated[idx], nama: e.target.value };
                                        setSptSiswa(updated);
                                      }}
                                      className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 focus:ring-1 focus:ring-emerald-600 focus:outline-none"
                                    />
                                  </div>

                                  <div>
                                    <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">NISN / NIS *</label>
                                    <input
                                      type="text"
                                      value={s.nisn || ''}
                                      placeholder="NISN atau NIS Siswa"
                                      onChange={(e) => {
                                        const updated = [...sptSiswa];
                                        updated[idx] = { ...updated[idx], nisn: e.target.value };
                                        setSptSiswa(updated);
                                      }}
                                      className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 focus:ring-1 focus:ring-emerald-600 focus:outline-none"
                                    />
                                  </div>

                                  <div>
                                    <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Kelas *</label>
                                    <input
                                      type="text"
                                      value={s.kelas || ''}
                                      placeholder="Contoh: Kelas IV / Kelas V"
                                      onChange={(e) => {
                                        const updated = [...sptSiswa];
                                        updated[idx] = { ...updated[idx], kelas: e.target.value };
                                        setSptSiswa(updated);
                                      }}
                                      className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 focus:ring-1 focus:ring-emerald-600 focus:outline-none"
                                    />
                                  </div>

                                  <div>
                                    <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Asal Sekolah</label>
                                    <input
                                      type="text"
                                      value={s.sekolah || formatNamaSekolahIsi(sekolah.namaSekolah)}
                                      placeholder="Contoh: SD Negeri 1 Pekutatan"
                                      onChange={(e) => {
                                        const updated = [...sptSiswa];
                                        updated[idx] = { ...updated[idx], sekolah: e.target.value };
                                        setSptSiswa(updated);
                                      }}
                                      className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 focus:ring-1 focus:ring-emerald-600 focus:outline-none"
                                    />
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* FORM KHUSUS: SURAT PENGANTAR */}
                {jenisSurat === 'surat_pengantar' && (
                  <div className="p-4 bg-teal-50/70 border border-teal-200 rounded-xl space-y-4">
                    <div className="flex items-center justify-between flex-wrap gap-2 border-b border-teal-200/80 pb-2.5">
                      <div className="flex items-center gap-2">
                        <Send className="w-4 h-4 text-teal-700" />
                        <span className="font-bold text-teal-950 text-xs sm:text-sm">
                          Isian Khusus: Surat Pengantar Dinas
                        </span>
                      </div>
                      <div className="flex items-center gap-1 bg-white p-1 rounded-lg border border-teal-200">
                        <button
                          type="button"
                          onClick={() => {
                            setSpSubJenis('dokumen');
                            if (!perihal || perihal.includes('Siswa') || perihal.includes('PTK')) {
                              setPerihal('Surat Pengantar Pengiriman Berkas Laporan BOSP');
                            }
                            if (!tujuan || tujuan === 'Panitia Pelaksana Kegiatan') {
                              setTujuan('Kepala Dinas Pendidikan Kepemudaan dan Olahraga Kab. Jembrana');
                            }
                          }}
                          className={`px-2.5 py-1 text-xs font-semibold rounded transition-colors ${
                            spSubJenis === 'dokumen'
                              ? 'bg-teal-700 text-white shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          Pengantar Dokumen / Berkas
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSpSubJenis('siswa');
                            if (!perihal || perihal.includes('Laporan') || perihal.includes('PTK')) {
                              setPerihal('Surat Pengantar Peserta Lomba Siswa');
                            }
                            if (!tujuan || tujuan.includes('Dinas')) {
                              setTujuan('Panitia Pelaksana Kegiatan');
                            }
                            if (spDaftarSiswa.length === 0 && siswaList.length > 0) {
                              setSpDaftarSiswa([
                                {
                                  id: '1',
                                  nama: siswaList[0].nama,
                                  nisn: siswaList[0].nisn || siswaList[0].nis || '-',
                                  kelas: siswaList[0].kelas || 'Kelas IV',
                                  jk: siswaList[0].jenisKelamin === 'Perempuan' ? 'P' : 'L',
                                  keterangan: 'Peserta Lomba',
                                },
                              ]);
                            }
                          }}
                          className={`px-2.5 py-1 text-xs font-semibold rounded transition-colors ${
                            spSubJenis === 'siswa'
                              ? 'bg-teal-700 text-white shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          Pengantar Siswa
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSpSubJenis('ptk');
                            if (!perihal || perihal.includes('Laporan') || perihal.includes('Siswa')) {
                              setPerihal('Surat Pengantar Usulan Berkas PTK');
                            }
                            if (!tujuan || tujuan === 'Panitia Pelaksana Kegiatan') {
                              setTujuan('Kepala Dinas Pendidikan Kepemudaan dan Olahraga Kab. Jembrana');
                            }
                            if (spDaftarPtk.length === 0 && guruList.length > 0) {
                              setSpDaftarPtk([
                                {
                                  id: '1',
                                  nama: guruList[0].nama,
                                  nip: guruList[0].nip || guruList[0].nuptk || '-',
                                  pangkatGol: guruList[0].pangkatGol || '-',
                                  jabatan: guruList[0].jabatan || 'Guru Kelas',
                                  berkasKeterangan: '1 Berkas Portofolio Lengkap',
                                },
                              ]);
                            }
                          }}
                          className={`px-2.5 py-1 text-xs font-semibold rounded transition-colors ${
                            spSubJenis === 'ptk'
                              ? 'bg-teal-700 text-white shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          Pengantar PTK
                        </button>
                      </div>
                    </div>

                    {/* 1. Pengantar Dokumen / Berkas */}
                    {spSubJenis === 'dokumen' && (
                      <div className="space-y-4">
                        {/* Tempat Tujuan Surat (di - Tempat / Kota) */}
                        <div className="p-3 bg-white border border-slate-200 rounded-xl shadow-xs space-y-2">
                          <div className="flex items-center justify-between">
                            <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                              <span>Alamat / Tempat Tujuan (Di - ...)</span>
                              <span className="text-[10px] font-normal text-teal-700 bg-teal-50 px-1.5 py-0.5 rounded border border-teal-200">
                                Rata Kiri
                              </span>
                            </label>
                            <span className="text-[11px] text-slate-400 italic">
                              Tampil di bawah "Kepada Yth."
                            </span>
                          </div>
                          <input
                            type="text"
                            value={spTempatTujuan}
                            onChange={(e) => setSpTempatTujuan(e.target.value)}
                            placeholder="Contoh: Tempat atau Kraksaan atau Jembrana"
                            className="w-full bg-white border border-slate-300 rounded-lg p-2.5 focus:ring-1 focus:ring-teal-600 focus:outline-none text-xs font-medium"
                          />
                          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                            <span className="text-[10px] text-slate-400 font-medium">Pilihan Cepat:</span>
                            {['Tempat', 'di Tempat', 'Pekutatan', 'Jembrana'].map((opt) => (
                              <button
                                key={opt}
                                type="button"
                                onClick={() => setSpTempatTujuan(opt)}
                                className="text-[10px] px-2 py-0.5 rounded bg-slate-100 text-slate-700 hover:bg-teal-100 hover:text-teal-800 transition-colors font-medium border border-slate-200"
                              >
                                {opt}
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* Isian Inti Surat Pengantar: Uraian, Jumlah, Keterangan (Hapus tombol tambah baris) */}
                        <div className="p-3.5 bg-white border border-slate-200 rounded-xl shadow-xs space-y-3">
                          <div className="border-b border-slate-100 pb-2">
                            <label className="text-xs font-bold text-slate-800 uppercase tracking-wide flex items-center gap-1.5">
                              <span>Isian Inti Tabel Surat Pengantar</span>
                            </label>
                            <p className="text-[11px] text-slate-500 mt-0.5">
                              Tabel naskah dinas terdiri dari kolom: No, Uraian, Jumlah, dan Keterangan.
                            </p>
                          </div>

                          {/* 1. Uraian */}
                          <div>
                            <div className="flex items-center justify-between mb-1">
                              <label className="text-[11px] font-bold text-slate-700">
                                Uraian Berkas / Naskah Dinas <span className="text-rose-500">*</span>
                              </label>
                              <span className="text-[10px] text-slate-400">
                                Nama berkas / rincian penerima (dapat multi-baris)
                              </span>
                            </div>
                            <RichTextField
                              accentColor="teal"
                              value={spDaftarDokumen[0]?.uraian ?? ''}
                              onChange={(val) => {
                                setSpDaftarDokumen((prev) => {
                                  const base = prev[0] || {
                                    id: '1',
                                    uraian: '',
                                    namaBerkas: '',
                                    jumlah: '1 bendel',
                                    keterangan: 'Disampaikan dengan hormat sebagai permohonan dan atas perhatiannya disampaikan terima kasih',
                                  };
                                  return [{ ...base, uraian: val, namaBerkas: val }];
                                });
                              }}
                              rows={4}
                              placeholder={`Contoh:\nBerkas Pengajuan Beasiswa S2 Guru a.n\n1. SITI SWAIBATUN, S.Pd.\nNIP. 19860203 201001 2 011`}
                            />
                          </div>

                          {/* 2. Jumlah */}
                          <div>
                            <div className="flex items-center justify-between mb-1">
                              <label className="text-[11px] font-bold text-slate-700">
                                Jumlah Berkas <span className="text-rose-500">*</span>
                              </label>
                              <span className="text-[10px] text-slate-400">
                                Satuan berkas / dokumen
                              </span>
                            </div>
                            <RichTextField
                              accentColor="teal"
                              multiline={false}
                              value={spDaftarDokumen[0]?.jumlah ?? ''}
                              onChange={(val) => {
                                setSpDaftarDokumen((prev) => {
                                  const base = prev[0] || {
                                    id: '1',
                                    uraian: '',
                                    namaBerkas: '',
                                    jumlah: '1 bendel',
                                    keterangan: 'Disampaikan dengan hormat sebagai permohonan dan atas perhatiannya disampaikan terima kasih',
                                  };
                                  return [{ ...base, jumlah: val }];
                                });
                              }}
                              placeholder="Contoh: 1 bendel atau 1 (satu) Berkas"
                            />
                            <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                              <span className="text-[10px] text-slate-400 font-medium">Contoh Satuan:</span>
                              {['1 bendel', '1 Berkas', '1 Eksemplar', '1 Gabung', '1 Set', '1 Rangkap'].map((opt) => (
                                <button
                                  key={opt}
                                  type="button"
                                  onClick={() => {
                                    setSpDaftarDokumen((prev) => {
                                      const base = prev[0] || {
                                        id: '1',
                                        uraian: '',
                                        namaBerkas: '',
                                        jumlah: opt,
                                        keterangan: 'Disampaikan dengan hormat sebagai permohonan dan atas perhatiannya disampaikan terima kasih',
                                      };
                                      return [{ ...base, jumlah: opt }];
                                    });
                                  }}
                                  className="text-[10px] px-2 py-0.5 rounded bg-slate-100 text-slate-700 hover:bg-teal-100 hover:text-teal-800 transition-colors border border-slate-200"
                                >
                                  {opt}
                                </button>
                              ))}
                            </div>
                          </div>

                          {/* 3. Keterangan */}
                          <div>
                            <div className="flex items-center justify-between mb-1">
                              <label className="text-[11px] font-bold text-slate-700">
                                Keterangan Berkas
                              </label>
                              <span className="text-[10px] text-slate-400">
                                Maksud dan tujuan pengiriman berkas
                              </span>
                            </div>
                            <RichTextField
                              accentColor="teal"
                              value={spDaftarDokumen[0]?.keterangan ?? ''}
                              onChange={(val) => {
                                setSpDaftarDokumen((prev) => {
                                  const base = prev[0] || {
                                    id: '1',
                                    uraian: '',
                                    namaBerkas: '',
                                    jumlah: '1 bendel',
                                    keterangan: '',
                                  };
                                  return [{ ...base, keterangan: val }];
                                });
                              }}
                              rows={2}
                              placeholder="Disampaikan dengan hormat sebagai permohonan dan atas perhatiannya disampaikan terima kasih"
                            />
                            <div className="flex flex-col gap-1 mt-1.5">
                              <span className="text-[10px] text-slate-400 font-medium">Contoh Kalimat Keterangan:</span>
                              {[
                                'Disampaikan dengan hormat sebagai permohonan dan atas perhatiannya disampaikan terima kasih',
                                'Disampaikan dengan hormat untuk mendapatkan penyelesaian dan tindak lanjut',
                                'Sebagai laporan rutin dan bahan pertimbangan',
                              ].map((opt) => (
                                <button
                                  key={opt}
                                  type="button"
                                  onClick={() => {
                                    setSpDaftarDokumen((prev) => {
                                      const base = prev[0] || {
                                        id: '1',
                                        uraian: '',
                                        namaBerkas: '',
                                        jumlah: '1 bendel',
                                        keterangan: opt,
                                      };
                                      return [{ ...base, keterangan: opt }];
                                    });
                                  }}
                                  className="text-[10px] text-left px-2 py-1 rounded bg-slate-100 text-slate-700 hover:bg-teal-100 hover:text-teal-800 transition-colors border border-slate-200"
                                >
                                  {opt}
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>

                        {/* Isian Tembusan Surat */}
                        <div className="p-3.5 bg-white border border-slate-200 rounded-xl shadow-xs space-y-2">
                          <div className="flex items-center justify-between">
                            <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                              <span>Tembusan Surat</span>
                              <span className="text-[10px] font-normal text-teal-700 bg-teal-50 px-1.5 py-0.5 rounded border border-teal-200">
                                Kiri Bawah Surat
                              </span>
                            </label>
                            <span className="text-[11px] text-slate-400 italic">
                              1 baris per tembusan
                            </span>
                          </div>
                          <textarea
                            value={spTembusan}
                            onChange={(e) => setSpTembusan(e.target.value)}
                            rows={3}
                            placeholder={`1. Yang bersangkutan\n2. Arsip`}
                            className="w-full bg-white border border-slate-300 rounded-lg p-2.5 focus:ring-1 focus:ring-teal-600 focus:outline-none text-xs font-mono leading-relaxed"
                          />
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[10px] text-slate-400 font-medium">Contoh Tembusan:</span>
                            {[
                              '1. Yang bersangkutan\n2. Arsip',
                              '1. Kepala Dinas Pendidikan Kepemudaan dan Olahraga Kab. Jembrana\n2. Arsip',
                              '1. Pengawas Pembina Gugus\n2. Arsip',
                              'Arsip',
                            ].map((opt, idx) => (
                              <button
                                key={idx}
                                type="button"
                                onClick={() => setSpTembusan(opt)}
                                className="text-[10px] px-2 py-0.5 rounded bg-slate-100 text-slate-700 hover:bg-teal-100 hover:text-teal-800 transition-colors font-medium border border-slate-200"
                              >
                                {opt.split('\n')[0]}...
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* Pratinjau Layout Dokumen */}
                        <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                              <Eye className="w-3.5 h-3.5 text-teal-700" />
                              Pratinjau Format Dokumen Surat Pengantar
                            </span>
                            <span className="text-[10px] text-slate-500 font-medium">
                              Sesuai Format Baku Kedinasan
                            </span>
                          </div>

                          <div className="p-4 bg-white border border-slate-300 rounded-lg text-slate-800 text-[11px] shadow-xs space-y-3 font-serif">
                            {/* Kop Placeholder */}
                            <div className="text-center pb-2 border-b-2 border-slate-900 font-sans">
                              <p className="text-[11px] font-bold uppercase tracking-wide">
                                {sekolah.instansiInduk || 'PEMERINTAH KABUPATEN JEMBRANA'}
                              </p>
                              <p className="text-[10px] font-bold uppercase">
                                {sekolah.dinasPendidikan || 'DINAS PENDIDIKAN KEPEMUDAAN DAN OLAHRAGA'}
                              </p>
                              <p className="text-xs font-bold uppercase">
                                {formatNamaSekolahIsi(sekolah.namaSekolah)}
                              </p>
                            </div>

                            {/* Kepada Yth: Sisi Kanan (Berlawanan) dengan format rapi */}
                            <div className="flex justify-end pt-1 font-sans">
                              <div className="w-1/2 text-left space-y-0.5 text-[10.5px]">
                                {extractTujuanRecipients(tujuan).length > 1 ? (
                                  <>
                                    <p>Kepada Yth.</p>
                                    <ol className="list-decimal pl-4 space-y-0.5 font-normal">
                                      {extractTujuanRecipients(tujuan).map((t, idx) => (
                                        <li key={idx}>{t}</li>
                                      ))}
                                    </ol>
                                    <p className="ml-[4.8em]">di -</p>
                                    <p className="ml-[5.85em]">{spTempatTujuan || 'Tempat'}</p>
                                  </>
                                ) : (
                                  <>
                                    <p>Kepada</p>
                                    <p className="font-bold">Yth. {tujuan || 'Kepala Dinas Pendidikan Kepemudaan dan Olahraga'}</p>
                                    <p className="ml-[1.6em]">di -</p>
                                    <p className="ml-[2.65em]">{spTempatTujuan || 'Tempat'}</p>
                                  </>
                                )}
                              </div>
                            </div>

                            {/* Judul: SURAT PENGANTAR + NOMOR di tengah */}
                            <div className="text-center py-1 font-sans">
                              <p className="font-bold underline tracking-wider text-xs">SURAT PENGANTAR</p>
                              <p className="text-[10px]">Nomor: {noSurat || '400.3.5/.../SDN1PKT/IX/2026'}</p>
                            </div>

                            {/* Tabel Inti: No, Uraian, Jumlah, Keterangan */}
                            <table className="w-full border-collapse border border-slate-800 text-[10px] font-sans">
                              <thead>
                                <tr className="bg-slate-100 text-center font-bold">
                                  <th className="border border-slate-800 py-1.5 px-1 w-8">No</th>
                                  <th className="border border-slate-800 py-1.5 px-2 text-left">Uraian</th>
                                  <th className="border border-slate-800 py-1.5 px-2 text-center w-24">Jumlah</th>
                                  <th className="border border-slate-800 py-1.5 px-2 text-left w-48">Keterangan</th>
                                </tr>
                              </thead>
                              <tbody>
                                <tr>
                                  <td className="border border-slate-800 py-2 px-1 text-center align-top">1.</td>
                                  <td className="border border-slate-800 py-2 px-2 align-top font-medium whitespace-pre-line leading-tight">
                                    {spDaftarDokumen[0]?.uraian ? stripRichTags(spDaftarDokumen[0].uraian) : <span className="text-slate-300 italic">(Uraian berkas belum diisi)</span>}
                                  </td>
                                  <td className="border border-slate-800 py-2 px-2 text-center align-top font-medium">
                                    {spDaftarDokumen[0]?.jumlah ? stripRichTags(spDaftarDokumen[0].jumlah) : '1 bendel'}
                                  </td>
                                  <td className="border border-slate-800 py-2 px-2 align-top whitespace-pre-line leading-tight">
                                    {spDaftarDokumen[0]?.keterangan ? stripRichTags(spDaftarDokumen[0].keterangan) : '-'}
                                  </td>
                                </tr>
                              </tbody>
                            </table>

                            {/* Tanda Tangan: Kiri Tembusan (di-enter ke bawah agar tidak sejajar dengan baris atas TTD), Kanan Kepala Sekolah */}
                            <div className="pt-2 flex items-end justify-between gap-4 font-sans text-[10px]">
                              {/* Kiri: Tembusan di-enter ke bawah */}
                              <div className="w-1/2 text-left pt-14">
                                <p className="font-bold underline text-[9.5px]">Tembusan disampaikan kepada Yth.:</p>
                                <div className="mt-1 space-y-0.5 pl-0.5 text-[9px]">
                                  {(spTembusan || '1. Yang bersangkutan\n2. Arsip')
                                    .split('\n')
                                    .filter(Boolean)
                                    .map((line, idx) => {
                                      const clean = line.replace(/^[0-9]+[\.\)]\s*/, '');
                                      return (
                                        <p key={idx} className="text-slate-700">
                                          {idx + 1}. {clean}
                                        </p>
                                      );
                                    })}
                                </div>
                              </div>

                              {/* Kanan: Kepala Sekolah */}
                              <div className="w-1/2 text-center">
                                <p>{sekolah.desa || 'Pekutatan'}, {formatTanggalIndonesia(tglSurat || new Date().toISOString().slice(0, 10))}</p>
                                <p className="font-bold">Kepala Sekolah,</p>
                                <div className="h-12 flex items-center justify-center text-slate-300 italic text-[9px]">
                                  (Tanda Tangan & Cap)
                                </div>
                                <p className="font-bold underline">
                                  {sekolah?.kepalaSekolah || 'Gede Ariasa, S.Pd'}
                                </p>
                                <p className="text-[9px] text-slate-600">
                                  NIP. {sekolah?.nipKepalaSekolah || '198906232014031002'}
                                </p>
                              </div>
                            </div>
                          </div>

                          <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-[11px] text-emerald-900 flex items-center gap-2">
                            <FileText className="w-4 h-4 shrink-0 text-emerald-700" />
                            <span>
                              Format surat pengantar berkas telah disesuaikan: <strong>Kepada Yth di sisi kanan</strong>, <strong>Tembusan di sisi kiri</strong> (terpisah dari tanda tangan), serta <strong>tanpa kolom tanda tangan penerima</strong>.
                            </span>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* 2. Pengantar Siswa */}
                    {spSubJenis === 'siswa' && (
                      <div className="space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                              Untuk Kegiatan / Keperluan *
                            </label>
                            <RichTextField
                              accentColor="teal"
                              multiline={false}
                              value={spKeperluanSiswa}
                              onChange={setSpKeperluanSiswa}
                              placeholder="Contoh: Mengikuti Festival dan Lomba Seni Siswa Nasional (FLS2N)"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                              Tempat Kegiatan
                            </label>
                            <input
                              type="text"
                              value={spTempatKegiatanSiswa}
                              onChange={(e) => setSpTempatKegiatanSiswa(e.target.value)}
                              placeholder="Contoh: Aula Korwil Kecamatan Pekutatan"
                              className="w-full bg-white border border-slate-300 rounded-lg px-3 py-1.5 focus:ring-1 focus:ring-teal-600 focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                              Tanggal Pelaksanaan
                            </label>
                            <KalenderKecilInput
                              allowClear
                              value={spTglKegiatanSiswa}
                              onChange={setSpTglKegiatanSiswa}
                              accentColor="teal"
                              title="Pilih Tanggal Pelaksanaan"
                              className="rounded-lg px-3 py-1.5"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                              Guru Pendamping / Pembina
                            </label>
                            <div className="flex gap-2">
                              <input
                                type="text"
                                value={spGuruPendamping}
                                onChange={(e) => setSpGuruPendamping(e.target.value)}
                                placeholder="Nama Pembina / Guru Pendamping"
                                className="flex-1 bg-white border border-slate-300 rounded-lg px-3 py-1.5 focus:ring-1 focus:ring-teal-600 focus:outline-none"
                              />
                              <select
                                value=""
                                onChange={(e) => {
                                  const g = guruList.find((item) => item.id === e.target.value);
                                  if (g) setSpGuruPendamping(`${g.nama} (${g.jabatan || 'Guru SDN 1 Pekutatan'})`);
                                }}
                                className="bg-white border border-slate-300 rounded-lg px-2 py-1 text-xs focus:ring-1 focus:ring-teal-600 text-slate-600"
                              >
                                <option value="">Pilih Guru...</option>
                                {guruList.map((g) => (
                                  <option key={g.id} value={g.id}>
                                    {g.nama}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>
                        </div>

                        {/* Daftar Siswa */}
                        <div className="space-y-2 pt-1">
                          <div className="flex items-center justify-between">
                            <label className="text-[11px] font-bold text-slate-700 uppercase tracking-wide">
                              Daftar Peserta Didik yang Diantar:
                            </label>
                            <button
                              type="button"
                              onClick={() => {
                                setSpDaftarSiswa([
                                  ...spDaftarSiswa,
                                  {
                                    id: String(Date.now()),
                                    nama: '',
                                    nisn: '',
                                    kelas: 'Kelas IV',
                                    jk: 'L',
                                    keterangan: 'Peserta Kegiatan',
                                  },
                                ]);
                              }}
                              className="px-2.5 py-1 text-xs font-semibold bg-teal-700 hover:bg-teal-600 text-white rounded-lg flex items-center gap-1 transition-colors"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>Tambah Siswa</span>
                            </button>
                          </div>

                          <div className="space-y-2">
                            {spDaftarSiswa.map((s, idx) => (
                              <div
                                key={s.id}
                                className="p-3 bg-white border border-teal-200/80 rounded-xl space-y-2 shadow-xs"
                              >
                                <div className="flex items-center justify-between border-b border-slate-100 pb-1">
                                  <span className="text-xs font-bold text-teal-800">
                                    Siswa #{idx + 1}
                                  </span>
                                  <div className="flex items-center gap-2">
                                    <select
                                      value=""
                                      onChange={(e) => {
                                        const picked = siswaList.find((item) => item.id === e.target.value);
                                        if (picked) {
                                          const updated = [...spDaftarSiswa];
                                          updated[idx] = {
                                            ...updated[idx],
                                            nama: picked.nama,
                                            nisn: picked.nisn || picked.nis || '-',
                                            kelas: picked.kelas || 'Kelas IV',
                                            jk: picked.jenisKelamin === 'Perempuan' ? 'P' : 'L',
                                          };
                                          setSpDaftarSiswa(updated);
                                        }
                                      }}
                                      className="text-[11px] bg-white border border-slate-300 rounded px-2 py-1 text-slate-600 focus:outline-none"
                                    >
                                      <option value="">-- Pilih dari Data Siswa --</option>
                                      {siswaList.map((sw) => (
                                        <option key={sw.id} value={sw.id}>
                                          {sw.nama} ({sw.kelas})
                                        </option>
                                      ))}
                                    </select>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setSpDaftarSiswa(spDaftarSiswa.filter((_, i) => i !== idx));
                                      }}
                                      className="text-rose-500 hover:text-rose-700 hover:bg-rose-50 p-1 rounded transition-colors"
                                      title="Hapus Siswa"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 text-xs">
                                  <div className="sm:col-span-4">
                                    <label className="block text-[11px] font-medium text-slate-600 mb-0.5">Nama Siswa *</label>
                                    <input
                                      type="text"
                                      value={s.nama}
                                      placeholder="Nama Lengkap Siswa"
                                      onChange={(e) => {
                                        const updated = [...spDaftarSiswa];
                                        updated[idx] = { ...updated[idx], nama: e.target.value };
                                        setSpDaftarSiswa(updated);
                                      }}
                                      className="w-full bg-white border border-slate-300 rounded-lg px-2 py-1.5 focus:ring-1 focus:ring-teal-600 focus:outline-none"
                                    />
                                  </div>
                                  <div className="sm:col-span-3">
                                    <label className="block text-[11px] font-medium text-slate-600 mb-0.5">NIS / NISN</label>
                                    <input
                                      type="text"
                                      value={s.nisn}
                                      placeholder="Nomor Induk Siswa"
                                      onChange={(e) => {
                                        const updated = [...spDaftarSiswa];
                                        updated[idx] = { ...updated[idx], nisn: e.target.value };
                                        setSpDaftarSiswa(updated);
                                      }}
                                      className="w-full bg-white border border-slate-300 rounded-lg px-2 py-1.5 focus:ring-1 focus:ring-teal-600 focus:outline-none"
                                    />
                                  </div>
                                  <div className="sm:col-span-1">
                                    <label className="block text-[11px] font-medium text-slate-600 mb-0.5">L/P</label>
                                    <select
                                      value={s.jk}
                                      onChange={(e) => {
                                        const updated = [...spDaftarSiswa];
                                        updated[idx] = { ...updated[idx], jk: e.target.value };
                                        setSpDaftarSiswa(updated);
                                      }}
                                      className="w-full bg-white border border-slate-300 rounded-lg px-1 py-1.5 focus:ring-1 focus:ring-teal-600 focus:outline-none text-center"
                                    >
                                      <option value="L">L</option>
                                      <option value="P">P</option>
                                    </select>
                                  </div>
                                  <div className="sm:col-span-2">
                                    <label className="block text-[11px] font-medium text-slate-600 mb-0.5">Kelas</label>
                                    <input
                                      type="text"
                                      value={s.kelas}
                                      placeholder="Kelas IV"
                                      onChange={(e) => {
                                        const updated = [...spDaftarSiswa];
                                        updated[idx] = { ...updated[idx], kelas: e.target.value };
                                        setSpDaftarSiswa(updated);
                                      }}
                                      className="w-full bg-white border border-slate-300 rounded-lg px-2 py-1.5 focus:ring-1 focus:ring-teal-600 focus:outline-none"
                                    />
                                  </div>
                                  <div className="sm:col-span-2">
                                    <label className="block text-[11px] font-medium text-slate-600 mb-0.5">Cabang / Ket</label>
                                    <input
                                      type="text"
                                      value={s.keterangan}
                                      placeholder="Contoh: Lomba Tari"
                                      onChange={(e) => {
                                        const updated = [...spDaftarSiswa];
                                        updated[idx] = { ...updated[idx], keterangan: e.target.value };
                                        setSpDaftarSiswa(updated);
                                      }}
                                      className="w-full bg-white border border-slate-300 rounded-lg px-2 py-1.5 focus:ring-1 focus:ring-teal-600 focus:outline-none"
                                    />
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* 3. Pengantar PTK */}
                    {spSubJenis === 'ptk' && (
                      <div className="space-y-3">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                            Untuk Keperluan Usulan Kedinasan *
                          </label>
                          <RichTextField
                            accentColor="teal"
                            multiline={false}
                            value={spKeperluanPtk}
                            onChange={setSpKeperluanPtk}
                            placeholder="Contoh: Pengusulan Berkas Kenaikan Pangkat Pendidik Periode Oktober 2026"
                          />
                        </div>

                        {/* Daftar PTK */}
                        <div className="space-y-2 pt-1">
                          <div className="flex items-center justify-between">
                            <label className="text-[11px] font-bold text-slate-700 uppercase tracking-wide">
                              Daftar Pendidik dan Tenaga Kependidikan (PTK) yang Diantar:
                            </label>
                            <button
                              type="button"
                              onClick={() => {
                                setSpDaftarPtk([
                                  ...spDaftarPtk,
                                  {
                                    id: String(Date.now()),
                                    nama: '',
                                    nip: '-',
                                    pangkatGol: '-',
                                    jabatan: 'Guru SD Negeri 1 Pekutatan',
                                    berkasKeterangan: '1 Berkas Portofolio Lengkap',
                                  },
                                ]);
                              }}
                              className="px-2.5 py-1 text-xs font-semibold bg-teal-700 hover:bg-teal-600 text-white rounded-lg flex items-center gap-1 transition-colors"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>Tambah PTK</span>
                            </button>
                          </div>

                          <div className="space-y-2">
                            {spDaftarPtk.map((ptk, idx) => (
                              <div
                                key={ptk.id}
                                className="p-3 bg-white border border-teal-200/80 rounded-xl space-y-2 shadow-xs"
                              >
                                <div className="flex items-center justify-between border-b border-slate-100 pb-1">
                                  <span className="text-xs font-bold text-teal-800">
                                    PTK #{idx + 1}
                                  </span>
                                  <div className="flex items-center gap-2">
                                    <select
                                      value=""
                                      onChange={(e) => {
                                        const g = guruList.find((item) => item.id === e.target.value);
                                        if (g) {
                                          const updated = [...spDaftarPtk];
                                          updated[idx] = {
                                            ...updated[idx],
                                            nama: g.nama,
                                            nip: g.nip || g.nuptk || '-',
                                            pangkatGol: g.pangkatGol || '-',
                                            jabatan: g.jabatan || 'Guru SD Negeri 1 Pekutatan',
                                          };
                                          setSpDaftarPtk(updated);
                                        }
                                      }}
                                      className="text-[11px] bg-white border border-slate-300 rounded px-2 py-1 text-slate-600 focus:outline-none"
                                    >
                                      <option value="">-- Pilih dari Data Guru --</option>
                                      {guruList.map((g) => (
                                        <option key={g.id} value={g.id}>
                                          {g.nama} ({g.nip ? `NIP. ${g.nip}` : g.jabatan})
                                        </option>
                                      ))}
                                    </select>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setSpDaftarPtk(spDaftarPtk.filter((_, i) => i !== idx));
                                      }}
                                      className="text-rose-500 hover:text-rose-700 hover:bg-rose-50 p-1 rounded transition-colors"
                                      title="Hapus PTK"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 text-xs">
                                  <div className="sm:col-span-4">
                                    <label className="block text-[11px] font-medium text-slate-600 mb-0.5">Nama & Gelar *</label>
                                    <input
                                      type="text"
                                      value={ptk.nama}
                                      placeholder="Nama Lengkap dan Gelar"
                                      onChange={(e) => {
                                        const updated = [...spDaftarPtk];
                                        updated[idx] = { ...updated[idx], nama: e.target.value };
                                        setSpDaftarPtk(updated);
                                      }}
                                      className="w-full bg-white border border-slate-300 rounded-lg px-2 py-1.5 focus:ring-1 focus:ring-teal-600 focus:outline-none"
                                    />
                                  </div>
                                  <div className="sm:col-span-3">
                                    <label className="block text-[11px] font-medium text-slate-600 mb-0.5">NIP / NIPPPK</label>
                                    <input
                                      type="text"
                                      value={ptk.nip}
                                      placeholder="NIP atau tanda hubung (-)"
                                      onChange={(e) => {
                                        const updated = [...spDaftarPtk];
                                        updated[idx] = { ...updated[idx], nip: e.target.value };
                                        setSpDaftarPtk(updated);
                                      }}
                                      className="w-full bg-white border border-slate-300 rounded-lg px-2 py-1.5 focus:ring-1 focus:ring-teal-600 focus:outline-none"
                                    />
                                  </div>
                                  <div className="sm:col-span-2">
                                    <label className="block text-[11px] font-medium text-slate-600 mb-0.5">Pangkat / Gol</label>
                                    <input
                                      type="text"
                                      value={ptk.pangkatGol}
                                      placeholder="Penata Muda / III/a"
                                      onChange={(e) => {
                                        const updated = [...spDaftarPtk];
                                        updated[idx] = { ...updated[idx], pangkatGol: e.target.value };
                                        setSpDaftarPtk(updated);
                                      }}
                                      className="w-full bg-white border border-slate-300 rounded-lg px-2 py-1.5 focus:ring-1 focus:ring-teal-600 focus:outline-none"
                                    />
                                  </div>
                                  <div className="sm:col-span-3">
                                    <label className="block text-[11px] font-medium text-slate-600 mb-0.5">Kelengkapan Berkas</label>
                                    <input
                                      type="text"
                                      value={ptk.berkasKeterangan}
                                      placeholder="1 Berkas Portofolio"
                                      onChange={(e) => {
                                        const updated = [...spDaftarPtk];
                                        updated[idx] = { ...updated[idx], berkasKeterangan: e.target.value };
                                        setSpDaftarPtk(updated);
                                      }}
                                      className="w-full bg-white border border-slate-300 rounded-lg px-2 py-1.5 focus:ring-1 focus:ring-teal-600 focus:outline-none"
                                    />
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* FORM KHUSUS: SURAT REKOMENDASI */}
                {jenisSurat === 'surat_rekomendasi' && (
                  <div className="p-4 bg-sky-50/70 border border-sky-200 rounded-xl space-y-4">
                    <div className="flex items-center justify-between flex-wrap gap-2 border-b border-sky-200/80 pb-2.5">
                      <div className="flex items-center gap-2">
                        <Award className="w-4 h-4 text-sky-700" />
                        <span className="font-bold text-sky-950 text-xs sm:text-sm">
                          Isian Khusus: Surat Rekomendasi
                        </span>
                      </div>
                      <div className="flex items-center gap-1 bg-white p-1 rounded-lg border border-sky-200">
                        <button
                          type="button"
                          onClick={() => {
                            setRekSubJenis('siswa');
                            setPerihal('Surat Rekomendasi Peserta Didik');
                            setTujuan(rekSiswaNama || 'Peserta Didik');
                          }}
                          className={`px-3 py-1 text-xs font-semibold rounded transition-colors ${
                            rekSubJenis === 'siswa'
                              ? 'bg-sky-700 text-white shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          Rekomendasi Siswa
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRekSubJenis('ptk');
                            setPerihal('Surat Rekomendasi Pendidik dan Tenaga Kependidikan');
                            setTujuan(rekPtkNama || 'PTK');
                          }}
                          className={`px-3 py-1 text-xs font-semibold rounded transition-colors ${
                            rekSubJenis === 'ptk'
                              ? 'bg-sky-700 text-white shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          Rekomendasi PTK
                        </button>
                      </div>
                    </div>

                    {/* Rekomendasi Siswa */}
                    {rekSubJenis === 'siswa' && (
                      <div className="space-y-4">
                        {/* Keperluan & Pertimbangan Global */}
                        <div className="space-y-3 bg-white/70 p-3.5 rounded-xl border border-sky-200">
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                              Rekomendasi Diberikan Untuk / Keperluan *
                            </label>
                            <RichTextField
                              accentColor="sky"
                              multiline={false}
                              value={rekSiswaKeperluan}
                              onChange={setRekSiswaKeperluan}
                              placeholder="Contoh: Penerimaan Bantuan Beasiswa Program Indonesia Pintar (PIP) Tahun 2026"
                              editorClassName="font-semibold text-sky-950"
                            />
                          </div>

                          <div>
                            <div className="flex items-center justify-between mb-1">
                              <label className="block text-[11px] font-semibold text-slate-700">
                                Dasar Pertimbangan / Prestasi / Catatan Sekolah <span className="text-slate-400 font-normal">(Opsional)</span>
                              </label>
                              {rekSiswaPertimbangan ? (
                                <button
                                  type="button"
                                  onClick={() => setRekSiswaPertimbangan('')}
                                  className="text-[10px] text-rose-600 hover:text-rose-800 font-medium cursor-pointer"
                                >
                                  Kosongkan Catatan
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setRekSiswaPertimbangan(
                                      'Bahwa yang bersangkutan merupakan peserta didik aktif di sekolah kami, berkelakuan baik, disiplin, berprestasi, dan memenuhi persyaratan untuk diberikan rekomendasi tersebut.'
                                    )
                                  }
                                  className="text-[10px] text-sky-700 hover:text-sky-900 font-medium cursor-pointer"
                                >
                                  + Gunakan Contoh Catatan
                                </button>
                              )}
                            </div>
                            <RichTextField
                              accentColor="sky"
                              value={rekSiswaPertimbangan}
                              onChange={setRekSiswaPertimbangan}
                              rows={2}
                              placeholder="Kosongkan jika tidak ingin memunculkan paragraf catatan/pertimbangan pada surat rekomendasi. Contoh: Bahwa peserta didik tersebut di atas berkelakuan baik, aktif dalam kegiatan pembelajaran di sekolah, dan layak diberikan rekomendasi."
                            />
                            <p className="text-[10px] text-slate-400 mt-1">
                              * Jika isian catatan ini dikosongkan, bagian catatan/pertimbangan tidak akan dimunculkan pada surat rekomendasi.
                            </p>
                          </div>
                        </div>

                        {/* Daftar Siswa */}
                        <div className="space-y-3">
                          <div className="flex items-center justify-between flex-wrap gap-2">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-bold text-sky-950">
                                Daftar Siswa yang Direkomendasikan
                              </span>
                              <span className="px-2 py-0.5 text-[10px] font-semibold bg-sky-200 text-sky-900 rounded-full">
                                {rekDaftarSiswa.length} Siswa
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                const nextId = (rekDaftarSiswa.length + 1).toString();
                                setRekDaftarSiswa([
                                  ...rekDaftarSiswa,
                                  {
                                    id: nextId,
                                    nama: '',
                                    nisn: '',
                                    kelas: 'Kelas IV',
                                    tempatTglLahir: '',
                                    namaOrtu: '',
                                    alamat: '',
                                  },
                                ]);
                              }}
                              className="inline-flex items-center gap-1.5 px-3 py-1 bg-sky-700 hover:bg-sky-800 text-white rounded-lg text-xs font-semibold shadow-xs transition-colors cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              Tambah Siswa
                            </button>
                          </div>

                          <div className="space-y-3">
                            {rekDaftarSiswa.map((siswa, idx) => (
                              <div
                                key={siswa.id || idx}
                                className="bg-white border border-sky-200 rounded-xl p-3 sm:p-3.5 space-y-3 shadow-2xs relative"
                              >
                                <div className="flex items-center justify-between flex-wrap gap-2 pb-2 border-b border-slate-100">
                                  <div className="flex items-center gap-2">
                                    <span className="w-5 h-5 rounded-full bg-sky-100 text-sky-800 text-[11px] font-bold flex items-center justify-center">
                                      {idx + 1}
                                    </span>
                                    <span className="text-xs font-bold text-slate-800">
                                      Siswa #{idx + 1}
                                    </span>
                                  </div>

                                  <div className="flex items-center gap-2">
                                    <select
                                      value=""
                                      onChange={(e) => {
                                        const s = siswaList.find((item) => item.id === e.target.value);
                                        if (s) {
                                          const updated = [...rekDaftarSiswa];
                                          updated[idx] = {
                                            ...updated[idx],
                                            nama: s.nama,
                                            nisn: s.nisn || s.nis || '',
                                            kelas: s.kelas || 'Kelas IV',
                                            tempatTglLahir:
                                              (s as any).tempatTanggalLahir ||
                                              (s.tempatLahir ? `${s.tempatLahir}, ${s.tglLahir}` : 'Pekutatan, 12 Mei 2015'),
                                            namaOrtu: s.namaOrtu || (s as any).namaOrangTua || '',
                                            alamat: s.alamat || 'Pekutatan, Jembrana',
                                          };
                                          setRekDaftarSiswa(updated);
                                          if (idx === 0) {
                                            setRekSiswaNama(s.nama);
                                            setRekSiswaNisn(s.nisn || s.nis || '');
                                            setRekSiswaKelas(s.kelas || 'Kelas IV');
                                            setRekSiswaTtl(updated[idx].tempatTglLahir || '');
                                            setRekSiswaOrtu(updated[idx].namaOrtu || '');
                                            setRekSiswaAlamat(updated[idx].alamat || '');
                                          }
                                        }
                                      }}
                                      className="bg-sky-50 border border-sky-300 rounded px-2 py-1 text-[11px] text-sky-900 font-medium focus:outline-none"
                                    >
                                      <option value="">Pilih dari Data Siswa...</option>
                                      {siswaList.map((sw) => (
                                        <option key={sw.id} value={sw.id}>
                                          {sw.nama} ({sw.kelas})
                                        </option>
                                      ))}
                                    </select>

                                    {rekDaftarSiswa.length > 1 && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          const updated = rekDaftarSiswa.filter((_, i) => i !== idx);
                                          setRekDaftarSiswa(updated);
                                        }}
                                        className="p-1 text-slate-400 hover:text-rose-600 rounded transition-colors cursor-pointer"
                                        title="Hapus Siswa ini"
                                      >
                                        <Trash2 className="w-4 h-4" />
                                      </button>
                                    )}
                                  </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                                  <div>
                                    <label className="block text-[11px] font-semibold text-slate-700 mb-0.5">
                                      Nama Lengkap Siswa *
                                    </label>
                                    <input
                                      type="text"
                                      value={siswa.nama}
                                      onChange={(e) => {
                                        const updated = [...rekDaftarSiswa];
                                        updated[idx] = { ...updated[idx], nama: e.target.value };
                                        setRekDaftarSiswa(updated);
                                        if (idx === 0) {
                                          setRekSiswaNama(e.target.value);
                                        }
                                      }}
                                      placeholder="Nama Siswa"
                                      className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 focus:ring-1 focus:ring-sky-600 focus:outline-none"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-[11px] font-semibold text-slate-700 mb-0.5">
                                      NISN / NIS
                                    </label>
                                    <input
                                      type="text"
                                      value={siswa.nisn}
                                      onChange={(e) => {
                                        const updated = [...rekDaftarSiswa];
                                        updated[idx] = { ...updated[idx], nisn: e.target.value };
                                        setRekDaftarSiswa(updated);
                                        if (idx === 0) setRekSiswaNisn(e.target.value);
                                      }}
                                      placeholder="Nomor Induk Siswa"
                                      className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 focus:ring-1 focus:ring-sky-600 focus:outline-none"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-[11px] font-semibold text-slate-700 mb-0.5">
                                      Kelas
                                    </label>
                                    <input
                                      type="text"
                                      value={siswa.kelas}
                                      onChange={(e) => {
                                        const updated = [...rekDaftarSiswa];
                                        updated[idx] = { ...updated[idx], kelas: e.target.value };
                                        setRekDaftarSiswa(updated);
                                        if (idx === 0) setRekSiswaKelas(e.target.value);
                                      }}
                                      placeholder="Contoh: Kelas IV"
                                      className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 focus:ring-1 focus:ring-sky-600 focus:outline-none"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-[11px] font-semibold text-slate-700 mb-0.5">
                                      Tempat, Tanggal Lahir
                                    </label>
                                    <input
                                      type="text"
                                      value={siswa.tempatTglLahir || ''}
                                      onChange={(e) => {
                                        const updated = [...rekDaftarSiswa];
                                        updated[idx] = { ...updated[idx], tempatTglLahir: e.target.value };
                                        setRekDaftarSiswa(updated);
                                        if (idx === 0) setRekSiswaTtl(e.target.value);
                                      }}
                                      placeholder="Pekutatan, 10 Mei 2015"
                                      className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 focus:ring-1 focus:ring-sky-600 focus:outline-none"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-[11px] font-semibold text-slate-700 mb-0.5">
                                      Nama Orang Tua / Wali
                                    </label>
                                    <input
                                      type="text"
                                      value={siswa.namaOrtu || ''}
                                      onChange={(e) => {
                                        const updated = [...rekDaftarSiswa];
                                        updated[idx] = { ...updated[idx], namaOrtu: e.target.value };
                                        setRekDaftarSiswa(updated);
                                        if (idx === 0) setRekSiswaOrtu(e.target.value);
                                      }}
                                      placeholder="Nama Ayah / Ibu / Wali"
                                      className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 focus:ring-1 focus:ring-sky-600 focus:outline-none"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-[11px] font-semibold text-slate-700 mb-0.5">
                                      Alamat Tempat Tinggal
                                    </label>
                                    <input
                                      type="text"
                                      value={siswa.alamat || ''}
                                      onChange={(e) => {
                                        const updated = [...rekDaftarSiswa];
                                        updated[idx] = { ...updated[idx], alamat: e.target.value };
                                        setRekDaftarSiswa(updated);
                                        if (idx === 0) setRekSiswaAlamat(e.target.value);
                                      }}
                                      placeholder="Banjar / Desa, Pekutatan"
                                      className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 focus:ring-1 focus:ring-sky-600 focus:outline-none"
                                    />
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>

                          <div className="p-2.5 bg-sky-100/60 rounded-lg text-[11px] text-sky-900 flex items-center gap-2">
                            <span className="font-semibold">Format Output:</span>
                            {rekDaftarSiswa.length > 3 ? (
                              <span>
                                Surat rekomendasi akan otomatis menyajikan <strong>{rekDaftarSiswa.length} siswa</strong> dalam bentuk tabel bernomor resmi (karena lebih dari 3 siswa).
                              </span>
                            ) : (
                              <span>
                                Surat rekomendasi menyajikan {rekDaftarSiswa.length} siswa dalam format identitas vertikal rapi (tidak dalam bentuk tabel karena tidak lebih dari 3 siswa).
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Rekomendasi PTK */}
                    {rekSubJenis === 'ptk' && (
                      <div className="space-y-4">
                        {/* Keperluan & Pertimbangan Global */}
                        <div className="space-y-3 bg-white/70 p-3.5 rounded-xl border border-sky-200">
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                              Rekomendasi Diberikan Untuk / Keperluan *
                            </label>
                            <RichTextField
                              accentColor="sky"
                              multiline={false}
                              value={rekPtkKeperluan}
                              onChange={setRekPtkKeperluan}
                              placeholder="Contoh: Mengikuti Seleksi Program Pendidikan Profesi Guru (PPG) Guru Tertentu / Calon Guru Penggerak"
                              editorClassName="font-semibold text-sky-950"
                            />
                          </div>

                          <div>
                            <div className="flex items-center justify-between mb-1">
                              <label className="block text-[11px] font-semibold text-slate-700">
                                Dasar Pertimbangan / Penilaian Kinerja & Integritas <span className="text-slate-400 font-normal">(Opsional)</span>
                              </label>
                              {rekPtkPertimbangan ? (
                                <button
                                  type="button"
                                  onClick={() => setRekPtkPertimbangan('')}
                                  className="text-[10px] text-rose-600 hover:text-rose-800 font-medium cursor-pointer"
                                >
                                  Kosongkan Catatan
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setRekPtkPertimbangan(
                                      'Bahwa yang bersangkutan memiliki loyalitas, integritas, kedisiplinan yang tinggi, serta rekam jejak kinerja yang sangat baik dan tidak sedang menjalani sanksi hukuman disiplin kedinasan.'
                                    )
                                  }
                                  className="text-[10px] text-sky-700 hover:text-sky-900 font-medium cursor-pointer"
                                >
                                  + Gunakan Contoh Catatan
                                </button>
                              )}
                            </div>
                            <RichTextField
                              accentColor="sky"
                              value={rekPtkPertimbangan}
                              onChange={setRekPtkPertimbangan}
                              rows={2}
                              placeholder="Kosongkan jika tidak ingin memunculkan paragraf catatan/pertimbangan pada surat rekomendasi. Contoh: Bahwa yang bersangkutan memiliki loyalitas, integritas, kedisiplinan yang tinggi, serta rekam jejak kinerja yang sangat baik..."
                            />
                            <p className="text-[10px] text-slate-400 mt-1">
                              * Jika isian catatan ini dikosongkan, bagian catatan/pertimbangan tidak akan dimunculkan pada surat rekomendasi.
                            </p>
                          </div>
                        </div>

                        {/* Daftar PTK */}
                        <div className="space-y-3">
                          <div className="flex items-center justify-between flex-wrap gap-2">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-bold text-sky-950">
                                Daftar Guru / PTK yang Direkomendasikan
                              </span>
                              <span className="px-2 py-0.5 text-[10px] font-semibold bg-sky-200 text-sky-900 rounded-full">
                                {rekDaftarPtk.length} PTK
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                const nextId = (rekDaftarPtk.length + 1).toString();
                                setRekDaftarPtk([
                                  ...rekDaftarPtk,
                                  {
                                    id: nextId,
                                    nama: '',
                                    nip: '',
                                    nuptk: '',
                                    pangkatGol: '',
                                    jabatan: 'Guru SDN 1 Pekutatan',
                                    unitKerja: 'SDN 1 Pekutatan',
                                  },
                                ]);
                              }}
                              className="inline-flex items-center gap-1.5 px-3 py-1 bg-sky-700 hover:bg-sky-800 text-white rounded-lg text-xs font-semibold shadow-xs transition-colors cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              Tambah PTK
                            </button>
                          </div>

                          <div className="space-y-3">
                            {rekDaftarPtk.map((ptk, idx) => (
                              <div
                                key={ptk.id || idx}
                                className="bg-white border border-sky-200 rounded-xl p-3 sm:p-3.5 space-y-3 shadow-2xs relative"
                              >
                                <div className="flex items-center justify-between flex-wrap gap-2 pb-2 border-b border-slate-100">
                                  <div className="flex items-center gap-2">
                                    <span className="w-5 h-5 rounded-full bg-sky-100 text-sky-800 text-[11px] font-bold flex items-center justify-center">
                                      {idx + 1}
                                    </span>
                                    <span className="text-xs font-bold text-slate-800">
                                      Guru / PTK #{idx + 1}
                                    </span>
                                  </div>

                                  <div className="flex items-center gap-2">
                                    <select
                                      value=""
                                      onChange={(e) => {
                                        const g = guruList.find((item) => item.id === e.target.value);
                                        if (g) {
                                          const updated = [...rekDaftarPtk];
                                          updated[idx] = {
                                            ...updated[idx],
                                            nama: g.nama,
                                            nip: g.nip || g.nuptk || '-',
                                            nuptk: g.nuptk || '-',
                                            pangkatGol: g.pangkatGol || '-',
                                            jabatan: g.jabatan || 'Guru SD Negeri 1 Pekutatan',
                                            unitKerja: 'SD Negeri 1 Pekutatan',
                                          };
                                          setRekDaftarPtk(updated);
                                          if (idx === 0) {
                                            setRekPtkNama(g.nama);
                                            setRekPtkNip(g.nip || g.nuptk || '-');
                                            setRekPtkNuptk(g.nuptk || '-');
                                            setRekPtkPangkatGol(g.pangkatGol || '-');
                                            setRekPtkJabatan(g.jabatan || 'Guru SD Negeri 1 Pekutatan');
                                            setRekPtkUnitKerja('SD Negeri 1 Pekutatan');
                                          }
                                        }
                                      }}
                                      className="bg-sky-50 border border-sky-300 rounded px-2 py-1 text-[11px] text-sky-900 font-medium focus:outline-none"
                                    >
                                      <option value="">Pilih dari Data Guru / PTK...</option>
                                      {guruList.map((g) => (
                                        <option key={g.id} value={g.id}>
                                          {g.nama} ({g.nip ? `NIP. ${g.nip}` : g.jabatan})
                                        </option>
                                      ))}
                                    </select>

                                    {rekDaftarPtk.length > 1 && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          const updated = rekDaftarPtk.filter((_, i) => i !== idx);
                                          setRekDaftarPtk(updated);
                                        }}
                                        className="p-1 text-slate-400 hover:text-rose-600 rounded transition-colors cursor-pointer"
                                        title="Hapus PTK ini"
                                      >
                                        <Trash2 className="w-4 h-4" />
                                      </button>
                                    )}
                                  </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                                  <div>
                                    <label className="block text-[11px] font-semibold text-slate-700 mb-0.5">
                                      Nama Lengkap & Gelar *
                                    </label>
                                    <input
                                      type="text"
                                      value={ptk.nama}
                                      onChange={(e) => {
                                        const updated = [...rekDaftarPtk];
                                        updated[idx] = { ...updated[idx], nama: e.target.value };
                                        setRekDaftarPtk(updated);
                                        if (idx === 0) setRekPtkNama(e.target.value);
                                      }}
                                      placeholder="Nama Lengkap dan Gelar"
                                      className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 focus:ring-1 focus:ring-sky-600 focus:outline-none"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-[11px] font-semibold text-slate-700 mb-0.5">
                                      NIP / NIPPPK
                                    </label>
                                    <input
                                      type="text"
                                      value={ptk.nip}
                                      onChange={(e) => {
                                        const updated = [...rekDaftarPtk];
                                        updated[idx] = { ...updated[idx], nip: e.target.value };
                                        setRekDaftarPtk(updated);
                                        if (idx === 0) setRekPtkNip(e.target.value);
                                      }}
                                      placeholder="NIP atau (-)"
                                      className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 focus:ring-1 focus:ring-sky-600 focus:outline-none"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-[11px] font-semibold text-slate-700 mb-0.5">
                                      NUPTK
                                    </label>
                                    <input
                                      type="text"
                                      value={ptk.nuptk || ''}
                                      onChange={(e) => {
                                        const updated = [...rekDaftarPtk];
                                        updated[idx] = { ...updated[idx], nuptk: e.target.value };
                                        setRekDaftarPtk(updated);
                                        if (idx === 0) setRekPtkNuptk(e.target.value);
                                      }}
                                      placeholder="NUPTK atau (-)"
                                      className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 focus:ring-1 focus:ring-sky-600 focus:outline-none"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-[11px] font-semibold text-slate-700 mb-0.5">
                                      Pangkat / Golongan
                                    </label>
                                    <input
                                      type="text"
                                      value={ptk.pangkatGol}
                                      onChange={(e) => {
                                        const updated = [...rekDaftarPtk];
                                        updated[idx] = { ...updated[idx], pangkatGol: e.target.value };
                                        setRekDaftarPtk(updated);
                                        if (idx === 0) setRekPtkPangkatGol(e.target.value);
                                      }}
                                      placeholder="Penata / III/c"
                                      className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 focus:ring-1 focus:ring-sky-600 focus:outline-none"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-[11px] font-semibold text-slate-700 mb-0.5">
                                      Jabatan
                                    </label>
                                    <input
                                      type="text"
                                      value={ptk.jabatan}
                                      onChange={(e) => {
                                        const updated = [...rekDaftarPtk];
                                        updated[idx] = { ...updated[idx], jabatan: e.target.value };
                                        setRekDaftarPtk(updated);
                                        if (idx === 0) setRekPtkJabatan(e.target.value);
                                      }}
                                      placeholder="Guru Kelas / Guru Mapel"
                                      className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 focus:ring-1 focus:ring-sky-600 focus:outline-none"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-[11px] font-semibold text-slate-700 mb-0.5">
                                      Unit Kerja
                                    </label>
                                    <input
                                      type="text"
                                      value={ptk.unitKerja || ''}
                                      onChange={(e) => {
                                        const updated = [...rekDaftarPtk];
                                        updated[idx] = { ...updated[idx], unitKerja: e.target.value };
                                        setRekDaftarPtk(updated);
                                        if (idx === 0) setRekPtkUnitKerja(e.target.value);
                                      }}
                                      placeholder="SDN 1 Pekutatan"
                                      className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 focus:ring-1 focus:ring-sky-600 focus:outline-none"
                                    />
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>

                          <div className="p-2.5 bg-sky-100/60 rounded-lg text-[11px] text-sky-900 flex items-center gap-2">
                            <span className="font-semibold">Format Output:</span>
                            {rekDaftarPtk.length > 3 ? (
                              <span>
                                Surat rekomendasi akan otomatis menyajikan <strong>{rekDaftarPtk.length} PTK</strong> dalam bentuk tabel bernomor resmi (karena lebih dari 3 PTK).
                              </span>
                            ) : (
                              <span>
                                Surat rekomendasi menyajikan {rekDaftarPtk.length} PTK dalam format identitas vertikal rapi (tidak dalam bentuk tabel karena tidak lebih dari 3 PTK).
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* 8. SURAT PERMOHONAN */}
                {jenisSurat === 'surat_permohonan' && (
                  <div className="space-y-4">
                    <h3 className="font-bold text-slate-900 text-xs uppercase flex items-center gap-1.5 text-emerald-800">
                      <FileText className="w-4 h-4" />
                      Detail Surat Permohonan
                    </h3>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1 text-xs">
                          Lampiran
                        </label>
                        <RichTextField
                          multiline={false}
                          value={permLampiran}
                          onChange={setPermLampiran}
                          placeholder="Contoh: - atau 1 (satu) Berkas"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1 text-xs">
                          Tempat Tujuan (di ... pada Kepada Yth.)
                        </label>
                        <input
                          type="text"
                          value={permTempatTujuan}
                          onChange={(e) => setPermTempatTujuan(e.target.value)}
                          placeholder="Contoh: Tempat atau Negara"
                          className="w-full border border-slate-300 rounded-lg px-3 py-2 bg-white text-xs sm:text-sm focus:ring-2 focus:ring-emerald-600 focus:outline-none"
                        />
                      </div>
                    </div>

                    {/* Daftar Kepada Yth (Opsional >1 penerima) */}
                    <div className="p-3.5 bg-white border border-slate-200 rounded-xl space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <label className="font-bold text-xs text-slate-800 uppercase tracking-wide">
                            Daftar Penerima (Kepada Yth.)
                          </label>
                          <span className="ml-2 text-[11px] bg-emerald-100 text-emerald-800 font-bold px-2 py-0.5 rounded-full">
                            {permTujuanList.length} Penerima
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setPermTujuanList([...permTujuanList, ''])}
                          className="text-xs bg-emerald-700 hover:bg-emerald-600 text-white font-semibold px-2.5 py-1 rounded-lg flex items-center gap-1 shadow-xs transition-colors cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Tambah Penerima</span>
                        </button>
                      </div>

                      <div className="space-y-2">
                        {permTujuanList.map((tuj, idx) => (
                          <div key={idx} className="flex items-center gap-2">
                            <span className="text-xs font-mono font-bold text-slate-400 w-6 text-center">
                              {idx + 1}.
                            </span>
                            <input
                              type="text"
                              placeholder="Contoh: Kepala Dinas Pendidikan Kepemudaan dan Olahraga Kab. Jembrana"
                              value={tuj}
                              onChange={(e) => {
                                const updated = [...permTujuanList];
                                updated[idx] = e.target.value;
                                setPermTujuanList(updated);
                                if (idx === 0) setTujuan(e.target.value);
                              }}
                              className="flex-1 border border-slate-300 rounded-lg px-3 py-1.5 bg-white text-xs sm:text-sm focus:ring-2 focus:ring-emerald-600 focus:outline-none"
                            />
                            {permTujuanList.length > 1 && (
                              <button
                                type="button"
                                onClick={() => {
                                  const next = permTujuanList.filter((_, i) => i !== idx);
                                  setPermTujuanList(next);
                                  if (next[0] !== undefined) setTujuan(next[0]);
                                }}
                                className="p-1.5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded transition-colors cursor-pointer"
                                title="Hapus Penerima"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1 text-xs sm:text-sm">
                        Isian Pembukaan Surat *
                      </label>
                      <RichTextField
                        rows={3}
                        required
                        value={permPembukaan}
                        onChange={setPermPembukaan}
                        placeholder="Contoh: Dengan hormat, Sehubungan dengan pelaksanaan kegiatan..."
                      />
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1 text-xs sm:text-sm">
                        Isian Yang Dimohon *
                      </label>
                      <RichTextField
                        rows={4}
                        required
                        value={permYangDimohon}
                        onChange={setPermYangDimohon}
                        placeholder="Tuliskan inti hal/bantuan/izin/narasumber/fasilitas yang dimohon secara rinci..."
                      />
                    </div>

                    {/* Hari, Waktu, Tempat Kegiatan (Opsional) */}
                    <div className="p-3.5 bg-white border border-slate-200 rounded-xl space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Calendar className="w-4 h-4 text-emerald-700" />
                          <span className="font-bold text-xs text-slate-800 uppercase tracking-wide">
                            Hari, Waktu &amp; Tempat Kegiatan
                          </span>
                          <span className="text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-200 px-2 py-0.5 rounded-md">
                            Opsional
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setPermSertakanKegiatan((prev) => !prev)}
                          className={`px-3 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                            permSertakanKegiatan
                              ? 'bg-emerald-700 text-white border-emerald-700'
                              : 'bg-slate-50 text-slate-700 border-slate-300 hover:bg-emerald-50'
                          }`}
                        >
                          <span
                            className={`w-3.5 h-3.5 rounded flex items-center justify-center border ${
                              permSertakanKegiatan
                                ? 'bg-white text-emerald-700 border-white'
                                : 'bg-white border-slate-300'
                            }`}
                          >
                            {permSertakanKegiatan && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                          </span>
                          <span>{permSertakanKegiatan ? 'Aktif (Ditampilkan)' : 'Sertakan Rincian Kegiatan'}</span>
                        </button>
                      </div>

                      {permSertakanKegiatan && (
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                          <div>
                            <label className="block font-semibold text-slate-700 mb-1 text-xs">
                              Hari / Tanggal
                            </label>
                            <RichTextField
                              multiline={false}
                              value={permHariTanggal}
                              onChange={setPermHariTanggal}
                              placeholder="Contoh: Senin, 23 November 2026"
                              toolbarRight={
                                <KalenderKecilTriggerButton
                                  value={permHariTanggal}
                                  onSelectHariTanggal={setPermHariTanggal}
                                  onClear={() => setPermHariTanggal('')}
                                  accentColor="emerald"
                                />
                              }
                            />
                          </div>
                          <div>
                            <label className="block font-semibold text-slate-700 mb-1 text-xs">
                              Waktu
                            </label>
                            <RichTextField
                              multiline={false}
                              value={permWaktu}
                              onChange={setPermWaktu}
                              placeholder="Contoh: 08.00 WITA - Selesai"
                            />
                          </div>
                          <div>
                            <label className="block font-semibold text-slate-700 mb-1 text-xs">
                              Tempat
                            </label>
                            <RichTextField
                              multiline={false}
                              value={permTempat}
                              onChange={setPermTempat}
                              placeholder="Contoh: Aula SDN 1 Pekutatan"
                            />
                          </div>
                        </div>
                      )}
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1 text-xs sm:text-sm">
                        Penutup Surat *
                      </label>
                      <RichTextField
                        rows={2}
                        required
                        value={permPenutup}
                        onChange={setPermPenutup}
                        placeholder="Demikian surat permohonan ini kami sampaikan..."
                      />
                    </div>
                  </div>
                )}

                {/* Khusus: Surat Lainnya */}
                {jenisSurat === 'surat_eksternal' && (
                  <div className="p-4 bg-emerald-50/60 border border-emerald-200 rounded-xl space-y-4">
                    <div className="flex items-center gap-2 pb-2 border-b border-emerald-200 text-emerald-950 font-bold text-xs uppercase tracking-wide">
                      <FileText className="w-4 h-4 text-emerald-700" />
                      <span>Surat Lainnya</span>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Keterangan Tambahan / Ringkasan Isi Surat
                      </label>
                      <RichTextField
                        rows={3}
                        value={eksternalKeterangan}
                        onChange={setEksternalKeterangan}
                        placeholder="Tuliskan ringkasan isi surat, keperluan, atau informasi terkait..."
                      />
                    </div>

                    {/* Tombol Tempat Arsip */}
                    <div className="p-3 bg-white border border-slate-200 rounded-xl space-y-2">
                      <div className="flex items-center justify-between">
                        <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                          <Archive className="w-4 h-4 text-emerald-700" />
                          <span>Tempat Arsip</span>
                        </label>
                        <button
                          type="button"
                          onClick={() => {
                            setLokasiManageError('');
                            setEditingLokasiOld(null);
                            setShowManageLokasiModal(true);
                          }}
                          className="text-[10px] font-bold text-emerald-700 hover:text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-2 py-0.5 rounded-md flex items-center gap-1 transition-colors cursor-pointer"
                        >
                          <Settings2 className="w-3 h-3" />
                          <span>Kelola Lokasi</span>
                        </button>
                      </div>
                      {lokasiArsipOptions.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-0.5">
                          {lokasiArsipOptions.map((lokasi) => (
                            <button
                              key={lokasi}
                              type="button"
                              onClick={() => setEksternalTempatArsip(lokasi)}
                              className={`px-2.5 py-1 text-[11px] rounded-lg border font-medium transition-all cursor-pointer ${
                                eksternalTempatArsip === lokasi
                                  ? 'bg-emerald-700 text-white border-emerald-700 shadow-2xs'
                                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                              }`}
                            >
                              {lokasi}
                            </button>
                          ))}
                        </div>
                      )}
                      <input
                        type="text"
                        value={eksternalTempatArsip}
                        onChange={(e) => setEksternalTempatArsip(e.target.value)}
                        placeholder="Contoh: Ordner 2026 / Lemari A Rak 1"
                        className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs font-semibold text-slate-800 focus:bg-white focus:ring-1 focus:ring-emerald-600 focus:outline-none"
                      />
                    </div>

                    {/* Tombol Lampirkan Berkas (Opsional) */}
                    <div className="p-3 bg-white border border-slate-200 rounded-xl space-y-2">
                      <div className="flex items-center justify-between">
                        <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                          <Paperclip className="w-4 h-4 text-emerald-700" />
                          <span>Lampirkan Berkas</span>
                        </label>
                        <span className="text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200 px-2 py-0.5 rounded-md">
                          Opsional
                        </span>
                      </div>

                      {eksternalLampiranUrl || eksternalLampiranNama ? (
                        <div className="flex items-center justify-between p-2.5 bg-emerald-50/50 border border-emerald-200 rounded-lg">
                          <div className="flex items-center gap-2 overflow-hidden">
                            <div className="w-7 h-7 rounded-lg bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
                              <FileText className="w-4 h-4" />
                            </div>
                            <div className="overflow-hidden">
                              <p className="text-xs font-bold text-slate-800 truncate max-w-[200px] sm:max-w-xs" title={eksternalLampiranNama}>
                                {eksternalLampiranNama}
                              </p>
                              <p className="text-[10px] text-slate-500">
                                {eksternalLampiranUkuran || 'Berkas Terlampir'}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                setPreviewAttachmentTarget({
                                  title: noSurat || eksternalLampiranNama || 'Berkas Surat Lainnya',
                                  subtitle: perihal || undefined,
                                  fileName: eksternalLampiranNama || 'Berkas_Surat_Lainnya',
                                  fileUrl: eksternalLampiranUrl,
                                  fileType: eksternalLampiranTipe,
                                  fileSize: eksternalLampiranUkuran,
                                })
                              }
                              className="px-2 py-1 text-xs font-semibold bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-lg transition-colors flex items-center gap-1 cursor-pointer"
                              title="Pratinjau / Unduh Berkas"
                            >
                              <Eye className="w-3.5 h-3.5 text-emerald-700" />
                              <span>Lihat</span>
                            </button>
                            <label className="px-2 py-1 text-xs font-semibold bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-lg transition-colors cursor-pointer flex items-center gap-1">
                              <Upload className="w-3.5 h-3.5 text-emerald-700" />
                              <span>Ganti</span>
                              <input
                                type="file"
                                accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,.webp"
                                className="hidden"
                                onChange={async (e) => {
                                  const file = e.target.files?.[0];
                                  if (!file) return;
                                  try {
                                    setIsUploadingEksternalDoc(true);
                                    const res = await readFileAsDataUrl(file);
                                    setEksternalLampiranNama(res.name);
                                    setEksternalLampiranUrl(res.url);
                                    setEksternalLampiranUkuran(res.size);
                                    setEksternalLampiranTipe(res.type);
                                  } catch (err: any) {
                                    alert(err.message || 'Gagal membaca file');
                                  } finally {
                                    setIsUploadingEksternalDoc(false);
                                    e.target.value = '';
                                  }
                                }}
                              />
                            </label>
                            <button
                              type="button"
                              onClick={() => {
                                setEksternalLampiranNama('');
                                setEksternalLampiranUrl('');
                                setEksternalLampiranUkuran('');
                                setEksternalLampiranTipe('');
                              }}
                              className="p-1 text-rose-500 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                              title="Hapus Berkas"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      ) : (
                        <label className="flex flex-col items-center justify-center border-2 border-dashed border-slate-300 hover:border-emerald-500 hover:bg-emerald-50/30 rounded-xl p-3 cursor-pointer transition-colors bg-white">
                          <Upload className="w-5 h-5 text-slate-400 mb-1" />
                          <span className="text-xs font-semibold text-slate-800">
                            {isUploadingEksternalDoc ? 'Memproses berkas...' : 'Klik untuk Lampirkan Berkas'}
                          </span>
                          <span className="text-[11px] text-slate-500 mt-0.5">
                            PDF, Word (.doc/docx), atau Gambar / Foto (Opsional)
                          </span>
                          <input
                            type="file"
                            accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,.webp"
                            className="hidden"
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              if (!file) return;
                              try {
                                setIsUploadingEksternalDoc(true);
                                const res = await readFileAsDataUrl(file);
                                setEksternalLampiranNama(res.name);
                                setEksternalLampiranUrl(res.url);
                                setEksternalLampiranUkuran(res.size);
                                setEksternalLampiranTipe(res.type);
                              } catch (err: any) {
                                alert(err.message || 'Gagal membaca file');
                              } finally {
                                setIsUploadingEksternalDoc(false);
                                e.target.value = '';
                              }
                            }}
                          />
                        </label>
                      )}
                    </div>
                  </div>
                )}
              </div>
              )}

              {/* Modal Footer */}
              <div className="p-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-end gap-2 -mx-5 -mb-5 sm:-mx-6 sm:-mb-6 rounded-b-2xl">
                <button
                  type="button"
                  onClick={() => setShowFormModal(false)}
                  className="px-4 py-2 font-medium text-slate-600 hover:text-slate-800 hover:bg-slate-200/60 rounded-xl transition-colors cursor-pointer"
                >
                  Batal
                </button>
                {activeFormWindow === 'upload_dokumen' ? (
                  <>
                    <button
                      type="button"
                      onClick={handleCopyNoSurat}
                      className={`px-4 py-2 font-semibold rounded-xl border transition-colors flex items-center gap-1.5 cursor-pointer ${
                        copiedNoSurat
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                      }`}
                      title="Salin Nomor Surat ke Clipboard"
                    >
                      {copiedNoSurat ? (
                        <>
                          <Check className="w-4 h-4 text-emerald-700" />
                          <span>No. Surat Tersalin</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-4 h-4 text-indigo-700" />
                          <span>Copy No. Surat</span>
                        </>
                      )}
                    </button>
                    <button
                      type="submit"
                      disabled={isUploadingManualDoc}
                      className="px-5 py-2 font-semibold disabled:opacity-60 text-white bg-indigo-700 hover:bg-indigo-600 rounded-xl shadow-sm transition-colors cursor-pointer"
                    >
                      {isUploadingManualDoc ? 'Memproses Berkas...' : 'Simpan & Arsipkan'}
                    </button>
                  </>
                ) : (
                  <button
                    type="submit"
                    disabled={isUploadingEksternalDoc}
                    className="px-5 py-2 font-semibold bg-emerald-800 hover:bg-emerald-700 disabled:opacity-60 text-white rounded-xl shadow-sm transition-colors cursor-pointer"
                  >
                    {isUploadingEksternalDoc
                      ? 'Memproses Berkas...'
                      : editingId
                      ? 'Simpan Perubahan'
                      : 'Buat Surat Keluar'}
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL FORM: ARSIP SURAT KELUAR */}
      {showArsipModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-3xl overflow-hidden flex flex-col max-h-[94vh]">
            <div className="bg-indigo-950 px-6 sm:px-8 py-5 text-white flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Archive className="w-5 h-5 text-indigo-300" />
                <h2 className="text-base sm:text-lg font-bold">
                  {editingArsipId ? 'Edit Arsip Surat Keluar' : 'Arsipkan Surat Keluar'}
                </h2>
              </div>
              <button
                onClick={() => setShowArsipModal(false)}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveArsip} className="p-6 sm:p-7 space-y-4 text-sm overflow-y-auto flex-1">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block font-semibold text-slate-700 text-sm">Nomor Surat *</label>
                  {editingArsipId ? (
                    <span className="text-[11px] font-semibold text-indigo-700 bg-indigo-50 px-2.5 py-0.5 rounded-lg border border-indigo-200">
                      No. Surat Lama Dipertahankan
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        const dateObj = arsipTglSurat ? new Date(arsipTglSurat) : new Date();
                        const targetYear = dateObj.getFullYear();
                        const nextSeq = getNextNomorUrut(suratKeluarList, arsipList, targetYear);
                        const autoNo = generateNomorSurat(
                          arsipKode || '400.3.5',
                          nextSeq,
                          sekolah.kodeSuratSekolah || 'SDN1PKT',
                          dateObj
                        );
                        setArsipNoSurat(autoNo);
                      }}
                      className="text-xs text-indigo-700 hover:text-indigo-900 font-bold flex items-center gap-1 bg-indigo-50 hover:bg-indigo-100 px-2.5 py-1 rounded-lg border border-indigo-200 transition-colors cursor-pointer"
                      title="Buat nomor surat otomatis berdasarkan nomor urut berikutnya sesuai tahun surat"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                      <span>No. Urut Otomatis (#{formatNomorUrut(getNextNomorUrut(suratKeluarList, arsipList, arsipTglSurat || new Date()))})</span>
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  required
                  placeholder="Contoh: 400.3.5/044/SDN1PKT/IX/2026 atau 044..."
                  value={arsipNoSurat}
                  onChange={(e) => setArsipNoSurat(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl px-4 py-2.5 sm:py-3 font-mono font-bold text-sm sm:text-base focus:ring-2 focus:ring-indigo-600 focus:outline-none shadow-2xs"
                />

                {/* Indikator Koneksi Nomor Urut */}
                {(() => {
                  const detectedSeq = extractNomorUrut(arsipNoSurat);
                  const highestSeq = getHighestNomorUrut(suratKeluarList, arsipList, arsipTglSurat || new Date());
                  return (
                    <div className="mt-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 space-y-1">
                      <div className="flex items-center justify-between font-medium">
                        <span className="text-slate-500">Koneksi Sistem Urut:</span>
                        {detectedSeq !== null ? (
                          <span className="text-indigo-700 font-bold bg-indigo-50 px-2 py-0.5 rounded-md border border-indigo-200 font-mono">
                            Urut Terdeteksi: #{formatNomorUrut(detectedSeq)}
                          </span>
                        ) : (
                          <span className="text-slate-400 italic">Ketik nomor atau gunakan tombol otomatis</span>
                        )}
                      </div>
                      {detectedSeq !== null && detectedSeq > highestSeq && (
                        <p className="text-emerald-700 font-medium leading-relaxed">
                          ✓ Nomor ini akan menjadi acuan urut tertinggi (#{formatNomorUrut(detectedSeq)}). Surat berikutnya yang dibuat dari aplikasi otomatis berlanjut ke <strong>#{formatNomorUrut(detectedSeq + 1)}</strong> sehingga penomoran tidak akan tumpang tindih.
                        </p>
                      )}
                      {detectedSeq !== null && detectedSeq <= highestSeq && (
                        <p className="text-amber-700 leading-relaxed">
                          ℹ️ Nomor urut #{formatNomorUrut(detectedSeq)} ada dalam rentang arsip (nomor tertinggi saat ini: #{formatNomorUrut(highestSeq)}).
                        </p>
                      )}
                    </div>
                  );
                })()}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 text-sm mb-1.5">Kode Klasifikasi</label>
                  <input
                    type="text"
                    value={arsipKode}
                    onChange={(e) => setArsipKode(e.target.value)}
                    className="w-full border border-slate-300 rounded-xl px-4 py-2.5 sm:py-3 font-mono text-sm focus:ring-2 focus:ring-indigo-600 focus:outline-none shadow-2xs"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 text-sm mb-1.5">Kategori Arsip</label>
                  <input
                    type="text"
                    value={arsipKategori}
                    onChange={(e) => setArsipKategori(e.target.value)}
                    className="w-full border border-slate-300 rounded-xl px-4 py-2.5 sm:py-3 text-sm focus:ring-2 focus:ring-indigo-600 focus:outline-none shadow-2xs"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 text-sm mb-1.5">Perihal *</label>
                <textarea
                  rows={3}
                  required
                  value={arsipPerihal}
                  onChange={(e) => setArsipPerihal(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl px-4 py-2.5 sm:py-3 text-sm focus:ring-2 focus:ring-indigo-600 focus:outline-none shadow-2xs leading-relaxed"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 text-sm mb-1.5">Tujuan Surat</label>
                <input
                  type="text"
                  value={arsipTujuan}
                  onChange={(e) => setArsipTujuan(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl px-4 py-2.5 sm:py-3 text-sm focus:ring-2 focus:ring-indigo-600 focus:outline-none shadow-2xs"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 text-sm mb-1.5">Tgl Surat</label>
                  <KalenderKecilInput
                    allowClear
                    value={arsipTglSurat}
                    onChange={setArsipTglSurat}
                    accentColor="indigo"
                    title="Pilih Tanggal Surat"
                    className="sm:py-3 shadow-2xs"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 text-sm mb-1.5">Tgl Pengarsipan</label>
                  <KalenderKecilInput
                    allowClear
                    value={arsipTglArsip}
                    onChange={setArsipTglArsip}
                    accentColor="indigo"
                    title="Pilih Tanggal Pengarsipan"
                    className="sm:py-3 shadow-2xs"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="block font-semibold text-slate-700 text-sm">
                    Lokasi Fisik Arsip (Lemari / Rak / Box Ordner)
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setLokasiManageError('');
                      setEditingLokasiOld(null);
                      setShowManageLokasiModal(true);
                    }}
                    className="text-xs font-bold text-indigo-700 hover:text-indigo-900 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 px-2.5 py-1 rounded-lg flex items-center gap-1 transition-colors cursor-pointer"
                  >
                    <Settings2 className="w-3.5 h-3.5" />
                    <span>Kelola Daftar Lokasi</span>
                  </button>
                </div>
                {lokasiArsipOptions.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {lokasiArsipOptions.map((lokasi) => (
                      <button
                        key={lokasi}
                        type="button"
                        onClick={() => setArsipLokasi(lokasi)}
                        className={`px-2.5 py-1 text-xs rounded-lg border font-medium transition-all cursor-pointer ${
                          arsipLokasi === lokasi
                            ? 'bg-indigo-700 text-white border-indigo-700 shadow-2xs'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {lokasi}
                      </button>
                    ))}
                  </div>
                )}
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    placeholder="Pilih lokasi di atas atau ketik nama lokasi fisik..."
                    value={arsipLokasi}
                    onChange={(e) => setArsipLokasi(e.target.value)}
                    className="flex-1 border border-slate-300 rounded-xl px-4 py-2.5 sm:py-3 font-semibold text-sm text-indigo-950 focus:ring-2 focus:ring-indigo-600 focus:outline-none shadow-2xs"
                  />
                  {arsipLokasi && (
                    <button
                      type="button"
                      onClick={() => setArsipLokasi('')}
                      className="px-3 py-2.5 sm:py-3 text-xs font-semibold text-rose-600 hover:bg-rose-50 border border-rose-200 rounded-xl transition-colors cursor-pointer"
                      title="Hapus / kosongkan lokasi fisik dari arsip ini"
                    >
                      Hapus
                    </button>
                  )}
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 text-sm mb-1.5">Catatan Tambahan</label>
                <input
                  type="text"
                  placeholder="Keterangan kelengkapan berkas fisik..."
                  value={arsipKeterangan}
                  onChange={(e) => setArsipKeterangan(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl px-4 py-2.5 sm:py-3 text-sm focus:ring-2 focus:ring-indigo-600 focus:outline-none shadow-2xs"
                />
              </div>

              {/* Upload Dokumen Arsip Surat Keluar (Opsional) */}
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="font-bold text-slate-800 text-xs flex items-center gap-1.5">
                    <Paperclip className="w-4 h-4 text-indigo-900" />
                    <span>Upload Berkas / Scan Surat Keluar</span>
                  </label>
                  <span className="text-[10px] font-bold bg-indigo-100 text-indigo-800 border border-indigo-200 px-2 py-0.5 rounded-md">
                    Opsional
                  </span>
                </div>

                {arsipLampiranUrl || arsipLampiranNama ? (
                  <div className="flex items-center justify-between p-3 bg-white border border-indigo-200 rounded-xl shadow-2xs">
                    <div className="flex items-center gap-2.5 overflow-hidden">
                      <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-900 flex items-center justify-center shrink-0">
                        <FileText className="w-4 h-4" />
                      </div>
                      <div className="overflow-hidden">
                        <p className="text-xs font-bold text-slate-800 truncate max-w-[200px] sm:max-w-xs" title={arsipLampiranNama}>
                          {arsipLampiranNama}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {arsipLampiranUkuran || 'Berkas Terlampir'}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          setPreviewAttachmentTarget({
                            title: arsipNoSurat || arsipLampiranNama || 'Dokumen Arsip',
                            subtitle: arsipPerihal || undefined,
                            fileName: arsipLampiranNama || 'Dokumen_Arsip',
                            fileUrl: arsipLampiranUrl,
                            fileType: arsipLampiranTipe,
                            fileSize: arsipLampiranUkuran,
                          })
                        }
                        className="px-2.5 py-1 text-xs font-semibold bg-indigo-50 hover:bg-indigo-100 text-indigo-900 rounded-lg transition-colors flex items-center gap-1 cursor-pointer"
                        title="Pratinjau / Unduh Dokumen"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Lihat</span>
                      </button>
                      <label className="px-2.5 py-1 text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg transition-colors cursor-pointer flex items-center gap-1">
                        <Upload className="w-3.5 h-3.5" />
                        <span>Ganti</span>
                        <input
                          type="file"
                          accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,.webp"
                          className="hidden"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            try {
                              setIsUploadingArsipDoc(true);
                              const res = await readFileAsDataUrl(file);
                              setArsipLampiranNama(res.name);
                              setArsipLampiranUrl(res.url);
                              setArsipLampiranUkuran(res.size);
                              setArsipLampiranTipe(res.type);
                            } catch (err: any) {
                              alert(err.message || 'Gagal membaca file');
                            } finally {
                              setIsUploadingArsipDoc(false);
                              e.target.value = '';
                            }
                          }}
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setArsipLampiranNama('');
                          setArsipLampiranUrl('');
                          setArsipLampiranUkuran('');
                          setArsipLampiranTipe('');
                        }}
                        className="p-1 text-rose-500 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                        title="Hapus Lampiran"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ) : (
                  <label className="flex flex-col items-center justify-center border-2 border-dashed border-slate-300 hover:border-indigo-400 hover:bg-indigo-50/40 rounded-xl p-3.5 cursor-pointer transition-colors bg-white">
                    <Upload className="w-5 h-5 text-slate-400 mb-1" />
                    <span className="text-xs font-semibold text-indigo-950">
                      {isUploadingArsipDoc ? 'Memproses berkas...' : 'Pilih atau Tarik Berkas Dokumen'}
                    </span>
                    <span className="text-[11px] text-slate-500 mt-0.5">
                      PDF, Word (.doc/docx), atau Gambar / Foto (Opsional)
                    </span>
                    <input
                      type="file"
                      accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,.webp"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        try {
                          setIsUploadingArsipDoc(true);
                          const res = await readFileAsDataUrl(file);
                          setArsipLampiranNama(res.name);
                          setArsipLampiranUrl(res.url);
                          setArsipLampiranUkuran(res.size);
                          setArsipLampiranTipe(res.type);
                        } catch (err: any) {
                          alert(err.message || 'Gagal membaca file');
                        } finally {
                          setIsUploadingArsipDoc(false);
                          e.target.value = '';
                        }
                      }}
                    />
                  </label>
                )}
              </div>

              <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowArsipModal(false)}
                  className="px-4 py-2 font-medium text-slate-600 hover:text-slate-800 rounded-xl"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isUploadingArsipDoc}
                  className="px-5 py-2 font-semibold bg-indigo-800 hover:bg-indigo-700 disabled:opacity-60 text-white rounded-xl shadow-sm"
                >
                  {isUploadingArsipDoc
                    ? 'Memproses Berkas...'
                    : editingArsipId
                    ? 'Simpan Perubahan'
                    : 'Simpan Arsip'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL KONFIRMASI HAPUS (KUSTOM TANPA WINDOW.CONFIRM) */}
      {deleteConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="p-6">
              <div className="w-12 h-12 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center mb-4">
                <Trash2 className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-bold text-slate-900 mb-2">
                Konfirmasi Hapus {deleteConfirm.type === 'surat' ? 'Surat Keluar' : 'Arsip'}
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Apakah Anda yakin ingin menghapus data{' '}
                <span className="font-semibold text-slate-800">"{deleteConfirm.noSurat}"</span>? Tindakan ini
                akan menghapus data secara permanen dari database Firebase.
              </p>
            </div>
            <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setDeleteConfirm(null)}
                className="px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-200/70 rounded-xl transition-colors"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={async () => {
                  const target = deleteConfirm;
                  setDeleteConfirm(null);
                  if (target.type === 'surat') {
                    await onDeleteSuratKeluar(target.id);
                  } else {
                    await onDeleteArsip(target.id);
                  }
                }}
                className="px-4 py-2 text-sm font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-xl shadow-xs transition-colors"
              >
                Ya, Hapus Data
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL OPSI UNDUH SURAT KELUAR (TEMPEL TTD & CAP) */}
      {downloadWordTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5 min-w-0">
                <FileText className="w-5 h-5 text-amber-400 shrink-0" />
                <div className="min-w-0">
                  <h3 className="text-sm font-bold truncate">Unduh Dokumen Surat Keluar</h3>
                  <p className="text-[11px] text-slate-300 font-mono truncate">
                    No: {downloadWordTarget.noSurat}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDownloadWordTarget(null)}
                className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700">
                <div className="font-bold text-slate-900 truncate">{stripRichTags(downloadWordTarget.perihal)}</div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Tujuan: {stripRichTags(downloadWordTarget.tujuan) || '-'}
                </div>
              </div>

              {/* Pilihan Tempel TTD & Cap */}
              <div className="space-y-2.5">
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                  Opsi Kolom TTD Kepala Sekolah
                </label>

                <button
                  type="button"
                  disabled={!sekolah?.ttdKepalaSekolahUrl}
                  onClick={() => sekolah?.ttdKepalaSekolahUrl && setWordTempelTtd((prev) => !prev)}
                  className={`w-full px-4 py-3 rounded-xl border text-xs sm:text-sm font-semibold flex items-center justify-between transition-all ${
                    !sekolah?.ttdKepalaSekolahUrl
                      ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
                      : wordTempelTtd
                      ? 'bg-blue-50 text-blue-950 border-blue-600 ring-1 ring-blue-600 cursor-pointer'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50 cursor-pointer'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <PenTool className="w-4 h-4 text-blue-800" />
                    <span>Tempel TTD Kepala Sekolah</span>
                  </div>
                  {!sekolah?.ttdKepalaSekolahUrl ? (
                    <span className="text-[11px] font-normal text-slate-400">Belum diupload</span>
                  ) : (
                    <span
                      className={`w-5 h-5 rounded flex items-center justify-center border ${
                        wordTempelTtd
                          ? 'bg-blue-900 text-white border-blue-900'
                          : 'bg-white border-slate-300'
                      }`}
                    >
                      {wordTempelTtd && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  disabled={!sekolah?.capSekolahUrl}
                  onClick={() => sekolah?.capSekolahUrl && setWordTempelCap((prev) => !prev)}
                  className={`w-full px-4 py-3 rounded-xl border text-xs sm:text-sm font-semibold flex items-center justify-between transition-all ${
                    !sekolah?.capSekolahUrl
                      ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
                      : wordTempelCap
                      ? 'bg-indigo-50 text-indigo-950 border-indigo-600 ring-1 ring-indigo-600 cursor-pointer'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50 cursor-pointer'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Stamp className="w-4 h-4 text-indigo-700" />
                    <span>Tempel Cap Sekolah</span>
                  </div>
                  {!sekolah?.capSekolahUrl ? (
                    <span className="text-[11px] font-normal text-slate-400">Belum diupload</span>
                  ) : (
                    <span
                      className={`w-5 h-5 rounded flex items-center justify-center border ${
                        wordTempelCap
                          ? 'bg-indigo-700 text-white border-indigo-700'
                          : 'bg-white border-slate-300'
                      }`}
                    >
                      {wordTempelCap && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                    </span>
                  )}
                </button>
              </div>

              {/* Pilihan Ukuran Kertas */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                  Ukuran Kertas
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setWordPaperSize('A4')}
                    className={`py-2 px-3 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                      wordPaperSize === 'A4'
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    A4 (210 × 297 mm)
                  </button>
                  <button
                    type="button"
                    onClick={() => setWordPaperSize('F4')}
                    className={`py-2 px-3 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                      wordPaperSize === 'F4'
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    F4 / Folio (215 × 330 mm)
                  </button>
                </div>
              </div>
            </div>

            <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2.5">
              <button
                type="button"
                onClick={() => {
                  const sk = downloadWordTarget;
                  setDownloadWordTarget(null);
                  onPreviewSurat(sk);
                }}
                className="px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200/70 rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <Eye className="w-4 h-4" />
                <span>Pratinjau / PDF</span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setDownloadWordTarget(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-200/70 rounded-xl transition-colors cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const sk = downloadWordTarget;
                    const html = buildSuratHtml(sk, sekolah, guruList, siswaList, {
                      tempelTtd: wordTempelTtd && Boolean(sekolah?.ttdKepalaSekolahUrl),
                      tempelCap: wordTempelCap && Boolean(sekolah?.capSekolahUrl),
                    });
                    exportToWord(
                      `Surat_${sk.jenisSurat}_${sk.noSurat.replace(/\//g, '_')}`,
                      html,
                      wordPaperSize
                    );
                    setDownloadWordTarget(null);
                  }}
                  className="px-4 py-2 text-xs font-bold text-white bg-blue-700 hover:bg-blue-600 rounded-xl shadow-xs flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <FileText className="w-4 h-4" />
                  <span>Download Word (.doc)</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* MODAL KELOLA NAMA LOKASI FISIK ARSIP SURAT KELUAR */}
      {showManageLokasiModal && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="px-6 py-4 bg-indigo-950 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Archive className="w-5 h-5 text-amber-300 shrink-0" />
                <div>
                  <h3 className="text-sm sm:text-base font-bold">
                    Kelola Nama Lokasi Fisik Surat
                  </h3>
                  <p className="text-[11px] text-indigo-200">
                    Tambah, ubah nama, atau hapus daftar lokasi penyimpanan arsip fisik
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowManageLokasiModal(false);
                  setEditingLokasiOld(null);
                  setLokasiManageError('');
                }}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-sm max-h-[75vh] overflow-y-auto">
              {/* Tambah Lokasi Baru */}
              <div className="p-3.5 bg-indigo-50/60 border border-indigo-200 rounded-xl space-y-2">
                <label className="block text-xs font-bold text-indigo-950 uppercase tracking-wide">
                  Tambah Nama Lokasi Fisik Baru
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={newLokasiNama}
                    onChange={(e) => {
                      setLokasiManageError('');
                      setNewLokasiNama(e.target.value);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddLokasiArsip();
                      }
                    }}
                    placeholder="Contoh: Lemari C / Rak 2 (SK Kepala Sekolah)"
                    className="flex-1 bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs sm:text-sm focus:ring-2 focus:ring-indigo-600 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleAddLokasiArsip}
                    className="px-3.5 py-2 bg-indigo-700 hover:bg-indigo-600 text-white font-semibold text-xs sm:text-sm rounded-xl flex items-center gap-1 shadow-2xs transition-colors cursor-pointer shrink-0"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Tambah</span>
                  </button>
                </div>
              </div>

              {lokasiManageError && (
                <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{lokasiManageError}</span>
                </div>
              )}

              {/* Daftar Lokasi Fisik */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700 uppercase tracking-wide">
                    Daftar Lokasi Tersimpan ({lokasiArsipOptions.length})
                  </span>
                  <span className="text-[11px] text-slate-400">
                    Perubahan otomatis sinkron ke Arsip
                  </span>
                </div>

                {lokasiArsipOptions.length === 0 ? (
                  <div className="p-5 text-center border border-dashed border-slate-300 rounded-xl text-xs text-slate-400">
                    Belum ada nama lokasi fisik yang tersimpan. Silakan tambahkan di atas.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                    {lokasiArsipOptions.map((lokasi) => {
                      const usageCount = arsipList.filter(
                        (a) => (a.lokasiFisik || '').trim() === lokasi
                      ).length;
                      const isEditingThis = editingLokasiOld === lokasi;

                      return (
                        <div
                          key={lokasi}
                          className="p-3 bg-white hover:bg-slate-50/70 transition-colors flex items-center justify-between gap-2"
                        >
                          {isEditingThis ? (
                            <div className="flex-1 flex items-center gap-2">
                              <input
                                type="text"
                                autoFocus
                                value={editingLokasiVal}
                                onChange={(e) => {
                                  setLokasiManageError('');
                                  setEditingLokasiVal(e.target.value);
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    handleRenameLokasiArsip(lokasi, editingLokasiVal);
                                  } else if (e.key === 'Escape') {
                                    setEditingLokasiOld(null);
                                    setEditingLokasiVal('');
                                  }
                                }}
                                className="flex-1 border border-indigo-400 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-900 focus:ring-2 focus:ring-indigo-600 focus:outline-none"
                              />
                              <button
                                type="button"
                                onClick={() => handleRenameLokasiArsip(lokasi, editingLokasiVal)}
                                className="px-2.5 py-1.5 bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                              >
                                Simpan
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingLokasiOld(null);
                                  setEditingLokasiVal('');
                                  setLokasiManageError('');
                                }}
                                className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                              >
                                Batal
                              </button>
                            </div>
                          ) : (
                            <>
                              <div className="min-w-0 flex-1">
                                <p className="text-xs sm:text-sm font-semibold text-slate-900 truncate">
                                  {lokasi}
                                </p>
                                <p className="text-[11px] text-slate-500">
                                  Digunakan oleh {usageCount} arsip surat
                                </p>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setLokasiManageError('');
                                    setEditingLokasiOld(lokasi);
                                    setEditingLokasiVal(lokasi);
                                  }}
                                  className="p-1.5 text-indigo-700 hover:bg-indigo-50 rounded-lg transition-colors cursor-pointer"
                                  title="Ubah Nama Lokasi"
                                >
                                  <Edit className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteLokasiArsip(lokasi)}
                                  className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                                  title="Hapus Lokasi Ini"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end">
              <button
                type="button"
                onClick={() => {
                  setShowManageLokasiModal(false);
                  setEditingLokasiOld(null);
                  setLokasiManageError('');
                }}
                className="px-4 py-2 text-xs sm:text-sm font-semibold bg-slate-800 hover:bg-slate-700 text-white rounded-xl transition-colors cursor-pointer"
              >
                Selesai
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Modal Pratinjau Dokumen & Link Lampiran */}
      <DocumentLinkPreviewModal
        target={previewAttachmentTarget}
        onClose={() => setPreviewAttachmentTarget(null)}
      />
    </div>
  );
};
