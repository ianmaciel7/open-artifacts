import assert from 'node:assert/strict';
import { it } from 'node:test';
import { checkDesignProject, normalizeCanvas, serializeCanvas } from '../src/index.ts';

function review(body: string, systems: string[] = []) {
  const canvas = normalizeCanvas({ boards: { 'Main.dc.html': { x: 0, y: 0, w: 800, h: 600 } } });
  const files = new Map([
    ['canvas.json', serializeCanvas(canvas)],
    ['Main.dc.html', `<!doctype html>
<html lang="en"><head><title>Main</title><script src="./support.js"></script></head><body>
<x-dc>
${body}
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{"$preview":{"width":800,"height":600}}'>
class Component extends DCLogic {}
</script></body></html>`],
  ]);
  systems.forEach((data, i) => files.set(`ds/theme${i}/tokens.json`, data));
  return checkDesignProject(files).filter(d => d.file === 'Main.dc.html' && d.level === 'warning');
}

it('checks direct text with inherited ink, nearest background and inherited size', () => {
  const warnings = review(`<div style="color:#777;background:#fff">
<span>Small</span><div style="font-size:24px"><span>Large</span>
<span style="background-color:rgb(120,120,120)">Low</span></div>
<p style="color:black">Pass</p></div>`);
  assert.deepEqual(warnings.map(d => d.line), [5, 6]);
  assert.match(warnings[0]!.message, /contrast 4\.48:1.*4\.5:1/);
  assert.match(warnings[1]!.message, /below 3:1/);
  assert.deepEqual(review('<p style="color:#eee">Unknown paper</p><p style="background:white">Unknown ink</p>'), []);
});

it('flags only explicit small target dimensions, once per control', () => {
  const warnings = review(`<button style="width:43.9px;height:30px">Save</button>
<a style="height:12px">Link</a><input style="width:0">
<button style="height:44px;width:2em">OK</button><div style="width:2px"></div>
<input type="hidden" style="width:10px"><button style="min-height:50px;height:20px"></button>`);
  assert.equal(warnings.length, 3);
  for (const warning of warnings) assert.match(warning.message, /44px/);
});

it('unions flat and themed colors across systems and skips incomplete palettes', () => {
  const body = '<div style="color:#abc;background:#000;border-color:#123456;outline-color:#fed"></div>';
  const systems = ['{"color":{"tokens":[{"value":{"day":"#AABBCC","night":"rgb(0 0 0)"}}]}}',
    '{"color":{"tokens":[{"value":"#123456"}]}}'];
  assert.deepEqual(review(body), []);
  const warnings = review(body, systems);
  assert.equal(warnings.length, 1);
  assert.match(warnings[0]!.message, /#fed.*token/);
  assert.deepEqual(review(body, [...systems, '{']), []);
});

it('abstains for unresolved styles, dynamic content and non-rendered markup', () => {
  const target = '<button style="color:#aaa;background:#aaa;height:10px">Hi</button>';
  for (const attr of ['class="theme"', 'style="background:var(--bg)"', 'style="opacity:.5"',
    'style="background-image:url(a.png)"', 'style="background:linear-gradient(red,blue)"', 'style="{{style}}"']) {
    assert.deepEqual(review(`<div ${attr}>${target}</div>`), [], attr);
  }
  for (const html of ['<style>*{color:red}</style>' + target, '<style>p{color:red!important}</style>' + target, target.replace('Hi', '{{label}}'), `<!--${target}-->`]) {
    assert.deepEqual(review(html), [], html);
  }
});

it('bounds review output and counts the remaining warnings', () => {
  const warnings = review('<input style="width:30px">'.repeat(17));
  assert.equal(warnings.length, 6);
  assert.match(warnings.at(-1)!.message, /12 more/);
});

it('still reviews an artboard with the skeleton styles and an installed system', () => {
  const low = '<div style="color:#999;background:#fff"><span>Low</span></div>';
  const skeleton = '<helmet><style>body{margin:0}*{box-sizing:border-box}a{color:#666}a:hover{color:#333}</style><link rel="stylesheet" href="ds/acme/tokens.css"></helmet>';
  assert.equal(review(skeleton + low).length, 1);
  // A sheet may restyle a heading, so it takes nothing from its ancestors.
  assert.deepEqual(review(skeleton + '<div style="color:#999;background:#fff"><h2>Title</h2></div>'), []);
});

it('does not let an alias silence the token check', () => {
  const tokens = '{"color":{"tokens":[{"name":"ink","value":"#112233"},{"name":"text","value":"{ink}"}]}}';
  assert.equal(review('<div style="color:#abcdef"></div>', [tokens]).length, 1);
});
