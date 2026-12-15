import React, { useState } from 'react';
import {
  Plus,
  Search,
  Printer,
  Trash2,
  Eye,
  X,
  FileText,
  Calendar,
  AlertCircle,
  Clock,
  CheckCircle2,
  Filter,
  CheckSquare,
  UserCheck,
  Edit,
  Upload,
  Paperclip,
  Link2,
  ExternalLink,
  Inbox,
  ScrollText,
} from 'lucide-react';
import { SuratMasuk, PengaturanSekolah, SifatSurat, StatusSuratMasuk } from '../types';
import { formatTanggalIndonesia, buildLembarDisposisiHtml, printHtmlElement } from '../utils/exportUtils';
import { compareSuratMasukDesc } from '../utils/numberGenerator';
import { readFileAsDataUrl } from '../utils/fileUtils';
import { KalenderKecilInput } from './KalenderKecilPicker';
import {
  DocumentLinkPreviewModal,
  PreviewDocumentTarget,
  normalizeSafeHttpUrl,
  isExternalHttpUrl,
} from './DocumentLinkPreviewModal';

interface SuratMasukViewProps {
  suratMasukList: SuratMasuk[];
  sekolah: PengaturanSekolah;
  onAddSuratMasuk: (surat: Omit<SuratMasuk, 'id' | 'createdAt'>) => void;
  onUpdateSuratMasuk: (surat: SuratMasuk) => void;
  onDeleteSuratMasuk: (id: string) => void;
  editingItem?: SuratMasuk | null;
  onClearEditing?: () => void;
}

export const SuratMasukView: React.FC<SuratMasukViewProps> = ({
  suratMasukList,
  sekolah,
  onAddSuratMasuk,
  onUpdateSuratMasuk,
  onDeleteSuratMasuk,
  editingItem,
  onClearEditing,
}) => {
  const [activePane, setActivePane] = useState<'surat_masuk' | 'surat_edaran'>('surat_masuk');
  const [showFormModal, setShowFormModal] = useState(false);
  const [selectedForDisposisi, setSelectedForDisposisi] = useState<SuratMasuk | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterSifat, setFilterSifat] = useState<string>('Semua');
  const [filterStatus, setFilterStatus] = useState<string>('Semua');
  const [deleteConfirm, setDeleteConfirm] = useState<{
    id: string;
    noSurat: string;
    kategori: 'surat_masuk' | 'surat_edaran';
  } | null>(null);

  // State untuk Modal Selesai Ditindaklanjuti
  const [tindakLanjutModalItem, setTindakLanjutModalItem] = useState<SuratMasuk | null>(null);
  const [petugasTL, setPetugasTL] = useState('');
  const [tglSelesaiTL, setTglSelesaiTL] = useState(new Date().toISOString().slice(0, 10));
  const [catatanTL, setCatatanTL] = useState('');

  // Form State
  const [formId, setFormId] = useState<string | null>(null);
  const [formKategori, setFormKategori] = useState<'surat_masuk' | 'surat_edaran'>('surat_masuk');
  const [noAgenda, setNoAgenda] = useState('');
  const [noSurat, setNoSurat] = useState('');
  const [tglSurat, setTglSurat] = useState('');
  const [tglTerima, setTglTerima] = useState('');
  const [pengirim, setPengirim] = useState('');
  const [perihal, setPerihal] = useState('');
  const [sifat, setSifat] = useState<SifatSurat>('Biasa');
  const [status, setStatus] = useState<StatusSuratMasuk>('Tidak Perlu Tindak Lanjut');
  const [tglTindakLanjut, setTglTindakLanjut] = useState('');
  const [disposisi, setDisposisi] = useState('');
  const [diteruskanKepada, setDiteruskanKepada] = useState('');
  const [catatan, setCatatan] = useState('');
  const [lampiranNama, setLampiranNama] = useState('');
  const [lampiranUrl, setLampiranUrl] = useState('');
  const [lampiranUkuran, setLampiranUkuran] = useState('');
  const [lampiranTipe, setLampiranTipe] = useState('');
  const [lampiranLink, setLampiranLink] = useState('');
  const [formLinkError, setFormLinkError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [isUploadingDoc, setIsUploadingDoc] = useState(false);

  // Modal Pratinjau Dokumen & Link (terintegrasi tanpa popup/iframe error)
  const [previewTarget, setPreviewTarget] = useState<PreviewDocumentTarget | null>(null);

  // Quick Link modal dari tabel surat masuk
  const [quickLinkTarget, setQuickLinkTarget] = useState<SuratMasuk | null>(null);
  const [quickLinkUrl, setQuickLinkUrl] = useState('');
  const [quickLinkError, setQuickLinkError] = useState<string | null>(null);

  const suratMasukBiasaList = React.useMemo(
    () => suratMasukList.filter((sm) => !sm.kategori || sm.kategori === 'surat_masuk'),
    [suratMasukList]
  );

  const suratEdaranList = React.useMemo(
    () => suratMasukList.filter((sm) => sm.kategori === 'surat_edaran'),
    [suratMasukList]
  );

  const paneSuratList = activePane === 'surat_edaran' ? suratEdaranList : suratMasukBiasaList;

  const handleSifatChange = (nextSifat: SifatSurat) => {
    setSifat(nextSifat);
    if (nextSifat === 'Biasa' || nextSifat === 'Rahasia') {
      setStatus('Tidak Perlu Tindak Lanjut');
    } else if (nextSifat === 'Penting' && status === 'Tidak Perlu Tindak Lanjut') {
      setStatus('Menunggu Tindak Lanjut');
    }
  };

  // Handle opening edit
  const openEdit = (sm: SuratMasuk) => {
    const normalizedSifat: SifatSurat =
      (sm.sifat as string) === 'Sangat Penting' ? 'Penting' : sm.sifat;
    const existingIsLink = isExternalHttpUrl(sm.lampiranUrl);
    const kat: 'surat_masuk' | 'surat_edaran' =
      sm.kategori === 'surat_edaran' ? 'surat_edaran' : 'surat_masuk';
    setFormId(sm.id);
    setFormKategori(kat);
    setNoAgenda(kat === 'surat_edaran' ? '' : sm.noAgenda || '');
    setNoSurat(sm.noSurat);
    setTglSurat(sm.tglSurat);
    setTglTerima(sm.tglTerima);
    setPengirim(sm.pengirim);
    setPerihal(sm.perihal);
    setSifat(normalizedSifat);
    setStatus(sm.status);
    setTglTindakLanjut(sm.tglTindakLanjut || '');
    setDisposisi(sm.disposisi || '');
    setDiteruskanKepada(sm.diteruskanKepada || '');
    setCatatan(sm.catatan || '');
    setLampiranNama(existingIsLink ? '' : sm.lampiranNama || '');
    setLampiranUrl(existingIsLink ? '' : sm.lampiranUrl || '');
    setLampiranUkuran(existingIsLink ? '' : sm.lampiranUkuran || '');
    setLampiranTipe(existingIsLink ? '' : sm.lampiranTipe || '');
    setLampiranLink(
      existingIsLink ? normalizeSafeHttpUrl(sm.lampiranUrl) || sm.lampiranUrl || '' : ''
    );
    setFormLinkError(null);
    setFormError(null);
    setShowFormModal(true);
  };

  // Buka modal selesai ditindaklanjuti
  const openSelesaiTindakLanjut = (sm: SuratMasuk) => {
    setTindakLanjutModalItem(sm);
    setPetugasTL(sm.petugasTindakLanjut || sm.diteruskanKepada || '');
    setTglSelesaiTL(sm.tglSelesaiTindakLanjut || new Date().toISOString().slice(0, 10));
    setCatatanTL(sm.catatanTindakLanjut || '');
  };

  const handleSaveTindakLanjut = (e: React.FormEvent) => {
    e.preventDefault();
    if (!tindakLanjutModalItem) return;
    if (!petugasTL.trim()) {
      alert('Mohon isi nama orang / petugas yang menindaklanjuti!');
      return;
    }
    if (!tglSelesaiTL) {
      alert('Mohon tentukan tanggal tindak lanjut!');
      return;
    }

    onUpdateSuratMasuk({
      ...tindakLanjutModalItem,
      status: 'Selesai',
      petugasTindakLanjut: petugasTL.trim(),
      tglSelesaiTindakLanjut: tglSelesaiTL,
      catatanTindakLanjut: catatanTL.trim(),
    });

    setTindakLanjutModalItem(null);
  };

  // Check if opened from outside with editingItem
  React.useEffect(() => {
    if (editingItem) {
      const kat: 'surat_masuk' | 'surat_edaran' =
        editingItem.kategori === 'surat_edaran' ? 'surat_edaran' : 'surat_masuk';
      setActivePane(kat);
      openEdit(editingItem);
      if (onClearEditing) onClearEditing();
    }
  }, [editingItem]);

  const openNew = () => {
    setFormId(null);
    setFormKategori(activePane);
    if (activePane === 'surat_edaran') {
      setNoAgenda('');
    } else {
      const year = new Date().getFullYear();
      const maxSeq = paneSuratList.reduce((max, item) => {
        const m = String(item.noAgenda || '').match(/(\d+)\s*$/);
        const n = m ? parseInt(m[1], 10) : 0;
        return Number.isFinite(n) && n > max ? n : max;
      }, 0);
      const nextAgendaNum = Math.max(paneSuratList.length + 1, maxSeq + 1);
      setNoAgenda(`AG-${year}/${String(nextAgendaNum).padStart(3, '0')}`);
    }
    setNoSurat('');
    setTglSurat(new Date().toISOString().slice(0, 10));
    setTglTerima(new Date().toISOString().slice(0, 10));
    setPengirim('');
    setPerihal('');
    setSifat('Biasa');
    setStatus('Tidak Perlu Tindak Lanjut');
    setTglTindakLanjut('');
    setDisposisi('');
    setDiteruskanKepada('');
    setCatatan('');
    setLampiranNama('');
    setLampiranUrl('');
    setLampiranUkuran('');
    setLampiranTipe('');
    setLampiranLink('');
    setFormLinkError(null);
    setFormError(null);
    setShowFormModal(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isUploadingDoc) return;
    setFormLinkError(null);
    setFormError(null);
    if (!noSurat.trim() || !pengirim.trim() || !perihal.trim()) {
      setFormError('Mohon lengkapi Nomor Surat, Lembaga/Pengirim, dan Ringkasan/Perihal.');
      return;
    }

    let finalLampiranNama = lampiranNama;
    let finalLampiranUrl = lampiranUrl;
    let finalLampiranUkuran = lampiranUkuran;
    let finalLampiranTipe = lampiranTipe;

    if (!finalLampiranUrl && lampiranLink.trim()) {
      const normalizedLink = normalizeSafeHttpUrl(lampiranLink);
      if (!normalizedLink) {
        setFormLinkError('Format link dokumen tidak valid. Gunakan link diawali https:// atau http://');
        return;
      }
      finalLampiranUrl = normalizedLink;
      finalLampiranNama = 'Link Dokumen';
      finalLampiranUkuran = 'Tautan';
      finalLampiranTipe = 'link';
    }

    const isEdaranSave = formKategori === 'surat_edaran';
    const safeTglTerima = isEdaranSave
      ? tglSurat || new Date().toISOString().slice(0, 10)
      : tglTerima;

    if (formId) {
      const existing = suratMasukList.find((s) => s.id === formId);
      if (existing) {
        onUpdateSuratMasuk({
          ...existing,
          kategori: formKategori,
          noAgenda: isEdaranSave ? '' : noAgenda,
          noSurat: noSurat.trim(),
          tglSurat,
          tglTerima: isEdaranSave ? (tglSurat || existing.tglTerima || safeTglTerima) : tglTerima,
          pengirim: pengirim.trim(),
          perihal: perihal.trim(),
          sifat: isEdaranSave ? 'Biasa' : sifat,
          status: isEdaranSave ? 'Tidak Perlu Tindak Lanjut' : status,
          tglTindakLanjut: isEdaranSave ? '' : tglTindakLanjut,
          disposisi: isEdaranSave ? '' : disposisi,
          diteruskanKepada: isEdaranSave ? '' : diteruskanKepada,
          catatan: isEdaranSave ? '' : catatan,
          lampiranNama: finalLampiranNama || '',
          lampiranUrl: finalLampiranUrl || '',
          lampiranUkuran: finalLampiranUkuran || '',
          lampiranTipe: finalLampiranTipe || '',
        });
      }
    } else {
      onAddSuratMasuk({
        kategori: formKategori,
        noAgenda: isEdaranSave ? '' : noAgenda,
        noSurat: noSurat.trim(),
        tglSurat,
        tglTerima: safeTglTerima,
        pengirim: pengirim.trim(),
        perihal: perihal.trim(),
        sifat: isEdaranSave ? 'Biasa' : sifat,
        status: isEdaranSave ? 'Tidak Perlu Tindak Lanjut' : status,
        tglTindakLanjut: isEdaranSave ? '' : tglTindakLanjut,
        disposisi: isEdaranSave ? '' : disposisi,
        diteruskanKepada: isEdaranSave ? '' : diteruskanKepada,
        catatan: isEdaranSave ? '' : catatan,
        lampiranNama: finalLampiranNama || '',
        lampiranUrl: finalLampiranUrl || '',
        lampiranUkuran: finalLampiranUkuran || '',
        lampiranTipe: finalLampiranTipe || '',
      });
    }

    setShowFormModal(false);
  };

  const handleSaveQuickLink = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickLinkTarget) return;
    setQuickLinkError(null);

    const normalized = normalizeSafeHttpUrl(quickLinkUrl);
    if (!normalized) {
      setQuickLinkError('Masukkan link dokumen yang valid (contoh: https://drive.google.com/...)');
      return;
    }

    onUpdateSuratMasuk({
      ...quickLinkTarget,
      lampiranNama: 'Link Dokumen',
      lampiranUrl: normalized,
      lampiranUkuran: 'Tautan',
      lampiranTipe: 'link',
    });
    setQuickLinkTarget(null);
    setQuickLinkUrl('');
  };

  const handlePrintDisposisi = (sm: SuratMasuk) => {
    const html = buildLembarDisposisiHtml(sm, sekolah);
    const printWindow = window.open('', '_blank', 'width=850,height=650');
    if (printWindow) {
      printWindow.document.write(`<!DOCTYPE html>
<html>
<head>
  <title>Lembar Disposisi - ${sm.noAgenda}</title>
</head>
<body style="margin: 20px;">
  ${html}
  <script>
    window.onload = function() {
      setTimeout(function() {
        window.print();
        window.close();
      }, 300);
    };
  </script>
</body>
</html>`);
      printWindow.document.close();
    }
  };

  const isEdaranPane = activePane === 'surat_edaran';
  const isEdaranForm = formKategori === 'surat_edaran';

  const filteredSurat = paneSuratList
    .filter((sm) => {
      const term = searchTerm.toLowerCase();
      const matchesSearch =
        (sm.noSurat || '').toLowerCase().includes(term) ||
        (!isEdaranPane && (sm.noAgenda || '').toLowerCase().includes(term)) ||
        (sm.pengirim || '').toLowerCase().includes(term) ||
        (sm.perihal || '').toLowerCase().includes(term);

      if (isEdaranPane) {
        return matchesSearch;
      }

      const normalizedSmSifat = (sm.sifat as string) === 'Sangat Penting' ? 'Penting' : sm.sifat;
      const matchesSifat = filterSifat === 'Semua' || normalizedSmSifat === filterSifat;
      const matchesStatus = filterStatus === 'Semua' || sm.status === filterStatus;

      return matchesSearch && matchesSifat && matchesStatus;
    })
    .sort(compareSuratMasukDesc);

  return (
    <div className="space-y-6">
      {/* Header & 2 Bilah Jendela: Catat Surat Masuk & Catat Surat Edaran / Peraturan */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            {isEdaranPane ? (
              <ScrollText className="w-5 h-5 text-indigo-700" />
            ) : (
              <Inbox className="w-5 h-5 text-blue-900" />
            )}
            <span>
              {isEdaranPane ? 'Manajemen Surat Edaran / Peraturan' : 'Manajemen Surat Masuk'}
            </span>
          </h1>
        </div>

        {/* Switcher 2 Bilah Jendela */}
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-xl w-full md:w-auto">
          <button
            type="button"
            onClick={() => setActivePane('surat_masuk')}
            className={`flex-1 md:flex-initial px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
              activePane === 'surat_masuk'
                ? 'bg-white text-blue-950 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Inbox className="w-4 h-4 shrink-0" />
            <span>a. Catat Surat Masuk</span>
            <span
              className={`ml-1 px-1.5 py-0.5 text-[10px] font-bold rounded-full ${
                activePane === 'surat_masuk'
                  ? 'bg-blue-100 text-blue-900'
                  : 'bg-slate-200 text-slate-600'
              }`}
            >
              {suratMasukBiasaList.length}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setActivePane('surat_edaran')}
            className={`flex-1 md:flex-initial px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
              activePane === 'surat_edaran'
                ? 'bg-white text-indigo-950 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ScrollText className="w-4 h-4 shrink-0" />
            <span>b. Catat Surat Edaran / Peraturan</span>
            <span
              className={`ml-1 px-1.5 py-0.5 text-[10px] font-bold rounded-full ${
                activePane === 'surat_edaran'
                  ? 'bg-indigo-100 text-indigo-900'
                  : 'bg-slate-200 text-slate-600'
              }`}
            >
              {suratEdaranList.length}
            </span>
          </button>
        </div>
      </div>

      {/* Tombol Utama: CATAT SURAT MASUK / CATAT SURAT EDARAN / PERATURAN di Bagian Tengah Atas */}
      <div className="flex items-center justify-center pt-1 pb-1 px-2">
        <button
          onClick={openNew}
          className={`w-full max-w-xl sm:max-w-2xl py-4 sm:py-4.5 px-8 sm:px-12 text-white font-extrabold text-base sm:text-lg rounded-2xl shadow-lg hover:shadow-xl transition-all flex items-center justify-center gap-3 cursor-pointer tracking-wide active:scale-[0.99] ${
            isEdaranPane
              ? 'bg-indigo-800 hover:bg-indigo-700'
              : 'bg-blue-900 hover:bg-blue-800'
          }`}
        >
          <Plus className="w-6 h-6 stroke-[2.5]" />
          <span>{isEdaranPane ? 'CATAT SURAT EDARAN / PERATURAN' : 'CATAT SURAT MASUK'}</span>
        </button>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white p-3.5 rounded-xl border border-slate-200/80 shadow-xs flex flex-col md:flex-row gap-3 items-center justify-between">
        <div className={`relative w-full ${isEdaranPane ? 'md:max-w-md' : 'md:w-80'}`}>
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder={
              isEdaranPane
                ? 'Cari nomor surat edaran/peraturan, lembaga pembuat, ringkasan...'
                : 'Cari no surat, pengirim, perihal...'
            }
            className="w-full text-xs pl-9 pr-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-600 focus:outline-none"
          />
        </div>

        {!isEdaranPane && (
          <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
            <div className="flex items-center gap-1.5 text-xs text-slate-600">
              <Filter className="w-3.5 h-3.5" />
              <span className="font-semibold text-[11px]">Sifat:</span>
              <select
                value={filterSifat}
                onChange={(e) => setFilterSifat(e.target.value)}
                className="text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 focus:ring-2 focus:ring-blue-600 focus:outline-none bg-white"
              >
                <option value="Semua">Semua Sifat</option>
                <option value="Penting">Penting</option>
                <option value="Biasa">Biasa</option>
                <option value="Rahasia">Rahasia</option>
              </select>
            </div>

            <div className="flex items-center gap-1.5 text-xs text-slate-600">
              <span className="font-semibold text-[11px]">Status:</span>
              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 focus:ring-2 focus:ring-blue-600 focus:outline-none bg-white"
              >
                <option value="Semua">Semua Status</option>
                <option value="Menunggu Tindak Lanjut">Menunggu</option>
                <option value="Sedang Diproses">Diproses</option>
                <option value="Selesai">Selesai</option>
                <option value="Tidak Perlu Tindak Lanjut">Tidak Perlu Tindak Lanjut</option>
              </select>
            </div>
          </div>
        )}
      </div>

      {/* Table List */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-[11px] sm:text-xs">
            <thead>
              {isEdaranPane ? (
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold text-[10.5px] uppercase tracking-wider">
                  <th className="py-2.5 px-3 w-10 text-center">No</th>
                  <th className="py-2.5 px-3">Nomor Surat, Lembaga Pembuat & Ringkasan Isi</th>
                  <th className="py-2.5 px-3">Tanggal</th>
                  <th className="py-2.5 px-3">Dokumen / Link</th>
                  <th className="py-2.5 px-3 text-center w-24">Aksi</th>
                </tr>
              ) : (
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold text-[10.5px] uppercase tracking-wider">
                  <th className="py-2.5 px-3 w-10 text-center">No</th>
                  <th className="py-2.5 px-3">Agenda & No Surat</th>
                  <th className="py-2.5 px-3">Pengirim & Perihal</th>
                  <th className="py-2.5 px-3">Tgl Terima & TL</th>
                  <th className="py-2.5 px-3">Sifat / Status</th>
                  <th className="py-2.5 px-3 text-center w-44">Aksi</th>
                </tr>
              )}
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredSurat.map((sm, idx) =>
                isEdaranPane ? (
                  <tr key={sm.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-3 text-center font-medium text-slate-400 align-top">
                      {idx + 1}
                    </td>
                    <td className="py-3 px-3 max-w-xl align-top">
                      <div className="mb-1.5">
                        <span className="inline-block px-2.5 py-1 rounded-lg bg-indigo-50 border border-indigo-200/80 text-indigo-950 font-bold text-xs sm:text-[13px] leading-snug break-words">
                          {sm.noSurat}
                        </span>
                      </div>
                      <p className="font-semibold text-slate-900 leading-snug text-xs">
                        {sm.pengirim}
                      </p>
                      <p className="text-[11.5px] text-slate-600 mt-0.5 leading-relaxed line-clamp-3">
                        {sm.perihal}
                      </p>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap text-[11.5px] text-slate-700 align-top">
                      {formatTanggalIndonesia(sm.tglSurat)}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap align-top">
                      {(() => {
                        const safeHttpLink = isExternalHttpUrl(sm.lampiranUrl)
                          ? normalizeSafeHttpUrl(sm.lampiranUrl)
                          : null;
                        if (safeHttpLink) {
                          return (
                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  setPreviewTarget({
                                    title: sm.noSurat || 'Link Surat Edaran / Peraturan',
                                    subtitle: `${sm.pengirim}${
                                      sm.tglSurat ? ` • ${formatTanggalIndonesia(sm.tglSurat)}` : ''
                                    }`,
                                    fileName: sm.lampiranNama || 'Link Dokumen',
                                    fileUrl: safeHttpLink,
                                    fileType: 'link',
                                  })
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-900 text-[11px] font-semibold rounded-lg border border-indigo-200 transition-colors shadow-2xs cursor-pointer"
                                title={safeHttpLink}
                              >
                                <Eye className="w-3.5 h-3.5 text-indigo-700 shrink-0" />
                                <span>Pratinjau Link</span>
                              </button>
                              <a
                                href={safeHttpLink}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 px-2 py-1 bg-white hover:bg-slate-100 text-slate-700 text-[11px] font-semibold rounded-lg border border-slate-200 transition-colors shadow-2xs"
                                title={`Buka di tab baru: ${safeHttpLink}`}
                              >
                                <ExternalLink className="w-3 h-3 text-indigo-700 shrink-0" />
                                <span>Buka</span>
                              </a>
                            </div>
                          );
                        }
                        if (sm.lampiranNama || sm.lampiranUrl) {
                          return (
                            <button
                              type="button"
                              onClick={() =>
                                setPreviewTarget({
                                  title: sm.noSurat || sm.lampiranNama || 'Dokumen Surat Edaran',
                                  subtitle: `${sm.pengirim}${
                                    sm.tglSurat ? ` • ${formatTanggalIndonesia(sm.tglSurat)}` : ''
                                  }`,
                                  fileName: sm.lampiranNama || 'Dokumen_Surat_Edaran',
                                  fileUrl: sm.lampiranUrl,
                                  fileType: sm.lampiranTipe,
                                  fileSize: sm.lampiranUkuran,
                                })
                              }
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-900 text-[11px] font-semibold rounded-lg border border-blue-200 transition-colors shadow-2xs cursor-pointer"
                              title="Klik untuk melihat pratinjau dokumen secara utuh"
                            >
                              <Eye className="w-3.5 h-3.5 text-blue-700 shrink-0" />
                              <span className="truncate max-w-[140px] sm:max-w-[180px]">
                                {sm.lampiranNama || 'Lihat Dokumen'}
                              </span>
                              {sm.lampiranUkuran && (
                                <span className="text-[9.5px] text-blue-600 font-normal">
                                  ({sm.lampiranUkuran})
                                </span>
                              )}
                            </button>
                          );
                        }
                        return (
                          <div className="flex flex-wrap items-center gap-2">
                            <label className="inline-flex items-center gap-1 text-[10.5px] text-slate-500 hover:text-indigo-900 cursor-pointer font-medium transition-colors hover:underline">
                              <Upload className="w-3 h-3 text-slate-400" />
                              <span>+ Upload</span>
                              <input
                                type="file"
                                accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png,.webp"
                                className="hidden"
                                onChange={async (e) => {
                                  const file = e.target.files?.[0];
                                  if (!file) return;
                                  try {
                                    const res = await readFileAsDataUrl(file);
                                    onUpdateSuratMasuk({
                                      ...sm,
                                      lampiranNama: res.name,
                                      lampiranUrl: res.url,
                                      lampiranUkuran: res.size,
                                      lampiranTipe: res.type,
                                    });
                                  } catch (err: any) {
                                    setFormError(err.message || 'Gagal membaca file');
                                  } finally {
                                    e.target.value = '';
                                  }
                                }}
                              />
                            </label>
                            <button
                              type="button"
                              onClick={() => {
                                setQuickLinkTarget(sm);
                                setQuickLinkUrl('');
                                setQuickLinkError(null);
                              }}
                              className="inline-flex items-center gap-1 text-[10.5px] text-slate-500 hover:text-indigo-800 cursor-pointer font-medium transition-colors hover:underline"
                            >
                              <Link2 className="w-3 h-3" />
                              <span>+ Link</span>
                            </button>
                          </div>
                        );
                      })()}
                    </td>
                    <td className="py-3 px-3 text-center whitespace-nowrap align-top">
                      <div className="flex items-center justify-center gap-1">
                        <button
                          onClick={() => openEdit(sm)}
                          className="p-1 text-slate-600 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
                          title="Edit Surat Edaran / Peraturan"
                        >
                          <Edit className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() =>
                            setDeleteConfirm({
                              id: sm.id,
                              noSurat: sm.noSurat,
                              kategori: 'surat_edaran',
                            })
                          }
                          className="p-1 text-rose-600 hover:bg-rose-50 rounded-md transition-colors cursor-pointer"
                          title="Hapus Surat Edaran / Peraturan"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ) : (
                  <tr key={sm.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-2.5 px-3 text-center font-medium text-slate-400">
                      {idx + 1}
                    </td>
                    <td className="py-2.5 px-3">
                      <span className="font-mono text-[11px] font-bold text-blue-900 block">
                        {sm.noAgenda}
                      </span>
                      <span className="text-[11px] text-slate-600 font-medium">
                        {sm.noSurat}
                      </span>
                      <span className="text-[10px] text-slate-400 block mt-0.5">
                        Tgl Surat: {formatTanggalIndonesia(sm.tglSurat)}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 max-w-xs">
                      <p className="font-semibold text-slate-900 leading-snug text-[11.5px]">
                        {sm.pengirim}
                      </p>
                      <p className="text-[11px] text-slate-600 mt-0.5 line-clamp-2">
                        {sm.perihal}
                      </p>
                      {sm.disposisi && (
                        <p className="text-[10px] text-amber-900 bg-amber-50 rounded px-1.5 py-0.5 mt-1 border border-amber-200/60 line-clamp-1 italic">
                          Disposisi: "{sm.disposisi}"
                        </p>
                      )}

                      {/* Berkas Dokumen atau Link Surat Masuk (Opsional) */}
                      {sm.lampiranNama || sm.lampiranUrl ? (
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          {(() => {
                            const safeHttpLink = isExternalHttpUrl(sm.lampiranUrl)
                              ? normalizeSafeHttpUrl(sm.lampiranUrl)
                              : null;
                            if (safeHttpLink) {
                              return (
                                <>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPreviewTarget({
                                        title: sm.noSurat || 'Link Dokumen Surat Masuk',
                                        subtitle: `${sm.pengirim} • ${sm.noAgenda}`,
                                        fileName: sm.lampiranNama || 'Link Dokumen',
                                        fileUrl: safeHttpLink,
                                        fileType: 'link',
                                      })
                                    }
                                    className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-900 text-[10px] font-semibold rounded border border-indigo-200 transition-colors shadow-2xs cursor-pointer"
                                    title={safeHttpLink}
                                  >
                                    <Eye className="w-3 h-3 text-indigo-700 shrink-0" />
                                    <span>Pratinjau Link</span>
                                  </button>
                                  <a
                                    href={safeHttpLink}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-white hover:bg-slate-100 text-slate-700 text-[10px] font-semibold rounded border border-slate-200 transition-colors shadow-2xs"
                                    title={`Buka di tab baru: ${safeHttpLink}`}
                                  >
                                    <ExternalLink className="w-2.5 h-2.5 text-indigo-600 shrink-0" />
                                    <span>Buka</span>
                                  </a>
                                </>
                              );
                            }
                            return (
                              <button
                                type="button"
                                onClick={() =>
                                  setPreviewTarget({
                                    title: sm.noSurat || sm.lampiranNama || 'Dokumen Surat Masuk',
                                    subtitle: `${sm.pengirim} • ${sm.noAgenda}`,
                                    fileName: sm.lampiranNama || 'Dokumen_Surat_Masuk',
                                    fileUrl: sm.lampiranUrl,
                                    fileType: sm.lampiranTipe,
                                    fileSize: sm.lampiranUkuran,
                                  })
                                }
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-blue-50 hover:bg-blue-100 text-blue-900 text-[10px] font-semibold rounded border border-blue-200 transition-colors shadow-2xs cursor-pointer"
                                title="Klik untuk pratinjau dokumen secara utuh"
                              >
                                <Eye className="w-3 h-3 text-blue-700 shrink-0" />
                                <span className="truncate max-w-[120px] sm:max-w-[160px]">{sm.lampiranNama || 'Dokumen Terlampir'}</span>
                                {sm.lampiranUkuran && <span className="text-[9.5px] text-blue-600 font-normal">({sm.lampiranUkuran})</span>}
                              </button>
                            );
                          })()}
                        </div>
                      ) : (
                        <div className="mt-0.5 flex flex-wrap items-center gap-2.5">
                          <label className="inline-flex items-center gap-1 text-[10px] text-slate-400 hover:text-blue-900 cursor-pointer font-medium transition-colors hover:underline">
                            <Upload className="w-2.5 h-2.5 text-slate-400" />
                            <span>+ Upload Dokumen</span>
                            <input
                              type="file"
                              accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,.webp"
                              className="hidden"
                              onChange={async (e) => {
                                const file = e.target.files?.[0];
                                if (!file) return;
                                try {
                                  const res = await readFileAsDataUrl(file);
                                  onUpdateSuratMasuk({
                                    ...sm,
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
                          <button
                            type="button"
                            onClick={() => {
                              setQuickLinkTarget(sm);
                              setQuickLinkUrl('');
                              setQuickLinkError(null);
                            }}
                            className="inline-flex items-center gap-1 text-[10px] text-slate-400 hover:text-indigo-800 cursor-pointer font-medium transition-colors hover:underline"
                          >
                            <Link2 className="w-2.5 h-2.5" />
                            <span>+ Link</span>
                          </button>
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <div className="text-[11px] text-slate-700">
                        Terima: {formatTanggalIndonesia(sm.tglTerima)}
                      </div>
                      {sm.tglTindakLanjut && (
                        <div className="text-[10px] font-semibold text-amber-800 flex items-center gap-1 mt-0.5">
                          <Clock className="w-3 h-3" />
                          <span>Batas TL: {formatTanggalIndonesia(sm.tglTindakLanjut)}</span>
                        </div>
                      )}
                      {sm.petugasTindakLanjut && (
                        <div className="text-[10px] font-medium text-emerald-800 bg-emerald-50 px-1.5 py-0.5 rounded mt-0.5 border border-emerald-200/60 flex items-center gap-1">
                          <UserCheck className="w-3 h-3 shrink-0" />
                          <span>TL: {sm.petugasTindakLanjut} ({formatTanggalIndonesia(sm.tglSelesaiTindakLanjut || '')})</span>
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap space-y-1">
                      {(() => {
                        const displaySifat =
                          (sm.sifat as string) === 'Sangat Penting' ? 'Penting' : sm.sifat;
                        return (
                          <span
                            className={`inline-block text-[9.5px] font-bold px-1.5 py-0.5 rounded ${
                              displaySifat === 'Penting'
                                ? 'bg-amber-100 text-amber-800 border border-amber-200'
                                : displaySifat === 'Rahasia'
                                ? 'bg-purple-100 text-purple-800 border border-purple-200'
                                : 'bg-blue-100 text-blue-800 border border-blue-200'
                            }`}
                          >
                            {displaySifat}
                          </span>
                        );
                      })()}
                      <span
                        className={`block text-[9.5px] font-medium px-1.5 py-0.5 rounded w-max ${
                          sm.status === 'Selesai'
                            ? 'bg-emerald-100 text-emerald-800'
                            : sm.status === 'Sedang Diproses'
                            ? 'bg-amber-50 text-amber-800 border border-amber-200'
                            : sm.status === 'Tidak Perlu Tindak Lanjut'
                            ? 'bg-slate-100 text-slate-600 border border-slate-200'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {sm.status}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-center whitespace-nowrap">
                      <div className="flex items-center justify-center gap-1">
                        {/* Tombol Selesai Ditindaklanjuti untuk status Menunggu Tindak Lanjut */}
                        {sm.status === 'Menunggu Tindak Lanjut' && (
                          <button
                            onClick={() => openSelesaiTindakLanjut(sm)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 text-[10.5px] font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-md shadow-xs transition-colors"
                            title="Selesai Ditindaklanjuti (isi orang & tanggal tindak lanjut)"
                          >
                            <CheckSquare className="w-3 h-3" />
                            <span>Selesai TL</span>
                          </button>
                        )}

                        {/* Info selesai jika status sudah selesai */}
                        {sm.status === 'Selesai' && (
                          <button
                            onClick={() => openSelesaiTindakLanjut(sm)}
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-medium bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-md transition-colors"
                            title="Lihat / Perbarui Info Tindak Lanjut"
                          >
                            <UserCheck className="w-3 h-3 text-emerald-600" />
                            <span>TL</span>
                          </button>
                        )}

                        <button
                          onClick={() => handlePrintDisposisi(sm)}
                          className="p-1 text-blue-700 hover:bg-blue-50 rounded-md transition-colors"
                          title="Cetak Lembar Disposisi"
                        >
                          <Printer className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => openEdit(sm)}
                          className="p-1 text-slate-600 hover:bg-slate-100 rounded-md transition-colors"
                          title="Edit Surat Masuk"
                        >
                          <Edit className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() =>
                            setDeleteConfirm({
                              id: sm.id,
                              noSurat: sm.noSurat,
                              kategori: 'surat_masuk',
                            })
                          }
                          className="p-1 text-rose-600 hover:bg-rose-50 rounded-md transition-colors"
                          title="Hapus Surat Masuk"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              )}

              {filteredSurat.length === 0 && (
                <tr>
                  <td colSpan={isEdaranPane ? 5 : 6} className="py-8 text-center text-xs text-slate-400">
                    {isEdaranPane
                      ? 'Belum ada data surat edaran / peraturan yang sesuai filter.'
                      : 'Belum ada data surat masuk yang sesuai filter.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Form Pencatatan / Edit Surat Masuk / Edaran */}
      {showFormModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-4xl lg:max-w-5xl overflow-hidden flex flex-col max-h-[94vh]">
            <div className="bg-slate-900 px-6 sm:px-8 py-5 text-white flex items-center justify-between">
              <div className="flex items-center gap-3">
                <FileText className="w-5 h-5 text-blue-400" />
                <h2 className="text-base sm:text-lg font-bold">
                  {formId
                    ? isEdaranForm
                      ? 'Edit Surat Edaran / Peraturan'
                      : 'Edit Surat Masuk & Disposisi'
                    : isEdaranForm
                    ? 'Catat Surat Edaran / Peraturan Baru'
                    : 'Catat Surat Masuk Baru'}
                </h2>
              </div>
              <button
                onClick={() => setShowFormModal(false)}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 sm:p-7 overflow-y-auto flex-1 space-y-5 text-sm">
              {formError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs font-medium text-rose-700 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              {isEdaranForm ? (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block font-semibold text-slate-700 text-sm mb-1.5">
                        1. Nomor Surat Edaran / Peraturan *
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="Contoh: Permendikdasmen No. 5 Tahun 2026"
                        value={noSurat}
                        onChange={(e) => setNoSurat(e.target.value)}
                        className="w-full border border-slate-300 rounded-xl px-4 py-2.5 sm:py-3 text-sm bg-white focus:ring-2 focus:ring-indigo-600 focus:outline-none shadow-2xs"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 text-sm mb-1.5">
                        2. Tanggal Surat Edaran / Peraturan *
                      </label>
                      <KalenderKecilInput
                        required
                        value={tglSurat}
                        onChange={setTglSurat}
                        accentColor="indigo"
                        title="Pilih Tanggal Surat Edaran / Peraturan"
                        className="sm:py-3 shadow-2xs"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 text-sm mb-1.5">
                      3. Lembaga Pembuat Peraturan *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Contoh: Kementerian Pendidikan Dasar dan Menengah / Dinas Dikpora"
                      value={pengirim}
                      onChange={(e) => setPengirim(e.target.value)}
                      className="w-full border border-slate-300 rounded-xl px-4 py-2.5 sm:py-3 text-sm bg-white focus:ring-2 focus:ring-indigo-600 focus:outline-none shadow-2xs"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 text-sm mb-1.5">
                      4. Ringkasan Isi Surat Edaran / Peraturan *
                    </label>
                    <textarea
                      required
                      rows={3}
                      placeholder="Uraian ringkasan isi surat edaran / peraturan..."
                      value={perihal}
                      onChange={(e) => setPerihal(e.target.value)}
                      className="w-full border border-slate-300 rounded-xl px-4 py-2.5 sm:py-3 text-sm bg-white focus:ring-2 focus:ring-indigo-600 focus:outline-none shadow-2xs leading-relaxed"
                    />
                  </div>
                </>
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block font-semibold text-slate-700 text-sm mb-1.5">
                        Nomor Agenda Masuk *
                      </label>
                      <input
                        type="text"
                        required
                        value={noAgenda}
                        onChange={(e) => setNoAgenda(e.target.value)}
                        className="w-full border border-slate-300 rounded-xl px-4 py-2.5 sm:py-3 font-mono font-bold text-sm bg-white focus:ring-2 focus:ring-blue-600 focus:outline-none shadow-2xs"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 text-sm mb-1.5">
                        Nomor Surat Asal *
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="Contoh: 421.2/142/Dikpora/2026"
                        value={noSurat}
                        onChange={(e) => setNoSurat(e.target.value)}
                        className="w-full border border-slate-300 rounded-xl px-4 py-2.5 sm:py-3 text-sm bg-white focus:ring-2 focus:ring-blue-600 focus:outline-none shadow-2xs"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block font-semibold text-slate-700 text-sm mb-1.5">
                        Tanggal Surat Asal
                      </label>
                      <KalenderKecilInput
                        allowClear
                        value={tglSurat}
                        onChange={setTglSurat}
                        accentColor="blue"
                        title="Pilih Tanggal Surat Asal"
                        className="sm:py-3 shadow-2xs"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 text-sm mb-1.5">
                        Tanggal Diterima di Sekolah *
                      </label>
                      <KalenderKecilInput
                        required
                        value={tglTerima}
                        onChange={setTglTerima}
                        accentColor="blue"
                        title="Pilih Tanggal Diterima"
                        className="sm:py-3 shadow-2xs"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 text-sm mb-1.5">
                      Instansi Pengirim *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Contoh: Dinas Pendidikan Kepemudaan dan Olahraga Kab. Jembrana"
                      value={pengirim}
                      onChange={(e) => setPengirim(e.target.value)}
                      className="w-full border border-slate-300 rounded-xl px-4 py-2.5 sm:py-3 text-sm bg-white focus:ring-2 focus:ring-blue-600 focus:outline-none shadow-2xs"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 text-sm mb-1.5">
                      Perihal / Ringkasan Isi Surat *
                    </label>
                    <textarea
                      required
                      rows={3}
                      placeholder="Uraian pokok surat..."
                      value={perihal}
                      onChange={(e) => setPerihal(e.target.value)}
                      className="w-full border border-slate-300 rounded-xl px-4 py-2.5 sm:py-3 text-sm bg-white focus:ring-2 focus:ring-blue-600 focus:outline-none shadow-2xs leading-relaxed"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block font-semibold text-slate-700 text-sm mb-1.5">
                        Sifat Surat
                      </label>
                      <select
                        value={sifat}
                        onChange={(e) => handleSifatChange(e.target.value as SifatSurat)}
                        className="w-full border border-slate-300 rounded-xl px-4 py-2.5 sm:py-3 text-sm focus:ring-2 focus:ring-blue-600 focus:outline-none bg-white shadow-2xs"
                      >
                        <option value="Penting">Penting</option>
                        <option value="Biasa">Biasa</option>
                        <option value="Rahasia">Rahasia</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 text-sm mb-1.5">
                        Status Tindak Lanjut
                      </label>
                      <select
                        value={status}
                        onChange={(e) => setStatus(e.target.value as StatusSuratMasuk)}
                        className="w-full border border-slate-300 rounded-xl px-4 py-2.5 sm:py-3 text-sm focus:ring-2 focus:ring-blue-600 focus:outline-none bg-white shadow-2xs"
                      >
                        <option value="Menunggu Tindak Lanjut">Menunggu Tindak Lanjut</option>
                        <option value="Sedang Diproses">Sedang Diproses</option>
                        <option value="Selesai">Selesai</option>
                        <option value="Tidak Perlu Tindak Lanjut">Tidak Perlu Tindak Lanjut</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 text-sm mb-1.5">
                        Batas Waktu TL
                      </label>
                      <KalenderKecilInput
                        allowClear
                        value={tglTindakLanjut}
                        onChange={setTglTindakLanjut}
                        accentColor="blue"
                        title="Pilih Batas Waktu Tindak Lanjut"
                        className="sm:py-3 shadow-2xs"
                      />
                    </div>
                  </div>

                  {/* Bagian Disposisi Kepala Sekolah */}
                  <div className="p-5 bg-amber-50/80 border border-amber-200 rounded-xl space-y-4">
                    <h3 className="font-bold text-amber-950 flex items-center gap-2 text-xs uppercase tracking-wide">
                      <AlertCircle className="w-4 h-4 text-amber-700" />
                      Lembar Instruksi / Disposisi Kepala Sekolah
                    </h3>

                    <div>
                      <label className="block font-semibold text-slate-700 text-sm mb-1.5">
                        Petunjuk / Catatan Disposisi:
                      </label>
                      <textarea
                        rows={3}
                        placeholder="Contoh: Segera koordinasikan dengan dewan guru dan proktor ANBK..."
                        value={disposisi}
                        onChange={(e) => setDisposisi(e.target.value)}
                        className="w-full border border-slate-300 rounded-xl px-4 py-2.5 sm:py-3 text-sm focus:ring-2 focus:ring-amber-600 focus:outline-none bg-white shadow-2xs leading-relaxed"
                      />
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 text-sm mb-1.5">
                        Diteruskan / Ditugaskan Kepada:
                      </label>
                      <input
                        type="text"
                        placeholder="Nama Guru, Wali Kelas, atau Staf Operator"
                        value={diteruskanKepada}
                        onChange={(e) => setDiteruskanKepada(e.target.value)}
                        className="w-full border border-slate-300 rounded-xl px-4 py-2.5 sm:py-3 text-sm focus:ring-2 focus:ring-amber-600 focus:outline-none bg-white shadow-2xs"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 text-sm mb-1.5">
                      Catatan Tambahan / Keterangan Berkas
                    </label>
                    <input
                      type="text"
                      placeholder="Keterangan fisik, nomor bundel, atau link file berkas..."
                      value={catatan}
                      onChange={(e) => setCatatan(e.target.value)}
                      className="w-full border border-slate-300 rounded-xl px-4 py-2.5 sm:py-3 text-sm bg-white focus:ring-2 focus:ring-blue-600 focus:outline-none shadow-2xs"
                    />
                  </div>
                </>
              )}

              {/* Upload Dokumen / Link Surat Masuk (Opsional) */}
              <div className="p-3.5 sm:p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                <div className="flex items-center justify-between">
                  <label className="font-bold text-slate-800 text-xs flex items-center gap-1.5">
                    <Paperclip className="w-4 h-4 text-blue-900" />
                    <span>
                      {isEdaranForm
                        ? '5. Upload Dokumen atau Hanya Masukkan Link URL'
                        : 'Upload Dokumen / Scan atau Link Surat Masuk'}
                    </span>
                  </label>
                  <span className="text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200 px-2 py-0.5 rounded-md">
                    Opsional
                  </span>
                </div>

                {lampiranUrl || lampiranNama ? (
                  <div className="flex items-center justify-between p-3 bg-white border border-blue-200 rounded-xl shadow-2xs">
                    <div className="flex items-center gap-2.5 overflow-hidden">
                      <div className="w-9 h-9 rounded-lg bg-blue-50 text-blue-900 flex items-center justify-center shrink-0">
                        <FileText className="w-5 h-5" />
                      </div>
                      <div className="overflow-hidden">
                        <p className="text-xs font-bold text-slate-800 truncate max-w-[220px] sm:max-w-xs" title={lampiranNama}>
                          {lampiranNama}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {lampiranUkuran || 'Dokumen Terlampir'}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          setPreviewTarget({
                            title: noSurat || lampiranNama || 'Pratinjau Dokumen',
                            subtitle: pengirim || undefined,
                            fileName: lampiranNama || 'Dokumen_Surat',
                            fileUrl: lampiranUrl,
                            fileType: lampiranTipe,
                            fileSize: lampiranUkuran,
                          })
                        }
                        className="px-2.5 py-1 text-xs font-semibold bg-blue-50 hover:bg-blue-100 text-blue-900 rounded-lg transition-colors flex items-center gap-1 cursor-pointer"
                        title="Lihat Pratinjau Dokumen"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Pratinjau</span>
                      </button>
                      <label className="px-2.5 py-1 text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg transition-colors cursor-pointer flex items-center gap-1">
                        <Upload className="w-3.5 h-3.5" />
                        <span>{isUploadingDoc ? 'Memproses...' : 'Ganti'}</span>
                        <input
                          type="file"
                          accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png,.webp"
                          className="hidden"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            try {
                              setIsUploadingDoc(true);
                              setFormError(null);
                              const res = await readFileAsDataUrl(file);
                              setLampiranNama(res.name);
                              setLampiranUrl(res.url);
                              setLampiranUkuran(res.size);
                              setLampiranTipe(res.type);
                              setLampiranLink('');
                              setFormLinkError(null);
                            } catch (err: any) {
                              setFormError(err.message || 'Gagal membaca file');
                            } finally {
                              setIsUploadingDoc(false);
                              e.target.value = '';
                            }
                          }}
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setLampiranNama('');
                          setLampiranUrl('');
                          setLampiranUkuran('');
                          setLampiranTipe('');
                        }}
                        className="p-1 text-slate-400 hover:text-rose-600 rounded transition-colors cursor-pointer"
                        title="Hapus Dokumen"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <label className="flex flex-col items-center justify-center p-4 border-2 border-dashed border-slate-300 hover:border-blue-600 rounded-xl bg-white hover:bg-blue-50/30 cursor-pointer transition-colors text-center">
                      <Upload className="w-6 h-6 text-blue-900 mb-1" />
                      <span className="text-xs font-bold text-slate-800">
                        {isUploadingDoc
                          ? 'Memproses dokumen...'
                          : isEdaranForm
                          ? 'Pilih / Tarik Dokumen Surat Edaran / Peraturan (PDF, DOCX, Gambar)'
                          : 'Pilih / Tarik Dokumen Surat Masuk (PDF, DOCX, Gambar)'}
                      </span>
                      <span className="text-[11px] text-slate-500 mt-0.5">
                        Pengaturan bersifat opsional • Berkas fisik dapat disimpan tanpa upload
                      </span>
                      <input
                        type="file"
                        accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png,.webp"
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          try {
                            setIsUploadingDoc(true);
                            setFormError(null);
                            const res = await readFileAsDataUrl(file);
                            setLampiranNama(res.name);
                            setLampiranUrl(res.url);
                            setLampiranUkuran(res.size);
                            setLampiranTipe(res.type);
                            setLampiranLink('');
                            setFormLinkError(null);
                          } catch (err: any) {
                            setFormError(err.message || 'Gagal membaca file');
                          } finally {
                            setIsUploadingDoc(false);
                            e.target.value = '';
                          }
                        }}
                      />
                    </label>

                    <div className="space-y-1.5">
                      <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                        <Link2 className="w-3.5 h-3.5 text-indigo-700" />
                        <span>Atau hanya masukkan Link Dokumen (Google Drive / URL):</span>
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={lampiranLink}
                          onChange={(e) => {
                            setLampiranLink(e.target.value);
                            if (formLinkError) setFormLinkError(null);
                          }}
                          placeholder="Contoh: https://drive.google.com/file/d/..."
                          className="flex-1 bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:ring-2 focus:ring-blue-600 focus:outline-none shadow-2xs"
                        />
                        {normalizeSafeHttpUrl(lampiranLink) && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                const safeUrl = normalizeSafeHttpUrl(lampiranLink);
                                if (!safeUrl) return;
                                setPreviewTarget({
                                  title: noSurat || 'Pratinjau Link Dokumen',
                                  subtitle: pengirim || undefined,
                                  fileName: 'Link Dokumen',
                                  fileUrl: safeUrl,
                                  fileType: 'link',
                                });
                              }}
                              className="px-3 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 rounded-xl text-xs font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                              title="Lihat pratinjau link dokumen"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>Pratinjau</span>
                            </button>
                            <a
                              href={normalizeSafeHttpUrl(lampiranLink)!}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-3 py-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-xl text-xs font-bold inline-flex items-center gap-1 shrink-0"
                              title="Buka link di tab baru"
                            >
                              <ExternalLink className="w-3.5 h-3.5 text-indigo-700" />
                              <span>Buka</span>
                            </a>
                          </>
                        )}
                        {lampiranLink && (
                          <button
                            type="button"
                            onClick={() => {
                              setLampiranLink('');
                              setFormLinkError(null);
                            }}
                            className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-colors cursor-pointer shrink-0"
                            title="Hapus Link"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                      {formLinkError && (
                        <p className="text-[11px] font-medium text-rose-600">{formLinkError}</p>
                      )}
                    </div>
                  </>
                )}
              </div>

              <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2 -mx-5 -mb-5 sm:-mx-6 sm:-mb-6 rounded-b-2xl">
                <button
                  type="button"
                  onClick={() => setShowFormModal(false)}
                  className="px-4 py-2 font-medium text-slate-600 hover:text-slate-800 rounded-xl transition-colors"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isUploadingDoc}
                  className="px-5 py-2 font-semibold bg-blue-900 hover:bg-blue-800 disabled:opacity-60 text-white rounded-xl shadow-sm transition-colors"
                >
                  {isUploadingDoc
                    ? 'Memproses Berkas...'
                    : formId
                    ? 'Simpan Perubahan'
                    : isEdaranForm
                    ? 'Catat Surat Edaran / Peraturan'
                    : 'Catat Surat Masuk'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Modal Selesai Ditindaklanjuti */}
      {tindakLanjutModalItem && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                  <CheckSquare className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-slate-900">
                    Selesai Ditindaklanjuti
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Isi data petugas dan tanggal penyelesaian tindak lanjut surat
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setTindakLanjutModalItem(null)}
                className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Informasi Surat Ringkas */}
            <div className="mt-4 p-3 bg-slate-50 rounded-xl border border-slate-200/80 text-xs space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-slate-500 font-medium">No. Agenda:</span>
                <span className="font-mono font-bold text-blue-950">{tindakLanjutModalItem.noAgenda}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500 font-medium">No. Surat:</span>
                <span className="font-semibold text-slate-800">{tindakLanjutModalItem.noSurat}</span>
              </div>
              <div className="flex items-start justify-between gap-2">
                <span className="text-slate-500 font-medium shrink-0">Pengirim:</span>
                <span className="font-semibold text-slate-800 text-right">{tindakLanjutModalItem.pengirim}</span>
              </div>
              <div className="flex items-start justify-between gap-2">
                <span className="text-slate-500 font-medium shrink-0">Perihal:</span>
                <span className="text-slate-700 text-right line-clamp-2">{tindakLanjutModalItem.perihal}</span>
              </div>
              {tindakLanjutModalItem.disposisi && (
                <div className="pt-1 border-t border-slate-200/60 text-amber-900 bg-amber-50/70 p-1.5 rounded">
                  <span className="font-bold">Instruksi Disposisi: </span>
                  <span>{tindakLanjutModalItem.disposisi}</span>
                </div>
              )}
            </div>

            {/* Form Input Petugas dan Tanggal Tindak Lanjut */}
            <form onSubmit={handleSaveTindakLanjut} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider mb-1">
                  1. Orang / Petugas yang Menindaklanjuti <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <UserCheck className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    required
                    value={petugasTL}
                    onChange={(e) => setPetugasTL(e.target.value)}
                    placeholder="Contoh: I Wayan Sudarsana, S.Pd (Guru Olahraga)"
                    className="w-full text-xs sm:text-sm pl-9 pr-3 py-2 bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-600 focus:outline-none font-medium text-slate-800"
                  />
                </div>
                <p className="text-[10.5px] text-slate-500 mt-1">
                  Nama guru, pegawai TU, atau penanggung jawab pelaksanaan tindak lanjut.
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider mb-1">
                  2. Tanggal Tindak Lanjut Dilaksanakan <span className="text-rose-500">*</span>
                </label>
                <KalenderKecilInput
                  required
                  value={tglSelesaiTL}
                  onChange={setTglSelesaiTL}
                  accentColor="emerald"
                  title="Pilih Tanggal Tindak Lanjut"
                  className="py-2"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider mb-1">
                  3. Catatan / Hasil Tindak Lanjut (Opsional)
                </label>
                <textarea
                  rows={2}
                  value={catatanTL}
                  onChange={(e) => setCatatanTL(e.target.value)}
                  placeholder="Contoh: Telah dihadiri dan laporan kegiatan telah diserahkan kepada Kepala Sekolah."
                  className="w-full text-xs sm:text-sm p-3 bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-600 focus:outline-none text-slate-800"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setTindakLanjutModalItem(null)}
                  className="px-4 py-2 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-100 rounded-xl transition-colors"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs sm:text-sm font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl shadow-xs flex items-center gap-1.5 transition-colors"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Simpan & Tandai Selesai</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Internal Delete Confirmation Modal */}
      {deleteConfirm && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 animate-in fade-in zoom-in-95 duration-150">
            <div className="w-12 h-12 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center mb-4 mx-auto">
              <Trash2 className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-slate-900 text-center mb-2">
              {deleteConfirm.kategori === 'surat_edaran'
                ? 'Hapus Data Surat Edaran / Peraturan'
                : 'Hapus Data Surat Masuk'}
            </h3>
            <p className="text-xs sm:text-sm text-slate-600 text-center mb-6">
              Apakah Anda yakin ingin menghapus{' '}
              {deleteConfirm.kategori === 'surat_edaran'
                ? 'surat edaran / peraturan'
                : 'surat masuk'}{' '}
              nomor{' '}
              <span className="font-semibold text-slate-900">
                &quot;{deleteConfirm.noSurat}&quot;
              </span>
              ? Tindakan ini akan menghapus data dari database.
            </p>
            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setDeleteConfirm(null)}
                className="px-4 py-2 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-100 rounded-xl transition-colors"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteSuratMasuk(deleteConfirm.id);
                  setDeleteConfirm(null);
                }}
                className="px-5 py-2 text-xs sm:text-sm font-semibold bg-rose-600 hover:bg-rose-700 text-white rounded-xl shadow-xs transition-colors"
              >
                Ya, Hapus Surat
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Tambah Link Dokumen Cepat dari Tabel */}
      {quickLinkTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center">
                  <Link2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Upload Link Dokumen</h3>
                  <p className="text-[11px] text-slate-500 truncate max-w-[240px]">
                    {quickLinkTarget.noSurat}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setQuickLinkTarget(null)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveQuickLink} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Tautan Link Dokumen (Google Drive / URL) *
                </label>
                <input
                  type="text"
                  required
                  value={quickLinkUrl}
                  onChange={(e) => {
                    setQuickLinkUrl(e.target.value);
                    if (quickLinkError) setQuickLinkError(null);
                  }}
                  placeholder="https://drive.google.com/file/d/..."
                  className="w-full text-xs sm:text-sm border border-slate-300 rounded-xl px-3.5 py-2.5 focus:ring-2 focus:ring-indigo-600 focus:outline-none"
                />
                {quickLinkError && (
                  <p className="text-xs text-rose-600 font-medium mt-1.5">{quickLinkError}</p>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setQuickLinkTarget(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-bold bg-indigo-700 hover:bg-indigo-600 text-white rounded-xl shadow-xs cursor-pointer"
                >
                  Simpan Link
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Modal Pratinjau Dokumen & Link (Terpadu) */}
      <DocumentLinkPreviewModal
        target={previewTarget}
        onClose={() => setPreviewTarget(null)}
      />
    </div>
  );
};
