/* scenes.js — ธีมกรอบภาพ และฉากหลัง (วาดด้วยโค้ด ไม่ต้องใช้ไฟล์รูป)
   แก้สี/ชื่อธีมได้ที่ PB.THEMES  ·  เพิ่มฉากใหม่ได้ที่ PB.SCENES */
(function () {
  'use strict';
  const PB = (window.PB = window.PB || {});

  function rng(seed) { // ตัวสุ่มแบบคงที่ ให้ฉากเหมือนเดิมทุกครั้ง
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function grad(c, w, h, stops, horizontal) {
    const g = horizontal ? c.createLinearGradient(0, 0, w, 0) : c.createLinearGradient(0, 0, 0, h);
    stops.forEach(function (s) { g.addColorStop(s[0], s[1]); });
    return g;
  }
  function star(c, x, y, r, rot) {
    c.beginPath();
    for (let i = 0; i < 10; i++) {
      const rr = i % 2 ? r * 0.45 : r, a = rot + (Math.PI * i) / 5 - Math.PI / 2;
      c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    c.closePath();
  }

  /* ---------- ฉากหลัง: ฟังก์ชัน(ctx, w, h) วาดเต็มพื้นที่ ---------- */
  PB.SCENES = {
    none: { name: 'ใช้ฉากจริง' },

    stage: { name: 'เวทีรับวุฒิ', draw: function (c, w, h) {
      c.fillStyle = grad(c, w, h, [[0, '#0e1730'], [1, '#233a73']]); c.fillRect(0, 0, w, h);
      // ม่านแดงสองข้าง
      [[0, 1], [w, -1]].forEach(function (p) {
        const x0 = p[0], d = p[1], cw = w * 0.22;
        for (let i = 0; i < 6; i++) {
          const x = x0 + d * (cw / 6) * i;
          c.fillStyle = i % 2 ? '#7d1022' : '#a31a31';
          c.fillRect(d > 0 ? x : x - cw / 6, 0, cw / 6 + 1, h);
        }
      });
      c.fillStyle = '#d9b04a'; c.fillRect(0, 0, w, h * 0.05);
      // แสงสปอตไลต์
      const g = c.createRadialGradient(w / 2, h * 0.05, 0, w / 2, h * 0.7, h * 0.8);
      g.addColorStop(0, 'rgba(255,244,200,0.55)'); g.addColorStop(1, 'rgba(255,244,200,0)');
      c.fillStyle = g;
      c.beginPath(); c.moveTo(w * 0.45, 0); c.lineTo(w * 0.55, 0); c.lineTo(w * 0.9, h); c.lineTo(w * 0.1, h); c.closePath(); c.fill();
      // พื้นเวที
      c.fillStyle = grad(c, w, h, [[0, '#5b3a1e'], [1, '#2c1b0d']]);
      c.fillRect(0, h * 0.84, w, h * 0.16);
    } },

    classroom: { name: 'ห้องเรียน', draw: function (c, w, h) {
      c.fillStyle = '#f3ecd2'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#e1d6ae'; c.fillRect(0, h * 0.78, w, h * 0.22);       // พื้น
      c.fillStyle = '#b98a54'; c.fillRect(0, h * 0.78, w, h * 0.018);
      // กระดานดำ
      const bx = w * 0.14, by = h * 0.12, bw = w * 0.72, bh = h * 0.42;
      c.fillStyle = '#7a5230'; c.fillRect(bx - 8, by - 8, bw + 16, bh + 16);
      c.fillStyle = '#244a3c'; c.fillRect(bx, by, bw, bh);
      c.strokeStyle = 'rgba(255,255,255,0.8)'; c.lineWidth = Math.max(2, w * 0.006); c.lineCap = 'round';
      const r = rng(7);
      for (let i = 0; i < 5; i++) { // ลายชอล์ก
        const y = by + bh * (0.2 + i * 0.16);
        c.beginPath(); c.moveTo(bx + bw * 0.08, y);
        for (let k = 1; k <= 6; k++) c.lineTo(bx + bw * (0.08 + k * 0.13), y + (r() - 0.5) * bh * 0.05);
        c.stroke();
      }
      star(c, bx + bw * 0.86, by + bh * 0.2, bh * 0.1, 0.2); c.stroke();
      c.fillStyle = '#d9d2b4'; c.fillRect(bx, by + bh, bw, 10);            // รางชอล์ก
      // หน้าต่างซ้าย
      c.fillStyle = '#8ecbea'; c.fillRect(w * 0.02, h * 0.16, w * 0.09, h * 0.34);
      c.strokeStyle = '#fff'; c.lineWidth = 5; c.strokeRect(w * 0.02, h * 0.16, w * 0.09, h * 0.34);
      // โต๊ะ
      c.fillStyle = '#c99a62'; c.fillRect(w * 0.1, h * 0.7, w * 0.8, h * 0.05);
      c.fillStyle = '#8a6137'; c.fillRect(w * 0.14, h * 0.75, w * 0.03, h * 0.2); c.fillRect(w * 0.83, h * 0.75, w * 0.03, h * 0.2);
    } },

    fireworks: { name: 'พลุฉลอง', draw: function (c, w, h) {
      c.fillStyle = grad(c, w, h, [[0, '#070b1f'], [1, '#1d1b4d']]); c.fillRect(0, 0, w, h);
      const r = rng(21), cols = ['#ffd23d', '#ff5d8f', '#5de0ff', '#9dff7a', '#ffffff', '#ff9a3d'];
      for (let i = 0; i < 70; i++) { c.fillStyle = 'rgba(255,255,255,' + (0.3 + r() * 0.6) + ')'; c.fillRect(r() * w, r() * h, 2, 2); }
      for (let b = 0; b < 5; b++) {
        const cx = w * (0.15 + r() * 0.7), cy = h * (0.12 + r() * 0.45), R = Math.min(w, h) * (0.14 + r() * 0.12), col = cols[b % cols.length];
        c.strokeStyle = col; c.fillStyle = col; c.lineCap = 'round'; c.lineWidth = Math.max(2, w * 0.006);
        for (let k = 0; k < 28; k++) {
          const a = (k / 28) * Math.PI * 2;
          c.globalAlpha = 0.95;
          c.beginPath(); c.moveTo(cx + Math.cos(a) * R * 0.35, cy + Math.sin(a) * R * 0.35);
          c.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R); c.stroke();
          c.globalAlpha = 0.8; c.beginPath(); c.arc(cx + Math.cos(a) * R * 1.12, cy + Math.sin(a) * R * 1.12, w * 0.007, 0, 7); c.fill();
        }
        c.globalAlpha = 1;
      }
    } },

    pier: { name: 'ท่าเรือยามเย็น', draw: function (c, w, h) {
      const hz = h * 0.52;
      c.fillStyle = grad(c, w, hz, [[0, '#3b4a9a'], [0.45, '#e8638a'], [0.8, '#ffb25c'], [1, '#ffe29a']]); c.fillRect(0, 0, w, hz);
      c.fillStyle = '#fff3c4'; c.beginPath(); c.arc(w * 0.68, hz, w * 0.14, Math.PI, 0); c.fill();
      c.fillStyle = grad(c, w, h, [[0, '#f2a15e'], [0.25, '#3b6f9a'], [1, '#143a5e']]); c.fillRect(0, hz, w, h - hz);
      c.strokeStyle = 'rgba(255,240,190,0.55)'; c.lineWidth = 3; // แสงสะท้อน
      for (let i = 0; i < 9; i++) { const y = hz + 8 + i * h * 0.03, hw = w * 0.13 * (1 - i * 0.07); c.beginPath(); c.moveTo(w * 0.68 - hw, y); c.lineTo(w * 0.68 + hw, y); c.stroke(); }
      // เรือประมง
      c.fillStyle = '#1b2b45'; c.beginPath(); c.moveTo(w * 0.12, hz - h * 0.03); c.lineTo(w * 0.34, hz - h * 0.03);
      c.lineTo(w * 0.3, hz + h * 0.015); c.lineTo(w * 0.16, hz + h * 0.015); c.closePath(); c.fill();
      c.fillRect(w * 0.22, hz - h * 0.12, w * 0.008, h * 0.09);
      // สะพานท่าเรือ
      c.fillStyle = '#5a3a22'; c.beginPath(); c.moveTo(w * 0.34, h); c.lineTo(w * 0.66, h); c.lineTo(w * 0.54, h * 0.66); c.lineTo(w * 0.46, h * 0.66); c.closePath(); c.fill();
      c.strokeStyle = '#3a2412'; c.lineWidth = 3;
      for (let i = 1; i < 7; i++) { const y = h * 0.66 + (h * 0.34) * Math.pow(i / 7, 1.6), t = (y - h * 0.66) / (h * 0.34); c.beginPath(); c.moveTo(w * (0.46 - 0.12 * t), y); c.lineTo(w * (0.54 + 0.12 * t), y); c.stroke(); }
      c.fillStyle = '#2e1c0e';
      [[0.46, 0.66, 0.34, 0.5], [0.54, 0.66, 0.66, 0.5]].forEach(function (p) { c.fillRect(w * p[0] - 5, h * p[1] - h * 0.07, 10, h * 0.1); });
    } },

    beach: { name: 'ชายหาด', draw: function (c, w, h) {
      c.fillStyle = grad(c, w, h * 0.55, [[0, '#4fb6ee'], [1, '#bfeaff']]); c.fillRect(0, 0, w, h * 0.55);
      c.fillStyle = '#ffe14d'; c.beginPath(); c.arc(w * 0.82, h * 0.14, w * 0.07, 0, 7); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.95)';
      [[0.2, 0.14, 0.07], [0.31, 0.13, 0.09], [0.43, 0.15, 0.06], [0.58, 0.28, 0.06], [0.68, 0.27, 0.08]].forEach(function (p) { c.beginPath(); c.arc(w * p[0], h * p[1], w * p[2], 0, 7); c.fill(); });
      c.fillStyle = grad(c, w, h, [[0, '#17b3c9'], [1, '#0a7fa8']]); c.fillRect(0, h * 0.5, w, h * 0.22);
      c.strokeStyle = 'rgba(255,255,255,0.6)'; c.lineWidth = 3;
      for (let i = 0; i < 5; i++) { c.beginPath(); for (let x = 0; x <= w; x += 8) { const y = h * (0.56 + i * 0.035) + Math.sin(x / (w * 0.06) + i) * 5; x ? c.lineTo(x, y) : c.moveTo(x, y); } c.stroke(); }
      c.fillStyle = '#f6dc9c'; c.beginPath(); c.moveTo(0, h * 0.74);
      for (let x = 0; x <= w; x += 10) c.lineTo(x, h * 0.72 + Math.sin(x / (w * 0.09)) * h * 0.015);
      c.lineTo(w, h); c.lineTo(0, h); c.closePath(); c.fill();
      // ต้นมะพร้าว
      function palm(px, py, s, lean) {
        c.strokeStyle = '#7a4a22'; c.lineWidth = w * 0.02 * s; c.lineCap = 'round';
        c.beginPath(); c.moveTo(px, py); c.quadraticCurveTo(px + lean * 0.4, py - h * 0.2 * s, px + lean, py - h * 0.36 * s); c.stroke();
        c.strokeStyle = '#1f8f3f'; c.lineWidth = w * 0.014 * s;
        for (let k = 0; k < 6; k++) { const a = -Math.PI / 2 + (k - 2.5) * 0.55; c.beginPath(); c.moveTo(px + lean, py - h * 0.36 * s); c.quadraticCurveTo(px + lean + Math.cos(a) * w * 0.12 * s, py - h * 0.36 * s + Math.sin(a) * w * 0.1 * s - 12, px + lean + Math.cos(a) * w * 0.2 * s, py - h * 0.36 * s + Math.sin(a) * w * 0.12 * s + 40 * s); c.stroke(); }
      }
      palm(w * 0.08, h * 0.9, 1, w * 0.06); palm(w * 0.93, h * 0.88, 0.85, -w * 0.05);
    } },

    nightsea: { name: 'ทะเลยามค่ำ', draw: function (c, w, h) {
      const hz = h * 0.58;
      c.fillStyle = grad(c, w, hz, [[0, '#050a22'], [1, '#26417a']]); c.fillRect(0, 0, w, hz);
      const r = rng(5);
      for (let i = 0; i < 90; i++) { c.fillStyle = 'rgba(255,255,255,' + (0.35 + r() * 0.6) + ')'; const s = r() < 0.1 ? 3 : 2; c.fillRect(r() * w, r() * hz * 0.95, s, s); }
      const mx = w * 0.3, my = h * 0.2, mr = w * 0.07;
      const gl = c.createRadialGradient(mx, my, mr * 0.5, mx, my, mr * 3);
      gl.addColorStop(0, 'rgba(255,248,210,0.55)'); gl.addColorStop(1, 'rgba(255,248,210,0)');
      c.fillStyle = gl; c.fillRect(0, 0, w, hz);
      c.fillStyle = '#fff6cf'; c.beginPath(); c.arc(mx, my, mr, 0, 7); c.fill();
      c.fillStyle = grad(c, w, h, [[0, '#1c3b73'], [1, '#050f2b']]); c.fillRect(0, hz, w, h - hz);
      c.strokeStyle = 'rgba(255,246,207,0.5)'; c.lineWidth = 3;
      for (let i = 0; i < 10; i++) { const y = hz + 10 + i * h * 0.03, hw = w * 0.1 * (1 - i * 0.06); c.beginPath(); c.moveTo(mx - hw, y); c.lineTo(mx + hw, y); c.stroke(); }
    } },

    popstripes: { name: 'ลายทางสดใส', draw: function (c, w, h) {
      const cols = ['#ff3d8b', '#ffd23d', '#3dd6ff', '#9b5cff'], n = 12, sw = (w + h) / n;
      c.save(); c.translate(w / 2, h / 2); c.rotate(-0.5); c.translate(-w, -h);
      for (let i = 0; i < n * 3; i++) { c.fillStyle = cols[i % cols.length]; c.fillRect(i * sw * 0.8, 0, sw * 0.8 + 1, h * 3); }
      c.restore();
    } },

    popstars: { name: 'ดาวพาสเทล', draw: function (c, w, h) {
      c.fillStyle = grad(c, w, h, [[0, '#ffc2e2'], [1, '#c9b6ff']]); c.fillRect(0, 0, w, h);
      const r = rng(11), cols = ['#fff', '#ffe066', '#ff7eb6', '#7ee0ff'];
      for (let i = 0; i < 26; i++) { c.fillStyle = cols[i % 4]; star(c, r() * w, r() * h, Math.min(w, h) * (0.03 + r() * 0.06), r() * 2); c.fill(); }
      for (let i = 0; i < 30; i++) { c.fillStyle = 'rgba(255,255,255,0.7)'; c.beginPath(); c.arc(r() * w, r() * h, 3 + r() * 6, 0, 7); c.fill(); }
    } },

    popgrid: { name: 'นีออนยุค 80', draw: function (c, w, h) {
      c.fillStyle = grad(c, w, h, [[0, '#1a0b3d'], [0.6, '#5a1a7a'], [1, '#ff4fa3']]); c.fillRect(0, 0, w, h);
      const hz = h * 0.58;
      c.fillStyle = grad(c, w, hz, [[0, '#ffe14d'], [1, '#ff4f87']]);
      c.beginPath(); c.arc(w / 2, hz, Math.min(w, h) * 0.26, Math.PI, 0); c.fill();
      c.fillStyle = '#12062e'; c.fillRect(0, hz, w, h - hz);
      c.strokeStyle = '#34e6ff'; c.lineWidth = 2;
      for (let i = -8; i <= 8; i++) { c.beginPath(); c.moveTo(w / 2 + i * w * 0.02, hz); c.lineTo(w / 2 + i * w * 0.2, h); c.stroke(); }
      for (let i = 1; i < 8; i++) { const y = hz + (h - hz) * Math.pow(i / 8, 1.8); c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
    } }
  };

  PB.drawScene = function (id, ctx, x, y, w, h) {
    const s = PB.SCENES[id];
    if (!s || !s.draw) return;
    ctx.save(); ctx.translate(x, y); ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.clip();
    s.draw(ctx, w, h); ctx.restore();
  };

  /* ---------- ธีมกรอบภาพ ---------- */
  PB.THEMES = [
    { id: 'yearbook', name: 'สมุดรุ่น', desc: 'ครีม · น้ำเงินเข้ม · ทอง',
      frame: { bg: '#f6efdc', ink: '#1b2a4a', accent: '#b8892b', headBg: '#1b2a4a', headInk: '#f6efdc', border: '#b8892b', deco: 'yearbook' },
      ui: ['#b8892b', '#1b2a4a'], scenes: ['stage', 'classroom', 'fireworks'] },
    { id: 'sea', name: 'ทะเลตราด', desc: 'ฟ้าทะเล · ส้มพระอาทิตย์ตก',
      frame: { bg: '#fff6e6', ink: '#0b4a6f', accent: '#ff8a3d', headBg: '#0b4a6f', headInk: '#fff6e6', border: '#ff8a3d', deco: 'sea' },
      ui: ['#ff8a3d', '#0b4a6f'], scenes: ['pier', 'beach', 'nightsea'] },
    { id: 'pop', name: 'โพลารอยด์สีสด', desc: 'สดใส · สนุก · ป๊อปอาร์ต',
      frame: { bg: '#ffffff', ink: '#2a1a4a', accent: '#ff3d8b', headBg: '#ffd23d', headInk: '#2a1a4a', border: '#2a1a4a', deco: 'pop' },
      ui: ['#ff3d8b', '#ffd23d'], scenes: ['popstripes', 'popstars', 'popgrid'] }
  ];
})();
