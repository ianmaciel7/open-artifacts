/**
 * What a site's home page does besides the library page's own: the trash (Settings → Trash: list, Restore, Delete
 * forever, each result a line in the section) and uploading a zip.
 */

import { ARCHIVE_CONTENT_TYPE, FILE_UPLOAD_MAX_BYTES, LIBRARY_ROUTES, type ArtifactView } from '@openhandoff/protocol';
import { api, ApiError, errorText } from '../lib/api.ts';
import { homeBoot } from './host.ts';
import { latestLoads } from './model.ts';
import { useHome } from './store.ts';
import { purgeOutcome } from './trash.ts';
import {
  failureOfAnswer,
  fileTooLargeToSend,
  isPlainZipRefusal,
  isZipFile,
  tooLargeToSend,
  uploadBusy,
  uploadedArtifact,
  uploadFailure,
  type UploadFailure,
} from './upload.ts';

/** The trash's loads: only the one started last is shown (a list read before a move never replaces one read after it). */
const trashLoads = latestLoads();

/** Loads the trash. */
export async function loadTrash(): Promise<void> {
  await trashLoads.run(
    () => api.trashed(),
    (trash) => useHome.getState().setTrash(trash),
    (error) => useHome.getState().setTrashError(errorText(error)),
  );
}

/** Takes an artifact out of the trash; it is back in the list (`restored` reads the library page's list again). */
export async function restoreTrashed(item: { id: string; title: string }, restored: () => void): Promise<void> {
  const store = useHome.getState();
  const before = store.trash;
  if (before) store.setTrash(before.filter((a) => a.id !== item.id));
  store.setTrashNote(null);
  try {
    await api.restore(item.id);
    useHome.getState().setTrashNote({ tone: 'success', said: { key: 'restoredTitle', vars: { title: item.title } } });
    restored();
    await loadTrash();
  } catch (error) {
    if (before) useHome.getState().setTrash(before);
    useHome.getState().setTrashNote({ tone: 'danger', said: { key: 'couldNotRestore', vars: { error: errorText(error) } } });
  }
}

/**
 * Deletes a trashed artifact for good (its owner, after the confirmation). A host that cannot (501) is not asked again:
 * "Delete forever" goes away and nothing claims it was deleted.
 */
export async function purgeTrashed(item: { id: string; title: string }): Promise<void> {
  useHome.getState().setTrashNote(null);
  try {
    await api.purge(item.id);
    const trash = useHome.getState().trash;
    if (trash) useHome.getState().setTrash(trash.filter((a) => a.id !== item.id));
    useHome.getState().setTrashNote({ tone: 'success', said: { key: 'purged', vars: { title: item.title } } });
  } catch (error) {
    const status = error instanceof ApiError ? error.status : 0;
    const outcome = purgeOutcome(status, errorText(error));
    if (outcome.unsupported) useHome.getState().setPurgeUnsupported();
    else useHome.getState().setTrashNote({ tone: 'danger', said: outcome.said });
    void loadTrash();
  }
}

/** Where an uploaded artifact zip goes (same-origin, `application/zip`). */
export const IMPORT_URL = '/api/open-handoff.artifacts.import';
/** Where any uploaded library file goes (same-origin, raw bytes). */
export const FILE_UPLOAD_URL = `/api/open-handoff.${LIBRARY_ROUTES.fileUpload}`;

function sendXhr(
  url: string,
  file: File,
  headers: Record<string, string>,
  onProgress: (loaded: number, total: number) => void,
  onSent: () => void,
): Promise<{ status: number; body: string }> {
  return new Promise((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url);
    for (const [k, v] of Object.entries(headers)) xhr.setRequestHeader(k, v);
    xhr.upload.onprogress = (event) => onProgress(event.loaded, event.lengthComputable ? event.total : 0);
    xhr.upload.onload = () => onSent();
    xhr.onload = () => resolve({ status: xhr.status, body: xhr.responseText });
    xhr.onerror = () => resolve({ status: 0, body: '' });
    xhr.send(file);
  });
}

async function sendOneFile(
  file: File,
  useDefaultFolder: boolean,
): Promise<{ ok: true; artifact: Partial<ArtifactView> & { id: string } } | { ok: false; failure: UploadFailure; isFile: boolean }> {
  const progress = (loaded: number, total: number) => useHome.getState().uploadEvent({ type: 'progress', loaded, total });
  const sent = () => useHome.getState().uploadEvent({ type: 'sent' });
  const fileLimit = homeBoot.cloud?.limits?.fileBytes ?? FILE_UPLOAD_MAX_BYTES;
  const qs = useDefaultFolder ? '&useDefaultFolder=1' : '';

  const uploadRaw = async () => {
    const url = `${FILE_UPLOAD_URL}?name=${encodeURIComponent(file.name || 'file')}${qs}`;
    const res = await sendXhr(
      url,
      file,
      {
        'Content-Type': file.type || 'application/octet-stream',
        'X-Open-Handoff-Filename': encodeURIComponent(file.name || 'file'),
      },
      progress,
      sent,
    );
    const artifact = res.status === 201 || res.status === 200 ? uploadedArtifact(res.body) : null;
    if (artifact) return { ok: true as const, artifact };
    return { ok: false as const, failure: failureOfAnswer(res.status, res.body), isFile: true };
  };

  if (isZipFile(file)) {
    const importUrl = useDefaultFolder ? `${IMPORT_URL}?useDefaultFolder=1` : IMPORT_URL;
    const res = await sendXhr(importUrl, file, { 'Content-Type': ARCHIVE_CONTENT_TYPE }, progress, sent);
    const artifact = res.status === 201 || res.status === 200 ? uploadedArtifact(res.body) : null;
    if (artifact) return { ok: true, artifact };
    const failure = failureOfAnswer(res.status, res.body);
    // A regular .zip that is not an Open Handoff artifact archive uploads as a normal file if within the file size cap.
    if (isPlainZipRefusal(failure) && file.size <= fileLimit) {
      return uploadRaw();
    }
    return { ok: false, failure, isFile: false };
  }

  return uploadRaw();
}

/**
 * Uploads one or more files (artifact ZIPs or any library file up to 30 MiB) with progress.
 * A single uploaded file is filed (and opened for artifacts/files via `finish`); multiple files are filed in sequence
 * and refresh the library without navigating away mid-batch.
 */
export function uploadFiles(
  files: readonly File[],
  useDefaultFolder: boolean,
  finish: (artifact: Partial<ArtifactView>, openAfter: boolean) => Promise<void>,
  onBatchDone?: (count: number) => void,
): void {
  const store = useHome.getState();
  if (uploadBusy(store.upload) || files.length === 0) return;

  const list = [...files];
  const single = list.length === 1;
  const fileLimit = homeBoot.cloud?.limits?.fileBytes ?? FILE_UPLOAD_MAX_BYTES;
  const importLimit = homeBoot.cloud?.limits?.importBytes;

  void (async () => {
    let uploaded = 0;
    for (const file of list) {
      const zip = isZipFile(file);
      useHome.getState().uploadEvent({ type: 'start', name: file.name || 'file', size: file.size });
      const tooLarge = zip ? tooLargeToSend(file.size, importLimit) : fileTooLargeToSend(file.size, fileLimit);
      if (tooLarge) {
        useHome.getState().uploadEvent({ type: 'failed', said: tooLarge });
        return;
      }
      const result = await sendOneFile(file, useDefaultFolder);
      if (!result.ok) {
        const said =
          result.isFile && (result.failure.status === 413 || result.failure.code === 'too_large')
            ? { key: 'uploadFileTooLargeLimit' as const, vars: { limit: `${Math.round(fileLimit / (1024 * 1024))} MB` } }
            : uploadFailure(result.failure);
        useHome.getState().uploadEvent({ type: 'failed', said });
        return;
      }
      uploaded++;
      useHome.getState().uploadEvent({ type: 'done', id: result.artifact.id });
      await finish(result.artifact, single);
      useHome.getState().uploadEvent({ type: 'dismiss' });
    }
    if (!single && uploaded > 0) onBatchDone?.(uploaded);
  })();
}
