import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Act } from '../../api/types.ts'
import { projectHref } from '../shell/address.ts'

export function ProjectForm({ act }: { act: Act }) {
  const { t } = useTranslation()
  const id = useId()
  const [name, setName] = useState('')
  /** Into the project, once there is one. */
  const create = async () => {
    if ((await act('create_project', { path: name })) !== undefined) location.hash = projectHref(name)
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        void create()
      }}
    >
      <label htmlFor={id}>{t('app.newProject')}</label>
      <div className="row">
        <input
          id={id}
          className="grow"
          placeholder={t('app.projectName')}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <button className="primary" disabled={!name.trim()}>
          {t('app.create')}
        </button>
      </div>
    </form>
  )
}
