// Run with node --test scripts/regex-compat.test.mjs.
// Keep the old expressions here as compatibility oracles, including their capture semantics.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { test } from 'node:test';
import { quoteReader } from '../packages/slides-core/src/quote-reader.ts';

const seed = Number(process.env.COMPAT_SEED ?? 731942);
console.log('Regex compatibility seed', seed);

function* inputs(sample) {
  let state = seed;
  const random = n => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) % n);
  const pieces = [...sample, ...'abcd19./+-_[](){}<>="\' `*,:#\\\t\r\n\u00a0\u2028😀', sample, '  ', '123', 'url(', '/*', '**', '](', '----'];
  yield '';
  yield sample;
  yield '100 200 300 400 Arial';
  yield '100 200 300 Arial\nSans';
  yield 'function Button( arg : {';
  yield 'export interface Other {';
  yield 'const SAID = [];\r\n';
  yield 'url(   ) cover';
  yield '${x} ${a:-text} ${_b}';
  yield sample + 'regular text '.repeat(1024);
  yield 'line\n'.repeat(2048) + sample;
  let paragraph = '';
  for (let i = 0; i < 2048; i++) paragraph += ['word ', '42 ', 'name ', '漢字 ', 'x. '][random(5)];
  yield paragraph + sample;
  for (let n = 0; n < 800; n++) {
    let value = '';
    for (let j = random(48); j > 0; j--) value += pieces[random(pieces.length)];
    const at = random(sample.length + 1);
    yield n % 2 ? value : sample.slice(0, at) + value + sample.slice(at);
  }
}

const source = path => readFileSync(new URL('../packages/' + path.split(':')[0], import.meta.url), 'utf8');

// Load private scanners without exporting test hooks or starting the surrounding application.
// Only top-level declarations from the checked-in module are evaluated.
function local(path, names, bindings = {}) {
  const file = source(path).replace(/^export function/gm, 'function');
  const code = names.map(name => {
    const start = file.search(new RegExp('^function\\*? ' + name + '\\(', 'm'));
    assert.ok(start >= 0, name);
    return file.slice(start, file.indexOf('\n}', start) + 2);
  }).join('\n');
  return Function(...Object.keys(bindings), stripTypeScriptTypes(code) + '\nreturn ' + names.at(-1))(...Object.values(bindings));
}

const ranges = matches => Array.from(matches, m => [m.index, ...m]);
const result = match => match && [match.index, ...match];
const run = (re, s) => re.global ? ranges(s.matchAll(re)) : result(re.exec(s));
const captured = (re, s) => ranges([...s.matchAll(re)].filter(m => m[1] !== undefined));
const slug = (re, s) => s.replace(/[^a-z0-9]+/g, '-').replace(re, '');
const functions = (re, s) => run(re, s.slice(0, s.lastIndexOf(')') + 1));

function compare(path, sample, before, after) {
  test(path, () => {
    for (const s of inputs(sample)) {
      assert.deepEqual(after(s), before(s), JSON.stringify(s.slice(0, 300)));
    }
  });
}

function pattern(path, sample, old, current, read = run, updated = read) {
  assert.ok(source(path).includes(current.toString()), path);
  compare(path, sample, s => read(old, s), s => updated(current, s));
}

pattern("canvas-engine/src/protocol.ts:257", "rgba(  1,2,3)", /^(rgba?|hsla?)\(\s*([^()]*)\)$/, /^(rgba?|hsla?)\(\s*(?!\s)([^()]*)\)$/);

{
  const path = "daemon/src/servers.ts:102";
  compare(path, "text\n1-{foo}, the point at x",
    template => template.replace(/\{[a-z]+\}.*$/, ''),
    template => template.replace(/(?<!.).*$/, (line) => line.replace(/\{[a-z]+\}.*/, '')));
}
pattern("daemon/src/store.ts:37", "-abc-", /^-+|-+$/g, /^-|-$/g, slug);
pattern("daemon/src/tools.ts:2653", "a////", /\/+$/, /(?<!\/)\/+$/);
pattern("daemon/src/types.ts:206", "name:   text", /^([A-Za-z0-9_-]+):\s*(.*)$/, /^([A-Za-z0-9_-]+):\s*(?!\s)(.*)$/);
pattern("data-core/src/check-page.ts:308", "--var: red", /(--[A-Za-z0-9_-]+)\s*:/g, /(--[A-Za-z0-9_-]+)\s*:|--[\w-]+/g, captured);
pattern("data-core/src/sql.ts:119", "abc\\\\", /\\+$/, /(?<!\\)\\+$/);

{
  const path = "dc/src/document.ts:172";
  compare(path, "<head foo>",
    source => result(/<head(\s[^>]*)?>/i.exec(source)),
    source => result(/<head(\s[^>]*)?>/i.exec(source.slice(0, source.lastIndexOf('>') + 1))));
}

{
  const path = "dc/src/document.ts:170";
  const elementBody = local(path, ['elementBody']);
  compare(path, "<title class=\"a\">hello</title>",
    source => /<title[^>]*>([\s\S]*?)<\/title>/i.exec(source)?.[1],
    source => elementBody(source, /<title/i, /<\/title>/i));
}

{
  const path = "dc/src/document.ts:108";
  compare(path, "<x-dc foo>",
    source => result(/<x-dc(\s[^>]*)?>/i.exec(source)),
    source => result(/<x-dc(\s[^>]*)?>/i.exec(source.slice(0, source.lastIndexOf('>') + 1))));
}

{
  const path = "dc/src/document.ts:15";
  const elementBody = local(path, ['elementBody']);
  compare(path, "<head class=\"a\">hello</head>",
    source => /<head(?:\s[^>]*)?>([\s\S]*?)<\/head>/i.exec(source)?.[1],
    source => elementBody(source, /<head(?=\s|>)/i, /<\/head>/i));
}

{
  const path = "dc/src/holes.ts:134";
  compare(path, "a{{x}}",
    text => /\{\{[\s\S]*?\}\}/.test(text),
    local(path, ['hasHoles']));
}

{
  const path = "dc/src/holes.ts:114";
  const HOLE = /\{\{([\s\S]*?)\}\}/g;
  compare(path, "a{{x}}",
    text => ranges(text.matchAll(HOLE)),
    text => ranges(text.slice(0, text.lastIndexOf('}}') + 2).matchAll(HOLE)));
}

{
  const path = "dc/src/pseudo-style.ts:34";
  compare(path, "url(\"x\")",
    value => ranges(value.matchAll(/url\((?:\s*"([^"]*)"\s*|\s*'([^']*)'\s*|([^)]*))\)/gi)),
    value => ranges(value.slice(0, value.lastIndexOf(')') + 1).matchAll(/url\((?:\s*"([^"]*)"\s*|\s*'([^']*)'\s*|([^)]*))\)/gi)));
}

{
  const path = "dc/src/pseudo-style.ts:45";
  compare(path, "{{abc}} }",
    text => text.replace(/\{\{[\s\S]*?\}\}/g, ''),
    text => text.slice(0, text.lastIndexOf('}}') + 2).replace(/\{\{[\s\S]*?\}\}/g, '') + text.slice(text.lastIndexOf('}}') + 2));
}
pattern("dc/src/rich-text.ts:507", "   a", /[ \t\n\r\f ]*[ \t\n\r\f][ \t\n\r\f ]*/g, /(?<![ \t\n\r\f ]) *[ \t\n\r\f][ \t\n\r\f ]*/g);
pattern("dc/src/rich-text.ts:507", "  a  ", /^[\s ]+|[\s ]+$/g, /^\s+|(?<!\s)\s+$/g);

{
  const path = "design-system-core/src/props.ts:89";
  const declaration = local(path, ['declaration']);
  const component = 'Button';
  compare(path, "type ButtonProps = {",
    text => [
    new RegExp(`(?:interface|type)\\s+${component}Props\\b[^{=]*=?\\s*{`),
    // A shared `index.d.ts` declares every component: only a named match counts there.
    ...(false ? [] : [/export\s+interface\s+\w+[^{]*{/]),
    new RegExp(`function\\s+${component}\\s*\\(\\s*\\w*\\s*:\\s*{`),
].map(re => result(re.exec(text))),
    text => [
    new RegExp(`(?:interface|type)\\s+${component}Props\\b[^{=]*`, 'g'),
    ...(false ? [] : [/export\s+interface\s+\w[^{]*/g]),
    new RegExp(`function\\s+${component}\\s*\\(\\s*(?:\\w+\\s*)?:\\s*{`, 'g'),
].map(re => result(declaration(re, text))));
}
pattern("design-system-core/src/system.ts:404", "#   Hello", /^\s*#\s+(.+)$/m, /^[^\S\r\n\u2028\u2029]*#\s+(?=\S|.$)(.+)$/m, (re, s) => re.exec(s)?.[1]);

{
  const path = "design-system-core/src/system.ts:349";
  const codeSpans = local(path, ['codeSpans']);
  compare(path, "abc ``a` `test`",
    markdown => Array.from(markdown.matchAll(/(`+)([\s\S]*?[^`])\1(?!`)/g), m => [m.index, m.index + m[0].length, m[2]]),
    markdown => Array.from(codeSpans(markdown), m => [m.index, m.end, m.text]));
}
pattern("design-system-core/src/tokens.ts:182", "12.3", /^\d*\.?\d+$/, /^(?:\d*\.)?\d+$/);
pattern("design-system-core/src/tokens.ts:176", "12.4px", /^-?(?:\d+\.?\d*|\.\d+)(?:px|rem|em|%)$/, /^-?(?:\d+(?:\.\d*)?|\.\d+)(?:px|rem|em|%)$/);
pattern("design-system-core/src/tokens.ts:158", "rgb(  1 2 3)", /^(?:rgba?|hsla?|oklch|oklab|lab|lch|color)\(\s*[A-Za-z0-9.%,/\s+-]*\)$/i, /^(?:rgba?|hsla?|oklch|oklab|lab|lch|color)\([A-Za-z0-9.%,/\s+-]*\)$/i);

{
  const path = "design-system-editor/src/preview/PreviewFrame.tsx:63";
  compare(path, "<head foo>",
    body => result(/<head(\s[^>]*)?>/i.exec(body)),
    body => result(/<head(\s[^>]*)?>/i.exec(body.slice(0, body.lastIndexOf('>') + 1))));
}

{
  const path = "docs-core/src/drawn-code.ts:53";
  const PIECE = /<(?<close>\/?)(?<tag>[a-z][a-z0-9]*)(?<attrs>[^>]*)>|(?<text>[^<]+)/g;
  const htmlPieces = local(path, ['htmlPieces'], { PIECE });
  compare(path, "<b>a</b>abc<z",
    html => Array.from(html.matchAll(PIECE), m => [m.groups.tag, m.groups.close, m.groups.attrs, m.groups.text]),
    html => Array.from(htmlPieces(html), m => [m.groups.tag, m.groups.close, m.groups.attrs, m.groups.text]));
}
pattern("docs-core/src/list-line.ts:21", "[x]   test", /^\[([xX ])\]\s+(.*)$/, /^\[([xX ])\]\s+(?!\s)(.*)$/);
pattern("docs-core/src/list-line.ts:14", "1.  item", /^(?<indent>\s*)(?<number>\d+(?=[.)]))?(?<close>[-*.)])\s+(?<words>.*)$/, /^(?<indent>\s*)(?<number>\d+(?=[.)]))?(?<close>[-*.)])\s+(?!\s)(?<words>.*)$/);
pattern("docs-core/src/render-text.ts:258", "###  title", /^ {0,3}(?<marks>#{1,6})\s+(?<words>.*)$/, /^ {0,3}(?<marks>#{1,6})\s+(?!\s)(?<words>.*)$/);
pattern("docs-core/src/render-text.ts:251", " | --- | :---: | ", /^\s*\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)*\|?\s*$/, /^\s*(?:\|\s*)?:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)*(?:\|\s*)?$/);

{
  const path = "editor-kit/src/fonts/font-files.ts:89";
  compare(path, "A[x].woff",
    name => name.replace(/\.[^.]+$/, '').replace(/\[[^\]]*\]/g, ''),
    name => { const stemName = name.replace(/\.[^.]+$/, ''); const end = stemName.lastIndexOf(']') + 1; return stemName.slice(0, end).replace(/\[[^\]]*\]/g, '') + stemName.slice(end); });
}

{
  const path = "editor-kit/src/still-svg.ts:375";
  compare(path, "<!doctype foo [",
    svg => /<!DOCTYPE[^>[]*\[/i.test(svg),
    svg => svg.split('>').some((part) => { const at = part.search(/<!DOCTYPE/i); return at >= 0 && part.includes('[', at); }));
}

{
  const path = "editor-kit/src/still-svg.ts:63";
  const markup = local(path, ['markup']);
  compare(path, "<svg><rect x=\">\"/></svg>",
    svg => [...svg.matchAll(/<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<[?!][^>]*>|<(\/?)([^\s/>]+)((?:"[^"]*"|'[^']*'|[^'">])*?)(\/?)>/g)].filter(m => m[2]).map(m => [m.index, m.index + m[0].length, !!m[1], ...m.slice(2)]),
    svg => Array.from(markup(svg), m => [m.index, m.end, m.closing, m.qualified, m.rest, m.empty]));
}
pattern("editor-kit/src/still-svg.ts:55", "attr=\"value\"", /([^\s=/>]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g, /([^\s=/>]+)\s*=\s*(?:"([^"]*)"|'([^']*)')|[^\s=/>]+/g, captured);

{
  const path = "export-kit/src/fonts.ts:12";
  compare(path, "@font-face {blah}",
    css => css.match(/@font-face\s*\{[^}]*\}/g),
    css => css.slice(0, css.lastIndexOf('}') + 1).match(/@font-face\s*\{[^}]*\}/g));
}

{
  const path = "harness-kit/src/daemon.ts:64";
  compare(path, "text\n1-{foo}, the point at x",
    v => v.replace(/[-+].*$/, ''),
    v => v.replace(/(?<!.).*$/, (line) => line.replace(/[-+].*/, '')));
}

{
  const path = "library-page/src/library/changelog.ts:140";
  const inlineMatches = local(path, ['inlineMatches']);
  compare(path, "[a](https://a) **b**",
    text => ranges(text.matchAll(/`([^`]+)`|\*\*([^*]+)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g)),
    text => Array.from(inlineMatches(text), m => [m.index, m[0], m[1], m[2], m[3], m[4]]));
}
pattern("library-page/src/library/changelog.ts:80", "-  title", /^[-*]\s+(.*)$/, /^[-*]\s+(?!\s)(.*)$/);
{
  const path = 'library-page/src/settings/logic/model-sources.ts:88';
  const sourceKeyOf = local(path, ['sourceKeyOf'], { MAX_KEY_LENGTH: 48 });
  compare(path, 'Open AI ' + 'x'.repeat(39) + ' example',
    name => name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48).replace(/-+$/, '') || 'fallback',
    name => sourceKeyOf(name, 'fallback'));
}

{
  const path = "model-gateway/src/sources.ts:52";
  const expandVariables = local(path, ['expandVariables']);
  const env = { x: 'abc' };
  compare(path, "${a:-fallback}",
    text => text.replace(/\$\{([A-Za-z_][A-Za-z0-9_]*)(?::-([^}]*))?\}/g, (_match, name, fallback) => env[name] ?? fallback ?? ''),
    text => expandVariables(text, env));
}

{
  const path = "motion-core/src/anchors.ts:231";
  compare(path, "text\n1-{foo}, the point at x",
    detail => detail.replace(/, the point at .+$/, ''),
    detail => detail.replace(/(?<!.).*$/, (line) => line.replace(/, the point at .+/, '')));
}

{
  const path = "motion-core/src/card-book.ts:366";
  const scriptCode = local(path, ['quoteReader', 'scriptCode']);
  compare(path, "kit /*x*/ \"kit\" //kit",
    script => script.replace(/\/\/[^\r\n]*|\/\*[\s\S]*?\*\/|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`/g, ' '),
    script => scriptCode(script));
}
pattern("motion-core/src/names.ts:227", "a////", /^\/+|\/+$/g, /^\/+|(?<!\/)\/+$/g);
pattern("motion-core/src/video-clips/form.ts:150", "kit.scene('x', {init(kit){kit.stage.append(kit.video('a', {}));},render(){}});", /^\s*kit\.scene\(\s*(['"])([a-z][a-z0-9-]*)\1\s*,\s*\{\s*init\s*\(\s*kit\s*\)\s*\{\s*kit\.stage\.append\(\s*kit\.video\(\s*(['"])[^'"\\\n]+\3\s*,\s*\{[^{}]*\}\s*\)\s*\)\s*;?\s*\}\s*,\s*render\s*\([\w\s,$]*\)\s*\{\s*\}\s*,?\s*\}\s*\)\s*;?\s*$/, /^\s*kit\.scene\(\s*(['"])([a-z][a-z0-9-]*)\1\s*,\s*\{\s*init\s*\(\s*kit\s*\)\s*\{\s*kit\.stage\.append\(\s*kit\.video\(\s*(['"])[^'"\\\n]+\3\s*,\s*\{[^{}]*\}\s*\)\s*\)\s*(?:;\s*)?\}\s*,\s*render\s*\([\w\s,$]*\)\s*\{\s*\}\s*(?:,\s*)?\}\s*\)\s*(?:;\s*)?$/);
pattern("motion-core/src/video-clips/form.ts:60", "const SPEED = 1; // test", /^const SPEED = (\d+(?:\.\d+)?);(?:[ \t]*\/\/[^\n]*)?[ \t]*\r?$/, /^const SPEED = (\d+(?:\.\d+)?);[ \t]*(?:\/\/[^\n]*)?\r?$/);
pattern("motion-core/src/video-clips/form.ts:54", "const FROM = 1; // test", /^const FROM = (\d+(?:\.\d+)?);(?:[ \t]*\/\/[^\n]*)?[ \t]*\r?$/, /^const FROM = (\d+(?:\.\d+)?);[ \t]*(?:\/\/[^\n]*)?\r?$/);

{
  const path = "motion-core/src/video-clips/recording.ts:269";
  compare(path, "abc  ",
    text => text.replace(/\s*$/, '\n'),
    text => text.trimEnd() + '\n');
}

{
  const path = "motion-core/src/video-clips/said.ts:185";
  const saidLine = local(path, ['saidLine'], { SAID_LINE: /^const SAID = (\[[^\n]*\]);[ \t]*(?:\/\/[^\n]*)?\r?\n/ });
  compare(path, "const SAID = []; // x\n",
    text => result(/^const SAID = (\[[^\n]*\]);[ \t]*(?:\/\/[^\n]*)?\r?\n/m.exec(text)),
    text => result(saidLine(text)));
}
pattern("motion-export/src/filename.ts:56", "a..", /[\s.]+$/, /(?<![\s.])[\s.]+$/);
pattern("motion-export/src/filename.ts:56", ".. a. ", /^[\s.]+|[\s.]+$/g, /^[\s.]+|(?<![\s.])[\s.]+$/g);
pattern("motion-export/src/source/names.ts:34", "-abc-", /^-+|-+$/g, /^-|-$/g, slug);
pattern("motion-export/src/standalone/html.ts:55", "-----!>", /--+(!?)>/g, /(?<!-)--+(!?)>/g);
pattern("protocol/src/library.ts:853", "abc/\\", /[\\/]+$/, /(?<![\\/])[\\/]+$/);
pattern("protocol/src/marketplace.ts:261", "--abc--", /^-+|-+$/g, /^-+|(?<!-)-+$/g);

{
  const path = "protocol/src/prompt.ts:419";
  const installedBlock = local(path, ['installedBlock']);
  compare(path, "<installed_templates>a</installed_templates>",
    prompt => /<installed_templates>[\s\S]*?<\/installed_templates>/.exec(prompt)?.[0],
    prompt => installedBlock(prompt, 'installed_templates'));
}

{
  const path = "protocol/src/prompt.ts:415";
  const installedBlock = local(path, ['installedBlock']);
  compare(path, "<installed_types>a</installed_types>",
    prompt => /<installed_types>[\s\S]*?<\/installed_types>/.exec(prompt)?.[0],
    prompt => installedBlock(prompt, 'installed_types'));
}

{
  const path = "protocol/src/prompt.ts:396";
  const ANSWER_IN_CONVERSATION = 'reply';
  const answerInConversation = local(path, ['answerInConversation'], { ANSWER_IN_CONVERSATION });
  compare(path, "- Answer each comment in its thread xyz\n</comments>",
    named => named.replace(/- Answer each comment in its thread[\s\S]*?(?=\n<\/comments>)/, ANSWER_IN_CONVERSATION),
    named => answerInConversation(named));
}
pattern("protocol/src/skill.ts:850", "  name:  text", /^[ \t]+([A-Za-z0-9_-]+):\s*(.*)$/, /^[ \t]+([A-Za-z0-9_-]+):\s*(?!\s)(.*)$/);
pattern("protocol/src/skill.ts:844", "name:  text", /^([A-Za-z0-9_-]+):\s*(.*)$/, /^([A-Za-z0-9_-]+):\s*(?!\s)(.*)$/);

{
  const path = "protocol/src/skill.ts:822";
  compare(path, "abc  ",
    body => body.replace(/\s+$/, ''),
    body => body.trimEnd());
}
pattern("protocol/src/template.ts:313", "{{ # abc }}", /\{\{\s*[#^/]?\s*([A-Za-z0-9_-]+)\s*\}\}/g, /\{\{\s*(?:[#^/]\s*)?([A-Za-z0-9_-]+)\s*\}\}/g);

{
  const path = "server-sdk/src/connectors/connectors.ts:77";
  const expandVariables = local(path, ['expandVariables']);
  const env = { x: 'abc' };
  compare(path, "${a:-fallback}",
    text => text.replace(/\$\{([A-Za-z_][A-Za-z0-9_]*)(?::-([^}]*))?\}/g, (_match, name, fallback) => env[name] ?? fallback ?? ''),
    text => expandVariables(text, env));
}

{
  const path = "server-sdk/src/sharing.ts:714";
  compare(path, "<head foo>",
    html => html.search(/<head(\s[^>]*)?>/i),
    html => html.slice(0, html.lastIndexOf('>') + 1).search(/<head(\s[^>]*)?>/i));
}
pattern("sheets-core/src/agent/cells.ts:250", "($ 1,230.00)", /^[-+(]?\s*[$€£¥]?\s*[-+]?(\d[\d,]*\.?\d*|\.\d+)(e[-+]?\d+)?\s*%?\)?$/i, /^[-+(]?\s*(?:[$€£¥]\s*)?[-+]?(\d[\d,]*(?:\.\d*)?|\.\d+)(e[-+]?\d+)?\s*%?\)?$/i);

{
  const path = "sheets-core/src/agent/cells.ts:133";
  compare(path, "  abc  ",
    text => /\s*$/.exec(text.slice(/^\s*/.exec(text)[0].length))[0],
    text => text.slice(Math.max(/^\s*/.exec(text)[0].length, text.trimEnd().length)));
}
pattern("sheets-core/src/agent/xlsx.ts:65", ".. a. ", /^[\s.]+|[\s.]+$/gu, /^[\s.]+|(?<![\s.])[\s.]+$/gu);

{
  const path = "slides-core/src/charts/scale.ts:165";
  const formatWords = local(path, ['formatWords']);
  compare(path, "[red]0.0",
    text => text.replace(/"[^"]*"|\[[^\]]*\]|\\.|[_*]./g, ' '),
    text => formatWords(text));
}
pattern("slides-core/src/css/color.ts:105", "10deg", /^([+-]?(?:\d+\.?\d*|\.\d+))(deg|turn|rad|grad)?$/i, /^([+-]?(?:\d+(?:\.\d*)?|\.\d+))(deg|turn|rad|grad)?$/i);
pattern("slides-core/src/css/properties.ts:337", "bold 12px   Arial", /^((?:(?:italic|normal|bold|[1-9]00)\s+)*)([\d.]+(?:px|pt)?)(?:\s*\/\s*([\d.]+(?:px|%)?))?\s+(.+)$/i, /^((?:(?:italic|normal|bold|[1-9]00)\s+)*)([\d.]+(?:px|pt)?)(?:\s*\/\s*([\d.]+(?:px|%)?))?\s+(\S[\s\S]*)$/i,
  (re, s) => result(re.exec(s.trim())),
  (re, s) => {
    const match = re.exec(s.trim());
    return match && /[\r\n\u2028\u2029]/.test(match[4]) ? null : result(match);
  });
pattern("slides-core/src/css/values.ts:699", "rotate(10)", /([a-z-]+)\(([^)]*)\)/gi, /(?<![a-z-])([a-z-]+)\(([^)]*)\)/gi, run, functions);
pattern("slides-core/src/css/values.ts:592", "rotate(10)", /([a-zA-Z]+)\(([^)]*)\)/g, /(?<![a-zA-Z])([a-zA-Z]+)\(([^)]*)\)/g, run, functions);
pattern("slides-core/src/css/values.ts:423", "url( abc  ) center", /^url\(\s*(['"]?)([^'")]+)\1\s*\)\s*(.*)$/i, /^url\(\s*(?=\S|\s\))(['"]?)([^'")]+)(?=['")])\1\s*\)\s*(?!\s)(.*)$/i);

{
  const path = "slides-core/src/design-colors.ts:36";
  const withoutLiterals = local(path, ['withoutLiterals'], { quoteReader });
  compare(path, "url(abc) /*xx*/ \"hi\"",
    css => css.replace(/\/\*[\s\S]*?(?:\*\/|$)|"(?:[^"\\]|\\[\s\S])*"|'(?:[^'\\]|\\[\s\S])*'|\burl\(\s*[^\s"')][^)]*\)/gi, ' '),
    css => withoutLiterals(css));
}

{
  const path = "slides-core/src/source.ts:928";
  const contentTokens = local(path, ['contentTokens'], { quoteReader });
  const content = tokens => Array.from(tokens, m => [m[1] ?? m[2], m[3], m[4]]);
  compare(path, "\"a\" counter(x) attr(y)",
    text => content([...text.matchAll(/"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)'|counter\(\s*([\w-]+)[^)]*\)|attr\(\s*([\w-]+)\s*\)|(\S+)/g)].filter(m => !m[5])),
    text => Array.from(contentTokens(text), m => [m.literal, m.counter, m.attr]));
}
pattern("slides-core/src/source.ts:201", " 12em", /(^|[\s(,*/+-])(-?(?:\d+\.?\d*|\.\d+))(em|rem|vw|vh|vmin|vmax|pt|pc|in|cm|mm|q|ch|ex)\b/gi, /(^|[\s(,*/+-])(-?(?:\d+(?:\.\d*)?|\.\d+))(em|rem|vw|vh|vmin|vmax|pt|pc|in|cm|mm|q|ch|ex)\b/gi);
pattern("slides-core/src/unicode-math.ts:488", "  a ", /^[ \u00a0]+|[ \u00a0]+$/g, /^[ \u00a0]+|(?<![ \u00a0])[ \u00a0]+$/g);

{
  const path = "slides-editor/src/services/theme/walk.ts:41";
  compare(path, "x url(red) a",
    value => value.split(/(url\([^)]*\))/i),
    value => { const end = value.lastIndexOf(')') + 1; const parts = value.slice(0, end).split(/(url\([^)]*\))/i); parts[parts.length - 1] += value.slice(end); return parts; });
}
pattern("type-server/src/db-cli.ts:40", "a////", /^\/+|\/+$/g, /^\/+|(?<!\/)\/+$/g);
pattern("ui/src/color.ts:143", "33%", /^([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)(%|deg|grad|rad|turn)?$/i, /^([+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?)(%|deg|grad|rad|turn)?$/i);
pattern("ui/src/effects.ts:201", "2turn", /^([+-]?(?:\d+\.?\d*|\.\d+))(deg|grad|rad|turn)?$/i, /^([+-]?(?:\d+(?:\.\d*)?|\.\d+))(deg|grad|rad|turn)?$/i);
pattern("ui/src/effects.ts:42", "1.px", /^([+-]?(?:\d+\.?\d*|\.\d+))(px)?$/i, /^([+-]?(?:\d+(?:\.\d*)?|\.\d+))(px)?$/i);
pattern("ui/src/link-card.ts:93", "https://site/a", /^https?:\/\/([^/?#]+)(.*)$/i, /^https?:\/\/([^/?#]+)((?:[/?#].*)?)$/i);
pattern("ui/src/number-entry.ts:119", "111,222", /[1-9][0-9]*,[0-9]{3}(?![0-9])/, /(?<!\d)0*[1-9][0-9]*,[0-9]{3}(?![0-9])/, (re, s) => re.test(s));
pattern("ui/src/svg-motion.ts:34", "a.begin +  2s", /^((?:\\.|[^.\s\\])+)\.(beginEvent|endEvent|begin|end|repeatEvent|repeat\(\s*\d+\s*\))(?:\s*[+-]\s*(.*))?$/, /^((?:\\.|[^.\s\\])+)\.(beginEvent|endEvent|begin|end|repeatEvent|repeat\(\s*\d+\s*\))(?:\s*[+-]\s*(?!\s)(.*))?$/);
pattern("whiteboard-core/src/drawn-svg/look-marks.ts:214", "1  ,  2 -3", /\s*,\s*|\s+|(?=-)/, /\s+(?:,\s*)?|,\s*|(?=-)/, (re, s) => s.split(re));

{
  const path = "whiteboard-core/src/drawn-svg/vetting.ts:248";
  compare(path, "<svg xmlns=",
    svg => /<svg[^>]*\sxmlns=/.test(svg),
    svg => svg.split('>').some((piece) => { const start = piece.indexOf('<svg'); return start >= 0 && /\sxmlns=/.test(piece.slice(start)); }));
}
pattern("whiteboard-core/src/drawn-svg/viewport.ts:37", "1   , 2", /[ \t\r\n\f]*,[ \t\r\n\f]*/g, /,/g, (re, s) => s.replace(re, " ").split(/[ \t\r\n\f]+/));

{
  const path = "whiteboard-core/src/geometry.ts:381";
  const linkLabels = local(path, ['linkLabels']);
  compare(path, "[a[b](x) x",
    text => text.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1'),
    text => linkLabels(text));
}

{
  const path = "whiteboard-core/src/geometry.ts:121";
  const linkLabels = local(path, ['linkLabels']);
  compare(path, "[a[b](x) x",
    text => text.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1'),
    text => linkLabels(text));
}

{
  const path = "whiteboard-core/src/drawn-svg/refill.ts:65";
  const SHAPE_TAG = /<(path|rect|circle|ellipse|line|polyline|polygon)(?=[\s/>])[^>]*>/g;
  const shapeTags = local(path, ['shapeTags'], { SHAPE_TAG });
  compare(path, '<!-- <rect/> --><path d="x"/>',
    svg => ranges(svg.replace(/<!--[\s\S]*?-->/g, comment => ' '.repeat(comment.length)).matchAll(SHAPE_TAG)),
    svg => ranges(shapeTags(svg)));
}
