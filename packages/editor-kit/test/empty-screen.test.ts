import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import {
  EMPTY_PAGE_LINE,
  EMPTY_PAGE_LINES,
  EMPTY_SCREEN_LANGUAGES,
  EMPTY_SCREEN_TITLE,
  EMPTY_SCREEN_TITLES,
  emptyPageCopy,
  renderEmptyPageHtml,
} from '@openhandoff/protocol';

const PACKAGES = join(import.meta.dirname, '../..');

describe('unified empty screens across Slides, Design, Data, Design System, Motion, Whiteboard and Page', () => {
  it('uses the shared EmptyScreen component in all six React editors and renderEmptyPageHtml in Page', () => {
    const reactEditors = [
      'slides-editor/src/components/StartDeck.tsx',
      'slides-editor/src/App.tsx',
      'design-editor/src/components/StartCard.tsx',
      'design-editor/src/components/Canvas.tsx',
      'data-editor/src/app/EmptyDashboard.tsx',
      'design-system-editor/src/overview/Welcome.tsx',
      'motion-editor/src/player/FilmStates.tsx',
      'whiteboard-editor/src/collab/StartBoard.tsx',
    ];
    for (const rel of reactEditors) {
      const source = readFileSync(join(PACKAGES, rel), 'utf8');
      assert.match(source, /<EmptyScreen\b/, `${rel} should render the shared <EmptyScreen> component`);
    }
    const pageCore = readFileSync(join(PACKAGES, 'server-sdk/src/frame/core.ts'), 'utf8');
    assert.match(pageCore, /\brenderEmptyPageHtml\b/, 'server-sdk frame/core.ts should render Page via renderEmptyPageHtml');
  });

  it('uses the exact same translated title in every supported language across all seven types', () => {
    assert.equal(EMPTY_SCREEN_TITLE, 'Nothing here yet');
    assert.equal(EMPTY_SCREEN_TITLES['pt-BR'], 'Ainda não há nada aqui');
    assert.equal(EMPTY_PAGE_LINES['pt-BR'], 'Peça ao agente ou comece a editar.');

    const jsonEditors: ReadonlyArray<{ dir: string; langs: readonly string[] }> = [
      { dir: 'slides-editor/public/locales', langs: EMPTY_SCREEN_LANGUAGES },
      { dir: 'data-editor/public/locales', langs: EMPTY_SCREEN_LANGUAGES },
      { dir: 'whiteboard-editor/public/locales', langs: EMPTY_SCREEN_LANGUAGES },
      { dir: 'design-editor/public/locales', langs: EMPTY_SCREEN_LANGUAGES.filter((l) => l !== 'yo') },
      {
        dir: 'design-system-editor/public/locales',
        langs: ['de-DE', 'es-419', 'es-ES', 'fr-FR', 'hi-IN', 'id-ID', 'it-IT', 'ja-JP', 'ko-KR', 'pt-BR', 'zh-Hans', 'zh-Hant'],
      },
    ];

    for (const { dir, langs } of jsonEditors) {
      for (const lang of langs) {
        const pack: Record<string, string> = JSON.parse(readFileSync(join(PACKAGES, dir, `${lang}.json`), 'utf8'));
        assert.equal(pack[EMPTY_SCREEN_TITLE], EMPTY_SCREEN_TITLES[lang as keyof typeof EMPTY_SCREEN_TITLES], `${dir}/${lang}.json title mismatch`);
      }
    }

    for (const lang of EMPTY_SCREEN_LANGUAGES.filter((l) => l !== 'yo')) {
      const motionSrc = readFileSync(join(PACKAGES, `motion-editor/src/i18n/locales/${lang}.ts`), 'utf8');
      assert.ok(
        motionSrc.includes(`'Nothing here yet': ${JSON.stringify(EMPTY_SCREEN_TITLES[lang])}`),
        `motion-editor/${lang}.ts missing unified title`,
      );
    }
  });

  it('renders Page empty HTML with the shared title and line in English, pt-BR, and every other supported language', () => {
    const en = renderEmptyPageHtml();
    assert.match(en, /lang="en"/);
    assert.match(en, new RegExp(`<h2>${EMPTY_SCREEN_TITLE}</h2>`));
    assert.match(en, new RegExp(`<p>${EMPTY_PAGE_LINE.replace('.', '\\.')}</p>`));
    assert.match(en, /data-open-handoff-empty-screen/);

    for (const lang of EMPTY_SCREEN_LANGUAGES) {
      const copy = emptyPageCopy(lang);
      assert.equal(copy.lang, lang);
      assert.equal(copy.title, EMPTY_SCREEN_TITLES[lang]);
      assert.equal(copy.line, EMPTY_PAGE_LINES[lang]);
      const html = renderEmptyPageHtml(lang);
      assert.match(html, new RegExp(`lang="${lang}"`));
      assert.ok(html.includes(`<h2>${EMPTY_SCREEN_TITLES[lang]}</h2>`), `${lang} title in HTML`);
      assert.ok(html.includes(`<p>${EMPTY_PAGE_LINES[lang]}</p>`), `${lang} line in HTML`);
    }

    assert.equal(emptyPageCopy('pt').lang, 'pt-BR');
    assert.equal(emptyPageCopy('zh-CN').lang, 'zh-Hans');
    assert.equal(emptyPageCopy('zh-TW').lang, 'zh-Hant');
    assert.equal(emptyPageCopy('es-MX').lang, 'es-419');
    assert.equal(emptyPageCopy('es-ES').lang, 'es-ES');
  });
});
