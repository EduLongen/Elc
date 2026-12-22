// One key press of a soft mechanical keyboard, as samples.
//
// Two parts: a small tick as the switch closes, then the rounder "thock" of the
// key reaching the bottom, a few notes that ring very briefly in its case.

const LENGTH = 0.11; // seconds
const THOCK = 0.005; // when the key reaches the bottom
const NOTES = [
  // pitch in Hz, loudness, seconds to fade
  [210, 0.35, 0.016],
  [430, 0.9, 0.012],
  [910, 0.75, 0.007],
  [1720, 0.6, 0.0045],
];

export function makeClick(rate, random = Math.random) {
  const samples = new Float32Array(Math.round(LENGTH * rate));
  const vary = (amount) => 1 + (random() * 2 - 1) * amount;

  const tune = vary(0.07);
  for (const [pitch, loud, fade] of NOTES) {
    const turn = 2 * Math.PI * pitch * tune * vary(0.03);
    const level = loud * vary(0.15);
    for (let i = Math.ceil(THOCK * rate); i < samples.length; i++) {
      const t = i / rate - THOCK;
      samples[i] += level * Math.sin(turn * t) * Math.exp(-t / fade);
    }
  }

  // The tick and the touch of the key are soft noise: hiss with its top and
  // bottom taken off.
  const top = 1 - Math.exp((-2 * Math.PI * 5200) / rate);
  const bottom = 1 - Math.exp((-2 * Math.PI * 1500) / rate);
  let smooth = 0;
  let slow = 0;
  for (let i = 0; i < samples.length; i++) {
    const t = i / rate;
    smooth += top * (random() * 2 - 1 - smooth);
    slow += bottom * (smooth - slow);
    const tick = 1.6 * Math.min(1, t / 0.0006) * Math.exp(-t / 0.0014);
    const touch = t < THOCK ? 0 : 2.4 * Math.min(1, (t - THOCK) / 0.0006) * Math.exp(-(t - THOCK) / 0.0028);
    samples[i] += (smooth - slow) * (tick + touch);
  }

  let peak = 0;
  for (const v of samples) peak = Math.max(peak, Math.abs(v));
  const fadeOut = 0.02 * rate;
  return samples.map((v, i) => (0.98 * v * Math.min(1, (samples.length - 1 - i) / fadeOut)) / peak);
}
