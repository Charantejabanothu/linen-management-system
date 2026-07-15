import type { LinenItem, LaundryBatch, StaffMember, SystemLog, StaffStatus, StaffRole } from './types';

// Raw legacy fixtures (kept intact)
const RAW_LINEN = [
  {
    id: 'linen-1',
    name: 'Ward Bed Sheets (Single)',
    category: 'Bedding',
    clean: 320,
    dirty: 65,
    inLaundry: 45,
    discarded: 12,
    optimal: 450
  },
  {
    id: 'linen-2',
    name: 'ICU Heavy-Duty Sheets',
    category: 'Bedding',
    clean: 110,
    dirty: 28,
    inLaundry: 32,
    discarded: 4,
    optimal: 180
  },
  {
    id: 'linen-3',
    name: 'Thermal Blankets',
    category: 'Bedding',
    clean: 85,
    dirty: 12,
    inLaundry: 15,
    discarded: 2,
    optimal: 120
  },
  {
    id: 'linen-4',
    name: 'Patient Gowns (Standard Unisex)',
    category: 'Apparel',
    clean: 240,
    dirty: 90,
    inLaundry: 60,
    discarded: 18,
    optimal: 400
  },
  {
    id: 'linen-5',
    name: 'Surgical Scrubs (Teal - M)',
    category: 'Apparel',
    clean: 145,
    dirty: 35,
    inLaundry: 25,
    discarded: 6,
    optimal: 220
  },
  {
    id: 'linen-6',
    name: 'Surgical Scrubs (Teal - L)',
    category: 'Apparel',
    clean: 120,
    dirty: 40,
    inLaundry: 30,
    discarded: 8,
    optimal: 200
  },
  {
    id: 'linen-7',
    name: 'Sterile OR Towels (Heavy)',
    category: 'Towels',
    clean: 180,
    dirty: 22,
    inLaundry: 18,
    discarded: 3,
    optimal: 250
  },
  {
    id: 'linen-8',
    name: 'Standard Pillowcases',
    category: 'Bedding',
    clean: 410,
    dirty: 80,
    inLaundry: 50,
    discarded: 15,
    optimal: 550
  }
];

const RAW_STAFF = [
  {
    id: 'staff-1',
    name: 'Elena Rostova',
    role: 'Supervisor',
    avatarColor: 'bg-blue-500 text-white',
    activeBatchId: null,
    batchesProcessedToday: 14,
    averageSpeedMinutes: 28,
    qualityRating: 99.2,
    status: 'active'
  },
  {
    id: 'staff-2',
    name: 'Marcus Brody',
    role: 'Operator',
    avatarColor: 'bg-blue-500 text-white',
    activeBatchId: 'batch-2',
    batchesProcessedToday: 9,
    averageSpeedMinutes: 34,
    qualityRating: 96.5,
    status: 'active'
  },
  {
    id: 'staff-3',
    name: 'Sarah Jenkins',
    role: 'Operator',
    avatarColor: 'bg-blue-500 text-white',
    activeBatchId: 'batch-1',
    batchesProcessedToday: 11,
    averageSpeedMinutes: 31,
    qualityRating: 98.0,
    status: 'active'
  },
  {
    id: 'staff-4',
    name: 'Kenji Sato',
    role: 'Transporter',
    avatarColor: 'bg-blue-500 text-white',
    activeBatchId: 'batch-3',
    batchesProcessedToday: 16,
    averageSpeedMinutes: 22,
    qualityRating: 94.8,
    status: 'active'
  },
  {
    id: 'staff-5',
    name: 'David Alvarez',
    role: 'Operator',
    avatarColor: 'bg-blue-500 text-white',
    activeBatchId: null,
    batchesProcessedToday: 8,
    averageSpeedMinutes: 38,
    qualityRating: 95.0,
    status: 'break'
  },
  {
    id: 'staff-6',
    name: 'Claire Vance',
    role: 'Transporter',
    avatarColor: 'bg-stone-500 text-white',
    activeBatchId: null,
    batchesProcessedToday: 12,
    averageSpeedMinutes: 25,
    qualityRating: 97.4,
    status: 'offline'
  }
];

const RAW_BATCHES = [
  {
    id: 'batch-1',
    batchNumber: 'B-201',
    linenType: 'Patient Gowns (Standard Unisex)',
    quantity: 40,
    weightKg: 24.5,
    stage: 'washing',
    assignedStaffId: 'staff-3',
    priority: 'urgent',
    startedAt: new Date(Date.now() - 15 * 60 * 1000).toISOString(), // 15 mins ago
    lastUpdateAt: new Date(Date.now() - 15 * 60 * 1000).toISOString(),
    durationSpentMinutes: 15
  },
  {
    id: 'batch-2',
    batchNumber: 'B-202',
    linenType: 'Ward Bed Sheets (Single)',
    quantity: 25,
    weightKg: 30.0,
    stage: 'drying',
    assignedStaffId: 'staff-2',
    priority: 'normal',
    startedAt: new Date(Date.now() - 35 * 60 * 1000).toISOString(), // 35 mins ago
    lastUpdateAt: new Date(Date.now() - 10 * 60 * 1000).toISOString(),
    durationSpentMinutes: 35
  },
  {
    id: 'batch-3',
    batchNumber: 'B-203',
    linenType: 'ICU Heavy-Duty Sheets',
    quantity: 15,
    weightKg: 21.0,
    stage: 'folding',
    assignedStaffId: 'staff-4',
    priority: 'critical',
    startedAt: new Date(Date.now() - 50 * 60 * 1000).toISOString(), // 50 mins ago
    lastUpdateAt: new Date(Date.now() - 5 * 60 * 1000).toISOString(),
    durationSpentMinutes: 50
  },
  {
    id: 'batch-4',
    batchNumber: 'B-199',
    linenType: 'Surgical Scrubs (Teal - M)',
    quantity: 25,
    weightKg: 15.0,
    stage: 'dirty',
    assignedStaffId: 'staff-1',
    priority: 'normal',
    startedAt: new Date(Date.now() - 5 * 60 * 1000).toISOString(),
    lastUpdateAt: new Date(Date.now() - 5 * 60 * 1000).toISOString(),
    durationSpentMinutes: 5
  }
];

export const INITIAL_LOG_ENTRIES: SystemLog[] = [
  {
    id: 'log-1',
    timestamp: new Date(Date.now() - 55 * 60 * 1000).toISOString(),
    type: 'inventory',
    message: 'Registered 35 dirty Ward Bed Sheets from West Wing Wing-3B.',
    actor: 'Sarah Jenkins'
  },
  {
    id: 'log-2',
    timestamp: new Date(Date.now() - 40 * 60 * 1000).toISOString(),
    type: 'cycle',
    message: 'Batch B-198 (Standard Pillowcases, 50 pcs) transitioned to Clean & Ready.',
    actor: 'Elena Rostova'
  },
  {
    id: 'log-3',
    timestamp: new Date(Date.now() - 25 * 60 * 1000).toISOString(),
    type: 'staff',
    message: 'Staff member David Alvarez changed status to "Break".',
    actor: 'David Alvarez'
  },
  {
    id: 'log-4',
    timestamp: new Date(Date.now() - 10 * 60 * 1000).toISOString(),
    type: 'alert',
    message: 'Urgent: ICU Heavy-Duty Sheets requested by ICU Nursing Station. Batch B-203 prioritized.',
    actor: 'Elena Rostova'
  }
];

// Backwards-compatible export names expected by older imports
export const initialLogs = INITIAL_LOG_ENTRIES;

// Map legacy fixtures into canonical types expected by the app
export const initialLinenItems: LinenItem[] = RAW_LINEN.map(r => ({
  id: r.id,
  name: r.name,
  type: (r.category || 'bedding').toLowerCase(),
  total: (r.clean ?? 0) + (r.inLaundry ?? 0) + (r.dirty ?? 0),
  available: r.clean ?? 0,
  inUse: (r as any).inUse ?? 0,
  dirty: r.dirty ?? r.inLaundry ?? 0,
  parLevel: r.optimal ?? 0,
  category: r.category
}));

export const initialStaff: StaffMember[] = RAW_STAFF.map(s => ({
  id: s.id,
  name: s.name,
  role: s.role as StaffRole,
  status: s.status as StaffStatus,
  efficiency: Math.max(50, 100 - Math.round(s.averageSpeedMinutes ?? 30)),
  completedToday: s.batchesProcessedToday ?? 0,
  avatarColor: s.avatarColor,
  activeBatchId: s.activeBatchId ?? null
}));

export const initialBatches: LaundryBatch[] = RAW_BATCHES.map(b => ({
  id: b.id,
  weight: b.weightKg ?? 0,
  itemCount: b.quantity ?? Math.max(1, Math.round((b.weightKg ?? 0) / 1.2)),
  type: 'sheets',
  status: (b.stage as any) ?? 'pending',
  assignedTo: b.assignedStaffId ?? '',
  machineId: undefined,
  startedAt: b.startedAt,
  estimatedMinutes: b.durationSpentMinutes ?? 30,
  elapsedMinutes: b.durationSpentMinutes ?? 0,
  batchNumber: b.batchNumber,
  linenType: b.linenType,
  inventoryDeducted: false
}));
