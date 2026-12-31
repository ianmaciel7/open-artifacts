/** Entry point of the Docs editor page. */

import { loadLanguage } from './i18n/locale.ts';
import './styles.css';

const root = document.getElementById('root');
if (root === null) throw new Error('missing #root');

await loadLanguage();
const { render } = await import('./render.tsx');
render(root);
