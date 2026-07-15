import React, { useState } from 'react';
import { LinenItem, LinenType } from '../types';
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
  onUpdateItems: (items: LinenItem[]) => void;
  onAddLog: (message: string, type: 'info' | 'warning' | 'success' | 'critical', actor: string) => void;
}

export default function InventoryTracker({
  items,
  onUpdateItems,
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

  // Filter and search
  const filteredItems = items.filter(item => {
    const matchesSearch = item.name.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesType = selectedType === 'All' || item.type === selectedType;
    return matchesSearch && matchesType;
  });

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
              <div className="space-y-6">
                {/* Search and Action Row */}
                <div className="flex flex-col lg:flex-row justify-between items-stretch lg:items-center gap-4 bg-zinc-900/50 p-3 sm:p-4 rounded-xl border border-zinc-800">
        
                  {/* Search */}
                  <div className="relative flex-1">
                    <Search className="absolute left-3 top-2.5 w-4.5 h-4.5 text-zinc-500" />
                    <input
                      type="text"
                      placeholder="Search active linen, robes..."
                      value={searchTerm}
                      onChange={(e: React.ChangeEvent<HTMLInputElement>) => setSearchTerm(e.target.value)}
                      className="w-full pl-10 pr-4 py-2 bg-zinc-950 border border-zinc-800 rounded-lg text-sm text-white focus:outline-none focus:border-blue-500 font-sans"
                    />
                  </div>

                  {/* Category filtering buttons */}
                  <div className="flex items-center gap-2 overflow-x-auto pb-1 lg:pb-0 scrollbar-none">
                    <Filter className="w-4 h-4 text-zinc-500 shrink-0" />
                    {['All', 'bedding', 'apparel', 'towels'].map((category) => (
                      <button
                        key={category}
                        onClick={() => setSelectedType(category as LinenType | 'All')}
                        className={`text-xs px-3 py-1.5 rounded-lg border font-mono capitalize transition-all ${
                          selectedType === category
                            ? 'border-blue-500 bg-blue-500/10 text-blue-300'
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
                    className="w-full sm:w-auto bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs px-4 py-2.5 rounded-lg flex items-center justify-center gap-2 transition shrink-0"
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
                      className="bg-zinc-900/80 border border-blue-900/40 p-4 sm:p-5 rounded-xl space-y-4 overflow-hidden"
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
                    const isBelowPar = (item.available + item.inUse) < item.parLevel;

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
                            <span className="block text-[9px] font-mono uppercase text-zinc-500">Clean</span>
                            <strong className="mt-1 block font-mono text-base text-blue-500">{item.available}</strong>
                          </div>
                          <div className="p-3 text-center">
                            <span className="block text-[9px] font-mono uppercase text-zinc-500">In Use</span>
                            <strong className="mt-1 block font-mono text-base text-blue-500">{item.inUse}</strong>
                          </div>
                          <div className="p-3 text-center">
                            <span className="block text-[9px] font-mono uppercase text-zinc-500">Dirty</span>
                            <strong className="mt-1 block font-mono text-base text-blue-500">{item.dirty}</strong>
                          </div>
                        </div>

                        <div className="flex items-center justify-between px-4 py-2.5 text-xs text-zinc-500">
                          <span>Total <strong className="ml-1 text-white">{item.total}</strong></span>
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
                <div className="hidden overflow-x-auto rounded-lg border border-zinc-800 bg-zinc-900 md:block">
                  <table className="w-full min-w-[920px] border-collapse text-left xl:min-w-0">
                    <thead className="bg-zinc-950 border-b border-zinc-800">
                      <tr className="text-[10px] font-mono uppercase text-zinc-500">
                        <th className="px-4 py-3 font-semibold">Linen Item</th>
                        <th className="px-3 py-3 font-semibold">Category</th>
                        <th className="px-3 py-3 text-right font-semibold">Clean</th>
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
                        const isBelowPar = (item.available + item.inUse) < item.parLevel;

                        return (
                          <motion.tr
                            key={item.id}
                            layout
                            className={isBelowPar ? 'bg-blue-500/5' : 'hover:bg-zinc-950/40'}
                          >
                            <td className="px-4 py-3">
                              <div className="font-semibold text-sm text-white">{item.name}</div>
                              <div className="mt-0.5 text-[10px] font-mono text-zinc-500">{item.id}</div>
                            </td>
                            <td className="px-3 py-3">
                              <span className="inline-flex rounded border border-zinc-800 bg-zinc-950 px-2 py-1 text-[10px] font-mono uppercase text-zinc-500">
                                {item.type}
                              </span>
                            </td>
                            <td className="px-3 py-3 text-right font-mono text-sm font-bold text-blue-500">{item.available}</td>
                            <td className="px-3 py-3 text-right font-mono text-sm font-bold text-blue-500">{item.inUse}</td>
                            <td className="px-3 py-3 text-right font-mono text-sm font-bold text-blue-500">{item.dirty}</td>
                            <td className="px-3 py-3 text-right font-mono text-sm font-bold text-white">{item.total}</td>
                            <td className="px-3 py-3 text-right font-mono text-sm text-zinc-400">{item.parLevel}</td>
                            <td className="px-3 py-3">
                              {isBelowPar ? (
                                <span className="inline-flex items-center gap-1 rounded border border-blue-500/25 bg-blue-500/10 px-2 py-1 text-[10px] font-bold text-blue-600">
                                  <AlertTriangle className="h-3.5 w-3.5" />
                                  Below par
                                </span>
                              ) : (
                                <span className="inline-flex rounded border border-blue-500/20 bg-blue-500/10 px-2 py-1 text-[10px] font-bold text-blue-600">
                                  Stock OK
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  onClick={() => handleQuickWashAndDry(item.id, 10)}
                                  disabled={item.dirty === 0}
                                  className="p-2 rounded border border-blue-500/20 bg-blue-500/10 text-blue-600 hover:bg-blue-500/20 disabled:opacity-30"
                                  title="Launder 10 units"
                                >
                                  <RotateCw className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  onClick={() => handleMarkAsDirty(item.id, 10)}
                                  disabled={item.available === 0}
                                  className="p-2 rounded border border-blue-500/20 bg-blue-500/10 text-blue-600 hover:bg-blue-500/20 disabled:opacity-30"
                                  title="Mark 10 units dirty"
                                >
                                  <TrendingDown className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  onClick={() => handleSendToRooms(item.id, 15)}
                                  disabled={item.available === 0}
                                  className="p-2 rounded border border-blue-500/20 bg-blue-500/10 text-blue-600 hover:bg-blue-500/20 disabled:opacity-30"
                                  title="Assign 15 units"
                                >
                                  <PlusCircle className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  onClick={() => handleCollectFromRooms(item.id, 15)}
                                  disabled={item.inUse === 0}
                                  className="p-2 rounded border border-zinc-800 bg-zinc-950 text-zinc-500 hover:bg-zinc-800 disabled:opacity-30"
                                  title="Collect 15 units"
                                >
                                  <RefreshCw className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  onClick={() => handleDeleteItem(item.id, item.name)}
                                  className="p-2 rounded text-zinc-500 hover:bg-blue-500/10 hover:text-blue-500"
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
              </div>
            );
          }
