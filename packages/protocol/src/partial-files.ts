/**
 * Changing and reading part of a file over `Artifact`: `publish` takes `{edits: [{old, new}]}` in place of a whole
 * file, and `read` takes `lines`.
 */

export interface FileEdit {
  old: string;
  new: string;
}

export const FILE_EDITS_FIX = 'files: {"<rel/path>": {"edits": [{"old": "<passage, occurring once>", "new": "<replacement>"}]}}, with if_match: {"<rel/path>": <sha256 you read> or "*"}.';

/** True when a `files` value asks for edits instead of giving the file. */
export function isFileEdits(value: unknown): value is { edits: unknown } {
  return !!value && typeof value === 'object' && !Array.isArray(value) && 'edits' in value;
}

/** The edits of a `files` value, or what is wrong with them. */
export function fileEditsOf(value: { edits: unknown }): { edits: FileEdit[] } | { problem: string } {
  const extra = Object.keys(value).filter((key) => key !== 'edits');
  if (extra.length) return { problem: `give edits alone, not with ${extra.join(', ')}.` };
  const list = value.edits;
  if (!Array.isArray(list) || !list.length) return { problem: 'edits is a list of {old, new}.' };
  for (const [index, edit] of list.entries()) {
    const e = edit as { old?: unknown; new?: unknown } | null;
    if (!e || typeof e.old !== 'string' || !e.old || typeof e.new !== 'string') return { problem: `edits[${index}]: give {old, new}; old is not empty.` };
  }
  return { edits: list as FileEdit[] };
}

/** The bytes of a UTF-8 file after the edits, in order; each `old` must occur exactly once when its turn comes. */
export function applyFileEdits(bytes: Uint8Array, edits: readonly FileEdit[]): { bytes: Uint8Array } | { problem: string } {
  let text: string;
  try {
    if (bytes.includes(0)) throw new Error('binary');
    text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    return { problem: 'it is not a UTF-8 text file; write it whole.' };
  }
  for (const [index, edit] of edits.entries()) {
    const at = text.indexOf(edit.old);
    if (at < 0) return { problem: `edits[${index}]: old is not in the file.` };
    if (text.indexOf(edit.old, at + 1) >= 0) return { problem: `edits[${index}]: old occurs more than once; give more of the text around it.` };
    text = text.slice(0, at) + edit.new + text.slice(at + edit.old.length);
  }
  return { bytes: new TextEncoder().encode(text) };
}

/** What `lines` ("12-40", or "12" for one line, counted from 1) asks for, undefined for the whole file, or what is wrong. */
export function lineRangeOf(lines: unknown): { from: number; count: number } | undefined | { problem: string } {
  if (lines === undefined) return undefined;
  const found = typeof lines === 'string' ? /^([1-9]\d*)(?:-([1-9]\d*))?$/.exec(lines) : null;
  const from = Number(found?.[1]);
  const to = Number(found?.[2] ?? found?.[1]);
  if (!found || to < from) return { problem: 'lines is "from-to" or one line number, counted from 1, such as "12-40".' };
  return { from, count: to - from + 1 };
}

/**
 * Those lines of `text`, each with its own line ending, and where they sit in it. At most `max` characters: lines that
 * do not fit are left for `next_line`, and a single line longer than that is cut.
 */
export function sliceLines(text: string, range: { from: number; count: number }, max: number): { content: string; from_line: number; lines: number; total_lines: number; next_line?: number } {
  const all = text.match(/[^\n]*\n|[^\n]+$/g) ?? [];
  let content = '';
  let lines = 0;
  for (const line of all.slice(range.from - 1, range.from - 1 + range.count)) {
    if (content.length + line.length > max) {
      if (!lines) {
        content = `${line.slice(0, max)}\n...(line cut at ${max} characters)`;
        lines = 1;
      }
      break;
    }
    content += line;
    lines += 1;
  }
  const next = range.from + lines;
  return { content, from_line: range.from, lines, total_lines: all.length, ...(next <= all.length ? { next_line: next } : {}) };
}
