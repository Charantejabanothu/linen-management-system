import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

const UserDashboard = () => {
  const navigate = useNavigate();
  
  // Retrieve the custom User ID logged in from local storage
  const userId = localStorage.getItem('userId') || 'Staff User';
  const userDept = 'General Ward Floor 3'; // Mocked current user location context

  // 1. Department-Specific Linen Stock Counts
  const [localStock] = useState({
    cleanAvailable: 142,
    awaitingCollection: 38,
    outAtLaundry: 45
  });

  // 2. Local Live Status Grid for specific inventory items allocated here
  const [currentAllocations] = useState([
    { type: 'Bed Sheets (Twin)', clean: 65, soiled: 12, standardQuota: 80 },
    { type: 'Pillow Cases', clean: 50, soiled: 15, standardQuota: 60 },
    { type: 'Surgical Gowns', clean: 12, soiled: 8, standardQuota: 25 },
    { type: 'Bath Towels', clean: 15, soiled: 3, standardQuota: 20 },
  ]);

  const handleLogout = () => {
    localStorage.clear();
    navigate('/login');
  };

  return (
    <div style={styles.dashboardContainer}>
      
      {/* 1. TOP RESPONSIVE HEADER BLOCK */}
      <header style={styles.headerBar}>
        <div>
          <h1 style={styles.mainTitle}>Ward Linen Desk</h1>
          <p style={styles.subTitle}>Station Hub: <strong>{userDept}</strong> | Logged in as: <code>{userId}</code></p>
        </div>
        <button onClick={handleLogout} style={styles.logoutBtn}>Sign Out</button>
      </header>

      {/* 2. OPERATIONAL QUICK ACTIONS ROW */}
      <section style={styles.actionSection}>
        <h3 style={styles.sectionTitle}>Quick Desk Operations</h3>
        <div style={styles.actionGrid}>
          <button onClick={() => navigate('/user/request')} style={{...styles.actionCard, backgroundColor: '#2563eb'}}>
            <span style={styles.actionIcon}>➕</span>
            <div style={styles.actionTextContainer}>
              <span style={styles.actionBtnTitle}>Request Clean Linen</span>
              <span style={styles.actionBtnDesc}>Create a store room distribution ticket</span>
            </div>
          </button>

          <button onClick={() => alert('Feature incoming: Scan QR code on soiled laundry bag')} style={{...styles.actionCard, backgroundColor: '#0f172a'}}>
            <span style={styles.actionIcon}>🧺</span>
            <div style={styles.actionTextContainer}>
              <span style={styles.actionBtnTitle}>Log Soiled Collection</span>
              <span style={styles.actionBtnDesc}>Bundle dirty items for laundry dispatch</span>
            </div>
          </button>
        </div>
      </section>

      {/* 3. CURRENT VOLUME METRICS */}
      <section style={styles.metricsRow}>
        <div style={{...styles.metricCard, borderLeftColor: '#16a34a'}}>
          <p style={styles.metricLabel}>Ready-to-Use Clean Stock</p>
          <h2 style={{...styles.metricValue, color: '#16a34a'}}>{localStock.cleanAvailable} <span style={styles.unitText}>pcs</span></h2>
        </div>
        <div style={{...styles.metricCard, borderLeftColor: '#d97706'}}>
          <p style={styles.metricLabel}>Dirty Linen in Bin</p>
          <h2 style={{...styles.metricValue, color: '#d97706'}}>{localStock.awaitingCollection} <span style={styles.unitText}>pcs</span></h2>
        </div>
        <div style={{...styles.metricCard, borderLeftColor: '#2563eb'}}>
          <p style={styles.metricLabel}>Dispatched to Laundry Loop</p>
          <h2 style={{...styles.metricValue, color: '#2563eb'}}>{localStock.outAtLaundry} <span style={styles.unitText}>pcs</span></h2>
        </div>
      </section>

      {/* 4. DETAILS LEDGER VIEW */}
      <section style={styles.inventorySection}>
        <h3 style={styles.sectionTitle}>On-Hand Category Quota Matrix</h3>
        <div style={styles.tableCard}>
          <table style={styles.table}>
            <thead>
              <tr style={styles.tableHeadRow}>
                <th style={styles.th}>Linen Category</th>
                <th style={styles.th}>Clean Available</th>
                <th style={styles.th}>Soiled In-Ward</th>
                <th style={styles.th}>Target Quota</th>
                <th style={styles.th}>Replenishment Status</th>
              </tr>
            </thead>
            <tbody>
              {currentAllocations.map((item, index) => {
                const isShortage = item.clean < (item.standardQuota * 0.3); // Alert if clean stock is under 30% of standard quota

                return (
                  <tr key={item.type} style={index % 2 === 0 ? styles.tableRowEven : styles.tableRowOdd}>
                    <td style={styles.tdBold}>{item.type}</td>
                    <td style={{...styles.td, color: isShortage ? '#dc2626' : '#1e293b', fontWeight: isShortage ? '700' : '500'}}>{item.clean} units</td>
                    <td style={styles.td}>{item.soiled} units</td>
                    <td style={styles.td}>{item.standardQuota} units</td>
                    <td style={styles.td}>
                      {isShortage ? (
                        <span style={styles.alertBadge}>⚠️ Critical Shortage</span>
                      ) : (
                        <span style={styles.stableBadge}>✓ Stable Supply</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

    </div>
  );
};

// CSS Configuration Blueprint Styles Object
const styles = {
  dashboardContainer: { padding: '40px', backgroundColor: '#f8fafc', minHeight: '100vh', fontFamily: '"Segoe UI", Roboto, sans-serif' },
  headerBar: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #e2e8f0', paddingBottom: '20px', marginBottom: '30px' },
  mainTitle: { margin: '0 0 4px 0', fontSize: '26px', color: '#0f172a', fontWeight: '700' },
  subTitle: { margin: 0, color: '#64748b', fontSize: '14px' },
  logoutBtn: { backgroundColor: '#f1f5f9', border: '1px solid #cbd5e1', color: '#475569', padding: '8px 16px', borderRadius: '6px', cursor: 'pointer', fontWeight: '600', transition: '0.2s' },
  
  sectionTitle: { margin: '0 0 14px 0', fontSize: '16px', color: '#475569', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '0.5px' },
  actionSection: { marginBottom: '35px' },
  actionGrid: { display: 'flex', gap: '20px' },
  actionCard: { flex: 1, display: 'flex', alignItems: 'center', gap: '16px', padding: '20px', borderRadius: '10px', border: 'none', cursor: 'pointer', color: '#ffffff', textAlign: 'left', boxShadow: '0 4px 6px -1px rgba(0,0,0,0.05)', transition: 'transform 0.2s' },
  actionIcon: { fontSize: '28px', backgroundColor: 'rgba(255,255,255,0.15)', padding: '10px', borderRadius: '8px' },
  actionTextContainer: { display: 'flex', flexDirection: 'column', gap: '2px' },
  actionBtnTitle: { fontSize: '16px', fontWeight: '600' },
  actionBtnDesc: { fontSize: '12px', opacity: 0.8 },

  metricsRow: { display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '24px', marginBottom: '40px' },
  metricCard: { backgroundColor: '#ffffff', padding: '24px', borderRadius: '8px', borderLeft: '5px solid #cbd5e1', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' },
  metricLabel: { margin: '0 0 6px 0', fontSize: '14px', color: '#64748b', fontWeight: '500' },
  metricValue: { margin: 0, fontSize: '32px', fontWeight: '700' },
  unitText: { fontSize: '16px', fontWeight: '400', color: '#64748b' },

  inventorySection: { marginTop: '10px' },
  tableCard: { backgroundColor: '#ffffff', borderRadius: '10px', border: '1px solid #e2e8f0', overflow: 'hidden', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' },
  table: { width: '100%', borderCollapse: 'collapse', textAlign: 'left' },
  tableHeadRow: { backgroundColor: '#f1f5f9', borderBottom: '2px solid #e2e8f0' },
  th: { padding: '14px 18px', fontSize: '13px', fontWeight: '600', color: '#475569' },
  td: { padding: '14px 18px', fontSize: '14px', color: '#475569', borderBottom: '1px solid #f1f5f9' },
  tdBold: { padding: '14px 18px', fontSize: '14px', color: '#0f172a', fontWeight: '600', borderBottom: '1px solid #f1f5f9' },
  tableRowEven: { backgroundColor: '#ffffff' },
  tableRowOdd: { backgroundColor: '#f8fafc' },
  alertBadge: { backgroundColor: '#fee2e2', color: '#b91c1c', padding: '4px 8px', borderRadius: '4px', fontSize: '12px', fontWeight: '600' },
  stableBadge: { backgroundColor: '#dcfce7', color: '#15803d', padding: '4px 8px', borderRadius: '4px', fontSize: '12px', fontWeight: '600' }
};

export default UserDashboard;