/**
 * Uploaded library files (`POST /api/open-handoff.files.upload`, `GET /api/open-handoff.file.content`, `/a/<id>`):
 * upload, list, open, download, rename, pin, folder move, trash/restore, size limit (30 MiB),
 * untrusted content security (HTML/SVG never rendered inline, `nosniff`, sandboxing CSP, attachment disposition),
 * and role-based access control (owner, editor, viewer with/without export, anonymous, and signed-in user with no access).
 */

import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { FILE_TYPE, FILE_UPLOAD_MAX_BYTES, type ArtifactView, type HomeBoot, type ShellBoot } from '@openhandoff/protocol';
import { bootOf, makeApp, type TestApp } from './app-fixture.ts';

describe('uploaded library files', () => {
  let app: TestApp;
  let ada: Awaited<ReturnType<TestApp['person']>>;
  let viewer: Awaited<ReturnType<TestApp['person']>>;
  let stranger: Awaited<ReturnType<TestApp['person']>>;

  before(async () => {
    app = await makeApp();
    ada = await app.person('Ada');
    viewer = await app.person('Viewer');
    stranger = await app.person('Stranger');
  });

  after(() => app.close());

  it('home boot advertises the 30 MiB file limit', async () => {
    const res = await app.fetch('/', { cookie: ada.cookie });
    assert.equal(res.status, 200);
    const boot = bootOf(await res.text(), '__OPEN_HANDOFF_HOME__') as HomeBoot;
    assert.equal(boot.cloud?.limits?.fileBytes, FILE_UPLOAD_MAX_BYTES);
  });

  it('uploads, lists, opens, downloads, renames, pins, moves to folder, and trashes a file', async () => {
    const csvBytes = new TextEncoder().encode('item,price\ncoffee,12\n');
    const uploaded = await app.fetch('/api/open-handoff.files.upload?name=vendas.csv', {
      method: 'POST',
      cookie: ada.cookie,
      headers: { 'content-type': 'text/csv' },
      body: csvBytes,
    });
    assert.equal(uploaded.status, 201);
    const view = (await uploaded.json()) as ArtifactView;
    assert.equal(view.type, FILE_TYPE);
    assert.equal(view.title, 'vendas.csv');
    assert.equal(view.typeMissing, false);
    assert.deepEqual(view.file, { name: 'vendas.csv', mime: 'text/csv', size: csvBytes.byteLength, viewer: 'csv' });

    // Listed beside artifacts
    const listRes = await app.fetch('/api/open-handoff.artifacts', { cookie: ada.cookie });
    assert.equal(listRes.status, 200);
    const { artifacts } = (await listRes.json()) as { artifacts: ArtifactView[] };
    const listed = artifacts.find((a) => a.id === view.id);
    assert.ok(listed, 'uploaded file appears in library list');
    assert.equal(listed.type, FILE_TYPE);
    assert.equal(listed.file?.size, csvBytes.byteLength);

    // Opens at /a/<id> with ShellBoot.file and no content-origin page needed
    const pageRes = await app.fetch(`/a/${view.id}`, { cookie: ada.cookie });
    assert.equal(pageRes.status, 200);
    const shell = bootOf(await pageRes.text()) as ShellBoot;
    assert.equal(shell.type, FILE_TYPE);
    assert.equal(shell.problem, null);
    assert.deepEqual(shell.file, view.file);

    // Serves file content with nosniff, sandboxing CSP, attachment disposition, and exact bytes
    const contentRes = await app.fetch(`/api/open-handoff.file.content?id=${view.id}`, { cookie: ada.cookie });
    assert.equal(contentRes.status, 200);
    assert.equal(contentRes.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(contentRes.headers.get('x-frame-options'), 'DENY');
    assert.match(contentRes.headers.get('content-security-policy') ?? '', /\bsandbox\b/);
    assert.match(contentRes.headers.get('content-security-policy') ?? '', /default-src 'none'/);
    assert.match(contentRes.headers.get('content-disposition') ?? '', /^attachment;/i);
    assert.equal(await contentRes.text(), 'item,price\ncoffee,12\n');

    // Download mode sets attachment and octet-stream
    const dlRes = await app.fetch(`/api/open-handoff.file.content?id=${view.id}&download=1`, { cookie: ada.cookie });
    assert.equal(dlRes.status, 200);
    assert.equal(dlRes.headers.get('content-type'), 'application/octet-stream');
    assert.match(dlRes.headers.get('content-disposition') ?? '', /^attachment;.*vendas\.csv/i);

    // Rename & pin work as for artifacts
    const updRes = await app.fetch('/api/open-handoff.artifacts.update', {
      cookie: ada.cookie,
      body: { id: view.id, title: 'Vendas Q1', pinned: true },
    });
    assert.equal(updRes.status, 200);
    const updated = (await updRes.json()) as ArtifactView;
    assert.equal(updated.title, 'Vendas Q1');
    assert.equal(updated.pinned, true);

    // Move into folder works as for artifacts
    const fldRes = await app.fetch('/api/open-handoff.folders.create', { cookie: ada.cookie, body: { name: 'Financeiro', parentId: null } });
    assert.equal(fldRes.status, 201);
    const { folder } = (await fldRes.json()) as { folder: { id: string } };
    const mvRes = await app.fetch('/api/open-handoff.folders.move', {
      cookie: ada.cookie,
      body: { kind: 'artifact', id: view.id, to: folder.id, from: null },
    });
    assert.equal(mvRes.status, 200);

    // Trash & restore work as for artifacts
    const delRes = await app.fetch('/api/open-handoff.artifacts.delete', { cookie: ada.cookie, body: { id: view.id } });
    assert.equal(delRes.status, 200);
    const afterTrash = await app.fetch(`/api/open-handoff.file.content?id=${view.id}`, { cookie: ada.cookie });
    assert.equal(afterTrash.status, 404);
    const restoreRes = await app.fetch('/api/open-handoff.artifacts.restore', { cookie: ada.cookie, body: { id: view.id } });
    assert.equal(restoreRes.status, 200);
    const afterRestore = await app.fetch(`/api/open-handoff.file.content?id=${view.id}`, { cookie: ada.cookie });
    assert.equal(afterRestore.status, 200);
  });

  it('never serves HTML or SVG inline as documents and always sends nosniff and sandboxing CSP', async () => {
    const cases = [
      { name: 'xss.html', mime: 'text/html', body: '<!doctype html><script>alert(document.cookie)</script>' },
      { name: 'xss.svg', mime: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>' },
      { name: 'fake.png', mime: 'image/png', body: '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>' },
    ];
    for (const c of cases) {
      const up = await app.fetch(`/api/open-handoff.files.upload?name=${encodeURIComponent(c.name)}`, {
        method: 'POST',
        cookie: ada.cookie,
        headers: { 'content-type': c.mime },
        body: new TextEncoder().encode(c.body),
      });
      assert.equal(up.status, 201, c.name);
      const view = (await up.json()) as ArtifactView;
      assert.equal(view.file?.viewer, 'download', `${c.name} must be download-only`);

      const res = await app.fetch(`/api/open-handoff.file.content?id=${view.id}`, { cookie: ada.cookie });
      assert.equal(res.status, 200);
      assert.equal(res.headers.get('content-type'), 'application/octet-stream', `${c.name} must not serve HTML/SVG content-type`);
      assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
      assert.equal(res.headers.get('x-frame-options'), 'DENY');
      const csp = res.headers.get('content-security-policy') ?? '';
      assert.match(csp, /\bsandbox\b/);
      assert.match(csp, /default-src 'none'/);
      assert.match(csp, /frame-ancestors 'none'/);
      assert.match(res.headers.get('content-disposition') ?? '', /^attachment;/i);
    }
  });

  it('enforces the file size limit', async () => {
    const smallApp = await makeApp({ fileMaxBytes: 128 });
    try {
      const owner = await smallApp.person('Small');
      const tooBig = await smallApp.fetch('/api/open-handoff.files.upload?name=big.bin', {
        method: 'POST',
        cookie: owner.cookie,
        headers: { 'content-type': 'application/octet-stream' },
        body: new Uint8Array(129),
      });
      assert.equal(tooBig.status, 413);
    } finally {
      await smallApp.close();
    }
  });

  it('enforces artifact roles: viewer can view (and download only when allowed), no-access user and anonymous are refused', async () => {
    const up = await app.fetch('/api/open-handoff.files.upload?name=secret.txt', {
      method: 'POST',
      cookie: ada.cookie,
      headers: { 'content-type': 'text/plain' },
      body: new TextEncoder().encode('top secret notes'),
    });
    assert.equal(up.status, 201);
    const file = (await up.json()) as ArtifactView;

    // Anonymous: 401 on API, 303 sign-in redirect on /a/<id>
    assert.equal((await app.fetch(`/api/open-handoff.file.content?id=${file.id}`)).status, 401);
    assert.equal((await app.fetch(`/a/${file.id}`)).status, 303);

    // Signed-in stranger with no access: 404 on content API, 403 on /a/<id>
    assert.equal((await app.fetch(`/api/open-handoff.file.content?id=${file.id}`, { cookie: stranger.cookie })).status, 404);
    assert.equal((await app.fetch(`/api/open-handoff.file.content?id=${file.id}&download=1`, { cookie: stranger.cookie })).status, 404);
    assert.equal((await app.fetch(`/a/${file.id}`, { cookie: stranger.cookie })).status, 403);

    // Share with viewer
    await app.catalog.upsertGrant({ artifactId: file.id, subjectKind: 'user', subject: viewer.user.id, role: 'viewer', createdBy: ada.user.id });

    // Viewer can open page, view content, and download (default viewersCanExport=true)
    const viewerPage = await app.fetch(`/a/${file.id}`, { cookie: viewer.cookie });
    assert.equal(viewerPage.status, 200);
    const viewerBoot = bootOf(await viewerPage.text()) as ShellBoot;
    assert.equal(viewerBoot.cloud?.role, 'viewer');

    const viewerContent = await app.fetch(`/api/open-handoff.file.content?id=${file.id}`, { cookie: viewer.cookie });
    assert.equal(viewerContent.status, 200);
    assert.equal(await viewerContent.text(), 'top secret notes');

    const viewerDl = await app.fetch(`/api/open-handoff.file.content?id=${file.id}&download=1`, { cookie: viewer.cookie });
    assert.equal(viewerDl.status, 200);

    // Viewer cannot rename or delete
    const viewerRename = await app.fetch('/api/open-handoff.artifacts.update', { cookie: viewer.cookie, body: { id: file.id, title: 'Hacked' } });
    assert.equal(viewerRename.status, 403);
    const viewerDelete = await app.fetch('/api/open-handoff.artifacts.delete', { cookie: viewer.cookie, body: { id: file.id } });
    assert.equal(viewerDelete.status, 403);

    // When owner disables viewersCanExport via Share API, viewer can still view inline but cannot download
    const shareRes = await app.fetch('/api/open-handoff.artifact.share', {
      cookie: ada.cookie,
      body: { id: file.id, settings: { viewersCanExport: false } },
    });
    assert.equal(shareRes.status, 200);
    assert.equal((await app.fetch(`/api/open-handoff.file.content?id=${file.id}`, { cookie: viewer.cookie })).status, 200);
    assert.equal((await app.fetch(`/api/open-handoff.file.content?id=${file.id}&download=1`, { cookie: viewer.cookie })).status, 403);

    // A file with no preview is a download however it is asked for.
    const doc = await app.fetch('/api/open-handoff.files.upload?name=report.docx', {
      method: 'POST',
      cookie: ada.cookie,
      headers: { 'content-type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' },
      body: new Uint8Array([0x50, 0x4b, 3, 4, 0, 0]),
    });
    assert.equal(doc.status, 201);
    const docId = ((await doc.json()) as ArtifactView).id;
    await app.catalog.upsertGrant({ artifactId: docId, subjectKind: 'user', subject: viewer.user.id, role: 'viewer', createdBy: ada.user.id });
    assert.equal((await app.fetch(`/api/open-handoff.file.content?id=${docId}`, { cookie: viewer.cookie })).status, 200);
    await app.fetch('/api/open-handoff.artifact.share', { cookie: ada.cookie, body: { id: docId, settings: { viewersCanExport: false } } });
    assert.equal((await app.fetch(`/api/open-handoff.file.content?id=${docId}`, { cookie: viewer.cookie })).status, 403);
    assert.equal((await app.fetch(`/api/open-handoff.file.content?id=${docId}`, { cookie: ada.cookie })).status, 200);

    // Revoking viewer access blocks immediately
    await app.catalog.removeGrant(file.id, 'user', viewer.user.id);
    app.ctx.access.invalidate(file.id);
    assert.equal((await app.fetch(`/api/open-handoff.file.content?id=${file.id}`, { cookie: viewer.cookie })).status, 404);
    assert.equal((await app.fetch(`/a/${file.id}`, { cookie: viewer.cookie })).status, 403);
  });
});
