import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

/** What someone typed: a long one, such as pasted requests, would push what follows out of sight. */
export function Folded({ text, children = text }: { text: string; children?: ReactNode }) {
  const { t } = useTranslation()
  const [whole, setWhole] = useState(false)
  const long = text.length > 160 || text.split('\n').length > 4
  return (
    <>
      <p className={long && !whole ? 'typed folded' : 'typed'}>{children}</p>
      {long && (
        <button className="more" aria-expanded={whole} onClick={() => setWhole(!whole)}>
          {t(whole ? 'live.less' : 'live.more')}
        </button>
      )}
    </>
  )
}
