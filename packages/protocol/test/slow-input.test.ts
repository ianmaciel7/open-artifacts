import assert from 'node:assert/strict';
import test from 'node:test';
import { askAttachmentName } from '../src/ask-attachments.ts';
import { parseMarketplaceSource } from '../src/marketplace.ts';
import { startFileName } from '../src/start-files.ts';
import { trimEndWhile, trimSlashes } from '../src/trim.ts';
import { parseGithubTypeSource } from '../src/type-package.ts';
import { splitPath } from '../../server-sdk/src/frame/db.ts';

const LONG = 200_000;

/** Linear code takes milliseconds here; an `x+$` regex takes more than ten seconds. */
function quick(name: string, run: () => unknown): void {
  const started = performance.now();
  try {
    run();
  } catch {
    // A refusal is fine: only the time to reach it matters.
  }
  assert.ok(performance.now() - started < 1000, `${name} took too long`);
}

test('long runs in outside input are handled in linear time', () => {
  const slashes = `a${'/'.repeat(LONG)}a`;
  const dots = `a${'.'.repeat(LONG)}a`;
  quick('splitPath', () => splitPath(slashes));
  quick('askAttachmentName', () => askAttachmentName(dots, 'image/png'));
  quick('startFileName', () => startFileName(dots));
  quick('parseMarketplaceSource', () => parseMarketplaceSource(`owner/repo/${slashes}`));
  quick('parseGithubTypeSource', () => parseGithubTypeSource(`owner/repo/${slashes}`));
});

test('the trims keep what they kept', () => {
  assert.equal(trimSlashes('//a//b//'), 'a//b');
  assert.equal(trimSlashes('///'), '');
  assert.equal(trimEndWhile('name. . ', /[.\s]/), 'name');
});
