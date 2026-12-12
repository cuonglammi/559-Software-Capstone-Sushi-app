// Pure business-rule helpers, unit-tested by Vitest (UT-01 to UT-05).

// FR-A2: at least 8 chars, one uppercase, one lowercase, one number, one special character.
function validatePassword(password) {
  const errors = [];
  if (typeof password !== 'string' || password.length < 8) {
    errors.push('Password must be at least 8 characters long.');
  }
  if (!/[A-Z]/.test(password || '')) errors.push('Password must include an uppercase letter.');
  if (!/[a-z]/.test(password || '')) errors.push('Password must include a lowercase letter.');
  if (!/[0-9]/.test(password || '')) errors.push('Password must include a number.');
  if (!/[^A-Za-z0-9]/.test(password || '')) errors.push('Password must include a special character.');
  return { valid: errors.length === 0, errors };
}

// FR-A4 / NFR-6: 15-minute idle timeout.
const IDLE_TIMEOUT_MS = 15 * 60 * 1000;

function isSessionExpired(lastActivityMs, nowMs) {
  return nowMs - lastActivityMs > IDLE_TIMEOUT_MS;
}

// FR-U5: quantity must be an integer from 1 to 10.
function isValidQuantity(quantity) {
  return Number.isInteger(quantity) && quantity >= 1 && quantity <= 10;
}

// FR-U6: running total for non-AYCE carts. items: [{ price, quantity }]
function cartTotal(items) {
  return Math.round(
    items.reduce((sum, item) => sum + item.price * item.quantity, 0) * 100
  ) / 100;
}

// FR-D4 / FR-U13 / FR-U14: allowed order status transitions.
const ORDER_STATUSES = ['Pending', 'In Progress', 'Completed', 'Cancelled'];

const VALID_TRANSITIONS = {
  Pending: ['In Progress', 'Cancelled'],
  'In Progress': ['Completed', 'Cancelled'],
  Completed: [],
  Cancelled: [],
};

function canTransition(from, to) {
  return Boolean(VALID_TRANSITIONS[from] && VALID_TRANSITIONS[from].includes(to));
}

// FR-U2 / FR-U3 / FR-U4: menu search, filter and sort.
// items: [{ name, description, category, price }]
function filterSortMenu(items, { search, category, sort } = {}) {
  let result = items.slice();
  if (search) {
    const needle = String(search).toLowerCase();
    result = result.filter(
      (item) =>
        item.name.toLowerCase().includes(needle) ||
        (item.description || '').toLowerCase().includes(needle)
    );
  }
  if (category) {
    result = result.filter((item) => item.category === category);
  }
  if (sort === 'priceAsc') result.sort((a, b) => a.price - b.price);
  else if (sort === 'priceDesc') result.sort((a, b) => b.price - a.price);
  else if (sort === 'nameAsc') result.sort((a, b) => a.name.localeCompare(b.name));
  return result;
}

// Menu management: validates and normalizes a menu item from a staff form.
// Returns { valid, errors, value } where value is ready to store.
function validateMenuItem(input = {}) {
  const errors = [];
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  const description = typeof input.description === 'string' ? input.description.trim() : '';
  const code = typeof input.code === 'string' ? input.code.trim().toUpperCase() : '';
  const imageUrl = typeof input.imageUrl === 'string' ? input.imageUrl.trim() : '';
  const price = Number(input.price);
  const categoryId = Number(input.categoryId);

  if (name.length < 1 || name.length > 80) errors.push('Name is required (80 characters max).');
  if (description.length > 300) errors.push('Description must be 300 characters or fewer.');
  if (code.length > 10) errors.push('Code must be 10 characters or fewer.');
  if (input.price === '' || input.price == null || !Number.isFinite(price) || price < 0 || price > 999.99) {
    errors.push('Price must be a number from 0 to 999.99 (use 0 for AYCE-only items).');
  } else if (Math.abs(price * 100 - Math.round(price * 100)) > 1e-6) {
    errors.push('Price can have at most two decimal places.');
  }
  if (!Number.isInteger(categoryId) || categoryId < 1) errors.push('Please choose a category.');
  if (imageUrl && !/^https:\/\/[^\s<>"']+$/i.test(imageUrl)) {
    errors.push('Image URL must start with https:// (or leave it blank).');
  }

  return {
    valid: errors.length === 0,
    errors,
    value: {
      name,
      description,
      code: code || null,
      price: Math.round(price * 100) / 100,
      categoryId,
      imageUrl: imageUrl || null,
      isAvailable: input.isAvailable === false || input.isAvailable === 0 ? 0 : 1,
    },
  };
}

module.exports = {
  validateMenuItem,
  validatePassword,
  isSessionExpired,
  IDLE_TIMEOUT_MS,
  isValidQuantity,
  cartTotal,
  ORDER_STATUSES,
  canTransition,
  filterSortMenu,
};
