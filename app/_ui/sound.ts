"use client";

/** An original rubber-stamp thunk, synthesised on the spot. Off unless asked for. */
let context: AudioContext | null = null;

export const soundOn = () => typeof window !== "undefined" && window.localStorage.getItem("permit:sound") === "on";

export function setSound(on: boolean) {
  window.localStorage.setItem("permit:sound", on ? "on" : "off");
  window.dispatchEvent(new Event("permit:preference"));
  if (on) thunk();
}

export function thunk() {
  if (!soundOn()) return;
  context ??= new AudioContext();
  const at = context.currentTime;
  const tone = context.createOscillator();
  const gain = context.createGain();
  tone.type = "triangle";
  tone.frequency.setValueAtTime(150, at);
  tone.frequency.exponentialRampToValueAtTime(55, at + 0.12);
  gain.gain.setValueAtTime(0.35, at);
  gain.gain.exponentialRampToValueAtTime(0.001, at + 0.18);
  tone.connect(gain).connect(context.destination);
  tone.start(at);
  tone.stop(at + 0.2);
}

/** A heavy switch, then the room winding down. */
export function lightsOut() {
  if (!soundOn()) return;
  context ??= new AudioContext();
  const at = context.currentTime;
  for (const [shape, from, to, start, length, level] of [
    ["square", 900, 120, 0, 0.05, 0.2],
    ["triangle", 220, 40, 0.08, 1.1, 0.3],
  ] as const) {
    const tone = context.createOscillator();
    const gain = context.createGain();
    tone.type = shape;
    tone.frequency.setValueAtTime(from, at + start);
    tone.frequency.exponentialRampToValueAtTime(to, at + start + length);
    gain.gain.setValueAtTime(level, at + start);
    gain.gain.exponentialRampToValueAtTime(0.001, at + start + length);
    tone.connect(gain).connect(context.destination);
    tone.start(at + start);
    tone.stop(at + start + length + 0.02);
  }
}
