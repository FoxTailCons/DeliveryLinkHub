const assert = require('node:assert/strict');
const test = require('node:test');
const { normalizeOrder } = require('../src/orderContract');
const { parseOrderQuery, buildOrderFilter } = require('../src/orderQuery');

const validOrder = () => ({
  customer: { name: 'Ana', phone: '11999990000', address: 'Rua das Flores, 10' },
  items: [
    { description: 'Café', quantity: 2, unitPrice: 8 },
    { description: 'Pão', quantity: 1, unitPrice: 4.5 },
  ],
  total: 25.5,
  deliveryFee: 5,
});

test('accepts a total equal to items plus delivery fee', () => {
  assert.equal(normalizeOrder(validOrder()).total, 25.5);
});

test('accepts a total within the R$ 0.01 tolerance', () => {
  assert.equal(normalizeOrder({ ...validOrder(), total: 25.51 }).total, 25.51);
});

test('rejects a total that does not match items plus delivery fee', () => {
  assert.throws(() => normalizeOrder({ ...validOrder(), total: 20.5 }), /Invalid order total/);
  assert.throws(() => normalizeOrder({ ...validOrder(), total: 25.52 }), /Invalid order total/);
  assert.throws(() => normalizeOrder({ ...validOrder(), total: 20.5, deliveryFee: 0 }), /Invalid order total/);
});

test('accepts an order without a delivery fee when the total is the items sum', () => {
  assert.equal(normalizeOrder({ ...validOrder(), total: 20.5, deliveryFee: 0 }).total, 20.5);
});

test('parseOrderQuery defaults to page 1 and limit 25', () => {
  assert.deepEqual(parseOrderQuery({}), { page: 1, limit: 25, status: undefined, search: undefined, skip: 0 });
  assert.deepEqual(parseOrderQuery({ page: '3', limit: '10' }), { page: 3, limit: 10, status: undefined, search: undefined, skip: 20 });
});

test('parseOrderQuery rejects invalid page, limit and status', () => {
  assert.throws(() => parseOrderQuery({ page: '0' }), /Invalid page/);
  assert.throws(() => parseOrderQuery({ page: '1.5' }), /Invalid page/);
  assert.throws(() => parseOrderQuery({ limit: '0' }), /Invalid limit/);
  assert.throws(() => parseOrderQuery({ limit: '101' }), /Invalid limit/);
  assert.throws(() => parseOrderQuery({ status: 'shipped' }), /Invalid status/);
  assert.equal(parseOrderQuery({ status: 'ready' }).status, 'ready');
});

test('parseOrderQuery trims search and buildOrderFilter searches name and phone', () => {
  assert.equal(parseOrderQuery({ search: '  Ana  ' }).search, 'Ana');
  assert.equal(parseOrderQuery({ search: '   ' }).search, undefined);
  const filter = buildOrderFilter('tenant-1', parseOrderQuery({ status: 'ready', search: 'Ana' }));
  assert.equal(filter.tenantId, 'tenant-1');
  assert.equal(filter.status, 'ready');
  assert.equal(filter.$or.length, 2);
  assert.equal(filter.$or[0]['customer.name'].test('Ana Souza'), true);
  assert.equal(filter.$or[0]['customer.name'].test('Bruno'), false);
});

test('buildOrderFilter treats search text literally, not as a regex', () => {
  const filter = buildOrderFilter('tenant-1', parseOrderQuery({ search: 'Ana.*' }));
  assert.equal(filter.$or[0]['customer.name'].test('Ana.*'), true);
  assert.equal(filter.$or[0]['customer.name'].test('Anaxyz'), false);
});
