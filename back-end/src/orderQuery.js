const fail = (status, message) => Object.assign(new Error(message), { status });

const ORDER_STATUSES = ['pending', 'ready', 'dispatched', 'on_the_way', 'delivered', 'cancelled'];

const parsePositiveInt = (value, fallback, label, max) => {
  if (value === undefined) return fallback;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > max) {
    throw fail(400, `Invalid ${label}.`);
  }
  return parsed;
};

// Pure helper (no database access) so the query rules can be unit-tested
// without MongoDB. `query` is the Express req.query object (string values).
const parseOrderQuery = (query = {}) => {
  const page = parsePositiveInt(query.page, 1, 'page', 100000);
  const limit = parsePositiveInt(query.limit, 25, 'limit', 100);
  let status;
  if (query.status !== undefined) {
    if (typeof query.status !== 'string' || !ORDER_STATUSES.includes(query.status)) {
      throw fail(400, `Invalid status. Expected one of: ${ORDER_STATUSES.join(', ')}.`);
    }
    status = query.status;
  }
  let search;
  if (query.search !== undefined) {
    if (typeof query.search !== 'string' || query.search.trim().length > 160) {
      throw fail(400, 'Invalid search.');
    }
    search = query.search.trim() || undefined;
  }
  return { page, limit, status, search, skip: (page - 1) * limit };
};

const BACKSLASH = String.fromCharCode(92);
const REGEX_SPECIALS = '.*+?^${}()|[]';
const escapeRegExp = value => value.split('').map(char => (REGEX_SPECIALS.includes(char) || char === BACKSLASH ? BACKSLASH + char : char)).join('');

const buildOrderFilter = (tenantId, parsed) => {
  const filter = { tenantId };
  if (parsed.status) filter.status = parsed.status;
  if (parsed.search) {
    const pattern = new RegExp(escapeRegExp(parsed.search), 'i');
    filter.$or = [{ 'customer.name': pattern }, { 'customer.phone': pattern }];
  }
  return filter;
};

module.exports = { ORDER_STATUSES, parseOrderQuery, buildOrderFilter };
