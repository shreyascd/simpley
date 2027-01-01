import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import {
  mkdirSync,
  readFileSync,
  writeFileSync,
  renameSync,
  existsSync,
  readdirSync,
  rmSync,
} from 'node:fs'
import { randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { z } from 'zod'

process.chdir(fileURLToPath(new URL('.', import.meta.url)))
export const root = '.simpley'
mkdirSync(root, { recursive: true })
const run = promisify(execFile)
const id = z.uuid()
export const scene = z.object({
  source: id
    .nullable()
    .describe('Visual asset ID, or null for an illustrated background'),
  title: z.string().max(100),
  subtitle: z.string().max(100),
  seconds: z.number().min(1).max(30),
  trim: z.number().min(0).max(86400).default(0),
})
export const edit = z.object({
  name: z.string().trim().min(1).max(80),
  prompt: z.string().max(3000),
  style: z.enum(['Cinematic', 'Bold', 'Minimal']),
  ratio: z.enum(['16:9', '9:16', '1:1']),
  duration: z.number().int().min(3).max(60),
  scenes: z.array(scene).max(20),
})
export function dir(key) {
  return root + '/' + id.parse(key)
}
export function get(key) {
  return JSON.parse(readFileSync(dir(key) + '/project.json'))
}
export function list() {
  return readdirSync(root)
    .filter(
      (k) => id.safeParse(k).success && existsSync(dir(k) + '/project.json'),
    )
    .map((k) => {
      const { name, updated } = get(k)
      return { id: k, name, updated }
    })
    .sort((a, b) => b.updated - a.updated)
}
export function save(project) {
  const folder = dir(project.id)
  const clean = edit.parse(project)
  if (clean.scenes.reduce((n, s) => n + s.seconds, 0) > 120)
    throw Error('Keep the video under two minutes.')
  for (const s of clean.scenes) {
    if (!s.source) continue
    const a = project.assets.find(
      (a) => a.id === s.source && ['video', 'photo'].includes(a.kind),
    )
    if (!a || (a.kind === 'video' && s.trim >= a.duration))
      throw Error('Check the clip and its trim point.')
  }
  if (
    existsSync(folder + '/project.json') &&
    get(project.id).updated !== project.updated
  )
    throw Error('Project changed. Reload before editing.')
  const p = {
    ...project,
    ...clean,
    updated: Math.max(Date.now(), (project.updated || 0) + 1),
  }
  mkdirSync(folder, { recursive: true })
  writeFileSync(folder + '/next.json', JSON.stringify(p, null, 2))
  renameSync(folder + '/next.json', folder + '/project.json')
  return p
}
export function create(demo = false) {
  return save({
    id: randomUUID(),
    name: 'Untitled project',
    prompt: '',
    assets: [],
    style: 'Cinematic',
    ratio: '16:9',
    duration: 15,
    scenes: demo
      ? ['Beyond', 'Into dusk', 'Stillness'].map((title, i) => ({
          title,
          subtitle: ['A cinematic journey', 'Chapter two', 'The end'][i],
          seconds: 5,
          source: null,
          trim: 0,
        }))
      : [],
  })
}
export function plan(p) {
  const visuals = p.assets.filter((a) => ['video', 'photo'].includes(a.kind))
  const words = p.prompt
    .trim()
    .split(/[.!?\n]+/)
    .map((t) => t.trim())
    .filter(Boolean)
  const count = Math.min(p.duration, 20, visuals.length || words.length || 3)
  const scenes = Array.from({ length: count }, (_, i) => ({
    source: visuals[i]?.id ?? null,
    trim: 0,
    title: (
      words[i] ||
      (!i ? (p.name === 'Untitled project' ? 'Beyond' : p.name) : '')
    ).slice(0, 100),
    subtitle: '',
    seconds: Math.floor(p.duration / count) + (i < p.duration % count ? 1 : 0),
  }))
  return save({ ...p, scenes })
}
export async function ingest(p, file, kind) {
  const key = randomUUID(),
    path = dir(p.id) + '/' + key
  try {
    z.enum(['photo', 'reference', 'audio', 'video']).parse(kind)
    const { stdout } = await run('ffprobe', [
      '-v',
      'error',
      '-protocol_whitelist',
      'file',
      '-format_whitelist',
      'mov,matroska,webm,mp3,wav,ogg,flac,aac,image2,jpeg_pipe,png_pipe,webp_pipe',
      '-show_streams',
      '-show_format',
      '-of',
      'json',
      file.path,
    ])
    const { streams, format } = JSON.parse(stdout)
    const visual = streams.find(
      (s) => s.codec_type === 'video' && !s.disposition?.attached_pic,
    )
    const audio = streams.some((s) => s.codec_type === 'audio')
    const duration = Number(format.duration) || 0
    if (
      (kind === 'audio' ? !audio : !visual) ||
      (kind !== 'photo' && !duration) ||
      (kind === 'photo' &&
        !['png', 'mjpeg', 'webp'].includes(visual.codec_name))
    )
      throw Error('Unsupported media for this slot.')
    if (kind !== 'audio') await frame(file.path, 0, path + '.jpg')
    renameSync(file.path, path)
    return {
      id: key,
      name: file.originalname,
      kind,
      duration,
      audio,
      width: visual?.width,
      height: visual?.height,
    }
  } finally {
    rmSync(file.path, { force: true })
  }
}
const ff = (args) =>
  run(
    'ffmpeg',
    ['-v', 'error', '-nostdin', '-y', '-filter_complex_threads', '2', ...args],
    { timeout: 300000 },
  )
export function frame(input, time, out) {
  return ff([
    '-ss',
    String(time),
    '-protocol_whitelist',
    'file',
    '-i',
    input,
    '-vf',
    'scale=480:480:force_original_aspect_ratio=decrease',
    '-frames:v',
    '1',
    out,
  ])
}
export function output(p) {
  return dir(p.id) + '/' + p.updated + '.mp4'
}
const jobs = new Map()
export function render(p) {
  if (!p.scenes.length) throw Error('Create scenes first.')
  const dest = output(p)
  if (existsSync(dest)) return dest
  if (!jobs.has(dest))
    jobs.set(
      dest,
      encode(p, dest).finally(() => jobs.delete(dest)),
    )
  return jobs.get(dest)
}
async function encode(p, dest) {
  const { landscape, titles } = await import('./art.js')
  const [w, h] = {
    '16:9': [1280, 720],
    '9:16': [720, 1280],
    '1:1': [960, 960],
  }[p.ratio]
  const folder = dir(p.id),
    temp = folder + '/' + randomUUID()
  mkdirSync(temp)
  try {
    const tracks = []
    for (const [i, s] of p.scenes.entries()) {
      const a = p.assets.find((a) => a.id === s.source)
      const still = a?.kind !== 'video',
        path = temp + '/' + i
      const input = a ? folder + '/' + a.id : path + '.png'
      if (!a)
        writeFileSync(input, landscape(i, p.style, w, h).toBuffer('image/png'))
      writeFileSync(
        path + 't.png',
        titles(s, p.style, w, h).toBuffer('image/png'),
      )
      const frames = Math.round(s.seconds * 24),
        t = String(frames / 24)
      const size = still ? 2 : 1
      const cover =
        'scale=' +
        w * size +
        ':' +
        h * size +
        ':force_original_aspect_ratio=increase,crop=' +
        w * size +
        ':' +
        h * size +
        ',setsar=1'
      const move = still
        ? ",zoompan=z='1+0.08*on/" +
          frames +
          "':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=" +
          frames +
          ':s=' +
          w +
          'x' +
          h +
          ':fps=24'
        : ',fps=24,tpad=stop_mode=clone:stop_duration=' + t
      const sound = !still && a.audio
      const graph = [
        '[0:v]' + cover + move + '[base]',
        '[1:v]format=rgba,fade=in:d=0.4:alpha=1[title]',
        "[base][title]overlay=y='35*exp(-6*t)',fade=out:st=" +
          (Number(t) - 0.25) +
          ':d=0.25,format=yuv420p[v]',
        (sound ? '[0:a]apad' : 'anullsrc=r=48000:cl=stereo') +
          ',atrim=duration=' +
          t +
          ',afade=out:st=' +
          (Number(t) - 0.15) +
          ':d=0.15[a]',
      ].join(';')
      await ff([
        ...(still ? [] : ['-ss', String(s.trim)]),
        '-protocol_whitelist',
        'file',
        '-i',
        input,
        '-loop',
        '1',
        '-framerate',
        '24',
        '-i',
        path + 't.png',
        '-filter_complex',
        graph,
        '-map',
        '[v]',
        '-map',
        '[a]',
        '-t',
        t,
        '-c:v',
        'libx264',
        '-threads',
        '3',
        '-preset',
        'veryfast',
        '-crf',
        '19',
        '-ar',
        '48000',
        '-ac',
        '2',
        '-c:a',
        'aac',
        path + '.mp4',
      ])
      tracks.push("file '" + i + ".mp4'")
    }
    writeFileSync(temp + '/list.txt', tracks.join('\n'))
    const music = p.assets.find((a) => a.kind === 'audio')
    await ff([
      '-f',
      'concat',
      '-safe',
      '1',
      '-i',
      temp + '/list.txt',
      ...(music
        ? [
            '-protocol_whitelist',
            'file',
            '-i',
            folder + '/' + music.id,
            '-filter_complex',
            '[1:a]volume=0.45[bed];[0:a][bed]amix=inputs=2:duration=first:normalize=0[mix]',
            '-map',
            '0:v',
            '-map',
            '[mix]',
            '-c:a',
            'aac',
          ]
        : ['-c:a', 'copy']),
      '-c:v',
      'copy',
      '-movflags',
      '+faststart',
      temp + '/final.mp4',
    ])
    renameSync(temp + '/final.mp4', dest)
    return dest
  } finally {
    rmSync(temp, { recursive: true, force: true })
  }
}
