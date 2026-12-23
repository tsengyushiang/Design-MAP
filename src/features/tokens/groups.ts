import type { Token } from '../../../shared/types.ts'

const KINDS = ['color', 'font-family', 'font-size', 'font-weight', 'line-height', 'space', 'radius', 'shadow'] as const

export type Kind = (typeof KINDS)[number] | 'other'

const kindOf = ({ name }: Token): Kind =>
  KINDS.find((kind) => name === `--${kind}` || name.startsWith(`--${kind}-`)) ?? 'other'

/** The tokens of each kind, in the order people look for them. */
export function groupTokens(tokens: Token[]): [Kind, Token[]][] {
  const groups = Map.groupBy(tokens, kindOf)
  return ([...KINDS, 'other'] as const).flatMap((kind) => {
    const group = groups.get(kind)
    return group ? [[kind, group] as [Kind, Token[]]] : []
  })
}
