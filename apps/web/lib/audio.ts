// Sounds are generated in the browser, so there are no audio files to download.
// Browsers keep sound off until the page is touched once, so one shared context is unlocked on the first tap.

export const SOUND_STATE_EVENT = 'nitsuh_sound_state';

const MIN_GAP_MS = 700; // alerts arriving together ring once instead of on top of each other
const MAX_LATE_MS = 1500; // a sound held back by the browser is dropped rather than played late

let context: AudioContext | null = null;
let lastPlayedAt = 0;
let alarmUntil = 0;

function getContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!context) {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return null;
    const created: AudioContext = new AudioCtx();
    created.onstatechange = () => window.dispatchEvent(new CustomEvent(SOUND_STATE_EVENT));
    context = created;
  }
  return context;
}

/** True while the browser is holding sound back until someone touches the page. */
export function isSoundBlocked(): boolean {
  try {
    const ctx = getContext();
    return !!ctx && ctx.state !== 'running';
  } catch (e) {
    return false;
  }
}

/** Turns sound on at the first tap or key press, and again if the phone pauses it later. */
export function unlockSoundOnTouch(): () => void {
  const unlock = () => {
    try {
      const ctx = getContext();
      if (ctx && ctx.state !== 'running') ctx.resume().catch(() => {});
    } catch (e) {}
  };
  const events = ['pointerdown', 'touchend', 'click', 'keydown'];
  events.forEach((name) => window.addEventListener(name, unlock, true));
  return () => events.forEach((name) => window.removeEventListener(name, unlock, true));
}

interface Tone {
  frequency: number;
  start: number;
  length: number;
}

function play(tones: Tone[], type: OscillatorType, volume: number) {
  try {
    const ctx = getContext();
    if (!ctx) return;
    const requestedAt = Date.now();

    const ring = () => {
      const at = Date.now();
      if (at - requestedAt > MAX_LATE_MS || at - lastPlayedAt < MIN_GAP_MS) return;
      lastPlayedAt = at;
      tones.forEach(({ frequency, start, length }) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const from = ctx.currentTime + start;
        osc.type = type;
        osc.frequency.setValueAtTime(frequency, from);
        gain.gain.setValueAtTime(volume, from);
        gain.gain.exponentialRampToValueAtTime(0.001, from + length);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(from);
        osc.stop(from + length);
      });
    };

    if (ctx.state === 'running') ring();
    else ctx.resume().then(ring).catch(() => {});
  } catch (e) {}
}

/** New order or slip: two rising notes, played twice. */
export function playSlipChime() {
  play(
    [0, 0.5].flatMap((at) => [
      { frequency: 587.33, start: at, length: 0.15 },
      { frequency: 880, start: at + 0.12, length: 0.35 },
    ]),
    'sine',
    0.5,
  );
}

export const playKitchenChime = playSlipChime;

const ALARM_SECONDS = 2.6;

/**
 * New kitchen order: a hard, high two-tone ring at full volume for about 2.6 seconds.
 * The pitch is where small tablet speakers are loudest and where it stands out over fans and frying.
 */
export function playKitchenAlarm() {
  try {
    const ctx = getContext();
    if (!ctx) return;
    const requestedAt = Date.now();

    const ring = () => {
      const at = Date.now();
      if (at - requestedAt > MAX_LATE_MS || at < alarmUntil) return;
      alarmUntil = at + ALARM_SECONDS * 1000;
      lastPlayedAt = alarmUntil; // quieter sounds wait until the alarm is over

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const from = ctx.currentTime;
      osc.type = 'square';
      gain.gain.setValueAtTime(0, from);
      // Three rings of eight quick notes, with a short pause between them
      for (let burst = 0; burst < 3; burst++) {
        const start = from + burst * 0.9;
        for (let note = 0; note < 8; note++) {
          osc.frequency.setValueAtTime(note % 2 ? 2637 : 2093, start + note * 0.08);
        }
        gain.gain.setValueAtTime(0.9, start);
        gain.gain.setValueAtTime(0.9, start + 0.62);
        gain.gain.linearRampToValueAtTime(0, start + 0.66);
      }
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(from);
      osc.stop(from + ALARM_SECONDS);
    };

    if (ctx.state === 'running') ring();
    else ctx.resume().then(ring).catch(() => {});
  } catch (e) {}
}

/** Order ready: four quick rising notes. */
export function playReadyChime() {
  play(
    [523.25, 659.25, 783.99, 1046.5].map((frequency, i) => ({ frequency, start: i * 0.1, length: 0.4 })),
    'triangle',
    0.4,
  );
}

/** Stock, transfer, waste and any other alert: two falling notes, played twice. */
export function playAlertChime() {
  play(
    [0, 0.55].flatMap((at) => [
      { frequency: 783.99, start: at, length: 0.2 },
      { frequency: 523.25, start: at + 0.18, length: 0.3 },
    ]),
    'triangle',
    0.4,
  );
}

export function playPaymentChime() {
  play(
    [
      { frequency: 523.25, start: 0, length: 0.15 },
      { frequency: 1046.5, start: 0.1, length: 0.3 },
    ],
    'sine',
    0.3,
  );
}
