import { fxPresets } from './presets.js';
import { keyLabel } from './state.js';

const $ = s => document.querySelector(s);

const codes = ['KeyA', 'KeyW', 'KeyS', 'KeyE', 'KeyD', 'KeyF', 'KeyT', 'KeyG', 'KeyY', 'KeyH', 'KeyU', 'KeyJ', 'KeyK', 'KeyO', 'KeyL', 'KeyP', 'Semicolon', 'Quote'];
const labels = ['a', 'w', 's', 'e', 'd', 'f', 't', 'g', 'y', 'h', 'u', 'j', 'k', 'o', 'l', 'p', ';', "'"];
const blacks = new Set([1, 3, 6, 8, 10, 13, 15]);
const whites = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 17];

export const piano = { codes, labels, blacks, whites };

const icon = name => `<i data-lucide="${name}"></i>`;

const refreshIcons = root => {
  if (window.lucide) window.lucide.createIcons({ attrs: { 'stroke-width': 1.75 }, nameAttr: 'data-lucide', root: root || document });
};

const makeKnobRow = (values, onChange) => {
  const wrap = document.createElement('div');
  wrap.className = 'knob-row';
  const names = ['a', 'b', 'c', 'd'];
  const refs = names.map((name, i) => {
    const label = document.createElement('label');
    label.className = 'knob';
    label.innerHTML = `<div class="knob-label"><span>${name}</span><span class="knob-val">${Number(values[i]).toFixed(2)}</span></div><input class="sand-range" type="range" min="0" max="1" step="0.001" value="${values[i]}">`;
    const input = label.querySelector('input');
    const val = label.querySelector('.knob-val');
    input.addEventListener('input', () => {
      values[i] = Number(input.value);
      val.textContent = values[i].toFixed(2);
      onChange(values.slice());
    });
    wrap.append(label);
    return { input, val };
  });
  wrap.setValues = next => {
    next.forEach((v, i) => {
      values[i] = v;
      refs[i].input.value = v;
      refs[i].val.textContent = Number(v).toFixed(2);
    });
  };
  return wrap;
};

export const createUI = ({ state, handlers }) => {
  const els = {
    startBtn: $('#startBtn'),
    master: $('#master'),
    octLabel: $('#octLabel'),
    scope: $('#scope'),
    status: $('#status'),
    instPreset: $('#instPreset'),
    waveExpr: $('#waveExpr'),
    freqExpr: $('#freqExpr'),
    ampExpr: $('#ampExpr'),
    instKnobs: $('#instKnobs'),
    pedals: $('#pedals'),
    addFxSelect: $('#addFxSelect'),
    addFxBtn: $('#addFxBtn'),
    exportBtn: $('#exportBtn'),
    importBtn: $('#importBtn'),
    importFile: $('#importFile'),
    kb: $('#kb'),
    fxCount: $('#fxCount'),
    octDown: $('#octDown'),
    octUp: $('#octUp')
  };

  const pedalCards = new Map();
  const instFields = { wave: els.waveExpr, freq: els.freqExpr, amp: els.ampExpr };

  const setStatus = (msg, kind = '') => {
    els.status.textContent = msg || '';
    els.status.className = 'status-line' + (kind ? ' ' + kind : '');
  };

  const setFieldError = (el, err) => {
    if (!el) return;
    el.classList.toggle('bad', !!err);
    el.title = err || '';
  };

  const setOctave = oct => {
    els.octLabel.textContent = 'oct ' + oct;
  };

  const setMaster = v => {
    els.master.value = String(v);
  };

  const fillInst = () => {
    els.waveExpr.value = state.inst.wave;
    els.freqExpr.value = state.inst.freq;
    els.ampExpr.value = state.inst.amp;
  };

  const instKnobs = makeKnobRow(state.inst.k.slice(), vals => {
    state.inst.k = vals;
    handlers.onInstKnob(vals);
  });
  els.instKnobs.replaceWith(instKnobs);
  instKnobs.id = 'instKnobs';
  els.instKnobs = instKnobs;

  const wireInst = () => {
    els.instPreset.innerHTML = Object.keys(handlers.instPresets).map(n => `<option value="${n}">${n}</option>`).join('');
    const match = Object.keys(handlers.instPresets).find(n => {
      const p = handlers.instPresets[n];
      return p.wave === state.inst.wave && p.freq === state.inst.freq && p.amp === state.inst.amp;
    });
    els.instPreset.value = match || Object.keys(handlers.instPresets)[0];

    els.instPreset.addEventListener('change', () => {
      handlers.onInstPreset(els.instPreset.value);
      els.instPreset.blur();
    });
    ['wave', 'freq', 'amp'].forEach(kind => {
      const el = instFields[kind];
      el.addEventListener('input', () => handlers.onInstExpr(kind, el.value));
    });
  };

  const fxOptions = () => ['blank', ...Object.keys(fxPresets)].map(n => `<option value="${n}">${n}</option>`).join('');

  const pedalCard = pedal => {
    const card = document.createElement('article');
    card.className = 'sand-card pedal-card' + (pedal.on ? ' on' : '');
    card.dataset.id = pedal.id;
    card.style.setProperty('--h', String(handlers.hueFor(pedal)));

    card.innerHTML = `
      <div class="pedal-top">
        <button class="sand-btn sand-btn--sm pedal-power" type="button" data-action="toggle" aria-pressed="${pedal.on ? 'true' : 'false'}">
          ${icon('power')}<span>power</span>
        </button>
        <div class="pedal-name"></div>
        <div class="pedal-actions">
          <button class="sand-btn sand-btn--ghost icon-btn" type="button" data-action="up" title="Move up">${icon('arrow-up')}</button>
          <button class="sand-btn sand-btn--ghost icon-btn" type="button" data-action="down" title="Move down">${icon('arrow-down')}</button>
          <button class="sand-btn sand-btn--ghost icon-btn" type="button" data-action="remove" title="Remove">${icon('x')}</button>
        </div>
      </div>
      <div class="pedal-bind-row">
        <button class="sand-btn sand-btn--secondary sand-btn--sm bind-btn" type="button" data-action="bind">${icon('keyboard')}<span class="bind-label">bind</span></button>
        <span class="sand-kbd binding-kbd"></span>
        <label class="mode-toggle" title="Hold mode: effect is on only while key is held">
          <input type="checkbox" class="mode-check">
          <span>hold</span>
        </label>
      </div>
      <div class="pedal-meta">
        <label class="preset-label">preset</label>
        <select class="sand-select pedal-preset"></select>
      </div>
      <input class="sand-input mono-input pedal-expr" type="text" spellcheck="false" autocomplete="off" placeholder="expression: x, t, y1, x1, dx(n), dy(n), a,b,c,d">
      <div class="pedal-knobs-mount"></div>
    `;

    const nameEl = card.querySelector('.pedal-name');
    const bindBtn = card.querySelector('[data-action="bind"]');
    const bindLabel = card.querySelector('.bind-label');
    const bindKbd = card.querySelector('.binding-kbd');
    const modeCheck = card.querySelector('.mode-check');
    const presetSel = card.querySelector('.pedal-preset');
    const exprInput = card.querySelector('.pedal-expr');
    const knobsMount = card.querySelector('.pedal-knobs-mount');

    presetSel.innerHTML = fxOptions();
    presetSel.value = fxPresets[pedal.name] === pedal.src ? pedal.name : 'blank';
    exprInput.value = pedal.src;
    modeCheck.checked = pedal.mode === 'hold';
    nameEl.textContent = pedal.name || 'effect';

    const knobs = makeKnobRow(pedal.k.slice(), vals => {
      pedal.k = vals;
      handlers.onPedalKnob(pedal.id, vals);
    });
    knobsMount.replaceWith(knobs);
    knobs.classList.add('pedal-knobs');

    const syncBinding = (listening, duplicate) => {
      bindLabel.textContent = listening ? 'press key...' : 'bind';
      bindBtn.classList.toggle('listening', !!listening);
      const label = pedal.binding ? pedal.binding.label : '';
      bindKbd.textContent = label || 'none';
      bindKbd.classList.toggle('empty', !label);
      bindKbd.classList.toggle('dup', !!duplicate);
      bindKbd.title = duplicate ? 'Duplicate binding' : (label ? 'Bound to ' + label : 'No key binding');
    };

    syncBinding(false, false);

    card.querySelector('[data-action="toggle"]').addEventListener('click', e => {
      handlers.onPedalToggle(pedal.id);
      e.currentTarget.blur();
    });
    card.querySelector('[data-action="up"]').addEventListener('click', e => { handlers.onPedalMove(pedal.id, -1); e.currentTarget.blur(); });
    card.querySelector('[data-action="down"]').addEventListener('click', e => { handlers.onPedalMove(pedal.id, 1); e.currentTarget.blur(); });
    card.querySelector('[data-action="remove"]').addEventListener('click', e => { handlers.onPedalRemove(pedal.id); e.currentTarget.blur(); });
    bindBtn.addEventListener('click', e => { handlers.onBindStart(pedal.id); e.currentTarget.blur(); });
    modeCheck.addEventListener('change', () => handlers.onPedalMode(pedal.id, modeCheck.checked ? 'hold' : 'toggle'));
    presetSel.addEventListener('change', () => {
      handlers.onPedalPreset(pedal.id, presetSel.value);
      presetSel.blur();
    });
    exprInput.addEventListener('input', () => handlers.onPedalExpr(pedal.id, exprInput.value));

    pedalCards.set(pedal.id, { card, exprInput, knobs, syncBinding, presetSel, modeCheck, nameEl, powerBtn: card.querySelector('[data-action="toggle"]') });
    return card;
  };

  const renderPedals = () => {
    els.pedals.innerHTML = '';
    pedalCards.clear();
    state.pedals.forEach(p => els.pedals.append(pedalCard(p)));
    els.fxCount.textContent = String(state.pedals.length);
    refreshIcons(els.pedals);
  };

  const updatePedal = pedal => {
    const ref = pedalCards.get(pedal.id);
    if (!ref) return;
    ref.card.classList.toggle('on', !!pedal.on);
    ref.card.style.setProperty('--h', String(handlers.hueFor(pedal)));
    ref.powerBtn.setAttribute('aria-pressed', pedal.on ? 'true' : 'false');
    ref.nameEl.textContent = pedal.name || 'effect';
    ref.exprInput.value = pedal.src;
    ref.modeCheck.checked = pedal.mode === 'hold';
    const presetMatch = fxPresets[pedal.name] === pedal.src ? pedal.name : 'blank';
    ref.presetSel.value = presetMatch;
    ref.knobs.setValues(pedal.k.slice());
  };

  const syncBindings = (listeningId, duplicateIds) => {
    state.pedals.forEach(p => {
      const ref = pedalCards.get(p.id);
      if (ref) ref.syncBinding(listeningId === p.id, duplicateIds.has(p.id));
    });
  };

  const setPedalExprError = (pedalId, err) => {
    const ref = pedalCards.get(pedalId);
    if (ref) setFieldError(ref.exprInput, err);
  };

  const buildKeyboard = (onPress, onRelease) => {
    els.kb.innerHTML = '';
    const keyEls = {};
    for (let s = 0; s < 18; s++) {
      const el = document.createElement('div');
      const black = blacks.has(s);
      el.className = 'key ' + (black ? 'black' : 'white');
      el.textContent = labels[s];
      if (black) el.style.left = (whites.indexOf(s - 1) + 1) * (100 / 11) + '%';
      el.addEventListener('pointerdown', e => {
        e.preventDefault();
        el.setPointerCapture(e.pointerId);
        onPress(s);
      });
      el.addEventListener('pointerup', () => onRelease(s));
      el.addEventListener('pointercancel', () => onRelease(s));
      el.addEventListener('pointerleave', e => { if (e.pressure > 0 || e.buttons) onRelease(s); });
      keyEls[s] = el;
      els.kb.append(el);
    }
    return keyEls;
  };

  const wireGlobalControls = () => {
    els.master.addEventListener('input', () => handlers.onMaster(Number(els.master.value)));
    els.master.addEventListener('change', () => els.master.blur());
    els.startBtn.addEventListener('click', () => handlers.onStart());
    els.addFxSelect.innerHTML = fxOptions();
    els.addFxSelect.value = 'fuzz';
    els.addFxBtn.addEventListener('click', () => handlers.onAddFx(els.addFxSelect.value));
    els.exportBtn.addEventListener('click', () => handlers.onExport());
    els.importBtn.addEventListener('click', () => els.importFile.click());
    els.importFile.addEventListener('change', async () => {
      const file = els.importFile.files && els.importFile.files[0];
      if (file) await handlers.onImportFile(file);
      els.importFile.value = '';
    });
    els.octDown.addEventListener('click', () => handlers.onOctave(-1));
    els.octUp.addEventListener('click', () => handlers.onOctave(1));
  };

  return {
    els,
    instFields,
    pedalCards,
    setStatus,
    setFieldError,
    setOctave,
    setMaster,
    fillInst,
    wireInst,
    wireGlobalControls,
    renderPedals,
    updatePedal,
    syncBindings,
    setPedalExprError,
    buildKeyboard,
    refreshIcons
  };
};
