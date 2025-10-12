// Lightweight floating emotion tracker
(function(){
  const WIDGET_ID = 'et-widget-root';
  let stream = null;
  let video = null;
  let raf = null;
  let analyzing = false;
  // recent emotion buffer for smoothing and responsive switching
  let emotionBuffer = [];
  const BUFFER_MS = 1500; // consider detections in the last 1.5s
  // face-api integration flags
  let faceapiLoaded = false;
  let modelsLoaded = false;
  let useFaceApi = false; // flip to true when models are ready

  function createWidget(){
    if (document.getElementById(WIDGET_ID)) return;

    // Floating circular button (only on non-index pages)
    let floatBtn = null;
    if (!isIndexPage()) {
      floatBtn = document.createElement('div');
      floatBtn.className = 'et-floating-button';
      floatBtn.title = 'Open Emotion Tracker';
      floatBtn.id = 'et-floating-btn';
      floatBtn.innerHTML = '🙂';
      floatBtn.addEventListener('click', () => toggleWidget());
      document.body.appendChild(floatBtn);
    }

    // Full widget
    const root = document.createElement('div');
    root.id = WIDGET_ID;
    root.className = 'et-widget et-hidden';
    root.innerHTML = `
      <div class="et-header">
        <div>Emotion Tracker</div>
        <div style="font-size:12px;opacity:0.9">Live</div>
      </div>
      <div class="et-body">
        <video id="et-video" class="et-video" autoplay muted playsinline></video>
        <div class="et-controls">
          <button id="et-start" class="et-btn primary">Start</button>
          <button id="et-stop" class="et-btn warn">Stop</button>
          <div id="et-status" style="margin-left:auto;align-self:center;font-size:12px;color:#374151">Idle</div>
        </div>
      </div>
    `;
    document.body.appendChild(root);

  // wire controls
  root.querySelector('#et-start').addEventListener('click', start);
  root.querySelector('#et-stop').addEventListener('click', stop);
  }
        // attempt to load face-api and models (non-blocking if they fail)
        loadFaceApiAndModels().catch(()=>{});

  async function start(){
    if (analyzing) return;
    createWidget();
    const root = document.getElementById(WIDGET_ID);
    root.classList.remove('et-hidden');
  const floatBtn = document.getElementById('et-floating-btn');

    try {
      stream = await navigator.mediaDevices.getUserMedia({video:{width:320,height:240}, audio:false});
      video = document.getElementById('et-video');
      video.srcObject = stream;
      await video.play();
      analyzing = true;
      runLoop();
      setStatus('Analyzing');
    } catch (err){
      console.error('Camera access denied or unavailable', err);
      setStatus('Camera error');
    }
  }

  function stop(){
    analyzing = false;
    if (raf) cancelAnimationFrame(raf);
    if (video) { video.pause(); video.srcObject = null; }
    if (stream){
      stream.getTracks().forEach(t => t.stop());
      stream = null;
    }
  const root = document.getElementById(WIDGET_ID);
  if (root) root.classList.add('et-hidden');
    setStatus('Stopped');
  }

  function toggleWidget(){
    const root = document.getElementById(WIDGET_ID);
    if (!root) { createWidget(); document.getElementById('et-floating-btn').style.display='none'; root.classList.remove('et-hidden'); return; }
    if (root.classList.contains('et-hidden')){
      root.classList.remove('et-hidden');
    } else {
      root.classList.add('et-hidden');
    }
  }

    async function loadFaceApiAndModels(){
      if (faceapiLoaded && modelsLoaded) { useFaceApi = true; return; }
      // load the library if needed
      if (!faceapiLoaded) {
        await new Promise((resolve, reject) => {
          const s = document.createElement('script');
          s.src = 'https://unpkg.com/face-api.js@0.22.2/dist/face-api.min.js';
          s.onload = () => { faceapiLoaded = true; resolve(); };
          s.onerror = (e) => { console.warn('Could not load face-api.js', e); resolve(); };
          document.head.appendChild(s);
        });
      }
      if (!window.faceapi) return; // library didn't load
      // load models from relative path - adjust if your server serves models elsewhere
      try {
        const modelPath = './models'; // relative to the page; place models in Hacka-Thon2/models
        await Promise.all([
          faceapi.nets.tinyFaceDetector.loadFromUri(modelPath),
          faceapi.nets.faceExpressionNet.loadFromUri(modelPath)
        ]);
        modelsLoaded = true;
        useFaceApi = true;
        console.log('Face API models loaded');
      } catch (err) {
        console.warn('Face API models not loaded, falling back to heuristic', err);
        modelsLoaded = false;
        useFaceApi = false;
      }
    }
  function setStatus(text){
    const el = document.getElementById('et-status'); if (el) el.textContent = text;
  }

  // very simple mock emotion inference based on frame brightness and movement
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  let lastData = null;

  async function runLoop(){
    if (!analyzing || !video || video.readyState < 2) { raf = requestAnimationFrame(runLoop); return; }
    canvas.width = video.videoWidth || 320;
    canvas.height = video.videoHeight || 240;
    ctx.drawImage(video,0,0,canvas.width,canvas.height);
    try{
      let emotion = 'Unknown';
      // prefer face-api expressions when available
      if (useFaceApi && window.faceapi) {
        try {
          const detection = await faceapi.detectSingleFace(video, new faceapi.TinyFaceDetectorOptions()).withFaceExpressions();
          if (detection && detection.expressions) {
            let best = { expr: 'neutral', prob: 0 };
            for (const [expr, prob] of Object.entries(detection.expressions)) {
              if (prob > best.prob) best = { expr, prob };
            }
              // slightly lower threshold but we'll smooth using the buffer below
              const FACE_CONF_THRESHOLD = 0.25;
              const exprMap = { happy: 'Engaged', neutral: 'Neutral', sad: 'Drowsy', angry: 'Excited', fearful: 'Drowsy', disgusted: 'Drowsy', surprised: 'Excited' };
              const mapped = exprMap[best.expr] || 'Neutral';
              if (best.prob >= FACE_CONF_THRESHOLD) {
                emotion = mapped;
                // capture face-api probability for smarter buffering
                var _detectedProb = best.prob;
              } else {
                // low confidence => fallback to heuristic
                const img = ctx.getImageData(0,0,canvas.width,canvas.height);
                emotion = inferEmotion(img.data);
                var _detectedProb = 0;
              }
          } else {
            const img = ctx.getImageData(0,0,canvas.width,canvas.height);
            emotion = inferEmotion(img.data);
              var _detectedProb = 0;
          }
        } catch (err) {
          console.warn('face-api detection failed, falling back to heuristic', err);
          const img = ctx.getImageData(0,0,canvas.width,canvas.height);
          emotion = inferEmotion(img.data);
        }
      } else {
        const img = ctx.getImageData(0,0,canvas.width,canvas.height);
        emotion = inferEmotion(img.data);
      }

      // push into recent buffer and choose consensus emotion
      const nowTs = Date.now();
      emotionBuffer.push({ emotion, ts: nowTs, prob: (typeof _detectedProb !== 'undefined' ? _detectedProb : 0) });
      // prune
      emotionBuffer = emotionBuffer.filter(e => nowTs - e.ts <= BUFFER_MS);

      // compute weighted counts (recent entries weigh more)
      const weights = {};
      for (const e of emotionBuffer) {
        const age = Math.max(0, nowTs - e.ts);
        const weight = 1 - (age / BUFFER_MS); // 1..0
        weights[e.emotion] = (weights[e.emotion] || 0) + Math.max(0.2, weight) + (e.prob || 0); // ensure minimal influence and add prob
      }
      let consensus = emotion;
      let bestScore = -1;
      for (const [emo, score] of Object.entries(weights)) {
        if (score > bestScore) { bestScore = score; consensus = emo; }
      }

      // expose buffer for debugging
      if (!window.__et_debug_disabled) window.__et_buffer = { buffer: emotionBuffer.slice(), consensus };

      setStatus(consensus);
      window.__et_last_emotion = consensus;
      updateFloatingStatus(consensus);
    } catch (e) {
      console.warn(e);
    }
    raf = requestAnimationFrame(runLoop);
  }

  // Map emotions to emoji and css class
  const EMOJI_MAP = {
    'Relaxed': { emoji: '😌', cls: 'et-relaxed' },
    'Engaged': { emoji: '🙂', cls: 'et-engaged' },
    'Drowsy': { emoji: '😴', cls: 'et-drowsy' },
    'Excited': { emoji: '🤩', cls: 'et-excited' },
    'Neutral': { emoji: '😐', cls: 'et-neutral' },
    'Unknown': { emoji: '❓', cls: 'et-neutral' }
  };

  // Update the floating button's emoji & class (throttled)
  let _lastFloating = { emotion: null, ts: 0 };
  function updateFloatingStatus(emotion){
    const now = Date.now();
    if (now - _lastFloating.ts < 300) return; // throttle updates to ~3/sec
    _lastFloating.ts = now;
    _lastFloating.emotion = emotion;
    const btn = document.getElementById('et-floating-btn');
    if (!btn) return;
    const info = EMOJI_MAP[emotion] || EMOJI_MAP['Unknown'];
    btn.textContent = info.emoji;
    // ensure status dot exists
    let dot = btn.querySelector('.et-status-dot');
    if (!dot) { dot = document.createElement('div'); dot.className = 'et-status-dot'; btn.appendChild(dot); }
    // update classes
    btn.classList.remove('et-relaxed','et-engaged','et-drowsy','et-excited','et-neutral');
    btn.classList.add(info.cls);
  }

  function inferEmotion(data){
    // small sampler to reduce CPU and be robust to size differences
    const len = data.length / 4;
    if (len === 0) return 'Unknown';

    const sampleStep = Math.max(1, Math.floor(len / 200)); // sample ~200 pixels at most
    let sumBrightness = 0;
    let count = 0;
    for (let i = 0; i < data.length; i += 4 * sampleStep) {
      const r = data[i], g = data[i+1], b = data[i+2];
      sumBrightness += (r + g + b) / 3;
      count++;
    }
    const avg = sumBrightness / Math.max(1, count);

    // compute normalized motion by sampling and comparing to lastData
    let motion = 0;
    if (lastData && lastData.length === data.length) {
      let acc = 0, mcount = 0;
      for (let i = 0; i < data.length; i += 4 * sampleStep) {
        acc += Math.abs(data[i] - lastData[i]) + Math.abs(data[i+1] - lastData[i+1]) + Math.abs(data[i+2] - lastData[i+2]);
        mcount++;
      }
      motion = acc / (mcount * 3); // average per-channel delta
      // normalize motion to 0-255 range roughly
      motion = motion || 0;
    }
    lastData = new Uint8ClampedArray(data);

    // Debugging: expose numeric values so developer can inspect
    if (!window.__et_debug_disabled) {
      window.__et_debug = { avg: Math.round(avg), motion: Math.round(motion) };
      // console.debug('ET debug', window.__et_debug);
    }

    // tuned heuristics (these are intentionally simple)
    if (avg < 70) return 'Drowsy';
    if (motion > 18) return 'Excited';
    if (motion > 8 && avg > 120) return 'Engaged';
    if (avg > 170 && motion < 6) return 'Relaxed';
    return 'Neutral';
  }

  // Public API for compatibility with existing startEmotionTracking()
  window.ET = {
    init: createWidget,
    start: start,
    stop: stop,
    toggle: toggleWidget,
    getLastEmotion: () => window.__et_last_emotion || 'Unknown'
  };

  // Detect whether current page is the landing/dashboard (index) page.
  function isIndexPage() {
    try {
      const p = window.location.pathname || '';
      const file = p.substring(p.lastIndexOf('/') + 1).toLowerCase();
      const href = window.location.href.toLowerCase().split(/[?#]/)[0];
      // treat empty filename, explicit index.html, or root path as index/landing
      if (!file || file === 'index.html') return true;
      if (href.endsWith('/')) return true;
      return false;
    } catch (e) {
      return false;
    }
  }

  // auto-initialize floating button on DOM ready, but skip auto-creation on index/landing pages
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => { if (!isIndexPage()) createWidget(); });
  } else {
    if (!isIndexPage()) createWidget();
  }

})();
