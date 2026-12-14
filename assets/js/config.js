/* ==========================================================================
   WOLFIE — chaves de ligar/desligar do site (sem segredos aqui)
   --------------------------------------------------------------------------
   WOLFIE_CHECKOUT_API: endereço do projeto na Vercel. Vazio = só WhatsApp.
     Ex.: 'https://wolfie-api.vercel.app'
   WOLFIE_FRETE_API: cotação real (Melhor Envio). Vazio = tabela da loja.
   ========================================================================== */
window.WOLFIE_CHECKOUT_API = window.WOLFIE_CHECKOUT_API || '';
window.WOLFIE_FRETE_API = window.WOLFIE_FRETE_API || '';
if (window.WOLFIE_CHECKOUT_API) document.documentElement.classList.add('mp-on');
