// Staff menu editor: create, read, update and delete menu items.
const msg = document.getElementById('msg');
const form = document.getElementById('item-form');
const formHeading = document.getElementById('form-heading');
const saveBtn = document.getElementById('save-btn');
const cancelBtn = document.getElementById('cancel-btn');
const categorySelect = document.getElementById('f-category');
const filterSelect = document.getElementById('filter-category');
const tbody = document.getElementById('items');

const fields = {
  name: document.getElementById('f-name'),
  price: document.getElementById('f-price'),
  code: document.getElementById('f-code'),
  description: document.getElementById('f-description'),
  imageUrl: document.getElementById('f-image'),
  isAvailable: document.getElementById('f-available'),
};

let items = [];
let editingId = null;

wireStaffHeader();

function handleError(err) {
  if (!requireLoginRedirect(err)) show(msg, err.message, 'error');
}

async function loadCategories() {
  const categories = await api('/api/staff/categories');
  categorySelect.replaceChildren(
    ...categories.map((c) => el('option', { value: c.categoryId, text: c.name }))
  );
  filterSelect.replaceChildren(
    el('option', { value: '', text: 'All categories' }),
    ...categories.map((c) => el('option', { value: c.categoryId, text: c.name }))
  );
}

function renderItems() {
  const filter = filterSelect.value;
  const shown = filter ? items.filter((i) => String(i.categoryId) === filter) : items;
  if (shown.length === 0) {
    tbody.replaceChildren(el('tr', {}, el('td', { colspan: '6', class: 'hint', text: 'No menu items yet. Add one above.' })));
    return;
  }
  tbody.replaceChildren(
    ...shown.map((item) =>
      el('tr', { class: item.menuItemId === editingId ? 'editing' : '' }, [
        el('td', { class: 'code', text: item.code || '—' }),
        el('td', {}, [
          el('strong', { text: item.name }),
          item.description ? el('div', { class: 'hint', text: item.description }) : null,
        ]),
        el('td', { class: 'category', text: item.category }),
        el('td', { text: money(item.price) }),
        el('td', {}, el('span', {
          class: 'badge ' + (item.isAvailable ? 'available' : 'unavailable'),
          text: item.isAvailable ? 'Available' : 'Unavailable',
        })),
        el('td', { class: 'actions-cell' }, el('div', { class: 'actions' }, [
          el('button', {
            class: 'secondary',
            type: 'button',
            text: 'Edit',
            'aria-label': `Edit ${item.name}`,
            onclick: () => startEdit(item),
          }),
          el('button', {
            class: 'secondary',
            type: 'button',
            text: item.isAvailable ? 'Mark unavailable' : 'Mark available',
            'aria-label': `${item.isAvailable ? 'Mark unavailable' : 'Mark available'}: ${item.name}`,
            onclick: () => toggleAvailable(item),
          }),
          el('button', {
            class: 'danger',
            type: 'button',
            text: 'Delete',
            'aria-label': `Delete ${item.name}`,
            onclick: () => deleteItem(item),
          }),
        ])),
      ])
    )
  );
}

async function loadItems() {
  items = await api('/api/staff/menu');
  renderItems();
}

function readForm() {
  return {
    name: fields.name.value,
    categoryId: Number(categorySelect.value),
    price: fields.price.value === '' ? null : Number(fields.price.value),
    code: fields.code.value,
    description: fields.description.value,
    imageUrl: fields.imageUrl.value,
    isAvailable: fields.isAvailable.checked,
  };
}

function payloadFrom(item, overrides = {}) {
  return {
    name: item.name,
    categoryId: item.categoryId,
    price: item.price,
    code: item.code || '',
    description: item.description || '',
    imageUrl: item.imageUrl || '',
    isAvailable: item.isAvailable,
    ...overrides,
  };
}

function resetForm() {
  editingId = null;
  form.reset();
  fields.isAvailable.checked = true;
  formHeading.textContent = 'Add a menu item';
  saveBtn.textContent = 'Add item';
  cancelBtn.hidden = true;
  renderItems();
}

function startEdit(item) {
  editingId = item.menuItemId;
  fields.name.value = item.name;
  categorySelect.value = String(item.categoryId);
  fields.price.value = item.price.toFixed(2);
  fields.code.value = item.code || '';
  fields.description.value = item.description || '';
  fields.imageUrl.value = item.imageUrl || '';
  fields.isAvailable.checked = item.isAvailable;
  formHeading.textContent = `Edit "${item.name}"`;
  saveBtn.textContent = 'Save changes';
  cancelBtn.hidden = false;
  hide(msg);
  renderItems();
  form.scrollIntoView({ behavior: 'smooth', block: 'start' });
  fields.name.focus();
}

async function toggleAvailable(item) {
  try {
    await api(`/api/staff/menu/${item.menuItemId}`, {
      method: 'PUT',
      body: payloadFrom(item, { isAvailable: !item.isAvailable }),
    });
    show(msg, `${item.name} is now ${item.isAvailable ? 'unavailable' : 'available'} on the guest menu.`, 'success');
    await loadItems();
  } catch (err) {
    handleError(err);
  }
}

async function deleteItem(item) {
  if (!window.confirm(`Delete "${item.name}" from the menu? Guests will no longer see it.`)) return;
  try {
    await api(`/api/staff/menu/${item.menuItemId}`, { method: 'DELETE' });
    if (editingId === item.menuItemId) resetForm();
    show(msg, `${item.name} was deleted from the menu.`, 'success');
    await loadItems();
  } catch (err) {
    handleError(err);
  }
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  hide(msg);
  const body = readForm();
  try {
    if (editingId) {
      const saved = await api(`/api/staff/menu/${editingId}`, { method: 'PUT', body });
      show(msg, `${saved.name} was updated.`, 'success');
    } else {
      const created = await api('/api/staff/menu', { method: 'POST', body });
      show(msg, `${created.name} was added to the menu.`, 'success');
    }
    resetForm();
    await loadItems();
  } catch (err) {
    handleError(err);
  }
});

cancelBtn.addEventListener('click', () => {
  hide(msg);
  resetForm();
});

filterSelect.addEventListener('change', renderItems);

(async () => {
  try {
    await loadCategories();
    await loadItems();
  } catch (err) {
    handleError(err);
  }
})();
