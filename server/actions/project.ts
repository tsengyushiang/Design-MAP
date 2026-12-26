import fs from 'node:fs'
import { z } from 'zod'
import { config } from '../config.ts'
import { AppError } from '../lib/errors.ts'
import { listFiles, resolveInside } from '../lib/files.ts'
import { bodyElements, named, outer } from '../lib/html.ts'
import { plain } from '../lib/plain.ts'
import { deleteFile, importProject, editFile, updateFile, uploadAsset } from '../services/files.ts'
import { createProject, projectRoot } from '../services/project.ts'
import { applySystem } from '../services/system.ts'
import { current, deleteProject, listProjects, openProject } from '../services/workspace.ts'
import { startingKit } from '../services/kit.ts'
import { define, optional, text } from './define.ts'

const agent = { mcp: true }

interface Reading {
  file?: string
  files?: string[]
  element?: string | string[]
  plain?: boolean
}

function readFiles({ file, files, element, plain: bare }: Reading): string {
  if ((file === undefined) === (files === undefined)) {
    throw new AppError('invalidInput', { detail: 'give file or files' })
  }
  if (files && element !== undefined) throw new AppError('invalidInput', { detail: 'element goes with one file' })
  const one = (name: string) => {
    const target = resolveInside(current(), name)
    if (!fs.existsSync(target) || !fs.statSync(target).isFile()) throw new AppError('noFile', { file: name }, 404)
    const source = fs.readFileSync(target, 'utf8')
    // Only pages have elements, and only theirs are left out.
    const without = bare && /\.html$/i.test(name)
    if (element === undefined) return without ? plain(source) : source
    const elements = bodyElements(source)
    return [element]
      .flat()
      .flatMap((ref) => {
        const found = named(elements, ref)
        if (!found.length) throw new AppError('invalidInput', { detail: `no element "${ref}" in ${name}` })
        return found.map((el) => {
          const { startOffset, endOffset } = el.sourceCodeLocation!
          return without ? plain(source, startOffset, endOffset) : outer(source, el)
        })
      })
      .join('\n\n')
  }
  return files ? files.map((name) => `=== ${name} ===\n${one(name)}`).join('\n\n') : one(file!)
}

export const projectActions = {
  list_projects: define('List projects', {}, () => listProjects(), agent),
  create_project: define(
    'Create a project and open it. Returns what is needed to start writing: tokens, components, terminology and files',
    { path: text },
    ({ path }) => {
      const root = projectRoot(config.dataDir, path)
      createProject(root)
      applySystem(config.systemDir, root)
      openProject(root)
      return startingKit(root)
    },
    agent,
  ),
  open_project: define('Open a project', { path: text }, ({ path }) => openProject(projectRoot(config.dataDir, path))),
  delete_project: define('Delete a project', { path: text }, ({ path }) => deleteProject(path)),
  import_project: define(
    "Upload a project in one call: split HTML, CSS and JS files and the map ({start, interactions}), whose elements may be named by data-map-key. project is created or opened. New components, under project-components/<name>/, become the project's own. Returns warnings: fix them",
    {
      project: optional,
      files: z.array(z.object({ file: text, content: text })),
      map: z.union([z.string(), z.record(z.string(), z.unknown())]).optional(),
    },
    (a) => importProject(a),
    agent,
  ),
  list_files: define('List project files', {}, () => listFiles(current()), agent),
  read_file: define(
    'Read a text file of the project: file, or files for several at once, each under a line "=== path ===". plain: true leaves data-map-id and data-map-rev out of pages, which takes less to read; what is read so works as old in edit_file, which keeps them. element (a data-map-key, data-map-id or "key[item]", or a list of them; with file) returns only those elements of a page, otherwise exactly as written: use it after the first full read',
    {
      file: optional,
      files: z.array(text).min(1).optional(),
      element: z.union([z.string(), z.array(z.string()).min(1)]).optional(),
      plain: z.boolean().optional(),
    },
    (a) => readFiles(a),
    agent,
  ),
  update_file: define(
    'Create or replace a text file (.html, .css, .js, .json, .md, .svg, .yaml). styles/base.css belongs to the design system: writing it changes the system, not this project; other design system files have their own tools. Returns warnings: fix them',
    { file: text, content: text },
    (a) => updateFile(a.file, a.content),
    agent,
  ),
  edit_file: define(
    'Change parts of a text file without sending all of it. Each old must occur exactly once, after the edits before it; if one does not, nothing changes. In a page, old and new may leave out data-map-id and data-map-rev, as read with plain: elements that remain keep theirs, and removed lists those that did not. Same rules and warnings as update_file',
    { file: text, edits: z.array(z.object({ old: z.string().min(1), new: z.string() })).min(1) },
    (a) => editFile(a.file, a.edits),
    agent,
  ),
  delete_file: define(
    'Delete a file that is no longer used. Deleting a feature page deletes the feature',
    { file: text },
    ({ file }) => deleteFile(file),
    agent,
  ),
  upload_asset: define(
    'Upload an image (into assets/) or a font, as base64. A font needs family and joins the design system',
    { file: text, data: text, family: optional },
    (a) => uploadAsset(a.file, a.data, a.family),
    agent,
  ),
}
