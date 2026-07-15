import { useState } from 'react';

const ViewStock = () => {
  // 1. Core State Array representing central safety reserve balances
  const [stockLedger, setStockLedger] = useState([
    { id: 'L-101', type: 'Bed Sheets (Twin)', inStore: 420, inLaundryLoop: 180, safetyMin: 150 },
    { id: 'L-102', type: 'Bed Sheets (King)', inStore: 190, inLaundryLoop: 60, safetyMin: 100 },
    { id: 'L-103', type: 'Surgical Gowns', inStore: 85, inLaundryLoop: 210, safetyMin: 120 },
    { id: 'L-104', type: 'Pillow Cases', inStore: 600, inLaundryLoop: 250, safetyMin: 200 },
    { id: 'L-105', type: 'Bath Towels', inStore: 310, inLaundryLoop: 90, safetyMin: 100 },
  ]);

  // States to manage physical stock adjustment operations
  const [selectedItem, setSelectedItem] = useState(null);
  const [adjustmentValue, setAdjustmentValue] = useState('');
  const [adjustmentType, setAdjustmentType] = useState('add');

  // Compute live cumulative operation indicators
  const totalCleanInStore = stockLedger.reduce((sum, item) => sum + item.inStore, 0);
  const totalCirculatingLoop = stockLedger.reduce((sum, item) => sum + item.inStore + item.inLaundryLoop, 0);

  // 2. Adjust central count levels (Simulating audit stock takes)
  const openAdjustmentModal = (item) => {
    setSelectedItem(item);
    setAdjustmentValue('');
  };

  const handleApplyAdjustment = (e) => {
    e.preventDefault();
    if (!adjustmentValue || isNaN(adjustmentValue)) return;

    const changeAmount = parseInt(adjustmentValue, 10);
    
    setStockLedger(stockLedger.map((item) => {
      if (item.id !== selectedItem.id) return item;
      
      const updatedStore = adjustmentType === 'add' 
        ? item.inStore + changeAmount 
        : Math.max(0, item.inStore - changeAmount);
        
      return { ...item, inStore: updatedStore };
    }));

    setSelectedItem(null);
  };

  return (
    <div style={styles.container}>
      
      {/* HEADER SECTION */}
      <div style={styles.headerRow}>
        <div>
          <h2 style={styles.title}>Central Inventory Ledger</h2>
          <p style={styles.subtitle}>Real-time monitoring of clean shelf reserves and circulating linen pipelines.</p>
        </div>
      </div>

      {/* RECONCILIATION SUMMARY SCOREBOARD */}
      <div style={styles.metricsGrid}>
        <div style={styles.metricCard}>
          <span style={styles.metricIcon}>🏢</span>
          <div>
            <p style={styles.metricLabel}>Total Shelf Stock (Clean)</p>
            <h3 style={styles.metricValue}>{totalCleanInStore} <span style={styles.unit}>units</span></h3>
          </div>
        </div>
        <div style={styles.metricCard}>
          <span style={styles.metricIcon}>🔄</span>
          <div>
            <p style={styles.metricLabel}>Total Fleet Asset Circulation</p>
            <h3 style={{...styles.metricValue, color: '#0f172a'}}>{totalCirculatingLoop} <span style={styles.unit}>units</span></h3>
          </div>
        </div>
      </div>

      {/* CORE STOCK VIEW AND MANAGEMENT MODULE */}
      <div style={styles.tableCard}>
        <div style={styles.tableHeaderBar}>
          <h4 style={styles.tableCardTitle}>Linen Stock Allocations</h4>
          <span style={styles.liveTag}>● Live System View</span>
        </div>
        
        <table style={styles.table}>
          <thead>
            <tr style={styles.thRow}>
              <th style={styles.th}>Asset ID</th>
              <th style={styles.th}>Linen Category</th>
              <th style={styles.th}>Available Shelf Stock</th>
              <th style={styles.th}>In Laundry / Transit</th>
              <th style={styles.th}>Safety Threshold</th>
              <th style={styles.th}>Status Assessment</th>
              <th style={styles.thRight}>Action</th>
            </tr>
          </thead>
          <tbody>
            {stockLedger.map((item) => {
              const isLowStock = item.inStore <= item.safetyMin;

              return (
                <tr key={item.id} style={styles.tr}>
                  <td style={styles.idCell}>{item.id}</td>
                  <td style={styles.nameCell}>{item.type}</td>
                  <td style={{...styles.td, fontWeight: '600', color: isLowStock ? '#dc2626' : '#0f172a'}}>
                    {item.inStore} units
                  </td>
                  <td style={styles.td}>{item.inLaundryLoop} units</td>
                  <td style={styles.tdDim}>{item.safetyMin} units</td>
                  <td style={styles.td}>
                    {isLowStock ? (
                      <span style={styles.alertBadge}>⚠️ Low Stock Trigger</span>
                    ) : (
                      <span style={styles.healthyBadge}>✓ Stock Level Optimum</span>
                    )}
                  </td>
                  <td style={styles.tdRight}>
                    <button onClick={() => openAdjustmentModal(item)} style={styles.actionBtn}>
                      Audit Log
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* ADJUSTMENT MODAL OVERLAY FRAME */}
      {selectedItem && (
        <div style={styles.modalOverlay}>
          <div style={styles.modalCard}>
            <h3 style={styles.modalTitle}>Manual Stock Audit Take</h3>
            <p style={styles.modalSubtitle}>Modifying inventory for: <strong>{selectedItem.type}</strong></p>
            
            <form onSubmit={handleApplyAdjustment} style={styles.formLayout}>
              <div style={styles.inputGroup}>
                <label style={styles.label}>Adjustment Directive</label>
                <select 
                  value={adjustmentType} 
                  onChange={(e) => setAdjustmentType(e.target.value)} 
                  style={styles.select}
                >
                  <option value="add">Add Received Shipments (+)</option>
                  <option value="subtract">Subtract Disposed / Damaged (-)</option>
                </select>
              </div>

              <div style={styles.inputGroup}>
                <label style={styles.label}>Quantity Delta (Units)</label>
                <input 
                  type="number" 
                  min="1" 
                  required 
                  placeholder="e.g., 25"
                  value={adjustmentValue} 
                  onChange={(e) => setAdjustmentValue(e.target.value)} 
                  style={styles.input}
                />
              </div>

              <div style={styles.modalActions}>
                <button type="button" onClick={() => setSelectedItem(null)} style={styles.cancelBtn}>
                  Discard Changes
                </button>
                <button type="submit" style={styles.saveBtn}>
                  Save Reconciliation
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
};

// Advanced styling specifications map object
const styles = {
  container: { padding: '30px', backgroundColor: '#f8fafc', minHeight: '100vh', fontFamily: '"Segoe UI", Roboto, sans-serif' },
  headerRow: { marginBottom: '24px' },
  title: { margin: '0 0 6px 0', fontSize: '24px', color: '#0f172a', fontWeight: '700' },
  subtitle: { margin: 0, color: '#64748b', fontSize: '14px' },
  
  metricsGrid: { display: 'flex', gap: '20px', marginBottom: '30px' },
  metricCard: { flex: 1, backgroundColor: '#ffffff', borderRadius: '10px', padding: '20px', border: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', gap: '16px', boxShadow: '0 1px 3px rgba(0,0,0,0.02)' },
  metricIcon: { fontSize: '24px', backgroundColor: '#f1f5f9', padding: '12px', borderRadius: '8px' },
  metricLabel: { margin: '0 0 4px 0', fontSize: '13px', color: '#64748b', fontWeight: '500' },
  metricValue: { margin: 0, fontSize: '24px', fontWeight: '700', color: '#16a34a' },
  unit: { fontSize: '14px', fontWeight: '400', color: '#64748b' },

  tableCard: { backgroundColor: '#ffffff', borderRadius: '12px', border: '1px solid #e2e8f0', boxShadow: '0 1px 3px rgba(0,0,0,0.04)', overflow: 'hidden' },
  tableHeaderBar: { padding: '18px 24px', borderBottom: '1px solid #f1f5f9', display: 'flex', justifyContent: 'space-between', alignItems: 'center' },
  tableCardTitle: { margin: 0, fontSize: '16px', fontWeight: '600', color: '#1e293b' },
  liveTag: { fontSize: '12px', color: '#2563eb', fontWeight: '600', backgroundColor: '#eff6ff', padding: '4px 8px', borderRadius: '12px' },
  
  table: { width: '100%', borderCollapse: 'collapse', textAlign: 'left' },
  thRow: { backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0' },
  th: { padding: '14px 20px', fontSize: '13px', fontWeight: '600', color: '#475569' },
  thRight: { padding: '14px 20px', fontSize: '13px', fontWeight: '600', color: '#475569', textAlign: 'right' },
  tr: { borderBottom: '1px solid #f1f5f9', transition: 'background-color 0.15s' },
  idCell: { padding: '14px 20px', fontSize: '13px', fontFamily: 'monospace', color: '#64748b', fontWeight: '600' },
  nameCell: { padding: '14px 20px', fontSize: '14px', color: '#0f172a', fontWeight: '600' },
  td: { padding: '14px 20px', fontSize: '14px', color: '#334155' },
  tdDim: { padding: '14px 20px', fontSize: '14px', color: '#94a3b8' },
  tdRight: { padding: '14px 20px', textAlign: 'right' },
  
  alertBadge: { backgroundColor: '#fee2e2', color: '#b91c1c', padding: '4px 8px', borderRadius: '4px', fontSize: '12px', fontWeight: '600' },
  healthyBadge: { backgroundColor: '#dcfce7', color: '#15803d', padding: '4px 8px', borderRadius: '4px', fontSize: '12px', fontWeight: '600' },
  actionBtn: { backgroundColor: '#ffffff', border: '1px solid #cbd5e1', color: '#475569', padding: '6px 12px', borderRadius: '4px', cursor: 'pointer', fontSize: '13px', fontWeight: '500' },

  // MODAL STYLING CONFIG
  modalOverlay: { position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(15, 23, 42, 0.4)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 100 },
  modalCard: { backgroundColor: '#ffffff', padding: '24px', borderRadius: '10px', width: '100%', maxWidth: '420px', boxShadow: '0 20px 25px -5px rgba(0,0,0,0.1)' },
  modalTitle: { margin: '0 0 4px 0', fontSize: '18px', color: '#0f172a' },
  modalSubtitle: { margin: '0 0 20px 0', fontSize: '13px', color: '#64748b' },
  formLayout: { display: 'flex', flexDirection: 'column', gap: '16px' },
  inputGroup: { display: 'flex', flexDirection: 'column', gap: '6px' },
  label: { fontSize: '12px', fontWeight: '600', color: '#475569' },
  select: { padding: '10px', borderRadius: '6px', border: '1px solid #cbd5e1', outline: 'none', backgroundColor: '#ffffff', fontSize: '14px' },
  input: { padding: '10px', borderRadius: '6px', border: '1px solid #cbd5e1', outline: 'none', fontSize: '14px' },
  modalActions: { display: 'flex', justifyContent: 'flex-end', gap: '12px', marginTop: '10px' },
  cancelBtn: { padding: '8px 14px', border: '1px solid #cbd5e1', backgroundColor: '#ffffff', color: '#475569', borderRadius: '6px', cursor: 'pointer', fontSize: '14px' },
  saveBtn: { padding: '8px 14px', border: 'none', backgroundColor: '#2563eb', color: '#ffffff', borderRadius: '6px', cursor: 'pointer', fontSize: '14px', fontWeight: '600' }
};

export default ViewStock;
