import xlsx from 'xlsx';
import db from '../db/database.js';
import { getProductAnalytics, getDailySalesTrend, getExpensesAndProfit } from './analytics.js';

/**
 * Generate Workbook buffer
 */
function workbookToBuffer(wb, format = 'xlsx') {
  if (format === 'csv') {
    const firstSheet = wb.SheetNames[0];
    const ws = wb.Sheets[firstSheet];
    const csvStr = xlsx.utils.sheet_to_csv(ws);
    return Buffer.from(csvStr, 'utf-8');
  }
  return xlsx.write(wb, { type: 'buffer', bookType: 'xlsx' });
}

/**
 * Export Orders List
 */
export async function exportOrders({ startDate, endDate, financialStatus, fulfillmentStatus, format = 'xlsx' } = {}) {
  let query = `
    SELECT
      o.order_number as "Order #",
      o.order_date as "Date",
      o.customer_name as "Customer Name",
      o.customer_phone as "Phone",
      o.customer_email as "Email",
      o.shipping_address as "Address",
      o.city as "City",
      o.province as "State",
      o.zip as "Pincode",
      (SELECT STRING_AGG(product_name, ' + ') FROM order_items WHERE order_id = o.id) as "Products",
      (SELECT COALESCE(SUM(quantity), 0)::int FROM order_items WHERE order_id = o.id) as "Total Qty",
      o.total_price as "Total Price (INR)",
      o.financial_status as "Payment Status",
      o.fulfillment_status as "Fulfillment Status",
      o.tracking_number as "Tracking #",
      o.notes as "Notes",
      o.source as "Source"
    FROM orders o
    WHERE 1=1
  `;

  const params = [];
  if (startDate && endDate) {
    query += ` AND o.order_date >= ? AND o.order_date <= ?`;
    params.push(startDate, endDate);
  }
  if (financialStatus) {
    query += ` AND o.financial_status = ?`;
    params.push(financialStatus);
  }
  if (fulfillmentStatus) {
    query += ` AND o.fulfillment_status = ?`;
    params.push(fulfillmentStatus);
  }

  query += ` ORDER BY o.order_date DESC, o.id DESC`;

  const rows = await db.all(query, ...params);

  const wb = xlsx.utils.book_new();
  const ws = xlsx.utils.json_to_sheet(rows);
  xlsx.utils.book_append_sheet(wb, ws, 'Orders');

  return workbookToBuffer(wb, format);
}

/**
 * Export Daily Sales Report
 */
export async function exportDailySalesReport(startDate, endDate, format = 'xlsx') {
  const trend = await getDailySalesTrend(startDate, endDate);
  const rows = trend.map(t => ({
    'Date': t.date,
    'Total Orders': t.orders,
    'Total Sales (INR)': t.sales,
    'Paid Sales (INR)': t.paidSales,
    'COD Sales (INR)': t.codSales,
    'Average Order Value (INR)': t.orders > 0 ? (t.sales / t.orders).toFixed(2) : 0
  }));

  const wb = xlsx.utils.book_new();
  const ws = xlsx.utils.json_to_sheet(rows);
  xlsx.utils.book_append_sheet(wb, ws, 'Daily Sales');
  return workbookToBuffer(wb, format);
}

/**
 * Export Monthly Sales Report
 */
export async function exportMonthlySalesReport(format = 'xlsx') {
  const rows = await db.all(`
    SELECT
      SUBSTRING(order_date, 1, 7) as "Month",
      COUNT(*)::int as "Total Orders",
      COALESCE(SUM(total_price), 0.0)::float as "Gross Sales (INR)",
      COALESCE(SUM(CASE WHEN financial_status = 'PAID' THEN total_price ELSE 0 END), 0.0)::float as "Paid Sales (INR)",
      COALESCE(SUM(CASE WHEN financial_status = 'COD' THEN total_price ELSE 0 END), 0.0)::float as "COD Sales (INR)",
      ROUND(AVG(total_price)::numeric, 2)::float as "AOV (INR)"
    FROM orders
    GROUP BY SUBSTRING(order_date, 1, 7)
    ORDER BY "Month" ASC
  `);

  const wb = xlsx.utils.book_new();
  const ws = xlsx.utils.json_to_sheet(rows);
  xlsx.utils.book_append_sheet(wb, ws, 'Monthly Sales');
  return workbookToBuffer(wb, format);
}

/**
 * Export Product Performance Report
 */
export async function exportProductReport(startDate, endDate, format = 'xlsx') {
  const products = await getProductAnalytics(startDate, endDate, '', 500);
  const rows = products.map((p, idx) => ({
    'Rank': idx + 1,
    'Product Name': p.productName,
    'Orders Count': p.orderCount,
    'Units Sold': p.unitsSold,
    'Revenue (INR)': p.totalRevenue,
    'Average Selling Price (INR)': Number(p.avgSellingPrice).toFixed(2),
    'Revenue Share (%)': `${Number(p.contributionPercentage).toFixed(2)}%`
  }));

  const wb = xlsx.utils.book_new();
  const ws = xlsx.utils.json_to_sheet(rows);
  xlsx.utils.book_append_sheet(wb, ws, 'Product Performance');
  return workbookToBuffer(wb, format);
}

/**
 * Export Payment Collection Report (Paid vs COD)
 */
export async function exportPaymentReport(startDate, endDate, format = 'xlsx') {
  const rows = await db.all(`
    SELECT
      o.order_number as "Order #",
      o.order_date as "Date",
      o.customer_name as "Customer",
      o.financial_status as "Payment Mode",
      o.total_price as "Amount (INR)",
      o.fulfillment_status as "Delivery Status",
      o.tracking_number as "Tracking #"
    FROM orders o
    WHERE o.order_date >= ? AND o.order_date <= ?
    ORDER BY o.order_date DESC
  `, startDate, endDate);

  const wb = xlsx.utils.book_new();
  const ws = xlsx.utils.json_to_sheet(rows);
  xlsx.utils.book_append_sheet(wb, ws, 'Payment Collection');
  return workbookToBuffer(wb, format);
}

/**
 * Export COD Reconciliation Report
 */
export async function exportCODReport(startDate, endDate, format = 'xlsx') {
  const rows = await db.all(`
    SELECT
      o.order_number as "Order #",
      o.order_date as "Order Date",
      o.customer_name as "Customer Name",
      o.customer_phone as "Contact Phone",
      o.city as "City",
      o.province as "State",
      o.total_price as "COD Amount Collectible (INR)",
      o.fulfillment_status as "Courier Status",
      o.tracking_number as "Waybill / Tracking #"
    FROM orders o
    WHERE o.financial_status = 'COD' AND o.order_date >= ? AND o.order_date <= ?
    ORDER BY o.order_date DESC
  `, startDate, endDate);

  const wb = xlsx.utils.book_new();
  const ws = xlsx.utils.json_to_sheet(rows);
  xlsx.utils.book_append_sheet(wb, ws, 'COD Reconciliation');
  return workbookToBuffer(wb, format);
}

/**
 * Export Refund & RTO Report
 */
export async function exportRefundReport(startDate, endDate, format = 'xlsx') {
  const rows = await db.all(`
    SELECT
      o.order_number as "Order #",
      o.order_date as "Date",
      o.customer_name as "Customer",
      o.total_price as "Order Value (INR)",
      o.financial_status as "Payment Status",
      o.fulfillment_status as "Status",
      o.notes as "Return / Cancellation Reason"
    FROM orders o
    WHERE (o.financial_status = 'REFUNDED' OR o.fulfillment_status IN ('RTO', 'Cancelled', 'Lost'))
      AND o.order_date >= ? AND o.order_date <= ?
    ORDER BY o.order_date DESC
  `, startDate, endDate);

  const wb = xlsx.utils.book_new();
  const ws = xlsx.utils.json_to_sheet(rows);
  xlsx.utils.book_append_sheet(wb, ws, 'Refunds and Returns');
  return workbookToBuffer(wb, format);
}

/**
 * Export Profitability Report
 */
export async function exportProfitabilityReport(startDate, endDate, format = 'xlsx') {
  const p = await getExpensesAndProfit(startDate, endDate);
  const rows = [
    { 'Metric': 'Gross Sales Revenue', 'Amount (INR)': p.grossSales },
    { 'Metric': 'Discounts Given', 'Amount (INR)': -p.discounts },
    { 'Metric': 'Refunds & Returns', 'Amount (INR)': -p.refunds },
    { 'Metric': 'Net Sales', 'Amount (INR)': p.netSales },
    { 'Metric': 'Cost of Goods Sold (COGS)', 'Amount (INR)': -p.productCost },
    { 'Metric': 'Shipping / Logistics Expenses (Delhivery)', 'Amount (INR)': -p.shippingExpenses },
    { 'Metric': 'Advertising Expenses (Meta Ads / Ads)', 'Amount (INR)': -p.advertisingExpenses },
    { 'Metric': 'Packaging Expenses', 'Amount (INR)': -p.packagingExpenses },
    { 'Metric': 'Other Expenses', 'Amount (INR)': -p.otherExpenses },
    { 'Metric': 'Total Operating Expenses', 'Amount (INR)': -p.totalExpenses },
    { 'Metric': 'Estimated Net Profit', 'Amount (INR)': p.estimatedNetProfit },
    { 'Metric': 'Estimated Profit Margin', 'Amount (INR)': `${p.profitMargin.toFixed(2)}%` },
    { 'Metric': 'Cost Data Status', 'Amount (INR)': p.isCostIncomplete ? `Incomplete (${p.missingCostItems} products without cost price)` : 'Complete' }
  ];

  const wb = xlsx.utils.book_new();
  const ws = xlsx.utils.json_to_sheet(rows);
  xlsx.utils.book_append_sheet(wb, ws, 'Profitability Statement');
  return workbookToBuffer(wb, format);
}

/**
 * Export Comprehensive Expenses & Profit Workbook
 * Includes:
 * 1. Profit & Expense Summary (present vs missing/required)
 * 2. Recorded Expenses (all entries in period)
 * 3. Required Product Costs / COGS (every product sold with missing cost flagged)
 * 4. Orders Reconciliation
 */
export async function exportFullExpensesWorkbook(startDate, endDate, format = 'xlsx') {
  const [p, expenseRows, products, orderRows] = await Promise.all([
    getExpensesAndProfit(startDate, endDate),
    db.all(
      `SELECT
        id as "ID",
        expense_date as "Date",
        category as "Category",
        description as "Description",
        amount as "Amount (INR)",
        source as "Source",
        notes as "Notes"
      FROM expenses
      WHERE expense_date >= ? AND expense_date <= ?
      ORDER BY expense_date DESC, id DESC`,
      startDate,
      endDate
    ),
    getProductAnalytics(startDate, endDate, '', 1000),
    db.all(
      `SELECT
        order_number as "Order #",
        order_date as "Date",
        customer_name as "Customer",
        total_price as "Order Amount (INR)",
        total_discounts as "Discounts (INR)",
        financial_status as "Payment Mode",
        fulfillment_status as "Fulfillment Status"
      FROM orders
      WHERE order_date >= ? AND order_date <= ?
      ORDER BY order_date DESC, id DESC`,
      startDate,
      endDate
    )
  ]);

  if (format === 'csv') {
    const wbCsv = xlsx.utils.book_new();
    const csvRows = expenseRows.length > 0 ? expenseRows : [{
      'ID': '',
      'Date': startDate,
      'Category': 'Meta Ads / Shipping / Packaging / Other',
      'Description': 'No expenses recorded in this period',
      'Amount (INR)': 0,
      'Source': 'manual',
      'Notes': `Missing COGS items: ${p.missingCostItems}`
    }];
    const wsCsv = xlsx.utils.json_to_sheet(csvRows);
    xlsx.utils.book_append_sheet(wbCsv, wsCsv, 'Expenses');
    return workbookToBuffer(wbCsv, 'csv');
  }

  const wb = xlsx.utils.book_new();

  // Sheet 1: Profit & Expense Summary + Required Data Checklist
  const summaryRows = [
    { 'Section': 'Period', 'Metric': 'Date Range', 'Value': `${startDate} to ${endDate}`, 'Status': 'Active' },
    { 'Section': 'Revenue', 'Metric': 'Gross Sales Revenue (INR)', 'Value': p.grossSales, 'Status': 'Present' },
    { 'Section': 'Revenue', 'Metric': 'Discounts Given (INR)', 'Value': p.discounts, 'Status': 'Present' },
    { 'Section': 'Revenue', 'Metric': 'Refunds & Cancellations (INR)', 'Value': p.refunds, 'Status': 'Present' },
    { 'Section': 'Revenue', 'Metric': 'Net Sales (INR)', 'Value': p.netSales, 'Status': 'Calculated' },
    { 'Section': 'Expenses (Present)', 'Metric': 'Advertising / Meta Ads (INR)', 'Value': p.advertisingExpenses, 'Status': p.advertisingExpenses > 0 ? 'Entered' : 'Required / Not Entered' },
    { 'Section': 'Expenses (Present)', 'Metric': 'Shipping / Courier / Delhivery (INR)', 'Value': p.shippingExpenses, 'Status': p.shippingExpenses > 0 ? 'Entered' : 'Required / Not Entered' },
    { 'Section': 'Expenses (Present)', 'Metric': 'Packaging Expenses (INR)', 'Value': p.packagingExpenses, 'Status': p.packagingExpenses > 0 ? 'Entered' : 'Required / Not Entered' },
    { 'Section': 'Expenses (Present)', 'Metric': 'Other Operational Expenses (INR)', 'Value': p.otherExpenses, 'Status': p.otherExpenses > 0 ? 'Entered' : 'Optional' },
    { 'Section': 'Expenses (Present)', 'Metric': 'Product Cost / COGS (INR)', 'Value': p.productCost, 'Status': p.isCostIncomplete ? `Incomplete (${p.missingCostItems} items missing cost)` : 'Complete' },
    { 'Section': 'Profitability', 'Metric': 'Total Recorded Costs & Expenses (INR)', 'Value': p.totalExpenses, 'Status': 'Calculated' },
    { 'Section': 'Profitability', 'Metric': 'Estimated Net Profit (INR)', 'Value': p.estimatedNetProfit, 'Status': p.isCostIncomplete ? 'Partial (Missing COGS)' : 'Complete' },
    { 'Section': 'Profitability', 'Metric': 'Estimated Profit Margin (%)', 'Value': `${p.profitMargin.toFixed(2)}%`, 'Status': 'Calculated' }
  ];
  xlsx.utils.book_append_sheet(wb, xlsx.utils.json_to_sheet(summaryRows), 'Summary & Required');

  // Sheet 2: Recorded Expenses
  const expSheetRows = expenseRows.length > 0 ? expenseRows : [{
    'ID': '',
    'Date': startDate,
    'Category': 'Meta Ads',
    'Description': 'Example: Enter expense in Expenses & Profit tab',
    'Amount (INR)': 0,
    'Source': 'template',
    'Notes': 'No expenses recorded in this date range yet'
  }];
  xlsx.utils.book_append_sheet(wb, xlsx.utils.json_to_sheet(expSheetRows), 'Recorded Expenses');

  // Sheet 3: Required Product Unit Costs (COGS)
  const productCostRows = products.map((prod, idx) => {
    const unitCost = Number(prod.unitCost || 0);
    const units = Number(prod.unitsSold || 0);
    return {
      'Rank': idx + 1,
      'Product Name': prod.productName,
      'Orders Count': prod.orderCount,
      'Units Sold': units,
      'Avg Selling Price (INR)': Number(prod.avgSellingPrice || 0).toFixed(2),
      'Total Revenue (INR)': Number(prod.totalRevenue || 0).toFixed(2),
      'Current Unit Cost / COGS (INR)': unitCost,
      'Total COGS (INR)': (unitCost * units).toFixed(2),
      'Cost Data Status': unitCost > 0 ? 'Configured' : 'MISSING - REQUIRED FOR PROFIT'
    };
  });
  xlsx.utils.book_append_sheet(
    wb,
    xlsx.utils.json_to_sheet(productCostRows.length > 0 ? productCostRows : [{ 'Message': 'No products sold in this date range' }]),
    'Required Product COGS'
  );

  // Sheet 4: Orders Reconciliation
  xlsx.utils.book_append_sheet(
    wb,
    xlsx.utils.json_to_sheet(orderRows.length > 0 ? orderRows : [{ 'Message': 'No orders in this date range' }]),
    'Orders Reconciliation'
  );

  return workbookToBuffer(wb, 'xlsx');
}
