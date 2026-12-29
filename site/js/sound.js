// Small sounds made on the spot with the browser's own synthesizer, so there are no files to load.
//
// Browsers only allow sound after a click or a key press, so nothing starts until the first sound is asked for.

const QUIET = 0.0001;
const LOUDNESS = 0.5;

/** `Context` is the browser's AudioContext. Without one, every sound is silent and nothing breaks. */
export function createSound(Context = globalThis.AudioContext) {
  let context = null;
  let speaker = null;
  const sound = { on: true };

  function isReady() {
    if (!sound.on || !Context) return false;
    context ??= new Context();
    if (speaker === null) {
      speaker = context.createGain();
      speaker.gain.value = LOUDNESS;
      speaker.connect(context.destination);
    }
    // An iPhone also has an "interrupted" state, after a phone call for example.
    if (context.state !== "running") context.resume().catch(() => {});
    return true;
  }

  // Quickly up to full volume, then fading out until the end.
  function fade(volume, start, length, rise) {
    const node = context.createGain();
    node.gain.setValueAtTime(QUIET, start);
    node.gain.exponentialRampToValueAtTime(volume, start + rise);
    node.gain.exponentialRampToValueAtTime(QUIET, start + length);
    node.connect(speaker);
    return node;
  }

  /** A note that slides from one pitch to another. */
  function tone(from, to, length, volume, { shape = "sine", wait = 0 } = {}) {
    if (!isReady()) return;
    const start = context.currentTime + wait;
    const note = context.createOscillator();
    note.type = shape;
    note.frequency.setValueAtTime(from, start);
    note.frequency.exponentialRampToValueAtTime(to, start + length);
    note.connect(fade(volume, start, length, 0.004));
    note.start(start);
    note.stop(start + length + 0.02);
  }

  /** Soft noise, such as cloth or a footstep. `pitch` is how dark or bright it is. */
  function hiss(length, volume, pitch, { wait = 0, rise = 0.01 } = {}) {
    if (!isReady()) return;
    const start = context.currentTime + wait;
    const samples = Math.floor(context.sampleRate * length);
    const buffer = context.createBuffer(1, samples, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < samples; i++) data[i] = Math.random() * 2 - 1;
    const noise = context.createBufferSource();
    const filter = context.createBiquadFilter();
    noise.buffer = buffer;
    filter.type = "lowpass";
    filter.frequency.value = pitch;
    noise.connect(filter);
    filter.connect(fade(volume, start, length, rise));
    noise.start(start);
  }

  return Object.assign(sound, {
    /** Stops everything that is playing or still to come, such as footsteps after you skip ahead. */
    hush() {
      speaker?.disconnect();
      speaker = null;
    },

    /** The hammer on good cheese: a clean, woody ring. `wait` is how many seconds until it lands. */
    ring(wait = 0) {
      tone(620, 560, 0.45, 0.5, { shape: "triangle", wait });
      tone(1240, 1180, 0.3, 0.18, { wait });
      hiss(0.03, 0.3, 3000, { wait });
    },

    /** The hammer on a crack: low, short and dead. */
    thud(wait = 0) {
      tone(150, 70, 0.14, 0.7, { shape: "triangle", wait });
      hiss(0.09, 0.45, 500, { wait });
    },

    click() {
      tone(900, 500, 0.05, 0.16, { shape: "triangle" });
    },

    /** One notch of a slider, higher the farther along it is, from 0 to 1. */
    tick(along) {
      tone(500 + along * 500, 480 + along * 480, 0.04, 0.09, { shape: "triangle" });
    },

    /** Footsteps, `gap` seconds apart. */
    steps(count, gap = 0.26, delay = 0.08) {
      for (let i = 0; i < count; i++) {
        const wait = delay + i * gap;
        tone(95, 55, 0.11, 0.35, { wait });
        hiss(0.07, 0.1, 900, { wait });
      }
    },

    vaultDoor() {
      tone(180, 90, 0.18, 0.35, { shape: "square" });
      hiss(1.9, 0.35, 220, { wait: 0.4, rise: 0.5 });
      tone(52, 40, 1.8, 0.4, { wait: 0.4 });
    },

    curtain() {
      hiss(0.7, 0.18, 1400, { rise: 0.25 });
    },

    coins(count = 7) {
      for (let i = 0; i < count; i++) tone(1700 + ((i * 377) % 900), 1500, 0.12, 0.1, { wait: i * 0.055 });
    },

    /** Tokens popping up, one after another. */
    tokens() {
      for (let i = 0; i < 20; i++) tone(420 + i * 28, 640 + i * 28, 0.05, 0.07, { wait: i * 0.04 });
    },
  });
}
