import { useState } from 'react'
import { downloadDeck, portalError } from '../api'
import type { PortalClient } from '../client'
import { Notice, PortalButton } from './PortalUI'

export function DeckDownload({
  client,
  path,
}: {
  client: PortalClient
  path: string
}) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  async function download() {
    setPending(true)
    setError('')
    try {
      await downloadDeck(client, path)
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
