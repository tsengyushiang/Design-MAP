import { useTranslation } from 'react-i18next'
import type { State } from '../../../shared/types.ts'
import { FolderTree } from '../../components/FolderTree.tsx'
import { Icon } from '../../components/Icon.tsx'
import { ChangedCount, ChangedMark } from './ChangedMark.tsx'
import { useChanged } from './useChanged.ts'

interface Props {
  state: State
  active: string
  onOpen: (screen: string) => void
  /** Whether the list of what the last message changed is shown. */
  listing: boolean
  onList: () => void
}

export function ScreenList({ state, active, onOpen, listing, onList }: Props) {
  const { t } = useTranslation()
  const changed = useChanged(state.path, state.changed, `features/${active}/`)
  const unresolved = (screen: string) => state.comments.filter((c) => c.screen === screen && !c.implemented).length

  // Titles more than one screen has need the id beside them.
  const titles = state.map.screens.map((s) => s.title)
  const shared = new Set(titles.filter((title, i) => titles.indexOf(title) !== i))

  const { files = {}, states = {} } = state.lastChange ?? {}

  return (
    <nav>
      {(Object.keys(files).length > 0 || Object.keys(states).length > 0) && (
        <button className="item" aria-pressed={listing} onClick={onList}>
          {t('screens.lastChange')}
        </button>
      )}
      <FolderTree
        key={state.path}
        store={`${state.name}:screens`}
        mark={(inside) => <ChangedCount count={inside.filter((s) => changed(`features/${s.id}/`)).length} />}
        ordered
        items={state.map.screens}
        folderOf={(s) => s.group?.split('/') ?? []}
        keyOf={(s) => s.id}
      >
        {(s) => (
          <div className="screen">
            <button
              className="item"
              title={s.id}
              aria-pressed={!listing && s.id === active}
              onClick={() => onOpen(s.id)}
            >
              {shared.has(s.title) ? `${s.title} (${s.id})` : s.title}
              {changed(`features/${s.id}/`) && <ChangedMark />}
              {state.violations[s.id] && <span title={t('system.violationsMark')}> ⚠</span>}
              {state.layout[s.id] && (
                <span className="layout-mark" role="img" title={t('layout.mark')} aria-label={t('layout.mark')}>
                  <Icon name="ruler" />
                </span>
              )}
              {unresolved(s.id) > 0 && (
                <span className="badge" title={t('screens.unresolvedCount', { count: unresolved(s.id) })}>
                  {unresolved(s.id)}
                </span>
              )}
            </button>
          </div>
        )}
      </FolderTree>
    </nav>
  )
}
