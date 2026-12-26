import type { ToolCall } from './types.ts'

/** The report that all a message asked for is done, not only a part of it. */
export const finished = (call: ToolCall) => call.tool === 'report_done' && !call.more && !call.error

/** The calls of a message cut after each report: every part with what was said to be done in it. */
export function partsOf(calls: ToolCall[]) {
  const parts: { summary?: string; calls: ToolCall[] }[] = []
  let open: ToolCall[] = []
  for (const call of calls) {
    open.push(call)
    if (call.tool !== 'report_done' || call.error) continue
    parts.push({ summary: call.label, calls: open })
    open = []
  }
  if (open.length) parts.push({ calls: open })
  return parts
}
