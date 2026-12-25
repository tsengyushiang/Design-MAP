import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Comment } from '../../../shared/types.ts'
import type { PageProps } from '../../api/types.ts'
import { useFeedback } from '../../components/feedback.ts'
import { Activity } from '../screens/Activity.tsx'
import { Avoided, Behind } from './Behind.tsx'
import { Composer } from '../screens/Composer.tsx'
import { HandOff } from '../screens/HandOff.tsx'
import { Stage } from '../screens/Stage.tsx'
import { useMarking } from '../screens/useMarking.ts'
import { ComponentTree, type Group } from './ComponentTree.tsx'
import { componentHref, isSheet, NONE_OWN, parseComponentHref, SHEETS, type Sheet } from './route.ts'
import { readAddress } from '../shell/address.ts'

const placeOf = (name: string, variant = '') => `components/${name}/${variant}`

/**
 * One variant of one component at a time, annotated the same way as a screen: those of a project,
 * or of the design system. A project's copy of a design system component is only looked at here:
 * it is changed, and commented on, in the design system.
 */
export function ComponentsPage({ state, act, revision, own = false }: PageProps & { own?: boolean }) {
  const { t, i18n } = useTranslation()
  const { notify } = useFeedback()
  const [asked, setAsked] = useState(() => parseComponentHref(readAddress()))

  useEffect(() => {
    const follow = () => setAsked(parseComponentHref(readAddress()))
    addEventListener('hashchange', follow)
    return () => removeEventListener('hashchange', follow)
  }, [])

  const components = own ? state.projectComponents : state.components
  const comments = own ? state.projectComponentComments : state.componentComments
  const found = components.find((c) => c.name === asked.name)
  // Without one asked for, a project starts with what it made itself.
  const group: Group = !own
    ? 'system'
    : asked.name === NONE_OWN
      ? 'project'
      : isSheet(asked.name)
        ? 'system'
        : (found?.from ?? (components.some((c) => c.from === 'project') ? 'project' : 'system'))
  // The design system, and a copy of it, open on the tokens, the first of the list.
  const sheet: Sheet | undefined =
    group === 'project' || found ? undefined : isSheet(asked.name) ? asked.name : SHEETS[0]
  const component = sheet ? undefined : (found ?? components.find((c) => c.from === group))
  const variant = sheet
    ? 'default'
    : (component?.variants.find((v) => v.id === asked.variant)?.id ?? component?.variants[0]?.id ?? '')
  const name = sheet ?? component?.name ?? ''
  const place = placeOf(name, variant)
  // A project's copy of the design system is only looked at here.
  const copy = own && group === 'system'
  const marking = useMarking({
    off: copy,
    draftKey: `${own ? state.path : 'system'}\0components\0${name}`,
    place,
    revision,
  })

  const mine = comments.filter((c) => c.component === name)

  const add = async () => {
    const scope = own ? undefined : 'system'
    const input = {
      ...marking.input(),
      screen: undefined,
      component: name || NONE_OWN,
      variant: variant || 'default',
      scope,
    }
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
        group={group}
        own={own}
        name={name}
        variant={variant}
        comments={
          new Map(
            [...SHEETS, ...components.map((c) => c.name)].map((of) => [
              of,
              comments.filter((x) => x.component === of && !x.implemented).length,
            ]),
          )
        }
      />
      {!name ? (
        <section className="stage">
          <p className="muted">{t('components.emptyOwn')}</p>
        </section>
      ) : (
        <Stage
          {...marking.stage}
          viewOnly={copy}
          path={
            component
              ? `${component.from === 'project' ? 'project-components' : 'components'}/${name}/${name}.html`
              : `${name}.html`
          }
          version={own ? undefined : 'system'}
          query={component ? `?variant=${encodeURIComponent(variant)}` : `?lang=${i18n.language}`}
          revision={revision + marking.reload}
          config={marking.config(mine.filter((c) => c.variant === variant))}
          onMessage={marking.onMessage}
          notice={
            <>
              {own && <Behind items={state.behind} />}
              {own && <Avoided state={state} />}
              {component && (
                <p className="facts">
                  <b title={component.classes.map((c) => `.${c}`).join(' ')}>{component.name}</b>
                  {component.description && <span title={component.description}>{component.description}</span>}
                  {/* The design system belongs to no project, so there is nothing to count there. */}
                  {own && component.copies.length > 0 && (
                    <span className="muted">{t('components.used', { count: component.copies.length })}</span>
                  )}
                </p>
              )}
            </>
          }
        />
      )}
      {/* The same column as beside a screen. A copy of a system component is not commented on here. */}
      <aside>
        <Activity
          shared={!own}
          state={state}
          act={act}
          comments={comments}
          missing={[]}
          screen=""
          selected={marking.selected?.at.id}
          onShow={show}
        />
        {/* Where the comment box is otherwise: what takes its place says where to write instead. */}
        {copy ? (
          <p className="dock">
            <a href={componentHref({ name, variant }, false)}>{t('components.inSystem')}</a>
          </p>
        ) : (
          <div className="dock">
            <Composer
              {...marking.composer}
              selected={marking.selected?.screen === place ? marking.selected : null}
              component
              newComponent={!name}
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
