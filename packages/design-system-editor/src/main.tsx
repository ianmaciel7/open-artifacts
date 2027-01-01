/** Entry point of the Design System page. */

import { loadLanguage } from './i18n/locale.ts';

// Some menu labels are defined when the views are first evaluated.
await loadLanguage();
await import('./render.tsx');
