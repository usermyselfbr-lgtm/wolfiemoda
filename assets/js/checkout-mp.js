/* ==========================================================================
   WOLFIE — pagar no site com Mercado Pago (Checkout Pro)
   Só funciona com window.WOLFIE_CHECKOUT_API configurado em config.js.
   O preço é sempre recalculado no servidor (api/checkout.js).
   ========================================================================== */
(() => {
'use strict';
const API = window.WOLFIE_CHECKOUT_API;
const form = document.getElementById('mp-form');
if (!API || !form) return;

const $ = id => document.getElementById(id);
const erro = $('mp-err'), botao = $('mp-pay');
const ls = {
  get: k => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch {} }
};

/* preenche com o que a cliente já digitou antes */
try {
  const salvo = JSON.parse(ls.get('wolfie.cliente') || '{}');
  for (const [id, k] of [['mp-nome', 'nome'], ['mp-email', 'email'], ['mp-tel', 'telefone'], ['mp-num', 'numero'], ['mp-comp', 'complemento']]) {
    if (salvo[k] && !$(id).value) $(id).value = salvo[k];
  }
} catch {}
const cep = ls.get('wolfie.cep');
if (cep && !$('mp-cep').value) $('mp-cep').value = cep.replace(/^(\d{5})(\d{3})$/, '$1-$2');

const mostrarErro = msg => { erro.textContent = msg; erro.hidden = false; erro.scrollIntoView({ block: 'center', behavior: 'smooth' }); };

form.addEventListener('submit', async e => {
  e.preventDefault();
  erro.hidden = true;
  const itens = window.WolfieCart?.read?.() || [];
  if (!itens.length) return mostrarErro('Sua sacola está vazia.');

  const dados = Object.fromEntries(new FormData(form));
  const corpo = {
    itens: itens.map(i => ({ id: i.id, size: i.size, cor: i.cor, qty: i.qty })),
    metodo: dados.metodo, servico: dados.servico, cupom: dados.cupom || '',
    cliente: { nome: dados.nome, email: dados.email, telefone: dados.telefone },
    endereco: { cep: dados.cep, numero: dados.numero, complemento: dados.complemento }
  };

  botao.disabled = true;
  const texto = botao.textContent;
  botao.textContent = 'ABRINDO O MERCADO PAGO…';
  try {
    const r = await fetch(API.replace(/\/$/, '') + '/api/checkout', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(corpo), signal: AbortSignal.timeout(20000)
    });
    const resp = await r.json().catch(() => ({}));
    if (!r.ok || !resp.pagar) throw new Error(resp.erro || 'Não conseguimos abrir o pagamento. Tente de novo ou finalize pelo WhatsApp.');
    ls.set('wolfie.cliente', JSON.stringify({ nome: dados.nome, email: dados.email, telefone: dados.telefone, numero: dados.numero, complemento: dados.complemento }));
    ls.set('wolfie.pedido', JSON.stringify({ pedido: resp.pedido, total: resp.total, quando: Date.now() }));
    window.gtag?.('event', 'add_payment_info', { value: resp.total, currency: 'BRL', payment_type: dados.metodo, transaction_id: resp.pedido });
    location.href = resp.pagar;
  } catch (err) {
    mostrarErro(err.name === 'TimeoutError' ? 'O pagamento demorou para abrir. Tente de novo.' : err.message);
    botao.disabled = false;
    botao.textContent = texto;
  }
});
})();
