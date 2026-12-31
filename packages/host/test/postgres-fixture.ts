/**
 * Runs the host's tests of the catalog, unchanged, on Postgres (`postgres-hooks.ts`), for `postgres-catalog.test.ts`
 * (PGlite) and the `postgres-server-*.test.ts` files (a real server).
 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
// `--import` takes a URL: a Windows path is not one.
const hooks = new URL('./postgres-hooks.ts', import.meta.url).href;
const testEnv = new URL('../../../scripts/test-env.mjs', import.meta.url).href;
const SQLITE_ONLY = ['migrations are idempotent and recorded', 'no secret is stored in clear', 'a folder read as JSON .*'];
export const ON_PGLITE = ['catalog', 'catalog-folders', 'app-folders-share', 'admin-audit', 'link-routes', 'link-sync', 'mcp-events', 'mcp-oauth', 'mcp-webhooks', 'plugins-kv'].map((name) => `${name}.test.ts`);

/** Every test file that opens a catalog, itself or through a fixture. */
const all = (): string[] => readdirSync(here).filter((name) => name.endsWith('.test.ts') && /from '(\.\.\/src\/node\/sqlite|\.\/(app|auth|link|mcp)-fixture)\.ts'/.test(readFileSync(join(here, name), 'utf8')));

/** Runs test files on Postgres in a process of their own; every one of their tests must have run and passed. */
export async function passes(files: string[], atLeast: number, env: Record<string, string> = {}): Promise<void> {
  // Each worker process holds at most 1 Postgres connection (schema-isolated in postgres-shim.ts).
  const concurrency = Math.max(4, Math.min(8, availableParallelism()));
  const args = ['--import', testEnv, '--import', hooks, '--test', `--test-concurrency=${concurrency}`, '--test-reporter=tap', ...SQLITE_ONLY.map((name) => `--test-skip-pattern=^${name}$`), ...files.map((name) => join(here, name))];
  // Without the runner's marker the child runs its tests, rather than reporting to this run.
  const { NODE_TEST_CONTEXT: _, OA_TEST_DATABASE_URL: __, ...inherited } = process.env;
  const child = spawn(process.execPath, args, { env: { ...inherited, ...env }, stdio: ['ignore', 'pipe', 'pipe'], timeout: 240_000 });
  let output = '';
  for (const stream of [child.stdout, child.stderr]) stream.setEncoding('utf8').on('data', (text: string) => (output += text));
  await new Promise((done) => child.on('close', done));
  const count = (name: string): number => Number(new RegExp(`^# ${name} (\\d+)`, 'm').exec(output)?.[1] ?? -1);
  const failures = output.split('\n').filter((line) => /^\s*(not ok|error:)/.test(line));
  assert.equal(count('fail'), 0, `${failures.join('\n')}\n${output.slice(-3000)}`);
  assert.ok(count('tests') >= atLeast, `only ${count('tests')} tests ran:\n${output.slice(-2000)}`);
  assert.equal(count('pass'), count('tests'));
}

/**
 * A real server runs every test with a catalog, in parts: one file each, so CI's runners share them.
 * Each file of `all()` is in exactly one part.
 */
export const PARTS = 3;

export function onServer(part: number): void {
  const server = process.env.OA_TEST_DATABASE_URL;
  test(`every test with a catalog passes on a real Postgres, part ${part} of ${PARTS}`, { skip: !server && 'OA_TEST_DATABASE_URL names no server' }, () => {
    // A part whose file is missing would leave its tests out without a word.
    assert.equal(readdirSync(here).filter((name) => /^postgres-server-\d+\.test\.ts$/.test(name)).length, PARTS);
    return passes(all().sort().filter((_, index) => index % PARTS === part - 1), 200, { OA_TEST_DATABASE_URL: server! });
  });
}
