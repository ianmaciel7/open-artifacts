/**
 * Uploaded library files (`type: 'file'`): size cap, filename sanitizing, safe MIME/viewer classification,
 * content-type allowlists for serving untrusted uploads without executing scripts, and a pure CSV parser for
 * the built-in file viewer.
 *
 * Platform neutral: no Node or DOM APIs.
 */

/** The catalog/library type id of an uploaded file. */
export const FILE_TYPE = 'file';

/** Default cap on one uploaded file: 30 MiB. */
export const FILE_UPLOAD_MAX_BYTES = 30 * 1024 * 1024;

/** How the built-in viewer renders an uploaded file. */
export type FileViewerKind = 'pdf' | 'image' | 'text' | 'csv' | 'json' | 'download';

/** Metadata kept with an uploaded file (`ArtifactView.file`, `ShellBoot.file`). */
export interface ArtifactFileInfo {
  /** Sanitized original filename (basename only, no path separators or control characters). */
  name: string;
  /** Normalized MIME type (detected / sanitized). */
  mime: string;
  /** Size in bytes. */
  size: number;
  /** How the viewer opens this file. HTML and SVG are always `download` (never rendered inline). */
  viewer: FileViewerKind;
}

/** Raster image MIME types that may be rendered in an `<img>` (SVG is explicitly excluded). */
export const SAFE_IMAGE_MIMES: ReadonlySet<string> = new Set([
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/webp',
  'image/avif',
  'image/bmp',
  'image/x-icon',
]);

/** Extensions that are active web documents / vector scripts and must NEVER be rendered inline. */
const ACTIVE_DOCUMENT_EXTS: ReadonlySet<string> = new Set([
  'html',
  'htm',
  'xhtml',
  'xht',
  'shtml',
  'mhtml',
  'mht',
  'svg',
  'svgz',
  'xml',
  'xsl',
  'xslt',
  'swf',
]);

/** MIME types of active web documents that must NEVER be rendered inline. */
const ACTIVE_DOCUMENT_MIMES: ReadonlySet<string> = new Set([
  'text/html',
  'application/xhtml+xml',
  'image/svg+xml',
  'text/xml',
  'application/xml',
  'application/x-shockwave-flash',
  'multipart/related',
  'message/rfc822',
]);

const EXT_IMAGE_MIMES: Readonly<Record<string, string>> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  avif: 'image/avif',
  bmp: 'image/bmp',
  ico: 'image/x-icon',
};

const TEXT_EXTS: ReadonlySet<string> = new Set([
  'txt',
  'md',
  'markdown',
  'log',
  'yaml',
  'yml',
  'toml',
  'ini',
  'conf',
  'cfg',
  'env',
  'sql',
  'css',
  'js',
  'mjs',
  'cjs',
  'ts',
  'tsx',
  'jsx',
  'py',
  'rb',
  'go',
  'rs',
  'java',
  'kt',
  'swift',
  'c',
  'h',
  'cc',
  'cpp',
  'hpp',
  'cs',
  'php',
  'sh',
  'bash',
  'zsh',
  'fish',
  'ps1',
  'bat',
  'diff',
  'patch',
  'gitignore',
  'dockerfile',
  'makefile',
  'properties',
  'ndjson',
  'jsonl',
]);

const KNOWN_DOWNLOAD_MIMES: Readonly<Record<string, string>> = {
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  doc: 'application/msword',
  xls: 'application/vnd.ms-excel',
  ppt: 'application/vnd.ms-powerpoint',
  zip: 'application/zip',
  tar: 'application/x-tar',
  gz: 'application/gzip',
  '7z': 'application/x-7z-compressed',
  rar: 'application/vnd.rar',
  mp4: 'video/mp4',
  webm: 'video/webm',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
  html: 'text/html',
  htm: 'text/html',
  xhtml: 'application/xhtml+xml',
  svg: 'image/svg+xml',
  xml: 'application/xml',
};

/** Lower-case extension without leading dot, or `''` if none. */
export function fileExtensionOf(name: string): string {
  const base = sanitizeFileName(name);
  const dot = base.lastIndexOf('.');
  if (dot <= 0 || dot === base.length - 1) return '';
  return base.slice(dot + 1).toLowerCase();
}

/**
 * Strips path segments, control characters, and unsafe filesystem characters from an uploaded filename.
 * Always returns a non-empty name (at most 200 characters).
 */
export function sanitizeFileName(raw: string): string {
  const normalized = raw.replace(/\\/g, '/');
  const last = normalized.split('/').pop() ?? '';
  const cleaned = last
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/[/:*?"<>|]/g, '_')
    .trim()
    .slice(0, 200);
  if (!cleaned || cleaned === '.' || cleaned === '..') return 'file';
  return cleaned;
}

/** Whether `head` looks like HTML, SVG, or XML markup (guards against disguised active files). */
export function looksLikeMarkup(head: Uint8Array | undefined): boolean {
  if (!head || head.byteLength === 0) return false;
  let text = '';
  try {
    text = new TextDecoder('utf-8', { fatal: false }).decode(head.subarray(0, 512));
  } catch {
    return false;
  }
  const trimmed = text.replace(/^\uFEFF/, '').trimStart().toLowerCase();
  return (
    trimmed.startsWith('<!doctype html') ||
    trimmed.startsWith('<html') ||
    trimmed.startsWith('<head') ||
    trimmed.startsWith('<body') ||
    trimmed.startsWith('<script') ||
    trimmed.startsWith('<svg') ||
    trimmed.startsWith('<?xml') ||
    /<svg[\s>]/i.test(trimmed) ||
    /<script[\s>]/i.test(trimmed)
  );
}

/** Sniffs magic bytes for PDF or safe raster images. */
function sniffBinaryMime(head: Uint8Array | undefined): string | null {
  if (!head || head.byteLength < 4) return null;
  // %PDF-
  if (head[0] === 0x25 && head[1] === 0x50 && head[2] === 0x44 && head[3] === 0x46 && head[4] === 0x2d) return 'application/pdf';
  // PNG
  if (head.byteLength >= 8 && head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e && head[3] === 0x47 && head[4] === 0x0d && head[5] === 0x0a && head[6] === 0x1a && head[7] === 0x0a) {
    return 'image/png';
  }
  // JPEG
  if (head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) return 'image/jpeg';
  // GIF87a / GIF89a
  if (head.byteLength >= 6 && head[0] === 0x47 && head[1] === 0x49 && head[2] === 0x46 && head[3] === 0x38 && (head[4] === 0x37 || head[4] === 0x39) && head[5] === 0x61) {
    return 'image/gif';
  }
  // RIFF....WEBP
  if (head.byteLength >= 12 && head[0] === 0x52 && head[1] === 0x49 && head[2] === 0x46 && head[3] === 0x46 && head[8] === 0x57 && head[9] === 0x45 && head[10] === 0x42 && head[11] === 0x50) {
    return 'image/webp';
  }
  // BMP
  if (head[0] === 0x42 && head[1] === 0x4d) return 'image/bmp';
  return null;
}

/** Normalized base MIME type without parameters (`text/plain; charset=utf-8` -> `text/plain`). */
function baseMime(raw: string): string {
  return raw.split(';')[0]!.trim().toLowerCase();
}

/**
 * Classifies an uploaded file into a normalized MIME type and viewer kind.
 *
 * HTML, XHTML, SVG, and XML are ALWAYS classified as `download` (never inline document or image),
 * even if renamed with an image extension (magic-byte/markup check).
 */
export function classifyUploadedFile(
  rawName: string,
  declaredMime: string,
  headBytes?: Uint8Array,
): { name: string; mime: string; viewer: FileViewerKind } {
  const name = sanitizeFileName(rawName);
  const ext = fileExtensionOf(name);
  const declared = baseMime(declaredMime);
  const markup = looksLikeMarkup(headBytes);

  // Active web documents are NEVER rendered inline.
  if (ACTIVE_DOCUMENT_EXTS.has(ext) || ACTIVE_DOCUMENT_MIMES.has(declared)) {
    const mime = KNOWN_DOWNLOAD_MIMES[ext] ?? (declared || 'application/octet-stream');
    return { name, mime, viewer: 'download' };
  }

  const sniffed = sniffBinaryMime(headBytes);

  // PDF
  if (ext === 'pdf' || declared === 'application/pdf' || sniffed === 'application/pdf') {
    if (markup) return { name, mime: 'application/octet-stream', viewer: 'download' };
    return { name, mime: 'application/pdf', viewer: 'pdf' };
  }

  // Safe raster images (never SVG, never disguised HTML/XML)
  const extImage = EXT_IMAGE_MIMES[ext];
  if (extImage || SAFE_IMAGE_MIMES.has(declared) || (sniffed && SAFE_IMAGE_MIMES.has(sniffed))) {
    if (markup) return { name, mime: 'application/octet-stream', viewer: 'download' };
    const mime = sniffed && SAFE_IMAGE_MIMES.has(sniffed) ? sniffed : extImage ?? declared;
    return { name, mime, viewer: 'image' };
  }

  // CSV / TSV
  if (ext === 'csv' || declared === 'text/csv') {
    return { name, mime: 'text/csv', viewer: 'csv' };
  }
  if (ext === 'tsv' || declared === 'text/tab-separated-values') {
    return { name, mime: 'text/tab-separated-values', viewer: 'csv' };
  }

  // JSON
  if (ext === 'json' || declared === 'application/json') {
    return { name, mime: 'application/json', viewer: 'json' };
  }

  // Plain text / source files (never active markup documents)
  if (TEXT_EXTS.has(ext) || declared === 'text/plain' || declared === 'text/markdown') {
    if (markup && ext === '') return { name, mime: 'application/octet-stream', viewer: 'download' };
    return { name, mime: declared && declared.startsWith('text/') && !ACTIVE_DOCUMENT_MIMES.has(declared) ? declared : 'text/plain', viewer: 'text' };
  }

  // Everything else (DOCX, XLSX, PPTX, ZIP, video, audio, unknown binary) -> download only.
  const fallbackMime = KNOWN_DOWNLOAD_MIMES[ext] ?? (declared && !ACTIVE_DOCUMENT_MIMES.has(declared) ? declared : 'application/octet-stream');
  return { name, mime: fallbackMime, viewer: 'download' };
}

/**
 * The HTTP `Content-Type` header used when serving uploaded file bytes.
 *
 * Never returns `text/html`, `application/xhtml+xml`, `image/svg+xml`, `text/xml`, or `application/xml`.
 */
export function safeServeMime(file: Pick<ArtifactFileInfo, 'mime' | 'viewer'>, download = false): string {
  if (download) return 'application/octet-stream';
  switch (file.viewer) {
    case 'image':
      return SAFE_IMAGE_MIMES.has(file.mime) ? file.mime : 'application/octet-stream';
    case 'pdf':
      return 'application/pdf';
    case 'text':
    case 'csv':
    case 'json':
      return 'text/plain; charset=utf-8';
    default:
      return 'application/octet-stream';
  }
}

/** Whether `file` is an HTML or SVG document (used to explain why inline preview is disabled). */
export function isActiveWebFile(file: Pick<ArtifactFileInfo, 'name' | 'mime'>): boolean {
  const ext = fileExtensionOf(file.name);
  const mime = baseMime(file.mime);
  return ext === 'html' || ext === 'htm' || ext === 'xhtml' || ext === 'svg' || ext === 'svgz' || mime === 'text/html' || mime === 'application/xhtml+xml' || mime === 'image/svg+xml';
}

/** Short uppercase label for a file card badge (`PDF`, `PNG`, `CSV`, `DOCX`, `FILE`). */
export function fileExtensionBadge(name: string, mime?: string): string {
  const ext = fileExtensionOf(name);
  if (ext && ext.length <= 6) return ext.toUpperCase();
  const base = mime ? baseMime(mime) : '';
  if (base === 'application/pdf') return 'PDF';
  if (base === 'image/png') return 'PNG';
  if (base === 'image/jpeg') return 'JPG';
  if (base === 'image/gif') return 'GIF';
  if (base === 'image/webp') return 'WEBP';
  if (base === 'text/csv') return 'CSV';
  if (base === 'application/json') return 'JSON';
  if (base === 'text/plain') return 'TXT';
  return 'FILE';
}

/** Download filename derived from current title while preserving original extension when missing. */
export function downloadFileName(title: string, originalName: string): string {
  const cleanTitle = sanitizeFileName(title);
  const origExt = fileExtensionOf(originalName);
  const titleExt = fileExtensionOf(cleanTitle);
  if (origExt && !titleExt) return `${cleanTitle}.${origExt}`;
  return cleanTitle;
}

/** Parsed CSV / TSV table for the built-in viewer. */
export interface ParsedCsv {
  headers: string[];
  rows: string[][];
  truncated: boolean;
}

/**
 * Pure RFC-4180 CSV / TSV parser with row cap so large spreadsheets stay responsive on phones.
 */
export function parseCsv(input: string, options: { delimiter?: ',' | '\t'; maxRows?: number } = {}): ParsedCsv {
  const maxRows = options.maxRows ?? 500;
  const text = input.replace(/^\uFEFF/, '');
  const delimiter = options.delimiter ?? ',';
  const allRows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  let truncated = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }
    if (ch === '"' && field.length === 0) {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field);
      field = '';
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(field);
      field = '';
      if (row.length > 1 || row[0] !== '') {
        if (allRows.length >= maxRows + 1) {
          truncated = true;
          break;
        }
        allRows.push(row);
      }
      row = [];
    } else {
      field += ch;
    }
  }

  if (!truncated && (field.length > 0 || row.length > 0)) {
    row.push(field);
    if (allRows.length >= maxRows + 1) {
      truncated = true;
    } else if (row.length > 1 || row[0] !== '') {
      allRows.push(row);
    }
  }

  if (allRows.length === 0) return { headers: [], rows: [], truncated: false };
  const headers = allRows[0]!;
  const cols = Math.max(headers.length, ...allRows.slice(1).map((r) => r.length));
  const pad = (r: string[]): string[] => (r.length < cols ? [...r, ...Array<string>(cols - r.length).fill('')] : r);
  return {
    headers: pad(headers),
    rows: allRows.slice(1).map(pad),
    truncated,
  };
}
