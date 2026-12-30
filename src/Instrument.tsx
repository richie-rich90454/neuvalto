import { createEffect, createSignal, onSettled, Show, For } from 'solid-js'
import type { JSX } from '@solidjs/web'
import { gsap } from 'gsap'
import { createNoise2D } from 'simplex-noise'
import { clamp, random, type World } from './geography'
import {
  settlements,
  terrain,
  overlay,
  layers,
  layerNames,
  type Layer,
  type TextureMap,
} from './maps'
import type { Snapshot } from './model'
import { fallback, hit, project, sphere, tau, type Engine } from './renderer'
import Surface from './surface.worker?worker'

const paths = {
  play: 'M7 4L20 12 7 20Z',
  pause: 'M8 5V19M16 5V19',
  plus: 'M5 12H19M12 5V19',
  minus: 'M5 12H19',
  reset: 'M4 10a8 8 0 1 1 2 8M4 4v6h6',
  close: 'M6 6L18 18M6 18L18 6',
  target:
    'M12 2v5m0 10v5M2 12h5m10 0h5M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0M13 12a1 1 0 1 1-2 0 1 1 0 0 1 2 0',
  book: 'M12 6Q8 3 2 5v14q5-2 10 1 5-3 10-1V5q-6-2-10 1v14',
  folder: 'M2 6a1 1 0 0 1 1-1h6l2 2h10a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1Z',
  expand: 'M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6',
  collapse: 'M10 4v6H4m16 0h-6V4M4 14h6v6m4 0v-6h6',
  rotate: 'M5 17C-4 11 9 5 18 9c6 3 3 8-6 8m3-3-3 3 3 3M12 3v9',
  mouse: 'M5.5 9a6.5 6.5 0 1 1 13 0v6a6.5 6.5 0 1 1-13 0ZM12 7v4',
  shuffle: 'M3 7h3c5 0 7 10 12 10h3m-3-3 3 3-3 3M3 17h3q2 0 4-3m4-4q2-3 4-3h3m-3-3 3 3-3 3',
  globe: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0 M2 12h20M12 2q-9 10 0 20 9-10 0-20',
  layers: 'M2 8l10-5 10 5-10 5zM2 12l10 5 10-5M2 16l10 5 10-5',
  menu: 'M3 6h18M3 12h18M3 18h18',
  copy: 'M9 9h11v12H9zM15 6V3H4v12h2',
  clock: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M12 6v6l4 2',
  split: 'M4 12h3c7 0 4-7 10-7h4M7 12c7 0 4 7 10 7h4M18 2l3 3-3 3m0 8 3 3-3 3',
}
export function Icon(p: { name: keyof typeof paths; size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={p.size ?? 19}
      height={p.size ?? 19}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.65"
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      <path d={paths[p.name]} />
    </svg>
  )
}
export function Tool(p: {
  name: keyof typeof paths
  label: string
  click: () => void
  disabled?: boolean
}) {
  return (
    <button
      class="tool"
      title={p.label}
      aria-label={p.label}
      disabled={p.disabled}
      onClick={() => p.click()}
    >
      <Icon name={p.name} />
    </button>
  )
}
export const reduced = matchMedia('(prefers-reduced-motion: reduce)')
export function Sky() {
  let el!: HTMLCanvasElement
  onSettled(() => {
    function fill() {
      const w = (el.width = el.clientWidth),
        h = (el.height = el.clientHeight),
        ctx = el.getContext('2d')!,
        rand = random(807),
        noise = createNoise2D(rand)
      if (!w || !h) return
      const fog = document.createElement('canvas')
      fog.width = Math.ceil(w / 3)
      fog.height = Math.ceil(h / 3)
      const g = fog.getContext('2d')!,
        im = g.createImageData(fog.width, fog.height)
      for (let y = 0, i = 0; y < fog.height; y++)
        for (let x = 0; x < fog.width; x++, i += 4) {
          const a = (x * 3) / w,
            b = (y * 3) / h,
            t = b + a * 0.8 - 1.01
          const r =
            Math.exp(-8 * t * t) *
            (0.13 + 0.87 * a) *
            clamp(
              0.46 +
                noise(4 * a, 4 * b) * 0.26 +
                noise(11 * a, 11 * b) * 0.19 +
                noise(26 * a, 26 * b) * 0.095 +
                rand() * 0.07,
            )
          im.data.set([5 + 13 * r, 8 + 23 * r, 14 + 37 * r, 255], i)
        }
      g.putImageData(im, 0, 0)
      ctx.drawImage(fog, 0, 0, w, h)
      for (let i = 0; i < (w * h) / 650; i++) {
        const x = w * rand(),
          y = h * rand(),
          l = rand() ** 5
        ctx.fillStyle = rand() < 0.14 ? '#ffdab4' : '#d8e8ff'
        ctx.globalAlpha = (0.15 + rand() * 0.7) * (0.7 + (x / w) * 0.32)
        ctx.beginPath()
        ctx.arc(x, y, 0.29 + 0.7 * l, 0, tau)
        ctx.fill()
        if (l > 0.964) {
          ctx.globalAlpha = 0.17
          ctx.fillRect(x - 3, y - 0.4, 6, 0.8)
          ctx.fillRect(x - 0.4, y - 3, 0.8, 6)
        }
      }
      ctx.globalAlpha = 1
    }
    const observer = new ResizeObserver(fill)
    observer.observe(el)
    return () => observer.disconnect()
  })
  return <canvas class="sky" ref={el} aria-hidden="true" />
}
export interface ViewControls {
  zoom: (factor: number) => void
  reset: () => void
}
interface PlanetProps {
  w: World
  s?: Snapshot
  home: boolean
  layer: Layer
  paused: boolean
  pause: () => void
  pick: (i: number) => void
  selected: number
  ready: (actions: ViewControls) => void
}
export function Planet(p: PlanetProps) {
  let host!: HTMLDivElement,
    disc!: HTMLDivElement,
    canvas!: HTMLCanvasElement,
    lights!: HTMLCanvasElement
  let previousRect: DOMRect | undefined,
    ctl: ViewControls,
    engine: Engine,
    worker: Worker | undefined,
    frame = 0,
    active = true,
    dirty = true,
    software = false,
    prev = 0,
    lastFrame = 0,
    ratio = 1,
    slow = 0
  let tex: TextureMap,
    view = { lon: 0, lat: 0.16 },
    cities: ReturnType<typeof settlements> = []
  const [zoom, setZoom] = createSignal(1),
    [pending, setPending] = createSignal(true)
  const [softwareMode, setSoftwareMode] = createSignal(false)
  function size() {
    if (!engine) return
    const s = disc.clientWidth
    engine.resize(Math.round(clamp(s * Math.min(devicePixelRatio, 1.75) * ratio, 260, 1640)))
    lights.width = lights.height = Math.min(1640, Math.round(s * 1.6))
    dirty = true
  }
  function reset() {
    setZoom(1)
    gsap.to(view, {
      lon: 0,
      lat: 0.16,
      duration: reduced.matches ? 0 : 0.55,
      ease: 'power2.out',
      overwrite: true,
      onUpdate: () => {
        dirty = true
      },
    })
  }
  function magnify(f: number) {
    setZoom((z) => clamp(z * f, 0.77, 2.85))
    dirty = true
  }
  function select(x: number, y: number) {
    const r = disc.getBoundingClientRect()
    const px = ((x - r.left) * 2) / r.width - 1,
      py = 1 - ((y - r.top) * 2) / r.height
    let i = hit(px, py, view),
      radius = 18 / r.width
    for (const city of cities) {
      const q = project(city.i, view)
      const distance = Math.hypot(q.x - px, q.y - py)
      if (q.z > 0 && distance < radius) {
        i = city.i
        radius = distance
      }
    }
    if (i >= 0) {
      p.pause()
      p.pick(i)
    }
  }
  function marks() {
    const ctx = lights.getContext('2d')!,
      r = lights.width / 2
    ctx.clearRect(0, 0, r * 2, r * 2)
    for (const { i, pop, activity } of cities) {
      const pt = project(i, view)
      if (pt.z < 0.05) continue
      const x = (1 + pt.x) * r,
        y = (1 - pt.y) * r,
        k = clamp(r / 460, 0.7, 2)
      const radius = k * (1.7 + Math.sqrt(pop) * 0.85)
      const night = -0.85 * pt.x + 0.67 * pt.y + 0.34 * pt.z < 0.05
      ctx.beginPath()
      ctx.arc(x, y, radius, 0, tau)
      ctx.shadowColor = '#ff9a35'
      ctx.shadowBlur = k * (night ? 14 : 6)
      ctx.fillStyle = night ? '#ffe3a0' : '#ffb456'
      ctx.strokeStyle = '#48220d'
      ctx.lineWidth = k * 1.2
      ctx.stroke()
      ctx.fill()
      ctx.shadowBlur = 0
      ctx.beginPath()
      ctx.arc(x, y, radius + k * Math.sqrt(activity) * 2, 0, tau)
      ctx.strokeStyle = night ? '#ffc25a80' : '#fff1bb90'
      ctx.stroke()
    }
    if (p.selected >= 0) {
      const { x, y, z } = project(p.selected, view)
      if (z > 0) {
        ctx.beginPath()
        ctx.arc((1 + x) * r, (1 - y) * r, 14, 0, tau)
        ctx.strokeStyle = '#fff'
        ctx.lineWidth = 3
        ctx.shadowColor = 'black'
        ctx.shadowBlur = 5
        ctx.stroke()
        ctx.shadowBlur = 0
      }
    }
  }
  function tick(now: number) {
    if (!active) return
    frame = requestAnimationFrame(tick)
    const delta = now - prev
    prev = now
    if (document.hidden || !tex) return
    if (!p.paused && now - lastFrame >= (software ? 45 : innerWidth < 700 ? 30 : 14)) {
      view.lon += Math.min(80, now - lastFrame) * 0.000043
      dirty = true
      if (delta > 32 && !software && ++slow > 20 && ratio > 0.62) {
        ratio *= 0.8
        size()
        slow = 0
      }
    }
    if (dirty) {
      engine.paint(view)
      marks()
      lastFrame = now
      dirty = false
    }
  }
  function apply(w: World, s: Snapshot | undefined, l: Layer) {
    if (!tex || !engine) return
    if (l === 'terrain') engine.setMap(tex, true)
    else if (l === 'environment' || l === 'population') {
      if (!s) return
      engine.setMap(overlay(w, l, s), false)
    } else engine.setMap(overlay(w, l, l === 'resources' ? s : undefined), false)
    dirty = true
  }
  const points = new Map<number, [number, number]>()
  let distance = 0,
    moved = 0
  const spacing = () => {
    const [a, b] = Array.from(points.values())
    return Math.hypot(a[0] - b[0], a[1] - b[1])
  }
  const down: JSX.EventHandler<HTMLDivElement, PointerEvent> = (e) => {
    if (e.button !== 0) return
    disc.setPointerCapture(e.pointerId)
    points.set(e.pointerId, [e.clientX, e.clientY])
    moved = 0
    if (points.size === 2) {
      distance = spacing()
      moved = 8
    }
  }
  const move: JSX.EventHandler<HTMLDivElement, PointerEvent> = (e) => {
    const pt = points.get(e.pointerId)
    if (!pt) return
    const dx = e.clientX - pt[0],
      dy = e.clientY - pt[1]
    points.set(e.pointerId, [e.clientX, e.clientY])
    moved += Math.abs(dx) + Math.abs(dy)
    if (points.size === 2) {
      const d = spacing()
      if (distance > 0) magnify(d / distance)
      distance = d
    } else if (moved > 3) {
      p.pause()
      gsap.killTweensOf(view)
      view.lon -= (dx * 3) / disc.clientWidth
      view.lat = clamp(view.lat + (dy * 3) / disc.clientWidth, -1.56, 1.56)
      dirty = true
    }
  }
  function keyboard(e: KeyboardEvent) {
    if (
      !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', '+', '=', '-', 'Home', 'Enter'].includes(
        e.key,
      )
    )
      return
    e.preventDefault()
    p.pause()
    if (e.key === 'Home') reset()
    else if (e.key === 'Enter') p.pick(hit(0, 0, view))
    else if (e.key.length === 1) magnify(e.key === '-' ? 0.83 : 1.2)
    else {
      view.lon += e.key === 'ArrowLeft' ? -0.17 : e.key === 'ArrowRight' ? 0.17 : 0
      view.lat = clamp(
        view.lat + (e.key === 'ArrowUp' ? 0.16 : e.key === 'ArrowDown' ? -0.16 : 0),
        -1.56,
        1.56,
      )
    }
    dirty = true
  }
  onSettled(() => {
    ctl = { zoom: magnify, reset }
    p.ready(ctl)
    function useCanvas() {
      software = true
      setSoftwareMode(true)
      engine = fallback(canvas)
    }
    try {
      const gl = canvas.getContext('webgl2', { alpha: true, antialias: true })
      if (gl) engine = sphere(canvas, gl)
      else useCanvas()
    } catch {
      canvas.replaceWith(
        (canvas = Object.assign(document.createElement('canvas'), { className: 'surface' })),
      )
      useCanvas()
    }
    canvas.addEventListener(
      'webglcontextlost',
      (e) => {
        e.preventDefault()
        engine.dispose()
        const next = document.createElement('canvas')
        next.className = 'surface'
        canvas.replaceWith(next)
        canvas = next
        useCanvas()
        size()
        apply(p.w, p.s, p.layer)
      },
      { once: true },
    )
    const ro = new ResizeObserver(size)
    ro.observe(disc)
    disc.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault()
        magnify(Math.exp(-e.deltaY * 0.0012))
      },
      { passive: false },
    )
    size()
    frame = requestAnimationFrame(tick)
    return () => {
      ro.disconnect()
      worker?.terminate()
      active = false
      cancelAnimationFrame(frame)
      engine.dispose()
      gsap.killTweensOf([view, host])
    }
  })
  createEffect(
    () => p.w,
    (w) => {
      worker?.terminate()
      setPending(true)
      tex = terrain(w, 1)
      worker = new Surface()
      worker.onmessage = ({ data }) => {
        tex = data
        apply(p.w, p.s, p.layer)
        setPending(false)
        worker?.terminate()
      }
      worker.onerror = () => setPending(false)
      worker.postMessage(w)
      return () => worker?.terminate()
    },
  )
  createEffect(
    () => [p.w, p.layer, p.s] as const,
    ([w, l, s]) => apply(w, s, l),
  )
  createEffect(
    () => [p.w, p.s, p.selected] as const,
    ([w, s]) => {
      cities = s ? settlements(w, s) : []
      dirty = true
    },
  )
  createEffect(
    () => p.home,
    (home) => {
      if (!reduced.matches) {
        const start = previousRect ?? host.getBoundingClientRect()
        requestAnimationFrame(() => {
          const end = host.getBoundingClientRect()
          previousRect = end
          if (end.width && Math.abs(end.x - start.x) > 5 && innerWidth > 800)
            gsap.fromTo(
              host,
              {
                x: start.x - end.x + (start.width - end.width) / 2,
                y: start.y - end.y + (start.height - end.height) / 2,
                scale: start.width / end.width,
              },
              { x: 0, y: 0, scale: 1, duration: 0.58, ease: 'power3.inOut', overwrite: true },
            )
        })
      }
      if (home) setZoom(1)
    },
  )
  return (
    <div class="orb" ref={host}>
      <Show when={p.home && zoom() <= 1.06}>
        <svg class="orbit" viewBox="0 0 1000 1000" aria-hidden="true">
          <g transform="rotate(-26 500 500)" fill="none" stroke-width=".85">
            <ellipse cx="500" cy="500" rx="672" ry="206" stroke="#b4cce166" />
            <path d="M-174 500h22M1152 500h22" stroke="#efd9bc" />
            <circle cx="1172" cy="500" r="4" fill="#edd1a9" />
          </g>
        </svg>
      </Show>
      <div
        ref={disc}
        class="disc"
        style={{ width: zoom() * 100 + '%' }}
        aria-label="Interactive planet. Use arrow keys to rotate, plus and minus to zoom, Enter to inspect, Home to reset."
        tabindex={0}
        role="application"
        onKeyDown={keyboard}
        onPointerDown={down}
        onPointerMove={move}
        onPointerCancel={(e) => points.delete(e.pointerId)}
        onPointerUp={(e) => {
          points.delete(e.pointerId)
          if (moved < 5 && points.size === 0) select(e.clientX, e.clientY)
        }}
      >
        <canvas class="surface" ref={canvas} />
        <canvas ref={lights} />
      </div>
      <Show when={p.home && zoom() <= 1.06}>
        <svg class="orbit front" viewBox="0 0 1000 1000" aria-hidden="true">
          <g transform="rotate(-26 500 500)" fill="none">
            <path d="M-172 500A672 206 0 0 0 1172 500" stroke="url(#arc)" stroke-width="1.15" />
            <circle cx="2" cy="638.3" r="13" stroke="#efd0a375" stroke-width="1.5" />
            <circle cx="2" cy="638.3" r="5.5" fill="#f4cb95" />
          </g>
          <defs>
            <linearGradient id="arc">
              <stop stop-color="#d8e8ff44" />
              <stop offset=".24" stop-color="#ffffffaa" />
              <stop offset="1" stop-color="#d8e8ff55" />
            </linearGradient>
          </defs>
        </svg>
      </Show>
      <Show when={!p.home && (pending() || softwareMode())}>
        <span class="render-note">{pending() ? 'Refining surface…' : 'Canvas view'}</span>
      </Show>
    </div>
  )
}
export function LayerMenu(p: { layer: Layer; set: (v: Layer) => void; hasCities: boolean }) {
  return (
    <div class="layer">
      <label>
        <Icon name="layers" />
        <select
          aria-label="Map layer"
          value={p.layer}
          onChange={(e) => p.set(e.currentTarget.value as Layer)}
        >
          <For
            each={layerNames.filter(
              (k) => p.hasCities || !['population', 'environment'].includes(k),
            )}
          >
            {(k) => <option value={k}>{layers[k][0]}</option>}
          </For>
        </select>
      </label>
      <Show when={p.layer !== 'terrain'}>
        <div class="legend">
          <span
            style={{ background: 'linear-gradient(to right,' + layers[p.layer][2].join(',') + ')' }}
          />
          {layers[p.layer][1]}
        </div>
      </Show>
    </div>
  )
}
