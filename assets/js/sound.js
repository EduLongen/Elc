// The sound of blocks landing: soft keyboard clicks, made here rather than loaded.
import { makeClick } from "./logic/click.js";
import { makeRattle } from "./logic/rattle.js";

const VOLUME = 0.6;
const KINDS = 10; // different clicks to pick from
const REST = 8000; // milliseconds without a click before audio is switched off

export function makeSound() {
  const rattle = makeRattle();
  const clicks = [];
  let audio = null;
  let resting = 0;

  function stayAwake() {
    clearTimeout(resting);
    resting = setTimeout(() => audio.suspend(), REST);
  }

  const sound = {
    on: true,
    /** Browsers only start sound during a click or a key press, so call this in one. */
    async start() {
      if (!sound.on) return;
      if (!audio) {
        audio = new AudioContext();
        for (let i = 0; i < KINDS; i++) {
          const samples = makeClick(audio.sampleRate);
          clicks.push(audio.createBuffer(1, samples.length, audio.sampleRate));
          clicks[i].copyToChannel(samples, 0);
        }
      }
      stayAwake();
      await audio.resume();
    },
    /** Takes this frame's landings: {speed, pitch, x}, with x from -1 (left) to 1. */
    play(landings) {
      if (!sound.on || audio?.state !== "running") return;
      const heard = rattle(landings, audio.currentTime);
      if (!heard) return;
      stayAwake();
      const click = new AudioBufferSourceNode(audio, {
        buffer: clicks[Math.floor(Math.random() * KINDS)],
        playbackRate: heard.pitch * (0.95 + Math.random() * 0.1),
      });
      click
        .connect(new BiquadFilterNode(audio, { type: "lowpass", Q: 0.5, frequency: 2200 + 6000 * heard.level }))
        .connect(new StereoPannerNode(audio, { pan: heard.x * 0.5 }))
        .connect(new GainNode(audio, { gain: VOLUME * heard.level }))
        .connect(audio.destination);
      click.start();
    },
  };
  return sound;
}
