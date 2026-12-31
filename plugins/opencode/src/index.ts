/**
 * The OpenCode 2 plugin `opencode-open-handoff`: OpenCode loads its default export, a plain `{ id, setup }` object
 * (no import of `@opencode/plugin` is needed). See `plugin.ts`.
 */
import { openHandoff } from './plugin.ts';

export { openHandoff, type OpenHandoffOpenCodeOptions } from './plugin.ts';

export default openHandoff();
