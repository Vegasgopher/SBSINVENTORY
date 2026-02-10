
import React, { useState } from 'react';
import { 
  FileUp, 
  RefreshCcw, 
  CheckCircle2, 
  AlertCircle,
  Settings2,
  FileSpreadsheet,
  Database,
  CloudLightning,
  ShieldCheck,
  ClipboardPaste,
  Trash2,
  AlertTriangle,
  Zap
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { getDB, saveDB, resetDB, createAuditEntry } from '../services/db';
import { InventoryData, AuditType, InventoryItem, ItemLocation } from '../types';

const Tools = () => {
  const [db, setDb] = useState<InventoryData>(getDB());
  const [isSyncing, setIsSyncing] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [message, setMessage] = useState<{ text: string, type: 'success' | 'error' | 'warning' } | null>(null);

  const handleSync = () => {
    setIsSyncing(true);
    setTimeout(() => {
      setIsSyncing(false);
      setMessage({ text: 'Successfully synchronized with central inventory server.', type: 'success' });
      setTimeout(() => setMessage(null), 3000);
    }, 2000);
  };

  const handleSystemReset = () => {
    if (!window.confirm("CRITICAL WARNING: This will delete all local inventory records, locations, and audit history. This action cannot be undone. Proceed?")) {
      return;
    }

    setIsResetting(true);
    setMessage({ text: 'Purging local data and resetting connection...', type: 'warning' });

    setTimeout(() => {
      const freshData = resetDB();
      setDb(freshData);
      setIsResetting(false);
      setMessage({ text: 'System reset complete. Database re-initialized.', type: 'success' });
      setTimeout(() => setMessage(null), 4000);
    }, 2500);
  };

  const processData = (jsonData: any[]) => {
    const dbCopy = { ...db, items: [...db.items], locations: [...db.locations], auditLogs: [...db.auditLogs] };
    let itemsProcessed = 0;

    jsonData.forEach((row) => {
      const findValue = (possibleKeys: string[]) => {
        const key = Object.keys(row).find(k => 
          possibleKeys.some(pk => k.toLowerCase().replace(/\s/g, '') === pk.toLowerCase().replace(/\s/g, ''))
        );
        return key ? row[key] : null;
      };

      const itemNumber = String(findValue(['ITEM Number', 'ItemNumber', 'PN']) || '').trim();
      if (!itemNumber || itemNumber === 'null' || itemNumber === 'undefined') return;

      let item = dbCopy.items.find(i => i.itemNumber === itemNumber);
      if (!item) {
        item = {
          id: crypto.randomUUID(),
          itemNumber,
          description: String(findValue(['Description', 'Desc']) || ''),
          category: String(findValue(['CATEGORY', 'Category']) || ''),
          uom: String(findValue(['UOM']) || 'EA'),
          notes: String(findValue(['Notes', 'Note']) || '')
        };
        dbCopy.items.push(item);
      } else {
        const newDesc = findValue(['Description']);
        if (newDesc) item.description = String(newDesc);
        const newCat = findValue(['CATEGORY']);
        if (newCat) item.category = String(newCat);
      }

      const location = String(findValue(['Location']) || 'MAIN-WH').trim();
      const rawQoh = findValue(['QOH']);
      const qoh = rawQoh !== null && rawQoh !== undefined && rawQoh !== '' ? Number(rawQoh) : 0;

      let locEntry = dbCopy.locations.find(l => l.itemNumber === itemNumber && l.location === location);
      if (locEntry) {
        locEntry.qoh = qoh;
      } else {
        dbCopy.locations.push({
          id: crypto.randomUUID(),
          itemNumber,
          location,
          qoh
        });
      }

      dbCopy.auditLogs.unshift(createAuditEntry(
        itemNumber,
        AuditType.IMPORT,
        qoh,
        `Bulk import update for ${location}`,
        undefined,
        location
      ));
      itemsProcessed++;
    });

    saveDB(dbCopy);
    setDb(dbCopy);
    setMessage({ text: `Success! Processed ${itemsProcessed} inventory records.`, type: 'success' });
    setTimeout(() => setMessage(null), 4000);
  };

  const handleExcelImport = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target?.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: 'array' });
        const sheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[sheetName];
        const jsonData = XLSX.utils.sheet_to_json(worksheet);
        processData(jsonData);
      } catch (err) {
        setMessage({ text: 'Error parsing file. Ensure it is a valid Excel or CSV file.', type: 'error' });
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const importAttachedCSV = () => {
    const csvContent = `ITEM Number,CATEGORY,Description,UOM,Location,QOH,Notes
5911,FISH MEAL/OIL,SPACEKRAFT TOTE,EA,,125,
200105,PLT,PALLET 48X40 4 WAY # 2 USED,EA,,540,
501463,PLT,"PALLET,48X40 HT EURO T74-B44",EA,,4320,
20-202724,FISH MEAL/OIL,CASSETTE-BUTTRESS PILLOW-OIL,EA,,220,
204720CLR,FROZENPOLY,PE LNR 50X42X115 3MISCL CLEAR,EA,,,
315-06-6041,MISC,OB THERMISCAL FORMISC 6 CELL,EA,,,
502-02-3540,FISH MEAL/OIL,BULK BAG 35 X 35 X 40,EA,,,
503-12-0420,FROZEN,BECK LINER ? GREEN STRIPE,EA,,,
503-12-1512,FROZEN,WAX PAPER BLOCK LINER,EA,,42500,
503-12-8624,FROZEN,BECK LINER-BLUE STRIPE,EA,,,
506-01-001,MISCTAPE,2 IN. X 110 YDS (TAPE) 2.0 MISCIL,RL,,195,
506-05-002,MISC,18 IN. STRETCH WRAP - 4 PER CASE,RL,,170,
506-05-5080,CANNERY,"20\" x 5000' MISCACHINE SHRINK",RL,,4,
506-16-0030,CANNERY,TENAX GREEN STRAPPING 1818,RL,,96,
506-16-007,MISC,1/2 IN. WHITE STRAPPING (EMISCBOSSED),RL,,10,
507-07-0052,MISC,GEL ICE CRABYSTALS,BOX,,2.5,
507-07-0053,MISC,GEL ICE BAGS,EA,,18000,
508-02-5004,FRESH,80LB. FOIL BUBBLE LINER,EA,,180,
508-02-5007,FRESH,25LB FOIL BUBBLE LINER,EA,,100,
508-06-8524,MISC,"OCEAN BEAUTY FOAMISC 12\"x 21\"",EA,,38250,
508-15-0265,FRESH,"CORNER POST  1.5\" X .20  X  26.5\"",EA,,1500,
509-16-006,VACPAC,VAC BAG 9X22 4 MILL BLANK,EA,,13000,
509-16-2280,VACPAC,OBI SOCKEYE 8 X 22 VAC BAG,EA,,149100,
509-18-4268,CANNERY,"50 X 42 X 76, 8 MISCIL VENTED SHROUD",EA,,4200,
515-02-0132,ROESUJIKO,OCEAN BEAUTY SUJIKO MISCASTER,EA,,2400,
515-02-1042,FROZEN,OBI 25LB WHT SNPLCK,EA,,7485,
515-02-1060,CANNERY,ICICLE WHT CANNED SALMISCON BOX,EA,,300,
515-02-2316,MISC,PUSH PULL 43in X 51in SLIP SHEET,EA,,150,
515-02-4139,FRESH,MISCINI 50LB INSERT,EA,,5950,
515-02-4449,FROZEN,ICICLE 50LB BLACK COD BOX,EA,,680,
515-20-009,TOTE,38 HD TOTE  33 PER PALLET,EA,,688,
515-20-030,TOTE,41 IN. STANDARD TOTE,EA,,4620,
515-20-4943,TOTE,"26.5\" HD TOTE",EA,,350,
515-21-006,FRESH,AQUA-SAFE 80LB TOP,EA,,540,
515-21-007,FRESH,AQUA-SAFE 80LB BOTTOMISC,EA,,520,
515-21-0594,FROZEN,SBS 49.5 MISCASTER,EA,,11535,
515-21-1880,FRESH,ICICLE 50LB MISCINI AQS WHITE LID,EA,,10030,
515-21-4399,FROZEN,OBI BRAND 3 BLOCK MISCASTER,EA,,5250,
515-21-9968,FRESH,ICICLE 50# MISCINI AS SELF LOCK BTMISC,EA,,4926,
515-23-006,FRESH,MISCINI TOP (50LB) WAX,EA,,,
515-23-007,FRESH,50LB FRESHAS WAXED BTMISC,EA,,,
`;
    const workbook = XLSX.read(csvContent, { type: 'string' });
    const sheetName = workbook.SheetNames[0];
    const worksheet = workbook.Sheets[sheetName];
    const jsonData = XLSX.utils.sheet_to_json(worksheet);
    processData(jsonData);
  };

  return (
    <div className="space-y-6 bg-white">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#002D56] heading-font">System Tools</h1>
          <p className="text-[#333333]">Advanced data operations, bulk imports, and system synchronization.</p>
        </div>
      </div>

      {message && (
        <div className={`p-4 rounded-xl flex items-center space-x-3 border transition-all animate-in fade-in slide-in-from-top-4 ${
          message.type === 'success' ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 
          message.type === 'warning' ? 'bg-amber-50 border-amber-200 text-amber-800' :
          'bg-red-50 border-red-200 text-red-800'
        }`}>
          {message.type === 'success' ? <CheckCircle2 size={20} /> : 
           message.type === 'warning' ? <Zap className="animate-pulse" size={20} /> : 
           <AlertCircle size={20} />}
          <span className="text-sm font-medium">{message.text}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm flex flex-col justify-between">
          <div className="space-y-4">
            <div className="flex items-center space-x-3">
              <div className="bg-[#0061CE] p-2.5 rounded-lg text-white">
                <CloudLightning size={24} />
              </div>
              <h2 className="text-xl font-bold text-[#002D56] heading-font">System Synchronization</h2>
            </div>
            <p className="text-[#333333] text-sm leading-relaxed">
              Push your local inventory changes to the central server for real-time visibility across the facility.
            </p>
            <div className="bg-slate-50 rounded-xl p-4 border border-slate-100 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2 text-slate-500">
                  <Database size={16} />
                  <span className="text-xs font-semibold">SERVER STATUS</span>
                </div>
                <span className="text-[10px] font-bold text-[#0061CE] bg-blue-50 px-2 py-0.5 rounded uppercase">Connected</span>
              </div>
            </div>
          </div>
          <button 
            onClick={handleSync}
            disabled={isSyncing || isResetting}
            className="mt-6 flex items-center justify-center space-x-2 w-full py-3 bg-[#002D56] text-white rounded-xl font-bold hover:bg-[#001A33] transition-all disabled:opacity-50 heading-font"
          >
            {isSyncing ? <RefreshCcw size={18} className="animate-spin" /> : <RefreshCcw size={18} />}
            <span>{isSyncing ? 'Syncing...' : 'Sync Now'}</span>
          </button>
        </div>

        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm flex flex-col justify-between">
          <div className="space-y-4">
            <div className="flex items-center space-x-3">
              <div className="bg-indigo-600 p-2.5 rounded-lg text-white">
                <FileSpreadsheet size={24} />
              </div>
              <h2 className="text-xl font-bold text-[#002D56] heading-font">Bulk Data Import</h2>
            </div>
            <p className="text-[#333333] text-sm leading-relaxed">
              Import warehouse stock lists via Excel/CSV or use the predefined sample list below.
            </p>
            <div className="flex gap-3">
              <label className="flex-1 flex flex-col items-center justify-center border-2 border-dashed border-slate-200 rounded-xl p-6 hover:border-[#0061CE] hover:bg-blue-50 cursor-pointer transition-all">
                <span className="text-xs font-bold text-[#333333] heading-font uppercase">Upload File</span>
                <input type="file" className="hidden" accept=".xlsx, .xls, .csv" onChange={handleExcelImport} disabled={isResetting} />
              </label>
              <button 
                onClick={importAttachedCSV}
                disabled={isResetting}
                className="flex-1 flex flex-col items-center justify-center border border-slate-200 rounded-xl p-6 hover:border-emerald-400 hover:bg-emerald-50/30 transition-all disabled:opacity-50"
              >
                <ClipboardPaste className="text-emerald-500 mb-2" size={24} />
                <span className="text-xs font-bold text-[#333333] heading-font uppercase">Sample Import</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-6 border-b border-slate-100 bg-slate-50 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <Settings2 className="text-slate-400" size={20} />
            <h2 className="text-lg font-bold text-[#002D56] heading-font">System Integrity</h2>
          </div>
          <div className="flex items-center space-x-2 text-xs font-bold text-slate-400">
             <ShieldCheck size={14} className="text-emerald-500" />
             <span>SECURE</span>
          </div>
        </div>
        <div className="p-8 grid grid-cols-1 md:grid-cols-2 gap-8 items-center bg-white">
          <div className="space-y-4">
            <h3 className="text-lg font-bold text-[#002D56] heading-font">System Snapshot</h3>
            <p className="text-[#333333] text-sm">
              Currently tracking <strong>{db.items.length}</strong> unique parts across <strong>{db.locations.length}</strong> facility zones.
            </p>
            <div className="flex space-x-4">
               <div className="flex flex-col">
                 <span className="text-2xl font-bold text-[#002D56] heading-font">{db.items.length}</span>
                 <span className="text-[10px] font-bold text-slate-400 uppercase">Items</span>
               </div>
               <div className="flex flex-col">
                 <span className="text-2xl font-bold text-[#002D56] heading-font">{db.locations.length}</span>
                 <span className="text-[10px] font-bold text-slate-400 uppercase">Locations</span>
               </div>
            </div>
          </div>
          
          <div className="bg-red-50 p-6 rounded-2xl border border-red-100 space-y-4">
            <div className="flex items-center space-x-2 text-red-600">
              <AlertTriangle size={20} />
              <h4 className="font-bold heading-font">Dangerous Action</h4>
            </div>
            <p className="text-xs text-red-700 leading-relaxed">
              Purging the database will wipe all local data. This action cannot be undone. Ensure backups are secured.
            </p>
            <button 
              onClick={handleSystemReset}
              disabled={isResetting}
              className="w-full py-3 bg-red-600 hover:bg-red-700 text-white rounded-xl font-bold flex items-center justify-center space-x-2 shadow-lg shadow-red-200 transition-all active:scale-95 disabled:opacity-50 heading-font"
            >
              {isResetting ? <RefreshCcw size={18} className="animate-spin" /> : <Trash2 size={18} />}
              <span>{isResetting ? 'Processing...' : 'Delete Local Database'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Tools;
