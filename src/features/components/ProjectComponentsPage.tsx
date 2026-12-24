import type { PageProps } from '../../api/types.ts'
import { ComponentsPage } from './ComponentsPage.tsx'

export function ProjectComponentsPage(props: PageProps) {
  return <ComponentsPage {...props} own />
}
