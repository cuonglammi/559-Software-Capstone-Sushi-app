// Staff menu management: create, read, update and delete menu items (FR-D2).
// Every route here requires a logged-in staff member. Changes show up on the
// customer menu (/api/menu) straight away.
const path = require('path');
const express = require('express');
const db = require('../db');
const { requireAuth } = require('../middleware');
const { validateMenuItem } = require('../validation');

const router = express.Router();

// The editor page lives outside public/ so it is only served after login.
router.get('/menu-admin', (req, res) => {
  if (!req.session || !req.session.userId) {
    return res.redirect('/login.html?next=/menu-admin');
  }
  res.sendFile(path.join(__dirname, '..', '..', 'views', 'menu-admin.html'));
});

const SELECT_ITEM = `
  SELECT m.menuItemId, m.code, m.name, m.description, m.price, m.imageUrl,
         m.isAvailable, m.categoryId, c.name AS category
    FROM MenuItem m JOIN MenuCategory c ON c.categoryId = m.categoryId
   WHERE m.deletedAt IS NULL`;

function toJson(row) {
  return { ...row, isAvailable: Boolean(row.isAvailable) };
}

function findItem(id) {
  const row = db.prepare(`${SELECT_ITEM} AND m.menuItemId = ?`).get(id);
  return row ? toJson(row) : null;
}

function parseId(req, res) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid menu item id.' });
    return null;
  }
  return id;
}

function checkBody(req, res) {
  const check = validateMenuItem(req.body);
  if (!check.valid) {
    res.status(400).json({ error: check.errors.join(' ') });
    return null;
  }
  const category = db
    .prepare('SELECT categoryId FROM MenuCategory WHERE categoryId = ?')
    .get(check.value.categoryId);
  if (!category) {
    res.status(400).json({ error: 'Please choose a category.' });
    return null;
  }
  return check.value;
}

router.use('/api/staff', requireAuth);

// Categories for the editor's dropdown.
router.get('/api/staff/categories', (req, res) => {
  res.json(db.prepare('SELECT categoryId, name FROM MenuCategory ORDER BY displayOrder').all());
});

// Read: every menu item, including unavailable ones.
router.get('/api/staff/menu', (req, res) => {
  const rows = db.prepare(`${SELECT_ITEM} ORDER BY c.displayOrder, m.code, m.name`).all();
  res.json(rows.map(toJson));
});

router.get('/api/staff/menu/:id', (req, res) => {
  const id = parseId(req, res);
  if (id == null) return;
  const item = findItem(id);
  if (!item) return res.status(404).json({ error: 'Menu item not found.' });
  res.json(item);
});

// Create
router.post('/api/staff/menu', (req, res) => {
  const v = checkBody(req, res);
  if (!v) return;
  const result = db
    .prepare(
      `INSERT INTO MenuItem (categoryId, code, name, description, price, imageUrl, isAvailable)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(v.categoryId, v.code, v.name, v.description, v.price, v.imageUrl, v.isAvailable ? 1 : 0);
  res.status(201).json(findItem(Number(result.lastInsertRowid)));
});

// Update
router.put('/api/staff/menu/:id', (req, res) => {
  const id = parseId(req, res);
  if (id == null) return;
  if (!findItem(id)) return res.status(404).json({ error: 'Menu item not found.' });
  const v = checkBody(req, res);
  if (!v) return;
  db.prepare(
    `UPDATE MenuItem
        SET categoryId = ?, code = ?, name = ?, description = ?, price = ?, imageUrl = ?, isAvailable = ?
      WHERE menuItemId = ?`
  ).run(v.categoryId, v.code, v.name, v.description, v.price, v.imageUrl, v.isAvailable ? 1 : 0, id);
  res.json(findItem(id));
});

// Delete: soft delete so past orders still show the item's name and price.
router.delete('/api/staff/menu/:id', (req, res) => {
  const id = parseId(req, res);
  if (id == null) return;
  const result = db
    .prepare(`UPDATE MenuItem SET deletedAt = datetime('now') WHERE menuItemId = ? AND deletedAt IS NULL`)
    .run(id);
  if (result.changes === 0) return res.status(404).json({ error: 'Menu item not found.' });
  res.json({ ok: true });
});

module.exports = router;
