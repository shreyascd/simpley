import { createCanvas, GlobalFonts } from '@napi-rs/canvas'
import { readFileSync } from 'node:fs'
import woff from 'wawoff2'
for (const [name, path] of Object.entries({
  Display:
    '@fontsource/instrument-serif/files/instrument-serif-latin-400-italic',
  Sans: '@fontsource-variable/inter/files/inter-latin-wght-normal',
}))
  GlobalFonts.register(
    Buffer.from(
      await woff.decompress(readFileSync('node_modules/' + path + '.woff2')),
    ),
    name,
  )

export function landscape(index, style, w, h) {
  const canvas = createCanvas(w, h),
    c = canvas.getContext('2d')
  let seed = 275 + index
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const palette = style === 'Bold' ? 1 : style === 'Minimal' ? 2 : index % 3
  const [top, light, ...ridges] = [
    [
      '#c1502f',
      '#ffcd80',
      '#ee9555',
      '#db6941',
      '#ad4430',
      '#762f29',
      '#411f21',
      '#21161c',
      '#100f13',
    ],
    [
      '#241957',
      '#ff9ed4',
      '#c477da',
      '#9152d4',
      '#6535ac',
      '#452281',
      '#2a1851',
      '#1b1133',
      '#0e0c21',
    ],
    [
      '#48828c',
      '#ffe3b9',
      '#b7c6b9',
      '#759e9e',
      '#487883',
      '#26545f',
      '#173943',
      '#122831',
      '#071820',
    ],
  ][palette]
  let g = c.createLinearGradient(0, 0, 0, h * 0.57)
  g.addColorStop(0, top)
  g.addColorStop(1, light)
  c.fillStyle = g
  c.fillRect(0, 0, w, h)
  const sx = w * [0.71, 0.29, 0.56][index % 3],
    sy = h * 0.29
  c.fillStyle = '#fff3bc'
  c.shadowColor = '#ffdc8a'
  c.shadowBlur = h * 0.14
  c.beginPath()
  c.arc(sx, sy, h * 0.117, 0, Math.PI * 2)
  c.fill()
  c.shadowBlur = 0
  for (let i = 0; i < 60; i++) {
    c.fillStyle = '#ffedba15'
    c.beginPath()
    c.ellipse(
      rand() * w,
      rand() * h * 0.46,
      rand() * 0.2 * w,
      rand() * h * 0.005,
      0,
      0,
      7,
    )
    c.fill()
  }
  ridges.forEach((color, j) => {
    const phase = rand() * 10
    let noise = 0
    c.fillStyle = color
    for (let x = 0; x < w; x++) {
      const u = x / w
      noise = noise * 0.95 + (rand() - 0.5) * 0.009
      const y =
        h *
        (0.44 +
          j * 0.092 -
          Math.abs(u - 0.51) * (0.32 + j * 0.042) +
          0.067 * Math.sin(u * 10 + phase) +
          0.025 * Math.sin(u * 25 + phase) +
          0.013 * Math.sin(u * 51) +
          noise)
      c.fillRect(x, y, 1.1, h)
      if (j < 4 || rand() > 0.24) continue
      const size =
        h *
        (0.01 + rand() ** 3 * (0.025 + (j - 4) * 0.05)) *
        (0.25 + Math.abs(u - 0.5) * 2)
      for (let k = 0; k < 12; k++) {
        const width = size * (0.015 + 0.009 * k) * rand()
        const base = y - size + (size * (k + 1)) / 11
        c.beginPath()
        c.moveTo(x, base - size * 0.24)
        c.lineTo(x - width, base)
        c.lineTo(x + width, base)
        c.fill()
      }
    }
  })
  c.strokeStyle = '#341e25'
  c.lineWidth = w * 0.0017
  for (let i = 0; i < 8; i++) {
    const x = w * (0.14 + rand() * 0.24),
      y = h * (0.15 + rand() * 0.16),
      s = w * (0.004 + rand() * 0.009)
    c.beginPath()
    c.moveTo(x - s, y - s * 0.4)
    c.quadraticCurveTo(x, y, x, y + s * 0.35)
    c.quadraticCurveTo(x + s * 0.45, y - s * 0.55, x + s, y - s * 0.5)
    c.stroke()
  }
  const pixels = c.getImageData(0, 0, w, h)
  for (let i = 0; i < pixels.data.length; i += 4) {
    const d = (rand() - 0.5) * 17
    for (let k = 0; k < 3; k++) pixels.data[i + k] += d
  }
  c.putImageData(pixels, 0, 0)
  return canvas
}

export function titles({ title, subtitle }, style, w, h) {
  const canvas = createCanvas(w, h),
    c = canvas.getContext('2d')
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillStyle = '#fffaf0'
  c.shadowColor = '#29101b66'
  c.shadowBlur = 12
  c.shadowOffsetY = 3
  let size = Math.min(w * 0.18, h * 0.265)
  const font = () =>
    style === 'Cinematic'
      ? size + 'px Display'
      : (style === 'Bold' ? '900 ' : '400 ') + size + 'px Sans'
  const label = style === 'Bold' ? title.toUpperCase() : title
  c.font = font()
  while (c.measureText(label).width > w * 0.87 && size > 10) {
    size *= 0.94
    c.font = font()
  }
  c.fillText(label, w / 2, h * 0.5)
  c.font = Math.min(w * 0.026, h * 0.023) + 'px Sans'
  c.letterSpacing = Math.min(w, h) * 0.009 + 'px'
  c.fillText(subtitle.toUpperCase(), w / 2, h * 0.535 + size * 0.55, w * 0.85)
  return canvas
}
