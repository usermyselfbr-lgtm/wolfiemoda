/* ==========================================================================
   WOLFIE — cria o pagamento no Mercado Pago (Checkout Pro, via Preferences)
   --------------------------------------------------------------------------
   POST /api/checkout
   body: {
     itens:    [{id, size, cor, qty}],            // a sacola (localStorage wolfie.cart)
     metodo:   'pix' | 'cartao' | 'boleto',
     servico:  'pac' | 'sedex' | 'retirada',
     cliente:  {nome, email, telefone},
     endereco: {cep, numero, complemento},
     cupom:    'WOLFIE10'                         // opcional
   }
   resposta 200: {pedido, total, pagar}   → o site redireciona para `pagar`
   resposta 400: {erro}                    → mensagem pronta para mostrar à cliente

   Variáveis de ambiente (Vercel → Settings → Environment Variables):
     MP_ACCESS_TOKEN   credencial do Mercado Pago (TEST-... para testar, APP_USR-... para valer)
     SITE_URL          https://wolfiemoda.com      (para as URLs de retorno)
     API_URL           https://SEU-PROJETO.vercel.app (para o aviso de pagamento)
     CORS_ORIGIN       https://wolfiemoda.com
     MP_MAX_PARCELAS   6  (opcional)
   ========================================================================== */
import { MercadoPagoConfig, Preference } from 'mercadopago';
import { calcularPedido, buscarCEP, codigoPedido } from './_lib/loja.js';

const limpar = (s, max) => String(s ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, max);

export function validarCliente(cliente = {}, endereco = {}) {
  const nome = limpar(cliente.nome, 80);
  const email = limpar(cliente.email, 120).toLowerCase();
  const telefone = String(cliente.telefone || '').replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '');
  const numero = limpar(endereco.numero, 12);
  const complemento = limpar(endereco.complemento, 60);
  if (nome.split(/\s+/).length < 2) throw new Error('Informe nome e sobrenome.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw new Error('Confira o seu e-mail.');
  if (!/^\d{10,11}$/.test(telefone)) throw new Error('Informe o WhatsApp com DDD.');
  return { nome, email, telefone, numero, complemento };
}

/* Monta o corpo da preferência. Separado para poder ser testado sem chamar o Mercado Pago. */
export function montarPreferencia({ pedido, calc, cli, end, env }) {
  const excluir = {
    pix:    ['credit_card', 'debit_card', 'ticket', 'prepaid_card'],
    cartao: ['bank_transfer', 'ticket'],
    boleto: ['credit_card', 'debit_card', 'bank_transfer', 'prepaid_card']
  }[calc.metodo];
  const parcelas = calc.metodo === 'cartao' ? Math.max(1, Math.min(12, Number(env.MP_MAX_PARCELAS) || 6)) : 1;
  const [nome, ...resto] = cli.nome.split(/\s+/);

  return {
    external_reference: pedido,
    statement_descriptor: 'WOLFIE',
    items: calc.linhas.map(l => ({
      id: `${l.ref}-${l.tamanho}`,
      title: `${l.nome} · ${l.cor} · ${l.tamanho}`,
      description: calc.atacado ? 'Preço de atacado (12+ peças)' : calc.cupom ? `Cupom ${calc.cupom}` : calc.desconto ? '5% off no PIX' : 'Varejo',
      category_id: 'fashion',
      quantity: l.qty,
      unit_price: l.unitario,
      currency_id: 'BRL'
    })),
    shipments: { cost: calc.frete.preco, mode: 'not_specified' },
    payer: {
      name: nome, surname: resto.join(' '), email: cli.email,
      phone: { area_code: cli.telefone.slice(0, 2), number: cli.telefone.slice(2) },
      address: { zip_code: end.cep, street_name: end.rua || '', street_number: cli.numero || 'S/N' }
    },
    payment_methods: { excluded_payment_types: excluir.map(id => ({ id })), installments: parcelas, default_installments: 1 },
    back_urls: {
      success: `${env.SITE_URL}/pedido.html`,
      pending: `${env.SITE_URL}/pedido.html`,
      failure: `${env.SITE_URL}/pedido.html`
    },
    auto_return: 'approved',
    notification_url: `${env.API_URL}/api/mp-webhook?source_news=webhooks`,
    expires: true,
    expiration_date_to: new Date(Date.now() + 48 * 3600e3).toISOString(),
    metadata: {
      pedido, metodo: calc.metodo, atacado: calc.atacado, pecas: calc.pecas, cupom: calc.cupom,
      cliente: { nome: cli.nome, email: cli.email, whatsapp: cli.telefone },
      entrega: {
        servico: calc.frete.nome, preco: calc.frete.preco, prazo: calc.frete.prazo,
        endereco: [end.rua, cli.numero, cli.complemento, end.bairro, `${end.cidade}/${end.uf}`, end.cep].filter(Boolean).join(', ')
      },
      itens: calc.linhas.map(l => `${l.qty}x ${l.nome} ${l.cor} ${l.tamanho} = R$ ${l.total.toFixed(2)}`)
    }
  };
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', process.env.CORS_ORIGIN || '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ erro: 'Use POST' });

  const env = process.env;
  if (!env.MP_ACCESS_TOKEN || !env.SITE_URL || !env.API_URL) {
    return res.status(503).json({ erro: 'Pagamento online indisponível no momento. Finalize pelo WhatsApp.' });
  }

  let pedido, calc, cli, end;
  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    cli = validarCliente(body.cliente, body.endereco);
    end = await buscarCEP(body.endereco?.cep);
    calc = calcularPedido({ itens: body.itens, metodo: body.metodo, servico: body.servico, uf: end.uf, cidade: end.cidade, cupom: body.cupom });
    pedido = codigoPedido();
  } catch (e) {
    return res.status(400).json({ erro: e.message || 'Confira os dados do pedido.' });
  }

  try {
    const mp = new Preference(new MercadoPagoConfig({ accessToken: env.MP_ACCESS_TOKEN, options: { timeout: 10000 } }));
    const pref = await mp.create({
      body: montarPreferencia({ pedido, calc, cli, end, env }),
      requestOptions: { idempotencyKey: pedido }
    });
    return res.status(200).json({ pedido, total: calc.total, frete: calc.frete, pagar: pref.init_point });
  } catch (e) {
    console.error('mercadopago preference', pedido, e?.message, e?.cause || '');
    return res.status(502).json({ erro: 'Não conseguimos abrir o pagamento agora. Tente de novo ou finalize pelo WhatsApp.' });
  }
}
