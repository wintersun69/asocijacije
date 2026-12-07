// Zvukovi generisani Web Audio API-jem (bez eksternih fajlova -> radi 100% offline)
let ctx = null;
let enabled = true;

export function setSoundEnabled(v) {
  enabled = !!v;
}

// Mora se pozvati iz korisničkog klika (zahtev mobilnih browsera)
export function unlock() {
  try {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') ctx.resume();
  } catch (e) {
    /* ignore */
  }
}

function tone({ f, t = 0, d = 0.15, type = 'sine', v = 0.25, to }) {
  if (!enabled || !ctx) return;
  try {
    const now = ctx.currentTime + t;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, now);
    if (to) o.frequency.exponentialRampToValueAtTime(to, now + d);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(v, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, now + d);
    o.connect(g);
    g.connect(ctx.destination);
    o.start(now);
    o.stop(now + d + 0.03);
  } catch (e) {
    /* ignore */
  }
}

export const sStart = () => {
  tone({ f: 520, d: 0.1, type: 'triangle' });
  tone({ f: 780, t: 0.09, d: 0.16, type: 'triangle' });
};

export const sCorrect = () => {
  tone({ f: 660, d: 0.12, type: 'triangle', v: 0.28 });
  tone({ f: 990, t: 0.1, d: 0.22, type: 'triangle', v: 0.28 });
};

export const sSkip = () => {
  tone({ f: 380, d: 0.16, type: 'square', v: 0.1, to: 190 });
};

export const sTick = (urgent) => {
  tone({ f: urgent ? 1500 : 1050, d: 0.06, type: 'square', v: 0.13 });
};

// Sirena + zvono na kraju poteza
export const sTimeUp = () => {
  for (let i = 0; i < 3; i++) {
    tone({ f: 640, t: i * 0.44, d: 0.22, type: 'sawtooth', v: 0.16, to: 980 });
    tone({ f: 980, t: i * 0.44 + 0.22, d: 0.22, type: 'sawtooth', v: 0.16, to: 640 });
  }
  [880, 1320, 1760, 2217].forEach((f, i) => {
    tone({ f, t: 1.3, d: 1.1 - i * 0.15, type: 'sine', v: 0.22 / (i + 1) + 0.03 });
  });
};

export const sWin = () => {
  [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => {
    tone({ f, t: i * 0.14, d: i === 6 ? 0.7 : 0.18, type: 'triangle', v: 0.26 });
  });
};

export const vibrate = (p) => {
  try {
    if (navigator.vibrate) navigator.vibrate(p);
  } catch (e) {
    /* ignore */
  }
};
