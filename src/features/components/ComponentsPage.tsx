import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Comment } from '../../../shared/types.ts'
import type { PageProps } from '../../api/types.ts'
import { useFeedback } from '../../components/feedback.ts'
import { CommentList } from '../screens/CommentList.tsx'
import { Composer } from '../screens/Composer.tsx'
import { HandOff } from '../screens/HandOff.tsx'
import { Stage } from '../screens/Stage.tsx'
import { useMarking } from '../screens/useMarking.ts'
import { ComponentTree } from './ComponentTree.tsx'
import { componentHref, parseComponentHref } from './route.ts'

const placeOf = (name: string, variant = '') => `components/${name}/${variant}`

/** One variant of one component at a time, annotated the same way as a screen. */
export function ComponentsPage({ state, act, revision }: PageProps) {
  const { t } = useTranslation()
  const { notify } = useFeedback()
  const [asked, setAsked] = useState(() => parseComponentHref(location.hash))

  useEffect(() => {
    const follow = () => setAsked(parseComponentHref(location.hash))
    addEventListener('hashchange', follow)
    return () => removeEventListener('hashchange', follow)
  }, [])

  const component = state.components.find((c) => c.name === asked.name) ?? state.components[0]
  const variant = component?.variants.find((v) => v.id === asked.variant)?.id ?? component?.variants[0]?.id ?? ''
  const place = placeOf(component?.name ?? '', variant)
  const marking = useMarking({ draftKey: `components\0${component?.name}`, place, revision })

  if (!component) return <main className="page">{t('components.empty')}</main>
  const mine = state.componentComments.filter((c) => c.component === component.name)

  const add = async () => {
    const input = { ...marking.input(), screen: undefined, component: component.name, variant }
    if ((await act('add_comment', input)) === undefined) return
    marking.done()
    notify(t('notice.commentAdded'))
  }

  const show = (c: Comment) => {
    location.hash = componentHref({ name: c.component!, variant: c.variant })
    marking.show(c, placeOf(c.component!, c.variant))
  }

  return (
    <main className="screens">
      <ComponentTree
        components={state.components}
        name={component.name}
        variant={variant}
        comments={
          new Map(
            state.components.map((c) => [
              c.name,
              state.componentComments.filter((x) => x.component === c.name && x.status !== 'resolved').length,
            ]),
          )
        }
      />
      <Stage
        {...marking.stage}
        path={`components/${component.name}/${component.name}.html`}
        version="system"
        query={`?variant=${encodeURIComponent(variant)}`}
        revision={revision + marking.reload}
        config={marking.config(mine.filter((c) => c.variant === variant))}
        onMessage={marking.onMessage}
      >
        <dl className="facts">
          <dt>{component.name}</dt>
          <dd>{component.description || t('components.noDescription')}</dd>
          <dd className="muted">
            {component.classes.map((c) => `.${c}`).join(' ')} ·{' '}
            {t('components.version', { version: component.version })} ·{' '}
            {t('components.used', { count: component.copies.length })}
          </dd>
        </dl>
      </Stage>
      <aside>
        <div className="aside-body">
          <CommentList
            act={act}
            comments={mine}
            empty={t('components.noComments')}
            selected={marking.selected?.at.id}
            onShow={show}
          />
        </div>
        <div className="dock">
          <Composer
            {...marking.composer}
            selected={marking.selected?.screen === place ? marking.selected : null}
            component
            onClear={() => marking.setSelected(null)}
            onSubmit={() => void add()}
          />
        </div>
        <HandOff act={act} comments={state.componentComments} project={state.name} />
      </aside>
    </main>
  )
}
