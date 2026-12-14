import express from 'express';
import db from '../db/database.js';
import {
  getKPISummary,
  getDailySalesTrend,
  getPaymentBreakdown,
  getFulfillmentBreakdown,
  getMonthlyRevenueComparison,
  getProductAnalytics
} from '../services/analytics.js';

const router = express.Router();

/**
 * GET /api/dashboard/summary
 * Combined single-request payload for DashboardView
 */
router.get('/summary', async (req, res) => {
  try {
    const today = new Date().toISOString().slice(0, 10);
    const startDate = req.query.startDate || '2026-05-01';
    const endDate = req.query.endDate || today;

    const [
      kpis,
      dailySales,
      paymentBreakdown,
      fulfillmentBreakdown,
      monthlyComparison,
      recentOrders,
      topProducts
    ] = await Promise.all([
      getKPISummary(startDate, endDate),
      getDailySalesTrend(startDate, endDate),
      getPaymentBreakdown(startDate, endDate),
      getFulfillmentBreakdown(startDate, endDate),
      getMonthlyRevenueComparison(),
      db.all(`
        SELECT
          id, order_number, order_name, order_date, customer_name,
          total_price, financial_status, fulfillment_status, tracking_number, source
        FROM orders
        ORDER BY order_date DESC, id DESC
        LIMIT 10
      `),
      getProductAnalytics(startDate, endDate, '', 5)
    ]);

    res.json({
      success: true,
      ...kpis,
      charts: {
        dailySales,
        paymentBreakdown,
        fulfillmentBreakdown,
        monthlyComparison
      },
      recentOrders,
      topProducts
    });
  } catch (err) {
    console.error('[Dashboard Summary] Error:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/dashboard/kpis
 */
router.get('/kpis', async (req, res) => {
  try {
    const today = new Date().toISOString().slice(0, 10);
    const startDate = req.query.startDate || '2026-05-01';
    const endDate = req.query.endDate || today;

    const data = await getKPISummary(startDate, endDate);
    res.json({ success: true, ...data });
  } catch (err) {
    console.error('[Dashboard KPIs] Error:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/dashboard/charts
 */
router.get('/charts', async (req, res) => {
  try {
    const today = new Date().toISOString().slice(0, 10);
    const startDate = req.query.startDate || '2026-05-01';
    const endDate = req.query.endDate || today;

    const [dailySales, paymentBreakdown, fulfillmentBreakdown, monthlyComparison] = await Promise.all([
      getDailySalesTrend(startDate, endDate),
      getPaymentBreakdown(startDate, endDate),
      getFulfillmentBreakdown(startDate, endDate),
      getMonthlyRevenueComparison()
    ]);

    res.json({
      success: true,
      dailySales,
      paymentBreakdown,
      fulfillmentBreakdown,
      monthlyComparison
    });
  } catch (err) {
    console.error('[Dashboard Charts] Error:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/dashboard/recent-orders
 */
router.get('/recent-orders', async (req, res) => {
  try {
    const orders = await db.all(`
      SELECT
        id, order_number, order_name, order_date, customer_name,
        total_price, financial_status, fulfillment_status, tracking_number, source
      FROM orders
      ORDER BY order_date DESC, id DESC
      LIMIT 10
    `);

    res.json({ success: true, orders });
  } catch (err) {
    console.error('[Dashboard Recent Orders] Error:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

export default router;
