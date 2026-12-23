import fs from 'node:fs'
import path from 'node:path'
import { config } from '../config.ts'
import { AppError } from '../lib/errors.ts'
import { listFiles, resolveInside, writeAtomic } from '../lib/files.ts'
import { createProject, projectRoot } from '../services/project.ts'
import { current, listProjects, openProject, setAllowed, deleteProject } from '../services/workspace.ts'
import { z } from 'zod'
import { checkMap } from '../services/map.ts'
import { ensureIds } from '../services/screens.ts'
import { assertFollowsSystem } from '../services/compliance.ts'
import { applySystem, isSystemFile } from '../services/system.ts'
import { define, text } from './define.ts'

const TEXT_FILE = /\.(html|css|json|md|svg)$/
const SCRIPT = /<script|[\s/"']on[a-z]+\s*=|javascript(:|&#0*58;?|&#x0*3a;?|&colon;)/i
const agent = { mcp: true }

export const projectActions = {
  list_projects: define('List projects', {}, () => listProjects(), agent),
  create_project: define(
    'Create a project and open it',
    { path: text },
    ({ path }) => {
      const root = projectRoot(config.dataDir, path)
      createProject(root)
      applySystem(config.systemDir, root)
      ensureIds(root)
      openProject(root)
    },
    agent,
  ),
  open_project: define(
    'Open a project',
    { path: text },
    ({ path }) => openProject(projectRoot(config.dataDir, path)),
    agent,
  ),
  delete_project: define('Delete a project and its history', { path: text }, ({ path }) => deleteProject(path)),
  list_files: define('List project files', {}, () => listFiles(current()), agent),
  read_file: define(
    'Read a text file of the project',
    { file: text },
    ({ file }) => fs.readFileSync(resolveInside(current(), file), 'utf8'),
    agent,
  ),
  update_file: define(
    'Create or replace a text file (.html, .css, .json, .md, .svg, .yaml). No JavaScript',
    { file: text, content: text },
    ({ file, content }) => {
      // Compared as the path it really is, however it was spelled.
      const target = resolveInside(current(), file)
      const relative = path.relative(current(), target).replaceAll('\\', '/')
      if (isSystemFile(relative)) throw new AppError('systemFile', { file })
      if (relative === 'map.json') checkMap(content)
      if (!TEXT_FILE.test(file)) throw new AppError('textFileOnly')
      if (SCRIPT.test(content)) throw new AppError('noScript')
      if (/\.html$/i.test(relative)) assertFollowsSystem(config.systemDir, content)
      writeAtomic(target, content)
    },
    agent,
  ),
  set_allowed: define('Mark a style variant as allowed', { signature: text, allowed: z.boolean() }, (a) =>
    setAllowed(a.signature, a.allowed),
  ),
}
