import React from 'react';
import { LinenItem, LaundryBatch, StaffMember, SystemLog } from '../types';
import {
  RotateCw,
  Users,
  AlertTriangle,
  Activity,
  Inbox,
} from 'lucide-react';
import { motion } from 'motion/react';

interface AnalyticsDashboardProps {
  items: LinenItem[];
  batches: LaundryBatch[];
  staff: StaffMember[];
  logs: SystemLog[];
  onAddLog: (message: string, type: 'info' | 'warning' | 'success' | 'critical', actor: string) => void;
  onClearLogs: () => void;
  linenRequests: {
    id: number;
    user: string;
    roomNo: string;
    item: string;
    quantity: number;
    status: 'Pending' | 'Approved' | 'Accepted' | 'Rejected' | 'Completed' | 'Issued' | 'Received';
    createdAt: string;
  }[];
  requestError: string;
  onRefreshRequests: () => void;
}

function getRequestItemParts(itemSummary: string, fallbackQuantity: number) {
  const parts = itemSummary
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const match = part.match(/^(.*?)\s+x(\d+)$/i);

      if (!match) {
        return {
          item: part,
          quantity: fallbackQuantity,
        };
      }

      return {
        item: match[1].trim(),
        quantity: Number(match[2]),
      };
    });

  return parts.length ? parts : [{ item: itemSummary, quantity: fallbackQuantity }];
}

export default function AnalyticsDashboard({
  items,
  batches,
  staff,
  logs,
  onAddLog,
  onClearLogs,
  linenRequests,
  requestError,
  onRefreshRequests
}: AnalyticsDashboardProps) {
  // Compute metrics
  const activeBatchesValue = batches.filter(b => b.status !== 'completed').length;
  // Dirty Linen Sum
  const totalDirtyLinen = items.reduce((acc, i) => acc + i.dirty, 0);
  // Total in Circulation
  const totalLinen = items.reduce((acc, i) => acc + i.total, 0);
  const dirtyPercentage = totalLinen ? Math.round((totalDirtyLinen / totalLinen) * 100) : 0;

  // Active staff
  const activeStaffCount = staff.filter(s => s.status === 'active').length;

  // Alerts
  const warnings = logs.filter(l => l.type === 'warning' || l.type === 'critical');
  const requestStatusCounts = {
    accepted: linenRequests.filter((request) => request.status === 'Accepted').length,
    issued: linenRequests.filter((request) => request.status === 'Issued').length,
    rejected: linenRequests.filter((request) => request.status === 'Rejected').length,
  };
  const topRequestedItems = Object.entries(
    linenRequests.reduce<Record<string, number>>((summary, request) => {
      getRequestItemParts(request.item, request.quantity).forEach((itemPart) => {
        summary[itemPart.item] = (summary[itemPart.item] || 0) + itemPart.quantity;
      });
      return summary;
    }, {}),
  )
    .sort(([, firstQuantity], [, secondQuantity]) => secondQuantity - firstQuantity)
    .slice(0, 4);
  return (
    <div className="space-y-6">
      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Active Cycles */}
        <motion.div 
          id="kpi-active"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-zinc-900 border border-zinc-800 rounded-xl p-5 relative overflow-hidden"
        >
          <div className="absolute right-4 top-4 bg-blue-500/10 p-2 rounded-lg text-blue-400">
            <RotateCw className="w-5 h-5 animate-spin-slow" />
          </div>
          <span className="text-xs text-zinc-400 font-mono tracking-wider">ACTIVE CYCLES</span>
          <h3 className="text-3xl font-sans font-bold text-white mt-1">{activeBatchesValue}</h3>
          <p className="text-xs text-zinc-500 mt-2 flex items-center gap-1">
            <Activity className="w-3.5 h-3.5 text-blue-400" />
            <span>Currently running washes / drys</span>
          </p>
        </motion.div>

        {/* Dirty Linen Ratio */}
        <motion.div 
          id="kpi-dirty"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.05 }}
          className="bg-zinc-900 border border-zinc-800 rounded-xl p-5 relative overflow-hidden"
        >
          <div className="absolute right-4 top-4 bg-blue-500/10 p-2 rounded-lg text-blue-400">
            <Inbox className="w-5 h-5" />
          </div>
          <span className="text-xs text-zinc-400 font-mono tracking-wider">DIRTY RATIO</span>
          <h3 className="admin-dirty-ratio-level text-3xl font-sans font-bold mt-1">{dirtyPercentage}%</h3>
          
          <div className="w-full bg-zinc-800 h-1.5 rounded-full mt-3 overflow-hidden">
            <div 
              className="admin-dirty-ratio-bar h-1.5 rounded-full"
              style={{ width: `${dirtyPercentage}%` }}
            />
          </div>
          <p className="text-xs text-zinc-500 mt-2">{totalDirtyLinen} of {totalLinen} items awaiting clean</p>
        </motion.div>

        {/* Staff Active */}
        <motion.div 
          id="kpi-staff"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="bg-zinc-900 border border-zinc-800 rounded-xl p-5 relative overflow-hidden"
        >
          <div className="absolute right-4 top-4 bg-blue-500/10 p-2 rounded-lg text-blue-400">
            <Users className="w-5 h-5" />
          </div>
          <span className="text-xs text-zinc-400 font-mono tracking-wider">STAFF ON DUTY</span>
          <h3 className="text-3xl font-sans font-bold text-white mt-1">{activeStaffCount} / {staff.length}</h3>
          <p className="text-xs text-blue-400 mt-2 flex items-center gap-1">
            <span className="w-1.5 h-1.5 bg-blue-500 rounded-full animate-ping" />
            <span>Shift efficiency: {Math.round(staff.reduce((acc, s) => acc + s.efficiency, 0) / staff.length)}% avg</span>
          </p>
        </motion.div>

        {/* System Warnings */}
        <motion.div 
          id="kpi-warnings"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15 }}
          className={`border rounded-xl p-5 relative overflow-hidden transition-colors ${
            warnings.length > 0 
              ? 'bg-blue-950/20 border-blue-900/50 text-blue-300' 
              : 'bg-zinc-900 border-zinc-800 text-zinc-300'
          }`}
        >
          <div className={`absolute right-4 top-4 p-2 rounded-lg ${
            warnings.length > 0 ? 'bg-blue-500/20 text-blue-400' : 'bg-zinc-800 text-zinc-400'
          }`}>
            <AlertTriangle className="w-5 h-5 animate-pulse" />
          </div>
          <span className="text-xs text-zinc-400 font-mono tracking-wider">CRITICAL ALERTS</span>
          <h3 className="text-3xl font-sans font-bold text-white mt-1">{warnings.length}</h3>
          <p className="text-xs text-zinc-500 mt-2 flex items-center gap-1 truncate">
            {warnings.length > 0 ? (
              <span className="text-blue-400 font-medium truncate">{warnings[0].message}</span>
            ) : (
              <span>All machinery & stock fully balanced</span>
            )}
          </p>
        </motion.div>
      </div>

      <div className="grid grid-cols-1 gap-4">
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-lg font-bold text-slate-950">Live Request Overview</h3>
              <p className="text-xs text-slate-500">Current request movement and most requested linen.</p>
            </div>
            <button
              type="button"
              onClick={onRefreshRequests}
              className="w-fit rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-900 shadow-sm hover:bg-slate-50"
            >
              Refresh
            </button>
          </div>

          {requestError && (
            <p className="mb-4 rounded-lg border border-slate-300 bg-slate-50 p-3 text-sm text-slate-700">
              {requestError}
            </p>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {[
              ['Accepted', requestStatusCounts.accepted],
              ['Issued', requestStatusCounts.issued],
              ['Rejected', requestStatusCounts.rejected],
            ].map(([label, value]) => (
              <div key={label} className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                <p className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-500">{label}</p>
                <p className="mt-2 text-2xl font-bold text-slate-950">{value}</p>
              </div>
            ))}
          </div>

          <div className="mt-5 overflow-x-auto rounded-lg border border-slate-200">
            <table className="min-w-[560px] w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-100">
                <tr>
                  <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-slate-500">Requested Item</th>
                  <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-slate-500">Total Qty</th>
                  <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-slate-500">Share</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {topRequestedItems.map(([itemName, quantity]) => {
                  const totalRequestedQuantity = linenRequests.reduce((sum, request) => sum + request.quantity, 0);
                  const share = totalRequestedQuantity ? Math.round((quantity / totalRequestedQuantity) * 100) : 0;

                  return (
                    <tr key={itemName} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-semibold text-slate-950">{itemName}</td>
                      <td className="px-4 py-3 text-slate-700">{quantity}</td>
                      <td className="px-4 py-3 text-slate-700">{share}%</td>
                    </tr>
                  );
                })}
                {topRequestedItems.length === 0 && (
                  <tr>
                    <td className="px-4 py-5 text-center text-sm text-slate-500" colSpan={3}>
                      No request data yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

      </div>

      {false && (
      <div className="grid grid-cols-1 gap-6">
        
        {/* Dynamic Inventory Status SVG Chart (Bento Card 1) */}
        {false && (
        <div id="chart-inventory" className="bg-zinc-900 border border-zinc-800 rounded-xl p-4 sm:p-5 lg:col-span-2">
          <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 mb-4">
            <div className="min-w-0">
              <h3 className="text-md font-sans font-semibold text-white">Linen Distribution & Health</h3>
              <p className="text-xs text-zinc-400">Relative allocation across bedding, bath, and dining wares</p>
            </div>
            <span className="w-fit shrink-0 text-xs font-mono bg-zinc-800 text-zinc-300 px-2 py-1 rounded">Total: {totalLinen} items</span>
          </div>

          <div className="space-y-4">
            {items.slice(0, 5).map((item) => {
              const dirtyPct = (item.dirty / item.total) * 100;
              const cleanPct = (item.available / item.total) * 100;
              const inUsePct = (item.inUse / item.total) * 100;

              return (
                <div key={item.id} className="space-y-1">
                  <div className="flex flex-col sm:flex-row sm:justify-between gap-0.5 text-xs">
                    <span className="text-white font-medium">{item.name}</span>
                    <span className="text-[10px] sm:text-xs text-zinc-400 font-mono">
                      {item.available} Clean · {item.inUse} In Rooms · {item.dirty} Dirty
                    </span>
                  </div>
                  {/* Segmented Progress Bar */}
                  <div className="flex h-3 w-full bg-zinc-800 rounded-md overflow-hidden text-[9px] text-white font-mono">
                    <div 
                      className="bg-blue-500 h-full flex items-center justify-center font-bold" 
                      style={{ width: `${cleanPct}%` }}
                      title={`Clean: ${item.available}`}
                    >
                      {cleanPct > 15 && `${Math.round(cleanPct)}%`}
                    </div>
                    <div 
                      className="bg-blue-500 h-full flex items-center justify-center font-bold" 
                      style={{ width: `${inUsePct}%` }}
                      title={`In Use: ${item.inUse}`}
                    >
                      {inUsePct > 15 && `${Math.round(inUsePct)}%`}
                    </div>
                    <div 
                      className="bg-blue-500 h-full flex items-center justify-center font-bold" 
                      style={{ width: `${dirtyPct}%` }}
                      title={`Dirty: ${item.dirty}`}
                    >
                      {dirtyPct > 15 && `${Math.round(dirtyPct)}%`}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
        )}

        {/* Machine Live Status Compact */}
        <div id="machine-grid" className="bg-zinc-900 border border-zinc-800 rounded-xl p-4 sm:p-5">
          <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 mb-3">
            <div className="min-w-0">
              <h3 className="text-md font-sans font-semibold text-white">Machine Status</h3>
              <p className="text-xs text-zinc-400">Live state and wear telemetry for core washers & dryers</p>
            </div>
            <span className="w-fit shrink-0 text-xs font-mono bg-zinc-800 text-zinc-300 px-2 py-1 rounded">Stations: 8</span>
          </div>

          <div className="space-y-3">
            {[
              { id: 'Washer #1', type: 'washer', status: 'Washing', batch: 'B-1024', wear: 12, temp: '62°C' },
              { id: 'Dryer #3', type: 'dryer', status: 'Drying', batch: 'B-1025', wear: 34, temp: '85°C' },
              { id: 'Washer #3', type: 'washer', status: 'Balanced', batch: 'None', wear: 88, temp: 'Cold', alert: true },
              { id: 'Flat Ironer', type: 'ironer', status: 'Standby', batch: 'None', wear: 5, temp: '160°C' },
            ].map((mach, idx) => (
              <div 
                key={idx} 
                className={`p-3 rounded-lg border flex justify-between items-center gap-3 ${
                  mach.alert 
                    ? 'border-blue-900 bg-blue-950/10 text-blue-300' 
                    : 'border-zinc-800 bg-zinc-950/40 text-zinc-300'
                }`}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <div className={`p-1.5 rounded-md ${mach.alert ? 'bg-blue-500/10' : 'bg-zinc-800'}`}>
                    <RotateCw className={`w-4 h-4 ${mach.status === 'Washing' || mach.status === 'Drying' ? 'animate-spin-slow' : ''}`} />
                  </div>
                  <div className="min-w-0">
                    <h4 className="truncate text-xs font-semibold text-white">{mach.id}</h4>
                    <p className="text-[10px] text-zinc-500">{mach.type.toUpperCase()} · Wear {mach.wear}%</p>
                  </div>
                </div>

                <div className="shrink-0 text-right">
                  <span className={`text-[10px] px-2 py-0.5 rounded font-mono font-medium ${
                    mach.status === 'Washing' ? 'bg-blue-500/15 text-blue-400' :
                    mach.status === 'Drying' ? 'bg-blue-500/15 text-blue-400' :
                    mach.alert ? 'bg-blue-500/20 text-blue-400 font-bold' : 'bg-zinc-800 text-zinc-400'
                  }`}>
                    {mach.status}
                  </span>
                  <p className="text-[9px] text-zinc-500 font-mono mt-0.5">{mach.temp}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
      )}
    </div>
  );
}
