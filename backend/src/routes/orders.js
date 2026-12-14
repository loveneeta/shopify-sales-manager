import express from 'express';
import db from '../db/database.js';

const router = express.Router();

/**
 * GET /api/orders
 * Pagination, Search, Filter, Sort
 */
router.get('/', async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 25;
    const offset = (page - 1) * limit;

    const {
      search = '',
      startDate,
      endDate,
      financialStatus,
      fulfillmentStatus,
      source,
      sortBy = 'order_date',
      sortOrder = 'DESC'
    } = req.query;

    let whereClause = 'WHERE 1=1';
    const params = [];

    if (search) {
      whereClause += ` AND (
        o.order_number ILIKE ? OR
        o.customer_name ILIKE ? OR
        o.customer_phone ILIKE ? OR
        o.customer_email ILIKE ? OR
        o.tracking_number ILIKE ? OR
        EXISTS (SELECT 1 FROM order_items oi WHERE oi.order_id = o.id AND oi.product_name ILIKE ?)
      )`;
      const s = `%${search}%`;
      params.push(s, s, s, s, s, s);
    }

    if (startDate) {
      whereClause += ` AND o.order_date >= ?`;
      params.push(startDate);
    }

    if (endDate) {
      whereClause += ` AND o.order_date <= ?`;
      params.push(endDate);
    }

    if (financialStatus && financialStatus !== 'ALL') {
      whereClause += ` AND o.financial_status = ?`;
      params.push(financialStatus);
    }

    if (fulfillmentStatus && fulfillmentStatus !== 'ALL') {
      whereClause += ` AND o.fulfillment_status = ?`;
      params.push(fulfillmentStatus);
    }

    if (source && source !== 'ALL') {
      whereClause += ` AND o.source = ?`;
      params.push(source);
    }

    const allowedSorts = ['order_date', 'order_number', 'total_price', 'customer_name', 'financial_status', 'fulfillment_status'];
    const safeSort = allowedSorts.includes(sortBy) ? sortBy : 'order_date';
    const safeOrder = sortOrder.toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

    const countSql = `SELECT COUNT(*)::int as total FROM orders o ${whereClause}`;
    const ordersSql = `
      SELECT
        o.*,
        (SELECT COUNT(*)::int FROM order_items oi WHERE oi.order_id = o.id) as "itemCount",
        (SELECT STRING_AGG(oi.product_name, ' | ') FROM order_items oi WHERE oi.order_id = o.id) as "productSummary",
        (SELECT COALESCE(SUM(oi.quantity), 0)::int FROM order_items oi WHERE oi.order_id = o.id) as "totalQuantity"
      FROM orders o
      ${whereClause}
      ORDER BY o.${safeSort} ${safeOrder}, o.id DESC
      LIMIT ? OFFSET ?
    `;

    const [countRow, orders] = await Promise.all([
      db.get(countSql, ...params),
      db.all(ordersSql, ...params, limit, offset)
    ]);
    const totalCount = countRow?.total || 0;

    res.json({
      success: true,
      orders,
      pagination: {
        page,
        limit,
        total: totalCount,
        totalPages: Math.ceil(totalCount / limit)
      }
    });
  } catch (err) {
    console.error('[Orders GET] Error:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/orders/:id
 * Full order details with items, customer, refunds
 */
router.get('/:id', async (req, res) => {
  try {
    const order = await db.get('SELECT * FROM orders WHERE id = ?', req.params.id);
    if (!order) {
      return res.status(404).json({ success: false, error: 'Order not found' });
    }

    const [items, customer, refunds] = await Promise.all([
      db.all('SELECT * FROM order_items WHERE order_id = ?', order.id),
      order.customer_id ? db.get('SELECT * FROM customers WHERE id = ?', order.customer_id) : Promise.resolve(null),
      db.all('SELECT * FROM refunds WHERE order_id = ?', order.id)
    ]);

    res.json({
      success: true,
      order: {
        ...order,
        items,
        customer,
        refunds
      }
    });
  } catch (err) {
    console.error('[Order Details] Error:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/orders
 * Add order manually
 */
router.post('/', async (req, res) => {
  try {
    const {
      orderNumber,
      orderDate,
      customerName,
      customerPhone,
      customerEmail,
      shippingAddress,
      city,
      province,
      zip,
      totalPrice,
      financialStatus = 'PAID',
      fulfillmentStatus = 'Delivered',
      trackingNumber,
      trackingCompany,
      notes,
      items = []
    } = req.body;

    if (!orderNumber || !orderDate) {
      return res.status(400).json({ success: false, error: 'Order Number and Order Date are required' });
    }

    const cleanOrderNumber = String(orderNumber).replace(/^[#\s]+/, '').trim();
    const existing = await db.get('SELECT id FROM orders WHERE order_number = ?', cleanOrderNumber);
    if (existing) {
      return res.status(400).json({ success: false, error: `Order #${cleanOrderNumber} already exists in database.` });
    }

    const orderId = await db.transaction(async (tx) => {
      let customerId = null;
      if (customerName || customerPhone || customerEmail) {
        const custRes = await tx.run(`
          INSERT INTO customers (full_name, email, phone, address_line1, city, province, zip, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
          RETURNING id
        `,
          customerName || 'Customer', customerEmail || '', customerPhone || '',
          shippingAddress || '', city || '', province || '', zip || ''
        );
        customerId = custRes.lastInsertRowid;
      }

      const total = parseFloat(totalPrice) || 0.0;
      const orderRes = await tx.run(`
        INSERT INTO orders (
          order_number, order_name, order_date, customer_id, customer_name, customer_email, customer_phone,
          shipping_address, city, province, zip, total_price, subtotal_price, total_discounts, total_tax,
          currency, financial_status, fulfillment_status, tracking_number, tracking_company,
          notes, source, is_manual, manual_override, created_at, updated_at
        ) VALUES (
          ?, ?, ?, ?, ?, ?, ?,
          ?, ?, ?, ?, ?, ?, 0, 0,
          'INR', ?, ?, ?, ?,
          ?, 'manual', 1, 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
        )
        RETURNING id
      `,
        cleanOrderNumber, `#${cleanOrderNumber}`, orderDate, customerId,
        customerName || '', customerEmail || '', customerPhone || '',
        shippingAddress || '', city || '', province || '', zip || '',
        total, total, financialStatus, fulfillmentStatus, trackingNumber || '', trackingCompany || '',
        notes || ''
      );

      const newOrderId = orderRes.lastInsertRowid;

      const insertItemSql = `
        INSERT INTO order_items (order_id, product_name, quantity, price, created_at)
        VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)
      `;

      if (items.length > 0) {
        for (const it of items) {
          await tx.run(insertItemSql, newOrderId, it.productName || 'Item', parseInt(it.quantity) || 1, parseFloat(it.price) || 0);
        }
      } else {
        await tx.run(insertItemSql, newOrderId, 'Item', 1, total);
      }

      return newOrderId;
    });

    res.json({ success: true, orderId, message: `Order #${cleanOrderNumber} created successfully.` });
  } catch (err) {
    console.error('[Order Create] Error:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * PUT /api/orders/:id
 * Edit order
 */
router.put('/:id', async (req, res) => {
  try {
    const existing = await db.get('SELECT * FROM orders WHERE id = ?', req.params.id);
    if (!existing) {
      return res.status(404).json({ success: false, error: 'Order not found' });
    }

    const {
      orderDate,
      customerName,
      customerPhone,
      customerEmail,
      shippingAddress,
      city,
      province,
      zip,
      totalPrice,
      financialStatus,
      fulfillmentStatus,
      trackingNumber,
      trackingCompany,
      notes,
      items,
      manualOverride = true
    } = req.body;

    await db.transaction(async (tx) => {
      const total = totalPrice !== undefined ? parseFloat(totalPrice) : existing.total_price;

      await tx.run(`
        UPDATE orders SET
          order_date = COALESCE(?, order_date),
          customer_name = COALESCE(?, customer_name),
          customer_phone = COALESCE(?, customer_phone),
          customer_email = COALESCE(?, customer_email),
          shipping_address = COALESCE(?, shipping_address),
          city = COALESCE(?, city),
          province = COALESCE(?, province),
          zip = COALESCE(?, zip),
          total_price = ?,
          financial_status = COALESCE(?, financial_status),
          fulfillment_status = COALESCE(?, fulfillment_status),
          tracking_number = COALESCE(?, tracking_number),
          tracking_company = COALESCE(?, tracking_company),
          notes = COALESCE(?, notes),
          manual_override = ?,
          updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `,
        orderDate ?? null, customerName ?? null, customerPhone ?? null, customerEmail ?? null,
        shippingAddress ?? null, city ?? null, province ?? null, zip ?? null, total,
        financialStatus ?? null, fulfillmentStatus ?? null, trackingNumber ?? null, trackingCompany ?? null,
        notes ?? null, manualOverride ? 1 : existing.manual_override, existing.id
      );

      if (Array.isArray(items) && items.length > 0) {
        await tx.run('DELETE FROM order_items WHERE order_id = ?', existing.id);
        for (const it of items) {
          await tx.run(`
            INSERT INTO order_items (order_id, product_name, quantity, price, created_at)
            VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)
          `, existing.id, it.productName || 'Item', parseInt(it.quantity) || 1, parseFloat(it.price) || 0);
        }
      }
    });

    res.json({ success: true, message: `Order #${existing.order_number} updated successfully.` });
  } catch (err) {
    console.error('[Order Update] Error:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * DELETE /api/orders/:id
 * Delete manually created order (or guard Shopify-originated orders)
 */
router.delete('/:id', async (req, res) => {
  try {
    const existing = await db.get('SELECT * FROM orders WHERE id = ?', req.params.id);
    if (!existing) {
      return res.status(404).json({ success: false, error: 'Order not found' });
    }

    const force = req.query.force === 'true';
    if (existing.source === 'shopify' && !force) {
      return res.status(403).json({
        success: false,
        error: 'Cannot delete an active Shopify-synced order. If you truly wish to remove it, pass force=true.'
      });
    }

    await db.transaction(async (tx) => {
      await tx.run('DELETE FROM order_items WHERE order_id = ?', existing.id);
      await tx.run('DELETE FROM refunds WHERE order_id = ?', existing.id);
      await tx.run('DELETE FROM orders WHERE id = ?', existing.id);
    });

    res.json({ success: true, message: `Order #${existing.order_number} deleted.` });
  } catch (err) {
    console.error('[Order Delete] Error:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

export default router;
