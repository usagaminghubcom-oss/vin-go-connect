/* mqtt-lite — tiny MQTT 3.1.1 client over WebSocket (QoS 0, retained publish, subscribe).
   No dependencies; works with public brokers (EMQX, HiveMQ, Mosquitto, Eclipse, ConnectMQ). */
(function (global) {
  'use strict';

  var TE = typeof TextEncoder !== 'undefined' ? new TextEncoder() : null;
  var TD = typeof TextDecoder !== 'undefined' ? new TextDecoder() : null;

  function enc(str) {
    if (TE) return TE.encode(str);
    var s = unescape(encodeURIComponent(str)), b = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
    return b;
  }
  function dec(bytes) {
    if (TD) return TD.decode(bytes);
    var s = '';
    for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    try { return decodeURIComponent(escape(s)); } catch (e) { return s; }
  }
  function cat(a, b) {
    var out = new Uint8Array(a.length + b.length);
    out.set(a, 0); out.set(b, a.length);
    return out;
  }
  function strBuf(s) {
    var b = enc(s), out = new Uint8Array(b.length + 2);
    out[0] = (b.length >> 8) & 255; out[1] = b.length & 255;
    out.set(b, 2);
    return out;
  }
  function lenBuf(n) {
    var out = [];
    do {
      var d = n % 128;
      n = Math.floor(n / 128);
      if (n > 0) d = d | 128;
      out.push(d);
    } while (n > 0);
    return new Uint8Array(out);
  }
  function packet(type, flags, body) {
    return cat(new Uint8Array([(type << 4) | flags]), cat(lenBuf(body.length), body));
  }
  function connectPacket(clientId, keepalive) {
    var ka = keepalive || 30;
    var body = cat(
      cat(strBuf('MQTT'), new Uint8Array([4, 0x02, (ka >> 8) & 255, ka & 255])),
      strBuf(clientId)
    );
    return packet(1, 0, body);
  }
  function subscribePacket(pid, topics) {
    var body = new Uint8Array([(pid >> 8) & 255, pid & 255]);
    for (var i = 0; i < topics.length; i++) {
      body = cat(cat(body, strBuf(topics[i])), new Uint8Array([0])); // qos 0
    }
    return packet(8, 2, body);
  }
  function publishPacket(topic, payload, retain) {
    var body = cat(strBuf(topic), enc(payload == null ? '' : String(payload)));
    return packet(3, retain ? 1 : 0, body);
  }
  var PING = new Uint8Array([0xC0, 0x00]);
  var DISCONNECT = new Uint8Array([0xE0, 0x00]);

  function makeParser(onPacket) {
    var buf = new Uint8Array(0);
    return function (chunk) {
      buf = buf.length ? cat(buf, chunk) : chunk;
      for (;;) {
        if (buf.length < 2) return;
        var type = buf[0] >> 4, flags = buf[0] & 15;
        var mult = 1, len = 0, i = 1, b;
        do {
          if (i >= buf.length) return;
          b = buf[i++];
          len += (b & 127) * mult;
          mult *= 128;
          if (mult > 268435456) { buf = new Uint8Array(0); return; }
        } while (b & 128);
        if (buf.length < i + len) return;
        var body = buf.subarray(i, i + len);
        buf = buf.subarray(i + len).slice();
        onPacket({ type: type, flags: flags, body: body });
      }
    };
  }

  function connect(opts) {
    var url = opts.url, cid = opts.clientId, ka = opts.keepalive || 30;
    var ws, pingT = null, pid = 1, closed = false;
    var api = {
      connected: false,
      subscribe: function (topics, o) {
        try { ws.send(subscribePacket(pid++, Array.isArray(topics) ? topics : [topics])); } catch (e) {}
      },
      publish: function (topic, payload, o) {
        try { ws.send(publishPacket(topic, payload, o && o.retain)); } catch (e) {}
      },
      end: function () {
        if (closed) return;
        closed = true;
        if (pingT) clearInterval(pingT);
        api.connected = false;
        try { ws.send(DISCONNECT); } catch (e) {}
        try { ws.close(); } catch (e) {}
      }
    };
    var parser = makeParser(function (p) {
      if (p.type === 2) { // CONNACK
        var rc = p.body.length > 1 ? p.body[1] : 1;
        if (rc === 0) {
          api.connected = true;
          if (opts.onConnect) opts.onConnect();
        } else {
          api.end();
          if (opts.onClose) opts.onClose();
        }
      } else if (p.type === 3) { // PUBLISH (qos 0)
        if (p.body.length < 2) return;
        var tl = (p.body[0] << 8) | p.body[1];
        if (p.body.length < 2 + tl) return;
        var topic = dec(p.body.subarray(2, 2 + tl));
        var payload = dec(p.body.subarray(2 + tl));
        if (opts.onMessage) opts.onMessage(topic, payload);
      }
    });
    try {
      ws = new WebSocket(url, ['mqtt']);
    } catch (e) {
      if (opts.onClose) opts.onClose();
      return api;
    }
    ws.binaryType = 'arraybuffer';
    ws.onopen = function () {
      try { ws.send(connectPacket(cid, ka)); } catch (e) {}
    };
    ws.onmessage = function (ev) {
      try {
        if (ev.data instanceof ArrayBuffer) parser(new Uint8Array(ev.data));
        else if (ev.data && typeof ev.data === 'string') parser(enc(ev.data));
        else if (ev.data && typeof ev.data.arrayBuffer === 'function') {
          ev.data.arrayBuffer().then(function (ab) { parser(new Uint8Array(ab)); });
        }
      } catch (e) {}
    };
    ws.onclose = function () {
      if (pingT) clearInterval(pingT);
      api.connected = false;
      if (!closed) { closed = true; if (opts.onClose) opts.onClose(); }
    };
    ws.onerror = function () { /* onclose follows */ };
    pingT = setInterval(function () {
      if (api.connected) { try { ws.send(PING); } catch (e) {} }
    }, Math.max(10000, (ka * 1000) / 2));
    return api;
  }

  global.MQTTLite = { connect: connect };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      enc: enc, dec: dec, connectPacket: connectPacket, subscribePacket: subscribePacket,
      publishPacket: publishPacket, makeParser: makeParser, PING: PING, DISCONNECT: DISCONNECT, connect: connect
    };
  }
})(typeof window !== 'undefined' ? window : globalThis);
