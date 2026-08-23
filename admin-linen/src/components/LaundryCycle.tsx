import { type FormEvent, useEffect, useState } from 'react';
import { BatchStatus, CleaningRecord, CycleTimingRule, DirtyCollectionRecord, LaundryBatch, LinenItem, StaffMember } from '../types';
import { Check, CheckCircle2, ChevronRight, Clock, Droplets, Layers, Plus, RotateCw, Trash2, Wind } from 'lucide-react';
import { motion } from 'motion/react';

interface LaundryCycleProps {
  batches: LaundryBatch[];
  items: LinenItem[];
  dirtyCollections?: DirtyCollectionRecord[];
  cleaningRecords?: CleaningRecord[];
  cycleTimingRules?: CycleTimingRule[];
  staff?: StaffMember[];
  onUpdateBatches: (batches: LaundryBatch[]) => void;
  onDispatchBatch: (batch: LaundryBatch) => boolean;
  onAddCleaningRecord: (record: CleaningRecord) => void;
  onRestockBatch: (batchId: string) => void;
  onReportDelay?: (batch: LaundryBatch, reason: string, delayMinutes: number) => void | Promise<void>;
  onAddLog: (message: string, type: 'info' | 'warning' | 'success' | 'critical', actor: string) => void;
}

const statusWorkflow: BatchStatus[] = ['pending', 'washing', 'drying', 'folding', 'completed'];
const manualStageProgress: Record<BatchStatus, number> = {
  pending: 0,
  washing: 0,
  drying: 0.45,
  folding: 0.8,
  completed: 1,
};
type CleanStockLine = {
  id: string;
  itemId: string;
  quantity: number;
};

function getDelayRemainingMs(batch: LaundryBatch) {
  if (!batch.isDelayed || !batch.delayedAt || !batch.delayMinutes) {
    return null;
  }

  const startedAt = new Date(batch.delayedAt).getTime();
  if (Number.isNaN(startedAt)) {
    return null;
  }

  return startedAt + Number(batch.delayMinutes) * 60 * 1000 - Date.now();
}

export default function LaundryCycle({
  batches,
  items,
  dirtyCollections = [],
  cleaningRecords = [],
  cycleTimingRules: _cycleTimingRules = [],
  staff: _staff = [],
  onUpdateBatches,
  onDispatchBatch,
  onAddCleaningRecord,
  onRestockBatch,
  onReportDelay,
  onAddLog,
}: LaundryCycleProps) {
  const [cleanStockLines, setCleanStockLines] = useState<CleanStockLine[]>(() => [
    { id: 'clean-line-1', itemId: '', quantity: 1 },
  ]);
  const [washInjectionError, setWashInjectionError] = useState('');

  useEffect(() => {
    const delayedBatches = batches.filter((batch) => batch.isDelayed && batch.delayedAt && batch.delayMinutes);
    if (delayedBatches.length === 0) {
      return;
    }

    const expiredBatches = delayedBatches.filter((batch) => {
      const remainingMs = getDelayRemainingMs(batch);
      return remainingMs !== null && remainingMs <= 0;
    });

    if (expiredBatches.length > 0) {
      onUpdateBatches(
        batches.map((batch) =>
          expiredBatches.some((expiredBatch) => expiredBatch.id === batch.id)
            ? {
                ...batch,
                isDelayed: false,
                delayReason: undefined,
                delayMinutes: undefined,
                delayedAt: undefined,
              }
            : batch,
        ),
      );
      expiredBatches.forEach((batch) => {
        onAddLog(
          `Batch ${batch.id} resumed automatically after ${batch.delayMinutes} minutes delay.`,
          'info',
          batch.assignedTo || 'Support Staff',
        );
      });
      return;
    }

    const nextDelayMs = Math.min(
      ...delayedBatches
        .map((batch) => getDelayRemainingMs(batch))
        .filter((remainingMs): remainingMs is number => remainingMs !== null && remainingMs > 0),
    );

    if (!Number.isFinite(nextDelayMs)) {
      return;
    }

    const timer = window.setTimeout(() => {
      const timerExpiredBatches = batches.filter(
        (batch) => batch.isDelayed && (getDelayRemainingMs(batch) ?? 1) <= 0,
      );

      if (timerExpiredBatches.length === 0) {
        return;
      }

      onUpdateBatches(
        batches.map((batch) =>
          timerExpiredBatches.some((expiredBatch) => expiredBatch.id === batch.id)
            ? {
                ...batch,
                isDelayed: false,
                delayReason: undefined,
                delayMinutes: undefined,
                delayedAt: undefined,
              }
            : batch,
        ),
      );
      timerExpiredBatches.forEach((batch) => {
        onAddLog(
          `Batch ${batch.id} resumed automatically after ${batch.delayMinutes} minutes delay.`,
          'info',
          batch.assignedTo || 'Support Staff',
        );
      });
    }, Math.max(nextDelayMs, 1000));

    return () => window.clearTimeout(timer);
  }, [batches, onAddLog, onUpdateBatches]);

  const dirtyClothCount = items.reduce(
    (sum, item) => sum + Math.max(Number(item.dirty || 0), 0),
    0,
  );
  const dirtyBreakdown = items.map((item) => ({
    id: item.id,
    name: item.name,
    dirty: Math.max(Number(item.dirty || 0), 0),
  }));

  const addCleanStockLine = () => {
    setWashInjectionError('');
    setCleanStockLines((current) => [
      ...current,
      {
        id: `clean-line-${Date.now()}-${Math.random().toString(36).slice(2)}`,
        itemId: '',
        quantity: 1,
      },
    ]);
  };

  const updateCleanStockLine = (id: string, update: Partial<CleanStockLine>) => {
    setWashInjectionError('');
    setCleanStockLines((current) =>
      current.map((line) => (line.id === id ? { ...line, ...update } : line)),
    );
  };

  const removeCleanStockLine = (id: string) => {
    setWashInjectionError('');
    setCleanStockLines((current) =>
      current.length === 1 ? current : current.filter((line) => line.id !== id),
    );
  };

  const handleInjectForWash = (event: FormEvent) => {
    event.preventDefault();
    setWashInjectionError('');
    const validLines = cleanStockLines
      .map((line) => ({
        itemId: line.itemId || items[0]?.id || '',
        quantity: Math.max(Number(line.quantity) || 0, 0),
      }))
      .filter((line) => line.itemId && line.quantity > 0);

    if (validLines.length === 0) {
      setWashInjectionError('Linen is not sufficient.');
      return;
    }

    const quantityByItemId = validLines.reduce((summary, line) => {
      summary.set(line.itemId, (summary.get(line.itemId) || 0) + line.quantity);
      return summary;
    }, new Map<string, number>());

    const insufficientItem = Array.from(quantityByItemId.entries()).find(([itemId, quantity]) => {
      const item = items.find((currentItem) => currentItem.id === itemId);
      return !item || quantity > Number(item.dirty || 0);
    });

    if (insufficientItem) {
      const [itemId, quantity] = insufficientItem;
      const item = items.find((currentItem) => currentItem.id === itemId);
      const availableDirty = Number(item?.dirty || 0);
      setWashInjectionError(
        item
          ? `Linen is not sufficient. ${item.name} has only ${availableDirty} dirty cloths, but ${quantity} was entered.`
          : 'Linen is not sufficient.',
      );
      return;
    }

    let dispatchedAny = false;
    quantityByItemId.forEach((quantity, itemId) => {
      const selectedItem = items.find((item) => item.id === itemId);
      if (!selectedItem) return;

      const dispatched = onDispatchBatch({
        id: `B-${Math.floor(Math.random() * 9000 + 1000)}`,
        weight: quantity,
        itemCount: quantity,
        type: selectedItem.name,
        status: 'washing',
        assignedTo: 'Support Staff',
        machineId: 'Washer #1',
        startedAt: new Date().toISOString(),
        estimatedMinutes: Math.max(30, Math.min(180, 30 + quantity)),
        elapsedMinutes: 0,
      });

      if (dispatched) {
        dispatchedAny = true;
      }
    });

    if (dispatchedAny) {
      setCleanStockLines([{ id: `clean-line-${Date.now()}`, itemId: '', quantity: 1 }]);
    }
  };

  const handleAdvanceStage = (id: string) => {
    const updated = batches.map((batch) => {
      if (batch.id !== id) return batch;
      if (batch.isDelayed) {
        onAddLog(
          `Batch ${batch.id} is delayed and must be resumed before moving to the next stage.`,
          'warning',
          batch.assignedTo || 'Support Staff',
        );
        return batch;
      }

      const currentIndex = statusWorkflow.indexOf(batch.status);
      if (currentIndex === -1 || currentIndex >= statusWorkflow.length - 1) return batch;

      const newStatus = statusWorkflow[currentIndex + 1];
      let machineId = batch.machineId;

      if (newStatus === 'washing') {
        machineId = `Washer #${Math.floor(Math.random() * 3) + 1}`;
      } else if (newStatus === 'drying') {
        machineId = `Dryer #${Math.floor(Math.random() * 2) + 3}`;
      } else if (newStatus === 'folding') {
        machineId = `Folding Table ${String.fromCharCode(65 + Math.floor(Math.random() * 3))}`;
      } else if (newStatus === 'completed') {
        machineId = undefined;
      }

      onAddLog(
        `Batch ${batch.id} advanced from ${batch.status.toUpperCase()} to ${newStatus.toUpperCase()}${machineId ? ` assigned to ${machineId}` : ''}.`,
        newStatus === 'completed' ? 'success' : 'info',
        batch.assignedTo || 'Support Staff',
      );

      if (newStatus === 'completed' && !batch.cleaningRecorded) {
        const cleanedAt = new Date().toISOString();
        const allocations = batch.inventoryAllocations?.length
          ? batch.inventoryAllocations
          : [
              {
                itemId: batch.id,
                itemName: String(batch.type),
                quantity: Number(batch.itemCount ?? batch.weight ?? 0),
              },
            ];

        allocations.forEach((allocation) => {
          if (allocation.quantity <= 0) return;
          onAddCleaningRecord({
            id: `${Date.now()}-${batch.id}-${allocation.itemId}-${Math.random().toString(36).slice(2)}`,
            itemType: allocation.itemName,
            cleanedBy: batch.assignedTo || 'Support Staff',
            quantity: allocation.quantity,
            cleanedAt,
          });
        });
      }

      return {
        ...batch,
        status: newStatus,
        machineId,
        cleaningRecorded: newStatus === 'completed' ? true : batch.cleaningRecorded,
        elapsedMinutes: Math.min(
          batch.estimatedMinutes,
          Math.ceil(batch.estimatedMinutes * manualStageProgress[newStatus]),
        ),
      };
    });

    onUpdateBatches(updated);
  };

  const handleDelayBatch = (batch: LaundryBatch) => {
    const reason = window.prompt(
      'Reason for delay',
      batch.delayReason || 'Machine busy',
    );

    if (reason === null) {
      return;
    }

    const cleanReason = reason.trim() || 'Delay reported';
    const delayTime = window.prompt(
      'Delay time in minutes',
      String(batch.delayMinutes || 15),
    );

    if (delayTime === null) {
      return;
    }

    const delayMinutes = Math.max(Number.parseInt(delayTime, 10) || 0, 0);
    if (delayMinutes <= 0) {
      onAddLog(
        `Delay time for ${batch.id} must be greater than 0 minutes.`,
        'warning',
        batch.assignedTo || 'Support Staff',
      );
      return;
    }

    const reportedBatch: LaundryBatch = {
      ...batch,
      isDelayed: true,
      delayReason: cleanReason,
      delayMinutes,
      delayedAt: new Date().toISOString(),
    };

    onUpdateBatches(
      batches.map((currentBatch) =>
        currentBatch.id === batch.id
          ? reportedBatch
          : currentBatch,
      ),
    );
    onAddLog(
      `Batch ${batch.id} delayed in ${batch.status.toUpperCase()} for ${delayMinutes} minutes: ${cleanReason}.`,
      'warning',
      batch.assignedTo || 'Support Staff',
    );
    void onReportDelay?.(reportedBatch, cleanReason, delayMinutes);
  };

  const handleResumeBatch = (batch: LaundryBatch) => {
    onUpdateBatches(
      batches.map((currentBatch) =>
        currentBatch.id === batch.id
          ? {
              ...currentBatch,
              isDelayed: false,
              delayReason: undefined,
              delayMinutes: undefined,
              delayedAt: undefined,
            }
          : currentBatch,
      ),
    );
    onAddLog(
      `Batch ${batch.id} resumed in ${batch.status.toUpperCase()}.`,
      'info',
      batch.assignedTo || 'Support Staff',
    );
  };

  const stageConfig: Record<
    Exclude<BatchStatus, 'pending'>,
    { title: string; icon: JSX.Element; theme: string }
  > = {
    washing: {
      title: 'Wash Bay',
      icon: <RotateCw className="h-4 w-4 animate-spin-slow text-blue-500" />,
      theme: 'border-blue-200 text-blue-700',
    },
    drying: {
      title: 'Drying Bay',
      icon: <Wind className="h-4 w-4 text-cyan-600" />,
      theme: 'border-cyan-200 text-cyan-700',
    },
    folding: {
      title: 'Folding',
      icon: <Layers className="h-4 w-4 text-violet-600" />,
      theme: 'border-violet-200 text-violet-700',
    },
    completed: {
      title: 'Cleaned',
      icon: <CheckCircle2 className="h-4 w-4 text-emerald-600" />,
      theme: 'border-emerald-200 text-emerald-700',
    },
  };

  return (
    <div className="space-y-5">
      <section className="rounded-xl border border-rose-200 bg-rose-50 p-4 shadow-sm sm:p-5">
        <div className="grid gap-4 lg:grid-cols-[220px_1fr] lg:items-center">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-12 w-12 items-center justify-center rounded-xl bg-rose-100 text-rose-700">
              <Droplets className="h-6 w-6" />
            </span>
            <div>
              <p className="text-xs font-mono font-bold uppercase tracking-wider text-rose-700">
                Dirty Cloths
              </p>
              <p className="mt-1 text-4xl font-bold text-rose-700">{dirtyClothCount}</p>
            </div>
          </div>
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
            {dirtyBreakdown.map((item) => (
              <div
                key={item.id}
                className="flex min-h-11 items-center justify-between gap-2 rounded-lg border border-rose-100 bg-white/80 px-3 py-2"
              >
                <span className="truncate text-xs font-bold text-slate-800">{item.name}</span>
                <span className="shrink-0 rounded-full bg-rose-100 px-2 py-0.5 text-xs font-bold text-rose-700">
                  {item.dirty}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <form
        onSubmit={handleInjectForWash}
        className="rounded-xl border border-emerald-200 bg-emerald-50 p-5 shadow-sm"
      >
        <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-[10px] font-mono font-bold uppercase tracking-wider text-emerald-700">
              Wash injection
            </p>
            <h3 className="text-base font-bold text-slate-950">Inject Linen For Wash</h3>
          </div>
          <button
            type="button"
            onClick={addCleanStockLine}
            className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-emerald-200 bg-white px-4 text-sm font-bold text-emerald-700 shadow-sm hover:bg-emerald-100"
          >
            <Plus className="h-4 w-4" />
            Add Item
          </button>
        </div>
        <div className="space-y-3">
          {cleanStockLines.map((line, index) => (
            <div
              key={line.id}
              className="grid gap-3 rounded-lg border border-emerald-200 bg-white/75 p-3 md:grid-cols-[1fr_160px_120px] md:items-end"
            >
              <label className="block">
                <span className="mb-1 block text-xs font-bold text-slate-700">Item {index + 1}</span>
                <select
                  value={line.itemId || items[0]?.id || ''}
                  onChange={(event) => updateCleanStockLine(line.id, { itemId: event.target.value })}
                  className="min-h-11 w-full rounded-lg border border-emerald-200 bg-white px-3 text-sm font-semibold text-slate-900 outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100"
                >
                  {items.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name} - {Math.max(Number(item.dirty || 0), 0)} dirty
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-bold text-slate-700">Wash Qty</span>
                <input
                  type="number"
                  min={1}
                  value={line.quantity}
                  onChange={(event) => updateCleanStockLine(line.id, { quantity: Number(event.target.value) })}
                  className="min-h-11 w-full rounded-lg border border-emerald-200 bg-white px-3 text-sm font-semibold text-slate-900 outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100"
                />
              </label>
              <button
                type="button"
                onClick={() => removeCleanStockLine(line.id)}
                disabled={cleanStockLines.length === 1}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 text-sm font-bold text-rose-600 hover:bg-rose-100 disabled:opacity-50"
              >
                <Trash2 className="h-4 w-4" />
                Remove
              </button>
            </div>
          ))}
        </div>
        {washInjectionError && (
          <p className="mt-3 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm font-bold text-rose-700">
            {washInjectionError}
          </p>
        )}
        <div className="mt-3 flex justify-end">
          <button
            type="submit"
            disabled={items.length === 0}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-emerald-600 px-5 text-sm font-bold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            Inject For Wash
          </button>
        </div>
      </form>

      <section className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        {(['washing', 'drying', 'folding', 'completed'] as Exclude<BatchStatus, 'pending'>[]).map(
          (stage) => {
            const stageBatches = batches.filter((batch) => batch.status === stage);
            const config = stageConfig[stage];

            return (
              <div
                key={stage}
                className="flex min-h-[360px] flex-col rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
              >
                <div className={`mb-4 flex items-center justify-between border-b pb-3 ${config.theme}`}>
                  <div className="flex items-center gap-2">
                    {config.icon}
                    <h3 className="text-xs font-mono font-bold uppercase tracking-wider">
                      {config.title}
                    </h3>
                  </div>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                    {stageBatches.length}
                  </span>
                </div>

                <div className="flex-1 space-y-3 overflow-y-auto pr-1">
                  {stageBatches.length === 0 ? (
                    <div className="flex h-36 items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50 text-center">
                      <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-400">
                        No linen in this stage
                      </span>
                    </div>
                  ) : (
                    stageBatches.map((batch) => {
                      const elapsedPercent = Math.min(
                        ((batch.elapsedMinutes || 0) / Math.max(batch.estimatedMinutes || 1, 1)) * 100,
                        100,
                      );

                      return (
                        <motion.div
                          key={batch.id}
                          layoutId={`batch-card-${batch.id}`}
                          className="rounded-lg border border-slate-200 bg-slate-50 p-3 shadow-sm"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <p className="text-[10px] font-mono font-bold text-slate-500">
                                {batch.id}
                              </p>
                              <h4 className="mt-0.5 text-sm font-bold capitalize text-slate-950">
                                {batch.type} wash · {batch.itemCount ?? batch.weight} items
                              </h4>
                            </div>
                            <div className="flex shrink-0 flex-col items-end gap-1">
                              {batch.isDelayed && (
                                <span className="rounded bg-amber-100 px-2 py-1 text-[10px] font-bold text-amber-700">
                                  Delayed
                                </span>
                              )}
                              <span className="rounded bg-white px-2 py-1 text-[10px] font-bold text-slate-600">
                                {batch.machineId ? batch.machineId.split(' ')[0] : 'Idle'}
                              </span>
                            </div>
                          </div>

                          {batch.isDelayed && (
                            <div className="mt-2 rounded-lg border border-amber-200 bg-amber-50 p-2 text-xs font-semibold text-amber-800">
                              <p>{batch.delayReason || 'Delay reported'}</p>
                              {Number(batch.delayMinutes || 0) > 0 && (
                                <p className="mt-1 font-mono text-[11px] uppercase tracking-wide">
                                  Delay time: {batch.delayMinutes} min
                                </p>
                              )}
                            </div>
                          )}

                          {stage !== 'completed' && (
                            <div className="mt-3 space-y-1">
                              <div className="flex justify-between text-[10px] font-mono text-slate-500">
                                <span>Remaining</span>
                                <span>
                                  {Math.max((batch.estimatedMinutes || 0) - (batch.elapsedMinutes || 0), 0)}m
                                </span>
                              </div>
                              <div className="h-1.5 overflow-hidden rounded-full bg-white">
                                <div className="h-full rounded-full bg-blue-500" style={{ width: `${elapsedPercent}%` }} />
                              </div>
                            </div>
                          )}

                          <div className="mt-3 flex items-center justify-between border-t border-slate-200 pt-2 text-[10px] text-slate-500">
                            <span className="truncate" title={batch.assignedTo}>
                              {batch.assignedTo}
                            </span>
                            <span className="inline-flex items-center gap-1 font-mono">
                              <Clock className="h-3 w-3" />
                              {batch.estimatedMinutes}m
                            </span>
                          </div>

                          <div className="mt-3 border-t border-slate-200 pt-2">
                            {stage !== 'completed' ? (
                              <div className="grid gap-2 sm:grid-cols-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    batch.isDelayed ? handleResumeBatch(batch) : handleDelayBatch(batch)
                                  }
                                  className={`flex w-full items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-bold ${
                                    batch.isDelayed
                                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                      : 'border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100'
                                  }`}
                                >
                                  {batch.isDelayed ? 'Resume' : 'Delay'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleAdvanceStage(batch.id)}
                                  disabled={batch.isDelayed}
                                  className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-bold text-blue-700 hover:bg-blue-100 disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400"
                                >
                                  Next Stage
                                  <ChevronRight className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => onRestockBatch(batch.id)}
                                className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-700 hover:bg-emerald-100"
                              >
                                <Check className="h-3.5 w-3.5" />
                                Re-stock Clean Linens
                              </button>
                            )}
                          </div>
                        </motion.div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          },
        )}
      </section>
    </div>
  );
}
