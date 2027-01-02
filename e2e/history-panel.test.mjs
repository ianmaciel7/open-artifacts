import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { it } from 'node:test';
import { cli } from './lib/cli.mjs';
import { launch } from './lib/browser.mjs';
import { chromeSkip } from './lib/editor.mjs';
import { repoRoot, tmpDir, removeTmp, typePath } from './lib/target.mjs';

const examples = {
  docs: 'browser-qa', sheets: 'sales', slides: 'browser-smoke', whiteboard: 'elements',
  design: 'locks', 'design-system': 'tidepool', motion: 'playback', data: 'crossings', page: null,
};

// Docs and Data hide the original until the first edit. Motion also needs a named agent author.
async function saveRevision(type, root, home) {
  if (!['docs', 'data', 'motion'].includes(type)) return;
  const run = cli(typePath(type), { HOME: home, OPEN_HANDOFF_TYPE_SERVER_HOME: path.join(home, 'state') });
  if (type === 'docs') {
    const [file] = (await run.json(['read', root])).files;
    await run.json(['update', root, JSON.stringify({
      tab: file.id, ops: [{ op: 'insert', target: { kind: 'root' }, source: { markdown: 'Outra revisão.' } }],
    })]);
  } else {
    await run.json(['history', root, '--json']);
    const file = path.join(root, type === 'data' ? 'db/files/index.html.json' : 'db/modules/shared.js.json');
    const content = JSON.parse(fs.readFileSync(file, 'utf8'));
    content.text = content.text.replace('Bridges by bike', 'Pontes de bicicleta').replace('Hello motion', 'Olá');
    fs.writeFileSync(file, JSON.stringify(content));
    await run.json(['history', root, '--json']);
  }
}

it('orders history before Share and opens one Portuguese panel against the right edge', { skip: chromeSkip(), timeout: 180000 }, async t => {
  const tmp = tmpDir('history-panel');
  Object.assign(process.env, {
    OPEN_HANDOFF_HOME: path.join(tmp, 'home'), OPEN_HANDOFF_USER_TYPES: path.join(tmp, 'types'),
    OPEN_HANDOFF_TYPE_SERVER_HOME: path.join(tmp, 'servers'),
  });
  const { startDaemon } = await import('../packages/daemon/src/daemon.ts');
  const daemon = await startDaemon({ port: 0, idleMs: 0, quiet: true, browse: null });
  try {
    for (const width of [1280, 390]) {
      const browser = await launch({ width, height: 844 });
      const rowLooks = {};
      try {
        for (const [type, fixture] of Object.entries(examples)) {
          const root = path.join(tmp, width + type);
          if (fixture) fs.cpSync(path.join(repoRoot, 'test-artifacts', type, fixture), root, { recursive: true });
          else fs.mkdirSync(root);
          fs.writeFileSync(path.join(root, '.artifact.json'), JSON.stringify({ type }));
          await saveRevision(type, root, tmp);
          const { id } = daemon.store.create({ root, type, title: 'Projeto' });
          const history = 'document.querySelector("button[aria-label=\'Histórico de versões\']:enabled")';
          const page = await browser.load(daemon.origin + '/a/' + id + '?lang=pt-BR', { ready: fixture ? '!!' + history : '!!document.querySelector("[data-comments-button]")' });
          await page.cdp('Emulation.setDeviceMetricsOverride', { width, height: 844, deviceScaleFactor: 1, mobile: false });
          assert.equal(await page.evaluate('innerWidth'), width);
          const labels = await page.evaluate(`Array.from(document.querySelectorAll('header button'), b => b.ariaLabel || '')`);
          const share = labels.indexOf('Compartilhar');
          if (width === 390) {
            const text = await page.evaluate(`document.querySelector('button[aria-label="Compartilhar"]').innerText.trim()`);
            assert.equal(text, '', type);
          }
          const versions = labels.indexOf('Histórico de versões');
          assert.ok(share >= 0 && labels.findIndex(label => label.startsWith('Comentar') || label.startsWith('Comentários')) > share, type);
          assert.equal(labels.at(-1), 'Fechar');
          if (type === 'page') {
            assert.equal(versions, -1);
            await t.test(`Page shows the Portuguese empty prompt at ${width}`, async () => {
              assert.ok(await page.waitFor('document.querySelector("[data-open-handoff-empty]")?.innerText.includes("Esta página")', 5000));
            });
            await page.close();
            continue;
          }
          assert.ok(versions >= 0 && versions < share, type);
          assert.ok(labels.findLastIndex(label => label.startsWith('Aqui agora')) < versions);
          if (type === 'docs' && width === 1280) {
            await t.test('Docs translates the generic agent button', async () => {
              assert.ok(await page.waitFor('document.body.innerText.includes("Pedir ao agente")', 5000));
            });
          }
          if ((type === 'design' || type === 'whiteboard') && width === 1280) {
            await t.test(`${type} translates the page and default agent controls`, async () => {
              assert.ok(await page.waitFor('document.body.innerText.includes("Página 1")', 5000));
              assert.ok(await page.waitFor('[...document.querySelectorAll("button")].some(b => b.textContent.trim() === "Perguntar ao agente" && !b.closest("header"))', 5000));
            });
          }
          if (type === 'sheets' && width === 1280) {
            await t.test('Sheets names the formatting tools in Portuguese', async () => {
              for (const label of ['Negrito', 'Itálico', 'Sublinhado', 'Alinhar', 'Inserir gráfico', 'Lista suspensa']) {
                assert.ok(await page.waitFor(`document.querySelector('[aria-label="${label}"]')`, 3000), label);
              }
            });
          }
          await page.evaluate(history + '.click()');
          assert.ok(await page.waitFor(`(() => {
            const panels = document.querySelectorAll('[data-version-panel]');
            if (panels.length !== 1 || !panels[0].innerText.includes('Histórico de versões')) return false;
            if (/\\b(TODAY|Current|You|changes)\\b/.test(panels[0].innerText)) return false;
            const box = panels[0].getBoundingClientRect();
            return Math.abs(box.right - innerWidth) < 2 && (innerWidth < 640
              ? box.left < 1 && box.top < 1 && box.bottom >= innerHeight - 1
              : box.left > innerWidth / 2 && box.height > innerHeight * .75);
          })()`, 6000), type + ' at ' + width);
          await t.test(`${type} uses the shared row at ${width}`, async () => {
            assert.ok(await page.waitFor(`(() => {
              const row = document.querySelector('[data-history-entry]');
              return row?.querySelector('time')?.innerText && row.querySelector('[data-history-author]')?.innerText.trim()
                && row.querySelector('[data-history-current]')?.innerText === 'Atual';
            })()`, 6000));
            const looks = (await page.evaluateAll(`(() => {
              const panel = document.querySelector('[data-version-panel]');
              if (!panel) return null;
              const panelBox = panel.getBoundingClientRect();
              const entries = [...panel.querySelectorAll('[data-history-entry]')];
              if (!entries.length) return null;
              const rows = entries.map(entry => {
                const time = entry.querySelector('time');
                const author = entry.querySelector('[data-history-author]');
                const current = entry.querySelector('[data-history-current]');
                const card = entry.closest('[data-history-row]');
                const wrapper = entry.closest('li, [data-testid="history-version"]') || card;
                const before = wrapper ? getComputedStyle(wrapper, '::before') : null;
                const cardStyle = card ? getComputedStyle(card) : null;
                const cardBox = card ? card.getBoundingClientRect() : null;
                return {
                  hasCard: Boolean(card),
                  childCount: entry.children.length,
                  hasChangeCount: /\\b\\d+\\s+(alteraç|change)/i.test(entry.innerText),
                  authorIcons: author ? author.querySelectorAll('svg, img, [data-ui="Avatar"], span.rounded-full').length : -1,
                  hasSeparator: Boolean(before && before.content !== 'none' && before.height === '1px' && before.backgroundColor !== 'rgba(0, 0, 0, 0)'),
                  timeColor: time ? getComputedStyle(time).color : null,
                  authorColor: author ? getComputedStyle(author).color : null,
                  isCurrent: Boolean(current),
                  cardBg: cardStyle?.backgroundColor ?? null,
                  cardRadius: cardStyle?.borderRadius ?? null,
                  insetFromPanel: cardBox ? cardBox.left > panelBox.left + 4 && cardBox.right < panelBox.right - 4 : false,
                };
              });
              const cur = rows.find(r => r.isCurrent) ?? rows[0];
              return {
                hasCard: rows.every(r => r.hasCard),
                childCount: cur.childCount,
                hasChangeCount: rows.some(r => r.hasChangeCount),
                authorIcons: rows.reduce((n, r) => n + r.authorIcons, 0),
                hasSeparator: rows.some(r => r.hasSeparator),
                timeColor: cur.timeColor,
                authorColor: cur.authorColor,
                cardBg: cur.cardBg,
                cardRadius: cur.cardRadius,
                insetFromPanel: cur.insetFromPanel,
              };
            })()`)).find(Boolean);
            assert.ok(looks, `${type} at ${width}: missing history rows`);
            assert.deepEqual(looks, {
              hasCard: true,
              childCount: 2,
              hasChangeCount: false,
              authorIcons: 0,
              hasSeparator: false,
              timeColor: 'rgb(28, 28, 26)',
              authorColor: 'rgb(92, 92, 87)',
              cardBg: 'rgba(37, 99, 235, 0.12)',
              cardRadius: '6px',
              insetFromPanel: true,
            }, `${type} at ${width}: history row style drifted`);
            rowLooks[type] = looks;
          });
          if (type === 'motion' || type === 'sheets') {
            await t.test(`${type} localizes the agent author at ${width}`, async () => {
              const author = type === 'motion' ? 'Agente' : 'Seu agente';
              assert.ok(await page.waitFor(`document.querySelector('[data-version-panel]')?.innerText.split('\\n').includes('${author}')`, 3000));
            });
          }
          if (type === 'motion') {
            await t.test(`Motion preview can pause playback in Portuguese at ${width}`, async () => {
              await page.evaluateAll(`[...document.querySelectorAll('[data-history-entry]')].at(-1)?.closest('button')?.click()`);
              const button = label => `[...document.querySelectorAll('[data-version-panel] button')].find(b => b.textContent.trim() === '${label}')`;
              for (const label of ['Pré-visualizar', 'Reproduzir do início', 'Pausar']) {
                assert.ok(await page.waitFor(button(label), 10000), label);
                await page.evaluateAll(`${button(label)}?.click()`);
              }
            });
          }
          await page.close();
        }
        await t.test(`Docs, Sheets, and Data match the reference row at ${width}`, () => {
          assert.ok(rowLooks.slides, `missing slides reference at ${width}`);
          for (const type of ['docs', 'sheets', 'data', 'whiteboard', 'design', 'design-system', 'motion']) {
            assert.ok(rowLooks[type], `missing ${type} row metrics at ${width}`);
            assert.deepEqual(rowLooks[type], rowLooks.slides, `${type} vs slides at ${width}`);
          }
        });
      } finally { await browser.close(); }
    }
  } finally {
    await daemon.close();
    removeTmp();
  }
});
