/* app.js — Photo Booth (หน้าถ่ายภาพหลัก)
   ลำดับ: เริ่ม → รูปแบบ → ธีม/ฉาก → ถ่าย → ตรวจรูป → รับรูป (บันทึก/QR/ปริ้นท์/แกลเลอรี) */
(function () {
  'use strict';
  const PB = window.PB;
  const $ = function (s, r) { return (r || document).querySelector(s); };
  const $$ = function (s, r) { return Array.from((r || document).querySelectorAll(s)); };
  const sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  const FONT = "'Kanit','Sarabun','Noto Sans Thai','Tahoma',sans-serif";
  const MP_BASE = 'https://cdn.jsdelivr.net/npm/@mediapipe/selfie_segmentation@0.1.1675465747/';

  /* ================= ตั้งค่า (เก็บในเครื่องนี้) ================= */
  const DEFAULTS = {
    title1: 'วันแห่งความสำเร็จ (ปัจฉิมนิเทศ)',
    title2: 'ระดับชั้นมัธยมศึกษาปีที่ 3 ปีการศึกษา 2569',
    footer: 'โรงเรียนบ้านอ่างกะป่อง',
    logo: '', countdown: 3, idle: 120, mirror: true, printMode: 'auto', pin: '2569', baseUrl: ''
  };
  let S = loadSettings();
  function loadSettings() {
    try { return Object.assign({}, DEFAULTS, JSON.parse(localStorage.getItem('pb_settings') || '{}')); }
    catch (e) { return Object.assign({}, DEFAULTS); }
  }
  function saveSettings() {
    try { localStorage.setItem('pb_settings', JSON.stringify(S)); return true; }
    catch (e) { toast('บันทึกการตั้งค่าไม่สำเร็จ (พื้นที่เก็บข้อมูลของเบราว์เซอร์เต็ม/ถูกปิด)'); return false; }
  }

  /* ================= สถานะ ================= */
  const st = { format: null, theme: PB.THEMES[0].id, scene: PB.THEMES[0].scenes[0], shots: [], composed: null, final: null, uploadId: null, galleryDone: false, shooting: false, retake: null, frameIdx: 0 };
  const LAYOUT = {
    strip2: { w: 946, h: 1663, head: 230, foot: 190, gap: 36, m: 60, n: 2 }, // สัดส่วน 9:16 พิมพ์ 1 ชุดต่อแผ่น 4x6
    strip3: { w: 600, h: 1800, head: 200, foot: 130, gap: 22, m: 30, n: 3 },
    strip4: { w: 600, h: 1800, head: 200, foot: 130, gap: 22, m: 30, n: 4 },
    single: { w: 1200, h: 1800, head: 340, foot: 300, m: 60, n: 1 }
  };
  function slotsOf(fmt) {
    const cf = fmt === st.format ? customFrame() : null, fs = cf && frameSlots(cf, fmt);
    if (fs) return fs; // กรอบที่ออกแบบเอง: ใช้ช่องรูปที่ตรวจพบจากส่วนโปร่งใสของกรอบ
    const L = LAYOUT[fmt], r = [], pad = fmt === 'single' ? 36 : 22; // เว้นระยะจากแถบหัว/ท้าย ไม่ให้เส้นกรอบชนกัน
    if (fmt === 'single') { r.push({ x: L.m, y: L.head + pad, w: L.w - 2 * L.m, h: L.h - L.head - L.foot - 2 * pad }); return r; }
    const sw = L.w - 2 * L.m, sh = Math.floor((L.h - L.head - L.foot - 2 * pad - L.gap * (L.n - 1)) / L.n);
    for (let i = 0; i < L.n; i++) r.push({ x: L.m, y: L.head + pad + i * (sh + L.gap), w: sw, h: sh });
    return r;
  }
  const themeOf = function (id) { return PB.THEMES.filter(function (t) { return t.id === id; })[0] || PB.THEMES[0]; };
  const mk = function (w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

  /* ===== กรอบที่ออกแบบเอง: ไฟล์ในโฟลเดอร์ frames/ ชื่อ <รูปแบบ>-<เลขที่>.png เช่น strip3-1.png =====
     ช่องรูปหาเองจากส่วนที่โปร่งใสของกรอบ (ช่องที่ไม่ติดขอบภาพ) ไม่ต้องตรงตำแหน่งที่กำหนดไว้ */
  const FRAME_MAX = 6, frames = { strip2: [], strip3: [], strip4: [], single: [] }, framesP = {};
  function detectWindows(im) {
    try {
      const w = im.naturalWidth, h = im.naturalHeight, N = w * h, c = mk(w, h), x = c.getContext('2d');
      x.drawImage(im, 0, 0);
      const d = x.getImageData(0, 0, w, h).data, lab = new Uint8Array(N), stack = new Int32Array(N), out = [];
      for (let i = 0; i < N; i++) if (d[i * 4 + 3] < 128) lab[i] = 1;
      for (let s0 = 0; s0 < N; s0++) {
        if (lab[s0] !== 1) continue;
        let sp = 0, x0 = w, y0 = h, x1 = -1, y1 = -1, area = 0, edge = false;
        stack[sp++] = s0; lab[s0] = 2;
        while (sp) {
          const p = stack[--sp], px = p % w, py = (p - px) / w;
          area++; if (px < x0) x0 = px; if (px > x1) x1 = px; if (py < y0) y0 = py; if (py > y1) y1 = py;
          if (px === 0 || py === 0 || px === w - 1 || py === h - 1) edge = true;
          if (px > 0 && lab[p - 1] === 1) { lab[p - 1] = 2; stack[sp++] = p - 1; }
          if (px < w - 1 && lab[p + 1] === 1) { lab[p + 1] = 2; stack[sp++] = p + 1; }
          if (py > 0 && lab[p - w] === 1) { lab[p - w] = 2; stack[sp++] = p - w; }
          if (py < h - 1 && lab[p + w] === 1) { lab[p + w] = 2; stack[sp++] = p + w; }
        }
        if (!edge && area > N * 0.01) out.push({ x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 });
      }
      out.sort(function (a, b) { return a.y - b.y || a.x - b.x; });
      return out;
    } catch (e) { return null; } // อ่านพิกเซลไม่ได้ (เช่น เปิดไฟล์ตรง ๆ ไม่ผ่านเว็บ)
  }
  function loadFrames(fmt) {
    if (framesP[fmt]) return framesP[fmt];
    const tries = [];
    for (let i = 1; i <= FRAME_MAX; i++) tries.push(new Promise(function (res) {
      const im = new Image(); im.onload = function () { res(im); }; im.onerror = function () { res(null); }; im.src = 'frames/' + fmt + '-' + i + '.png';
    }));
    framesP[fmt] = Promise.all(tries).then(function (a) {
      frames[fmt] = a.filter(Boolean);
      frames[fmt].forEach(function (im) { im._win = detectWindows(im); });
    });
    return framesP[fmt];
  }
  const customFrame = function () { const a = frames[st.format] || []; return a.length ? a[Math.min(st.frameIdx || 0, a.length - 1)] : null; };
  function frameSlots(im, fmt) { // ช่องรูปของกรอบนี้ (พิกัดบนภาพที่ประกอบ) หรือ null ถ้าตรวจไม่พบครบตามรูปแบบ
    const L = LAYOUT[fmt], win = im._win;
    if (!win || win.length !== L.n) return null;
    const sx = L.w / im.naturalWidth, sy = L.h / im.naturalHeight, pad = 3; // ขยายออกเล็กน้อย ให้รูปซ้อนใต้ขอบกรอบ ไม่เหลือเส้นขาว
    return win.map(function (r) {
      const x0 = Math.max(0, Math.floor((r.x - pad) * sx)), y0 = Math.max(0, Math.floor((r.y - pad) * sy));
      const x1 = Math.min(L.w, Math.ceil((r.x + r.w + pad) * sx)), y1 = Math.min(L.h, Math.ceil((r.y + r.h + pad) * sy));
      return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
    });
  }
  function frameIssue(im, fmt) { // เตือนเมื่อกรอบใช้งานไม่ได้ตามที่คาด
    const L = LAYOUT[fmt];
    if (Math.abs(im.naturalWidth / im.naturalHeight / (L.w / L.h) - 1) > 0.03) return 'สัดส่วนภาพไม่ตรง (ควร ' + L.w + '×' + L.h + ') ภาพจะบิด';
    if (im._win && im._win.length !== L.n) return 'พบช่องรูป ' + im._win.length + ' ช่อง (ต้องมี ' + L.n + ' ช่อง และโปร่งใส)';
    return '';
  }

  /* ================= ทั่วไป: หน้าจอ, toast, busy ================= */
  let toastT = 0;
  function toast(msg, ms) {
    const t = $('#toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(toastT); toastT = setTimeout(function () { t.classList.remove('show'); }, ms || 2600);
  }
  function busy(msg) { $('#busyMsg').textContent = msg || 'กำลังทำงาน…'; $('#busy').classList.add('show'); }
  function unbusy() { $('#busy').classList.remove('show'); }
  function openModal(id) { $('#' + id).classList.add('show'); }
  function closeModal(id) { $('#' + id).classList.remove('show'); }

  let curScreen = 's-start';
  function show(id) {
    curScreen = id;
    $$('.screen').forEach(function (s) { s.classList.toggle('active', s.id === id); });
    $('#btnHome').hidden = id === 's-start';
    if (id === 's-theme') enterTheme();
    if (id === 's-shoot') enterShoot();
    touch();
  }

  /* ================= หน้าเริ่ม / ข้อความ / โลโก้ ================= */
  let logoImg = null;
  function applyTexts() {
    $('#tTitle1').textContent = S.title1; $('#tTitle2').textContent = S.title2; $('#tFooter').textContent = S.footer;
    const lg = $('#logoShow');
    if (S.logo) { lg.src = S.logo; lg.hidden = false; } else { lg.hidden = true; lg.removeAttribute('src'); }
    logoImg = null;
    if (S.logo) { const im = new Image(); im.onload = function () { logoImg = im; }; im.src = S.logo; }
  }

  /* ================= 2 รูปแบบ ================= */
  function chooseFormat(fmt) { st.format = fmt; st.frameIdx = 0; show('s-theme'); }

  /* ================= 3 ธีม + ฉาก ================= */
  function enterTheme() {
    const f = st.format;
    if (!framesP[f]) busy('กำลังโหลดกรอบภาพ…');
    loadFrames(f).then(function () { unbusy(); if (curScreen === 's-theme') renderTheme(); });
  }
  function renderTheme() {
    const cf = frames[st.format] || [], box = $('#themeCards'), title = document.querySelector('#s-theme h3');
    box.innerHTML = '';
    let sceneIds;
    if (cf.length) { // มีกรอบที่ออกแบบเอง → ใช้แทนธีมเดิม
      title.textContent = 'เลือกกรอบภาพ';
      if (st.frameIdx >= cf.length) st.frameIdx = 0;
      cf.forEach(function (im, i) {
        if (im._issue === undefined) im._issue = frameIssue(im, st.format);
        const b = document.createElement('button'); b.className = 'card' + (i === st.frameIdx ? ' sel' : '');
        const p = document.createElement('img'); p.className = 'frameprev'; p.src = im.src; p.alt = '';
        b.appendChild(p); b.appendChild(document.createTextNode('กรอบ ' + (i + 1)));
        if (im._issue) { const w = document.createElement('small'); w.style.color = '#ffb36b'; w.textContent = '⚠ ' + im._issue; b.appendChild(w); }
        b.onclick = function () { if (i !== st.frameIdx) st.shots = []; st.frameIdx = i; renderTheme(); }; // ช่องรูปแต่ละกรอบขนาดไม่เท่ากัน ต้องถ่ายใหม่
        box.appendChild(b);
      });
      document.documentElement.style.setProperty('--a', '#ff8a3d');
      sceneIds = Object.keys(PB.SCENES).filter(function (id) { return id !== 'none'; }).concat(['none']);
    } else {
      title.textContent = 'เลือกธีมกรอบภาพ';
      PB.THEMES.forEach(function (t) {
        const b = document.createElement('button'); b.className = 'card' + (t.id === st.theme ? ' sel' : ''); b.dataset.theme = t.id;
        b.innerHTML = '<div class="themeprev" style="--tc:' + t.frame.border + '"><b style="background:' + t.frame.headBg + '"></b><b style="background:' + t.frame.bg + '"></b><b style="background:' + t.frame.accent + '"></b></div>' + t.name + '<small>' + t.desc + '</small>';
        b.onclick = function () { st.theme = t.id; st.scene = t.scenes[0]; renderTheme(); };
        box.appendChild(b);
      });
      const th = themeOf(st.theme);
      document.documentElement.style.setProperty('--a', th.ui[0]);
      sceneIds = th.scenes.concat(['none']);
    }
    const sc = $('#sceneCards'); sc.innerHTML = '';
    sceneIds.forEach(function (id) {
      const b = document.createElement('button'); b.className = 'scene' + (id === st.scene ? ' sel' : '');
      if (id === 'none') b.innerHTML = '<div class="noscene">📷</div>' + PB.SCENES.none.name;
      else { const c = mk(160, 120); PB.drawScene(id, c.getContext('2d'), 0, 0, 160, 120); b.appendChild(c); b.appendChild(document.createTextNode(PB.SCENES[id].name)); }
      b.onclick = function () { st.scene = id; renderTheme(); };
      sc.appendChild(b);
    });
    $('#sceneNote').style.visibility = st.scene === 'none' ? 'hidden' : 'visible';
    if (st.scene !== 'none') loadSeg().catch(function () { /* แจ้งตอนใช้จริง */ });
  }

  /* ================= กล้อง ================= */
  const video = $('#cam');
  let stream = null;
  async function startCamera() {
    $('#camErr').style.display = 'none';
    if (stream && stream.active) { try { await video.play(); } catch (e) { /* ignore */ } return true; }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      return camError('เบราว์เซอร์นี้เปิดกล้องไม่ได้ หรือหน้านี้ไม่ได้เปิดผ่าน https\nกรุณาเปิดด้วย Chrome / Safari และใช้ลิงก์ https://');
    }
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
    } catch (e) {
      const name = (e && e.name) || '';
      if (name === 'NotAllowedError' || name === 'SecurityError') return camError('ยังไม่ได้อนุญาตใช้กล้อง\nกรุณากด "อนุญาต" ที่หน้าต่างของเบราว์เซอร์ แล้วลองอีกครั้ง');
      if (name === 'NotFoundError' || name === 'OverconstrainedError') return camError('ไม่พบกล้องในเครื่องนี้');
      if (name === 'NotReadableError') return camError('กล้องถูกโปรแกรมอื่นใช้อยู่ กรุณาปิดโปรแกรมนั้นแล้วลองอีกครั้ง');
      return camError('เปิดกล้องไม่สำเร็จ: ' + (e && e.message || name));
    }
    video.srcObject = stream; video.muted = true; video.setAttribute('playsinline', '');
    try { await video.play(); } catch (e) { /* บางเครื่อง autoplay ต้องรอ */ }
    for (let i = 0; i < 50 && !video.videoWidth; i++) await sleep(100);
    if (!video.videoWidth) return camError('กล้องไม่ส่งภาพ กรุณาลองอีกครั้ง');
    return true;
  }
  function camError(msg) { $('#camErrMsg').innerText = msg; $('#camErr').style.display = 'flex'; return false; }
  function stopCamera() { if (stream) { stream.getTracks().forEach(function (t) { t.stop(); }); stream = null; video.srcObject = null; } }
  document.addEventListener('visibilitychange', function () { if (document.hidden && curScreen !== 's-shoot') stopCamera(); });

  function captureShot(slot) {
    const vw = video.videoWidth, vh = video.videoHeight, ar = slot.w / slot.h;
    let sw = vw, sh = vw / ar;
    if (sh > vh) { sh = vh; sw = vh * ar; }
    const c = mk(slot.w, slot.h), x = c.getContext('2d');
    if (S.mirror) { x.translate(slot.w, 0); x.scale(-1, 1); }
    x.drawImage(video, (vw - sw) / 2, (vh - sh) / 2, sw, sh, 0, 0, slot.w, slot.h);
    return c;
  }

  /* ================= 4 ถ่ายภาพ ================= */
  async function enterShoot() {
    const sl = slotsOf(st.format);
    $('#camwrap').style.setProperty('--ar', (sl[0].w / sl[0].h).toFixed(4));
    video.classList.toggle('mirror', !!S.mirror);
    if (st.retake == null && st.shots.length === 0) st.shots = new Array(sl.length);
    renderThumbs();
    const rt = st.retake;
    $('#btnShoot').textContent = rt == null ? '▶ เริ่มนับถอยหลัง' : '▶ ถ่ายช็อตที่ ' + (rt + 1) + ' ใหม่';
    $('#shootHint').textContent = rt == null ? (sl.length > 1 ? 'จะถ่ายต่อเนื่อง ' + sl.length + ' ช็อต เปลี่ยนท่าได้ทุกช็อต' : 'เตรียมท่า แล้วกดเริ่มนับถอยหลัง') : 'ถ่ายใหม่เฉพาะช็อตนี้';
    $('#btnShootBack').dataset.go = rt == null ? 's-theme' : 's-review';
    setCount('');
    await startCamera();
  }
  function renderThumbs() {
    const box = $('#thumbs'); box.innerHTML = '';
    const n = slotsOf(st.format).length;
    for (let i = 0; i < n; i++) {
      const s = st.shots[i];
      if (s) { const c = mk(s.raw.width, s.raw.height); c.getContext('2d').drawImage(s.raw, 0, 0); box.appendChild(c); }
      else { const d = document.createElement('div'); d.className = 'ph'; d.textContent = String(i + 1); box.appendChild(d); }
    }
  }
  function setCount(txt, small) { const c = $('#count'); c.textContent = txt; c.classList.toggle('small', !!small); }
  function flash() { const f = $('#flash'); f.classList.remove('go'); void f.offsetWidth; f.classList.add('go'); }

  async function shootSequence() {
    if (st.shooting) return;
    if (!(stream && stream.active && video.videoWidth)) { if (!(await startCamera())) return; }
    st.shooting = true; $('#btnShoot').disabled = true; $('#btnShootBack').disabled = true;
    const sl = slotsOf(st.format);
    const idx = st.retake != null ? [st.retake] : sl.map(function (_, i) { return i; });
    try {
      for (let k = 0; k < idx.length; k++) {
        const i = idx[k];
        for (let n = S.countdown; n >= 1; n--) { setCount(String(n)); await sleep(1000); }
        setCount(''); flash();
        st.shots[i] = { raw: captureShot(sl[i]), cut: null, cutP: null, cutFail: false };
        renderThumbs();
        if (st.scene !== 'none') prepareCut(st.shots[i]);
        if (k < idx.length - 1) { setCount('ช็อตต่อไป…', true); await sleep(1100); setCount(''); }
      }
    } finally {
      st.shooting = false; $('#btnShoot').disabled = false; $('#btnShootBack').disabled = false; setCount('');
    }
    st.retake = null;
    goReview();
  }

  /* ================= ตัดฉากหลัง (MediaPipe Selfie Segmentation) ================= */
  let segP = null, seg = null, segPending = null, segQueue = Promise.resolve();
  function loadSeg() {
    if (segP) return segP;
    segP = new Promise(function (res, rej) {
      const s = document.createElement('script'); s.src = MP_BASE + 'selfie_segmentation.js'; s.crossOrigin = 'anonymous';
      s.onload = function () {
        try {
          seg = new window.SelfieSegmentation({ locateFile: function (f) { return MP_BASE + f; } });
          seg.setOptions({ modelSelection: 0 });
          seg.onResults(function (r) { if (segPending) segPending(r); });
          seg.initialize().then(function () { res(seg); }).catch(rej);
        } catch (e) { rej(e); }
      };
      s.onerror = function () { rej(new Error('โหลดตัวตัดฉากไม่ได้')); };
      document.head.appendChild(s);
    });
    segP.catch(function () { segP = null; }); // ให้ลองใหม่ได้
    return segP;
  }
  function segmentMask(canvas) { // เรียงคิว ทีละภาพ
    const run = function () {
      return loadSeg().then(function () {
        return new Promise(function (res, rej) {
          const to = setTimeout(function () { segPending = null; rej(new Error('ตัดฉากนานเกินไป')); }, 30000);
          segPending = function (r) {
            clearTimeout(to); segPending = null;
            const m = mk(canvas.width, canvas.height), x = m.getContext('2d');
            x.drawImage(r.segmentationMask, 0, 0, canvas.width, canvas.height);
            res(m);
          };
          seg.send({ image: canvas }).catch(function (e) { clearTimeout(to); segPending = null; rej(e); });
        });
      });
    };
    const p = segQueue.then(run, run);
    segQueue = p.catch(function () { /* คิวไม่ติด */ });
    return p;
  }
  function buildCut(raw, mask) { // เก็บเฉพาะคน (ใช้ช่อง alpha ของ mask)
    const c = mk(raw.width, raw.height), x = c.getContext('2d');
    x.drawImage(mask, 0, 0);
    x.globalCompositeOperation = 'source-in';
    x.drawImage(raw, 0, 0);
    return c;
  }
  function prepareCut(shot) {
    shot.cutP = segmentMask(shot.raw).then(function (m) { shot.cut = buildCut(shot.raw, m); })
      .catch(function (e) { console.warn('ตัดฉากไม่สำเร็จ', e); shot.cutFail = true; });
    return shot.cutP;
  }

  /* ================= ประกอบภาพ ================= */
  let fontsOK = false;
  async function ensureFonts() {
    if (fontsOK) return;
    try {
      await Promise.race([Promise.all([
        document.fonts.load('700 40px Kanit', 'วันแห่งความสำเร็จ 2569'), document.fonts.load('400 28px Kanit', 'ระดับชั้นมัธยมศึกษา')
      ]), sleep(2500)]);
    } catch (e) { /* ใช้ฟอนต์สำรอง */ }
    fontsOK = true;
  }
  function wrapLines(ctx, text, maxW) {
    const parts = (window.Intl && Intl.Segmenter)
      ? Array.from(new Intl.Segmenter('th', { granularity: 'word' }).segment(text)).map(function (s) { return s.segment; })
      : text.split('');
    const lines = []; let cur = '';
    parts.forEach(function (w) {
      const t = cur + w;
      if (ctx.measureText(t).width > maxW && cur) { lines.push(cur.trim()); cur = w.replace(/^\s+/, ''); } else cur = t;
    });
    if (cur.trim()) lines.push(cur.trim());
    return lines;
  }
  function fitText(ctx, text, maxW, maxH, start, weight, min) {
    for (let size = start; size >= min; size -= 2) {
      ctx.font = weight + ' ' + size + 'px ' + FONT;
      const lines = wrapLines(ctx, text, maxW), lh = size * 1.28;
      if (lines.length * lh <= maxH) return { lines: lines, size: size, lh: lh };
    }
    ctx.font = weight + ' ' + min + 'px ' + FONT;
    return { lines: wrapLines(ctx, text, maxW), size: min, lh: min * 1.28 };
  }
  function drawTextBlock(ctx, blk, cx, y, color, align) {
    ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'top';
    ctx.font = blk.fontStr;
    blk.lines.forEach(function (l, i) { ctx.fillText(l, cx, y + i * blk.lh); });
  }

  function drawFrameBase(x, th, L, fmt, sl) {
    const f = th.frame, W = L.w, H = L.h, single = fmt === 'single', u = single ? 2 : 1;
    x.fillStyle = f.bg; x.fillRect(0, 0, W, H);
    // แถบหัว + ท้าย
    x.fillStyle = f.headBg; x.fillRect(0, 0, W, L.head);
    if (f.deco === 'yearbook') {
      x.fillStyle = f.accent; x.fillRect(0, L.head, W, 6 * u); x.fillRect(0, L.head + 12 * u, W, 2 * u);
      x.strokeStyle = f.accent; x.lineWidth = 4 * u; x.strokeRect(10 * u, 10 * u, W - 20 * u, H - 20 * u);
      x.fillStyle = f.headBg; x.fillRect(0, H - L.foot, W, L.foot);
      x.fillStyle = f.accent; x.fillRect(0, H - L.foot - 6 * u, W, 6 * u);
    } else if (f.deco === 'sea') {
      function wave(y0, col, amp, ph) { x.fillStyle = col; x.beginPath(); x.moveTo(0, y0 + amp * 3); for (let px = 0; px <= W; px += 6) x.lineTo(px, y0 + Math.sin(px / (W / 7) + ph) * amp); x.lineTo(W, y0 - 40 * u); x.lineTo(0, y0 - 40 * u); x.closePath(); }
      wave(L.head + 10 * u, f.accent, 9 * u, 0); x.fill();
      x.fillStyle = f.headBg; x.fillRect(0, 0, W, L.head - 4 * u);
      wave(L.head - 4 * u, f.headBg, 9 * u, 1.6); x.fill();
      x.fillStyle = f.headBg; x.fillRect(0, H - L.foot, W, L.foot);
      x.beginPath(); x.moveTo(0, H - L.foot);
      for (let px = 0; px <= W; px += 6) x.lineTo(px, H - L.foot - 8 * u - Math.sin(px / (W / 7)) * 8 * u);
      x.lineTo(W, H - L.foot); x.closePath(); x.fill();
    } else { // pop
      x.fillStyle = f.accent; x.globalAlpha = 0.45;
      for (let i = 0; i < 18; i++) { x.beginPath(); x.arc(((i * 97) % W), 20 * u + ((i * 53) % (L.head - 40 * u)), (6 + (i % 4) * 3) * u, 0, 7); x.fill(); }
      x.globalAlpha = 1;
      x.fillStyle = f.border; x.fillRect(0, L.head, W, 8 * u);
      x.fillStyle = f.accent; x.fillRect(0, H - L.foot, W, L.foot);
      x.fillStyle = f.border; x.fillRect(0, H - L.foot - 8 * u, W, 8 * u);
      x.strokeStyle = f.border; x.lineWidth = 12 * u; x.strokeRect(6 * u, 6 * u, W - 12 * u, H - 12 * u);
      sl.forEach(function (r) { x.fillStyle = f.border; x.fillRect(r.x + 10 * u, r.y + 10 * u, r.w, r.h); }); // เงาแข็ง
    }
    // ข้อความหัว (+โลโก้)
    const pad = (single ? 36 : 22), headH = L.head - pad * 2; let tx0 = L.m, tx1 = W - L.m;
    if (logoImg) {
      const box = Math.min(headH, single ? 260 : 120), ly = (L.head - box) / 2;
      const sc = Math.min(box / logoImg.width, box / logoImg.height), lw = logoImg.width * sc, lh = logoImg.height * sc;
      x.drawImage(logoImg, L.m + (box - lw) / 2, ly + (box - lh) / 2, lw, lh);
      tx0 = L.m + box + (single ? 30 : 16);
    }
    const tw = tx1 - tx0, cx = (tx0 + tx1) / 2;
    const b1 = fitText(x, S.title1, tw, headH * 0.5, single ? 66 : 34, 700, single ? 30 : 16); b1.fontStr = x.font;
    const b2 = fitText(x, S.title2, tw, headH * 0.4, single ? 44 : 22, 400, single ? 22 : 12); b2.fontStr = x.font;
    const hh = b1.lines.length * b1.lh + 6 * u + b2.lines.length * b2.lh;
    let y = (L.head - hh) / 2;
    drawTextBlock(x, b1, cx, y, f.headInk, 'center'); y += b1.lines.length * b1.lh + 6 * u;
    drawTextBlock(x, b2, cx, y, f.deco === 'pop' ? f.ink : f.headInk, 'center');
    // ข้อความท้าย
    const fb = fitText(x, S.footer, W - 2 * L.m, L.foot * 0.5, single ? 64 : 34, 600, single ? 26 : 14); fb.fontStr = x.font;
    const fh = fb.lines.length * fb.lh;
    drawTextBlock(x, fb, W / 2, H - L.foot + (L.foot - fh) / 2 + (f.deco === 'sea' ? 4 * u : 0), f.deco === 'pop' ? f.ink : (f.deco === 'sea' || f.deco === 'yearbook' ? f.headInk : f.ink), 'center');
  }
  function drawSlotBorder(x, th, r, fmt) {
    const f = th.frame, u = fmt === 'single' ? 2 : 1;
    x.save();
    if (f.deco === 'yearbook') { x.strokeStyle = f.accent; x.lineWidth = 6 * u; x.strokeRect(r.x - 3 * u, r.y - 3 * u, r.w + 6 * u, r.h + 6 * u); x.strokeStyle = f.ink; x.lineWidth = 2 * u; x.strokeRect(r.x - 8 * u, r.y - 8 * u, r.w + 16 * u, r.h + 16 * u); }
    else if (f.deco === 'sea') { x.strokeStyle = '#fff'; x.lineWidth = 10 * u; x.strokeRect(r.x - 5 * u, r.y - 5 * u, r.w + 10 * u, r.h + 10 * u); x.strokeStyle = f.accent; x.lineWidth = 3 * u; x.strokeRect(r.x - 11 * u, r.y - 11 * u, r.w + 22 * u, r.h + 22 * u); }
    else { x.strokeStyle = f.border; x.lineWidth = 8 * u; x.strokeRect(r.x - 4 * u, r.y - 4 * u, r.w + 8 * u, r.h + 8 * u); }
    x.restore();
  }
  async function compose() {
    await ensureFonts();
    const L = LAYOUT[st.format], th = themeOf(st.theme), sl = slotsOf(st.format);
    const c = mk(L.w, L.h), x = c.getContext('2d'), cf = customFrame();
    if (cf) { x.fillStyle = '#fff'; x.fillRect(0, 0, L.w, L.h); } else drawFrameBase(x, th, L, st.format, sl);
    sl.forEach(function (r, i) {
      const s = st.shots[i];
      x.save(); x.beginPath(); x.rect(r.x, r.y, r.w, r.h); x.clip();
      if (!s) { x.fillStyle = '#d8d8d8'; x.fillRect(r.x, r.y, r.w, r.h); }
      else if (st.scene !== 'none' && s.cut) { PB.drawScene(st.scene, x, r.x, r.y, r.w, r.h); x.drawImage(s.cut, r.x, r.y, r.w, r.h); }
      else x.drawImage(s.raw, r.x, r.y, r.w, r.h);
      x.restore();
      if (!cf) drawSlotBorder(x, th, r, st.format);
    });
    if (cf) x.drawImage(cf, 0, 0, L.w, L.h); // กรอบทับบนรูปถ่าย
    return c;
  }

  /* ================= 5 ตรวจรูป ================= */
  async function goReview() {
    show('s-review');
    const pend = st.shots.filter(function (s) { return s && s.cutP; }).map(function (s) { return s.cutP; });
    if (st.scene !== 'none' && pend.length) busy('กำลังตัดฉากหลัง… (ครั้งแรกอาจใช้เวลาสักครู่)');
    try { await Promise.all(pend); } finally { unbusy(); }
    if (st.scene !== 'none' && st.shots.some(function (s) { return s && s.cutFail; })) toast('ตัดฉากหลังไม่สำเร็จ ใช้ภาพจริงแทน (ตรวจอินเทอร์เน็ต)', 4200);
    st.composed = await compose();
    const im = new Image(); im.src = st.composed.toDataURL('image/jpeg', 0.88);
    $('#reviewView').innerHTML = ''; $('#reviewView').appendChild(im);
    const rt = $('#retakes'); rt.innerHTML = '';
    st.shots.forEach(function (_, i) {
      const b = document.createElement('button'); b.className = 'btn'; b.textContent = st.format === 'single' ? '↺ ถ่ายใหม่' : '↺ ช็อต ' + (i + 1);
      b.onclick = function () { st.retake = i; show('s-shoot'); };
      rt.appendChild(b);
    });
  }
  function useThis() { st.final = st.composed; st.uploadId = null; st.galleryDone = false; goResult(); }

  /* ================= 6 ผลลัพธ์ ================= */
  function goResult() {
    show('s-result');
    const im = new Image(); im.src = st.final.toDataURL('image/jpeg', 0.9);
    $('#resultView').innerHTML = ''; $('#resultView').appendChild(im);
    $('#aGallery').classList.remove('done'); $('#aGallery').innerHTML = '<span class="ic">🖼️</span>ขึ้นจอแกลเลอรี';
    $('#aQr').style.display = PB.db ? '' : 'none';
    $('#aGallery').style.display = PB.db ? '' : 'none';
  }
  const isTouch = function () { return window.matchMedia && matchMedia('(pointer:coarse)').matches; };
  const stamp = function () { const d = new Date(), p = function (n) { return String(n).padStart(2, '0'); }; return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds()); };
  const toBlob = function (c, q) { return new Promise(function (r) { c.toBlob(r, 'image/jpeg', q); }); };

  async function saveToDevice() {
    const blob = await toBlob(st.final, 0.95), name = 'photobooth-' + stamp() + '.jpg';
    const file = new File([blob], name, { type: 'image/jpeg' });
    if (isTouch() && navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: 'Photo Booth' }); return; }
      catch (e) { if (e && e.name === 'AbortError') return; /* ไม่ได้ → ดาวน์โหลดแทน */ }
    }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 20000);
    toast('บันทึกรูปแล้ว (ดูในโฟลเดอร์ ดาวน์โหลด)');
  }

  function jpegUnder(canvas, maxLen) {
    let c = canvas;
    for (let round = 0; round < 4; round++) {
      for (let q = 0.9; q >= 0.5; q -= 0.08) { const u = c.toDataURL('image/jpeg', q); if (u.length <= maxLen) return u; }
      const n = mk(Math.round(c.width * 0.85), Math.round(c.height * 0.85)); n.getContext('2d').drawImage(c, 0, 0, n.width, n.height); c = n;
    }
    return c.toDataURL('image/jpeg', 0.5);
  }
  async function ensureUploaded() {
    if (st.uploadId) return st.uploadId;
    if (!PB.db) throw new Error('nofirebase');
    const id = PB.newId(), exp = PB.expireTs();
    const dataUrl = jpegUnder(st.final, 780000);
    const batch = PB.db.batch();
    batch.set(PB.db.collection(PB.COL.photos).doc(id), { dataUrl: dataUrl, kind: st.format, createdAt: PB.nowTs(), expireAt: exp });
    batch.set(PB.db.collection(PB.COL.index).doc(id), { kind: st.format, expireAt: exp });
    await batch.commit();
    st.uploadId = id; return id;
  }
  async function showQr() {
    busy('กำลังอัปโหลดรูป…');
    try {
      const id = await ensureUploaded();
      const url = PB.pageUrl('download.html', S.baseUrl) + '?id=' + id;
      if (typeof qrcode !== 'function') throw new Error('โหลดตัวสร้าง QR ไม่ได้ (ตรวจอินเทอร์เน็ต)');
      const q = qrcode(0, 'M'); q.addData(url); q.make();
      $('#qrImg').src = q.createDataURL(8, 2); $('#qrUrl').textContent = url;
      $('#qrWarn').textContent = (PB.isLocalHost() && !S.baseUrl) ? '⚠ หน้านี้เปิดจากเครื่องตัวเอง (localhost) มือถือจะสแกนไม่ติด ให้เปิดจากเว็บจริง หรือใส่ "ที่อยู่เว็บสำหรับ QR" ในเมนูครู' : 'ลิงก์นี้ใช้ได้ 72 ชั่วโมง';
      openModal('qrModal');
    } catch (e) { toast(e.message === 'nofirebase' ? 'ยังไม่ได้ตั้งค่า Firebase (ดูคู่มือ)' : 'อัปโหลดไม่สำเร็จ: ' + e.message, 4200); }
    finally { unbusy(); }
  }
  async function sendGallery() {
    if (st.galleryDone) return;
    busy('กำลังส่งขึ้นจอแกลเลอรี…');
    try {
      const id = await ensureUploaded();
      const tw = st.format === 'single' ? 380 : 260, t = mk(tw, Math.round(st.final.height * tw / st.final.width));
      t.getContext('2d').drawImage(st.final, 0, 0, t.width, t.height);
      await PB.db.collection(PB.COL.gallery).doc(id).set({ thumb: t.toDataURL('image/jpeg', 0.66), kind: st.format, createdAt: PB.nowTs(), expireAt: PB.expireTs() });
      st.galleryDone = true; const b = $('#aGallery'); b.classList.add('done'); b.innerHTML = '<span class="ic">✅</span>ส่งขึ้นจอแล้ว';
      toast('ส่งรูปขึ้นจอแกลเลอรีแล้ว');
    } catch (e) { toast(e.message === 'nofirebase' ? 'ยังไม่ได้ตั้งค่า Firebase (ดูคู่มือ)' : 'ส่งไม่สำเร็จ: ' + e.message, 4200); }
    finally { unbusy(); }
  }
  function printMode() {
    if (S.printMode === 'local') return 'local';
    if (S.printMode === 'queue') return PB.db ? 'queue' : 'local';
    return (isTouch() && PB.db) ? 'queue' : 'local';
  }
  async function printNow() {
    if (printMode() === 'queue') {
      busy('กำลังส่งงานไปเครื่องปริ้นท์…');
      try {
        const id = await ensureUploaded();
        await PB.db.collection(PB.COL.print).add({ photoId: id, kind: st.format, status: 'queued', createdAt: PB.nowTs(), expireAt: PB.expireTs() });
        toast('ส่งเข้าคิวปริ้นท์แล้ว — รับรูปที่เครื่องปริ้นท์ได้เลย', 4200);
      } catch (e) { toast('ส่งคิวปริ้นท์ไม่สำเร็จ: ' + e.message, 4200); }
      finally { unbusy(); }
      return;
    }
    const url = st.final.toDataURL('image/jpeg', 0.95), pa = $('#printArea'); pa.innerHTML = '';
    const one = st.format === 'single' || st.format === 'strip2';
    for (let i = 0; i < (one ? 1 : 2); i++) { const im = new Image(); im.className = st.format === 'single' ? 'single' : (one ? 'wide' : 'strip'); im.src = url; pa.appendChild(im); }
    await Promise.all(Array.from(pa.children).map(function (im) { return im.decode().catch(function () { /* ignore */ }); }));
    window.print();
  }
  window.addEventListener('afterprint', function () { $('#printArea').innerHTML = ''; });

  /* ================= เริ่มใหม่ / ไม่มีใครใช้งาน ================= */
  function resetAll() {
    st.format = null; st.shots = []; st.composed = null; st.final = null; st.uploadId = null; st.galleryDone = false; st.retake = null; st.shooting = false;
    st.theme = PB.THEMES[0].id; st.scene = PB.THEMES[0].scenes[0]; st.frameIdx = 0;
    document.documentElement.style.setProperty('--a', '#ff8a3d');
    ['qrModal', 'pinModal', 'adminModal', 'busy'].forEach(closeModal);
    stopCamera(); show('s-start');
  }
  let lastTouch = Date.now();
  function touch() { lastTouch = Date.now(); }
  ['pointerdown', 'keydown'].forEach(function (ev) { document.addEventListener(ev, touch, true); });
  setInterval(function () {
    if (curScreen === 's-start' || st.shooting) return;
    if (Date.now() - lastTouch > S.idle * 1000) resetAll();
  }, 5000);

  /* ================= เมนูครู ================= */
  let hotN = 0, hotT = 0;
  $('#adminHot').addEventListener('pointerdown', function () {
    hotN++; clearTimeout(hotT); hotT = setTimeout(function () { hotN = 0; }, 3000);
    if (hotN >= 5) { hotN = 0; $('#pinInput').value = ''; openModal('pinModal'); setTimeout(function () { $('#pinInput').focus(); }, 100); }
  });
  function openAdmin() {
    $('#setTitle1').value = S.title1; $('#setTitle2').value = S.title2; $('#setFooter').value = S.footer;
    $('#setCount').value = S.countdown; $('#setIdle').value = S.idle; $('#setMirror').checked = !!S.mirror;
    $('#setPrint').value = S.printMode; $('#setBase').value = S.baseUrl; $('#setPin').value = S.pin;
    const p = $('#setLogoPrev'); if (S.logo) { p.src = S.logo; p.hidden = false; } else p.hidden = true;
    $('#setLogo').value = '';
    $('#fbState').textContent = PB.db ? '✅ เชื่อม Firebase แล้ว (QR / แกลเลอรี / คิวปริ้นท์ ใช้ได้)' : '⚠ ยังไม่ได้ตั้งค่า Firebase — QR / แกลเลอรี / คิวปริ้นท์ จะยังไม่ทำงาน (ดูคู่มือ)';
    openModal('adminModal');
  }
  let pendingLogo;
  $('#setLogo').addEventListener('change', function (e) {
    const f = e.target.files && e.target.files[0]; if (!f) return;
    const fr = new FileReader();
    fr.onload = function () {
      const im = new Image();
      im.onload = function () {
        const sc = Math.min(1, 480 / Math.max(im.width, im.height)), c = mk(Math.round(im.width * sc), Math.round(im.height * sc));
        c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
        pendingLogo = c.toDataURL('image/png'); const p = $('#setLogoPrev'); p.src = pendingLogo; p.hidden = false;
      };
      im.src = fr.result;
    };
    fr.readAsDataURL(f);
  });
  $('#btnLogoClear').onclick = function () { pendingLogo = ''; $('#setLogoPrev').hidden = true; $('#setLogo').value = ''; };
  $('#btnSaveSet').onclick = function () {
    const clamp = function (v, a, b, d) { v = parseInt(v, 10); return isNaN(v) ? d : Math.max(a, Math.min(b, v)); };
    S.title1 = $('#setTitle1').value.trim() || DEFAULTS.title1; S.title2 = $('#setTitle2').value.trim(); S.footer = $('#setFooter').value.trim();
    S.countdown = clamp($('#setCount').value, 1, 10, 3); S.idle = clamp($('#setIdle').value, 30, 900, 120);
    S.mirror = $('#setMirror').checked; S.printMode = $('#setPrint').value; S.baseUrl = $('#setBase').value.trim();
    S.pin = $('#setPin').value.trim() || DEFAULTS.pin;
    if (pendingLogo !== undefined) { S.logo = pendingLogo; pendingLogo = undefined; }
    if (saveSettings()) { applyTexts(); closeModal('adminModal'); toast('บันทึกการตั้งค่าแล้ว'); }
  };
  $('#btnCleanup').onclick = async function () {
    if (!PB.db) return toast('ยังไม่ได้ตั้งค่า Firebase');
    busy('กำลังลบรูปที่หมดอายุ…'); const n = await PB.cleanup(); unbusy(); toast('ลบรายการหมดอายุแล้ว ' + n + ' รายการ');
  };
  $('#pinOk').onclick = function () {
    if ($('#pinInput').value === S.pin) { closeModal('pinModal'); openAdmin(); } else { toast('รหัสไม่ถูกต้อง'); $('#pinInput').value = ''; }
  };
  $('#pinInput').addEventListener('keydown', function (e) { if (e.key === 'Enter') $('#pinOk').click(); });

  /* ================= ผูกปุ่ม ================= */
  $('#btnStart').onclick = function () {
    try { if (navigator.wakeLock) navigator.wakeLock.request('screen').catch(function () { /* ไม่รองรับก็ข้าม */ }); } catch (e) { /* ignore */ }
    show('s-format');
  };
  $$('[data-fmt]').forEach(function (b) { b.onclick = function () { chooseFormat(b.dataset.fmt); }; });
  document.addEventListener('click', function (e) {
    const g = e.target.closest('[data-go]');
    if (g && !g.disabled) { st.retake = null; if (g.dataset.go === 's-review') goReview(); else show(g.dataset.go); }
    const c = e.target.closest('[data-close]'); if (c) closeModal(c.dataset.close);
  });
  $('#btnToShoot').onclick = function () { st.shots = []; st.retake = null; show('s-shoot'); };
  $('#btnShoot').onclick = shootSequence;
  $('#btnCamRetry').onclick = function () { startCamera(); };
  $('#btnRetakeAll').onclick = function () { st.shots = []; st.retake = null; show('s-shoot'); };
  $('#btnUse').onclick = useThis;
  $('#aSave').onclick = saveToDevice;
  $('#aQr').onclick = showQr;
  $('#aPrint').onclick = printNow;
  $('#aGallery').onclick = sendGallery;
  $('#btnAgain').onclick = resetAll;
  $('#btnHome').onclick = resetAll;
  $('#btnFull').onclick = function () {
    const el = document.documentElement;
    if (document.fullscreenElement) document.exitFullscreen(); else if (el.requestFullscreen) el.requestFullscreen().catch(function () { toast('เครื่องนี้ไม่รองรับโหมดเต็มจอ'); }); else toast('เครื่องนี้ไม่รองรับโหมดเต็มจอ (บน iPad ให้เลือก "เพิ่มลงหน้าจอโฮม")');
  };

  /* ================= เริ่มทำงาน ================= */
  applyTexts();
  if (PB.initFirebase()) { PB.cleanup().catch(function () { /* ignore */ }); }
  window.__pb = { st: st, S: S, compose: compose, loadSeg: loadSeg, segmentMask: segmentMask, buildCut: buildCut, shootSequence: shootSequence, show: show }; // ใช้ตรวจสอบ/ทดสอบ
})();
