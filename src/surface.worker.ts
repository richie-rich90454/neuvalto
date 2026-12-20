import { terrain } from './maps'
import type { World } from './geography'
self.onmessage = ({ data }: { data: World }) => {
  const map = terrain(data, 4)
  self.postMessage(map, { transfer: [map.data.buffer] })
}
