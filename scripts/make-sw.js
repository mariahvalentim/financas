// Depois do `expo export -p web`, gera dist/sw.js com a lista de arquivos do app,
// para ele abrir mesmo sem internet. A versão muda sempre que algum arquivo muda.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const dist = path.join(__dirname, '..', 'dist');
const files = [];
(function walk(dir) {
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    if (fs.statSync(full).isDirectory()) walk(full);
    else files.push(path.relative(dist, full).split(path.sep).join('/'));
  }
})(dist);
const list = files.filter((f) => f !== 'sw.js' && f !== 'metadata.json' && !f.endsWith('.map')).sort();
const hash = crypto.createHash('sha256');
for (const f of list) hash.update(f).update(fs.readFileSync(path.join(dist, f)));
const version = hash.digest('hex').slice(0, 12);
const urls = ['./', ...list.filter((f) => f !== 'index.html')];

const sw = `// gerado por scripts/make-sw.js
const CACHE = 'financas-${version}';
const FILES = ${JSON.stringify(urls)};
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('financas-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  if (req.mode === 'navigate') {
    // página: tenta a versão nova na internet; sem internet, usa a guardada
    e.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put('./', copy));
          return res;
        })
        .catch(() => caches.match('./', { ignoreSearch: true })),
    );
    return;
  }
  e.respondWith(caches.match(req, { ignoreSearch: true }).then((hit) => hit || fetch(req)));
});
`;
fs.writeFileSync(path.join(dist, 'sw.js'), sw);
// GitHub Pages: sem isto ele esconde a pasta _expo
fs.writeFileSync(path.join(dist, '.nojekyll'), '');
console.log(`sw.js: ${urls.length} arquivos, versão ${version}`);
