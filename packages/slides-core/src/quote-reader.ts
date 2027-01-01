// After a failed string, a quote inside the scanned range can only
// reach the same failure. Cache that boundary separately per delimiter.
export function quoteReader(text: string, multilineEscape = false) {
  const failed = new Map<string, number>();
  return (start: number): number => {
    const quote = text[start]!;
    if (start < (failed.get(quote) ?? 0)) return -1;
    let i = start + 1;
    for (; i < text.length; i++) {
      if (text[i] === quote) return i + 1;
      if (text[i] === '\\') {
        i++;
        if (!multilineEscape && /[\r\n\u2028\u2029]/.test(text[i] ?? '')) break;
      }
    }
    failed.set(quote, i);
    return -1;
  };
}
