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

// FR-D2: validate a menu item submitted from the staff menu editor.
// Returns { valid, errors, value } where value holds the cleaned fields.
function validateMenuItem(input) {
  const data = input || {};
  const errors = [];

  const name = typeof data.name === 'string' ? data.name.trim() : '';
  if (name.length === 0) errors.push('Name is required.');
  else if (name.length > 80) errors.push('Name must be 80 characters or fewer.');

  const description = typeof data.description === 'string' ? data.description.trim() : '';
  if (description.length > 300) errors.push('Description must be 300 characters or fewer.');

  const code = typeof data.code === 'string' ? data.code.trim() : '';
  if (code.length > 10) errors.push('Code must be 10 characters or fewer.');

  const price = typeof data.price === 'string' && data.price.trim() !== '' ? Number(data.price) : data.price;
  if (typeof price !== 'number' || !Number.isFinite(price)) errors.push('Price must be a number.');
  else if (price < 0 || price > 999.99) errors.push('Price must be between $0.00 and $999.99.');

  const categoryId = Number(data.categoryId);
  if (!Number.isInteger(categoryId) || categoryId <= 0) errors.push('Please choose a category.');

  const imageUrl = typeof data.imageUrl === 'string' ? data.imageUrl.trim() : '';
  if (imageUrl.length > 500) errors.push('Image URL must be 500 characters or fewer.');
  else if (imageUrl && !/^(https?:\/\/|\/)[^\s]*$/i.test(imageUrl)) {
    errors.push('Image URL must start with http://, https:// or /.');
  }

  const isAvailable = data.isAvailable === undefined ? true : [true, 1, 'true', '1'].includes(data.isAvailable);

  return {
    valid: errors.length === 0,
    errors,
    value: {
      name,
      description,
      code: code || null,
      price: errors.length === 0 ? Math.round(price * 100) / 100 : price,
      categoryId,
      imageUrl: imageUrl || null,
      isAvailable,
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
