/** A design system's `import-design-md` and `export-design-md`: the same work for the action and the command line. */

import { readFile, writeFile } from 'node:fs/promises';
import { basename, isAbsolute } from 'node:path';
import { DESIGN_MD_KEPT, DesignMdError, hasMarker, readDesignMd, stripUsageBlock, writeDesignMd } from '@openhandoff/design-system-core';
import { HttpError } from './http.ts';
import type { ArtifactStore } from './store.ts';

/** Largest DESIGN.md read, bytes. */
const MAX_DESIGN_MD_BYTES = 1024 * 1024;

const bad = (message: string): HttpError => new HttpError(400, 'invalid_argument', message);

async function systemFiles(store: ArtifactStore): Promise<Map<string, string>> {
  const files = await store.readProject();
  let index: unknown = null;
  try {
    index = JSON.parse(files.get('design-system.json') ?? 'null');
  } catch {
    // Reported below.
  }
  if (!hasMarker(index)) throw bad('No design system here: open the folder as a design system first.');
  return files;
}

/** Whether a system already holds tokens or a brand book that an import would replace. */
function holdsWork(files: ReadonlyMap<string, string>): boolean {
  if (stripUsageBlock(files.get('README.md') ?? '').trim()) return true;
  const tokens = files.get('tokens.json');
  return !!tokens && /"name"\s*:[^}]*"value"|"fontSize"/.test(tokens);
}

export async function importDesignMd(store: ArtifactStore, args: { file?: unknown; text?: unknown; replace?: unknown }): Promise<{ wrote: string[]; notes: string[]; next: string }> {
  const { file } = args;
  let { text } = args;
  if (typeof text !== 'string') {
    if (typeof file !== 'string' || !isAbsolute(file)) throw bad('import-design-md: pass args.text, or args.file (an absolute path).');
    text = await readFile(file, 'utf8').catch(() => {
      throw new HttpError(404, 'not_found', `import-design-md: cannot read ${file}.`);
    });
  }
  if (Buffer.byteLength(text as string) > MAX_DESIGN_MD_BYTES) throw bad('import-design-md: the file is larger than 1 MB.');
  const files = await systemFiles(store);
  if (args.replace !== true && holdsWork(files)) throw bad('import-design-md: this system already has tokens or a README. Ask the person, then pass args.replace: true.');
  let read;
  try {
    read = readDesignMd(text as string);
  } catch (error) {
    if (error instanceof DesignMdError) throw bad(`import-design-md: ${error.message}`);
    throw error;
  }
  const batch = {
    'project/tokens.json': { content: `${JSON.stringify(read.tokens, null, 2)}\n` },
    'project/README.md': { content: read.readme },
    [`project/${DESIGN_MD_KEPT}`]: { content: `${JSON.stringify(read.kept, null, 2)}\n` },
  };
  await store.publish(batch);
  return { wrote: Object.keys(batch), notes: read.notes, next: 'Run check; with no page open, run generate. Then add a cover and, if wanted, components.' };
}

export async function exportDesignMd(store: ArtifactStore, args: { file?: unknown }): Promise<{ text?: string; file?: string; notes: string[] }> {
  const { file } = args;
  if (file !== undefined && (typeof file !== 'string' || !isAbsolute(file))) throw bad('export-design-md: args.file is an absolute path.');
  const files = await systemFiles(store);
  let out;
  try {
    out = writeDesignMd(files, basename(store.root));
  } catch (error) {
    if (error instanceof DesignMdError) throw bad(`export-design-md: ${error.message}`);
    throw error;
  }
  if (typeof file !== 'string') return out;
  await writeFile(file, out.text);
  return { file, notes: out.notes };
}
