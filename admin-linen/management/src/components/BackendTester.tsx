import { useState } from 'react'

export default function BackendTester() {
  const [url, setUrl] = useState('/api/health')
  const [method, setMethod] = useState<'GET' | 'POST' | 'PUT' | 'DELETE'>('GET')
  const [body, setBody] = useState('')
  const [response, setResponse] = useState<string>('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const send = async () => {
    setLoading(true)
    setError(null)
    setResponse('')
    try {
      const opts: RequestInit = { method }
      if (method !== 'GET' && body) {
        opts.headers = { 'Content-Type': 'application/json' }
        opts.body = body
      }

      const res = await fetch(url, opts)
      const text = await res.text()
      try {
        const parsed = JSON.parse(text)
        setResponse(JSON.stringify(parsed, null, 2))
      } catch {
        setResponse(text)
      }
    } catch (err: any) {
      setError(err?.message || String(err))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="backend-tester" style={{ marginTop: 24 }}>
      <h3 style={{ marginBottom: 8 }}>Backend Tester</h3>
      <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
        <input value={url} onChange={e => setUrl(e.target.value)} style={{ flex: 1 }} />
        <select value={method} onChange={e => setMethod(e.target.value as any)}>
          <option>GET</option>
          <option>POST</option>
          <option>PUT</option>
          <option>DELETE</option>
        </select>
        <button onClick={send} disabled={loading}>{loading ? 'Sending...' : 'Send'}</button>
      </div>

      {(method !== 'GET') && (
        <textarea value={body} onChange={e => setBody(e.target.value)} rows={6} style={{ width: '100%' }} placeholder='Optional JSON body' />
      )}

      <div style={{ marginTop: 12 }}>
        <strong>Response</strong>
        <pre style={{ background: '#111', color: '#ddd', padding: 12, borderRadius: 6, maxHeight: 360, overflow: 'auto' }}>{error ?? response}</pre>
      </div>
    </div>
  )
}
