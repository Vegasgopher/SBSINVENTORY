
import React, { useState, useEffect } from 'react';
import {
  Download, Search, ArrowRight, Calendar, Package, ArrowRightLeft,
  PlusCircle, MinusCircle, FileText, History, Info
} from 'lucide-react';
import { fetchDB } from '../services/db';
import { InventoryData, AuditLog, AuditType } from '../types';

const EMPTY_DB: InventoryData = { items: [], locations: [], auditLogs: [], categories: [], masterLocations: [] };

const Reports = () => {
  const [db, setDb] = useState<InventoryData>(EMPTY_DB);

  useEffect(() => { fetchDB().then(setDb); }, []);
  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('ALL');

  const filteredLogs = db.auditLogs.filter(log => {
    const matchesSearch = log.itemNumber.toLowerCase().includes(searchTerm.toLowerCase()) || 
                          log.notes.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesType = typeFilter === 'ALL' || log.type === typeFilter;
    return matchesSearch && matchesType;
  });

  const getLogIcon = (type: AuditType) => {
    switch (type) {
      case AuditType.TRANSFER: 
      case AuditType.MOVE: return <ArrowRightLeft className="text-[#0061CE]" size={18} />;
      case AuditType.RECEIVED:
      case AuditType.ADD: return <PlusCircle className="text-emerald-500" size={18} />;
      case AuditType.USAGE:
      case AuditType.REMOVE: return <MinusCircle className="text-red-500" size={18} />;
      case AuditType.IMPORT: return <History className="text-indigo-500" size={18} />;
      default: return <Package className="text-slate-400" size={18} />;
    }
  };

  const handleDownloadCSV = () => {
    if (filteredLogs.length === 0) return;
    const headers = ['Timestamp', 'Item Number', 'Type', 'From', 'To', 'Qty', 'Notes'];
    const rows = filteredLogs.map(log => [
      new Date(log.timestamp).toLocaleString(),
      log.itemNumber,
      log.type,
      log.fromLocation || '-',
      log.toLocation || '-',
      log.quantity,
      log.notes
    ]);
    const escapeCSV = (val: any) => {
      const str = String(val);
      return str.includes(',') || str.includes('"') || str.includes('\n') ? `"${str.replace(/"/g, '""')}"` : str;
    };
    const csvContent = [headers, ...rows].map(e => e.map(escapeCSV).join(",")).join("\n");
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    link.setAttribute("download", `sbs_audit_${new Date().toISOString().split('T')[0]}.csv`);
    link.click();
  };

  return (
    <div className="space-y-6 bg-white">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#002D56] heading-font">Audit Reports</h1>
          <p className="text-[#333333]">Traceable movement history and stock modification logs.</p>
        </div>
        <button 
          onClick={handleDownloadCSV}
          className="flex items-center justify-center space-x-2 bg-[#0061CE] hover:bg-[#004EA7] text-white px-5 py-2.5 rounded-lg font-bold transition-all shadow-lg heading-font"
        >
          <Download size={20} />
          <span>Export Audit Log</span>
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-200 bg-slate-50 flex flex-col md:flex-row gap-4">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
            <input 
              type="text" 
              placeholder="Search by Item # or note content..." 
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-[#0061CE] focus:outline-none bg-white font-medium"
            />
          </div>
          <select 
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="px-4 py-2 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-[#0061CE] outline-none bg-white font-bold text-[#333333] heading-font"
          >
            <option value="ALL">All Event Types</option>
            <option value={AuditType.RECEIVED}>Received</option>
            <option value={AuditType.TRANSFER}>Transfer</option>
            <option value={AuditType.USAGE}>Usage</option>
            <option value={AuditType.ADD}>New Entry</option>
            <option value={AuditType.IMPORT}>Bulk Import</option>
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="bg-slate-50 text-slate-500 text-[10px] font-bold uppercase tracking-wider border-b border-slate-200">
                <th className="px-6 py-4 heading-font">Transaction Date</th>
                <th className="px-6 py-4 heading-font">Item #</th>
                <th className="px-6 py-4 heading-font">Type</th>
                <th className="px-6 py-4 heading-font">Movement Route</th>
                <th className="px-6 py-4 heading-font">Qty</th>
                <th className="px-6 py-4 heading-font">Traceability Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {filteredLogs.map((log) => (
                <tr key={log.id} className="hover:bg-slate-50/80 transition-colors">
                  <td className="px-6 py-4">
                    <div className="flex items-center space-x-2 text-[#333333]">
                      <Calendar size={14} className="text-slate-400" />
                      <span className="text-xs font-medium">{new Date(log.timestamp).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}</span>
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <span className="font-bold text-[#002D56] heading-font">{log.itemNumber}</span>
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex items-center space-x-2">
                      {getLogIcon(log.type)}
                      <span className="text-xs font-black uppercase tracking-wider">{log.type}</span>
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex items-center space-x-2 text-[10px] font-bold">
                      {log.fromLocation && (
                        <span className="px-2 py-0.5 bg-slate-100 rounded text-[#333333] border border-slate-200 uppercase">{log.fromLocation}</span>
                      )}
                      {(log.fromLocation && log.toLocation) && <ArrowRight size={12} className="text-slate-400" />}
                      {log.toLocation && (
                        <span className="px-2 py-0.5 bg-blue-50 rounded text-[#0061CE] border border-blue-100 uppercase">{log.toLocation}</span>
                      )}
                      {(!log.fromLocation && !log.toLocation) && <span className="text-slate-300 italic">Adjusted</span>}
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <span className="font-black text-[#333333]">{log.quantity}</span>
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex items-center space-x-1">
                      <Info size={12} className="text-slate-300 flex-shrink-0" />
                      <p className="text-xs text-[#333333] italic max-w-[200px] truncate" title={log.notes}>
                        {log.notes || 'No notes recorded'}
                      </p>
                    </div>
                  </td>
                </tr>
              ))}
              {filteredLogs.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-6 py-12 text-center">
                    <div className="flex flex-col items-center">
                      <FileText size={48} className="text-slate-200 mb-2" />
                      <p className="text-slate-500 font-medium">No activity records found matching criteria.</p>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default Reports;
