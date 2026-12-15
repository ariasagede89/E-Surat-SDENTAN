import {
  Guru,
  Siswa,
  PengaturanSekolah,
  SuratKeluar,
  SuratMasuk,
  PaperSize,
  Ekstrakurikuler,
  PresensiEkstraDoc,
  StatusPresensi,
} from '../types';
import { formatDiktumLabel } from './diktumUtils';
import { sortSiswa } from './csvUtils';
import {
  stripRichTags,
  splitRichTextIntoBalancedLines,
  richTextToInlineHtml,
} from './richTextUtils';

export function getNamaHariIndonesia(dateString: string): string {
  if (!dateString) return '';
  try {
    const clean = dateString.split('T')[0];
    const parts = clean.split('-');
    let d: Date;
    if (parts.length === 3) {
      const year = parseInt(parts[0], 10);
      const month = parseInt(parts[1], 10) - 1;
      const day = parseInt(parts[2], 10);
      d = new Date(year, month, day);
    } else {
      d = new Date(dateString);
    }
    if (isNaN(d.getTime())) return '';
    const hari = d.toLocaleDateString('id-ID', { weekday: 'long' });
    return hari ? hari.charAt(0).toUpperCase() + hari.slice(1) : '';
  } catch {
    return '';
  }
}

export function formatTanggalIndonesia(dateString: string): string {
  if (!dateString) return '-';
  try {
    const clean = dateString.split('T')[0];
    const parts = clean.split('-');
    if (parts.length === 3) {
      const year = parseInt(parts[0], 10);
      const month = parseInt(parts[1], 10) - 1;
      const day = parseInt(parts[2], 10);
      const d = new Date(year, month, day);
      return d.toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      });
    }
    const d = new Date(dateString);
    if (isNaN(d.getTime())) return dateString;
    return d.toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  } catch {
    return dateString;
  }
}

/**
 * Helper untuk memformat nama sekolah pada bagian isi surat.
 * Mengubah teks kapital "SDN 1 PEKUTATAN" / "SD NEGERI 1 PEKUTATAN" menjadi "SDN 1 Pekutatan"
 * sesuai kaidah tata naskah dinas dan permintaan resmi pengguna.
 */
export function formatNamaSekolahIsi(nama?: string): string {
  if (!nama) return 'SDN 1 Pekutatan';
  const trimmed = nama.trim();
  if (
    /^sd\s*(negeri)?\s*1\s*pekutatan$/i.test(trimmed) ||
    /^sekolah\s*dasar\s*negeri\s*1\s*pekutatan$/i.test(trimmed)
  ) {
    return 'SDN 1 Pekutatan';
  }
  return trimmed
    .replace(/SD NEGERI 1 PEKUTATAN/gi, 'SDN 1 Pekutatan')
    .replace(/SDN 1 PEKUTATAN/gi, 'SDN 1 Pekutatan');
}

/**
 * Helper untuk memformat jabatan penandatangan Kepala Sekolah pada seluruh TTD.
 * Mengubah jabatan default "Kepala Sekolah" menjadi "Kepala [Nama Sekolah]"
 * sesuai identitas sekolah pada pengaturan (contoh: "Kepala SDN 1 Pekutatan").
 */
export function formatJabatanPenandatangan(
  jabatan: string | undefined,
  namaSekolah: string | undefined
): string {
  const schoolName = formatNamaSekolahIsi(namaSekolah);
  const targetJabatan = `Kepala ${schoolName}`;

  if (!jabatan || !jabatan.trim()) {
    return targetJabatan;
  }

  const trimmed = jabatan.trim();

  // Jika literal "Kepala Sekolah"
  if (/^kepala\s+sekolah$/i.test(trimmed)) {
    return targetJabatan;
  }

  // Jika diawali "Kepala Sekolah ..."
  if (/^kepala\s+sekolah\s+/i.test(trimmed)) {
    return trimmed.replace(/^kepala\s+sekolah\s+/i, `Kepala `);
  }

  // Jika berisi nama sekolah kapital lama "Kepala SD NEGERI 1 PEKUTATAN"
  if (/^kepala\s+(sd\s*(negeri)?\s*1\s*pekutatan)/i.test(trimmed)) {
    return targetJabatan;
  }

  // Jika hanya kata "Kepala"
  if (/^kepala$/i.test(trimmed)) {
    return targetJabatan;
  }

  return trimmed;
}

/**
 * Downloads content as an MS Word (.doc) file with exact A4 or F4 layout, margins, and styles matching PDF
 */
export function exportToWord(
  filename: string,
  htmlContent: string,
  paperSize: PaperSize = 'A4',
  orientation: 'portrait' | 'landscape' = 'portrait'
) {
  const isF4 = paperSize === 'F4';
  const isLandscape = orientation === 'landscape';

  // Check whether this document is a student or PTK attendance register
  const isPresensiSiswa =
    /presensi_siswa|absen.*siswa|daftar hadir.*peserta didik/i.test(filename) ||
    /absen-siswa|peserta didik/i.test(htmlContent);

  const isPresensiPTK =
    !isPresensiSiswa &&
    (/absen|presensi/i.test(filename) || /absen-ptk|absen-guru/i.test(htmlContent));

  // If orientation is explicitly provided, honor it; otherwise for general attendance default to landscape
  const effectiveOrientation: 'portrait' | 'landscape' = orientation
    ? orientation
    : isPresensiPTK
    ? 'landscape'
    : 'portrait';

  const isEffectiveLandscape = effectiveOrientation === 'landscape';

  const paperWidth = isEffectiveLandscape
    ? (isF4 ? '33.0cm' : '29.7cm')
    : (isF4 ? '21.5cm' : '21.0cm');
  const paperHeight = isEffectiveLandscape
    ? (isF4 ? '21.5cm' : '21.0cm')
    : (isF4 ? '33.0cm' : '29.7cm');

  const widthDxa = isEffectiveLandscape ? (isF4 ? '18709' : '16838') : (isF4 ? '12189' : '11906');
  const heightDxa = isEffectiveLandscape ? (isF4 ? '12189' : '11906') : (isF4 ? '18709' : '16838');

  // Margin settings based on requirements:
  // 1. Presensi Siswa: left 3 cm, right 1 cm, top 1 cm, bottom 2 cm
  // 2. Surat Keluar & other documents: left 3 cm, right 2 cm, top 1 cm, bottom 2 cm
  let topDxa = '567'; // 1 cm = 567 dxa
  let bottomDxa = '1134'; // 2 cm = 1134 dxa
  let leftDxa = '1701'; // 3 cm = 1701 dxa
  let rightDxa = '1134'; // 2 cm = 1134 dxa
  let pageMarginCss = '1cm 2cm 2cm 3cm'; // top right bottom left

  if (isPresensiSiswa) {
    topDxa = '567'; // top: 1 cm
    rightDxa = '567'; // right: 1 cm
    bottomDxa = '1134'; // bottom: 2 cm
    leftDxa = '1701'; // left: 3 cm
    pageMarginCss = '1cm 1cm 2cm 3cm';
  } else if (isPresensiPTK && isEffectiveLandscape) {
    topDxa = '227';
    rightDxa = '397';
    bottomDxa = '198';
    leftDxa = '397';
    pageMarginCss = '0.4cm 0.7cm 0.35cm 0.7cm';
  }

  const sectPrXml = `<!--[if gte mso 9]>
    <p class="MsoNormal" style="margin: 0; line-height: 0; font-size: 1pt; mso-line-height-rule: exactly;">
      <span style="mso-element:section-pr">
        <w:SectPr>
          <w:pgSz w:w="${widthDxa}" w:h="${heightDxa}" w:orient="${effectiveOrientation}" />
          <w:pgMar w:top="${topDxa}" w:right="${rightDxa}" w:bottom="${bottomDxa}" w:left="${leftDxa}" w:header="120" w:footer="120" w:gutter="0" />
        </w:SectPr>
      </span>
    </p>
    <![endif]-->`;

  // Pattern to detect multi-page attendance or document breaks
  const pageBreakPattern = /(?:<div[^>]*class=["'][^"']*page-break[^"']*["'][^>]*>[\s\S]*?<\/div>|<br[^>]*mso-break-type:\s*section-break[^>]*>|<br[^>]*class=["'][^"']*page-break[^"']*["'][^>]*>|<!--\s*PAGE_BREAK\s*-->)/gi;

  let bodyContent = '';
  if (/class=["']Section\d+["']/i.test(htmlContent)) {
    // If sections are already defined in HTML
    bodyContent = htmlContent;
  } else if (pageBreakPattern.test(htmlContent)) {
    // Split into individual pages and wrap all inside Section1 with Word page breaks so orientation is preserved across all pages
    const rawPages = htmlContent
      .split(pageBreakPattern)
      .map((p) => p.trim())
      .filter((p) => p.length > 0);

    bodyContent = `
    <div class="Section1">
      ${rawPages
        .map((pageHtml, idx) => {
          const isFirst = idx === 0;
          return `
      ${!isFirst ? `<br clear="all" style="page-break-before: always; mso-special-character: line-break; clear: both;" />` : ''}
      <div class="page-container" style="width: 100%; page-break-inside: avoid;">
        ${pageHtml}
      </div>
          `;
        })
        .join('\n')}
      ${sectPrXml}
    </div>
    `;
  } else {
    // Single page document
    bodyContent = `
    <div class="Section1">
      ${htmlContent}
      ${sectPrXml}
    </div>
    `;
  }

  const isSuratKeputusanDoc =
    htmlContent.includes('is-surat-keputusan') ||
    htmlContent.includes('Bookman') ||
    htmlContent.includes('KEPUTUSAN KEPALA') ||
    /surat.*keputusan|sk/i.test(filename);

  const defaultWordFont = isSuratKeputusanDoc
    ? "'Bookman Old Style', 'Bookman', 'URW Bookman L', serif"
    : "'Times New Roman', Times, serif";
  const defaultWordFontSize = isSuratKeputusanDoc
    ? '12.0pt'
    : isPresensiSiswa
    ? (isEffectiveLandscape ? '8.0pt' : '7.0pt')
    : (isPresensiPTK ? '7.0pt' : '12.0pt');

  const wordDocHtml = `<!DOCTYPE html>
<html xmlns:v="urn:schemas-microsoft-com:vml"
      xmlns:o="urn:schemas-microsoft-com:office:office"
      xmlns:w="urn:schemas-microsoft-com:office:word"
      xmlns:m="http://schemas.microsoft.com/office/2004/12/omml"
      xmlns="http://www.w3.org/TR/REC-html40">
<head>
  <meta http-equiv="Content-Type" content="text/html; charset=utf-8">
  <meta name="ProgId" content="Word.Document">
  <meta name="Generator" content="Microsoft Word 15">
  <meta name="Originator" content="Microsoft Word 15">
  <title>${filename}</title>
  <!--[if gte mso 9]>
  <xml>
    <w:WordDocument>
      <w:View>Print</w:View>
      <w:Zoom>100</w:Zoom>
      <w:DoNotOptimizeForBrowser/>
      <w:ValidateAgainstSchemas/>
      <w:SaveIfXMLInvalid>false</w:SaveIfXMLInvalid>
      <w:IgnoreMixedContent>false</w:IgnoreMixedContent>
      <w:AlwaysShowPlaceholderText>false</w:AlwaysShowPlaceholderText>
      <w:Compatibility>
        <w:BreakWrappedTables/>
        <w:SnapToGridInCell/>
        <w:WrapTextWithPunct/>
        <w:UseAsianBreakRules/>
        <w:DontGrowAutofit/>
      </w:Compatibility>
    </w:WordDocument>
  </xml>
  <![endif]-->
  <style>
    v\:* { behavior: url(#default#VML); }
    o\:* { behavior: url(#default#VML); }
    w\:* { behavior: url(#default#VML); }
    .shape { behavior: url(#default#VML); }
    @font-face {
      font-family: "Times New Roman";
      panose-1: 2 2 6 3 5 4 5 2 3 4;
    }
    @page {
      size: ${paperWidth} ${paperHeight};
      margin: ${pageMarginCss};
      mso-page-orientation: ${effectiveOrientation};
      mso-header-margin: 10pt;
      mso-footer-margin: 10pt;
      mso-paper-source: 0;
    }
    ${Array.from({ length: 40 }, (_, i) => {
      const s = i + 1;
      return `
    @page Section${s} {
      size: ${paperWidth} ${paperHeight};
      margin: ${pageMarginCss};
      mso-page-orientation: ${effectiveOrientation};
      mso-header-margin: 10pt;
      mso-footer-margin: 10pt;
      mso-paper-source: 0;
    }
    div.Section${s} {
      page: Section${s};
      width: 100%;
    }
    @page WordSection${s} {
      size: ${paperWidth} ${paperHeight};
      margin: ${pageMarginCss};
      mso-page-orientation: ${effectiveOrientation};
      mso-header-margin: 10pt;
      mso-footer-margin: 10pt;
      mso-paper-source: 0;
    }
    div.WordSection${s} {
      page: WordSection${s};
      width: 100%;
    }`;
    }).join('\n')}
    body {
      font-family: ${defaultWordFont};
      font-size: ${defaultWordFontSize};
      line-height: 1.15;
      color: #000000;
      background-color: #ffffff;
      margin: 0;
      padding: 0;
    }
    p, p.MsoNormal, li.MsoNormal, div.MsoNormal {
      margin-top: 0pt;
      margin-bottom: 2pt;
      font-family: ${defaultWordFont};
      font-size: ${defaultWordFontSize};
      line-height: 1.15;
      color: #000000;
      mso-pagination: widow-orphan;
    }
    .nomor-sk, .nomor-surat {
      font-size: 11.0pt !important;
    }
    h1, h2, h3, h4, h5, h6 {
      font-family: ${defaultWordFont};
      color: #000000;
      margin-top: 0pt;
      margin-bottom: 1pt;
    }
    table {
      border-collapse: collapse;
      mso-table-lspace: 0pt;
      mso-table-rspace: 0pt;
      mso-table-bspace: 0pt;
      mso-table-tspace: 0pt;
      font-family: ${defaultWordFont};
      mso-padding-alt: 0pt 1pt 0pt 1pt;
    }
    td, th {
      font-family: ${defaultWordFont};
      vertical-align: middle;
      word-wrap: break-word;
    }
    .surat-resmi, .surat-body {
      line-height: 1.5 !important;
    }
    .surat-body p, .surat-body p.MsoNormal, .surat-body li, .surat-body div, .surat-body td, .surat-body th {
      line-height: 1.5 !important;
      mso-line-height-rule: at-least !important;
    }
    .surat-body p, .surat-body p.MsoNormal {
      margin-top: 0pt !important;
      margin-bottom: 0pt !important;
      mso-margin-top-alt: 0pt !important;
      mso-margin-bottom-alt: 0pt !important;
      line-height: 1.5 !important;
    }
    .surat-body p.paragraf-surat {
      text-indent: 28pt !important;
    }
    .kop-surat-table, .kop-surat-table tr, .kop-surat-table td {
      border: none !important;
      padding: 0pt !important;
      line-height: normal !important;
      mso-line-height-rule: at-least !important;
    }
    .kop-surat-table p, .kop-surat-table div {
      margin-top: 0pt !important;
      margin-bottom: 0pt !important;
      line-height: 1.2 !important;
      mso-line-height-rule: at-least !important;
    }
    .absen-ptk-table, .absen-ptk-rekap-table {
      width: 100% !important;
      border-collapse: collapse !important;
      table-layout: fixed !important;
      mso-table-layout-alt: fixed !important;
      mso-padding-alt: 1pt 2pt 1pt 2pt !important;
    }
    .absen-ptk-table tr, .absen-ptk-rekap-table tr {
      page-break-inside: avoid !important;
    }
    .absen-ptk-table th, .absen-ptk-table td {
      font-family: 'Times New Roman', Times, serif !important;
      font-size: 6.5pt !important;
      padding: 1pt 2pt !important;
      vertical-align: middle !important;
    }
    .absen-ptk-rekap-table th, .absen-ptk-rekap-table td {
      font-family: 'Times New Roman', Times, serif !important;
      font-size: 6.0pt !important;
      padding: 0pt 1pt !important;
      vertical-align: middle !important;
    }
    .absen-ptk-kolektif-sheet {
      page-break-inside: auto !important;
    }
    .sk-lampiran-table {
      width: 100% !important;
      table-layout: fixed !important;
      mso-table-layout-alt: fixed !important;
      border-collapse: collapse !important;
      box-sizing: border-box !important;
      mso-padding-alt: 2pt 3pt 2pt 3pt !important;
    }
    .sk-lampiran-table th, .sk-lampiran-table td {
      word-wrap: break-word !important;
      overflow-wrap: break-word !important;
      word-break: break-word !important;
      box-sizing: border-box !important;
      mso-line-break: normal !important;
    }
    .sk-lampiran-container {
      width: 100% !important;
      max-width: 100% !important;
      box-sizing: border-box !important;
    }
    .text-center { text-align: center; }
    .text-right { text-align: right; }
    .text-justify { text-align: justify; }
    .font-bold { font-weight: bold; }
    .underline { text-decoration: underline; }
    .page-break {
      page-break-before: always;
      break-before: page;
      clear: both;
    }
  </style>
</head>
<body lang="ID" style="tab-interval:36.0pt">
  ${wordDocHtmlHasVml(bodyContent) ? buildWordVmlShapeTypeHtml() : ''}
  ${bodyContent}
</body>
</html>`;

  const finalWordPayload = wordDocHtmlHasVml(wordDocHtml)
    ? buildWordMhtmlPayload(wordDocHtml)
    : '\ufeff' + wordDocHtml;

  const blob = new Blob([finalWordPayload], {
    type: 'application/msword;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.doc') ? filename : `${filename}.doc`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Triggers native browser print window with custom title and paper size (A4 / F4)
 */
export function printHtmlElement(
  elementId: string,
  title: string = 'Cetak Dokumen',
  paperSize: PaperSize = 'A4'
) {
  const content = document.getElementById(elementId);
  if (!content) {
    alert('Dokumen untuk dicetak tidak ditemukan.');
    return;
  }

  const printWindow = window.open('', '_blank', 'width=900,height=750');
  if (!printWindow) {
    window.print();
    return;
  }

  const pageSizeRule = paperSize === 'F4' ? '215mm 330mm' : '210mm 297mm';

  const isSuratKeputusan =
    content.querySelector('.is-surat-keputusan') !== null ||
    /keputusan|sk/i.test(title) ||
    /KEPUTUSAN KEPALA SEKOLAH/i.test(content.innerHTML);

  // Margins as requested:
  // Surat Keputusan: Left 2cm, Top 1cm, Right 2cm, Bottom 2cm
  // Surat Keluar biasa: Left 3cm, Top 1cm, Right 2cm, Bottom 2cm
  const topMargin = '1cm';
  const rightMargin = '2cm';
  const bottomMargin = '2cm';
  const leftMargin = isSuratKeputusan ? '2cm' : '3cm';

  printWindow.document.write(`<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title></title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link href="https://fonts.googleapis.com/css2?family=Tinos:ital,wght@0,400;0,700;1,400&display=swap" rel="stylesheet">
  <style>
    @page {
      size: ${pageSizeRule} portrait;
      margin: 0; /* Menghilangkan judul, tanggal/jam di atas dan about:blank di bawah */
    }
    @media print {
      @page {
        size: ${pageSizeRule} portrait;
        margin: 0; /* Menghilangkan header & footer otomatis browser */
      }
      html, body {
        width: 100% !important;
        margin: 0 !important;
        padding: 0 !important;
        background: #ffffff !important;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
      body {
        padding-top: ${topMargin} !important;
        padding-right: ${rightMargin} !important;
        padding-bottom: ${bottomMargin} !important;
        padding-left: ${leftMargin} !important;
        box-sizing: border-box !important;
      }
      .page-break {
        page-break-before: always !important;
        break-before: page !important;
        padding-top: ${topMargin} !important;
      }
      table {
        page-break-inside: auto;
        max-width: 100% !important;
        box-sizing: border-box !important;
      }
      th, td {
        box-sizing: border-box !important;
      }
      tr {
        page-break-inside: avoid;
        page-break-after: auto;
      }
      thead {
        display: table-header-group;
      }
      tfoot {
        display: table-footer-group;
      }
      .ttd-table, .ttd-block, .ttd-lampiran-sk-table {
        page-break-inside: avoid !important;
        break-inside: avoid !important;
      }
      .no-print {
        display: none !important;
      }
      p, ol, ul {
        orphans: 2;
        widows: 2;
      }
    }
    body {
      font-family: ${isSuratKeputusan ? "'Bookman Old Style', 'Bookman', 'URW Bookman L', serif" : "'Tinos', 'Times New Roman', serif"};
      font-size: 12pt;
      line-height: 1.35;
      color: #000000;
      padding: ${topMargin} ${rightMargin} ${bottomMargin} ${leftMargin};
      max-width: 820px;
      margin: 0 auto;
      box-sizing: border-box;
    }
    ${isSuratKeputusan ? `
    body, body *, .surat-resmi, .surat-resmi *, table, th, td, p, div, span {
      font-family: 'Bookman Old Style', 'Bookman', 'URW Bookman L', serif !important;
    }
    ` : ''}
    p {
      margin-top: 0;
      margin-bottom: 4pt;
      line-height: 1.35;
      font-size: 12pt;
    }
    table {
      border-collapse: collapse;
      width: 100%;
      max-width: 100% !important;
      box-sizing: border-box !important;
      font-size: 12pt;
    }
    th, td {
      padding: 1.5pt 3pt;
      vertical-align: top;
      font-size: 12pt;
      box-sizing: border-box !important;
    }
    td p {
      margin: 0;
      font-size: 12pt;
    }
    .text-center { text-align: center; }
    .text-right { text-align: right; }
    .text-justify { text-align: justify; }
    .font-bold { font-weight: bold; }
    .underline { text-decoration: underline; }
    .nomor-surat, .nomor-sk {
      font-size: 11pt !important;
    }
    .surat-resmi, .surat-body, .surat-body p, .surat-body div, .surat-body td, .surat-body th, .surat-body li {
      line-height: 1.5 !important;
    }
    .surat-body p {
      margin-top: 0 !important;
      margin-bottom: 0 !important;
      line-height: 1.5 !important;
    }
    .surat-body p.paragraf-surat {
      text-indent: 28pt !important;
    }
    .is-surat-keputusan, .is-surat-keputusan * {
      font-family: 'Bookman Old Style', 'Bookman', 'URW Bookman L', serif !important;
    }
    .is-surat-keputusan {
      font-size: 12pt !important;
    }
    .is-surat-keputusan .nomor-sk {
      font-size: 11pt !important;
    }
    .sk-lampiran-table {
      width: 100% !important;
      max-width: 100% !important;
      table-layout: fixed !important;
      border-collapse: collapse !important;
      box-sizing: border-box !important;
    }
    .sk-lampiran-table th, .sk-lampiran-table td {
      word-wrap: break-word !important;
      overflow-wrap: break-word !important;
      word-break: break-word !important;
      box-sizing: border-box !important;
    }
    .sk-lampiran-container {
      width: 100% !important;
      max-width: 100% !important;
      box-sizing: border-box !important;
    }
  </style>
</head>
<body>
  ${content.innerHTML}
  <script>
    window.onload = function() {
      document.title = "";
      setTimeout(function() {
        window.print();
        window.close();
      }, 400);
    };
  </script>
</body>
</html>`);
  printWindow.document.close();
}

/**
 * Helper to render Menimbang, Mengingat, Memperhatikan in Surat Keputusan
 * Supports array of items ({ id, poin, isi }) or multi-line string with hanging indent table
 */
function formatSkKonsideranHtml(
  list?: Array<{ id?: string; poin?: string; isi?: string }>,
  fallbackText?: string,
  defaultPrefixType: 'alphabet' | 'number' = 'number'
): string {
  if (Array.isArray(list) && list.length > 0) {
    const validItems = list.filter((item) => item && (item.isi?.trim() || item.poin?.trim()));
    if (validItems.length > 0) {
      return `
        <table style="width: 100%; border: none; border-collapse: collapse; margin: 0; padding: 0; line-height: 1.5;" border="0" cellpadding="0" cellspacing="0">
          ${validItems
            .map((item, idx) => {
              const defaultPoin =
                defaultPrefixType === 'alphabet'
                  ? `${String.fromCharCode(97 + idx)}.`
                  : `${idx + 1}.`;
              const poinStr = item.poin?.trim() ? item.poin : defaultPoin;
              return `
              <tr>
                <td style="width: 22pt; vertical-align: top; border: none; padding: 1pt 0; font-family: inherit; font-size: 12pt; line-height: 1.5;">${poinStr}</td>
                <td style="text-align: justify; vertical-align: top; border: none; padding: 1pt 0; white-space: pre-line; font-family: inherit; font-size: 12pt; line-height: 1.5;">${item.isi || ''}</td>
              </tr>
            `;
            })
            .join('')}
        </table>
      `;
    }
  }

  if (fallbackText && fallbackText.trim()) {
    const lines = fallbackText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length > 1) {
      return `
        <table style="width: 100%; border: none; border-collapse: collapse; margin: 0; padding: 0; line-height: 1.5;" border="0" cellpadding="0" cellspacing="0">
          ${lines
            .map((line, idx) => {
              const match = line.match(/^([a-z0-9]+[\.\)])\s*(.*)$/i);
              const defaultPoin =
                defaultPrefixType === 'alphabet'
                  ? `${String.fromCharCode(97 + idx)}.`
                  : `${idx + 1}.`;
              const poinStr = match ? match[1] : defaultPoin;
              const isiStr = match ? match[2] : line;
              return `
              <tr>
                <td style="width: 22pt; vertical-align: top; border: none; padding: 1pt 0; font-family: inherit; font-size: 12pt; line-height: 1.5;">${poinStr}</td>
                <td style="text-align: justify; vertical-align: top; border: none; padding: 1pt 0; white-space: pre-line; font-family: inherit; font-size: 12pt; line-height: 1.5;">${isiStr}</td>
              </tr>
            `;
            })
            .join('')}
        </table>
      `;
    }
    return `<div style="text-align: justify; white-space: pre-line; font-family: inherit; font-size: 12pt; line-height: 1.5;">${fallbackText}</div>`;
  }

  return '';
}

/**
 * Render paragraf isi surat keluar standar:
 * - Spasi baris 1,15 (line-height: 1.5)
 * - Spacing Before = 0 & After = 0 (margin: 0)
 * - Kalimat pertama di awal paragraf menjorok ke dalam (text-indent: 28pt)
 */
function formatParagrafSuratHtml(
  text: string,
  options?: {
    fontSize?: string;
    italic?: boolean;
    indent?: boolean;
    treatFirstLineSalutation?: boolean;
  }
): string {
  const raw = String(text || '').trim();
  if (!raw) return '';
  const fs = options?.fontSize || '12pt';
  const useIndent = options?.indent !== false;
  const italicCss = options?.italic ? ' font-style: italic;' : '';
  const lines = splitRichTextIntoBalancedLines(raw)
    .map((l) => l.trim())
    .filter((l) => stripRichTags(l).trim().length > 0);

  return lines
    .map((line, idx) => {
      const plainLine = stripRichTags(line).trim();
      const isSalutation =
        Boolean(options?.treatFirstLineSalutation) &&
        idx === 0 &&
        /^(dengan\s+hormat|assalamu|om\s+swastyastu)/i.test(plainLine);

      if (isSalutation || !useIndent) {
        return `<p style="text-align: justify; margin: 0; mso-margin-top-alt: 0pt; mso-margin-bottom-alt: 0pt; line-height: 1.5; font-size: ${fs};${italicCss}">${line}</p>`;
      }

      return `<p class="paragraf-surat" style="text-align: justify; margin: 0; mso-margin-top-alt: 0pt; mso-margin-bottom-alt: 0pt; line-height: 1.5; text-indent: 28pt; font-size: ${fs};${italicCss}">${line}</p>`;
    })
    .join('\n');
}

export interface ResolvedKepalaSekolah {
  nama: string;
  nip: string;
  pangkat: string;
  jabatan: string;
  nuptk: string;
}

/**
 * Standardize Headmaster (Kepala Sekolah) identity source across all outgoing letters
 * Synchronizes data from PTK Kepala Sekolah (guruList) and Pengaturan Sekolah (sekolah)
 */
export function resolveKepalaSekolahData(
  sekolah?: Partial<PengaturanSekolah>,
  guruList?: Guru[],
  surat?: Partial<SuratKeluar>
): ResolvedKepalaSekolah {
  // 1. Cari data PTK Kepala Sekolah dari guruList
  const kepsekPtk = guruList?.find(
    (g) => g.jenisPtk === 'kepala_sekolah' || /kepala\s+sekolah/i.test(g.jabatan || '')
  );

  // 2. Tentukan nama kepala sekolah
  let nama = 'Gede Ariasa, S.Pd';
  if (sekolah?.kepalaSekolah && sekolah.kepalaSekolah.trim()) {
    nama = sekolah.kepalaSekolah.trim();
  } else if (kepsekPtk?.nama && kepsekPtk.nama.trim()) {
    nama = kepsekPtk.nama.trim();
  } else if (surat?.penandatangan && surat.penandatangan.trim()) {
    nama = surat.penandatangan.trim();
  }

  // 3. Tentukan NIP kepala sekolah
  let nip = '198906232014031002';
  if (sekolah?.nipKepalaSekolah && sekolah.nipKepalaSekolah.trim()) {
    nip = sekolah.nipKepalaSekolah.trim();
  } else if (kepsekPtk?.nip && kepsekPtk.nip.trim()) {
    nip = kepsekPtk.nip.trim();
  } else if (surat?.nipPenandatangan && surat.nipPenandatangan.trim()) {
    nip = surat.nipPenandatangan.trim();
  }

  // 4. Tentukan Pangkat / Golongan kepala sekolah
  let pangkat = '';
  if (sekolah?.pangkatKepalaSekolah && sekolah.pangkatKepalaSekolah.trim()) {
    pangkat = sekolah.pangkatKepalaSekolah.trim();
  } else if (kepsekPtk?.pangkatGol && kepsekPtk.pangkatGol.trim()) {
    pangkat = kepsekPtk.pangkatGol.trim();
  } else if ((sekolah as any)?.pangkatGolonganKepalaSekolah) {
    pangkat = (sekolah as any).pangkatGolonganKepalaSekolah.trim();
  } else {
    pangkat = 'Penata, III/c';
  }

  // 5. Tentukan Jabatan
  const schoolName = formatNamaSekolahIsi(sekolah?.namaSekolah);
  const jabatan = (surat?.jabatanPenandatangan && surat.jabatanPenandatangan.trim())
    || kepsekPtk?.jabatan?.trim()
    || `Kepala ${schoolName}`;

  return {
    nama,
    nip,
    pangkat,
    jabatan,
    nuptk: kepsekPtk?.nuptk || '',
  };
}

export interface KepadaYthBlockOptions {
  tujuan: string;
  instansi?: string;
  tempat?: string;
  tujuanList?: string[];
  fontSize?: string;
}

/**
 * Intelligently extracts individual recipient names from a single tujuan string or explicit tujuanList array.
 * Cleans up existing numeric prefixes (e.g. '1.', '2)', '-') to prevent double-numbering.
 */
export function extractTujuanRecipients(tujuan?: string, explicitList?: string[]): string[] {
  if (Array.isArray(explicitList) && explicitList.length > 0) {
    const cleaned = explicitList
      .map((item) => (typeof item === 'string' ? item : '').trim())
      .filter((item) => item.length > 0)
      .map((item) => item.replace(/^[0-9]+[\.\)]\s*/, '').trim())
      .filter((item) => item.length > 0);
    if (cleaned.length > 0) {
      return cleaned;
    }
  }

  if (!tujuan) return [];

  const raw = tujuan.trim();
  if (!raw) return [];

  // Check if multiline
  if (raw.includes('\n')) {
    const lines = raw
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l.length > 0)
      .map((l) => l.replace(/^[0-9]+[\.\)]\s*/, '').trim())
      .filter((l) => l.length > 0);
    if (lines.length > 1) {
      return lines;
    }
  }

  // Check if contains numbered pattern e.g. "1. Dewan Guru 2. Komite Sekolah"
  if (/(?:^|\s+)1[\.\)]\s+.*(?:^|\s+)2[\.\)]\s+/i.test(raw)) {
    const parts = raw
      .split(/(?=(?:^|\s+)[0-9]+[\.\)]\s+)/)
      .map((p) => p.replace(/^[0-9]+[\.\)]\s*/, '').trim())
      .filter((p) => p.length > 0);
    if (parts.length > 1) {
      return parts;
    }
  }

  // Check if separated by semicolon e.g. "Dewan Guru; Komite Sekolah; Pengawas Sekolah"
  if (raw.includes(';')) {
    const parts = raw
      .split(';')
      .map((p) => p.trim())
      .filter((p) => p.length > 0)
      .map((p) => p.replace(/^[0-9]+[\.\)]\s*/, '').trim())
      .filter((p) => p.length > 0);
    if (parts.length > 1) {
      return parts;
    }
  }

  return [raw.replace(/^[0-9]+[\.\)]\s*/, '').trim()];
}

/**
 * Standardize 'Kepada Yth.' layout across all outgoing letters:
 * Renders on the right side of the paper (using a 2-column table: 52% left empty, 48% right content).
 * If there are multiple recipients (> 1 person), renders a clean numbered list:
 * Kepada Yth.
 * 1. Dewan guru
 * 2. Komite sekolah
 * 3. Pengawas sekolah
 *   di -
 *     Tempat
 * (Without any "Bapak/Ibu/Saudara:" line)
 */
export function buildKepadaYthContentHtml(options: KepadaYthBlockOptions): string {
  const fs = options.fontSize || '11.5pt';
  const fsNum = parseFloat(fs) || 11.5;
  const tempat = options.tempat || 'Tempat';

  // "Kepada Yth." (regular) -> titik (.) berada di ~4.8em; tanda strip (-) pada "di -" di ~5.85em
  const multiDiLeftPt = (fsNum * 4.8).toFixed(1);
  const multiTempatLeftPt = (fsNum * 5.85).toFixed(1);

  // "Yth." (bold) -> titik (.) berada di ~1.6em; tanda strip (-) pada "di -" di ~2.65em
  const singleDiLeftPt = (fsNum * 1.6).toFixed(1);
  const singleTempatLeftPt = (fsNum * 2.65).toFixed(1);

  const list = extractTujuanRecipients(options.tujuan, options.tujuanList);

  if (list.length > 1) {
    return `
      <p style="margin: 0; text-align: left; font-size: ${fs}; line-height: 1.5;">Kepada Yth.</p>
      <ol style="margin: 0 0 0 16pt; padding: 0; font-size: ${fs}; text-align: left; list-style-type: decimal; line-height: 1.5;">
        ${list.map((t) => `<li style="margin: 0; font-size: ${fs}; text-align: left; line-height: 1.5;">${t}</li>`).join('')}
      </ol>
      <p style="margin: 0 0 0 ${multiDiLeftPt}pt; text-align: left; font-size: ${fs}; line-height: 1.5;">di -</p>
      <p style="margin: 0 0 0 ${multiTempatLeftPt}pt; text-decoration: none; text-align: left; font-size: ${fs}; line-height: 1.5;">${tempat}</p>
    `;
  }

  const singleTujuan = list[0] || options.tujuan || 'Kepala Sekolah';
  return `
    <p style="margin: 0; text-align: left; font-size: ${fs}; line-height: 1.5;">Kepada</p>
    <p style="margin: 0; font-weight: bold; text-align: left; font-size: ${fs}; line-height: 1.5;">Yth. ${singleTujuan}</p>
    ${options.instansi ? `<p style="margin: 0; text-align: left; font-size: ${fs}; line-height: 1.5;">${options.instansi}</p>` : ''}
    <p style="margin: 0 0 0 ${singleDiLeftPt}pt; text-align: left; font-size: ${fs}; line-height: 1.5;">di -</p>
    <p style="margin: 0 0 0 ${singleTempatLeftPt}pt; text-decoration: none; text-align: left; font-size: ${fs}; line-height: 1.5;">${tempat}</p>
  `;
}

/**
 * Standardize 'Kepada Yth.' layout across all outgoing letters:
 * Renders on the right side of the paper (using a 2-column table: 52% left empty, 48% right content).
 * If there are multiple recipients (> 1 person), renders a clean numbered list:
 * Kepada Yth.
 * 1. Dewan guru
 * 2. Komite sekolah
 * 3. Pengawas sekolah
 * di -
 *   Tempat
 * (Without any "Bapak/Ibu/Saudara:" line)
 */
export function buildKepadaYthBlock(options: KepadaYthBlockOptions): string {
  const fs = options.fontSize || '11.5pt';
  const isiHtml = buildKepadaYthContentHtml(options);

  return `
    <!-- Format Standar Kepada Yth: Sisi Kanan Kertas (Tabel 2 Kolom) -->
    <table class="kepada-yth-table" style="width: 100%; border: none; border-collapse: collapse; margin: 8pt 0 10pt 0; line-height: 1.5;" border="0" cellpadding="0" cellspacing="0">
      <tr>
        <td style="width: 52%; border: none;">&nbsp;</td>
        <td style="width: 48%; text-align: left; vertical-align: top; border: none; padding: 0 0 0 8pt; font-size: ${fs}; line-height: 1.5;">
          ${isiHtml}
        </td>
      </tr>
    </table>
  `;
}

/**
 * Tata letak header surat keluar resmi yang memiliki Nomor, Lampiran, dan Perihal:
 * - Nomor, Lampiran, dan Perihal di sisi kiri, dengan Tanggal surat sejajar pada baris Nomor di sisi kanan
 * - Blok Kepada Yth. diletakkan rata kiri tepat di bawah huruf P pada "Perihal"
 */
export function buildHeaderNomorDanKepadaHtml(options: {
  noSurat: string;
  lampiran?: string;
  perihal: string;
  tempatSurat: string;
  tglIndo: string;
  tujuan?: string;
  tujuanList?: string[];
  tempatTujuan?: string;
  instansi?: string;
  fontSize?: string;
}): string {
  const fs = options.fontSize || '12pt';
  const lampiranText = (options.lampiran && options.lampiran.trim()) || '-';
  const kepadaYthInnerHtml = buildKepadaYthContentHtml({
    tujuan: options.tujuan || '-',
    tujuanList: options.tujuanList,
    tempat: options.tempatTujuan || 'Tempat',
    instansi: options.instansi,
    fontSize: fs,
  });

  return `
    <table style="width: 100%; margin: 0 0 8pt 0; border: none; border-collapse: collapse; font-size: ${fs}; line-height: 1.5;" border="0" cellpadding="0" cellspacing="0">
      <tr>
        <td style="width: 68pt; padding: 1pt 0; vertical-align: top; border: none; font-size: ${fs}; line-height: 1.5;">Nomor</td>
        <td style="width: 10pt; padding: 1pt 0; vertical-align: top; border: none; font-size: ${fs}; line-height: 1.5;">:</td>
        <td class="nomor-surat" style="padding: 1pt 0; vertical-align: top; border: none; font-size: 11pt; line-height: 1.5;">${options.noSurat}</td>
        <td style="padding: 1pt 0; vertical-align: top; text-align: right; border: none; font-size: ${fs}; line-height: 1.5; white-space: nowrap;">${options.tempatSurat}, ${options.tglIndo}</td>
      </tr>
      <tr>
        <td style="padding: 1pt 0; vertical-align: top; border: none; font-size: ${fs}; line-height: 1.5;">Lampiran</td>
        <td style="padding: 1pt 0; vertical-align: top; border: none; font-size: ${fs}; line-height: 1.5;">:</td>
        <td colspan="2" style="padding: 1pt 0; vertical-align: top; border: none; font-size: ${fs}; line-height: 1.5;">${lampiranText}</td>
      </tr>
      <tr>
        <td style="padding: 1pt 0; vertical-align: top; border: none; font-weight: bold; font-size: ${fs}; line-height: 1.5;">Perihal</td>
        <td style="padding: 1pt 0; vertical-align: top; border: none; font-weight: bold; font-size: ${fs}; line-height: 1.5;">:</td>
        <td colspan="2" style="padding: 1pt 0; vertical-align: top; border: none; font-weight: bold; font-size: ${fs}; line-height: 1.5;">${options.perihal}</td>
      </tr>
    </table>
    <div class="kepada-yth-left" style="margin: 8pt 0 10pt 0; padding: 0; text-align: left; font-size: ${fs}; line-height: 1.5;">
      ${kepadaYthInnerHtml}
    </div>
  `;
}

export interface SuratStampOptions {
  tempelTtd?: boolean;
  tempelCap?: boolean;
}

let vmlShapeCounter = 0;

function wordDocHtmlHasVml(html: string): boolean {
  return /<v:imagedata\b/i.test(html);
}

function buildWordVmlShapeTypeHtml(): string {
  return `<!--[if gte mso 9]>
  <v:shapetype id="_x0000_t75" coordsize="21600,21600" o:spt="75" o:preferrelative="t" path="m@4@5l@4@11@9@11@9@5xe" filled="f" stroked="f">
    <v:stroke joinstyle="miter"/>
    <v:formulas>
      <v:f eqn="if lineDrawn pixelLineWidth 0"/>
      <v:f eqn="sum @0 1 0"/>
      <v:f eqn="sum 0 0 @1"/>
      <v:f eqn="prod @2 1 2"/>
      <v:f eqn="prod @3 21600 pixelWidth"/>
      <v:f eqn="prod @3 21600 pixelHeight"/>
      <v:f eqn="sum @0 0 1"/>
      <v:f eqn="prod @6 1 2"/>
      <v:f eqn="prod @7 21600 pixelWidth"/>
      <v:f eqn="sum @8 21600 0"/>
      <v:f eqn="prod @7 21600 pixelHeight"/>
      <v:f eqn="sum @10 21600 0"/>
    </v:formulas>
    <v:path o:extrusionok="f" gradientshapeok="t" o:connecttype="rect"/>
    <o:lock v:ext="edit" aspectratio="t"/>
  </v:shapetype>
  <![endif]-->`;
}

function wrapBase64Lines(b64: string): string {
  return b64.replace(/\s+/g, '').replace(/(.{76})/g, '$1\r\n');
}

function encodeUtf8ToBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function buildWordMhtmlPayload(wordDocHtml: string): string {
  const boundary = '----=_NextPart_ESURAT_01D9A000';
  const assets: Array<{ dataUri: string; mimeType: string; base64: string; location: string }> = [];
  const seenMap = new Map<string, string>();

  const processedHtml = wordDocHtml.replace(
    /src=["'](data:image\/([a-zA-Z0-9.+-]+);base64,([^"']+))["']/gi,
    (_full, dataUri: string, rawExt: string, base64Data: string) => {
      let location = seenMap.get(dataUri);
      if (!location) {
        const lowerExt = rawExt.toLowerCase() === 'jpeg' ? 'jpg' : rawExt.toLowerCase();
        const mimeType = `image/${rawExt.toLowerCase()}`;
        location = `file:///C:/esurat_media/image_${assets.length + 1}.${lowerExt}`;
        seenMap.set(dataUri, location);
        assets.push({
          dataUri,
          mimeType,
          base64: base64Data,
          location,
        });
      }
      return `src="${location}"`;
    }
  );

  const htmlPart = [
    `--${boundary}`,
    `Content-Location: file:///C:/esurat_media/document.htm`,
    `Content-Transfer-Encoding: base64`,
    `Content-Type: text/html; charset="utf-8"`,
    ``,
    wrapBase64Lines(encodeUtf8ToBase64(processedHtml)),
  ].join('\r\n');

  const mediaParts = assets.map((asset) =>
    [
      `--${boundary}`,
      `Content-Location: ${asset.location}`,
      `Content-Transfer-Encoding: base64`,
      `Content-Type: ${asset.mimeType}`,
      ``,
      wrapBase64Lines(asset.base64),
    ].join('\r\n')
  );

  return [
    `MIME-Version: 1.0`,
    `Content-Type: multipart/related; boundary="${boundary}"`,
    ``,
    `This document is a Single File Web Page, also known as a Web Archive file.`,
    ``,
    htmlPart,
    ...mediaParts,
    `--${boundary}--`,
    ``,
  ].join('\r\n');
}

function getImageDimensionsFromDataUrl(dataUrl?: string): { width: number; height: number } | null {
  if (!dataUrl || !dataUrl.startsWith('data:image/')) return null;
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx < 0) return null;
  const header = dataUrl.slice(0, commaIdx).toLowerCase();
  const base64Part = dataUrl.slice(commaIdx + 1).replace(/\s+/g, '');

  try {
    if (header.includes('image/png')) {
      const prefixLen = Math.min(base64Part.length, 48);
      const aligned = prefixLen - (prefixLen % 4);
      if (aligned < 36) return null;
      const bin = atob(base64Part.slice(0, aligned));
      if (bin.length < 24) return null;
      const width =
        ((bin.charCodeAt(16) & 0xff) << 24) |
        ((bin.charCodeAt(17) & 0xff) << 16) |
        ((bin.charCodeAt(18) & 0xff) << 8) |
        (bin.charCodeAt(19) & 0xff);
      const height =
        ((bin.charCodeAt(20) & 0xff) << 24) |
        ((bin.charCodeAt(21) & 0xff) << 16) |
        ((bin.charCodeAt(22) & 0xff) << 8) |
        (bin.charCodeAt(23) & 0xff);
      if (width > 0 && height > 0) return { width, height };
    }

    if (header.includes('image/jpeg') || header.includes('image/jpg')) {
      const bin = atob(base64Part);
      if (bin.length < 4 || bin.charCodeAt(0) !== 0xff || bin.charCodeAt(1) !== 0xd8) {
        return null;
      }
      let offset = 2;
      while (offset + 8 < bin.length) {
        if (bin.charCodeAt(offset) !== 0xff) {
          offset++;
          continue;
        }
        const marker = bin.charCodeAt(offset + 1);
        if (marker === 0xff) {
          offset++;
          continue;
        }
        if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7)) {
          offset += 2;
          continue;
        }
        const segLen = ((bin.charCodeAt(offset + 2) & 0xff) << 8) | (bin.charCodeAt(offset + 3) & 0xff);
        if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
          const height = ((bin.charCodeAt(offset + 5) & 0xff) << 8) | (bin.charCodeAt(offset + 6) & 0xff);
          const width = ((bin.charCodeAt(offset + 7) & 0xff) << 8) | (bin.charCodeAt(offset + 8) & 0xff);
          if (width > 0 && height > 0) return { width, height };
          break;
        }
        if (segLen < 2) break;
        offset += 2 + segLen;
      }
    }
  } catch {
    return null;
  }
  return null;
}

function resolveWordShapeSize(
  dataUrl: string | undefined,
  targetHeightPt: number,
  fallbackWidthPt: number
): { widthPt: number; heightPt: number } {
  const dims = getImageDimensionsFromDataUrl(dataUrl);
  if (!dims) return { widthPt: fallbackWidthPt, heightPt: targetHeightPt };
  const aspectWidth = Math.round(targetHeightPt * (dims.width / dims.height));
  return {
    widthPt: Math.min(215, Math.max(55, aspectWidth)),
    heightPt: targetHeightPt,
  };
}

/**
 * Generates the signature & stamp area inside the Kepala Sekolah signature column
 * using a Behind Text layout so Cap, TTD, and signature text never cover each other.
 * Renders cleanly in Browser Preview, PDF Print, and MS Word (.doc).
 */
export function buildKepsekSignatureSpaceHtml(
  sekolah?: Partial<PengaturanSekolah>,
  stampOptions?: SuratStampOptions,
  spacerHeight: string = '55pt'
): string {
  const showTtd = Boolean(stampOptions?.tempelTtd && sekolah?.ttdKepalaSekolahUrl);
  const showCap = Boolean(stampOptions?.tempelCap && sekolah?.capSekolahUrl);

  if (!showTtd && !showCap) {
    return `<div style="height: ${spacerHeight}; line-height: ${spacerHeight}; font-size: 1pt;">&nbsp;</div>`;
  }

  const capUrl = sekolah?.capSekolahUrl || '';
  const ttdUrl = sekolah?.ttdKepalaSekolahUrl || '';

  const capSize = resolveWordShapeSize(capUrl, 66, 66);
  const ttdSize = resolveWordShapeSize(ttdUrl, 112, 180);

  const capMarginLeft = showTtd ? -Math.round(capSize.widthPt * 1.42) : -Math.round(capSize.widthPt * 0.5);
  const ttdMarginLeft = showCap ? -Math.round(ttdSize.widthPt * 0.38) : -Math.round(ttdSize.widthPt * 0.5);

  const capShapeId = `esurat_cap_${++vmlShapeCounter}`;
  const ttdShapeId = `esurat_ttd_${++vmlShapeCounter}`;

  const browserCapImg = showCap
    ? `<img src="${capUrl}" alt="Cap Sekolah" style="position: absolute; left: 50%; transform: translateX(${showTtd ? '-145%' : '-50%'}); top: -10pt; height: 66pt; max-height: 68pt; width: auto; opacity: 0.85; z-index: 1; mix-blend-mode: multiply; object-fit: contain; pointer-events: none; -webkit-print-color-adjust: exact; print-color-adjust: exact;" />`
    : '';

  const browserTtdImg = showTtd
    ? `<img src="${ttdUrl}" alt="TTD Kepala Sekolah" style="position: absolute; left: 50%; transform: translateX(${showCap ? '-38%' : '-50%'}); top: -28pt; height: 112pt; max-height: 115pt; width: auto; max-width: 215pt; z-index: 2; mix-blend-mode: multiply; object-fit: contain; pointer-events: none; -webkit-print-color-adjust: exact; print-color-adjust: exact;" />`
    : '';

  const wordCapVml = showCap
    ? `<v:shape id="${capShapeId}" type="#_x0000_t75" style="position:absolute;margin-left:${capMarginLeft}pt;margin-top:-8pt;width:${capSize.widthPt}pt;height:${capSize.heightPt}pt;z-index:-251658240;visibility:visible;mso-wrap-style:square;mso-position-horizontal-relative:char;mso-position-vertical-relative:line" o:allowoverlap="t"><v:imagedata src="${capUrl}" o:title="Cap Sekolah" chromakey="white"/><w:wrap type="none"/></v:shape>`
    : '';

  const wordTtdVml = showTtd
    ? `<v:shape id="${ttdShapeId}" type="#_x0000_t75" style="position:absolute;margin-left:${ttdMarginLeft}pt;margin-top:-26pt;width:${ttdSize.widthPt}pt;height:${ttdSize.heightPt}pt;z-index:-251657216;visibility:visible;mso-wrap-style:square;mso-position-horizontal-relative:char;mso-position-vertical-relative:line" o:allowoverlap="t"><v:imagedata src="${ttdUrl}" o:title="TTD Kepala Sekolah" chromakey="white"/><w:wrap type="none"/></v:shape>`
    : '';

  return `
    <!--[if !mso]><!-->
    <div style="position: relative; width: 100%; height: ${spacerHeight}; z-index: 1; overflow: visible; pointer-events: none;">
      ${browserCapImg}
      ${browserTtdImg}
    </div>
    <!--<![endif]-->
    <!--[if gte mso 9]>
    <p class="MsoNormal" align="center" style="margin: 0; text-align: center; line-height: 1pt; font-size: 1pt; mso-line-height-rule: exactly;">${wordCapVml}${wordTtdVml}&nbsp;</p>
    <div style="height: ${spacerHeight}; line-height: ${spacerHeight}; font-size: 1pt;">&nbsp;</div>
    <![endif]-->
  `;
}

function angkaTerbilangIndonesia(n: number): string {
  const satuan = [
    '',
    'satu',
    'dua',
    'tiga',
    'empat',
    'lima',
    'enam',
    'tujuh',
    'delapan',
    'sembilan',
    'sepuluh',
    'sebelas',
  ];
  if (n <= 0) return 'satu';
  if (n < 12) return satuan[n];
  if (n < 20) return `${satuan[n - 10]} belas`;
  if (n < 100) {
    const puluh = Math.floor(n / 10);
    const sisa = n % 10;
    return `${satuan[puluh]} puluh${sisa > 0 ? ` ${satuan[sisa]}` : ''}`;
  }
  return String(n);
}

/**
 * Generates official HTML string for letter templates
 * Format is designed to render pixel-identically in PDF, browser preview, and MS Word (.doc)
 */
export function buildSuratHtml(
  surat: SuratKeluar,
  sekolah: PengaturanSekolah,
  guruList?: Guru[],
  siswaList?: Siswa[],
  stampOptions?: SuratStampOptions
): string {
  const tglIndo = formatTanggalIndonesia(surat.tglSurat);
  const data = surat.dataKhusus || {};
  const schoolNameIsi = formatNamaSekolahIsi(sekolah?.namaSekolah);
  const kepsek = resolveKepalaSekolahData(sekolah, guruList, surat);

  const isKepsekPlhSurat =
    surat.jenisSurat === 'surat_ijin_guru' &&
    (Boolean(data.isKepalaSekolah) ||
      /kepala\s+sekolah|^kepala\s+sd/i.test(data.jabatan || ''));

  let badanSurat = '';
  let customTtdBlock = '';

  const effectiveJenisSurat =
    data.modeInput === 'upload_dokumen' || data.isManualUpload
      ? 'surat_eksternal'
      : surat.jenisSurat;

  switch (effectiveJenisSurat) {
    case 'surat_ijin_guru': {
      const tglMulai = data.tglMulai || surat.tglSurat;
      const tglSelesai = data.tglSelesai || tglMulai;
      const isSatuHari = !data.tglSelesai || data.tglMulai === data.tglSelesai;

      const tglMulaiFormatted = formatTanggalIndonesia(tglMulai);
      const tglSelesaiFormatted = formatTanggalIndonesia(tglSelesai);
      const hariMulai = getNamaHariIndonesia(tglMulai);
      const hariSelesai = getNamaHariIndonesia(tglSelesai);

      let durasiHariCount = 1;
      if (!isSatuHari) {
        try {
          const d1 = new Date(tglMulai.split('T')[0]);
          const d2 = new Date(tglSelesai.split('T')[0]);
          const diffTime = d2.getTime() - d1.getTime();
          const days = Math.round(diffTime / (1000 * 60 * 60 * 24)) + 1;
          if (days > 1) {
            durasiHariCount = days;
          }
        } catch {}
      }

      if (isKepsekPlhSurat) {
        const plhNama = (data.plhNama || data.guruPengganti || '-').trim();
        const plhNip = (data.plhNip || '-').trim() || '-';
        const plhJabatan = (data.plhJabatan || 'Guru Kelas').trim() || 'Guru Kelas';
        const namaKepsekPemohon = (data.namaGuru || kepsek.nama || '-').trim();
        const nipKepsekPemohon = (data.nipGuru || kepsek.nip || '-').trim();
        const jabatanKepsekDisplay = formatJabatanPenandatangan(
          data.jabatan || kepsek.jabatan,
          sekolah?.namaSekolah
        );
        const alasanClean = (data.alasan || '').trim() || 'ada keperluan penting';

        const hariTanggalPlh = isSatuHari
          ? `${hariMulai ? `${hariMulai}, ` : ''}${tglMulaiFormatted}`
          : `${hariMulai ? `${hariMulai}, ` : ''}${tglMulaiFormatted} s.d. ${
              hariSelesai ? `${hariSelesai}, ` : ''
            }${tglSelesaiFormatted}`;
        const lamaKetidakhadiran = `${durasiHariCount} (${angkaTerbilangIndonesia(
          durasiHariCount
        )}) hari`;

        badanSurat = `
          <div style="text-align: center; margin-top: 6pt; margin-bottom: 12pt; line-height: 1.35;">
            <p style="margin: 0; text-align: center; font-size: 13pt; font-weight: bold; text-decoration: underline; letter-spacing: 0.4px; line-height: 1.35;">SURAT PEMBERITAHUAN DAN PENUGASAN</p>
            <p style="margin: 0; text-align: center; font-size: 13pt; font-weight: bold; text-decoration: underline; letter-spacing: 0.4px; line-height: 1.35;">PELAKSANA HARIAN KEPALA SEKOLAH</p>
            <p class="nomor-surat" style="margin: 2pt 0 0 0; text-align: center; font-size: 11pt; line-height: 1.4;">Nomor: ${surat.noSurat || '-'}</p>
          </div>

          <p style="margin: 0 0 4pt 0; text-align: left; font-size: 12pt; line-height: 1.5;">Yang bertanda tangan di bawah ini:</p>

          <table style="margin: 0 0 8pt 28pt; width: 92%; border: none; border-collapse: collapse; line-height: 1.5; font-size: 12pt;" border="0" cellpadding="0" cellspacing="0">
            <tr>
              <td style="width: 140pt; padding: 1pt 0; vertical-align: top; border: none; font-size: 12pt; line-height: 1.5;">Nama</td>
              <td style="width: 15pt; padding: 1pt 0; vertical-align: top; border: none; font-size: 12pt; line-height: 1.5;">:</td>
              <td style="padding: 1pt 0; vertical-align: top; font-weight: bold; border: none; font-size: 12pt; line-height: 1.5;">${namaKepsekPemohon}</td>
            </tr>
            <tr>
              <td style="padding: 1pt 0; vertical-align: top; border: none; font-size: 12pt; line-height: 1.5;">NIP</td>
              <td style="padding: 1pt 0; vertical-align: top; border: none; font-size: 12pt; line-height: 1.5;">:</td>
              <td style="padding: 1pt 0; vertical-align: top; border: none; font-size: 12pt; line-height: 1.5;">${nipKepsekPemohon}</td>
            </tr>
            <tr>
              <td style="padding: 1pt 0; vertical-align: top; border: none; font-size: 12pt; line-height: 1.5;">Jabatan</td>
              <td style="padding: 1pt 0; vertical-align: top; border: none; font-size: 12pt; line-height: 1.5;">:</td>
              <td style="padding: 1pt 0; vertical-align: top; border: none; font-size: 12pt; line-height: 1.5;">${jabatanKepsekDisplay}</td>
            </tr>
          </table>

          <p class="paragraf-surat" style="text-align: justify; margin: 0 0 4pt 0; line-height: 1.5; text-indent: 28pt; font-size: 12pt;">
            Dengan ini memberitahukan bahwa saya tidak dapat melaksanakan tugas di sekolah karena <strong>${alasanClean}</strong>, pada:
          </p>

          <table style="margin: 0 0 8pt 28pt; width: 92%; border: none; border-collapse: collapse; line-height: 1.5; font-size: 12pt;" border="0" cellpadding="0" cellspacing="0">
            <tr>
              <td style="width: 140pt; padding: 1pt 0; vertical-align: top; border: none; font-size: 12pt; line-height: 1.5;">Hari/Tanggal</td>
              <td style="width: 15pt; padding: 1pt 0; vertical-align: top; border: none; font-size: 12pt; line-height: 1.5;">:</td>
              <td style="padding: 1pt 0; vertical-align: top; border: none; font-size: 12pt; line-height: 1.5;">${hariTanggalPlh}</td>
            </tr>
            <tr>
              <td style="padding: 1pt 0; vertical-align: top; border: none; font-size: 12pt; line-height: 1.5;">Lama ketidakhadiran</td>
              <td style="padding: 1pt 0; vertical-align: top; border: none; font-size: 12pt; line-height: 1.5;">:</td>
              <td style="padding: 1pt 0; vertical-align: top; border: none; font-size: 12pt; line-height: 1.5;">${lamaKetidakhadiran}</td>
            </tr>
          </table>

          <p style="margin: 0 0 4pt 0; text-align: left; font-size: 12pt; line-height: 1.5;">Sehubungan dengan hal tersebut, saya menugaskan:</p>

          <table style="margin: 0 0 8pt 28pt; width: 92%; border: none; border-collapse: collapse; line-height: 1.5; font-size: 12pt;" border="0" cellpadding="0" cellspacing="0">
            <tr>
              <td style="width: 140pt; padding: 1pt 0; vertical-align: top; border: none; font-size: 12pt; line-height: 1.5;">Nama</td>
              <td style="width: 15pt; padding: 1pt 0; vertical-align: top; border: none; font-size: 12pt; line-height: 1.5;">:</td>
              <td style="padding: 1pt 0; vertical-align: top; font-weight: bold; border: none; font-size: 12pt; line-height: 1.5;">${plhNama}</td>
            </tr>
            <tr>
              <td style="padding: 1pt 0; vertical-align: top; border: none; font-size: 12pt; line-height: 1.5;">NIP/Nomor Induk</td>
              <td style="padding: 1pt 0; vertical-align: top; border: none; font-size: 12pt; line-height: 1.5;">:</td>
              <td style="padding: 1pt 0; vertical-align: top; border: none; font-size: 12pt; line-height: 1.5;">${plhNip}</td>
            </tr>
            <tr>
              <td style="padding: 1pt 0; vertical-align: top; border: none; font-size: 12pt; line-height: 1.5;">Jabatan</td>
              <td style="padding: 1pt 0; vertical-align: top; border: none; font-size: 12pt; line-height: 1.5;">:</td>
              <td style="padding: 1pt 0; vertical-align: top; border: none; font-size: 12pt; line-height: 1.5;">${plhJabatan}</td>
            </tr>
          </table>

          <p style="text-align: justify; margin: 0 0 4pt 0; line-height: 1.5; font-size: 12pt;">
            untuk melaksanakan tugas sebagai <strong>Pelaksana Harian (Plh.) Kepala Sekolah</strong> selama saya tidak dapat melaksanakan tugas.
          </p>

          <p class="paragraf-surat" style="text-align: justify; margin: 0 0 4pt 0; line-height: 1.5; text-indent: 28pt; font-size: 12pt;">
            Pelaksana Harian (Plh.) bertugas mengoordinasikan dan memastikan kegiatan pembelajaran, administrasi, serta pelayanan sekolah tetap berjalan dengan baik. Dalam hal terdapat permasalahan penting atau mendesak, Plh. wajib segera berkoordinasi dengan Kepala Sekolah sebelum mengambil keputusan.
          </p>

          <p class="paragraf-surat" style="text-align: justify; margin: 0; line-height: 1.5; text-indent: 28pt; font-size: 12pt;">
            Demikian surat pemberitahuan dan penugasan ini dibuat untuk dilaksanakan dengan penuh tanggung jawab.
          </p>
        `;

        customTtdBlock = `
          <table class="ttd-table" style="width: 100%; margin-top: 18pt; border: none; border-collapse: collapse; font-size: 12pt; line-height: 1.5;" border="0" cellpadding="0" cellspacing="0">
            <tr>
              <td style="width: 52%; border: none;">&nbsp;</td>
              <td style="width: 48%; text-align: center; vertical-align: top; border: none; font-size: 12pt; line-height: 1.5;">
                <p style="margin: 0; text-align: center; font-size: 12pt; line-height: 1.5; position: relative; z-index: 10;">${sekolah.desa || 'Pekutatan'}, ${tglIndo}</p>
                <p style="margin: 0; text-align: center; font-size: 12pt; line-height: 1.5; position: relative; z-index: 10;">${jabatanKepsekDisplay}</p>
                ${buildKepsekSignatureSpaceHtml(sekolah, stampOptions, '55pt')}
                <p style="margin: 0; font-weight: bold; text-decoration: underline; text-align: center; font-size: 12pt; line-height: 1.5; position: relative; z-index: 10;">${namaKepsekPemohon}</p>
                <p style="margin: 0; font-size: 11.5pt; text-align: center; line-height: 1.5; position: relative; z-index: 10;">NIP. ${nipKepsekPemohon}</p>
              </td>
            </tr>
          </table>
        `;
        break;
      }

      let kalimatIzin = '';
      if (isSatuHari) {
        if (hariMulai) {
          kalimatIzin = `pada hari <strong>${hariMulai}</strong>, tanggal <strong>${tglMulaiFormatted}</strong> (selama 1 hari)`;
        } else {
          kalimatIzin = `pada tanggal <strong>${tglMulaiFormatted}</strong> (selama 1 hari)`;
        }
      } else {
        let durasiText = '';
        try {
          const d1 = new Date(tglMulai.split('T')[0]);
          const d2 = new Date(tglSelesai.split('T')[0]);
          const diffTime = d2.getTime() - d1.getTime();
          const days = Math.round(diffTime / (1000 * 60 * 60 * 24)) + 1;
          if (days > 1) {
            durasiText = ` (selama ${days} hari)`;
          }
        } catch {}

        kalimatIzin = `terhitung mulai tanggal <strong>${tglMulaiFormatted}</strong> sampai dengan tanggal <strong>${tglSelesaiFormatted}</strong>${durasiText}`;
      }

      const hasGuruPengganti = Boolean(
        data.guruPengganti &&
        data.guruPengganti.trim() !== '' &&
        data.guruPengganti.trim() !== '-' &&
        !/^tidak\s*ada$/i.test(data.guruPengganti.trim()) &&
        !/^tanpa\s*guru/i.test(data.guruPengganti.trim())
      );

      badanSurat = `
        <!-- Judul Surat Paling Atas (Tanpa Perihal dan Tanpa Lampiran) -->
        <div style="text-align: center; margin-top: 4pt; margin-bottom: 14pt; line-height: 1.5;">
          <p style="margin: 0; text-align: center; font-size: 13.5pt; font-weight: bold; text-decoration: underline; letter-spacing: 0.5px; line-height: 1.5;">SURAT PERMOHONAN TIDAK MASUK SEKOLAH</p>
        </div>

        <!-- Diikuti Kepada Yth Setelahnya (Format Rapi Sisi Kanan Kertas) -->
        ${buildKepadaYthBlock({
          tujuan: `Kepala ${schoolNameIsi}`,
          tempat: 'Tempat',
          fontSize: '12pt',
        })}

        <div style="margin-top: 10pt;">
          <p style="text-align: justify; margin: 0; line-height: 1.5; font-size: 12pt;">
            Dengan hormat,
          </p>
          <p class="paragraf-surat" style="text-align: justify; margin: 0; line-height: 1.5; text-indent: 28pt; font-size: 12pt;">
            Saya yang bertanda tangan di bawah ini:
          </p>
        </div>

        <table style="margin: 6pt 0 8pt 20pt; width: 92%; border: none; border-collapse: collapse; line-height: 1.5; font-size: 12pt;" border="0" cellpadding="0" cellspacing="0">
          <tr>
            <td style="width: 145pt; padding: 1.5pt 0; vertical-align: top; border: none; font-size: 12pt; line-height: 1.5;">Nama Lengkap</td>
            <td style="width: 15pt; padding: 1.5pt 0; vertical-align: top; border: none; font-size: 12pt; line-height: 1.5;">:</td>
            <td style="padding: 1.5pt 0; vertical-align: top; font-weight: bold; border: none; font-size: 12pt; line-height: 1.5;">${data.namaGuru || '-'}</td>
          </tr>
          <tr>
            <td style="padding: 1.5pt 0; vertical-align: top; border: none; font-size: 12pt; line-height: 1.5;">NIP / NUPTK</td>
            <td style="padding: 1.5pt 0; vertical-align: top; border: none; font-size: 12pt; line-height: 1.5;">:</td>
            <td style="padding: 1.5pt 0; vertical-align: top; border: none; font-size: 12pt; line-height: 1.5;">${data.nipGuru || '-'}</td>
          </tr>
          <tr>
            <td style="padding: 1.5pt 0; vertical-align: top; border: none; font-size: 12pt; line-height: 1.5;">Pangkat / Golongan</td>
            <td style="padding: 1.5pt 0; vertical-align: top; border: none; font-size: 12pt; line-height: 1.5;">:</td>
            <td style="padding: 1.5pt 0; vertical-align: top; border: none; font-size: 12pt; line-height: 1.5;">${data.pangkatGol || '-'}</td>
          </tr>
          <tr>
            <td style="padding: 1.5pt 0; vertical-align: top; border: none; font-size: 12pt; line-height: 1.5;">Jabatan</td>
            <td style="padding: 1.5pt 0; vertical-align: top; border: none; font-size: 12pt; line-height: 1.5;">:</td>
            <td style="padding: 1.5pt 0; vertical-align: top; border: none; font-size: 12pt; line-height: 1.5;">${data.jabatan || 'Guru Kelas'}</td>
          </tr>
          <tr>
            <td style="padding: 1.5pt 0; vertical-align: top; border: none; font-size: 12pt; line-height: 1.5;">Unit Kerja</td>
            <td style="padding: 1.5pt 0; vertical-align: top; border: none; font-size: 12pt; line-height: 1.5;">:</td>
            <td style="padding: 1.5pt 0; vertical-align: top; border: none; font-size: 12pt; line-height: 1.5;">${sekolah.namaSekolah}</td>
          </tr>
        </table>

        <p class="paragraf-surat" style="text-align: justify; margin: 0; line-height: 1.5; text-indent: 28pt; font-size: 12pt;">
          Dengan ini mengajukan permohonan izin untuk tidak masuk sekolah / mengajar ${kalimatIzin} dikarenakan: ${data.alasan || surat.perihal || 'ada keperluan mendesak'}.
        </p>

        ${hasGuruPengganti ? `
        <p class="paragraf-surat" style="text-align: justify; margin: 0; line-height: 1.5; text-indent: 28pt; font-size: 12pt;">
          Terkait pelaksanaan tugas mengajar dan ketertiban peserta didik di kelas selama saya tidak masuk sekolah, telah saya koordinasikan dan diserahkan kepada rekan guru pengganti, yaitu: <strong>${data.guruPengganti.trim()}</strong>.
        </p>
        ` : ''}

        <p class="paragraf-surat" style="text-align: justify; margin: 0; line-height: 1.5; text-indent: 28pt; font-size: 12pt;">
          Demikian surat permohonan izin ini saya sampaikan dengan sesungguhnya. Atas perhatian, pengertian, dan izin yang Bapak/Ibu Kepala Sekolah berikan, saya sampaikan terima kasih.
        </p>
      `;

      // 2 Kolom TTD: Menyetujui KS di kiri, Pemohon di kanan via tabel asli agar tidak berantakan di Word
      customTtdBlock = `
        <table class="ttd-table" style="width: 100%; margin-top: 20pt; border: none; border-collapse: collapse; font-size: 12pt; line-height: 1.5;" border="0" cellpadding="0" cellspacing="0">
          <tr>
            <td style="width: 50%; text-align: center; vertical-align: top; border: none; font-size: 12pt; line-height: 1.5;">
              <p style="margin: 0; font-weight: bold; text-align: center; font-size: 12pt; line-height: 1.5; position: relative; z-index: 10;">Menyetujui,</p>
              <p style="margin: 0; text-align: center; font-size: 12pt; line-height: 1.5; position: relative; z-index: 10;">Kepala ${schoolNameIsi},</p>
              ${buildKepsekSignatureSpaceHtml(sekolah, stampOptions, '55pt')}
              <p style="margin: 0; font-weight: bold; text-decoration: underline; text-align: center; font-size: 12pt; line-height: 1.5; position: relative; z-index: 10;">${kepsek.nama}</p>
              ${kepsek.pangkat ? `<p style="margin: 0; font-size: 11pt; text-align: center; line-height: 1.5; position: relative; z-index: 10;">${kepsek.pangkat}</p>` : ''}
              <p style="margin: 0; font-size: 11pt; text-align: center; line-height: 1.5; position: relative; z-index: 10;">NIP. ${kepsek.nip}</p>
            </td>
            <td style="width: 50%; text-align: center; vertical-align: top; border: none; font-size: 12pt; line-height: 1.5;">
              <p style="margin: 0; text-align: center; font-size: 12pt; line-height: 1.5;">${sekolah.desa || 'Pekutatan'}, ${tglIndo}</p>
              <p style="margin: 0; font-weight: bold; text-align: center; font-size: 12pt; line-height: 1.5;">Pemohon,</p>
              <div style="height: 55pt;">&nbsp;</div>
              <p style="margin: 0; font-weight: bold; text-decoration: underline; text-align: center; font-size: 12pt; line-height: 1.5;">${data.namaGuru || '-'}</p>
              ${data.pangkatGol && data.pangkatGol !== '-' ? `<p style="margin: 0; font-size: 11pt; text-align: center; line-height: 1.5;">${data.pangkatGol}</p>` : ''}
              <p style="margin: 0; font-size: 11pt; text-align: center; line-height: 1.5;">${data.nipGuru && data.nipGuru !== '-' ? `NIP. ${data.nipGuru}` : ''}</p>
            </td>
          </tr>
        </table>
      `;
      break;
    }

    case 'surat_keterangan': {
      const cleanKec = (sekolah.kecamatan || 'Pekutatan').replace(/^kecamatan\s+/i, '').trim();
      const cleanKab = (sekolah.kabupaten || 'Jembrana').replace(/^kabupaten\s+/i, '').trim();
      const prov = (sekolah.provinsi || 'Bali').trim();
      const isSiswa = data.jenisSubjek === 'siswa';
      const subjekList: any[] = Array.isArray(data.subjekList) && data.subjekList.length > 0
        ? data.subjekList
        : [
            {
              nama: data.namaSubjek || '',
              nisnNip: data.nisnNip || '',
              kelasJabatan: data.kelasJabatan || '',
              tempatTglLahir: data.tempatTglLahir || '',
              namaOrtu: data.namaOrtu || '',
              alamat: data.alamat || '',
            },
          ];

      const isMulti = subjekList.length > 1;

      // FORMAT IDENTITAS: Tanpa tabel grid / border kotak sama sekali sesuai permintaan resmi kedinasan
      let subjekHtml = '';
      if (isMulti) {
        subjekHtml = `
          <p class="paragraf-surat" style="text-align: justify; margin: 0; line-height: 1.5; text-indent: 28pt; font-size: 12pt;">
            Yang bertanda tangan di bawah ini Kepala ${schoolNameIsi}, Kecamatan ${cleanKec}, Kabupaten ${cleanKab}, Provinsi ${prov}, menerangkan dengan sebenarnya bahwa nama-nama di bawah ini:
          </p>

          <div style="margin: 6pt 0 8pt 16pt;">
            ${subjekList.map((p, idx) => `
              <div style="margin-bottom: 6pt; page-break-inside: avoid;">
                <table style="width: 100%; border: none; border-collapse: collapse; line-height: 1.5;" border="0" cellpadding="0" cellspacing="0">
                  <tr>
                    <td style="width: 22pt; padding: 1pt 0; vertical-align: top; font-weight: bold; border: none; line-height: 1.5;">${idx + 1}.</td>
                    <td style="width: 145pt; padding: 1pt 0; vertical-align: top; border: none; line-height: 1.5;">Nama Lengkap</td>
                    <td style="width: 15pt; padding: 1pt 0; vertical-align: top; border: none; line-height: 1.5;">:</td>
                    <td style="padding: 1pt 0; vertical-align: top; font-weight: bold; border: none; line-height: 1.5;">${p.nama || '-'}</td>
                  </tr>
                  <tr>
                    <td style="border: none;"></td>
                    <td style="padding: 1pt 0; vertical-align: top; border: none; line-height: 1.5;">${isSiswa ? 'NISN / NIS' : 'NIP / NUPTK'}</td>
                    <td style="padding: 1pt 0; vertical-align: top; border: none; line-height: 1.5;">:</td>
                    <td style="padding: 1pt 0; vertical-align: top; border: none; line-height: 1.5;">${p.nisnNip || '-'}</td>
                  </tr>
                  ${p.tempatTglLahir ? `
                  <tr>
                    <td style="border: none;"></td>
                    <td style="padding: 1pt 0; vertical-align: top; border: none; line-height: 1.5;">Tempat, Tanggal Lahir</td>
                    <td style="padding: 1pt 0; vertical-align: top; border: none; line-height: 1.5;">:</td>
                    <td style="padding: 1pt 0; vertical-align: top; border: none; line-height: 1.5;">${p.tempatTglLahir}</td>
                  </tr>
                  ` : ''}
                  <tr>
                    <td style="border: none;"></td>
                    <td style="padding: 1pt 0; vertical-align: top; border: none; line-height: 1.5;">${isSiswa ? 'Kelas' : 'Jabatan'}</td>
                    <td style="padding: 1pt 0; vertical-align: top; border: none; line-height: 1.5;">:</td>
                    <td style="padding: 1pt 0; vertical-align: top; border: none; line-height: 1.5;">${p.kelasJabatan || '-'}</td>
                  </tr>
                  ${p.namaOrtu && p.namaOrtu !== '-' ? `
                  <tr>
                    <td style="border: none;"></td>
                    <td style="padding: 1pt 0; vertical-align: top; border: none; line-height: 1.5;">Nama Orang Tua / Wali</td>
                    <td style="padding: 1pt 0; vertical-align: top; border: none; line-height: 1.5;">:</td>
                    <td style="padding: 1pt 0; vertical-align: top; border: none; line-height: 1.5;">${p.namaOrtu}</td>
                  </tr>
                  ` : ''}
                  ${p.alamat && p.alamat !== '-' ? `
                  <tr>
                    <td style="border: none;"></td>
                    <td style="padding: 1pt 0; vertical-align: top; border: none; line-height: 1.5;">Alamat Domisili</td>
                    <td style="padding: 1pt 0; vertical-align: top; border: none; line-height: 1.5;">:</td>
                    <td style="padding: 1pt 0; vertical-align: top; border: none; line-height: 1.5;">${p.alamat}</td>
                  </tr>
                  ` : ''}
                </table>
              </div>
            `).join('')}
          </div>
        `;
      } else {
        const item = subjekList[0] || {};
        subjekHtml = `
          <p class="paragraf-surat" style="text-align: justify; margin: 0; line-height: 1.5; text-indent: 28pt; font-size: 12pt;">
            Yang bertanda tangan di bawah ini Kepala ${schoolNameIsi}, Kecamatan ${cleanKec}, Kabupaten ${cleanKab}, Provinsi ${prov}, menerangkan dengan sebenarnya bahwa:
          </p>

          <table style="margin: 6pt 0 8pt 20pt; width: 92%; border: none; border-collapse: collapse; line-height: 1.5;" border="0" cellpadding="0" cellspacing="0">
            <tr>
              <td style="width: 155pt; padding: 1pt 0; vertical-align: top; border: none; line-height: 1.5;">Nama Lengkap</td>
              <td style="width: 15pt; padding: 1pt 0; vertical-align: top; border: none; line-height: 1.5;">:</td>
              <td style="padding: 1pt 0; vertical-align: top; font-weight: bold; border: none; line-height: 1.5;">${item.nama || '-'}</td>
            </tr>
            <tr>
              <td style="padding: 1pt 0; vertical-align: top; border: none; line-height: 1.5;">${isSiswa ? 'NISN / NIS' : 'NIP / NUPTK'}</td>
              <td style="padding: 1pt 0; vertical-align: top; border: none; line-height: 1.5;">:</td>
              <td style="padding: 1pt 0; vertical-align: top; border: none; line-height: 1.5;">${item.nisnNip || '-'}</td>
            </tr>
            ${item.tempatTglLahir ? `
            <tr>
              <td style="padding: 1pt 0; vertical-align: top; border: none; line-height: 1.5;">Tempat, Tanggal Lahir</td>
              <td style="padding: 1pt 0; vertical-align: top; border: none; line-height: 1.5;">:</td>
              <td style="padding: 1pt 0; vertical-align: top; border: none; line-height: 1.5;">${item.tempatTglLahir}</td>
            </tr>
            ` : ''}
            <tr>
              <td style="padding: 1pt 0; vertical-align: top; border: none; line-height: 1.5;">${isSiswa ? 'Kelas' : 'Jabatan'}</td>
              <td style="padding: 1pt 0; vertical-align: top; border: none; line-height: 1.5;">:</td>
              <td style="padding: 1pt 0; vertical-align: top; border: none; line-height: 1.5;">${item.kelasJabatan || '-'}</td>
            </tr>
            ${item.namaOrtu && item.namaOrtu !== '-' ? `
            <tr>
              <td style="padding: 1pt 0; vertical-align: top; border: none; line-height: 1.5;">Nama Orang Tua / Wali</td>
              <td style="padding: 1pt 0; vertical-align: top; border: none; line-height: 1.5;">:</td>
              <td style="padding: 1pt 0; vertical-align: top; border: none; line-height: 1.5;">${item.namaOrtu}</td>
            </tr>
            ` : ''}
            ${item.alamat && item.alamat !== '-' ? `
            <tr>
              <td style="padding: 1pt 0; vertical-align: top; border: none; line-height: 1.5;">Alamat Domisili</td>
              <td style="padding: 1pt 0; vertical-align: top; border: none; line-height: 1.5;">:</td>
              <td style="padding: 1pt 0; vertical-align: top; border: none; line-height: 1.5;">${item.alamat}</td>
            </tr>
            ` : ''}
          </table>
        `;
      }

      const defaultIntiSurat = `Adalah benar ${isMulti ? (isSiswa ? 'peserta didik yang terdaftar aktif' : 'pendidik / tenaga kependidikan aktif') : (isSiswa ? 'peserta didik yang terdaftar aktif' : 'pendidik / tenaga kependidikan aktif')} pada ${schoolNameIsi} Tahun Ajaran 2026/2027 dan berkelakuan baik serta mentaati segala tata tertib sekolah.`;
      const rawIntiSurat = (data.intiSurat || '').trim() || defaultIntiSurat;

      const intiSuratHtml = formatParagrafSuratHtml(rawIntiSurat, { fontSize: '12pt' });

      badanSurat = `
        <div style="text-align: center; margin: 10pt 0 12pt 0; line-height: 1.5;">
          <p style="margin: 0; text-align: center; font-size: 12pt; font-weight: bold; text-decoration: underline; line-height: 1.5;">SURAT KETERANGAN</p>
          <p class="nomor-surat" style="margin: 0; text-align: center; font-size: 11pt; line-height: 1.5;">Nomor: ${surat.noSurat}</p>
        </div>

        ${subjekHtml}

        ${intiSuratHtml}

        ${data.keperluan ? `
        <p class="paragraf-surat" style="text-align: justify; margin: 0; line-height: 1.5; text-indent: 28pt; font-size: 12pt;">
          Surat keterangan ini diberikan kepada yang bersangkutan untuk keperluan: <strong>${data.keperluan}</strong>.
        </p>
        ` : ''}

        <p class="paragraf-surat" style="text-align: justify; margin: 0; line-height: 1.5; text-indent: 28pt; font-size: 12pt;">
          Demikian surat keterangan ini kami buat dengan sebenarnya agar dapat dipergunakan sebagaimana mestinya oleh yang berkepentingan.
        </p>
      `;
      break;
    }

    case 'surat_undangan': {
      const kataPengantarRaw = data.kataPengantar || 'Dengan hormat,\nSehubungan dengan rencana pelaksanaan kegiatan dan evaluasi program pembelajaran sekolah, dengan ini kami mengharap kehadiran Bapak/Ibu/Saudara pada pertemuan dinas yang akan dilaksanakan pada:';
      const kataPengantarFull = /^\s*dengan\s+hormat/i.test(stripRichTags(kataPengantarRaw))
        ? kataPengantarRaw
        : `Dengan hormat,\n${kataPengantarRaw}`;
      const kataPengantarHtml = formatParagrafSuratHtml(kataPengantarFull, {
        fontSize: '12pt',
        treatFirstLineSalutation: true,
      });
      const kalimatPenutupHtml = formatParagrafSuratHtml(
        data.kalimatPenutup || 'Mengingat sangat pentingnya acara tersebut di atas, kami sangat mengharapkan kehadiran Bapak/Ibu tepat pada waktunya. Atas perhatian dan kerja samanya kami ucapkan terima kasih.',
        { fontSize: '12pt' }
      );

      const rawTujuanList: string[] = Array.isArray(data.tujuanList) && data.tujuanList.length > 0
        ? data.tujuanList.filter((t: string) => t && t.trim().length > 0)
        : (surat.tujuan ? [surat.tujuan] : []);

      const headerUndanganHtml = buildHeaderNomorDanKepadaHtml({
        noSurat: surat.noSurat,
        lampiran: '-',
        perihal: surat.perihal,
        tempatSurat: sekolah.desa || 'Pekutatan',
        tglIndo,
        tujuan: surat.tujuan || 'Dewan Guru SDN 1 Pekutatan',
        tujuanList: rawTujuanList,
        tempatTujuan: 'Tempat',
        fontSize: '12pt',
      });

      const rawAgendaItems: string[] = Array.isArray(data.agendaList)
        ? data.agendaList.filter((a: string) => stripRichTags(String(a)).trim().length > 0)
        : stripRichTags(data.acara).trim().length > 0
          ? (() => {
              const lines = String(data.acara)
                .split(/\r?\n/)
                .map((l) => l.trim())
                .filter((l) => stripRichTags(l).trim().length > 0);
              if (lines.length > 1 && lines.every((l) => /^\d+[\.\)]\s+/.test(stripRichTags(l).trim()))) {
                return lines.map((l) => l.replace(/^\d+[\.\)]\s+/, '').trim());
              }
              return [String(data.acara)];
            })()
          : [];

      const agendaRowHtml =
        rawAgendaItems.length === 1
          ? `
          <tr>
            <td style="padding: 1pt 0; vertical-align: top; border: none; line-height: 1.5;">Acara / Agenda</td>
            <td style="padding: 1pt 0; vertical-align: top; border: none; line-height: 1.5;">:</td>
            <td style="padding: 1pt 0; vertical-align: top; font-weight: bold; border: none; line-height: 1.5;">${rawAgendaItems[0]}</td>
          </tr>
          `
          : rawAgendaItems.length > 1
            ? `
          <tr>
            <td style="padding: 1pt 0; vertical-align: top; border: none; line-height: 1.5;">Acara / Agenda</td>
            <td style="padding: 1pt 0; vertical-align: top; border: none; line-height: 1.5;">:</td>
            <td style="padding: 1pt 0; vertical-align: top; font-weight: bold; border: none; line-height: 1.5;">
              <table style="width: 100%; border: none; border-collapse: collapse; margin: 0; padding: 0; font-size: 12pt; line-height: 1.5;" border="0" cellpadding="0" cellspacing="0">
                ${rawAgendaItems
                  .map(
                    (ag, idx) => `
                  <tr>
                    <td style="width: 18pt; padding: 0; vertical-align: top; font-weight: bold; border: none; line-height: 1.5;">${idx + 1}.</td>
                    <td style="padding: 0; vertical-align: top; font-weight: bold; border: none; line-height: 1.5;">${ag}</td>
                  </tr>
                `
                  )
                  .join('')}
              </table>
            </td>
          </tr>
          `
            : '';

      badanSurat = `
        ${headerUndanganHtml}

        ${kataPengantarHtml}

        <table style="margin: 6pt 0 8pt 28pt; width: 90%; border: none; border-collapse: collapse; line-height: 1.5; font-size: 12pt;" border="0" cellpadding="0" cellspacing="0">
          <tr>
            <td style="width: 140pt; padding: 1pt 0; vertical-align: top; border: none; line-height: 1.5;">Hari / Tanggal</td>
            <td style="width: 15pt; padding: 1pt 0; vertical-align: top; border: none; line-height: 1.5;">:</td>
            <td style="padding: 1pt 0; vertical-align: top; font-weight: bold; border: none; line-height: 1.5;">${data.hariTanggal || '-'}</td>
          </tr>
          <tr>
            <td style="padding: 1pt 0; vertical-align: top; border: none; line-height: 1.5;">Waktu</td>
            <td style="padding: 1pt 0; vertical-align: top; border: none; line-height: 1.5;">:</td>
            <td style="padding: 1pt 0; vertical-align: top; border: none; line-height: 1.5;">${data.waktu || '09.00 WITA - Selesai'}</td>
          </tr>
          <tr>
            <td style="padding: 1pt 0; vertical-align: top; border: none; line-height: 1.5;">Tempat</td>
            <td style="padding: 1pt 0; vertical-align: top; border: none; line-height: 1.5;">:</td>
            <td style="padding: 1pt 0; vertical-align: top; border: none; line-height: 1.5;">${data.tempat || 'Ruang Pertemuan SDN 1 Pekutatan'}</td>
          </tr>
          ${agendaRowHtml}
        </table>

        ${data.catatanTambahan ? formatParagrafSuratHtml(`Catatan: ${data.catatanTambahan}`, { fontSize: '12pt', italic: true }) : ''}

        ${kalimatPenutupHtml}
      `;
      break;
    }

    case 'surat_keputusan': {
      const diktumItems: Array<{ label: string; isi: string }> = Array.isArray(data.diktumList) && data.diktumList.length > 0
        ? data.diktumList
        : [
            { label: 'Kesatu', isi: data.memutuskan || 'Menugaskan dan memberlakukan keputusan ini sebagaimana terlampir.' },
            { label: 'Kedua', isi: 'Segala biaya yang timbul akibat pelaksanaan keputusan ini dibebankan pada anggaran yang sesuai.' },
            { label: 'Ketiga', isi: 'Keputusan ini berlaku sejak tanggal ditetapkan, dengan ketentuan apabila terdapat kekeliruan di kemudian hari akan diadakan perbaikan sebagaimana mestinya.' },
          ];

      const menimbangHtml = formatSkKonsideranHtml(
        data.menimbangList,
        data.menimbang || 'Bahwa demi kelancaran dan ketertiban administrasi serta mutu pendidikan di SDN 1 Pekutatan, dipandang perlu menetapkan keputusan ini.',
        'alphabet'
      );

      const mengingatHtml = formatSkKonsideranHtml(
        data.mengingatList,
        data.mengingat || '1. Undang-Undang Nomor 20 Tahun 2003 tentang Sistem Pendidikan Nasional;\n2. Permendagri Nomor 83 Tahun 2022 tentang Kode Klasifikasi Arsip;\n3. Program Kerja SDN 1 Pekutatan Tahun Ajaran 2026/2027.',
        'number'
      );

      const memperhatikanHtml = formatSkKonsideranHtml(
        data.memperhatikanList,
        data.memperhatikan,
        'number'
      );

      badanSurat = `
        <div style="text-align: center; margin: 10pt 0 12pt 0; font-family: 'Bookman Old Style', 'Bookman', 'URW Bookman L', serif; line-height: 1.5;">
          <p style="margin: 0; text-align: center; font-size: 12pt; font-weight: bold; text-decoration: underline; letter-spacing: 0.3px; line-height: 1.5;">KEPUTUSAN KEPALA ${(schoolNameIsi || 'SEKOLAH DASAR NEGERI 1 PEKUTATAN').toUpperCase()}</p>
          <p class="nomor-sk" style="margin: 0; text-align: center; font-size: 11pt; font-family: 'Bookman Old Style', 'Bookman', 'URW Bookman L', serif; font-weight: normal; line-height: 1.5;">Nomor: ${surat.noSurat}</p>
          ${data.adaLampiran && data.lampiranKeterangan ? `
            <p class="lampiran-keterangan-sk" style="margin: 0; text-align: center; font-size: 10pt; font-family: 'Bookman Old Style', serif; font-style: italic; color: #334155; line-height: 1.5;">
              Lampiran: ${data.lampiranKeterangan}
            </p>
          ` : ''}
          <div style="margin: 6pt 0 0 0;">
            <p style="margin: 0; text-align: center; font-size: 12pt; font-weight: bold; text-transform: uppercase; line-height: 1.5;">
              TENTANG<br>${data.tentang || surat.perihal}
            </p>
          </div>
        </div>

        <div style="margin: 8pt 0;">
          <p style="margin: 0; text-align: center; font-weight: bold; font-size: 12pt; line-height: 1.5;">
            KEPALA ${(schoolNameIsi || 'SEKOLAH DASAR NEGERI 1 PEKUTATAN').toUpperCase()},
          </p>
        </div>

        <table style="width: 100%; margin-bottom: 8pt; border: none; border-collapse: collapse; line-height: 1.5; font-size: 12pt;" border="0" cellpadding="0" cellspacing="0">
          <tr>
            <td style="width: 100pt; font-weight: bold; vertical-align: top; padding: 1.5pt 0; border: none; font-size: 12pt; line-height: 1.5;">Menimbang</td>
            <td style="width: 14pt; vertical-align: top; padding: 1.5pt 0; border: none; font-size: 12pt; line-height: 1.5;">:</td>
            <td style="vertical-align: top; padding: 1.5pt 0; border: none; line-height: 1.5;">${menimbangHtml}</td>
          </tr>
          <tr>
            <td style="font-weight: bold; vertical-align: top; padding: 1.5pt 0; border: none; font-size: 12pt; line-height: 1.5;">Mengingat</td>
            <td style="vertical-align: top; padding: 1.5pt 0; border: none; font-size: 12pt; line-height: 1.5;">:</td>
            <td style="vertical-align: top; padding: 1.5pt 0; border: none; line-height: 1.5;">${mengingatHtml}</td>
          </tr>
          ${memperhatikanHtml ? `
          <tr>
            <td style="font-weight: bold; vertical-align: top; padding: 1.5pt 0; border: none; font-size: 12pt; line-height: 1.5;">Memperhatikan</td>
            <td style="vertical-align: top; padding: 1.5pt 0; border: none; font-size: 12pt; line-height: 1.5;">:</td>
            <td style="vertical-align: top; padding: 1.5pt 0; border: none; line-height: 1.5;">${memperhatikanHtml}</td>
          </tr>
          ` : ''}
        </table>

        <div style="text-align: center; font-weight: bold; font-size: 12pt; margin: 10pt 0; line-height: 1.5;">
          MEMUTUSKAN:
        </div>

        <table style="width: 100%; margin-bottom: 10pt; border: none; border-collapse: collapse; line-height: 1.5; font-size: 12pt;" border="0" cellpadding="0" cellspacing="0">
          <tr>
            <td style="width: 100pt; font-weight: bold; vertical-align: top; padding: 1.5pt 0; border: none; font-size: 12pt; line-height: 1.5;">Menetapkan</td>
            <td style="width: 14pt; vertical-align: top; padding: 1.5pt 0; border: none; font-size: 12pt; line-height: 1.5;">:</td>
            <td style="text-align: justify; font-weight: bold; vertical-align: top; padding: 1.5pt 0; border: none; font-size: 12pt; line-height: 1.5;">
              ${data.tentang || surat.perihal}
            </td>
          </tr>
          ${diktumItems.map((d, idx) => `
            <tr>
              <td style="font-weight: bold; vertical-align: top; padding: 1.5pt 0; border: none; font-size: 12pt; line-height: 1.5;">${formatDiktumLabel(d.label, idx)}</td>
              <td style="vertical-align: top; padding: 1.5pt 0; border: none; font-size: 12pt; line-height: 1.5;">:</td>
              <td style="text-align: justify; vertical-align: top; padding: 1.5pt 0; border: none; white-space: pre-line; font-size: 12pt; line-height: 1.5;">${d.isi}</td>
            </tr>
          `).join('')}
        </table>

        <!-- Tempat dan Tanggal Penetapan SK (Sejajar di sisi kanan atas TTD) -->
        <table style="width: 100%; margin-top: 10pt; border: none; border-collapse: collapse; font-size: 12pt; line-height: 1.5;" border="0" cellpadding="0" cellspacing="0">
          <tr>
            <td style="width: 52%; border: none;">&nbsp;</td>
            <td style="width: 48%; border: none; vertical-align: top;">
              <table style="border: none; border-collapse: collapse; width: 100%; font-size: 12pt; line-height: 1.5;" border="0" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="width: 85pt; padding: 1pt 0; border: none; font-size: 12pt; line-height: 1.5;">Ditetapkan di</td>
                  <td style="width: 12pt; padding: 1pt 0; border: none; font-size: 12pt; line-height: 1.5;">:</td>
                  <td style="padding: 1pt 0; border: none; font-size: 12pt; font-weight: 500; line-height: 1.5;">${sekolah.desa || 'Pekutatan'}</td>
                </tr>
                <tr>
                  <td style="padding: 1pt 0; border: none; font-size: 12pt; line-height: 1.5;">Pada tanggal</td>
                  <td style="padding: 1pt 0; border: none; font-size: 12pt; line-height: 1.5;">:</td>
                  <td style="padding: 1pt 0; border: none; font-size: 12pt; font-weight: 500; line-height: 1.5;">${tglIndo}</td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      `;
      break;
    }

    case 'surat_tugas': {
      const tipePenerima = data.tipePenerima || (Array.isArray(data.siswaDitugaskan) && data.siswaDitugaskan.length > 0 ? 'siswa' : 'guru');
      const isSiswa = tipePenerima === 'siswa';
      const pegawaiList = data.pegawaiDitugaskan || [];
      const siswaListTugas = data.siswaDitugaskan || [];
      const formatPembuka = data.formatPembuka || (data.dasarTugas ? 'dasar' : 'ttd_kepsek');
      const isTtdKepsek = formatPembuka === 'ttd_kepsek';

      const cleanKec = (sekolah.kecamatan || 'Pekutatan').replace(/^kecamatan\s+/i, '').trim();
      const cleanKab = (sekolah.kabupaten || 'Jembrana').replace(/^kabupaten\s+/i, '').trim();
      const prov = (sekolah.provinsi || 'Bali').trim();
      const schoolName = schoolNameIsi;

      const pembukaHtml = isTtdKepsek ? `
        <p class="paragraf-surat" style="text-align: justify; margin: 0; line-height: 1.5; text-indent: 28pt; font-size: 12pt;">
          Yang bertanda tangan dibawah ini Kepala ${schoolName}, Kecamatan ${cleanKec}, Kabupaten ${cleanKab}-${prov} menugaskan kepada :
        </p>
      ` : `
        <table style="width: 100%; margin-bottom: 8pt; border: none; border-collapse: collapse; line-height: 1.5; font-size: 12pt;" border="0" cellpadding="0" cellspacing="0">
          <tr>
            <td style="width: 80pt; vertical-align: top; border: none; font-weight: bold; font-size: 12pt; line-height: 1.5;">Dasar</td>
            <td style="width: 15pt; vertical-align: top; border: none; font-size: 12pt; line-height: 1.5;">:</td>
            <td style="text-align: justify; vertical-align: top; border: none; font-size: 12pt; line-height: 1.5;">${data.dasarTugas || 'Surat Edaran / Program Kerja Dinas Pendidikan Kepemudaan dan Olahraga Kab. Jembrana.'}</td>
          </tr>
        </table>

        <div style="text-align: center; font-weight: bold; font-size: 12pt; margin: 8pt 0; line-height: 1.5;">
          MEMERINTAHKAN:
        </div>

        <div style="margin: 0 0 4pt 0;">
          <p style="margin: 0; font-weight: bold; font-size: 12pt; line-height: 1.5;">Kepada:</p>
        </div>
      `;

      let penerimaHtml = '';
      const isTableFormat = (isSiswa && siswaListTugas.length > 3) || (!isSiswa && pegawaiList.length > 3);

      if (isSiswa) {
        if (siswaListTugas.length > 3) {
          // Lebih dari 3 siswa: format tabel proporsional 100% pas margin (Nama diperbesar maks 2 baris, NISN & Kelas diperkecil)
          penerimaHtml = `
            <table style="width: 100%; max-width: 100%; border-collapse: collapse; font-size: 10pt; margin-top: 4pt; margin-bottom: 6pt; table-layout: fixed; box-sizing: border-box; line-height: 1.5;" border="1" cellpadding="4" cellspacing="0">
              <colgroup>
                <col style="width: 5%;">
                <col style="width: 45%;">
                <col style="width: 16%;">
                <col style="width: 10%;">
                <col style="width: 24%;">
              </colgroup>
              <thead>
                <tr style="background: #f8fafc; text-align: center; font-weight: bold; font-size: 9.5pt;">
                  <th style="width: 5%; border: 1px solid #000; padding: 4pt 2pt; text-align: center; box-sizing: border-box;">No</th>
                  <th style="width: 45%; border: 1px solid #000; padding: 4pt 6pt; text-align: left; box-sizing: border-box;">Nama Siswa</th>
                  <th style="width: 16%; border: 1px solid #000; padding: 4pt 2pt; text-align: center; box-sizing: border-box;">NISN / NIS</th>
                  <th style="width: 10%; border: 1px solid #000; padding: 4pt 2pt; text-align: center; box-sizing: border-box;">Kelas</th>
                  <th style="width: 24%; border: 1px solid #000; padding: 4pt 5pt; text-align: left; box-sizing: border-box;">Asal Sekolah</th>
                </tr>
              </thead>
              <tbody>
                ${siswaListTugas.map((s: any, idx: number) => `
                  <tr>
                    <td style="border: 1px solid #000; padding: 4pt 2pt; text-align: center; vertical-align: middle; box-sizing: border-box;">${idx + 1}.</td>
                    <td style="border: 1px solid #000; padding: 4pt 6pt; vertical-align: middle; font-weight: 600; font-size: 10pt; line-height: 1.5; word-wrap: break-word; overflow-wrap: break-word; word-break: normal; box-sizing: border-box;">${s.nama || '-'}</td>
                    <td style="border: 1px solid #000; padding: 4pt 2pt; vertical-align: middle; text-align: center; font-size: 9pt; white-space: nowrap; box-sizing: border-box;">${s.nisn || s.nis || '-'}</td>
                    <td style="border: 1px solid #000; padding: 4pt 2pt; vertical-align: middle; text-align: center; font-size: 9pt; white-space: nowrap; box-sizing: border-box;">${s.kelas || '-'}</td>
                    <td style="border: 1px solid #000; padding: 4pt 5pt; vertical-align: middle; font-size: 9pt; line-height: 1.5; word-wrap: break-word; overflow-wrap: break-word; word-break: normal; box-sizing: border-box;">${s.sekolah || schoolName}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          `;
        } else if (siswaListTugas.length > 0) {
          // 1 - 3 siswa: format perincian baris
          penerimaHtml = siswaListTugas.map((s: any, idx: number) => `
            <div style="margin-bottom: 6pt; page-break-inside: avoid;">
              <table style="width: 100%; border: none; border-collapse: collapse; line-height: 1.5; font-size: 12pt;" border="0" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="width: 22pt; vertical-align: top; border: none; padding: 1.5pt 0;">${siswaListTugas.length > 1 ? `${idx + 1}.` : ''}</td>
                  <td style="width: 135pt; vertical-align: top; border: none; padding: 1.5pt 0;">Nama Siswa</td>
                  <td style="width: 15pt; vertical-align: top; border: none; padding: 1.5pt 0;">:</td>
                  <td style="vertical-align: top; font-weight: bold; border: none; padding: 1.5pt 0;">${s.nama || '-'}</td>
                </tr>
                <tr>
                  <td style="border: none;"></td>
                  <td style="vertical-align: top; border: none; padding: 1.5pt 0;">NISN / NIS</td>
                  <td style="vertical-align: top; border: none; padding: 1.5pt 0;">:</td>
                  <td style="vertical-align: top; border: none; padding: 1.5pt 0;">${s.nisn || s.nis || '-'}</td>
                </tr>
                <tr>
                  <td style="border: none;"></td>
                  <td style="vertical-align: top; border: none; padding: 1.5pt 0;">Kelas</td>
                  <td style="vertical-align: top; border: none; padding: 1.5pt 0;">:</td>
                  <td style="vertical-align: top; border: none; padding: 1.5pt 0;">${s.kelas || '-'}</td>
                </tr>
                <tr>
                  <td style="border: none;"></td>
                  <td style="vertical-align: top; border: none; padding: 1.5pt 0;">Asal Sekolah</td>
                  <td style="vertical-align: top; border: none; padding: 1.5pt 0;">:</td>
                  <td style="vertical-align: top; border: none; padding: 1.5pt 0;">${s.sekolah || schoolName}</td>
                </tr>
              </table>
            </div>
          `).join('');
        } else {
          penerimaHtml = `
            <table style="width: 100%; border: none; border-collapse: collapse; line-height: 1.5; font-size: 12pt;" border="0" cellpadding="0" cellspacing="0">
              <tr>
                <td style="width: 22pt; vertical-align: top; border: none; padding: 1.5pt 0;">1.</td>
                <td style="width: 135pt; vertical-align: top; border: none; padding: 1.5pt 0;">Nama Siswa</td>
                <td style="width: 15pt; vertical-align: top; border: none; padding: 1.5pt 0;">:</td>
                <td style="vertical-align: top; font-weight: bold; border: none; padding: 1.5pt 0;">${surat.tujuan || '-'}</td>
              </tr>
              <tr>
                <td style="border: none;"></td>
                <td style="vertical-align: top; border: none; padding: 1.5pt 0;">NISN / NIS</td>
                <td style="vertical-align: top; border: none; padding: 1.5pt 0;">:</td>
                <td style="vertical-align: top; border: none; padding: 1.5pt 0;">-</td>
              </tr>
              <tr>
                <td style="border: none;"></td>
                <td style="vertical-align: top; border: none; padding: 1.5pt 0;">Kelas</td>
                <td style="vertical-align: top; border: none; padding: 1.5pt 0;">:</td>
                <td style="vertical-align: top; border: none; padding: 1.5pt 0;">-</td>
              </tr>
              <tr>
                <td style="border: none;"></td>
                <td style="vertical-align: top; border: none; padding: 1.5pt 0;">Asal Sekolah</td>
                <td style="vertical-align: top; border: none; padding: 1.5pt 0;">:</td>
                <td style="vertical-align: top; border: none; padding: 1.5pt 0;">${schoolName}</td>
              </tr>
            </table>
          `;
        }
      } else {
        // Penerima Guru / Pegawai
        if (pegawaiList.length > 3) {
          // Lebih dari 3 guru: format tabel proporsional 100% pas margin (Nama diperbesar maks 2 baris)
          penerimaHtml = `
            <table style="width: 100%; max-width: 100%; border-collapse: collapse; font-size: 10pt; margin-top: 4pt; margin-bottom: 6pt; table-layout: fixed; box-sizing: border-box; line-height: 1.5;" border="1" cellpadding="4" cellspacing="0">
              <colgroup>
                <col style="width: 5%;">
                <col style="width: 41%;">
                <col style="width: 20%;">
                <col style="width: 14%;">
                <col style="width: 20%;">
              </colgroup>
              <thead>
                <tr style="background: #f8fafc; text-align: center; font-weight: bold; font-size: 9.5pt;">
                  <th style="width: 5%; border: 1px solid #000; padding: 4pt 2pt; text-align: center; box-sizing: border-box;">No</th>
                  <th style="width: 41%; border: 1px solid #000; padding: 4pt 6pt; text-align: left; box-sizing: border-box;">Nama</th>
                  <th style="width: 20%; border: 1px solid #000; padding: 4pt 2pt; text-align: center; box-sizing: border-box;">NIP / NIPPPK</th>
                  <th style="width: 14%; border: 1px solid #000; padding: 4pt 2pt; text-align: center; box-sizing: border-box;">Pangkat / Gol</th>
                  <th style="width: 20%; border: 1px solid #000; padding: 4pt 5pt; text-align: left; box-sizing: border-box;">Jabatan</th>
                </tr>
              </thead>
              <tbody>
                ${pegawaiList.map((p: any, idx: number) => `
                  <tr>
                    <td style="border: 1px solid #000; padding: 4pt 2pt; text-align: center; vertical-align: middle; box-sizing: border-box;">${idx + 1}.</td>
                    <td style="border: 1px solid #000; padding: 4pt 6pt; vertical-align: middle; font-weight: 600; font-size: 10pt; line-height: 1.5; word-wrap: break-word; overflow-wrap: break-word; word-break: normal; box-sizing: border-box;">${p.nama || '-'}</td>
                    <td style="border: 1px solid #000; padding: 4pt 2pt; vertical-align: middle; text-align: center; font-size: 9pt; line-height: 1.5; box-sizing: border-box;">${p.nip || p.nipppk || '-'}</td>
                    <td style="border: 1px solid #000; padding: 4pt 2pt; vertical-align: middle; text-align: center; font-size: 9pt; line-height: 1.5; box-sizing: border-box;">${p.pangkatGol || p.pangkat || '-'}</td>
                    <td style="border: 1px solid #000; padding: 4pt 5pt; vertical-align: middle; font-size: 9pt; line-height: 1.5; word-wrap: break-word; overflow-wrap: break-word; word-break: normal; box-sizing: border-box;">${p.jabatan || 'Guru ' + schoolName}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          `;
        } else if (pegawaiList.length > 0) {
          penerimaHtml = pegawaiList.map((p: any, idx: number) => `
            <div style="margin-bottom: 6pt; page-break-inside: avoid;">
              <table style="width: 100%; border: none; border-collapse: collapse; line-height: 1.5; font-size: 12pt;" border="0" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="width: 22pt; vertical-align: top; border: none; padding: 1.5pt 0;">${pegawaiList.length > 1 ? `${idx + 1}.` : ''}</td>
                  <td style="width: 135pt; vertical-align: top; border: none; padding: 1.5pt 0;">Nama</td>
                  <td style="width: 15pt; vertical-align: top; border: none; padding: 1.5pt 0;">:</td>
                  <td style="vertical-align: top; font-weight: bold; border: none; padding: 1.5pt 0;">${p.nama || '-'}</td>
                </tr>
                <tr>
                  <td style="border: none;"></td>
                  <td style="vertical-align: top; border: none; padding: 1.5pt 0;">NIP / NIPPPK</td>
                  <td style="vertical-align: top; border: none; padding: 1.5pt 0;">:</td>
                  <td style="vertical-align: top; border: none; padding: 1.5pt 0;">${p.nip || p.nipppk || '-'}</td>
                </tr>
                <tr>
                  <td style="border: none;"></td>
                  <td style="vertical-align: top; border: none; padding: 1.5pt 0;">Pangkat / Golongan</td>
                  <td style="vertical-align: top; border: none; padding: 1.5pt 0;">:</td>
                  <td style="vertical-align: top; border: none; padding: 1.5pt 0;">${p.pangkatGol || p.pangkat || '-'}</td>
                </tr>
                <tr>
                  <td style="border: none;"></td>
                  <td style="vertical-align: top; border: none; padding: 1.5pt 0;">Jabatan</td>
                  <td style="vertical-align: top; border: none; padding: 1.5pt 0;">:</td>
                  <td style="vertical-align: top; border: none; padding: 1.5pt 0;">${p.jabatan || 'Guru ' + schoolName}</td>
                </tr>
              </table>
            </div>
          `).join('');
        } else {
          penerimaHtml = `
            <table style="width: 100%; border: none; border-collapse: collapse; line-height: 1.5; font-size: 12pt;" border="0" cellpadding="0" cellspacing="0">
              <tr>
                <td style="width: 22pt; vertical-align: top; border: none; padding: 1.5pt 0;">1.</td>
                <td style="width: 135pt; vertical-align: top; border: none; padding: 1.5pt 0;">Nama</td>
                <td style="width: 15pt; vertical-align: top; border: none; padding: 1.5pt 0;">:</td>
                <td style="vertical-align: top; font-weight: bold; border: none; padding: 1.5pt 0;">${surat.tujuan || '-'}</td>
              </tr>
              <tr>
                <td style="border: none;"></td>
                <td style="vertical-align: top; border: none; padding: 1.5pt 0;">NIP / NIPPPK</td>
                <td style="vertical-align: top; border: none; padding: 1.5pt 0;">:</td>
                <td style="vertical-align: top; border: none; padding: 1.5pt 0;">-</td>
              </tr>
              <tr>
                <td style="border: none;"></td>
                <td style="vertical-align: top; border: none; padding: 1.5pt 0;">Pangkat / Golongan</td>
                <td style="vertical-align: top; border: none; padding: 1.5pt 0;">:</td>
                <td style="vertical-align: top; border: none; padding: 1.5pt 0;">-</td>
              </tr>
              <tr>
                <td style="border: none;"></td>
                <td style="vertical-align: top; border: none; padding: 1.5pt 0;">Jabatan</td>
                <td style="vertical-align: top; border: none; padding: 1.5pt 0;">:</td>
                <td style="vertical-align: top; border: none; padding: 1.5pt 0;">Guru ${schoolName}</td>
              </tr>
            </table>
          `;
        }
      }

      badanSurat = `
        <div style="text-align: center; margin: 10pt 0 12pt 0; line-height: 1.5;">
          <p style="margin: 0; text-align: center; font-size: 12pt; font-weight: bold; text-decoration: underline; line-height: 1.5;">SURAT PERINTAH TUGAS</p>
          <p class="nomor-surat" style="margin: 0; text-align: center; font-size: 11pt; line-height: 1.5;">Nomor: ${surat.noSurat}</p>
        </div>

        ${pembukaHtml}

        <div style="${isTableFormat ? 'margin: 6pt 0 8pt 0; width: 100%; box-sizing: border-box;' : 'margin: 6pt 0 8pt 16pt;'}">
          ${penerimaHtml}
        </div>

        <div style="margin: 0 0 4pt 0;">
          <p style="margin: 0; font-weight: bold; line-height: 1.5;">Untuk:</p>
        </div>

        <table style="margin: 0 0 8pt 16pt; width: calc(100% - 16pt); border: none; border-collapse: collapse; line-height: 1.5; box-sizing: border-box;" border="0" cellpadding="0" cellspacing="0">
          <tr>
            <td style="width: 20pt; vertical-align: top; border: none; padding: 1.5pt 0;">1.</td>
            <td style="text-align: justify; vertical-align: top; border: none; padding: 1.5pt 0;">
              Melaksanakan tugas: ${data.tujuanTugas || surat.perihal}
            </td>
          </tr>
          <tr>
            <td style="vertical-align: top; border: none; padding: 1.5pt 0;">2.</td>
            <td style="vertical-align: top; border: none; padding: 1.5pt 0;">
              Tempat pelaksanaan: ${data.tempatTugas || '-'}
            </td>
          </tr>
          <tr>
            <td style="vertical-align: top; border: none; padding: 1.5pt 0;">3.</td>
            <td style="vertical-align: top; border: none; padding: 1.5pt 0;">
              Waktu pelaksanaan: ${data.tglMulai ? formatTanggalIndonesia(data.tglMulai) : tglIndo}${data.tglSelesai && data.tglSelesai !== data.tglMulai ? ` s.d. ${formatTanggalIndonesia(data.tglSelesai)}` : ''}${data.waktu ? ` (${data.waktu})` : ''}
            </td>
          </tr>
          ${!isSiswa ? `
          <tr>
            <td style="vertical-align: top; border: none; padding: 1.5pt 0;">4.</td>
            <td style="text-align: justify; vertical-align: top; border: none; padding: 1.5pt 0;">
              Melaporkan hasil pelaksanaan tugas kepada atasan langsung setelah kegiatan selesai.
            </td>
          </tr>
          ` : ''}
        </table>

        <p class="paragraf-surat" style="text-align: justify; margin: 0; line-height: 1.5; text-indent: 28pt; font-size: 12pt;">
          ${isSiswa
            ? 'Demikian surat perintah tugas ini diberikan kepada siswa yang bersangkutan untuk dilaksanakan dengan sebaik-baiknya dan penuh rasa tanggung jawab.'
            : 'Demikian surat perintah tugas ini dibuat untuk dilaksanakan dengan sebaik-baiknya dan penuh rasa tanggung jawab.'}
        </p>
      `;
      break;
    }

    case 'surat_pengantar': {
      const subJenis = data.subJenisPengantar || 'dokumen';
      const cleanKec = (sekolah.kecamatan || 'Pekutatan').replace(/^kecamatan\s+/i, '').trim();
      const cleanKab = (sekolah.kabupaten || 'Jembrana').replace(/^kabupaten\s+/i, '').trim();
      const schoolName = schoolNameIsi;
      const kepsekNama = kepsek.nama;
      const kepsekNip = kepsek.nip;
      const pangkatKepsek = kepsek.pangkat;

      if (subJenis === 'dokumen') {
        const daftarDokumen: any[] = Array.isArray(data.daftarDokumen) && data.daftarDokumen.length > 0
          ? data.daftarDokumen
          : [{
              uraian: data.uraian || surat.perihal || 'Berkas Pengajuan Beasiswa S2 Guru a.n\n1. SITI SWAIBATUN, S.Pd.\nNIP. 19860203 201001 2 011',
              jumlah: data.jumlah || '1 bendel',
              keterangan: data.keterangan || 'Disampaikan dengan hormat sebagai permohonan dan atas perhatiannya disampaikan terima kasih',
            }];

        const tempatTujuan = data.tempatTujuan || 'Tempat';
        const tembusanRaw = data.tembusan !== undefined ? data.tembusan : '1. Yang bersangkutan\n2. Arsip';
        const tembusanLines = typeof tembusanRaw === 'string'
          ? tembusanRaw.split('\n').map((l: string) => l.trim()).filter(Boolean)
          : Array.isArray(tembusanRaw) ? tembusanRaw : [];

        let tembusanHtml = '';
        if (tembusanLines.length > 0) {
          tembusanHtml = `
            <div style="text-align: left; font-size: 10pt; line-height: 1.5; margin-top: 4pt;">
              <p style="margin: 0; font-weight: bold; text-decoration: underline; font-size: 10pt; line-height: 1.5;">Tembusan disampaikan kepada Yth.:</p>
              <div style="margin: 2pt 0 0 2pt;">
                ${tembusanLines.map((line: string, idx: number) => {
                  const clean = line.replace(/^[0-9]+[\.\)]\s*/, '');
                  return `<p style="margin: 0; font-size: 10pt; text-align: left; line-height: 1.5;">${idx + 1}. ${clean}</p>`;
                }).join('')}
              </div>
            </div>
          `;
        }

        badanSurat = `
          <!-- 1. Tujuan Surat: Sisi Kanan Kertas (berlawanan) dengan format rapi -->
          ${buildKepadaYthBlock({
            tujuan: surat.tujuan || 'Kepala Dinas Pendidikan Kepemudaan dan Olahraga',
            instansi: data.tujuanInstansi,
            tempat: tempatTujuan,
            tujuanList: Array.isArray(data.tujuanList) ? data.tujuanList : undefined,
            fontSize: '11.5pt',
          })}

          <!-- 2. Judul Naskah Dinas: Surat Pengantar dan Nomor Surat di tengah -->
          <div style="text-align: center; margin: 10pt 0 12pt 0; line-height: 1.5;">
            <p style="margin: 0; text-align: center; font-size: 12.5pt; font-weight: bold; text-decoration: underline; letter-spacing: 0.5px; line-height: 1.5;">SURAT PENGANTAR</p>
            <p class="nomor-surat" style="margin: 0; text-align: center; font-size: 11pt; line-height: 1.5;">Nomor: ${surat.noSurat}</p>
          </div>

          ${(() => {
            const pengantarRaw = String(data.kalimatPengantar || '').trim();
            const pengantarFull = pengantarRaw
              ? (/^\s*dengan\s+hormat/i.test(stripRichTags(pengantarRaw)) ? pengantarRaw : `Dengan hormat,\n${pengantarRaw}`)
              : 'Dengan hormat,';
            return formatParagrafSuratHtml(pengantarFull, {
              fontSize: '11.5pt',
              treatFirstLineSalutation: true,
            });
          })()}

          <!-- 3. Inti Surat: Tabel Kolom No, Uraian, Jumlah, Keterangan -->
          <table style="width: 100%; border-collapse: collapse; font-size: 11pt; margin: 6pt 0 10pt 0; line-height: 1.5;" border="1" cellpadding="6" cellspacing="0">
            <thead>
              <tr style="text-align: center; font-weight: bold;">
                <th style="width: 32pt; border: 1px solid #000; padding: 6pt 4pt; text-align: center;">No</th>
                <th style="border: 1px solid #000; padding: 6pt 8pt; text-align: center;">Uraian</th>
                <th style="width: 95pt; border: 1px solid #000; padding: 6pt 6pt; text-align: center;">Jumlah</th>
                <th style="width: 165pt; border: 1px solid #000; padding: 6pt 6pt; text-align: center;">Keterangan</th>
              </tr>
            </thead>
            <tbody>
              ${daftarDokumen.map((doc: any, idx: number) => {
                const rawUraian = doc.uraian || doc.namaBerkas || surat.perihal || 'Berkas Pengajuan Kedinasan';
                const uraianHtml = richTextToInlineHtml(rawUraian);
                const rawKet = doc.keterangan || 'Disampaikan dengan hormat sebagai permohonan dan atas perhatiannya disampaikan terima kasih';
                const ketHtml = richTextToInlineHtml(rawKet);
                return `
                  <tr>
                    <td style="border: 1px solid #000; padding: 6pt 4pt; text-align: center; vertical-align: top; line-height: 1.5;">${idx + 1}.</td>
                    <td style="border: 1px solid #000; padding: 6pt 8pt; vertical-align: top; text-align: left; line-height: 1.5;">${uraianHtml}</td>
                    <td style="border: 1px solid #000; padding: 6pt 6pt; vertical-align: top; text-align: center; line-height: 1.5;">${doc.jumlah || '1 bendel'}</td>
                    <td style="border: 1px solid #000; padding: 6pt 8pt; vertical-align: top; text-align: left; line-height: 1.5;">${ketHtml}</td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        `;

        // Tanda Tangan: Sisi kiri memuat Tembusan (di-enter ke bawah agar tidak sejajar dengan awal kolom TTD), Sisi kanan memuat TTD Kepala Sekolah
        customTtdBlock = `
          <table class="ttd-table" style="width: 100%; margin-top: 20pt; border: none; border-collapse: collapse; line-height: 1.5;" border="0" cellpadding="0" cellspacing="0">
            <tr>
              <!-- Sisi kiri kertas: Tembusan di-enter ke bawah agar tidak sejajar dengan kolom TTD -->
              <td style="width: 52%; vertical-align: bottom; border: none; padding-right: 14pt; padding-bottom: 2pt;">
                <div style="height: 55pt;">&nbsp;</div>
                ${tembusanHtml}
              </td>
              <!-- Sisi kanan kertas: TTD Kepala Sekolah -->
              <td style="width: 48%; vertical-align: top; text-align: center; border: none; padding-left: 8pt; line-height: 1.5;">
                <p style="margin: 0; text-align: center; font-size: 11.5pt; line-height: 1.5; position: relative; z-index: 10;">${sekolah.desa || 'Pekutatan'}, ${tglIndo}</p>
                <p style="margin: 0; font-weight: bold; text-align: center; font-size: 11.5pt; line-height: 1.5; position: relative; z-index: 10;">Kepala Sekolah,</p>
                ${buildKepsekSignatureSpaceHtml(sekolah, stampOptions, '50pt')}
                <p style="margin: 0; font-weight: bold; text-decoration: underline; text-align: center; font-size: 11.5pt; line-height: 1.5; position: relative; z-index: 10;">${kepsekNama}</p>
                ${pangkatKepsek ? `<p style="margin: 0; font-size: 10.5pt; text-align: center; line-height: 1.5; position: relative; z-index: 10;">${pangkatKepsek}</p>` : ''}
                <p style="margin: 0; font-size: 10.5pt; text-align: center; line-height: 1.5; position: relative; z-index: 10;">NIP. ${kepsekNip}</p>
              </td>
            </tr>
          </table>
        `;
      } else if (subJenis === 'siswa') {
        const daftarSiswa: any[] = Array.isArray(data.daftarSiswa) && data.daftarSiswa.length > 0
          ? data.daftarSiswa
          : [{ nama: surat.tujuan || 'Siswa Berprestasi', nisn: '-', jk: 'L', kelas: 'Kelas IV', keterangan: 'Peserta Lomba' }];

        badanSurat = `
          <!-- 1. Tujuan Surat: Sisi Kanan Kertas (berlawanan) dengan format rapi -->
          ${buildKepadaYthBlock({
            tujuan: surat.tujuan || 'Panitia Pelaksana Kegiatan',
            instansi: data.tujuanInstansi,
            tempat: 'Tempat',
            tujuanList: Array.isArray(data.tujuanList) ? data.tujuanList : undefined,
            fontSize: '11.5pt',
          })}

          <!-- 2. Judul Naskah Dinas: Surat Pengantar dan Nomor Surat di tengah -->
          <div style="text-align: center; margin: 10pt 0 12pt 0; line-height: 1.5;">
            <p style="margin: 0; text-align: center; font-size: 13pt; font-weight: bold; text-decoration: underline; letter-spacing: 0.5px; line-height: 1.5;">SURAT PENGANTAR</p>
            <p class="nomor-surat" style="margin: 0; text-align: center; font-size: 11pt; line-height: 1.5;">Nomor: ${surat.noSurat}</p>
          </div>

          <p style="text-align: justify; margin: 0; mso-margin-top-alt: 0pt; mso-margin-bottom-alt: 0pt; line-height: 1.5; font-size: 12pt;">
            Dengan hormat,
          </p>
          <p class="paragraf-surat" style="text-align: justify; margin: 0; line-height: 1.5; text-indent: 28pt; font-size: 12pt;">
            Yang bertanda tangan dibawah ini Kepala ${schoolName}, Kecamatan ${cleanKec}, Kabupaten ${cleanKab} dengan ini menerangkan dan mengantarkan bahwa peserta didik di bawah ini:
          </p>

          <table style="width: 100%; border-collapse: collapse; font-size: 11pt; margin: 6pt 0 8pt 0; line-height: 1.5;" border="1" cellpadding="4" cellspacing="0">
            <thead>
              <tr style="background: #f8fafc; text-align: center; font-weight: bold;">
                <th style="width: 25pt; border: 1px solid #000; padding: 4pt 2pt; text-align: center;">No</th>
                <th style="border: 1px solid #000; padding: 4pt 6pt; text-align: left;">Nama Peserta Didik</th>
                <th style="width: 85pt; border: 1px solid #000; padding: 4pt; text-align: center;">NIS / NISN</th>
                <th style="width: 35pt; border: 1px solid #000; padding: 4pt; text-align: center;">L/P</th>
                <th style="width: 45pt; border: 1px solid #000; padding: 4pt; text-align: center;">Kelas</th>
                <th style="width: 125pt; border: 1px solid #000; padding: 4pt 6pt; text-align: left;">Cabang / Keterangan</th>
              </tr>
            </thead>
            <tbody>
              ${daftarSiswa.map((s: any, idx: number) => `
                <tr>
                  <td style="border: 1px solid #000; padding: 4pt 2pt; text-align: center; vertical-align: top;">${idx + 1}.</td>
                  <td style="border: 1px solid #000; padding: 4pt 6pt; vertical-align: top; font-weight: 600;">${s.nama || '-'}</td>
                  <td style="border: 1px solid #000; padding: 4pt; vertical-align: top; text-align: center;">${s.nisn || s.nis || '-'}</td>
                  <td style="border: 1px solid #000; padding: 4pt; vertical-align: top; text-align: center;">${s.jk || '-'}</td>
                  <td style="border: 1px solid #000; padding: 4pt; vertical-align: top; text-align: center;">${s.kelas || '-'}</td>
                  <td style="border: 1px solid #000; padding: 4pt 6pt; vertical-align: top;">${s.keterangan || '-'}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>

          <table style="width: 100%; border: none; border-collapse: collapse; line-height: 1.5; font-size: 12pt; margin: 4pt 0 8pt 0;" border="0" cellpadding="0" cellspacing="0">
            <tr>
              <td style="width: 135pt; vertical-align: top; border: none; padding: 1.5pt 0;">Untuk Kegiatan</td>
              <td style="width: 15pt; vertical-align: top; border: none; padding: 1.5pt 0;">:</td>
              <td style="vertical-align: top; font-weight: bold; border: none; padding: 1.5pt 0;">${data.keperluan || surat.perihal}</td>
            </tr>
            ${data.tempatKegiatan ? `
            <tr>
              <td style="vertical-align: top; border: none; padding: 1.5pt 0;">Tempat Pelaksanaan</td>
              <td style="vertical-align: top; border: none; padding: 1.5pt 0;">:</td>
              <td style="vertical-align: top; border: none; padding: 1.5pt 0;">${data.tempatKegiatan}</td>
            </tr>
            ` : ''}
            ${data.tglKegiatan ? `
            <tr>
              <td style="vertical-align: top; border: none; padding: 1.5pt 0;">Waktu / Tanggal</td>
              <td style="vertical-align: top; border: none; padding: 1.5pt 0;">:</td>
              <td style="vertical-align: top; border: none; padding: 1.5pt 0;">${formatTanggalIndonesia(data.tglKegiatan)}</td>
            </tr>
            ` : ''}
            ${data.guruPendamping ? `
            <tr>
              <td style="vertical-align: top; border: none; padding: 1.5pt 0;">Guru Pendamping</td>
              <td style="vertical-align: top; border: none; padding: 1.5pt 0;">:</td>
              <td style="vertical-align: top; font-weight: bold; border: none; padding: 1.5pt 0;">${data.guruPendamping}</td>
            </tr>
            ` : ''}
          </table>

          <p class="paragraf-surat" style="text-align: justify; margin: 0; line-height: 1.5; text-indent: 28pt; font-size: 12pt;">
            Demikian surat pengantar ini kami sampaikan, atas perhatian dan kerja sama yang baik kami ucapkan terima kasih.
          </p>
        `;
      } else {
        // subJenis === 'ptk'
        const daftarPtk: any[] = Array.isArray(data.daftarPtk) && data.daftarPtk.length > 0
          ? data.daftarPtk
          : [{ nama: surat.tujuan || 'Dewan Guru SDN 1 Pekutatan', nip: '-', pangkatGol: '-', jabatan: 'Guru', berkasKeterangan: '1 Berkas Lengkap' }];

        badanSurat = `
          <!-- 1. Tujuan Surat: Sisi Kanan Kertas (berlawanan) dengan format rapi -->
          ${buildKepadaYthBlock({
            tujuan: surat.tujuan || 'Kepala Dinas Pendidikan Kepemudaan dan Olahraga Kab. Jembrana',
            instansi: data.tujuanInstansi,
            tempat: 'Tempat',
            tujuanList: Array.isArray(data.tujuanList) ? data.tujuanList : undefined,
            fontSize: '11.5pt',
          })}

          <!-- 2. Judul Naskah Dinas: Surat Pengantar dan Nomor Surat di tengah -->
          <div style="text-align: center; margin: 10pt 0 12pt 0; line-height: 1.5;">
            <p style="margin: 0; text-align: center; font-size: 13pt; font-weight: bold; text-decoration: underline; letter-spacing: 0.5px; line-height: 1.5;">SURAT PENGANTAR</p>
            <p class="nomor-surat" style="margin: 0; text-align: center; font-size: 11pt; line-height: 1.5;">Nomor: ${surat.noSurat}</p>
          </div>

          <p style="text-align: justify; margin: 0; mso-margin-top-alt: 0pt; mso-margin-bottom-alt: 0pt; line-height: 1.5; font-size: 12pt;">
            Dengan hormat,
          </p>
          <p class="paragraf-surat" style="text-align: justify; margin: 0; line-height: 1.5; text-indent: 28pt; font-size: 12pt;">
            Bersama ini kami sampaikan dengan hormat berkas usulan Pendidik dan Tenaga Kependidikan (PTK) ${schoolName}, Kecamatan ${cleanKec}, Kabupaten ${cleanKab} sebagaimana daftar di bawah ini:
          </p>

          <table style="width: 100%; border-collapse: collapse; font-size: 11pt; margin: 6pt 0 8pt 0; line-height: 1.5;" border="1" cellpadding="4" cellspacing="0">
            <thead>
              <tr style="background: #f8fafc; text-align: center; font-weight: bold;">
                <th style="width: 25pt; border: 1px solid #000; padding: 4pt 2pt; text-align: center;">No</th>
                <th style="border: 1px solid #000; padding: 4pt 6pt; text-align: left;">Nama Lengkap & Gelar</th>
                <th style="width: 110pt; border: 1px solid #000; padding: 4pt; text-align: left;">NIP / NIPPPK</th>
                <th style="width: 90pt; border: 1px solid #000; padding: 4pt; text-align: left;">Pangkat / Gol</th>
                <th style="width: 95pt; border: 1px solid #000; padding: 4pt; text-align: left;">Jabatan</th>
                <th style="width: 110pt; border: 1px solid #000; padding: 4pt 6pt; text-align: left;">Kelengkapan Berkas</th>
              </tr>
            </thead>
            <tbody>
              ${daftarPtk.map((p: any, idx: number) => `
                <tr>
                  <td style="border: 1px solid #000; padding: 4pt 2pt; text-align: center; vertical-align: top;">${idx + 1}.</td>
                  <td style="border: 1px solid #000; padding: 4pt 6pt; vertical-align: top; font-weight: 600;">${p.nama || '-'}</td>
                  <td style="border: 1px solid #000; padding: 4pt; vertical-align: top;">${p.nip || '-'}</td>
                  <td style="border: 1px solid #000; padding: 4pt; vertical-align: top;">${p.pangkatGol || '-'}</td>
                  <td style="border: 1px solid #000; padding: 4pt; vertical-align: top;">${p.jabatan || 'Guru ' + schoolName}</td>
                  <td style="border: 1px solid #000; padding: 4pt 6pt; vertical-align: top;">${p.berkasKeterangan || '1 Berkas Lengkap'}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>

          <p class="paragraf-surat" style="text-align: justify; margin: 0; line-height: 1.5; text-indent: 28pt; font-size: 12pt;">
            Untuk keperluan: <strong>${data.keperluan || surat.perihal}</strong>.
          </p>

          <p class="paragraf-surat" style="text-align: justify; margin: 0; line-height: 1.5; text-indent: 28pt; font-size: 12pt;">
            Berkas usulan tersebut telah kami periksa kelengkapan administrasinya dan disampaikan dengan hormat untuk dapat diproses lebih lanjut sesuai dengan ketentuan yang berlaku.
          </p>

          <p class="paragraf-surat" style="text-align: justify; margin: 0; line-height: 1.5; text-indent: 28pt; font-size: 12pt;">
            Demikian surat pengantar ini kami buat dengan sebenarnya, atas perhatian dan kerja samanya kami ucapkan terima kasih.
          </p>
        `;
      }
      break;
    }

    case 'surat_rekomendasi': {
      const subJenis = data.subJenisRekomendasi || 'siswa';
      const cleanKec = (sekolah.kecamatan || 'Pekutatan').replace(/^kecamatan\s+/i, '').trim();
      const cleanKab = (sekolah.kabupaten || 'Jembrana').replace(/^kabupaten\s+/i, '').trim();
      const prov = (sekolah.provinsi || 'Bali').trim();
      const schoolName = schoolNameIsi;

      if (subJenis === 'siswa') {
        const rawDaftar = Array.isArray(data.daftarSiswa) && data.daftarSiswa.length > 0
          ? data.daftarSiswa
          : data.nama
          ? [{
              id: '1',
              nama: data.nama,
              nisn: data.nisn || '-',
              kelas: data.kelas || '-',
              tempatTglLahir: data.tempatTglLahir || '-',
              namaOrtu: data.namaOrtu || '-',
              alamat: data.alamat || '-',
            }]
          : [];

        const isMulti = rawDaftar.length > 1;
        const useTable = rawDaftar.length > 3;
        const singleSiswa = rawDaftar[0] || {
          nama: data.nama || '-',
          nisn: data.nisn || '-',
          kelas: data.kelas || '-',
          tempatTglLahir: data.tempatTglLahir || '-',
          namaOrtu: data.namaOrtu || '-',
          alamat: data.alamat || '-',
        };

        const hasPertimbangan = Boolean(data.dasarPertimbangan && data.dasarPertimbangan.trim());
        const catatanHtml = hasPertimbangan
          ? formatParagrafSuratHtml(data.dasarPertimbangan.trim(), { fontSize: '12pt' })
          : '';

        let subjekContentHtml = '';
        if (useTable) {
          // Format tabel bergaris HANYA jika siswa lebih dari 3 orang
          subjekContentHtml = `
            <table style="width: 100%; border-collapse: collapse; margin: 6pt 0 8pt 0; font-size: 11pt; line-height: 1.5;" border="1" cellpadding="5" cellspacing="0">
              <thead>
                <tr style="background-color: #f1f5f9; font-weight: bold; text-align: center;">
                  <th style="width: 24pt; border: 1px solid #334155; padding: 5pt 3pt; text-align: center;">No</th>
                  <th style="border: 1px solid #334155; padding: 5pt 6pt; text-align: left;">Nama Lengkap Siswa</th>
                  <th style="width: 85pt; border: 1px solid #334155; padding: 5pt 4pt; text-align: center;">NISN / NIS</th>
                  <th style="width: 60pt; border: 1px solid #334155; padding: 5pt 4pt; text-align: center;">Kelas</th>
                  <th style="border: 1px solid #334155; padding: 5pt 6pt; text-align: left;">Tempat, Tgl Lahir</th>
                  <th style="border: 1px solid #334155; padding: 5pt 6pt; text-align: left;">Nama Orang Tua / Wali</th>
                </tr>
              </thead>
              <tbody>
                ${rawDaftar
                  .map(
                    (s: any, idx: number) => `
                  <tr>
                    <td style="border: 1px solid #334155; padding: 4.5pt 3pt; text-align: center; vertical-align: top;">${idx + 1}.</td>
                    <td style="border: 1px solid #334155; padding: 4.5pt 6pt; vertical-align: top; font-weight: bold;">${s.nama || '-'}</td>
                    <td style="border: 1px solid #334155; padding: 4.5pt 4pt; vertical-align: top; text-align: center;">${s.nisn || '-'}</td>
                    <td style="border: 1px solid #334155; padding: 4.5pt 4pt; vertical-align: top; text-align: center;">${s.kelas || '-'}</td>
                    <td style="border: 1px solid #334155; padding: 4.5pt 6pt; vertical-align: top;">${s.tempatTglLahir || '-'}</td>
                    <td style="border: 1px solid #334155; padding: 4.5pt 6pt; vertical-align: top;">${s.namaOrtu || '-'}</td>
                  </tr>
                `
                  )
                  .join('')}
              </tbody>
            </table>
          `;
        } else if (isMulti) {
          // Format vertikal bernomor (1 s.d. 3 siswa) TANPA tabel border kotak
          subjekContentHtml = `
            <div style="margin: 6pt 0 8pt 16pt;">
              ${rawDaftar.map((s: any, idx: number) => `
                <div style="margin-bottom: 6pt; page-break-inside: avoid;">
                  <table style="width: 100%; border: none; border-collapse: collapse; line-height: 1.5; font-size: 12pt;" border="0" cellpadding="0" cellspacing="0">
                    <tr>
                      <td style="width: 22pt; vertical-align: top; border: none; padding: 1.5pt 0; font-weight: bold;">${idx + 1}.</td>
                      <td style="width: 140pt; vertical-align: top; border: none; padding: 1.5pt 0;">Nama Lengkap</td>
                      <td style="width: 15pt; vertical-align: top; border: none; padding: 1.5pt 0;">:</td>
                      <td style="vertical-align: top; font-weight: bold; border: none; padding: 1.5pt 0;">${s.nama || '-'}</td>
                    </tr>
                    <tr>
                      <td style="border: none;"></td>
                      <td style="vertical-align: top; border: none; padding: 1.5pt 0;">NISN / NIS</td>
                      <td style="vertical-align: top; border: none; padding: 1.5pt 0;">:</td>
                      <td style="vertical-align: top; border: none; padding: 1.5pt 0;">${s.nisn || '-'}</td>
                    </tr>
                    ${s.tempatTglLahir ? `
                    <tr>
                      <td style="border: none;"></td>
                      <td style="vertical-align: top; border: none; padding: 1.5pt 0;">Tempat, Tanggal Lahir</td>
                      <td style="vertical-align: top; border: none; padding: 1.5pt 0;">:</td>
                      <td style="vertical-align: top; border: none; padding: 1.5pt 0;">${s.tempatTglLahir}</td>
                    </tr>
                    ` : ''}
                    <tr>
                      <td style="border: none;"></td>
                      <td style="vertical-align: top; border: none; padding: 1.5pt 0;">Kelas</td>
                      <td style="vertical-align: top; border: none; padding: 1.5pt 0;">:</td>
                      <td style="vertical-align: top; border: none; padding: 1.5pt 0;">${s.kelas || '-'}</td>
                    </tr>
                    ${s.namaOrtu && s.namaOrtu.trim() && s.namaOrtu !== '-' ? `
                    <tr>
                      <td style="border: none;"></td>
                      <td style="vertical-align: top; border: none; padding: 1.5pt 0;">Nama Orang Tua / Wali</td>
                      <td style="vertical-align: top; border: none; padding: 1.5pt 0;">:</td>
                      <td style="vertical-align: top; border: none; padding: 1.5pt 0;">${s.namaOrtu}</td>
                    </tr>
                    ` : ''}
                    ${s.alamat && s.alamat.trim() && s.alamat !== '-' ? `
                    <tr>
                      <td style="border: none;"></td>
                      <td style="vertical-align: top; border: none; padding: 1.5pt 0;">Alamat Domisili</td>
                      <td style="vertical-align: top; border: none; padding: 1.5pt 0;">:</td>
                      <td style="vertical-align: top; border: none; padding: 1.5pt 0;">${s.alamat}</td>
                    </tr>
                    ` : ''}
                  </table>
                </div>
              `).join('')}
            </div>
          `;
        } else {
          // Format tunggal vertikal (1 orang siswa)
          subjekContentHtml = `
            <div style="margin: 6pt 0 8pt 16pt;">
              <table style="width: 100%; border: none; border-collapse: collapse; line-height: 1.5; font-size: 12pt;" border="0" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="width: 140pt; vertical-align: top; border: none; padding: 1.5pt 0;">Nama Lengkap</td>
                  <td style="width: 15pt; vertical-align: top; border: none; padding: 1.5pt 0;">:</td>
                  <td style="vertical-align: top; font-weight: bold; border: none; padding: 1.5pt 0;">${singleSiswa.nama || '-'}</td>
                </tr>
                <tr>
                  <td style="vertical-align: top; border: none; padding: 1.5pt 0;">NISN / NIS</td>
                  <td style="vertical-align: top; border: none; padding: 1.5pt 0;">:</td>
                  <td style="vertical-align: top; border: none; padding: 1.5pt 0;">${singleSiswa.nisn || '-'}</td>
                </tr>
                <tr>
                  <td style="vertical-align: top; border: none; padding: 1.5pt 0;">Tempat, Tanggal Lahir</td>
                  <td style="vertical-align: top; border: none; padding: 1.5pt 0;">:</td>
                  <td style="vertical-align: top; border: none; padding: 1.5pt 0;">${singleSiswa.tempatTglLahir || '-'}</td>
                </tr>
                <tr>
                  <td style="vertical-align: top; border: none; padding: 1.5pt 0;">Kelas</td>
                  <td style="vertical-align: top; border: none; padding: 1.5pt 0;">:</td>
                  <td style="vertical-align: top; border: none; padding: 1.5pt 0;">${singleSiswa.kelas || '-'}</td>
                </tr>
                <tr>
                  <td style="vertical-align: top; border: none; padding: 1.5pt 0;">Nama Orang Tua / Wali</td>
                  <td style="vertical-align: top; border: none; padding: 1.5pt 0;">:</td>
                  <td style="vertical-align: top; border: none; padding: 1.5pt 0;">${singleSiswa.namaOrtu || '-'}</td>
                </tr>
                ${singleSiswa.alamat && singleSiswa.alamat.trim() ? `
                <tr>
                  <td style="vertical-align: top; border: none; padding: 1.5pt 0;">Alamat</td>
                  <td style="vertical-align: top; border: none; padding: 1.5pt 0;">:</td>
                  <td style="vertical-align: top; border: none; padding: 1.5pt 0;">${singleSiswa.alamat}</td>
                </tr>
                ` : ''}
              </table>
            </div>
          `;
        }

        const pembukaSiswa = isMulti
          ? `Yang bertanda tangan dibawah ini Kepala ${schoolName}, Kecamatan ${cleanKec}, Kabupaten ${cleanKab}-${prov}, dengan ini menerangkan bahwa nama-nama peserta didik di bawah ini:`
          : `Yang bertanda tangan dibawah ini Kepala ${schoolName}, Kecamatan ${cleanKec}, Kabupaten ${cleanKab}-${prov}, dengan ini menerangkan bahwa:`;

        const peruntukanTeks = isMulti
          ? `Dengan ini memberikan <strong>REKOMENDASI</strong> kepada peserta didik tersebut di atas untuk:`
          : `Dengan ini memberikan <strong>REKOMENDASI</strong> kepada peserta didik tersebut di atas untuk:`;

        badanSurat = `
          <div style="text-align: center; margin: 10pt 0 12pt 0; line-height: 1.5;">
            <p style="margin: 0; text-align: center; font-size: 13pt; font-weight: bold; text-decoration: underline; letter-spacing: 0.5px; line-height: 1.5;">SURAT REKOMENDASI</p>
            <p class="nomor-surat" style="margin: 0; text-align: center; font-size: 11pt; line-height: 1.5;">Nomor: ${surat.noSurat}</p>
          </div>

          <p class="paragraf-surat" style="text-align: justify; margin: 0; line-height: 1.5; text-indent: 28pt; font-size: 12pt;">
            ${pembukaSiswa}
          </p>

          ${subjekContentHtml}

          <p class="paragraf-surat" style="text-align: justify; margin: 0; line-height: 1.5; text-indent: 28pt; font-size: 12pt;">
            ${peruntukanTeks}
          </p>

          <div style="margin: 4pt 0 6pt ${useTable ? '0' : '28pt'}; padding: 6pt 12pt; background-color: #f8fafc; border-left: 3px solid #1e293b; line-height: 1.5;">
            <p style="margin: 0; font-size: 12pt; font-weight: bold; line-height: 1.5;">
              ${data.keperluanRekomendasi || surat.perihal}
            </p>
          </div>
          ${catatanHtml}
          <p class="paragraf-surat" style="text-align: justify; margin: 0; line-height: 1.5; text-indent: 28pt; font-size: 12pt;">
            Demikian surat rekomendasi ini dibuat dengan sebenarnya dengan penuh rasa tanggung jawab agar dapat dipergunakan sebagaimana mestinya.
          </p>
        `;
      } else {
        // subJenis === 'ptk'
        const rawDaftarPtk = Array.isArray(data.daftarPtk) && data.daftarPtk.length > 0
          ? data.daftarPtk
          : data.nama
          ? [{
              id: '1',
              nama: data.nama,
              nip: data.nip || '-',
              nuptk: data.nuptk || '-',
              pangkatGol: data.pangkatGol || '-',
              jabatan: data.jabatan || 'Guru SDN 1 Pekutatan',
              unitKerja: data.unitKerja || schoolName,
            }]
          : [];

        const isMultiPtk = rawDaftarPtk.length > 1;
        const useTablePtk = rawDaftarPtk.length > 3;
        const singlePtk = rawDaftarPtk[0] || {
          nama: data.nama || '-',
          nip: data.nip || '-',
          nuptk: data.nuptk || '-',
          pangkatGol: data.pangkatGol || '-',
          jabatan: data.jabatan || 'Guru SDN 1 Pekutatan',
          unitKerja: data.unitKerja || schoolName,
        };

        const hasPertimbangan = Boolean(data.dasarPertimbangan && data.dasarPertimbangan.trim());
        const catatanHtml = hasPertimbangan
          ? formatParagrafSuratHtml(data.dasarPertimbangan.trim(), { fontSize: '12pt' })
          : '';

        let subjekContentHtml = '';
        if (useTablePtk) {
          // Format tabel bergaris HANYA jika PTK lebih dari 3 orang
          subjekContentHtml = `
            <table style="width: 100%; border-collapse: collapse; margin: 6pt 0 8pt 0; font-size: 11pt; line-height: 1.5;" border="1" cellpadding="5" cellspacing="0">
              <thead>
                <tr style="background-color: #f1f5f9; font-weight: bold; text-align: center;">
                  <th style="width: 24pt; border: 1px solid #334155; padding: 5pt 3pt; text-align: center;">No</th>
                  <th style="border: 1px solid #334155; padding: 5pt 6pt; text-align: left;">Nama Lengkap & Gelar</th>
                  <th style="width: 100pt; border: 1px solid #334155; padding: 5pt 4pt; text-align: center;">NIP / NIPPPK</th>
                  <th style="width: 75pt; border: 1px solid #334155; padding: 5pt 4pt; text-align: center;">Pangkat / Gol</th>
                  <th style="border: 1px solid #334155; padding: 5pt 6pt; text-align: left;">Jabatan</th>
                  <th style="border: 1px solid #334155; padding: 5pt 6pt; text-align: left;">Unit Kerja</th>
                </tr>
              </thead>
              <tbody>
                ${rawDaftarPtk
                  .map(
                    (p: any, idx: number) => `
                  <tr>
                    <td style="border: 1px solid #334155; padding: 4.5pt 3pt; text-align: center; vertical-align: top;">${idx + 1}.</td>
                    <td style="border: 1px solid #334155; padding: 4.5pt 6pt; vertical-align: top; font-weight: bold;">${p.nama || '-'}</td>
                    <td style="border: 1px solid #334155; padding: 4.5pt 4pt; vertical-align: top; text-align: center;">${p.nip || '-'}</td>
                    <td style="border: 1px solid #334155; padding: 4.5pt 4pt; vertical-align: top; text-align: center;">${p.pangkatGol || '-'}</td>
                    <td style="border: 1px solid #334155; padding: 4.5pt 6pt; vertical-align: top;">${p.jabatan || 'Guru SDN 1 Pekutatan'}</td>
                    <td style="border: 1px solid #334155; padding: 4.5pt 6pt; vertical-align: top;">${p.unitKerja || schoolName}</td>
                  </tr>
                `
                  )
                  .join('')}
              </tbody>
            </table>
          `;
        } else if (isMultiPtk) {
          // Format vertikal bernomor (1 s.d. 3 PTK) TANPA tabel border kotak
          subjekContentHtml = `
            <div style="margin: 6pt 0 8pt 16pt;">
              ${rawDaftarPtk.map((p: any, idx: number) => `
                <div style="margin-bottom: 6pt; page-break-inside: avoid;">
                  <table style="width: 100%; border: none; border-collapse: collapse; line-height: 1.5; font-size: 12pt;" border="0" cellpadding="0" cellspacing="0">
                    <tr>
                      <td style="width: 22pt; vertical-align: top; border: none; padding: 1.5pt 0; font-weight: bold;">${idx + 1}.</td>
                      <td style="width: 140pt; vertical-align: top; border: none; padding: 1.5pt 0;">Nama Lengkap & Gelar</td>
                      <td style="width: 15pt; vertical-align: top; border: none; padding: 1.5pt 0;">:</td>
                      <td style="vertical-align: top; font-weight: bold; border: none; padding: 1.5pt 0;">${p.nama || '-'}</td>
                    </tr>
                    <tr>
                      <td style="border: none;"></td>
                      <td style="vertical-align: top; border: none; padding: 1.5pt 0;">NIP / NIPPPK</td>
                      <td style="vertical-align: top; border: none; padding: 1.5pt 0;">:</td>
                      <td style="vertical-align: top; border: none; padding: 1.5pt 0;">${p.nip || '-'}</td>
                    </tr>
                    ${p.nuptk && p.nuptk !== '-' ? `
                    <tr>
                      <td style="border: none;"></td>
                      <td style="vertical-align: top; border: none; padding: 1.5pt 0;">NUPTK</td>
                      <td style="vertical-align: top; border: none; padding: 1.5pt 0;">:</td>
                      <td style="vertical-align: top; border: none; padding: 1.5pt 0;">${p.nuptk}</td>
                    </tr>
                    ` : ''}
                    <tr>
                      <td style="border: none;"></td>
                      <td style="vertical-align: top; border: none; padding: 1.5pt 0;">Pangkat / Golongan</td>
                      <td style="vertical-align: top; border: none; padding: 1.5pt 0;">:</td>
                      <td style="vertical-align: top; border: none; padding: 1.5pt 0;">${p.pangkatGol || '-'}</td>
                    </tr>
                    <tr>
                      <td style="border: none;"></td>
                      <td style="vertical-align: top; border: none; padding: 1.5pt 0;">Jabatan</td>
                      <td style="vertical-align: top; border: none; padding: 1.5pt 0;">:</td>
                      <td style="vertical-align: top; border: none; padding: 1.5pt 0;">${p.jabatan || 'Guru SDN 1 Pekutatan'}</td>
                    </tr>
                    <tr>
                      <td style="border: none;"></td>
                      <td style="vertical-align: top; border: none; padding: 1.5pt 0;">Unit Kerja</td>
                      <td style="vertical-align: top; border: none; padding: 1.5pt 0;">:</td>
                      <td style="vertical-align: top; border: none; padding: 1.5pt 0;">${p.unitKerja || schoolName}</td>
                    </tr>
                  </table>
                </div>
              `).join('')}
            </div>
          `;
        } else {
          // Format tunggal vertikal (1 orang PTK)
          subjekContentHtml = `
            <div style="margin: 6pt 0 8pt 16pt;">
              <table style="width: 100%; border: none; border-collapse: collapse; line-height: 1.5; font-size: 12pt;" border="0" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="width: 140pt; vertical-align: top; border: none; padding: 1.5pt 0;">Nama Lengkap & Gelar</td>
                  <td style="width: 15pt; vertical-align: top; border: none; padding: 1.5pt 0;">:</td>
                  <td style="vertical-align: top; font-weight: bold; border: none; padding: 1.5pt 0;">${singlePtk.nama || '-'}</td>
                </tr>
                <tr>
                  <td style="vertical-align: top; border: none; padding: 1.5pt 0;">NIP / NIPPPK</td>
                  <td style="vertical-align: top; border: none; padding: 1.5pt 0;">:</td>
                  <td style="vertical-align: top; border: none; padding: 1.5pt 0;">${singlePtk.nip || '-'}</td>
                </tr>
                ${singlePtk.nuptk && singlePtk.nuptk !== '-' ? `
                <tr>
                  <td style="vertical-align: top; border: none; padding: 1.5pt 0;">NUPTK</td>
                  <td style="vertical-align: top; border: none; padding: 1.5pt 0;">:</td>
                  <td style="vertical-align: top; border: none; padding: 1.5pt 0;">${singlePtk.nuptk}</td>
                </tr>
                ` : ''}
                <tr>
                  <td style="vertical-align: top; border: none; padding: 1.5pt 0;">Pangkat / Golongan</td>
                  <td style="vertical-align: top; border: none; padding: 1.5pt 0;">:</td>
                  <td style="vertical-align: top; border: none; padding: 1.5pt 0;">${singlePtk.pangkatGol || '-'}</td>
                </tr>
                <tr>
                  <td style="vertical-align: top; border: none; padding: 1.5pt 0;">Jabatan</td>
                  <td style="vertical-align: top; border: none; padding: 1.5pt 0;">:</td>
                  <td style="vertical-align: top; border: none; padding: 1.5pt 0;">${singlePtk.jabatan || 'Guru SDN 1 Pekutatan'}</td>
                </tr>
                <tr>
                  <td style="vertical-align: top; border: none; padding: 1.5pt 0;">Unit Kerja</td>
                  <td style="vertical-align: top; border: none; padding: 1.5pt 0;">:</td>
                  <td style="vertical-align: top; border: none; padding: 1.5pt 0;">${singlePtk.unitKerja || schoolName}</td>
                </tr>
              </table>
            </div>
          `;
        }

        const pembukaPtk = isMultiPtk
          ? `Yang bertanda tangan dibawah ini Kepala ${schoolName}, Kecamatan ${cleanKec}, Kabupaten ${cleanKab}-${prov}, dengan ini memberikan rekomendasi kepada Pendidik dan Tenaga Kependidikan di bawah ini:`
          : `Yang bertanda tangan dibawah ini Kepala ${schoolName}, Kecamatan ${cleanKec}, Kabupaten ${cleanKab}-${prov}, dengan ini memberikan rekomendasi kepada:`;

        badanSurat = `
          <div style="text-align: center; margin: 10pt 0 12pt 0; line-height: 1.5;">
            <p style="margin: 0; text-align: center; font-size: 13pt; font-weight: bold; text-decoration: underline; letter-spacing: 0.5px; line-height: 1.5;">SURAT REKOMENDASI</p>
            <p class="nomor-surat" style="margin: 0; text-align: center; font-size: 11pt; line-height: 1.5;">Nomor: ${surat.noSurat}</p>
          </div>

          <p class="paragraf-surat" style="text-align: justify; margin: 0; line-height: 1.5; text-indent: 28pt; font-size: 12pt;">
            ${pembukaPtk}
          </p>

          ${subjekContentHtml}

          <p class="paragraf-surat" style="text-align: justify; margin: 0; line-height: 1.5; text-indent: 28pt; font-size: 12pt;">
            Untuk: <strong>${data.keperluanRekomendasi || surat.perihal}</strong>.
          </p>
          ${catatanHtml}
          <p class="paragraf-surat" style="text-align: justify; margin: 0; line-height: 1.5; text-indent: 28pt; font-size: 12pt;">
            Demikian surat rekomendasi ini kami buat dengan sebenarnya untuk dapat dipergunakan sebagaimana mestinya dan menjadi bahan pertimbangan bagi pihak yang berwenang.
          </p>
        `;
      }
      break;
    }

    case 'surat_permohonan': {
      const lampiranText = (data.lampiran && String(data.lampiran).trim()) || '-';
      const pembukaanRaw = String(
        data.pembukaan ||
          'Dengan hormat,\nSehubungan dengan pelaksanaan program kegiatan sekolah di SDN 1 Pekutatan, bersama ini kami mengajukan permohonan kepada Bapak/Ibu agar berkenan untuk:'
      ).trim();
      const pembukaanFull = /^\s*dengan\s+hormat/i.test(stripRichTags(pembukaanRaw))
        ? pembukaanRaw
        : `Dengan hormat,\n${pembukaanRaw}`;
      const pembukaanHtml = formatParagrafSuratHtml(pembukaanFull, {
        fontSize: '12pt',
        treatFirstLineSalutation: true,
      });

      const yangDimohonRaw = String(data.yangDimohon || surat.perihal || '').trim();
      const yangDimohonHtml = formatParagrafSuratHtml(yangDimohonRaw, { fontSize: '12pt' });

      const penutupHtml = formatParagrafSuratHtml(
        String(
          data.penutup ||
            'Demikian surat permohonan ini kami sampaikan. Atas perhatian, bantuan, dan kerja sama Bapak/Ibu kami ucapkan terima kasih.'
        ),
        { fontSize: '12pt' }
      );

      const hariVal = String(data.hariTanggal || '').trim();
      const waktuVal = String(data.waktu || '').trim();
      const tempatVal = String(data.tempat || '').trim();
      const showKegiatan = Boolean(
        data.sertakanKegiatan !== false && (hariVal || waktuVal || tempatVal)
      );

      const kegiatanRows: string[] = [];
      if (hariVal) {
        kegiatanRows.push(`
          <tr>
            <td style="width: 130pt; padding: 1pt 0; vertical-align: top; border: none; line-height: 1.5;">Hari / Tanggal</td>
            <td style="width: 14pt; padding: 1pt 0; vertical-align: top; border: none; line-height: 1.5;">:</td>
            <td style="padding: 1pt 0; vertical-align: top; font-weight: bold; border: none; line-height: 1.5;">${hariVal}</td>
          </tr>
        `);
      }
      if (waktuVal) {
        kegiatanRows.push(`
          <tr>
            <td style="width: 130pt; padding: 1pt 0; vertical-align: top; border: none; line-height: 1.5;">Waktu</td>
            <td style="width: 14pt; padding: 1pt 0; vertical-align: top; border: none; line-height: 1.5;">:</td>
            <td style="padding: 1pt 0; vertical-align: top; border: none; line-height: 1.5;">${waktuVal}</td>
          </tr>
        `);
      }
      if (tempatVal) {
        kegiatanRows.push(`
          <tr>
            <td style="width: 130pt; padding: 1pt 0; vertical-align: top; border: none; line-height: 1.5;">Tempat</td>
            <td style="width: 14pt; padding: 1pt 0; vertical-align: top; border: none; line-height: 1.5;">:</td>
            <td style="padding: 1pt 0; vertical-align: top; border: none; line-height: 1.5;">${tempatVal}</td>
          </tr>
        `);
      }

      const kegiatanTableHtml = showKegiatan
        ? `
        <p style="text-align: justify; margin: 0; mso-margin-top-alt: 0pt; mso-margin-bottom-alt: 0pt; line-height: 1.5; font-size: 12pt;">
          Adapun kegiatan tersebut akan kami laksanakan pada:
        </p>
        <table style="margin: 4pt 0 6pt 28pt; width: 90%; border: none; border-collapse: collapse; line-height: 1.5; font-size: 12pt;" border="0" cellpadding="0" cellspacing="0">
          ${kegiatanRows.join('')}
        </table>
      `
        : '';

      const rawTujuanList: string[] = Array.isArray(data.tujuanList) && data.tujuanList.length > 0
        ? data.tujuanList.filter((t: string) => t && t.trim().length > 0)
        : (surat.tujuan ? [surat.tujuan] : []);

      const headerPermohonanHtml = buildHeaderNomorDanKepadaHtml({
        noSurat: surat.noSurat,
        lampiran: lampiranText,
        perihal: surat.perihal,
        tempatSurat: sekolah.desa || 'Pekutatan',
        tglIndo,
        tujuan: surat.tujuan || '-',
        tujuanList: rawTujuanList,
        tempatTujuan: (data.tempatTujuan && String(data.tempatTujuan).trim()) || 'Tempat',
        fontSize: '12pt',
      });

      badanSurat = `
        ${headerPermohonanHtml}

        ${pembukaanHtml}

        ${yangDimohonHtml}

        ${kegiatanTableHtml}

        ${penutupHtml}
      `;
      break;
    }

    case 'surat_eksternal': {
      const isManualUploadMode = data.modeInput === 'upload_dokumen' || Boolean(data.isManualUpload);
      const lampiranNama = surat.lampiranNama || data.lampiranNama;
      const lampiranUkuran = (surat as any).lampiranUkuran || data.lampiranUkuran;
      const lampiranInfo = lampiranNama
        ? `<div style="margin-top: 8pt; padding: 6pt 10pt; background-color: #f1f5f9; border: 1px solid #cbd5e1; border-radius: 4pt; font-size: 11pt; line-height: 1.5;">
             <strong>Berkas Dokumen Terlampir:</strong> ${lampiranNama} ${lampiranUkuran ? `(${lampiranUkuran})` : ''}
           </div>`
        : '';

      const tempatArsipFisik = surat.tempatArsip || data.tempatArsip;

      badanSurat = `
        <div style="text-align: center; margin: 10pt 0 12pt 0; line-height: 1.5;">
          <p style="margin: 0; text-align: center; font-size: 13pt; font-weight: bold; text-decoration: underline; letter-spacing: 0.5px; line-height: 1.5;">${isManualUploadMode ? 'LEMBAR PENCATATAN SURAT KELUAR (MANUAL)' : 'LEMBAR PENCATATAN SURAT LAINNYA'}</p>
          <p class="nomor-surat" style="margin: 0; text-align: center; font-size: 11pt; line-height: 1.5;">Nomor: ${surat.noSurat}</p>
        </div>

        <p class="paragraf-surat" style="text-align: justify; margin: 0; line-height: 1.5; text-indent: 28pt; font-size: 12pt;">
          ${
            isManualUploadMode
              ? `Surat ini merupakan naskah dinas keluar yang dibuat secara manual menggunakan nomor urut resmi sekolah dan tercatat otomatis dalam Buku Agenda serta Arsip Surat Keluar ${schoolNameIsi}, dengan rincian data sebagai berikut:`
              : `Surat ini merupakan naskah dinas keluar resmi yang diterbitkan dan dicatat dalam Buku Agenda Surat Keluar ${schoolNameIsi} untuk kategori Surat Lainnya, dengan rincian data sebagai berikut:`
          }
        </p>

        <table style="width: 100%; margin: 6pt 0 8pt 0; border: none; border-collapse: collapse; line-height: 1.5; font-size: 12pt;" border="0" cellpadding="0" cellspacing="0">
          <tr>
            <td style="width: 140pt; vertical-align: top; border: none; padding: 1.5pt 0;">Kode & Klasifikasi</td>
            <td style="width: 15pt; vertical-align: top; border: none; padding: 1.5pt 0;">:</td>
            <td style="vertical-align: top; border: none; padding: 1.5pt 0; font-family: monospace; font-weight: bold;">[${surat.kodeKlasifikasi}] ${surat.namaKlasifikasi}</td>
          </tr>
          <tr>
            <td style="vertical-align: top; border: none; padding: 1.5pt 0;">Tanggal Surat</td>
            <td style="vertical-align: top; border: none; padding: 1.5pt 0;">:</td>
            <td style="vertical-align: top; border: none; padding: 1.5pt 0;">${tglIndo}</td>
          </tr>
          <tr>
            <td style="vertical-align: top; border: none; padding: 1.5pt 0;">Tujuan / Kepada</td>
            <td style="vertical-align: top; border: none; padding: 1.5pt 0;">:</td>
            <td style="vertical-align: top; border: none; padding: 1.5pt 0; font-weight: bold;">${surat.tujuan || '-'}</td>
          </tr>
          <tr>
            <td style="vertical-align: top; border: none; padding: 1.5pt 0;">Perihal Surat</td>
            <td style="vertical-align: top; border: none; padding: 1.5pt 0;">:</td>
            <td style="vertical-align: top; border: none; padding: 1.5pt 0; font-weight: bold;">${surat.perihal}</td>
          </tr>
          ${tempatArsipFisik ? `
          <tr>
            <td style="vertical-align: top; border: none; padding: 1.5pt 0;">Tempat Arsip Fisik</td>
            <td style="vertical-align: top; border: none; padding: 1.5pt 0;">:</td>
            <td style="vertical-align: top; border: none; padding: 1.5pt 0; font-weight: bold;">${tempatArsipFisik}</td>
          </tr>` : ''}
          <tr>
            <td style="vertical-align: top; border: none; padding: 1.5pt 0;">Keterangan Naskah</td>
            <td style="vertical-align: top; border: none; padding: 1.5pt 0;">:</td>
            <td style="vertical-align: top; border: none; padding: 1.5pt 0; text-align: justify;">${surat.isiSurat || data.keterangan || (isManualUploadMode ? 'Naskah surat dibuat secara manual dengan nomor surat otomatis dan terhubung ke Arsip Surat Keluar.' : 'Naskah surat keluar kategori Surat Lainnya tercatat resmi di buku agenda penomoran surat sekolah.')}</td>
          </tr>
        </table>

        ${lampiranInfo}

        <div style="margin-top: 8pt;">
          <p class="paragraf-surat" style="text-align: justify; margin: 0; line-height: 1.5; text-indent: 28pt; font-size: 11pt; color: #475569; font-style: italic;">
            * Lembar pencatatan ini membuktikan keabsahan alokasi nomor surat keluar resmi sesuai Permendagri No. 83 Tahun 2022 pada ${schoolNameIsi}.
          </p>
        </div>
      `;
      break;
    }
  }

  // Tanda Tangan Block: Menggunakan tabel 2 kolom (Kiri kosong 52%, Kanan isi TTD 48%) agar di MS Word tetap berada di kanan dan tidak terpotong
  const defaultJabatanKepsek = formatJabatanPenandatangan(surat.jabatanPenandatangan || kepsek.jabatan, sekolah?.namaSekolah);

  const ttdBlock = customTtdBlock || `
    <table class="ttd-table" style="width: 100%; margin-top: 20pt; border: none; border-collapse: collapse; line-height: 1.5;" border="0" cellpadding="0" cellspacing="0">
      <tr>
        <td style="width: 52%; border: none;">&nbsp;</td>
        <td style="width: 48%; text-align: center; vertical-align: top; border: none; line-height: 1.5;">
          ${surat.jenisSurat !== 'surat_keputusan' ? `
            <p style="margin: 0; text-align: center; line-height: 1.5; position: relative; z-index: 10;">${sekolah.desa || 'Pekutatan'}, ${tglIndo}</p>
          ` : ''}
          <p style="margin: 0; font-weight: bold; text-align: center; line-height: 1.5; position: relative; z-index: 10;">${defaultJabatanKepsek},</p>
          ${buildKepsekSignatureSpaceHtml(sekolah, stampOptions, '55pt')}
          <p style="margin: 0; font-weight: bold; text-decoration: underline; text-align: center; line-height: 1.5; position: relative; z-index: 10;">${kepsek.nama}</p>
          ${kepsek.pangkat ? `<p style="margin: 0; font-size: 11pt; text-align: center; line-height: 1.5; position: relative; z-index: 10;">${kepsek.pangkat}</p>` : ''}
          <p style="margin: 0; font-size: 11pt; text-align: center; line-height: 1.5; position: relative; z-index: 10;">NIP. ${kepsek.nip}</p>
        </td>
      </tr>
    </table>
  `;

  // Header Kop: Surat Ijin Guru (Permohonan Tidak Masuk Sekolah perorangan) TIDAK menggunakan kop dinas,
  // KECUALI jika pemohon adalah Kepala Sekolah (Surat Pemberitahuan & Penugasan Plh. Kepala Sekolah) yang wajib menggunakan kop sekolah
  const isSuratIjin =
    !isKepsekPlhSurat &&
    (surat.jenisSurat === 'surat_ijin_guru' ||
      Boolean(surat.perihal && /i[zj]in/i.test(surat.perihal)) ||
      Boolean(surat.namaKlasifikasi && /i[zj]in/i.test(surat.namaKlasifikasi)));
  let kopHtml = '';

  if (!isSuratIjin) {
    kopHtml = buildOfficialKopHtml(sekolah, false);
  }

  const isSuratKeputusan = surat.jenisSurat === 'surat_keputusan';
  const suratFontFamily = isSuratKeputusan
    ? "'Bookman Old Style', 'Bookman', 'URW Bookman L', serif"
    : "'Times New Roman', Times, serif";

  // Bersihkan dan standarisasi nama sekolah pada bagian isi surat:
  // Seluruh teks "SDN 1 PEKUTATAN" maupun "SD NEGERI 1 PEKUTATAN" (kapital semua) diubah menjadi "SDN 1 Pekutatan"
  const cleanBadanSurat = badanSurat
    .replace(/SD\s*NEGERI\s*1\s*PEKUTATAN/g, 'SDN 1 Pekutatan')
    .replace(/SDN\s*1\s*PEKUTATAN/g, 'SDN 1 Pekutatan');

  const cleanTtdBlock = ttdBlock
    .replace(/Kepala\s+Sekolah,/gi, `${defaultJabatanKepsek},`)
    .replace(/Kepala\s+Sekolah\b/gi, defaultJabatanKepsek)
    .replace(/SD\s*NEGERI\s*1\s*PEKUTATAN/g, 'SDN 1 Pekutatan')
    .replace(/SDN\s*1\s*PEKUTATAN/g, 'SDN 1 Pekutatan');

  // Lampiran Surat Keputusan (SK) jika ada
  let skLampiranHtml = '';
  if (isSuratKeputusan) {
    // Normalisasi lampiran: dukung array lampiranList (multi-lampiran) dan format lampiran tunggal warisan
    const rawLampiranList: any[] = Array.isArray(data.lampiranList) && data.lampiranList.length > 0
      ? data.lampiranList
      : [
          {
            id: '1',
            label: 'LAMPIRAN',
            subjudul: data.lampiranSubjudul || `RINCIAN PENETAPAN ${data.tentang || surat.perihal}`,
            pengantar: data.lampiranPengantar || '',
            mode: data.lampiranMode || (Array.isArray(data.lampiranTabel) && data.lampiranTabel.length > 0 ? 'tabel' : 'teks'),
            tabelHeader: data.lampiranTabelHeader,
            tabel: data.lampiranTabel || [],
            isiTeks: data.lampiranIsiTeks || data.isiTeks || '',
            catatan: data.lampiranCatatan || '',
          },
        ];

    const hasLampiran = Boolean(
      data.adaLampiran !== false && (
        data.adaLampiran ||
        rawLampiranList.some((item) =>
          (Array.isArray(item.tabel) && item.tabel.length > 0) ||
          (typeof item.isiTeks === 'string' && item.isiTeks.trim().length > 0) ||
          (typeof item.subjudul === 'string' && item.subjudul.trim().length > 0)
        )
      )
    );

    if (hasLampiran && rawLampiranList.length > 0) {
      const isMulti = rawLampiranList.length > 1;

      skLampiranHtml = rawLampiranList.map((lampItem: any, idx: number) => {
        const romanNumbers = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV'];
        const defaultRomanLabel = isMulti ? `LAMPIRAN ${romanNumbers[idx] || (idx + 1)}` : 'LAMPIRAN';
        const lampiranLabel = (lampItem.label && lampItem.label.trim())
          ? lampItem.label.trim().toUpperCase()
          : defaultRomanLabel;

        // Resolusi kolom dinamis tabel lampiran
        const resolvedColumns: any[] = Array.isArray(lampItem.columns) && lampItem.columns.length > 0
          ? lampItem.columns
          : [
              { id: 'c_no', label: lampItem.tabelHeader?.col1 || 'No', width: '5%', align: 'center', key: 'no' },
              { id: 'c_nama', label: lampItem.tabelHeader?.col2 || 'Nama / NIP', width: '25%', align: 'left', key: 'nama' },
              { id: 'c_pangkat', label: lampItem.tabelHeader?.col3 || 'Pangkat / Golongan', width: '14%', align: 'left', key: 'pangkatGol' },
              { id: 'c_jabatan', label: lampItem.tabelHeader?.col4 || 'Jabatan', width: '15%', align: 'left', key: 'jabatan' },
              { id: 'c_tugas', label: lampItem.tabelHeader?.col5 || 'Tugas Mengajar / Kelas', width: '23%', align: 'left', key: 'tugas' },
              { id: 'c_keterangan', label: lampItem.tabelHeader?.col6 || 'Tugas Tambahan & Beban Kerja', width: '18%', align: 'left', key: 'keterangan' },
            ];

        const totalResolvedCols = resolvedColumns.length;
        const hasNoFirst = totalResolvedCols > 0 && /^no(\.|\b)?$/i.test(resolvedColumns[0].label?.trim() || '');
        const colWidthList = resolvedColumns.map((col: any, cIdx: number) => {
          if (col.width) return col.width.endsWith('%') || col.width.endsWith('px') || col.width.endsWith('pt') ? col.width : `${col.width}%`;
          if (cIdx === 0 && hasNoFirst) return '5%';
          const remainingPct = hasNoFirst ? 95 : 100;
          const otherColsCount = hasNoFirst ? Math.max(1, totalResolvedCols - 1) : totalResolvedCols;
          return `${(remainingPct / otherColsCount).toFixed(1)}%`;
        });

        const tabelRows: any[] = Array.isArray(lampItem.tabel) ? lampItem.tabel : [];
        const hasRows = tabelRows.length > 0;
        const mode = lampItem.mode || (hasRows ? 'tabel' : 'teks');

        const lampiranTableHtml = (mode === 'tabel' || mode === 'kombinasi' || hasRows) && hasRows ? `
          <table class="sk-lampiran-table" style="width: 100% !important; max-width: 100% !important; border-collapse: collapse !important; font-size: 9.5pt; margin-top: 8pt; margin-bottom: 12pt; table-layout: fixed !important; box-sizing: border-box !important; font-family: 'Bookman Old Style', 'Bookman', 'URW Bookman L', serif;" border="1" cellpadding="4" cellspacing="0">
            <colgroup>
              ${colWidthList.map((w: string) => `<col style="width: ${w};">`).join('')}
            </colgroup>
            <thead>
              <tr style="background-color: #f8fafc; font-weight: bold; font-family: 'Bookman Old Style', 'Bookman', 'URW Bookman L', serif;">
                ${resolvedColumns.map((col: any, cIdx: number) => {
                  const isCenter = col.align === 'center' || (cIdx === 0 && hasNoFirst);
                  const w = colWidthList[cIdx] || 'auto';
                  return `
                    <th style="border: 1px solid #000; padding: 5pt ${isCenter ? '2pt' : '5pt'}; text-align: ${col.align || (isCenter ? 'center' : 'left')}; vertical-align: middle; word-wrap: break-word; overflow-wrap: break-word; word-break: break-word; box-sizing: border-box; width: ${w} !important; max-width: ${w}; font-family: 'Bookman Old Style', 'Bookman', 'URW Bookman L', serif;">
                      ${col.label || `Kolom ${cIdx + 1}`}
                    </th>
                  `;
                }).join('')}
              </tr>
            </thead>
            <tbody>
              ${tabelRows.map((r: any, rIdx: number) => `
                <tr style="font-family: 'Bookman Old Style', 'Bookman', 'URW Bookman L', serif;">
                  ${resolvedColumns.map((col: any, cIdx: number) => {
                    let cellVal = '';
                    if (r.cols && r.cols[col.id] !== undefined) {
                      cellVal = r.cols[col.id];
                    } else if (col.key && r[col.key] !== undefined) {
                      cellVal = r[col.key];
                    } else if (cIdx === 0 && hasNoFirst) {
                      cellVal = r.no !== undefined && r.no !== '' ? r.no : String(rIdx + 1);
                    } else if (r.cols && r.cols[col.label] !== undefined) {
                      cellVal = r.cols[col.label];
                    }

                    // Deteksi dan penataan tipe kolom
                    const isCenter = col.align === 'center' || (cIdx === 0 && hasNoFirst);
                    const isNamaNipCol = /nama.*nip|nip.*nama/i.test(col.label || '') ||
                      (col.key === 'nama' && (/nip/i.test(col.label || '') || Boolean(r.nip)));
                    const isPangkatGolCol = /pangkat|golongan/i.test(col.label || '') && !/jabatan/i.test(col.label || '');
                    const isJabatanCol = /jabatan/i.test(col.label || '') && !/pangkat|golongan/i.test(col.label || '');
                    const w = colWidthList[cIdx] || 'auto';

                    let renderedContent = '';

                    // 1. Kolom Nama / NIP: Nama di atas (tebal), NIP diletakkan rapi di bawah Nama
                    if (isNamaNipCol) {
                      let namaText = cellVal || r.nama || '';
                      let nipText = r.nip || '';

                      if (!nipText && namaText.includes('\n')) {
                        const splitted = namaText.split('\n').map((s: string) => s.trim()).filter(Boolean);
                        namaText = splitted[0] || '';
                        nipText = splitted.slice(1).join(' ');
                      } else if (!nipText && /NIP[\.:\s]/i.test(namaText)) {
                        const parts = namaText.split(/NIP[\.:\s]+/i);
                        namaText = parts[0].replace(/[\/,\-\(\)]+$/, '').trim();
                        nipText = parts[1] ? parts[1].replace(/[\)]+$/, '').trim() : '';
                      } else if (!nipText && /\b(19\d{6}\s*\d{6}\s*[12]\s*\d{3}|20\d{6}\s*\d{6}\s*[12]\s*\d{3}|\d{18})\b/.test(namaText)) {
                        const m = namaText.match(/\b(19\d{6}\s*\d{6}\s*[12]\s*\d{3}|20\d{6}\s*\d{6}\s*[12]\s*\d{3}|\d{18})\b/);
                        if (m) {
                          nipText = m[1].trim();
                          namaText = namaText.replace(m[0], '').replace(/[\/\(\)\-\:\,]+$/, '').trim();
                        }
                      }

                      // Format NIP dengan awalan NIP. jika berupa angka valid
                      const cleanNip = nipText.trim();
                      const formattedNip = cleanNip && cleanNip !== '-'
                        ? (cleanNip.toUpperCase().startsWith('NIP') ? cleanNip : `NIP. ${cleanNip}`)
                        : (cleanNip === '-' ? '-' : '');

                      renderedContent = `
                        <div style="font-weight: bold; line-height: 1.5; word-wrap: break-word; overflow-wrap: break-word; font-family: 'Bookman Old Style', serif;">
                          ${namaText || '-'}
                        </div>
                        ${formattedNip ? `
                          <div style="font-size: 8.5pt; font-weight: normal; color: #1e293b; margin-top: 2.5pt; line-height: 1.5; word-wrap: break-word; overflow-wrap: break-word; font-family: 'Bookman Old Style', serif;">
                            ${formattedNip}
                          </div>
                        ` : ''}
                      `;
                    }
                    // 2. Kolom Pangkat / Golongan: Jangan digabung dengan Jabatan
                    else if (isPangkatGolCol) {
                      let pg = cellVal || r.pangkatGol || '';
                      if (!pg && r.nipOrJabatan) {
                        const parenMatch = r.nipOrJabatan.match(/\((.*?)\)/);
                        if (parenMatch && /pembina|penata|pengatur|juru|gol|\b[IVXLCDM]+\/[a-e]\b/i.test(parenMatch[1])) {
                          pg = parenMatch[1].trim();
                        }
                      }
                      // Bersihkan dari NIP dan Jabatan
                      pg = pg.replace(/(?:NIP\.?\s*)?[0-9\s\-]{12,}/gi, '').trim();
                      pg = pg.replace(/\s*[-–]\s*(?:Guru|Kepala|Tenaga|Staf).*$/i, '').trim();
                      pg = pg.replace(/^[\(\)\-\,\/]+|[\(\)\-\,\/]+$/g, '').trim();

                      renderedContent = `
                        <div style="word-wrap: break-word; overflow-wrap: break-word; line-height: 1.5; font-family: 'Bookman Old Style', serif;">
                          ${pg || '-'}
                        </div>
                      `;
                    }
                    // 3. Kolom Jabatan: Rapi dan terpisah dari Pangkat & Golongan
                    else if (isJabatanCol) {
                      let jbt = cellVal || r.jabatan || '';
                      // Bersihkan dari NIP dan Pangkat jika ada
                      jbt = jbt.replace(/(?:NIP\.?\s*)?[0-9\s\-]{12,}/gi, '').trim();
                      jbt = jbt.replace(/\((?:Pembina|Penata|Pengatur|Juru|[IVXLCDM]+\/[a-e]).*?\)/gi, '').trim();
                      jbt = jbt.replace(/^(?:Pembina|Penata|Pengatur|Juru)[^,\n]*,\s*[IVXLCDM]+\/[a-e]\s*[-–]?\s*/gi, '').trim();
                      jbt = jbt.replace(/^[\(\)\-\,\/\s]+|[\(\)\-\,\/\s]+$/g, '').trim();

                      renderedContent = `
                        <div style="word-wrap: break-word; overflow-wrap: break-word; line-height: 1.5; font-family: 'Bookman Old Style', serif;">
                          ${jbt || '-'}
                        </div>
                      `;
                    }
                    // 4. Kolom umum lainnya
                    else {
                      renderedContent = `
                        <div style="word-wrap: break-word; overflow-wrap: break-word; line-height: 1.5; font-family: 'Bookman Old Style', serif;">
                          ${cellVal || '-'}
                        </div>
                      `;
                    }

                    return `
                      <td style="border: 1px solid #000; padding: 4pt 5pt; text-align: ${col.align || (isCenter ? 'center' : 'left')}; vertical-align: top; word-wrap: break-word; overflow-wrap: break-word; word-break: break-word; box-sizing: border-box; width: ${w} !important; max-width: ${w}; font-size: 9.5pt; line-height: 1.5; font-family: 'Bookman Old Style', 'Bookman', 'URW Bookman L', serif;">
                        ${renderedContent}
                      </td>
                    `;
                  }).join('')}
                </tr>
              `).join('')}
            </tbody>
          </table>
        ` : '';

        const hasUraianList = Array.isArray(lampItem.uraianList) && lampItem.uraianList.length > 0;
        const lampiranTeksHtml = (mode === 'teks' || mode === 'kombinasi' || (!hasRows && (lampItem.isiTeks || hasUraianList))) && (hasUraianList || lampItem.isiTeks) ? (
          hasUraianList ? `
            <div style="text-align: justify; font-size: 11pt; line-height: 1.5; margin-top: 6pt; margin-bottom: 10pt; width: 100%;">
              ${lampItem.uraianList.map((u: any, uIdx: number) => {
                const judulHtml = u.judul ? `<div style="font-weight: bold; margin-bottom: 2pt; font-size: 11pt; line-height: 1.5;">${u.judul}</div>` : '';
                const nomorStr = u.nomor ? u.nomor.trim() : '';
                if (nomorStr) {
                  return `
                    <div style="margin-bottom: 4pt; page-break-inside: avoid;">
                      ${judulHtml}
                      <table style="width: 100%; border-collapse: collapse; border: none; font-family: inherit; font-size: 11pt; line-height: 1.5;">
                        <tr style="border: none;">
                          <td style="border: none; padding: 0 6pt 0 0; vertical-align: top; width: 26pt; font-weight: 600; text-align: left; line-height: 1.5;">
                            ${nomorStr}
                          </td>
                          <td style="border: none; padding: 0; vertical-align: top; text-align: justify; word-wrap: break-word; overflow-wrap: break-word; line-height: 1.5;">
                            ${u.teks}
                          </td>
                        </tr>
                      </table>
                    </div>
                  `;
                } else {
                  return `
                    <div style="margin-bottom: 4pt; text-align: justify; word-wrap: break-word; overflow-wrap: break-word; page-break-inside: avoid;">
                      ${judulHtml}
                      <p class="paragraf-surat" style="margin: 0; line-height: 1.5; text-indent: 28pt;">${u.teks}</p>
                    </div>
                  `;
                }
              }).join('')}
            </div>
          ` : `
            <div style="text-align: justify; font-size: 11pt; line-height: 1.5; margin-top: 6pt; margin-bottom: 10pt; white-space: pre-wrap; word-wrap: break-word; overflow-wrap: break-word;">
              ${formatParagrafSuratHtml(String(lampItem.isiTeks || ''), { fontSize: '11pt' })}
            </div>
          `
        ) : '';

        return `
          <!-- Halaman ${lampiranLabel} Surat Keputusan -->
          <div class="page-break" style="page-break-before: always; break-before: page; clear: both; margin: 26pt 0 16pt 0; padding-top: 14pt; border-top: 2px dashed #cbd5e1; text-align: center;">
            <span class="no-print" style="font-family: -apple-system, BlinkMacSystemFont, sans-serif; font-size: 10px; font-weight: 600; color: #475569; background: #f8fafc; padding: 3px 12px; border-radius: 9999px; border: 1px solid #cbd5e1; display: inline-block; margin-bottom: 8pt; letter-spacing: 0.5px;">
              --- HALAMAN ${lampiranLabel} KEPUTUSAN KEPALA SEKOLAH ---
            </span>
          </div>

          <div class="sk-lampiran-container is-surat-keputusan" style="font-family: 'Bookman Old Style', 'Bookman', 'URW Bookman L', serif; font-size: 11pt; line-height: 1.5; color: #000000; width: 100%; max-width: 100%; box-sizing: border-box; margin: 0;">
            <!-- Header Lampiran (Sisi Kanan Atas) -->
            <table style="width: 100%; margin-bottom: 12pt; border: none; border-collapse: collapse; font-size: 10pt; line-height: 1.5;" border="0" cellpadding="0" cellspacing="0">
              <tr>
                <td style="width: 44%; border: none;">&nbsp;</td>
                <td style="width: 56%; border: none; vertical-align: top;">
                  <table style="width: 100%; border-collapse: collapse; font-size: 9.5pt; line-height: 1.5;" border="0" cellpadding="1" cellspacing="0">
                    <tr>
                      <td style="width: 76pt; font-weight: bold; vertical-align: top; border: none; white-space: nowrap;">${lampiranLabel}</td>
                      <td style="width: 8pt; font-weight: bold; vertical-align: top; border: none;">:</td>
                      <td style="font-weight: bold; vertical-align: top; border: none; text-transform: uppercase; word-wrap: break-word;">
                        ${data.lampiranNomor || `KEPUTUSAN KEPALA ${schoolNameIsi.toUpperCase()}`}
                      </td>
                    </tr>
                    <tr>
                      <td style="font-weight: bold; vertical-align: top; border: none;">NOMOR</td>
                      <td style="font-weight: bold; vertical-align: top; border: none;">:</td>
                      <td style="font-weight: bold; vertical-align: top; border: none;">${surat.noSurat}</td>
                    </tr>
                    <tr>
                      <td style="font-weight: bold; vertical-align: top; border: none;">TANGGAL</td>
                      <td style="font-weight: bold; vertical-align: top; border: none;">:</td>
                      <td style="font-weight: bold; vertical-align: top; border: none;">${tglIndo}</td>
                    </tr>
                    <tr>
                      <td style="font-weight: bold; vertical-align: top; border: none;">TENTANG</td>
                      <td style="font-weight: bold; vertical-align: top; border: none;">:</td>
                      <td style="font-weight: bold; vertical-align: top; border: none; text-transform: uppercase; word-wrap: break-word;">
                        ${data.lampiranTentang || data.tentang || surat.perihal}
                      </td>
                    </tr>
                  </table>
                </td>
              </tr>
            </table>

            <!-- Judul Rincian Lampiran -->
            <div style="text-align: center; margin: 10pt 0 12pt 0; line-height: 1.5;">
              <p style="margin: 0; font-size: 11pt; font-weight: bold; text-transform: uppercase; text-decoration: underline; letter-spacing: 0.3px; word-wrap: break-word; overflow-wrap: break-word; line-height: 1.5;">
                ${lampItem.subjudul || `RINCIAN PENETAPAN ${data.tentang || surat.perihal}`}
              </p>
            </div>

            ${lampItem.pengantar ? `
              <div style="margin: 0 0 6pt 0;">
                ${formatParagrafSuratHtml(String(lampItem.pengantar), { fontSize: '10.5pt' })}
              </div>
            ` : ''}

            ${lampiranTableHtml}
            ${lampiranTeksHtml}

            ${lampItem.catatan ? `
              <div style="font-size: 9.5pt; font-style: italic; margin-top: 6pt; margin-bottom: 10pt; word-wrap: break-word; overflow-wrap: break-word; line-height: 1.5;">
                Catatan: ${lampItem.catatan}
              </div>
            ` : ''}

            <!-- Tanda Tangan Lampiran -->
            <table class="ttd-lampiran-sk-table" style="width: 100%; margin-top: 20pt; border: none; border-collapse: collapse; font-size: 11pt; line-height: 1.5;" border="0" cellpadding="0" cellspacing="0">
              <tr>
                <td style="width: 52%; border: none;">&nbsp;</td>
                <td style="width: 48%; text-align: center; vertical-align: top; border: none; line-height: 1.5;">
                  <p style="margin: 0; text-align: center; font-size: 11pt; line-height: 1.5; position: relative; z-index: 10;">Ditetapkan di : ${sekolah.desa || 'Pekutatan'}</p>
                  <p style="margin: 0; text-align: center; font-size: 11pt; line-height: 1.5; position: relative; z-index: 10;">Pada tanggal : ${tglIndo}</p>
                  <p style="margin: 0; font-weight: bold; text-align: center; font-size: 11pt; line-height: 1.5; position: relative; z-index: 10;">${defaultJabatanKepsek},</p>
                  ${buildKepsekSignatureSpaceHtml(sekolah, stampOptions, '52pt')}
                  <p style="margin: 0; font-weight: bold; text-decoration: underline; text-align: center; font-size: 11pt; line-height: 1.5; position: relative; z-index: 10;">${kepsek.nama}</p>
                  ${kepsek.pangkat ? `<p style="margin: 0; font-size: 10pt; text-align: center; line-height: 1.5; position: relative; z-index: 10;">${kepsek.pangkat}</p>` : ''}
                  <p style="margin: 0; font-size: 10pt; text-align: center; line-height: 1.5; position: relative; z-index: 10;">NIP. ${kepsek.nip}</p>
                </td>
              </tr>
            </table>
          </div>
        `;
      }).join('\n');
    }
  }

  return `
    <div class="surat-resmi ${isSuratKeputusan ? 'is-surat-keputusan' : ''}" style="font-family: ${suratFontFamily}; font-size: 12pt; line-height: 1.5; color: #000000;">
      ${kopHtml}
      <div class="surat-body" style="line-height: 1.5;">
        ${cleanBadanSurat}
        ${cleanTtdBlock}
        ${skLampiranHtml}
      </div>
    </div>
  `;
}

/**
 * Builds Lembar Disposisi Surat Masuk for printing
 */
export function buildLembarDisposisiHtml(surat: SuratMasuk, sekolah: PengaturanSekolah): string {
  return `
    <div style="border: 2px solid #000; padding: 16px; max-width: 780px; margin: 0 auto; font-family: 'Times New Roman', serif;">
      <div style="text-align: center; border-bottom: 2px solid #000; padding-bottom: 8px; margin-bottom: 12px;">
        <h3 style="margin: 0; font-size: 13pt; text-transform: uppercase;">${sekolah.instansiBaris1}</h3>
        <h4 style="margin: 2px 0; font-size: 12pt; text-transform: uppercase;">${sekolah.instansiBaris2}</h4>
        <h2 style="margin: 4px 0; font-size: 15pt; text-transform: uppercase; font-weight: 800;">${sekolah.namaSekolah}</h2>
        <p style="margin: 0; font-size: 9pt; font-style: italic;">${sekolah.alamat}, Kode Pos ${sekolah.kodePos}</p>
      </div>

      <div style="text-align: center; margin-bottom: 12px;">
        <h3 style="margin: 0; text-decoration: underline; font-size: 13pt;">LEMBAR DISPOSISI SURAT MASUK</h3>
      </div>

      <table style="width: 100%; border-collapse: collapse; margin-bottom: 12px;" border="1">
        <tr>
          <td style="padding: 6px; width: 50%;"><strong>Nomor Agenda:</strong> ${surat.noAgenda}</td>
          <td style="padding: 6px; width: 50%;">
            <strong>Sifat:</strong> 
            [ ${surat.sifat === 'Penting' ? 'X' : ' '} ] Penting &nbsp;&nbsp;
            [ ${surat.sifat === 'Biasa' ? 'X' : ' '} ] Biasa &nbsp;&nbsp;
            [ ${surat.sifat === 'Rahasia' ? 'X' : ' '} ] Rahasia
          </td>
        </tr>
        <tr>
          <td style="padding: 6px;"><strong>Tanggal Terima:</strong> ${formatTanggalIndonesia(surat.tglTerima)}</td>
          <td style="padding: 6px;"><strong>Batas Tindak Lanjut:</strong> ${formatTanggalIndonesia(surat.tglTindakLanjut) || '-'}</td>
        </tr>
        <tr>
          <td style="padding: 6px;" colspan="2"><strong>Nomor Surat Asal:</strong> ${surat.noSurat} &nbsp;&nbsp;&nbsp; <strong>Tgl Surat:</strong> ${formatTanggalIndonesia(surat.tglSurat)}</td>
        </tr>
        <tr>
          <td style="padding: 6px;" colspan="2"><strong>Pengirim / Asal:</strong> ${surat.pengirim}</td>
        </tr>
        <tr>
          <td style="padding: 6px;" colspan="2"><strong>Perihal / Isi Ringkas:</strong><br>${surat.perihal}</td>
        </tr>
      </table>

      <table style="width: 100%; border-collapse: collapse; margin-bottom: 16px;" border="1">
        <tr>
          <td style="width: 50%; padding: 8px; vertical-align: top; height: 160px;">
            <strong>DITERUSKAN KEPADA:</strong><br><br>
            <div style="font-size: 11pt; font-weight: bold; margin-bottom: 8px;">
              ${surat.diteruskanKepada || '1. .....................................................'}
            </div>
            <p style="font-size: 9pt; color: #444; margin-top: 16px;">
              [ ] Tanggapi / Balas Surat<br>
              [ ] Hadir Mewakili Sekolah<br>
              [ ] Koordinasikan dgn Dewan Guru<br>
              [ ] Tindak Lanjuti & Laporkan<br>
              [ ] Arsipkan
            </p>
          </td>
          <td style="width: 50%; padding: 8px; vertical-align: top;">
            <strong>CATATAN / PETUNJUK KEPALA SEKOLAH:</strong><br><br>
            <div style="font-style: italic; font-size: 11pt; min-height: 100px;">
              ${surat.disposisi ? `"${surat.disposisi}"` : '........................................................................................................................'}
            </div>
              <div style="text-align: right; margin-top: 20px;">
                <p style="margin: 0; font-size: 10pt; font-weight: bold;">Kepala ${formatNamaSekolahIsi(sekolah?.namaSekolah)},</p>
                <div style="height: 40px;"></div>
                <p style="margin: 0; font-weight: bold; text-decoration: underline;">${sekolah?.kepalaSekolah || 'Gede Ariasa, S.Pd'}</p>
                <p style="margin: 2px 0 0 0; font-size: 9.5pt;">NIP. ${sekolah?.nipKepalaSekolah || '198906232014031002'}</p>
              </div>
          </td>
        </tr>
        ${surat.petugasTindakLanjut ? `
        <tr>
          <td colspan="2" style="padding: 8px; background-color: #f8fafc; font-size: 10pt;">
            <strong>REALISASI TINDAK LANJUT:</strong><br>
            Telah ditindaklanjuti oleh: <strong>${surat.petugasTindakLanjut}</strong> pada tanggal <strong>${formatTanggalIndonesia(surat.tglSelesaiTindakLanjut || '')}</strong>.
            ${surat.catatanTindakLanjut ? `<br>Catatan/Keterangan: <em>"${surat.catatanTindakLanjut}"</em>` : ''}
          </td>
        </tr>
        ` : ''}
      </table>
    </div>
  `;
}

/**
 * Builds printable official Kop Surat HTML for letters and attendance sheets
 */
export function buildOfficialKopHtml(sekolah: PengaturanSekolah, isCompact: boolean = false): string {
  if (sekolah?.kopImageUrl) {
    const maxHeight = isCompact ? '85px' : '135px';
    const mb = isCompact ? '3pt' : '10pt';
    return `
      <table class="kop-surat-table" width="100%" border="0" cellpadding="0" cellspacing="0" style="width: 100%; border-collapse: collapse; margin-bottom: ${mb}; border: none;">
        <tr>
          <td align="center" style="text-align: center; border: none; padding: 0;">
            <img src="${sekolah.kopImageUrl}" alt="Kop Surat" style="width: 100%; max-width: 720pt; max-height: ${maxHeight}; height: auto;" />
          </td>
        </tr>
      </table>
    `;
  }

  const logoBoxDim = isCompact ? 50 : 68;
  const logoCellWidth = isCompact ? '55pt' : '75pt';
  const aksaraSize = isCompact ? '6.5pt' : '8.5pt';
  const f1 = isCompact ? '9.0pt' : '11.5pt';
  const f2 = isCompact ? '8.5pt' : '11.0pt';
  const f3 = isCompact ? '8.0pt' : '10.5pt';
  const f4 = isCompact ? '11.0pt' : '14.0pt';
  const f5 = isCompact ? '6.5pt' : '8.5pt';
  const lineMb = isCompact ? '3pt' : '8pt';

  return `
    <table class="kop-surat-table" width="100%" border="0" cellpadding="0" cellspacing="0" style="width: 100%; border-collapse: collapse; border: none; margin-bottom: 1pt;">
      <tr>
        <!-- LOGO KIRI: PEMKAB JEMBRANA -->
        <td style="width: ${logoCellWidth}; text-align: center; vertical-align: middle; border: none; padding-right: 4pt;">
          ${
            sekolah?.logoUrl
              ? `<img src="${sekolah.logoUrl}" style="width: ${logoBoxDim}px; height: auto;" width="${logoBoxDim}" alt="Logo" />`
              : `
            <table width="${logoBoxDim}" height="${logoBoxDim}" border="2" cellpadding="0" cellspacing="0" style="width: ${logoBoxDim}px; height: ${logoBoxDim}px; border: 2px solid #15803d; background-color: #f0fdf4; border-radius: 50%; margin: 0 auto; text-align: center;">
              <tr>
                <td align="center" valign="middle" style="font-size: ${isCompact ? '5.5pt' : '7.5pt'}; font-weight: bold; color: #166534; text-align: center; line-height: 1.1; font-family: 'Times New Roman', serif; border: none; padding: 2px;">
                  PEMKAB<br/>JEMBRANA
                </td>
              </tr>
            </table>
          `
          }
        </td>

        <!-- TEKS TENGAH KOP KEDINASAN RESMI BALI -->
        <td style="text-align: center; vertical-align: middle; border: none; padding: 0 4pt;">
          <!-- Baris 1: Aksara Bali & Latin Pemkab Jembrana -->
          <div style="font-family: 'Times New Roman', serif; font-size: ${aksaraSize}; line-height: 1.15; text-align: center; color: #000;">ᬧᬫᬾᬭᬶᬦ᭄ᬢᬄᬓᬩᬸᬧᬢᬾᬦ᭄ᬚᬾᬫ᭄ᬩ᭄ᬭᬦ</div>
          <div style="font-family: 'Times New Roman', serif; font-size: ${f1}; font-weight: bold; text-transform: uppercase; line-height: 1.15; text-align: center; color: #000;">${sekolah?.instansiBaris1 || 'PEMERINTAH KABUPATEN JEMBRANA'}</div>

          <!-- Baris 2: Aksara Bali & Latin Disdikpora -->
          <div style="font-family: 'Times New Roman', serif; font-size: ${aksaraSize}; line-height: 1.15; text-align: center; color: #000; margin-top: 1pt;">ᬤᬶᬦᬲ᭄ᬧᭂᬦ᭄ᬤᬶᬤᬶᬓᬦ᭄ᬓᭂᬧᭂᬫᬸᬤᬵᬦ᭄ᬤᬦ᭄ᬑᬮᬄᬭᬵᬕ</div>
          <div style="font-family: 'Times New Roman', serif; font-size: ${f2}; font-weight: bold; text-transform: uppercase; line-height: 1.15; text-align: center; color: #000;">${sekolah?.instansiBaris2 || 'DINAS PENDIDIKAN KEPEMUDAAN DAN OLAHRAGA'}</div>

          <!-- Baris 3: Aksara Bali & Latin Satuan Pendidikan Formal -->
          <div style="font-family: 'Times New Roman', serif; font-size: ${aksaraSize}; line-height: 1.15; text-align: center; color: #000; margin-top: 1pt;">ᬲᬢᬸᬯᬦ᭄ᬧᭂᬦ᭄ᬤᬶᬤᬶᬓᬦ᭄ᬨᭀᬃᬫᬮ᭄</div>
          <div style="font-family: 'Times New Roman', serif; font-size: ${f3}; font-weight: bold; text-transform: uppercase; line-height: 1.15; text-align: center; color: #000;">${sekolah?.instansiBaris3 || 'SATUAN PENDIDIKAN FORMAL'}</div>

          <!-- Baris 4: Aksara Bali & Latin Nama Sekolah -->
          <div style="font-family: 'Times New Roman', serif; font-size: ${aksaraSize}; line-height: 1.15; text-align: center; color: #000; margin-top: 1pt;">ᬲ᭄ᬤ᭟ᬦᭂᬕᭂᬭᬶ᭑ᬧᭂᬓᬸᬢᬢᬦ᭄</div>
          <div style="font-family: 'Times New Roman', serif; font-size: ${f4}; font-weight: bold; text-transform: uppercase; letter-spacing: 0.5px; line-height: 1.2; text-align: center; color: #000;">${sekolah?.namaSekolah || 'SD NEGERI 1 PEKUTATAN'}</div>

          <!-- Baris 5: Alamat & Kontak -->
          <div style="font-family: 'Times New Roman', serif; font-size: ${f5}; font-style: italic; color: #111; line-height: 1.15; text-align: center; margin-top: 1.5pt;">
            Alamat : ${sekolah?.alamat || 'Jalan Cempaka No. 2, Br. Dangin Pangkung, Desa Pekutatan (82262)'}
          </div>
          <div style="font-family: 'Times New Roman', serif; font-size: ${f5}; font-style: italic; color: #111; line-height: 1.15; text-align: center;">
            Email : ${sekolah?.email || 'sdnegeri1pekutatan@gmail.com'}
          </div>
        </td>

        <!-- LOGO KANAN: TUT WURI HANDAYANI -->
        <td style="width: ${logoCellWidth}; text-align: center; vertical-align: middle; border: none; padding-left: 4pt;">
          <table width="${logoBoxDim}" height="${logoBoxDim}" border="2" cellpadding="0" cellspacing="0" style="width: ${logoBoxDim}px; height: ${logoBoxDim}px; border: 2px solid #1e3a8a; background-color: #eff6ff; border-radius: 50%; margin: 0 auto; text-align: center;">
            <tr>
              <td align="center" valign="middle" style="font-size: ${isCompact ? '5.5pt' : '7.5pt'}; font-weight: bold; color: #1e3a8a; text-align: center; line-height: 1.1; font-family: 'Times New Roman', serif; border: none; padding: 2px;">
                TUT WURI<br/>HANDAYANI
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>

    <!-- Garis Ganda Resmi Kedinasan (double border) -->
    <table class="kop-surat-table" width="100%" border="0" cellpadding="0" cellspacing="0" style="width: 100%; border-collapse: collapse; margin-top: 2pt; margin-bottom: ${lineMb}; border: none;">
      <tr>
        <td style="border-bottom: 2.5pt double #000000; height: 1px; padding: 0; font-size: 1px; line-height: 1px;">&nbsp;</td>
      </tr>
    </table>
  `;
}

/**
 * Triggers native browser print window in LANDSCAPE format (Default: F4 / Folio 215mm x 330mm)
 */
export function printLandscapeHtml(
  htmlContent: string,
  title: string = 'Cetak Absensi Resmi',
  paperSize: PaperSize = 'F4',
  margins: { top?: string; right?: string; bottom?: string; left?: string } = {}
) {
  const printWindow = window.open('', '_blank', 'width=1150,height=800');
  if (!printWindow) {
    alert('Jendela cetak terblokir oleh browser. Harap izinkan pop-up.');
    return;
  }

  const isF4 = paperSize === 'F4';

  const isPresensiSiswa =
    /presensi.*siswa|absen.*siswa|daftar hadir.*peserta didik/i.test(title) ||
    /absen-siswa|peserta didik/i.test(htmlContent);

  // Margins:
  // For Presensi Siswa: top 1cm, right 1cm, bottom 2cm, left 3cm
  // For other landscape (like PTK attendance): default 5mm 8mm 4mm 8mm
  const topMargin = margins.top || (isPresensiSiswa ? '1cm' : '5mm');
  const rightMargin = margins.right || (isPresensiSiswa ? '1cm' : '8mm');
  const bottomMargin = margins.bottom || (isPresensiSiswa ? '2cm' : '4mm');
  const leftMargin = margins.left || (isPresensiSiswa ? '3cm' : '8mm');
  const pageMarginRule = `${topMargin} ${rightMargin} ${bottomMargin} ${leftMargin}`;

  printWindow.document.write(`<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title></title>
  <style>
    @page {
      size: ${isF4 ? '330mm 215mm' : '297mm 210mm'};
      margin: 0; /* Menghilangkan header (jam, tgl) dan footer (about:blank) bawaan browser */
    }
    @media print {
      @page {
        size: ${isF4 ? '330mm 215mm' : '297mm 210mm'};
        margin: 0;
      }
      html, body {
        width: 100% !important;
        margin: 0 !important;
        padding: 0 !important;
        background: #ffffff !important;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
      body {
        padding-top: ${topMargin} !important;
        padding-right: ${rightMargin} !important;
        padding-bottom: ${bottomMargin} !important;
        padding-left: ${leftMargin} !important;
        box-sizing: border-box !important;
      }
      .page-break {
        page-break-before: always !important;
        break-before: page !important;
        clear: both !important;
        padding-top: ${topMargin} !important;
      }
      .absen-ptk-kolektif-sheet, .absen-ptk-rekap-sheet {
        page-break-inside: avoid !important;
      }
      table {
        page-break-inside: avoid !important;
      }
      tr {
        page-break-inside: avoid !important;
        page-break-after: auto;
      }
      thead {
        display: table-header-group;
      }
      .no-print {
        display: none !important;
      }
      .sheet-wrapper {
        box-shadow: none !important;
        border: none !important;
        padding: 0 !important;
        margin: 0 !important;
        max-width: 100% !important;
        width: 100% !important;
      }
    }
    body {
      font-family: 'Times New Roman', Times, serif;
      background: #f1f5f9;
      margin: 0;
      padding: 16px;
      color: #000000;
    }
    .sheet-wrapper {
      background: #ffffff;
      max-width: 1320px;
      margin: 0 auto;
      padding: 16px 22px;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
      border: 1px solid #cbd5e1;
      box-sizing: border-box;
    }
  </style>
</head>
<body>
  <div class="no-print" style="position: sticky; top: 0; z-index: 9999; background: #0f172a; color: #ffffff; padding: 10px 18px; margin: -16px -16px 16px -16px; display: flex; align-items: center; justify-content: space-between; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; font-size: 13px; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.2);">
    <div style="display: flex; align-items: center; gap: 10px;">
      <span style="font-weight: 600; font-size: 13px;">
        Pratinjau Cetak Presensi
      </span>
    </div>
    <div style="display: flex; align-items: center; gap: 8px;">
      <button onclick="window.print()" style="background: #2563eb; color: #ffffff; font-weight: 600; border: none; padding: 6px 16px; border-radius: 6px; cursor: pointer; display: inline-flex; align-items: center; gap: 6px; font-size: 12px;">
        🖨️ Cetak / Simpan PDF
      </button>
      <button onclick="window.close()" style="background: transparent; color: #94a3b8; border: 1px solid #475569; padding: 6px 12px; border-radius: 6px; cursor: pointer; font-size: 12px;">
        Tutup
      </button>
    </div>
  </div>
  <div class="sheet-wrapper">
    ${htmlContent}
  </div>
  <script>
    window.onload = function() {
      document.title = "";
      setTimeout(function() {
        window.print();
      }, 400);
    };
  </script>
</body>
</html>`);
  printWindow.document.close();
}

/**
 * Triggers native browser print window in PORTRAIT format (Default: F4 / Folio 215mm x 330mm or A4 210mm x 297mm)
 * Primary / default format for student attendance registers.
 */
export function printPortraitHtml(
  htmlContent: string,
  title: string = 'Cetak Presensi Siswa (Potret)',
  paperSize: PaperSize = 'F4',
  margins: { top?: string; right?: string; bottom?: string; left?: string } = {}
) {
  const printWindow = window.open('', '_blank', 'width=950,height=850');
  if (!printWindow) {
    alert('Jendela cetak terblokir oleh browser. Harap izinkan pop-up.');
    return;
  }

  const isF4 = paperSize === 'F4';

  const isPresensiSiswa =
    /presensi.*siswa|absen.*siswa|daftar hadir.*peserta didik/i.test(title) ||
    /absen-siswa|peserta didik/i.test(htmlContent);

  // Margins:
  // For Presensi Siswa: top 1cm, right 1cm, bottom 2cm, left 3cm
  // For other portrait: default top 1cm, right 1cm, bottom 2cm, left 3cm if presensi, else default 4mm 6mm
  const topMargin = margins.top || (isPresensiSiswa ? '1cm' : '4mm');
  const rightMargin = margins.right || (isPresensiSiswa ? '1cm' : '6mm');
  const bottomMargin = margins.bottom || (isPresensiSiswa ? '2cm' : '4mm');
  const leftMargin = margins.left || (isPresensiSiswa ? '3cm' : '6mm');

  printWindow.document.write(`<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title></title>
  <style>
    @page {
      size: ${isF4 ? '215mm 330mm' : '210mm 297mm'} portrait;
      margin: 0; /* Menghilangkan header (jam, tgl) dan footer (about:blank) bawaan browser */
    }
    @media print {
      @page {
        size: ${isF4 ? '215mm 330mm' : '210mm 297mm'} portrait;
        margin: 0;
      }
      html, body {
        width: 100% !important;
        margin: 0 !important;
        padding: 0 !important;
        background: #ffffff !important;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
      body {
        padding-top: ${topMargin} !important;
        padding-right: ${rightMargin} !important;
        padding-bottom: ${bottomMargin} !important;
        padding-left: ${leftMargin} !important;
        box-sizing: border-box !important;
      }
      .page-break {
        page-break-before: always !important;
        break-before: page !important;
        clear: both !important;
        padding-top: ${topMargin} !important;
      }
      .absen-siswa-sheet, .absen-ptk-kolektif-sheet, .absen-ptk-rekap-sheet {
        page-break-inside: avoid !important;
      }
      table {
        page-break-inside: auto !important;
      }
      tr {
        page-break-inside: avoid !important;
        page-break-after: auto;
      }
      thead {
        display: table-header-group;
      }
      .no-print {
        display: none !important;
      }
      .sheet-wrapper {
        box-shadow: none !important;
        border: none !important;
        padding: 0 !important;
        margin: 0 !important;
        max-width: 100% !important;
        width: 100% !important;
      }
    }
    body {
      font-family: 'Times New Roman', Times, serif;
      background: #f1f5f9;
      margin: 0;
      padding: 16px;
      color: #000000;
    }
    .sheet-wrapper {
      background: #ffffff;
      max-width: 820px;
      margin: 0 auto;
      padding: 12px 16px;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
      border: 1px solid #cbd5e1;
      box-sizing: border-box;
    }
  </style>
</head>
<body>
  <div class="no-print" style="position: sticky; top: 0; z-index: 9999; background: #0f172a; color: #ffffff; padding: 10px 18px; margin: -16px -16px 14px -16px; display: flex; align-items: center; justify-content: space-between; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; font-size: 13px; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.2);">
    <div style="display: flex; align-items: center; gap: 10px;">
      <span style="font-weight: 600; font-size: 13px;">
        Pratinjau Cetak Presensi Siswa (Potret ${paperSize})
      </span>
      <span style="font-size: 11px; background: #16a34a; color: #ffffff; padding: 2px 8px; border-radius: 9999px; font-weight: bold;">
        Pilihan Utama
      </span>
    </div>
    <div style="display: flex; align-items: center; gap: 8px;">
      <button onclick="window.print()" style="background: #2563eb; color: #ffffff; font-weight: 600; border: none; padding: 6px 16px; border-radius: 6px; cursor: pointer; display: inline-flex; align-items: center; gap: 6px; font-size: 12px;">
        🖨️ Cetak / Simpan PDF
      </button>
      <button onclick="window.close()" style="background: transparent; color: #94a3b8; border: 1px solid #475569; padding: 6px 12px; border-radius: 6px; cursor: pointer; font-size: 12px;">
        Tutup
      </button>
    </div>
  </div>
  <div class="sheet-wrapper">
    ${htmlContent}
  </div>
  <script>
    window.onload = function() {
      document.title = "";
      setTimeout(function() {
        window.print();
      }, 400);
    };
  </script>
</body>
</html>`);
  printWindow.document.close();
}

export interface AbsenGuruOptions {
  guruList: Guru[];
  sekolah: PengaturanSekolah;
  year?: number;
  month?: number; // 1 - 12
  bulanNama?: string;
  holidays?: Record<number, string>; // day -> reason
  mode?: 'kolektif_per_lembar' | 'rekap_bulanan' | 'kolektif';
  ptkPerPage?: number;
  filterKategori?: 'semua' | 'kepala_sekolah' | 'guru' | 'tu';
  showKop?: boolean;
  workSystem?: '5_hari' | '6_hari';
}

const NAMA_HARI_INDONESIA = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const NAMA_BULAN_INDONESIA = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

/**
 * Builds printable Attendance Sheet for PTK (Pendidik & Tenaga Kependidikan)
 * Formats:
 * 1. 'kolektif_per_lembar': Presensi Harian dengan Tanda Tangan Pagi & Sore terbagi rapi per halaman (4 PTK per lembar Landscape F4)
 * 2. 'rekap_bulanan': Format Matriks Resmi Kedinasan BKN/Kemendikbud (Semua PTK dalam 1 Lembar Landscape F4)
 * 3. 'kolektif': Semua PTK dalam satu tabel memanjang
 */
export function buildAbsenGuruHtml(
  guruList: Guru[],
  sekolah: PengaturanSekolah,
  bulanOrOptions: string | AbsenGuruOptions = 'September 2026',
  yearParam?: number,
  monthParam?: number,
  holidaysParam?: Record<number, string>
): string {
  let year = yearParam || 2026;
  let month = monthParam || 9;
  let bulanNama = typeof bulanOrOptions === 'string' ? bulanOrOptions : 'September 2026';
  let holidays: Record<number, string> = holidaysParam || {};
  let mode: 'kolektif_per_lembar' | 'rekap_bulanan' | 'kolektif' = 'kolektif_per_lembar';
  let ptkPerPage = 5;
  let filterKategori: 'semua' | 'kepala_sekolah' | 'guru' | 'tu' = 'semua';
  let showKop = false; // Pilihan utama: cetak presensi tanpa KOP
  let workSystem: '5_hari' | '6_hari' = '5_hari';

  if (typeof bulanOrOptions === 'object') {
    year = bulanOrOptions.year || 2026;
    month = bulanOrOptions.month || 9;
    bulanNama = bulanOrOptions.bulanNama || `${NAMA_BULAN_INDONESIA[month - 1]} ${year}`;
    holidays = bulanOrOptions.holidays || {};
    mode = bulanOrOptions.mode || 'kolektif_per_lembar';
    ptkPerPage = bulanOrOptions.ptkPerPage || 5;
    filterKategori = bulanOrOptions.filterKategori || 'semua';
    showKop = bulanOrOptions.showKop ?? false;
    workSystem = bulanOrOptions.workSystem || '5_hari';
  }

  const workSystemLabel = workSystem === '5_hari' ? 'Sistem 5 Hari Kerja (Sabtu & Minggu Libur)' : 'Sistem 6 Hari Kerja (Hanya Minggu Libur)';

  // Filter list if requested
  const targetList = filterKategori === 'semua'
    ? guruList
    : guruList.filter((g) => g.jenisPtk === filterKategori);

  const activePTKList = targetList.length > 0 ? targetList : guruList;

  // Jumlah hari dalam bulan
  const totalDays = new Date(year, month, 0).getDate();
  const holidayCount = Object.keys(holidays).length;
  const effectiveDays = Math.max(0, totalDays - holidayCount);

  const kopHtml = showKop ? buildOfficialKopHtml(sekolah, true) : '';

  // =========================================================================
  // FORMAT 1: FORMAT MATRIKS REKAPITULASI BULANAN PTK (SEMUA PTK 1 LEMBAR)
  // =========================================================================
  if (mode === 'rekap_bulanan') {
    const tglColWidth = 15;
    const rekapColWidth = 16;
    const parafColWidth = 50;
    const noColWidth = 20;
    const namaColWidth = 140;
    const jabColWidth = 65;

    return `
      <div class="absen-ptk-rekap-sheet" style="font-family: 'Times New Roman', serif; color: #000; width: 100%; margin: 0 auto; page-break-inside: avoid;">
        ${kopHtml}

        <div style="text-align: center; margin-top: 1pt; margin-bottom: 3pt;">
          <h3 style="margin: 0; text-decoration: underline; font-size: 10pt; font-weight: bold; text-transform: uppercase; letter-spacing: 0.5px; line-height: 1.15;">
            DAFTAR REKAPITULASI PRESENSI BULANAN PENDIDIK & TENAGA KEPENDIDIKAN (PTK)
          </h3>
          <p style="margin: 1pt 0 0 0; font-size: 8pt; line-height: 1.15;">
            Bulan: <strong>${bulanNama}</strong> &nbsp;|&nbsp; Tahun Ajaran 2026/2027
          </p>
        </div>

        <table width="100%" border="1" cellspacing="0" cellpadding="0" class="absen-ptk-rekap-table" style="width: 100%; border-collapse: collapse; font-size: 6.0pt; border: 1.5pt solid #000; table-layout: fixed; mso-table-layout-alt: fixed;">
          <colgroup>
            <col width="${noColWidth}" style="width: ${noColWidth}pt;" />
            <col width="${namaColWidth}" style="width: ${namaColWidth}pt;" />
            <col width="${jabColWidth}" style="width: ${jabColWidth}pt;" />
            ${Array.from({ length: totalDays })
              .map(() => `<col width="${tglColWidth}" style="width: ${tglColWidth}pt;" />`)
              .join('')}
            <col width="${rekapColWidth}" style="width: ${rekapColWidth}pt;" />
            <col width="${rekapColWidth}" style="width: ${rekapColWidth}pt;" />
            <col width="${rekapColWidth}" style="width: ${rekapColWidth}pt;" />
            <col width="${rekapColWidth}" style="width: ${rekapColWidth}pt;" />
            <col width="${rekapColWidth}" style="width: ${rekapColWidth}pt;" />
            <col width="${parafColWidth}" style="width: ${parafColWidth}pt;" />
          </colgroup>
          <thead>
            <tr style="background: #f1f5f9; text-align: center; height: 13pt; mso-height-rule: exactly;">
              <th rowspan="2" width="${noColWidth}" style="width: ${noColWidth}pt; height: 22pt; padding: 1px 0; border: 1px solid #000; font-weight: bold; font-size: 6.5pt; text-align: center; vertical-align: middle;">No</th>
              <th rowspan="2" width="${namaColWidth}" style="width: ${namaColWidth}pt; height: 22pt; padding: 1px 2px; border: 1px solid #000; font-weight: bold; text-align: left; font-size: 6.5pt; vertical-align: middle;">Nama Lengkap PTK & NIP</th>
              <th rowspan="2" width="${jabColWidth}" style="width: ${jabColWidth}pt; height: 22pt; padding: 1px 1px; border: 1px solid #000; font-weight: bold; font-size: 6.5pt; text-align: center; vertical-align: middle;">Jabatan / Gol</th>
              <th colspan="${totalDays}" style="padding: 1px; border: 1px solid #000; font-weight: bold; font-size: 6.5pt;">Tanggal</th>
              <th colspan="5" style="padding: 1px; border: 1px solid #000; font-weight: bold; background: #e0f2fe; font-size: 6.5pt;">Rekapitulasi</th>
              <th rowspan="2" width="${parafColWidth}" style="width: ${parafColWidth}pt; height: 22pt; padding: 1px 1px; border: 1px solid #000; font-weight: bold; font-size: 6.5pt; text-align: center; vertical-align: middle;">Paraf / TTD</th>
            </tr>
            <tr style="background: #f8fafc; text-align: center; font-size: 6pt; font-weight: bold; height: 9.5pt; mso-height-rule: exactly;">
              ${Array.from({ length: totalDays })
                .map((_, i) => {
                  const d = i + 1;
                  const isHol = !!holidays[d];
                  return `<th width="${tglColWidth}" style="width: ${tglColWidth}pt; height: 9.5pt; padding: 0; border: 1px solid #000; font-size: 6pt; vertical-align: middle; ${
                    isHol ? 'background: #fee2e2; color: #b91c1c;' : ''
                  }">${d}</th>`;
                })
                .join('')}
              <th width="${rekapColWidth}" style="width: ${rekapColWidth}pt; height: 9.5pt; padding: 0; border: 1px solid #000; background: #e0f2fe; font-size: 6pt; vertical-align: middle;" title="Hadir">H</th>
              <th width="${rekapColWidth}" style="width: ${rekapColWidth}pt; height: 9.5pt; padding: 0; border: 1px solid #000; background: #e0f2fe; font-size: 6pt; vertical-align: middle;" title="Sakit">S</th>
              <th width="${rekapColWidth}" style="width: ${rekapColWidth}pt; height: 9.5pt; padding: 0; border: 1px solid #000; background: #e0f2fe; font-size: 6pt; vertical-align: middle;" title="Izin">I</th>
              <th width="${rekapColWidth}" style="width: ${rekapColWidth}pt; height: 9.5pt; padding: 0; border: 1px solid #000; background: #e0f2fe; font-size: 6pt; vertical-align: middle;" title="Dinas Luar">DL</th>
              <th width="${rekapColWidth}" style="width: ${rekapColWidth}pt; height: 9.5pt; padding: 0; border: 1px solid #000; background: #e0f2fe; font-size: 6pt; vertical-align: middle;" title="Tanpa Keterangan">TK</th>
            </tr>
          </thead>
          <tbody>
            ${activePTKList
              .map((ptk, idx) => `
              <tr style="height: 11pt; mso-height-rule: exactly;">
                <td width="${noColWidth}" style="width: ${noColWidth}pt; height: 11pt; padding: 0 1px; border: 1px solid #000; text-align: center; vertical-align: middle; font-size: 6pt; mso-line-height-rule: exactly; line-height: 11pt;">${idx + 1}</td>
                <td width="${namaColWidth}" style="width: ${namaColWidth}pt; height: 11pt; padding: 0 2px; border: 1px solid #000; text-align: left; vertical-align: middle;">
                  <strong style="font-size: 6.5pt; line-height: 1.05; display: block;">${ptk.nama}</strong>
                  <span style="font-size: 5.5pt; color: #334155; line-height: 1.0; display: block;">
                    ${ptk.nip && ptk.nip !== '-' ? 'NIP. ' + ptk.nip : (ptk.nuptk ? 'NUPTK. ' + ptk.nuptk : '-')}
                  </span>
                </td>
                <td width="${jabColWidth}" style="width: ${jabColWidth}pt; height: 11pt; padding: 0 1px; border: 1px solid #000; text-align: center; vertical-align: middle; font-size: 5.5pt; line-height: 1.05;">
                  ${ptk.jabatan || 'Guru'}<br/>
                  <span style="font-size: 5pt; color: #475569;">${ptk.pangkatGol || ''}</span>
                </td>
                ${Array.from({ length: totalDays })
                  .map((_, i) => {
                    const d = i + 1;
                    const isHol = !!holidays[d];
                    if (isHol) {
                      return `<td width="${tglColWidth}" style="width: ${tglColWidth}pt; height: 11pt; padding: 0; border: 1px solid #000; background-color: #fee2e2; color: #b91c1c; text-align: center; font-size: 5.5pt; font-weight: bold; vertical-align: middle; mso-line-height-rule: exactly; line-height: 11pt;">L</td>`;
                    }
                    return `<td width="${tglColWidth}" style="width: ${tglColWidth}pt; height: 11pt; padding: 0; border: 1px solid #000; text-align: center; font-size: 5.5pt; vertical-align: middle; mso-line-height-rule: exactly; line-height: 11pt;">&nbsp;</td>`;
                  })
                  .join('')}
                <td width="${rekapColWidth}" style="width: ${rekapColWidth}pt; height: 11pt; padding: 0; border: 1px solid #000; text-align: center; font-size: 5.5pt; vertical-align: middle; mso-line-height-rule: exactly; line-height: 11pt;">&nbsp;</td>
                <td width="${rekapColWidth}" style="width: ${rekapColWidth}pt; height: 11pt; padding: 0; border: 1px solid #000; text-align: center; font-size: 5.5pt; vertical-align: middle; mso-line-height-rule: exactly; line-height: 11pt;">&nbsp;</td>
                <td width="${rekapColWidth}" style="width: ${rekapColWidth}pt; height: 11pt; padding: 0; border: 1px solid #000; text-align: center; font-size: 5.5pt; vertical-align: middle; mso-line-height-rule: exactly; line-height: 11pt;">&nbsp;</td>
                <td width="${rekapColWidth}" style="width: ${rekapColWidth}pt; height: 11pt; padding: 0; border: 1px solid #000; text-align: center; font-size: 5.5pt; vertical-align: middle; mso-line-height-rule: exactly; line-height: 11pt;">&nbsp;</td>
                <td width="${rekapColWidth}" style="width: ${rekapColWidth}pt; height: 11pt; padding: 0; border: 1px solid #000; text-align: center; font-size: 5.5pt; vertical-align: middle; mso-line-height-rule: exactly; line-height: 11pt;">&nbsp;</td>
                <td width="${parafColWidth}" style="width: ${parafColWidth}pt; height: 11pt; padding: 0; border: 1px solid #000; text-align: center; vertical-align: middle; mso-line-height-rule: exactly; line-height: 11pt;">&nbsp;</td>
              </tr>
            `)
              .join('')}
          </tbody>
        </table>

        <!-- Ringkasan & Tanda Tangan Pengesahan -->
        <table width="100%" border="0" cellpadding="0" cellspacing="0" style="width: 100%; margin-top: 3pt; border-collapse: collapse; border: none; font-size: 7.5pt; font-family: 'Times New Roman', serif;">
          <tr>
            <td style="width: 62%; vertical-align: top; text-align: left; line-height: 1.2; border: none; padding-right: 12px;">
              <strong>Keterangan Presensi Bulan ${bulanNama}:</strong><br/>
              • Hari Kalender: <strong>${totalDays} Hari</strong> &nbsp;|&nbsp;
              • Hari Libur: <strong>${holidayCount} Hari</strong> &nbsp;|&nbsp;
              • Hari Efektif: <strong>${effectiveDays} Hari</strong> (${workSystemLabel})<br/>
              <span style="font-size: 6.5pt; color: #475569; font-style: italic;">
                * Keterangan Simbol: <strong>H</strong> = Hadir, <strong>S</strong> = Sakit, <strong>I</strong> = Izin, <strong>DL</strong> = Dinas Luar, <strong>TK</strong> = Tanpa Keterangan, <strong>L</strong> = Libur Resmi.
              </span>
            </td>
            <td style="width: 38%; vertical-align: top; text-align: center; border: none; line-height: 1.15;">
              <p style="margin: 0; font-size: 7.5pt;">Pekutatan, ${formatTanggalIndonesia(new Date().toISOString())}</p>
              <p style="margin: 0; font-size: 7.5pt; font-weight: bold;">Kepala ${formatNamaSekolahIsi(sekolah?.namaSekolah)},</p>
              <p style="margin: 0; font-size: 16pt; line-height: 1; mso-line-height-rule: exactly;">&nbsp;</p>
              <p style="margin: 0; font-size: 8pt; font-weight: bold; text-decoration: underline;">${sekolah.kepalaSekolah}</p>
              <p style="margin: 0; font-size: 7.5pt;">NIP. ${sekolah.nipKepalaSekolah}</p>
            </td>
          </tr>
        </table>
      </div>
    `;
  }

  // =========================================================================
  // FORMAT 2: FORMAT HARIAN DENGAN TANDA TANGAN PAGI - SORE (Buku Absensi PTK)
  // (Diatur rapi per lembar Landscape F4 dengan 5 PTK per lembar sesuai standar)
  // =========================================================================
  const bulanHanyaNama = NAMA_BULAN_INDONESIA[month - 1];

  const buildCollectiveTableSheet = (
    ptkSubList: Guru[],
    pageInfo?: { current: number; total: number },
    isLast: boolean = true
  ) => {
    const count = ptkSubList.length;
    // Total lebar tabel dalam points untuk Landscape F4: ~820 pt dengan margin samping 6mm
    // Dibuat lebih lega untuk Pagi, Sore, dan TTD
    const noColPt = 20;
    const dateColPt = 78;
    const totalRemainingPt = 820 - noColPt - dateColPt; // ~722 pt
    const ptkBlockPt = count > 0 ? Math.floor(totalRemainingPt / count) : 144; // ~144 pt per PTK pada kelipatan 5
    
    // 4 Sub-kolom per PTK (Pagi, TTD, Sore, TTD) - dibuat lebih lega dan proporsional
    const subPagiPt = Math.floor(ptkBlockPt * 0.21); // ~30 pt (cukup untuk jam "07.00")
    const subTtdPt = Math.floor((ptkBlockPt - subPagiPt * 2) / 2); // ~42 pt (lebih lega untuk tanda tangan)
    const subSorePt = subPagiPt; // ~30 pt (cukup untuk jam "14.30")
    const subTtdSorePt = ptkBlockPt - (subPagiPt + subTtdPt + subSorePt); // ~42 pt (lebih lega untuk tanda tangan)
    const totalPtkColsPt = ptkBlockPt * count;
    const rowHeightPt = showKop ? 10 : 12; // Lebih lega saat tanpa KOP (12pt vs 10pt)
    const rowHeightPx = showKop ? 13 : 16;

    return `
      <div class="absen-ptk-kolektif-sheet" style="font-family: 'Times New Roman', serif; color: #000; width: 100%; margin: 0 auto; page-break-inside: avoid; break-inside: avoid;">
        ${kopHtml}

        <div style="text-align: center; margin-top: ${showKop ? '1pt' : '2pt'}; margin-bottom: ${showKop ? '3pt' : '5pt'};">
          <h3 style="margin: 0; text-decoration: underline; font-size: ${showKop ? '9.5pt' : '10.5pt'}; font-weight: bold; text-transform: uppercase; letter-spacing: 0.5px; line-height: 1.15;">
            DAFTAR HADIR / PRESENSI PENDIDIK & TENAGA KEPENDIDIKAN (PTK)
          </h3>
          <p style="margin: 1.5pt 0 0 0; font-size: ${showKop ? '8.0pt' : '8.5pt'}; line-height: 1.15;">
            Bulan: <strong>${bulanNama}</strong> &nbsp;|&nbsp; Tahun Ajaran 2026/2027
            ${pageInfo && pageInfo.total > 1 ? ` &nbsp;|&nbsp; Halaman <strong>${pageInfo.current} dari ${pageInfo.total}</strong>` : ''}
          </p>
        </div>

        <table width="100%" border="1" cellspacing="0" cellpadding="0" class="absen-ptk-table" style="width: 100%; border-collapse: collapse; font-size: 6.5pt; border: 1.5pt solid #000; table-layout: fixed; mso-table-layout-alt: fixed; margin: 0 auto;">
          <colgroup>
            <col width="${noColPt}" style="width: ${noColPt}pt;" />
            <col width="${dateColPt}" style="width: ${dateColPt}pt;" />
            ${ptkSubList
              .map(
                () => `
              <col width="${subPagiPt}" style="width: ${subPagiPt}pt;" />
              <col width="${subTtdPt}" style="width: ${subTtdPt}pt;" />
              <col width="${subSorePt}" style="width: ${subSorePt}pt;" />
              <col width="${subTtdSorePt}" style="width: ${subTtdSorePt}pt;" />
            `
              )
              .join('')}
          </colgroup>
          <thead style="display: table-header-group; mso-yfti-tblheader: yes;">
            <tr style="background: #f1f5f9; text-align: center; height: ${showKop ? '21pt' : '23pt'}; mso-height-rule: exactly;" height="${showKop ? 27 : 30}">
              <th rowspan="2" width="${noColPt}" style="width: ${noColPt}pt; padding: 2px 0; border: 1px solid #000; font-weight: bold; font-size: 7pt; text-align: center; vertical-align: middle;">No</th>
              <th rowspan="2" width="${dateColPt}" style="width: ${dateColPt}pt; padding: 2px 3px; border: 1px solid #000; font-weight: bold; text-align: left; font-size: 7pt; vertical-align: middle;">Hari / Tanggal</th>
              ${ptkSubList
                .map(
                  (ptk, idx) => {
                    const globalIdx = (pageInfo ? (pageInfo.current - 1) * ptkPerPage : 0) + idx + 1;
                    return `
                <th colspan="4" width="${ptkBlockPt}" style="width: ${ptkBlockPt}pt; height: ${showKop ? '21pt' : '23pt'}; padding: 2px 2px; border: 1px solid #000; text-align: center; vertical-align: middle; background: #e2e8f0;">
                  <strong style="font-size: 7pt; line-height: 1.15; display: block; color: #000;">${globalIdx}. ${ptk.nama}</strong>
                  <span style="font-size: 6pt; font-weight: normal; color: #1e293b; line-height: 1.1; display: block; margin-top: 1.5px;">
                    ${ptk.nip && ptk.nip !== '-' ? 'NIP. ' + ptk.nip : (ptk.nuptk ? 'NUPTK. ' + ptk.nuptk : (ptk.jabatan || 'PTK'))}
                  </span>
                </th>
              `;
                  }
                )
                .join('')}
            </tr>
            <tr style="background: #f8fafc; text-align: center; font-size: 6.5pt; font-weight: bold; height: 11pt; mso-height-rule: exactly;" height="14">
              ${ptkSubList
                .map(
                  () => `
                <th width="${subPagiPt}" style="width: ${subPagiPt}pt; height: 11pt; padding: 0; border: 1px solid #000; font-size: 6.5pt; vertical-align: middle; text-align: center;">Pagi</th>
                <th width="${subTtdPt}" style="width: ${subTtdPt}pt; height: 11pt; padding: 0; border: 1px solid #000; font-size: 6.5pt; vertical-align: middle; text-align: center;">TTD</th>
                <th width="${subSorePt}" style="width: ${subSorePt}pt; height: 11pt; padding: 0; border: 1px solid #000; font-size: 6.5pt; vertical-align: middle; text-align: center;">Sore</th>
                <th width="${subTtdSorePt}" style="width: ${subTtdSorePt}pt; height: 11pt; padding: 0; border: 1px solid #000; font-size: 6.5pt; vertical-align: middle; text-align: center;">TTD</th>
              `
                )
                .join('')}
            </tr>
          </thead>
          <tbody>
            ${Array.from({ length: totalDays })
              .map((_, i) => {
                const day = i + 1;
                const dateObj = new Date(year, month - 1, day);
                const dayName = NAMA_HARI_INDONESIA[dateObj.getDay()];
                const dayPadded = String(day).padStart(2, '0');
                const monthPadded = String(month).padStart(2, '0');
                const tglString = `${dayName}, ${dayPadded}/${monthPadded}`;
                const isHoliday = !!holidays[day];
                const holidayNote = holidays[day] || 'Libur';

                if (isHoliday) {
                  return `
                    <tr style="background-color: #fef2f2; text-align: center; height: ${rowHeightPt}pt; mso-height-rule: exactly;" height="${rowHeightPx}">
                      <td width="${noColPt}" style="width: ${noColPt}pt; height: ${rowHeightPt}pt; padding: 0; border: 1px solid #000; font-weight: bold; color: #b91c1c; text-align: center; font-size: 6pt; vertical-align: middle; line-height: ${rowHeightPt}pt;">${day}</td>
                      <td width="${dateColPt}" style="width: ${dateColPt}pt; height: ${rowHeightPt}pt; padding: 0 3px; border: 1px solid #000; font-weight: bold; color: #b91c1c; text-align: left; white-space: nowrap; font-size: 6pt; vertical-align: middle; line-height: ${rowHeightPt}pt;">
                        ${tglString}
                      </td>
                      <td colspan="${ptkSubList.length * 4}" width="${totalPtkColsPt}" style="width: ${totalPtkColsPt}pt; height: ${rowHeightPt}pt; padding: 0 3px; border: 1px solid #000; font-weight: bold; color: #b91c1c; background-color: #fee2e2; font-size: 6pt; text-align: center; vertical-align: middle; line-height: ${rowHeightPt}pt;">
                        LIBUR - ${holidayNote.toUpperCase()}
                      </td>
                    </tr>
                  `;
                }

                return `
                  <tr style="height: ${rowHeightPt}pt; mso-height-rule: exactly;" height="${rowHeightPx}">
                    <td width="${noColPt}" style="width: ${noColPt}pt; height: ${rowHeightPt}pt; padding: 0; border: 1px solid #000; text-align: center; font-size: 6pt; vertical-align: middle; line-height: ${rowHeightPt}pt;">${day}</td>
                    <td width="${dateColPt}" style="width: ${dateColPt}pt; height: ${rowHeightPt}pt; padding: 0 3px; border: 1px solid #000; text-align: left; white-space: nowrap; font-size: 6pt; vertical-align: middle; line-height: ${rowHeightPt}pt;">${tglString}</td>
                    ${ptkSubList
                      .map(
                        () => `
                      <td width="${subPagiPt}" style="width: ${subPagiPt}pt; height: ${rowHeightPt}pt; border: 1px solid #000; text-align: center; font-size: 5.8pt; vertical-align: middle; padding: 0; line-height: ${rowHeightPt}pt;">&nbsp;</td>
                      <td width="${subTtdPt}" style="width: ${subTtdPt}pt; height: ${rowHeightPt}pt; border: 1px solid #000; text-align: center; font-size: 5.8pt; vertical-align: middle; padding: 0; line-height: ${rowHeightPt}pt;">&nbsp;</td>
                      <td width="${subSorePt}" style="width: ${subSorePt}pt; height: ${rowHeightPt}pt; border: 1px solid #000; text-align: center; font-size: 5.8pt; vertical-align: middle; padding: 0; line-height: ${rowHeightPt}pt;">&nbsp;</td>
                      <td width="${subTtdSorePt}" style="width: ${subTtdSorePt}pt; height: ${rowHeightPt}pt; border: 1px solid #000; text-align: center; font-size: 5.8pt; vertical-align: middle; padding: 0; line-height: ${rowHeightPt}pt;">&nbsp;</td>
                    `
                      )
                      .join('')}
                  </tr>
                `;
              })
              .join('')}
          </tbody>
        </table>

        <!-- Ringkasan Keterangan & Tanda Tangan Pengesahan Kepala Sekolah -->
        <table width="100%" border="0" cellpadding="0" cellspacing="0" style="width: 100%; margin-top: 4pt; border-collapse: collapse; border: none; font-size: 7pt; font-family: 'Times New Roman', serif; page-break-inside: avoid; break-inside: avoid;">
          <tr>
            <td style="width: 60%; vertical-align: top; text-align: left; line-height: 1.2; border: none; padding-right: 12px;">
              <strong>Keterangan Presensi ${bulanNama}:</strong><br/>
              • Hari Kalender: <strong>${totalDays} Hari</strong> &nbsp;|&nbsp;
              • Hari Libur: <strong>${holidayCount} Hari</strong> &nbsp;|&nbsp;
              • Hari Kerja Efektif: <strong>${effectiveDays} Hari</strong> (${workSystemLabel})<br/>
              <span style="font-size: 6pt; color: #475569; font-style: italic;">
                * Setiap PTK wajib mengisi jam kehadiran pagi, tanda tangan, jam pulang sore, dan tanda tangan.
              </span>
            </td>
            <td style="width: 40%; vertical-align: top; text-align: center; border: none; line-height: 1.15;">
              <p style="margin: 0; font-size: 7pt;">Pekutatan, ${totalDays} ${bulanHanyaNama} ${year}</p>
              <p style="margin: 0; font-size: 7pt; font-weight: bold;">Kepala ${formatNamaSekolahIsi(sekolah?.namaSekolah)},</p>
              <div style="height: 24pt; line-height: 24pt; font-size: 1pt;">&nbsp;</div>
              <p style="margin: 0; font-size: 7.5pt; font-weight: bold; text-decoration: underline;">${sekolah?.kepalaSekolah || 'Gede Ariasa, S.Pd'}</p>
              <p style="margin: 0; font-size: 7pt;">NIP. ${sekolah?.nipKepalaSekolah || '198906232014031002'}</p>
            </td>
          </tr>
        </table>
      </div>
      ${
        !isLast
          ? `<div class="page-break" style="page-break-before: always; break-before: page; clear: both;"></div>`
          : ''
      }
    `;
  };

  // Aturan Kelipatan 5 PTK: Setiap jumlah PTK kelipatan 5 memerlukan tepat 1 halaman
  // (misal: 5 PTK = 1 halaman, 10 PTK = 2 halaman, 15 PTK = 3 halaman, dst.)
  const pages: Guru[][] = [];
  for (let i = 0; i < activePTKList.length; i += ptkPerPage) {
    pages.push(activePTKList.slice(i, i + ptkPerPage));
  }
  return pages
    .map((batch, idx) =>
      buildCollectiveTableSheet(
        batch,
        { current: idx + 1, total: pages.length },
        idx === pages.length - 1
      )
    )
    .join('\n');
}

export const buildAbsenPTKHtml = buildAbsenGuruHtml;

/**
 * Exports Attendance Sheet for PTK directly to MS Word (.doc) with F4 Landscape layout
 */
export function exportAbsenPTKToWord(
  guruList: Guru[],
  sekolah: PengaturanSekolah,
  options: AbsenGuruOptions,
  paperSize: PaperSize = 'F4'
) {
  const month = options.month || 9;
  const year = options.year || 2026;
  const bulanNama = options.bulanNama || `${NAMA_BULAN_INDONESIA[month - 1]} ${year}`;
  const html = buildAbsenGuruHtml(guruList, sekolah, options);
  const cleanBulan = bulanNama.replace(/\s+/g, '_');
  const filename = `Presensi_PTK_${cleanBulan}_${paperSize}_Landscape`;
  exportToWord(filename, html, paperSize, 'landscape');
}

export interface AbsenSiswaOptions {
  siswaList: Siswa[];
  kelas: string;
  sekolah: PengaturanSekolah;
  year?: number;
  month?: number; // 1 - 12
  bulanNama?: string;
  holidays?: Record<number, string>; // day -> reason
  semester?: string;
  tahunAjaran?: string;
  showKop?: boolean;
  orientation?: 'portrait' | 'landscape'; // Default: 'portrait' (Pilihan Utama)
  paperSize?: PaperSize;
  workSystem?: '5_hari' | '6_hari';
  attendanceByDay?: Record<number, Record<string, StatusPresensi>>; // day (1..31) -> siswaId -> H/S/I/A
}

/**
 * Builds printable Attendance Sheet for Siswa in Portrait (Default/Pilihan Utama) or Landscape format,
 * Columns: No, Nama Siswa (with NISN/NIS, L/P), Tanggal (1..30/31 with highlighted holidays), and Recap
 */
export function buildAbsenSiswaHtml(
  siswaList: Siswa[],
  kelasParam: string = 'Semua',
  sekolah: PengaturanSekolah,
  bulanOrOptions: string | AbsenSiswaOptions = 'September 2026',
  yearParam?: number,
  monthParam?: number,
  holidaysParam?: Record<number, string>
): string {
  let kelas = kelasParam;
  let year = yearParam || 2026;
  let month = monthParam || 9;
  let bulanNama = typeof bulanOrOptions === 'string' ? bulanOrOptions : 'September 2026';
  let holidays: Record<number, string> = holidaysParam || {};
  let semester = 'Ganjil';
  let tahunAjaran = '2026/2027';
  let showKop = false; // Default pilihan utama tanpa KOP
  let orientation: 'portrait' | 'landscape' = 'portrait'; // Default pilihan utama: Potret
  let workSystem: '5_hari' | '6_hari' = '5_hari';
  let attendanceByDay: Record<number, Record<string, StatusPresensi>> = {};

  if (typeof bulanOrOptions === 'object') {
    kelas = bulanOrOptions.kelas || kelas;
    year = bulanOrOptions.year || 2026;
    month = bulanOrOptions.month || 9;
    bulanNama = bulanOrOptions.bulanNama || `${NAMA_BULAN_INDONESIA[month - 1]} ${year}`;
    holidays = bulanOrOptions.holidays || {};
    semester = bulanOrOptions.semester || 'Ganjil';
    tahunAjaran = bulanOrOptions.tahunAjaran || '2026/2027';
    showKop = bulanOrOptions.showKop ?? false;
    orientation = bulanOrOptions.orientation || 'portrait';
    workSystem = bulanOrOptions.workSystem || '5_hari';
    attendanceByDay = bulanOrOptions.attendanceByDay || {};
  }

  const workSystemLabel = workSystem === '5_hari' ? 'Sistem 5 Hari Kerja (Sabtu & Minggu Libur)' : 'Sistem 6 Hari Kerja (Hanya Minggu Libur)';

  const isPortrait = orientation === 'portrait';
  const filtered = sortSiswa(kelas && kelas !== 'Semua' ? siswaList.filter((s) => s.kelas === kelas) : siswaList);
  const totalDays = new Date(year, month, 0).getDate();
  const holidayCount = Object.keys(holidays).length;
  const effectiveDays = Math.max(0, totalDays - holidayCount);

  const jmlL = filtered.filter((s) => s.jenisKelamin === 'L').length;
  const jmlP = filtered.filter((s) => s.jenisKelamin === 'P').length;

  const kopHtml = showKop ? buildOfficialKopHtml(sekolah, true) : '';

  if (isPortrait) {
    // FORMAT POTRET (Pilihan Utama - Standar Buku Absen Tegak)
    return `
      <div class="absen-siswa-sheet absen-siswa-portrait" style="font-family: 'Times New Roman', serif; color: #000; width: 100%; box-sizing: border-box;">
        ${kopHtml}

        <div style="text-align: center; margin-top: ${showKop ? '2pt' : '3pt'}; margin-bottom: 6px;">
          <h3 style="margin: 0; text-decoration: underline; font-size: 11.5pt; font-weight: bold; text-transform: uppercase; letter-spacing: 0.3px;">
            DAFTAR HADIR / PRESENSI PESERTA DIDIK
          </h3>
          <p style="margin: 2px 0 0 0; font-size: 8.5pt; color: #111;">
            Kelas: <strong>${kelas || 'Semua Kelas'}</strong> &nbsp;|&nbsp;
            Bulan: <strong>${bulanNama}</strong> &nbsp;|&nbsp;
            Semester: <strong>${semester}</strong> &nbsp;|&nbsp;
            Tahun Ajaran <strong>${tahunAjaran}</strong>
          </p>
        </div>

        <!-- Tabel Presensi Format Potret Teroptimasi Rapi -->
        <table style="width: 100%; border-collapse: collapse; font-size: 7pt; table-layout: fixed;" border="1" cellpadding="0" cellspacing="0">
          <colgroup>
            <col style="width: 18px;" />
            <col style="width: 42px;" />
            <col style="width: 135px;" />
            <col style="width: 18px;" />
            ${Array.from({ length: totalDays }).map(() => `<col style="width: 13.5px;" />`).join('')}
            <col style="width: 13px;" />
            <col style="width: 13px;" />
            <col style="width: 13px;" />
            <col style="width: 14px;" />
          </colgroup>
          <thead>
            <tr style="background: #f1f5f9; text-align: center;">
              <th rowspan="2" style="width: 18px; padding: 3px 1px; border: 1px solid #000;">No</th>
              <th rowspan="2" style="width: 42px; padding: 3px 1px; border: 1px solid #000; line-height: 1.1;">NIS /<br/>NISN</th>
              <th rowspan="2" style="width: 135px; padding: 3px 4px; border: 1px solid #000; text-align: left;">Nama Peserta Didik</th>
              <th rowspan="2" style="width: 18px; padding: 3px 1px; border: 1px solid #000;">L/P</th>
              <th colspan="${totalDays}" style="padding: 2px 1px; border: 1px solid #000; font-size: 7pt;">Tanggal Bulan ${bulanNama}</th>
              <th colspan="4" style="width: 53px; padding: 2px 1px; border: 1px solid #000; font-size: 6.5pt;">Rekap</th>
            </tr>
            <tr style="background: #f8fafc; text-align: center; font-size: 6.5pt;">
              ${Array.from({ length: totalDays })
                .map((_, i) => {
                  const d = i + 1;
                  const isHol = !!holidays[d];
                  return `
                    <th style="width: 13.5px; min-width: 13.5px; max-width: 13.5px; padding: 2px 0px; box-sizing: border-box; border: 1px solid #000; ${
                      isHol ? 'background: #fee2e2; color: #b91c1c; font-weight: bold;' : ''
                    }">
                      ${d}
                    </th>
                  `;
                })
                .join('')}
              <th style="width: 13px; padding: 2px 0; border: 1px solid #000; background: #e0f2fe;" title="Sakit">S</th>
              <th style="width: 13px; padding: 2px 0; border: 1px solid #000; background: #e0f2fe;" title="Izin">I</th>
              <th style="width: 13px; padding: 2px 0; border: 1px solid #000; background: #e0f2fe;" title="Alpa">A</th>
              <th style="width: 14px; padding: 2px 0; border: 1px solid #000; background: #e0f2fe;" title="Total / Jml">Jml</th>
            </tr>
          </thead>
          <tbody>
            ${filtered
              .map((s, idx) => {
                let countS = 0;
                let countI = 0;
                let countA = 0;
                let hasAny = false;
                const dayCells = Array.from({ length: totalDays })
                  .map((_, i) => {
                    const d = i + 1;
                    const isHol = !!holidays[d];
                    const st = !isHol ? attendanceByDay[d]?.[s.id] : undefined;
                    if (st) {
                      hasAny = true;
                      if (st === 'S') countS++;
                      else if (st === 'I') countI++;
                      else if (st === 'A') countA++;
                    }
                    const statusStyle =
                      st === 'S'
                        ? 'color: #b45309; font-weight: bold;'
                        : st === 'I'
                        ? 'color: #1d4ed8; font-weight: bold;'
                        : st === 'A'
                        ? 'color: #b91c1c; font-weight: bold; background: #fef2f2;'
                        : st === 'H'
                        ? 'color: #15803d; font-weight: bold;'
                        : '';
                    return `
                      <td style="width: 13.5px; min-width: 13.5px; max-width: 13.5px; box-sizing: border-box; border: 1px solid #000; height: 18px; text-align: center; font-size: 6.5pt; ${
                        isHol ? 'background: #fecaca; color: #b91c1c; font-weight: bold;' : statusStyle
                      }">
                        ${isHol ? 'L' : st || ''}
                      </td>
                    `;
                  })
                  .join('');
                const totalAbsen = countS + countI + countA;
                return `
              <tr>
                <td style="padding: 2px 1px; text-align: center; border: 1px solid #000; font-size: 7pt;">${idx + 1}</td>
                <td style="padding: 2px 1px; text-align: center; font-size: 6.5pt; border: 1px solid #000; line-height: 1.1;">
                  <div style="font-weight: 600;">${s.nis || '-'}</div>
                  ${s.nisn ? `<div style="font-size: 5.5pt; color: #555;">${s.nisn}</div>` : ''}
                </td>
                <td style="padding: 2px 4px; border: 1px solid #000; text-align: left; font-size: 6.8pt; font-weight: 600; line-height: 1.15; word-break: normal; overflow-wrap: break-word; white-space: normal;">
                  ${s.nama}
                </td>
                <td style="padding: 2px 1px; text-align: center; border: 1px solid #000; font-size: 7pt;">${s.jenisKelamin}</td>
                ${dayCells}
                <td style="border: 1px solid #000; text-align: center; font-size: 6.5pt;">${hasAny ? (countS || '') : ''}</td>
                <td style="border: 1px solid #000; text-align: center; font-size: 6.5pt;">${hasAny ? (countI || '') : ''}</td>
                <td style="border: 1px solid #000; text-align: center; font-size: 6.5pt;">${hasAny ? (countA || '') : ''}</td>
                <td style="border: 1px solid #000; text-align: center; font-size: 6.5pt; font-weight: bold;">${hasAny ? (totalAbsen || 0) : ''}</td>
              </tr>
            `;
              })
              .join('')}
          </tbody>
        </table>

        <!-- Catatan, Rekapitulasi & Tanda Tangan Table (Format Potret) -->
        <table width="100%" border="0" cellpadding="0" cellspacing="0" style="width: 100%; margin-top: 8pt; border-collapse: collapse; border: none; font-size: 7pt; font-family: 'Times New Roman', serif;">
          <tr>
            <td style="width: 44%; vertical-align: top; text-align: left; line-height: 1.3; border: none; padding-right: 8px;">
              <strong>Keterangan Presensi:</strong><br/>
              • <strong>H</strong> : Hadir &nbsp;|&nbsp; <strong>S</strong> : Sakit &nbsp;|&nbsp; <strong>I</strong> : Izin &nbsp;|&nbsp; <strong>A</strong> : Alpa &nbsp;|&nbsp; <span style="color: #b91c1c;"><strong>L</strong> : Libur</span><br/>
              • Jumlah Siswa: <strong>L: ${jmlL}</strong>, <strong>P: ${jmlP}</strong>, <strong>Total: ${filtered.length} Orang</strong><br/>
              • Hari Efektif Sekolah: <strong>${effectiveDays} Hari</strong> (${workSystemLabel}: ${holidayCount} Hari Libur)
            </td>
            <td style="width: 28%; vertical-align: top; text-align: center; border: none; line-height: 1.18;">
              <p style="margin: 0; font-size: 7pt;">Mengetahui,</p>
              <p style="margin: 0; font-size: 7pt; font-weight: bold;">Kepala ${formatNamaSekolahIsi(sekolah?.namaSekolah)},</p>
              <div style="height: 36pt; line-height: 36pt; font-size: 1pt;">&nbsp;</div>
              <p style="margin: 0; font-size: 7.5pt; font-weight: bold; text-decoration: underline;">${sekolah?.kepalaSekolah || 'Gede Ariasa, S.Pd'}</p>
              <p style="margin: 1pt 0 0 0; font-size: 6.5pt;">NIP. ${sekolah?.nipKepalaSekolah || '198906232014031002'}</p>
            </td>
            <td style="width: 28%; vertical-align: top; text-align: center; border: none; line-height: 1.18;">
              <p style="margin: 0; font-size: 7pt;">Pekutatan, ${formatTanggalIndonesia(new Date().toISOString())}</p>
              <p style="margin: 0; font-size: 7pt; font-weight: bold;">Guru Kelas / Wali Kelas ${kelas !== 'Semua' ? kelas : ''},</p>
              <div style="height: 36pt; line-height: 36pt; font-size: 1pt;">&nbsp;</div>
              <p style="margin: 0; font-size: 7.5pt; font-weight: bold; text-decoration: underline;">................................................</p>
              <p style="margin: 1pt 0 0 0; font-size: 6.5pt;">NIP. ........................................</p>
            </td>
          </tr>
        </table>
      </div>
    `;
  }

  // FORMAT LANSKAP (Alternatif Melebar)
  return `
    <div class="absen-siswa-sheet absen-siswa-landscape" style="font-family: 'Times New Roman', serif; color: #000; width: 100%;">
      ${kopHtml}

      <div style="text-align: center; margin-top: ${showKop ? '1pt' : '4pt'}; margin-bottom: 10px;">
        <h3 style="margin: 0; text-decoration: underline; font-size: 12.5pt; font-weight: bold; text-transform: uppercase;">
          DAFTAR HADIR / PRESENSI PESERTA DIDIK
        </h3>
        <p style="margin: 2px 0 0 0; font-size: 10pt;">
          Kelas: <strong>${kelas || 'Semua Kelas'}</strong> &nbsp;|&nbsp;
          Bulan: <strong>${bulanNama}</strong> &nbsp;|&nbsp;
          Semester: <strong>${semester}</strong> &nbsp;|&nbsp;
          Tahun Ajaran <strong>${tahunAjaran}</strong>
        </p>
      </div>

      <!-- Tabel Format Baris: No, Nama Siswa, Tanggal -->
      <table style="width: 100%; border-collapse: collapse; font-size: 8pt; table-layout: fixed;" border="1" cellpadding="0" cellspacing="0">
        <colgroup>
          <col style="width: 24px;" />
          <col style="width: 75px;" />
          <col style="width: 180px;" />
          <col style="width: 26px;" />
          ${Array.from({ length: totalDays }).map(() => `<col style="width: 20px;" />`).join('')}
          <col style="width: 20px;" />
          <col style="width: 20px;" />
          <col style="width: 20px;" />
          <col style="width: 24px;" />
        </colgroup>
        <thead>
          <tr style="background: #f1f5f9; text-align: center;">
            <th rowspan="2" style="width: 24px; padding: 4px 1px; border: 1px solid #000;">No</th>
            <th rowspan="2" style="width: 75px; padding: 4px 2px; border: 1px solid #000;">NISN / NIS</th>
            <th rowspan="2" style="width: 180px; padding: 4px 6px; border: 1px solid #000; text-align: left;">Nama Peserta Didik</th>
            <th rowspan="2" style="width: 26px; padding: 4px 1px; border: 1px solid #000;">L/P</th>
            <th colspan="${totalDays}" style="padding: 3px; border: 1px solid #000;">Tanggal</th>
            <th colspan="4" style="width: 84px; padding: 3px; border: 1px solid #000;">Rekap</th>
          </tr>
          <tr style="background: #f8fafc; text-align: center; font-size: 7.5pt;">
            ${Array.from({ length: totalDays })
              .map((_, i) => {
                const d = i + 1;
                const isHol = !!holidays[d];
                return `
                  <th style="width: 20px; min-width: 20px; max-width: 20px; box-sizing: border-box; padding: 2px 1px; border: 1px solid #000; ${
                    isHol ? 'background: #fee2e2; color: #b91c1c; font-weight: bold;' : ''
                  }">
                    ${d}
                  </th>
                `;
              })
              .join('')}
            <th style="width: 20px; padding: 2px; border: 1px solid #000; background: #e0f2fe;" title="Sakit">S</th>
            <th style="width: 20px; padding: 2px; border: 1px solid #000; background: #e0f2fe;" title="Izin">I</th>
            <th style="width: 20px; padding: 2px; border: 1px solid #000; background: #e0f2fe;" title="Alpa">A</th>
            <th style="width: 24px; padding: 2px; border: 1px solid #000; background: #e0f2fe;" title="Total / Jml">Jml</th>
          </tr>
        </thead>
        <tbody>
          ${filtered
            .map((s, idx) => {
              let countS = 0;
              let countI = 0;
              let countA = 0;
              let hasAny = false;
              const dayCells = Array.from({ length: totalDays })
                .map((_, i) => {
                  const d = i + 1;
                  const isHol = !!holidays[d];
                  const st = !isHol ? attendanceByDay[d]?.[s.id] : undefined;
                  if (st) {
                    hasAny = true;
                    if (st === 'S') countS++;
                    else if (st === 'I') countI++;
                    else if (st === 'A') countA++;
                  }
                  const statusStyle =
                    st === 'S'
                      ? 'color: #b45309; font-weight: bold;'
                      : st === 'I'
                      ? 'color: #1d4ed8; font-weight: bold;'
                      : st === 'A'
                      ? 'color: #b91c1c; font-weight: bold; background: #fef2f2;'
                      : st === 'H'
                      ? 'color: #15803d; font-weight: bold;'
                      : '';
                  return `
                    <td style="width: 20px; min-width: 20px; max-width: 20px; box-sizing: border-box; border: 1px solid #000; height: 19px; text-align: center; font-size: 7pt; ${
                      isHol ? 'background: #fecaca; color: #b91c1c; font-weight: bold;' : statusStyle
                    }">
                      ${isHol ? 'L' : st || ''}
                    </td>
                  `;
                })
                .join('');
              const totalAbsen = countS + countI + countA;
              return `
            <tr>
              <td style="padding: 3px 2px; text-align: center; border: 1px solid #000;">${idx + 1}</td>
              <td style="padding: 2px 3px; text-align: center; font-size: 7.5pt; border: 1px solid #000; line-height: 1.15;">
                ${s.nisn || '-'}<br/><span style="color: #555;">${s.nis || '-'}</span>
              </td>
              <td style="padding: 3px 6px; border: 1px solid #000; text-align: left; font-weight: 600; word-break: normal; overflow-wrap: break-word; white-space: normal; line-height: 1.2;">
                ${s.nama}
              </td>
              <td style="padding: 3px 2px; text-align: center; border: 1px solid #000;">${s.jenisKelamin}</td>
              ${dayCells}
              <td style="border: 1px solid #000; text-align: center; font-size: 7.5pt;">${hasAny ? (countS || '') : ''}</td>
              <td style="border: 1px solid #000; text-align: center; font-size: 7.5pt;">${hasAny ? (countI || '') : ''}</td>
              <td style="border: 1px solid #000; text-align: center; font-size: 7.5pt;">${hasAny ? (countA || '') : ''}</td>
              <td style="border: 1px solid #000; text-align: center; font-size: 7.5pt; font-weight: bold;">${hasAny ? (totalAbsen || 0) : ''}</td>
            </tr>
          `;
            })
            .join('')}
        </tbody>
      </table>

      <!-- Catatan, Rekapitulasi & Tanda Tangan Table (Kompatibel MS Word & Cetak) -->
      <table width="100%" border="0" cellpadding="0" cellspacing="0" style="width: 100%; margin-top: 10pt; border-collapse: collapse; border: none; font-size: 7.5pt; font-family: 'Times New Roman', serif;">
        <tr>
          <td style="width: 44%; vertical-align: top; text-align: left; line-height: 1.35; border: none; padding-right: 10px;">
            <strong>Keterangan Presensi:</strong><br/>
            • <strong>H</strong> : Hadir &nbsp;|&nbsp; <strong>S</strong> : Sakit &nbsp;|&nbsp; <strong>I</strong> : Izin &nbsp;|&nbsp; <strong>A</strong> : Alpa &nbsp;|&nbsp; <span style="color: #b91c1c;"><strong>L</strong> : Libur</span><br/>
            • Jumlah Siswa: <strong>L: ${jmlL}</strong>, <strong>P: ${jmlP}</strong>, <strong>Total: ${filtered.length} Orang</strong><br/>
            • Hari Efektif Sekolah: <strong>${effectiveDays} Hari</strong> (${workSystemLabel}: ${holidayCount} Hari Libur)
          </td>
          <td style="width: 28%; vertical-align: top; text-align: center; border: none; line-height: 1.2;">
            <p style="margin: 0; font-size: 7.5pt;">Mengetahui,</p>
            <p style="margin: 0; font-size: 7.5pt; font-weight: bold;">Kepala ${formatNamaSekolahIsi(sekolah?.namaSekolah)},</p>
            <div style="height: 42pt; line-height: 42pt; font-size: 1pt;">&nbsp;</div>
            <p style="margin: 0; font-size: 8pt; font-weight: bold; text-decoration: underline;">${sekolah?.kepalaSekolah || 'Gede Ariasa, S.Pd'}</p>
            <p style="margin: 2pt 0 0 0; font-size: 7.5pt;">NIP. ${sekolah?.nipKepalaSekolah || '198906232014031002'}</p>
          </td>
          <td style="width: 28%; vertical-align: top; text-align: center; border: none; line-height: 1.2;">
            <p style="margin: 0; font-size: 7.5pt;">Pekutatan, ${formatTanggalIndonesia(new Date().toISOString())}</p>
            <p style="margin: 0; font-size: 7.5pt; font-weight: bold;">Guru Kelas / Wali Kelas ${kelas !== 'Semua' ? kelas : ''},</p>
            <div style="height: 42pt; line-height: 42pt; font-size: 1pt;">&nbsp;</div>
            <p style="margin: 0; font-size: 8pt; font-weight: bold; text-decoration: underline;">................................................</p>
            <p style="margin: 2pt 0 0 0; font-size: 7.5pt;">NIP. ........................................</p>
          </td>
        </tr>
      </table>
    </div>
  `;
}

/**
 * Exports Attendance Sheet for Siswa to MS Word (.doc) in Portrait or Landscape layout
 */
export function exportAbsenSiswaToWord(
  siswaList: Siswa[],
  kelas: string,
  sekolah: PengaturanSekolah,
  options: AbsenSiswaOptions,
  paperSize: PaperSize = 'F4',
  orientation: 'portrait' | 'landscape' = 'portrait'
) {
  const month = options.month || 9;
  const year = options.year || 2026;
  const bulanNama = options.bulanNama || `${NAMA_BULAN_INDONESIA[month - 1]} ${year}`;
  const html = buildAbsenSiswaHtml(siswaList, kelas, sekolah, {
    ...options,
    orientation,
    paperSize,
  });
  const cleanBulan = bulanNama.replace(/\s+/g, '_');
  const filename = `Presensi_Siswa_Kelas_${kelas}_${cleanBulan}_${paperSize}_${orientation === 'portrait' ? 'Potret' : 'Lanskap'}`;
  exportToWord(filename, html, paperSize, orientation);
}

/**
 * Generic CSV exporter for tabular objects with UTF-8 BOM, sep directive, and configurable delimiter
 */
export function exportToCsv(
  filename: string,
  rows: Record<string, any>[],
  delimiter: string = ';',
  includeSepDirective: boolean = true
) {
  if (rows.length === 0) return;
  const headers = Object.keys(rows[0]);
  const csvRows = [
    headers.map((h) => `"${h}"`).join(delimiter),
    ...rows.map((row) =>
      headers
        .map((header) => {
          const val = row[header] ?? '';
          const strVal = String(val);
          const escaped = strVal.replace(/"/g, '""');
          // If value is a digit string with leading zero (e.g. NISN "0077376879" or NIS "0123"),
          // format as ="0077376879" so Excel keeps leading zeros intact instead of truncating them
          if (/^0\d+$/.test(strVal) && strVal.length > 1) {
            return `="${escaped}"`;
          }
          return `"${escaped}"`;
        })
        .join(delimiter)
    ),
  ];
  const directive = includeSepDirective ? `sep=${delimiter}\r\n` : '';
  const csvContent = '\ufeff' + directive + csvRows.join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${filename}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Exports Guru list to CSV
 */
export function exportGuruToCsv(data: Guru[]) {
  const headers = ['ID', 'NIP', 'Nama Lengkap', 'Jabatan', 'Pangkat/Gol', 'Status', 'No HP', 'Email'];
  const rows = data.map((g) => [
    `"${g.id}"`,
    `"${g.nip}"`,
    `"${g.nama}"`,
    `"${g.jabatan}"`,
    `"${g.pangkatGol}"`,
    `"${g.status}"`,
    `"${g.noHp}"`,
    `"${g.email}"`,
  ]);

  const csvContent = '\ufeff' + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Data_Guru_SDN1Pekutatan_${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

/**
 * Exports Siswa list to CSV
 */
export function exportSiswaToCsv(data: Siswa[]) {
  const headers = ['ID', 'NISN', 'NIS', 'Nama Siswa', 'Kelas', 'Jenis Kelamin', 'Tempat Lahir', 'Tgl Lahir', 'Nama Ortu/Wali', 'Alamat'];
  const rows = data.map((s) => [
    `"${s.id}"`,
    `"${s.nisn}"`,
    `"${s.nis}"`,
    `"${s.nama}"`,
    `"${s.kelas}"`,
    `"${s.jenisKelamin}"`,
    `"${s.tempatLahir}"`,
    `"${s.tglLahir}"`,
    `"${s.namaOrtu}"`,
    `"${s.alamat}"`,
  ]);

  const csvContent = '\ufeff' + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Data_Siswa_SDN1Pekutatan_${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

/**
 * Builds printable Daftar Peserta Ekstrakurikuler HTML
 */
export function buildDaftarPesertaEkstraHtml(
  ekstra: Ekstrakurikuler,
  pesertaSiswa: Siswa[],
  sekolah: PengaturanSekolah,
  showKop: boolean = true
): string {
  const sorted = sortSiswa(pesertaSiswa);
  const jmlL = sorted.filter((s) => s.jenisKelamin === 'L').length;
  const jmlP = sorted.filter((s) => s.jenisKelamin === 'P').length;
  const kopHtml = showKop ? buildOfficialKopHtml(sekolah, true) : '';

  return `
    <div style="font-family: 'Times New Roman', serif; color: #000; width: 100%; box-sizing: border-box;">
      ${kopHtml}
      <div style="text-align: center; margin-top: 4pt; margin-bottom: 10pt;">
        <h3 style="margin: 0; text-decoration: underline; font-size: 12pt; font-weight: bold; text-transform: uppercase;">
          DAFTAR PESERTA KEGIATAN EKSTRAKURIKULER
        </h3>
        <p style="margin: 4pt 0 0 0; font-size: 10.5pt; font-weight: bold;">
          ${ekstra.nama.toUpperCase()}
        </p>
        <p style="margin: 2pt 0 0 0; font-size: 9.5pt;">
          Pembina: <strong>${ekstra.pembina || '-'}</strong> &nbsp;|&nbsp;
          Jadwal: <strong>${ekstra.hari || '-'}${ekstra.waktu ? ` (${ekstra.waktu})` : ''}</strong>
          ${ekstra.tempat ? ` &nbsp;|&nbsp; Tempat: <strong>${ekstra.tempat}</strong>` : ''}
        </p>
      </div>

      <table style="width: 100%; border-collapse: collapse; font-size: 9.5pt;" border="1" cellpadding="0" cellspacing="0">
        <thead>
          <tr style="background: #f1f5f9; text-align: center;">
            <th style="width: 32px; padding: 5px 4px; border: 1px solid #000;">No</th>
            <th style="width: 90px; padding: 5px 4px; border: 1px solid #000;">NIS / NISN</th>
            <th style="padding: 5px 8px; border: 1px solid #000; text-align: left;">Nama Peserta Didik</th>
            <th style="width: 55px; padding: 5px 4px; border: 1px solid #000;">Kelas</th>
            <th style="width: 38px; padding: 5px 4px; border: 1px solid #000;">L/P</th>
            <th style="width: 120px; padding: 5px 6px; border: 1px solid #000;">Keterangan</th>
          </tr>
        </thead>
        <tbody>
          ${
            sorted.length > 0
              ? sorted
                  .map(
                    (s, idx) => `
              <tr>
                <td style="padding: 4px; text-align: center; border: 1px solid #000;">${idx + 1}</td>
                <td style="padding: 4px; text-align: center; border: 1px solid #000; font-size: 8.5pt;">
                  ${s.nis || '-'}${s.nisn ? `<br/><span style="color: #555;">${s.nisn}</span>` : ''}
                </td>
                <td style="padding: 4px 8px; border: 1px solid #000; font-weight: 600;">${s.nama}</td>
                <td style="padding: 4px; text-align: center; border: 1px solid #000;">Kelas ${s.kelas}</td>
                <td style="padding: 4px; text-align: center; border: 1px solid #000;">${s.jenisKelamin}</td>
                <td style="padding: 4px 6px; border: 1px solid #000;"></td>
              </tr>
            `
                  )
                  .join('')
              : `<tr><td colspan="6" style="padding: 12px; text-align: center; border: 1px solid #000; color: #666;">Belum ada peserta terdaftar.</td></tr>`
          }
        </tbody>
      </table>

      <table width="100%" border="0" cellpadding="0" cellspacing="0" style="width: 100%; margin-top: 14pt; border-collapse: collapse; border: none; font-size: 9.5pt;">
        <tr>
          <td style="width: 36%; vertical-align: top; border: none; line-height: 1.4;">
            <strong>Rekap Peserta:</strong><br/>
            Laki-laki: <strong>${jmlL}</strong> orang<br/>
            Perempuan: <strong>${jmlP}</strong> orang<br/>
            Total: <strong>${sorted.length}</strong> peserta
          </td>
          <td style="width: 32%; vertical-align: top; text-align: center; border: none; line-height: 1.25;">
            <p style="margin: 0;">Mengetahui,</p>
            <p style="margin: 0; font-weight: bold;">Kepala ${formatNamaSekolahIsi(sekolah?.namaSekolah)},</p>
            <div style="height: 44pt; line-height: 44pt; font-size: 1pt;">&nbsp;</div>
            <p style="margin: 0; font-weight: bold; text-decoration: underline;">${sekolah?.kepalaSekolah || 'Gede Ariasa, S.Pd'}</p>
            <p style="margin: 2pt 0 0 0; font-size: 8.5pt;">NIP. ${sekolah?.nipKepalaSekolah || '198906232014031002'}</p>
          </td>
          <td style="width: 32%; vertical-align: top; text-align: center; border: none; line-height: 1.25;">
            <p style="margin: 0;">${sekolah?.desa || 'Pekutatan'}, ${formatTanggalIndonesia(new Date().toISOString())}</p>
            <p style="margin: 0; font-weight: bold;">Pembina Ekstrakurikuler,</p>
            <div style="height: 44pt; line-height: 44pt; font-size: 1pt;">&nbsp;</div>
            <p style="margin: 0; font-weight: bold; text-decoration: underline;">${ekstra.pembina || '................................................'}</p>
            <p style="margin: 2pt 0 0 0; font-size: 8.5pt;">NIP. ........................................</p>
          </td>
        </tr>
      </table>
    </div>
  `;
}

export function exportDaftarPesertaEkstraToWord(
  ekstra: Ekstrakurikuler,
  pesertaSiswa: Siswa[],
  sekolah: PengaturanSekolah,
  paperSize: PaperSize = 'F4',
  showKop: boolean = true
) {
  const html = buildDaftarPesertaEkstraHtml(ekstra, pesertaSiswa, sekolah, showKop);
  const safeName = ekstra.nama.replace(/[^a-zA-Z0-9]+/g, '_');
  exportToWord(`Daftar_Peserta_Ekstra_${safeName}`, html, paperSize, 'portrait');
}

/**
 * Builds printable Daftar Hadir / Presensi Ekstrakurikuler HTML
 */
export function buildPresensiEkstraHtml(options: {
  ekstra: Ekstrakurikuler;
  pesertaSiswa: Siswa[];
  presensiDocs: PresensiEkstraDoc[];
  sekolah: PengaturanSekolah;
  year: number;
  month: number;
  showKop?: boolean;
  semester?: string;
  tahunAjaran?: string;
}): string {
  const {
    ekstra,
    pesertaSiswa,
    presensiDocs,
    sekolah,
    year,
    month,
    showKop = false,
    semester = 'Ganjil',
    tahunAjaran = '2026/2027',
  } = options;

  const sorted = sortSiswa(pesertaSiswa);
  const bulanNama = `${NAMA_BULAN_INDONESIA[month - 1]} ${year}`;
  const monthPrefix = `${year}-${String(month).padStart(2, '0')}-`;
  const monthDocs = [...presensiDocs]
    .filter((d) => d.ekstraId === ekstra.id && d.tanggal.startsWith(monthPrefix))
    .sort((a, b) => a.tanggal.localeCompare(b.tanggal));

  // Jika ada catatan pertemuan pada bulan ini, gunakan tanggal pertemuan tercatat;
  // jika belum ada pertemuan sama sekali, sediakan 8 kolom pertemuan kosong (P1..P8) siap isi manual.
  const useBlankGrid = monthDocs.length === 0;
  const colHeaders = useBlankGrid
    ? Array.from({ length: 8 }).map((_, i) => ({ label: `P${i + 1}`, sub: '..../....', doc: null as PresensiEkstraDoc | null }))
    : monthDocs.map((doc, i) => {
        const parts = doc.tanggal.split('-');
        const dd = parts[2] || '';
        const mm = parts[1] || '';
        return { label: `P${i + 1}`, sub: `${dd}/${mm}`, doc };
      });

  const jmlL = sorted.filter((s) => s.jenisKelamin === 'L').length;
  const jmlP = sorted.filter((s) => s.jenisKelamin === 'P').length;
  const kopHtml = showKop ? buildOfficialKopHtml(sekolah, true) : '';

  return `
    <div style="font-family: 'Times New Roman', serif; color: #000; width: 100%; box-sizing: border-box;">
      ${kopHtml}

      <div style="text-align: center; margin-top: ${showKop ? '2pt' : '4pt'}; margin-bottom: 8pt;">
        <h3 style="margin: 0; text-decoration: underline; font-size: 11.5pt; font-weight: bold; text-transform: uppercase;">
          DAFTAR HADIR / PRESENSI KEGIATAN EKSTRAKURIKULER
        </h3>
        <p style="margin: 3pt 0 0 0; font-size: 9.5pt;">
          Ekstrakurikuler: <strong>${ekstra.nama}</strong> &nbsp;|&nbsp;
          Bulan: <strong>${bulanNama}</strong> &nbsp;|&nbsp;
          Semester: <strong>${semester}</strong> &nbsp;|&nbsp;
          Tahun Ajaran <strong>${tahunAjaran}</strong>
        </p>
        <p style="margin: 2pt 0 0 0; font-size: 8.5pt; color: #222;">
          Pembina: <strong>${ekstra.pembina || '-'}</strong> &nbsp;|&nbsp;
          Jadwal: <strong>${ekstra.hari || '-'}${ekstra.waktu ? ` (${ekstra.waktu})` : ''}</strong>
          ${ekstra.tempat ? ` &nbsp;|&nbsp; Tempat: <strong>${ekstra.tempat}</strong>` : ''}
        </p>
      </div>

      <table style="width: 100%; border-collapse: collapse; font-size: 8pt;" border="1" cellpadding="0" cellspacing="0">
        <thead>
          <tr style="background: #f1f5f9; text-align: center;">
            <th rowspan="2" style="width: 24px; padding: 4px 2px; border: 1px solid #000;">No</th>
            <th rowspan="2" style="width: 68px; padding: 4px 2px; border: 1px solid #000;">NIS / NISN</th>
            <th rowspan="2" style="padding: 4px 6px; border: 1px solid #000; text-align: left;">Nama Peserta Didik</th>
            <th rowspan="2" style="width: 38px; padding: 4px 2px; border: 1px solid #000;">Kelas</th>
            <th rowspan="2" style="width: 26px; padding: 4px 2px; border: 1px solid #000;">L/P</th>
            <th colspan="${colHeaders.length}" style="padding: 3px 2px; border: 1px solid #000;">Pertemuan / Tanggal</th>
            <th colspan="4" style="padding: 3px 2px; border: 1px solid #000;">Rekap</th>
          </tr>
          <tr style="background: #f8fafc; text-align: center; font-size: 7pt;">
            ${colHeaders
              .map(
                (c) => `
              <th style="min-width: 28px; padding: 2px; border: 1px solid #000; line-height: 1.1;">
                <div>${c.label}</div>
                <div style="font-weight: normal; font-size: 6.5pt; color: #444;">${c.sub}</div>
              </th>
            `
              )
              .join('')}
            <th style="width: 22px; padding: 2px; border: 1px solid #000; background: #dcfce7;">H</th>
            <th style="width: 22px; padding: 2px; border: 1px solid #000; background: #fef3c7;">S</th>
            <th style="width: 22px; padding: 2px; border: 1px solid #000; background: #dbeafe;">I</th>
            <th style="width: 22px; padding: 2px; border: 1px solid #000; background: #fee2e2;">A</th>
          </tr>
        </thead>
        <tbody>
          ${
            sorted.length > 0
              ? sorted
                  .map((s, idx) => {
                    let h = 0;
                    let sk = 0;
                    let iz = 0;
                    let al = 0;
                    const cells = colHeaders
                      .map((c) => {
                        const st = c.doc ? c.doc.records[s.id] : undefined;
                        if (st === 'H') h++;
                        else if (st === 'S') sk++;
                        else if (st === 'I') iz++;
                        else if (st === 'A') al++;
                        const stStyle =
                          st === 'H'
                            ? 'color: #15803d; font-weight: bold;'
                            : st === 'S'
                            ? 'color: #b45309; font-weight: bold;'
                            : st === 'I'
                            ? 'color: #1d4ed8; font-weight: bold;'
                            : st === 'A'
                            ? 'color: #b91c1c; font-weight: bold; background: #fef2f2;'
                            : '';
                        return `<td style="border: 1px solid #000; text-align: center; padding: 3px 2px; ${stStyle}">${st || ''}</td>`;
                      })
                      .join('');
                    return `
                  <tr>
                    <td style="padding: 3px 2px; text-align: center; border: 1px solid #000;">${idx + 1}</td>
                    <td style="padding: 3px 2px; text-align: center; font-size: 7pt; border: 1px solid #000; line-height: 1.1;">
                      ${s.nis || '-'}${s.nisn ? `<br/><span style="color: #555;">${s.nisn}</span>` : ''}
                    </td>
                    <td style="padding: 3px 6px; border: 1px solid #000; font-weight: 600;">${s.nama}</td>
                    <td style="padding: 3px 2px; text-align: center; border: 1px solid #000;">${s.kelas}</td>
                    <td style="padding: 3px 2px; text-align: center; border: 1px solid #000;">${s.jenisKelamin}</td>
                    ${cells}
                    <td style="border: 1px solid #000; text-align: center; font-weight: bold;">${!useBlankGrid ? h : ''}</td>
                    <td style="border: 1px solid #000; text-align: center;">${!useBlankGrid ? (sk || '') : ''}</td>
                    <td style="border: 1px solid #000; text-align: center;">${!useBlankGrid ? (iz || '') : ''}</td>
                    <td style="border: 1px solid #000; text-align: center;">${!useBlankGrid ? (al || '') : ''}</td>
                  </tr>
                `;
                  })
                  .join('')
              : `<tr><td colspan="${9 + colHeaders.length}" style="padding: 12px; text-align: center; border: 1px solid #000; color: #666;">Belum ada peserta terdaftar pada ekstrakurikuler ini.</td></tr>`
          }
        </tbody>
      </table>

      ${
        monthDocs.some((d) => d.materi && d.materi.trim())
          ? `
        <div style="margin-top: 8pt; font-size: 8pt; line-height: 1.35;">
          <strong>Catatan / Materi Pertemuan:</strong><br/>
          ${monthDocs
            .filter((d) => d.materi && d.materi.trim())
            .map((d) => `• <strong>${formatTanggalIndonesia(d.tanggal)}:</strong> ${d.materi}`)
            .join('<br/>')}
        </div>
      `
          : ''
      }

      <table width="100%" border="0" cellpadding="0" cellspacing="0" style="width: 100%; margin-top: 12pt; border-collapse: collapse; border: none; font-size: 8pt;">
        <tr>
          <td style="width: 40%; vertical-align: top; border: none; line-height: 1.35; padding-right: 8px;">
            <strong>Keterangan Presensi:</strong><br/>
            • <strong>H</strong> : Hadir &nbsp;|&nbsp; <strong>S</strong> : Sakit &nbsp;|&nbsp; <strong>I</strong> : Izin &nbsp;|&nbsp; <strong>A</strong> : Alpa<br/>
            • Jumlah Peserta: <strong>L: ${jmlL}</strong>, <strong>P: ${jmlP}</strong>, <strong>Total: ${sorted.length} Orang</strong><br/>
            • Jumlah Pertemuan Tercatat: <strong>${monthDocs.length} Kali</strong>
          </td>
          <td style="width: 30%; vertical-align: top; text-align: center; border: none; line-height: 1.2;">
            <p style="margin: 0;">Mengetahui,</p>
            <p style="margin: 0; font-weight: bold;">Kepala ${formatNamaSekolahIsi(sekolah?.namaSekolah)},</p>
            <div style="height: 38pt; line-height: 38pt; font-size: 1pt;">&nbsp;</div>
            <p style="margin: 0; font-weight: bold; text-decoration: underline;">${sekolah?.kepalaSekolah || 'Gede Ariasa, S.Pd'}</p>
            <p style="margin: 2pt 0 0 0; font-size: 7.5pt;">NIP. ${sekolah?.nipKepalaSekolah || '198906232014031002'}</p>
          </td>
          <td style="width: 30%; vertical-align: top; text-align: center; border: none; line-height: 1.2;">
            <p style="margin: 0;">${sekolah?.desa || 'Pekutatan'}, ${formatTanggalIndonesia(new Date().toISOString())}</p>
            <p style="margin: 0; font-weight: bold;">Pembina Ekstrakurikuler,</p>
            <div style="height: 38pt; line-height: 38pt; font-size: 1pt;">&nbsp;</div>
            <p style="margin: 0; font-weight: bold; text-decoration: underline;">${ekstra.pembina || '................................................'}</p>
            <p style="margin: 2pt 0 0 0; font-size: 7.5pt;">NIP. ........................................</p>
          </td>
        </tr>
      </table>
    </div>
  `;
}

export function exportPresensiEkstraToWord(options: {
  ekstra: Ekstrakurikuler;
  pesertaSiswa: Siswa[];
  presensiDocs: PresensiEkstraDoc[];
  sekolah: PengaturanSekolah;
  year: number;
  month: number;
  paperSize?: PaperSize;
  showKop?: boolean;
  semester?: string;
  tahunAjaran?: string;
}) {
  const html = buildPresensiEkstraHtml(options);
  const paperSize = options.paperSize || 'F4';
  const bulanNama = `${NAMA_BULAN_INDONESIA[options.month - 1]}_${options.year}`;
  const safeName = options.ekstra.nama.replace(/[^a-zA-Z0-9]+/g, '_');
  exportToWord(`Presensi_Ekstra_${safeName}_${bulanNama}`, html, paperSize, 'portrait');
}

