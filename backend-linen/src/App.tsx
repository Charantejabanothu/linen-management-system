import { useCallback, useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import './App.css'

type RequestStatus = 'Pending' | 'Accepted' | 'Rejected' | 'Issued' | 'Received' | 'Completed'

type LinenRequest = {
  id: number
  user: string
  roomNo: string
  item: string
  quantity: number
  status: RequestStatus
  createdAt: string
}

type ApiError = {
  message?: string
}

const API_URL = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '')
const statuses: RequestStatus[] = ['Accepted', 'Rejected', 'Issued', 'Received', 'Completed']

async function parseResponse<T>(response: Response): Promise<T> {
  const data = (await response.json()) as T & ApiError

  if (!response.ok) {
    throw new Error(data.message || 'The backend could not complete the request')
  }

  return data
}

function App() {
  const [requests, setRequests] = useState<LinenRequest[]>([])
  const [user, setUser] = useState('Sarah Jenkins')
  const [roomNo, setRoomNo] = useState('')
  const [item, setItem] = useState('Bedsheet')
  const [quantity, setQuantity] = useState(1)
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [updatingId, setUpdatingId] = useState<number | null>(null)
  const [health, setHealth] = useState<'checking' | 'connected' | 'offline'>('checking')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  const pendingCount = useMemo(
    () => requests.filter((request) => request.status === 'Pending').length,
    [requests],
  )

  const completedCount = useMemo(
    () => requests.filter((request) => request.status === 'Completed').length,
    [requests],
  )

  const loadRequests = useCallback(async () => {
    setError('')
    setLoading(true)

    try {
      const response = await fetch(`${API_URL}/api/linen`, {
        cache: 'no-store',
      })
      setRequests(await parseResponse<LinenRequest[]>(response))
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Could not load requests')
    } finally {
      setLoading(false)
    }
  }, [])

  const checkHealth = useCallback(async () => {
    try {
      const response = await fetch(`${API_URL}/api/health`)
      await parseResponse<{ success: boolean; database: string }>(response)
      setHealth('connected')
    } catch {
      setHealth('offline')
    }
  }, [])

  useEffect(() => {
    void checkHealth()
    void loadRequests()
  }, [checkHealth, loadRequests])

  useEffect(() => {
    const eventSource = new EventSource(`${API_URL}/api/linen/events`)

    eventSource.addEventListener('requests', (event) => {
      setRequests(JSON.parse((event as MessageEvent<string>).data) as LinenRequest[])
      setHealth('connected')
      setError('')
      setLoading(false)
    })

    eventSource.addEventListener('error', () => {
      setHealth('offline')
    })

    return () => eventSource.close()
  }, [])

  const submitRequest = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSubmitting(true)
    setError('')
    setMessage('')

    try {
      const response = await fetch(`${API_URL}/api/linen`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user: user.trim(),
          roomNo: roomNo.trim(),
          item: item.trim(),
          quantity,
        }),
      })
      const data = await parseResponse<{ success: boolean; message: string }>(response)
      setMessage(data.message)
      setRoomNo('')
      setItem('Bedsheet')
      setQuantity(1)
      await loadRequests()
      await checkHealth()
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Could not send request')
    } finally {
      setSubmitting(false)
    }
  }

  const updateStatus = async (requestId: number, status: RequestStatus) => {
    setUpdatingId(requestId)
    setError('')
    setMessage('')

    try {
      const response = await fetch(`${API_URL}/api/linen/${requestId}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      })
      const data = await parseResponse<{ success: boolean; request: LinenRequest }>(response)
      setRequests((current) =>
        current.map((request) => (request.id === requestId ? data.request : request)),
      )
      setMessage(`Request #${requestId} moved to ${status}`)
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : 'Could not update request')
    } finally {
      setUpdatingId(null)
    }
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <div>
          <p className="eyebrow">Backend Linen</p>
          <h1>Connected request console</h1>
        </div>
        <div className={`health-pill ${health}`}>
          <span />
          {health === 'connected' ? 'API connected' : health === 'checking' ? 'Checking API' : 'API offline'}
        </div>
      </header>

      <section className="summary-grid" aria-label="Request summary">
        <article>
          <span>Total requests</span>
          <strong>{requests.length}</strong>
        </article>
        <article>
          <span>Pending</span>
          <strong>{pendingCount}</strong>
        </article>
        <article>
          <span>Completed</span>
          <strong>{completedCount}</strong>
        </article>
      </section>

      {(message || error) && (
        <p className={`notice ${error ? 'error' : 'success'}`}>{error || message}</p>
      )}

      <section className="workspace">
        <form className="panel request-form" onSubmit={submitRequest}>
          <div>
            <p className="eyebrow">Create request</p>
            <h2>Send linen need to admin</h2>
          </div>

          <label>
            User
            <input value={user} onChange={(event) => setUser(event.target.value)} required />
          </label>

          <label>
            Room number
            <input
              value={roomNo}
              onChange={(event) => setRoomNo(event.target.value)}
              placeholder="e.g. 203"
              required
            />
          </label>

          <label>
            Linen item
            <input value={item} onChange={(event) => setItem(event.target.value)} required />
          </label>

          <label>
            Quantity
            <input
              type="number"
              min="1"
              value={quantity}
              onChange={(event) => setQuantity(Number(event.target.value))}
              required
            />
          </label>

          <button type="submit" disabled={submitting}>
            {submitting ? 'Sending request...' : 'Send request'}
          </button>
        </form>

        <section className="panel request-panel">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">Live API data</p>
              <h2>Requests from MySQL</h2>
            </div>
            <button className="secondary" type="button" onClick={() => void loadRequests()}>
              Refresh
            </button>
          </div>

          {loading && <p className="empty">Loading requests...</p>}
          {!loading && requests.length === 0 && <p className="empty">No requests yet.</p>}

          <div className="request-list">
            {requests.map((request) => (
              <article className="request-row" key={request.id}>
                <div>
                  <span className="request-id">#{request.id}</span>
                  <h3>{request.item}</h3>
                  <p>
                    {request.user} requested {request.quantity} for room {request.roomNo || 'N/A'}
                  </p>
                </div>
                <label>
                  Status
                  <select
                    value={request.status}
                    disabled={updatingId === request.id}
                    onChange={(event) =>
                      void updateStatus(request.id, event.target.value as RequestStatus)
                    }
                  >
                    {statuses.map((status) => (
                      <option value={status} key={status}>
                        {status}
                      </option>
                    ))}
                  </select>
                </label>
              </article>
            ))}
          </div>
        </section>
      </section>
    </main>
  )
}

export default App
