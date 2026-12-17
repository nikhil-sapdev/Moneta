// Draws the PWA icons with plain Node, so the project needs no image tools.
import { deflateSync } from 'node:zlib'
import { mkdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const outDir = fileURLToPath(new URL('../public/', import.meta.url))
mkdirSync(outDir, { recursive: true })

const BG_TOP = [16, 131, 90]
const BG_BOTTOM = [9, 88, 60]

function segDistance(px, py, ax, ay, bx, by) {
  const dx = bx - ax
  const dy = by - ay
  const len = dx * dx + dy * dy
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len))
  const cx = ax + t * dx
  const cy = ay + t * dy
  return Math.hypot(px - cx, py - cy)
}

function inRoundRect(x, y, left, top, w, h, r) {
  const right = left + w
  const bottom = top + h
  if (x < left || x > right || y < top || y > bottom) return false
  const cx = Math.min(Math.max(x, left + r), right - r)
  const cy = Math.min(Math.max(y, top + r), bottom - r)
  return Math.hypot(x - cx, y - cy) <= r
}

/** A coin with an M inside, in 512-unit space. */
function inGlyph(x, y) {
  const ring = Math.hypot(x - 256, y - 258)
  if (ring >= 128 && ring <= 150) return true
  const m = [
    [200, 321],
    [200, 195],
    [256, 270],
    [312, 195],
    [312, 321],
  ]
  for (let i = 0; i < m.length - 1; i++) {
    if (segDistance(x, y, m[i][0], m[i][1], m[i + 1][0], m[i + 1][1]) <= 11) {
      return true
    }
  }
  return false
}

function render(size, maskable) {
  const SS = 4
  const S = size * SS
  const unit = S / 512
  const out = new Uint8Array(size * size * 4)
  const src = new Float32Array(S * S * 4)
  const glyphScale = maskable ? 0.8 : 1
  const cx = 256
  const cy = 258

  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const t = y / (S - 1)
      const bg = [
        BG_TOP[0] + (BG_BOTTOM[0] - BG_TOP[0]) * t,
        BG_TOP[1] + (BG_BOTTOM[1] - BG_TOP[1]) * t,
        BG_TOP[2] + (BG_BOTTOM[2] - BG_TOP[2]) * t,
      ]
      const ux = x / unit
      const uy = y / unit

      const inBg = maskable ? true : inRoundRect(ux, uy, 0, 0, 512, 512, 112)
      let color = inBg ? bg : [0, 0, 0]
      let alpha = inBg ? 255 : 0

      if (inBg) {
        const gx = (ux - cx) / glyphScale + cx
        const gy = (uy - cy) / glyphScale + cy
        if (inGlyph(gx, gy)) {
          color = [255, 255, 255]
          alpha = 255
        }
      }

      const i = (y * S + x) * 4
      src[i] = color[0]
      src[i + 1] = color[1]
      src[i + 2] = color[2]
      src[i + 3] = alpha
    }
  }

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let r = 0
      let g = 0
      let b = 0
      let a = 0
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const i = ((y * SS + sy) * S + (x * SS + sx)) * 4
          const alpha = src[i + 3] / 255
          r += src[i] * alpha
          g += src[i + 1] * alpha
          b += src[i + 2] * alpha
          a += alpha
        }
      }
      const n = SS * SS
      const o = (y * size + x) * 4
      if (a > 0) {
        out[o] = Math.round(r / a)
        out[o + 1] = Math.round(g / a)
        out[o + 2] = Math.round(b / a)
        out[o + 3] = Math.round((a / n) * 255)
      }
    }
  }
  return out
}

const table = (() => {
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c >>> 0
  }
  return t
})()

function crc32(buf) {
  let c = 0xffffffff
  for (const byte of buf) c = table[(c ^ byte) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function chunk(type, data) {
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length)
  const name = Buffer.from(type, 'ascii')
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(Buffer.concat([name, data])))
  return Buffer.concat([length, name, data, crc])
}

function toPng(pixels, size) {
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8
  ihdr[9] = 6
  const raw = Buffer.alloc((size * 4 + 1) * size)
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0
    Buffer.from(pixels.buffer, y * size * 4, size * 4).copy(
      raw,
      y * (size * 4 + 1) + 1,
    )
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

for (const size of [192, 512]) {
  writeFileSync(`${outDir}/icon-${size}.png`, toPng(render(size, false), size))
}
writeFileSync(`${outDir}/icon-maskable-512.png`, toPng(render(512, true), 512))
console.log('icons written')
