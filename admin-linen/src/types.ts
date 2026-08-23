export type BatchStatus = 'pending' | 'washing' | 'drying' | 'folding' | 'completed';
export type BatchType = 'sheets' | 'towels' | 'delicates' | 'heavy_duty' | 'standard' | string;

export interface LaundryBatch {
  id: string;
  weight: number; // kilograms
  itemCount?: number;
  type: BatchType;
  status: BatchStatus;
  assignedTo: string;
  machineId?: string;
  startedAt?: string;
  estimatedMinutes: number;
  elapsedMinutes: number;
  isDelayed?: boolean;
  delayReason?: string;
  delayMinutes?: number;
  delayedAt?: string;
  // Optional legacy fields
  batchNumber?: string;
  // legacy alias sometimes used in data fixtures
  linenType?: string;
  inventoryDeducted?: boolean;
  cleaningRecorded?: boolean;
  inventoryAllocations?: Array<{
    itemId: string;
    itemName: string;
    quantity: number;
  }>;
}

export interface CycleTimingRule {
  start: number;
  end: number;
  status: Exclude<BatchStatus, 'pending'>;
}

export type LinenType = 'bedding' | 'bath' | 'dining' | 'other' | 'apparel' | string;
export interface LinenItem {
  id: string;
  name: string;
  type: LinenType;
  total: number;
  available: number;
  inUse: number;
  dirty: number;
  parLevel: number;
  // Optional legacy/category fields
  category?: string;
  // legacy alias sometimes used in fixtures
  clean?: number;
}

export type StaffStatus = 'active' | 'break' | 'offline';
export type StaffRole = 'Operator' | 'Folder' | 'Supervisor' | 'Transporter' | string;
export interface StaffMember {
  id: string;
  name: string;
  role: StaffRole;
  status: StaffStatus;
  efficiency: number; // 0-100
  completedToday: number;
  // Optional UI fields
  avatarColor?: string;
  // legacy optional active batch tracking
  activeBatchId?: string | null;
}

export type LogType =
  | 'inventory'
  | 'cycle'
  | 'staff'
  | 'alert'
  | 'info'
  | 'warning'
  | 'success'
  | 'critical';

export interface SystemLog {
  id: string;
  timestamp: string;
  type: LogType;
  message: string;
  actor: string;
}

export interface DirtyCollectionRecord {
  id: string;
  itemType: string;
  department: string;
  collectedBy: string;
  supportStaffId?: string | null;
  userId?: string | null;
  source?: 'user' | 'support' | 'admin' | 'manual' | string | null;
  quantity: number;
  damagedQuantity?: number;
  collectedAt: string;
}

export interface CleaningRecord {
  id: string;
  itemType: string;
  cleanedBy: string;
  quantity: number;
  cleanedAt: string;
}

export interface StoreSubmissionRecord {
  id: string;
  batchId: string;
  itemType: string;
  submittedBy: string;
  quantity: number;
  submittedAt: string;
}
