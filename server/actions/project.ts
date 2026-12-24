import fs from 'node:fs'
import { z } from 'zod'
import { config } from '../config.ts'
import { AppError } from '../lib/errors.ts'
import { listFiles, resolveInside } from '../lib/files.ts'
import { deleteFile, importProject, updateFile, uploadAsset } from '../services/files.ts'
import { createProject, projectRoot } from '../services/project.ts'
import { applySystem } from '../services/system.ts'
import { current, deleteProject, listProjects, openProject } from '../services/workspace.ts'
import { define, optional, summary, text } from './define.ts'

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
      openProject(root)
    },
    agent,
  ),
  open_project: define('Open a project', { path: text }, ({ path }) => openProject(projectRoot(config.dataDir, path))),
  delete_project: define('Delete a project and its history', { path: text }, ({ path }) => deleteProject(path)),
  import_project: define(
    'Upload a project in one call: split HTML, CSS and JS files and the map ({start, interactions}), whose elements may be named by data-map-key. project creates or opens it; left out, the open one. New components under components/ join the design system. Returns warnings: fix them',
    {
      project: optional,
      files: z.array(z.object({ file: text, content: text })),
      map: z.union([z.string(), z.record(z.string(), z.unknown())]).optional(),
      summary,
    },
    (a, source) => importProject(source, a),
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
    'Create or replace a text file (.html, .css, .js, .json, .md, .svg, .yaml). styles/base.css is shared by all projects; other design system files have their own tools. Returns warnings: fix them',
    { file: text, content: text, summary },
    (a, source) => updateFile(source, a.file, a.content, a.summary),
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
    { file: text, data: text, family: optional, summary },
    (a, source) => uploadAsset(source, a.file, a.data, a.family, a.summary),
    agent,
  ),
}
