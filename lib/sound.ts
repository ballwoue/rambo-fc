"use client";

const SOUND_STORAGE_KEY = "rambo_fc_sound_muted";

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new AudioCtx();
  }
  if (sharedAudioCtx.state === "suspended") {
    void sharedAudioCtx.resume();
  }
  return sharedAudioCtx;
}

export function isSoundMuted(): boolean {
  if (typeof window === "undefined") return false;
  return window.localStorage.getItem(SOUND_STORAGE_KEY) === "true";
}

export function setSoundMuted(muted: boolean): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(SOUND_STORAGE_KEY, muted ? "true" : "false");
}

/**
 * Suara pop/klik halus saat berpindah tab atau membuka modal/lightbox.
 */
export function playPopSound(): void {
  if (isSoundMuted()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = "sine";
  osc.frequency.setValueAtTime(520, now);
  osc.frequency.exponentialRampToValueAtTime(780, now + 0.055);

  gain.gain.setValueAtTime(0.06, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + 0.07);
}

/**
 * Suara notifikasi sukses halus saat menyimpan data atau mengunggah foto.
 */
export function playSuccessSound(): void {
  if (isSoundMuted()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const notes = [587.33, 880]; // D5 -> A5

  notes.forEach((freq, idx) => {
    const start = now + idx * 0.085;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = "triangle";
    osc.frequency.setValueAtTime(freq, start);

    gain.gain.setValueAtTime(0.07, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.14);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(start);
    osc.stop(start + 0.15);
  });
}

/**
 * Suara peluit wasit / sorak singkat yang halus saat pembayaran Lunas.
 */
export function playWhistleSound(): void {
  if (isSoundMuted()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const bursts = [
    { start: 0, duration: 0.11, freqStart: 2450, freqEnd: 2650 },
    { start: 0.14, duration: 0.2, freqStart: 2550, freqEnd: 2380 },
  ];

  bursts.forEach((b) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(b.freqStart, now + b.start);
    osc.frequency.linearRampToValueAtTime(
      b.freqEnd,
      now + b.start + b.duration
    );

    gain.gain.setValueAtTime(0.001, now + b.start);
    gain.gain.linearRampToValueAtTime(0.055, now + b.start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + b.start + b.duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now + b.start);
    osc.stop(now + b.start + b.duration + 0.01);
  });
}
