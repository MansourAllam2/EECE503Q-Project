const fs = require('fs');
const path = require('path');
const PDFDocument = require('pdfkit');
const config = require('../../shared/config');
const { query } = require('../../shared/db');
const { readInvoiceEvents } = require('../../shared/queue');
const { centsToDollars } = require('../../shared/money');

fs.mkdirSync(config.invoiceOutputDir, { recursive: true });

async function loadOrder(orderId) {
  const orderResult = await query(
    `SELECT o.*, u.name AS customer_name, u.email AS customer_email
     FROM orders o
     JOIN users u ON u.id = o.user_id
     WHERE o.id = $1`,
    [orderId]
  );

  if (orderResult.rowCount === 0) throw new Error(`Order ${orderId} not found`);

  const itemsResult = await query(
    `SELECT product_name, quantity, unit_price_cents, line_total_cents
     FROM order_items
     WHERE order_id = $1
     ORDER BY product_name ASC`,
    [orderId]
  );

  return { ...orderResult.rows[0], items: itemsResult.rows };
}

function generatePdfInvoice(order) {
  return new Promise((resolve, reject) => {
    const filename = `invoice-${order.id}.pdf`;
    const outputPath = path.join(config.invoiceOutputDir, filename);
    const doc = new PDFDocument({ margin: 50 });
    const stream = fs.createWriteStream(outputPath);

    stream.on('finish', () => resolve({ outputPath, filename }));
    stream.on('error', reject);
    doc.on('error', reject);

    doc.pipe(stream);
    doc.fontSize(22).text('ShopCloud Invoice', { align: 'center' });
    doc.moveDown();
    doc.fontSize(12).text(`Order ID: ${order.id}`);
    doc.text(`Date: ${new Date(order.created_at).toLocaleString()}`);
    doc.text(`Customer: ${order.customer_name} <${order.customer_email}>`);
    doc.text(`Shipping Address: ${order.shipping_address}`);
    doc.moveDown();

    doc.fontSize(14).text('Items');
    doc.moveDown(0.5);
    order.items.forEach((item) => {
      doc.fontSize(11).text(`${item.product_name} x ${item.quantity} — $${centsToDollars(item.line_total_cents)}`);
    });

    doc.moveDown();
    doc.fontSize(16).text(`Total: $${centsToDollars(order.total_cents)}`, { align: 'right' });
    doc.moveDown();
    doc.fontSize(10).text('Payment confirmation simulated for EECE 503Q DevSecOps project demo.');
    doc.end();
  });
}

async function processEvent(event) {
  const order = await loadOrder(event.orderId);
  const { filename } = await generatePdfInvoice(order);
  const invoiceUrl = `/invoices/${filename}`;

  await query(
    `UPDATE orders
     SET invoice_status = 'sent', invoice_url = $1
     WHERE id = $2`,
    [invoiceUrl, order.id]
  );

  console.log(`[invoice-worker] Generated ${filename} and simulated SES email to ${order.customer_email}`);
}

async function run() {
  console.log(`[invoice-worker] listening to Redis stream ${config.invoiceQueueStream}`);
  let lastId = '0-0';

  while (true) {
    try {
      const events = await readInvoiceEvents(lastId, 10, 5000);
      for (const event of events) {
        lastId = event.id;
        if (event.payload.type === 'invoice.requested') {
          await processEvent(event.payload);
        }
      }
    } catch (error) {
      console.error('[invoice-worker] error:', error);
      await new Promise((resolve) => setTimeout(resolve, 3000));
    }
  }
}

run();
