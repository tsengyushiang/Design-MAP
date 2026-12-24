import { useTranslation } from 'react-i18next'
import type { Act } from '../../api/types.ts'
import { Menu } from '../../components/Menu.tsx'
import { ask } from './types.ts'

interface Props {
  act: Act
  screen: string
  onOpen: (screen: string) => void
}

/** Screens are made and removed by agents; a person can still rename the one shown. */
export function ScreenMenu({ act, screen, onOpen }: Props) {
  const { t } = useTranslation()

  const rename = async () => {
    const to = ask(t('screens.renameTo'), screen)
    if (to && (await act('rename_screen', { name: screen, to })) !== undefined) onOpen(to)
  }

  return (
    <Menu label="⋯" title={t('screens.thisScreen')}>
      <button className="item" onClick={rename}>
        {t('screens.rename')}
      </button>
    </Menu>
  )
}
