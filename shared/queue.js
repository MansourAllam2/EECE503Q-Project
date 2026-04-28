const redis = require('./redis');
const config = require('./config');

async function publishInvoiceEvent(event) {
  await redis.xadd(config.invoiceQueueStream, '*', 'payload', JSON.stringify(event));
}

async function readInvoiceEvents(lastId = '0-0', count = 10, blockMs = 5000) {
  const response = await redis.xread('BLOCK', blockMs, 'COUNT', count, 'STREAMS', config.invoiceQueueStream, lastId);
  if (!response) return [];
  const [, entries] = response[0];
  return entries.map(([id, pairs]) => {
    const payloadIndex = pairs.findIndex((value) => value === 'payload');
    const payload = payloadIndex >= 0 ? JSON.parse(pairs[payloadIndex + 1]) : {};
    return { id, payload };
  });
}

module.exports = { publishInvoiceEvent, readInvoiceEvents };
