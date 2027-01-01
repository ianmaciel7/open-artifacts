/** Entry point of the Shell page (`/a/<id>`); the daemon injects the boot as `window.__OPEN_HANDOFF_BOOT__`. */

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Toaster, TooltipProvider } from '@openhandoff/ui';
import { keepSaidLanguage } from '../lib/host-language.ts';
import { locale } from '../lib/i18n.ts';
import { registerPwaServiceWorker } from '../lib/pwa.ts';
import { loadBoot } from './actions.ts';
import { App } from './App.tsx';
import { BOOT_GLOBAL } from './preboot.ts';
import '../styles.css';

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
    </TooltipProvider>
  </StrictMode>,
);
