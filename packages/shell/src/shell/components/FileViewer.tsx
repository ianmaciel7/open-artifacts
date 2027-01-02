/// <reference types="vite/client" />
/**
 * Built-in viewer for uploaded library files (`boot.type === 'file'`):
 * - PDF: rendered page-by-page to `<canvas>` via `pdfjs-dist` (`enableScripting: false`, `isEvalSupported: false`).
 * - Images: safe raster images ONLY (never SVG) via `<img>`.
 * - Text: plain escaped text inside `<pre><code>` (capped for very large files).
 * - CSV / TSV: accessible sticky-header `<table>` parsed by `parseCsv`, with Raw toggle.
 * - JSON: pretty-printed inside `<pre><code>`, falling back to raw text if invalid.
 * - Everything else (DOCX, XLSX, HTML, SVG, binaries, ...): download-only card.
 *
 * Uploaded content is never rendered as HTML/SVG markup on the app origin.
 */

import {
  fileExtensionBadge,
  fileExtensionOf,
  isActiveWebFile,
  LIBRARY_ROUTES,
  parseCsv,
  type ArtifactFileInfo,
} from '@openhandoff/protocol';
import { Check, Copy, Download, FileText, LoaderCircle, Minus, Plus, RotateCcw, Table2, TriangleAlert } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { Button } from '@openhandoff/ui';
import { copyText } from '../../lib/format.ts';
import { locale, t } from '../../lib/i18n.ts';
import { useTitle } from '../hooks.ts';
import { exportAllowed, useBoot, useShell } from '../store.ts';

/** Max text characters rendered inline in the browser so huge logs stay responsive on phones. */
const MAX_TEXT_PREVIEW_CHARS = 512 * 1024;
/** Max CSV rows rendered in the table view. */
const MAX_CSV_ROWS = 500;

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB'];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  const formatted = new Intl.NumberFormat(locale, { maximumFractionDigits: value >= 10 || Number.isInteger(value) ? 0 : 1 }).format(value);
  return `${formatted} ${units[unit]}`;
}

export function fileContentUrl(id: string, download = false): string {
  return `/api/open-handoff.${LIBRARY_ROUTES.fileContent}?id=${encodeURIComponent(id)}${download ? '&download=1' : ''}`;
}

/** Clean centered card for types without an inline preview (DOCX, XLSX, HTML, SVG, binaries, or errors). */
function DownloadOnlyCard({
  file,
  title,
  downloadUrl,
  canDownload,
  reason,
}: {
  file: ArtifactFileInfo;
  title: string;
  downloadUrl: string;
  canDownload: boolean;
  reason?: string;
}) {
  const badge = fileExtensionBadge(file.name, file.mime);
  const unsafe = isActiveWebFile(file);
  return (
    <div className="flex min-h-full items-center justify-center p-4 sm:p-8" data-testid="file-viewer-download">
      <div className="w-full max-w-md rounded-2xl border border-line bg-surface p-6 text-center shadow-sm sm:p-8">
        <div
          className="mx-auto mb-4 flex size-16 items-center justify-center rounded-2xl bg-surface-2 text-base font-bold tracking-wider text-fg-muted"
          aria-hidden="true"
        >
          {badge}
        </div>
        <h2 className="m-0 break-words text-base font-semibold text-fg">{title}</h2>
        <p className="mb-0 mt-1 text-xs text-fg-muted">
          {badge} · {formatBytes(file.size)}
        </p>
        <p className="mb-5 mt-3 text-sm leading-relaxed text-fg-muted">
          {reason ?? t(unsafe ? 'fileUnsafePreviewBody' : 'fileNoPreviewBody')}
        </p>
        {canDownload ? (
          <a
            href={downloadUrl}
            download
            data-testid="file-download-card"
            className="inline-flex h-10 items-center justify-center gap-2 rounded-control bg-accent px-5 text-sm font-medium text-white no-underline transition hover:brightness-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <Download className="size-4" aria-hidden="true" />
            {t('downloadFile')}
          </a>
        ) : (
          <p className="m-0 text-xs text-fg-subtle">{t('fileDownloadBlocked')}</p>
        )}
      </div>
    </div>
  );
}

/** One rendered PDF page on a responsive white paper card. */
function PdfPageCanvas({
  doc,
  pageNumber,
  totalPages,
  zoom,
}: {
  doc: import('pdfjs-dist').PDFDocumentProxy;
  pageNumber: number;
  totalPages: number;
  zoom: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);

  useEffect(() => {
    let cancelled = false;
    let renderTask: { cancel(): void; promise: Promise<unknown> } | null = null;
    void (async () => {
      const page = await doc.getPage(pageNumber);
      if (cancelled) return;
      const base = page.getViewport({ scale: 1 });
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const viewport = page.getViewport({ scale: zoom * dpr });
      const cssW = Math.max(1, Math.round(base.width * zoom));
      const cssH = Math.max(1, Math.round(base.height * zoom));
      setSize({ w: cssW, h: cssH });
      const canvas = canvasRef.current;
      if (!canvas) return;
      canvas.width = Math.max(1, Math.round(viewport.width));
      canvas.height = Math.max(1, Math.round(viewport.height));
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      renderTask = page.render({ canvas, canvasContext: ctx, viewport, background: '#ffffff' });
      try {
        await renderTask.promise;
      } catch {
        // Cancelled on zoom/unmount
      }
    })();
    return () => {
      cancelled = true;
      renderTask?.cancel();
    };
  }, [doc, pageNumber, zoom]);

  return (
    <div className="mx-auto w-fit max-w-full overflow-hidden rounded-lg border border-line bg-white shadow-sm">
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={t('filePdfPageLabel', { page: pageNumber, total: totalPages })}
        style={size ? { width: `min(100%, ${size.w}px)`, height: 'auto', display: 'block' } : { display: 'block', maxWidth: '100%' }}
      />
    </div>
  );
}

/** PDF viewer backed by `pdfjs-dist` with scripting disabled. */
function PdfViewer({
  file,
  title,
  contentUrl,
  downloadUrl,
  canDownload,
}: {
  file: ArtifactFileInfo;
  title: string;
  contentUrl: string;
  downloadUrl: string;
  canDownload: boolean;
}) {
  const [doc, setDoc] = useState<import('pdfjs-dist').PDFDocumentProxy | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1.1);

  useEffect(() => {
    let active = true;
    let loadingTask: import('pdfjs-dist').PDFDocumentLoadingTask | null = null;
    setDoc(null);
    setError(null);
    void (async () => {
      try {
        const res = await fetch(contentUrl, { credentials: 'same-origin' });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const buffer = await res.arrayBuffer();
        if (!active) return;
        const pdfjs = await import('pdfjs-dist');
        pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
        loadingTask = pdfjs.getDocument({
          data: new Uint8Array(buffer),
          useWorkerFetch: false,
          useSystemFonts: true,
        });
        const loaded = await loadingTask.promise;
        if (!active) {
          void loadingTask.destroy();
          return;
        }
        setDoc(loaded);
      } catch {
        if (active) setError(t('fileLoadError'));
      }
    })();
    return () => {
      active = false;
      void loadingTask?.destroy();
    };
  }, [contentUrl]);

  if (error) return <DownloadOnlyCard file={file} title={title} downloadUrl={downloadUrl} canDownload={canDownload} reason={error} />;
  if (!doc) {
    return (
      <div role="status" className="flex h-full items-center justify-center gap-2 p-8 text-sm text-fg-muted">
        <LoaderCircle className="size-5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
        <span>{t('fileLoading')}</span>
      </div>
    );
  }

  const total = doc.numPages;
  const pages = Array.from({ length: total }, (_, idx) => idx + 1);
  return (
    <div className="flex min-h-full flex-col" data-testid="file-viewer-pdf">
      <div className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface/95 px-3 py-2 text-xs text-fg-muted backdrop-blur sm:px-4">
        <span>{total === 1 ? t('filePdfPageOne') : t('filePdfPages', { count: total })} · {formatBytes(file.size)}</span>
        <div className="flex items-center gap-1" role="group" aria-label={t('fileZoomReset')}>
          <Button size="sm" variant="ghost" aria-label={t('fileZoomOut')} disabled={zoom <= 0.6} onClick={() => setZoom((z) => Math.max(0.5, Math.round((z - 0.2) * 10) / 10))}>
            <Minus className="size-3.5" />
          </Button>
          <Button size="sm" variant="ghost" aria-label={t('fileZoomReset')} onClick={() => setZoom(1.1)}>
            {Math.round((zoom / 1.1) * 100)}%
          </Button>
          <Button size="sm" variant="ghost" aria-label={t('fileZoomIn')} disabled={zoom >= 2.5} onClick={() => setZoom((z) => Math.min(2.5, Math.round((z + 0.2) * 10) / 10))}>
            <Plus className="size-3.5" />
          </Button>
        </div>
      </div>
      <div className="flex flex-1 flex-col gap-4 p-3 sm:p-6">
        {pages.map((p) => (
          <PdfPageCanvas key={p} doc={doc} pageNumber={p} totalPages={total} zoom={zoom} />
        ))}
      </div>
    </div>
  );
}

/** Safe raster image viewer (SVG is never routed here). */
function ImageViewer({
  file,
  title,
  contentUrl,
  downloadUrl,
  canDownload,
}: {
  file: ArtifactFileInfo;
  title: string;
  contentUrl: string;
  downloadUrl: string;
  canDownload: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const [zoom, setZoom] = useState(1);

  if (failed) return <DownloadOnlyCard file={file} title={title} downloadUrl={downloadUrl} canDownload={canDownload} reason={t('fileLoadError')} />;

  return (
    <div className="flex min-h-full flex-col" data-testid="file-viewer-image">
      <div className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface/95 px-3 py-2 text-xs text-fg-muted backdrop-blur sm:px-4">
        <span>{fileExtensionBadge(file.name, file.mime)} · {formatBytes(file.size)}</span>
        <div className="flex items-center gap-1">
          <Button size="sm" variant="ghost" aria-label={t('fileZoomOut')} disabled={zoom <= 0.5} onClick={() => setZoom((z) => Math.max(0.5, Math.round((z - 0.25) * 100) / 100))}>
            <Minus className="size-3.5" />
          </Button>
          <Button size="sm" variant="ghost" aria-label={t('fileZoomReset')} onClick={() => setZoom(1)}>
            {zoom === 1 ? '100%' : `${Math.round(zoom * 100)}%`}
          </Button>
          <Button size="sm" variant="ghost" aria-label={t('fileZoomIn')} disabled={zoom >= 3} onClick={() => setZoom((z) => Math.min(3, Math.round((z + 0.25) * 100) / 100))}>
            <Plus className="size-3.5" />
          </Button>
        </div>
      </div>
      <div className="flex flex-1 items-center justify-center overflow-auto p-4 sm:p-8">
        <img
          src={contentUrl}
          alt={title}
          onError={() => setFailed(true)}
          style={zoom === 1 ? undefined : { width: `${zoom * 100}%`, maxWidth: 'none' }}
          className="max-h-[78vh] max-w-full rounded-xl border border-line bg-surface object-contain shadow-sm"
        />
      </div>
    </div>
  );
}

/** Text, CSV, and JSON viewer (always rendered as escaped React nodes, never HTML). */
function TextDataViewer({
  file,
  title,
  contentUrl,
  downloadUrl,
  canDownload,
}: {
  file: ArtifactFileInfo;
  title: string;
  contentUrl: string;
  downloadUrl: string;
  canDownload: boolean;
}) {
  const [text, setText] = useState<string | null>(null);
  const [truncated, setTruncated] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [csvMode, setCsvMode] = useState<'table' | 'raw'>('table');

  useEffect(() => {
    let active = true;
    setText(null);
    setError(null);
    setTruncated(false);
    void (async () => {
      try {
        const res = await fetch(contentUrl, { credentials: 'same-origin' });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const raw = await res.text();
        if (!active) return;
        if (raw.length > MAX_TEXT_PREVIEW_CHARS) {
          setText(raw.slice(0, MAX_TEXT_PREVIEW_CHARS));
          setTruncated(true);
        } else {
          setText(raw);
        }
      } catch {
        if (active) setError(t('fileLoadError'));
      }
    })();
    return () => {
      active = false;
    };
  }, [contentUrl]);

  const jsonFormatted = useMemo(() => {
    if (file.viewer !== 'json' || text === null) return null;
    if (truncated) return { text, valid: true };
    try {
      return { text: JSON.stringify(JSON.parse(text), null, 2), valid: true };
    } catch {
      return { text, valid: false };
    }
  }, [file.viewer, text, truncated]);

  const csvParsed = useMemo(() => {
    if (file.viewer !== 'csv' || text === null) return null;
    const isTsv = fileExtensionOf(file.name) === 'tsv' || file.mime === 'text/tab-separated-values';
    return parseCsv(text, { delimiter: isTsv ? '\t' : ',', maxRows: MAX_CSV_ROWS });
  }, [file.viewer, file.name, file.mime, text]);

  if (error) return <DownloadOnlyCard file={file} title={title} downloadUrl={downloadUrl} canDownload={canDownload} reason={error} />;
  if (text === null) {
    return (
      <div role="status" className="flex h-full items-center justify-center gap-2 p-8 text-sm text-fg-muted">
        <LoaderCircle className="size-5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
        <span>{t('fileLoading')}</span>
      </div>
    );
  }

  const displayText = file.viewer === 'json' ? (jsonFormatted?.text ?? text) : text;

  const handleCopy = async () => {
    if (await copyText(displayText)) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div className="flex min-h-full flex-col" data-testid={`file-viewer-${file.viewer}`}>
      <div className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface/95 px-3 py-2 text-xs text-fg-muted backdrop-blur sm:px-4">
        <span>{fileExtensionBadge(file.name, file.mime)} · {formatBytes(file.size)}</span>
        <div className="flex items-center gap-1.5">
          {file.viewer === 'csv' ? (
            <div className="inline-flex rounded-control border border-line bg-surface-2 p-0.5" role="group" aria-label={t('fileCsvTable')}>
              <button
                type="button"
                aria-pressed={csvMode === 'table'}
                onClick={() => setCsvMode('table')}
                className={`inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium ${csvMode === 'table' ? 'bg-surface text-fg shadow-xs' : 'text-fg-muted hover:text-fg'}`}
              >
                <Table2 className="size-3.5" aria-hidden="true" />
                {t('fileViewTable')}
              </button>
              <button
                type="button"
                aria-pressed={csvMode === 'raw'}
                onClick={() => setCsvMode('raw')}
                className={`inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium ${csvMode === 'raw' ? 'bg-surface text-fg shadow-xs' : 'text-fg-muted hover:text-fg'}`}
              >
                <FileText className="size-3.5" aria-hidden="true" />
                {t('fileViewRaw')}
              </button>
            </div>
          ) : null}
          <Button size="sm" variant="ghost" icon={copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />} onClick={() => void handleCopy()}>
            {copied ? t('fileCopied') : t('fileCopyText')}
          </Button>
        </div>
      </div>

      {truncated ? (
        <div role="status" className="flex items-center gap-2 border-b border-line bg-surface-2 px-4 py-2 text-xs text-fg-muted">
          <TriangleAlert className="size-3.5 shrink-0 text-warning" aria-hidden="true" />
          <span>{t('fileTruncatedText')}</span>
        </div>
      ) : null}

      {file.viewer === 'json' && jsonFormatted && !jsonFormatted.valid ? (
        <div role="status" className="flex items-center gap-2 border-b border-line bg-surface-2 px-4 py-2 text-xs text-fg-muted">
          <RotateCcw className="size-3.5 shrink-0" aria-hidden="true" />
          <span>{t('fileInvalidJson')}</span>
        </div>
      ) : null}

      {file.viewer === 'csv' && csvMode === 'table' && csvParsed ? (
        <div className="flex-1 p-3 sm:p-6">
          {csvParsed.headers.length === 0 ? (
            <p className="text-center text-sm text-fg-muted">{t('fileEmptyCsv')}</p>
          ) : (
            <div className="mx-auto max-w-6xl overflow-hidden rounded-xl border border-line bg-surface shadow-xs">
              <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={t('fileCsvTable')}>
                <table className="w-full border-collapse text-left text-xs sm:text-sm">
                  <thead className="sticky top-0 bg-surface-2 text-fg">
                    <tr>
                      {csvParsed.headers.map((header, idx) => (
                        <th key={idx} scope="col" className="whitespace-nowrap border-b border-line px-3 py-2 font-semibold">
                          {header}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {csvParsed.rows.map((row, rIdx) => (
                      <tr key={rIdx} className="border-b border-line/60 last:border-b-0 odd:bg-surface even:bg-surface-2/40">
                        {row.map((cell, cIdx) => (
                          <td key={cIdx} className="max-w-xs break-words px-3 py-2 align-top text-fg">
                            {cell}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {csvParsed.truncated ? (
                <p role="status" className="m-0 border-t border-line bg-surface-2 px-3 py-2 text-xs text-fg-muted">
                  {t('fileTruncatedRows', { count: MAX_CSV_ROWS })}
                </p>
              ) : null}
            </div>
          )}
        </div>
      ) : (
        <div className="flex-1 p-3 sm:p-6">
          <pre
            tabIndex={0}
            className="mx-auto my-0 max-w-5xl overflow-x-auto whitespace-pre-wrap break-words rounded-xl border border-line bg-surface p-4 font-mono text-xs leading-relaxed text-fg shadow-xs sm:p-5 sm:text-[13px]"
          >
            <code>{displayText}</code>
          </pre>
        </div>
      )}
    </div>
  );
}

/** Main file viewer stage for `boot.type === 'file'`. */
export function FileViewer() {
  const boot = useBoot();
  const title = useTitle() || boot.title;
  const canDownload = useShell(exportAllowed);
  const file = boot.file;
  if (!file) return null;

  const contentUrl = fileContentUrl(boot.id, false);
  const downloadUrl = fileContentUrl(boot.id, true);

  switch (file.viewer) {
    case 'pdf':
      return <PdfViewer file={file} title={title} contentUrl={contentUrl} downloadUrl={downloadUrl} canDownload={canDownload} />;
    case 'image':
      return <ImageViewer file={file} title={title} contentUrl={contentUrl} downloadUrl={downloadUrl} canDownload={canDownload} />;
    case 'text':
    case 'csv':
    case 'json':
      return <TextDataViewer file={file} title={title} contentUrl={contentUrl} downloadUrl={downloadUrl} canDownload={canDownload} />;
    default:
      return <DownloadOnlyCard file={file} title={title} downloadUrl={downloadUrl} canDownload={canDownload} />;
  }
}
