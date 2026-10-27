import { useState } from 'react'
import { downloadDeck, portalError } from '../api'
import { Notice, PortalButton } from './PortalUI'

export function DeckDownload({
  token,
  fileKey,
}: {
  token: string
  fileKey: string
}) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  async function download() {
    setPending(true)
    setError('')
    try {
      await downloadDeck(token, fileKey)
    } catch (error) {
      setError(portalError(error))
    } finally {
      setPending(false)
    }
  }
  return (
    <div className="space-y-3">
      <PortalButton
        type="button"
        variant="secondary"
        disabled={pending}
        onClick={() => void download()}
      >
        {pending ? 'Downloading…' : 'Download saved pitch deck'}
      </PortalButton>
      {error && <Notice error>{error}</Notice>}
    </div>
  )
}
