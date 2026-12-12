// Menu management: create, read, update and delete menu items.
const msg = document.getElementById('msg');
const form = document.getElementById('item-form');
const itemsBox = document.getElementById('items');
const searchInput = document.getElementById('admin-search');
const heading = document.getElementById('form-heading');
const saveBtn = document.getElementById('save-btn');
const cancelBtn = document.getElementById('cancel-edit-btn');

const fields = {
  name: document.getElementById('item-name'),
  code: document.getElementById('item-code'),
  categoryId: document.getElementById('item-category'),
  price: document.getElementById('item-price'),
  description: document.getElementById('item-description'),
  imageUrl: document.getElementById('item-image'),
  isAvailable: document.getElementById('item-available'),
};

let items = [];
let editingId = null;

wireStaffHeader();

function handleError(err) {
  if (!requireLoginRedirect(err)) show(msg, err.message, 'error');
}

function resetForm() {
  editingId = null;
  form.reset();
  fields.isAvailable.checked = true;
  heading.textContent = 'Add a menu item';
  saveBtn.textContent = 'Add item';
  cancelBtn.hidden = true;
}

function startEdit(item) {
  editingId = item.menuItemId;
  fields.name.value = item.name;
  fields.code.value = item.code || '';
  fields.categoryId.value = String(item.categoryId);
  fields.price.value = item.price.toFixed(2);
  fields.description.value = item.description || '';
  fields.imageUrl.value = item.imageUrl || '';
  fields.isAvailable.checked = Boolean(item.isAvailable);
  heading.textContent = `Edit: ${item.name}`;
  saveBtn.textContent = 'Save changes';
  cancelBtn.hidden = false;
  hide(msg);
  form.scrollIntoView({ behavior: 'smooth', block: 'start' });
  fields.name.focus();
}

async function toggleAvailability(item) {
  try {
    const updated = await api(`/api/menu-items/${item.menuItemId}/availability`, {
      method: 'PATCH',
      body: { isAvailable: !item.isAvailable },
    });
    show(msg, `${updated.name} is now ${updated.isAvailable ? 'available' : 'unavailable'}.`, 'success');
    load();
  } catch (err) {
    handleError(err);
  }
}

async function deleteItem(item) {
  const warning = item.timesOrdered > 0
    ? `Delete "${item.name}"? It appears in past orders, so it will be archived: removed from the menu, but past orders will still show it.`
    : `Delete "${item.name}"? This cannot be undone.`;
  if (!window.confirm(warning)) return;
  try {
    const result = await api(`/api/menu-items/${item.menuItemId}`, { method: 'DELETE' });
    if (editingId === item.menuItemId) resetForm();
    show(
      msg,
      result.result === 'archived'
        ? `"${item.name}" was removed from the menu and archived (it appears in past orders).`
        : `"${item.name}" was deleted.`,
      'success'
    );
    load();
  } catch (err) {
    handleError(err);
  }
}

function render() {
  const needle = searchInput.value.trim().toLowerCase();
  const visible = items.filter((item) =>
    !needle || [item.name, item.code || '', item.category].some((v) => v.toLowerCase().includes(needle))
  );
  if (visible.length === 0) {
    itemsBox.replaceChildren(el('p', { class: 'hint', text: needle ? 'No items match.' : 'The menu is empty. Add an item above.' }));
    return;
  }
  itemsBox.replaceChildren(
    el('p', { class: 'hint', text: `${visible.length} of ${items.length} items` }),
    el('div', { class: 'table-scroll', tabindex: '0', role: 'region', 'aria-label': 'Menu items' },
      el('table', { class: 'data' }, [
        el('thead', {}, el('tr', {}, [
          el('th', { text: 'Code' }), el('th', { text: 'Name' }), el('th', { text: 'Category' }),
          el('th', { text: 'Price' }), el('th', { text: 'Status' }), el('th', { text: 'Actions' }),
        ])),
        el('tbody', {}, visible.map((item) =>
          el('tr', { 'data-item-id': String(item.menuItemId) }, [
            el('td', { text: item.code || '—' }),
            el('td', {}, [
              el('strong', { text: item.name }),
              item.description ? el('div', { class: 'hint', text: item.description }) : null,
            ]),
            el('td', { text: item.category }),
            el('td', { text: money(item.price) }),
            el('td', {}, el('span', {
              class: 'badge ' + (item.isAvailable ? 'completed' : 'cancelled'),
              text: item.isAvailable ? 'Available' : 'Unavailable',
            })),
            el('td', { class: 'actions' }, [
              el('button', { class: 'secondary small', type: 'button', text: 'Edit', 'aria-label': `Edit ${item.name}`, onclick: () => startEdit(item) }),
              el('button', {
                class: 'secondary small', type: 'button',
                text: item.isAvailable ? 'Mark unavailable' : 'Mark available',
                'aria-label': `${item.isAvailable ? 'Mark unavailable' : 'Mark available'}: ${item.name}`,
                onclick: () => toggleAvailability(item),
              }),
              el('button', { class: 'danger small', type: 'button', text: 'Delete', 'aria-label': `Delete ${item.name}`, onclick: () => deleteItem(item) }),
            ]),
          ])
        )),
      ])
    )
  );
}

async function load() {
  try {
    items = await api('/api/menu-items');
    render();
  } catch (err) {
    handleError(err);
  }
}

async function loadCategories() {
  try {
    const categories = await api('/api/menu-categories');
    fields.categoryId.replaceChildren(
      el('option', { value: '', text: 'Choose a category' }),
      ...categories.map((c) => el('option', { value: String(c.categoryId), text: c.name }))
    );
  } catch (err) {
    handleError(err);
  }
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  hide(msg);
  const body = {
    name: fields.name.value,
    code: fields.code.value,
    categoryId: Number(fields.categoryId.value),
    price: fields.price.value === '' ? '' : Number(fields.price.value),
    description: fields.description.value,
    imageUrl: fields.imageUrl.value,
    isAvailable: fields.isAvailable.checked,
  };
  try {
    const saved = editingId
      ? await api(`/api/menu-items/${editingId}`, { method: 'PUT', body })
      : await api('/api/menu-items', { method: 'POST', body });
    show(msg, editingId ? `Saved changes to "${saved.name}".` : `Added "${saved.name}" to the menu.`, 'success');
    resetForm();
    load();
  } catch (err) {
    handleError(err);
  }
});

cancelBtn.addEventListener('click', () => { resetForm(); hide(msg); });
searchInput.addEventListener('input', render);

loadCategories().then(load);
