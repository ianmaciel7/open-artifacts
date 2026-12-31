/** What a prompt hook says when the message is the `/open-handoff` command: an app may send it to the model as typed. */
import { tempDir } from './helpers.ts';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { TYPED_COMMAND, typedCommandNote } from '../src/typed-command.ts';

test('only for a message that begins with the command and says what to make it with', () => {
  for (const prompt of ['/open-handoff translate 把这句话翻成英文', '  /open-handoff slides-pitch@team a deck', '/open-handoff:open-handoff docs a memo', '$open-handoff slides owls', '/open-handoff\tslides'])
    assert.equal(typedCommandNote({ prompt }), TYPED_COMMAND, prompt);
  for (const prompt of ['What does /open-handoff slides do?', '/open-handoff', '/open-handoff ', '/open-handoff new-template a report', '/open-handoff-dev slides', '/srv/open-handoff slides', 'Hello', ''])
    assert.equal(typedCommandNote({ prompt }), null, prompt);
  assert.equal(typedCommandNote({}), null);
  assert.equal(typedCommandNote({ prompt: 5 }), null);
});

test('the hook says it in the app’s own format, with no daemon running and without starting one', () => {
  const home = tempDir('open-handoff-typed-');
  const run = (harness: string, event: string, input: object): string =>
    spawnSync(process.execPath, [fileURLToPath(new URL('../src/bin/open-handoff.ts', import.meta.url)), 'hook', event, '--harness', harness], {
      input: JSON.stringify(input),
      encoding: 'utf8',
      env: { ...process.env, OPEN_HANDOFF_HOME: home },
    }).stdout;
  const prompt = '/open-handoff translate 你好';
  assert.deepEqual(JSON.parse(run('claude-code', 'UserPromptSubmit', { session_id: 's', prompt })), { hookSpecificOutput: { hookEventName: 'UserPromptSubmit', additionalContext: TYPED_COMMAND } });
  assert.deepEqual(JSON.parse(run('copilot', 'userPromptTransformed', { sessionId: 's', prompt, transformedPrompt: `now\n\n${prompt}` })), { modifiedTransformedPrompt: `now\n\n${prompt}\n\n${TYPED_COMMAND}` });
  assert.equal(run('claude-code', 'UserPromptSubmit', { session_id: 's', prompt: 'Hello' }), '');
});
