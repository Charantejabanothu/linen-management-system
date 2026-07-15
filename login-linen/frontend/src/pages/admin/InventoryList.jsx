import { useState } from 'react';

const InventoryList = () => {
  // 1. Initial Mock Data representing individual linen assets or tracked bundles
  const [inventory, setInventory] = useState([
    { id: 'LN-001', type: 'Bed Sheet (Twin)', department: 'ICU - Ward A', status: 'Clean', washes: 12, lastUpdated: 'Today, 09:30 AM' },
    { id: 'LN-002', type: 'Surgical Gown', department: 'OT - Room 2', status: 'Soiled', washes: 24, lastUpdated: 'Yesterday' },
    { id: 'LN-003', type: 'Pillow Case', department: 'Central Store', status: 'In Laundry', washes: 5, lastUpdated: 'Today, 07:15 AM' },
    { id: 'LN-004', type: 'Bath Towel', department: 'Emergency Room', status: 'Clean', washes: 41, lastUpdated: 'Today, 11:00 AM' },
    { id: 'LN-005', type: 'Bed Sheet (King)', department: 'General Ward B', status: 'Condemned', washes: 102, lastUpdated: '2 days ago' },
    { id: 'LN-006', type: 'Surgical Gown', department: 'Central Store', status: 'Clean', washes: 1, lastUpdated: 'Just Now' },
  ]);

  // 2. Filter States
  const [statusFilter, setStatusFilter] = useState('All');
  const [searchTerm, setSearchTerm] = useState('');

  // 3. Action Handler to simulate moving linen through its lifecycle
  const handleStatusChange = (id, newStatus) => {
    setInventory(prevInventory =>
      prevInventory.map(item => {
        if (item.id === id) {
          // If moving to laundry, automatically increment wash count as an example
          const updatedWashes = newStatus === 'In Laundry' ? item.washes + 1 : item.washes;
          return { 
            ...item, 
            status: newStatus, 
            washes: updatedWashes,
            lastUpdated: 'Just Now',
            // If returning to store or laundry, clear current ward assignment safely
            department: newStatus === 'In Laundry' || newStatus === 'Clean' && item.department.includes('Ward') ? 'Central Store' : item.department
          };
        }
        return item;
      })
    );
  };

  // 4. Filtering Logic
  const filteredInventory = inventory.filter(item => {
    const matchesStatus = statusFilter === 'All' || item.status === statusFilter;
    const matchesSearch = item.type.toLowerCase().includes(searchTerm.toLowerCase()) || 
                          item.id.toLowerCase().includes(searchTerm.toLowerCase()) ||
                          item.department.toLowerCase().includes(searchTerm.toLowerCase());
    return matchesStatus && matchesSearch;
  });

  return (
    <div style={styles.container}>
      {/* Upper Control Bar */}
      <div style={styles.headerContainer}>
        <div>
          <h2 style={styles.title}>Master Linen Inventory</h2>
          <p style={styles.subtitle}>Track, filter, and manage individual linen item lifecycles.</p>
        </div>
      </div>

      {/* Filter and Search Panel */}
      <div style={styles.filterBar}>
        <input 
          type="text" 
          placeholder="🔍 Search by Item ID, Type, or Ward..." 
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          style={styles.searchInput}
        />
        
        <div style={styles.filterGroup}>
          <span style={styles.filterLabel}>Filter Status:</span>
          {['All', 'Clean', 'Soiled', 'In Laundry', 'Condemned'].map((status) => (
            <button
              key={status}
              onClick={() => setStatusFilter(status)}
              style={{
                ...styles.filterTab,
                ...(statusFilter === status ? styles.activeFilterTab : {})
              }}
            >
              {status}
            </button>
          ))}
        </div>
      </div>

      {/* Main Ledger Table */}
      <div style={styles.tableCard}>
        <table style={styles.table}>
          <thead>
            <tr style={styles.tableHeadRow}>
              <th style={styles.th}>Linen ID</th>
              <th style={styles.th}>Asset Type</th>
              <th style={styles.th}>Current Location</th>
              <th style={styles.th}>Wash Count</th>
              <th style={styles.th}>Status</th>
              <th style={styles.th}>Last Logged</th>
              <th style={{ ...styles.th, textAlign: 'center' }}>Quick Actions</th>
            </tr>
          </thead>
          <tbody>
            {filteredInventory.length > 0 ? (
              filteredInventory.map((item, index) => (
                <tr key={item.id} style={index % 2 === 0 ? styles.tableRowEven : styles.tableRowOdd}>
                  <td style={styles.tdId}>{item.id}</td>
                  <td style={styles.tdBold}>{item.type}</td>
                  <td style={styles.td}>{item.department}</td>
                  <td style={styles.td}>
                    <span style={item.washes >= 80 ? styles.washWarning : {}}>
                      {item.washes} / 100
                    </span>
                  </td>
                  <td style={styles.td}>
                    <span style={getStatusBadgeStyle(item.status)}>
                      {item.status}
                    </span>
                  </td>
                  <td style={styles.tdTime}>{item.lastUpdated}</td>
                  <td style={styles.tdActions}>
                    {item.status === 'Clean' && (
                      <button onClick={() => handleStatusChange(item.id, 'Soiled')} style={{...styles.actionBtn, backgroundColor: '#fef3c7', color: '#d97706'}}>Mark Soiled</button>
                    )}
                    {item.status === 'Soiled' && (
                      <button onClick={() => handleStatusChange(item.id, 'In Laundry')} style={{...styles.actionBtn, backgroundColor: '#dbeafe', color: '#2563eb'}}>Send to Laundry</button>
                    )}
                    {item.status === 'In Laundry' && (
                      <button onClick={() => handleStatusChange(item.id, 'Clean')} style={{...styles.actionBtn, backgroundColor: '#dcfce7', color: '#16a34a'}}>Receive Clean</button>
                    )}
                    {item.status !== 'Condemned' && item.washes > 50 && (
                      <button onClick={() => handleStatusChange(item.id, 'Condemned')} style={{...styles.actionBtn, backgroundColor: '#fee2e2', color: '#dc2626'}}>Condemn</button>
                    )}
                    {item.status === 'Condemned' && (
                      <span style={{fontSize: '12px', color: '#94a3b8', fontStyle: 'italic'}}>Out of Service</span>
                    )}
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan="7" style={styles.noResults}>No matching linen items found matching your filters.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

// Logic to style structural status pills dynamically
const getStatusBadgeStyle = (status) => {
  const base = { padding: '4px 10px', borderRadius: '12px', fontSize: '12px', fontWeight: '600', display: 'inline-block' };
  switch (status) {
    case 'Clean': return { ...base, backgroundColor: '#dcfce7', color: '#15803d' };
    case 'Soiled': return { ...base, backgroundColor: '#fef3c7', color: '#b45309' };
    case 'In Laundry': return { ...base, backgroundColor: '#eff6ff', color: '#1d4ed8' };
    case 'Condemned': return { ...base, backgroundColor: '#fee2e2', color: '#b91c1c' };
    default: return base;
  }
};

// Modular Inline Layout Engine Styles
const styles = {
  container: { padding: '30px', backgroundColor: '#f8fafc', minHeight: '100vh', fontFamily: '"Segoe UI", Roboto, sans-serif' },
  headerContainer: { marginBottom: '24px' },
  title: { margin: '0 0 6px 0', fontSize: '24px', color: '#0f172a', fontWeight: '700' },
  subtitle: { margin: 0, color: '#64748b', fontSize: '14px' },
  filterBar: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#ffffff', padding: '16px', borderRadius: '8px', border: '1px solid #e2e8f0', marginBottom: '20px', gap: '20px', flexWrap: 'wrap' },
  searchInput: { padding: '10px 16px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '14px', width: '320px', outline: 'none' },
  filterGroup: { display: 'flex', alignItems: 'center', gap: '8px' },
  filterLabel: { fontSize: '14px', color: '#64748b', fontWeight: '500', marginRight: '8px' },
  filterTab: { padding: '8px 14px', border: '1px solid #e2e8f0', backgroundColor: '#ffffff', borderRadius: '6px', cursor: 'pointer', fontSize: '13px', fontWeight: '500', color: '#475569', transition: 'all 0.2s' },
  activeFilterTab: { backgroundColor: '#0f172a', color: '#ffffff', borderColor: '#0f172a' },
  tableCard: { backgroundColor: '#ffffff', borderRadius: '10px', border: '1px solid #e2e8f0', overflow: 'hidden', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' },
  table: { width: '100%', borderCollapse: 'collapse', textAlign: 'left' },
  tableHeadRow: { backgroundColor: '#f1f5f9', borderBottom: '2px solid #e2e8f0' },
  th: { padding: '14px 18px', fontSize: '13px', fontWeight: '600', color: '#475569' },
  td: { padding: '14px 18px', fontSize: '14px', color: '#334155', borderBottom: '1px solid #f1f5f9' },
  tdId: { padding: '14px 18px', fontSize: '14px', color: '#64748b', fontFamily: 'monospace', fontWeight: '600', borderBottom: '1px solid #f1f5f9' },
  tdBold: { padding: '14px 18px', fontSize: '14px', color: '#0f172a', fontWeight: '600', borderBottom: '1px solid #f1f5f9' },
  tdTime: { padding: '14px 18px', fontSize: '13px', color: '#94a3b8', borderBottom: '1px solid #f1f5f9' },
  tdActions: { padding: '14px 18px', borderBottom: '1px solid #f1f5f9', display: 'flex', gap: '8px', justifyContent: 'center', alignItems: 'center' },
  actionBtn: { padding: '6px 12px', border: 'none', borderRadius: '4px', fontSize: '12px', fontWeight: '600', cursor: 'pointer', transition: 'opacity 0.2s' },
  washWarning: { color: '#dc2626', fontWeight: 'bold', backgroundColor: '#fee2e2', padding: '2px 6px', borderRadius: '4px' },
  tableRowEven: { backgroundColor: '#ffffff' },
  tableRowOdd: { backgroundColor: '#f8fafc' },
  noResults: { padding: '30px', textAlign: 'center', color: '#94a3b8', fontSize: '14px' }
};

export default InventoryList;
