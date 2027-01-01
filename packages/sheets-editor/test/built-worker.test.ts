// The Sheets page opens every workbook in its built worker. A bundling order that only breaks in the
// built file left no workbook opening while the source tests passed, so this loads that file.

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

const assets = fileURLToPath(new URL('../../../dist/server/editors/sheets/assets', import.meta.url));

// CI builds before it tests, so there a missing build is a failure.
test('the built workbook worker starts', { skip: !process.env.CI && !fs.existsSync(assets) && 'run npm run build first' }, () => {
  const name = fs.readdirSync(assets).find((file) => /^workbook-worker-.*\.js$/.test(file));
  assert.ok(name, 'the build has a workbook worker');
  const load = `globalThis.self = globalThis; self.addEventListener = () => {}; self.postMessage = () => {};
    await import(${JSON.stringify(pathToFileURL(path.join(assets, name)).href)});`;
  execFileSync(process.execPath, ['--input-type=module', '-e', load], { stdio: 'pipe', timeout: 30_000 });
});
