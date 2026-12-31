/** Entry point of the Whiteboard editor page. */

import './lib/prepare-browser.ts';
import { loadLanguage } from './i18n/locale.ts';

// Controls include static menu and accessibility labels. Load them after the dictionary.
await loadLanguage();
await import('./mount.tsx');
