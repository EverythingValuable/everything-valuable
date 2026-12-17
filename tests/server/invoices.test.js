import { expect, test } from 'bun:test';
import { invoiceTotals, invoicePatchError, linesOf } from '../../server/invoices.js';

test('invoice totals: tax after the fee credit, extras and discounts', () => {
  const inv = {
    items: [{ item_id: 'a', price: 6000, fee_credit: 315 }, { item_id: 'b', price: 480, fee_credit: 39 }],
    extras: [{ label: 'Crating', amount: 40 }, { label: 'Discount', amount: -40 }, { label: '', amount: 5 }],
    tax_rate: 8.125,
  };
  const t = invoiceTotals(inv);
  expect(t.items_total).toBe(6480); expect(t.fee_credit).toBe(354);
  expect(t.extras.length).toBe(2); expect(t.extras_total).toBe(0);
  expect(t.tax_amount).toBe(497.74); expect(t.total_amount).toBe(6623.74); // the design's example
  expect(t.item_title).toBe('2 items'); expect(t.item_ids).toEqual(['a', 'b']);
  expect(invoiceTotals({ ...inv, tax_rate: 99 }).tax_rate).toBe(25);
});

test('older one-item invoices still read as lines', () => {
  expect(linesOf({ item_id: 'x', item_title: 'Lamp', item_price: 100, fee_credit: 20 })[0]).toMatchObject({ item_id: 'x', price: 100, fee_credit: 20 });
  expect(linesOf({ item_id: 'x', item_price: 0 })).toEqual([]);
});

test('sellers change only the extras, and only while unpaid', () => {
  const open = { status: 'sent' };
  expect(invoicePatchError(open, { extras: [], notes: 'hi', due_days: 14, delivery: 'pickup' })).toBeNull();
  expect(invoicePatchError(open, { fee_credit: 0 })).toMatch(/locked/);
  expect(invoicePatchError(open, { status: 'paid' })).toMatch(/buttons/);
  expect(invoicePatchError(open, { due_days: 5 })).toMatch(/due/);
  expect(invoicePatchError(open, { delivery: 'drone' })).toBeTruthy();
  expect(invoicePatchError(open, { payment_link: 'javascript:alert(1)' })).toMatch(/https/);
  expect(invoicePatchError({ status: 'paid' }, { notes: 'x' })).toMatch(/closed/);
});
