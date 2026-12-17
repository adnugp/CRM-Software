import { useSyncExternalStore } from 'react';
import { appModeFrom, previewChoice } from '@/lib/app-mode';

// Whether the phone-app design is on (see src/lib/app-mode.ts). One shared
// value for every component; it follows screen rotation and resizing.

const PREVIEW_KEY = 'projectdesk.appPreview';
const FONT_ID = 'projectdesk-app-font';

function readPreview(): boolean {
  try {
    const choice = previewChoice(window.location.search);
    if (choice === true) localStorage.setItem(PREVIEW_KEY, '1');
    if (choice === false) localStorage.removeItem(PREVIEW_KEY);
    return localStorage.getItem(PREVIEW_KEY) === '1';
  } catch {
    return false;
  }
}

function installed(): boolean {
  const iosStandalone = (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return iosStandalone || window.matchMedia('(display-mode: standalone)').matches || readPreview();
}

function compute(): boolean {
  return appModeFrom({ installed: installed(), width: window.innerWidth });
}

/** The app design's font and colours hang off this class (src/index.css). */
function applyToPage(on: boolean) {
  document.documentElement.classList.toggle('app-mode', on);
  // Let the app reach under the phone's notch and home bar (it pads for them);
  // the website keeps the browser's default.
  const viewport = document.querySelector('meta[name=viewport]');
  if (viewport) {
    const base = (viewport.getAttribute('content') || '').replace(/,\s*viewport-fit=cover/, '');
    viewport.setAttribute('content', on ? `${base}, viewport-fit=cover` : base);
  }
  if (on && !document.getElementById(FONT_ID)) {
    const link = document.createElement('link');
    link.id = FONT_ID;
    link.rel = 'stylesheet';
    link.href = 'https://fonts.googleapis.com/css2?family=Barlow:wght@400;500;600&family=Barlow+Condensed:wght@500;600;700&display=swap';
    document.head.appendChild(link);
  }
}

let current = typeof window === 'undefined' ? false : compute();
if (typeof window !== 'undefined') applyToPage(current);

function subscribe(onChange: () => void) {
  const update = () => {
    const next = compute();
    if (next !== current) {
      current = next;
      applyToPage(next);
      onChange();
    }
  };
  const standalone = window.matchMedia('(display-mode: standalone)');
  window.addEventListener('resize', update);
  standalone.addEventListener('change', update);
  return () => {
    window.removeEventListener('resize', update);
    standalone.removeEventListener('change', update);
  };
}

export function useAppMode(): boolean {
  return useSyncExternalStore(subscribe, () => current, () => false);
}

/** For code outside React (e.g. deciding whether a guide opens by itself). */
export const isAppMode = () => current;
