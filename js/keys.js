import { keyLabel } from './state.js';

const reserved = new Set(['KeyA','KeyW','KeyS','KeyE','KeyD','KeyF','KeyT','KeyG','KeyY','KeyH','KeyU','KeyJ','KeyK','KeyO','KeyL','KeyP','Semicolon','Quote','KeyZ','KeyX','Space','Escape']);

const isTyping = e => {
  const t = e.target;
  if (!t) return false;
  const tag = t.tagName ? t.tagName.toLowerCase() : '';
  if (tag === 'textarea' || tag === 'select') return true;
  if (tag === 'input') return t.type !== 'range' && t.type !== 'checkbox' && t.type !== 'button';
  return !!t.isContentEditable;
};

export const createKeys = ({ state, ui, ensureAudio, send, save, getPedalById }) => {
  const heldNotes = new Map();
  const heldFx = new Map();
  let bindTargetId = null;

  const setStatus = ui.setStatus;
  const syncBindings = () => ui.syncBindings(bindTargetId, getDuplicateIds());

  const getDuplicateIds = () => {
    const seen = new Map();
    const dups = new Set();
    state.pedals.forEach(p => {
      const code = p.binding?.code;
      if (!code) return;
      if (seen.has(code)) {
        dups.add(p.id);
        dups.add(seen.get(code));
      } else seen.set(code, p.id);
    });
    return dups;
  };

  const cancelBind = (msg) => {
    if (!bindTargetId) return;
    bindTargetId = null;
    syncBindings();
    if (msg) setStatus(msg, 'warn');
  };

  const startBind = id => {
    bindTargetId = id;
    syncBindings();
    setStatus('Press a key to bind. Esc cancels. Reserved piano/control keys cannot be bound.', 'warn');
  };

  const findPedalsByCode = code => state.pedals.filter(p => p.binding?.code === code);

  const assignBinding = (pedalId, code) => {
    const pedal = getPedalById(pedalId);
    if (!pedal) return;
    if (reserved.has(code)) {
      setStatus(`"${keyLabel(code)}" is reserved and cannot be bound.`, 'warn');
      return;
    }
    const conflicts = state.pedals.filter(p => p.id !== pedalId && p.binding?.code === code);
    if (conflicts.length) {
      const names = conflicts.map(p => p.name || 'effect').join(', ');
      const ok = window.confirm(`"${keyLabel(code)}" is already bound to ${names}. Reassign it to this effect?`);
      if (!ok) {
        setStatus('Binding unchanged.', 'warn');
        return;
      }
      conflicts.forEach(p => { p.binding = null; });
    }
    pedal.binding = { code, label: keyLabel(code) };
    bindTargetId = null;
    save();
    ui.renderPedals();
    syncBindings();
    handlersRefresh();
    setStatus(`Bound ${pedal.name || 'effect'} to ${pedal.binding.label}.`, 'ok');
  };

  let handlersRefresh = () => {};

  const togglePedal = pedal => {
    pedal.on = !pedal.on;
    ui.updatePedal(pedal);
    send({ type: 'pedal', i: state.pedals.indexOf(pedal), on: pedal.on });
    save();
  };

  const setPedalOn = (pedal, on) => {
    if (pedal.on === on) return;
    pedal.on = on;
    ui.updatePedal(pedal);
    send({ type: 'pedal', i: state.pedals.indexOf(pedal), on: pedal.on });
    save();
  };

  const pressNote = (id, semi) => {
    if (heldNotes.has(id)) return;
    const midi = 12 * (state.oct + 1) + semi;
    heldNotes.set(id, semi);
    ui.keyEls[semi].classList.add('on');
    const go = () => send({ type: 'noteOn', id, f: 440 * Math.pow(2, (midi - 69) / 12) });
    if (window.__mathpedalNode) go();
    else ensureAudio().then(go).catch(err => setStatus(err.message || String(err), 'warn'));
  };

  const releaseNote = id => {
    if (!heldNotes.has(id)) return;
    const semi = heldNotes.get(id);
    heldNotes.delete(id);
    if (ui.keyEls[semi]) ui.keyEls[semi].classList.remove('on');
    send({ type: 'noteOff', id });
  };

  const triggerFxDown = code => {
    const matches = findPedalsByCode(code);
    if (!matches.length) return false;
    matches.forEach(pedal => {
      if (pedal.mode === 'hold') {
        const key = pedal.id + '::' + code;
        if (heldFx.has(key)) return;
        heldFx.set(key, true);
        setPedalOn(pedal, true);
      } else {
        const key = pedal.id + '::' + code;
        if (heldFx.has(key)) return;
        heldFx.set(key, true);
        togglePedal(pedal);
      }
    });
    return true;
  };

  const triggerFxUp = code => {
    const matches = findPedalsByCode(code);
    let hit = false;
    matches.forEach(pedal => {
      const key = pedal.id + '::' + code;
      if (!heldFx.has(key)) return;
      heldFx.delete(key);
      hit = true;
      if (pedal.mode === 'hold') {
        const stillHeld = [...heldFx.keys()].some(k => k.startsWith(pedal.id + '::'));
        if (!stillHeld) setPedalOn(pedal, false);
      }
    });
    return hit;
  };

  const onKeyDown = e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;

    if (bindTargetId) {
      if (isTyping(e)) {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.target.blur();
          cancelBind('Binding cancelled.');
        }
        return;
      }
      e.preventDefault();
      if (e.code === 'Escape') {
        cancelBind('Binding cancelled.');
        return;
      }
      if (e.repeat) return;
      assignBinding(bindTargetId, e.code);
      return;
    }

    if (isTyping(e)) {
      if (e.key === 'Escape') e.target.blur();
      return;
    }

    if (e.code === 'Space') {
      e.preventDefault();
      if (!e.repeat) {
        const go = () => send({ type: 'sustain', on: true });
        if (window.__mathpedalNode) go();
        else ensureAudio().then(go).catch(err => setStatus(err.message || String(err), 'warn'));
      }
      return;
    }

    if (e.repeat) return;

    const semi = ui.piano.codes.indexOf(e.code);
    if (semi >= 0) {
      e.preventDefault();
      pressNote('k' + e.code, semi);
      return;
    }

    if (e.code === 'KeyZ') { handlersRefresh.oct(-1); return; }
    if (e.code === 'KeyX') { handlersRefresh.oct(1); return; }

    if (triggerFxDown(e.code)) e.preventDefault();
  };

  const onKeyUp = e => {
    if (e.code === 'Space') {
      e.preventDefault();
      send({ type: 'sustain', on: false });
      return;
    }
    releaseNote('k' + e.code);
    triggerFxUp(e.code);
  };

  const releaseAll = () => {
    [...heldNotes.keys()].forEach(releaseNote);
    [...heldFx.keys()].forEach(key => {
      const code = key.split('::')[1];
      triggerFxUp(code);
    });
    send({ type: 'sustain', on: false });
  };

  const attach = ({ onOctave }) => {
    handlersRefresh = syncBindings;
    handlersRefresh.oct = onOctave;
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', releaseAll);
  };

  return {
    attach,
    startBind,
    cancelBind,
    pressNote,
    releaseNote,
    syncBindings,
    isBinding: () => !!bindTargetId,
    getDuplicateIds
  };
};
