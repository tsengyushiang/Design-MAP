import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Icon } from '../../components/Icon.tsx'
import type { Comment } from '../../../shared/types.ts'
import type { PageProps } from '../../api/types.ts'
import { Avoided, Behind } from './Behind.tsx'
import { Commenting } from '../screens/Commenting.tsx'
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

  const input = (written: object) => ({
    variant: variant || 'default',
    ...written,
    screen: undefined,
    component: name || NONE_OWN,
    scope: own ? undefined : 'system',
  })

  // Typed about another variant, a comment goes there.
  const elsewhere = (on: string) => {
    const from = component?.variants.find((v) => placeOf(name, v.id) === on)
    return from && { title: from.id, input: { variant: from.id, state: undefined, frozen: undefined } }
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
          <button className="comment-page" onClick={marking.compose}>
            <Icon name="pencil" /> {t('screens.commentPage')}
          </button>
        </section>
      ) : (
        <Stage
          {...marking.stage}
          viewOnly={copy}
          onCompose={marking.compose}
          // A copy of a system component is not commented on here: this says where to.
          tools={
            copy ? (
              <a className="button" href={componentHref({ name, variant }, false)}>
                {t('components.inSystem')}
              </a>
            ) : undefined
          }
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
      <Commenting
        marking={marking}
        shared={!own}
        state={state}
        act={act}
        comments={comments}
        handOff={comments}
        missing={[]}
        screen=""
        onShow={show}
        elsewhere={elsewhere}
        input={input}
        component
        newComponent={!name}
      />
    </main>
  )
}
