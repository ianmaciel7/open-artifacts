/** Entry point of the Design editor page. */

import { prepareBrowser } from '@openhandoff/dc';
import { loadWithTaskQueue } from './lib/render-tasks.ts';
import { loadLanguage } from './i18n/locale.ts';

// Some control descriptions are built as their modules load.
prepareBrowser();
await loadLanguage();
await loadWithTaskQueue(() => import('./render.tsx'));
