import assert from 'node:assert/strict';
import test from 'node:test';
import { alreadyTested } from './tested-tree.mjs';

const workflows = { 1: 'ci.yml', 2: 'ci-windows.yml' };

/** A GitHub with markers for tree "abc" from one Linux run (1) and one Windows run (2). */
function github({ tree = 'abc', artifact = {}, from = {}, run = {}, only } = {}) {
  return async path => {
    if (path.startsWith('git/commits/')) return { tree: { sha: tree } };
    const name = /^actions\/artifacts\?name=([^&]+)/.exec(path)?.[1];
    if (name) {
      const id = name === 'tested-linux-abc' ? 1 : name === 'tested-windows-abc' ? 2 : 0;
      if (!id || (only && only !== id)) return { artifacts: [] };
      const workflow_run = { id, repository_id: 7, head_repository_id: 7, ...from };
      return { artifacts: [{ name, expired: false, workflow_run, ...artifact }] };
    }
    const id = path.split('/').pop();
    return { path: `.github/workflows/${workflows[id]}`, event: 'pull_request', conclusion: 'success', ...run };
  };
}

const ask = options => alreadyTested({ sha: 'f00' }, github(options));

test('the same tree, passed on Linux and Windows, is not tested again', async () => {
  assert.equal(await ask(), true);
});

test('a different tree is tested', async () => {
  assert.equal(await ask({ tree: 'def' }), false);
});

test('one system alone is not enough', async () => {
  assert.equal(await ask({ only: 1 }), false);
  assert.equal(await ask({ only: 2 }), false);
});

test('a marker that proves nothing is ignored', async () => {
  for (const options of [
    { artifact: { expired: true } },
    { artifact: { name: 'tested-linux-other' } },
    { from: { head_repository_id: 8 } },
    { run: { conclusion: 'failure' } },
    { run: { conclusion: null } },
    { run: { conclusion: 'skipped' } },
    { run: { event: 'workflow_dispatch' } },
    { run: { path: '.github/workflows/other.yml' } },
  ]) assert.equal(await ask(options), false, JSON.stringify(options));
});

test('a lookup that fails is not taken as a yes', async () => {
  await assert.rejects(alreadyTested({ sha: 'f00' }, async () => { throw new Error('500'); }));
});
