import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Comment } from '../../../shared/types.ts'
import type { PageProps } from '../../api/types.ts'
import { useFeedback } from '../../components/feedback.ts'
import { Activity } from '../screens/Activity.tsx'
import { Composer } from '../screens/Composer.tsx'
import { HandOff } from '../screens/HandOff.tsx'
import { Stage } from '../screens/Stage.tsx'
import { useMarking } from '../screens/useMarking.ts'
import { ComponentTree } from './ComponentTree.tsx'
import { componentHref, parseComponentHref } from './route.ts'

const placeOf = (name: string, variant = '') => `components/${name}/${variant}`

/**
 * One variant of one component at a time, annotated the same way as a screen: those of a project,
 * or of the design system. A project's copy of a design system component is only looked at here:
 * it is changed, and commented on, in the design system.
 */
export function ComponentsPage({ state, act, revision, own = false }: PageProps & { own?: boolean }) {
  const { t } = useTranslation()
  const { notify } = useFeedback()
  const [asked, setAsked] = useState(() => parseComponentHref(location.hash))

  useEffect(() => {
    const follow = () => setAsked(parseComponentHref(location.hash))
    addEventListener('hashchange', follow)
    return () => removeEventListener('hashchange', follow)
  }, [])

  const components = own ? state.projectComponents : state.components
  const comments = own ? state.projectComponentComments : state.componentComments
  // Without one asked for, a project starts with what it made itself.
  const component =
    components.find((c) => c.name === asked.name) ?? components.find((c) => c.from === 'project') ?? components[0]
  const variant = component?.variants.find((v) => v.id === asked.variant)?.id ?? component?.variants[0]?.id ?? ''
  const place = placeOf(component?.name ?? '', variant)
  const copy = component?.from === 'system'
  const marking = useMarking({
    off: copy,
    draftKey: `${own ? state.path : 'system'}\0components\0${component?.name}`,
    place,
    revision,
  })

  if (!component) return <main className="page">{t(own ? 'components.emptyOwn' : 'components.empty')}</main>
  const mine = comments.filter((c) => c.component === component.name)

  const add = async () => {
    const scope = own ? undefined : 'system'
    const input = { ...marking.input(), screen: undefined, component: component.name, variant, scope }
    if ((await act('add_comment', input)) === undefined) return
    marking.done()
    notify(t('notice.commentAdded'))
  }

  const show = (c: Comment) => {
    location.hash = componentHref({ name: c.component!, variant: c.variant }, own)
    marking.show(c, placeOf(c.component!, c.variant))
  }

  return (
    <main className="screens">
      <ComponentTree
        components={components}
        own={own}
        name={component.name}
        variant={variant}
        comments={
          new Map(
            components.map((c) => [c.name, comments.filter((x) => x.component === c.name && !x.implemented).length]),
          )
        }
      />
      <Stage
        {...marking.stage}
        viewOnly={copy}
        path={`${component.from === 'project' ? 'project-components' : 'components'}/${component.name}/${component.name}.html`}
        version={own ? undefined : 'system'}
        query={`?variant=${encodeURIComponent(variant)}`}
        revision={revision + marking.reload}
        config={marking.config(mine.filter((c) => c.variant === variant))}
        onMessage={marking.onMessage}
      >
        <dl className="facts">
          <dt>{component.name}</dt>
          <dd>{component.description || t('components.noDescription')}</dd>
          <dd className="muted">
            {component.classes.map((c) => `.${c}`).join(' ')}
            {/* The design system belongs to no project, so there is nothing to count there. */}
            {own && ` · ${t('components.used', { count: component.copies.length })}`}
          </dd>
        </dl>
      </Stage>
      {/* The same column as beside a screen. A copy of a system component is not commented on here. */}
      <aside>
        <Activity
          state={state}
          act={act}
          comments={comments}
          missing={[]}
          screen=""
          selected={marking.selected?.at.id}
          onShow={show}
        >
          {copy && (
            <p>
              <a href={componentHref({ name: component.name, variant }, false)}>{t('components.inSystem')}</a>
            </p>
          )}
        </Activity>
        {!copy && (
          <div className="dock">
            <Composer
              {...marking.composer}
              selected={marking.selected?.screen === place ? marking.selected : null}
              component
              onClear={() => marking.setSelected(null)}
              onSubmit={() => void add()}
            />
          </div>
        )}
        <HandOff act={act} comments={comments} project={state.name} />
      </aside>
    </main>
  )
}
