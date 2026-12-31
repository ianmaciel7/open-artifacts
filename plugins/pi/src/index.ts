/**
 * The Pi extension `pi-open-handoff` loads (`package.json` → `pi.extensions`). See `extension.ts`.
 */
import { openHandoff } from './extension.ts';

export { openHandoff, type OpenHandoffPiOptions } from './extension.ts';

export default openHandoff();
