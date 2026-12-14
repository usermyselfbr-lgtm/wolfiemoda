// Testes do checkout Mercado Pago. Rodar: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import crypto from 'node:crypto';
import { CATALOGO, TABELA, calcularPedido, normalizarItens, codigoPedido } from '../api/_lib/loja.js';
import { montarPreferencia, validarCliente } from '../api/checkout.js';
import webhook, { resumoDoPagamento } from '../api/mp-webhook.js';

const raiz = new URL('../', import.meta.url);

/* ---------- o servidor usa os mesmos preços e fretes do site ---------- */
test('preços e pesos do servidor iguais ao CATALOG do site', () => {
  const src = fs.readFileSync(new URL('assets/js/app.js', raiz), 'utf8');
  const literal = src.slice(src.indexOf('const CATALOG = {') + 'const CATALOG = '.length, src.indexOf('};', src.indexOf('const CATALOG = {')) + 1);
  const site = vm.runInNewContext('(' + literal + ')');
  assert.deepEqual(Object.keys(CATALOGO).sort(), Object.keys(site).sort());
  for (const [id, p] of Object.entries(site)) {
    const s = CATALOGO[id];
    assert.equal(s.ref, p.ref, id);
    assert.equal(s.varejo, p.varejo, id);
    assert.equal(s.atacado, p.atacado, id);
    assert.equal(s.peso, p.peso, id);
    assert.deepEqual(s.cores, JSON.parse(JSON.stringify(p.cores)), id);
  }
});

test('tabela de frete do servidor igual à do site', () => {
  const src = fs.readFileSync(new URL('assets/js/frete.js', raiz), 'utf8');
  const i = src.indexOf('const TABELA = {');
  const site = vm.runInNewContext('(' + src.slice(i + 'const TABELA = '.length, src.indexOf('};', i) + 1) + ')');
  assert.deepEqual(JSON.parse(JSON.stringify(site)), JSON.parse(JSON.stringify(TABELA)));
});

/* ---------- cálculo do pedido ---------- */
const item = (id, qty, size = 'M', cor) => ({ id, qty, size, cor });

test('varejo no cartão: preço cheio + frete PAC Sudeste', () => {
  const c = calcularPedido({ itens: [item('body-basic', 1)], metodo: 'cartao', servico: 'pac', uf: 'SP', cidade: 'São Paulo' });
  assert.equal(c.subtotal, 54.90);
  assert.equal(c.frete.preco, 19.90);
  assert.equal(c.total, 74.80);
  assert.equal(c.atacado, false);
});

test('PIX dá 5% no varejo', () => {
  const c = calcularPedido({ itens: [item('body-costas-livres', 2)], metodo: 'pix', servico: 'sedex', uf: 'GO', cidade: 'Anápolis' });
  assert.equal(c.linhas[0].unitario, 71.16);          // 74,90 × 0,95 = 71,155 → 71,16 (igual ao site)
  assert.equal(c.subtotal, 142.32);
  assert.equal(c.descontoPix, 7.48);
});

test('12 peças variadas: preço de atacado e sem desconto extra no PIX', () => {
  const c = calcularPedido({ itens: [item('body-basic', 6), item('cropped-manguinha', 6, 'P')], metodo: 'pix', servico: 'pac', uf: 'BA', cidade: 'Salvador' });
  assert.equal(c.atacado, true);
  assert.equal(c.subtotal, 419.16);                    // 6×38,43 + 6×31,43
  assert.equal(c.descontoPix, 0);
  assert.equal(c.frete.preco, 0);                      // acima de R$ 399,90 o PAC é grátis
});

test('frete grátis no PAC a partir de R$ 399,90, SEDEX continua pago', () => {
  const pac = calcularPedido({ itens: [item('body-manga-longa', 6)], metodo: 'cartao', servico: 'pac', uf: 'RS', cidade: 'Porto Alegre' });
  const sedex = calcularPedido({ itens: [item('body-manga-longa', 6)], metodo: 'cartao', servico: 'sedex', uf: 'RS', cidade: 'Porto Alegre' });
  assert.equal(pac.frete.preco, 0);
  assert.ok(sedex.frete.preco > 0);
});

test('retirada na fábrica só em Goiânia', () => {
  const ok = calcularPedido({ itens: [item('body-basic', 1)], metodo: 'pix', servico: 'retirada', uf: 'GO', cidade: 'Goiânia' });
  assert.equal(ok.frete.preco, 0);
  assert.throws(() => calcularPedido({ itens: [item('body-basic', 1)], metodo: 'pix', servico: 'retirada', uf: 'GO', cidade: 'Anápolis' }), /só para endereços de Goiânia/);
});

test('o navegador não consegue mudar preço, produto ou tamanho', () => {
  const c = calcularPedido({ itens: [{ id: 'body-basic', qty: 1, size: 'm', varejo: 1, unit_price: 1 }], metodo: 'cartao', servico: 'pac', uf: 'SP', cidade: 'SP' });
  assert.equal(c.subtotal, 54.90);
  assert.throws(() => normalizarItens([item('produto-falso', 1)]), /não existe/);
  assert.throws(() => normalizarItens([item('body-basic', 1, 'XG')]), /tamanho/);
  assert.throws(() => normalizarItens([item('body-basic', 0)]), /Quantidade/);
  assert.throws(() => normalizarItens([item('body-basic', 1.5)]), /Quantidade/);
  assert.throws(() => normalizarItens([]), /vazia/);
  assert.equal(normalizarItens([item('body-basic', 1, 'M', 'Roxo')])[0].cor, 'Azul bebê');
});

test('dados da cliente são validados', () => {
  assert.throws(() => validarCliente({ nome: 'Ana', email: 'ana@x.com', telefone: '62999990000' }), /sobrenome/);
  assert.throws(() => validarCliente({ nome: 'Ana Souza', email: 'ana', telefone: '62999990000' }), /e-mail/);
  assert.throws(() => validarCliente({ nome: 'Ana Souza', email: 'ana@x.com', telefone: '9999' }), /DDD/);
  const c = validarCliente({ nome: ' Ana <b>Souza ', email: 'ANA@X.COM', telefone: '+55 (62) 99999-0000' }, { numero: '12' });
  assert.equal(c.nome, 'Ana bSouza');
  assert.equal(c.email, 'ana@x.com');
  assert.equal(c.telefone, '62999990000');
});

test('cupom WOLFIE10: 10% no varejo, não soma com PIX, não vale no atacado', () => {
  const cartao = calcularPedido({ itens: [item('body-basic', 1)], metodo: 'cartao', servico: 'pac', uf: 'SP', cidade: 'SP', cupom: 'wolfie10' });
  assert.equal(cartao.subtotal, 49.41);                // 54,90 × 0,90
  const pix = calcularPedido({ itens: [item('body-basic', 1)], metodo: 'pix', servico: 'pac', uf: 'SP', cidade: 'SP', cupom: 'WOLFIE10' });
  assert.equal(pix.subtotal, 49.41);                   // vale o maior desconto (10%), não 14,5%
  assert.throws(() => calcularPedido({ itens: [item('body-basic', 12)], metodo: 'pix', servico: 'pac', uf: 'SP', cidade: 'SP', cupom: 'WOLFIE10' }), /atacado/);
  assert.throws(() => calcularPedido({ itens: [item('body-basic', 1)], metodo: 'pix', servico: 'pac', uf: 'SP', cidade: 'SP', cupom: 'GRATIS' }), /inválido/);
});

test('código do pedido no formato do site', () => {
  assert.match(codigoPedido(), /^W[0-9A-Z]{6}$/);
});

/* ---------- preferência do Mercado Pago ---------- */
const env = { SITE_URL: 'https://wolfiemoda.com', API_URL: 'https://wolfie.vercel.app', MP_MAX_PARCELAS: '6' };
const cli = { nome: 'Ana Souza', email: 'ana@x.com', telefone: '62999990000', numero: '31', complemento: '' };
const end = { cep: '74550050', uf: 'GO', cidade: 'Goiânia', rua: 'Rua C-500', bairro: 'Setor Centro Oeste' };

test('preferência PIX: só PIX, 1 parcela, valores do servidor', () => {
  const calc = calcularPedido({ itens: [item('body-basic', 2)], metodo: 'pix', servico: 'pac', uf: 'GO', cidade: 'Goiânia' });
  const p = montarPreferencia({ pedido: 'WABC123', calc, cli, end, env });
  assert.deepEqual(p.payment_methods.excluded_payment_types.map(x => x.id), ['credit_card', 'debit_card', 'ticket', 'prepaid_card']);
  assert.equal(p.payment_methods.installments, 1);
  assert.equal(p.items[0].unit_price, 52.15);          // igual ao site: R$ 52,15 no PIX
  assert.equal(p.items[0].quantity, 2);
  assert.equal(p.shipments.cost, 15.40);                // 2 bodies + caixa = 0,41 kg → 12,90 + 2,50
  assert.equal(p.external_reference, 'WABC123');
  assert.equal(p.back_urls.success, 'https://wolfiemoda.com/pedido.html');
  assert.equal(p.notification_url, 'https://wolfie.vercel.app/api/mp-webhook?source_news=webhooks');
  assert.equal(p.payer.phone.area_code, '62');
});

test('preferência cartão: até 6x, sem PIX nem boleto', () => {
  const calc = calcularPedido({ itens: [item('body-basic', 1)], metodo: 'cartao', servico: 'sedex', uf: 'SP', cidade: 'SP' });
  const p = montarPreferencia({ pedido: 'W1', calc, cli, end, env });
  assert.equal(p.payment_methods.installments, 6);
  assert.deepEqual(p.payment_methods.excluded_payment_types.map(x => x.id), ['bank_transfer', 'ticket']);
});

/* ---------- webhook ---------- */
function assinatura({ dataId, requestId, ts, secret }) {
  const v1 = crypto.createHmac('sha256', secret).update(`id:${dataId};request-id:${requestId};ts:${ts};`).digest('hex');
  return `ts=${ts},v1=${v1}`;
}
function resposta() {
  return { code: 0, body: null, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; }, end() { return this; } };
}
const pagamentoFalso = {
  get: async ({ id }) => ({
    id: Number(id), status: 'approved', status_detail: 'accredited', transaction_amount: 74.8,
    payment_method_id: 'master', installments: 2, external_reference: 'WABC123',
    metadata: { cliente: { nome: 'Ana Souza', whatsapp: '62999990000', email: 'ana@x.com' }, entrega: { servico: 'PAC (Correios)', endereco: 'Rua C-500, 31' }, itens: ['1x Body Basic Preto M = R$ 54.90'] }
  })
};

test('webhook com assinatura válida busca o pagamento e responde 200', async () => {
  const secret = 'segredo-de-teste', ts = String(Date.now()), requestId = 'req-1', dataId = '123456';
  const req = { method: 'POST', query: { 'data.id': dataId, type: 'payment' }, body: { type: 'payment', data: { id: dataId } },
    headers: { 'x-signature': assinatura({ dataId, requestId, ts, secret }), 'x-request-id': requestId } };
  const res = resposta();
  await webhook(req, res, { env: { MP_WEBHOOK_SECRET: secret, MP_ACCESS_TOKEN: 'TEST-x' }, payment: pagamentoFalso });
  assert.equal(res.code, 200);
  assert.deepEqual(res.body, { ok: true, pedido: 'WABC123', status: 'approved' });
});

test('webhook com assinatura falsa é recusado com 401', async () => {
  const req = { method: 'POST', query: { 'data.id': '123456', type: 'payment' }, body: {},
    headers: { 'x-signature': `ts=${Date.now()},v1=${'0'.repeat(64)}`, 'x-request-id': 'req-2' } };
  const res = resposta();
  await webhook(req, res, { env: { MP_WEBHOOK_SECRET: 'segredo', MP_ACCESS_TOKEN: 'TEST-x' }, payment: pagamentoFalso });
  assert.equal(res.code, 401);
});

test('resumo do pagamento traz o que a loja precisa para separar o pedido', async () => {
  const r = resumoDoPagamento(await pagamentoFalso.get({ id: '1' }));
  assert.equal(r.status_texto, 'PAGO');
  assert.equal(r.pedido, 'WABC123');
  assert.equal(r.cliente.whatsapp, '62999990000');
});
