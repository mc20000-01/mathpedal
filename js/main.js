import { instPresets, fxPresets } from './presets.js';
import { state, loadPatch, savePatch, exportPatch, importPatch, normalizePatch, keyLabel } from './state.js';
import { ensureAudio, send, startScope, getAudio } from './audio.js';
import { createUI, piano } from './ui.js';
import { createKeys } from './keys.js';

const reserved = new Set(['KeyA','KeyW','KeyS','KeyE','KeyD','KeyF','KeyT','KeyG','KeyY','KeyH','KeyU','KeyJ','KeyK','KeyO','KeyL','KeyP','Semicolon','Quote','KeyZ','KeyX','Space','Escape']);

const uid = () => 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

const hueFor = pedal => {
  const idx = state.pedals.findIndex(p => p.id === pedal.id);
  return (290 + Math.max(0, idx) * 40) % 360;
};

const pedalIndex = id => state.pedals.findIndex(p => p.id === id);
const getPedalById = id => state.pedals.find(p => p.id === id) || null;

const errs = {};
let ui;
let keys;

const refreshStatus = () => {
  const parts = Object.entries(errs).filter(([, v]) => v).map(([k, v]) => k + ': ' + v);
  if (parts.length) ui.setStatus(parts.join(' · '));
  else ui.setStatus('');
};

const noteError = (key, err) => {
  errs[key] = err || null;
  refreshStatus();
};

const clearPedalError = id => {
  const key = 'fx:' + id;
  if (errs[key]) {
    delete errs[key];
    refreshStatus();
  }
};

const sendExpr = (kind, index, src, key, pedalId) => {
  send({ type: 'expr', kind, index, src, key, pedalId });
};

const syncAll = () => {
  send({ type: 'master', v: state.master });
  ['wave', 'freq', 'amp'].forEach(kind => sendExpr(kind, 0, state.inst[kind], kind));
  send({ type: 'knobs', target: 'inst', k: state.inst.k.slice() });
  send({ type: 'setPedals', pedals: state.pedals.map(p => ({ src: p.src, on: p.on, k: p.k.slice() })) });
  state.pedals.forEach((p, i) => {
    sendExpr('fx', i, p.src, 'fx:' + p.id, p.id);
    send({ type: 'knobs', target: i, k: p.k.slice() });
  });
};

const onNodeMessage = msg => {
  if (msg.type === 'status') {
    if (msg.key && msg.key.startsWith('fx:')) {
      const id = msg.key.slice(3);
      ui.setPedalExprError(id, msg.ok ? '' : msg.err);
      noteError(msg.key, msg.ok ? null : msg.err);
    } else if (msg.key && ui.instFields[msg.key]) {
      ui.setFieldError(ui.instFields[msg.key], msg.ok ? '' : msg.err);
      noteError(msg.key, msg.ok ? null : msg.err);
    } else if (msg.key) {
      noteError(msg.key, msg.ok ? null : msg.err);
    }
  } else if (msg.type === 'fatal') {
    noteError('runtime', msg.err || 'runtime error');
  }
};

const ensureAudioReady = async () => {
  try {
    await ensureAudio(onNodeMessage, () => {});
    window.__mathpedalNode = getAudio().node;
    syncAll();
    startScope(ui.els.scope);
    ui.els.startBtn.style.display = 'none';
    const hint = audioHint();
    if (hint) ui.setStatus(hint, 'warn');
    else refreshStatus();
  } catch (err) {
    ui.setStatus(err.message || String(err), 'warn');
    throw err;
  }
};

const audioHint = () => {
  if (!window.isSecureContext) return 'AudioWorklet needs a secure context. Run: python -m http.server and open http://localhost:8000';
  if (!window.AudioContext || !window.AudioWorkletNode) return 'AudioWorklet is not available in this browser.';
  return '';
};

const save = () => savePatch();

const syncPedalToWorklet = (id) => {
  const idx = pedalIndex(id);
  const p = getPedalById(id);
  if (!p || idx < 0 || !getAudio().node) return;
  sendExpr('fx', idx, p.src, 'fx:' + p.id, p.id);
  send({ type: 'knobs', target: idx, k: p.k.slice() });
  send({ type: 'pedal', i: idx, on: p.on });
};

const reindexPedalsToWorklet = () => {
  if (!getAudio().node) return;
  send({ type: 'setPedals', pedals: state.pedals.map(p => ({ src: p.src, on: p.on, k: p.k.slice() })) });
  state.pedals.forEach((p, i) => {
    sendExpr('fx', i, p.src, 'fx:' + p.id, p.id);
    send({ type: 'knobs', target: i, k: p.k.slice() });
  });
};

const handlers = {
  instPresets,
  hueFor,
  onStart: () => ensureAudioReady().catch(() => {}),
  onMaster: v => {
    state.master = v;
    send({ type: 'master', v });
    save();
  },
  onInstPreset: name => {
    const p = instPresets[name];
    if (!p) return;
    state.inst.wave = p.wave;
    state.inst.freq = p.freq;
    state.inst.amp = p.amp;
    ui.fillInst();
    ['wave', 'freq', 'amp'].forEach(kind => {
      ui.setFieldError(ui.instFields[kind], '');
      noteError(kind, null);
      sendExpr(kind, 0, state.inst[kind], kind);
    });
    save();
  },
  onInstExpr: (kind, value) => {
    state.inst[kind] = value;
    sendExpr(kind, 0, value, kind);
    save();
  },
  onInstKnob: vals => {
    state.inst.k = vals;
    send({ type: 'knobs', target: 'inst', k: vals.slice() });
    save();
  },
  onPedalToggle: id => {
    const pedal = getPedalById(id);
    if (!pedal) return;
    pedal.on = !pedal.on;
    ui.updatePedal(pedal);
    send({ type: 'pedal', i: pedalIndex(id), on: pedal.on });
    save();
  },
  onPedalExpr: (id, value) => {
    const pedal = getPedalById(id);
    if (!pedal) return;
    pedal.src = value;
    const idx = pedalIndex(id);
    if (idx >= 0) sendExpr('fx', idx, value, 'fx:' + id, id);
    save();
  },
  onPedalKnob: (id, vals) => {
    const pedal = getPedalById(id);
    if (!pedal) return;
    pedal.k = vals;
    const idx = pedalIndex(id);
    if (idx >= 0) send({ type: 'knobs', target: idx, k: vals.slice() });
    save();
  },
  onPedalMode: (id, mode) => {
    const pedal = getPedalById(id);
    if (!pedal) return;
    pedal.mode = mode;
    if (mode !== 'hold' && pedal.on) {
      // keep state; no forced off
    } else if (mode === 'hold' && pedal.on) {
      // if switched to hold while on, keep on until next interaction; leave as-is
    }
    save();
  },
  onPedalPreset: (id, presetName) => {
    const pedal = getPedalById(id);
    if (!pedal) return;
    if (presetName === 'blank') {
      pedal.name = 'custom';
      pedal.src = 'x';
    } else {
      pedal.name = presetName;
      pedal.src = fxPresets[presetName] || 'x';
    }
    ui.renderPedals();
    keys.syncBindings();
    syncPedalToWorklet(id);
    clearPedalError(id);
    save();
  },
  onAddFx: presetName => {
    const name = presetName === 'blank' ? 'custom' : (presetName || 'custom');
    const src = presetName === 'blank' ? 'x' : (fxPresets[presetName] || 'x');
    const pedal = {
      id: uid(),
      name,
      src,
      on: false,
      k: [0.5, 0.5, 0.5, 0.5],
      binding: null,
      mode: 'toggle'
    };
    state.pedals.push(pedal);
    ui.renderPedals();
    keys.syncBindings();
    if (getAudio().node) {
      send({ type: 'addPedal', index: state.pedals.length - 1, pedal: { src: pedal.src, on: pedal.on, k: pedal.k.slice() } });
      sendExpr('fx', state.pedals.length - 1, pedal.src, 'fx:' + pedal.id, pedal.id);
      send({ type: 'knobs', target: state.pedals.length - 1, k: pedal.k.slice() });
    }
    save();
  },
  onPedalRemove: id => {
    const idx = pedalIndex(id);
    if (idx < 0) return;
    const [removed] = state.pedals.splice(idx, 1);
    clearPedalError(id);
    ui.renderPedals();
    keys.syncBindings();
    if (getAudio().node) send({ type: 'removePedal', index: idx });
    if (removed && removed.on) save();
    save();
  },
  onPedalMove: (id, dir) => {
    const from = pedalIndex(id);
    const to = from + dir;
    if (from < 0 || to < 0 || to >= state.pedals.length) return;
    const [item] = state.pedals.splice(from, 1);
    state.pedals.splice(to, 0, item);
    ui.renderPedals();
    keys.syncBindings();
    reindexPedalsToWorklet();
    save();
  },
  onBindStart: id => keys.startBind(id),
  onOctave: delta => {
    state.oct = Math.max(0, Math.min(8, state.oct + delta));
    ui.setOctave(state.oct);
    save();
  },
  onExport: () => {
    const blob = new Blob([JSON.stringify(exportPatch(), null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'mathpedal-patch.json';
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 500);
  },
  onImportFile: async file => {
    try {
      const text = await file.text();
      const obj = JSON.parse(text);
      importPatch(obj);
      applyStateToUI();
      reindexPedalsToWorklet();
      syncInstrumentToWorklet();
      ui.setStatus('Patch imported.', 'ok');
    } catch (err) {
      ui.setStatus('Import failed: ' + (err.message || String(err)), 'warn');
    }
  }
};

const syncInstrumentToWorklet = () => {
  send({ type: 'master', v: state.master });
  ['wave', 'freq', 'amp'].forEach(kind => sendExpr(kind, 0, state.inst[kind], kind));
  send({ type: 'knobs', target: 'inst', k: state.inst.k.slice() });
};

const syncInstPresetSelect = () => {
  const match = Object.keys(instPresets).find(n => {
    const p = instPresets[n];
    return p.wave === state.inst.wave && p.freq === state.inst.freq && p.amp === state.inst.amp;
  });
  ui.els.instPreset.value = match || Object.keys(instPresets)[0];
};

const applyStateToUI = () => {
  Object.keys(errs).forEach(k => delete errs[k]);
  ui.setMaster(state.master);
  ui.setOctave(state.oct);
  ui.fillInst();
  syncInstPresetSelect();
  ui.els.instKnobs.setValues(state.inst.k.slice());
  ui.renderPedals();
  keys.syncBindings();
  refreshStatus();
};

const init = () => {
  loadPatch();
  ui = createUI({ state, handlers });
  ui.piano = piano;
  ui.wireInst();
  ui.wireGlobalControls();
  ui.renderPedals();
  ui.setMaster(state.master);
  ui.setOctave(state.oct);
  ui.fillInst();
  ui.els.instKnobs.setValues(state.inst.k.slice());

  keys = createKeys({ state, ui, ensureAudio: ensureAudioReady, send, save, getPedalById });
  ui.keyEls = ui.buildKeyboard(
    semi => keys.pressNote('m' + semi, semi),
    semi => keys.releaseNote('m' + semi)
  );
  keys.attach({ onOctave: handlers.onOctave });
  keys.syncBindings();

  ui.refreshIcons();

  const hint = audioHint();
  if (hint) ui.setStatus(hint, 'warn');

  window.addEventListener('beforeunload', save);
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
};

init();
