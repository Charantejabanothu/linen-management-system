import React, { useMemo, useState } from 'react';
import { ClipboardCheck, PackageSearch, Shirt, Sparkles, UserRound } from 'lucide-react';
import { DirtyCollectionRecord, LinenItem } from '../types';

type ItemUpdater = LinenItem[] | ((current: LinenItem[]) => LinenItem[]);
type CollectionUpdater =
  DirtyCollectionRecord[] | ((current: DirtyCollectionRecord[]) => DirtyCollectionRecord[]);

interface DirtyCollectionProps {
  items: LinenItem[];
  onUpdateItems: (items: ItemUpdater) => void;
  dirtyCollections: DirtyCollectionRecord[];
  onUpdateDirtyCollections: (records: CollectionUpdater) => void;
  onAddLog: (message: string, type: 'info' | 'warning' | 'success' | 'critical', actor: string) => void;
}

function formatCollectionTime(collectedAt: string) {
  return new Date(collectedAt).toLocaleString([], {
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function DirtyCollection({
  items,
  onUpdateItems,
  dirtyCollections,
  onUpdateDirtyCollections,
  onAddLog,
}: DirtyCollectionProps) {
  const [selectedItemId, setSelectedItemId] = useState(items[0]?.id || '');
  const [quantity, setQuantity] = useState(1);
  const [department, setDepartment] = useState('Pediatrics');
  const [collectedBy, setCollectedBy] = useState('');
  const [message, setMessage] = useState('');

  const selectedItem = useMemo(
    () => items.find((item) => item.id === selectedItemId) || items[0],
    [items, selectedItemId],
  );
  const totalDirty = items.reduce((sum, item) => sum + Math.max(Number(item.dirty || 0), 0), 0);
  const totalCollectedRecords = dirtyCollections.reduce(
    (sum, record) => sum + Math.max(Number(record.quantity || 0), 0),
    0,
  );
  const recentCollections = useMemo(
    () =>
      [...dirtyCollections].sort(
        (first, second) =>
          new Date(second.collectedAt).getTime() - new Date(first.collectedAt).getTime(),
      ),
    [dirtyCollections],
  );

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();

    const collectedQuantity = Math.max(1, Math.floor(Number(quantity) || 0));
    const collectionDepartment = department.trim();
    const memberName = collectedBy.trim();

    if (!selectedItem) {
      setMessage('Please select a linen item.');
      return;
    }

    if (!collectionDepartment) {
      setMessage('Please enter the department.');
      return;
    }

    if (!memberName) {
      setMessage('Please enter the collected member name.');
      return;
    }

    const collectionRecord: DirtyCollectionRecord = {
      id: `${Date.now()}-${selectedItem.id}`,
      itemType: selectedItem.name,
      department: collectionDepartment,
      collectedBy: memberName,
      source: 'admin',
      quantity: collectedQuantity,
      collectedAt: new Date().toISOString(),
    };

    onUpdateDirtyCollections((currentRecords) => [collectionRecord, ...currentRecords]);
    onUpdateItems((currentItems) => {
      return currentItems.map((item) => {
        if (item.id !== selectedItem.id) {
          return item;
        }

        const inUseReduction = Math.min(item.inUse, collectedQuantity);
        const nextInUse = item.inUse - inUseReduction;
        const nextDirty = item.dirty + collectedQuantity;
        const nextTotal = Math.max(item.total, item.available + nextInUse + nextDirty);

        return {
          ...item,
          inUse: nextInUse,
          dirty: nextDirty,
          total: nextTotal,
        };
      });
    });

    setMessage(`${collectedQuantity} ${selectedItem.name} item(s) collected from ${collectionDepartment}.`);
    setQuantity(1);
    setCollectedBy('');
    onAddLog(
      `Collected ${collectedQuantity} dirty ${selectedItem.name} from ${collectionDepartment} by ${memberName}.`,
      'info',
      'Dirty Collection Desk',
    );
  };

  return (
    <section className="admin-dirty-entry-page space-y-5">
      <div className="admin-dirty-entry-hero rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-3">
            <span className="admin-dirty-entry-icon inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-600">
              <ClipboardCheck className="h-5 w-5" />
            </span>
            <div>
              <p className="text-xs font-mono font-bold uppercase tracking-wider text-rose-600">Dirty cloth collection</p>
              <h2 className="text-xl font-bold text-slate-950">Enter Collected Dirty Cloths</h2>
              <p className="mt-1 text-sm text-slate-500">
                Select the same linen item names used in new requests. Submitted entries update the overview dashboard automatically.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:min-w-80">
            <div className="admin-dirty-entry-stat rounded-lg border border-slate-200 bg-slate-50 p-3">
              <p className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-500">Collected Entries</p>
              <p className="mt-1 text-2xl font-bold text-slate-950">{totalCollectedRecords}</p>
            </div>
            <div className="admin-dirty-entry-stat is-dirty rounded-lg border border-slate-200 bg-slate-50 p-3">
              <p className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-500">Inventory Dirty</p>
              <p className="mt-1 text-2xl font-bold text-slate-950">{totalDirty}</p>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[0.9fr_1.1fr]">
        <form onSubmit={handleSubmit} className="admin-dirty-entry-form rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center gap-2">
            <Shirt className="h-5 w-5 text-rose-500" />
            <h3 className="text-base font-bold text-slate-950">Collection Entry</h3>
          </div>

          <label className="mb-4 block">
            <span className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-500">Cloth Item</span>
            <select
              value={selectedItem?.id || ''}
              onChange={(event) => setSelectedItemId(event.target.value)}
              className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900 outline-none focus:border-rose-300 focus:ring-2 focus:ring-rose-100"
            >
              {items.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name} - {item.inUse} in use
                </option>
              ))}
            </select>
          </label>

          <label className="mb-4 block">
            <span className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-500">Department</span>
            <input
              type="text"
              value={department}
              onChange={(event) => setDepartment(event.target.value)}
              className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900 outline-none focus:border-rose-300 focus:ring-2 focus:ring-rose-100"
            />
          </label>

          <label className="mb-4 block">
            <span className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-500">Collected Member Name</span>
            <div className="relative">
              <UserRound className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={collectedBy}
                onChange={(event) => setCollectedBy(event.target.value)}
                placeholder="Enter member name"
                className="min-h-11 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-sm font-semibold text-slate-900 outline-none focus:border-rose-300 focus:ring-2 focus:ring-rose-100"
              />
            </div>
          </label>

          <label className="mb-4 block">
            <span className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-500">No. of Collected Cloths</span>
            <input
              type="number"
              min={1}
              value={quantity}
              onChange={(event) => setQuantity(Number(event.target.value))}
              className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900 outline-none focus:border-rose-300 focus:ring-2 focus:ring-rose-100"
            />
          </label>

          {message && (
            <p className="mb-4 rounded-lg border border-rose-100 bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-700">
              {message}
            </p>
          )}

          <button
            type="submit"
            disabled={!selectedItem}
            className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-rose-600 px-4 text-sm font-bold text-white shadow-sm shadow-rose-200 hover:bg-rose-700 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:shadow-none"
          >
            <Sparkles className="h-4 w-4" />
            Add Dirty Collection
          </button>
        </form>

        <div className="admin-dirty-entry-data rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center gap-2">
            <PackageSearch className="h-5 w-5 text-orange-500" />
            <h3 className="text-base font-bold text-slate-950">Collected Dirty Cloths Data</h3>
          </div>

          <div className="overflow-hidden rounded-lg border border-slate-200">
            <table className="w-full table-fixed divide-y divide-slate-200 text-left text-xs">
              <thead className="bg-slate-100">
                <tr>
                  <th className="w-[28%] px-3 py-3 font-mono font-bold uppercase tracking-wider text-slate-600">Item</th>
                  <th className="w-[18%] px-3 py-3 font-mono font-bold uppercase tracking-wider text-slate-600">Department</th>
                  <th className="w-[19%] px-3 py-3 font-mono font-bold uppercase tracking-wider text-slate-600">Time</th>
                  <th className="w-[23%] px-3 py-3 font-mono font-bold uppercase tracking-wider text-slate-600">Member</th>
                  <th className="w-[12%] px-3 py-3 text-right font-mono font-bold uppercase tracking-wider text-slate-600">Qty</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                {recentCollections.map((record) => (
                  <tr key={record.id}>
                    <td className="break-words px-3 py-3 font-bold text-slate-950">{record.itemType}</td>
                    <td className="break-words px-3 py-3 text-slate-900">{record.department}</td>
                    <td className="px-3 py-3 font-mono text-[11px] text-slate-600">
                      {formatCollectionTime(record.collectedAt)}
                    </td>
                    <td className="break-words px-3 py-3 font-semibold text-slate-950">{record.collectedBy}</td>
                    <td className="px-3 py-3 text-right font-mono text-base font-bold text-rose-600">{record.quantity}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {recentCollections.length === 0 && (
              <p className="p-5 text-center text-sm text-slate-500">No dirty cloths have been collected yet.</p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
