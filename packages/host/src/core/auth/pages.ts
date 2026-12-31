/**
 * The shell of the host's own small pages (sign-in, and later the share-link
 * join page and device approval): one centred card in the look of the type
 * server's join page, English or Chinese by `Accept-Language`, `no-store`,
 * and a strict Content-Security-Policy. Inline scripts are allowed by their
 * SHA-256 hash only; nothing else runs.
 *
 * Every piece of text that reaches a page goes through {@link escapeHtml}.
 */

import { isSvgIconUrl } from '@openhandoff/protocol';
import { base64urlEncode } from '../crypto.ts';

/** `text` safe inside HTML text and quoted attribute values. */
export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

/** A page's language: Chinese when the browser asks for it first, else English. */
export type PageLanguage = 'en' | 'zh';

export function pageLanguage(request: Request): PageLanguage {
  return /^zh\b/i.test(request.headers.get('accept-language') ?? '') ? 'zh' : 'en';
}

/** The card style (the type server's join page, plus secondary buttons and a notice line). */
export const PAGE_CSS = `
:root { color-scheme: light dark; --bg: #f7f6f3; --card: #fff; --fg: #1f1e1d; --muted: #6b6a66; --line: #e3e1dc; --accent: #ac5232; --warn: #b3261e; }
@media (prefers-color-scheme: dark) { :root { --bg: #161615; --card: #222120; --fg: #f2f1ee; --muted: #a8a6a0; --line: #3a3936; --warn: #f2b8b5; } }
* { box-sizing: border-box; }
body { margin: 0; min-height: 100vh; min-height: 100dvh; display: grid; place-items: center; background: var(--bg); color: var(--fg); font: 15px/1.5 system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif; padding: 16px; }
main { width: min(420px, 100%); background: var(--card); border: 1px solid var(--line); border-radius: 14px; padding: 28px; }
h1 { font-size: 20px; margin: 0 0 8px; word-break: break-word; }
p { margin: 0 0 16px; color: var(--muted); }
label { display: block; font-size: 13px; margin: 0 0 6px; color: var(--muted); }
input { width: 100%; min-height: 44px; font: inherit; padding: 9px 11px; border: 1px solid var(--line); border-radius: 8px; background: transparent; color: inherit; margin: 0 0 14px; }
button, .button { display: flex; align-items: center; justify-content: center; gap: 10px; width: 100%; min-height: 44px; font: inherit; font-weight: 600; text-align: center; text-decoration: none; padding: 10px 14px; border: 1px solid transparent; border-radius: 8px; background: var(--accent); color: #fff; cursor: pointer; margin: 0 0 10px; transition: filter .12s; }
button:hover, .button:hover { filter: brightness(.96); }
.button.secondary { background: transparent; color: var(--fg); border-color: var(--line); }
/* Google's own fill and mark, with the same outline as the fields. */
.button.google { background: #fff; color: #1f1f1f; border-color: var(--line); font-weight: 500; }
@media (prefers-color-scheme: dark) { button:hover, .button:hover { filter: brightness(1.15); } .button.google { background: #131314; color: #e3e3e3; } }
.button.google svg { flex: none; }
:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
details { margin: 0; }
summary { min-height: 44px; display: flex; align-items: center; justify-content: center; gap: 6px; cursor: pointer; font-size: 13px; color: var(--muted); list-style: none; border-radius: 8px; }
summary::-webkit-details-marker { display: none; }
summary::after { content: "▾"; }
details[open] summary { margin-bottom: 8px; }
details[open] summary::after { content: "▴"; }
.error { color: var(--warn); }
.or { display: flex; align-items: center; gap: 12px; font-size: 13px; margin: 6px 0 16px; }
.or::before, .or::after { content: ""; flex: 1; border-top: 1px solid var(--line); }
.aside { font-size: 13px; text-align: center; margin: 2px 0 14px; }
.aside a { color: var(--muted); }
.note { font-size: 12px; margin: 14px 0 0; }
a { color: var(--accent); overflow-wrap: anywhere; }
/* A settings page: a title, then each section as a heading, one line about it and its rows in one group. */
body.settings { place-items: start center; padding: 24px 16px 48px; }
.settings main { width: min(600px, 100%); background: none; border: 0; padding: 0; }
.settings h1 { font-size: 24px; margin: 0 0 4px; }
.settings h2 { font-size: 15px; margin: 32px 0 2px; }
.settings h2 + p { font-size: 13px; margin: 0 0 10px; }
.back { display: inline-flex; align-items: center; min-height: 44px; margin: 0 0 4px; font-size: 13px; color: var(--muted); }
.rows { list-style: none; margin: 0; padding: 0 16px; background: var(--card); border: 1px solid var(--line); border-radius: 14px; }
.rows li { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0 12px; padding: 12px 0; min-height: 64px; }
.rows li + li { border-top: 1px solid var(--line); }
.rows li > div { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.rows li > div span { display: block; font-size: 13px; color: var(--muted); }
.rows em { font-style: normal; font-weight: 400; font-size: 12px; color: var(--muted); border: 1px solid var(--line); border-radius: 999px; padding: 1px 8px; margin-left: 6px; white-space: nowrap; }
.button.small { width: auto; margin: 0; font-size: 13px; font-weight: 500; white-space: nowrap; }
summary.button.small::after { content: none; }
.button.danger { color: var(--warn); }
.rows details[open] { flex-basis: 100%; }
.rows details[open] summary { width: fit-content; margin: 8px 0 8px auto; }
.rows details p { font-size: 13px; margin: 0 0 8px; text-align: right; }
.rows details .button.small { margin: 0 0 0 auto; color: var(--warn); }
.brand { display: block; height: 32px; width: auto; max-width: 100%; margin: 0 0 16px; }
@media (prefers-reduced-motion: reduce) { * { transition: none; } }
`;

const scriptHashes = new Map<string, Promise<string>>();

/** The CSP source of an inline script, `'sha256-<base64>'`. */
export function scriptHash(script: string): Promise<string> {
  let hash = scriptHashes.get(script);
  if (!hash) {
    hash = crypto.subtle.digest('SHA-256', new TextEncoder().encode(script)).then((digest) => {
      const b64 = base64urlEncode(new Uint8Array(digest)).replace(/-/g, '+').replace(/_/g, '/');
      return `'sha256-${b64}${'='.repeat((4 - (b64.length % 4)) % 4)}'`;
    });
    scriptHashes.set(script, hash);
  }
  return hash;
}

/** The site's name and icon as a page shows them in its tab (`site-identity.ts`'s `pageSite`). */
export interface PageSite {
  /** Follows the page's title: "Sign in · Acme". Absent: the title alone. */
  name?: string;
  /** An `https` address, the page's `<link rel="icon">`. Absent: none. */
  icon?: string;
}

export interface PageOptions {
  /** Plain text (escaped here); followed by the site's name when it has one. */
  title: string;
  /** The site's name and icon in the tab. */
  site?: PageSite;
  /** HTML inside `<main>`; the caller escapes what it puts in. */
  body: string;
  status?: number;
  lang?: PageLanguage;
  /** Inline scripts (constant text); each is allowed by its hash. */
  scripts?: readonly string[];
  /** One of the scripts may add a web app manifest, as a `data:` address. */
  manifest?: boolean;
  /** A full settings page (sections of rows) instead of the one centred card. */
  settings?: boolean;
  /** More headers (`Set-Cookie`, `Retry-After`…). */
  headers?: HeadersInit;
}

/** A page's title followed by the site's name ("Sign in · Acme"), or the title alone. */
export function siteTitle(title: string, siteName: string | undefined): string {
  return siteName ? `${title} · ${siteName}` : title;
}

/** A complete page with the host's security headers. */
export async function htmlPage(options: PageOptions): Promise<Response> {
  const scripts = options.scripts ?? [];
  const hashes = await Promise.all(scripts.map(scriptHash));
  const csp = [
    "default-src 'none'",
    "style-src 'unsafe-inline'",
    `script-src ${hashes.length > 0 ? hashes.join(' ') : "'none'"}`,
    "img-src 'self' https: data:",
    ...(options.manifest ? ['manifest-src data:'] : []),
    "form-action 'self'",
    "frame-ancestors 'none'",
    "base-uri 'none'",
  ].join('; ');
  const html =
    `<!doctype html><html lang="${options.lang === 'zh' ? 'zh' : 'en'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">` +
    `<meta name="theme-color" media="(prefers-color-scheme: light)" content="#f7f6f3"><meta name="theme-color" media="(prefers-color-scheme: dark)" content="#1f1e1d">` +
    `<meta name="referrer" content="same-origin"><title>${escapeHtml(siteTitle(options.title, options.site?.name))}</title>` +
    (options.site?.icon ? `<link rel="icon" href="${escapeHtml(options.site.icon)}">` : '') +
    // iOS draws no SVG here.
    (options.site?.icon && !isSvgIconUrl(options.site.icon) ? `<link rel="apple-touch-icon" href="${escapeHtml(options.site.icon)}">` : '') +
    `<style>${PAGE_CSS}</style></head>` +
    `<body${options.settings ? ' class="settings"' : ''}><main>${options.body}</main>${scripts.map((s) => `<script>${s}</script>`).join('')}</body></html>`;
  const headers = new Headers(options.headers);
  headers.set('content-type', 'text/html; charset=utf-8');
  headers.set('cache-control', 'no-store');
  headers.set('content-security-policy', csp);
  headers.set('x-content-type-options', 'nosniff');
  headers.set('x-frame-options', 'DENY');
  headers.set('referrer-policy', 'same-origin');
  return new Response(html, { status: options.status ?? 200, headers });
}
