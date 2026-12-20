import { W, H, N, clamp, random, type World } from './geography'
import type { Snapshot } from './model'
import { createNoise2D } from 'simplex-noise'
export const layers = {
  terrain: ['Natural terrain', '', []],
  height: [
    'Elevation',
    '−6,000 to 6,000 m',
    ['#091636', '#2455a7', '#63cada', '#437956', '#daa25c', '#fff9e9'],
  ],
  temperature: [
    'Temperature',
    '−30 to 45 °C',
    ['#ddeaff', '#497ade', '#14acbd', '#f4c86b', '#d54b24'],
  ],
  food: [
    'Agriculture',
    '0 to 100% suitability',
    ['#904b26', '#eabd68', '#c6e685', '#319469', '#025d3c'],
  ],
  resources: [
    'Natural resources',
    '0 to 100% abundance',
    ['#312860', '#596adb', '#49b7c5', '#f8e294', '#ee863c'],
  ],
  population: [
    'Population',
    '0 to peak density',
    ['#14294b', '#1767a0', '#19c4be', '#ffc653', '#fff3de'],
  ],
  environment: [
    'Environment',
    '0 to 100% quality',
    ['#bd481e', '#e9ac4c', '#c1dc8e', '#22976e', '#1b696d'],
  ],
} as const
export type Layer = keyof typeof layers
export const layerNames = Object.keys(layers) as Layer[]
export interface TextureMap {
  data: Uint8Array
  width: number
}
export function settlements(w: World, s: Snapshot) {
  const count = Math.min(w.sites.length, Math.max(1, Math.floor(3 * Math.sqrt(s.population))))
  const active = w.sites.slice(0, count)
  const shares = active.map(
    ({ i, score }, j) =>
      (score ** 2 * (0.35 + w.food[i] * (1 - s.tech) + w.resources[i] * s.tech)) / (j + 1) ** 0.54,
  )
  const sum = shares.reduce((a, b) => a + b, 0) || 1
  return active.map(({ i }, j) => ({
    i,
    pop: (s.population * shares[j]) / sum,
    activity: (s.output * shares[j]) / sum,
  }))
}
export function density(w: World, s: Snapshot) {
  const d = new Float32Array(N)
  for (const { i, pop } of settlements(w, s)) {
    const x = i % W,
      y = Math.floor(i / W)
    for (let j = -17; j <= 17; j++)
      for (let k = -17; k <= 17; k++) {
        const r = (y + j) * W + ((x + k + W) % W)
        if (w.height[r] > 0) d[r] += pop * Math.exp(-(j * j + k * k) / 41)
      }
  }
  let max = 0.00001
  for (const v of d) max = Math.max(v, max)
  return d.map((v) => Math.sqrt(v / max))
}
export function quality(w: World, s: Snapshot, i: number, d: number) {
  return clamp(s.environment + 0.14 * (w.plants[i] - w.fertility) - 0.24 * d * (1 - s.tech))
}
export function overlay(w: World, layer: Exclude<Layer, 'terrain'>, s?: Snapshot): TextureMap {
  const data = new Uint8Array(N * 4)
  const colors = layers[layer][2].map((c) => [1, 3, 5].map((n) => parseInt(c.slice(n, n + 2), 16)))
  const d = (layer === 'population' || layer === 'environment') && s ? density(w, s) : null
  for (let i = 0; i < N; i++) {
    const h = w.height[i]
    if (h <= 0 && layer !== 'height' && layer !== 'temperature') {
      data.set([12, 30, 53, 0], i * 4)
      continue
    }
    const v =
      layer === 'height'
        ? 0.5 + h / 12000
        : layer === 'temperature'
          ? (w.temperature[i] + 30) / 75
          : layer === 'population'
            ? d![i]
            : layer === 'environment'
              ? quality(w, s!, i, d![i])
              : layer === 'resources'
                ? w.resources[i] * (s?.resources ?? 1)
                : w.food[i]
    const n = clamp(v, 0, 0.999999) * (colors.length - 1),
      k = Math.floor(n)
    for (let c = 0; c < 3; c++)
      data[4 * i + c] = colors[k][c] + (colors[k + 1][c] - colors[k][c]) * (n - k)
    data[4 * i + 3] = 0
  }
  return { data, width: W }
}
// Higher-frequency relief and wind-sheared cloud banks refine the display only.
export function terrain(w: World, scale: number): TextureMap {
  const width = W * scale,
    height = H * scale,
    data = new Uint8Array(width * height * 4)
  const noise = createNoise2D(random(w.c.seed + 137))
  const offsets = new Float32Array(width * height)
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t
  const curve = (a: number, b: number, t: number) => {
    const r = clamp((t - a) / (b - a))
    return r * r * (3 - 2 * r)
  }
  const detail = scale > 1
  for (let y = 0, i = 0; y < height; y++) {
    const sy = clamp((y + 0.5) / scale - 0.5, 0, H - 1.001),
      iy = Math.floor(sy),
      dy = sy - iy
    for (let x = 0; x < width; x++, i++) {
      const sx = (x + 0.5) / scale - 0.5,
        ix = Math.floor(sx),
        dx = sx - ix
      const a = iy * W + ((ix + W) % W),
        b = iy * W + ((ix + 1) % W)
      const read = (f: Float32Array) => lerp(lerp(f[a], f[b], dx), lerp(f[a + W], f[b + W], dx), dy)
      const u = (x / width) * 16,
        v = (y / height) * 8
      const fade = curve(0, 0.24, u) * curve(16, 15.76, u)
      const fine = detail
        ? (noise(u * 32, v * 32) * 0.56 +
            noise(u * 71, v * 71) * 0.31 +
            noise(u * 139, v * 139) * 0.24) *
          fade
        : 0
      const rough = (noise(u * 11, v * 11) * 0.56 + fine) * fade
      const h = read(w.height) + rough * (60 + Math.max(0, read(w.height)) * 0.15),
        t = read(w.temperature) - fine * 2
      offsets[i] = h
      const slope = x && y ? (offsets[i - 1] - h) * 0.42 + (offsets[i - width] - h) * 0.58 : 0
      let r, g, bl
      if (h <= 0) {
        const shelf = Math.exp(h / 290),
          deep = clamp(-h / 6500)
        r = lerp(12, 5, deep) + 4 * shelf
        g = lerp(61, 25, deep) + 95 * shelf
        bl = lerp(109, 61, deep) + 63 * shelf
      } else {
        const green = clamp(read(w.plants) + rough * 0.16 + 0.13 * noise(u * 5, v * 5))
        const arid = clamp(1.2 - read(w.water) * 1.45 + rough * 0.22)
        const rock = curve(1000, 4600, h + rough * 900)
        const shade = clamp(1 + slope * 0.0015 + rough * 0.16 + fine * 0.17, 0.49, 1.57)
        r = lerp(lerp(146 + 62 * arid, 48, green), 144, rock) * shade
        g = lerp(lerp(131 + 38 * arid, 83, green), 126, rock) * shade
        bl = lerp(lerp(85 + 30 * arid, 55, green), 108, rock) * shade
      }
      const ice = curve(h < 0 ? -13 : 1, h < 0 ? -17 : -7, t + rough * 4)
      const snow = clamp(219 + fine * 35 + slope * 0.089, 151, 248)
      r = lerp(r, snow, ice)
      g = lerp(g, snow + 10, ice)
      bl = lerp(bl, snow + 15, ice)
      let p = u + 0.32 * noise(u * 0.9, v * 1.25) + 0.115 * noise(u * 2, v * 2) + 0.032 * rough
      let q =
        v + 0.22 * noise(u * 0.75 + 8, v * 1.1) + 0.095 * noise(u * 2.25, v * 2.25) + 0.027 * rough
      const cx = Math.floor(u / 2) * 2 + 1,
        cy = Math.floor(v / 2) * 2 + 1
      const dist = (u - cx) ** 2 + (v - cy) ** 2
      const spin = 3.6 * Math.exp(-dist * 5) * Math.cos(cy * 4 + cx)
      const cos = Math.cos(spin),
        sin = Math.sin(spin)
      const rx = (p - cx) * cos - (q - cy) * sin + cx,
        ry = (p - cx) * sin + (q - cy) * cos + cy
      let cloud =
        0.5 * noise(rx * 1.3, ry * 2.8) +
        0.28 * noise(rx * 3.8, ry * 6.4) +
        0.16 * noise(rx * 8, ry * 16)
      if (detail)
        cloud += 0.12 * noise(rx * 17, ry * 31) + 0.095 * noise(rx * 42, ry * 61) + 0.08 * fine
      const opacity =
        curve(0.085, 0.73, cloud + (w.c.rain - 58) * 0.0017) * (0.91 + 0.09 * fine) * fade
      const shadow = 1 - 0.18 * curve(0, 0.37, cloud)
      const white = 234 + fine * 21 + rough * 13
      data[4 * i] = clamp(lerp(r * shadow, white, opacity), 0, 255)
      data[4 * i + 1] = clamp(lerp(g * shadow, white + 6, opacity), 0, 255)
      data[4 * i + 2] = clamp(lerp(bl * shadow, white + 11, opacity), 0, 255)
      data[4 * i + 3] = h <= 0 ? 255 * (1 - opacity) * (1 - ice) : 0
    }
  }
  return { data, width }
}
