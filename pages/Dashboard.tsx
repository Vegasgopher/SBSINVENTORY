
import React, { useEffect, useState } from 'react';
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell
} from 'recharts';
import { 
  TrendingUp, 
  AlertTriangle, 
  Package, 
  ArrowRightLeft,
  Boxes,
  History
} from 'lucide-react';
import { fetchDB } from '../services/db';
import { InventoryData, AuditType } from '../types';

const StatCard = ({ label, value, icon: Icon, color, trend }: any) => (
  <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
    <div className="flex items-center justify-between">
      <div>
        <p className="text-sm font-medium text-[#333333] uppercase tracking-wider">{label}</p>
        <h3 className="text-3xl font-bold mt-1 text-[#002D56] heading-font">{value}</h3>
      </div>
      <div className={`p-3 rounded-lg ${color}`}>
        <Icon className="text-white" size={24} />
      </div>
    </div>
    {trend && (
      <div className="mt-4 flex items-center text-sm font-medium text-emerald-600">
        <TrendingUp size={16} className="mr-1" />
        <span>{trend}% from last month</span>
      </div>
    )}
  </div>
);

const Dashboard = () => {
  const [db, setDb] = useState<InventoryData | null>(null);

  useEffect(() => {
    fetchDB().then(setDb);
  }, []);

  if (!db) return null;

  const totalItems = db.items.length;
  const totalStock = db.locations.reduce((acc, l) => acc + l.qoh, 0);
  const lowStockCount = db.items.filter(item => {
    const totalQOH = db.locations
      .filter(l => l.itemNumber === item.itemNumber)
      .reduce((acc, l) => acc + l.qoh, 0);
    return totalQOH < 10;
  }).length;
  const recentMovements = db.auditLogs.length;

  const lastImport = db.auditLogs.find(log => log.type === AuditType.IMPORT);
  const lastImportDisplay = lastImport 
    ? new Date(lastImport.timestamp).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' }) 
    : 'Never';

  const chartData = db.items.map(item => ({
    name: item.itemNumber,
    stock: db.locations
      .filter(l => l.itemNumber === item.itemNumber)
      .reduce((acc, l) => acc + l.qoh, 0)
  }))
  .sort((a, b) => b.stock - a.stock)
  .slice(0, 5);

  const colors = ['#002D56', '#0061CE', '#10b981', '#f59e0b', '#ef4444'];

  return (
    <div className="space-y-8 bg-white">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#002D56] heading-font">Inventory Dashboard</h1>
          <p className="text-[#333333]">Real-time overview of your warehouse operations.</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-3 flex items-center space-x-2 shadow-sm">
            <div className="bg-indigo-50 p-1.5 rounded text-indigo-600">
              <History size={14} />
            </div>
            <div className="flex flex-col">
              <span className="text-[10px] font-bold text-slate-400 uppercase leading-none">Last Import</span>
              <span className="text-xs font-semibold text-[#333333]">{lastImportDisplay}</span>
            </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <StatCard label="Total Items" value={totalItems} icon={Package} color="bg-[#002D56]" />
        <StatCard label="Total QOH" value={totalStock} icon={Boxes} color="bg-[#0061CE]" />
        <StatCard label="Low Stock" value={lowStockCount} icon={AlertTriangle} color="bg-amber-500" />
        <StatCard label="Recent Moves" value={recentMovements} icon={ArrowRightLeft} color="bg-emerald-600" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
          <h3 className="text-lg font-bold mb-6 text-[#002D56] heading-font">Top 5 Stocked Items</h3>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="name" />
                <YAxis />
                <Tooltip 
                  contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                />
                <Bar dataKey="stock" radius={[4, 4, 0, 0]} barSize={40}>
                  {chartData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={colors[index % colors.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
          <h3 className="text-lg font-bold mb-6 text-[#002D56] heading-font">Recent Movements</h3>
          <div className="space-y-4">
            {db.auditLogs.slice(0, 6).map((log) => (
              <div key={log.id} className="flex items-start space-x-3 pb-4 border-b border-slate-100 last:border-0 last:pb-0">
                <div className={`mt-1 p-2 rounded-full ${
                  log.type === 'MOVE' ? 'bg-blue-50 text-[#0061CE]' : 
                  log.type === 'ADD' ? 'bg-emerald-50 text-emerald-600' : 
                  log.type === 'IMPORT' ? 'bg-indigo-50 text-indigo-600' : 'bg-slate-50 text-slate-600'
                }`}>
                  {log.type === 'IMPORT' ? <History size={14} /> : <ArrowRightLeft size={14} />}
                </div>
                <div>
                  <p className="text-sm font-semibold text-[#002D56] heading-font">
                    {log.type} {log.itemNumber}
                  </p>
                  <p className="text-xs text-[#333333]">
                    {log.quantity} units {log.fromLocation ? `from ${log.fromLocation}` : ''} {log.toLocation ? `to ${log.toLocation}` : ''}
                  </p>
                  <p className="text-[10px] text-slate-400 mt-1 uppercase">
                    {new Date(log.timestamp).toLocaleString()}
                  </p>
                </div>
              </div>
            ))}
            {db.auditLogs.length === 0 && (
              <div className="text-center py-10">
                <p className="text-slate-400 italic">No activity logs yet.</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
