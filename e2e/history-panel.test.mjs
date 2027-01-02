import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { it } from 'node:test';
import { launch } from './lib/browser.mjs';
import { chromeSkip } from './lib/editor.mjs';
import { repoRoot, tmpDir, removeTmp } from './lib/target.mjs';

const examples = {
  docs: 'browser-qa', sheets: 'sales', slides: 'browser-smoke', whiteboard: 'elements',
  design: 'locks', 'design-system': 'tidepool', motion: 'playback', data: 'crossings', page: null,
};

it('orders history before Share and opens one Portuguese panel against the right edge', { skip: chromeSkip(), timeout: 180000 }, async () => {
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
      try {
        for (const [type, fixture] of Object.entries(examples)) {
          const root = path.join(tmp, width + type);
          if (fixture) fs.cpSync(path.join(repoRoot, 'test-artifacts', type, fixture), root, { recursive: true });
          else {
            fs.mkdirSync(root);
            fs.writeFileSync(path.join(root, 'index.html'), '<h1>Projeto</h1>');
          }
          fs.writeFileSync(path.join(root, '.artifact.json'), JSON.stringify({ type }));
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
            await page.close();
            continue;
          }
          assert.ok(versions >= 0 && versions < share, type);
          assert.ok(labels.findLastIndex(label => label.startsWith('Aqui agora')) < versions);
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
          await page.close();
        }
      } finally { await browser.close(); }
    }
  } finally {
    await daemon.close();
    removeTmp();
  }
});
