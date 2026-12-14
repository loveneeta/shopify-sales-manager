import db from '../db/database.js';

/**
 * Helper to compute previous period dates given startDate and endDate
 */
export function getPreviousPeriod(startDate, endDate) {
  const start = new Date(startDate);
  const end = new Date(endDate);
  const diffTime = Math.abs(end - start);
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;

  const prevEnd = new Date(start);
  prevEnd.setDate(prevEnd.getDate() - 1);

  const prevStart = new Date(prevEnd);
  prevStart.setDate(prevStart.getDate() - diffDays + 1);

  return {
    prevStartDate: prevStart.toISOString().slice(0, 10),
    prevEndDate: prevEnd.toISOString().slice(0, 10),
    days: diffDays
  };
}

/**
 * Calculate KPI summary for a date range
 */
export async function getKPISummary(startDate, endDate) {
  const { prevStartDate, prevEndDate } = getPreviousPeriod(startDate, endDate);

  const ordersSql = `
    SELECT
      COUNT(CASE WHEN order_date >= $1 AND order_date <= $2 THEN 1 END)::int as "totalOrders",
      COALESCE(SUM(CASE WHEN order_date >= $1 AND order_date <= $2 THEN total_price ELSE 0 END), 0.0)::float as "totalSales",
      COALESCE(SUM(CASE WHEN order_date >= $1 AND order_date <= $2 THEN total_discounts ELSE 0 END), 0.0)::float as "totalDiscounts",
      COUNT(CASE WHEN order_date >= $1 AND order_date <= $2 AND financial_status = 'PAID' THEN 1 END)::int as "paidOrders",
      COALESCE(SUM(CASE WHEN order_date >= $1 AND order_date <= $2 AND financial_status = 'PAID' THEN total_price ELSE 0 END), 0.0)::float as "paidSales",
      COUNT(CASE WHEN order_date >= $1 AND order_date <= $2 AND financial_status = 'COD' THEN 1 END)::int as "codOrders",
      COALESCE(SUM(CASE WHEN order_date >= $1 AND order_date <= $2 AND financial_status = 'COD' THEN total_price ELSE 0 END), 0.0)::float as "codSales",
      COUNT(CASE WHEN order_date >= $1 AND order_date <= $2 AND (financial_status = 'PENDING' OR fulfillment_status = 'Pending') THEN 1 END)::int as "pendingOrders",
      COUNT(CASE WHEN order_date >= $1 AND order_date <= $2 AND (financial_status = 'REFUNDED' OR fulfillment_status = 'Cancelled') THEN 1 END)::int as "refundedOrders",
      COALESCE(SUM(CASE WHEN order_date >= $1 AND order_date <= $2 AND financial_status = 'REFUNDED' THEN total_price ELSE 0 END), 0.0)::float as "refundedAmount",

      COUNT(CASE WHEN order_date >= $3 AND order_date <= $4 THEN 1 END)::int as "prevOrders",
      COALESCE(SUM(CASE WHEN order_date >= $3 AND order_date <= $4 THEN total_price ELSE 0 END), 0.0)::float as "prevSales",
      COUNT(CASE WHEN order_date >= $3 AND order_date <= $4 AND financial_status = 'PAID' THEN 1 END)::int as "prevPaidOrders",
      COUNT(CASE WHEN order_date >= $3 AND order_date <= $4 AND financial_status = 'COD' THEN 1 END)::int as "prevCodOrders",
      COUNT(CASE WHEN order_date >= $3 AND order_date <= $4 AND (financial_status = 'PENDING' OR fulfillment_status = 'Pending') THEN 1 END)::int as "prevPendingOrders",
      COUNT(CASE WHEN order_date >= $3 AND order_date <= $4 AND (financial_status = 'REFUNDED' OR fulfillment_status = 'Cancelled') THEN 1 END)::int as "prevRefundedOrders"
    FROM orders
    WHERE (order_date >= $1 AND order_date <= $2) OR (order_date >= $3 AND order_date <= $4)
  `;

  const unitsSql = `
    SELECT
      COALESCE(SUM(CASE WHEN o.order_date >= $1 AND o.order_date <= $2 THEN oi.quantity ELSE 0 END), 0)::int as "totalUnits",
      COALESCE(SUM(CASE WHEN o.order_date >= $3 AND o.order_date <= $4 THEN oi.quantity ELSE 0 END), 0)::int as "prevUnits"
    FROM order_items oi
    JOIN orders o ON oi.order_id = o.id
    WHERE (o.order_date >= $1 AND o.order_date <= $2) OR (o.order_date >= $3 AND o.order_date <= $4)
  `;

  const [row, unitRow] = await Promise.all([
    db.get(ordersSql, startDate, endDate, prevStartDate, prevEndDate),
    db.get(unitsSql, startDate, endDate, prevStartDate, prevEndDate)
  ]);

  const totalOrders = row?.totalOrders || 0;
  const totalSales = row?.totalSales || 0.0;
  const totalUnits = unitRow?.totalUnits || 0;
  const aov = totalOrders > 0 ? (totalSales / totalOrders) : 0.0;

  const prevOrders = row?.prevOrders || 0;
  const prevSales = row?.prevSales || 0.0;
  const prevUnitsTotal = unitRow?.prevUnits || 0;
  const prevAov = prevOrders > 0 ? (prevSales / prevOrders) : 0.0;

  function calcGrowth(curr, previous) {
    if (!previous || previous === 0) {
      return curr > 0 ? 100.0 : 0.0;
    }
    return ((curr - previous) / previous) * 100.0;
  }

  return {
    period: { startDate, endDate },
    previousPeriod: { startDate: prevStartDate, endDate: prevEndDate },
    kpis: {
      totalSales: { value: totalSales, previous: prevSales, growth: calcGrowth(totalSales, prevSales) },
      totalOrders: { value: totalOrders, previous: prevOrders, growth: calcGrowth(totalOrders, prevOrders) },
      totalUnits: { value: totalUnits, previous: prevUnitsTotal, growth: calcGrowth(totalUnits, prevUnitsTotal) },
      aov: { value: aov, previous: prevAov, growth: calcGrowth(aov, prevAov) },
      paidOrders: { value: row?.paidOrders || 0, sales: row?.paidSales || 0.0, previous: row?.prevPaidOrders || 0 },
      codOrders: { value: row?.codOrders || 0, sales: row?.codSales || 0.0, previous: row?.prevCodOrders || 0 },
      pendingPayments: { value: row?.pendingOrders || 0, previous: row?.prevPendingOrders || 0 },
      refundedOrders: { value: row?.refundedOrders || 0, amount: row?.refundedAmount || 0.0, previous: row?.prevRefundedOrders || 0 }
    }
  };
}

/**
 * Get daily sales trend and orders per day
 */
export async function getDailySalesTrend(startDate, endDate) {
  return db.all(`
    SELECT
      order_date as date,
      COUNT(*)::int as orders,
      COALESCE(SUM(total_price), 0.0)::float as sales,
      COALESCE(SUM(CASE WHEN financial_status = 'PAID' THEN total_price ELSE 0 END), 0.0)::float as "paidSales",
      COALESCE(SUM(CASE WHEN financial_status = 'COD' THEN total_price ELSE 0 END), 0.0)::float as "codSales"
    FROM orders
    WHERE order_date >= ? AND order_date <= ?
    GROUP BY order_date
    ORDER BY order_date ASC
  `, startDate, endDate);
}

/**
 * Get payment breakdown (Paid vs COD)
 */
export async function getPaymentBreakdown(startDate, endDate) {
  return db.all(`
    SELECT
      financial_status as status,
      COUNT(*)::int as count,
      COALESCE(SUM(total_price), 0.0)::float as "totalAmount"
    FROM orders
    WHERE order_date >= ? AND order_date <= ?
    GROUP BY financial_status
  `, startDate, endDate);
}

/**
 * Get fulfillment status breakdown
 */
export async function getFulfillmentBreakdown(startDate, endDate) {
  return db.all(`
    SELECT
      fulfillment_status as status,
      COUNT(*)::int as count,
      COALESCE(SUM(total_price), 0.0)::float as "totalAmount"
    FROM orders
    WHERE order_date >= ? AND order_date <= ?
    GROUP BY fulfillment_status
  `, startDate, endDate);
}

/**
 * Get monthly revenue comparison (e.g. past 12 months)
 */
export async function getMonthlyRevenueComparison() {
  return db.all(`
    SELECT
      SUBSTRING(order_date, 1, 7) as month,
      COUNT(*)::int as orders,
      COALESCE(SUM(total_price), 0.0)::float as "totalSales",
      COALESCE(SUM(CASE WHEN financial_status = 'PAID' THEN total_price ELSE 0 END), 0.0)::float as "paidSales",
      COALESCE(SUM(CASE WHEN financial_status = 'COD' THEN total_price ELSE 0 END), 0.0)::float as "codSales"
    FROM orders
    GROUP BY SUBSTRING(order_date, 1, 7)
    ORDER BY month ASC
  `);
}

/**
 * Get product analytics and performance ranking
 */
export async function getProductAnalytics(startDate, endDate, search = '', limit = 100) {
  let queryStr = `
    SELECT
      oi.product_name as "productName",
      COUNT(DISTINCT o.id)::int as "orderCount",
      COALESCE(SUM(oi.quantity), 0)::int as "unitsSold",
      COALESCE(SUM(oi.price), 0.0)::float as "totalRevenue",
      COALESCE(AVG(oi.price / NULLIF(oi.quantity, 0)), 0.0)::float as "avgSellingPrice",
      COALESCE(MAX(p.cost_price), 0.0)::float as "unitCost"
    FROM order_items oi
    JOIN orders o ON oi.order_id = o.id
    LEFT JOIN products p ON oi.product_name = p.title
    WHERE o.order_date >= ? AND o.order_date <= ?
  `;

  const params = [startDate, endDate];
  if (search) {
    queryStr += ` AND oi.product_name ILIKE ?`;
    params.push(`%${search}%`);
  }

  queryStr += ` GROUP BY oi.product_name ORDER BY "totalRevenue" DESC LIMIT ?`;
  params.push(limit);

  const [products, totalRevRow] = await Promise.all([
    db.all(queryStr, ...params),
    db.get(`
      SELECT COALESCE(SUM(total_price), 0.0)::float as "periodTotal"
      FROM orders
      WHERE order_date >= ? AND order_date <= ?
    `, startDate, endDate)
  ]);

  const periodTotal = totalRevRow?.periodTotal || 0.0;

  return products.map(p => ({
    ...p,
    contributionPercentage: periodTotal > 0 ? ((p.totalRevenue / periodTotal) * 100) : 0
  }));
}

/**
 * Expenses and profit calculations
 */
export async function getExpensesAndProfit(startDate, endDate) {
  const [salesRow, expenseRows, totalExpRow, cogsRow] = await Promise.all([
    db.get(`
      SELECT
        COALESCE(SUM(total_price), 0.0)::float as "grossSales",
        COALESCE(SUM(total_discounts), 0.0)::float as discounts,
        COALESCE(SUM(CASE WHEN financial_status = 'REFUNDED' OR fulfillment_status = 'Cancelled' THEN total_price ELSE 0 END), 0.0)::float as refunds
      FROM orders
      WHERE order_date >= ? AND order_date <= ?
    `, startDate, endDate),
    db.all(`
      SELECT
        category,
        COALESCE(SUM(amount), 0.0)::float as "totalAmount"
      FROM expenses
      WHERE expense_date >= ? AND expense_date <= ?
      GROUP BY category
    `, startDate, endDate),
    db.get(`SELECT COALESCE(SUM(amount), 0.0)::float as total FROM expenses`),
    db.get(`
      SELECT
        COALESCE(SUM(oi.quantity * COALESCE(p.cost_price, oi.cost_price, 0.0)), 0.0)::float as "totalCost",
        COUNT(CASE WHEN COALESCE(p.cost_price, oi.cost_price, 0.0) = 0 THEN 1 END)::int as "zeroCostCount",
        COUNT(*)::int as "totalItemCount"
      FROM order_items oi
      JOIN orders o ON oi.order_id = o.id
      LEFT JOIN products p ON oi.product_name = p.title
      WHERE o.order_date >= ? AND o.order_date <= ?
    `, startDate, endDate)
  ]);

  const grossSales = salesRow?.grossSales || 0.0;
  const discounts = salesRow?.discounts || 0.0;
  const refunds = salesRow?.refunds || 0.0;
  const netSales = grossSales - discounts - refunds;

  let advertisingExpenses = 0.0;
  let shippingExpenses = 0.0;
  let packagingExpenses = 0.0;
  let otherExpenses = 0.0;

  expenseRows.forEach(exp => {
    const cat = exp.category.toLowerCase();
    if (cat.includes('ad') || cat.includes('meta') || cat.includes('facebook') || cat.includes('google')) {
      advertisingExpenses += exp.totalAmount;
    } else if (cat.includes('shipping') || cat.includes('delhivery') || cat.includes('courier') || cat.includes('logistics')) {
      shippingExpenses += exp.totalAmount;
    } else if (cat.includes('pack')) {
      packagingExpenses += exp.totalAmount;
    } else {
      otherExpenses += exp.totalAmount;
    }
  });

  const totalRecordedExpenses = totalExpRow?.total || 0.0;
  const productCost = cogsRow?.totalCost || 0.0;
  const isMissingCost = (cogsRow?.zeroCostCount || 0) > 0;
  const missingCostItems = cogsRow?.zeroCostCount || 0;

  const totalExpenses = productCost + shippingExpenses + advertisingExpenses + packagingExpenses + otherExpenses;
  const estimatedNetProfit = netSales - totalExpenses;
  const profitMargin = grossSales > 0 ? (estimatedNetProfit / grossSales) * 100 : 0;

  return {
    grossSales,
    discounts,
    refunds,
    netSales,
    productCost,
    shippingExpenses,
    advertisingExpenses,
    packagingExpenses,
    otherExpenses,
    totalExpenses,
    totalRecordedExpenses,
    estimatedNetProfit,
    profitMargin,
    isCostIncomplete: isMissingCost,
    missingCostItems,
    expensesByCategory: expenseRows
  };
}
