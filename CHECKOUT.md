# Checkout Mercado Pago — como ligar

O site continua 100% pelo WhatsApp até você configurar o passo 5.
Com a API ligada, a sacola ganha o formulário **Pagar com Mercado Pago** (PIX, cartão, boleto) e o WhatsApp vira a alternativa.

## Como funciona

```
carrinho.html ──POST /api/checkout──▶ Vercel (recalcula preço, frete e desconto no servidor)
                                       └─▶ Mercado Pago cria a preferência ─▶ cliente paga no Mercado Pago
Mercado Pago ──▶ /api/mp-webhook (assinatura validada) ──▶ aviso por e-mail/URL
Mercado Pago ──▶ pedido.html?payment_id=… ──GET /api/pedido-status──▶ tela de aprovado / pendente / recusado
```

O navegador nunca define preço: o servidor usa `api/_lib/loja.js`, que espelha o catálogo do `app.js` e a tabela do `frete.js`.
Os testes (`npm test`) falham se os dois ficarem diferentes.

## 1. Credenciais no Mercado Pago (10 min)

1. Entre em https://www.mercadopago.com.br/developers/panel/app e crie uma aplicação: **Pagamentos online → Checkout Pro**.
2. Em **Credenciais de produção**, copie o **Access Token** (`APP_USR-…`). Para testar, use primeiro as **credenciais de teste** e as contas de teste.
3. Em **Webhooks → Configurar notificações**:
   - URL de produção: `https://SEU-PROJETO.vercel.app/api/mp-webhook`
   - Evento: **Pagamentos**
   - Salve e copie a **assinatura secreta**: ela é o `MP_WEBHOOK_SECRET`.
4. Na sua conta do Mercado Pago (**Seu negócio → Custos → Parcelamento**), deixe **até 6x sem juros**, se é o que a loja anuncia. Isso não é definido pela API: a API só limita o número máximo de parcelas.

## 2. Deploy na Vercel

1. https://vercel.com/new → importe o repositório `wolfiemoda` (framework: **Other**, sem build).
2. Em **Settings → Environment Variables**:

| Variável | Valor | Obrigatória |
|---|---|---|
| `MP_ACCESS_TOKEN` | Access Token do passo 1 | sim |
| `MP_WEBHOOK_SECRET` | assinatura secreta do webhook | sim |
| `SITE_URL` | `https://wolfiemoda.com` | sim |
| `API_URL` | `https://SEU-PROJETO.vercel.app` | sim |
| `CORS_ORIGIN` | `https://wolfiemoda.com` | recomendado |
| `MP_MAX_PARCELAS` | `6` | não (padrão 6) |
| `RESEND_API_KEY` + `AVISO_EMAIL` | para receber e-mail a cada pagamento | não |
| `AVISO_URL` | URL que recebe o resumo em JSON (Make, Zapier, n8n) | não |
| `MELHOR_ENVIO_TOKEN` | já usado pelo frete | não |

3. Faça o deploy de novo depois de salvar as variáveis.

Os tokens ficam só na Vercel. Nunca coloque nenhum deles em arquivo do site.

## 3. Ligar no site

Em `assets/js/config.js`:

```js
window.WOLFIE_CHECKOUT_API = window.WOLFIE_CHECKOUT_API || 'https://SEU-PROJETO.vercel.app';
```

Publique o site. Para desligar, volte para `''`: o site volta a ser só WhatsApp.

## 4. Teste antes de vender

1. Com as **credenciais de teste**, faça uma compra em PIX, uma no cartão (cartões de teste do Mercado Pago) e uma no boleto.
2. Confira: a tela `pedido.html` mostra o status certo, o webhook responde 200 no painel do Mercado Pago e o aviso chega.
3. Troque para as **credenciais de produção** e faça uma compra real de valor baixo.

## Regras de preço aplicadas no servidor

- Atacado: 12 peças variadas ou mais → a sacola inteira no preço de atacado. Sem PIX extra e sem cupom.
- PIX: 5% de desconto no varejo.
- Cupom `WOLFIE10`: 10% no varejo, **não soma com o PIX** (vale o maior). Confirme se é essa a regra.
- Frete grátis no PAC a partir de R$ 399,90 (subtotal antes do desconto do PIX). Retirada só para Goiânia.

## Testes

```bash
npm install
npm test          # 16 testes: preços, frete, cupom, preferência e assinatura do webhook
```
