/**
 * The host's tests of the catalog, unchanged, on Postgres (`postgres-hooks.ts`): the ones that reach the most SQL on
 * PGlite, Postgres in this process; and in the
 * `postgres-server-*.test.ts` files, every test that opens a catalog on a real server (`OA_TEST_DATABASE_URL`, one where
 * databases may be made and dropped; CI has one), through the host's own driver.
 *
 * Three tests are SQLite's own and skipped: they read its journal mode, its files and its table list.
 */
import { test } from 'node:test';
import { ON_PGLITE, passes } from './postgres-fixture.ts';

test('the catalog, its folders, tokens, events and audit log work on Postgres (PGlite)', () => passes(ON_PGLITE, 129));
