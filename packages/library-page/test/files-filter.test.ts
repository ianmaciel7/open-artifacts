import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { FILE_TYPE } from '@openhandoff/protocol';
import { isFiltered, NO_FILTERS, visibleArtifacts } from '../src/filters.ts';
import type { PageArtifact } from '../src/library/routes.ts';

function item(id: string, type: string, title: string): PageArtifact {
  return {
    id,
    root: '',
    type,
    typeTitle: type,
    sessionId: '',
    ownerStatus: null,
    title,
    openedAt: '2026-01-01T00:00:00.000Z',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    pinned: false,
    shared: false,
    thumbnail: null,
    openable: true,
    viewUrl: `/a/${id}`,
    ...(type === FILE_TYPE ? { file: { name: title, mime: 'application/pdf', size: 1200, viewer: 'pdf' as const } } : {}),
  };
}

describe('All / Artifacts / Files filter', () => {
  const list = [
    item('art_1', 'slides', 'Apresentação'),
    item('art_2', FILE_TYPE, 'contrato.pdf'),
    item('art_3', FILE_TYPE, 'vendas.csv'),
    item('art_4', 'docs', 'Notas'),
  ];

  it('filters All, Artifacts only, and Files only', () => {
    assert.equal(isFiltered(NO_FILTERS), false);
    assert.equal(isFiltered({ ...NO_FILTERS, kind: 'files' }), true);
    assert.equal(isFiltered({ ...NO_FILTERS, kind: 'artifacts' }), true);

    const all = visibleArtifacts(list, { filters: { ...NO_FILTERS, kind: 'all' }, query: '', now: Date.now(), locale: 'en' });
    assert.deepEqual(all.map((a) => a.id), ['art_1', 'art_2', 'art_3', 'art_4']);

    const onlyArtifacts = visibleArtifacts(list, { filters: { ...NO_FILTERS, kind: 'artifacts' }, query: '', now: Date.now(), locale: 'en' });
    assert.deepEqual(onlyArtifacts.map((a) => a.id), ['art_1', 'art_4']);

    const onlyFiles = visibleArtifacts(list, { filters: { ...NO_FILTERS, kind: 'files' }, query: '', now: Date.now(), locale: 'en' });
    assert.deepEqual(onlyFiles.map((a) => a.id), ['art_2', 'art_3']);
  });
});
