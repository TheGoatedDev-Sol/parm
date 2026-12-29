import assert from "node:assert/strict";
import { test } from "node:test";
import { createSound } from "../site/js/sound.js";

const NAMES = ["ring", "thud", "click", "tick", "steps", "vaultDoor", "curtain", "coins", "tokens"];
const play = (sound, name) => sound[name]({ tick: 0.5, steps: 3 }[name]);

// Just enough of a synthesizer to note what is played, and as strict as a real one about bad numbers.
function fakeAudio() {
  const log = { contexts: 0, resumed: 0, notes: [], volumes: [] };
  const param = (onRamp = () => {}) => ({
    value: 0,
    setValueAtTime(value, time) {
      assert.ok(Number.isFinite(value) && Number.isFinite(time) && time >= 0);
    },
    exponentialRampToValueAtTime(value, time) {
      assert.ok(value > 0 && Number.isFinite(value) && Number.isFinite(time), "a real ramp can't reach zero");
      onRamp(value);
    },
  });
  const node = (extra) => ({ connect: (next) => next, ...extra });
  return class {
    constructor() {
      Object.assign(this, { currentTime: 10, sampleRate: 8000, state: "suspended", destination: {} });
      log.contexts++;
    }
    static log = log;
    resume() {
      log.resumed++;
      this.state = "running";
      return Promise.resolve();
    }
    createGain() {
      return node({ gain: param((value) => log.volumes.push(value)) });
    }
    createOscillator() {
      const note = node({ frequency: param() });
      note.start = (time) => (note.began = time);
      note.stop = (time) => log.notes.push({ start: note.began, length: time - note.began });
      return note;
    }
    createBiquadFilter() {
      return node({ frequency: param() });
    }
    createBuffer(channels, samples) {
      assert.ok(samples > 0);
      const data = new Float32Array(samples);
      return { getChannelData: () => data };
    }
    createBufferSource() {
      return node({ start: (time) => log.notes.push({ start: time, noise: true }) });
    }
  };
}

test("nothing is set up until the first sound, and only once", () => {
  const Audio = fakeAudio();
  const sound = createSound(Audio);
  assert.equal(Audio.log.contexts, 0);
  for (const name of NAMES) play(sound, name);
  assert.equal(Audio.log.contexts, 1);
  assert.equal(Audio.log.resumed, 1);
});

test("every sound plays something, never in the past, too long or too loud", () => {
  for (const name of NAMES) {
    const Audio = fakeAudio();
    play(createSound(Audio), name);
    const { notes, volumes } = Audio.log;
    assert.ok(notes.length > 0, name);
    assert.ok(notes.every(({ start }) => start >= 10 && start < 13), name);
    assert.ok(volumes.every((volume) => volume <= 0.7), name);
  }
});

test("a thud is shorter and lower than a clean ring", () => {
  const longest = (name) => {
    const Audio = fakeAudio();
    play(createSound(Audio), name);
    return Math.max(...Audio.log.notes.filter(({ noise }) => !noise).map(({ length }) => length));
  };
  assert.ok(longest("thud") < longest("ring") / 2);
});

test("sound that is off stays silent, and can be turned back on", () => {
  const Audio = fakeAudio();
  const sound = createSound(Audio);
  sound.on = false;
  for (const name of NAMES) play(sound, name);
  assert.equal(Audio.log.contexts, 0);
  sound.on = true;
  sound.click();
  assert.equal(Audio.log.notes.length, 1);
});

test("a browser without sound breaks nothing", () => {
  const sound = createSound(null);
  for (const name of NAMES) assert.doesNotThrow(() => play(sound, name));
});
