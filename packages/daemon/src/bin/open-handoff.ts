#!/usr/bin/env node
/**
 * `open-handoff`: the Open Handoff command line.
 *
 * Thin executable entry point — command dispatch and the reusable in-process runner live in `./cli-main.ts`.
 */

import { endProcess } from '@openhandoff/server-sdk/child';
import { CommandEnded, runCliMain } from './cli-main.ts';

runCliMain().catch((error: unknown) => {
  if (!(error instanceof CommandEnded)) process.stderr.write(`open-handoff: ${(error as Error)?.message ?? String(error)}\n`);
  endProcess(error instanceof CommandEnded ? error.code : 1);
});
