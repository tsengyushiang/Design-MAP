import { Router } from 'express'
import { z } from 'zod'
import { actions, projectArgument, runAction } from '../actions/index.ts'
import { requireTrusted } from '../middleware/security.ts'
import { AppError } from '../lib/errors.ts'
import { isProject, projectRoot } from '../services/project.ts'
import { config } from '../config.ts'
import { announce } from '../services/comments.ts'
import { RULES } from '../services/templates.ts'

const INSTRUCTIONS = `Design MAP: screens people can use and comment on. Projects are static HTML with real CSS and
JavaScript.

Every call carries "prompt": what the user typed last, word for word and complete. It is the record
people read later, so never shorten, translate or reword it. With it goes "replyingTo": the question or
suggestions of yours that it answers, or "" if it answers none. Call get_context first: it returns the
pages of the specification and the latest messages about the project.
The user writes comments on the screens: get_prompt takes them. A result may carry a
notice that some arrived: follow it. The specification in spec/ is what
the person reads about the project: keep it in step with the screens, in the same go, and write down
there what is decided or left open as soon as it is.

Do not try out a design change yourself, in a browser or by running it: fix the warnings that come
back and leave the rest to the user, who looks at it in the app.

Every call names its project. If the user did not say which project is meant, ask them; list_projects
shows the names. Never guess.

A project has its own copy of the design system (tokens, terminology, base styles, components,
fonts) and is built and checked against that copy. It can also make components of its own, for UI
it uses often: that is where new components go. The tools that change the design system do not
change any project. When the user asks for the latest design system in a project, call
sync_design_system, and never otherwise. Nothing is kept of how files were: no change can be
undone.

Read README.md and terminology.yaml before changing files. To bring in existing HTML, analyse it,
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
  const prompt = {
    type: 'string',
    description:
      "The user's latest message, word for word and complete, not a summary. The same on every call made for it",
  }
  const project = { type: 'string', description: 'Name of the project this call is for' }
  const replyingTo = {
    type: 'string',
    description:
      'What you had said that this message answers: your question or suggestions, in your own words as the user saw them. A "yes" or "the second one" means nothing without it. Empty string only when the message answers nothing you said',
  }
  const added = { prompt, replyingTo, ...(projectArgument(name) === 'project' && { project }) }
  return {
    ...json,
    properties: { ...added, ...json.properties },
    required: [...new Set([...Object.keys(added), ...(json.required ?? [])])],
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
    try {
      const result = runAction(params?.name ?? '', params?.arguments, 'mcp')
      const text = typeof result === 'string' ? result : result === null ? 'Done' : JSON.stringify(result)
      return reply({ content: [{ type: 'text', text }, ...notices(params?.name ?? '', params?.arguments)] })
    } catch (error) {
      // Other errors can name folders of the server.
      const known = error instanceof AppError
      if (!known) console.error(error)
      const text = known ? error.message : 'The call failed'
      return reply({ content: [{ type: 'text', text }], isError: true })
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
