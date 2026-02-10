import { Router, Request, Response } from 'express';
import pool from './db.js';
import crypto from 'crypto';

const router = Router();

// ─── GET /api/inventory ──────────────────────────────────────────────
// Returns all data in the shape the frontend expects (InventoryData)
router.get('/inventory', async (_req: Request, res: Response) => {
  try {
    const [items, locations, logs, categories, masterLocations] = await Promise.all([
      pool.query('SELECT id, item_number AS "itemNumber", description, category, uom, notes FROM inventory_items ORDER BY item_number'),
      pool.query('SELECT id, item_number AS "itemNumber", location, qoh FROM item_locations ORDER BY item_number, location'),
      pool.query('SELECT id, timestamp, item_number AS "itemNumber", type, from_location AS "fromLocation", to_location AS "toLocation", quantity, notes FROM audit_logs ORDER BY timestamp DESC'),
      pool.query('SELECT name FROM categories ORDER BY name'),
      pool.query('SELECT name FROM master_locations ORDER BY name'),
    ]);

    res.json({
      items: items.rows,
      locations: locations.rows,
      auditLogs: logs.rows,
      categories: categories.rows.map((r: any) => r.name),
      masterLocations: masterLocations.rows.map((r: any) => r.name),
    });
  } catch (err) {
    console.error('GET /api/inventory error:', err);
    res.status(500).json({ error: 'Failed to load inventory data' });
  }
});

// ─── POST /api/items ─────────────────────────────────────────────────
router.post('/items', async (req: Request, res: Response) => {
  const { itemNumber, description, category, uom, notes, initialLocation, initialQty } = req.body;
  if (!itemNumber || !description) {
    res.status(400).json({ error: 'itemNumber and description are required' });
    return;
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const id = crypto.randomUUID();
    await client.query(
      'INSERT INTO inventory_items (id, item_number, description, category, uom, notes) VALUES ($1, $2, $3, $4, $5, $6)',
      [id, itemNumber.trim().toUpperCase(), description, category || '', uom || 'EA', notes || '']
    );

    if (initialLocation) {
      const qty = Number(initialQty) || 0;
      await client.query(
        'INSERT INTO item_locations (item_number, location, qoh) VALUES ($1, $2, $3)',
        [itemNumber.trim().toUpperCase(), initialLocation, qty]
      );
      await client.query(
        'INSERT INTO audit_logs (item_number, type, quantity, notes, to_location) VALUES ($1, $2, $3, $4, $5)',
        [itemNumber.trim().toUpperCase(), 'ADD', qty, 'Initial Stock Entry', initialLocation]
      );
    }

    await client.query('COMMIT');
    res.status(201).json({ id });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('POST /api/items error:', err);
    res.status(500).json({ error: 'Failed to create item' });
  } finally {
    client.release();
  }
});

// ─── DELETE /api/items/:id ───────────────────────────────────────────
router.delete('/items/:id', async (req: Request, res: Response) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const result = await client.query('SELECT item_number AS "itemNumber" FROM inventory_items WHERE id = $1', [req.params.id]);
    if (result.rows.length === 0) {
      await client.query('ROLLBACK');
      res.status(404).json({ error: 'Item not found' });
      return;
    }

    const itemNumber = result.rows[0].itemNumber;
    await client.query('DELETE FROM item_locations WHERE item_number = $1', [itemNumber]);
    await client.query('DELETE FROM inventory_items WHERE id = $1', [req.params.id]);
    await client.query(
      'INSERT INTO audit_logs (item_number, type, quantity, notes) VALUES ($1, $2, $3, $4)',
      [itemNumber, 'REMOVE', 0, 'Permanent Part Deletion']
    );

    await client.query('COMMIT');
    res.json({ success: true });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('DELETE /api/items error:', err);
    res.status(500).json({ error: 'Failed to delete item' });
  } finally {
    client.release();
  }
});

// ─── POST /api/stock/update ──────────────────────────────────────────
router.post('/stock/update', async (req: Request, res: Response) => {
  const { itemNumber, action, qty, location, fromLocation, toLocation, notes } = req.body;

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    if (action === 'RECEIVED' && location) {
      // Upsert location entry
      await client.query(
        `INSERT INTO item_locations (item_number, location, qoh) VALUES ($1, $2, $3)
         ON CONFLICT (item_number, location) DO UPDATE SET qoh = item_locations.qoh + $3`,
        [itemNumber, location, qty]
      );
      await client.query(
        'INSERT INTO audit_logs (item_number, type, quantity, notes, to_location) VALUES ($1, $2, $3, $4, $5)',
        [itemNumber, 'RECEIVED', qty, notes || '', location]
      );
    } else if (action === 'USAGE' && location) {
      await client.query(
        'UPDATE item_locations SET qoh = GREATEST(0, qoh - $1) WHERE item_number = $2 AND location = $3',
        [qty, itemNumber, location]
      );
      await client.query(
        'INSERT INTO audit_logs (item_number, type, quantity, notes, from_location) VALUES ($1, $2, $3, $4, $5)',
        [itemNumber, 'USAGE', qty, notes || '', location]
      );
    } else if (action === 'TRANSFER' && fromLocation && toLocation) {
      // Check source has enough
      const src = await client.query(
        'SELECT qoh FROM item_locations WHERE item_number = $1 AND location = $2',
        [itemNumber, fromLocation]
      );
      if (src.rows.length === 0 || src.rows[0].qoh < qty) {
        await client.query('ROLLBACK');
        res.status(400).json({ error: 'Insufficient stock at source location' });
        return;
      }

      await client.query(
        'UPDATE item_locations SET qoh = qoh - $1 WHERE item_number = $2 AND location = $3',
        [qty, itemNumber, fromLocation]
      );
      await client.query(
        `INSERT INTO item_locations (item_number, location, qoh) VALUES ($1, $2, $3)
         ON CONFLICT (item_number, location) DO UPDATE SET qoh = item_locations.qoh + $3`,
        [itemNumber, toLocation, qty]
      );
      await client.query(
        'INSERT INTO audit_logs (item_number, type, quantity, notes, from_location, to_location) VALUES ($1, $2, $3, $4, $5, $6)',
        [itemNumber, 'TRANSFER', qty, notes || '', fromLocation, toLocation]
      );
    } else {
      await client.query('ROLLBACK');
      res.status(400).json({ error: 'Invalid action or missing parameters' });
      return;
    }

    await client.query('COMMIT');
    res.json({ success: true });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('POST /api/stock/update error:', err);
    res.status(500).json({ error: 'Failed to update stock' });
  } finally {
    client.release();
  }
});

// ─── PUT /api/stock/inline ───────────────────────────────────────────
router.put('/stock/inline', async (req: Request, res: Response) => {
  const { itemNumber, locationId, newValue } = req.body;

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const result = await client.query('SELECT qoh, location FROM item_locations WHERE id = $1', [locationId]);
    if (result.rows.length === 0) {
      await client.query('ROLLBACK');
      res.status(404).json({ error: 'Location entry not found' });
      return;
    }

    const oldQoh = result.rows[0].qoh;
    const location = result.rows[0].location;
    const diff = newValue - oldQoh;

    if (diff === 0) {
      await client.query('ROLLBACK');
      res.json({ success: true, noChange: true });
      return;
    }

    await client.query('UPDATE item_locations SET qoh = $1 WHERE id = $2', [newValue, locationId]);
    await client.query(
      'INSERT INTO audit_logs (item_number, type, quantity, notes) VALUES ($1, $2, $3, $4)',
      [itemNumber, 'UPDATE', Math.abs(diff), `Inline Stock Adjustment at ${location}`]
    );

    await client.query('COMMIT');
    res.json({ success: true });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('PUT /api/stock/inline error:', err);
    res.status(500).json({ error: 'Failed to update stock' });
  } finally {
    client.release();
  }
});

// ─── POST /api/categories ────────────────────────────────────────────
router.post('/categories', async (req: Request, res: Response) => {
  const { name } = req.body;
  if (!name) { res.status(400).json({ error: 'name is required' }); return; }
  try {
    await pool.query('INSERT INTO categories (name) VALUES ($1) ON CONFLICT DO NOTHING', [name.toUpperCase()]);
    res.status(201).json({ success: true });
  } catch (err) {
    console.error('POST /api/categories error:', err);
    res.status(500).json({ error: 'Failed to add category' });
  }
});

router.delete('/categories/:name', async (req: Request, res: Response) => {
  try {
    await pool.query('DELETE FROM categories WHERE name = $1', [req.params.name]);
    res.json({ success: true });
  } catch (err) {
    console.error('DELETE /api/categories error:', err);
    res.status(500).json({ error: 'Failed to delete category' });
  }
});

// ─── POST /api/master-locations ──────────────────────────────────────
router.post('/master-locations', async (req: Request, res: Response) => {
  const { name } = req.body;
  if (!name) { res.status(400).json({ error: 'name is required' }); return; }
  try {
    await pool.query('INSERT INTO master_locations (name) VALUES ($1) ON CONFLICT DO NOTHING', [name.toUpperCase()]);
    res.status(201).json({ success: true });
  } catch (err) {
    console.error('POST /api/master-locations error:', err);
    res.status(500).json({ error: 'Failed to add location' });
  }
});

router.delete('/master-locations/:name', async (req: Request, res: Response) => {
  try {
    await pool.query('DELETE FROM master_locations WHERE name = $1', [req.params.name]);
    res.json({ success: true });
  } catch (err) {
    console.error('DELETE /api/master-locations error:', err);
    res.status(500).json({ error: 'Failed to delete location' });
  }
});

// ─── POST /api/import ────────────────────────────────────────────────
router.post('/import', async (req: Request, res: Response) => {
  const { items } = req.body; // Array of { itemNumber, description, category, uom, location, qoh }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    let imported = 0;

    for (const row of items) {
      const itemNumber = (row.itemNumber || '').trim().toUpperCase();
      if (!itemNumber) continue;

      // Upsert item
      await client.query(
        `INSERT INTO inventory_items (item_number, description, category, uom, notes)
         VALUES ($1, $2, $3, $4, '')
         ON CONFLICT (item_number) DO UPDATE SET
           description = COALESCE(NULLIF($2, ''), inventory_items.description),
           category = COALESCE(NULLIF($3, ''), inventory_items.category),
           uom = COALESCE(NULLIF($4, ''), inventory_items.uom)`,
        [itemNumber, row.description || '', row.category || '', row.uom || 'EA']
      );

      // Upsert location if provided
      if (row.location) {
        const loc = row.location.trim().toUpperCase();
        const qoh = Number(row.qoh) || 0;

        // Ensure master location exists
        await client.query('INSERT INTO master_locations (name) VALUES ($1) ON CONFLICT DO NOTHING', [loc]);

        await client.query(
          `INSERT INTO item_locations (item_number, location, qoh) VALUES ($1, $2, $3)
           ON CONFLICT (item_number, location) DO UPDATE SET qoh = $3`,
          [itemNumber, loc, qoh]
        );
      }

      imported++;
    }

    // Single audit entry for the import
    await client.query(
      'INSERT INTO audit_logs (item_number, type, quantity, notes) VALUES ($1, $2, $3, $4)',
      ['BULK', 'IMPORT', imported, `Imported ${imported} records`]
    );

    await client.query('COMMIT');
    res.json({ success: true, imported });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('POST /api/import error:', err);
    res.status(500).json({ error: 'Import failed' });
  } finally {
    client.release();
  }
});

// ─── POST /api/reset ─────────────────────────────────────────────────
router.post('/reset', async (_req: Request, res: Response) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('DELETE FROM audit_logs');
    await client.query('DELETE FROM item_locations');
    await client.query('DELETE FROM inventory_items');
    await client.query('DELETE FROM categories');
    await client.query('DELETE FROM master_locations');

    // Re-seed defaults
    await client.query(
      `INSERT INTO categories (name) VALUES
        ('FISH MEAL/OIL'), ('PLT'), ('FROZENPOLY'), ('MISC'), ('CANNERY'),
        ('FRESH'), ('VACPAC'), ('TOTE'), ('SALT')`
    );
    await client.query(
      `INSERT INTO master_locations (name) VALUES
        ('MAIN-WH'), ('COLD-STORAGE'), ('DOCK-1'), ('DOCK-2'), ('PLANT-A')`
    );

    await client.query('COMMIT');
    res.json({ success: true });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('POST /api/reset error:', err);
    res.status(500).json({ error: 'Reset failed' });
  } finally {
    client.release();
  }
});

export default router;
