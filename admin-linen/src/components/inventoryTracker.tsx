import React, { useState } from 'react';
import { CleaningRecord, DirtyCollectionRecord, LaundryBatch, LinenItem, LinenType, StoreSubmissionRecord } from '../types';
import { 
  Search, 
  Plus, 
  Trash2, 
  Edit, 
  Warning, 
  AlertTriangle, 
  RotateCw, 
  Filter, 
  Sparkles,
  RefreshCw,
  PlusCircle,
  TrendingDown
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface InventoryTrackerProps {
  items: LinenItem[];
  batches?: LaundryBatch[];
  dirtyCollections?: DirtyCollectionRecord[];
  cleaningRecords?: CleaningRecord[];
  storeSubmissions?: StoreSubmissionRecord[];
  onUpdateItems: (items: LinenItem[]) => void;
  onAddCleaningRecord?: (record: CleaningRecord) => void;
  onAddLog: (message: string, type: 'info' | 'warning' | 'success' | 'critical', actor: string) => void;
}

function getInventoryBalanceForItem(item: LinenItem) {
  const readyToIssue = Math.max(Number(item.available || 0), 0);
  const dirty = Math.max(Number(item.dirty || 0), 0);
  const recordedInUse = Math.max(Number(item.inUse || 0), 0);
  const recordedTotal = Math.max(Number(item.total || 0), 0);
  const inUse = Math.max(recordedInUse, recordedTotal - readyToIssue - dirty, 0);
  const total = Math.max(recordedTotal, readyToIssue + inUse + dirty);

  return {
    total,
    readyToIssue,
    inUse,
    dirty,
  };
}

function getLocalDayKey(value: string | Date) {
  const date = value instanceof Date ? value : new Date(value);

  if (Number.isNaN(date.getTime())) {
    return String(value).slice(0, 10);
  }

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export default function InventoryTracker({
  items,
  batches = [],
  dirtyCollections = [],
  cleaningRecords = [],
  storeSubmissions = [],
  onUpdateItems,
  onAddCleaningRecord,
  onAddLog
}: InventoryTrackerProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedType, setSelectedType] = useState<LinenType | 'All'>('All');
  
  // Modals / forms state
  const [isAddingMode, setIsAddingMode] = useState(false);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  
  // New item form state
  const [name, setName] = useState('');
  const [type, setType] = useState<LinenType>('bedding');
  const [total, setTotal] = useState(100);
  const [available, setAvailable] = useState(60);
  const [inUse, setInUse] = useState(30);
  const [dirty, setDirty] = useState(10);
  const [parLevel, setParLevel] = useState(80);

  // Quick modification state
  const [quickAdjustId, setQuickAdjustId] = useState<string | null>(null);
  const [adjustAmount, setAdjustAmount] = useState<number>(10);
  const [auditDateSearch, setAuditDateSearch] = useState('');

  // Filter and search
  const filteredItems = items.filter(item => {
    const matchesSearch = item.name.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesType = selectedType === 'All' || item.type === selectedType;
    return matchesSearch && matchesType;
  });

  type DayWiseInventoryRow = {
    day: string;
    collected: number;
    damaged: number;
    cleaned: number;
    submitted: number;
  };

  const dayWiseInventoryData = Array.from(
    [...dirtyCollections, ...cleaningRecords, ...storeSubmissions].reduce((summary, record) => {
      const rawDate =
        'collectedAt' in record
          ? record.collectedAt
          : 'cleanedAt' in record
            ? record.cleanedAt
            : record.submittedAt;
      const dayKey = getLocalDayKey(rawDate);
      const current = summary.get(dayKey) || {
        day: dayKey,
        collected: 0,
        damaged: 0,
        cleaned: 0,
        submitted: 0,
      };

      if ('collectedAt' in record) {
        current.collected += Number(record.quantity || 0);
        current.damaged += Number(record.damagedQuantity || 0);
      } else if ('cleanedAt' in record) {
        current.cleaned += Number(record.quantity || 0);
      } else {
        current.submitted += Number(record.quantity || 0);
      }

      summary.set(dayKey, current);
      return summary;
    }, new Map<string, DayWiseInventoryRow>())
      .values(),
  ).sort((a, b) => b.day.localeCompare(a.day));
  const todayKey = getLocalDayKey(new Date());
  const dayWiseInventoryRows = dayWiseInventoryData.some((day) => day.day === todayKey)
    ? dayWiseInventoryData
    : [{ day: todayKey, collected: 0, damaged: 0, cleaned: 0, submitted: 0 }, ...dayWiseInventoryData];
  const visibleDayWiseInventoryData = auditDateSearch
    ? dayWiseInventoryRows.filter((day) => day.day === auditDateSearch)
    : dayWiseInventoryRows.slice(0, 7);
  const totalDirtyLinen = items.reduce((sum, item) => sum + getInventoryBalanceForItem(item).dirty, 0);
  const damagedLinenTotal = dirtyCollections.reduce(
    (sum, record) => sum + Math.max(Number(record.damagedQuantity || 0), 0),
    0,
  );
  const submittedToday = storeSubmissions
    .filter((record) => {
      return getLocalDayKey(record.submittedAt) === todayKey;
    })
    .reduce((sum, record) => sum + Number(record.quantity || 0), 0);
  const totalInProcess = batches
    .filter((batch) => batch.status !== 'completed')
    .reduce((sum, batch) => sum + Number(batch.itemCount ?? batch.weight ?? 0), 0);
  const completedBatches = batches.filter((batch) => batch.status === 'completed');
  const completedBatchTotal = completedBatches.reduce(
    (sum, batch) => sum + Number(batch.itemCount ?? batch.weight ?? 0),
    0,
  );
  const cleanReadyTotal = completedBatchTotal;
  // Action: Add new linen item
  const handleAddItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    // Validate that inputs add up to total
    const computedTotal = Number(available) + Number(inUse) + Number(dirty);

    const newItem: LinenItem = {
      id: 'L-' + Math.floor(Math.random() * 9000 + 1000),
      name: name.trim(),
      type,
      total: computedTotal,
      available: Number(available),
      inUse: Number(inUse),
      dirty: Number(dirty),
      parLevel: Number(parLevel)
    };

    const updated = [...items, newItem];
    onUpdateItems(updated);
    onAddLog(`Added new linen item: ${newItem.name} (Circulation: ${newItem.total} items).`, 'info', 'Inventory Manager');

    // Reset Form
    setName('');
    setType('bedding');
    setTotal(100);
    setAvailable(60);
    setInUse(30);
    setDirty(10);
    setParLevel(80);
    setIsAddingMode(false);
  };

  // Action: Delete item
  const handleDeleteItem = (id: string, itemName: string) => {
    if (confirm(`Are you sure you want to permanently delete "${itemName}" from circulation records?`)) {
      const updated = items.filter(item => item.id !== id);
      onUpdateItems(updated);
      onAddLog(`Deleted ${itemName} from active inventory.`, 'warning', 'Inventory Clerk');
    }
  };

  // Quick Actions
  const handleQuickWashAndDry = (id: string, washQty: number) => {
    const updated = items.map(item => {
      if (item.id === id) {
        const qtyToWash = Math.min(item.dirty, washQty);
        if (qtyToWash === 0) return item;

        const newDirty = item.dirty - qtyToWash;
        const newAvailable = item.available + qtyToWash;

        onAddLog(`Quick laundered +${qtyToWash} units of ${item.name}.`, 'success', 'Wash Machine API');
        onAddCleaningRecord?.({
          id: `${Date.now()}-${item.id}-${Math.random().toString(36).slice(2)}`,
          itemType: item.name,
          cleanedBy: 'Inventory Audit',
          quantity: qtyToWash,
          cleanedAt: new Date().toISOString(),
        });
        return {
          ...item,
          dirty: newDirty,
          available: newAvailable
        };
      }
      return item;
    });
    onUpdateItems(updated);
  };

  const handleSendToRooms = (id: string, amount: number) => {
    const updated = items.map(item => {
      if (item.id === id) {
        const qtyToSend = Math.min(item.available, amount);
        if (qtyToSend === 0) return item;

        const newAvailable = item.available - qtyToSend;
        const newInUse = item.inUse + qtyToSend;

        onAddLog(`Assigned +${qtyToSend} units of ${item.name} to Guest Rooms.`, 'info', 'Housekeeping Desk');
        return {
          ...item,
          available: newAvailable,
          inUse: newInUse
        };
      }
      return item;
    });
    onUpdateItems(updated);
  };

  const handleMarkAsDirty = (id: string, amount: number) => {
    const updated = items.map(item => {
      if (item.id === id) {
        const qtyToDirty = Math.min(item.available, amount);
        if (qtyToDirty === 0) return item;

        const newAvailable = item.available - qtyToDirty;
        const newDirty = item.dirty + qtyToDirty;

        onAddLog(`Checked out / marked ${qtyToDirty} units of ${item.name} as Dirty.`, 'info', 'Linen Desk');
        return {
          ...item,
          available: newAvailable,
          dirty: newDirty
        };
      }
      return item;
    });
    onUpdateItems(updated);
  };

            // Collect from rooms
            const handleCollectFromRooms = (id: string, amount: number) => {
              const updated = items.map(item => {
                if (item.id === id) {
                  const qtyToCollect = Math.min(item.inUse, amount);
                  if (qtyToCollect === 0) return item;

                  const newInUse = item.inUse - qtyToCollect;
                  const newDirty = item.dirty + qtyToCollect;

                  onAddLog(`Housekeeping collected ${qtyToCollect} dirty sheets of ${item.name} from guest check-outs.`, 'info', 'Housekeeping Service');
                  return {
                    ...item,
                    inUse: newInUse,
                    dirty: newDirty
                  };
                }
                return item;
              });
              onUpdateItems(updated);
            };

            return (
              <div className="admin-inventory-page space-y-6">
                <section className="admin-inventory-day-report rounded-xl border border-zinc-800 bg-zinc-900/60 p-4 sm:p-5">
                  <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <p className="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-500">Day by day inventory movement</p>
                      <h3 className="mt-1 text-base font-bold text-white">Dirty, Damaged, Cleaning Process, and Submitted Data</h3>
                    </div>
                    <div className="relative w-full sm:w-48">
                      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                      <input
                        type="date"
                        value={auditDateSearch}
                        onChange={(event) => setAuditDateSearch(event.target.value)}
                        className="min-h-9 w-full rounded-md border border-slate-300 bg-white pl-8 pr-2 text-xs font-semibold text-slate-900 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100"
                      />
                      {auditDateSearch && (
                        <button
                          type="button"
                          onClick={() => setAuditDateSearch('')}
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] font-bold text-slate-500 hover:text-slate-900"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="mb-4 grid gap-3 md:grid-cols-5">
                    <div className="rounded-lg border border-rose-200 bg-rose-50 p-4 shadow-sm">
                      <p className="text-[10px] font-mono font-bold uppercase tracking-wider text-rose-700">Dirty Cloths</p>
                      <p className="mt-1 text-3xl font-bold text-rose-700">{totalDirtyLinen}</p>
                    </div>
                    <div className="rounded-lg border border-blue-200 bg-blue-50 p-4 shadow-sm">
                      <p className="text-[10px] font-mono font-bold uppercase tracking-wider text-blue-700">Damaged Linen</p>
                      <p className="mt-1 text-3xl font-bold text-blue-700">{damagedLinenTotal}</p>
                    </div>
                    <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 shadow-sm">
                      <p className="text-[10px] font-mono font-bold uppercase tracking-wider text-amber-700">In Process</p>
                      <p className="mt-1 text-3xl font-bold text-amber-700">{totalInProcess}</p>
                    </div>
                    <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 shadow-sm">
                      <p className="text-[10px] font-mono font-bold uppercase tracking-wider text-emerald-700">Clean Ready</p>
                      <p className="mt-1 text-3xl font-bold text-emerald-700">{cleanReadyTotal}</p>
                    </div>
                    <div className="rounded-lg border border-sky-200 bg-sky-50 p-4 shadow-sm">
                      <p className="text-[10px] font-mono font-bold uppercase tracking-wider text-sky-700">Submitted Today</p>
                      <p className="mt-1 text-3xl font-bold text-sky-700">{submittedToday}</p>
                    </div>
                  </div>

                  <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white shadow-sm">
                    <table className="min-w-[720px] w-full divide-y divide-slate-200 text-left text-xs">
                      <thead className="bg-slate-100">
                        <tr>
                          {['Date', 'Collected', 'Damaged', 'Submitted', 'Washed'].map((heading) => (
                            <th key={heading} className="px-4 py-3 font-mono font-bold uppercase tracking-wider text-slate-600">
                              {heading}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 bg-white">
                        {visibleDayWiseInventoryData.map((day) => (
                          <tr key={day.day} className="text-slate-900 hover:bg-slate-50">
                            <td className="whitespace-nowrap px-4 py-3 font-mono font-bold text-slate-950">
                              {new Date(`${day.day}T00:00:00`).toLocaleDateString([], {
                                month: 'short',
                                day: '2-digit',
                                year: 'numeric',
                              })}
                            </td>
                            <td className="px-4 py-3">
                              <span className="inline-flex min-w-12 justify-center rounded-full bg-rose-50 px-3 py-1 text-sm font-bold text-rose-700">
                                {day.collected}
                              </span>
                            </td>
                            <td className="px-4 py-3">
                              <span className="inline-flex min-w-12 justify-center rounded-full bg-blue-50 px-3 py-1 text-sm font-bold text-blue-700">
                                {day.damaged}
                              </span>
                            </td>
                            <td className="px-4 py-3">
                              <span className="inline-flex min-w-12 justify-center rounded-full bg-sky-50 px-3 py-1 text-sm font-bold text-sky-700">
                                {day.submitted}
                              </span>
                            </td>
                            <td className="px-4 py-3">
                              <span className="inline-flex min-w-12 justify-center rounded-full bg-emerald-50 px-3 py-1 text-sm font-bold text-emerald-700">
                                {day.cleaned}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>

                    {visibleDayWiseInventoryData.length === 0 && (
                      <p className="rounded-lg border border-dashed border-slate-300 bg-white p-5 text-center text-sm text-slate-500">
                        {auditDateSearch
                          ? 'No linen history found for the selected date.'
                          : 'No collection or cleaning data is available yet.'}
                      </p>
                    )}
                  </div>
                </section>

                {false && (
                  <>
                {/* Search and Action Row */}
                <div className="admin-inventory-toolbar flex flex-col lg:flex-row justify-between items-stretch lg:items-center gap-4 bg-zinc-900/50 p-3 sm:p-4 rounded-xl border border-zinc-800">
        
                  {/* Search */}
                  <div className="relative flex-1">
                    <Search className="absolute left-3 top-2.5 w-4.5 h-4.5 text-zinc-500" />
                    <input
                      type="text"
                      placeholder="Search active linen, robes..."
                      value={searchTerm}
                      onChange={(e: React.ChangeEvent<HTMLInputElement>) => setSearchTerm(e.target.value)}
                      className="admin-inventory-search w-full pl-10 pr-4 py-2 bg-zinc-950 border border-zinc-800 rounded-lg text-sm text-white focus:outline-none focus:border-blue-500 font-sans"
                    />
                  </div>

                  {/* Category filtering buttons */}
                  <div className="flex items-center gap-2 overflow-x-auto pb-1 lg:pb-0 scrollbar-none">
                    <Filter className="w-4 h-4 text-zinc-500 shrink-0" />
                    {['All', 'bedding', 'apparel', 'towels'].map((category) => (
                      <button
                        key={category}
                        onClick={() => setSelectedType(category as LinenType | 'All')}
                        className={`admin-inventory-filter text-xs px-3 py-1.5 rounded-lg border font-mono capitalize transition-all ${
                          selectedType === category
                            ? 'is-active border-blue-500 bg-blue-500/10 text-blue-300'
                            : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-white hover:bg-zinc-900'
                        }`}
                      >
                        {category}
                      </button>
                    ))}
                  </div>

                  <span className="admin-live-inventory-badge">
                    Live
                  </span>

                  {/* Add trigger */}
                  <button
                    onClick={() => setIsAddingMode(!isAddingMode)}
                    className="admin-inventory-add-button w-full sm:w-auto bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs px-4 py-2.5 rounded-lg flex items-center justify-center gap-2 transition shrink-0"
                  >
                    <Plus className="w-4 h-4" />
                    Inject New Stock Item
                  </button>
                </div>

                {/* Adding Form Block */}
                <AnimatePresence>
                  {isAddingMode && (
                    <motion.form
                      id="inject-form"
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      onSubmit={handleAddItem}
                      className="admin-inventory-form bg-zinc-900/80 border border-blue-900/40 p-4 sm:p-5 rounded-xl space-y-4 overflow-hidden"
                    >
                      <div className="border-b border-zinc-800 pb-2">
                        <h3 className="text-sm font-semibold text-blue-300 font-mono">STOCK INJECTION FORM</h3>
                        <p className="text-xs text-zinc-400">Total circulation is automatically tallied as: Clean + In Use + Dirty</p>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        <div>
                          <label className="text-[10px] font-mono text-zinc-400 block mb-1">LINEN CLASSIFICATION STATUS</label>
                          <input
                            type="text"
                            placeholder="e.g. Silk Pillowcases, Tablecloths"
                            value={name}
                            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setName(e.target.value)}
                            className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 text-white text-xs rounded focus:outline-none focus:border-blue-500"
                            required
                          />
                        </div>

                        <div>
                          <label className="text-[10px] font-mono text-zinc-400 block mb-1">TYPE</label>
                          <select
                            value={type}
                            onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setType(e.target.value as LinenType)}
                            className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 text-white text-xs rounded focus:outline-none focus:border-blue-500 capitalize"
                          >
                            <option value="bedding">Bedding</option>
                            <option value="bath">Bath</option>
                            <option value="dining">Dining</option>
                            <option value="other">Other</option>
                          </select>
                        </div>

                        <div>
                          <label className="text-[10px] font-mono text-zinc-400 block mb-1">PAR LEVEL (MINIMUM ALARM)</label>
                          <input
                            type="number"
                            value={parLevel}
                            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setParLevel(Number(e.target.value))}
                            className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 text-white text-xs rounded focus:outline-none focus:border-blue-500"
                            min="0"
                          />
                        </div>

                        <div>
                          <label className="text-[10px] font-mono text-zinc-400 block mb-1">AVAILABLE STOCK (CLEAN)</label>
                          <input
                            type="number"
                            value={available}
                            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setAvailable(Number(e.target.value))}
                            className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 text-white text-xs rounded focus:outline-none focus:border-blue-500"
                            min="0"
                          />
                        </div>

                        <div>
                          <label className="text-[10px] font-mono text-zinc-400 block mb-1">IN ROOMS (Guest Assigned)</label>
                          <input
                            type="number"
                            value={inUse}
                            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setInUse(Number(e.target.value))}
                            className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 text-white text-xs rounded focus:outline-none focus:border-blue-500"
                            min="0"
                          />
                        </div>

                        <div>
                          <label className="text-[10px] font-mono text-zinc-400 block mb-1">DIRTY STOCK (Laundry Intake)</label>
                          <input
                            type="number"
                            value={dirty}
                            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setDirty(Number(e.target.value))}
                            className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 text-white text-xs rounded focus:outline-none focus:border-blue-500"
                            min="0"
                          />
                        </div>
                      </div>

                      <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2 border-t border-zinc-800">
                        <button
                          type="button"
                          onClick={() => setIsAddingMode(false)}
                          className="w-full sm:w-auto px-4 py-2.5 sm:py-2 border border-zinc-800 hover:bg-zinc-800 text-zinc-300 rounded text-xs transition"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          className="w-full sm:w-auto bg-blue-600 hover:bg-blue-700 text-white font-semibold px-5 py-2.5 sm:py-2 rounded text-xs transition"
                        >
                          Insert Item
                        </button>
                      </div>
                    </motion.form>
                  )}
                </AnimatePresence>

                {/* Mobile inventory rows */}
                <div className="grid gap-3 md:hidden">
                  {filteredItems.map((item) => {
                    const balance = getInventoryBalanceForItem(item);
                    const isBelowPar = (balance.readyToIssue + balance.inUse) < item.parLevel;

                    return (
                      <motion.article
                        key={item.id}
                        layout
                        className={`overflow-hidden rounded-lg border bg-zinc-900 ${
                          isBelowPar ? 'border-blue-500/40' : 'border-zinc-800'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3 border-b border-zinc-800 p-4">
                          <div className="min-w-0">
                            <h4 className="text-sm font-bold text-white">{item.name}</h4>
                            <div className="mt-1 flex items-center gap-2">
                              <span className="text-[10px] font-mono text-zinc-500">{item.id}</span>
                              <span className="rounded border border-zinc-800 bg-zinc-950 px-1.5 py-0.5 text-[9px] font-mono uppercase text-zinc-500">
                                {item.type}
                              </span>
                            </div>
                          </div>
                          {isBelowPar ? (
                            <span className="inline-flex shrink-0 items-center gap-1 rounded border border-blue-500/25 bg-blue-500/10 px-2 py-1 text-[9px] font-bold text-blue-600">
                              <AlertTriangle className="h-3 w-3" />
                              Below par
                            </span>
                          ) : (
                            <span className="shrink-0 rounded border border-blue-500/20 bg-blue-500/10 px-2 py-1 text-[9px] font-bold text-blue-600">
                              Stock OK
                            </span>
                          )}
                        </div>

                        <div className="grid grid-cols-3 divide-x divide-zinc-800 border-b border-zinc-800">
                          <div className="p-3 text-center">
                            <span className="block text-[9px] font-mono uppercase text-zinc-500">Ready</span>
                            <strong className="mt-1 block font-mono text-base text-blue-500">{balance.readyToIssue}</strong>
                          </div>
                          <div className="p-3 text-center">
                            <span className="block text-[9px] font-mono uppercase text-zinc-500">In Use</span>
                            <strong className="mt-1 block font-mono text-base text-blue-500">{balance.inUse}</strong>
                          </div>
                          <div className="p-3 text-center">
                            <span className="block text-[9px] font-mono uppercase text-zinc-500">Dirty</span>
                            <strong className="mt-1 block font-mono text-base text-blue-500">{balance.dirty}</strong>
                          </div>
                        </div>

                        <div className="flex items-center justify-between px-4 py-2.5 text-xs text-zinc-500">
                          <span>Total <strong className="ml-1 text-white">{balance.total}</strong></span>
                          <span>Par <strong className="ml-1 text-white">{item.parLevel}</strong></span>
                        </div>

                        <div className="grid grid-cols-5 gap-2 border-t border-zinc-800 p-3">
                          <button
                            onClick={() => handleQuickWashAndDry(item.id, 10)}
                            disabled={item.dirty === 0}
                            className="flex h-10 items-center justify-center rounded border border-blue-500/20 bg-blue-500/10 text-blue-600 disabled:opacity-30"
                            title="Launder 10 units"
                            aria-label={`Launder 10 units of ${item.name}`}
                          >
                            <RotateCw className="h-4 w-4" />
                          </button>
                          <button
                            onClick={() => handleMarkAsDirty(item.id, 10)}
                            disabled={item.available === 0}
                            className="flex h-10 items-center justify-center rounded border border-blue-500/20 bg-blue-500/10 text-blue-600 disabled:opacity-30"
                            title="Mark 10 units dirty"
                            aria-label={`Mark 10 units of ${item.name} dirty`}
                          >
                            <TrendingDown className="h-4 w-4" />
                          </button>
                          <button
                            onClick={() => handleSendToRooms(item.id, 15)}
                            disabled={item.available === 0}
                            className="flex h-10 items-center justify-center rounded border border-blue-500/20 bg-blue-500/10 text-blue-600 disabled:opacity-30"
                            title="Assign 15 units"
                            aria-label={`Assign 15 units of ${item.name}`}
                          >
                            <PlusCircle className="h-4 w-4" />
                          </button>
                          <button
                            onClick={() => handleCollectFromRooms(item.id, 15)}
                            disabled={item.inUse === 0}
                            className="flex h-10 items-center justify-center rounded border border-zinc-800 bg-zinc-950 text-zinc-500 disabled:opacity-30"
                            title="Collect 15 units"
                            aria-label={`Collect 15 units of ${item.name}`}
                          >
                            <RefreshCw className="h-4 w-4" />
                          </button>
                          <button
                            onClick={() => handleDeleteItem(item.id, item.name)}
                            className="flex h-10 items-center justify-center rounded text-zinc-500 hover:bg-blue-500/10 hover:text-blue-500"
                            title="Delete item"
                            aria-label={`Delete ${item.name}`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </motion.article>
                    );
                  })}
                </div>

                {/* Tablet and desktop inventory table */}
                <div className="admin-inventory-table-wrap hidden overflow-x-auto rounded-lg border border-zinc-800 bg-zinc-900 md:block">
                  <table className="admin-inventory-table w-full min-w-[920px] border-collapse text-left xl:min-w-0">
                    <thead className="bg-zinc-950 border-b border-zinc-800">
                      <tr className="text-[10px] font-mono uppercase text-zinc-500">
                        <th className="px-4 py-3 font-semibold">Linen Item</th>
                        <th className="px-3 py-3 font-semibold">Category</th>
                        <th className="px-3 py-3 text-right font-semibold">Ready</th>
                        <th className="px-3 py-3 text-right font-semibold">In Use</th>
                        <th className="px-3 py-3 text-right font-semibold">Dirty</th>
                        <th className="px-3 py-3 text-right font-semibold">Total</th>
                        <th className="px-3 py-3 text-right font-semibold">Par Level</th>
                        <th className="px-3 py-3 font-semibold">Status</th>
                        <th className="px-4 py-3 text-right font-semibold">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-800">
                      {filteredItems.map((item) => {
                        const balance = getInventoryBalanceForItem(item);
                        const isBelowPar = (balance.readyToIssue + balance.inUse) < item.parLevel;

                        return (
                          <motion.tr
                            key={item.id}
                            layout
                            className={`admin-inventory-row ${isBelowPar ? 'is-below-par bg-blue-500/5' : 'is-ok hover:bg-zinc-950/40'}`}
                          >
                            <td className="px-4 py-3">
                              <div className="font-semibold text-sm text-white">{item.name}</div>
                              <div className="mt-0.5 text-[10px] font-mono text-zinc-500">{item.id}</div>
                            </td>
                            <td className="px-3 py-3">
                              <span className={`admin-inventory-category admin-inventory-category-${item.type} inline-flex rounded border border-zinc-800 bg-zinc-950 px-2 py-1 text-[10px] font-mono uppercase text-zinc-500`}>
                                {item.type}
                              </span>
                            </td>
                            <td className="admin-inventory-number is-clean px-3 py-3 text-right font-mono text-sm font-bold text-blue-500">{balance.readyToIssue}</td>
                            <td className="admin-inventory-number is-use px-3 py-3 text-right font-mono text-sm font-bold text-blue-500">{balance.inUse}</td>
                            <td className="admin-inventory-number is-dirty px-3 py-3 text-right font-mono text-sm font-bold text-blue-500">{balance.dirty}</td>
                            <td className="admin-inventory-number is-total px-3 py-3 text-right font-mono text-sm font-bold text-white">{balance.total}</td>
                            <td className="px-3 py-3 text-right font-mono text-sm text-zinc-400">{item.parLevel}</td>
                            <td className="px-3 py-3">
                              {isBelowPar ? (
                                <span className="admin-inventory-status is-below inline-flex items-center gap-1 rounded border border-blue-500/25 bg-blue-500/10 px-2 py-1 text-[10px] font-bold text-blue-600">
                                  <AlertTriangle className="h-3.5 w-3.5" />
                                  Below par
                                </span>
                              ) : (
                                <span className="admin-inventory-status is-ok inline-flex rounded border border-blue-500/20 bg-blue-500/10 px-2 py-1 text-[10px] font-bold text-blue-600">
                                  Stock OK
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  onClick={() => handleQuickWashAndDry(item.id, 10)}
                                  disabled={item.dirty === 0}
                                  className="admin-inventory-action is-wash p-2 rounded border border-blue-500/20 bg-blue-500/10 text-blue-600 hover:bg-blue-500/20 disabled:opacity-30"
                                  title="Launder 10 units"
                                >
                                  <RotateCw className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  onClick={() => handleMarkAsDirty(item.id, 10)}
                                  disabled={item.available === 0}
                                  className="admin-inventory-action is-dirty p-2 rounded border border-blue-500/20 bg-blue-500/10 text-blue-600 hover:bg-blue-500/20 disabled:opacity-30"
                                  title="Mark 10 units dirty"
                                >
                                  <TrendingDown className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  onClick={() => handleSendToRooms(item.id, 15)}
                                  disabled={item.available === 0}
                                  className="admin-inventory-action is-assign p-2 rounded border border-blue-500/20 bg-blue-500/10 text-blue-600 hover:bg-blue-500/20 disabled:opacity-30"
                                  title="Assign 15 units"
                                >
                                  <PlusCircle className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  onClick={() => handleCollectFromRooms(item.id, 15)}
                                  disabled={item.inUse === 0}
                                  className="admin-inventory-action is-collect p-2 rounded border border-zinc-800 bg-zinc-950 text-zinc-500 hover:bg-zinc-800 disabled:opacity-30"
                                  title="Collect 15 units"
                                >
                                  <RefreshCw className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  onClick={() => handleDeleteItem(item.id, item.name)}
                                  className="admin-inventory-action is-delete p-2 rounded text-zinc-500 hover:bg-blue-500/10 hover:text-blue-500"
                                  title="Delete item"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </td>
                          </motion.tr>
                        );
                      })}
                    </tbody>
                  </table>

                </div>

                {filteredItems.length === 0 && (
                  <div className="rounded-lg border border-zinc-800 bg-zinc-900 px-4 py-12 text-center text-sm text-zinc-500">
                    No linen items match the current search and category.
                  </div>
                )}
                  </>
                )}
              </div>
            );
          }
