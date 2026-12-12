// Unit tests for the staff menu editor's input rules (FR-D2).
import { describe, it, expect } from 'vitest';
import { validateMenuItem } from '../src/validation';

const good = { name: 'Rainbow Roll', categoryId: 3, price: 13.5, description: 'Assorted fish over a California roll' };

describe('validateMenuItem', () => {
  it('accepts a complete item and cleans it', () => {
    const r = validateMenuItem({ ...good, name: '  Rainbow Roll ', code: ' R5 ' });
    expect(r.valid).toBe(true);
    expect(r.value).toMatchObject({ name: 'Rainbow Roll', code: 'R5', price: 13.5, isAvailable: true, imageUrl: null });
  });

  it('requires a name, a category and a valid price', () => {
    const r = validateMenuItem({ name: ' ', price: 'abc' });
    expect(r.valid).toBe(false);
    expect(r.errors.join(' ')).toMatch(/Name is required/);
    expect(r.errors.join(' ')).toMatch(/Price must be a number/);
    expect(r.errors.join(' ')).toMatch(/category/);
  });

  it('rejects negative or huge prices but allows $0 for AYCE items', () => {
    expect(validateMenuItem({ ...good, price: -1 }).valid).toBe(false);
    expect(validateMenuItem({ ...good, price: 1000 }).valid).toBe(false);
    expect(validateMenuItem({ ...good, price: 0 }).valid).toBe(true);
  });

  it('rounds price to cents', () => {
    expect(validateMenuItem({ ...good, price: '4.499' }).value.price).toBe(4.5);
  });

  it('only allows http(s) or site-relative image URLs', () => {
    expect(validateMenuItem({ ...good, imageUrl: 'javascript:alert(1)' }).valid).toBe(false);
    expect(validateMenuItem({ ...good, imageUrl: '/images/roll.jpg' }).valid).toBe(true);
    expect(validateMenuItem({ ...good, imageUrl: 'https://example.com/roll.jpg' }).valid).toBe(true);
  });

  it('reads availability from booleans or form strings', () => {
    expect(validateMenuItem({ ...good, isAvailable: false }).value.isAvailable).toBe(false);
    expect(validateMenuItem({ ...good, isAvailable: 'true' }).value.isAvailable).toBe(true);
  });
});
