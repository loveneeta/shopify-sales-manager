import React from 'react';

const PulseBox: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div className={`animate-pulse bg-slate-200/80 rounded ${className}`} />
);

/**
 * Generic page skeleton for lazy-loaded Suspense boundaries
 */
export const PageSkeleton: React.FC = () => (
  <div className="space-y-6">
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-2xs space-y-3">
          <div className="flex items-center justify-between">
            <PulseBox className="h-3 w-24" />
            <PulseBox className="h-8 w-8 rounded-lg" />
          </div>
          <PulseBox className="h-6 w-28" />
          <PulseBox className="h-3 w-20" />
        </div>
      ))}
    </div>
    <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-2xs space-y-4">
      <PulseBox className="h-4 w-40" />
      <PulseBox className="h-56 w-full rounded-lg" />
    </div>
  </div>
);

/**
 * Dashboard View Skeleton (8 KPI cards + 2 chart rows + recent orders table)
 */
export const DashboardSkeleton: React.FC = () => (
  <div className="space-y-6">
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {Array.from({ length: 8 }).map((_, i) => (
        <div key={i} className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-2xs space-y-3">
          <div className="flex items-center justify-between">
            <PulseBox className="h-3 w-24" />
            <PulseBox className="h-8 w-8 rounded-lg" />
          </div>
          <PulseBox className="h-7 w-32" />
          <div className="flex items-center justify-between">
            <PulseBox className="h-4 w-20" />
            <PulseBox className="h-3 w-16" />
          </div>
        </div>
      ))}
    </div>

    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <div className="lg:col-span-2 bg-white p-5 rounded-xl border border-slate-200/80 shadow-2xs space-y-4">
        <PulseBox className="h-4 w-36" />
        <PulseBox className="h-3 w-48" />
        <PulseBox className="h-72 w-full rounded-lg" />
      </div>
      <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-2xs space-y-4">
        <PulseBox className="h-4 w-32" />
        <PulseBox className="h-3 w-44" />
        <div className="flex items-center justify-center py-6">
          <PulseBox className="h-40 w-40 rounded-full" />
        </div>
        <div className="space-y-2 pt-2 border-t border-slate-100">
          <PulseBox className="h-3 w-full" />
          <PulseBox className="h-3 w-full" />
        </div>
      </div>
    </div>

    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {Array.from({ length: 2 }).map((_, i) => (
        <div key={i} className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-2xs space-y-3">
          <PulseBox className="h-4 w-44" />
          <PulseBox className="h-3 w-52" />
          <div className="space-y-2.5 pt-2">
            {Array.from({ length: 5 }).map((_, j) => (
              <PulseBox key={j} className="h-9 w-full rounded-md" />
            ))}
          </div>
        </div>
      ))}
    </div>

    <div className="bg-white rounded-xl border border-slate-200/80 shadow-2xs overflow-hidden">
      <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between">
        <div className="space-y-1.5">
          <PulseBox className="h-4 w-32" />
          <PulseBox className="h-3 w-48" />
        </div>
        <PulseBox className="h-4 w-28" />
      </div>
      <div className="p-4 space-y-3">
        {Array.from({ length: 5 }).map((_, i) => (
          <PulseBox key={i} className="h-8 w-full rounded-md" />
        ))}
      </div>
    </div>
  </div>
);

/**
 * Analytics View Skeleton
 */
export const AnalyticsSkeleton: React.FC = () => (
  <div className="space-y-6">
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {Array.from({ length: 2 }).map((_, i) => (
        <div key={i} className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-2xs space-y-3">
          <PulseBox className="h-4 w-40" />
          <PulseBox className="h-3 w-56" />
          <PulseBox className="h-64 w-full rounded-lg" />
        </div>
      ))}
    </div>
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <div className="lg:col-span-2 bg-white p-5 rounded-xl border border-slate-200/80 shadow-2xs space-y-3">
        <PulseBox className="h-4 w-48" />
        <PulseBox className="h-3 w-64" />
        <PulseBox className="h-72 w-full rounded-lg" />
      </div>
      <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-2xs space-y-4">
        <PulseBox className="h-4 w-36" />
        <div className="flex items-center justify-center py-6">
          <PulseBox className="h-40 w-40 rounded-full" />
        </div>
        <PulseBox className="h-3 w-full" />
        <PulseBox className="h-3 w-full" />
      </div>
    </div>
    <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-2xs space-y-3">
      <PulseBox className="h-4 w-48" />
      <PulseBox className="h-3 w-64" />
      <PulseBox className="h-72 w-full rounded-lg" />
    </div>
  </div>
);

/**
 * Reusable Table Rows Skeleton (Orders, Products, Expenses, History)
 */
export const TableRowsSkeleton: React.FC<{ cols: number; rows?: number }> = ({ cols, rows = 8 }) => (
  <>
    {Array.from({ length: rows }).map((_, rIdx) => (
      <tr key={rIdx} className="border-b border-slate-100">
        {Array.from({ length: cols }).map((_, cIdx) => (
          <td key={cIdx} className="py-3.5 px-4">
            <PulseBox className={`h-3.5 ${cIdx === 0 ? 'w-16' : cIdx === cols - 1 ? 'w-14 ml-auto' : 'w-full max-w-[120px]'}`} />
          </td>
        ))}
      </tr>
    ))}
  </>
);

/**
 * Expenses & Profit View Skeleton
 */
export const ExpensesSkeleton: React.FC = () => (
  <div className="space-y-6">
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <div className="lg:col-span-2 bg-white p-5 rounded-xl border border-slate-200/80 shadow-2xs space-y-3">
        <PulseBox className="h-4 w-48" />
        <PulseBox className="h-3 w-64" />
        <div className="space-y-2.5 pt-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <PulseBox key={i} className="h-8 w-full" />
          ))}
        </div>
      </div>
      <div className="bg-emerald-900/90 p-6 rounded-xl space-y-4">
        <PulseBox className="h-3 w-32 bg-emerald-700/70" />
        <PulseBox className="h-9 w-40 bg-emerald-700/70" />
        <PulseBox className="h-3 w-28 bg-emerald-700/70" />
        <PulseBox className="h-12 w-full bg-emerald-800/70 rounded-lg" />
      </div>
    </div>
    <div className="bg-white rounded-xl border border-slate-200/80 shadow-2xs overflow-hidden">
      <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between">
        <PulseBox className="h-4 w-36" />
        <PulseBox className="h-8 w-28 rounded-lg" />
      </div>
      <table className="w-full">
        <tbody>
          <TableRowsSkeleton cols={6} rows={5} />
        </tbody>
      </table>
    </div>
  </div>
);

/**
 * Reports & Updates Breakdown Skeleton
 */
export const ReportsBreakdownSkeleton: React.FC = () => (
  <div className="space-y-4">
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      {Array.from({ length: 2 }).map((_, i) => (
        <div key={i} className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-2xs space-y-2.5">
          <PulseBox className="h-4 w-32" />
          <PulseBox className="h-3 w-full" />
          <PulseBox className="h-3 w-full" />
          <PulseBox className="h-3 w-3/4" />
          <PulseBox className="h-4 w-full mt-2" />
        </div>
      ))}
    </div>
    <div className="bg-emerald-900/90 p-5 rounded-xl space-y-3">
      <PulseBox className="h-3 w-44 bg-emerald-700/70" />
      <div className="grid grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <PulseBox key={i} className="h-10 w-full bg-emerald-800/70 rounded" />
        ))}
      </div>
    </div>
  </div>
);

/**
 * Settings View Skeleton
 */
export const SettingsSkeleton: React.FC = () => (
  <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
    <div className="lg:col-span-2 bg-white p-6 rounded-xl border border-slate-200/80 shadow-2xs space-y-4">
      <PulseBox className="h-5 w-48" />
      <PulseBox className="h-3 w-64" />
      <div className="space-y-3 pt-2">
        <PulseBox className="h-10 w-full rounded-lg" />
        <PulseBox className="h-10 w-full rounded-lg" />
        <PulseBox className="h-10 w-1/2 rounded-lg" />
      </div>
    </div>
    <div className="bg-white p-6 rounded-xl border border-slate-200/80 shadow-2xs space-y-4">
      <PulseBox className="h-5 w-36" />
      <PulseBox className="h-24 w-full rounded-lg" />
      <PulseBox className="h-9 w-full rounded-lg" />
    </div>
  </div>
);
