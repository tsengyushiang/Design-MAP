import fs from 'node:fs'
import { z } from 'zod'
import { config } from '../config.ts'
import { AppError } from '../lib/errors.ts'
import { listFiles, resolveInside } from '../lib/files.ts'
import { deleteFile, importProject, editFile, updateFile, uploadAsset } from '../services/files.ts'
import { createProject, projectRoot } from '../services/project.ts'
import { applySystem } from '../services/system.ts'
import { current, deleteProject, listProjects, openProject } from '../services/workspace.ts'
import { startingKit } from '../services/kit.ts'
import { define, optional, text } from './define.ts'

const agent = { mcp: true }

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
    "Upload a project in one call: split HTML, CSS and JS files and the map ({start, interactions}), whose elements may be named by data-map-key. project creates or opens it; left out, the open one. New components, under project-components/<name>/, become the project's own. Returns warnings: fix them",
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
    'Read a text file of the project',
    { file: text },
    ({ file }) => {
      const target = resolveInside(current(), file)
      if (!fs.existsSync(target) || !fs.statSync(target).isFile()) throw new AppError('noFile', { file }, 404)
      return fs.readFileSync(target, 'utf8')
    },
    agent,
  ),
  update_file: define(
    'Create or replace a text file (.html, .css, .js, .json, .md, .svg, .yaml). styles/base.css belongs to the design system: writing it changes the system, not this project; other design system files have their own tools. Returns warnings: fix them',
    { file: text, content: text },
    (a) => updateFile(a.file, a.content),
    agent,
  ),
  edit_file: define(
    'Change parts of a text file without sending all of it. Each old must occur exactly once, after the edits before it; if one does not, nothing changes. Same rules and warnings as update_file',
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
