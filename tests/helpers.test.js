'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { intParam, nullableYear, reportQueries } = require('../server');

test('intParam respeita limites e rejeita entrada não numérica', () => {
  assert.equal(intParam('10', 1, 1, 50), 10);
  assert.equal(intParam('51', 1, 1, 50), 1);
  assert.equal(intParam('a', 1, 1, 50), 1);
  assert.equal(intParam('-2', 1, 1, 50), 1);
});

test('nullableYear permite ausência e rejeita anos inválidos', () => {
  assert.equal(nullableYear('1953'), 1953);
  assert.equal(nullableYear(''), null);
  assert.equal(nullableYear('2026'), 2026);
  assert.equal(nullableYear('1800'), null);
  assert.equal(nullableYear('texto'), null);
});

test('os três relatórios usam SQL agregado com limite', () => {
  assert.equal(Object.keys(reportQueries).length, 3);
  for (const query of Object.values(reportQueries)) {
    assert.match(query, /JOIN/i);
    assert.match(query, /GROUP BY/i);
    assert.match(query, /LIMIT 10/i);
  }
});
