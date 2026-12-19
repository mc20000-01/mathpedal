let ctx = null;
let node = null;
let analyser = null;
let readyPromise = null;
let scopeRunning = false;

export const getAudio = () => ({ ctx, node, analyser });

export const send = msg => {
  if (node) node.port.postMessage(msg);
};

export const ensureAudio = async (onMessage, onStatus) => {
  if (ctx) {
    if (ctx.state !== 'running') await ctx.resume();
    return { ctx, node, analyser };
  }
  if (readyPromise) return readyPromise;
  readyPromise = (async () => {
    if (!window.isSecureContext) throw new Error('AudioWorklet requires a secure context. Use http://localhost:8000 or https.');
    if (!window.AudioContext || !window.AudioWorkletNode) throw new Error('AudioWorklet is not available in this browser.');
    ctx = new AudioContext({ latencyHint: 'interactive' });
    await ctx.audioWorklet.addModule('js/worklet.js');
    node = new AudioWorkletNode(ctx, 'mathSynth', { outputChannelCount: [2] });
    analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    node.connect(analyser);
    analyser.connect(ctx.destination);
    node.port.onmessage = e => onMessage && onMessage(e.data);
    if (ctx.state !== 'running') await ctx.resume();
    onStatus && onStatus('');
    return { ctx, node, analyser };
  })().catch(err => {
    readyPromise = null;
    throw err;
  });
  return readyPromise;
};

export const startScope = canvas => {
  if (scopeRunning || !canvas) return;
  scopeRunning = true;
  const g = canvas.getContext('2d');
  const draw = () => {
    const dpr = window.devicePixelRatio || 1;
    const w = Math.max(1, Math.floor(canvas.clientWidth * dpr));
    const h = Math.max(1, Math.floor((canvas.clientHeight || 80) * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    g.clearRect(0, 0, w, h);
    if (analyser) {
      const buf = new Float32Array(analyser.fftSize);
      analyser.getFloatTimeDomainData(buf);
      const color = getComputedStyle(document.documentElement).getPropertyValue('--sand-lavender').trim() || '#a27cc4';
      g.strokeStyle = color;
      g.lineWidth = 1.75 * dpr;
      g.beginPath();
      for (let i = 0; i < buf.length; i++) {
        const x = (i / buf.length) * w;
        const y = h / 2 - buf[i] * h * 0.45;
        if (i) g.lineTo(x, y);
        else g.moveTo(x, y);
      }
      g.stroke();
    } else {
      g.strokeStyle = '#2e294e';
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(0, h / 2);
      g.lineTo(w, h / 2);
      g.stroke();
    }
    requestAnimationFrame(draw);
  };
  draw();
};
