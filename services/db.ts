
import { InventoryData, AuditType } from '../types';

const API_BASE = '/api';

const DEFAULT_DATA: InventoryData = {
  items: [],
  locations: [],
  auditLogs: [],
  categories: ['FISH MEAL/OIL', 'PLT', 'FROZENPOLY', 'MISC', 'CANNERY', 'FRESH', 'VACPAC', 'TOTE', 'SALT'],
  masterLocations: ['MAIN-WH', 'COLD-STORAGE', 'DOCK-1', 'DOCK-2', 'PLANT-A']
};

// ─── Core data fetching ───────────────────────────────────────────────
export const fetchDB = async (): Promise<InventoryData> => {
  try {
    const res = await fetch(`${API_BASE}/inventory`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } catch (err) {
    console.error('fetchDB error:', err);
    return { ...DEFAULT_DATA, items: [], locations: [], auditLogs: [], categories: [...DEFAULT_DATA.categories], masterLocations: [...DEFAULT_DATA.masterLocations] };
  }
};

// ─── Items ────────────────────────────────────────────────────────────
export const apiAddItem = async (data: {
  itemNumber: string;
  description: string;
  category: string;
  uom: string;
  notes: string;
  initialLocation?: string;
  initialQty?: number;
}): Promise<void> => {
  const res = await fetch(`${API_BASE}/items`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!res.ok) throw new Error('Failed to add item');
};

export const apiDeleteItem = async (id: string): Promise<void> => {
  const res = await fetch(`${API_BASE}/items/${id}`, { method: 'DELETE' });
  if (!res.ok) throw new Error('Failed to delete item');
};

// ─── Stock operations ─────────────────────────────────────────────────
export const apiUpdateStock = async (
  itemNumber: string,
  action: 'RECEIVED' | 'TRANSFER' | 'USAGE',
  params: { qty: number; location?: string; fromLocation?: string; toLocation?: string; notes: string }
): Promise<void> => {
  const res = await fetch(`${API_BASE}/stock/update`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ itemNumber, action, ...params }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Failed to update stock');
  }
};

export const apiInlineStockUpdate = async (
  itemNumber: string,
  locationId: string,
  newValue: number
): Promise<void> => {
  const res = await fetch(`${API_BASE}/stock/inline`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ itemNumber, locationId, newValue }),
  });
  if (!res.ok) throw new Error('Failed to update stock');
};

// ─── Categories ───────────────────────────────────────────────────────
export const apiAddCategory = async (name: string): Promise<void> => {
  const res = await fetch(`${API_BASE}/categories`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name }),
  });
  if (!res.ok) throw new Error('Failed to add category');
};

export const apiDeleteCategory = async (name: string): Promise<void> => {
  const res = await fetch(`${API_BASE}/categories/${encodeURIComponent(name)}`, { method: 'DELETE' });
  if (!res.ok) throw new Error('Failed to delete category');
};

// ─── Master Locations ─────────────────────────────────────────────────
export const apiAddMasterLocation = async (name: string): Promise<void> => {
  const res = await fetch(`${API_BASE}/master-locations`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name }),
  });
  if (!res.ok) throw new Error('Failed to add location');
};

export const apiDeleteMasterLocation = async (name: string): Promise<void> => {
  const res = await fetch(`${API_BASE}/master-locations/${encodeURIComponent(name)}`, { method: 'DELETE' });
  if (!res.ok) throw new Error('Failed to delete location');
};

// ─── Import ───────────────────────────────────────────────────────────
export const apiImport = async (items: any[]): Promise<number> => {
  const res = await fetch(`${API_BASE}/import`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ items }),
  });
  if (!res.ok) throw new Error('Import failed');
  const data = await res.json();
  return data.imported;
};

// ─── Reset ────────────────────────────────────────────────────────────
export const apiReset = async (): Promise<void> => {
  const res = await fetch(`${API_BASE}/reset`, { method: 'POST' });
  if (!res.ok) throw new Error('Reset failed');
};
