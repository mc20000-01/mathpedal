import { instPresets, fxPresets, defaultFxOrder } from './presets.js';

const storeKey = 'mathpedal.patch.v1';

const clone = v => JSON.parse(JSON.stringify(v));

const keyLabel = code => {
  if (!code) return '';
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Key')) return code.slice(3).toLowerCase();
  const map = { Semicolon: ';', Quote: "'", Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Backslash: '\\', Backquote: '`', Comma: ',', Period: '.', Slash: '/' };
  return map[code] || code;
};

const defaultPedal = (name, i) => ({
  id: 'p' + Date.now() + '_' + i + '_' + Math.random().toString(36).slice(2, 7),
  name,
  src: fxPresets[name] || 'x',
  on: false,
  k: [0.5, 0.5, 0.5, 0.5],
  binding: i < 8 ? { code: 'Digit' + (i + 1), label: String(i + 1) } : null,
  mode: 'toggle'
});

export const defaultPatch = () => ({
  oct: 4,
  master: 0.8,
  inst: { ...instPresets.fm, k: [0.5, 0.5, 0.5, 0.5] },
  pedals: defaultFxOrder.map((name, i) => defaultPedal(name, i))
});

export const state = defaultPatch();

const clamp01 = v => Math.max(0, Math.min(1.5, v));
const clampK = k => [0, 1, 2, 3].map(i => {
  const n = Number(k && k[i]);
  return Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 0.5;
});

const normalizePedal = (p, i) => {
  const name = typeof p?.name === 'string' && p.name ? p.name : (fxPresets[p?.name] ? p.name : 'custom');
  const src = typeof p?.src === 'string' ? p.src : (fxPresets[name] || 'x');
  const binding = p?.binding && typeof p.binding.code === 'string'
    ? { code: p.binding.code, label: keyLabel(p.binding.code) }
    : null;
  const mode = p?.mode === 'hold' ? 'hold' : 'toggle';
  return {
    id: typeof p?.id === 'string' ? p.id : 'p' + Date.now() + '_' + i + '_' + Math.random().toString(36).slice(2, 7),
    name,
    src,
    on: !!p?.on,
    k: clampK(p?.k),
    binding,
    mode
  };
};

export const normalizePatch = patch => {
  const base = defaultPatch();
  if (!patch || typeof patch !== 'object') return base;
  const out = {
    oct: Number.isFinite(Number(patch.oct)) ? Math.max(0, Math.min(8, Math.round(Number(patch.oct)))) : base.oct,
    master: Number.isFinite(Number(patch.master)) ? clamp01(Number(patch.master)) : base.master,
    inst: {
      wave: typeof patch.inst?.wave === 'string' ? patch.inst.wave : base.inst.wave,
      freq: typeof patch.inst?.freq === 'string' ? patch.inst.freq : base.inst.freq,
      amp: typeof patch.inst?.amp === 'string' ? patch.inst.amp : base.inst.amp,
      k: clampK(patch.inst?.k)
    },
    pedals: Array.isArray(patch.pedals) ? patch.pedals.map(normalizePedal) : base.pedals
  };
  return out;
};

export const applyPatch = patch => {
  const next = normalizePatch(patch);
  state.oct = next.oct;
  state.master = next.master;
  state.inst = next.inst;
  state.pedals = next.pedals;
  return state;
};

export const savePatch = () => {
  try { localStorage.setItem(storeKey, JSON.stringify(state)); } catch (e) {}
};

export const loadPatch = () => {
  try {
    const raw = localStorage.getItem(storeKey);
    if (!raw) return null;
    return applyPatch(JSON.parse(raw));
  } catch (e) {
    return null;
  }
};

export const exportPatch = () => clone(state);

export const importPatch = obj => {
  applyPatch(obj);
  savePatch();
  return state;
};

export const resetPatch = () => {
  applyPatch(defaultPatch());
  savePatch();
  return state;
};

export { keyLabel };
