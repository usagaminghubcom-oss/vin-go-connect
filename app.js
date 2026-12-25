/* VIN GO — phone-first marketplace where video editors/cameramen and clients find each
   other and chat. Runs fully in the browser on GitHub Pages. Sync (posts, profiles, chat)
   goes through a free public MQTT broker over WebSocket (no account, no key, no server).
   Local copy kept in localStorage + IndexedDB; every write waits in an outbox until connected. */
(function () {
  'use strict';

  // ---------------------------------------------------------------------------
  // Config
  // ---------------------------------------------------------------------------
  var CFG = {
    // unique namespace on the public broker
    ns: 'vingo/v1/em7k9q2',
    // public, anonymous brokers — tried in order
    brokers: [
      'wss://broker.emqx.io:8084/mqtt',
      'wss://mqtt.eclipseprojects.io:443/mqtt',
      'wss://broker.hivemq.com:8884/mqtt',
      'wss://test.mosquitto.org:8081/',
      'wss://broker.connectmq.com:8084/mqtt'
    ],
    catbox: 'https://catbox.moe/user/api.php',
    tmpfiles: 'https://tmpfiles.org/api/v1/upload',
    maxUploadMB: 60,
    maxAvatarMB: 10,
    maxMedia: 12,
    roleLockMs: 5 * 86400000
  };
  var LS = {
    prefs: 'vingo_prefs_v1',
    cache: 'vingo_cache_v1',
    outbox: 'vingo_outbox_v1'
  };
  var SKILLS = ['video', 'reels', 'color', 'motion', 'camera', 'drone', 'thumb', 'photo', 'yt', 'anim'];

  // ---------------------------------------------------------------------------
  // Pure helpers
  // ---------------------------------------------------------------------------
  function rnd(n) {
    var s = '', c = 'abcdefghijklmnopqrstuvwxyz0123456789';
    for (var i = 0; i < n; i++) s += c[Math.floor(Math.random() * c.length)];
    return s;
  }
  function newUid() { return rnd(12); }
  function chatIdFor(a, b) { return 'c' + [a, b].sort().join('_'); }
  function postId() { return 'p' + Date.now().toString(36) + rnd(4); }
  function msgId() { return 'm' + Date.now().toString(36) + rnd(4); }
  function mediaId() { return 'md' + Date.now().toString(36) + rnd(4); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function hueOf(id) {
    var h = 0, s = String(id || 'x');
    for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 360;
    return h;
  }
  function initialOf(name) {
    var s = String(name || '?').trim();
    return (s ? s[0] : '?').toUpperCase();
  }
  function hostOf(url) {
    try { return new URL(url).hostname.replace(/^www\./, ''); } catch (e) { return ''; }
  }
  function ytIdOf(url) {
    try {
      var u = new URL(url);
      var host = u.hostname.replace(/^www\./, '').toLowerCase();
      if (host === 'youtu.be') return u.pathname.slice(1).split('/')[0] || '';
      var v = u.searchParams.get('v');
      if (v) return v;
      var m = u.pathname.match(/\/(shorts|embed|live)\/([\w-]+)/);
      if (m) return m[2];
    } catch (e) {}
    return '';
  }
  function parseLink(raw) {
    var url = String(raw || '').trim();
    if (!url) return null;
    if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
    var u;
    try { u = new URL(url); } catch (e) { return null; }
    if (!u.hostname || u.hostname.indexOf('.') === -1) return null;
    var host = u.hostname.replace(/^www\./, '').toLowerCase();
    if (host === 'youtu.be' || host === 'youtube.com' || host === 'm.youtube.com' || host === 'music.youtube.com') {
      var id = ytIdOf(url);
      if (id) return { kind: 'yt', url: 'https://www.youtube.com/watch?v=' + id, thumb: 'https://i.ytimg.com/vi/' + id + '/hqdefault.jpg', id: id };
      return { kind: 'link', url: url };
    }
    if (host === 'instagram.com' || /(^|\.)instagram\.com$/.test(host)) return { kind: 'ig', url: url };
    if (/\.(mp4|webm|mov)(\?|#|$)/i.test(u.pathname + u.search)) return { kind: 'video', url: url };
    if (/\.(jpg|jpeg|png|webp|gif)(\?|#|$)/i.test(u.pathname + u.search)) return { kind: 'image', url: url };
    return { kind: 'link', url: url };
  }
  // Verified tick: editors (red) need completed profile + at least one work shown;
  // clients (yellow) need name and city.
  function verifiedKind(p) {
    if (!p || !String(p.name || '').trim()) return '';
    if (p.role === 'editor') {
      var okEd = String(p.city || '').trim() && (p.skills || []).length > 0 &&
        String(p.rate || '').trim() && (p.media || []).length > 0;
      return okEd ? 'editor' : '';
    }
    if (p.role === 'client') return String(p.city || '').trim() ? 'client' : '';
    return '';
  }
  function isHttpsUrl(u) { return /^https:\/\/\S+$/i.test(String(u || '')); }
  function publicMedia(list) {
    return (list || []).slice(0, CFG.maxMedia).map(function (m) {
      if (m.url) return { id: m.id, kind: m.kind, url: m.url, thumb: m.thumb || '', title: m.title || '' };
      return { id: m.id, kind: m.kind, local: true, title: m.title || '' };
    });
  }
  function sanitizeProfile(p, uid) {
    var out = {
      uid: uid || p.uid, name: String(p.name || '').slice(0, 40), role: p.role === 'editor' ? 'editor' : (p.role === 'client' ? 'client' : 'client'),
      city: String(p.city || '').slice(0, 40),
      skills: p.role === 'editor' ? (p.skills || []).slice(0, 10) : [],
      rate: String(p.rate || '').slice(0, 7), rateUnit: p.rateUnit || 'video', bio: (p.bio || '').slice(0, 300),
      media: publicMedia(p.media), avatar: isHttpsUrl(p.avatar) ? p.avatar : '',
      done: (p.done || []).slice(0, 50).map(function (d) {
        return { id: String(d.id || ''), work: String(d.work || '').slice(0, 120), amount: Number(d.amount) || 0, ts: Number(d.ts) || 0 };
      }).filter(function (d) { return d.work && d.ts; }),
      updatedAt: Date.now()
    };
    out.v = verifiedKind(out);
    return out;
  }
  function sanitizeOutMsg(m) {
    var out = { mid: m.mid, from: m.from, to: m.to, name: m.name || '', text: m.text || '', ts: m.ts };
    if (m.media && (m.media.kind === 'video' || m.media.kind === 'image')) {
      out.media = { kind: m.media.kind, title: String(m.media.title || '').slice(0, 60), url: m.media.url || '' };
      if (!m.media.url) out.media.local = true; // stays on the sender's phone only
    }
    return out;
  }
  // Role change lock: once every 5 days
  function roleLockInfo(changedAt, now) {
    changedAt = Number(changedAt) || 0;
    now = now || Date.now();
    var next = changedAt ? changedAt + CFG.roleLockMs : 0;
    return { locked: next > now, nextAt: next };
  }
  function fmtDurMin(ts, now) {
    var d = Math.max(0, (now || Date.now()) - ts), m = 60000, h = 3600000, day = 86400000;
    if (d < m) return { u: 'now', n: 0 };
    if (d < h) return { u: 'm', n: Math.floor(d / m) };
    if (d < day) return { u: 'h', n: Math.floor(d / h) };
    if (d < 2 * day) return { u: 'y', n: 1 };
    return { u: 'd', n: Math.floor(d / day) };
  }
  function two(n) { return n < 10 ? '0' + n : '' + n; }
  function fmtClock(ts) {
    var d = new Date(ts);
    return two(d.getHours()) + ':' + two(d.getMinutes());
  }
  function fmtMsgTime(ts) {
    var d = new Date(ts), n = new Date();
    var same = d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth() && d.getDate() === n.getDate();
    if (same) return fmtClock(ts);
    return two(d.getDate()) + '/' + two(d.getMonth() + 1) + ' ' + fmtClock(ts);
  }
  function fmtDate(ts) {
    var d = new Date(ts);
    return two(d.getDate()) + '/' + two(d.getMonth() + 1) + '/' + d.getFullYear() + ' ' + fmtClock(ts);
  }
  function dayKey(ts) {
    var d = new Date(ts);
    return d.getFullYear() + '-' + d.getMonth() + '-' + d.getDate();
  }
  function dayLabel(ts) {
    var d = new Date(ts), n = new Date();
    if (dayKey(ts) === dayKey(n.getTime())) return t('chat.today');
    var y = new Date(n.getTime() - 86400000);
    if (dayKey(ts) === dayKey(y.getTime())) return t('chat.yesterday');
    return two(d.getDate()) + '/' + two(d.getMonth() + 1) + '/' + d.getFullYear();
  }

  // ---------------------------------------------------------------------------
  // i18n
  // ---------------------------------------------------------------------------
  var STR = (typeof window !== 'undefined' && window.VG_STR) || (typeof globalThis !== 'undefined' && globalThis.VG_STR) || {};
  var LANG_PILL = { mr: 'मरा', hi: 'हिं', en: 'EN' };
  var LANG_ORDER = ['mr', 'hi', 'en'];

  // ---------------------------------------------------------------------------
  // State
  // ---------------------------------------------------------------------------
  var S = {
    uid: '', lang: 'mr', me: null, gateDone: false, dirty: false,
    avatarBusy: false, chatBusyCid: '', chatBusyKind: '', roleChangedAt: 0,
    profiles: {}, posts: {}, chats: {}, presence: {}, read: {},
    drafts: {}, view: { name: 'home' }, exploreTab: 'editors',
    sheet: null, uploading: false,
    connected: false, connState: 'connecting', brokerIdx: 0,
    outbox: []
  };
  var MEDIA_INDEX = {};   // id -> media item for the current render pass
  var LOCAL_URLS = {};    // localId -> blob url
  var nameThen = null;
  var retryT = null, presT = null, mqttClient = null;

  function t(k) {
    var e = STR[k];
    if (!e) return k;
    return e[S.lang] || e.en || e.mr || k;
  }
  function langPill() { return LANG_PILL[S.lang] || 'मरा'; }
  function skillName(id) { return STR['skill.' + id] ? t('skill.' + id) : id; }

  function newMe() {
    return { uid: S.uid, name: '', role: '', city: '', skills: [], rate: '', rateUnit: 'video', bio: '', media: [], avatar: '' };
  }

  // ---------------------------------------------------------------------------
  // Storage
  // ---------------------------------------------------------------------------
  function lsGet(k, def) {
    try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : def; } catch (e) { return def; }
  }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }

  var savePrefsT = null;
  function savePrefsSoon() { clearTimeout(savePrefsT); savePrefsT = setTimeout(savePrefs, 300); }
  function savePrefs() {
    lsSet(LS.prefs, { uid: S.uid, lang: S.lang, me: S.me, read: S.read, brokerIdx: S.brokerIdx, gateDone: S.gateDone, roleChangedAt: S.roleChangedAt });
  }
  var saveCacheT = null;
  function saveCacheSoon() { clearTimeout(saveCacheT); saveCacheT = setTimeout(saveCache, 400); }
  function saveCache() {
    // keep the cache bounded
    var postIds = Object.keys(S.posts);
    if (postIds.length > 300) {
      postIds.sort(function (a, b) { return (S.posts[a].ts || 0) - (S.posts[b].ts || 0); });
      postIds.slice(0, postIds.length - 300).forEach(function (id) { delete S.posts[id]; });
    }
    var chatsOut = {};
    Object.keys(S.chats).forEach(function (cid) {
      var c = S.chats[cid], ms = c.messages || {}, ids = Object.keys(ms);
      if (ids.length > 400) {
        ids.sort(function (a, b) { return (ms[a].ts || 0) - (ms[b].ts || 0); });
        ids.slice(0, ids.length - 400).forEach(function (id) { delete ms[id]; });
      }
      chatsOut[cid] = { otherUid: c.otherUid, messages: ms, peerRead: c.peerRead || 0 };
    });
    lsSet(LS.cache, { profiles: S.profiles, posts: S.posts, chats: chatsOut, presence: S.presence });
  }
  function saveOutbox() { lsSet(LS.outbox, S.outbox); }

  // ---------------------------------------------------------------------------
  // IndexedDB (local-only media fallback)
  // ---------------------------------------------------------------------------
  var dbp = null;
  function idb() {
    if (dbp) return dbp;
    dbp = new Promise(function (res, rej) {
      try {
        var r = indexedDB.open('vingo_files_v1', 1);
        r.onupgradeneeded = function () { try { r.result.createObjectStore('files'); } catch (e) {} };
        r.onsuccess = function () { res(r.result); };
        r.onerror = function () { rej(r.error); };
      } catch (e) { rej(e); }
    });
    return dbp;
  }
  function idbPut(k, blob) {
    return idb().then(function (db) {
      return new Promise(function (res, rej) {
        var tx = db.transaction('files', 'readwrite');
        tx.objectStore('files').put(blob, k);
        tx.oncomplete = function () { res(true); };
        tx.onerror = function () { rej(tx.error); };
      });
    });
  }
  function idbGet(k) {
    return idb().then(function (db) {
      return new Promise(function (res, rej) {
        var tx = db.transaction('files', 'readonly');
        var rq = tx.objectStore('files').get(k);
        rq.onsuccess = function () { res(rq.result || null); };
        rq.onerror = function () { rej(rq.error); };
      });
    });
  }
  function idbDel(k) {
    return idb().then(function (db) {
      return new Promise(function (res) {
        try {
          var tx = db.transaction('files', 'readwrite');
          tx.objectStore('files').delete(k);
          tx.oncomplete = function () { res(true); };
          tx.onerror = function () { res(false); };
        } catch (e) { res(false); }
      });
    }).catch(function () {});
  }

  // ---------------------------------------------------------------------------
  // MQTT sync
  // ---------------------------------------------------------------------------
  function setConn(st) {
    if (S.connState === st) return;
    S.connState = st;
    scheduleRender();
  }
  function startMqtt() {
    clearTimeout(retryT);
    if (typeof MQTTLite === 'undefined') {
      setConn('offline');
      retryT = setTimeout(startMqtt, 4000);
      return;
    }
    if (mqttClient) { try { mqttClient.end(); } catch (e) {} mqttClient = null; }
    var url = CFG.brokers[S.brokerIdx % CFG.brokers.length];
    setConn('connecting');
    var finished = false;
    var c;

    function attemptFail() {
      if (finished) return;
      finished = true;
      try { c && c.end(); } catch (e) {}
      if (mqttClient === c) mqttClient = null;
      S.connected = false;
      setConn('offline');
      S.brokerIdx = (S.brokerIdx + 1) % CFG.brokers.length;
      savePrefsSoon();
      retryT = setTimeout(startMqtt, 2500);
    }

    try {
      c = MQTTLite.connect({
        url: url,
        clientId: 'vg_' + S.uid + '_' + rnd(6),
        keepalive: 30,
        onConnect: function () {
          if (finished) return;
          finished = true;
          S.connected = true;
          setConn('live');
          try {
            c.subscribe([
              CFG.ns + '/post/+',
              CFG.ns + '/profile/+',
              CFG.ns + '/presence/+',
              CFG.ns + '/dm/' + S.uid + '/+/+',
              CFG.ns + '/dm/+/' + S.uid + '/+',
              CFG.ns + '/read/' + S.uid + '/+'
            ]);
          } catch (e) {}
          flushOutbox();
          republishMine();
          pubPresence();
          clearInterval(presT);
          presT = setInterval(pubPresence, 45000);
        },
        onMessage: onMqttMessage,
        onClose: function () {
          if (!finished) { attemptFail(); return; }
          S.connected = false;
          if (mqttClient === c) mqttClient = null;
          clearInterval(presT);
          setConn('connecting');
          retryT = setTimeout(startMqtt, 1500);
        }
      });
    } catch (e) { attemptFail(); return; }
    mqttClient = c;
    setTimeout(function () { if (!finished && !S.connected) attemptFail(); }, 11500);
  }

  function pub(sub, obj) {
    var topic = CFG.ns + '/' + sub;
    var payload = obj == null ? '' : JSON.stringify(obj);
    if (mqttClient && S.connected) {
      try { mqttClient.publish(topic, payload, { qos: 0, retain: true }); return; }
      catch (e) {}
    }
    S.outbox.push({ t: topic, p: payload });
    if (S.outbox.length > 200) S.outbox = S.outbox.slice(-200);
    saveOutbox();
  }
  function flushOutbox() {
    if (!S.outbox.length || !mqttClient || !S.connected) return;
    var q = S.outbox.slice(); S.outbox = [];
    for (var i = 0; i < q.length; i++) {
      try { mqttClient.publish(q[i].t, q[i].p, { qos: 0, retain: true }); }
      catch (e) { S.outbox.push(q[i]); }
    }
    saveOutbox();
  }
  function pubPresence() {
    if (!S.uid) return;
    pub('presence/' + S.uid, { ts: Date.now() });
  }
  function republishMine() {
    if (!S.connected) return;
    if (S.me && S.me.name) pub('profile/' + S.uid, sanitizeProfile(S.me, S.uid));
    Object.keys(S.posts).forEach(function (pid) {
      var p = S.posts[pid];
      if (p && p.uid === S.uid) pub('post/' + pid, p);
    });
    var mine = [];
    Object.keys(S.chats).forEach(function (cid) {
      var ms = S.chats[cid].messages || {};
      Object.keys(ms).forEach(function (mid) { if (ms[mid].from === S.uid) mine.push(ms[mid]); });
    });
    mine.sort(function (a, b) { return (b.ts || 0) - (a.ts || 0); });
    mine.slice(0, 40).forEach(function (m) {
      var o = sanitizeOutMsg(m);
      pub('dm/' + o.to + '/' + o.from + '/' + o.mid, o);
    });
    Object.keys(S.chats).forEach(function (cid) {
      var c = S.chats[cid];
      if (c && c.otherUid && S.read[cid]) pub('read/' + c.otherUid + '/' + S.uid, { ts: S.read[cid] });
    });
  }

  function ensureChat(cid, otherUid) {
    if (!S.chats[cid]) S.chats[cid] = { otherUid: '', messages: {}, peerRead: 0 };
    if (!S.chats[cid].messages) S.chats[cid].messages = {};
    if (!S.chats[cid].peerRead) S.chats[cid].peerRead = 0;
    if (otherUid) S.chats[cid].otherUid = otherUid;
    return S.chats[cid];
  }
  function markRead(cid) {
    var c = S.chats[cid];
    if (!c || !c.otherUid) return;
    var now = Date.now();
    if ((S.read[cid] || 0) >= now - 500) return;
    S.read[cid] = now;
    pub('read/' + c.otherUid + '/' + S.uid, { ts: now });
    savePrefsSoon();
  }
  function ensureChatFromCid(cid) {
    if (S.chats[cid] && S.chats[cid].otherUid) return S.chats[cid];
    var parts = String(cid || '').replace(/^c/, '').split('_');
    var other = '';
    if (parts.length === 2) other = parts[0] === S.uid ? parts[1] : parts[0];
    return ensureChat(cid, other);
  }
  function chatPeerName(c) {
    if (!c) return '';
    var p = profileOf(c.otherUid);
    if (p && p.name) return p.name;
    var ms = Object.keys(c.messages || {}).map(function (k) { return c.messages[k]; })
      .sort(function (a, b) { return (b.ts || 0) - (a.ts || 0); });
    for (var i = 0; i < ms.length; i++) {
      if (ms[i].from !== S.uid && ms[i].name) return ms[i].name;
    }
    return '';
  }

  function onMqttMessage(topic, payload) {
    var pre = CFG.ns + '/';
    if (!topic || topic.indexOf(pre) !== 0) return;
    var sub = topic.slice(pre.length);
    var parts = sub.split('/');
    var txt = payload && payload.length ? payload.toString() : '';
    var obj = null;
    if (txt) { try { obj = JSON.parse(txt); } catch (e) { return; } }
    var dirty = false;
    if (parts[0] === 'post' && parts.length === 2) {
      var pid = parts[1];
      if (!obj) { if (S.posts[pid]) { delete S.posts[pid]; dirty = true; } }
      else if (obj.pid === pid) {
        var prev = S.posts[pid];
        if (!prev || JSON.stringify(prev) !== JSON.stringify(obj)) { S.posts[pid] = obj; dirty = true; }
      }
    } else if (parts[0] === 'profile' && parts.length === 2) {
      var uid = parts[1];
      if (uid !== S.uid) {
        if (!obj) { if (S.profiles[uid]) { delete S.profiles[uid]; dirty = true; } }
        else if (obj.uid === uid || !obj.uid) { obj.uid = uid; S.profiles[uid] = obj; dirty = true; }
      }
    } else if (parts[0] === 'read' && parts.length === 3) {
      if (parts[1] !== S.uid) return;
      var reader = parts[2];
      if (!obj || !obj.ts) return;
      var rcid = chatIdFor(S.uid, reader);
      var rc = ensureChat(rcid, reader);
      if ((obj.ts || 0) > (rc.peerRead || 0)) { rc.peerRead = obj.ts; dirty = true; }
    } else if (parts[0] === 'presence' && parts.length === 2) {
      if (obj && obj.ts) {
        S.presence[parts[1]] = obj.ts;
        if (S.view.name === 'chat' || S.view.name === 'user' || S.view.name === 'chats') dirty = true;
      }
    } else if (parts[0] === 'dm' && parts.length === 4) {
      var to = parts[1], from = parts[2], mid = parts[3];
      if (to !== S.uid && from !== S.uid) return;
      if (!obj || !obj.ts) return;
      var other = from === S.uid ? to : from;
      var cid = chatIdFor(S.uid, other);
      var c = ensureChat(cid, other);
      if (!c.messages[mid]) {
        c.messages[mid] = obj;
        if (S.view.name === 'chat' && S.view.cid === cid && from !== S.uid) {
          S.read[cid] = Date.now();
          pub('read/' + other + '/' + S.uid, { ts: S.read[cid] });
          savePrefsSoon();
        }
        saveCache();
        dirty = true;
      }
    }
    if (dirty) { saveCacheSoon(); scheduleRender(); }
  }

  // ---------------------------------------------------------------------------
  // Icons
  // ---------------------------------------------------------------------------
  function svg(inner, vb) {
    return '<svg viewBox="' + (vb || '0 0 24 24') + '" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + inner + '</svg>';
  }
  var ICON = {
    home: svg('<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/>'),
    chat: svg('<path d="M21 12a8 8 0 0 1-8 8H4l2.2-3.2A8 8 0 1 1 21 12z"/>'),
    plus: svg('<path d="M12 5v14M5 12h14"/>'),
    explore: svg('<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>'),
    user: svg('<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>'),
    send: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M3.4 20.4l17.8-8.4L3.4 3.6l.01 6.6L15 12 3.41 13.8z"/></svg>',
    back: svg('<path d="M15 18l-6-6 6-6"/>'),
    trash: svg('<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/>'),
    link: svg('<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.5 1.5"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.5-1.5"/>'),
    upload: svg('<path d="M12 16V4"/><path d="M8 8l4-4 4 4"/><path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/>'),
    copy: svg('<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/>'),
    info: svg('<circle cx="12" cy="12" r="9"/><path d="M12 11v6"/><circle cx="12" cy="8" r=".7" fill="currentColor"/>'),
    x: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
    play: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>',
    arrow: svg('<path d="M9 6l6 6-6 6"/>'),
    film: svg('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4"/>'),
    scissors: svg('<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M8.6 7.6 20 18M8.6 16.4 20 6"/>'),
    edit: svg('<path d="M4 20h4L20 8l-4-4L4 16z"/>'),
    globe: svg('<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3a14 14 0 0 1 0 18 14 14 0 0 1 0-18z"/>'),
    camera: svg('<path d="M4 8h3l1.5-2h7L17 8h3v11H4z"/><circle cx="12" cy="13" r="3.4"/>'),
    video: svg('<rect x="3" y="6" width="13" height="12" rx="3"/><path d="M16 10.5l5-3v9l-5-3z"/>'),
    check: svg('<path d="M5 12.5l4.2 4.2L19 7"/>'),
    star: svg('<path d="M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6-5.4-3-5.4 3 1.2-6L3.3 9.3l6.1-.7z"/>'),
    gear: svg('<circle cx="12" cy="12" r="3.2"/><path d="M12 2.5v2.6M12 18.9v2.6M4.6 4.6l1.9 1.9M17.5 17.5l1.9 1.9M2.5 12h2.6M18.9 12h2.6M4.6 19.4l1.9-1.9M17.5 6.5l1.9-1.9"/>'),
    verified: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 1.7l2.35 1.86 2.98.28 1.2 2.75 2.45 1.72-.62 2.93.88 2.86-2.16 2.07-.42 2.96-2.88.86-1.96 2.28-2.86-.98-2.96.36-1.58-2.54-2.66-1.36.22-2.96-1.2-2.74 1.94-2.3.28-2.98 2.9-.58z"/><path fill="#fff" d="M10.55 15.9l-3.1-3.1 1.45-1.45 1.65 1.66 4.35-4.36 1.45 1.45z"/></svg>'
  };
  // VIN GO logo: icon + wordmark (only)
  var BRAND_HTML = '<span class="brandmark">' +
    '<img class="applogo" src="icons/icon-192.webp" alt="">' +
    '<img class="wordmark" src="icons/wordmark.png" alt="VIN GO">' +
    '</span>';

  // ---------------------------------------------------------------------------
  // Small utilities
  // ---------------------------------------------------------------------------
  function toast(msg, ms) {
    var root = document.getElementById('toastRoot');
    if (!root) return;
    var d = document.createElement('div');
    d.className = 'toast';
    d.textContent = msg;
    root.appendChild(d);
    setTimeout(function () {
      d.classList.add('out');
      setTimeout(function () { d.remove(); }, 320);
    }, ms || 2500);
  }
  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast(t('settings.copied')); }, function () { fallbackCopy(text); });
    } else fallbackCopy(text);
  }
  function fallbackCopy(text) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove();
      toast(t('settings.copied'));
    } catch (e) {}
  }
  function goto(h) {
    if (location.hash === h) onHash();
    else location.hash = h;
  }
  function timeAgo(ts) {
    var r = fmtDurMin(ts, Date.now());
    if (r.u === 'now') return t('time.now');
    if (r.u === 'y') return t('time.yesterday');
    return r.n + ' ' + t('time.' + (r.u === 'm' ? 'min' : r.u === 'h' ? 'hour' : 'day'));
  }
  function profileOf(uid) {
    if (!uid) return null;
    if (uid === S.uid) return (S.me && S.me.name) ? S.me : null;
    return S.profiles[uid] || null;
  }
  function allProfiles() {
    var out = {};
    Object.keys(S.profiles).forEach(function (k) { out[k] = S.profiles[k]; });
    if (S.me && S.me.name) out[S.uid] = S.me;
    return out;
  }
  function getPostsSorted() {
    return Object.keys(S.posts).map(function (k) { return S.posts[k]; })
      .filter(function (p) { return p && p.pid && (p.text || p.media); })
      .sort(function (a, b) { return (b.ts || 0) - (a.ts || 0); });
  }
  function isOnline(uid) {
    if (uid === S.uid) return true;
    return (Date.now() - (S.presence[uid] || 0)) < 180000;
  }
  function unreadFor(cid) {
    var c = S.chats[cid];
    if (!c) return 0;
    var rd = S.read[cid] || 0, n = 0;
    var ms = c.messages || {};
    Object.keys(ms).forEach(function (mid) { if (ms[mid].from !== S.uid && (ms[mid].ts || 0) > rd) n++; });
    return n;
  }
  function totalUnread() {
    var n = 0;
    Object.keys(S.chats).forEach(function (cid) { n += unreadFor(cid); });
    return n;
  }
  function needsGate() { return !S.gateDone || !S.me || !S.me.role; }
  function myTick() { return verifiedKind(S.me); }

  // ---------------------------------------------------------------------------
  // Avatar helpers
  // ---------------------------------------------------------------------------
  function avHtml(uid, name, cls, pOverride) {
    var p = pOverride || profileOf(uid);
    var hue = hueOf(uid);
    var av = p && isHttpsUrl(p.avatar) ? p.avatar : '';
    var local = p && p.localAvatar && uid === S.uid;
    var img = av
      ? '<img class="avimg" src="' + esc(av) + '" alt="" loading="lazy" onerror="this.remove()">'
      : local ? '<img class="avimg" data-avlocal="' + esc(uid) + '" alt="">' : '';
    return '<span class="av ' + (cls || '') + '"><span class="avin" style="--h:' + hue + '">' + esc(initialOf(name)) + '</span>' + img + '</span>';
  }
  function hydrateAvatars() {
    var els = document.querySelectorAll('[data-avlocal]');
    for (var i = 0; i < els.length; i++) {
      (function (el) {
        var uid = el.getAttribute('data-avlocal');
        var key = 'av_' + uid;
        if (LOCAL_URLS[key]) { el.src = LOCAL_URLS[key]; return; }
        idbGet(key).then(function (blob) {
          if (!blob) return;
          var u = URL.createObjectURL(blob);
          LOCAL_URLS[key] = u;
          el.src = u;
        }).catch(function () {});
      })(els[i]);
    }
  }
  function hydrateChatMedia() {
    var els = document.querySelectorAll('[data-cvlocal]');
    for (var i = 0; i < els.length; i++) {
      (function (el) {
        var lid = el.getAttribute('data-cvlocal');
        if (LOCAL_URLS[lid]) { el.src = LOCAL_URLS[lid]; return; }
        idbGet(lid).then(function (blob) {
          if (!blob) return;
          var u = URL.createObjectURL(blob);
          LOCAL_URLS[lid] = u;
          el.src = u;
        }).catch(function () {});
      })(els[i]);
    }
  }
  function tickHtml(kind, big) {
    if (!kind) return '';
    var label = kind === 'editor' ? t('tick.editor') : t('tick.client');
    return '<span class="tick ' + kind + (big ? ' big' : '') + '" title="' + esc(label) + '" aria-label="' + esc(label) + '">' + ICON.verified + '</span>';
  }
  function tickForAuthor(uid, fallback) {
    var p = profileOf(uid);
    var k = p ? verifiedKind(p) : (fallback || '');
    return tickHtml(k);
  }

  // ---------------------------------------------------------------------------
  // Actions
  // ---------------------------------------------------------------------------
  function chooseGateRole(role) {
    if (!S.me) S.me = newMe();
    S.me.role = role === 'editor' ? 'editor' : 'client';
    S.gateDone = true;
    savePrefs();
    toast(role === 'editor' ? t('role.hintEditor') : t('role.hintClient'), 3200);
    if (role === 'editor') goto('#/profile'); else goto('#/');
    scheduleRender();
  }

  function askName(then) {
    nameThen = then || null;
    S.drafts.nameInp = (S.me && S.me.name) || '';
    S.sheet = { type: 'name' };
    renderSheet();
    setTimeout(focusById('nameInp'), 60);
  }
  function submitName() {
    var name = String(S.drafts.nameInp || '').trim().slice(0, 40);
    if (!name) { toast(t('profile.needName')); return; }
    if (!S.me) S.me = newMe();
    S.me.name = name;
    S.dirty = true;
    savePrefs();
    S.sheet = null; renderSheet();
    var cb = nameThen; nameThen = null;
    if (cb) cb(); else scheduleRender();
  }

  function onRole(role) {
    var go = function () {
      if (!S.me) S.me = newMe();
      S.me.role = role;
      S.dirty = true;
      savePrefs();
      if (role === 'editor') {
        goto('#/profile');
        toast(t('role.hintEditor'), 3200);
      } else {
        goto('#/');
        toast(t('role.hintClient'), 3200);
        setTimeout(function () { var q = document.getElementById('quickInput'); if (q) q.focus(); }, 180);
      }
    };
    if (S.me && S.me.name) go(); else askName(go);
  }

  function openComposerAs(type) {
    var openC = function () {
      S.sheet = { type: 'composer', ctype: type === 'showcase' ? 'showcase' : 'job' };
      renderSheet();
    };
    if (S.me && S.me.name) openC(); else askName(openC);
  }

  function publishPost(kind, text, budget, city) {
    var pid = postId();
    var p = {
      pid: pid, uid: S.uid, name: (S.me && S.me.name) || t('chat.noName'),
      role: kind === 'showcase' ? 'editor' : 'client',
      kind: kind, text: String(text).slice(0, 400),
      budget: budget || null, city: city || '',
      tick: myTick(),
      skills: (S.me && S.me.role === 'editor') ? (S.me.skills || []).slice(0, 3) : [],
      ts: Date.now()
    };
    S.posts[pid] = p;
    pub('post/' + pid, p);
    saveCacheSoon();
    return p;
  }

  function quickPost() {
    var text = String(S.drafts.quick || '').trim();
    if (!text) { toast(t('quick.empty')); return; }
    var doIt = function () {
      if (!S.me) S.me = newMe();
      if (!S.me.role) S.me.role = 'client';
      var am = text.match(/(?:₹|rs\.?|रु\.?|रुपये?)\s*(\d{1,6})|(\d{1,6})\s*(?:₹|rs\.?|रु|रुपये)/i);
      var amt = am ? Number(am[1] || am[2]) : null;
      publishPost(S.me.role === 'editor' ? 'showcase' : 'job', text, amt, '');
      S.drafts.quick = '';
      savePrefs();
      toast(t('quick.posted'));
      scheduleRender();
    };
    if (S.me && S.me.name) doIt(); else askName(doIt);
  }

  function publishComposer() {
    var text = String(S.drafts.c_text || '').trim();
    if (!text) { toast(t('composer.needText')); return; }
    var type = (S.me && S.me.role === 'editor') ? 'showcase' : 'job';
    var budgetRaw = String(S.drafts.c_budget || '').replace(/[^\d]/g, '');
    var budget = budgetRaw ? Number(budgetRaw) : null;
    if (type === 'job' && !budget) { toast(t('composer.needAmount')); return; }
    var city = String(S.drafts.c_city || '').trim();
    var doIt = function () {
      if (!S.me) S.me = newMe();
      if (type === 'job' && !S.me.role) S.me.role = 'client';
      publishPost(type, text, budget, city);
      if (type === 'showcase') saveProfileSilently();
      S.drafts.c_text = ''; S.drafts.c_budget = '';
      S.sheet = null; renderSheet();
      savePrefs();
      toast(t('quick.posted'));
      goto('#/');
      scheduleRender();
    };
    if (S.me && S.me.name) doIt(); else askName(doIt);
  }

  function deletePost(pid) {
    if (!S.posts[pid]) return;
    delete S.posts[pid];
    pub('post/' + pid, null);
    saveCacheSoon();
    toast(t('post.deleted'));
    scheduleRender();
  }

  function addDone() {
    if (!S.me) return;
    var work = String(S.drafts.d_work || '').trim().slice(0, 120);
    var amountRaw = String(S.drafts.d_amt || '').replace(/[^\d]/g, '');
    var amount = amountRaw ? Number(amountRaw) : 0;
    if (!work || !amount) { toast(t('profile.done.need')); return; }
    S.me.done = S.me.done || [];
    S.me.done.unshift({ id: mediaId(), work: work, amount: amount, ts: Date.now() });
    if (S.me.done.length > 50) S.me.done = S.me.done.slice(0, 50);
    S.drafts.d_work = ''; S.drafts.d_amt = '';
    saveMyProfile();
    toast(t('profile.done.added'));
    scheduleRender();
  }
  function removeDone(id) {
    if (!S.me) return;
    S.me.done = (S.me.done || []).filter(function (d) { return d.id !== id; });
    saveMyProfile();
    scheduleRender();
  }
  function changeRole(role) {
    role = role === 'editor' ? 'editor' : 'client';
    if (!S.me) S.me = newMe();
    if (S.me.role === role) { toast(t('settings.role.same')); return; }
    var lock = roleLockInfo(S.roleChangedAt, Date.now());
    if (lock.locked) { toast(t('settings.role.locked').replace('{date}', fmtDate(lock.nextAt)), 3400); return; }
    S.me.role = role;
    S.roleChangedAt = Date.now();
    savePrefs();
    if (S.me.name) saveProfileSilently();
    toast(t('settings.role.changed'));
    scheduleRender();
  }

  function openChatWith(otherUid, prefill) {
    if (!otherUid || otherUid === S.uid) return;
    var go = function () {
      var cid = chatIdFor(S.uid, otherUid);
      ensureChat(cid, otherUid);
      if (prefill) S.drafts.chatInput = prefill;
      goto('#/chat/' + cid);
    };
    if (S.me && S.me.name) go(); else askName(go);
  }

  function sendChatMessage(cid, text, media) {
    var c = ensureChatFromCid(cid);
    var other = c.otherUid;
    if (!other) return null;
    var mid = msgId();
    var m = { mid: mid, from: S.uid, to: other, name: (S.me && S.me.name) || '', text: String(text || '').slice(0, 1000), ts: Date.now() };
    if (media) m.media = media;
    c.messages[mid] = m;
    S.read[cid] = Date.now();
    pub('dm/' + other + '/' + S.uid + '/' + mid, sanitizeOutMsg(m));
    saveCache();
    savePrefsSoon();
    scheduleRender();
    return m;
  }

  function saveProfileSilently() {
    if (!S.me || !S.me.name) return;
    S.me.updatedAt = Date.now();
    pub('profile/' + S.uid, sanitizeProfile(S.me, S.uid));
    savePrefs();
  }
  function saveMyProfile() {
    if (!S.me || !String(S.me.name || '').trim()) { toast(t('profile.needName')); askName(null); return; }
    saveProfileSilently();
    S.dirty = false;
    updateSaveChip();
    toast(t('profile.saved'));
    scheduleRender();
  }
  function saveStateHtml() {
    return S.dirty
      ? '<span class="savechip dirty" id="saveChip">' + esc(t('profile.unsaved')) + '</span>'
      : '<span class="savechip ok" id="saveChip">' + ICON.check + '<span>' + esc(t('profile.saved')) + '</span></span>';
  }
  function updateSaveChip() {
    var el = document.getElementById('saveChip');
    if (!el) return;
    el.className = 'savechip ' + (S.dirty ? 'dirty' : 'ok');
    el.innerHTML = S.dirty ? esc(t('profile.unsaved')) : ICON.check + '<span>' + esc(t('profile.saved')) + '</span>';
  }

  function addMediaLink() {
    if (!S.me) return;
    var raw = String(S.drafts.p_link || '').trim();
    if (!raw) return;
    var p = parseLink(raw);
    if (!p) { toast(t('profile.portfolio.invalidLink')); return; }
    if ((S.me.media || []).length >= CFG.maxMedia) { toast(t('profile.portfolio.max')); return; }
    var title = p.kind === 'yt' ? 'YouTube' : p.kind === 'ig' ? 'Instagram' : hostOf(p.url) || t('media.video');
    S.me.media = S.me.media || [];
    S.me.media.unshift({ id: mediaId(), kind: p.kind, url: p.url, thumb: p.thumb || '', title: title });
    S.drafts.p_link = '';
    saveMyProfile();
  }

  function removeMedia(id) {
    if (!S.me) return;
    S.me.media = (S.me.media || []).filter(function (m) { return m.id !== id; });
    idbDel(id);
    saveMyProfile();
  }

  // --- uploads -------------------------------------------------------------
  function uploadCatbox(blob, name) {
    var fd = new FormData();
    fd.append('reqtype', 'fileupload');
    fd.append('fileToUpload', blob, name || 'file');
    var ctl = new AbortController();
    var tm = setTimeout(function () { ctl.abort(); }, 90000);
    return fetch(CFG.catbox, { method: 'POST', body: fd, signal: ctl.signal })
      .then(function (r) { return r.text(); })
      .then(function (txt) {
        clearTimeout(tm);
        txt = String(txt || '').trim();
        if (!/^https:\/\//.test(txt)) throw new Error('bad host response');
        return txt;
      }, function (e) { clearTimeout(tm); throw e; });
  }
  function uploadTmpfiles(blob, name) {
    var fd = new FormData();
    fd.append('file', blob, name || 'video.mp4');
    var ctl = new AbortController();
    var tm = setTimeout(function () { ctl.abort(); }, 90000);
    return fetch(CFG.tmpfiles, { method: 'POST', body: fd, signal: ctl.signal })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        clearTimeout(tm);
        var u = j && j.data && j.data.url;
        if (!u) throw new Error('no url');
        var m = String(u).match(/tmpfiles\.org\/([^/]+)\/(.+)$/);
        if (m) u = 'https://tmpfiles.org/dl/' + m[1] + '/' + m[2];
        return u;
      }, function (e) { clearTimeout(tm); throw e; });
  }
  function uploadVideoFile(file) {
    return uploadCatbox(file, file.name || 'video.mp4').catch(function () {
      return uploadTmpfiles(file, file.name || 'video.mp4');
    });
  }
  function resizeImage(file, maxSide) {
    return new Promise(function (res, rej) {
      try {
        var url = URL.createObjectURL(file);
        var img = new Image();
        img.onload = function () {
          try {
            var w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
            var scale = Math.min(1, maxSide / Math.max(w, h));
            var cw = Math.max(1, Math.round(w * scale)), ch = Math.max(1, Math.round(h * scale));
            var cv = document.createElement('canvas');
            cv.width = cw; cv.height = ch;
            cv.getContext('2d').drawImage(img, 0, 0, cw, ch);
            URL.revokeObjectURL(url);
            cv.toBlob(function (b) { if (b) res(b); else rej(new Error('no blob')); }, 'image/jpeg', 0.86);
          } catch (e) { URL.revokeObjectURL(url); rej(e); }
        };
        img.onerror = function () { URL.revokeObjectURL(url); rej(new Error('bad image')); };
        img.src = url;
      } catch (e) { rej(e); }
    });
  }

  function handleAvatarFile(file) {
    if (!file) return;
    if (!/^image\//.test(file.type || '')) { toast(t('profile.photo.bad')); return; }
    if (file.size > CFG.maxAvatarMB * 1024 * 1024) { toast(t('profile.photo.bad')); return; }
    if (!S.me) S.me = newMe();
    S.avatarBusy = true; scheduleRender();
    resizeImage(file, 420).then(function (blob) {
      return uploadCatbox(blob, 'avatar.jpg');
    }).then(function (url) {
      S.me.avatar = url;
      delete S.me.localAvatar;
      idbDel('av_' + S.uid);
      delete LOCAL_URLS['av_' + S.uid];
      S.avatarBusy = false;
      savePrefs();
      saveProfileSilently();
      S.dirty = false;
      toast(t('profile.saved'));
      scheduleRender();
    }).catch(function () {
      resizeImage(file, 360).then(function (blob) {
        return idbPut('av_' + S.uid, blob).then(function () {
          S.me.avatar = '';
          S.me.localAvatar = true;
          LOCAL_URLS['av_' + S.uid] = URL.createObjectURL(blob);
          S.avatarBusy = false;
          savePrefs();
          saveProfileSilently();
          S.dirty = false;
          toast(t('profile.photo.note'), 4200);
          scheduleRender();
        });
      }).catch(function () {
        S.avatarBusy = false;
        toast(t('profile.photo.bad'));
        scheduleRender();
      });
    });
  }

  function handleUpload(file) {
    if (!file || !S.me || S.uploading) return;
    if (file.size > CFG.maxUploadMB * 1024 * 1024) { toast(t('profile.portfolio.tooBig')); return; }
    if ((S.me.media || []).length >= CFG.maxMedia) { toast(t('profile.portfolio.max')); return; }
    S.uploading = true; scheduleRender();
    var id = mediaId();
    var isImage = /^image\//.test(file.type);
    uploadCatbox(file, file.name || 'vid.mp4').then(function (url) {
      S.me.media = S.me.media || [];
      S.me.media.unshift({ id: id, kind: isImage ? 'image' : 'video', url: url, title: String(file.name || '').slice(0, 40) });
      toast(t('profile.portfolio.uploaded'));
      S.uploading = false;
      saveMyProfile();
      scheduleRender();
    }).catch(function () {
      idbPut(id, file).then(function () {
        S.me.media = S.me.media || [];
        S.me.media.unshift({ id: id, kind: isImage ? 'image' : 'video', localId: id, title: String(file.name || '').slice(0, 40) });
        toast(t('profile.portfolio.localNote'), 5000);
        saveMyProfile();
      }).catch(function () { toast(t('profile.portfolio.failed')); })
      .then(function () { S.uploading = false; scheduleRender(); });
    });
  }

  function handleChatVideoFile(file) {
    if (!file) return;
    var cid = S.view && S.view.name === 'chat' ? S.view.cid : (S.chatBusyCid || '');
    if (!cid) return;
    var isImg = /^image\//.test(file.type || '') || /\.(jpg|jpeg|png|webp|gif)$/i.test(file.name || '');
    var isVid = /^video\//.test(file.type || '') || /\.(mp4|webm|mov|3gp|mkv|m4v)$/i.test(file.name || '');
    if (!isImg && !isVid) { toast(t('chat.videoBadType')); return; }
    if (file.size > CFG.maxUploadMB * 1024 * 1024) { toast(isImg ? t('chat.photoTooBig') : t('chat.videoTooBig')); return; }
    if (S.chatBusyCid) return;
    S.chatBusyCid = cid;
    S.chatBusyKind = isImg ? 'photo' : 'video';
    scheduleRender();
    var isGif = /gif/i.test(file.type || '') || /\.gif$/i.test(file.name || '');
    var uploaded;
    if (isImg) {
      uploaded = (isGif ? Promise.resolve(file) : resizeImage(file, 1280)).then(function (blob) {
        return uploadCatbox(blob, isGif ? 'photo.gif' : 'photo.jpg');
      });
    } else {
      uploaded = uploadVideoFile(file);
    }
    uploaded.then(function (url) {
      S.chatBusyCid = ''; S.chatBusyKind = '';
      sendChatMessage(cid, '', { kind: isImg ? 'image' : 'video', url: url, title: String(file.name || '').slice(0, 60) });
      toast(isImg ? t('chat.photoSent') : t('chat.videoSent'));
    }).catch(function () {
      var lid = mediaId();
      idbPut(lid, file).then(function () {
        S.chatBusyCid = ''; S.chatBusyKind = '';
        LOCAL_URLS[lid] = URL.createObjectURL(file);
        sendChatMessage(cid, '', { kind: isImg ? 'image' : 'video', localId: lid, title: String(file.name || '').slice(0, 60) });
        toast(isImg ? t('chat.photoLocal') : t('chat.videoLocal'), 4500);
      }).catch(function () {
        S.chatBusyCid = ''; S.chatBusyKind = '';
        toast(isImg ? t('chat.photoFailed') : t('chat.videoFailed'));
        scheduleRender();
      });
    });
  }

  function cycleLang() {
    var i = LANG_ORDER.indexOf(S.lang);
    S.lang = LANG_ORDER[(i + 1) % LANG_ORDER.length];
    savePrefs();
    scheduleRender();
  }

  function clearLocal() {
    try { localStorage.removeItem(LS.prefs); localStorage.removeItem(LS.cache); localStorage.removeItem(LS.outbox); } catch (e) {}
    try { indexedDB.deleteDatabase('vingo_files_v1'); } catch (e) {}
    S.me = null; S.profiles = {}; S.posts = {}; S.chats = {}; S.read = {}; S.drafts = {}; S.outbox = [];
    S.gateDone = false; S.dirty = false; S.avatarBusy = false; S.chatBusyCid = ''; S.chatBusyKind = ''; S.roleChangedAt = 0;
    S.uid = newUid();
    S.sheet = null; renderSheet();
    savePrefs();
    toast(t('settings.cleared'));
    scheduleRender();
  }

  // ---------------------------------------------------------------------------
  // Rendering
  // ---------------------------------------------------------------------------
  var renderT = null;
  function scheduleRender() {
    if (renderT) return;
    renderT = setTimeout(function () { renderT = null; render(); }, 70);
  }
  function focusById(id) {
    return function () {
      var el = document.getElementById(id);
      if (el) { try { el.focus(); } catch (e) {} }
    };
  }

  function renderGate() {
    var editing = S.me && S.me.role === 'editor';
    return '<div class="gate">' +
      '<div class="gate-top">' +
      '<span class="brand gatebrand">' + BRAND_HTML + '</span>' +
      '<button class="pill" data-act="langCycle" aria-label="language">' + esc(langPill()) + '</button>' +
      '</div>' +
      '<div class="gate-body">' +
      '<div class="gate-logo"><img src="icons/icon-512.png" alt="VIN GO"></div>' +
      '<h1>' + esc(t('gate.question')) + '</h1>' +
      '<p class="gate-sub">' + esc(t('gate.sub')) + '</p>' +
      '<button class="gcard client' + (S.me && S.me.role === 'client' ? ' on' : '') + '" data-act="gateRole" data-role="client">' +
      '<span class="gicon">' + ICON.film + '</span>' +
      '<span class="gtxt"><small>' + esc(t('gate.client.badge')) + '</small><b>' + esc(t('gate.client.title')) + '</b><em>' + esc(t('gate.client.desc')) + '</em>' +
      '<span class="gtickline">' + tickHtml('client') + '<span>' + esc(t('gate.tickClient')) + '</span></span></span>' +
      '<span class="garrow">' + ICON.arrow + '</span>' +
      '</button>' +
      '<button class="gcard editor' + (editing ? ' on' : '') + '" data-act="gateRole" data-role="editor">' +
      '<span class="gicon">' + ICON.scissors + '</span>' +
      '<span class="gtxt"><small>' + esc(t('gate.editor.badge')) + '</small><b>' + esc(t('gate.editor.title')) + '</b><em>' + esc(t('gate.editor.desc')) + '</em>' +
      '<span class="gtickline">' + tickHtml('editor') + '<span>' + esc(t('gate.tickEditor')) + '</span></span></span>' +
      '<span class="garrow">' + ICON.arrow + '</span>' +
      '</button>' +
      '<p class="gate-note">' + esc(t('gate.note')) + '</p>' +
      '</div></div>';
  }

  function statusPill() {
    var cls = S.connState, lab = cls === 'live' ? t('status.live') : cls === 'offline' ? t('status.offline') : t('status.connecting');
    return '<span class="stat ' + cls + '" title="' + esc(lab) + '"><i></i><b>' + esc(lab) + '</b></span>';
  }
  function renderHeader() {
    return '<header class="top">' +
      '<a class="brand" href="#/" aria-label="VIN GO">' + BRAND_HTML + '</a>' +
      '<div class="topr">' +
      '<a class="icb topgear" href="#/settings" aria-label="' + esc(t('settings.title')) + '">' + ICON.gear + '</a>' +
      '<button class="topadd" data-act="openComposer" aria-label="' + esc(t('composer.title')) + '">' + ICON.plus + '</button>' +
      '<button class="pill" data-act="langCycle" aria-label="language">' + esc(langPill()) + '</button>' +
      statusPill() +
      '</div></header>' +
      (S.connState === 'offline' ? '<div class="offbanner">' + esc(t('offline.banner')) + '</div>' : '');
  }

  function emptyBox(icon, title, sub) {
    return '<div class="empty"><div class="eic">' + icon + '</div><b>' + esc(title) + '</b>' + (sub ? '<p>' + esc(sub) + '</p>' : '') + '</div>';
  }

  function roleBadgeHtml(role) {
    return role === 'editor' ? t('role.badge.editor') : t('role.badge.client');
  }

  function postCard(p) {
    var mine = p.uid === S.uid;
    var prof = profileOf(p.uid);
    var vk = prof ? verifiedKind(prof) : (p.tick || '');
    var name = (prof && prof.name) || p.name || t('chat.noName');
    var kindTag = p.kind === 'showcase' ? t('post.showcase.tag') : t('post.job.tag');
    var skills = (p.skills || []).slice(0, 3).map(function (s) { return '<span class="tagx">' + esc(skillName(s)) + '</span>'; }).join('');
    var meta = '<span class="rmeta ' + (p.role === 'editor' ? 'ed' : 'cl') + '">' + esc(roleBadgeHtml(p.role)) + '</span>' + (p.city ? ' · ' + esc(p.city) : '') + ' · ' + timeAgo(p.ts);
    var acts = '';
    if (!mine) {
      acts += '<button class="btn sm grad" data-act="chatWith" data-uid="' + esc(p.uid) + '" data-pid="' + esc(p.pid) + '">' + OK_CHAT + esc(t('post.chat')) + '</button>';
    } else {
      acts += '<button class="btn sm ghost" data-act="postDel" data-pid="' + esc(p.pid) + '">' + esc(t('post.delete')) + '</button>';
    }
    if (prof && !mine) {
      acts += '<a class="btn sm" href="#/u/' + encodeURIComponent(p.uid) + '">' + esc(t('post.profile')) + '</a>';
    } else if (prof && mine) {
      acts += '<a class="btn sm" href="#/profile">' + esc(t('post.profile')) + '</a>';
    }
    return '<article class="post ' + (p.kind === 'showcase' ? 'show' : 'job') + '">' +
      '<span class="postbar"></span>' +
      '<div class="phead">' +
      avHtml(p.uid, name) +
      '<div class="pwho"><b>' + esc(name) + tickHtml(vk) + '</b><span>' + meta + '</span></div>' +
      '<span class="kind ' + (p.kind === 'showcase' ? 'showcase' : 'job') + '">' + esc(kindTag) + '</span>' +
      '</div>' +
      '<p class="ptext">' + esc(p.text) + '</p>' +
      (p.budget ? '<div class="pamount"><b>₹' + esc(String(p.budget)) + '</b><span>' + esc(t('post.pay')) + '</span></div>' : '') +
      '<div class="pfoot">' +
      skills +
      '<div class="pact">' + acts + '</div>' +
      '</div></article>';
  }
  var OK_CHAT = ICON.chat;

  function renderFeed() {
    var posts = getPostsSorted();
    if (!posts.length) {
      return '<div class="sect"><b>' + esc(t('feed.title')) + '</b><span>0</span></div>' +
        emptyBox(ICON.film, t('feed.empty.title'), t('feed.empty.sub'));
    }
    return '<div class="sect"><b>' + esc(t('feed.title')) + '</b><span>' + posts.length + '</span></div>' +
      posts.map(postCard).join('');
  }

  function renderHome() {
    var me = S.me || {};
    var role = me.role;
    var all = allProfiles();
    var edCount = Object.keys(all).filter(function (k) { return all[k] && all[k].role === 'editor'; }).length;
    var jobCount = getPostsSorted().filter(function (p) { return p.kind === 'job'; }).length;
    var chatCount = Object.keys(S.chats).filter(function (cid) { return S.chats[cid] && Object.keys(S.chats[cid].messages || {}).length; }).length;

    var h = '<section class="hello">' +
      '<a class="helloa" href="#/profile">' + avHtml(S.uid, me.name || '?', 'md') + '</a>' +
      '<div class="hellot"><small>' + esc(t('home.hello')) + '</small><b>' + esc(me.name || t('home.you')) + tickHtml(myTick()) + '</b></div>' +
      '</section>';

    h += '<section class="hero">' +
      '<div class="heroin">' +
      '<h1><span class="g">' + esc(t('tag')) + '</span></h1><p>' + esc(t('tag.sub')) + '</p>' +
      '<div class="stats">' +
      '<div class="statc"><b>' + edCount + '</b><span>' + esc(t('home.editors')) + '</span></div>' +
      '<div class="statc"><b>' + jobCount + '</b><span>' + esc(t('home.jobs')) + '</span></div>' +
      '<div class="statc"><b>' + chatCount + '</b><span>' + esc(t('home.chats')) + '</span></div>' +
      '</div></div></section>';

    h += '<form class="quick" data-form="quick">' +
      avHtml(S.uid, me.name || '?', 'sm') +
      '<input id="quickInput" data-draft="quick" placeholder="' + esc(t('quick.placeholder')) + '" maxlength="200" autocomplete="off" value="' + esc(S.drafts.quick || '') + '">' +
      '<button class="round" type="submit" aria-label="' + esc(t('quick.send')) + '">' + ICON.plus + '</button>' +
      '</form>';
    h += '<div id="feed">' + renderFeed() + '</div>';
    h += renderCreatorWork();
    return h;
  }

  function creatorWorkItems() {
    var all = allProfiles();
    var out = [];
    Object.keys(all).forEach(function (uid) {
      var p = all[uid];
      if (!p || p.role !== 'editor' || !p.name) return;
      (p.media || []).forEach(function (m) {
        if (!m) return;
        var okKind = m.kind === 'video' || m.kind === 'image';
        if (okKind && m.url && isHttpsUrl(m.url)) out.push({ uid: uid, name: p.name, vk: verifiedKind(p), m: m, ts: (p.updatedAt || 0) });
        else if (okKind && uid === S.uid && m.localId) out.push({ uid: uid, name: p.name, vk: verifiedKind(p), m: m, ts: (p.updatedAt || 0) });
        else if (m.kind === 'yt' && m.thumb && isHttpsUrl(m.thumb)) out.push({ uid: uid, name: p.name, vk: verifiedKind(p), m: m, ts: (p.updatedAt || 0) });
      });
    });
    out.sort(function (a, b) { return (b.ts || 0) - (a.ts || 0); });
    return out.slice(0, 12);
  }
  function renderCreatorWork() {
    var items = creatorWorkItems();
    if (!items.length) return '';
    var h = '<div class="sect"><b>' + esc(t('home.work')) + '</b><span>' + items.length + '</span></div>' +
      '<p class="hint workhint">' + esc(t('home.work.sub')) + '</p><div class="workgrid">';
    items.forEach(function (it, n) {
      var key = 'w' + n + '_' + (it.m.id || 'x');
      MEDIA_INDEX[key] = it.m;
      var title = it.m.title || (it.m.kind === 'video' ? t('media.video') : t('chat.photo'));
      var isYt = it.m.kind === 'yt' && it.m.thumb;
      h += '<div class="witem">' +
        '<button class="wthumb" data-act="mediaOpen" data-id="' + esc(key) + '"' + (isYt ? '' : ' data-mid="' + esc(key) + '"') + ' aria-label="' + esc(title) + '">' +
        (isYt ? '<img src="' + esc(it.m.thumb) + '" loading="lazy" alt="">' : '<span class="ph-holder"></span>') +
        (it.m.kind === 'video' || isYt ? '<span class="playbadge">' + ICON.play + '</span>' : '') +
        '</button>' +
        '<a class="wmeta" href="#/u/' + encodeURIComponent(it.uid) + '"><b>' + esc(it.name) + tickHtml(it.vk) + '</b><span>' + esc(title) + '</span></a>' +
        '</div>';
    });
    h += '</div>';
    return h;
  }

  function editorCard(p) {
    var skills = (p.skills || []).slice(0, 3).map(function (s) { return '<span class="chip">' + esc(skillName(s)) + '</span>'; }).join('');
    var rate = p.rate ? '<span class="chip rate">₹' + esc(String(p.rate)) + ' · ' + esc(t('profile.unit.' + (p.rateUnit || 'video'))) + '</span>' : '';
    var mediaCount = (p.media || []).length;
    var meta = (p.city ? esc(p.city) + ' · ' : '') + (mediaCount ? mediaCount + ' ' + esc(t('profile.views')) : esc(t('role.badge.editor')));
    return '<a class="ecard" href="#/u/' + encodeURIComponent(p.uid) + '">' +
      avHtml(p.uid, p.name, '', p) +
      '<div class="info"><b>' + esc(p.name) + tickHtml(verifiedKind(p)) + '</b><div class="meta">' + meta + '</div>' +
      '<div class="chips">' + skills + rate + '</div></div>' +
      '<span class="go">' + ICON.arrow + '</span></a>';
  }

  function renderExplore() {
    var tab = S.exploreTab || 'editors';
    var h = '<div class="pagehead"><h2>' + esc(t('explore.title')) + '</h2></div>';
    h += '<div class="seg">' +
      '<button class="' + (tab === 'editors' ? 'on' : '') + '" data-act="exploreTab" data-tab="editors">' + esc(t('explore.tab.editors')) + '</button>' +
      '<button class="' + (tab === 'jobs' ? 'on' : '') + '" data-act="exploreTab" data-tab="jobs">' + esc(t('explore.tab.jobs')) + '</button>' +
      '</div>';
    if (tab === 'editors') {
      var all = allProfiles();
      var eds = Object.keys(all).map(function (k) { return all[k]; })
        .filter(function (p) { return p && p.role === 'editor' && p.name; })
        .sort(function (a, b) { return (b.updatedAt || 0) - (a.updatedAt || 0); });
      if (!eds.length) h += emptyBox(ICON.scissors, t('explore.noEditors'), t('explore.noEditors.sub'));
      else h += eds.map(editorCard).join('');
    } else {
      var jobs = getPostsSorted().filter(function (p) { return p.kind === 'job'; });
      if (!jobs.length) h += emptyBox(ICON.film, t('explore.noJobs'), t('explore.noJobs.sub'));
      else h += jobs.map(postCard).join('');
    }
    return h;
  }

  function lastMsgTs(c) {
    var tmax = 0, ms = (c && c.messages) || {};
    Object.keys(ms).forEach(function (m) { if ((ms[m].ts || 0) > tmax) tmax = ms[m].ts || 0; });
    return tmax;
  }
  function msgPreview(last) {
    if (last.media && last.media.kind === 'video') return last.media.title || t('chat.video');
    if (last.media && last.media.kind === 'image') return last.media.title || t('chat.photo');
    return last.text || '';
  }

  function renderChats() {
    var cids = Object.keys(S.chats).filter(function (cid) {
      var c = S.chats[cid];
      return c && Object.keys(c.messages || {}).length;
    });
    cids.sort(function (a, b) { return lastMsgTs(S.chats[b]) - lastMsgTs(S.chats[a]); });
    var h = '<div class="pagehead"><h2>' + esc(t('chat.title')) + '</h2></div>';
    if (!cids.length) return h + emptyBox(ICON.chat, t('chat.title'), t('chat.empty'));
    h += '<div class="clist">';
    cids.forEach(function (cid) {
      var c = S.chats[cid];
      var other = c.otherUid;
      var prof = profileOf(other);
      var name = chatPeerName(c) || t('chat.noName');
      var vk = prof ? verifiedKind(prof) : '';
      var msgs = Object.keys(c.messages).map(function (m) { return c.messages[m]; }).sort(function (a, b) { return (a.ts || 0) - (b.ts || 0); });
      var last = msgs[msgs.length - 1];
      var un = unreadFor(cid);
      var mediaIcon = last.media && last.media.kind === 'video' ? ICON.video : (last.media && last.media.kind === 'image' ? ICON.camera : '');
      var preview = (last.from === S.uid ? t('chat.me') + ': ' : '') + msgPreview(last);
      h += '<a class="crow" href="#/chat/' + encodeURIComponent(cid) + '">' +
        avHtml(other, name, '') +
        '<div class="cinfo"><b>' + esc(name) + tickHtml(vk) + '</b><span>' + mediaIcon + esc(preview) + '</span></div>' +
        '<div class="cmeta"><time>' + esc(last.ts ? timeAgo(last.ts) : '') + '</time>' +
        (un ? '<span class="badge">' + un + '</span>' : '') + '</div></a>';
    });
    h += '</div>';
    return h;
  }

  function ticksHtml(m, mine, c) {
    if (!mine) return '';
    var read = c && (c.peerRead || 0) >= (m.ts || 0);
    return '<span class="tk' + (read ? ' rd' : '') + '" title="' + esc(read ? t('chat.tickRead') : t('chat.tickSent')) + '">' + (read ? '\u2713\u2713' : '\u2713') + '</span>';
  }
  function msgBubble(m, c) {
    var mine = m.from === S.uid;
    var meta = '<span class="mm"><time>' + esc(fmtClock(m.ts)) + '</time>' + ticksHtml(m, mine, c) + '</span>';
    var inner;
    if (m.media && (m.media.kind === 'video' || m.media.kind === 'image')) {
      var media;
      if (m.media.kind === 'image') {
        if (m.media.url && isHttpsUrl(m.media.url)) media = '<img class="cbimg" src="' + esc(m.media.url) + '" loading="lazy" alt="">';
        else if (m.media.localId) media = '<img class="cbimg" data-cvlocal="' + esc(m.media.localId) + '" alt="">';
        else media = '<div class="cbvidph">' + ICON.camera + '<span>' + esc(t('chat.photoOtherLocal')) + '</span></div>';
      } else if (m.media.url && isHttpsUrl(m.media.url)) {
        media = '<video class="cbvid" controls playsinline webkit-playsinline preload="metadata" src="' + esc(m.media.url) + '"></video>';
      } else if (m.media.localId) {
        media = '<video class="cbvid" data-cvlocal="' + esc(m.media.localId) + '" controls playsinline webkit-playsinline preload="metadata"></video>';
      } else {
        media = '<div class="cbvidph">' + ICON.video + '<span>' + esc(t('chat.videoOtherLocal')) + '</span></div>';
      }
      inner = '<div class="bub media">' + media + meta + '</div>';
    } else {
      inner = '<div class="bub"><span class="btx">' + esc(m.text) + '</span>' + meta + '</div>';
    }
    return '<div class="msg ' + (mine ? 'me' : 'them') + '">' + inner + '</div>';
  }

  function renderChatRoom(cid) {
    var c = ensureChatFromCid(cid);
    var other = c.otherUid;
    var prof = profileOf(other);
    var name = (prof && prof.name) || chatPeerName(c) || t('chat.noName');
    var vk = prof ? verifiedKind(prof) : '';
    var msgs = Object.keys(c.messages || {}).map(function (k) { return c.messages[k]; })
      .sort(function (a, b) { return (a.ts || 0) - (b.ts || 0); });
    var online = isOnline(other);
    var busy = S.chatBusyCid === cid;
    var body;
    if (!msgs.length && !busy) {
      var tpl = S.me && S.me.role === 'editor' ? t('chat.tplEditor') : t('chat.tplClient');
      body = '<div class="chat-empty">' + ICON.chat + '<p>' + esc(t('chat.startHint')) + '</p>' +
        '<div class="quickchips">' +
        '<button class="qchip" data-act="chatTpl" data-text="' + esc(t('chat.sayHi')) + '">' + esc(t('chat.sayHi')) + '</button>' +
        '<button class="qchip" data-act="chatTpl" data-text="' + esc(tpl) + '">' + esc(tpl) + '</button>' +
        '</div></div>';
    } else {
      var lastDay = '';
      body = msgs.map(function (m) {
        var out = '';
        var dk = dayKey(m.ts);
        if (dk !== lastDay) { lastDay = dk; out += '<div class="daysep"><span>' + esc(dayLabel(m.ts)) + '</span></div>'; }
        out += msgBubble(m, c);
        return out;
      }).join('');
      if (busy) {
        var bl = S.chatBusyKind === 'photo' ? t('chat.photoUploading') : t('chat.videoUploading');
        body += '<div class="msg me"><div class="bub media pending"><span class="spin"></span>' + esc(bl) + '</div></div>';
      }
    }
    return '<div class="chatroom">' +
      '<header class="chathead">' +
      '<button class="icb" data-act="back" aria-label="back">' + ICON.back + '</button>' +
      avHtml(other, name, 'sm', prof) +
      '<div class="who"><b>' + esc(name) + tickHtml(vk) + '</b><small class="' + (online ? 'on' : '') + '"><i></i>' + esc(online ? t('chat.online') : t('chat.offline')) + '</small></div>' +
      (prof ? '<a class="icb" href="#/u/' + encodeURIComponent(other) + '" aria-label="profile">' + ICON.user + '</a>' : '') +
      '</header>' +
      '<div class="msgs" id="chatMsgs">' + body + '</div>' +
      '<form class="chatbar" data-form="chat" data-cid="' + esc(cid) + '">' +
      '<button type="button" class="attachb" data-act="chatVideo" aria-label="' + esc(t('chat.sendMedia')) + '"' + (busy ? ' disabled' : '') + '>' + ICON.camera + '</button>' +
      '<input id="chatInputEl" data-draft="chatInput" placeholder="' + esc(t('chat.input')) + '" maxlength="1000" autocomplete="off" value="' + esc(S.drafts.chatInput || '') + '">' +
      '<button class="sendb" type="submit" aria-label="' + esc(t('chat.send')) + '">' + ICON.send + '</button>' +
      '</form></div>';
  }

  function mediaHtml(media, isOwner) {
    media = media || [];
    if (!media.length) return '<div class="media-empty">' + ICON.upload + ' ' + esc(t('profile.portfolio.empty')) + '</div>';
    var out = '<div class="media-grid">';
    media.forEach(function (m) {
      MEDIA_INDEX[m.id] = m;
      var del = isOwner ? '<button class="mdel" data-act="mediaDel" data-id="' + esc(m.id) + '" aria-label="delete">' + ICON.x + '</button>' : '';
      if (m.local && !m.localId && !m.url) {
        out += '<div class="mitem"><div class="ph">' + esc(t('profile.portfolio.otherLocal')) + '</div></div>';
        return;
      }
      var badge = m.localId ? '<span class="mlocal">' + esc(t('profile.portfolio.localOnly')) + '</span>' : '';
      if (m.kind === 'yt' && m.thumb) {
        out += '<button class="mitem" data-act="mediaOpen" data-id="' + esc(m.id) + '">' +
          '<img src="' + esc(m.thumb) + '" loading="lazy" alt="">' + badge +
          '<span class="playbadge">' + ICON.play + '</span>' +
          '<span class="mlab">' + esc(m.title || 'YouTube') + '</span>' + del + '</button>';
        return;
      }
      if (m.kind === 'link' || m.kind === 'ig') {
        out += '<a class="mitem" href="' + esc(m.url) + '" target="_blank" rel="noopener">' +
          '<div class="ph">' + ICON.link + '</div>' +
          '<span class="mlab">' + esc(m.title || hostOf(m.url)) + '</span></a>';
        return;
      }
      // video / image — body is filled by hydrateMedia() (remote URL or local blob)
      out += '<button class="mitem" data-act="mediaOpen" data-id="' + esc(m.id) + '" data-mid="' + esc(m.id) + '">' +
        '<span class="ph-holder"></span>' + badge +
        (m.kind === 'video' ? '<span class="playbadge">' + ICON.play + '</span>' : '') +
        '<span class="mlab">' + esc(m.title || t('media.video')) + '</span>' + del + '</button>';
    });
    out += '</div>';
    return out;
  }

  function skillsField() {
    var me = S.me || {};
    var sel = me.skills || [];
    return '<div class="field"><label>' + esc(t('profile.skills')) + '</label><div class="chips">' +
      SKILLS.map(function (id) {
        var on = sel.indexOf(id) !== -1;
        return '<button type="button" class="chip' + (on ? ' on' : '') + '" data-act="skillToggle" data-skill="' + id + '">' + esc(skillName(id)) + '</button>';
      }).join('') +
      '</div><p class="hint">' + esc(t('profile.skills.hint')) + '</p></div>';
  }

  function portfolioField() {
    var me = S.me || {};
    return '<div class="field"><label>' + esc(t('profile.portfolio')) + '</label>' +
      mediaHtml(me.media, true) +
      '<div class="addmedia">' +
      '<input id="p_link" data-draft="p_link" placeholder="' + esc(t('profile.portfolio.linkPh')) + '" value="' + esc(S.drafts.p_link || '') + '" autocomplete="off">' +
      '<button type="button" data-act="addMedia" aria-label="add link">' + ICON.link + '</button>' +
      '</div>' +
      '<button type="button" class="uploadbtn' + (S.uploading ? ' busy' : '') + '" data-act="uploadMedia">' +
      ICON.upload + ' ' + esc(S.uploading ? t('profile.portfolio.uploading') : t('profile.portfolio.upload')) + '</button>' +
      '<p class="hint">' + esc(t('profile.portfolio.hint')) + '</p>' +
      '</div>';
  }

  function verifyChecklist(me) {
    var isEd = me.role === 'editor';
    var items = [
      { k: 'name', ok: !!String(me.name || '').trim() },
      { k: 'city', ok: !!String(me.city || '').trim() }
    ];
    if (isEd) {
      items.push({ k: 'skills', ok: (me.skills || []).length > 0 });
      items.push({ k: 'rate', ok: !!String(me.rate || '').trim() });
      items.push({ k: 'media', ok: (me.media || []).length > 0 });
    }
    return items;
  }

  function verifyCard(me) {
    var vk = verifiedKind(me);
    if (vk) {
      return '<div class="vcard ok ' + vk + '">' + tickHtml(vk, true) +
        '<div><b>' + esc(vk === 'editor' ? t('tick.doneEditor') : t('tick.doneClient')) + '</b>' +
        '<span>' + esc(vk === 'editor' ? t('tick.editor') : t('tick.client')) + '</span></div></div>';
    }
    var needTick = me.role === 'editor' ? 'editor' : 'client';
    var items = verifyChecklist(me);
    return '<div class="vcard">' +
      '<div class="vhead"><b>' + esc(t('tick.get')) + '</b>' + tickHtml(needTick, true) + '</div>' +
      '<p>' + esc(me.role === 'editor' ? t('tick.editor.need') : t('tick.client.need')) + '</p>' +
      '<div class="vlist">' + items.map(function (it) {
        return '<span class="vitem' + (it.ok ? ' done' : '') + '">' + ICON.check + esc(t('tick.item.' + it.k)) + '</span>';
      }).join('') + '</div></div>';
  }

  function doneSection(p, editable) {
    var list = (p.done || []).slice().sort(function (a, b) { return (b.ts || 0) - (a.ts || 0); });
    var total = list.reduce(function (s, d) { return s + (Number(d.amount) || 0); }, 0);
    var h = '<div class="card donesec"><h3>' + esc(t('profile.done')) +
      (total ? '<span class="dtotal">' + esc(t('profile.done.total')) + ' ₹' + total + '</span>' : '') + '</h3>';
    if (!list.length && !editable) return '';
    if (!list.length) h += '<p class="hint">' + esc(t('profile.done.empty')) + '</p>';
    else {
      h += '<div class="donelist">' + list.map(function (d) {
        return '<div class="doneitem">' +
          '<div class="dinfo"><b>' + esc(t('profile.done.status').replace('{n}', String(d.amount || 0))) + '</b>' +
          '<span>' + esc(d.work) + '</span><small>' + esc(fmtMsgTime(d.ts)) + '</small></div>' +
          (editable ? '<button class="icb" data-act="doneDel" data-id="' + esc(d.id) + '" aria-label="' + esc(t('post.delete')) + '">' + ICON.x + '</button>' : '') +
          '</div>';
      }).join('') + '</div>';
    }
    if (editable) {
      h += '<form class="doneadd" data-form="done">' +
        '<input id="d_work" class="inp" data-draft="d_work" maxlength="120" placeholder="' + esc(t('profile.done.workPh')) + '" value="' + esc(S.drafts.d_work || '') + '" autocomplete="off">' +
        '<div class="row2"><input id="d_amt" class="inp" data-draft="d_amt" inputmode="numeric" maxlength="7" placeholder="' + esc(t('profile.done.amount')) + '" value="' + esc(S.drafts.d_amt || '') + '">' +
        '<button class="btn grad sm" type="submit">' + esc(t('profile.done.add')) + '</button></div>' +
        '</form>';
    }
    return h + '</div>';
  }

  function renderSettings() {
    var me = S.me || {};
    var role = me.role === 'editor' ? 'editor' : 'client';
    var lock = roleLockInfo(S.roleChangedAt, Date.now());
    var h = '<div class="pagehead"><h2>' + esc(t('settings.title')) + '</h2></div>';
    h += '<div class="card">' +
      '<h3>' + esc(t('settings.role')) + '</h3>' +
      '<div class="currole"><span class="rolepill ' + (role === 'editor' ? 'ed' : 'cl') + '">' + esc(role === 'editor' ? t('role.badge.editor') : t('role.badge.client')) + '</span></div>' +
      '<div class="seg rolesseg">' +
      '<button type="button" class="' + (role === 'client' ? 'on' : '') + '" data-act="changeRole" data-role="client"' + (lock.locked ? ' disabled' : '') + '>' + esc(t('role.badge.client')) + '</button>' +
      '<button type="button" class="' + (role === 'editor' ? 'on' : '') + '" data-act="changeRole" data-role="editor"' + (lock.locked ? ' disabled' : '') + '>' + esc(t('role.badge.editor')) + '</button>' +
      '</div>' +
      (lock.locked ? '<p class="locknote">' + esc(t('settings.role.locked').replace('{date}', fmtDate(lock.nextAt))) + '</p>' : '') +
      '<p class="hint">' + esc(t('settings.role.note')) + '</p>' +
      '</div>';
    h += '<div class="card">' +
      '<div class="setrow"><div><b>' + esc(t('settings.lang')) + '</b></div><button class="pill" data-act="langCycle">' + esc(langPill()) + '</button></div>' +
      '<div class="setrow"><div><b>' + esc(t('settings.id')) + '</b><small>' + esc(S.uid) + '</small></div><button class="pill" data-act="copyId">' + esc(t('settings.copy')) + '</button></div>' +
      '<div class="setrow"><div><b>' + esc(t('about.btn')) + '</b></div><button class="pill" data-act="openAbout">' + ICON.info + '</button></div>' +
      '<div class="setrow"><div><b>' + esc(t('settings.clear')) + '</b></div><button class="pill" data-act="clearLocal">' + ICON.trash + '</button></div>' +
      '</div>';
    return h;
  }

  function renderMyProfile() {
    var me = S.me;
    if (!me || !me.name) {
      return '<div class="pagehead"><h2>' + esc(t('profile.title')) + '</h2></div>' +
        '<div class="empty"><div class="eic">' + ICON.user + '</div>' +
        '<b>' + esc(t('profile.new')) + '</b><p>' + esc(t('profile.new.sub')) + '</p>' +
        '<button class="btn grad" style="margin-top:14px" data-act="startProfile">' + esc(t('profile.new.btn')) + '</button></div>';
    }
    var isEd = me.role === 'editor';
    var vk = verifiedKind(me);
    var h = '<div class="pagehead"><h2>' + esc(t('profile.title')) + '</h2>' + saveStateHtml() + '</div>';
    h += '<div class="card mecard">' +
      '<div class="mehero">' +
      '<button type="button" class="avpick' + (S.avatarBusy ? ' busy' : '') + '" data-act="avatarPick" aria-label="' + esc(t('profile.photo')) + '">' +
      avHtml(S.uid, me.name, 'xl', me) +
      '<span class="avcam">' + (S.avatarBusy ? '<span class="spin"></span>' : ICON.camera) + '</span>' +
      '</button>' +
      '<div class="meinfo"><b>' + esc(me.name) + tickHtml(vk, true) + '</b>' +
      '<small>' + esc(S.avatarBusy ? t('profile.photo.uploading') : (me.avatar || me.localAvatar ? t('profile.photo.change') : t('profile.photo.add'))) + '</small>' +
      '<span class="rolepill ' + (isEd ? 'ed' : 'cl') + '">' + esc(isEd ? t('role.badge.editor') : t('role.badge.client')) + '</span>' +
      '<a class="rolelinks" href="#/settings">' + esc(t('profile.role.change')) + '</a></div>' +
      '</div>';
    h += '<div class="field"><label>' + esc(t('profile.name')) + '</label>' +
      '<input id="p_name" class="inp" data-field="name" maxlength="40" placeholder="' + esc(t('profile.name.ph')) + '" value="' + esc(me.name || '') + '"></div>' +
      '<div class="field"><label>' + esc(t('profile.city')) + '</label>' +
      '<input id="p_city" class="inp" data-field="city" maxlength="40" placeholder="' + esc(t('profile.city.ph')) + '" value="' + esc(me.city || '') + '"></div>';
    if (isEd) {
      h += skillsField();
      h += '<div class="field"><label>' + esc(t('profile.rate')) + '</label><div class="row2">' +
        '<input id="p_rate" class="inp" data-field="rate" inputmode="numeric" maxlength="7" placeholder="' + esc(t('profile.rate.ph')) + '" value="' + esc(me.rate || '') + '">' +
        '<select id="p_unit" class="inp" data-field="rateUnit">' +
        ['video', 'reel', 'day'].map(function (u) {
          return '<option value="' + u + '"' + ((me.rateUnit || 'video') === u ? ' selected' : '') + '>' + esc(t('profile.unit.' + u)) + '</option>';
        }).join('') +
        '</select></div></div>';
      h += '<div class="field"><label>' + esc(t('profile.bio')) + '</label>' +
        '<textarea id="p_bio" class="inp" data-field="bio" maxlength="300" placeholder="' + esc(t('profile.bio.ph')) + '">' + esc(me.bio || '') + '</textarea></div>';
      h += portfolioField();
      h += doneSection(me, true);
    }
    h += '<button class="btn grad block savebtn" data-act="saveProfile">' + ICON.check + ' ' + esc(t('profile.save')) + '</button>';
    h += '</div>';
    h += verifyCard(me);
    h += '<button class="btn block" style="margin-bottom:12px" data-act="shareProfile">' + ICON.link + ' ' + esc(t('profile.share')) + '</button>';
    var mine = getPostsSorted().filter(function (p) { return p.uid === S.uid; });
    h += '<div class="sect"><b>' + esc(t('profile.myPosts')) + '</b><span>' + mine.length + '</span></div>';
    h += mine.length ? mine.map(postCard).join('') : emptyBox(ICON.edit, t('profile.noPosts'), '');
    return h;
  }

  function renderUserProfile(uid) {
    var p = profileOf(uid);
    var back = '<button class="icb" data-act="back" aria-label="back" style="margin-bottom:10px">' + ICON.back + '</button>';
    if (!p) return back + emptyBox(ICON.user, t('profile.notFound'), '');
    var isEd = p.role === 'editor';
    var mine = uid === S.uid;
    var vk = verifiedKind(p);
    var skills = (p.skills || []).map(function (s) { return '<span class="chip">' + esc(skillName(s)) + '</span>'; }).join('');
    var rate = p.rate ? '<span class="chip rate">₹' + esc(String(p.rate)) + ' · ' + esc(t('profile.unit.' + (p.rateUnit || 'video'))) + '</span>' : '';
    var h = back;
    h += '<div class="phero card">' +
      avHtml(uid, p.name || t('chat.noName'), 'xl', p) +
      '<div class="pn"><b>' + esc(p.name || t('chat.noName')) + tickHtml(vk, true) + '</b>' +
      '<span>' + esc(roleBadgeHtml(p.role)) + (p.city ? ' · ' + esc(p.city) : '') + '</span>' +
      (vk ? '<span class="vtxt ' + vk + '">' + esc(vk === 'editor' ? t('tick.editor') : t('tick.client')) + '</span>' : '') +
      '</div></div>';
    if (isEd) {
      h += '<div class="card">' +
        (skills || rate ? '<div class="chips" style="margin-top:0">' + skills + rate + '</div>' : '') +
        (p.bio ? '<p class="bio">' + esc(p.bio) + '</p>' : '') +
        '</div>';
    }
    if (isEd || (p.media && p.media.length)) {
      h += '<div class="card"><h3>' + esc(t('profile.portfolio')) + '</h3>' + mediaHtml(p.media || [], mine) + '</div>';
    }
    if (isEd && p.done && p.done.length) h += doneSection(p, false);
    if (!mine) {
      h += '<button class="btn grad block" style="margin-bottom:14px" data-act="chatWith" data-uid="' + esc(uid) + '">' + ICON.chat + ' ' + esc(t('profile.chatbtn')) + '</button>';
    } else {
      h += '<a class="btn block" style="margin-bottom:14px" href="#/profile">' + ICON.edit + ' ' + esc(t('profile.title')) + '</a>';
    }
    var posts = getPostsSorted().filter(function (x) { return x.uid === uid; });
    if (posts.length) {
      h += '<div class="sect"><b>' + esc(t('profile.myPosts')) + '</b><span>' + posts.length + '</span></div>';
      h += posts.map(postCard).join('');
    }
    return h;
  }

  function renderView() {
    var v = S.view;
    if (v.name === 'explore') return renderExplore();
    if (v.name === 'chats') return renderChats();
    if (v.name === 'profile') return renderMyProfile();
    if (v.name === 'settings') return renderSettings();
    if (v.name === 'user') return renderUserProfile(v.uid);
    return renderHome();
  }

  function renderNav() {
    var v = S.view.name;
    var un = totalUnread();
    function item(href, icon, label, on) {
      return '<a href="' + href + '" class="' + (on ? 'on' : '') + '">' + icon + '<span>' + esc(label) + '</span></a>';
    }
    return '<nav class="bnav">' +
      item('#/', ICON.home, t('nav.home'), v === 'home') +
      '<a href="#/chats" class="' + (v === 'chats' || v === 'chat' ? 'on' : '') + '">' + ICON.chat + '<span>' + esc(t('nav.chat')) + '</span>' + (un ? '<span class="nb">' + un + '</span>' : '') + '</a>' +
      '<a class="fab" href="#/" data-act="openComposer" aria-label="' + esc(t('nav.post')) + '">' + ICON.plus + '<span class="fablab">' + esc(t('nav.post')) + '</span></a>' +
      item('#/explore', ICON.explore, t('nav.explore'), v === 'explore' || v === 'user') +
      item('#/profile', ICON.user, t('nav.profile'), v === 'profile' || v === 'settings') +
      '</nav>';
  }

  function render() {
    var app = document.getElementById('app');
    if (!app) return;
    document.documentElement.lang = S.lang;
    if (needsGate()) {
      app.classList.remove('inchat');
      app.classList.add('ingate');
      app.innerHTML = renderGate();
      hydrateAvatars();
      return;
    }
    app.classList.remove('ingate');
    var v = S.view;
    var ae = document.activeElement;
    var keepId = (ae && ae.id) ? ae.id : null;
    var selStart = (ae && typeof ae.selectionStart === 'number') ? ae.selectionStart : null;
    var wasInApp = !!(ae && app.contains(ae));

    if (v.name === 'chat') {
      app.classList.add('inchat');
      app.innerHTML = renderChatRoom(v.cid);
      hydrateChatMedia();
    } else {
      app.classList.remove('inchat');
      app.innerHTML = renderHeader() + '<main class="main">' + renderView() + '</main>' + renderNav();
      hydrateMedia();
    }
    hydrateAvatars();

    if (v.name === 'chat') {
      var msgsEl = document.getElementById('chatMsgs');
      var cc = S.chats[v.cid];
      var sig = v.cid + ':' + Object.keys((cc && cc.messages) || {}).length + ':' + (S.chatBusyCid ? '1' : '0');
      if (msgsEl && (wasInApp || S._chatSig !== sig)) msgsEl.scrollTop = msgsEl.scrollHeight;
      S._chatSig = sig;
    } else S._chatSig = null;
    if (keepId && wasInApp) {
      var n = document.getElementById(keepId);
      if (n) {
        try { n.focus(); } catch (e) {}
        try { if (selStart != null && typeof n.setSelectionRange === 'function') n.setSelectionRange(selStart, selStart); } catch (e) {}
      }
    }
  }

  function hydrateMedia() {
    var els = document.querySelectorAll('[data-mid]');
    for (var i = 0; i < els.length; i++) {
      (function (el) {
        var id = el.getAttribute('data-mid');
        var m = MEDIA_INDEX[id];
        if (!m) return;
        var holder = el.querySelector('.ph-holder');
        if (!holder) return;
        if (m.url && m.kind === 'video') {
          var vd = document.createElement('video');
          vd.src = m.url; vd.muted = true; vd.playsInline = true; vd.preload = 'metadata';
          vd.setAttribute('muted', ''); vd.setAttribute('playsinline', '');
          holder.replaceWith(vd);
          return;
        }
        if (m.url && m.kind === 'image') {
          var im = document.createElement('img');
          im.src = m.url; im.loading = 'lazy'; im.alt = '';
          holder.replaceWith(im);
          return;
        }
        if (m.localId) {
          var fill = function (u) {
            if (m.kind === 'image') {
              var im3 = document.createElement('img');
              im3.src = u; im3.loading = 'lazy'; im3.alt = '';
              holder.replaceWith(im3);
              return;
            }
            var vd3 = document.createElement('video');
            vd3.src = u; vd3.muted = true; vd3.playsInline = true; vd3.preload = 'metadata';
            vd3.setAttribute('muted', ''); vd3.setAttribute('playsinline', '');
            holder.replaceWith(vd3);
          };
          if (LOCAL_URLS[m.localId]) { fill(LOCAL_URLS[m.localId]); return; }
          idbGet(m.localId).then(function (blob) {
            if (!blob) return;
            var u = URL.createObjectURL(blob);
            LOCAL_URLS[m.localId] = u;
            fill(u);
          }).catch(function () {});
        }
      })(els[i]);
    }
  }

  // ---------------------------------------------------------------------------
  // Sheets
  // ---------------------------------------------------------------------------
  function renderSheet() {
    var root = document.getElementById('sheetRoot');
    if (!root) return;
    if (!S.sheet) { root.innerHTML = ''; return; }
    var s = S.sheet;
    if (s.type === 'viewer') {
      root.innerHTML = viewerHtml(s);
      hydrateViewer(s);
      return;
    }
    var inner = '';
    if (s.type === 'name') {
      inner = '<h2>' + esc(t('sheet.name.title')) + '</h2><p class="sub">' + esc(t('sheet.name.sub')) + '</p>' +
        '<form data-form="name"><input id="nameInp" class="inp" data-draft="nameInp" maxlength="40" placeholder="' + esc(t('profile.name.ph')) + '" value="' + esc(S.drafts.nameInp || '') + '" autocomplete="off">' +
        '<div class="actions"><button type="button" class="btn ghost" data-act="sheetClose">' + esc(t('sheet.cancel')) + '</button>' +
        '<button type="submit" class="btn grad">' + esc(t('sheet.name.continue')) + '</button></div></form>';
    } else if (s.type === 'composer') {
      var isCreator = S.me && S.me.role === 'editor';
      var ct = isCreator ? 'showcase' : 'job';
      inner = '<h2>' + esc(t('composer.title')) + '</h2>' +
        '<p class="sub" style="margin-top:6px"><span class="kind ' + (ct === 'showcase' ? 'showcase' : 'job') + '">' + esc(ct === 'job' ? t('composer.tab.job') : t('composer.tab.showcase')) + '</span></p>' +
        '<form data-form="composer">' +
        '<textarea id="c_text" class="inp" data-draft="c_text" maxlength="400" placeholder="' + esc(ct === 'job' ? t('composer.text.job.ph') : t('composer.text.showcase.ph')) + '">' + esc(S.drafts.c_text || '') + '</textarea>' +
        '<div class="row2" style="margin-top:10px">' +
        '<input id="c_budget" class="inp" data-draft="c_budget" inputmode="numeric" maxlength="7" placeholder="' + esc(t('composer.budget')) + '" value="' + esc(S.drafts.c_budget || '') + '">' +
        '<input id="c_city" class="inp" data-draft="c_city" maxlength="30" placeholder="' + esc(t('composer.city')) + '" value="' + esc(S.drafts.c_city || (S.me && S.me.city) || '') + '">' +
        '</div>' +
        '<p class="hint" style="margin:8px 4px 0">' + esc(t('composer.hint')) + '</p>' +
        '<div class="actions"><button type="button" class="btn ghost" data-act="sheetClose">' + esc(t('sheet.cancel')) + '</button>' +
        '<button type="submit" class="btn grad">' + esc(t('composer.publish')) + '</button></div></form>';
    } else if (s.type === 'about') {
      inner = '<h2>' + esc(t('about.btn')) + '</h2><div class="sub"></div><div class="about-body">' +
        ['b1', 'b2', 'pay', 'b3', 'b4', 'b5', 'b6'].map(function (k) { return '<p>' + esc(t('about.' + k)) + '</p>'; }).join('') +
        '</div><div class="actions"><button type="button" class="btn grad" data-act="sheetClose">' + esc(t('about.close')) + '</button></div>';
    } else if (s.type === 'confirm') {
      inner = '<h2>' + esc(s.title || '') + '</h2>' + (s.text ? '<p class="sub">' + esc(s.text) + '</p>' : '') +
        '<div class="actions"><button type="button" class="btn ghost" data-act="sheetClose">' + esc(t('sheet.cancel')) + '</button>' +
        '<button type="button" class="btn grad" data-act="confirmYes">' + esc(s.yes || t('sheet.ok')) + '</button></div>';
    }
    root.innerHTML = '<div class="backdrop"><div class="sheet sheetwrap"><div class="grab"></div>' + inner + '</div></div>';
    if (s.type === 'name') setTimeout(focusById('nameInp'), 60);
  }

  function viewerHtml(s) {
    var m = s.media || {};
    var body = '';
    if (m.kind === 'yt') {
      var id = ytIdOf(m.url || '');
      body = id ? '<iframe src="https://www.youtube.com/embed/' + esc(id) + '?rel=0" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe>'
        : '<a class="btn grad" href="' + esc(m.url) + '" target="_blank" rel="noopener">' + esc(t('media.open')) + '</a>';
    } else if (m.kind === 'video' || m.localId) {
      body = '<video id="viewerVideo" controls playsinline' + (m.url ? ' src="' + esc(m.url) + '"' : '') + '></video>';
    } else if (m.kind === 'image') {
      body = '<img id="viewerImg" src="' + esc(m.url || '') + '" alt="">';
    } else {
      body = '<a class="btn grad" href="' + esc(m.url || '#') + '" target="_blank" rel="noopener">' + esc(t('media.open')) + '</a>';
    }
    return '<div class="viewer">' +
      '<div class="vhead"><span>' + esc(m.title || '') + '</span>' +
      '<button class="icb" data-act="sheetClose" aria-label="close">' + ICON.x + '</button></div>' +
      '<div class="vbody">' + body + '</div></div>';
  }
  function hydrateViewer(s) {
    var m = s.media || {};
    if (m.localId) {
      idbGet(m.localId).then(function (blob) {
        if (!blob) return;
        var u = LOCAL_URLS[m.localId] || URL.createObjectURL(blob);
        LOCAL_URLS[m.localId] = u;
        var v = document.getElementById('viewerVideo');
        if (v) { v.src = u; try { v.play(); } catch (e) {} }
      }).catch(function () {});
    }
  }

  // ---------------------------------------------------------------------------
  // Router
  // ---------------------------------------------------------------------------
  function parseHash() {
    var h = location.hash || '#/';
    if (h.charAt(0) === '#') h = h.slice(1);
    if (!h) h = '/';
    if (h.charAt(0) !== '/') h = '/' + h;
    return h;
  }
  function onHash() {
    var path = parseHash();
    var v = { name: 'home' };
    if (path.indexOf('/explore') === 0) v = { name: 'explore' };
    else if (path.indexOf('/chats') === 0) v = { name: 'chats' };
    else if (path.indexOf('/profile') === 0) v = { name: 'profile' };
    else if (path.indexOf('/settings') === 0) v = { name: 'settings' };
    else if (path.indexOf('/chat/') === 0) v = { name: 'chat', cid: decodeURIComponent(path.slice(6)) };
    else if (path.indexOf('/u/') === 0) v = { name: 'user', uid: decodeURIComponent(path.slice(3)) };
    S.view = v;
    if (v.name === 'chat') {
      ensureChatFromCid(v.cid);
      markRead(v.cid);
    }
    try { window.scrollTo(0, 0); } catch (e) {}
    render();
  }

  // ---------------------------------------------------------------------------
  // Events
  // ---------------------------------------------------------------------------
  function onClick(e) {
    // backdrop closes the sheet
    if (e.target && e.target.classList && e.target.classList.contains('backdrop')) {
      S.sheet = null; renderSheet(); return;
    }
    var el = e.target && e.target.closest ? e.target.closest('[data-act]') : null;
    if (!el) return;
    var act = el.getAttribute('data-act');
    if (act === 'gateRole') {
      e.preventDefault();
      chooseGateRole(el.getAttribute('data-role'));
    } else if (act === 'openComposer') {
      e.preventDefault();
      openComposerAs((S.me && S.me.role === 'editor') ? 'showcase' : 'job');
    } else if (act === 'sheetClose') {
      S.sheet = null; renderSheet();
    } else if (act === 'confirmYes') {
      var fn = S.sheet && S.sheet.onYes;
      S.sheet = null; renderSheet();
      if (fn) fn();
    } else if (act === 'langCycle') {
      cycleLang();
    } else if (act === 'back') {
      if (history.length > 1) history.back(); else goto('#/');
    } else if (act === 'chatWith') {
      var uid = el.getAttribute('data-uid');
      var pid = el.getAttribute('data-pid');
      var pre = '';
      if (pid && S.posts[pid]) {
        var p = S.posts[pid];
        pre = p.kind === 'job' ? (t('chat.sayHi') + '\n' + t('chat.aboutJob') + ' "' + String(p.text).slice(0, 90) + '"') : '';
      }
      openChatWith(uid, pre);
    } else if (act === 'postDel') {
      var pid2 = el.getAttribute('data-pid');
      S.sheet = { type: 'confirm', title: t('post.delete.confirm'), yes: t('post.delete.yes'), onYes: function () { deletePost(pid2); } };
      renderSheet();
    } else if (act === 'exploreTab') {
      S.exploreTab = el.getAttribute('data-tab');
      render();
    } else if (act === 'startProfile') {
      askName(function () { scheduleRender(); });
    } else if (act === 'changeRole') {
      changeRole(el.getAttribute('data-role'));
    } else if (act === 'doneDel') {
      removeDone(el.getAttribute('data-id'));
    } else if (act === 'skillToggle') {
      if (!S.me) S.me = newMe();
      var sk = el.getAttribute('data-skill');
      S.me.skills = S.me.skills || [];
      var i = S.me.skills.indexOf(sk);
      if (i === -1) S.me.skills.push(sk); else S.me.skills.splice(i, 1);
      S.dirty = true;
      savePrefsSoon();
      render();
    } else if (act === 'saveProfile') {
      saveMyProfile();
    } else if (act === 'avatarPick') {
      var ai = document.getElementById('avatarInput');
      if (ai) { ai.value = ''; ai.click(); }
    } else if (act === 'addMedia') {
      addMediaLink();
    } else if (act === 'uploadMedia') {
      var fi = document.getElementById('fileInput');
      if (fi) { fi.value = ''; fi.click(); }
    } else if (act === 'mediaDel') {
      e.preventDefault(); e.stopPropagation();
      removeMedia(el.getAttribute('data-id'));
    } else if (act === 'mediaOpen') {
      var mid = el.getAttribute('data-id');
      var m = MEDIA_INDEX[mid];
      if (m) { S.sheet = { type: 'viewer', media: m }; renderSheet(); }
    } else if (act === 'shareProfile') {
      copyText(location.origin + location.pathname + '#/u/' + encodeURIComponent(S.uid));
    } else if (act === 'copyId') {
      copyText(S.uid);
    } else if (act === 'openAbout') {
      S.sheet = { type: 'about' };
      renderSheet();
    } else if (act === 'clearLocal') {
      S.sheet = { type: 'confirm', title: t('settings.clear.confirm'), yes: t('settings.clear'), onYes: clearLocal };
      renderSheet();
    } else if (act === 'composerType') {
      if (S.sheet) { S.sheet.ctype = el.getAttribute('data-type'); renderSheet(); }
    } else if (act === 'chatTpl') {
      S.drafts.chatInput = el.getAttribute('data-text') || '';
      render();
      var ci = document.getElementById('chatInputEl');
      if (ci) ci.focus();
    } else if (act === 'chatVideo') {
      var cv = document.getElementById('chatFileInput');
      if (cv) { cv.value = ''; cv.click(); }
    }
  }

  function onInput(e) {
    var el = e.target;
    if (!el || !el.dataset) return;
    if (el.dataset.draft) {
      S.drafts[el.dataset.draft] = el.value;
    } else if (el.dataset.field && S.me) {
      S.me[el.dataset.field] = el.value;
      if (!S.dirty) { S.dirty = true; }
      updateSaveChip();
      savePrefsSoon();
    }
  }

  function onSubmit(e) {
    var form = e.target;
    if (!form || !form.dataset || !form.dataset.form) return;
    e.preventDefault();
    var f = form.dataset.form;
    if (f === 'quick') { quickPost(); }
    else if (f === 'name') { submitName(); }
    else if (f === 'done') { addDone(); }
    else if (f === 'composer') { publishComposer(); }
    else if (f === 'chat') {
      var cid = form.dataset.cid || (S.view && S.view.cid);
      var text = String(S.drafts.chatInput || '').trim();
      if (!text || !cid) return;
      S.drafts.chatInput = '';
      sendChatMessage(cid, text);
      setTimeout(function () {
        var ci = document.getElementById('chatInputEl');
        if (ci) ci.focus();
      }, 80);
    }
  }

  function onFileChange(e) {
    var fi = e.target;
    var file = fi && fi.files && fi.files[0];
    if (file) handleUpload(file);
    if (fi) fi.value = '';
  }
  function onAvatarChange(e) {
    var fi = e.target;
    var file = fi && fi.files && fi.files[0];
    if (file) handleAvatarFile(file);
    if (fi) fi.value = '';
  }
  function onChatFileChange(e) {
    var fi = e.target;
    var file = fi && fi.files && fi.files[0];
    if (file) handleChatVideoFile(file);
    if (fi) fi.value = '';
  }

  // ---------------------------------------------------------------------------
  // Boot
  // ---------------------------------------------------------------------------
  function boot() {
    var prefs = lsGet(LS.prefs, {}) || {};
    S.uid = prefs.uid || newUid();
    S.lang = (prefs.lang === 'hi' || prefs.lang === 'en' || prefs.lang === 'mr') ? prefs.lang : 'mr';
    S.me = prefs.me || null;
    S.gateDone = prefs.gateDone === true;
    S.read = prefs.read || {};
    S.brokerIdx = (typeof prefs.brokerIdx === 'number') ? prefs.brokerIdx : 0;
    S.roleChangedAt = Number(prefs.roleChangedAt) || 0;
    if (S.me && !S.me.uid) S.me.uid = S.uid;
    if (S.me && !Array.isArray(S.me.media)) S.me.media = [];
    var cache = lsGet(LS.cache, {}) || {};
    S.profiles = cache.profiles || {};
    S.posts = cache.posts || {};
    S.chats = cache.chats || {};
    S.presence = cache.presence || {};
    S.outbox = lsGet(LS.outbox, []) || [];
    if (!Array.isArray(S.outbox)) S.outbox = [];
    savePrefs();

    document.addEventListener('click', onClick);
    document.addEventListener('input', onInput);
    document.addEventListener('change', onInput);
    document.addEventListener('submit', onSubmit);
    window.addEventListener('hashchange', onHash);
    var fi = document.getElementById('fileInput');
    if (fi) fi.addEventListener('change', onFileChange);
    var ai = document.getElementById('avatarInput');
    if (ai) ai.addEventListener('change', onAvatarChange);
    var cf = document.getElementById('chatFileInput');
    if (cf) cf.addEventListener('change', onChatFileChange);
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) {
        if (!S.connected) startMqtt();
        pubPresence();
      }
    });
    window.addEventListener('online', function () { if (!S.connected) startMqtt(); });

    onHash();
    startMqtt();

    if ('serviceWorker' in navigator) {
      try { navigator.serviceWorker.register('sw.js').catch(function () {}); } catch (e) {}
    }
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }

  // exports for tests (Node)
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      chatIdFor: chatIdFor, parseLink: parseLink, publicMedia: publicMedia, sanitizeProfile: sanitizeProfile,
      esc: esc, hueOf: hueOf, fmtDurMin: fmtDurMin, hostOf: hostOf, ytIdOf: ytIdOf, initialOf: initialOf,
      verifiedKind: verifiedKind, sanitizeOutMsg: sanitizeOutMsg, isHttpsUrl: isHttpsUrl,
      roleLockInfo: roleLockInfo, fmtDate: fmtDate, dayKey: dayKey,
      STR: STR, SKILLS: SKILLS, CFG: CFG
    };
  }
})();
