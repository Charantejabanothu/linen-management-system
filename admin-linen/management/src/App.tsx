import { useEffect, useRef, useState } from 'react'
import './App.css'

type RequestStatus = 'Pending' | 'Approved' | 'Rejected' | 'Completed'

type LinenRequest = {
  id: number
  user: string
  roomNo: string
  item: string
  quantity: number
  status: RequestStatus
  createdAt: string
}

const API_URL = 'http://localhost:5000'
const statuses: RequestStatus[] = ['Pending', 'Approved', 'Rejected', 'Completed']

function App() {
  const [requests, setRequests] = useState<LinenRequest[]>([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [updatingId, setUpdatingId] = useState<number | null>(null)
  const [notification, setNotification] = useState<LinenRequest | null>(null)
  const knownRequestIds = useRef<Set<number>>(new Set())
  const requestBaselineReady = useRef(false)

  const announceNewRequest = (newRequest: LinenRequest) => {
    setNotification(newRequest)

    try {
      const audioContext = new AudioContext()
      const oscillator = audioContext.createOscillator()
      const gain = audioContext.createGain()
      oscillator.connect(gain)
      gain.connect(audioContext.destination)
      oscillator.frequency.value = 880
      gain.gain.setValueAtTime(0.12, audioContext.currentTime)
      gain.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + 0.35)
      oscillator.start()
      oscillator.stop(audioContext.currentTime + 0.35)
    } catch {
      // The visible alert still works when browser audio is blocked.
    }

    if ('Notification' in window && Notification.permission === 'granted') {
      new Notification('New linen request', {
        body: `${newRequest.user}, Room ${newRequest.roomNo}: ${newRequest.quantity} ${newRequest.item}`,
      })
    }
  }

  const loadRequests = async () => {
    setError('')
    setLoading(true)

    try {
      const response = await fetch(`${API_URL}/api/linen`, { cache: 'no-store' })
      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.message || 'Could not load linen requests')
      }

      const incomingRequests = data as LinenRequest[]
      if (requestBaselineReady.current) {
        const newRequest = incomingRequests.find(
          (request) => !knownRequestIds.current.has(request.id),
        )

        if (newRequest) {
          announceNewRequest(newRequest)
        }
      }

      setRequests(incomingRequests)
      knownRequestIds.current = new Set(incomingRequests.map((request) => request.id))
      requestBaselineReady.current = true
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Could not load linen requests')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadRequests()

    const timer = window.setInterval(() => {
      void loadRequests()
    }, 3000)

    return () => window.clearInterval(timer)
  }, [])

  const updateStatus = async (requestId: number, status: RequestStatus) => {
    setUpdatingId(requestId)
    setError('')

    try {
      const response = await fetch(`${API_URL}/api/linen/${requestId}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      })
      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.message || 'Could not update request')
      }

      setRequests((current) =>
        current.map((request) => (request.id === requestId ? data.request : request)),
      )
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : 'Could not update request')
    } finally {
      setUpdatingId(null)
    }
  }

  return (
    <main style={{ minHeight: '100vh', background: '#f8fafc', padding: 32 }}>
      {notification && (
        <div
          style={{
            background: '#0f172a',
            border: '1px solid #2dd4bf',
            borderRadius: 12,
            boxShadow: '0 20px 40px rgb(15 23 42 / 0.25)',
            color: '#fff',
            maxWidth: 380,
            padding: 16,
            position: 'fixed',
            right: 20,
            top: 20,
            zIndex: 20,
          }}
        >
          <strong>New linen request</strong>
          <p style={{ margin: '8px 0', color: '#cbd5e1' }}>
            {notification.user}, room {notification.roomNo}: {notification.quantity}{' '}
            {notification.item}
          </p>
          <button onClick={() => setNotification(null)}>Dismiss</button>
        </div>
      )}

      <section style={{ margin: '0 auto', maxWidth: 1000 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 16, marginBottom: 24 }}>
          <div>
            <p style={{ color: '#0f766e', fontSize: 12, fontWeight: 700, letterSpacing: 1 }}>
              ADMIN QUEUE
            </p>
            <h1 style={{ margin: 0, color: '#0f172a' }}>User Linen Requests</h1>
            <p style={{ color: '#64748b' }}>Loaded from {API_URL}/api/linen</p>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              onClick={() =>
                announceNewRequest({
                  id: Date.now(),
                  user: 'Test user',
                  roomNo: 'TEST',
                  item: 'BEDSHEET',
                  quantity: 1,
                  status: 'Pending',
                  createdAt: new Date().toISOString(),
                })
              }
              style={{ height: 42, padding: '0 16px' }}
            >
              Test Alert
            </button>
            <button
              onClick={() => {
                if ('Notification' in window && Notification.permission === 'default') {
                  void Notification.requestPermission()
                }
              }}
              style={{ height: 42, padding: '0 16px' }}
            >
              Enable Alerts
            </button>
            <button onClick={() => void loadRequests()} style={{ height: 42, padding: '0 16px' }}>
              Refresh
            </button>
          </div>
        </div>

        {error && (
          <p style={{ border: '1px solid #fecdd3', background: '#fff1f2', color: '#be123c', padding: 12 }}>
            {error}
          </p>
        )}

        {loading && <p>Loading requests...</p>}

        {!loading && requests.length === 0 && (
          <p style={{ border: '1px dashed #cbd5e1', background: '#fff', padding: 24 }}>
            No user requests have arrived yet.
          </p>
        )}

        <div style={{ display: 'grid', gap: 12 }}>
          {requests.map((request) => (
            <article
              key={request.id}
              style={{
                alignItems: 'center',
                background: '#fff',
                border: '1px solid #e2e8f0',
                borderRadius: 10,
                boxShadow: '0 1px 2px rgb(15 23 42 / 0.08)',
                display: 'flex',
                gap: 16,
                justifyContent: 'space-between',
                padding: 16,
              }}
            >
              <div>
                <strong>
                  Request #{request.id}: {request.item}
                </strong>
                <p style={{ color: '#475569', margin: '6px 0' }}>
                  {request.user} requested {request.quantity} for room {request.roomNo || 'N/A'}
                </p>
                <small style={{ color: '#94a3b8' }}>
                  {new Date(request.createdAt).toLocaleString()}
                </small>
              </div>
              <select
                value={request.status}
                disabled={updatingId === request.id}
                onChange={(event) => void updateStatus(request.id, event.target.value as RequestStatus)}
                style={{ minWidth: 140, padding: 8 }}
              >
                {statuses.map((status) => (
                  <option key={status} value={status}>
                    {status}
                  </option>
                ))}
              </select>
            </article>
          ))}
        </div>
      </section>
    </main>
  )
}

export default App
