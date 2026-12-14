/* ==========================================================================
   WOLFIE — aviso de pagamento do Mercado Pago (webhook)
   --------------------------------------------------------------------------
   O Mercado Pago chama esta URL quando um pagamento muda de status.
   1. Confere a assinatura (x-signature) com a chave secreta do painel.
   2. Busca o pagamento na API (nunca confia no corpo da notificação).
   3. Se configurado, repassa o resumo do pedido para:
        AVISO_URL   → qualquer webhook seu (n8n, Make, Zapier, CRM)
        RESEND_API_KEY + AVISO_EMAIL → e-mail para a loja (via resend.com)
   Responde 200 rápido; o Mercado Pago reenvia se não receber 200/201.

   Variáveis de ambiente:
     MP_ACCESS_TOKEN, MP_WEBHOOK_SECRET   (obrigatórias)
     AVISO_URL, RESEND_API_KEY, AVISO_EMAIL, AVISO_REMETENTE   (opcionais)
   ========================================================================== */
import { MercadoPagoConfig, Payment, WebhookSignatureValidator, InvalidWebhookSignatureError } from 'mercadopago';

const STATUS = {
  approved: 'PAGO', pending: 'AGUARDANDO PAGAMENTO', in_process: 'EM ANÁLISE',
  rejected: 'RECUSADO', cancelled: 'CANCELADO', refunded: 'DEVOLVIDO', charged_back: 'CONTESTADO'
};

export function resumoDoPagamento(p) {
  const m = p.metadata || {};
  return {
    pedido: p.external_reference || m.pedido || '',
    pagamento_id: p.id,
    status: p.status,
    status_texto: STATUS[p.status] || p.status,
    detalhe: p.status_detail,
    valor: p.transaction_amount,
    metodo: p.payment_method_id,
    parcelas: p.installments,
    cliente: m.cliente || {},
    entrega: m.entrega || {},
    itens: m.itens || [],
    data: p.date_approved || p.date_created
  };
}

function textoDoAviso(r) {
  return [
    `Pedido #${r.pedido} — ${r.status_texto}`,
    `Valor: R$ ${Number(r.valor || 0).toFixed(2)} · ${r.metodo}${r.parcelas > 1 ? ` em ${r.parcelas}x` : ''}`,
    `Cliente: ${r.cliente.nome || '-'} · WhatsApp ${r.cliente.whatsapp || '-'} · ${r.cliente.email || '-'}`,
    `Entrega: ${r.entrega.servico || '-'} · ${r.entrega.endereco || '-'}`,
    '', ...r.itens, '', `Pagamento Mercado Pago: ${r.pagamento_id}`
  ].join('\n');
}

async function avisar(r, env) {
  const tarefas = [];
  if (env.AVISO_URL) {
    tarefas.push(fetch(env.AVISO_URL, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(r), signal: AbortSignal.timeout(8000)
    }));
  }
  if (env.RESEND_API_KEY && env.AVISO_EMAIL && ['approved', 'pending'].includes(r.status)) {
    tarefas.push(fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: env.AVISO_REMETENTE || 'Wolfie <onboarding@resend.dev>',
        to: env.AVISO_EMAIL.split(',').map(s => s.trim()),
        subject: `Pedido #${r.pedido} — ${r.status_texto} — R$ ${Number(r.valor || 0).toFixed(2)}`,
        text: textoDoAviso(r)
      }),
      signal: AbortSignal.timeout(8000)
    }));
  }
  const res = await Promise.allSettled(tarefas);
  res.filter(x => x.status === 'rejected').forEach(x => console.error('aviso falhou', r.pedido, x.reason?.message));
}

export default async function handler(req, res, deps = {}) {
  if (req.method !== 'POST') return res.status(405).end();
  const env = deps.env || process.env;
  const q = req.query || {};
  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const tipo = q.type || q.topic || body.type;
  const dataId = String(q['data.id'] || q.id || body?.data?.id || '');
  if (!env.MP_WEBHOOK_SECRET || !env.MP_ACCESS_TOKEN) {
    console.error('webhook sem MP_WEBHOOK_SECRET ou MP_ACCESS_TOKEN configurado');
    return res.status(503).end();
  }

  try {
    WebhookSignatureValidator.validate({
      xSignature: req.headers['x-signature'],
      xRequestId: req.headers['x-request-id'],
      dataId,
      secret: env.MP_WEBHOOK_SECRET
    });
  } catch (e) {
    if (e instanceof InvalidWebhookSignatureError) {
      console.warn('assinatura inválida', e.reason, req.headers['x-request-id']);
      return res.status(401).end();
    }
    throw e;
  }

  if (tipo !== 'payment' || !dataId) return res.status(200).json({ ok: true, ignorado: tipo });

  try {
    const pagamentos = deps.payment || new Payment(new MercadoPagoConfig({ accessToken: env.MP_ACCESS_TOKEN }));
    const p = await pagamentos.get({ id: dataId });
    const r = resumoDoPagamento(p);
    console.log('pagamento', r.pedido, r.status, r.valor);
    await avisar(r, env);
    return res.status(200).json({ ok: true, pedido: r.pedido, status: r.status });
  } catch (e) {
    console.error('webhook', dataId, e?.message);
    return res.status(500).end();   // o Mercado Pago tenta de novo em 15 min
  }
}
