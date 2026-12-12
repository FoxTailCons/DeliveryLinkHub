import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { calculateOrderTotal, itemsSubtotal, roundMoney } from '../src/orderTotal.js';

describe('total do pedido manual', () => {
  it('soma vários itens mais a taxa de entrega', () => {
    const items = [
      { description: 'Pizza', quantity: 1, unitPrice: 49.9 },
      { description: 'Refrigerante', quantity: 2, unitPrice: 8 },
    ];
    assert.equal(itemsSubtotal(items), 65.9);
    assert.equal(calculateOrderTotal(items, 7), 72.9);
  });

  it('arredonda para centavos, dentro da tolerância do back-end', () => {
    assert.equal(calculateOrderTotal([{ description: 'Item', quantity: 3, unitPrice: 0.1 }], 0), 0.3);
    assert.equal(roundMoney(10.005), 10.01);
  });

  it('aceita valores vindos dos campos da tela como texto', () => {
    assert.equal(calculateOrderTotal([{ description: 'Item', quantity: '2', unitPrice: '12.50' }], '5'), 30);
  });

  it('pedido sem taxa e sem itens válidos não quebra', () => {
    assert.equal(calculateOrderTotal([], 0), 0);
    assert.equal(calculateOrderTotal([{ description: 'Item', quantity: '', unitPrice: '' }], ''), 0);
  });
});
