import type { PreviewMessage } from '../../components/Preview.tsx'

export type Item = PreviewMessage['items'][number] & { screen: string }
