// When ProjectDesk uses its phone-app design: only when it was opened from
// the home-screen icon (installed, full screen) on a phone-sized screen. The
// website, in any browser and on any screen, keeps its own design.

/** Below this width an installed app gets the phone design. */
export const APP_MAX_WIDTH = 1024;

export function appModeFrom({ installed, width }: { installed: boolean; width: number }): boolean {
  return installed && width < APP_MAX_WIDTH;
}

/**
 * Previewing the app design in a normal browser: ?app=1 turns it on (and it
 * stays on in that browser), ?app=0 turns it off. null: no change asked.
 */
export function previewChoice(search: string): boolean | null {
  const value = new URLSearchParams(search).get('app');
  if (value === '1') return true;
  if (value === '0') return false;
  return null;
}

/** Asks the assistant to open; the phone app has no floating chat button. */
export const OPEN_ASSISTANT_EVENT = 'projectdesk:open-assistant';
