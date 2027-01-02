/**
 * Shared copy and HTML rendering for empty artifact screens.
 *
 * The six React editors (`slides`, `design`, `data`, `design-system`, `motion`,
 * `whiteboard`) render the shared `EmptyScreen` component in `@openhandoff/editor-kit/react`,
 * and `page` renders the same title, sentence, structure, and light/dark tokens via
 * {@link renderEmptyPageHtml}.
 */

/** Shared English title for every unified empty screen. */
export const EMPTY_SCREEN_TITLE = 'Nothing here yet';

/** Shared English line for empty Whiteboard and Page screens. */
export const EMPTY_PAGE_LINE = 'Ask the agent or start editing.';

/** Supported non-English languages shared across the editors and empty Page screen. */
export const EMPTY_SCREEN_LANGUAGES = [
  'am', 'bho', 'bn', 'da', 'de-DE', 'es-419', 'es-ES', 'fi', 'fil', 'fr-FR', 'gu', 'ha', 'hi-IN', 'id-ID', 'it-IT',
  'ja-JP', 'kn', 'ko-KR', 'ml', 'mr', 'nb', 'nl', 'pt-BR', 'ru', 'sv', 'sw', 'ta', 'te', 'th', 'tr', 'uk', 'vi', 'yo',
  'zh-Hans', 'zh-Hant',
] as const;

export type EmptyScreenLanguage = (typeof EMPTY_SCREEN_LANGUAGES)[number];

/** Consistent translations of {@link EMPTY_SCREEN_TITLE} in all 35 non-English editor languages. */
export const EMPTY_SCREEN_TITLES: Readonly<Record<EmptyScreenLanguage, string>> = {
  am: 'እዚህ ገና ምንም የለም',
  bho: 'इहाँ अभी कुछ नइखे',
  bn: 'এখানে এখনও কিছু নেই',
  da: 'Her er tomt endnu',
  'de-DE': 'Noch keine Inhalte',
  'es-419': 'Aún no hay nada aquí',
  'es-ES': 'Aún no hay nada aquí',
  fi: 'Täällä ei ole vielä mitään',
  fil: 'Wala pa rito',
  'fr-FR': 'Rien pour le moment',
  gu: 'અહીં હજી કંઈ નથી',
  ha: 'Babu komai a nan tukuna',
  'hi-IN': 'यहाँ अभी कुछ नहीं है',
  'id-ID': 'Belum ada apa pun',
  'it-IT': 'Ancora niente qui',
  'ja-JP': 'まだ何もありません',
  kn: 'ಇಲ್ಲಿ ಇನ್ನೂ ಏನೂ ಇಲ್ಲ',
  'ko-KR': '아직 내용이 없습니다',
  ml: 'ഇവിടെ ഇതുവരെ ഒന്നുമില്ല',
  mr: 'इथे अजून काही नाही',
  nb: 'Ingenting her ennå',
  nl: 'Hier staat nog niets',
  'pt-BR': 'Ainda não há nada aqui',
  ru: 'Пока здесь пусто',
  sv: 'Här är tomt än så länge',
  sw: 'Bado hakuna kitu hapa',
  ta: 'இன்னும் எதுவும் இல்லை',
  te: 'ఇక్కడ ఇంకా ఏమీ లేదు',
  th: 'ยังไม่มีเนื้อหา',
  tr: 'Henüz burada bir şey yok',
  uk: 'Тут поки порожньо',
  vi: 'Chưa có nội dung',
  yo: 'Kò tíì sí ohunkóhun níbí',
  'zh-Hans': '这里还没有内容',
  'zh-Hant': '這裡還沒有內容',
};

/** Translations of {@link EMPTY_PAGE_LINE} in all 35 non-English editor languages. */
export const EMPTY_PAGE_LINES: Readonly<Record<EmptyScreenLanguage, string>> = {
  am: 'ወኪሉን ይጠይቁ ወይም ማርትዕ ይጀምሩ።',
  bho: 'एजेंट से पूछीं भा संपादन शुरू करीं।',
  bn: 'এজেন্টকে জিজ্ঞাসা করুন বা সম্পাদনা শুরু করুন।',
  da: 'Spørg agenten, eller begynd at redigere.',
  'de-DE': 'Frage den Agenten oder beginne zu bearbeiten.',
  'es-419': 'Pregúntale al agente o empieza a editar.',
  'es-ES': 'Pregunta al agente o empieza a editar.',
  fi: 'Kysy agentilta tai aloita muokkaaminen.',
  fil: 'Magtanong sa agent o magsimulang mag-edit.',
  'fr-FR': 'Demandez à l’agent ou commencez à modifier.',
  gu: 'એજન્ટને પૂછો અથવા સંપાદન શરૂ કરો.',
  ha: 'Tambayi wakilin ko fara gyara.',
  'hi-IN': 'एजेंट से पूछें या संपादन शुरू करें।',
  'id-ID': 'Tanya agen atau mulai mengedit.',
  'it-IT': 'Chiedi all’agente o inizia a modificare.',
  'ja-JP': 'エージェントに依頼するか、編集を始めてください。',
  kn: 'ಏಜೆಂಟ್ ಅನ್ನು ಕೇಳಿ ಅಥವಾ ಸಂಪಾದನೆಯನ್ನು ಪ್ರಾರম্ভಿಸಿ.',
  'ko-KR': '에이전트에게 요청하거나 편집을 시작하세요.',
  ml: 'ഏജന്റിനോട് ചോദിക്കുക അല്ലെങ്കിൽ എഡിറ്റിംഗ് ആരംഭിക്കുക.',
  mr: 'एजंटला विचारा किंवा संपादन सुरू करा.',
  nb: 'Spør agenten eller begynn å redigere.',
  nl: 'Vraag het de agent of begin met bewerken.',
  'pt-BR': 'Peça ao agente ou comece a editar.',
  ru: 'Спросите агента или начните редактировать.',
  sv: 'Fråga agenten eller börja redigera.',
  sw: 'Muulize wakala au anza kuhariri.',
  ta: 'ஏஜென்டிடம் கேளுங்கள் அல்லது திருத்தத் தொடங்குங்கள்.',
  te: 'ఏజెంట్‌ను అడగండి లేదా సవరణ ప్రారంభించండి.',
  th: 'ถามเอเจนต์หรือเริ่มแก้ไขได้เลย',
  tr: 'Aracıya sorun veya düzenlemeye başlayın.',
  uk: 'Запитайте агента або почніть редагувати.',
  vi: 'Hỏi tác nhân hoặc bắt đầu chỉnh sửa.',
  yo: 'Bi aṣojú náà tàbí bẹ̀rẹ̀ sí í ṣàtúnṣe.',
  'zh-Hans': '向 Agent 提问，或直接开始编辑。',
  'zh-Hant': '向 Agent 提問，或直接開始編輯。',
};

/** Resolves a BCP 47 tag to a supported empty-screen language, or `undefined` for English / unknown. */
export function matchEmptyScreenLanguage(tag: string | null | undefined): EmptyScreenLanguage | undefined {
  if (!tag) return undefined;
  try {
    const cleaned = tag.trim().replaceAll('_', '-');
    if (!cleaned) return undefined;
    const locale = new Intl.Locale(cleaned);
    if (locale.language === 'en') return undefined;
    if (locale.language === 'no') return 'nb';
    if (locale.language === 'tl') return 'fil';
    if (locale.language === 'es') {
      const region = locale.region?.toUpperCase();
      return !region || region === 'ES' || region === 'GQ' ? 'es-ES' : 'es-419';
    }
    const exact = EMPTY_SCREEN_LANGUAGES.find((candidate) => candidate === locale.baseName);
    if (exact) return exact;
    const full = locale.maximize();
    return EMPTY_SCREEN_LANGUAGES.find((candidate) => {
      const other = new Intl.Locale(candidate).maximize();
      return full.language === other.language && full.script === other.script;
    });
  } catch {
    return undefined;
  }
}

/** Resolved language tag, title and sentence for an empty `page` artifact. */
export function emptyPageCopy(lang?: string | null): { lang: string; title: string; line: string } {
  const matched = matchEmptyScreenLanguage(lang);
  if (!matched) return { lang: 'en', title: EMPTY_SCREEN_TITLE, line: EMPTY_PAGE_LINE };
  return { lang: matched, title: EMPTY_SCREEN_TITLES[matched], line: EMPTY_PAGE_LINES[matched] };
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/**
 * The HTML document shown for an empty `page` artifact before `index.html` is written.
 * Matches the shared `EmptyScreen` component's hierarchy, typography, and light/dark palette.
 */
export function renderEmptyPageHtml(lang?: string | null): string {
  const copy = emptyPageCopy(lang);
  const title = escapeHtml(copy.title);
  const line = escapeHtml(copy.line);
  return (
    `<!doctype html><html lang="${copy.lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title>` +
    '<style>' +
    ':root{color-scheme:light dark;--oa-bg:#ffffff;--oa-fg:#1c1c1a;--oa-muted:#5c5c57}' +
    '@media(prefers-color-scheme:dark){:root{--oa-bg:#1a1a19;--oa-fg:#ededeb;--oa-muted:#a8a8a3}}' +
    'html,body{height:100%;margin:0}' +
    'body{display:flex;align-items:center;justify-content:center;padding:32px 20px;box-sizing:border-box;background:var(--oa-bg);color:var(--oa-fg);font-family:Inter,system-ui,-apple-system,sans-serif;-webkit-font-smoothing:antialiased}' +
    'main{display:flex;flex-direction:column;align-items:center;text-align:center;max-width:41.25rem;width:100%}' +
    'h2{margin:0;font-size:18px;font-weight:600;line-height:1.35;letter-spacing:-0.01em;color:var(--oa-fg)}' +
    'p{margin:6px 0 0;max-width:28rem;font-size:14px;line-height:1.625;color:var(--oa-muted)}' +
    '</style></head>' +
    `<body data-open-handoff-empty="" data-open-handoff-empty-screen=""><main><h2>${title}</h2><p>${line}</p></main></body></html>`
  );
}
