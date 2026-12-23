import { Router } from 'express'
import { z } from 'zod'
import { actions, runAction } from '../actions/index.ts'
import { requireTrusted } from '../middleware/security.ts'

interface Message {
  id?: number | string
  method?: string
  params?: { protocolVersion?: string; name?: string; arguments?: unknown }
}

const tools = () =>
  Object.entries(actions)
    .filter(([, action]) => action.mcp)
    .map(([name, action]) => ({
      name,
      description: action.description,
      inputSchema: z.toJSONSchema(action.input, { io: 'input' }),
    }))

/** One JSON-RPC message of the Model Context Protocol. Returns null for notifications. */
export function handleMcp({ id, method, params }: Message): object | null {
  if (id === undefined) return null
  const reply = (result: unknown) => ({ jsonrpc: '2.0', id, result })
  if (method === 'initialize') {
    return reply({
      protocolVersion: params?.protocolVersion ?? '2025-06-18',
      capabilities: { tools: {} },
      serverInfo: { name: 'design-map', version: '1.0.0' },
      instructions:
        'Design MAP. Open a project, then read README.md and terminology.yaml before changing files. Tokens, terminology, component styles and shared components are one design system for all projects: screens must follow it, and you change it only with its own tools. For tabs, accordions and panels use the hidden attribute and add_interaction with show, hide or toggle, never JavaScript.',
    })
  }
  if (method === 'ping') return reply({})
  if (method === 'tools/list') return reply({ tools: tools() })
  if (method === 'tools/call') {
    try {
      const result = runAction(params?.name ?? '', params?.arguments, 'mcp')
      const text = typeof result === 'string' ? result : JSON.stringify(result)
      return reply({ content: [{ type: 'text', text }] })
    } catch (error) {
      return reply({ content: [{ type: 'text', text: (error as Error).message }], isError: true })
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
