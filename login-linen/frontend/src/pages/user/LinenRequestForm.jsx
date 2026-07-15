import { useState } from 'react';

const LinenRequestForm = () => {
  // 1. Local tracking state for the request form fields
  const [request, setRequest] = useState({
    itemType: 'Bed Sheets (Twin)',
    quantity: 10,
    urgency: 'Routine',
    notes: ''
  });

  // 2. Mock state tracking existing order histories for this logged-in user department
  const [requestHistory, setRequestHistory] = useState([
    { id: 'REQ-9012', item: 'Surgical Gowns', qty: 25, urgency: 'Critical', status: 'Approved', date: 'Today, 08:15 AM' },
    { id: 'REQ-9008', item: 'Pillow Cases', qty: 50, urgency: 'Routine', status: 'Fulfilled', date: 'Yesterday' },
    { id: 'REQ-8995', item: 'Bath Towels', qty: 20, urgency: 'Urgent', status: 'Pending Review', date: '3 days ago' },
  ]);

  const [formSuccess, setFormSuccess] = useState(false);

  // 3. Form interaction handling logic
  const handleInputChange = (e) => {
    setRequest({ ...request, [e.target.name]: e.target.value });
  };

  const handleSubmitRequest = (e) => {
    e.preventDefault();
    setFormSuccess(true);

    const newRequestEntry = {
      id: `REQ-${Math.floor(8000 + Math.random() * 1999)}`,
      item: request.itemType,
      qty: parseInt(request.quantity, 10),
      urgency: request.urgency,
      status: 'Pending Review',
      date: 'Just Now'
    };

    // Prepend the new request to history layout and clear success notification after a delay
    setTimeout(() => {
      setRequestHistory((currentHistory) => [newRequestEntry, ...currentHistory]);
      setFormSuccess(false);
      setRequest({ itemType: 'Bed Sheets (Twin)', quantity: 10, urgency: 'Routine', notes: '' });
    }, 1200);
  };

  return (
    <div style={styles.container}>
      <div>
        <h2 style={styles.title}>Clean Linen Request Portal</h2>
        <p style={styles.subtitle}>Submit direct orders to the Central Supply Store to replenish your ward or floor inventory.</p>
      </div>

      <div style={styles.pageGrid}>
        {/* LEFT COLUMN: THE INTAKE FORM */}
        <div style={styles.formCard}>
          <h3 style={styles.sectionTitle}>New Indent Request Form</h3>
          
          {formSuccess && (
            <div style={styles.successNotification}>
              ✓ Request compiled and routed to Central Supply successfully.
            </div>
          )}

          <form onSubmit={handleSubmitRequest} style={styles.formLayout}>
            <div style={styles.inputGroup}>
              <label style={styles.label}>Linen Asset Category</label>
              <select name="itemType" value={request.itemType} onChange={handleInputChange} style={styles.select}>
                <option value="Bed Sheets (Twin)">Bed Sheets (Twin)</option>
                <option value="Bed Sheets (King)">Bed Sheets (King)</option>
                <option value="Surgical Gowns">Surgical Gowns</option>
                <option value="Pillow Cases">Pillow Cases</option>
                <option value="Bath Towels">Bath Towels</option>
              </select>
            </div>

            <div style={styles.inputGroup}>
              <label style={styles.label}>Requested Quantity (Units)</label>
              <input 
                type="number" 
                name="quantity" 
                min="1" 
                max="500" 
                required 
                value={request.quantity} 
                onChange={handleInputChange} 
                style={styles.input} 
              />
            </div>

            <div style={styles.inputGroup}>
              <label style={styles.label}>Priority Assignment</label>
              <div style={styles.radioGroup}>
                {['Routine', 'Urgent', 'Critical'].map((level) => (
                  <label key={level} style={styles.radioLabel}>
                    <input 
                      type="radio" 
                      name="urgency" 
                      value={level} 
                      checked={request.urgency === level} 
                      onChange={handleInputChange} 
                      style={styles.radioInput}
                    />
                    {level}
                  </label>
                ))}
              </div>
            </div>

            <div style={styles.inputGroup}>
              <label style={styles.label}>Operational Dispatch Notes (Optional)</label>
              <textarea 
                name="notes" 
                rows="3" 
                placeholder="e.g., Sudden spike in patient admissions on Ward Floor 3..." 
                value={request.notes} 
                onChange={handleInputChange} 
                style={styles.textarea}
              />
            </div>

            <button type="submit" disabled={formSuccess} style={styles.submitBtn}>
              {formSuccess ? 'Transmitting Request...' : 'Dispatch Requisition Order'}
            </button>
          </form>
        </div>

        {/* RIGHT COLUMN: HISTORICAL MONITORING PANEL */}
        <div style={styles.historyCard}>
          <h3 style={styles.sectionTitle}>Recent Department Indent History</h3>
          <p style={styles.historyDisclaimer}>Showing real-time approval pipelines for your unit.</p>
          
          <div style={styles.historyTimeline}>
            {requestHistory.map((item) => (
              <div key={item.id} style={styles.timelineItem}>
                <div style={styles.timelineHeader}>
                  <span style={styles.orderId}>{item.id}</span>
                  <span style={getUrgencyStyle(item.urgency)}>{item.urgency}</span>
                </div>
                <div style={styles.timelineBody}>
                  <p style={styles.orderDetail}><strong>{item.qty}x</strong> {item.item}</p>
                  <p style={styles.orderDate}>{item.date}</p>
                </div>
                <div style={styles.timelineFooter}>
                  <span style={getStatusBadgeStyle(item.status)}>{item.status}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

// Dynamic color matching helpers based on parameters
const getUrgencyStyle = (level) => {
  const base = { fontSize: '11px', fontWeight: '700', padding: '2px 6px', borderRadius: '4px' };
  if (level === 'Critical') return { ...base, backgroundColor: '#fee2e2', color: '#b91c1c' };
  if (level === 'Urgent') return { ...base, backgroundColor: '#ffedd5', color: '#c2410c' };
  return { ...base, backgroundColor: '#f1f5f9', color: '#475569' };
};

const getStatusBadgeStyle = (status) => {
  const base = { fontSize: '12px', fontWeight: '600' };
  if (status === 'Fulfilled') return { ...base, color: '#16a34a' };
  if (status === 'Approved') return { ...base, color: '#2563eb' };
  return { ...base, color: '#94a3b8', fontStyle: 'italic' };
};

// CSS Structural Styling Paradigm mapping
const styles = {
  container: { padding: '30px', backgroundColor: '#f8fafc', minHeight: '100vh', fontFamily: '"Segoe UI", Roboto, sans-serif' },
  title: { margin: '0 0 6px 0', fontSize: '24px', color: '#0f172a', fontWeight: '700' },
  subtitle: { margin: 0, color: '#64748b', fontSize: '14px', maxWidth: '800px', lineHeight: '1.5' },
  pageGrid: { display: 'grid', gridTemplateColumns: '1.4fr 1fr', gap: '30px', marginTop: '30px', alignItems: 'start' },
  formCard: { backgroundColor: '#ffffff', borderRadius: '12px', border: '1px solid #e2e8f0', padding: '24px', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' },
  historyCard: { backgroundColor: '#ffffff', borderRadius: '12px', border: '1px solid #e2e8f0', padding: '24px', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' },
  sectionTitle: { margin: '0 0 4px 0', fontSize: '18px', color: '#0f172a', fontWeight: '600' },
  historyDisclaimer: { margin: '0 0 20px 0', fontSize: '13px', color: '#94a3b8' },
  formLayout: { display: 'flex', flexDirection: 'column', gap: '20px' },
  inputGroup: { display: 'flex', flexDirection: 'column', gap: '6px' },
  label: { fontSize: '13px', fontWeight: '600', color: '#475569' },
  input: { padding: '10px 14px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '14px', outline: 'none' },
  select: { padding: '10px 14px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '14px', backgroundColor: '#ffffff', outline: 'none' },
  textarea: { padding: '10px 14px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '14px', resize: 'vertical', outline: 'none', fontFamily: 'inherit' },
  radioGroup: { display: 'flex', gap: '12px', flexWrap: 'wrap' },
  radioLabel: { display: 'flex', alignItems: 'center', gap: '6px', color: '#475569', fontSize: '14px', cursor: 'pointer' },
  radioInput: { margin: 0 },
  submitBtn: { padding: '12px 16px', border: 'none', borderRadius: '6px', backgroundColor: '#2563eb', color: '#ffffff', fontSize: '14px', fontWeight: '600', cursor: 'pointer' },
  successNotification: { margin: '16px 0', padding: '12px', borderRadius: '6px', backgroundColor: '#dcfce7', color: '#15803d', fontSize: '14px', fontWeight: '600' },
  historyTimeline: { display: 'flex', flexDirection: 'column', gap: '12px' },
  timelineItem: { padding: '16px', border: '1px solid #e2e8f0', borderRadius: '8px', backgroundColor: '#f8fafc' },
  timelineHeader: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' },
  orderId: { color: '#64748b', fontFamily: 'monospace', fontSize: '13px', fontWeight: '700' },
  timelineBody: { display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '12px' },
  orderDetail: { margin: 0, color: '#0f172a', fontSize: '14px' },
  orderDate: { margin: 0, color: '#94a3b8', fontSize: '12px', whiteSpace: 'nowrap' },
  timelineFooter: { marginTop: '10px', paddingTop: '10px', borderTop: '1px solid #e2e8f0' }
};

export default LinenRequestForm;
