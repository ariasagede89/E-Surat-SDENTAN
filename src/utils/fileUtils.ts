import { isChunkedAttachmentUrl, resolveAttachmentUrl } from '../firebase/firestoreService';

/**
 * Utilitas untuk pengelolaan upload dokumen & lampiran berkas surat (PDF, Word, Gambar)
 */

export function formatFileSize(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

export interface UploadedFileResult {
  name: string;
  size: string;
  type: string;
  url: string;
}

function readRawFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      resolve((e.target?.result as string) || '');
    };
    reader.onerror = () => {
      reject(new Error('Gagal membaca file'));
    };
    reader.readAsDataURL(file);
  });
}

async function compressImageIfNeeded(file: File, originalDataUrl: string): Promise<{ url: string; sizeLabel: string; mimeType: string }> {
  const isCompressibleImage =
    /^image\/(jpeg|jpg|png|webp)$/i.test(file.type) && file.size > 150 * 1024;

  if (!isCompressibleImage) {
    return {
      url: originalDataUrl,
      sizeLabel: formatFileSize(file.size),
      mimeType: file.type || 'application/octet-stream',
    };
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const maxDim = 1600;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve({
            url: originalDataUrl,
            sizeLabel: formatFileSize(file.size),
            mimeType: file.type || 'image/jpeg',
          });
          return;
        }

        // Isi latar putih agar PNG transparan tetap rapi jika dikonversi ke JPEG
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);

        const compressedUrl = canvas.toDataURL('image/jpeg', 0.82);
        if (compressedUrl && compressedUrl.length < originalDataUrl.length) {
          const approxBytes = Math.round((compressedUrl.length * 3) / 4);
          resolve({
            url: compressedUrl,
            sizeLabel: formatFileSize(approxBytes),
            mimeType: 'image/jpeg',
          });
        } else {
          resolve({
            url: originalDataUrl,
            sizeLabel: formatFileSize(file.size),
            mimeType: file.type || 'image/jpeg',
          });
        }
      } catch {
        resolve({
          url: originalDataUrl,
          sizeLabel: formatFileSize(file.size),
          mimeType: file.type || 'image/jpeg',
        });
      }
    };
    img.onerror = () => {
      resolve({
        url: originalDataUrl,
        sizeLabel: formatFileSize(file.size),
        mimeType: file.type || 'image/jpeg',
      });
    };
    img.src = originalDataUrl;
  });
}

export async function readFileAsDataUrl(file: File, maxMb = 10): Promise<UploadedFileResult> {
  const maxBytes = maxMb * 1024 * 1024;
  if (file.size > maxBytes) {
    throw new Error(`Ukuran file melebihi batas ${maxMb}MB. Mohon pilih file yang lebih kecil.`);
  }

  const rawDataUrl = await readRawFileAsDataUrl(file);
  if (file.type.startsWith('image/')) {
    const compressed = await compressImageIfNeeded(file, rawDataUrl);
    return {
      name: file.name,
      size: compressed.sizeLabel,
      type: compressed.mimeType,
      url: compressed.url,
    };
  }

  return {
    name: file.name,
    size: formatFileSize(file.size),
    type: file.type || 'application/octet-stream',
    url: rawDataUrl,
  };
}

export function dataUrlToBlobUrl(dataUrl: string): string | null {
  try {
    const commaIdx = dataUrl.indexOf(',');
    if (commaIdx === -1) return null;
    const header = dataUrl.slice(0, commaIdx);
    const body = dataUrl.slice(commaIdx + 1);
    const mimeMatch = header.match(/data:([^;]+)/i);
    const mimeType = mimeMatch ? mimeMatch[1] : 'application/octet-stream';
    const isBase64 = /;base64/i.test(header);

    let byteArray: Uint8Array;
    if (isBase64) {
      const binary = atob(body);
      const len = binary.length;
      byteArray = new Uint8Array(len);
      for (let i = 0; i < len; i++) {
        byteArray[i] = binary.charCodeAt(i);
      }
    } else {
      const decoded = decodeURIComponent(body);
      byteArray = new TextEncoder().encode(decoded);
    }

    const blob = new Blob([byteArray], { type: mimeType });
    return URL.createObjectURL(blob);
  } catch {
    return null;
  }
}

function escapeHtmlSafe(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Membuka atau mengunduh dokumen secara aman di peramban (mendukung data URL besar maupun potongan Firestore)
 */
export async function openOrDownloadDocument(fileName: string, fileUrl?: string): Promise<void> {
  if (!fileUrl) {
    alert(`File "${fileName}" tercatat sebagai dokumen fisik di lemari arsip.`);
    return;
  }

  let resolvedUrl = fileUrl;
  if (isChunkedAttachmentUrl(fileUrl)) {
    const loaded = await resolveAttachmentUrl(fileUrl);
    if (!loaded) {
      alert(`Gagal memuat berkas "${fileName}" dari server. Pastikan koneksi internet aktif.`);
      return;
    }
    resolvedUrl = loaded;
  }

  // Jika URL berupa tautan eksternal (http/https), buka di tab baru secara aman
  if (/^https?:\/\//i.test(resolvedUrl.trim())) {
    const link = document.createElement('a');
    link.href = resolvedUrl.trim();
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    return;
  }

  // Jika URL berupa data URL gambar atau PDF, ubah ke Blob URL agar ukuran besar tetap tampil utuh
  if (resolvedUrl.startsWith('data:application/pdf') || resolvedUrl.startsWith('data:image/')) {
    const isPdf = resolvedUrl.startsWith('data:application/pdf');
    const blobUrl = dataUrlToBlobUrl(resolvedUrl) || resolvedUrl;
    const safeName = escapeHtmlSafe(fileName);
    const win = window.open('', '_blank');
    if (win) {
      win.document.write(`
        <!DOCTYPE html>
        <html>
          <head>
            <meta charset="utf-8" />
            <title>${safeName}</title>
            <style>
              body { margin: 0; background: #0f172a; height: 100vh; display: flex; flex-direction: column; }
              .header { background: #1e293b; color: white; padding: 10px 16px; font-family: sans-serif; font-size: 13px; display: flex; justify-content: space-between; align-items: center; }
              .btn { background: #2563eb; color: white; border: none; padding: 6px 14px; border-radius: 6px; cursor: pointer; text-decoration: none; font-size: 12px; font-weight: bold; }
              .content { flex: 1; display: flex; align-items: center; justify-content: center; overflow: auto; padding: 10px; }
              iframe { width: 100%; height: 100%; border: none; background: white; }
              img { max-width: 95%; max-height: 90vh; object-fit: contain; box-shadow: 0 10px 25px rgba(0,0,0,0.5); border-radius: 4px; }
            </style>
          </head>
          <body>
            <div class="header">
              <span><strong>${safeName}</strong></span>
              <a href="${blobUrl}" download="${safeName}" class="btn">Unduh Berkas</a>
            </div>
            <div class="content">
              ${isPdf ? `<iframe src="${blobUrl}"></iframe>` : `<img src="${blobUrl}" alt="${safeName}" />`}
            </div>
          </body>
        </html>
      `);
      win.document.close();
      return;
    }
  }

  // Fallback direct download (Word/DOCX atau popup diblokir)
  const blobUrl = resolvedUrl.startsWith('data:') ? dataUrlToBlobUrl(resolvedUrl) || resolvedUrl : resolvedUrl;
  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

/**
 * Mengunduh berkas lampiran (termasuk lampiran chunked Firestore atau data URL) secara aman.
 */
export async function downloadAttachmentSafely(fileName: string, fileUrl?: string): Promise<void> {
  if (!fileUrl) return;
  let resolvedUrl = fileUrl;
  if (isChunkedAttachmentUrl(fileUrl)) {
    const loaded = await resolveAttachmentUrl(fileUrl);
    if (!loaded) {
      return;
    }
    resolvedUrl = loaded;
  }
  const downloadHref = resolvedUrl.startsWith('data:')
    ? dataUrlToBlobUrl(resolvedUrl) || resolvedUrl
    : resolvedUrl;
  const link = document.createElement('a');
  link.href = downloadHref;
  link.download = fileName || 'dokumen';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  if (downloadHref.startsWith('blob:')) {
    setTimeout(() => URL.revokeObjectURL(downloadHref), 5000);
  }
}
