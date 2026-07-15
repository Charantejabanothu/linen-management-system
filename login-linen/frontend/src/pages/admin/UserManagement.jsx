import { useState } from 'react';

const UserManagement = () => {
  // 1. Initial Mock State for Registered Employees/Users
  const [users, setUsers] = useState([
    { id: 'EMP-501', name: 'Sarah Jenkins', role: 'Staff (Ward Manager)', email: 's.jenkins@hospital.com', assignedDept: 'ICU - Ward A', status: 'Active' },
    { id: 'EMP-502', name: 'Michael Chang', role: 'Staff (Housekeeping)', email: 'm.chang@hospital.com', assignedDept: 'General Ward B', status: 'Active' },
    { id: 'EMP-503', name: 'David Ross', role: 'Laundry Operator', email: 'd.ross@laundrypartner.com', assignedDept: 'Central Laundry Store', status: 'Active' },
    { id: 'EMP-504', name: 'Elena Rostova', role: 'System Admin', email: 'e.rostova@hospital.com', assignedDept: 'IT Operations', status: 'Active' },
    { id: 'EMP-505', name: 'James K. Note', role: 'Staff (Nurse)', email: 'j.note@hospital.com', assignedDept: 'Emergency Room', status: 'Suspended' },
  ]);

  // 2. State for controlling the Input Form Layout
  const [showForm, setShowForm] = useState(false);
  const [newUser, setNewUser] = useState({ name: '', role: 'Staff (Ward Manager)', email: '', assignedDept: '' });
  const [searchTerm, setSearchTerm] = useState('');

  // 3. Action Handlers
  const handleToggleStatus = (id) => {
    setUsers(prevUsers =>
      prevUsers.map(user => {
        if (user.id === id) {
          return { ...user, status: user.status === 'Active' ? 'Suspended' : 'Active' };
        }
        return user;
      })
    );
  };

  const handleInputChange = (e) => {
    setNewUser({ ...newUser, [e.target.name]: e.target.value });
  };

  const handleCreateUser = (e) => {
    e.preventDefault();
    const createdUser = {
      id: `EMP-${Math.floor(100 + Math.random() * 900)}`, // Generates a random unique ID
      ...newUser,
      status: 'Active'
    };
    setUsers([createdUser, ...users]);
    setNewUser({ name: '', role: 'Staff (Ward Manager)', email: '', assignedDept: '' }); // Reset Form
    setShowForm(false); // Close Modal banner
  };

  // 4. Client Search Logic Filter
  const filteredUsers = users.filter(user => 
    user.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    user.id.toLowerCase().includes(searchTerm.toLowerCase()) ||
    user.assignedDept.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div style={styles.container}>
      {/* Upper Descriptive Segment */}
      <div style={styles.headerRow}>
        <div>
          <h2 style={styles.title}>System User Management</h2>
          <p style={styles.subtitle}>Provision new staff identities, allocate operational departments, and manage access parameters.</p>
        </div>
        <button onClick={() => setShowForm(!showForm)} style={styles.primaryAddBtn}>
          {showForm ? '✕ Close Form Panel' : '👤 Provision New Account'}
        </button>
      </div>

      {/* 2. DYNAMIC INPUT CONDITIONAL PROVISIONING MODULE */}
      {showForm && (
        <div style={styles.formCard}>
          <h3 style={styles.formTitle}>Account Provisioning Matrix</h3>
          <form onSubmit={handleCreateUser} style={styles.formGrid}>
            <div style={styles.inputGroup}>
              <label style={styles.label}>Full Legal Name</label>
              <input type="text" name="name" required value={newUser.name} onChange={handleInputChange} placeholder="e.g. Dr. Alex Mercer" style={styles.input} />
            </div>

            <div style={styles.inputGroup}>
              <label style={styles.label}>Corporate Email Address</label>
              <input type="email" name="email" required value={newUser.email} onChange={handleInputChange} placeholder="username@domain.com" style={styles.input} />
            </div>

            <div style={styles.inputGroup}>
              <label style={styles.label}>System Access Role</label>
              <select name="role" value={newUser.role} onChange={handleInputChange} style={styles.select}>
                <option value="Staff (Ward Manager)">Staff (Ward Manager)</option>
                <option value="Staff (Housekeeping)">Staff (Housekeeping)</option>
                <option value="Laundry Operator">Laundry Operator</option>
                <option value="System Admin">System Admin</option>
              </select>
            </div>

            <div style={styles.inputGroup}>
              <label style={styles.label}>Primary Assigned Department</label>
              <input type="text" name="assignedDept" required value={newUser.assignedDept} onChange={handleInputChange} placeholder="e.g. Neurology Ward C" style={styles.input} />
            </div>

            <button type="submit" style={styles.saveUserSubmitBtn}>Execute Account Creation</button>
          </form>
        </div>
      )}

      {/* Search Input Bar */}
      <div style={styles.searchBarContainer}>
        <input 
          type="text" 
          placeholder="🔍 Search users by operational ID, legal name, or assigned wing..." 
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          style={styles.searchInput}
        />
      </div>

      {/* 3. CONTROL LEDGER TABLE */}
      <div style={styles.tableCard}>
        <table style={styles.table}>
          <thead>
            <tr style={styles.tableHeadRow}>
              <th style={styles.th}>Employee ID</th>
              <th style={styles.th}>Full Name</th>
              <th style={styles.th}>Email Address</th>
              <th style={styles.th}>System Access Role</th>
              <th style={styles.th}>Assigned Ward / Dept</th>
              <th style={styles.th}>Access State</th>
              <th style={{ ...styles.th, textAlign: 'center' }}>Operational Toggles</th>
            </tr>
          </thead>
          <tbody>
            {filteredUsers.map((user, index) => (
              <tr key={user.id} style={index % 2 === 0 ? styles.tableRowEven : styles.tableRowOdd}>
                <td style={styles.tdId}>{user.id}</td>
                <td style={styles.tdBold}>{user.name}</td>
                <td style={styles.td}>{user.email}</td>
                <td style={styles.td}><span style={styles.roleTag}>{user.role}</span></td>
                <td style={styles.td}>{user.assignedDept}</td>
                <td style={styles.td}>
                  <span style={user.status === 'Active' ? styles.statusActive : styles.statusSuspended}>
                    {user.status}
                  </span>
                </td>
                <td style={styles.tdActions}>
                  <button 
                    onClick={() => handleToggleStatus(user.id)} 
                    style={{
                      ...styles.toggleBtn, 
                      backgroundColor: user.status === 'Active' ? '#fee2e2' : '#dcfce7',
                      color: user.status === 'Active' ? '#991b1b' : '#15803d'
                    }}
                  >
                    {user.status === 'Active' ? 'Suspend Access' : 'Re-Activate User'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

// Inline CSS Architectural Framework Objects
const styles = {
  container: { padding: '30px', backgroundColor: '#f8fafc', minHeight: '100vh', fontFamily: '"Segoe UI", Roboto, sans-serif' },
  headerRow: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' },
  title: { margin: '0 0 6px 0', fontSize: '24px', color: '#0f172a', fontWeight: '700' },
  subtitle: { margin: 0, color: '#64748b', fontSize: '14px', maxWidth: '700px' },
  primaryAddBtn: { backgroundColor: '#2563eb', color: '#ffffff', border: 'none', padding: '12px 20px', borderRadius: '6px', fontWeight: '600', cursor: 'pointer', transition: '0.2s' },
  formCard: { backgroundColor: '#ffffff', borderRadius: '10px', border: '1px solid #e2e8f0', padding: '24px', marginBottom: '24px', boxShadow: '0 4px 6px -1px rgba(0,0,0,0.05)' },
  formTitle: { margin: '0 0 16px 0', fontSize: '16px', color: '#0f172a', fontWeight: '600' },
  formGrid: { display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '16px', alignItems: 'end' },
  inputGroup: { display: 'flex', flexDirection: 'column', gap: '6px' },
  label: { fontSize: '13px', fontWeight: '600', color: '#475569' },
  input: { padding: '10px 14px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '14px', outline: 'none' },
  select: { padding: '10px 14px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '14px', backgroundColor: '#ffffff', outline: 'none' },
  saveUserSubmitBtn: { gridColumn: 'span 2', padding: '12px', backgroundColor: '#0f172a', color: '#ffffff', border: 'none', borderRadius: '6px', fontWeight: '600', cursor: 'pointer', marginTop: '10px' },
  searchBarContainer: { marginBottom: '20px' },
  searchInput: { padding: '12px 16px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '14px', width: '100%', maxWidth: '450px', outline: 'none', backgroundColor: '#ffffff' },
  tableCard: { backgroundColor: '#ffffff', borderRadius: '10px', border: '1px solid #e2e8f0', overflow: 'hidden', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' },
  table: { width: '100%', borderCollapse: 'collapse', textAlign: 'left' },
  tableHeadRow: { backgroundColor: '#f1f5f9', borderBottom: '2px solid #e2e8f0' },
  th: { padding: '14px 18px', fontSize: '13px', fontWeight: '600', color: '#475569' },
  td: { padding: '14px 18px', fontSize: '14px', color: '#334155', borderBottom: '1px solid #f1f5f9' },
  tdId: { padding: '14px 18px', fontSize: '14px', color: '#64748b', fontFamily: 'monospace', fontWeight: '600', borderBottom: '1px solid #f1f5f9' },
  tdBold: { padding: '14px 18px', fontSize: '14px', color: '#0f172a', fontWeight: '600', borderBottom: '1px solid #f1f5f9' },
  roleTag: { backgroundColor: '#f1f5f9', color: '#475569', padding: '2px 8px', borderRadius: '4px', fontSize: '13px', fontWeight: '500' },
  statusActive: { padding: '4px 8px', borderRadius: '4px', fontSize: '12px', fontWeight: '600', backgroundColor: '#dcfce7', color: '#15803d' },
  statusSuspended: { padding: '4px 8px', borderRadius: '4px', fontSize: '12px', fontWeight: '600', backgroundColor: '#fee2e2', color: '#b91c1c' },
  tdActions: { padding: '10px 18px', borderBottom: '1px solid #f1f5f9', textAlign: 'center' },
  toggleBtn: { padding: '6px 12px', border: 'none', borderRadius: '4px', fontSize: '12px', fontWeight: '600', cursor: 'pointer' },
  tableRowEven: { backgroundColor: '#ffffff' },
  tableRowOdd: { backgroundColor: '#f8fafc' }
};

export default UserManagement;
