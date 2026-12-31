import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { browserCommand } from '../src/library.ts';

const URL_WITH_SHELL_SYNTAX = 'https://site.example/approve?code=1&calc.exe&x=%PATH%';

test('Windows opens a link without cmd, as one argument', () => {
  assert.deepEqual(browserCommand('win32', URL_WITH_SHELL_SYNTAX, { SystemRoot: 'D:\\Windows' }), [
    'D:\\Windows\\System32\\rundll32.exe',
    ['url.dll,FileProtocolHandler', URL_WITH_SHELL_SYNTAX],
  ]);
});

test('no opener hands a link to cmd', () => {
  for (const file of ['../../daemon/src/harness.ts', '../../type-server/src/cli.ts', '../../../skills/open-handoff/scripts/open-handoff.mjs']) {
    assert.doesNotMatch(readFileSync(new URL(file, import.meta.url), 'utf8'), /'\/c', 'start'/, file);
  }
});
