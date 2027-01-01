/**
 * `text` without the characters at its end that match `one`, a regex for a single character. Use it instead of an
 * `x+$` regex on text from outside: that one retries from every `x` of a long run and takes quadratic time.
 */
export function trimEndWhile(text: string, one: RegExp): string {
  let end = text.length;
  while (end > 0 && one.test(text[end - 1]!)) end--;
  return text.slice(0, end);
}

/** `path` without leading and trailing slashes. */
export const trimSlashes = (path: string): string => trimEndWhile(path.replace(/^\/+/, ''), /\//);
