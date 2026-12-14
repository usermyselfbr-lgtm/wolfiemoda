/* ==========================================================================
   WOLFIE — status do pagamento para a página de retorno (pedido.html)
   GET /api/pedido-status?payment_id=123
   Devolve só o necessário para a tela, sem dados pessoais.
   ========================================================================== */
import { MercadoPagoConfig, Payment } from 'mercadopago';

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', process.env.CORS_ORIGIN || '*');
  res.setHeader('Cache-Control', 'no-store');
  const id = String(req.query?.payment_id || '').replace(/\D/g, '');
  if (!id) return res.status(400).json({ erro: 'Pagamento não informado.' });
  if (!process.env.MP_ACCESS_TOKEN) return res.status(503).json({ erro: 'Indisponível.' });
  try {
    const p = await new Payment(new MercadoPagoConfig({ accessToken: process.env.MP_ACCESS_TOKEN })).get({ id });
    const pix = p.point_of_interaction?.transaction_data;
    const boleto = p.transaction_details?.external_resource_url;
    return res.status(200).json({
      pedido: p.external_reference,
      status: p.status,
      detalhe: p.status_detail,
      valor: p.transaction_amount,
      metodo: p.payment_type_id,
      parcelas: p.installments,
      pix_copia_cola: p.status === 'pending' ? pix?.qr_code || null : null,
      boleto_url: p.status === 'pending' ? boleto || null : null
    });
  } catch {
    return res.status(404).json({ erro: 'Pagamento não encontrado.' });
  }
}
