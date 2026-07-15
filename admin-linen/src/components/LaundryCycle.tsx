import React, { useState } from 'react';
import { CycleTimingRule, LaundryBatch, BatchStatus, BatchType, StaffMember } from '../types';
import { 
  Play, 
  RotateCw, 
  Wind, 
  Layers, 
  CheckCircle2, 
  Check, 
  Plus, 
  Calendar, 
  Clock, 
  ArrowRight,
  Activity,
  Award,
  ChevronRight,
  Gauge
} from 'lucide-react';
import { motion } from 'motion/react';

interface LaundryCycleProps {
  batches: LaundryBatch[];
  cycleTimingRules: CycleTimingRule[];
  staff: StaffMember[];
  onUpdateBatches: (batches: LaundryBatch[]) => void;
  onDispatchBatch: (batch: LaundryBatch) => boolean;
  onRestockBatch: (batchId: string) => void;
  onAddLog: (message: string, type: 'info' | 'warning' | 'success' | 'critical', actor: string) => void;
}

const statusWorkflow: BatchStatus[] = ['pending', 'washing', 'drying', 'folding', 'completed'];

function getAutoEstimatedMinutes(timingRules: CycleTimingRule[], itemCount: number) {
  const maxEnd = Math.max(...timingRules.map((rule) => rule.end));
  const baseMinutes = Number.isFinite(maxEnd) && maxEnd > 0 ? maxEnd : 100;
  const safeCount = Math.min(Math.max(Number(itemCount) || 1, 1), 500);
  const volumeFactor =
    safeCount <= 50
      ? 0.8 + (safeCount / 50) * 0.2
      : 1 + ((safeCount - 50) / 450) * 0.6;

  return Math.round(baseMinutes * volumeFactor);
}

export default function LaundryCycle({
  batches,
  cycleTimingRules,
  staff,
  onUpdateBatches,
  onDispatchBatch,
  onRestockBatch,
  onAddLog
}: LaundryCycleProps) {
  // New batch form state
  const [isCreating, setIsCreating] = useState(false);
  const [itemCount, setItemCount] = useState<number>(30);
  const [type, setType] = useState<BatchType>('sheets');
  const [assignedStaff, setAssignedStaff] = useState<string>('');
  const autoEstimatedMinutes = getAutoEstimatedMinutes(cycleTimingRules, itemCount);

  // Advances a laundry batch to the next phase
  const handleAdvanceStage = (id: string) => {
    const updated = batches.map(batch => {
      if (batch.id === id) {
        const currentIdx = statusWorkflow.indexOf(batch.status);
        if (currentIdx !== -1 && currentIdx < statusWorkflow.length - 1) {
          const newStatus = statusWorkflow[currentIdx + 1];
          let machineId = batch.machineId;

          // Compute realistic system machine assignments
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
            batch.assignedTo || 'System Engine'
          );

          return {
            ...batch,
            status: newStatus,
            machineId,
            elapsedMinutes: newStatus === 'completed' ? batch.estimatedMinutes : Math.floor(batch.estimatedMinutes * 0.4)
          };
        }
      }
      return batch;
    });

    onUpdateBatches(updated);
  };

  const handleCreateBatch = (e: React.FormEvent) => {
    e.preventDefault();
    const staffChoice = assignedStaff || (staff.length > 0 ? staff[0].name : 'Marcus Sterling');
    
    const newBatch: LaundryBatch = {
      id: 'B-' + Math.floor(Math.random() * 900 + 1000),
      weight: Number(itemCount),
      itemCount: Number(itemCount),
      type,
      status: 'washing',
      assignedTo: staffChoice,
      machineId: 'Washer #1',
      startedAt: new Date().toISOString(),
      estimatedMinutes: autoEstimatedMinutes,
      elapsedMinutes: 0
    };

    const dispatched = onDispatchBatch(newBatch);
    if (!dispatched) {
      return;
    }

    onAddLog(`Dispatched new batch list entry: ${newBatch.id} - ${newBatch.itemCount} ${newBatch.type} items. Auto allotted time: ${newBatch.estimatedMinutes} minutes. Assigned to operator: ${newBatch.assignedTo}.`, 'info', 'Shift Lead');
    setIsCreating(false);
  };

  return (
    <div className="space-y-6">
      {/* Interactive dispatch widget header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center p-4 bg-zinc-900 border border-zinc-800 rounded-xl gap-4">
        <div>
          <h2 className="text-md font-sans font-bold text-white flex items-center gap-2">
            <Gauge className="w-5 h-5 text-blue-400" />
            Active Batches & Processing Bay
          </h2>
          <p className="text-xs text-zinc-400">Dispatch, assign state, and advance batches in real-time through the washing line cycles</p>
        </div>

        <button
          onClick={() => setIsCreating(!isCreating)}
          className="w-full md:w-auto bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs px-4 py-2.5 rounded-lg flex items-center justify-center gap-2 transition"
        >
          <Plus className="w-4.5 h-4.5" />
          Dispatch New Batch
        </button>
      </div>

      {false && (
        <motion.section>
          <div className="hidden">
              {cycleTimingRules.map((rule) => (
                <span key={`${rule.start}-${rule.end}-${rule.status}`} className="rounded bg-zinc-900 px-2 py-1.5 text-[11px] font-semibold capitalize text-zinc-300">
                  {rule.start === rule.end ? rule.start : `${rule.start}-${rule.end}`} min · {rule.status}
                </span>
              ))}
            </div>
        </motion.section>
      )}

      {/* Dispatch form expandable */}
      {isCreating && (
        <motion.form
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          onSubmit={handleCreateBatch}
          className="p-4 sm:p-5 bg-zinc-900 border-2 border-blue-900/20 rounded-xl space-y-4"
        >
          <div className="border-b border-zinc-800 pb-2">
            <h4 className="text-sm font-bold text-blue-400 font-mono">NEW BATCH METRICS</h4>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div>
              <label className="text-[10px] font-mono text-zinc-400 block mb-1">NUMBER OF ITEMS</label>
              <input
                type="number"
                value={itemCount}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => setItemCount(Number(e.target.value))}
                className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 text-white text-xs rounded focus:border-blue-500"
                min="1"
                max="500"
                required
              />
            </div>

            <div>
              <label className="text-[10px] font-mono text-zinc-400 block mb-1">TYPE OF WASH</label>
              <select
                value={type}
                onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setType(e.target.value as BatchType)}
                className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 text-white text-xs rounded focus:border-blue-500 capitalize"
              >
                <option value="sheets">Bedding Sheets</option>
                <option value="towels">Bath Towels</option>
                <option value="delicates">Delicates & Robes</option>
                <option value="heavy_duty">Staff Aprons</option>
                <option value="standard">Standard Mix</option>
              </select>
            </div>

            <div>
              <label className="text-[10px] font-mono text-zinc-400 block mb-1">ASSIGNED ATTENDANT</label>
              <select
                value={assignedStaff}
                onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setAssignedStaff(e.target.value)}
                className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 text-white text-xs rounded focus:border-blue-500"
              >
                <option value="">-- Choose Operator --</option>
                {staff.map(s => (
                  <option key={s.id} value={s.name}>{s.name} ({s.role})</option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-[10px] font-mono text-zinc-400 block mb-1">AUTO ALLOTTED TIME</label>
              <input
                type="text"
                value={`${autoEstimatedMinutes} minutes`}
                readOnly
                className="w-full px-3 py-2 bg-zinc-950 border border-blue-900/50 text-blue-300 text-xs rounded"
              />
              <p className="mt-1 text-[10px] text-zinc-500">
                Updates automatically from the entered item count.
              </p>
            </div>
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2 border-t border-zinc-800">
            <button
              type="button"
              onClick={() => setIsCreating(false)}
              className="w-full sm:w-auto px-4 py-2.5 sm:py-2 bg-zinc-950 border border-zinc-850 hover:bg-zinc-800 rounded text-zinc-400 text-xs transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="w-full sm:w-auto bg-blue-600 hover:bg-blue-700 text-white px-5 py-2.5 sm:py-2 rounded text-xs font-semibold font-mono transition"
            >
              DISPATCH TO WASH LINE
            </button>
          </div>
        </motion.form>
      )}

      {/* Stages columns - horizontal layout representing the pipeline */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        
        {/* Loop through each column state */}
        {(['washing', 'drying', 'folding', 'completed'] as BatchStatus[]).map((colStatus) => {
          const colBatches = batches.filter(b => b.status === colStatus);

          let headerTheme = 'text-blue-400 border-blue-500/20';
          let icon = <RotateCw className="w-4 h-4 text-blue-400 animate-spin-slow" />;
          let colTitle = 'WASH BAY';

          if (colStatus === 'drying') {
            headerTheme = 'text-blue-400 border-blue-500/20';
            icon = <Wind className="w-4 h-4 text-blue-400 animate-pulse" />;
            colTitle = 'HEAT DRY BAY';
          } else if (colStatus === 'folding') {
            headerTheme = 'text-blue-400 border-blue-500/20';
            icon = <Layers className="w-4 h-4 text-blue-400" />;
            colTitle = 'FOLD & BUNDLE';
          } else if (colStatus === 'completed') {
            headerTheme = 'text-zinc-300 border-zinc-700';
            icon = <CheckCircle2 className="w-4 h-4 text-zinc-400" />;
            colTitle = 'FINISHED SYSTEM';
          }

          return (
            <div key={colStatus} className="bg-zinc-900 border border-zinc-850 rounded-xl p-4 flex flex-col min-h-[280px] md:h-[520px]">
              
              {/* Header column title */}
              <div className={`flex justify-between items-center pb-2 border-b mb-4 ${headerTheme}`}>
                <div className="flex items-center gap-2">
                  {icon}
                  <h3 className="text-xs font-mono font-bold tracking-widest">{colTitle}</h3>
                </div>
                <span className="text-[10px] bg-zinc-800 text-zinc-400 px-2 py-0.5 rounded-full font-mono font-bold">
                  {colBatches.length}
                </span>
              </div>

              {/* Items list inside column */}
              <div className="flex-1 overflow-y-auto space-y-3.5 pr-1 scrollbar-thin">
                {colBatches.length === 0 ? (
                  <div className="h-40 border border-dashed border-zinc-800 rounded-lg flex flex-col items-center justify-center text-center p-4">
                    <span className="text-[10px] text-zinc-600 font-mono">VACANT PIPELINE</span>
                  </div>
                ) : (
                  colBatches.map((batch) => {
                    const elapsedPct = Math.min((batch.elapsedMinutes / batch.estimatedMinutes) * 100, 100);

                    return (
                      <motion.div
                        key={batch.id}
                        layoutId={`batch-card-${batch.id}`}
                        className="bg-zinc-950 border border-zinc-800 rounded-lg p-3.5 relative overflow-hidden group hover:border-zinc-700 transition"
                      >
                        <div className="flex justify-between items-start">
                          <div>
                            <span className="text-[9px] font-mono text-zinc-400">{batch.id}</span>
                            <h4 className="text-xs font-bold text-white capitalize mt-0.5">
                              {batch.type} wash · {batch.itemCount ?? batch.weight} items
                            </h4>
                          </div>

                          <span className="text-[9px] text-zinc-400 font-mono bg-zinc-900 px-1.5 py-0.5 rounded font-bold">
                            {batch.machineId ? batch.machineId.split(' ')[0] : 'Idle'}
                          </span>
                        </div>

                        {/* Progress Meter bar */}
                        {colStatus !== 'completed' && (
                          <div className="mt-3.5 space-y-1">
                            <div className="flex justify-between text-[9px] text-zinc-500 font-mono">
                              <span>Estimated time remaining</span>
                              <span>{batch.estimatedMinutes - batch.elapsedMinutes} mins</span>
                            </div>
                            <div className="w-full bg-zinc-900 h-1 rounded-full overflow-hidden">
                              <div 
                                className={`h-1 rounded-full ${
                                  colStatus === 'washing' ? 'bg-blue-500' :
                                  colStatus === 'drying' ? 'bg-blue-500' : 'bg-blue-500'
                                }`} 
                                style={{ width: `${elapsedPct}%` }}
                              />
                            </div>
                          </div>
                        )}

                        <div className="flex items-center justify-between text-[10px] text-zinc-500 border-t border-zinc-900 pt-2 px-0.5 mt-3">
                          <span className="truncate max-w-[100px]" title={batch.assignedTo}>
                            👤 {batch.assignedTo}
                          </span>

                          <span className="text-[9px] font-mono bg-zinc-900 px-1 py-0.5 rounded text-zinc-400 flex items-center gap-1">
                            <Clock className="w-3 h-3 text-zinc-500" />
                            {batch.estimatedMinutes}m avg
                          </span>
                        </div>

                        {/* Actions buttons inside the cards context */}
                        <div className="mt-3 pt-2.5 border-t border-zinc-900 flex justify-end gap-1.5">
                          {colStatus !== 'completed' ? (
                            <button
                              onClick={() => handleAdvanceStage(batch.id)}
                              className="w-full flex items-center justify-center gap-1.5 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 hover:text-white px-2 py-1.5 rounded text-[10px] font-mono font-medium text-zinc-400 transition"
                            >
                              <span>Next stage</span>
                              <ChevronRight className="w-3.5 h-3.5" />
                            </button>
                          ) : (
                            <button
                              onClick={() => onRestockBatch(batch.id)}
                              className="w-full bg-blue-600 hover:bg-blue-700 text-white px-2 py-1.5 rounded text-[10px] font-mono font-bold transition flex items-center justify-center gap-1.5"
                            >
                              <Check className="w-3.5 h-3.5" />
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
        })}
      </div>

    </div>
  );
}
