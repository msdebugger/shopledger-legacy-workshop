var assert = require('node:assert/strict');
var test = require('node:test');

var invoice = require('../lib/invoice');
var pricing = require('../lib/pricing');
var reports = require('../lib/reports');

test('invoice figures use the order pricing calculation for reconciliation', function () {
  var items = [
    { id: 1, name: 'Rice', sku: 'RICE-1', hsn: '1006', price: 100, qty: 3 },
    { id: 2, name: 'Tea', sku: 'TEA-1', hsn: '0902', price: 250, qty: 2 }
  ];

  var billed = pricing.computeTotals(items, 'WELCOME');
  var figures = invoice.computeInvoiceFigures({ items: items, coupon: 'WELCOME' });

  assert.equal(figures.subtotal, billed.subtotal);
  assert.equal(figures.discount, billed.discount);
  assert.equal(figures.taxable, billed.taxable);
  assert.equal(figures.tax, billed.tax);
  assert.equal(figures.cgst, billed.cgst);
  assert.equal(figures.sgst, billed.sgst);
  assert.equal(figures.total, billed.total);
  assert.equal(figures.rows.length, 2);
});

test('invoice figures round line GST before summing cart GST', function () {
  var items = [
    { id: 1, name: 'Item A', hsn: '0902', price: 0.05, qty: 1 },
    { id: 2, name: 'Item B', hsn: '0902', price: 0.05, qty: 1 },
    { id: 3, name: 'Item C', hsn: '0902', price: 0.05, qty: 1 }
  ];

  var figures = invoice.computeInvoiceFigures({ items: items });

  assert.deepEqual(figures.rows.map(function (row) { return row.lineTax; }), [0.01, 0.01, 0.01]);
  assert.equal(figures.tax, 0.03);
  assert.equal(figures.cgst, 0.02);
  assert.equal(figures.sgst, 0.01);
  assert.equal(figures.total, 0.18);
});

test('GST reconciliation reports recomputed invoice mismatches in memory', function () {
  var order = {
    id: 42,
    date: '2026-11-29',
    customer: 'A Customer',
    items: [{ id: 1, name: 'Tea', hsn: '0902', price: 100, qty: 1 }],
    coupon: '',
    subtotal: 100,
    discount: 0,
    tax: 99,
    total: 199
  };

  var result = reports.getGstReconciliation({ orders: [order] });

  assert.equal(result.totalChecked, 1);
  assert.equal(result.mismatchCount, 1);
  assert.equal(result.totalDelta, 81);
  assert.equal(result.rows[0].invoiceTax, 18);
  assert.equal(result.rows[0].invoiceTotal, 118);
  assert.equal(result.rows[0].delta, -81);
  assert.equal(result.rows[0].matched, false);
});

test('invoice displays the amount and GST breakdown recorded when the customer was billed', function () {
  var order = {
    id: 43,
    date: '2026-11-29',
    items: [{ id: 1, name: 'Tea', hsn: '0902', price: 100, qty: 1 }],
    subtotal: 100,
    discount: 10,
    tax: 16,
    total: 106
  };

  var html = invoice.render(order);

  assert.match(html, /CGST<\/td><td class="r">₹8\.00<\/td>/);
  assert.match(html, /SGST<\/td><td class="r">₹8\.00<\/td>/);
  assert.match(html, /18%<\/td><td class="r">—<\/td>/);
  assert.match(html, /Invoice Total<\/td><td class="r">₹106\.00<\/td>/);
});
