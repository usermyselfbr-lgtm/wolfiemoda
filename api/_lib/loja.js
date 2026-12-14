/* ==========================================================================
   WOLFIE — regras da loja usadas pelo checkout (lado do servidor)
   --------------------------------------------------------------------------
   O navegador nunca define preço. Tudo que vai para o Mercado Pago é
   recalculado aqui: preço de varejo ou atacado, desconto do PIX, frete.

   ATENÇÃO: estes valores espelham assets/js/app.js (CATALOG) e
   assets/js/frete.js (TABELA). O teste `npm test` falha se divergirem.
   ========================================================================== */

export const META_ATACADO = 12;          // peças variadas para preço de fábrica
export const DESCONTO_PIX = 0.05;        // só no varejo, igual ao site
export const FRETE_GRATIS_A_PARTIR = 399.90;
export const PESO_EMBALAGEM = 0.05;      // kg
export const TAMANHOS = ['P', 'M', 'G', 'GG'];

/* Cupons: valem só no varejo ("exceto promoções" e atacado, como diz o site).
   Não somam com o PIX: vale o maior desconto. */
export const CUPONS = { WOLFIE10: 0.10 };

export const CATALOGO = {
  'body-basic':          { ref: 'WF1001', nome: 'Body Basic',          varejo: 54.90, atacado: 38.43, peso: 0.18, cores: ['Azul bebê', 'Preto', 'Off-white', 'Nude'] },
  'cropped-multiformas': { ref: 'WF1002', nome: 'Cropped Multiformas', varejo: 44.90, atacado: 31.43, peso: 0.15, cores: ['Branco', 'Preto', 'Vinho'] },
  'body-manga-longa':    { ref: 'WF1003', nome: 'Body Manga Longa',    varejo: 74.90, atacado: 52.43, peso: 0.21, cores: ['Marinho', 'Preto', 'Off-white'] },
  'cropped-manguinha':   { ref: 'WF1004', nome: 'Cropped Manguinha',   varejo: 44.90, atacado: 31.43, peso: 0.16, cores: ['Vermelho', 'Preto', 'Nude'] },
  'body-costas-livres':  { ref: 'WF1005', nome: 'Body Costas Livres',  varejo: 74.90, atacado: 52.43, peso: 0.18, cores: ['Pêssego', 'Preto', 'Off-white'] }
};

const REGIOES = {
  LOCAL:    ['GO'],
  CO:       ['DF', 'MS', 'MT'],
  SUDESTE:  ['SP', 'MG', 'RJ', 'ES'],
  SUL:      ['PR', 'SC', 'RS'],
  NORDESTE: ['BA', 'SE', 'AL', 'PE', 'PB', 'RN', 'CE', 'PI', 'MA'],
  NORTE:    ['TO', 'PA', 'AP', 'AM', 'RR', 'AC', 'RO']
};

export const TABELA = {
  LOCAL:    { pac: { base: 12.90, add: 2.50, min: 3,  max: 5 },  sedex: { base: 21.90, add: 4.00, min: 1, max: 2 } },
  CO:       { pac: { base: 16.90, add: 3.00, min: 4,  max: 6 },  sedex: { base: 27.90, add: 4.50, min: 2, max: 3 } },
  SUDESTE:  { pac: { base: 19.90, add: 3.50, min: 5,  max: 8 },  sedex: { base: 32.90, add: 5.50, min: 2, max: 4 } },
  SUL:      { pac: { base: 22.90, add: 3.80, min: 6,  max: 9 },  sedex: { base: 36.90, add: 6.00, min: 3, max: 5 } },
  NORDESTE: { pac: { base: 26.90, add: 4.20, min: 8,  max: 13 }, sedex: { base: 44.90, add: 7.00, min: 4, max: 7 } },
  NORTE:    { pac: { base: 32.90, add: 5.00, min: 10, max: 18 }, sedex: { base: 54.90, add: 8.50, min: 5, max: 9 } }
};

const centavos = n => Math.round(n * 100) / 100;
const regiaoDaUF = uf => Object.keys(REGIOES).find(k => REGIOES[k].includes(uf)) || 'SUDESTE';
const ehGoiania = cidade => /goi[aâ]nia/i.test(String(cidade || '').normalize('NFC'));

/* Valida e normaliza os itens que vieram do navegador. Lança Error com mensagem para a cliente. */
export function normalizarItens(itens) {
  if (!Array.isArray(itens) || itens.length === 0) throw new Error('Sua sacola está vazia.');
  if (itens.length > 50) throw new Error('Pedido com itens demais. Fale com a gente pelo WhatsApp.');
  return itens.map(i => {
    const p = CATALOGO[i?.id];
    if (!p) throw new Error('Um dos produtos da sacola não existe mais. Atualize a página.');
    const qty = Number(i.qty);
    if (!Number.isInteger(qty) || qty < 1 || qty > 500) throw new Error('Quantidade inválida na sacola.');
    const tamanho = String(i.size || '').toUpperCase();
    if (!TAMANHOS.includes(tamanho)) throw new Error(`Escolha o tamanho do ${p.nome}.`);
    const cor = p.cores.includes(i.cor) ? i.cor : p.cores[0];
    return { id: i.id, qty, tamanho, cor };
  });
}

/* Cotação de frete pela tabela da loja (mesma regra do site). */
export function cotarFrete({ uf, cidade, pesoKg, subtotal }) {
  const t = TABELA[regiaoDaUF(uf)];
  const excedente = Math.max(0, Math.ceil((pesoKg - 0.3) / 0.3));
  const monta = (id, nome, cfg) => ({ id, nome, preco: centavos(cfg.base + cfg.add * excedente), prazo: `${cfg.min} a ${cfg.max} dias úteis` });
  const opcoes = { pac: monta('pac', 'PAC (Correios)', t.pac), sedex: monta('sedex', 'SEDEX (Correios)', t.sedex) };
  if (subtotal >= FRETE_GRATIS_A_PARTIR) opcoes.pac = { ...opcoes.pac, preco: 0, gratis: true };
  if (ehGoiania(cidade)) opcoes.retirada = { id: 'retirada', nome: 'Retirar na fábrica (Goiânia)', preco: 0, prazo: 'combinado pelo WhatsApp' };
  return opcoes;
}

/* Calcula o pedido inteiro. metodo: 'pix' | 'cartao' | 'boleto'; servico: 'pac' | 'sedex' | 'retirada'. */
export function calcularPedido({ itens, metodo, servico, uf, cidade, cupom }) {
  const lista = normalizarItens(itens);
  if (!['pix', 'cartao', 'boleto'].includes(metodo)) throw new Error('Escolha a forma de pagamento.');

  const pecas = lista.reduce((s, i) => s + i.qty, 0);
  const atacado = pecas >= META_ATACADO;
  const codigo = String(cupom || '').trim().toUpperCase();
  if (codigo && !CUPONS[codigo]) throw new Error('Cupom inválido.');
  if (codigo && atacado) throw new Error('Cupons não valem para o preço de atacado.');
  const desconto = atacado ? 0 : Math.max(metodo === 'pix' ? DESCONTO_PIX : 0, codigo ? CUPONS[codigo] : 0);

  const linhas = lista.map(i => {
    const p = CATALOGO[i.id];
    const cheio = atacado ? p.atacado : p.varejo;
    const unitario = desconto ? centavos(cheio * (1 - desconto)) : cheio;
    return { ...i, ref: p.ref, nome: p.nome, unitario, total: centavos(unitario * i.qty), cheio };
  });

  const subtotalCheio = centavos(lista.reduce((s, i) => s + (atacado ? CATALOGO[i.id].atacado : CATALOGO[i.id].varejo) * i.qty, 0));
  const subtotal = centavos(linhas.reduce((s, l) => s + l.total, 0));
  const pesoKg = lista.reduce((s, i) => s + CATALOGO[i.id].peso * i.qty, 0) + PESO_EMBALAGEM;

  const opcoes = cotarFrete({ uf, cidade, pesoKg, subtotal: subtotalCheio });
  const frete = opcoes[servico];
  if (!frete) throw new Error(servico === 'retirada' ? 'Retirada na fábrica só para endereços de Goiânia.' : 'Escolha a forma de entrega.');

  return {
    linhas, pecas, atacado, metodo, cupom: codigo || null, desconto,
    subtotalCheio, descontoPix: centavos(subtotalCheio - subtotal), subtotal,
    frete, total: centavos(subtotal + frete.preco), pesoKg: centavos(pesoKg)
  };
}

/* Consulta o CEP no servidor (não confiamos na cidade/UF enviadas pelo navegador). */
export async function buscarCEP(cepRaw, fetchImpl = fetch) {
  const cep = String(cepRaw || '').replace(/\D/g, '');
  if (cep.length !== 8) throw new Error('CEP inválido.');
  const fontes = [
    [`https://brasilapi.com.br/api/cep/v2/${cep}`, d => ({ uf: d.state, cidade: d.city, bairro: d.neighborhood, rua: d.street })],
    [`https://viacep.com.br/ws/${cep}/json/`, d => (d.erro ? {} : { uf: d.uf, cidade: d.localidade, bairro: d.bairro, rua: d.logradouro })]
  ];
  for (const [url, map] of fontes) {
    try {
      const r = await fetchImpl(url, { signal: AbortSignal.timeout(6000) });
      if (!r.ok) continue;
      const e = map(await r.json());
      if (e.uf) return { cep, ...e };
    } catch { /* tenta a próxima fonte */ }
  }
  throw new Error('Não encontramos esse CEP. Confira e tente de novo.');
}

export function codigoPedido() {
  const abc = '0123456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  let s = '';
  for (const b of crypto.getRandomValues(new Uint8Array(6))) s += abc[b % abc.length];
  return 'W' + s;
}
