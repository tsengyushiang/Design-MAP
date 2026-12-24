import { z } from 'zod'

export interface Action {
  description: string
  input: z.ZodObject
  /** Offered to agents through MCP. */
  mcp: boolean
  run: (args: never, source: string) => unknown
}

/** An operation of the app. Its input schema validates both the API and MCP. */
export function define<S extends z.ZodRawShape>(
  description: string,
  shape: S,
  run: (args: z.infer<z.ZodObject<S>>, source: string) => unknown,
  { mcp = false } = {},
): Action {
  return { description, input: z.object(shape), mcp, run }
}

export const text = z.string()
export const optional = z.string().optional()
/** For changes to the design system. */
export const summary = z
  .string()
  .optional()
  .describe(
    "One sentence, in the user's language, saying what changes in the design system. Agents must give it when the design system changes",
  )
