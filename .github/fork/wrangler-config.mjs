// Writes deploy/cloudflare/wrangler.local.jsonc (git-ignored) for the fork's Deploy workflow: the committed
// wrangler.jsonc with the JSON in OA_WRANGLER_OVERRIDES laid over it. Top-level keys replace the template's;
// `vars` is merged key by key. The template stays upstream's, so new bindings arrive with a sync.
import { readFileSync, writeFileSync } from 'node:fs';

const dir = new URL('../../deploy/cloudflare/', import.meta.url);

// JSONC to JSON: drop comments, keep strings (a "http://…" value is not a comment).
export function parseJsonc(text) {
  return JSON.parse(text.replace(/("(?:\\.|[^"\\])*")|\/\/[^\n]*|\/\*[\s\S]*?\*\//g, (_, string) => string ?? ''));
}

export function configFor(template, overrides) {
  const config = { ...template, ...overrides, vars: { ...template.vars, ...overrides.vars } };
  const id = config.d1_databases?.[0]?.database_id;
  if (!config.account_id) throw new Error('OA_WRANGLER_OVERRIDES needs "account_id".');
  if (!id || /^[0-]+$/.test(id)) throw new Error('OA_WRANGLER_OVERRIDES needs "d1_databases" with the real database id.');
  if (/localhost/.test(`${config.vars.OA_APP_ORIGIN} ${config.vars.OA_CONTENT_ORIGIN}`)) {
    throw new Error('OA_WRANGLER_OVERRIDES needs "vars" with https OA_APP_ORIGIN and OA_CONTENT_ORIGIN.');
  }
  // The fork's previews may sign in through this site (packages/host/src/core/auth/relay.ts).
  const subdomain = /^https:\/\/[^.]+\.([a-z0-9-]+)\.workers\.dev$/.exec(config.vars.OA_APP_ORIGIN ?? '')?.[1];
  if (subdomain) config.vars.OA_RELAY_TO ??= `https://oh-preview-{n}.${subdomain}.workers.dev`;
  return config;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const template = parseJsonc(readFileSync(new URL('wrangler.jsonc', dir), 'utf8'));
  const config = configFor(template, JSON.parse(process.env.OA_WRANGLER_OVERRIDES || '{}'));
  writeFileSync(new URL('wrangler.local.jsonc', dir), JSON.stringify(config, null, 2));
  console.log(`wrangler.local.jsonc written for Worker "${config.name}".`);
}
