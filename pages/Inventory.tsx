
import React, { useState, useEffect } from 'react';
import { 
  Plus, Search, Filter, MoreHorizontal, Edit, Trash2, ArrowRightLeft, 
  Boxes, X, ChevronRight, Settings, Tag, MapPin, PlusCircle, MinusCircle, 
  ArrowLeftRight, History, PackageOpen, LayoutGrid, AlertCircle, CheckCircle2,
  ChevronDown, Save
} from 'lucide-react';
import { getDB, saveDB, createAuditEntry, updateInventoryStock, deleteInventoryItem } from '../services/db';
import { InventoryData, InventoryItem, AuditType, ItemLocation } from '../types';

type StockAction = 'RECEIVED' | 'TRANSFER' | 'USAGE';

const Inventory = () => {
  const [db, setDb] = useState<InventoryData>(getDB());
  const [activeTab, setActiveTab] = useState<'catalog' | 'master-data'>('catalog');
  const [searchTerm, setSearchTerm] = useState('');
  
  // Modals
  const [isItemModalOpen, setIsItemModalOpen] = useState(false);
  const [isStockModalOpen, setIsStockModalOpen] = useState(false);
  const [selectedItem, setSelectedItem] = useState<InventoryItem | null>(null);
  const [stockAction, setStockAction] = useState<StockAction>('RECEIVED');

  // Inline Editing State for Location Matrix
  const [editingLocation, setEditingLocation] = useState<{ itemNumber: string, locationId: string, value: number } | null>(null);

  // Form States
  const [newItem, setNewItem] = useState({
    itemNumber: '', description: '', category: '', uom: 'EA', initialLocation: '', initialQty: 0, notes: ''
  });

  const [stockForm, setStockForm] = useState({
    location: '', fromLocation: '', toLocation: '', qty: 0, notes: ''
  });

  const [newMasterData, setNewMasterData] = useState({ category: '', location: '' });
  const [message, setMessage] = useState<{ text: string, type: 'success' | 'error' } | null>(null);

  const showMessage = (text: string, type: 'success' | 'error' = 'success') => {
    setMessage({ text, type });
    setTimeout(() => setMessage(null), 3000);
  };

  // Master Data Handlers
  const handleAddCategory = () => {
    if (!newMasterData.category || db.categories.includes(newMasterData.category.toUpperCase())) return;
    const updated = { ...db, categories: [...db.categories, newMasterData.category.toUpperCase()] };
    saveDB(updated);
    setDb(updated);
    setNewMasterData({ ...newMasterData, category: '' });
    showMessage('Category added');
  };

  const handleDeleteCategory = (cat: string) => {
    const updated = { ...db, categories: db.categories.filter(c => c !== cat) };
    saveDB(updated);
    setDb(updated);
    showMessage('Category removed');
  };

  const handleAddMasterLocation = () => {
    if (!newMasterData.location || db.masterLocations.includes(newMasterData.location.toUpperCase())) return;
    const updated = { ...db, masterLocations: [...db.masterLocations, newMasterData.location.toUpperCase()] };
    saveDB(updated);
    setDb(updated);
    setNewMasterData({ ...newMasterData, location: '' });
    showMessage('Location added');
  };

  const handleDeleteMasterLocation = (loc: string) => {
    const updated = { ...db, masterLocations: db.masterLocations.filter(l => l !== loc) };
    saveDB(updated);
    setDb(updated);
    showMessage('Location removed');
  };

  // Inventory Handlers
  const handleAddItem = () => {
    if (!newItem.itemNumber || !newItem.description) return;
    const dbCopy = { ...db, items: [...db.items], locations: [...db.locations], auditLogs: [...db.auditLogs] };
    const item: InventoryItem = {
      id: crypto.randomUUID(),
      itemNumber: newItem.itemNumber.trim().toUpperCase(),
      description: newItem.description,
      category: newItem.category,
      uom: newItem.uom,
      notes: newItem.notes
    };
    dbCopy.items.push(item);
    if (newItem.initialLocation) {
      dbCopy.locations.push({
        id: crypto.randomUUID(),
        itemNumber: item.itemNumber,
        location: newItem.initialLocation,
        qoh: Number(newItem.initialQty)
      });
      dbCopy.auditLogs.unshift(createAuditEntry(
        item.itemNumber, AuditType.ADD, Number(newItem.initialQty), 'Initial Stock Entry', undefined, newItem.initialLocation
      ));
    }
    saveDB(dbCopy);
    setDb(dbCopy);
    setIsItemModalOpen(false);
    setNewItem({ itemNumber: '', description: '', category: '', uom: 'EA', initialLocation: '', initialQty: 0, notes: '' });
    showMessage('Item created successfully');
  };

  const handleDeleteItem = (id: string) => {
    if (window.confirm("Confirm permanent deletion of this part number and all associated stock?")) {
      const updated = deleteInventoryItem(id);
      setDb(updated);
      showMessage('Item deleted');
    }
  };

  const handleStockUpdate = () => {
    if (!selectedItem) return;
    try {
      const updated = updateInventoryStock(selectedItem.itemNumber, stockAction, {
        qty: stockForm.qty,
        location: stockForm.location,
        fromLocation: stockForm.fromLocation,
        toLocation: stockForm.toLocation,
        notes: stockForm.notes
      });
      setDb(updated);
      setIsStockModalOpen(false);
      setStockForm({ location: '', fromLocation: '', toLocation: '', qty: 0, notes: '' });
      showMessage(`Stock ${stockAction.toLowerCase()} processed`);
    } catch (e) {
      showMessage('Error processing transaction', 'error');
    }
  };

  const handleInlineStockUpdate = (itemNumber: string, locationId: string, newValue: number) => {
    const dbCopy = { ...db, locations: db.locations.map(l => l.id === locationId ? { ...l } : l), auditLogs: [...db.auditLogs] };
    const loc = dbCopy.locations.find(l => l.id === locationId);
    if (loc) {
      const diff = newValue - loc.qoh;
      if (diff === 0) {
        setEditingLocation(null);
        return;
      }
      loc.qoh = newValue;
      dbCopy.auditLogs.unshift(createAuditEntry(
        itemNumber,
        AuditType.UPDATE,
        Math.abs(diff),
        `Inline Stock Adjustment at ${loc.location}`,
        undefined,
        undefined
      ));
      saveDB(dbCopy);
      setDb(dbCopy);
      setEditingLocation(null);
      showMessage('Stock updated');
    }
  };

  const filteredItems = db.items.filter(item => 
    item.itemNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
    item.description.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const getItemLocations = (itemNumber: string) => db.locations.filter(l => l.itemNumber === itemNumber);
  const getItemTotalQOH = (itemNumber: string) => getItemLocations(itemNumber).reduce((acc, l) => acc + l.qoh, 0);

  return (
    <div className="space-y-6 bg-white">
      {/* Notifications */}
      {message && (
        <div className={`fixed top-20 right-8 z-[100] p-4 rounded-xl border flex items-center space-x-3 shadow-2xl animate-in slide-in-from-right-10 ${
          message.type === 'success' ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-red-50 border-red-200 text-red-800'
        }`}>
          {message.type === 'success' ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
          <span className="text-sm font-bold">{message.text}</span>
        </div>
      )}

      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#002D56] heading-font">Inventory Management</h1>
          <p className="text-[#333333] text-sm">Central control for parts, locations, and transactions.</p>
        </div>
        <div className="flex items-center space-x-2">
          <div className="bg-white p-1 rounded-xl border border-slate-200 flex shadow-sm">
            <button 
              onClick={() => setActiveTab('catalog')}
              className={`px-4 py-2 rounded-lg text-sm font-bold transition-all flex items-center space-x-2 ${activeTab === 'catalog' ? 'bg-[#002D56] text-white shadow-md heading-font' : 'text-[#333333] hover:bg-slate-50'}`}
            >
              <LayoutGrid size={16} />
              <span>Catalog</span>
            </button>
            <button 
              onClick={() => setActiveTab('master-data')}
              className={`px-4 py-2 rounded-lg text-sm font-bold transition-all flex items-center space-x-2 ${activeTab === 'master-data' ? 'bg-[#002D56] text-white shadow-md heading-font' : 'text-[#333333] hover:bg-slate-50'}`}
            >
              <Settings size={16} />
              <span>System Config</span>
            </button>
          </div>
          {activeTab === 'catalog' && (
            <button 
              onClick={() => setIsItemModalOpen(true)}
              className="flex items-center space-x-2 bg-[#0061CE] hover:bg-[#004EA7] text-white px-5 py-2.5 rounded-xl font-bold transition-all shadow-lg heading-font"
            >
              <Plus size={20} />
              <span>New Part</span>
            </button>
          )}
        </div>
      </div>

      {activeTab === 'catalog' ? (
        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-100 bg-slate-50 flex flex-col md:flex-row gap-4">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
              <input 
                type="text" 
                placeholder="Search part numbers, descriptions..." 
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-[#0061CE] focus:outline-none bg-white font-medium"
              />
            </div>
            <button className="flex items-center space-x-2 px-4 py-2 border border-slate-200 rounded-xl text-sm font-bold text-[#333333] hover:bg-slate-50 bg-white">
              <Filter size={16} />
              <span>Advanced Filter</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="bg-slate-50 text-slate-500 text-[11px] font-bold uppercase tracking-wider border-b border-slate-200">
                  <th className="px-6 py-4 heading-font">Item Identity</th>
                  <th className="px-6 py-4 heading-font">Category</th>
                  <th className="px-6 py-4 heading-font">UOM</th>
                  <th className="px-6 py-4 heading-font">Location Matrix (Stock &gt; 0)</th>
                  <th className="px-6 py-4 heading-font">Total QOH</th>
                  <th className="px-6 py-4 text-right heading-font">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredItems.map((item) => {
                  const locations = getItemLocations(item.itemNumber).filter(l => l.qoh > 0);
                  const totalQOH = getItemTotalQOH(item.itemNumber);
                  return (
                    <tr key={item.id} className="hover:bg-slate-50/50 transition-colors group">
                      <td className="px-6 py-4">
                        <div className="flex flex-col">
                          <span className="font-bold text-[#002D56] group-hover:text-[#0061CE] transition-colors">{item.itemNumber}</span>
                          <span className="text-xs text-[#333333] truncate max-w-[200px]">{item.description}</span>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center space-x-2">
                          <Tag size={12} className="text-[#0061CE]" />
                          <span className="text-[10px] font-black text-[#333333] uppercase bg-slate-100 px-2 py-1 rounded border border-slate-200">
                            {item.category || 'NO CAT'}
                          </span>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <span className="text-xs font-bold text-[#333333]">{item.uom}</span>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex flex-wrap gap-2 items-center">
                          {locations.length > 0 ? (
                            locations.map(loc => (
                              <div key={loc.id} className="flex items-center space-x-1 group/badge">
                                {editingLocation?.locationId === loc.id ? (
                                  <div className="flex items-center bg-[#0061CE] rounded-lg overflow-hidden border border-blue-700 shadow-sm animate-in zoom-in-95">
                                    <span className="px-2 py-1 text-[10px] font-black text-white bg-blue-700">{loc.location}:</span>
                                    <input 
                                      type="number" 
                                      className="w-16 px-1 py-1 text-[10px] font-bold outline-none text-[#333333] bg-white"
                                      value={editingLocation.value}
                                      onChange={(e) => setEditingLocation({...editingLocation, value: Number(e.target.value)})}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter') handleInlineStockUpdate(item.itemNumber, loc.id, editingLocation.value);
                                        if (e.key === 'Escape') setEditingLocation(null);
                                      }}
                                      autoFocus
                                    />
                                    <button 
                                      onClick={() => handleInlineStockUpdate(item.itemNumber, loc.id, editingLocation.value)}
                                      className="p-1 text-white hover:bg-emerald-500 transition-colors"
                                    >
                                      <Save size={12} />
                                    </button>
                                  </div>
                                ) : (
                                  <button 
                                    onClick={() => setEditingLocation({ itemNumber: item.itemNumber, locationId: loc.id, value: loc.qoh })}
                                    className="flex items-center space-x-1 text-[10px] px-2 py-1 bg-white text-[#333333] border border-slate-200 rounded-lg font-bold hover:bg-blue-50 hover:border-[#0061CE] hover:text-[#0061CE] transition-all"
                                  >
                                    <MapPin size={10} className="text-[#0061CE]" />
                                    <span>{loc.location}: <span className="text-[#0061CE] font-black">{loc.qoh}</span></span>
                                    <Edit size={8} className="opacity-0 group-hover/badge:opacity-100 transition-opacity ml-1" />
                                  </button>
                                )}
                              </div>
                            ))
                          ) : (
                            <span className="text-slate-300 text-[10px] italic">0 units in facility</span>
                          )}
                          <button 
                            onClick={() => {
                              setSelectedItem(item);
                              setStockAction('RECEIVED');
                              setIsStockModalOpen(true);
                            }}
                            className="p-1 text-slate-400 hover:text-[#0061CE] transition-colors"
                            title="Add Stock at Location"
                          >
                            <PlusCircle size={14} />
                          </button>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex flex-col">
                          <span className={`text-sm font-black ${totalQOH === 0 ? 'text-red-500' : totalQOH < 20 ? 'text-amber-500' : 'text-emerald-600'}`}>
                            {totalQOH.toLocaleString()}
                          </span>
                          <span className="text-[9px] font-bold text-slate-400 uppercase">System Units</span>
                        </div>
                      </td>
                      <td className="px-6 py-4 text-right">
                        <div className="flex justify-end items-center space-x-1 opacity-0 group-hover:opacity-100 transition-opacity">
                          <button 
                            onClick={() => {
                              setSelectedItem(item);
                              setStockAction('RECEIVED');
                              setIsStockModalOpen(true);
                            }}
                            className="p-2 text-[#0061CE] hover:bg-blue-50 rounded-lg transition-colors"
                            title="Quick Transaction"
                          >
                            <ArrowRightLeft size={18} />
                          </button>
                          <button 
                            onClick={() => handleDeleteItem(item.id)}
                            className="p-2 text-slate-300 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                            title="Delete Item"
                          >
                            <Trash2 size={18} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {filteredItems.length === 0 && (
              <div className="py-20 text-center flex flex-col items-center">
                <Boxes size={48} className="text-slate-200 mb-4" />
                <p className="text-slate-400 font-medium italic">No matching parts found in catalog.</p>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Configuration View */
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Category Configuration */}
          <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden flex flex-col">
            <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center space-x-2 text-[#002D56]">
                <Tag size={18} className="text-[#0061CE]" />
                <h3 className="font-bold heading-font">Inventory Categories</h3>
              </div>
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">{db.categories.length} total</span>
            </div>
            <div className="p-4 border-b border-slate-100 bg-white">
              <div className="flex space-x-2 bg-white">
                <input 
                  type="text" 
                  placeholder="NEW CATEGORY NAME..."
                  className="flex-1 px-4 py-2 border border-slate-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-[#0061CE] uppercase font-bold bg-white"
                  value={newMasterData.category}
                  onChange={(e) => setNewMasterData({...newMasterData, category: e.target.value})}
                />
                <button 
                  onClick={handleAddCategory}
                  className="bg-[#002D56] text-white px-5 py-2 rounded-xl font-bold text-sm hover:bg-slate-800 transition-all active:scale-95 heading-font"
                >
                  Create
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto max-h-[400px] p-3 space-y-2 bg-white">
              {[...db.categories].sort().map(cat => (
                <div key={cat} className="flex items-center justify-between p-3 bg-slate-50 hover:bg-slate-100 rounded-xl group transition-colors border border-transparent hover:border-slate-200">
                  <span className="text-sm font-bold text-[#333333]">{cat}</span>
                  <button 
                    onClick={() => handleDeleteCategory(cat)}
                    className="p-1.5 text-slate-300 hover:text-red-500 hover:bg-red-50 rounded-lg transition-all opacity-0 group-hover:opacity-100"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Location Configuration */}
          <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden flex flex-col">
            <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center space-x-2 text-[#002D56]">
                <MapPin size={18} className="text-emerald-600" />
                <h3 className="font-bold heading-font">Managed Locations</h3>
              </div>
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">{db.masterLocations.length} total</span>
            </div>
            <div className="p-4 border-b border-slate-100 bg-white">
              <div className="flex space-x-2 bg-white">
                <input 
                  type="text" 
                  placeholder="NEW LOCATION / WH..."
                  className="flex-1 px-4 py-2 border border-slate-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-emerald-500 uppercase font-bold bg-white"
                  value={newMasterData.location}
                  onChange={(e) => setNewMasterData({...newMasterData, location: e.target.value})}
                />
                <button 
                  onClick={handleAddMasterLocation}
                  className="bg-[#002D56] text-white px-5 py-2 rounded-xl font-bold text-sm hover:bg-slate-800 transition-all active:scale-95 heading-font"
                >
                  Create
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto max-h-[400px] p-3 space-y-2 bg-white">
              {[...db.masterLocations].sort().map(loc => (
                <div key={loc} className="flex items-center justify-between p-3 bg-slate-50 hover:bg-slate-100 rounded-xl group transition-colors border border-transparent hover:border-slate-200">
                  <span className="text-sm font-bold text-[#333333]">{loc}</span>
                  <button 
                    onClick={() => handleDeleteMasterLocation(loc)}
                    className="p-1.5 text-slate-300 hover:text-red-500 hover:bg-red-50 rounded-lg transition-all opacity-0 group-hover:opacity-100"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Item Modal */}
      {isItemModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-lg overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            <div className="p-6 bg-slate-50 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center space-x-3">
                <div className="bg-[#0061CE] p-2 rounded-xl text-white">
                  <PlusCircle size={20} />
                </div>
                <h2 className="text-xl font-bold text-[#002D56] heading-font">Add New Part</h2>
              </div>
              <button onClick={() => setIsItemModalOpen(false)} className="text-slate-400 hover:text-slate-600 transition-colors">
                <X size={24} />
              </button>
            </div>
            <div className="p-8 space-y-5">
              <div className="grid grid-cols-2 gap-5">
                <div className="space-y-1.5">
                  <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1">Part Number</label>
                  <input 
                    type="text" 
                    className="w-full px-4 py-3 border border-slate-200 rounded-2xl focus:ring-2 focus:ring-[#0061CE] outline-none font-bold placeholder:text-slate-300 bg-white"
                    placeholder="E.G. 503-12-15"
                    value={newItem.itemNumber}
                    onChange={(e) => setNewItem({...newItem, itemNumber: e.target.value.toUpperCase()})}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1">Category</label>
                  <select 
                    className="w-full px-4 py-3 border border-slate-200 rounded-2xl outline-none focus:ring-2 focus:ring-[#0061CE] text-sm font-bold bg-white"
                    value={newItem.category}
                    onChange={(e) => setNewItem({...newItem, category: e.target.value})}
                  >
                    <option value="">Select...</option>
                    {db.categories.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
              </div>
              <div className="space-y-1.5">
                <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1">Full Description</label>
                <input 
                  type="text" 
                  className="w-full px-4 py-3 border border-slate-200 rounded-2xl focus:ring-2 focus:ring-[#0061CE] outline-none placeholder:text-slate-300 bg-white"
                  placeholder="Detailed part name or specifications..."
                  value={newItem.description}
                  onChange={(e) => setNewItem({...newItem, description: e.target.value})}
                />
              </div>
              <div className="grid grid-cols-2 gap-5">
                <div className="space-y-1.5">
                  <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1">Standard UOM</label>
                  <select 
                    className="w-full px-4 py-3 border border-slate-200 rounded-2xl outline-none bg-white font-semibold"
                    value={newItem.uom}
                    onChange={(e) => setNewItem({...newItem, uom: e.target.value})}
                  >
                    <option value="EA">EA - Each</option>
                    <option value="RL">RL - Roll</option>
                    <option value="BOX">BOX - Box</option>
                    <option value="CS">CS - Case</option>
                    <option value="PLT">PLT - Pallet</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1">Starting Stock (Location)</label>
                  <select 
                    className="w-full px-4 py-3 border border-slate-200 rounded-2xl outline-none bg-white font-semibold"
                    value={newItem.initialLocation}
                    onChange={(e) => setNewItem({...newItem, initialLocation: e.target.value})}
                  >
                    <option value="">No initial stock...</option>
                    {db.masterLocations.map(l => <option key={l} value={l}>{l}</option>)}
                  </select>
                </div>
              </div>
            </div>
            <div className="p-8 bg-slate-50 border-t border-slate-100 flex justify-end space-x-4">
              <button 
                onClick={() => setIsItemModalOpen(false)}
                className="px-6 py-3 text-[#333333] font-bold hover:text-slate-800 transition-colors"
              >
                Cancel
              </button>
              <button 
                onClick={handleAddItem}
                className="px-8 py-3 bg-[#0061CE] text-white rounded-2xl font-bold shadow-xl shadow-blue-100 hover:bg-[#004EA7] transition-all active:scale-[0.98] heading-font"
              >
                Register Part
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Transaction Modal */}
      {isStockModalOpen && selectedItem && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-md overflow-hidden animate-in zoom-in-95">
            <div className="p-6 bg-slate-50 border-b border-slate-100">
              <div className="flex items-center justify-between mb-3">
                <span className="text-[10px] font-black text-[#0061CE] uppercase tracking-[0.2em] bg-blue-50 px-2 py-0.5 rounded border border-blue-100">Stock Transaction</span>
                <button onClick={() => setIsStockModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                  <X size={20} />
                </button>
              </div>
              <h2 className="text-xl font-bold text-[#002D56] heading-font">{selectedItem.itemNumber}</h2>
              <p className="text-xs text-[#333333] mt-1 line-clamp-1">{selectedItem.description}</p>
            </div>

            <div className="p-8 space-y-6">
              {/* Action Tabs */}
              <div className="grid grid-cols-3 gap-2 p-1.5 bg-slate-100 rounded-2xl">
                <button 
                  onClick={() => setStockAction('RECEIVED')}
                  className={`flex flex-col items-center py-3 px-1 rounded-xl transition-all ${stockAction === 'RECEIVED' ? 'bg-white text-[#0061CE] shadow-md' : 'text-slate-500 hover:text-slate-700'}`}
                >
                  <PlusCircle size={20} />
                  <span className="text-[9px] font-black mt-1.5 uppercase tracking-tighter">Received</span>
                </button>
                <button 
                  onClick={() => setStockAction('TRANSFER')}
                  className={`flex flex-col items-center py-3 px-1 rounded-xl transition-all ${stockAction === 'TRANSFER' ? 'bg-white text-indigo-600 shadow-md' : 'text-slate-500 hover:text-slate-700'}`}
                >
                  <ArrowLeftRight size={20} />
                  <span className="text-[9px] font-black mt-1.5 uppercase tracking-tighter">Transfer</span>
                </button>
                <button 
                  onClick={() => setStockAction('USAGE')}
                  className={`flex flex-col items-center py-3 px-1 rounded-xl transition-all ${stockAction === 'USAGE' ? 'bg-white text-red-600 shadow-md' : 'text-slate-500 hover:text-slate-700'}`}
                >
                  <MinusCircle size={20} />
                  <span className="text-[9px] font-black mt-1.5 uppercase tracking-tighter">Usage</span>
                </button>
              </div>

              {/* Form Content */}
              <div className="space-y-5">
                {stockAction === 'RECEIVED' && (
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1">Destination Location</label>
                    <select 
                      className="w-full px-4 py-3 border border-slate-200 rounded-2xl outline-none bg-white font-bold"
                      value={stockForm.location}
                      onChange={(e) => setStockForm({...stockForm, location: e.target.value})}
                    >
                      <option value="">Select Warehouse...</option>
                      {db.masterLocations.map(l => <option key={l} value={l}>{l}</option>)}
                    </select>
                  </div>
                )}

                {stockAction === 'USAGE' && (
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1">Consumption Source</label>
                    <select 
                      className="w-full px-4 py-3 border border-slate-200 rounded-2xl outline-none bg-white font-bold"
                      value={stockForm.location}
                      onChange={(e) => setStockForm({...stockForm, location: e.target.value})}
                    >
                      <option value="">Select Source Location...</option>
                      {getItemLocations(selectedItem.itemNumber).filter(l => l.qoh > 0).map(l => (
                        <option key={l.id} value={l.location}>{l.location} (Current Bal: {l.qoh})</option>
                      ))}
                    </select>
                  </div>
                )}

                {stockAction === 'TRANSFER' && (
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1">Origin</label>
                      <select 
                        className="w-full px-4 py-3 border border-slate-200 rounded-2xl outline-none bg-white font-bold text-xs"
                        value={stockForm.fromLocation}
                        onChange={(e) => setStockForm({...stockForm, fromLocation: e.target.value})}
                      >
                        <option value="">From...</option>
                        {getItemLocations(selectedItem.itemNumber).filter(l => l.qoh > 0).map(l => (
                          <option key={l.id} value={l.location}>{l.location} ({l.qoh})</option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1">Target</label>
                      <select 
                        className="w-full px-4 py-3 border border-slate-200 rounded-2xl outline-none bg-white font-bold text-xs"
                        value={stockForm.toLocation}
                        onChange={(e) => setStockForm({...stockForm, toLocation: e.target.value})}
                      >
                        <option value="">To...</option>
                        {db.masterLocations.map(l => <option key={l} value={l}>{l}</option>)}
                      </select>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-3 gap-4">
                  <div className="col-span-1 space-y-1.5">
                    <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1">Qty ({selectedItem.uom})</label>
                    <input 
                      type="number" 
                      className="w-full px-4 py-3 border border-slate-200 rounded-2xl outline-none font-black text-[#0061CE] bg-slate-50"
                      value={stockForm.qty}
                      onChange={(e) => setStockForm({...stockForm, qty: Number(e.target.value)})}
                    />
                  </div>
                  <div className="col-span-2 space-y-1.5">
                    <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1">Reference / Notes</label>
                    <input 
                      type="text" 
                      className="w-full px-4 py-3 border border-slate-200 rounded-2xl outline-none text-sm placeholder:text-slate-300 bg-white"
                      placeholder="PO#, Ship#, etc."
                      value={stockForm.notes}
                      onChange={(e) => setStockForm({...stockForm, notes: e.target.value})}
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="p-8 bg-slate-50 border-t border-slate-100">
              <button 
                onClick={handleStockUpdate}
                disabled={stockForm.qty <= 0}
                className={`w-full py-4 rounded-2xl font-black text-sm uppercase tracking-widest shadow-xl transition-all active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed heading-font ${
                  stockAction === 'RECEIVED' ? 'bg-[#0061CE] text-white shadow-blue-100' :
                  stockAction === 'USAGE' ? 'bg-red-600 text-white shadow-red-100' :
                  'bg-indigo-600 text-white shadow-indigo-100'
                }`}
              >
                Execute {stockAction} Transaction
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Inventory;
