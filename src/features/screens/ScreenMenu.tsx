import { useTranslation } from 'react-i18next'
import type { Act } from '../../api/types.ts'
import { useFeedback } from '../../components/feedback.ts'
import { Menu } from '../../components/Menu.tsx'
import { ask } from './types.ts'

interface Props {
  act: Act
  screen: string
  onOpen: (screen: string) => void
}

/** Actions on the screen being shown. */
export function ScreenMenu({ act, screen, onOpen }: Props) {
  const { t } = useTranslation()

  const { notify } = useFeedback()

  const copy = async (action: string, question: string, suggestion: string, done?: 'notice.duplicated') => {
    const to = ask(question, suggestion)
    if (!to || (await act(action, { name: screen, to })) === undefined) return
    onOpen(to)
    if (done) notify(t(done, { name: to }))
  }

  return (
    <Menu label="⋯" title={t('screens.thisScreen')}>
      <button className="item" onClick={() => copy('rename_screen', t('screens.renameTo'), screen)}>
        {t('screens.rename')}
      </button>
      <button
        className="item"
        onClick={() => copy('duplicate_screen', t('screens.copyName'), `${screen}-copy`, 'notice.duplicated')}
      >
        {t('screens.duplicate')}
      </button>
      <button
        className="item danger"
        onClick={() =>
          window.confirm(t('screens.confirmDelete', { name: screen })) && act('delete_screen', { name: screen })
        }
      >
        {t('common.delete')}
      </button>
    </Menu>
  )
}
