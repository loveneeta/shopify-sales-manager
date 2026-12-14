import express from 'express';
import db from '../db/database.js';
import { seedExcel } from '../db/seed.js';

const router = express.Router();

/**
 * GET /api/system/stats
 */
router.get('/stats', async (req, res) => {
  try {
    const [ordersCount, productsCount, customersCount, expensesCount, store] = await Promise.all([
      db.get('SELECT COUNT(*)::int as count, COALESCE(SUM(total_price), 0.0)::float as "totalSales" FROM orders'),
      db.get('SELECT COUNT(*)::int as count FROM products'),
      db.get('SELECT COUNT(*)::int as count FROM customers'),
      db.get('SELECT COUNT(*)::int as count, COALESCE(SUM(amount), 0.0)::float as "totalExpenses" FROM expenses'),
      db.get('SELECT shop_domain, last_synced_at FROM stores WHERE is_active = 1 LIMIT 1')
    ]);

    res.json({
      success: true,
      stats: {
        totalOrders: ordersCount?.count || 0,
        totalSales: ordersCount?.totalSales || 0,
        totalProducts: productsCount?.count || 0,
        totalCustomers: customersCount?.count || 0,
        totalExpenses: expensesCount?.totalExpenses || 0,
        connectedStore: store?.shop_domain || null,
        lastSyncedAt: store?.last_synced_at || null,
        databaseSize: 0,
        databaseProvider: 'Neon PostgreSQL'
      }
    });
  } catch (err) {
    console.error('[System Stats] Error:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/system/backup
 * Export all cloud database tables as a JSON backup
 */
router.get('/backup', async (req, res) => {
  try {
    const [stores, customers, products, orders, orderItems, expenses, generatedReports] = await Promise.all([
      db.all('SELECT id, shop_domain, name, currency, timezone, is_active, last_synced_at, auto_sync_interval, created_at FROM stores'),
      db.all('SELECT * FROM customers'),
      db.all('SELECT * FROM products'),
      db.all('SELECT * FROM orders'),
      db.all('SELECT * FROM order_items'),
      db.all('SELECT * FROM expenses'),
      db.all('SELECT * FROM generated_reports')
    ]);

    const backup = {
      exportedAt: new Date().toISOString(),
      provider: 'neon-postgresql',
      tables: { stores, customers, products, orders, orderItems, expenses, generatedReports }
    };

    const backupName = `shopify_sales_backup_${new Date().toISOString().slice(0, 10)}.json`;
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename="${backupName}"`);
    res.send(JSON.stringify(backup, null, 2));
  } catch (err) {
    console.error('[System Backup] Error:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/system/seed-excel
 */
router.post('/seed-excel', (req, res) => {
  try {
    const success = seedExcel();
    res.json({ success, message: success ? 'Seeded successfully' : 'Seeding disabled' });
  } catch (err) {
    console.error('[System Seed] Error:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

export default router;
