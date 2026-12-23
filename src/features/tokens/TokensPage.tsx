import { useTranslation } from 'react-i18next'
import type { PageProps } from '../../api/types.ts'
import { YamlEditor } from '../../components/YamlEditor.tsx'
import { FontUpload } from './FontUpload.tsx'
import { TokenSheet } from './TokenSheet.tsx'

export function TokensPage({ state, act, revision }: PageProps) {
  const { t } = useTranslation()

  return (
    <main className="split">
      <YamlEditor
        act={act}
        action="save_tokens"
        file="styles/tokens.yaml"
        hint={t('tokens.hint')}
        label={t('tokens.yaml')}
        value={state.tokensYaml}
      >
        <FontUpload act={act} />
      </YamlEditor>
      <TokenSheet tokens={state.tokens} revision={revision} />
    </main>
  )
}
