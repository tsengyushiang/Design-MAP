import type { PageProps } from '../../api/types.ts'
import { MapGraph } from './MapGraph.tsx'

export function MapPage({ state, revision }: PageProps) {
  return (
    <main className="map">
      <MapGraph map={state.map} revision={revision} />
    </main>
  )
}
