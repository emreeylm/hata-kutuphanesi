// Üretim sunucusu (demo): derlenmiş arayüzü (dist/) sunar, /api/defect-library için bellek mock'unu çalıştırır.
// Veritabanı yok; süreç yeniden başlayınca veri snapshot.json'daki ilk haline döner.
import { createServer } from 'node:http'
import { createReadStream, existsSync, statSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'
import { handleApi } from './mock-api.js'

const root = fileURLToPath(new URL('./dist/', import.meta.url))
const port = Number(process.env.PORT ?? 3015)
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.ico': 'image/x-icon' }

const serveFile = (res, file) => {
  res.setHeader('Content-Type', types[extname(file)] ?? 'application/octet-stream')
  // Vite çıktı dosyaları adında hash taşır: uzun süre önbelleğe alınabilir; index.html alınmaz
  res.setHeader('Cache-Control', file.includes('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache')
  createReadStream(file).pipe(res)
}

createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x')
    if (url.pathname.startsWith('/api/defect-library')) {
      req.url = url.pathname.slice('/api/defect-library'.length) + url.search
      return await handleApi(req, res, () => { res.statusCode = 404; res.end('{}') })
    }
    if (url.pathname === '/healthz') return res.end('ok')
    // Yol dışına çıkmayı (..) engelle
    const file = normalize(join(root, decodeURIComponent(url.pathname)))
    if (file.startsWith(root) && existsSync(file) && statSync(file).isFile()) return serveFile(res, file)
    serveFile(res, join(root, 'index.html')) // hash yönlendirmesi: bilinmeyen yol → uygulama
  } catch (e) {
    console.error(e)
    res.statusCode = 500
    res.end('Sunucu hatası')
  }
}).listen(port, '127.0.0.1', () => console.log(`Hata Kütüphanesi demo: http://127.0.0.1:${port}`))
