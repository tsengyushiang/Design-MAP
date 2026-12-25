import { Router } from 'express'
import { z } from 'zod'
import { actions, projectArgument, runAction, PROJECT_OPTIONAL } from '../actions/index.ts'
import { requireTrusted } from '../middleware/security.ts'
import { AppError } from '../lib/errors.ts'
import { isProject, projectRoot } from '../services/project.ts'
import { config } from '../config.ts'
import { announce } from '../services/comments.ts'
import { turnOf } from '../services/turns.ts'
import { RULES } from '../services/templates.ts'

const INSTRUCTIONS = `Design MAP: screens people can use and comment on. Projects are static HTML with real CSS and
JavaScript.

Every tool takes these besides its own arguments.
Each message of the user is recorded. Send it once, with your first call for it: "prompt", what
the user typed, word for word and complete (people read it later, so never shorten, translate or
reword it), and "replyingTo", the question or suggestions of yours that it answers, or "" if none.
The result names a "turn": later calls for the same message pass that instead. A new message is a
new turn: send its prompt. Call get_context first: it returns the pages of the specification and the
latest messages about the project. With kit: true, for a project you do not know yet, it adds the
tokens, components, terminology and files, so that they need no reading one by one; create_project
returns the same.
When everything the message asked for is done, call report_done last, with one line of what was
done in the user's language. Without it the app cannot tell that you finished.

To change part of a file use edit_file, which sends only what differs; update_file is for new files
and rewrites. For a component, likewise: update_component with edits, get_component with parts.
The user writes comments on the screens: get_prompt takes them. A result may carry a
notice that some arrived: follow it. The specification in spec/ is what
the person reads about the project: keep it in step with the screens, in the same go, and write down
there what is decided or left open as soon as it is.

Do not try out a design change yourself, in a browser or by running it: fix the warnings that come
back and leave the rest to the user, who looks at it in the app.

Every call names its project in "project", except those of the design system alone:
its tokens, terminology and components changed, or read with scope "system". If the user did not say which project is meant, ask them; list_projects
shows the names. Never guess.

A project has its own copy of the design system (tokens, terminology, base styles, components,
fonts) and is built and checked against that copy. It can also make components of its own, for UI
it uses often: that is where new components go. The tools that change the design system do not
change any project. When the user asks for the latest design system in a project, call
sync_design_system, and never otherwise. Where this project alone is to differ in a token value, such
as its own primary colour, use set_project_tokens. Nothing is kept of how files were: no change can be
undone.

Read terminology.yaml before changing files. A project's README.md starts with the rules below:
read it only for rules the project added. To bring in existing HTML, analyse it,
split it, add data-map-key and data-map-item, work out the steps, and upload everything with
import_project.

${RULES}`

interface Message {
  id?: number | string
  method?: string
  params?: { protocolVersion?: string; name?: string; arguments?: unknown }
}

const tools = () =>
  Object.entries(actions)
    .filter(([, action]) => action.mcp)
    .map(([name, action]) => ({ name, description: action.description, inputSchema: schema(name, action.input) }))

/** Says, along with a result, that comments were added since the agent last heard. */
function notices(name: string, args: unknown) {
  const project = (args as { project?: unknown } | undefined)?.project
  if (typeof project !== 'string' || /^(get_prompt|list_comments|delete_project)$/.test(name)) return []
  const dir = projectRoot(config.dataDir, project)
  const count = isProject(dir) ? announce(dir, config.systemDir) : 0
  if (!count) return []
  const text = `Notice: the user added ${count} comment(s). If you are checking for comments, take them with get_prompt and do them all. If you are in the middle of another request, do not take your next step yet: ask the user whether to do the comments first.`
  return [{ type: 'text', text }]
}

/** The input of a tool as agents see it: with the message it is for, and the project. */
function schema(name: string, input: z.ZodObject) {
  const json = z.toJSONSchema(input, { io: 'input' }) as { properties?: object; required?: string[] }
  // Said once, in the instructions: a description here would be repeated on every tool.
  const word = { type: 'string' }
  const named = projectArgument(name) === 'project'
  const added = { turn: word, prompt: word, replyingTo: word, ...(named && { project: word }) }
  return {
    ...json,
    properties: { ...added, ...json.properties },
    required: [...new Set([...(named && !PROJECT_OPTIONAL(name) ? ['project'] : []), ...(json.required ?? [])])],
  }
}

/** One JSON-RPC message of the Model Context Protocol. Returns null for notifications. */
export function handleMcp({ id, method, params }: Message): object | null {
  if (id === undefined) return null
  const reply = (result: unknown) => ({ jsonrpc: '2.0', id, result })
  if (method === 'initialize') {
    return reply({
      protocolVersion: params?.protocolVersion ?? '2025-06-18',
      capabilities: { tools: {} },
      serverInfo: { name: 'design-map', version: '1.0.0' },
      instructions: INSTRUCTIONS,
    })
  }
  if (method === 'ping') return reply({})
  if (method === 'tools/list') return reply({ tools: tools() })
  if (method === 'tools/call') {
    // Given even when the call fails, so that the message need not be written again.
    const turn = turnOf(params?.arguments)
    const told = turn
      ? [
          {
            type: 'text',
            text: `turn: ${turn} (pass it instead of prompt and replyingTo for this message; when all of it is done, call report_done)`,
          },
        ]
      : []
    try {
      // The turn goes with the call, so that it is recorded with its message.
      const given = turn ? { turn, ...(params?.arguments as object) } : params?.arguments
      const result = runAction(params?.name ?? '', given, 'mcp')
      const text = typeof result === 'string' ? result : result === null ? 'Done' : JSON.stringify(result)
      return reply({ content: [{ type: 'text', text }, ...notices(params?.name ?? '', params?.arguments), ...told] })
    } catch (error) {
      // Other errors can name folders of the server.
      const known = error instanceof AppError
      if (!known) console.error(error)
      const text = known ? error.message : 'The call failed'
      return reply({ content: [{ type: 'text', text }, ...told], isError: true })
    }
  }
  return { jsonrpc: '2.0', id, error: { code: -32601, message: 'Method not found' } }
}

export const mcpRouter = Router()

mcpRouter.post('/', requireTrusted, (req, res) => {
  const reply = handleMcp(req.body)
  if (reply) res.json(reply)
  else res.status(202).end()
})

mcpRouter.all('/', (_req, res) => void res.status(405).json({ error: 'Use POST' }))
