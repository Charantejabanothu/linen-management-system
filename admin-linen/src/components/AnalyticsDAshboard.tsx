import React from 'react';
import { DirtyCollectionRecord, LinenItem, LaundryBatch, StaffMember, SystemLog } from '../types';
import {
  Activity,
  AlertTriangle,
  Inbox,
  Layers,
  RotateCw,
  Send,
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
    userId?: string | null;
    roomNo: string;
    item: string;
    quantity: number;
    status: 'Pending' | 'Approved' | 'Accepted' | 'Rejected' | 'Completed' | 'Issued' | 'Received';
    createdAt: string;
  }[];
  requestError: string;
  onRefreshRequests: () => void;
  dirtyCollections: DirtyCollectionRecord[];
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

function normalizeMatchText(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, '');
}

function normalizeAccountName(value: string) {
  return normalizeMatchText(value)
    .replace(/^(user|admin|support)/, '')
    .replace(/\d+$/, '');
}

function getRequestPersonKeys(request: { user: string; userId?: string | null }) {
  return new Set(
    [
      normalizeMatchText(request.userId || ''),
      normalizeAccountName(request.userId || ''),
      normalizeMatchText(request.user || ''),
    ].filter(Boolean),
  );
}

function getDirtyRecordPersonKeys(record: DirtyCollectionRecord) {
  return new Set(
    [
      normalizeMatchText(record.userId || ''),
      normalizeAccountName(record.userId || ''),
      normalizeMatchText(record.supportStaffId || ''),
      normalizeAccountName(record.supportStaffId || ''),
      normalizeMatchText(record.collectedBy || ''),
    ].filter(Boolean),
  );
}

function hasSharedKey(firstKeys: Set<string>, secondKeys: Set<string>) {
  return Array.from(firstKeys).some((key) => secondKeys.has(key));
}

function formatCollectionTime(collectedAt: string) {
  return new Date(collectedAt).toLocaleString([], {
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatTypeLabel(value: string) {
  return value
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function getInventoryBalanceForItem(item: LinenItem) {
  const readyToIssue = Math.max(Number(item.available || 0), 0);
  const dirty = Math.max(Number(item.dirty || 0), 0);
  const recordedInUse = Math.max(Number(item.inUse || 0), 0);
  const recordedTotal = Math.max(Number(item.total || 0), 0);
  const balancedInUse = Math.max(recordedInUse, recordedTotal - readyToIssue - dirty, 0);
  const total = Math.max(recordedTotal, readyToIssue + balancedInUse + dirty);

  return {
    total,
    readyToIssue,
    inUse: balancedInUse,
    dirty,
  };
}

function isUserDirtyReturn(record: DirtyCollectionRecord) {
  const source = String(record.source || '').toLowerCase();
  const attachedUserId = String(record.userId || record.supportStaffId || '').toUpperCase();

  if (source === 'user') {
    return Boolean(attachedUserId || record.collectedBy);
  }

  if (source && source !== 'manual') {
    return false;
  }

  return Boolean(attachedUserId) && !attachedUserId.startsWith('SUPPORT') && !attachedUserId.startsWith('ADMIN');
}

function getIssuedReturnBalance(
  linenRequests: AnalyticsDashboardProps['linenRequests'],
  dirtyCollections: DirtyCollectionRecord[],
) {
  const issuedEntries = linenRequests
    .filter((request) => request.status === 'Accepted' || request.status === 'Issued' || request.status === 'Received')
    .flatMap((request) =>
      getRequestItemParts(request.item, Number(request.quantity || 0)).map((itemPart) => ({
        requestId: request.id,
        user: request.user,
        userId: request.userId || '',
        item: itemPart.item,
        itemKey: normalizeMatchText(itemPart.item),
        personKeys: getRequestPersonKeys(request),
        issued: Math.max(Number(itemPart.quantity || 0), 0),
        returned: 0,
      })),
    )
    .filter((entry) => entry.itemKey && entry.personKeys.size > 0 && entry.issued > 0);

  dirtyCollections
    .filter(isUserDirtyReturn)
    .forEach((record) => {
      const recordItemKey = normalizeMatchText(record.itemType || '');
      const recordPersonKeys = getDirtyRecordPersonKeys(record);
      let remaining = Math.max(Number(record.quantity || 0), 0);

      if (!recordItemKey || recordPersonKeys.size === 0 || remaining <= 0) {
        return;
      }

      issuedEntries.forEach((entry) => {
        if (remaining <= 0 || entry.itemKey !== recordItemKey || !hasSharedKey(entry.personKeys, recordPersonKeys)) {
          return;
        }

        const availableToReturn = Math.max(entry.issued - entry.returned, 0);
        const appliedReturn = Math.min(availableToReturn, remaining);
        entry.returned += appliedReturn;
        remaining -= appliedReturn;
      });
    });

  const issued = issuedEntries.reduce((sum, entry) => sum + entry.issued, 0);
  const returned = issuedEntries.reduce((sum, entry) => sum + entry.returned, 0);

  return {
    issued,
    returned,
    inUse: Math.max(issued - returned, 0),
    rows: issuedEntries.map((entry) => ({
      requestId: entry.requestId,
      user: entry.user,
      userId: entry.userId,
      item: entry.item,
      issued: entry.issued,
      returned: entry.returned,
      inUse: Math.max(entry.issued - entry.returned, 0),
    })),
  };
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
  onRefreshRequests,
  dirtyCollections
}: AnalyticsDashboardProps) {
  const [openKpiDetail, setOpenKpiDetail] = React.useState<'total' | 'active' | 'dirty' | 'damaged' | null>(null);
  const [showAllDirtyCollections, setShowAllDirtyCollections] = React.useState(false);
  // Compute metrics
  const totalCollectedDirty = dirtyCollections.reduce(
    (sum, record) => sum + Math.max(Number(record.quantity || 0), 0),
    0,
  );
  const issuedReturnBalance = getIssuedReturnBalance(linenRequests, dirtyCollections);
  // Dirty Linen Sum
  const totalDirtyLinen = items.reduce((acc, item) => acc + getInventoryBalanceForItem(item).dirty, 0);
  const damagedCollectionRows = dirtyCollections
    .filter((record) => Math.max(Number(record.damagedQuantity || 0), 0) > 0)
    .sort(
      (firstRecord, secondRecord) =>
        new Date(secondRecord.collectedAt).getTime() - new Date(firstRecord.collectedAt).getTime(),
    );
  const totalDamagedLinen = damagedCollectionRows.reduce(
    (sum, record) => sum + Math.max(Number(record.damagedQuantity || 0), 0),
    0,
  );
  const activeInUseRows = Array.from(
    issuedReturnBalance.rows.reduce(
      (summary, row) => {
        if (row.inUse <= 0) {
          return summary;
        }

        const itemKey = normalizeMatchText(row.item);
        const current = summary.get(itemKey) || {
          id: itemKey || row.item,
          item: row.item,
          type: 'Other',
          inUse: 0,
        };
        const matchingItem = items.find((item) => normalizeMatchText(item.name) === itemKey);
        current.item = matchingItem?.name || current.item;
        current.type = formatTypeLabel(String(matchingItem?.type || matchingItem?.category || current.type));
        current.inUse += row.inUse;
        summary.set(itemKey, current);
        return summary;
      },
      new Map<string, { id: string; item: string; type: string; inUse: number }>(),
    ).values(),
  ).sort((first, second) => second.inUse - first.inUse || first.item.localeCompare(second.item));
  const inUseCount = activeInUseRows.reduce((sum, row) => sum + row.inUse, 0);
  const availableCleanBreakdown = items.map((item) => {
    const balance = getInventoryBalanceForItem(item);

    return {
      id: item.id,
      name: item.name,
      available: balance.readyToIssue,
    };
  });
  const totalAvailableClean = availableCleanBreakdown.reduce(
    (sum, item) => sum + item.available,
    0,
  );
  const totalLinen = items.reduce((acc, item) => acc + getInventoryBalanceForItem(item).total, 0);
  const dirtyPercentage = totalLinen
    ? Number(((totalDirtyLinen / totalLinen) * 100).toFixed(1))
    : 0;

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
  const dirtyCollectionRows = [...dirtyCollections]
    .sort(
      (firstRecord, secondRecord) =>
        new Date(secondRecord.collectedAt).getTime() - new Date(firstRecord.collectedAt).getTime(),
    );
  const dirtyCollectionPreviewLimit = 5;
  const visibleDirtyCollectionRows = showAllDirtyCollections
    ? dirtyCollectionRows
    : dirtyCollectionRows.slice(0, dirtyCollectionPreviewLimit);
  const linenTypeSummary = Array.from(
    items.reduce(
      (summary, item) => {
        const key = String(item.type || item.category || 'other');
        const current = summary.get(key) || {
          type: key,
          itemCount: 0,
          total: 0,
          available: 0,
          inUse: 0,
          dirty: 0,
        };

        current.itemCount += 1;
        const balance = getInventoryBalanceForItem(item);
        current.total += balance.total;
        current.available += balance.readyToIssue;
        current.inUse += balance.inUse;
        current.dirty += balance.dirty;
        summary.set(key, current);
        return summary;
      },
      new Map<string, { type: string; itemCount: number; total: number; available: number; inUse: number; dirty: number }>(),
    ).values(),
  ).sort((first, second) => second.total - first.total);
  const dirtyItemRows = Object.entries(
    dirtyCollections.reduce<Record<string, number>>((summary, record) => {
      summary[record.itemType] = (summary[record.itemType] || 0) + Math.max(Number(record.quantity || 0), 0);
      return summary;
    }, {}),
  )
    .map(([item, quantity]) => ({ item, quantity }))
    .sort((first, second) => second.quantity - first.quantity);
  const detailTitle = openKpiDetail === 'total'
    ? 'Total Linen Data'
    : openKpiDetail === 'active'
      ? 'Active In Use Data'
      : openKpiDetail === 'dirty'
        ? 'Dirty Linen Data'
        : 'Damaged Linen Data';

  return (
    <div className="admin-overview-dashboard space-y-6">
      {/* KPI Cards */}
      <div className="admin-kpi-grid grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        <motion.button
          type="button"
          id="kpi-total-linen"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          onClick={() => setOpenKpiDetail((current) => current === 'total' ? null : 'total')}
          className="admin-kpi-card admin-kpi-total bg-zinc-900 border border-zinc-800 rounded-xl p-5 relative overflow-hidden text-left"
        >
          <div className="absolute right-4 top-4 bg-blue-500/10 p-2 rounded-lg text-blue-400">
            <Layers className="w-5 h-5" />
          </div>
          <span className="text-xs text-zinc-400 font-mono tracking-wider">TOTAL LINEN</span>
          <h3 className="text-3xl font-sans font-bold text-white mt-1">{totalLinen}</h3>
        </motion.button>

        {/* In Use Count */}
        <motion.button
          type="button"
          id="kpi-active"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          onClick={() => setOpenKpiDetail((current) => current === 'active' ? null : 'active')}
          className="admin-kpi-card admin-kpi-active bg-zinc-900 border border-zinc-800 rounded-xl p-5 relative overflow-hidden text-left"
        >
          <div className="absolute right-4 top-4 bg-blue-500/10 p-2 rounded-lg text-blue-400">
            <Send className="w-5 h-5" />
          </div>
          <span className="text-xs text-zinc-400 font-mono tracking-wider">ACTIVE IN USE</span>
          <h3 className="text-3xl font-sans font-bold text-white mt-1">{inUseCount}</h3>
        </motion.button>

        {/* Damaged Linen Count */}
        <motion.button
          type="button"
          id="kpi-damaged"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.04 }}
          onClick={() => setOpenKpiDetail((current) => current === 'damaged' ? null : 'damaged')}
          className="admin-kpi-card admin-kpi-damaged bg-zinc-900 border border-zinc-800 rounded-xl p-5 relative overflow-hidden text-left"
        >
          <div className="absolute right-4 top-4 bg-blue-500/10 p-2 rounded-lg text-blue-400">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <span className="text-xs text-zinc-400 font-mono tracking-wider">DAMAGED LINEN</span>
          <h3 className="text-3xl font-sans font-bold text-white mt-1">{totalDamagedLinen}</h3>
          <p className="text-xs text-zinc-500 mt-2">{damagedCollectionRows.length} damaged collection records</p>
        </motion.button>

        {/* Dirty Linen Ratio */}
        <motion.button
          type="button"
          id="kpi-dirty"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.05 }}
          onClick={() => setOpenKpiDetail((current) => current === 'dirty' ? null : 'dirty')}
          className="admin-kpi-card admin-kpi-dirty bg-zinc-900 border border-zinc-800 rounded-xl p-5 relative overflow-hidden text-left"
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
        </motion.button>

      </div>

      {openKpiDetail && (
        <section className="admin-kpi-detail-panel rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-lg font-bold text-slate-950">{detailTitle}</h3>
            </div>
            <button
              type="button"
              onClick={() => setOpenKpiDetail(null)}
              className="w-fit rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              Close
            </button>
          </div>

          {openKpiDetail === 'total' && (
            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <table className="min-w-[760px] w-full divide-y divide-slate-200 text-left text-xs">
                <thead className="bg-slate-100">
                  <tr>
                    {['Item', 'Type', 'Total Linen', 'Ready To Issue', 'In Use', 'Dirty'].map((heading) => (
                      <th key={heading} className="px-3 py-3 font-mono font-bold uppercase tracking-wider text-slate-600">
                        {heading}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {items.map((item) => {
                    const balance = getInventoryBalanceForItem(item);

                    return (
                      <tr key={item.id} className="text-slate-900 hover:bg-slate-50">
                        <td className="px-3 py-3 font-bold text-slate-950">{item.name}</td>
                        <td className="px-3 py-3">{formatTypeLabel(String(item.type || item.category || 'other'))}</td>
                        <td className="px-3 py-3 font-mono font-bold">{balance.total}</td>
                        <td className="px-3 py-3 font-mono">{balance.readyToIssue}</td>
                        <td className="px-3 py-3 font-mono">{balance.inUse}</td>
                        <td className="px-3 py-3 font-mono">{balance.dirty}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {openKpiDetail === 'active' && (
            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <table className="min-w-[560px] w-full divide-y divide-slate-200 text-left text-xs">
                <thead className="bg-slate-100">
                  <tr>
                    {['Item', 'Type', 'In Use Qty'].map((heading) => (
                      <th key={heading} className="px-3 py-3 font-mono font-bold uppercase tracking-wider text-slate-600">
                        {heading}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {activeInUseRows.map((row) => (
                    <tr key={row.id} className="text-slate-900 hover:bg-slate-50">
                      <td className="px-3 py-3 font-semibold text-slate-950">{row.item}</td>
                      <td className="px-3 py-3 text-slate-700">{row.type}</td>
                      <td className="px-3 py-3 font-mono font-bold text-blue-700">{row.inUse}</td>
                    </tr>
                  ))}
                  {activeInUseRows.length === 0 && (
                    <tr>
                      <td className="px-4 py-5 text-center text-sm text-slate-500" colSpan={3}>
                        No linen is currently in use.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          {openKpiDetail === 'damaged' && (
            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <table className="min-w-[860px] w-full divide-y divide-slate-200 text-left text-xs">
                <thead className="bg-slate-100">
                  <tr>
                    {['Item', 'Department', 'Member', 'Source', 'Damaged Qty', 'Collected Qty', 'Time'].map((heading) => (
                      <th key={heading} className="px-3 py-3 font-mono font-bold uppercase tracking-wider text-slate-600">
                        {heading}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {damagedCollectionRows.map((record) => (
                    <tr key={record.id} className="text-slate-900 hover:bg-slate-50">
                      <td className="px-3 py-3 font-bold text-slate-950">{record.itemType}</td>
                      <td className="px-3 py-3">{record.department}</td>
                      <td className="px-3 py-3 font-semibold">{record.collectedBy}</td>
                      <td className="px-3 py-3 font-mono">{record.source || 'manual'}</td>
                      <td className="px-3 py-3 font-mono font-bold text-blue-700">
                        {Math.max(Number(record.damagedQuantity || 0), 0)}
                      </td>
                      <td className="px-3 py-3 font-mono">{record.quantity}</td>
                      <td className="px-3 py-3 font-mono text-[11px] text-slate-600">
                        {formatCollectionTime(record.collectedAt)}
                      </td>
                    </tr>
                  ))}
                  {damagedCollectionRows.length === 0 && (
                    <tr>
                      <td className="px-4 py-5 text-center text-sm text-slate-500" colSpan={7}>
                        No damaged linen has been recorded yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          {openKpiDetail === 'dirty' && (
            <div className="grid gap-4 xl:grid-cols-[0.7fr_1.3fr]">
              <div className="overflow-x-auto rounded-lg border border-slate-200">
                <table className="w-full divide-y divide-slate-200 text-left text-xs">
                  <thead className="bg-slate-100">
                    <tr>
                      <th className="px-3 py-3 font-mono font-bold uppercase tracking-wider text-slate-600">Item</th>
                      <th className="px-3 py-3 text-right font-mono font-bold uppercase tracking-wider text-slate-600">Qty</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {dirtyItemRows.map((row) => (
                      <tr key={row.item} className="text-slate-900 hover:bg-slate-50">
                        <td className="px-3 py-3 font-bold text-slate-950">{row.item}</td>
                        <td className="px-3 py-3 text-right font-mono font-bold">{row.quantity}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="overflow-x-auto rounded-lg border border-slate-200">
                <table className="min-w-[760px] w-full divide-y divide-slate-200 text-left text-xs">
                  <thead className="bg-slate-100">
                    <tr>
                      {['Item', 'Department', 'Member', 'Source', 'Qty', 'Time'].map((heading) => (
                        <th key={heading} className="px-3 py-3 font-mono font-bold uppercase tracking-wider text-slate-600">
                          {heading}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {dirtyCollectionRows.map((record) => (
                      <tr key={record.id} className="text-slate-900 hover:bg-slate-50">
                        <td className="px-3 py-3 font-bold text-slate-950">{record.itemType}</td>
                        <td className="px-3 py-3">{record.department}</td>
                        <td className="px-3 py-3 font-semibold">{record.collectedBy}</td>
                        <td className="px-3 py-3 font-mono">{record.source || 'manual'}</td>
                        <td className="px-3 py-3 font-mono font-bold">{record.quantity}</td>
                        <td className="px-3 py-3 font-mono text-[11px] text-slate-600">
                          {formatCollectionTime(record.collectedAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      )}

      <section className="admin-clean-linen-overview rounded-xl border border-emerald-200 bg-emerald-50/80 p-4 shadow-sm">
        <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-[10px] font-mono font-bold uppercase tracking-wider text-emerald-700">
              Available Clean Linen
            </p>
            <h3 className="text-base font-bold text-slate-950">Cleaned Linen By Type</h3>
          </div>
          <span className="rounded-full bg-white px-3 py-1 text-xs font-bold text-emerald-700 shadow-sm">
            {totalAvailableClean} available
          </span>
        </div>
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          {availableCleanBreakdown.map((item) => (
            <div
              key={item.id}
              className="flex min-h-11 items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-white px-3 py-2"
            >
              <span className="truncate text-xs font-bold text-slate-900">{item.name}</span>
              <span className="shrink-0 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-bold text-emerald-700">
                {item.available}
              </span>
            </div>
          ))}
        </div>
      </section>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1.1fr_0.9fr]">
        <section className="admin-live-request-panel rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-lg font-bold text-slate-950">Live Request Overview</h3>
              <p className="text-xs text-slate-500">Current request movement and most requested linen.</p>
            </div>
            <button
              type="button"
              onClick={onRefreshRequests}
              className="admin-live-refresh w-fit rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-900 shadow-sm hover:bg-slate-50"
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
              ['Accepted', requestStatusCounts.accepted, 'accepted'],
              ['Issued', requestStatusCounts.issued, 'issued'],
              ['Rejected', requestStatusCounts.rejected, 'rejected'],
            ].map(([label, value, tone]) => (
              <div key={label} className={`admin-request-summary-card admin-request-summary-${tone} rounded-lg border border-slate-200 bg-slate-50 p-4`}>
                <p className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-500">{label}</p>
                <p className="mt-2 text-2xl font-bold text-slate-950">{value}</p>
              </div>
            ))}
          </div>

          <div className="admin-request-table-wrap mt-5 overflow-x-auto rounded-lg border border-slate-200">
            <table className="admin-request-breakdown-table min-w-[560px] w-full divide-y divide-slate-200 text-left text-sm">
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

        <section className="admin-dirty-collection-panel rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-lg font-bold text-slate-950">Collected Dirty Cloths</h3>
              <p className="text-xs text-slate-500">
                Showing {visibleDirtyCollectionRows.length} of {dirtyCollectionRows.length} department-wise collected dirty cloth records.
              </p>
            </div>
            <div className="admin-dirty-total-badge rounded-lg border border-slate-200 bg-slate-50 px-4 py-2 text-right">
              <p className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-500">Total Collected</p>
              <p className="text-2xl font-bold text-slate-950">{totalCollectedDirty}</p>
            </div>
          </div>

          <div className="admin-dirty-table-wrap overflow-hidden rounded-lg border border-slate-200">
            <table className="admin-dirty-collection-table w-full table-fixed divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-100">
                <tr>
                  <th className="w-[28%] px-3 py-3 text-xs font-semibold uppercase tracking-wider text-slate-500">Item</th>
                  <th className="w-[18%] px-3 py-3 text-xs font-semibold uppercase tracking-wider text-slate-500">Department</th>
                  <th className="w-[19%] px-3 py-3 text-xs font-semibold uppercase tracking-wider text-slate-500">Time</th>
                  <th className="w-[23%] px-3 py-3 text-xs font-semibold uppercase tracking-wider text-slate-500">Member</th>
                  <th className="w-[12%] px-3 py-3 text-right text-xs font-semibold uppercase tracking-wider text-slate-500">Qty</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {visibleDirtyCollectionRows.map((record) => (
                  <tr key={record.id} className="hover:bg-slate-50">
                    <td className="break-words px-3 py-3 font-semibold text-slate-950">{record.itemType}</td>
                    <td className="break-words px-3 py-3 text-slate-900">{record.department}</td>
                    <td className="px-3 py-3 font-mono text-[11px] text-slate-600">
                      {formatCollectionTime(record.collectedAt)}
                    </td>
                    <td className="break-words px-3 py-3 font-semibold text-slate-950">{record.collectedBy}</td>
                    <td className="px-3 py-3 text-right font-mono text-base font-bold text-rose-600">{record.quantity}</td>
                  </tr>
                ))}
                {dirtyCollectionRows.length === 0 && (
                  <tr>
                    <td className="px-4 py-5 text-center text-sm text-slate-500" colSpan={5}>
                      No dirty cloths have been collected yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          {dirtyCollectionRows.length > dirtyCollectionPreviewLimit && (
            <div className="mt-4 flex justify-center">
              <button
                type="button"
                onClick={() => setShowAllDirtyCollections((current) => !current)}
                className="rounded-lg border border-blue-200 bg-white px-4 py-2 text-xs font-bold text-blue-700 shadow-sm transition hover:bg-blue-50"
              >
                {showAllDirtyCollections
                  ? 'Show Less'
                  : `Show More (${dirtyCollectionRows.length - dirtyCollectionPreviewLimit} more)`}
              </button>
            </div>
          )}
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
