// Menu management for Servers: full CRUD on menu items (FR-D2).
const express = require('express');
const db = require('../db');
const { requireAuth, requireRole } = require('../middleware');
const { validateMenuItem } = require('../validation');

const router = express.Router();
const serverOnly = [requireAuth, requireRole('server')];

const SELECT_ITEM = `
  SELECT m.menuItemId, m.code, m.name, m.description, m.price, m.imageUrl, m.isAvailable,
         m.categoryId, c.name AS category,
         (SELECT COUNT(*) FROM OrderItem oi WHERE oi.menuItemId = m.menuItemId) AS timesOrdered
    FROM MenuItem m JOIN MenuCategory c ON c.categoryId = m.categoryId
   WHERE m.isDeleted = 0`;

function findItem(id) {
  return db.prepare(`${SELECT_ITEM} AND m.menuItemId = ?`).get(Number(id));
}

function categoryExists(categoryId) {
  return Boolean(db.prepare('SELECT 1 FROM MenuCategory WHERE categoryId = ?').get(categoryId));
}

// Read: categories for the form's dropdown.
router.get('/menu-categories', ...serverOnly, (req, res) => {
  res.json(db.prepare('SELECT categoryId, name FROM MenuCategory ORDER BY displayOrder').all());
});

// Read: every menu item, including unavailable ones.
router.get('/menu-items', ...serverOnly, (req, res) => {
  res.json(db.prepare(`${SELECT_ITEM} ORDER BY c.displayOrder, m.code, m.name`).all());
});

// Read: one menu item.
router.get('/menu-items/:id', ...serverOnly, (req, res) => {
  const item = findItem(req.params.id);
  if (!item) return res.status(404).json({ error: 'Menu item not found.' });
  res.json(item);
});

// Create.
router.post('/menu-items', ...serverOnly, (req, res) => {
  const check = validateMenuItem(req.body);
  if (!check.valid) return res.status(400).json({ error: check.errors.join(' ') });
  const v = check.value;
  if (!categoryExists(v.categoryId)) return res.status(400).json({ error: 'Please choose a category.' });
  const result = db
    .prepare(
      `INSERT INTO MenuItem (categoryId, code, name, description, price, imageUrl, isAvailable)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(v.categoryId, v.code, v.name, v.description, v.price, v.imageUrl, v.isAvailable);
  res.status(201).json(findItem(result.lastInsertRowid));
});

// Update: replace all editable fields.
router.put('/menu-items/:id', ...serverOnly, (req, res) => {
  if (!findItem(req.params.id)) return res.status(404).json({ error: 'Menu item not found.' });
  const check = validateMenuItem(req.body);
  if (!check.valid) return res.status(400).json({ error: check.errors.join(' ') });
  const v = check.value;
  if (!categoryExists(v.categoryId)) return res.status(400).json({ error: 'Please choose a category.' });
  db.prepare(
    `UPDATE MenuItem
        SET categoryId = ?, code = ?, name = ?, description = ?, price = ?, imageUrl = ?, isAvailable = ?
      WHERE menuItemId = ?`
  ).run(v.categoryId, v.code, v.name, v.description, v.price, v.imageUrl, v.isAvailable, Number(req.params.id));
  res.json(findItem(req.params.id));
});

// Update: quick availability toggle (e.g. sold out tonight).
router.patch('/menu-items/:id/availability', ...serverOnly, (req, res) => {
  const { isAvailable } = req.body || {};
  if (typeof isAvailable !== 'boolean') {
    return res.status(400).json({ error: 'isAvailable must be true or false.' });
  }
  if (!findItem(req.params.id)) return res.status(404).json({ error: 'Menu item not found.' });
  db.prepare('UPDATE MenuItem SET isAvailable = ? WHERE menuItemId = ?').run(isAvailable ? 1 : 0, Number(req.params.id));
  res.json(findItem(req.params.id));
});

// Delete. An item that appears in past orders is archived instead, so those
// orders keep showing what was ordered; either way it leaves the menu.
router.delete('/menu-items/:id', ...serverOnly, (req, res) => {
  const item = findItem(req.params.id);
  if (!item) return res.status(404).json({ error: 'Menu item not found.' });
  if (item.timesOrdered > 0) {
    db.prepare('UPDATE MenuItem SET isDeleted = 1, isAvailable = 0 WHERE menuItemId = ?').run(item.menuItemId);
    return res.json({ ok: true, menuItemId: item.menuItemId, result: 'archived' });
  }
  db.prepare('DELETE FROM MenuItem WHERE menuItemId = ?').run(item.menuItemId);
  res.json({ ok: true, menuItemId: item.menuItemId, result: 'deleted' });
});

module.exports = router;
