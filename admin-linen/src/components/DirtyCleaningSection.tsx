import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardList,
  Droplets,
  Plus,
  PackageCheck,
  RefreshCw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { CleaningRecord, DirtyCollectionRecord, LinenItem } from '../types';

type ItemUpdater = LinenItem[] | ((current: LinenItem[]) => LinenItem[]);
type CollectionLine = {
  id: string;
  itemType: string;
  quantity: number;
};

interface DirtyCleaningSectionProps {
  items: LinenItem[];
  dirtyCollections: DirtyCollectionRecord[];
  cleanedBy: string;
  collectorId: string;
  onUpdateItems: (items: ItemUpdater) => void;
  onSubmitDirtyCollections: (records: DirtyCollectionRecord[]) => Promise<void>;
  onAddCleaningRecord: (record: CleaningRecord) => void;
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

export default function DirtyCleaningSection({
  items,
  dirtyCollections,
  cleanedBy,
  collectorId,
  onUpdateItems,
  onSubmitDirtyCollections,
  onAddCleaningRecord,
  onAddLog,
}: DirtyCleaningSectionProps) {
  const [cleaningQuantities, setCleaningQuantities] = useState<Record<string, number>>({});
  const [collectionLines, setCollectionLines] = useState<CollectionLine[]>(() => [
    { id: `${Date.now()}-collect`, itemType: items[0]?.name || '', quantity: 1 },
  ]);
  const [collectionDepartment, setCollectionDepartment] = useState('Pediatrics');
  const [collectionError, setCollectionError] = useState('');
  const [submittingCollection, setSubmittingCollection] = useState(false);
  const dirtyItems = useMemo(
    () =>
      [...items]
        .filter((item) => Math.max(Number(item.dirty || 0), 0) > 0)
        .sort((a, b) => Math.max(Number(b.dirty || 0), 0) - Math.max(Number(a.dirty || 0), 0)),
    [items],
  );
  const collectionRows = useMemo(
    () =>
      [...dirtyCollections]
        .sort((a, b) => new Date(b.collectedAt).getTime() - new Date(a.collectedAt).getTime()),
    [dirtyCollections],
  );
  const totalDirty = items.reduce((sum, item) => sum + Math.max(Number(item.dirty || 0), 0), 0);
  const totalClean = items.reduce((sum, item) => sum + Math.max(Number(item.available || 0), 0), 0);
  const totalCollected = dirtyCollections.reduce(
    (sum, record) => sum + Math.max(Number(record.quantity || 0), 0),
    0,
  );
  const dirtyItemTypes = dirtyItems.length;
  const itemOptions = items.map((item) => item.name);
  const departmentOptions = [
    'Pediatrics',
    'ICU',
    'Emergency',
    'General Ward',
    'Surgery',
    'Oncology',
    'Maternity',
    'Orthopedics',
    'Cardiology',
    'Housekeeping',
    'Laundry',
  ];

  const updateCollectionLine = (id: string, updates: Partial<Omit<CollectionLine, 'id'>>) => {
    setCollectionLines((current) =>
      current.map((line) => (line.id === id ? { ...line, ...updates } : line)),
    );
  };

  const addCollectionLine = () => {
    setCollectionLines((current) => [
      ...current,
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
        itemType: itemOptions[0] || '',
        quantity: 1,
      },
    ]);
  };

  const removeCollectionLine = (id: string) => {
    setCollectionLines((current) =>
      current.length === 1 ? current : current.filter((line) => line.id !== id),
    );
  };

  const submitCollectedDirty = async () => {
    const validLines = collectionLines
      .map((line) => ({
        ...line,
        quantity: Math.max(1, Math.floor(Number(line.quantity) || 0)),
      }))
      .filter((line) => line.itemType && line.quantity > 0);

    if (!collectionDepartment.trim()) {
      setCollectionError('Please select the department.');
      return;
    }

    if (validLines.length === 0) {
      setCollectionError('Please add at least one collected item.');
      return;
    }

    const collectedAt = new Date().toISOString();
    const records: DirtyCollectionRecord[] = validLines.map((line, index) => ({
      id: `${Date.now()}-${index}-${Math.random().toString(36).slice(2)}`,
      itemType: line.itemType,
      department: collectionDepartment,
      collectedBy: cleanedBy,
      supportStaffId: collectorId,
      source: 'support',
      quantity: line.quantity,
      collectedAt,
    }));

    setSubmittingCollection(true);
    setCollectionError('');

    try {
      await onSubmitDirtyCollections(records);
      setCollectionLines([{ id: `${Date.now()}-collect`, itemType: itemOptions[0] || '', quantity: 1 }]);
      onAddLog(
        `Collected ${records.reduce((sum, record) => sum + Math.max(Number(record.quantity || 0), 0), 0)} dirty cloths from ${collectionDepartment}.`,
        'info',
        cleanedBy,
      );
    } catch (error) {
      setCollectionError(error instanceof Error ? error.message : 'Could not submit dirty collection.');
    } finally {
      setSubmittingCollection(false);
    }
  };

  const cleanItem = (item: LinenItem) => {
    const requestedQuantity = Math.max(
      1,
      Math.floor(Number(cleaningQuantities[item.id] || item.dirty) || 1),
    );
    const cleanQuantity = Math.min(item.dirty, requestedQuantity);

    if (cleanQuantity <= 0) {
      return;
    }

    onUpdateItems((currentItems) =>
      currentItems.map((currentItem) =>
        currentItem.id === item.id
          ? {
              ...currentItem,
              dirty: currentItem.dirty - cleanQuantity,
              available: currentItem.available + cleanQuantity,
            }
          : currentItem,
      ),
    );
    onAddCleaningRecord({
      id: `${Date.now()}-${item.id}-${Math.random().toString(36).slice(2)}`,
      itemType: item.name,
      cleanedBy,
      quantity: cleanQuantity,
      cleanedAt: new Date().toISOString(),
    });
    setCleaningQuantities((current) => ({ ...current, [item.id]: 1 }));
    onAddLog(
      `Cleaned ${cleanQuantity} dirty ${item.name} and moved them to clean stock.`,
      'success',
      'Cleaning Section',
    );
  };

  return (
    <section className="admin-cleaning-page space-y-5">
      <div className="admin-cleaning-hero rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-3">
            <span className="admin-cleaning-hero-icon inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-cyan-100 text-cyan-700">
              <Droplets className="h-6 w-6" />
            </span>
            <div>
              <p className="text-xs font-mono font-bold uppercase tracking-wider text-cyan-700">Dirty collecting and cleaning</p>
              <h2 className="text-xl font-bold text-slate-950">Cleaning Section</h2>
              <p className="mt-1 text-sm text-slate-500">
                Review collected dirty cloths and move washed items back into clean stock.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {[
              ['Collected', totalCollected, 'collected'],
              ['Dirty Stock', totalDirty, 'dirty'],
              ['Item Types', dirtyItemTypes, 'types'],
              ['Clean Stock', totalClean, 'clean'],
            ].map(([label, value, tone]) => (
              <div key={label} className={`admin-cleaning-stat admin-cleaning-stat-${tone} rounded-lg border border-slate-200 bg-slate-50 p-3`}>
                <p className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-500">{label}</p>
                <p className="mt-1 text-2xl font-bold text-slate-950">{value}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[0.95fr_1.05fr]">
        <div className="admin-cleaning-panel rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center gap-2">
            <ClipboardList className="h-5 w-5 text-rose-500" />
            <h3 className="text-base font-bold text-slate-950">Collected Dirty Data ({collectionRows.length})</h3>
          </div>

          <div className="overflow-hidden rounded-lg border border-slate-200">
            <table className="admin-cleaning-table w-full table-fixed divide-y divide-slate-200 text-left text-xs">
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
                {collectionRows.map((record) => (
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
            {collectionRows.length === 0 && (
              <p className="p-5 text-center text-sm text-slate-500">No dirty collection data has arrived yet.</p>
            )}
          </div>
        </div>

        <div className="admin-cleaning-panel rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-teal-500" />
            <h3 className="text-base font-bold text-slate-950">Cleaning Board</h3>
          </div>

          <div className="space-y-3">
            {dirtyItems.map((item) => {
              const requestedQuantity = cleaningQuantities[item.id] ?? item.dirty;

              return (
                <div key={item.id} className="admin-cleaning-item rounded-lg border border-slate-200 bg-slate-50 p-4">
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                    <div>
                      <p className="font-bold text-slate-950">{item.name}</p>
                      <p className="mt-1 text-xs text-slate-500">
                        {item.available} clean available / {item.dirty} dirty waiting
                      </p>
                    </div>

                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                      <label className="sr-only" htmlFor={`clean-${item.id}`}>Clean quantity</label>
                      <input
                        id={`clean-${item.id}`}
                        type="number"
                        min={1}
                        max={item.dirty}
                        value={requestedQuantity}
                        onChange={(event) =>
                          setCleaningQuantities((current) => ({
                            ...current,
                            [item.id]: Number(event.target.value),
                          }))
                        }
                        className="min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900 outline-none focus:border-teal-300 focus:ring-2 focus:ring-teal-100 sm:w-28"
                      />
                      <button
                        type="button"
                        onClick={() => cleanItem(item)}
                        className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-teal-600 px-4 text-sm font-bold text-white shadow-sm hover:bg-teal-700"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        Mark Clean
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}

            {dirtyItems.length === 0 && (
              <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-6 text-center">
                <PackageCheck className="mx-auto h-8 w-8 text-teal-500" />
                <p className="mt-2 text-sm font-semibold text-slate-700">No dirty stock is waiting for cleaning.</p>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="admin-cleaning-footer rounded-xl border border-slate-200 bg-white p-4 text-sm font-semibold text-slate-700 shadow-sm">
        <RefreshCw className="mr-2 inline h-4 w-4 text-cyan-600" />
        This section uses the same live inventory data as Dirty Ratio and Inventory Audit.
      </div>
    </section>
  );
}
