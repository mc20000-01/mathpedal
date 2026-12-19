const TAU = Math.PI * 2;
const helperDefs = {
  PI: Math.PI, TAU, E: Math.E, sr: sampleRate,
  sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: Math.asin, acos: Math.acos, atan: Math.atan, atan2: Math.atan2,
  sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh,
  abs: Math.abs, pow: Math.pow, sqrt: Math.sqrt, exp: Math.exp, log: Math.log,
  floor: Math.floor, ceil: Math.ceil, round: Math.round, min: Math.min, max: Math.max, sign: Math.sign, hypot: Math.hypot,
  fract: v => v - Math.floor(v),
  clamp: (v, lo, hi) => Math.min(hi, Math.max(lo, v)),
  mix: (a, b, k) => a + (b - a) * k,
  saw: p => 2 * (p + 0.5 - Math.floor(p + 0.5)) - 1,
  sqr: p => (p - Math.floor(p) < 0.5 ? 1 : -1),
  tri: p => 4 * Math.abs(p + 0.75 - Math.floor(p + 0.75) - 0.5) - 1,
  rnd: () => Math.random() * 2 - 1,
  crush: (v, n) => Math.round(v * n) / n,
  hz: n => 440 * Math.pow(2, (n - 69) / 12)
};
const helperNames = Object.keys(helperDefs);
const helperVals = Object.values(helperDefs);
const argLists = {
  wave: ['p', 't', 'f', 'a', 'b', 'c', 'd'],
  freq: ['f', 't', 'a', 'b', 'c', 'd'],
  amp: ['t', 'r', 'a', 'b', 'c', 'd'],
  fx: ['x', 't', 'y1', 'x1', 'dx', 'dy', 'a', 'b', 'c', 'd']
};
const probes = {
  wave: [0.3, 0.1, 440, 0.5, 0.5, 0.5, 0.5],
  freq: [440, 0.1, 0.5, 0.5, 0.5, 0.5],
  amp: [0.1, 0, 0.5, 0.5, 0.5, 0.5],
  fx: [0.3, 0.1, 0.1, 0.1, () => 0, () => 0, 0.5, 0.5, 0.5, 0.5]
};
const compile = (kind, src) => {
  const make = new Function(...helperNames, 'return function(' + argLists[kind].join(',') + '){return +(' + src + '\n);}');
  const fn = make(...helperVals);
  fn(...probes[kind]);
  return fn;
};

class MathSynth extends AudioWorkletProcessor {
  constructor() {
    super();
    this.len = Math.floor(sampleRate * 2);
    this.time = 0;
    this.master = 0.8;
    this.sustain = false;
    this.voices = [];
    this.inst = {
      wave: p => Math.sin(TAU * p),
      freq: f => f,
      amp: (t, r) => Math.min(1, t * 200) * Math.exp(-r * 8),
      k: [0.5, 0.5, 0.5, 0.5]
    };
    this.pedals = [];
    this.port.onmessage = e => this.onMsg(e.data);
  }

  makePedal(init = {}) {
    const p = { on: !!init.on, fn: null, k: Array.isArray(init.k) ? init.k.slice(0, 4) : [0.5, 0.5, 0.5, 0.5], bx: new Float32Array(this.len), by: new Float32Array(this.len), w: 0, x1: 0, y1: 0 };
    const at = (buf, n) => {
      n = Math.floor(n);
      n = n < 1 ? 1 : n >= this.len ? this.len - 1 : n;
      return buf[(p.w - n + this.len) % this.len];
    };
    p.dx = n => at(p.bx, n);
    p.dy = n => at(p.by, n);
    return p;
  }

  resetPedal(p) {
    p.bx.fill(0);
    p.by.fill(0);
    p.w = 0;
    p.x1 = 0;
    p.y1 = 0;
  }

  onMsg(m) {
    if (m.type === 'expr') {
      try {
        const fn = compile(m.kind, m.src);
        if (m.kind === 'fx') {
          const p = this.pedals[m.index];
          if (p) p.fn = fn;
        } else this.inst[m.kind] = fn;
        this.port.postMessage({ type: 'status', key: m.key, ok: true });
      } catch (e) {
        this.port.postMessage({ type: 'status', key: m.key, ok: false, err: e.message });
      }
    } else if (m.type === 'knobs') {
      if (m.target === 'inst') this.inst.k = m.k;
      else if (this.pedals[m.target]) this.pedals[m.target].k = m.k;
    } else if (m.type === 'pedal') {
      const p = this.pedals[m.i];
      if (!p) return;
      p.on = m.on;
      if (m.on) this.resetPedal(p);
    } else if (m.type === 'addPedal') {
      const p = this.makePedal(m.pedal || {});
      if (m.pedal && m.pedal.src) {
        try { p.fn = compile('fx', m.pedal.src); } catch (e) { p.fn = null; }
      }
      const i = typeof m.index === 'number' ? Math.max(0, Math.min(this.pedals.length, m.index)) : this.pedals.length;
      this.pedals.splice(i, 0, p);
    } else if (m.type === 'removePedal') {
      if (m.index >= 0 && m.index < this.pedals.length) this.pedals.splice(m.index, 1);
    } else if (m.type === 'reorderPedal') {
      const { from, to } = m;
      if (from < 0 || from >= this.pedals.length || to < 0 || to >= this.pedals.length) return;
      const [p] = this.pedals.splice(from, 1);
      this.pedals.splice(to, 0, p);
    } else if (m.type === 'setPedals') {
      this.pedals = (m.pedals || []).map(d => {
        const p = this.makePedal(d);
        if (d.src) {
          try { p.fn = compile('fx', d.src); } catch (e) { p.fn = null; }
        }
        return p;
      });
    } else if (m.type === 'master') {
      this.master = m.v;
    } else if (m.type === 'noteOn') {
      this.voices = this.voices.filter(v => v.id !== m.id);
      this.voices.push({ id: m.id, f: m.f, phase: 0, t: 0, r: 0, held: true, pend: false });
      if (this.voices.length > 16) this.voices.shift();
    } else if (m.type === 'noteOff') {
      const v = this.voices.find(v => v.id === m.id && v.held);
      if (v) {
        if (this.sustain) v.pend = true;
        else v.held = false;
      }
    } else if (m.type === 'sustain') {
      this.sustain = m.on;
      if (!m.on) {
        this.voices.forEach(v => {
          if (v.pend) {
            v.held = false;
            v.pend = false;
          }
        });
      }
    }
  }

  process(inputs, outputs) {
    const l = outputs[0][0];
    const r = outputs[0][1];
    const dt = 1 / sampleRate;
    const { wave, freq, amp, k } = this.inst;
    const ka = k[0], kb = k[1], kc = k[2], kd = k[3];
    const vs = this.voices;
    const ps = this.pedals;
    try {
      for (let n = 0; n < l.length; n++) {
        let s = 0;
        for (let i = vs.length - 1; i >= 0; i--) {
          const v = vs[i];
          const f = freq(v.f, v.t, ka, kb, kc, kd);
          v.phase += f * dt;
          v.phase -= Math.floor(v.phase);
          if (v.phase !== v.phase) v.phase = 0;
          const g = amp(v.t, v.r, ka, kb, kc, kd);
          s += wave(v.phase, v.t, f, ka, kb, kc, kd) * g;
          v.t += dt;
          if (!v.held) {
            v.r += dt;
            if (v.r > 0.02 && (Math.abs(g) < 1e-4 || v.r > 10)) vs.splice(i, 1);
          }
        }
        if (s !== s) s = 0;
        let x = s * 0.35;
        for (let j = 0; j < ps.length; j++) {
          const p = ps[j];
          if (!p.on || !p.fn) continue;
          let y = p.fn(x, this.time, p.y1, p.x1, p.dx, p.dy, p.k[0], p.k[1], p.k[2], p.k[3]);
          if (y !== y) y = 0;
          else if (y > 8) y = 8;
          else if (y < -8) y = -8;
          p.bx[p.w] = x;
          p.by[p.w] = y;
          p.w = (p.w + 1) % p.len;
          p.x1 = x;
          p.y1 = y;
          x = y;
        }
        const o = Math.tanh(x * this.master);
        l[n] = o;
        if (r) r[n] = o;
        this.time += dt;
      }
    } catch (e) {
      this.port.postMessage({ type: 'fatal', err: e.message });
      vs.length = 0;
    }
    return true;
  }
}
registerProcessor('mathSynth', MathSynth);
