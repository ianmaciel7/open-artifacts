import { attributeValue, parseDcDocument, parseHtml, parseStyle, type Diagnostic, type HtmlElement, type HtmlNode } from '@openhandoff/dc';

// Compare opaque sRGB colors by their packed RGB value, including across spellings.
function rgb(value: string): number | undefined {
  const text = value.trim().toLowerCase();
  if (text === 'white') return 0xffffff;
  if (text === 'black') return 0;
  if (/^#[a-f0-9]{3,8}$/.test(text)) {
    let hex = text.slice(1);
    if (hex.length === 3 || hex.length === 4) hex = [...hex].map(c => c + c).join('');
    if (hex.length === 8 && hex.endsWith('ff')) hex = hex.slice(0, 6);
    if (hex.length === 6) return Number.parseInt(hex, 16);
  }
  if (!/^rgba?\(/.test(text) || !text.endsWith(')')) return;
  const body = text.slice(text.indexOf('(') + 1, -1).trim();
  const channels = body.includes(',') ? body.split(',').map(s => s.trim()) : body.split(/\s+/);
  if (body.includes(',') && channels.length === 4 && channels[3] === '1') channels.pop();
  if (channels.length !== 3 || channels.some(s => !/^\d{1,3}$/.test(s) || Number(s) > 255)) return;
  return channels.reduce((n, s) => n * 256 + Number(s), 0);
}

function luminance(color: number): number {
  const linear = (shift: number) => {
    const c = ((color >> shift) & 255) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linear(16) + 0.7152 * linear(8) + 0.0722 * linear(0);
}

// An incomplete palette cannot establish that a color is absent.
export function installedColors(files: ReadonlyMap<string, string>): Set<number> | undefined {
  const colors = new Set<number>();
  for (const [path, source] of files) {
    if (!/^ds\/[^/]+\/tokens\.json$/.test(path)) continue;
    try {
      const family = JSON.parse(source)?.color;
      if (!family) continue;
      const tokens = family.tokens ?? family.groups?.flatMap((group: { tokens: unknown[] }) => group.tokens);
      if (!Array.isArray(tokens)) return;
      for (const { value } of tokens) {
        const values = typeof value === 'string' ? [value] : Object.values(value);
        if (!values.length) return;
        for (const literal of values) {
          if (typeof literal !== 'string') return;
          // An alias ("{other}") repeats a colour another token holds.
          if (literal.startsWith('{')) continue;
          const color = rgb(literal);
          if (color === undefined) return;
          colors.add(color);
        }
      }
    } catch {
      return;
    }
  }
  return colors.size ? colors : undefined;
}

function pixels(value: string): number | undefined {
  if (value === '0') return 0;
  if (/^(?:\d+|\d*\.\d+)px$/.test(value)) return Number(value.slice(0, -2));
}

interface Paint {
  ink: number | undefined;
  paper: number | undefined;
  size: number | undefined;
}

const targets = new Set(['button', 'a', 'input']);
const colorProperties = new Set(['color', 'background', 'background-color', 'border-color', 'outline-color', 'fill', 'stroke']);
const skipTags = new Set(['helmet', 'style', 'link', 'script', 'template', 'title', 'textarea', 'svg', 'dc-import', 'select', 'canvas']);
const uncertain = /^(?:all|font|opacity|background-image|background-clip|filter|backdrop-filter|mix-blend-mode|mask|visibility|text-shadow|-webkit-text-fill-color|animation|transition)$/;

/** Tags a linked stylesheet (a design system's) may style by name. */
const SHEET_TAGS = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'a', 'button', 'input', 'label', 'li', 'ul', 'ol', 'table', 'td', 'th', 'small', 'strong', 'em', 'code', 'pre', 'blockquote', 'figcaption'];

/**
 * The tags whose paint or size a stylesheet may set, so nothing is taken from their ancestors. Undefined: a rule
 * could reach any element (`*`, an id, an attribute, `!important`), so the file cannot be judged.
 */
function styledTags(nodes: HtmlNode[]): Set<string> | undefined {
  const tags = new Set<string>();
  const pending = [...nodes];
  while (pending.length) {
    const node = pending.pop()!;
    if (node.type !== 'element') continue;
    if (node.tag === 'link' && attributeValue(node, 'rel')?.toLowerCase() === 'stylesheet') {
      // Google Fonts only declares faces.
      if (!attributeValue(node, 'href')?.startsWith('https://fonts.googleapis.com/')) for (const tag of SHEET_TAGS) tags.add(tag);
    }
    if (node.tag !== 'style') {
      pending.push(...node.children);
      continue;
    }
    const css = node.children.map((child) => (child.type === 'text' ? child.value : '')).join('').toLowerCase();
    if (css.includes('!important') || css.includes('@import')) return;
    const blocks = css.split('{');
    for (let i = 0; i + 1 < blocks.length; i++) {
      const before = blocks[i]!;
      const selector = before.slice(Math.max(before.lastIndexOf('}'), before.lastIndexOf(';')) + 1).trim();
      const body = blocks[i + 1]!.split('}', 1)[0]!;
      if (selector.startsWith('@') || !/color|background|font|width|height|opacity/.test(body)) continue;
      if (/[*#[]/.test(selector)) return;
      for (const part of selector.split(/[\s,>+~()]+/)) {
        const tag = /^[a-z][a-z0-9]*/.exec(part)?.[0];
        if (tag) tags.add(tag);
      }
    }
  }
  return tags;
}

/** Review only literal inline styles. Unknown paint on a container excludes its subtree. */
export function reviewDesign(source: string, palette: ReadonlySet<number> | undefined): Diagnostic[] {
  const template = parseDcDocument(source).template;
  if (!template) return [];
  const nodes = parseHtml(template.text);
  const sheeted = styledTags(nodes);
  if (!sheeted) return [];
  const findings: Diagnostic[] = [];
  let omitted = 0;
  function warn(node: HtmlElement, message: string) {
    if (findings.length >= 5) {
      omitted++;
      return;
    }
    const line = source.slice(0, template!.start + node.start).split('\n').length;
    findings.push({ level: 'warning', line, message: `<${node.tag}> ${message}` });
  }

  const pending: { node: HtmlElement; parent: Paint }[] = [];
  const root = { ink: undefined, paper: undefined, size: 16 };
  for (const node of nodes.slice().reverse()) {
    if (node.type === 'element') pending.push({ node, parent: root });
  }
  while (pending.length) {
    const { node, parent } = pending.pop()!;
    const tag = node.tag;
    if (skipTags.has(tag) || node.attrs.some(a => /^(class|classname|hidden|disabled)$/i.test(a.name) || a.value?.includes('{{'))) continue;
    if (tag === 'input' && attributeValue(node, 'type')?.toLowerCase() === 'hidden') continue;
    const style = attributeValue(node, 'style') ?? '';
    if (/\/\*|\\|var\(|url\(|gradient\(/i.test(style)) continue;
    const declarations = parseStyle(style);
    const css = new Map(declarations.map(d => [d.property, d.value.toLowerCase()]));
    if (css.size !== declarations.length || css.get('display') === 'none' ||
        declarations.some(d => uncertain.test(d.property)) ||
        (css.has('background') && css.has('background-color'))) continue;
    const text = node.children.filter(child => child.type === 'text');
    if (text.some(child => child.value.includes('{{'))) continue;

    const paint = { ...parent };
    if (sheeted.has(tag)) {
      paint.ink = undefined;
      paint.paper = undefined;
      paint.size = undefined;
    }
    // Native controls and links can supply their own foreground and background.
    if (targets.has(tag)) paint.ink = undefined;
    if (tag === 'button' || tag === 'input') paint.paper = undefined;
    if (/^h[1-6]$/.test(tag) || tag === 'big') paint.size = undefined;
    if (css.has('font-size')) paint.size = pixels(css.get('font-size')!);
    if (paint.size === 0) continue;
    const background = css.get('background') ?? css.get('background-color');
    if (background !== undefined && background !== 'transparent') {
      paint.paper = rgb(background);
      if (paint.paper === undefined) continue;
    }
    if (css.has('color')) {
      paint.ink = rgb(css.get('color')!);
      if (paint.ink === undefined) continue;
    }

    if (paint.ink !== undefined && paint.paper !== undefined && text.some(child => child.value.trim())) {
      const a = luminance(paint.ink);
      const b = luminance(paint.paper);
      const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      // With unknown size only flag a failure at both thresholds.
      const minimum = paint.size === undefined || paint.size >= 24 ? 3 : 4.5;
      if (ratio < minimum) warn(node, `text contrast ${ratio.toFixed(2)}:1 is below ${minimum}:1.`);
    }
    if (targets.has(tag)) {
      const small = ['width', 'height'].filter(key => {
        const size = pixels(css.get(key) ?? '');
        return size !== undefined && size < 44 && !css.has('min-' + key);
      });
      if (small.length) warn(node, `target has inline ${small.map(k => k + ' ' + css.get(k)).join(' and ')} below 44px.`);
    }
    if (palette) {
      for (const [key, value] of css) {
        if (!colorProperties.has(key)) continue;
        const color = rgb(value);
        if (color !== undefined && !palette.has(color)) warn(node, `${key} ${value} matches no installed design system color token.`);
      }
    }
    for (const child of node.children.slice().reverse()) {
      if (child.type === 'element') pending.push({ node: child, parent: paint });
    }
  }
  if (omitted) findings.push({ level: 'warning', message: `${omitted} more design review warnings omitted.` });
  return findings;
}
