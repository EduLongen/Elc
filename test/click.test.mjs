import test from "node:test";
import assert from "node:assert/strict";
import { makeClick } from "../assets/js/logic/click.js";

const RATE = 48000;
const seeded = (seed) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const click = (seed = 7) => makeClick(RATE, seeded(seed));
const loudest = (samples) => samples.reduce((most, v) => Math.max(most, Math.abs(v)), 0);

/** Energy near one frequency. */
function energy(samples, hz) {
  let re = 0;
  let im = 0;
  samples.forEach((v, i) => {
    re += v * Math.cos((2 * Math.PI * hz * i) / RATE);
    im += v * Math.sin((2 * Math.PI * hz * i) / RATE);
  });
  return re * re + im * im;
}

test("a click is full volume but never clips", () => {
  for (let seed = 1; seed < 20; seed++) {
    const peak = loudest(click(seed));
    assert.ok(peak <= 1 && peak > 0.95, `seed ${seed}: ${peak}`);
  }
});

test("it starts and ends in silence, so it has no pops", () => {
  const samples = click();
  assert.ok(Math.abs(samples[0]) < 0.01);
  assert.ok(Math.abs(samples.at(-1)) < 0.001);
});

test("it is short: all but over within 60 ms", () => {
  const samples = click();
  assert.ok(samples.length / RATE < 0.15);
  assert.ok(loudest(samples.slice(RATE * 0.06)) < 0.05);
});

test("it is rounded, not harsh: most of it is below 2.5 kHz", () => {
  const samples = click();
  let low = 0;
  let all = 0;
  for (let hz = 100; hz < 16000; hz += 100) {
    const e = energy(samples, hz);
    all += e;
    if (hz < 2500) low += e;
  }
  assert.ok(low / all > 0.75, `${low / all}`);
  assert.ok(low / all < 0.99, "it still needs a little click on top");
});

test("no two clicks are the same", () => {
  assert.notDeepEqual(click(1), click(2));
});
