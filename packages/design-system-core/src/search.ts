/**
 * Search of a design system for an agent: tokens, text styles, components (by name, group, summary, and the props
 * their type declares), brand-book sections and assets, read from the system's files. It follows the order of the
 * page's own search: a name that is the query first, then names that contain it as written, then names that hold
 * every word in another order, then what only mentions it, each keeping the catalogue's order. Every hit says which generated card to read before using the thing.
 */

import { parseTokensFile } from './edit.ts';
import { componentProps, type PropInfo } from './props.ts';
import { hasMarker, listAssets, listComponents, listSections, normalizeSystemIndex, type ComponentCode } from './system.ts';
import { normalizeTokens } from './tokens.ts';

/** What a search can find. */
export const SEARCH_KINDS = ['token', 'style', 'component', 'section', 'asset'] as const;
export type SearchKind = (typeof SEARCH_KINDS)[number];

/** The hits listed when no limit is given, and the most a call may ask for. */
export const SEARCH_DEFAULT_LIMIT = 20;
export const SEARCH_MAX_LIMIT = 80;
/** The longest query read. */
export const SEARCH_MAX_QUERY = 100;

/** One thing found. */
export interface SearchHit {
  kind: SearchKind;
  name: string;
  /** A token's family (`color`, `spacing`), a style's or a component's group, an asset's group. */
  group?: string;
  /** A token's value as written (per theme id when themes differ), a section's or an asset's file. */
  value?: string | Record<string, string>;
  usage?: string;
  summary?: string;
  /** A component's link to the person's code. */
  code?: ComponentCode;
  /** The first prop or variant that held a word of the query, when the name and the summary did not. */
  through?: string;
  /** The custom property a token compiles to. */
  css?: string;
  /** The file to read before using it, under `project/`. */
  read: string;
}

/** A search's answer. */
export interface SystemSearch {
  query: string;
  /** How many matched in all; `results` may hold fewer. */
  total: number;
  results: SearchHit[];
}

/** Why a search could not run. */
export class SearchArgsError extends Error {}

/** The query's terms: lower case, split at white space. Every term must be found in a hit. */
function termsOf(query: unknown): string[] {
  if (typeof query !== 'string' || !query.trim()) throw new SearchArgsError('query must be the words to look for.');
  const text = query.trim();
  if (text.length > SEARCH_MAX_QUERY) throw new SearchArgsError(`query is ${text.length} characters; at most ${SEARCH_MAX_QUERY} are read.`);
  return text.toLowerCase().split(/\s+/);
}

function kindsOf(kinds: unknown): ReadonlySet<SearchKind> {
  if (kinds === undefined) return new Set(SEARCH_KINDS);
  const list = Array.isArray(kinds) ? kinds : [kinds];
  if (!list.length || !list.every((kind): kind is SearchKind => (SEARCH_KINDS as readonly unknown[]).includes(kind))) {
    throw new SearchArgsError(`kinds must name one or more of ${SEARCH_KINDS.join(', ')}.`);
  }
  return new Set(list);
}

function limitOf(limit: unknown): number {
  if (limit === undefined) return SEARCH_DEFAULT_LIMIT;
  if (typeof limit !== 'number' || !Number.isInteger(limit) || limit < 1 || limit > SEARCH_MAX_LIMIT) {
    throw new SearchArgsError(`limit must be a whole number from 1 to ${SEARCH_MAX_LIMIT}.`);
  }
  return limit;
}

/** One value for every theme when they agree, else the value per theme id. */
function themed(declared: Record<string, string>): string | Record<string, string> {
  const values = Object.values(declared);
  return values.length && values.every((value) => value === values[0]) ? values[0]! : { ...declared };
}

/**
 * Searches a design system's files (paths below `project/`). Throws {@link SearchArgsError} for a query, kinds or
 * limit it cannot use. A folder that is not a design system kept in files matches nothing.
 */
export function searchSystemFiles(files: ReadonlyMap<string, string>, args: { query?: unknown; kinds?: unknown; limit?: unknown }): SystemSearch {
  const terms = termsOf(args.query);
  const kinds = kindsOf(args.kinds);
  const limit = limitOf(args.limit);
  const query = terms.join(' ');
  const found: { hit: SearchHit; rank: number }[] = [];
  /** Adds a hit when every term is in its name or in what else describes it. */
  const offer = (hit: SearchHit, mentions: (string | undefined)[], through?: (term: string) => string | null): void => {
    const name = hit.name.toLowerCase();
    // The name with its runs of white space made one space, as the query is: the page's search ranks the phrase.
    const spaced = name.trim().split(/\s+/).join(' ');
    const texts = mentions.filter((text): text is string => typeof text === 'string').map((text) => text.toLowerCase());
    let via: string | null = null;
    for (const term of terms) {
      if (name.includes(term) || texts.some((text) => text.includes(term))) continue;
      const held = through ? through(term) : null;
      if (held === null) return;
      via ??= held;
    }
    found.push({ hit: via ? { ...hit, through: via } : hit, rank: spaced === query ? 0 : spaced.includes(query) ? 1 : terms.every((term) => name.includes(term)) ? 2 : 3 });
  };

  let index;
  try {
    const raw: unknown = JSON.parse(files.get('design-system.json') ?? 'null');
    if (!hasMarker(raw)) return { query, total: 0, results: [] };
    index = normalizeSystemIndex(raw);
  } catch {
    return { query, total: 0, results: [] };
  }

  if (kinds.has('token') || kinds.has('style')) {
    const { tokens } = normalizeTokens(parseTokensFile(files.get('tokens.json')).raw);
    if (kinds.has('token')) {
      for (const [family, list] of [['color', tokens.colors], ['shadow', tokens.shadows]] as const) {
        for (const token of list) {
          const value = themed(token.declared);
          offer({ kind: 'token', name: token.name, group: family, value, ...(token.usage ? { usage: token.usage } : {}), css: `--${token.name}`, read: 'api/tokens.md' },
            [family, token.usage, ...Object.values(token.declared)]);
        }
      }
      const plain = [['spacing', tokens.spacing], ['radius', tokens.radius], ...tokens.extras.map((extra) => [extra.key, extra.tokens] as const)] as const;
      for (const [family, list] of plain) {
        for (const token of list) {
          offer({ kind: 'token', name: token.name, group: family, value: token.value, ...(token.usage ? { usage: token.usage } : {}), css: `--${token.name}`, read: 'api/tokens.md' },
            [family, token.usage, token.value]);
        }
      }
    }
    if (kinds.has('style')) {
      for (const group of tokens.groups) {
        for (const style of group.styles) {
          offer({ kind: 'style', name: style.name, group: group.name, ...(style.usage ? { usage: style.usage } : {}), read: 'api/tokens.md' }, [group.name, style.usage]);
        }
      }
    }
  }

  if (kinds.has('component')) {
    for (const component of listComponents(files)) {
      if (component.name === 'Cover') continue;
      let declared: PropInfo[] | undefined;
      const group = component.group ?? (component.page ? 'Pages' : 'Components');
      offer({
        kind: 'component',
        name: component.name,
        // The group the page lists it under: its own, or Pages or Components when it names none.
        group,
        ...(component.summary ? { summary: component.summary } : {}),
        ...(component.code ? { code: component.code } : {}),
        read: `api/components/${component.name}.md`,
      }, [group, component.summary, component.marker?.subtitle], (term) => {
        for (const prop of (declared ??= componentProps((path) => files.get(path), component.name)?.props ?? [])) {
          if (prop.name.toLowerCase().includes(term)) return prop.name;
          if (prop.type.toLowerCase().includes(term)) return `${prop.name}: ${prop.type}`.slice(0, 200);
        }
        return null;
      });
    }
  }

  if (kinds.has('section')) {
    const { readme, sections } = listSections(files);
    for (const section of [readme, ...sections]) {
      if (section) offer({ kind: 'section', name: section.title, value: section.path, read: section.path }, [section.path, files.get(section.path)]);
    }
  }

  if (kinds.has('asset')) {
    for (const group of listAssets(index, files.keys())) {
      for (const item of group.items) {
        offer({ kind: 'asset', name: item.name, group: group.name, ...(item.path ? { value: item.path } : {}), read: 'api/assets.md' }, [group.name]);
      }
    }
  }

  const ranked = found.map((entry, order) => ({ ...entry, order })).sort((a, b) => a.rank - b.rank || a.order - b.order);
  return { query, total: ranked.length, results: ranked.slice(0, limit).map((entry) => entry.hit) };
}
