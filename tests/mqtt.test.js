/* mqtt-lite tests (run: node tests/mqtt.test.js) */
const M = require('../mqtt-lite.js');
let pass = 0, fail = 0;
function ok(name, cond, extra) {
  if (cond) pass++; else { fail++; console.log('FAIL', name, extra === undefined ? '' : extra); }
}
function bytesOf(u8) { return Array.from(u8).map(x => x.toString(16).padStart(2, '0')).join(' '); }
function contains(hay, needle) {
  const s = Buffer.from(hay).toString('latin1');
  return s.indexOf(needle) !== -1;
}

// --- packet encoding ---
const cp = M.connectPacket('vg_test', 30);
ok('connect type byte', cp[0] === 0x10, cp[0]);
ok('connect has MQTT protocol', contains(cp, 'MQTT'));
ok('connect level 4 clean session', cp[8] === 4 && cp[9] === 0x02, bytesOf(cp.subarray(6, 12)));
ok('connect has client id', contains(cp, 'vg_test'));

const sp = M.subscribePacket(7, ['a/+/b', 'c/d']);
ok('subscribe type+flags', sp[0] === 0x82, sp[0]);
ok('subscribe packet id', (sp[1] & 0x80) === 0 && sp[2] === 0 && sp[3] === 7, bytesOf(sp.subarray(0, 5)));
ok('subscribe topics present', contains(sp, 'a/+/b') && contains(sp, 'c/d'));

const pp = M.publishPacket('t/1', '{"a":1}', true);
ok('publish type+retain flag', pp[0] === 0x31, pp[0]);
ok('publish topic+payload', contains(pp, 't/1') && contains(pp, '{"a":1}'));

// remaining length multi-byte (payload 300 chars)
const big = M.publishPacket('t', 'x'.repeat(300), false);
ok('remaining length >127 uses 2 bytes', (big[1] & 0x80) === 0x80, bytesOf(big.subarray(0, 3)));

// --- parser ---
let got = [];
const parser = M.makeParser(p => {
  if (p.type === 3) {
    const tl = (p.body[0] << 8) | p.body[1];
    got.push({ topic: M.dec(p.body.subarray(2, 2 + tl)), payload: M.dec(p.body.subarray(2 + tl)), retain: (p.flags & 1) === 1 });
  } else {
    got.push({ type: p.type, rc: p.body[1] });
  }
});
parser(new Uint8Array([0x20, 0x02, 0x00, 0x00]));
parser(pp);
parser(big);
ok('parser connack', got[0] && got[0].type === 2 && got[0].rc === 0, JSON.stringify(got[0]));
ok('parser publish', got[1] && got[1].topic === 't/1' && got[1].payload === '{"a":1}' && got[1].retain === true, JSON.stringify(got[1]));
ok('parser large publish', got[2] && got[2].payload.length === 300);

// split frame across chunks
got = [];
const p2 = M.makeParser(p => got.push(p.type));
const frame = M.publishPacket('t/2', 'hello', false);
p2(frame.subarray(0, 3));
ok('chunked frame waits', got.length === 0);
p2(frame.subarray(3));
ok('chunked frame completes', got.length === 1 && got[0] === 3);
// two frames in one chunk
p2(Buffer.concat([frame, frame]));
ok('two frames in one chunk', got.length === 3);

// --- fake WebSocket end-to-end ---
class FakeWS {
  constructor(url, protos) {
    this.url = url; this.protos = protos; this.sent = []; this.readyState = 0; this.closed = false;
    FakeWS.last = this;
  }
  send(d) { this.sent.push(new Uint8Array(d)); }
  close() { this.closed = true; if (this.onclose) this.onclose(); }
  recv(u8) { if (this.onmessage) this.onmessage({ data: u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength) }); }
  open() { this.readyState = 1; if (this.onopen) this.onopen(); }
}
global.WebSocket = FakeWS;

let connected = 0, closedCb = 0, msgs = [];
const c = M.connect({
  url: 'wss://broker.test:8084/mqtt',
  clientId: 'vg_cid_1',
  keepalive: 30,
  onConnect: () => connected++,
  onClose: () => closedCb++,
  onMessage: (topic, payload) => msgs.push([topic, payload])
});
const ws = FakeWS.last;
ok('ws url + mqtt subprotocol', ws.url === 'wss://broker.test:8084/mqtt' && Array.isArray(ws.protos) && ws.protos[0] === 'mqtt', JSON.stringify(ws.protos));
ok('nothing sent before open', ws.sent.length === 0);
ws.open();
ok('connect packet after open', ws.sent.length === 1 && ws.sent[0][0] === 0x10 && contains(ws.sent[0], 'vg_cid_1'));
ok('not connected before connack', c.connected === false && connected === 0);
ws.recv(new Uint8Array([0x20, 0x02, 0x00, 0x00]));
ok('connack -> connected', c.connected === true && connected === 1);

c.subscribe(['vingo/v1/x/post/+', 'vingo/v1/x/dm/me/+/+']);
ok('subscribe sent', ws.sent.length === 2 && ws.sent[1][0] === 0x82 && contains(ws.sent[1], 'vingo/v1/x/post/+'));

c.publish('vingo/v1/x/post/p1', '{"pid":"p1"}', { retain: true });
ok('publish sent retained', ws.sent.length === 3 && ws.sent[2][0] === 0x31 && contains(ws.sent[2], '{"pid":"p1"}'));

ws.recv(M.publishPacket('vingo/v1/x/post/p2', '{"pid":"p2"}', true));
ok('incoming publish delivered', msgs.length === 1 && msgs[0][0] === 'vingo/v1/x/post/p2' && msgs[0][1] === '{"pid":"p2"}', JSON.stringify(msgs));

const f = M.publishPacket('vingo/v1/x/post/p3', '{"pid":"p3"}', true);
ws.recv(f.subarray(0, 5));
ok('partial incoming waits', msgs.length === 1);
ws.recv(f.subarray(5));
ok('partial incoming completes', msgs.length === 2 && msgs[1][0] === 'vingo/v1/x/post/p3');

c.end();
ok('end closes ws quietly (no onClose)', ws.closed === true && closedCb === 0 && c.connected === false, 'closedCb=' + closedCb);

// broker drops the connection (unexpected close)
const c3 = M.connect({ url: 'wss://drop.test/mqtt', clientId: 'y', onClose: () => dropClosed++ });
var dropClosed = 0;
const ws3 = FakeWS.last;
ws3.open();
ws3.recv(new Uint8Array([0x20, 0x02, 0x00, 0x00]));
ws3.close();
ok('unexpected close fires onClose once', dropClosed === 1, 'dropClosed=' + dropClosed);

// failing broker: close before CONNACK
let closed2 = 0, conn2 = 0;
const c2 = M.connect({ url: 'wss://bad.test/mqtt', clientId: 'x', onConnect: () => conn2++, onClose: () => closed2++ });
const ws2 = FakeWS.last;
ws2.open();
ws2.close();
ok('close before connack fires onClose', closed2 === 1 && conn2 === 0);

console.log('mqtt tests: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
