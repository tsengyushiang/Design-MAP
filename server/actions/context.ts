import path from 'node:path'
import * as prompts from '../services/prompts.ts'
import { current, isOpen, projectDirs } from '../services/workspace.ts'
import { define, text } from './define.ts'

const agent = { mcp: true }

/** What someone new to the project needs: its brief and what was asked last. */
function context() {
  if (!isOpen()) return { project: null, brief: '', prompts: [] }
  const root = current()
  const recent = prompts.listPrompts(root).slice(-8)
  return {
    project: path.basename(root),
    brief: prompts.readBrief(root),
    prompts: recent.map(({ time, prompt, replyingTo, files }) => ({ time, prompt, replyingTo, files })),
  }
}

export const contextActions = {
  get_context: define(
    'The brief of the project and the latest messages people sent about it, with the files each changed. Call it before deciding anything',
    {},
    context,
    agent,
  ),
  // For the charts of the app: every message, where the state holds only the latest.
  get_activity: define('Every tool call made for the project', {}, () =>
    prompts.listPrompts(current()).flatMap((r) =>
      r.calls.map(({ time, tool, files = [] }) => ({
        time,
        tool,
        files,
        message: r.id,
        prompt: r.prompt,
        replyingTo: r.replyingTo,
      })),
    ),
  ),
  get_failures: define('The calls of agents that failed', {}, () => prompts.listFailures(current())),
  // To tell a tool this project has no use for from one that nobody uses.
  get_other_tool_use: define('How often each tool was called for every other project', {}, () => {
    const here = current()
    return Object.fromEntries(
      projectDirs()
        .filter((dir) => dir !== here)
        .map((dir) => {
          const counts: Record<string, number> = {}
          for (const { tool } of prompts.listPrompts(dir).flatMap((r) => r.calls)) {
            counts[tool] = (counts[tool] ?? 0) + 1
          }
          return [path.basename(dir), counts]
        }),
    )
  }),
  update_brief: define(
    'Replace the brief of the project (Markdown, a few hundred words): what the product is, who it is for, decisions and their reasons, what is left to do',
    { brief: text },
    ({ brief }) => prompts.writeBrief(current(), brief),
    agent,
  ),
}
