import React, { useEffect, useState } from 'react';
import {
  X,
  Maximize2,
  Minimize2,
  Download,
  ExternalLink,
  Copy,
  Check,
  Link2,
  Paperclip,
  Globe,
  FileText,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { LokerFilePreview } from './LokerFilePreview';
import { isChunkedAttachmentUrl, resolveAttachmentUrl } from '../firebase/firestoreService';
import { dataUrlToBlobUrl } from '../utils/fileUtils';

export interface PreviewDocumentTarget {
  title: string;
  subtitle?: string;
  fileName?: string;
  fileUrl?: string;
  fileType?: string;
  fileSize?: string;
}

export function normalizeSafeHttpUrl(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^(javascript|data|vbscript|file):/i.test(trimmed)) return null;
  if (isChunkedAttachmentUrl(trimmed)) return null;
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (
      (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
      parsed.hostname.includes('.')
    ) {
      return parsed.href;
    }
  } catch {
    return null;
  }
  return null;
}

export function isExternalHttpUrl(raw?: string | null): boolean {
  if (!raw) return false;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.startsWith('data:') || isChunkedAttachmentUrl(trimmed)) return false;
  return Boolean(normalizeSafeHttpUrl(trimmed));
}

type LinkPreviewKind =
  | { mode: 'embed'; embedUrl: string; label: string; isGoogleDriveOrDocs?: boolean }
  | { mode: 'image'; imageUrl: string }
  | { mode: 'pdf'; viewerUrl: string; directUrl: string }
  | { mode: 'external_card'; hostname: string };

function analyzeLinkPreview(safeUrl: string): LinkPreviewKind {
  try {
    const url = new URL(safeUrl);
    const host = url.hostname.toLowerCase();
    const path = url.pathname;

    // 1. Google Drive file: /file/d/<ID>/... atau /open?id=<ID> atau /uc?id=<ID>
    if (host === 'drive.google.com' || host.endsWith('.drive.google.com')) {
      const fileMatch = path.match(/\/file\/d\/([^/]+)/);
      if (fileMatch && fileMatch[1]) {
        return {
          mode: 'embed',
          embedUrl: `https://drive.google.com/file/d/${fileMatch[1]}/preview`,
          label: 'Pratinjau Dokumen Google Drive',
          isGoogleDriveOrDocs: true,
        };
      }
      const idParam = url.searchParams.get('id');
      if (idParam && (path.startsWith('/open') || path.startsWith('/uc'))) {
        return {
          mode: 'embed',
          embedUrl: `https://drive.google.com/file/d/${idParam}/preview`,
          label: 'Pratinjau Dokumen Google Drive',
          isGoogleDriveOrDocs: true,
        };
      }
      const folderMatch = path.match(/\/folders\/([^/]+)/);
      if (folderMatch && folderMatch[1]) {
        return {
          mode: 'embed',
          embedUrl: `https://drive.google.com/embeddedfolderview?id=${folderMatch[1]}#list`,
          label: 'Pratinjau Folder Google Drive',
          isGoogleDriveOrDocs: true,
        };
      }
    }

    // 2. Google Docs / Sheets / Slides / Forms
    if (host === 'docs.google.com') {
      const docMatch = path.match(/\/(document|spreadsheets|presentation)\/d\/([^/]+)/);
      if (docMatch && docMatch[1] && docMatch[2]) {
        return {
          mode: 'embed',
          embedUrl: `https://docs.google.com/${docMatch[1]}/d/${docMatch[2]}/preview`,
          label: 'Pratinjau Dokumen Google',
          isGoogleDriveOrDocs: true,
        };
      }
      const formMatch = path.match(/\/forms\/d\/([^/]+)/);
      if (formMatch && formMatch[1]) {
        return {
          mode: 'embed',
          embedUrl: `https://docs.google.com/forms/d/${formMatch[1]}/viewform?embedded=true`,
          label: 'Pratinjau Google Form',
          isGoogleDriveOrDocs: true,
        };
      }
    }

    // 3. YouTube
    if (host.includes('youtube.com') || host === 'youtu.be') {
      let videoId = url.searchParams.get('v') || '';
      if (!videoId && host === 'youtu.be') {
        videoId = path.replace(/^\/+/, '').split('/')[0] || '';
      }
      if (!videoId && path.includes('/embed/')) {
        videoId = path.split('/embed/')[1]?.split('/')[0] || '';
      }
      if (videoId) {
        return {
          mode: 'embed',
          embedUrl: `https://www.youtube.com/embed/${videoId}`,
          label: 'Pratinjau Video YouTube',
        };
      }
    }

    // 4. Direct Image URL
    if (/\.(png|jpe?g|webp|gif|bmp|svg|avif)$/i.test(path)) {
      return {
        mode: 'image',
        imageUrl: safeUrl,
      };
    }

    // 5. Direct PDF URL
    if (/\.pdf$/i.test(path)) {
      return {
        mode: 'pdf',
        viewerUrl: `https://docs.google.com/gview?embedded=true&url=${encodeURIComponent(safeUrl)}`,
        directUrl: safeUrl,
      };
    }

    return {
      mode: 'external_card',
      hostname: url.hostname,
    };
  } catch {
    return {
      mode: 'external_card',
      hostname: safeUrl,
    };
  }
}

interface DocumentLinkPreviewModalProps {
  target: PreviewDocumentTarget | null;
  onClose: () => void;
}

export const DocumentLinkPreviewModal: React.FC<DocumentLinkPreviewModalProps> = ({
  target,
  onClose,
}) => {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);
  const [pdfMode, setPdfMode] = useState<'gview' | 'direct'>('gview');
  const [tryInlineWebPreview, setTryInlineWebPreview] = useState(false);
  const [downloadBlobUrl, setDownloadBlobUrl] = useState<string | null>(null);
  const [resolvingDownload, setResolvingDownload] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  const rawUrl = target?.fileUrl?.trim() || '';
  const safeHttpLink = normalizeSafeHttpUrl(rawUrl);
  const isLink = Boolean(safeHttpLink);

  useEffect(() => {
    setCopiedLink(false);
    setImgFailed(false);
    setPdfMode('gview');
    setTryInlineWebPreview(false);
    setDownloadError(null);
    setDownloadBlobUrl(null);
  }, [target]);

  // Siapkan URL unduhan yang valid untuk berkas upload (termasuk berkas chunked Firestore)
  useEffect(() => {
    if (!target || isLink || !rawUrl) return;
    let cancelled = false;
    let createdBlobUrl: string | null = null;

    const prepareDownload = async () => {
      try {
        setResolvingDownload(true);
        let actualUrl = rawUrl;
        if (isChunkedAttachmentUrl(rawUrl)) {
          const loaded = await resolveAttachmentUrl(rawUrl);
          if (cancelled) return;
          if (!loaded) {
            setDownloadError('Berkas tidak ditemukan di penyimpanan cloud.');
            return;
          }
          actualUrl = loaded;
        }
        if (actualUrl.startsWith('data:')) {
          const blob = dataUrlToBlobUrl(actualUrl);
          if (blob) {
            createdBlobUrl = blob;
            setDownloadBlobUrl(blob);
            return;
          }
        }
        setDownloadBlobUrl(actualUrl);
      } catch {
        if (!cancelled) {
          setDownloadError('Gagal menyiapkan tautan unduhan berkas.');
        }
      } finally {
        if (!cancelled) setResolvingDownload(false);
      }
    };

    void prepareDownload();

    return () => {
      cancelled = true;
      if (createdBlobUrl) {
        URL.revokeObjectURL(createdBlobUrl);
      }
    };
  }, [target, isLink, rawUrl]);

  if (!target) return null;

  const handleCopyLink = async () => {
    if (!safeHttpLink) return;
    try {
      await navigator.clipboard.writeText(safeHttpLink);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = safeHttpLink;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      try {
        document.execCommand('copy');
        setCopiedLink(true);
        setTimeout(() => setCopiedLink(false), 2200);
      } catch {
        // ignore clipboard fallback failure
      } finally {
        document.body.removeChild(textarea);
      }
    }
  };

  const linkPreview = safeHttpLink ? analyzeLinkPreview(safeHttpLink) : null;

  return (
    <div
      className={`fixed inset-0 z-[70] bg-slate-950/75 backdrop-blur-xs flex items-center justify-center ${
        isFullscreen ? 'p-0' : 'p-2 sm:p-4'
      }`}
    >
      <div
        className={`bg-white shadow-2xl border border-slate-200 w-full flex flex-col overflow-hidden ${
          isFullscreen
            ? 'h-screen max-w-none rounded-none'
            : 'max-w-5xl rounded-2xl max-h-[94vh]'
        }`}
      >
        {/* Header */}
        <div className="bg-slate-900 px-4 sm:px-6 py-3.5 text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                isLink ? 'bg-indigo-600/30 text-indigo-300' : 'bg-blue-600/30 text-blue-300'
              }`}
            >
              {isLink ? <Link2 className="w-4 h-4" /> : <Paperclip className="w-4 h-4" />}
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-bold truncate">
                {target.title || target.fileName || 'Pratinjau Dokumen'}
              </h3>
              <p className="text-[11px] text-slate-300 truncate">
                {target.subtitle ||
                  (isLink
                    ? safeHttpLink
                    : `${target.fileName || 'Dokumen Terlampir'}${
                        target.fileSize ? ` • ${target.fileSize}` : ''
                      }`)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setIsFullscreen((v) => !v)}
              className="p-2 text-slate-300 hover:text-white hover:bg-white/10 rounded-lg cursor-pointer transition-colors"
              title={isFullscreen ? 'Keluar Layar Penuh' : 'Layar Penuh'}
            >
              {isFullscreen ? (
                <Minimize2 className="w-4 h-4" />
              ) : (
                <Maximize2 className="w-4 h-4" />
              )}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 text-slate-300 hover:text-white hover:bg-white/10 rounded-lg cursor-pointer transition-colors"
              title="Tutup"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 bg-slate-50 space-y-4">
          {!rawUrl ? (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-2.5">
              <FileText className="w-10 h-10 text-slate-400 mx-auto" />
              <div className="text-sm font-bold text-slate-800">
                {target.fileName || 'Dokumen Fisik / Tidak Ada Berkas Digital'}
              </div>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Berkas ini belum memiliki file digital atau link URL yang diunggah. Anda dapat mengunggah dokumen atau menambahkan link melalui tombol Edit.
              </p>
            </div>
          ) : isLink && safeHttpLink && linkPreview ? (
            <div className="space-y-3">
              {/* Bar Tautan Asli */}
              <div className="bg-white border border-indigo-200 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shadow-2xs">
                <div className="flex items-center gap-2 min-w-0">
                  <Globe className="w-4 h-4 text-indigo-700 shrink-0" />
                  <a
                    href={safeHttpLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs font-medium text-indigo-900 hover:underline truncate"
                    title={safeHttpLink}
                  >
                    {safeHttpLink}
                  </a>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleCopyLink}
                    className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    {copiedLink ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        <span className="text-emerald-700">Tersalin</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Salin Link</span>
                      </>
                    )}
                  </button>
                  <a
                    href={safeHttpLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-1.5 bg-indigo-700 hover:bg-indigo-600 text-white rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Buka di Tab Baru</span>
                  </a>
                </div>
              </div>

              {/* Konten Pratinjau Link */}
              {linkPreview.mode === 'embed' && (
                <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
                  <div className="px-3.5 py-2 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-700">{linkPreview.label}</span>
                    {linkPreview.isGoogleDriveOrDocs && (
                      <span className="text-[11px] text-slate-500">
                        Jika file bersifat privat / meminta akses, klik &quot;Buka di Tab Baru&quot;.
                      </span>
                    )}
                  </div>
                  <iframe
                    src={linkPreview.embedUrl}
                    title={target.title || 'Pratinjau Link Dokumen'}
                    allow="autoplay; fullscreen"
                    className={`w-full border-0 bg-white ${
                      isFullscreen ? 'h-[calc(100vh-210px)]' : 'h-[62vh] min-h-[420px]'
                    }`}
                  />
                </div>
              )}

              {linkPreview.mode === 'image' && !imgFailed && (
                <div className="bg-slate-100 border border-slate-200 rounded-xl p-4 flex justify-center">
                  <img
                    src={linkPreview.imageUrl}
                    alt={target.title || 'Pratinjau Gambar'}
                    onError={() => setImgFailed(true)}
                    className="max-w-full max-h-[68vh] object-contain rounded-lg shadow-xs bg-white"
                  />
                </div>
              )}

              {linkPreview.mode === 'pdf' && (
                <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
                  <div className="px-3.5 py-2 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-700">Pratinjau PDF dari Tautan</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setPdfMode('gview')}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                          pdfMode === 'gview'
                            ? 'bg-indigo-100 text-indigo-900'
                            : 'text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        Mode Viewer
                      </button>
                      <button
                        type="button"
                        onClick={() => setPdfMode('direct')}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                          pdfMode === 'direct'
                            ? 'bg-indigo-100 text-indigo-900'
                            : 'text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        Muat Langsung
                      </button>
                    </div>
                  </div>
                  <iframe
                    src={pdfMode === 'gview' ? linkPreview.viewerUrl : linkPreview.directUrl}
                    title={target.title || 'Pratinjau PDF'}
                    className={`w-full border-0 bg-white ${
                      isFullscreen ? 'h-[calc(100vh-210px)]' : 'h-[62vh] min-h-[420px]'
                    }`}
                  />
                </div>
              )}

              {(linkPreview.mode === 'external_card' || (linkPreview.mode === 'image' && imgFailed)) && (
                <div className="space-y-3">
                  {!tryInlineWebPreview ? (
                    <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 text-center space-y-4">
                      <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-700 flex items-center justify-center mx-auto">
                        <Globe className="w-6 h-6" />
                      </div>
                      <div className="space-y-1.5">
                        <span className="inline-block px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[11px] font-bold">
                          {linkPreview.mode === 'external_card'
                            ? linkPreview.hostname
                            : 'Tautan Gambar Eksternal'}
                        </span>
                        <h4 className="text-sm sm:text-base font-bold text-slate-900">
                          Tautan Siap Dibuka
                        </h4>
                        <p className="text-xs sm:text-sm text-slate-600 max-w-lg mx-auto leading-relaxed">
                          Untuk menjaga agar pratinjau tidak mengalami eror koneksi dari kebijakan keamanan situs tujuan, klik tombol di bawah untuk membuka halaman dokumen secara utuh di tab baru.
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                        <a
                          href={safeHttpLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-5 py-2.5 bg-indigo-700 hover:bg-indigo-600 text-white rounded-xl text-xs sm:text-sm font-bold inline-flex items-center gap-2 shadow-xs transition-colors"
                        >
                          <ExternalLink className="w-4 h-4" />
                          <span>Buka Tautan di Tab Baru</span>
                        </a>
                        <button
                          type="button"
                          onClick={() => setTryInlineWebPreview(true)}
                          className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs sm:text-sm font-semibold cursor-pointer transition-colors"
                        >
                          Coba Tampilkan di Sini
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
                      <div className="px-3.5 py-2 bg-amber-50 border-b border-amber-200 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900">
                        <div className="flex items-center gap-1.5">
                          <AlertCircle className="w-4 h-4 shrink-0 text-amber-700" />
                          <span>
                            Jika halaman terlihat kosong/diblokir situs asal, klik &quot;Buka di Tab Baru&quot;.
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setTryInlineWebPreview(false)}
                          className="px-2.5 py-1 bg-white border border-amber-300 rounded-lg font-semibold text-[11px] hover:bg-amber-100 cursor-pointer"
                        >
                          Tutup Bingkai
                        </button>
                      </div>
                      <iframe
                        src={safeHttpLink}
                        title={target.title || 'Pratinjau Web'}
                        className={`w-full border-0 bg-white ${
                          isFullscreen ? 'h-[calc(100vh-210px)]' : 'h-[60vh] min-h-[420px]'
                        }`}
                      />
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : (
            <LokerFilePreview
              fileUrl={rawUrl}
              fileNama={target.fileName}
              fileTipe={target.fileType}
              judul={target.title}
            />
          )}
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-6 py-3 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="text-xs text-slate-500 truncate max-w-md">
            {downloadError && <span className="text-rose-600 font-medium">{downloadError}</span>}
          </div>
          <div className="flex items-center gap-2">
            {!isLink && rawUrl && (
              downloadBlobUrl ? (
                <a
                  href={downloadBlobUrl}
                  download={target.fileName || 'dokumen'}
                  className="px-4 py-2 text-xs font-bold bg-blue-900 hover:bg-blue-800 text-white rounded-xl inline-flex items-center gap-1.5 transition-colors"
                >
                  <Download className="w-4 h-4" />
                  <span>Unduh Berkas</span>
                </a>
              ) : resolvingDownload ? (
                <span className="px-4 py-2 text-xs font-semibold bg-slate-100 text-slate-600 rounded-xl inline-flex items-center gap-1.5">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Menyiapkan...</span>
                </span>
              ) : null
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 rounded-xl cursor-pointer transition-colors"
            >
              Tutup
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
