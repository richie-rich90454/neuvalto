import * as THREE from 'three'
import { W, H, clamp } from './geography'
import type { TextureMap } from './maps'
export type View = { lon: number; lat: number }
export const tau = 2 * Math.PI
export function hit(x: number, y: number, view: View) {
  if (x * x + y * y > 1) return -1
  const z = Math.sqrt(1 - x * x - y * y),
    c = Math.cos(view.lat),
    s = Math.sin(view.lat)
  const u = (1.5 + (Math.atan2(x, z * c - y * s) + view.lon) / tau) % 1
  return (
    clamp(Math.floor((0.5 - Math.asin(clamp(y * c + z * s, -1, 1)) / Math.PI) * H), 0, H - 1) * W +
    Math.floor(u * W)
  )
}
export function project(i: number, v: View) {
  const lat = (0.5 - (Math.floor(i / W) + 0.5) / H) * Math.PI,
    lon = (((i % W) + 0.5) / W - 0.5) * tau - v.lon
  const z = Math.cos(lon) * Math.cos(lat),
    y = Math.sin(lat)
  return {
    x: Math.sin(lon) * Math.cos(lat),
    y: y * Math.cos(v.lat) - z * Math.sin(v.lat),
    z: z * Math.cos(v.lat) + y * Math.sin(v.lat),
  }
}
export interface Engine {
  paint: (v: View) => void
  resize: (d: number) => void
  setMap: (map: TextureMap, natural: boolean) => void
  dispose: () => void
}
export function sphere(canvas: HTMLCanvasElement, context: WebGL2RenderingContext): Engine {
  const renderer = new THREE.WebGLRenderer({ canvas, context, alpha: true, antialias: true })
  const scene = new THREE.Scene(),
    camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 10)
  camera.position.z = 3
  const geometry = new THREE.SphereGeometry(1, 192, 112)
  const uniforms = { surface: { value: new THREE.DataTexture() }, natural: { value: 1 } }
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: `
 varying vec3 point;
 varying vec3 eyeNormal;
 void main(){
 point=position;eyeNormal=normalMatrix*normal;
 gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
 }`,
    fragmentShader: `
 uniform sampler2D surface;
 uniform float natural;
 varying vec3 point;
 varying vec3 eyeNormal;
 void main(){
 vec3 p=normalize(point), n=normalize(eyeNormal);
 vec2 uv=vec2(.5+atan(p.x,p.z)/6.2831853,.5-asin(p.y)/3.14159265);
 vec4 sampleColor=texture2D(surface,uv);
 vec3 light=normalize(vec3(-.85,.67,.34));
 float sun=dot(n,light),day=smoothstep(-.16,.35,sun);
 float rim=1.-max(n.z,0.);
 float sea=sampleColor.a*pow(max(dot(n,normalize(light+vec3(0.,0.,1.))),0.),80.);
 vec3 haze=vec3(.11,.39,.82)*pow(rim,2.7)*(.1+1.4*day)+vec3(.55,.74,1.)*pow(rim,9.)*day;
 vec3 dark=vec3(.009,.018,.036)+.028*sampleColor.rgb;
 vec3 lit=sampleColor.rgb*(.43+.74*sqrt(max(sun,0.)))+vec3(.016,.048,.088)*(.5+rim)+sea*vec3(.35,.43,.5);
 vec3 color=mix(dark,lit,day)+haze;
 gl_FragColor=vec4(mix(sampleColor.rgb*(.83+.17*max(sun,0.))+haze*.32,color,natural),1.);
 }`,
  })
  const globe = new THREE.Mesh(geometry, material)
  scene.add(globe)
  return {
    resize: (d) => renderer.setSize(d, d, false),
    setMap: ({ data, width }, natural) => {
      const map = new THREE.DataTexture(data, width, width / 2)
      map.wrapS = THREE.RepeatWrapping
      map.magFilter = THREE.LinearFilter
      map.minFilter = THREE.LinearMipmapLinearFilter
      map.generateMipmaps = true
      map.needsUpdate = true
      uniforms.surface.value.dispose()
      uniforms.surface.value = map
      uniforms.natural.value = +natural
    },
    paint: ({ lon, lat }) => {
      globe.rotation.set(lat, -lon, 0, 'XYZ')
      renderer.render(scene, camera)
    },
    dispose: () => {
      uniforms.surface.value.dispose()
      geometry.dispose()
      material.dispose()
      renderer.dispose()
    },
  }
}
// Software projection reuses the same map, coordinates and inspection controls.
export function fallback(canvas: HTMLCanvasElement): Engine {
  const ctx = canvas.getContext('2d')!
  let pixels: ImageData,
    map: TextureMap,
    natural = true,
    d: number
  let coords: Float32Array,
    shade: Float32Array,
    prev = 100
  function resize(size: number) {
    d = Math.min(size, 820)
    canvas.width = canvas.height = d
    pixels = ctx.createImageData(d, d)
    coords = new Float32Array(d * d * 2)
    shade = new Float32Array(d * d * 5)
    prev = 100
  }
  function prepare(lat: number) {
    const c = Math.cos(lat),
      s = Math.sin(lat)
    for (let j = 0, i = 0; j < d; j++)
      for (let k = 0; k < d; k++, i++) {
        const x = ((k + 0.5) * 2) / d - 1,
          y = 1 - ((j + 0.5) * 2) / d,
          r = 1 - x * x - y * y
        if (r < 0) continue
        const z = Math.sqrt(r)
        coords[2 * i] = 1.5 + Math.atan2(x, z * c - y * s) / tau
        coords[2 * i + 1] = clamp(
          0.5 - Math.asin(clamp(y * c + z * s, -1, 1)) / Math.PI,
          0,
          0.999999,
        )
        if (prev !== 100) continue
        const sun = (-0.85 * x + 0.67 * y + 0.34 * z) / 1.135,
          l = clamp((sun + 0.16) / 0.51),
          day = l * l * (3 - 2 * l)
        const rim = 1 - z,
          haze = 255 * rim ** 2.7 * (0.1 + 1.4 * day),
          edge = 255 * rim ** 9 * day
        shade[5 * i] = day * (0.43 + 0.74 * Math.sqrt(Math.max(sun, 0))) + (1 - day) * 0.028
        shade[5 * i + 1] = day * (0.5 + rim) * 4 + 2 * (1 - day) + 0.11 * haze + 0.55 * edge
        shade[5 * i + 2] = day * (0.5 + rim) * 12 + 5 * (1 - day) + 0.39 * haze + 0.74 * edge
        shade[5 * i + 3] = day * (0.5 + rim) * 22 + 9 * (1 - day) + 0.82 * haze + edge
        shade[5 * i + 4] = 0.42 * clamp(-0.46 * x + 0.367 * y + 0.808 * z) ** 80
        pixels.data[4 * i + 3] = 255
      }
    prev = lat
  }
  return {
    resize,
    setMap: (m, n) => {
      map = m
      natural = n
    },
    dispose: () => {},
    paint: ({ lon, lat }) => {
      if (lat !== prev) prepare(lat)
      const { width: w, data } = map,
        out = pixels.data,
        shift = (lon / tau) % 1
      for (let i = 0; i < d * d; i++) {
        if (!out[4 * i + 3]) continue
        const index =
          4 *
          (Math.floor(coords[2 * i + 1] * w * 0.5) * w +
            (Math.floor((coords[2 * i] + shift) * w) % w))
        const sun = natural ? shade[i * 5] : 0.95
        const spec = natural ? shade[i * 5 + 4] * data[index + 3] : 0
        for (let k = 0; k < 3; k++)
          out[4 * i + k] = data[index + k] * sun + (natural ? shade[i * 5 + 1 + k] : 0) + spec
      }
      ctx.putImageData(pixels, 0, 0)
    },
  }
}
