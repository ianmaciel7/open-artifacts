import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { after, test } from 'node:test';
import { dataDirOf } from '../src/node/env.ts';

const user = realpathSync(mkdtempSync(join(tmpdir(), 'oa-host-data-')));
after(() => rmSync(user, { recursive: true, force: true }));

test('OA_DATA_DIR names it; else the default folder', () => {
  assert.equal(dataDirOf({ OA_DATA_DIR: join(user, 'mine') }, user), join(user, 'mine'));
  assert.equal(dataDirOf({ OA_DATA_DIR: 'relative' }, user), resolve('relative'));
  assert.equal(dataDirOf({}, user), join(user, '.open-handoff-host'), 'neither: the new one');
  mkdirSync(join(user, '.open-handoff-host'));
  assert.equal(dataDirOf({}, user), join(user, '.open-handoff-host'), 'both: the new one');
});
