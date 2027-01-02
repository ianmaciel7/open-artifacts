import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  classifyUploadedFile,
  downloadFileName,
  FILE_TYPE,
  FILE_UPLOAD_MAX_BYTES,
  fileExtensionBadge,
  isActiveWebFile,
  looksLikeMarkup,
  parseCsv,
  safeServeMime,
  sanitizeFileName,
} from '../src/files.ts';

describe('protocol files', () => {
  it('constants match 30 MiB cap and file type id', () => {
    assert.equal(FILE_TYPE, 'file');
    assert.equal(FILE_UPLOAD_MAX_BYTES, 30 * 1024 * 1024);
  });

  it('sanitizes filenames against path traversal and control chars', () => {
    assert.equal(sanitizeFileName('../../etc/passwd'), 'passwd');
    assert.equal(sanitizeFileName('C:\\Users\\Ada\\report.pdf'), 'report.pdf');
    assert.equal(sanitizeFileName('bad\x00name\n.txt'), 'badname.txt');
    assert.equal(sanitizeFileName('..'), 'file');
    assert.equal(sanitizeFileName('   '), 'file');
  });

  it('classifies PDF, raster images, text, CSV, JSON, and download-only types', () => {
    assert.deepEqual(classifyUploadedFile('contrato.pdf', 'application/pdf'), { name: 'contrato.pdf', mime: 'application/pdf', viewer: 'pdf' });
    assert.deepEqual(classifyUploadedFile('foto.png', 'image/png'), { name: 'foto.png', mime: 'image/png', viewer: 'image' });
    assert.deepEqual(classifyUploadedFile('vendas.csv', 'text/csv'), { name: 'vendas.csv', mime: 'text/csv', viewer: 'csv' });
    assert.deepEqual(classifyUploadedFile('data.json', 'application/json'), { name: 'data.json', mime: 'application/json', viewer: 'json' });
    assert.deepEqual(classifyUploadedFile('notes.txt', 'text/plain'), { name: 'notes.txt', mime: 'text/plain', viewer: 'text' });
    assert.equal(classifyUploadedFile('proposal.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document').viewer, 'download');
    assert.equal(classifyUploadedFile('budget.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet').viewer, 'download');
  });

  it('never classifies HTML or SVG as inline image/document, even when disguised', () => {
    const htmlBytes = new TextEncoder().encode('<!doctype html><script>alert(1)</script>');
    const svgBytes = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>');

    const html = classifyUploadedFile('page.html', 'text/html', htmlBytes);
    assert.equal(html.viewer, 'download');
    assert.equal(safeServeMime(html), 'application/octet-stream');
    assert.equal(isActiveWebFile(html), true);

    const svg = classifyUploadedFile('icon.svg', 'image/svg+xml', svgBytes);
    assert.equal(svg.viewer, 'download');
    assert.equal(safeServeMime(svg), 'application/octet-stream');
    assert.equal(isActiveWebFile(svg), true);

    // Disguised SVG named .png
    const fakePng = classifyUploadedFile('evil.png', 'image/png', svgBytes);
    assert.equal(fakePng.viewer, 'download');
    assert.equal(safeServeMime(fakePng), 'application/octet-stream');

    // Disguised HTML named .pdf
    const fakePdf = classifyUploadedFile('evil.pdf', 'application/pdf', htmlBytes);
    assert.equal(fakePdf.viewer, 'download');
    assert.equal(safeServeMime(fakePdf), 'application/octet-stream');

    assert.equal(looksLikeMarkup(htmlBytes), true);
    assert.equal(looksLikeMarkup(svgBytes), true);
  });

  it('safeServeMime never returns text/html or image/svg+xml', () => {
    assert.equal(safeServeMime({ mime: 'image/png', viewer: 'image' }), 'image/png');
    assert.equal(safeServeMime({ mime: 'image/svg+xml', viewer: 'image' }), 'application/octet-stream');
    assert.equal(safeServeMime({ mime: 'text/html', viewer: 'text' }), 'text/plain; charset=utf-8');
    assert.equal(safeServeMime({ mime: 'application/pdf', viewer: 'pdf' }, true), 'application/octet-stream');
  });

  it('computes extension badges and download filenames', () => {
    assert.equal(fileExtensionBadge('contrato.pdf'), 'PDF');
    assert.equal(fileExtensionBadge('foto.png'), 'PNG');
    assert.equal(fileExtensionBadge('vendas.csv'), 'CSV');
    assert.equal(fileExtensionBadge('archive'), 'FILE');
    assert.equal(downloadFileName('Relatorio Final', 'contrato.pdf'), 'Relatorio Final.pdf');
    assert.equal(downloadFileName('Relatorio.pdf', 'contrato.pdf'), 'Relatorio.pdf');
  });

  it('parses RFC-4180 CSV with quotes, escaped quotes, BOM and row limits', () => {
    const csv = '\uFEFFName,Amount,Note\r\n"Silva, Ana",120,"Line ""A""\nSecond"\r\nBob,300,OK\r\n';
    const parsed = parseCsv(csv);
    assert.deepEqual(parsed.headers, ['Name', 'Amount', 'Note']);
    assert.deepEqual(parsed.rows, [
      ['Silva, Ana', '120', 'Line "A"\nSecond'],
      ['Bob', '300', 'OK'],
    ]);
    assert.equal(parsed.truncated, false);

    const capped = parseCsv('a,b\n1,2\n3,4\n5,6\n', { maxRows: 2 });
    assert.equal(capped.rows.length, 2);
    assert.equal(capped.truncated, true);
  });
});
