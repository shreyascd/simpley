import express from 'express'
import multer from 'multer'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import {
  root,
  dir,
  list,
  get,
  create,
  save,
  edit,
  ingest,
  plan,
  render,
  output,
} from './studio.js'
import { landscape, titles } from './art.js'
const app = express()
const port = Number(process.env.PORT || 5173)
const previewHost = process.env.CODEX_PREVIEW_HOST
const previewOrigin = previewHost ? 'https://' + previewHost : null
const upload = multer({ dest: root, limits: { fileSize: 1024 ** 3 } })
if (!list().length) create(true)
app.use((req, res, next) => {
  const local = ['localhost', '127.0.0.1'].includes(req.hostname)
  const preview = previewHost && req.hostname === previewHost
  const origin = req.headers.origin
  const allowedOrigin =
    (local && origin === 'http://' + req.headers.host) ||
    (preview && origin === previewOrigin)
  if ((!local && !preview) || (origin && !allowedOrigin))
    return res.sendStatus(403)
  res.set('X-Content-Type-Options', 'nosniff')
  next()
})
app.use(express.json(), express.static('public'))
app.get('/icons.js', (req, res) =>
  res.sendFile(resolve('node_modules/lucide/dist/umd/lucide.min.js')),
)
app.get('/inter.woff2', (req, res) =>
  res.sendFile(
    resolve(
      'node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2',
    ),
  ),
)
app.get('/projects', (req, res) => res.json(list()))
app.post('/projects', (req, res) => res.json(create()))
app.get('/setup', (req, res) =>
  res.json({ file: resolve('mcp.js'), node: process.execPath }),
)
app.use('/p/:key', (req, res, next) => {
  req.p = get(req.params.key)
  next()
})
app.get('/p/:key', (req, res) =>
  res.json({ ...req.p, ready: existsSync(output(req.p)) }),
)
app.post('/p/:key/save', (req, res) => {
  if (req.body.updated !== req.p.updated)
    throw Error('Project changed. Reload to see the latest edit.')
  const p = { ...req.p, ...edit.parse(req.body) }
  res.json(req.query.plan ? plan(p) : save(p))
})
app.post('/p/:key/upload/:kind', upload.single('file'), async (req, res) => {
  const a = await ingest(req.p, req.file, req.params.kind)
  req.p.assets = req.p.assets.filter(
    (x) => !['reference', 'audio'].includes(a.kind) || x.kind !== a.kind,
  )
  req.p.assets.push(a)
  res.json(save(req.p))
})
app.delete('/p/:key/asset/:id', (req, res) => {
  const p = req.p
  p.assets = p.assets.filter((a) => a.id !== req.params.id)
  p.scenes.forEach((s) => {
    if (s.source === req.params.id) s.source = null
  })
  res.json(save(p))
})
app.get('/p/:key/thumb/:id', (req, res) => {
  const a = req.p.assets.find(
    (a) => a.id === req.params.id && a.kind !== 'audio',
  )
  if (!a) return res.sendStatus(404)
  res.sendFile(resolve(dir(req.p.id), a.id + '.jpg'), { dotfiles: 'allow' })
})
app.get('/art/:style/:i', (req, res) => {
  const index = Number(req.params.i) % 20 || 0
  const image = landscape(index, req.params.style, 960, 540)
  if (req.query.demo)
    image
      .getContext('2d')
      .drawImage(
        titles(
          { title: 'Beyond', subtitle: 'A cinematic journey' },
          'Cinematic',
          960,
          540,
        ),
        0,
        0,
      )
  res
    .set('Cache-Control', 'public,max-age=86400')
    .type('jpg')
    .send(image.toBuffer('image/jpeg', 95))
})
app.post('/p/:key/render', async (req, res) => {
  await render(req.p)
  res.json({ updated: req.p.updated })
})
app.get('/p/:key/movie/:version', (req, res) => {
  if (String(req.p.updated) !== req.params.version) return res.sendStatus(404)
  res.sendFile(resolve(output(req.p)), { dotfiles: 'allow' })
})
app.use((err, req, res, next) => {
  console.error(err.message)
  res
    .status(400)
    .json({
      error: err.cmd
        ? 'Media processing failed. Check the file format and FFmpeg installation.'
        : err.message,
    })
})
app.listen(port, previewHost ? '0.0.0.0' : '127.0.0.1', () =>
  console.log('Simpley running at ' + (previewOrigin || 'http://127.0.0.1:' + port)),
)
