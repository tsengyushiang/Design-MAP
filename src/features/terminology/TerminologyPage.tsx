import { useTranslation } from 'react-i18next'
import type { PageProps } from '../../api/types.ts'
import { YamlEditor } from '../../components/YamlEditor.tsx'

export function TerminologyPage({ state, act }: PageProps) {
  const { t } = useTranslation()
  const languages = [...new Set(state.terms.flatMap((term) => Object.keys(term.words)))]

  return (
    <main className="split">
      <YamlEditor
        act={act}
        action="save_terminology"
        file="terminology.yaml"
        hint={t('terminology.hint')}
        label={t('terminology.yaml')}
        value={state.terminologyYaml}
      />
      <div className="scroll">
        {!state.terms.length && <p>{t('terminology.empty')}</p>}
        {state.terms.length > 0 && (
          <table>
            <thead>
              <tr>
                <th>{t('terminology.key')}</th>
                {languages.map((language) => (
                  <th key={language}>
                    {t('terminology.words')} ({language})
                  </th>
                ))}
                <th>{t('terminology.avoid')}</th>
                <th>{t('terminology.note')}</th>
              </tr>
            </thead>
            <tbody>
              {state.terms.map((term) => (
                <tr key={term.key}>
                  <td>{term.key}</td>
                  {languages.map((language) => (
                    <td key={language}>
                      <b>{term.words[language]}</b>
                    </td>
                  ))}
                  <td>{term.avoid.join(', ')}</td>
                  <td>{term.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </main>
  )
}
