/* VIN GO — pure logic tests (run: node tests/logic.test.js) */
const path = require('path');
require(path.join(__dirname, '..', 'i18n.js'));
const EM = require(path.join(__dirname, '..', 'app.js'));
let pass = 0, fail = 0;
function ok(name, cond, extra) {
  if (cond) { pass++; }
  else { fail++; console.log('FAIL', name, extra === undefined ? '' : extra); }
}

// chatIdFor
const a = 'abc123', b = 'zzz999';
ok('chat id deterministic', EM.chatIdFor(a, b) === EM.chatIdFor(b, a));
ok('chat id safe topic', /^c[a-z0-9_]+$/.test(EM.chatIdFor(a, b)), EM.chatIdFor(a, b));
ok('chat id contains both', EM.chatIdFor(a, b).includes(a) && EM.chatIdFor(a, b).includes(b));

// parseLink
let r = EM.parseLink('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
ok('yt watch', r && r.kind === 'yt' && r.id === 'dQw4w9WgXcQ' && r.thumb.includes('dQw4w9WgXcQ'), JSON.stringify(r));
r = EM.parseLink('https://youtu.be/abcDEF12345?t=3');
ok('yt short', r && r.kind === 'yt' && r.id === 'abcDEF12345', JSON.stringify(r));
r = EM.parseLink('https://www.youtube.com/shorts/XYZ_123-abc');
ok('yt shorts', r && r.kind === 'yt' && r.id === 'XYZ_123-abc', JSON.stringify(r));
r = EM.parseLink('youtube.com/watch?v=q1w2e3r4t5y');
ok('yt no scheme', r && r.kind === 'yt' && r.id === 'q1w2e3r4t5y', JSON.stringify(r));
r = EM.parseLink('https://www.instagram.com/reel/C123abc/');
ok('instagram', r && r.kind === 'ig' && r.url === 'https://www.instagram.com/reel/C123abc/', JSON.stringify(r));
r = EM.parseLink('https://cdn.example.com/vid/clip.mp4?x=1');
ok('video url', r && r.kind === 'video', JSON.stringify(r));
r = EM.parseLink('https://i.example.com/pic.jpg');
ok('image url', r && r.kind === 'image', JSON.stringify(r));
r = EM.parseLink('https://example.com/some/page');
ok('link', r && r.kind === 'link', JSON.stringify(r));
ok('empty link', EM.parseLink('   ') === null);
ok('garbage link', EM.parseLink('not a url') === null, JSON.stringify(EM.parseLink('not a url')));

// ytIdOf variants
ok('ytId embed', EM.ytIdOf('https://www.youtube.com/embed/abcdefghijk') === 'abcdefghijk');
ok('ytId live', EM.ytIdOf('https://www.youtube.com/live/abcdefghijk?si=x') === 'abcdefghijk');

// media sanitize
const pm = EM.publicMedia([
  { id: '1', kind: 'yt', url: 'https://www.youtube.com/watch?v=x', thumb: 't', title: 'YouTube' },
  { id: '2', kind: 'video', localId: '2', title: 'my.mp4' }
]);
ok('public media keeps url', pm[0].url === 'https://www.youtube.com/watch?v=x' && pm[0].local === undefined);
ok('public media hides local blob', pm[1].local === true && pm[1].localId === undefined && pm[1].url === undefined);

const prof = EM.sanitizeProfile({
  name: 'Rohan', role: 'editor', city: 'Washim', skills: ['video', 'reels'],
  rate: '500', rateUnit: 'reel', bio: 'x'.repeat(400), media: [{ id: 'm', kind: 'video', localId: 'm' }]
}, 'uid123');
ok('profile sanitized', prof.uid === 'uid123' && prof.bio.length === 300 && prof.media[0].local === true);
ok('client profile has no skills', EM.sanitizeProfile({ name: 'A', role: 'client', skills: ['video'] }, 'u').skills.length === 0);

// esc
ok('esc html', EM.esc('<img src=x onerror="1">') === '&lt;img src=x onerror=&quot;1&quot;&gt;');

// fmtDurMin
const now = 1700000000000;
ok('dur now', EM.fmtDurMin(now - 500, now).u === 'now');
ok('dur min', EM.fmtDurMin(now - 5 * 60000, now).u === 'm' && EM.fmtDurMin(now - 5 * 60000, now).n === 5);
ok('dur hour', EM.fmtDurMin(now - 3 * 3600000, now).u === 'h');
ok('dur day', EM.fmtDurMin(now - 5 * 86400000, now).u === 'd');

// hue + initial
ok('hue stable', EM.hueOf('abc') === EM.hueOf('abc') && EM.hueOf('abc') >= 0 && EM.hueOf('abc') < 360);
ok('initial', EM.initialOf('rohan') === 'R' && EM.initialOf('') === '?');

// i18n completeness: every key has all three languages non-empty
let missing = [];
Object.keys(EM.STR).forEach(k => {
  ['mr', 'hi', 'en'].forEach(l => {
    if (!EM.STR[k][l] || !String(EM.STR[k][l]).trim()) missing.push(k + '.' + l);
  });
});
ok('all i18n keys in mr/hi/en', missing.length === 0, missing.join(', '));

// every skill has a label
let missSkill = EM.SKILLS.filter(id => !EM.STR['skill.' + id]);
ok('skill labels', missSkill.length === 0, missSkill.join(','));

// verified ticks: editor needs full profile + work; client needs name + city
ok('editor not verified empty', EM.verifiedKind({ name: 'R', role: 'editor' }) === '');
ok('editor needs media', EM.verifiedKind({ name: 'R', role: 'editor', city: 'Washim', skills: ['video'], rate: '500' }) === '');
ok('editor verified', EM.verifiedKind({ name: 'R', role: 'editor', city: 'Washim', skills: ['video'], rate: '500', media: [{ id: 'a', kind: 'video' }] }) === 'editor');
ok('client needs city', EM.verifiedKind({ name: 'R', role: 'client' }) === '');
ok('client verified', EM.verifiedKind({ name: 'R', role: 'client', city: 'Washim' }) === 'client');
ok('no name no tick', EM.verifiedKind({ name: '', role: 'client', city: 'Washim' }) === '');

// avatar: only https links go to other phones
ok('https avatar kept', EM.sanitizeProfile({ name: 'R', role: 'client', city: 'W', avatar: 'https://files.catbox.moe/x.jpg' }, 'u').avatar === 'https://files.catbox.moe/x.jpg');
ok('local avatar hidden', EM.sanitizeProfile({ name: 'R', role: 'client', city: 'W', avatar: 'blob:local', localAvatar: true }, 'u').avatar === '');
ok('profile tick flag', EM.sanitizeProfile({ name: 'R', role: 'editor', city: 'W', skills: ['video'], rate: '300', media: [{ id: 'm', kind: 'video', url: 'https://x/v.mp4' }] }, 'u').v === 'editor');

// chat video message: local video is not published with a local id
const outLocal = EM.sanitizeOutMsg({ mid: 'm1', from: 'a', to: 'b', name: 'A', text: '', ts: 1, media: { kind: 'video', localId: 'md1', title: 'x.mp4' } });
ok('local video marked local', outLocal.media.local === true && outLocal.media.localId === undefined);
const outRemote = EM.sanitizeOutMsg({ mid: 'm2', from: 'a', to: 'b', name: 'A', text: '', ts: 1, media: { kind: 'video', url: 'https://files.catbox.moe/x.mp4', title: 'x.mp4' } });
ok('remote video url kept', outRemote.media.url === 'https://files.catbox.moe/x.mp4' && !outRemote.media.local);

// brokers are secure websockets
ok('brokers wss', EM.CFG.brokers.every(u => u.startsWith('wss://')));
ok('namespace set', /^[a-z0-9/]+$/.test(EM.CFG.ns), EM.CFG.ns);

console.log('tests: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
