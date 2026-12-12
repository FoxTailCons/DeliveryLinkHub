// Cálculo do total do pedido manual (modo avulso).
//
// Helper puro, sem dependências, para a tela e o teste usarem a mesma regra
// do back-end: total = soma de (quantidade × preço unitário) + taxa de
// entrega, arredondado para centavos. O back-end aceita tolerância de
// R$ 0,01, por isso o arredondamento aqui é sempre para 2 casas decimais.

export const roundMoney = value => {
  const number = Number(value);
  if (!Number.isFinite(number)) return 0;
  return Math.round((number + Number.EPSILON) * 100) / 100;
};

export const itemsSubtotal = (items = []) => roundMoney(
  items.reduce((sum, item) => {
    const quantity = Number(item?.quantity);
    const unitPrice = Number(item?.unitPrice);
    if (!Number.isFinite(quantity) || !Number.isFinite(unitPrice)) return sum;
    return sum + quantity * unitPrice;
  }, 0),
);

export const calculateOrderTotal = (items = [], deliveryFee = 0) => (
  roundMoney(itemsSubtotal(items) + (Number.isFinite(Number(deliveryFee)) ? Number(deliveryFee) : 0))
);

export const formatBRL = value => new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
}).format(roundMoney(value));
