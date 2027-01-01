/** Entry point of the Shell page (`/a/<id>`); the daemon injects the boot as `window.__OPEN_HANDOFF_BOOT__`. */

import { lazy, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Toaster, TooltipProvider } from '@openhandoff/ui';
import { keepSaidLanguage } from '../lib/host-language.ts';
import { locale } from '../lib/i18n.ts';
import { registerPwaServiceWorker } from '../lib/pwa.ts';
import { loadBoot } from './actions.ts';
import { App } from './App.tsx';
import { BOOT_GLOBAL } from './preboot.ts';
import '../styles.css';

// Dev server, or a local build with VITE_AGENTATION=1: mark an element and copy it to the agent.
// Agentation is PolyForm Shield, so a normal build leaves it out.
const Agentation = import.meta.env.DEV || import.meta.env.VITE_AGENTATION
  ? lazy(() => import('agentation').then((m) => ({ default: m.Agentation })))
  : null;

document.documentElement.lang = locale;
keepSaidLanguage();
const initialBoot = (window as Window & { [BOOT_GLOBAL]?: { typeServer?: unknown } | null })[BOOT_GLOBAL];
registerPwaServiceWorker({ disabled: Boolean(initialBoot?.typeServer) });
void loadBoot();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <TooltipProvider>
      <Toaster>
        <App />
      </Toaster>
      {Agentation && <Agentation />}
    </TooltipProvider>
  </StrictMode>,
);
