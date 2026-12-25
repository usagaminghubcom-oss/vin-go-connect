/* VIN GO v3 loader: loads v3 strings + app (gzip, split as base64 text) and runs them. Falls back to old app.js on any failure. */
(function () {
  var APP_PARTS = ['app-v3.b64.1', 'app-v3.b64.2', 'app-v3.b64.3', 'app-v3.b64.4', 'app-v3.b64.5', 'app-v3.b64.6', 'app-v3.b64.7', 'app-v3.b64.8', 'app-v3.b64.9', 'app-v3.b64.10', 'app-v3.b64.11', 'app-v3.b64.12'];
  function b64bytes(t) {
    var bin = atob(t.replace(/\s+/g, ''));
    var a = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
    return a;
  }
  function get(url) {
    return fetch(url, { cache: 'no-cache' }).then(function (r) {
      if (!r.ok) throw new Error(url + ' ' + r.status);
      return r.text();
    });
  }
  function gunzip(t) {
    if (typeof DecompressionStream === 'undefined') throw new Error('no DecompressionStream');
    var ds = new DecompressionStream('gzip');
    var bytes = b64bytes(t);
    return new Response(new Blob([bytes]).stream().pipeThrough(ds)).text();
  }
  function loadOld() {
    try { var s = document.createElement('script'); s.src = 'app.js'; document.body.appendChild(s); } catch (e) {}
  }
  get('i18n-v3.b64').then(gunzip).then(function (txt) {
    (0, eval)(txt);
    return Promise.all(APP_PARTS.map(get));
  }).then(function (parts) {
    return gunzip(parts.join(''));
  }).then(function (appTxt) {
    (0, eval)(appTxt);
  }).catch(function (e) {
    try { console.error('VIN GO v3 load failed', e); } catch (x) {}
    loadOld();
  });
})();
