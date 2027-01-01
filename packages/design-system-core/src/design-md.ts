/**
 * `DESIGN.md` (https://github.com/google-labs-code/design.md) to a design system's files, and back.
 *
 * The prose becomes `README.md`; `colors`, `typography`, `rounded` and `spacing` become `tokens.json`. What the
 * tokens grammar cannot hold (components, motion, extra type properties, values it refuses) is kept in
 * `design-md.json` and written back by the export, so a file survives the round trip.
 */
import { dump, load } from 'js-yaml';
import { stripUsageBlock } from './generate.ts';
import { aliasTarget, cleanName, familyStack, fontWeight, length, lineHeight, literalColor, type TokenEntry, type TokensFile, type TypeStyle } from './tokens.ts';

/** The file that keeps what `tokens.json` cannot hold. */
export const DESIGN_MD_KEPT = 'design-md.json';

type Obj = Record<string, unknown>;

const isObj = (value: unknown): value is Obj => !!value && typeof value === 'object' && !Array.isArray(value);
const THEMES = ['light', 'dark'];
const TOKEN_KEYS = ['colors', 'typography', 'rounded', 'spacing'] as const;
const TYPE_PROPS = ['fontSize', 'fontWeight', 'lineHeight', 'letterSpacing'] as const;
const FRONT_MATTER = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/;

/** Why a file cannot be read as a DESIGN.md. */
export class DesignMdError extends Error {}

export interface DesignMdImport {
  /** The front matter's `name`. */
  name: string | null;
  tokens: TokensFile;
  readme: string;
  kept: Obj;
  /** What could not become a token, one sentence each. */
  notes: string[];
}

/** Leaves of a (possibly grouped) token map: `{a: {b: 1}}` is `[['a','b'], 1]`. */
function leaves(node: unknown, isLeaf: (value: unknown) => boolean, path: string[] = []): [string[], unknown][] {
  if (!isObj(node)) return [];
  return Object.entries(node).flatMap(([key, value]): [string[], unknown][] =>
    isLeaf(value) ? [[[...path, key], value]] : path.length < 4 ? leaves(value, isLeaf, [...path, key]) : [],
  );
}

const REFERENCE = /^\{([A-Za-z]+)\.([^{}]+)\}$/;

export function readDesignMd(text: string): DesignMdImport {
  const match = FRONT_MATTER.exec(text);
  if (!match) throw new DesignMdError('No YAML front matter: a DESIGN.md starts with "---", its tokens, then "---".');
  let front: unknown;
  try {
    front = load(match[1]!);
  } catch (error) {
    throw new DesignMdError(`The front matter is not valid YAML: ${error instanceof Error ? error.message.split('\n')[0] : String(error)}`);
  }
  if (!isObj(front)) throw new DesignMdError('The front matter holds no tokens.');

  const notes: string[] = [];
  const kept: Obj = {};
  for (const [key, value] of Object.entries(front)) {
    if (key !== 'name' && !(TOKEN_KEYS as readonly string[]).includes(key)) kept[key] = value;
  }
  const keep = (section: string, path: string[], value: unknown, why: string): void => {
    const bag = (kept[section] ??= {}) as Obj;
    let node = bag;
    for (const key of path.slice(0, -1)) node = (node[key] ??= {}) as Obj;
    node[path.at(-1)!] = value;
    notes.push(`${section}.${path.join('.')}: ${why}; kept in ${DESIGN_MD_KEPT}.`);
  };
  const name = typeof front.name === 'string' ? front.name : null;
  const tokens: TokensFile = { ...(name ? { name } : {}), version: 1 };

  // Colors. Top groups that are exactly themes (`light`, `dark`) become the system's themes.
  const colors = isObj(front.colors) ? front.colors : {};
  const top = Object.keys(colors);
  const themed = top.length > 0 && top.every((key) => THEMES.includes(key) && isObj(colors[key]));
  const themes = themed ? THEMES.filter((id) => top.includes(id)) : ['light'];
  const byName = new Map<string, Record<string, string>>();
  for (const [path, value] of leaves(colors, (leaf) => !isObj(leaf))) {
    const theme = themed ? path[0]! : 'light';
    const token = cleanName((themed ? path.slice(1) : path).join('-'));
    const reference = typeof value === 'string' ? REFERENCE.exec(value.trim()) : null;
    const target = reference?.[1] === 'colors' ? cleanName(reference[2]!.split('.').slice(themed ? 1 : 0).join('-')) : null;
    const color = target ? `{${target}}` : literalColor(value);
    if (!token || !color) keep('colors', path, value, token ? 'not a colour the tokens can hold' : 'not a usable token name');
    else byName.set(token, { ...byName.get(token), [theme]: color });
  }
  if (byName.size) {
    tokens.color = {
      themes: themes.map((id) => ({ id, name: id[0]!.toUpperCase() + id.slice(1) })),
      tokens: [...byName].map(([token, value]) => ({ name: token, value: themed ? value : value.light! })),
    };
  }

  // Typography: one group of styles; each distinct font family gets a key.
  const families = new Map<string, string>();
  const styles: TypeStyle[] = [];
  for (const [path, value] of leaves(front.typography, (leaf) => isObj(leaf) && ('fontSize' in leaf || 'fontFamily' in leaf))) {
    const spec = value as Obj;
    const styleName = cleanName(path.join('-'));
    if (!styleName || length(spec.fontSize) === null) {
      keep('typography', path, spec, styleName ? 'no usable fontSize' : 'not a usable style name');
      continue;
    }
    const style: TypeStyle = { name: styleName, fontSize: spec.fontSize as string | number };
    const rest: Obj = {};
    for (const [prop, raw] of Object.entries(spec)) {
      if (prop === 'fontSize') continue;
      if (prop === 'fontFamily' && typeof raw === 'string') {
        const stack = /[,"']/.test(raw) || !/\s/.test(raw.trim()) ? raw.trim() : `"${raw.trim()}"`;
        if (familyStack(stack)) {
          let key = [...families].find(([, known]) => known === stack)?.[0];
          if (!key) {
            key = cleanName(raw.split(',')[0]!.replace(/["']/g, '').trim().toLowerCase().replace(/\s+/g, '-')) ?? `font-${families.size + 1}`;
            families.set(key, stack);
          }
          style.family = key;
          continue;
        }
      }
      const valid =
        prop === 'fontWeight' ? fontWeight(raw) : prop === 'lineHeight' ? lineHeight(raw) : prop === 'letterSpacing' ? length(raw) : null;
      if (valid !== null) Object.assign(style, { [prop]: raw });
      else rest[prop] = raw;
    }
    if (Object.keys(rest).length) keep('typography', path, rest, `${Object.keys(rest).join(', ')} is not a text style property here`);
    styles.push(style);
  }
  if (styles.length) tokens.type = { fonts: [], families: Object.fromEntries(families), groups: [{ name: 'Text', styles }] };

  // Rounded and spacing share level names (`sm`, `md`), and token names are unique across families: prefix them.
  for (const [section, family, prefix] of [['rounded', 'radius', 'radius-'], ['spacing', 'spacing', 'space-']] as const) {
    const list: TokenEntry[] = [];
    for (const [path, value] of leaves(front[section], (leaf) => !isObj(leaf))) {
      const token = cleanName(prefix + path.join('-'));
      const valid = length(value);
      if (!token || valid === null) keep(section, path, value, token ? 'not a length' : 'not a usable token name');
      else list.push({ name: token, value: valid });
    }
    if (list.length) tokens[family] = { tokens: list };
  }

  const readme = text.slice(match[0].length).replace(/^(?:[ \t]*\r?\n)+/, '');
  return { name, tokens, readme, kept, notes };
}

/** `over` laid on `under`, object by object. */
function merge(under: Obj, over: Obj): Obj {
  const out: Obj = { ...under };
  for (const [key, value] of Object.entries(over)) out[key] = isObj(out[key]) && isObj(value) ? merge(out[key] as Obj, value) : value;
  return out;
}

export interface DesignMdExport {
  text: string;
  /** What a DESIGN.md cannot carry, one sentence each. */
  notes: string[];
}

/** A design system's files (`tokens.json`, `README.md`, `design-md.json`) as one DESIGN.md. */
export function writeDesignMd(files: ReadonlyMap<string, string>, title: string): DesignMdExport {
  const json = (path: string): Obj => {
    const text = files.get(path);
    if (!text) return {};
    try {
      const value: unknown = JSON.parse(text);
      return isObj(value) ? value : {};
    } catch {
      throw new DesignMdError(`project/${path} is not valid JSON.`);
    }
  };
  const tokens = json('tokens.json') as TokensFile;
  const kept = json(DESIGN_MD_KEPT);
  const notes: string[] = [];
  const made: Obj = {};

  const themes = tokens.color?.themes?.map((theme) => theme.id) ?? [];
  const colorTokens = tokens.color?.tokens ?? [];
  if (colorTokens.length) {
    const themed = themes.length > 1;
    const value = (raw: string, theme: string): string => {
      const target = aliasTarget(raw);
      return target ? `{colors.${themed ? `${theme}.` : ''}${target}}` : raw;
    };
    const of = (theme: string): Obj =>
      Object.fromEntries(
        colorTokens.flatMap((token) => {
          const raw = typeof token.value === 'string' ? (theme === themes[0] || !themed ? token.value : undefined) : token.value?.[theme];
          return raw === undefined ? [] : [[token.name, value(raw, theme)]];
        }),
      );
    made.colors = themed ? Object.fromEntries(themes.map((theme) => [theme, of(theme)])) : of(themes[0] ?? 'light');
  }

  const groups = tokens.type?.groups ?? [];
  const typography: Obj = {};
  for (const group of groups) {
    for (const style of group.styles ?? []) {
      const stack = tokens.type?.families?.[style.family ?? group.family ?? ''];
      const key = style.name in typography ? `${group.name}-${style.name}`.replace(/\s+/g, '-') : style.name;
      typography[key] = {
        ...(stack ? { fontFamily: /^"[^",]*"$/.test(stack) ? stack.slice(1, -1) : stack } : {}),
        ...Object.fromEntries(TYPE_PROPS.flatMap((prop) => (style[prop] === undefined ? [] : [[prop, style[prop]]]))),
      };
    }
  }
  if (Object.keys(typography).length) made.typography = typography;

  for (const [section, family, prefix] of [['rounded', 'radius', 'radius-'], ['spacing', 'spacing', 'space-']] as const) {
    const list = tokens[family]?.tokens ?? [];
    if (list.length) made[section] = Object.fromEntries(list.map((token) => [token.name.startsWith(prefix) ? token.name.slice(prefix.length) : token.name, token.value]));
  }

  const others = Object.keys(tokens).filter((key) => !['name', 'version', '$schema', 'description', 'color', 'type', 'spacing', 'radius'].includes(key));
  if (others.length) notes.push(`Not part of a DESIGN.md, left out: ${others.join(', ')}.`);
  if (tokens.type?.fonts?.length) notes.push('Font files are not part of a DESIGN.md: only the family names are written.');
  if (colorTokens.some((token) => token.usage)) notes.push('Usage notes on tokens are left out; say what matters in the README.');
  if ([...files.keys()].some((path) => /^(components|assets)\//.test(path))) notes.push('Component previews and assets stay in the system.');

  const front = merge({ name: tokens.name ?? title, ...kept }, made);
  const readme = stripUsageBlock(files.get('README.md') ?? '').trim();
  return { text: `---\n${dump(front, { lineWidth: -1 })}---\n${readme ? `\n${readme}\n` : ''}`, notes };
}
