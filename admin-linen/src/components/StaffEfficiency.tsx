import React, { useState } from 'react';
import { StaffMember, StaffStatus, StaffRole } from '../types';
import {
  Users,
  UserPlus,
  Circle,
  Coffee,
  LogOut,
  Flame,
  Clock,
  Zap,
  RefreshCw
} from 'lucide-react';
import { motion } from 'motion/react';

interface StaffEfficiencyProps {
  staff: StaffMember[];
  onUpdateStaff: (staff: StaffMember[]) => void;
  onAddLog: (message: string, type: 'info' | 'warning' | 'success' | 'critical', actor: string) => void;
}

export default function StaffEfficiency({
  staff,
  onUpdateStaff,
  onAddLog
}: StaffEfficiencyProps) {
  const [isAdding, setIsAdding] = useState(false);
  const [name, setName] = useState('');
  const [role, setRole] = useState<StaffRole>('Operator');
  const [efficiency, setEfficiency] = useState<number>(92);

  const handleToggleStatus = (id: string, currentStatus: StaffStatus, name: string) => {
    let nextStatus: StaffStatus;
    if (currentStatus === 'active') {
      nextStatus = 'break';
    } else if (currentStatus === 'break') {
      nextStatus = 'offline';
    } else {
      nextStatus = 'active';
    }

    const updated = staff.map(s => {
      if (s.id === id) {
        onAddLog(`Staff member ${name} updated presence state to ${nextStatus.toUpperCase()}.`, 'info', name);
        return { ...s, status: nextStatus };
      }
      return s;
    });

    onUpdateStaff(updated);
  };

  const handlePerformWork = (id: string, name: string) => {
    const updated = staff.map(s => {
      if (s.id === id) {
        if (s.status !== 'active') return s;

        const workDoneAmount = Math.floor(Math.random() * 3) + 1;
        const newCompletions = s.completedToday + workDoneAmount;
        const change = Math.floor(Math.random() * 5) - 2;
        const newEfficiency = Math.min(Math.max(s.efficiency + change, 75), 100);

        onAddLog(
          `Operator processed +${workDoneAmount} completed bundles. Streamlining batch flow. Current tally: ${newCompletions} batches.`,
          'info',
          name
        );

        return {
          ...s,
          completedToday: newCompletions,
          efficiency: newEfficiency
        };
      }
      return s;
    });

    onUpdateStaff(updated);
  };

  const handleRegisterStaff = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    const newStaff: StaffMember = {
      id: 'SF-' + Math.floor(Math.random() * 900 + 100),
      name: name.trim(),
      role,
      status: 'active',
      efficiency: Number(efficiency) || 90,
      completedToday: 0
    };

    onUpdateStaff([...staff, newStaff]);
    onAddLog(`Registered and onboarded new staff attendant: ${newStaff.name} as ${newStaff.role}.`, 'success', 'HR Portal');
    setName('');
    setRole('Operator');
    setEfficiency(92);
    setIsAdding(false);
  };

  return (
    <div className="admin-staff-page space-y-6">
      <div className="admin-staff-hero flex flex-col md:flex-row justify-between items-start md:items-center p-4 bg-zinc-900 border border-zinc-800 rounded-xl gap-4">
        <div>
          <h2 className="text-md font-sans font-bold text-white flex items-center gap-2">
            <Users className="w-5 h-5 text-blue-400" />
            Linen Operators & Fold Attendants
          </h2>
          <p className="text-xs text-zinc-400">
            Onboard operators, log break states, and simulate bundle actions to track active throughput efficiency
          </p>
        </div>

        <button
          onClick={() => setIsAdding(!isAdding)}
          className="admin-staff-add-button w-full md:w-auto bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs px-4 py-2.5 rounded-lg flex items-center justify-center gap-2 transition shrink-0"
        >
          <UserPlus className="w-4 h-4" />
          Onboard Attendant
        </button>
      </div>

      {isAdding && (
        <motion.form
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          onSubmit={handleRegisterStaff}
          className="admin-staff-form p-4 sm:p-5 bg-zinc-900 border border-blue-900/10 rounded-xl space-y-4"
        >
          <div className="border-b border-zinc-850 pb-2">
            <h4 className="text-xs font-bold text-blue-400 font-mono">STAFF ENROLLMENT INTERFACE</h4>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="text-[10px] font-mono text-zinc-400 block mb-1">ATTENDANT FULL NAME</label>
              <input
                type="text"
                placeholder="e.g. John Doe"
                value={name}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => setName(e.target.value)}
                className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 text-white text-xs rounded focus:border-blue-500"
                required
              />
            </div>

            <div>
              <label className="text-[10px] font-mono text-zinc-400 block mb-1">OPERATOR ROLE</label>
              <select
                value={role}
                onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setRole(e.target.value as StaffRole)}
                className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 text-white text-xs rounded focus:border-blue-500"
              >
                <option value="Operator">Operator (Washers & Dryers)</option>
                <option value="Folder">Folder (Packing & Bundling)</option>
                <option value="Supervisor">Supervisor (Linen Audits)</option>
              </select>
            </div>

            <div>
              <label className="text-[10px] font-mono text-zinc-400 block mb-1">INITIAL TARGET EFFICIENCY (%)</label>
              <input
                type="number"
                value={efficiency}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => setEfficiency(Number(e.target.value))}
                className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 text-white text-xs rounded focus:border-blue-500"
                min="50"
                max="100"
              />
            </div>
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2 border-t border-zinc-850">
            <button
              type="button"
              onClick={() => setIsAdding(false)}
              className="w-full sm:w-auto px-4 py-2.5 sm:py-2 bg-zinc-950 border border-zinc-850 text-zinc-400 rounded text-xs transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="w-full sm:w-auto bg-blue-600 hover:bg-blue-700 text-white font-mono px-5 py-2.5 sm:py-2 rounded text-xs font-semibold transition"
            >
              INDUCT ATTENDANT
            </button>
          </div>
        </motion.form>
      )}

      <div className="admin-staff-table-wrap overflow-x-auto rounded-lg border border-zinc-800 bg-zinc-900">
        <table className="admin-staff-table w-full min-w-[940px] border-collapse text-left xl:min-w-0">
          <thead className="border-b border-zinc-800 bg-zinc-950">
            <tr className="text-[10px] font-mono uppercase text-zinc-500">
              <th className="px-4 py-3 font-semibold">Attendant</th>
              <th className="px-3 py-3 font-semibold">Role</th>
              <th className="px-3 py-3 font-semibold">Status</th>
              <th className="px-3 py-3 text-right font-semibold">Completed</th>
              <th className="px-3 py-3 text-right font-semibold">Efficiency</th>
              <th className="px-3 py-3 font-semibold">Roster Tier</th>
              <th className="px-4 py-3 text-right font-semibold">Shift Management</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-800">
            {staff.map((attendant) => {
              let statusBadge = (
                <span className="admin-staff-status is-active inline-flex items-center gap-1 rounded-full border border-blue-500/20 bg-blue-500/10 px-2.5 py-1 text-[10px] font-bold text-blue-400">
                  <Circle className="h-2.5 w-2.5 fill-current text-blue-400 animate-pulse" />
                  Active
                </span>
              );

              if (attendant.status === 'break') {
                statusBadge = (
                  <span className="admin-staff-status is-break inline-flex items-center gap-1 rounded-full border border-blue-500/20 bg-blue-500/10 px-2.5 py-1 text-[10px] font-bold text-blue-400">
                    <Coffee className="h-3.5 w-3.5" />
                    On break
                  </span>
                );
              } else if (attendant.status === 'offline') {
                statusBadge = (
                  <span className="admin-staff-status is-offline inline-flex items-center gap-1 rounded-full border border-zinc-700 bg-zinc-800/80 px-2.5 py-1 text-[10px] font-semibold text-zinc-400">
                    <LogOut className="h-3.5 w-3.5 text-zinc-500" />
                    Offline
                  </span>
                );
              }

              let scoreColor = 'text-blue-400';
              let scoreLabel = 'Standard Attendant';
              let scoreIcon = <Clock className="h-4 w-4 text-zinc-400" />;

              if (attendant.efficiency >= 95) {
                scoreColor = 'text-blue-400';
                scoreLabel = 'Master Specialist';
                scoreIcon = <Flame className="h-4 w-4 text-blue-500 animate-pulse" />;
              } else if (attendant.efficiency < 90) {
                scoreColor = 'text-blue-400';
                scoreLabel = 'Audit Pending';
                scoreIcon = <Zap className="h-4 w-4 text-blue-500" />;
              }

              return (
                <motion.tr
                  key={attendant.id}
                  layout
                  className="transition-colors hover:bg-zinc-950/40"
                >
                  <td className="px-4 py-3">
                    <div className="text-sm font-semibold text-white">{attendant.name}</div>
                    <div className="mt-0.5 text-[10px] font-mono text-zinc-500">{attendant.id}</div>
                  </td>
                  <td className="px-3 py-3">
                    <span className={`admin-staff-role admin-staff-role-${attendant.role.toLowerCase().replace(/\s+/g, '-')} inline-flex rounded border border-zinc-800 bg-zinc-950 px-2 py-1 text-[10px] font-mono text-zinc-400`}>
                      {attendant.role}
                    </span>
                  </td>
                  <td className="px-3 py-3">{statusBadge}</td>
                  <td className="px-3 py-3 text-right font-mono text-sm font-bold text-white">
                    {attendant.completedToday}
                    <span className="admin-staff-batches-label ml-1 text-[10px] font-normal text-zinc-500">batches</span>
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex items-center justify-end gap-1 font-mono">
                      <strong className={`text-sm ${scoreColor}`}>{attendant.efficiency}%</strong>
                      {scoreIcon}
                    </div>
                  </td>
                  <td className={`px-3 py-3 text-xs font-medium ${scoreColor}`}>{scoreLabel}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-2">
                      <button
                        onClick={() => handleToggleStatus(attendant.id, attendant.status, attendant.name)}
                        className="admin-staff-action is-cycle inline-flex items-center gap-1.5 rounded border border-zinc-800 bg-zinc-950 px-2.5 py-2 text-[10px] font-mono text-zinc-300 transition hover:bg-zinc-800"
                        title="Cycle attendant status"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        Cycle Status
                      </button>
                      <button
                        onClick={() => handlePerformWork(attendant.id, attendant.name)}
                        disabled={attendant.status !== 'active'}
                        className="admin-staff-action is-process inline-flex items-center gap-1.5 rounded border border-blue-600/20 bg-blue-600/10 px-2.5 py-2 text-[10px] font-mono font-bold text-blue-400 transition hover:bg-blue-600/25 disabled:opacity-30 disabled:hover:bg-blue-600/10"
                        title="Simulate processing batches"
                      >
                        <Zap className="h-3.5 w-3.5" />
                        Process Bundle
                      </button>
                    </div>
                  </td>
                </motion.tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
