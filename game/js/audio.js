// audio.js — tiny synthesized sound effects, no audio files.
// One clear job: WebAudio beeps and swooshes. Nothing is loaded over the network.

/** The shared AudioContext, created on the first user gesture. */
let audioCtx = null;

function ctx() {
  if (audioCtx === null) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    audioCtx = new AC();
  }
  if (audioCtx.state === 'suspended') audioCtx.resume();
  return audioCtx;
}

/** One short sine note: frequency, start delay, length, volume. */
function tone(ac, freq, delay, dur, vol, type = 'sine') {
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0, ac.currentTime + delay);
  gain.gain.linearRampToValueAtTime(vol, ac.currentTime + delay + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + delay + dur);
  osc.connect(gain);
  gain.connect(ac.destination);
  osc.start(ac.currentTime + delay);
  osc.stop(ac.currentTime + delay + dur + 0.05);
}

/** A soft noise swoosh, for watering. */
function swoosh(ac) {
  const len = ac.sampleRate * 0.35;
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource();
  src.buffer = buf;
  const filter = ac.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 1200;
  const gain = ac.createGain();
  gain.gain.value = 0.25;
  src.connect(filter);
  filter.connect(gain);
  gain.connect(ac.destination);
  src.start();
}

/** Play one named effect. Muted games stay silent. */
export function playSfx(name, muted) {
  if (muted) return;
  const ac = ctx();
  if (ac === null) return;
  if (name === 'plant') {
    tone(ac, 320, 0, 0.12, 0.2, 'triangle');
    tone(ac, 480, 0.06, 0.12, 0.15, 'triangle');
  } else if (name === 'water') {
    swoosh(ac);
  } else if (name === 'harvest') {
    tone(ac, 523, 0, 0.12, 0.2);
    tone(ac, 659, 0.08, 0.12, 0.2);
    tone(ac, 784, 0.16, 0.18, 0.2);
  } else if (name === 'coin') {
    tone(ac, 988, 0, 0.1, 0.18);
    tone(ac, 1319, 0.07, 0.16, 0.18);
  } else if (name === 'day') {
    tone(ac, 392, 0, 0.2, 0.15, 'triangle');
    tone(ac, 523, 0.15, 0.25, 0.15, 'triangle');
  } else if (name === 'win') {
    tone(ac, 523, 0, 0.15, 0.2);
    tone(ac, 659, 0.12, 0.15, 0.2);
    tone(ac, 784, 0.24, 0.15, 0.2);
    tone(ac, 1047, 0.36, 0.3, 0.22);
  } else if (name === 'error') {
    tone(ac, 160, 0, 0.15, 0.15, 'square');
  } else if (name === 'click') {
    tone(ac, 600, 0, 0.05, 0.1, 'triangle');
  } else if (name === 'clear') {
    tone(ac, 220, 0, 0.12, 0.15, 'triangle');
  }
}
