/* ==========================================================================
   WOLFIE — página de retorno do Mercado Pago (pedido.html)
   O Mercado Pago volta com ?payment_id=&status=&external_reference=
   A tela consulta /api/pedido-status para não confiar só na URL.
   ========================================================================== */
(() => {
'use strict';
const API = (window.WOLFIE_CHECKOUT_API || '').replace(/\/$/, '');
const q = new URLSearchParams(location.search);
const $ = id => document.getElementById(id);
const brl = n => Number(n).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const METODO = { bank_transfer: 'PIX', credit_card: 'Cartão de crédito', debit_card: 'Cartão de débito', ticket: 'Boleto', prepaid_card: 'Cartão pré-pago', account_money: 'Saldo Mercado Pago' };

let salvo = {};
try { salvo = JSON.parse(localStorage.getItem('wolfie.pedido') || '{}'); } catch {}
const pedido = (q.get('external_reference') || salvo.pedido || '').replace(/[^A-Z0-9]/gi, '').slice(0, 12);

const limparSacola = () => {
  try { window.WolfieCart?.write ? window.WolfieCart.write([]) : localStorage.removeItem('wolfie.cart'); } catch {}
};
const wpp = txt => { $('o-wpp').href = 'https://wa.me/5562984088708?text=' + encodeURIComponent(txt); };

function tela(tipo, titulo, texto, caixa) {
  const ic = $('o-ic');
  ic.className = 'order__ic ' + tipo;
  ic.textContent = { ok: '✓', wait: '⏱', err: '!' }[tipo];
  $('o-tit').textContent = titulo;
  $('o-txt').textContent = texto;
  if (caixa) { $('o-box').innerHTML = caixa; $('o-box').hidden = false; }
  document.title = titulo + ' — Wolfie';
}

function render(d) {
  const linhas = [
    pedido && `<b>Pedido:</b> #${esc(pedido)}`,
    d.valor != null && `<b>Valor:</b> ${brl(d.valor)}`,
    d.metodo && `<b>Pagamento:</b> ${esc(METODO[d.metodo] || d.metodo)}${d.parcelas > 1 ? ` em ${Number(d.parcelas)}x` : ''}`
  ].filter(Boolean).join('<br>');
  const ref = pedido ? ` #${pedido}` : '';

  if (d.status === 'approved') {
    limparSacola();
    wpp(`Olá, Wolfie! Paguei o pedido${ref} pelo site.`);
    window.gtag?.('event', 'purchase', { transaction_id: pedido, value: d.valor, currency: 'BRL' });
    return tela('ok', 'Pagamento aprovado', 'Recebemos seu pedido. Postamos em até 2 dias úteis e enviamos o código de rastreio pelo WhatsApp e e-mail.', linhas);
  }
  if (d.status === 'pending' || d.status === 'in_process' || d.status === 'authorized') {
    limparSacola();
    wpp(`Olá, Wolfie! Tenho um pagamento pendente do pedido${ref}.`);
    let extra = '';
    if (d.pix_copia_cola) extra = `<div style="margin-top:12px"><b>PIX copia e cola</b><div class="order__pix"><input id="o-pix" readonly value="${esc(d.pix_copia_cola)}" aria-label="Código PIX"><button type="button" class="btn-dark" id="o-copy" style="width:auto;padding:0 16px">Copiar</button></div></div>`;
    if (d.boleto_url && /^https:\/\//.test(d.boleto_url)) extra = `<p style="margin-top:12px"><a href="${esc(d.boleto_url)}" target="_blank" rel="noopener noreferrer" style="text-decoration:underline;font-weight:600">Abrir boleto</a></p>`;
    const txt = d.status === 'in_process'
      ? 'O Mercado Pago está analisando o pagamento. Você recebe a resposta por e-mail, normalmente em poucos minutos.'
      : 'Seu pedido está reservado. Assim que o pagamento cair, confirmamos e preparamos o envio.';
    tela('wait', 'Aguardando pagamento', txt, linhas + extra);
    $('o-copy')?.addEventListener('click', async () => {
      const inp = $('o-pix');
      try { await navigator.clipboard.writeText(inp.value); } catch { inp.select(); document.execCommand('copy'); }
      $('o-copy').textContent = 'Copiado';
    });
    return;
  }
  wpp(`Olá, Wolfie! Meu pagamento do pedido${ref} não foi aprovado. Podem me ajudar?`);
  return tela('err', 'Pagamento não aprovado', 'Nada foi cobrado. Sua sacola continua salva: tente outro cartão ou PIX, ou fale com a gente no WhatsApp.',
    linhas + '<p style="margin-top:12px"><a href="carrinho.html" style="text-decoration:underline;font-weight:600">Voltar para a sacola</a></p>');
}

const id = (q.get('payment_id') || q.get('collection_id') || '').replace(/\D/g, '');
const statusUrl = q.get('status') || q.get('collection_status');

if (!id) {
  if (statusUrl === 'null' || q.has('preference_id')) {
    tela('err', 'Pagamento não concluído', 'Você saiu do Mercado Pago antes de pagar. Sua sacola continua salva.', '<p><a href="carrinho.html" style="text-decoration:underline;font-weight:600">Voltar para a sacola</a></p>');
  } else {
    tela('wait', 'Nenhum pagamento por aqui', 'Para acompanhar um pedido, fale com a gente no WhatsApp com o número do pedido.');
  }
  return;
}

if (!API) { render({ status: statusUrl }); return; }
fetch(`${API}/api/pedido-status?payment_id=${id}`, { signal: AbortSignal.timeout(15000) })
  .then(r => r.ok ? r.json() : Promise.reject())
  .then(render)
  .catch(() => render({ status: statusUrl }));
})();
