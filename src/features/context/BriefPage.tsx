import type { PageProps } from '../../api/types.ts'
import { Brief } from '../screens/Brief.tsx'

export function BriefPage({ state, act }: PageProps) {
  return (
    <main className="page">
      <Brief state={state} act={act} />
    </main>
  )
}
