import { useTranslation } from 'react-i18next'
import type { FileDiff } from '../../../shared/types.ts'

const SIGN = { added: '+', removed: '−', same: ' ', gap: '⋯' }

/** The changed lines of each file, as in a code review. */
export function SystemDiff({ files }: { files: FileDiff[] }) {
  const { t } = useTranslation()
  if (!files.length) return <p className="muted">{t('system.noDiff')}</p>
  return files.map(({ file, lines }) => (
    <section key={file} className="diff">
      <h3>{file.replace(/^styles\//, '')}</h3>
      <pre>
        {lines.map((line, i) => (
          <div key={i} className={`diff-${line.type}`}>
            {SIGN[line.type]} {line.text}
          </div>
        ))}
      </pre>
    </section>
  ))
}
