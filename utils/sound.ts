import { useSyncExternalStore } from 'react';
import { play, setEnabled, start, unlock, type Handle, type PlayOptions } from '@anaarsonist/ruido';

/**
 * Interaction sounds, synthesized live with ruido (Web Audio, no files).
 * ruido stores nothing, so the on/off preference lives here, next to the
 * theme preference, and every cue goes through these helpers so a muted
 * app never touches the audio engine.
 */

const SOUND_KEY = 'chromaforge_sound';

const readSoundPreference = (): boolean => {
  try {
    const raw = localStorage.getItem(SOUND_KEY);
    if (raw === 'off') return false;
    if (raw === 'on') return true;
  } catch {
    /* ignore */
  }
  // Default on, unless the visitor asked the OS for less motion/feedback.
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return false;
  return true;
};

let enabled = typeof window === 'undefined' ? false : readSoundPreference();
setEnabled(enabled);

const listeners = new Set<() => void>();

export const isSoundOn = () => enabled;

export const setSoundOn = (next: boolean) => {
  enabled = next;
  setEnabled(next);
  try {
    localStorage.setItem(SOUND_KEY, next ? 'on' : 'off');
  } catch {
    /* ignore */
  }
  if (next) {
    // Called from the toggle's click, so the browser lets audio start now.
    void unlock().then(() => play('toggle'));
  }
  listeners.forEach((listener) => listener());
};

export function useSoundPreference() {
  const on = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => enabled,
    () => false,
  );
  return { on, setOn: setSoundOn, toggle: () => setSoundOn(!enabled) };
}

export type Cue = 'tap' | 'select' | 'toggle' | 'open' | 'close' | 'type' | 'notify' | 'success' | 'warning' | 'error';

export const sound = (cue: Cue, options?: PlayOptions) => {
  if (!enabled) return;
  play(cue, options);
};

const NOOP: Handle = { playing: false, release() {}, stop() {} };

/** Holds the loading cue until the returned handle is released. */
export const soundHold = (): Handle => (enabled ? start('loading', { emphasis: 'subtle' }) : NOOP);

/**
 * A soft tap on every button press, delegated from the document so no
 * component has to opt in. Elements that already play a more specific
 * cue (or that should stay silent) carry data-sound="off".
 */
export function installTapSounds() {
  if (typeof document === 'undefined') return () => {};
  const onClick = (event: MouseEvent) => {
    if (!enabled) return;
    const target = event.target as Element | null;
    const el = target?.closest?.('button, [role="button"], [role^="menuitem"], [role="tab"], [role="switch"], a[href]');
    if (!el || el.closest('[data-sound="off"]')) return;
    if ((el as HTMLButtonElement).disabled || el.getAttribute('aria-disabled') === 'true') return;
    const role = el.getAttribute('role');
    if (role === 'switch' || role === 'menuitemcheckbox' || role === 'menuitemradio' || role === 'tab') {
      play('select', { emphasis: 'subtle' });
    } else {
      play('tap', { emphasis: 'subtle' });
    }
  };
  document.addEventListener('click', onClick, true);
  return () => document.removeEventListener('click', onClick, true);
}
