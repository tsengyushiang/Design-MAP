import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Comment, VersionChange } from '../../../shared/types.ts'
import { Preview } from '../../components/Preview.tsx'
import { shorten } from '../../components/text.ts'
import {
  commentNumbers,
  describeFiles,
  looksDifferent,
  notChangedYet,
  onlyLookChanged,
  screensByChange,
  wholeScreens,
} from './summary.ts'
import { featurePath } from '../shell/screenLink.ts'

const LISTED = 3

interface Props {
  change: VersionChange
  /** The number the user knows this version by. */
  number: number
  comments: Comment[]
  start: string
  revision: number
}

/** A past version with what it changed. Mount it anew for each version. */
export function Comparison({ change, number, comments, start, revision }: Props) {
  const { t } = useTranslation()
  const [screen, setScreen] = useState('')
  const [side, setSide] = useState<'before' | 'after' | null>(null)
  const { added, removed } = wholeScreens(change)
  const whole = [...removed, ...added]
  // A whole screen is said in one line, so its elements are not listed or outlined.
  const changed = change.changed.filter((c) => !added.includes(c.screen))
  const gone = change.removed.filter((r) => !removed.includes(r.screen))
  const screens = screensByChange(change, start)
  const shown = screen || whole[0] || screens[0]
  const before = side ? side === 'before' : removed.includes(shown)
  const exists = (before ? change.previousScreens : change.screens).includes(shown)
  // With nothing to compare with, outlining everything would say nothing.
  const marked = !change.base ? [] : before ? [...changed, ...gone] : changed
  const waiting = notChangedYet(comments, change)
  const elements = changed.length + gone.length
  const names = describeFiles(change.files, (kind) => t(`files.${kind}`))

  return (
    <>
      <p hidden={!change.base}>
        {(elements > 0 || !whole.length) &&
          t(elements ? 'history.summary' : 'history.noElements', {
            number,
            changed: changed.length,
            removed: gone.length,
          })}{' '}
        {t('history.changedNames', { names: names.join(', ') || t('history.none') })}
      </p>
      {!!change.base && !looksDifferent(change) && <p className="hint">{t('history.noVisible')}</p>}
      {onlyLookChanged(change) && <p className="hint">{t('history.onlyLook')}</p>}
      {removed.map((name) => (
        <p key={name}>{t('history.screenRemoved', { screen: name })}</p>
      ))}
      {added.map((name) => (
        <p key={name}>{t('history.screenAdded', { screen: name })}</p>
      ))}
      {gone.slice(0, LISTED).map((r) => (
        <p key={r.id}>
          {t('history.removedFrom', { screen: r.screen, text: shorten(r.text) || t('history.anElement') })}
        </p>
      ))}
      {gone.length > LISTED && <p>{t('history.more', { count: gone.length - LISTED })}</p>}
      {waiting.length > 0 && (
        <p>{t('history.notChanged', { count: waiting.length, ids: commentNumbers(waiting.map((c) => c.id)) })}</p>
      )}
      <label className="row">
        {t('history.screen')}
        <select
          value={shown}
          onChange={(e) => {
            setScreen(e.target.value)
            setSide(null)
          }}
        >
          {screens.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </label>
      <div className="segmented modes" role="group" aria-label={t('history.side')}>
        <button aria-pressed={before} disabled={!change.base} onClick={() => setSide('before')}>
          {t('history.before')}
        </button>
        <button aria-pressed={!before} onClick={() => setSide('after')}>
          {t('history.after')}
        </button>
      </div>
      {exists ? (
        <Preview
          key={String(before)}
          path={featurePath(shown)}
          version={before ? change.base : change.number}
          revision={revision}
          title={t('screens.preview')}
          config={{ changed: marked.map((c) => c.id) }}
        />
      ) : (
        <p className="hint">{t(before ? 'history.notThereBefore' : 'history.notThereAfter')}</p>
      )}
    </>
  )
}
