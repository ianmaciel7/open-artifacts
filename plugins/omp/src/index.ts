/**
 * The OMP extension `omp-open-handoff` loads (`package.json` → `omp.extensions`). See `extension.ts`.
 */
import { openHandoff } from './extension.ts';

export { openHandoff, type OpenHandoffOmpOptions } from './extension.ts';

export default openHandoff();
