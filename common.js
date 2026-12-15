/* common.js — ส่วนที่ใช้ร่วมกันทุกหน้า: เชื่อม Firebase, ลบรูปหมดอายุ 72 ชั่วโมง */
(function () {
  'use strict';
  const PB = (window.PB = window.PB || {});

  PB.TTL_MS = 72 * 60 * 60 * 1000; // รูปอยู่ในระบบ 72 ชั่วโมง
  PB.COL = { photos: 'pb_photos', index: 'pb_index', gallery: 'pb_gallery', print: 'pb_print' };
  PB.db = null;

  PB.initFirebase = function () {
    const cfg = window.PHOTOBOOTH_FIREBASE;
    if (!cfg || !cfg.apiKey || !cfg.projectId || typeof firebase === 'undefined') return false;
    try {
      if (!firebase.apps.length) firebase.initializeApp(cfg);
      PB.db = firebase.firestore();
      return true;
    } catch (e) { console.warn('Firebase เริ่มต้นไม่สำเร็จ', e); PB.db = null; return false; }
  };

  PB.expireTs = function () { return firebase.firestore.Timestamp.fromMillis(Date.now() + PB.TTL_MS); };
  PB.nowTs = function () { return firebase.firestore.FieldValue.serverTimestamp(); };

  PB.newId = function () {
    const abc = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    const a = new Uint8Array(20); crypto.getRandomValues(a);
    return Array.from(a, function (v) { return abc[v % abc.length]; }).join('');
  };

  /* ลบรายการที่หมดอายุ (สำรองไว้ นอกเหนือจาก TTL ของ Firestore) */
  PB.cleanup = async function () {
    if (!PB.db) return 0;
    let n = 0;
    const now = firebase.firestore.Timestamp.now();
    try { // รูปเต็ม: หาจากดัชนี pb_index แล้วลบรูปตาม id
      const snap = await PB.db.collection(PB.COL.index).where('expireAt', '<', now).limit(40).get();
      for (const d of snap.docs) {
        try { await PB.db.collection(PB.COL.photos).doc(d.id).delete(); } catch (e) { /* ไม่มีแล้ว */ }
        await d.ref.delete(); n++;
      }
    } catch (e) { console.warn('cleanup index', e); }
    for (const name of [PB.COL.gallery, PB.COL.print]) {
      try {
        const snap = await PB.db.collection(name).where('expireAt', '<', now).limit(40).get();
        for (const d of snap.docs) { await d.ref.delete(); n++; }
      } catch (e) { console.warn('cleanup ' + name, e); }
    }
    return n;
  };

  PB.pageUrl = function (file, override) {
    const base = override && /^https?:\/\//.test(override) ? override.replace(/\/?$/, '/') : location.href;
    return new URL(file, base).href;
  };
  PB.isLocalHost = function () { return /^(localhost|127\.|\[::1\]|)$/.test(location.hostname) || location.protocol === 'file:'; };
})();
