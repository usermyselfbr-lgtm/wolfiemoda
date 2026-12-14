/* ==========================================================================
   WOLFIE — comportamento da loja
   Vanilla JS, sem dependências. Estado do carrinho em localStorage.
   ========================================================================== */
(() => {
'use strict';

/* ---------- catálogo ----------
   Linha Wolfie: bodies e croppeds em malha poliamida.
   varejo = preço vigente · de = preço cheio (riscado) · atacado = preço de fábrica (12+ peças)
   parc = nº de parcelas sem juros exibido no card e na PDP */
const CATALOG = {
  'body-basic': {
    name:'BODY BASIC', cat:'BODY', ref:'WF1001', ph:'g-blue', cor:'Azul bebê',
    varejo:54.90, atacado:38.43, parc:6, peso:0.18,
    cores:['Azul bebê','Preto','Off-white','Nude'],
    img:['assets/img/produtos/body-basic-1.jpg','assets/img/produtos/body-basic-2.jpg'],
    desc:'Body de alças largas e decote reto, o clássico da malha poliamida de segunda pele. Cava fechada, acompanha o corpo sem marcar e não sobe na cintura. Fechamento inferior com botões de pressão. Vai do jeans à alfaiataria.'
  },
  'cropped-multiformas': {
    name:'CROPPED MULTIFORMAS', cat:'CROPPED', ref:'WF1002', ph:'g-stone', cor:'Branco',
    varejo:44.90, atacado:31.43, parc:3, peso:0.15,
    cores:['Branco','Preto','Vinho'], forro:'na frente',
    img:['assets/img/produtos/cropped-multiformas-1.jpg','assets/img/produtos/cropped-multiformas-2.jpg'],
    desc:'Cropped frente única de amarrar no pescoço, com decote V profundo e costas nuas. As tiras permitem várias amarrações: no pescoço, cruzada ou em laço. Malha poliamida com elastano e forro na frente.'
  },
  'body-manga-longa': {
    name:'BODY MANGA LONGA', cat:'BODY', ref:'WF1003', ph:'g-navy', cor:'Marinho',
    varejo:74.90, atacado:52.43, parc:6, peso:0.21,
    cores:['Marinho','Preto','Off-white'], forro:'bojo removível',
    img:['assets/img/produtos/body-manga-longa-1.jpg','assets/img/produtos/body-manga-longa-2.jpg'],
    desc:'Body de manga longa com decote quadrado, alça larga e costas fechadas. Malha poliamida de segunda pele com elastano que veste justo sem apertar. Fechamento inferior com botões de pressão. Peça-base para o dia a dia e para a noite.'
  },
  'cropped-manguinha': {
    name:'CROPPED MANGUINHA', cat:'CROPPED', ref:'WF1004', ph:'g-red', cor:'Vermelho',
    varejo:44.90, atacado:31.43, parc:3, peso:0.16,
    cores:['Vermelho','Preto','Nude'],
    img:['assets/img/produtos/cropped-manguinha-1.jpg','assets/img/produtos/cropped-manguinha-2.jpg'],
    desc:'Cropped de manga curta e gola redonda, comprimento na cintura. Malha poliamida com elastano, toque macio e caimento colado ao corpo. Combina com calça de cintura alta, saia e short jeans.'
  },
  'body-costas-livres': {
    name:'BODY COSTAS LIVRES', cat:'BODY', ref:'WF1005', ph:'g-peach', cor:'Pêssego',
    varejo:74.90, atacado:52.43, parc:6, peso:0.18,
    cores:['Pêssego','Preto','Off-white'],
    img:['assets/img/produtos/body-costas-livres-1.jpg','assets/img/produtos/body-costas-livres-2.jpg'],
    desc:'Body de manga longa com decote canoa na frente e costas totalmente abertas, com tira fina de amarração na lombar. Malha poliamida de segunda pele com elastano. Fechamento inferior com botões de pressão. Discreto de frente, impactante de costas.'
  }
};

/* Avaliações de clientes: SÓ avaliações reais, com autorização da cliente.
   Formato: {nome:'Ana S.', cidade:'Goiânia/GO', nota:5, texto:'...', produto:'body-basic'}
   Com a lista vazia, a seção de avaliações não aparece no site. */
const REVIEWS = [];

const META_ATACADO = 12;          // peças variadas para liberar preço de fábrica
const FRETE_GRATIS = 399.90;      // varejo
const CUPOM = {code:'WOLFIE10', off:.10};
const WHATSAPP = '5562984088708';  // número da loja (DDI+DDD+número, só dígitos)

/* ---------- helpers ---------- */
const $  = (s, r=document) => r.querySelector(s);
const $$ = (s, r=document) => [...r.querySelectorAll(s)];
const brl = n => 'R$ ' + n.toFixed(2).replace('.', ',');
const pix = n => n * .95;   // 5% no PIX
const SITE = 'https://wolfiemoda.com/';
const track = (ev, p) => window.WolfieTrack?.(ev, p);
const gaItem = (id, qty=1, atacado=false) => {
  const p = CATALOG[id];
  return {item_id:p.ref, item_name:p.name, item_category:p.cat, price:atacado ? p.atacado : p.varejo, quantity:qty};
};

/* cor: a escolhida na PDP; itens antigos da sacola (sem cor salva) caem na cor padrão */
const corDo = i => i.cor || CATALOG[i.id]?.cor || '';
const corEscolhida = id => {
  const out = document.getElementById('out-color')?.textContent.trim();
  return out && CATALOG[id]?.cores.includes(out) ? out : CATALOG[id].cor;
};

/* ---------- carrinho (localStorage) ---------- */
const Cart = {
  read(){ try{ return JSON.parse(localStorage.getItem('wolfie.cart')) || []; }catch{ return []; } },
  write(items){ localStorage.setItem('wolfie.cart', JSON.stringify(items)); this.paint(); },
  add(id, size='M', qty=1, cor=corEscolhida(id)){
    const items = this.read();
    const hit = items.find(i => i.id === id && i.size === size && (i.cor || CATALOG[id].cor) === cor);
    hit ? hit.qty += qty : items.push({id, size, qty, cor});
    this.write(items);
    track('add_to_cart', {value:CATALOG[id].varejo * qty, items:[gaItem(id, qty)]});
    Toast.show('Adicionado à sacola', `${CATALOG[id].name} • ${size} • ${cor}`);
  },
  remove(idx){ const i = this.read(); i.splice(idx,1); this.write(i); },
  pieces(){ return this.read().reduce((s,i) => s + i.qty, 0); },
  total(){
    const wholesale = this.pieces() >= META_ATACADO;
    return this.read().reduce((s,i) => {
      const p = CATALOG[i.id];
      return s + (wholesale ? p.atacado : p.varejo) * i.qty;
    }, 0);
  },
  paint(){
    const n = this.pieces();
    $$('[data-cart-count]').forEach(el => {
      if(el.textContent !== String(n)){
        el.textContent = n;
        el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop');
      }
    });
    if (typeof renderCart === 'function') renderCart();
  }
};

/* ---------- checkout pelo WhatsApp ---------- */
/* última cotação de frete feita na sessão (vem do frete.js) */
let ultimoFrete = null;
document.addEventListener('wolfie:frete', e => { ultimoFrete = e.detail; });

function checkoutWhatsApp(){
  const itens = Cart.read();
  if(!itens.length){ Toast.show('Sacola vazia', 'Adicione uma peça antes de finalizar'); return; }
  const atacado = Cart.pieces() >= META_ATACADO;
  const total = Cart.total();
  const linhas = itens.map(i => {
    const p = CATALOG[i.id]; const un = atacado ? p.atacado : p.varejo;
    return `• ${i.qty}x ${p.name} (${p.ref}) — tam. ${i.size} — cor ${corDo(i)} — ${brl(un)} cada = ${brl(un * i.qty)}`;
  });
  // nº curto para a loja localizar o pedido na conversa
  const pedido = 'W' + Date.now().toString(36).slice(-5).toUpperCase();
  const frete = ultimoFrete ? [
    `CEP: ${ultimoFrete.endereco.cep.replace(/(\d{5})(\d{3})/, '$1-$2')} (${ultimoFrete.endereco.cidade}/${ultimoFrete.endereco.uf})`,
    'Frete cotado: ' + ultimoFrete.opcoes.map(o => `${o.nome} ${o.gratis ? 'grátis' : brl(o.preco)}`).join(' · ')
  ] : ['CEP para entrega: '];
  const o = window.WolfieOrigem?.();
  const msg = [
    `Olá, Wolfie! Quero finalizar meu pedido #${pedido}:`, '',
    ...linhas, '',
    `Peças: ${Cart.pieces()}${atacado ? ' (preço de atacado)' : ''}`,
    `Total: ${brl(total)}${atacado ? '' : ` · no PIX ${brl(pix(total))}`}`,
    ...frete, '',
    'Pode me passar o pagamento e o prazo de envio?',
    ...(o?.utm_source ? ['', `(origem: ${[o.utm_source, o.utm_campaign].filter(Boolean).join(' / ')})`] : [])
  ].join('\n');
  track('begin_checkout', {value:total, transaction_id:pedido, items:itens.map(i => gaItem(i.id, i.qty, atacado))});
  open(`https://wa.me/${WHATSAPP}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener');
}

/* ---------- toast ---------- */
const Toast = {
  el:null,
  show(title, msg){
    if(!this.el){
      this.el = document.createElement('div');
      this.el.className = 'toast';
      this.el.innerHTML = `<div class="toast__ic" data-ic="bell"></div><div><h6></h6><p></p></div>`;
      document.body.appendChild(this.el);
      initIcons(this.el);
    }
    $('h6', this.el).textContent = title;
    $('p',  this.el).textContent = msg;
    this.el.classList.add('is-on');
    clearTimeout(this._t);
    this._t = setTimeout(() => this.el.classList.remove('is-on'), 3600);
  }
};

/* ---------- 0. ícones de traço (substituem Ionicons/FontAwesome do original) ---------- */
const S = (p, extra='') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" ${extra}>${p}</svg>`;
const ICONS = {
  shield: S('<path d="M12 2l8 4v6c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10V6l8-4z"/>'),
  truck:  S('<path d="M2 7h11v10H2zM13 10h4l3 3v4h-7z"/><circle cx="6" cy="18" r="1.6"/><circle cx="17" cy="18" r="1.6"/>'),
  refresh:S('<path d="M20 12a8 8 0 11-2.3-5.6M20 3v5h-5"/>'),
  chat:   S('<path d="M21 12a8 8 0 01-8 8H4l2-3a8 8 0 1115-5z"/>'),
  heart:  S('<path d="M12 20s-7-4.4-7-9.3A4 4 0 0112 8a4 4 0 017 2.7C19 15.6 12 20 12 20z"/>'),
  card:   S('<rect x="2" y="5" width="20" height="14" rx="2.5"/><path d="M2 10h20"/>'),
  ticket: S('<path d="M20 8V6H4v2a2.5 2.5 0 010 5v3h16v-3a2.5 2.5 0 010-5z"/><path d="M14 6v10" stroke-dasharray="2 2"/>'),
  cart:   S('<path d="M4 5h2l2 10h10l2-7H7"/><circle cx="10" cy="19" r="1.5"/><circle cx="17" cy="19" r="1.5"/>'),
  bag:    S('<path d="M6 8h12l-1 12H7L6 8z"/><path d="M9 8V6a3 3 0 016 0v2"/>'),
  box:    S('<path d="M3 8l9-4 9 4-9 4-9-4z"/><path d="M3 8v8l9 4 9-4V8"/>'),
  back:   S('<path d="M9 14L4 9l5-5"/><path d="M4 9h11a5 5 0 010 10h-3"/>'),
  zoom:   S('<circle cx="11" cy="11" r="7"/><path d="M21 21l-4-4M8.5 11h5M11 8.5v5"/>'),
  hanger: S('<path d="M12 8a2.4 2.4 0 112.4-2.4"/><path d="M12 8v2l8 5.5c1 .7.5 2.5-.8 2.5H4.8c-1.3 0-1.8-1.8-.8-2.5L12 10"/>'),
  ruler:  S('<rect x="2" y="8" width="20" height="8" rx="1.5"/><path d="M7 8v3M12 8v4M17 8v3"/>'),
  lock:   S('<rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 018 0v3"/>'),
  mail:   S('<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2.5 7l9.5 6 9.5-6"/>'),
  store:  S('<path d="M4 10v10h16V10"/><path d="M3 4h18l1 5a3 3 0 01-5.5 1.7A3 3 0 0112 10a3 3 0 01-4.5.7A3 3 0 012 9l1-5z"/>'),
  check:  S('<path d="M4 12.5l5 5L20 6"/>'),
  checkc: S('<circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.6 2.6L16 9.6"/>'),
  book:   S('<path d="M4 4h7a3 3 0 013 3v13a2.5 2.5 0 00-2.5-2.5H4z"/><path d="M20 4h-3a3 3 0 00-3 3v13a2.5 2.5 0 012.5-2.5H20z"/>'),
  info:   S('<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>'),
  percent:S('<path d="M19 5L5 19"/><circle cx="7.5" cy="7.5" r="2.2"/><circle cx="16.5" cy="16.5" r="2.2"/>'),
  pix:    S('<path d="M12 3l9 9-9 9-9-9 9-9z"/>'),
  wpp:    S('<path d="M20 12a8 8 0 01-11.9 7L3 20l1.1-4.8A8 8 0 1120 12z"/><path d="M9 9.5c0 3 2.5 5.5 5.5 5.5.6 0 1-.5 1-1l-1.4-.9-1.1.8a5 5 0 01-2.4-2.4l.8-1.1L10.5 9c-.5 0-1.5.1-1.5.5z" fill="currentColor" stroke="none"/>', 'stroke-width="1.6"'),
  trash:  S('<path d="M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13"/>'),
  pin:    S('<path d="M20 10c0 6.5-8 12-8 12s-8-5.5-8-12a8 8 0 1116 0z"/><circle cx="12" cy="10" r="3"/>'),
  bell:   S('<path d="M6 9a6 6 0 1112 0v5l2 3H4l2-3V9z"/><path d="M10 20a2 2 0 004 0"/>'),
  user:   S('<circle cx="12" cy="8" r="3.6"/><path d="M4.5 20c0-4 3.4-6.5 7.5-6.5s7.5 2.5 7.5 6.5"/>'),
  /* marcas — desenhadas em path, sem CDN de terceiros */
  ig:     S('<rect x="3.2" y="3.2" width="17.6" height="17.6" rx="5.2"/><circle cx="12" cy="12" r="4.1"/><circle cx="17" cy="7" r="1.15" fill="currentColor" stroke="none"/>', 'stroke-width="1.9"'),
  fb:     S('<path d="M13.6 21.5v-8.2h2.8l.42-3.2h-3.22V8.05c0-.93.26-1.56 1.6-1.56h1.72V3.63c-.3-.04-1.32-.13-2.5-.13-2.48 0-4.18 1.51-4.18 4.29v2.4H7.4v3.2h2.84v8.2z" fill="currentColor" stroke="none"/>', 'stroke="none"'),
  tk:     S('<path d="M14.6 2.5h2.55a5.05 5.05 0 004.35 4.4v2.62a7.6 7.6 0 01-4.3-1.42v6.55a5.72 5.72 0 11-5.72-5.72c.3 0 .6.03.9.08v2.75a3.03 3.03 0 101.92 2.9z" fill="currentColor" stroke="none"/>', 'stroke="none"'),
  building:S('<path d="M4 21V5a1 1 0 011-1h9a1 1 0 011 1v16"/><path d="M15 10h4a1 1 0 011 1v10"/><path d="M7 8h2M7 12h2M7 16h2M12 8h.01M12 12h.01M12 16h.01"/>')
};
function initIcons(root=document){
  [...root.querySelectorAll('[data-ic]')].forEach(el => {
    if(!el.firstElementChild) el.innerHTML = ICONS[el.dataset.ic] || '';
  });
}

/* ---------- 1. menu mobile ---------- */
function initDrawer(){
  const d = $('#drawer'), s = $('#scrim');
  if(!d) return;
  const open  = () => { d.classList.add('is-on'); s.classList.add('is-on'); };
  const close = () => { d.classList.remove('is-on'); s.classList.remove('is-on'); };
  $$('[data-open-menu]').forEach(b => b.addEventListener('click', open));
  $$('[data-close-menu]').forEach(b => b.addEventListener('click', close));
  s.addEventListener('click', close);
}

/* ---------- 2. slideshow do hero ---------- */
function initHero(){
  const slides = $$('.hero__slide');
  if(slides.length < 2) return;
  const dots = $('.hero__dots');
  let i = 0, timer;

  slides.forEach((_, k) => {
    const b = document.createElement('b');
    if(!k) b.className = 'is-on';
    b.addEventListener('click', () => go(k));
    dots.appendChild(b);
  });

  const go = k => {
    slides[i].classList.remove('is-on');
    dots.children[i].classList.remove('is-on');
    i = (k + slides.length) % slides.length;
    slides[i].classList.add('is-on');
    dots.children[i].classList.add('is-on');
    restart();
  };
  const restart = () => { clearInterval(timer); timer = setInterval(() => go(i+1), 6000); };

  $('.hero__nav.prev').addEventListener('click', () => go(i-1));
  $('.hero__nav.next').addEventListener('click', () => go(i+1));
  restart();
}

/* ---------- 2b. PDP dinâmica: lê ?p=<id> e preenche a partir do CATALOG ---------- */
function initPDP(){
  const gal = $('.gal'); if(!gal) return;
  const id = new URLSearchParams(location.search).get('p');
  const p = CATALOG[id];
  if(!p){
    const atual = $('[data-add]')?.dataset.add;
    if(CATALOG[atual]) track('view_item', {value:CATALOG[atual].varejo, items:[gaItem(atual)]});
    return;
  }
  seoProduto(id, p);
  track('view_item', {value:p.varejo, items:[gaItem(id)]});
  const parcela = brl(p.varejo / p.parc);
  const titulo = p.name.toLowerCase().replace(/(^|\s)\S/g, c => c.toUpperCase());
  document.title = titulo + ' — Wolfie';
  const crumb = $('[data-crumb]'); if(crumb) crumb.textContent = p.name;
  const ids = Object.keys(CATALOG), nx = ids[(ids.indexOf(id) + 1) % ids.length];
  const next = $('[data-next]'); if(next) next.href = 'produto.html?p=' + nx;
  const crumbCat = crumb?.previousElementSibling; if(crumbCat?.tagName === 'A') crumbCat.textContent = p.cat;
  $('.buy h1').textContent = p.name;
  const price = $('.price-main');
  price.firstChild.textContent = '\n        ' + brl(p.varejo) + '\n        ';
  $('.price-pix', price).innerHTML = `<i data-ic="checkc"></i> ${brl(pix(p.varejo))} no PIX (5% off)`;
  $('.inst b').textContent = `${p.parc}x de ${parcela}`;
  $('.wholesale-hint b').textContent = `No atacado sai ${brl(p.atacado)}`;
  $$('[data-add],[data-buy],[data-produto]').forEach(el => {
    if('add' in el.dataset) el.dataset.add = id;
    if('buy' in el.dataset) el.dataset.buy = id;
    if('produto' in el.dataset) el.dataset.produto = id;
  });
  const cor = $('#out-color'); if(cor) cor.textContent = p.cor;
  const row = $('[data-out="#out-color"]');
  if(row) row.innerHTML = p.cores.map(c => `<button class="chip${c===p.cor?' is-on':''}">${c}</button>`).join('');
  const desc = $('.acc__body'); if(desc && p.desc){
    desc.innerHTML = desc.innerHTML
      .replace(/(<h4>Detalhes do design:<\/h4>)[\s\S]*?(<br><br>)/, `$1\n        ${p.desc}\n        $2`)
      .replace(/WF\d{4}/, p.ref);
    const forro = $('[data-forro]', desc);
    if(forro) p.forro ? forro.innerHTML = `<b>Forro:</b> ${p.forro}.<br>` : forro.remove();
  }
  $('.gal__thumbs').innerHTML = p.img.map((src,i) => `<div class="ph grain ${p.ph}${i?'':' is-on'}"><img src="${src}" alt="${p.name} — foto ${i+1}"></div>`).join('');
  $('.gal__stage .ph').outerHTML = `<div class="ph grain shine ${p.ph}"><img src="${p.img[0]}" alt="${p.name}"></div>`;
  initIcons(price);
}

/* canonical, Open Graph e JSON-LD da peça aberta (a PDP é uma página só para os 5 SKUs) */
function seoProduto(id, p){
  const url = SITE + 'produto.html?p=' + id;
  const titulo = p.name.toLowerCase().replace(/(^|\s)\S/g, c => c.toUpperCase());
  const set = (sel, attr, val) => { const el = $(sel); if(el) el.setAttribute(attr, val); };
  set('link[rel="canonical"]', 'href', url);
  set('meta[property="og:url"]', 'content', url);
  set('meta[property="og:title"]', 'content', titulo + ' — Wolfie');
  set('meta[name="twitter:title"]', 'content', titulo + ' — Wolfie');
  set('meta[property="og:image"]', 'content', SITE + p.img[0]);
  set('meta[name="twitter:image"]', 'content', SITE + p.img[0]);
  set('meta[name="description"]', 'content', `${titulo} Wolfie por ${brl(p.varejo)} ou ${brl(p.atacado)} no atacado (12+ peças). ${p.desc.split('. ')[0]}.`);
  const lds = $$('script[type="application/ld+json"]');
  lds.forEach(s => {
    try{
      const d = JSON.parse(s.textContent);
      if(d['@type'] === 'Product'){
        Object.assign(d, {name:titulo, sku:p.ref, description:p.desc, image:p.img.map(i => SITE + i)});
        Object.assign(d.offers, {url, price:p.varejo.toFixed(2)});
      }
      if(d['@type'] === 'BreadcrumbList'){
        d.itemListElement[1].name = p.cat[0] + p.cat.slice(1).toLowerCase();
        d.itemListElement[2].name = titulo;
      }
      s.textContent = JSON.stringify(d);
    }catch{}
  });
}

/* ---------- 3. galeria + lente de zoom real (PDP) ---------- */
const ZOOM = 2.4;
function initGallery(){
  const stage = $('.gal__stage');
  if(!stage) return;
  const lens = $('.lens');
  const main = $('.gal__stage .ph');
  lens.innerHTML = '<div class="ph grain"></div>';
  const inner = $('.ph', lens);

  const syncLens = () => {
    inner.className = main.className.replace('hero__bg','');
    const im = $('img', main);
    inner.innerHTML = im ? `<img src="${im.src}" alt="">` : '';
  };
  syncLens();

  $$('.gal__thumbs .ph').forEach(t => t.addEventListener('click', () => {
    $$('.gal__thumbs .ph').forEach(x => x.classList.remove('is-on'));
    t.classList.add('is-on');
    main.className = 'ph grain shine ' + ([...t.classList].find(c => c.startsWith('g-')) || '');
    const im = $('img', t), mi = $('img', main);
    if(im){ if(mi) mi.src = im.src; else main.innerHTML = `<img src="${im.src}" alt="">`; }
    else if(mi) mi.remove();
    syncLens();
  }));

  stage.addEventListener('mousemove', e => {
    const r = stage.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    const lw = lens.offsetWidth / 2;
    // move a lupa e reposiciona a imagem ampliada para o ponto sob o cursor
    lens.style.left = (x - lw) + 'px';
    lens.style.top  = (y - lw) + 'px';
    inner.style.width  = r.width  * ZOOM + 'px';
    inner.style.height = r.height * ZOOM + 'px';
    inner.style.left   = -(x * ZOOM - lw) + 'px';
    inner.style.top    = -(y * ZOOM - lw) + 'px';
    lens.classList.add('is-on');
  });
  stage.addEventListener('mouseleave', () => lens.classList.remove('is-on'));
}

/* ---------- 3b. atmosfera: header, progresso, reveal, 2ª foto ---------- */
const ALT_PH = ['g-noir','g-sand','g-terra','g-stone','g-rose','g-olive','g-blue','g-peach','g-lagoon'];

function initAtmosphere(){
  /* header em vidro + barra de progresso de leitura */
  const header = $('.header');
  const bar = document.createElement('div');
  bar.className = 'progress';
  document.body.appendChild(bar);
  const onScroll = () => {
    const y = scrollY;
    header?.classList.toggle('is-stuck', y > 24);
    const h = document.documentElement.scrollHeight - innerHeight;
    bar.style.width = h > 0 ? (y / h * 100) + '%' : '0';
  };
  addEventListener('scroll', onScroll, {passive:true});
  onScroll();

  /* brilho diagonal + segunda foto nos cards */
  $$('.card__media .ph, .duo__card .ph, .fitness__hero .ph').forEach(p => p.classList.add('shine'));
  /* 2ª foto = mesmo produto em outro ângulo (aqui: mesma paleta espelhada).
     Com fotos reais, troque por <img> e o crossfade continua igual. */
  $$('.card__media').forEach(m => {
    if($('.ph--alt', m)) return;
    const base = $('.ph', m);
    if(!base) return;
    const el = document.createElement('div');
    el.className = `ph grain ph--alt ${[...base.classList].find(c => c.startsWith('g-')) || ''}`;
    const alt = base.dataset.alt || $('img', base)?.src;
    if(alt) el.innerHTML = `<img src="${alt}" alt="" loading="lazy">`;
    base.after(el);
  });

  /* reveal no scroll com stagger */
  $$('main > section, .wrap > section, section, .duo, .circles, .fitness, .perks, .footer__cols, .pdp, .acc, .cart')
    .forEach(el => el.classList.add('reveal'));
  $$('.grid, .circles, .duo, .footer__cols').forEach(el => el.classList.add('stagger'));

  const showAll = () => $$('.reveal, .stagger').forEach(el => el.classList.add('is-in'));

  if(!('IntersectionObserver' in window)){ showAll(); return; }   // fallback

  /* rootMargin generoso: revela um pouco antes de entrar na tela e sobrevive a scroll rápido */
  const io = new IntersectionObserver(es => es.forEach(e => {
    if(e.isIntersecting || e.intersectionRatio > 0){ e.target.classList.add('is-in'); io.unobserve(e.target); }
  }), {threshold:0, rootMargin:'220px 0px 220px'});
  $$('.reveal, .stagger').forEach(el => io.observe(el));

  /* o que já está na primeira dobra aparece de imediato */
  requestAnimationFrame(() => $$('.reveal, .stagger').forEach(el => {
    if(el.getBoundingClientRect().top < innerHeight * 1.1) el.classList.add('is-in');
  }));

  /* rede de segurança: ninguém fica invisível por bug de observer, print ou captura */
  addEventListener('beforeprint', showAll);
  const revelarVisiveis = () => $$('.reveal:not(.is-in), .stagger:not(.is-in)').forEach(el => {
    if(el.getBoundingClientRect().top < innerHeight * 1.5) el.classList.add('is-in');
  });
  addEventListener('resize', revelarVisiveis, {passive:true});
  addEventListener('load', revelarVisiveis);
  setTimeout(revelarVisiveis, 600);
  setTimeout(showAll, 1200);   // conteúdo invisível é pior que animação perdida
}

/* ---------- 4. seletores de tamanho/cor ---------- */
function initOptions(){
  $$('.opt__row').forEach(row => {
    row.addEventListener('click', e => {
      const chip = e.target.closest('.chip');
      if(!chip || chip.classList.contains('is-off')) return;
      $$('.chip', row).forEach(c => c.classList.remove('is-on'));
      chip.classList.add('is-on');
      const out = $(row.dataset.out);
      if(out) out.textContent = chip.dataset.value || chip.textContent.trim();
    });
  });
}

/* ---------- 5. tabela de medidas (padrão Sizebay) ---------- */
const MEASURES = {
  P:{Busto:'90 – 94 cm',  Cintura:'68 – 72 cm', Quadril:'96 – 100 cm'},
  M:{Busto:'98 – 102 cm', Cintura:'76 – 80 cm', Quadril:'104 – 108 cm'},
  G:{Busto:'106 – 110 cm',Cintura:'84 – 88 cm', Quadril:'112 – 116 cm'},
  GG:{Busto:'114 – 118 cm',Cintura:'92 – 96 cm', Quadril:'120 – 124 cm'}
};
function initSizes(){
  const box = $('#measures');
  if(!box) return;
  const paint = s => {
    box.innerHTML = Object.entries(MEASURES[s])
      .map(([k,v]) => `<div class="measure"><b>${k}</b><span>${v}</span></div>`).join('');
  };
  $$('.sizes-tabs button').forEach(b => b.addEventListener('click', () => {
    $$('.sizes-tabs button').forEach(x => x.classList.remove('is-on'));
    b.classList.add('is-on');
    paint(b.textContent.trim());
  }));
  paint('P');
}

/* ---------- 6. acordeões ---------- */
function initAcc(){
  $$('.acc__more').forEach(btn => btn.addEventListener('click', () => {
    const body = btn.previousElementSibling;
    const open = body.classList.toggle('is-open');
    btn.innerHTML = (open ? '−' : '+') + ' <span>' + (open ? 'Ver menos' : 'Ver mais') + '</span>';
  }));
}

/* ---------- 7. modais ---------- */
function initModals(){
  $$('[data-modal]').forEach(b => b.addEventListener('click', () => {
    $('#' + b.dataset.modal)?.classList.add('is-on');
  }));
  $$('.ov').forEach(ov => ov.addEventListener('click', e => {
    if(e.target === ov || e.target.closest('[data-close]')) ov.classList.remove('is-on');
  }));
  document.addEventListener('keydown', e => {
    if(e.key === 'Escape') $$('.ov.is-on').forEach(o => o.classList.remove('is-on'));
  });
  if(location.hash === '#medidas') setTimeout(() => $('#sizes')?.classList.add('is-on'), 400);
}

/* ---------- 8. frete: implementado em assets/js/frete.js ---------- */

/* ---------- 9. botões de compra ---------- */
function initBuy(){
  $$('[data-add]').forEach(b => b.addEventListener('click', e => {
    e.preventDefault();
    const size = $('.opt__row [data-size].is-on')?.textContent.trim() || 'M';
    const qty  = parseInt($('#qty')?.value || 1, 10);
    Cart.add(b.dataset.add, size, qty);
  }));
  $$('[data-buy]').forEach(b => b.addEventListener('click', e => {
    e.preventDefault();
    const size = $('.opt__row [data-size].is-on')?.textContent.trim() || 'M';
    const qty  = parseInt($('#qty')?.value || 1, 10);
    Cart.add(b.dataset.buy, size, qty);
    checkoutWhatsApp();
  }));
  /* qualquer botão "finalizar compra" abre o pedido no WhatsApp */
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-wpp-checkout]');
    if(!b) return;
    e.preventDefault(); checkoutWhatsApp();
  });
  const q = $('#qty');
  if(q){
    $('#qty-dec')?.addEventListener('click', () => q.value = Math.max(1, +q.value - 1));
    $('#qty-inc')?.addEventListener('click', () => q.value = +q.value + 1);
  }
}

/* ---------- 10. carrinho: render + barra de atacado ---------- */
function renderCart(){
  const list = $('#cart-list');
  if(!list) return;
  const items = Cart.read();

  list.innerHTML = items.length ? items.map((it, idx) => {
    const p = CATALOG[it.id], wholesale = Cart.pieces() >= META_ATACADO;
    return `<div class="cart-item">
      <div class="ph grain ${p.ph}">${p.img ? `<img src="${p.img[0]}" alt="">` : ""}</div>
      <div class="cart-item__i">
        <b>${p.name} – ${it.size} / ${corDo(it)}</b>
        <span>${it.qty}x</span>
        <em>${brl((wholesale ? p.atacado : p.varejo) * it.qty)}</em>
      </div>
      <button class="trash" data-rm="${idx}" aria-label="Remover" data-ic="trash"></button>
    </div>`;
  }).join('') : `<div class="cart-empty">Sua sacola está vazia.<br><a href="index.html" style="text-decoration:underline">Voltar às compras</a></div>`;

  initIcons(list);
  $$('[data-rm]', list).forEach(b => b.addEventListener('click', () => Cart.remove(+b.dataset.rm)));

  // barra de progresso do atacado
  const n = Cart.pieces(), falta = Math.max(0, META_ATACADO - n), pct = Math.min(100, n / META_ATACADO * 100);
  const w = $('#wholesale');
  if(w){
    w.classList.toggle('is-done', !falta && n > 0);
    $('#w-count').textContent = `${n}/${META_ATACADO}`;
    $('#w-now').textContent   = `${n} ${n === 1 ? 'peça' : 'peças'}`;
    $('#w-bar').style.width   = pct + '%';
    $('#w-txt').innerHTML = falta
      ? `Faltam <i>${falta} ${falta === 1 ? 'peça' : 'peças'}</i> para atacado`
      : `Preço de atacado liberado 🎉`;
    $('#w-sub').textContent = falta ? 'Adicione mais itens e economize!' : 'Todos os itens já estão com preço de fábrica.';
  }
  $$('[data-cart-total]').forEach(el => el.textContent = brl(Cart.total()));
}

/* ---------- 11. checkout ---------- */
function initCheckout(){
  const body = $('#ck-body');
  if(!body) return;

  // 1. tela "Carregando checkout..."
  setTimeout(() => {
    $('#ck-loading').style.display = 'none';
    body.classList.add('is-on');
    Toast.show('WOLFIE', 'Oiii Obrigada por escolher Wolfie 😍');
  }, 1800);

  // 2. resumo
  const items = Cart.read(), wholesale = Cart.pieces() >= META_ATACADO;
  const total = Cart.total();
  $('#ck-prods').innerHTML = items.map(it => {
    const p = CATALOG[it.id];
    return `<div class="ck-prod">
      <div class="ph grain ${p.ph}">${p.img ? `<img src="${p.img[0]}" alt="">` : ""}</div>
      <div><b>${p.name} · ${it.size} / ${corDo(it).toUpperCase()}</b>
      <em>${brl((wholesale ? p.atacado : p.varejo) * it.qty)}</em>
      <span>Qtd: ${it.qty}</span></div></div>`;
  }).join('') || '<p style="font-size:13px;color:var(--muted)">Nenhum item na sacola.</p>';
  $('#ck-count').textContent = `Produtos (${items.length})`;
  $('#ck-sub').textContent   = brl(total);
  $('#ck-tot').textContent   = brl(total);

  // 3. pessoa física / jurídica
  $$('.seg button').forEach(b => b.addEventListener('click', () => {
    $$('.seg button').forEach(x => x.classList.remove('is-on'));
    b.classList.add('is-on');
    const pj = b.dataset.type === 'pj';
    $('#doc-label').textContent = pj ? 'CNPJ' : 'CPF';
    $('#doc-input').placeholder = pj ? '00.000.000/0000-00' : '000.000.000-00';
    $('#name-label').textContent = pj ? 'Razão social' : 'Nome completo';
  }));

  // 4. contador da anotação
  const note = $('#ck-note');
  note?.addEventListener('input', () => $('#ck-cnt').textContent = `${note.value.length}/300 caracteres`);

  // 5. pop-up de cupom
  setTimeout(() => $('#pop-coupon')?.classList.add('is-on'), 7000);
  $('#apply-coupon')?.addEventListener('click', () => {
    $('#pop-coupon').classList.remove('is-on');
    $('#coupon-input').value = CUPOM.code;
    const novo = total * (1 - CUPOM.off);
    $('#ck-tot').textContent = brl(novo);
    $('#ck-disc').style.display = 'flex';
    $('#ck-disc span:last-child').textContent = '– ' + brl(total * CUPOM.off);
    Toast.show('Cupom aplicado', `${CUPOM.code} • 10% de desconto`);
  });
}

/* ---------- 11b. avaliações reais (seção some se REVIEWS estiver vazio) ---------- */
function initReviews(){
  const sec = $('#avaliacoes'), list = $('#reviews-list');
  if(!sec || !list || !REVIEWS.length) return;
  const esc = t => String(t).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  list.innerHTML = REVIEWS.map(r => `<article class="review">
    <div class="review__stars" aria-label="${r.nota} de 5 estrelas">${'★'.repeat(r.nota)}${'☆'.repeat(5 - r.nota)}</div>
    <p>${esc(r.texto)}</p>
    <b>${esc(r.nome)}</b><small>${esc(r.cidade || '')}${r.produto && CATALOG[r.produto] ? ' · ' + CATALOG[r.produto].name : ''}</small>
  </article>`).join('');
  sec.hidden = false;
}

/* ---------- 12. modal de política ao abrir o carrinho ---------- */
function initPolicy(){
  const m = $('#policy');
  if(!m || Cart.pieces() === 0) return;
  try{ if(sessionStorage.getItem('wolfie.policy')) return; sessionStorage.setItem('wolfie.policy','1'); }catch{}
  setTimeout(() => m.classList.add('is-on'), 700);
}

/* ---------- 12b. busca: leva ao catálogo com ?q= ---------- */
function initSearch(){
  $$('form.search').forEach(f => {
    const inp = $('input', f);
    const go = () => {
      const q = inp.value.trim();
      location.href = 'colecao.html' + (q ? '?q=' + encodeURIComponent(q) : '');
    };
    f.addEventListener('submit', e => { e.preventDefault(); go(); });
    $('button', f)?.addEventListener('click', e => { e.preventDefault(); go(); });
  });
}

/* ---------- 13. aba de cupom + balão de chat ---------- */
function initFloats(){
  $('.coupon-tab')?.addEventListener('click', e => {
    e.preventDefault();
    Toast.show('Cupom da loja', `Use ${CUPOM.code} e ganhe 10% — válido exceto promoções`);
  });
  const bubble = $('.chat-bubble');
  if(bubble) setTimeout(() => bubble.classList.add('is-on'), 4200);

  /* newsletter: sem backend de e-mail, o cadastro chega pelo WhatsApp */
  $$('[data-news-btn]').forEach(btn => {
    const inp = btn.parentElement.querySelector('[data-news]');
    const enviar = () => {
      const v = (inp?.value || '').trim();
      if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)){ Toast.show('E-mail inválido', 'Confira o endereço e tente de novo'); inp?.focus(); return; }
      const msg = `Olá, Wolfie! Quero receber as novidades e ofertas. Meu e-mail: ${v}`;
      track('generate_lead', {method:'newsletter'});
      open(`https://wa.me/${WHATSAPP}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener');
      Toast.show('Quase lá', 'Confirme o envio no WhatsApp para entrar na lista');
      inp.value = '';
    };
    btn.addEventListener('click', enviar);
    inp?.addEventListener('keydown', e => { if(e.key === 'Enter'){ e.preventDefault(); enviar(); } });
  });
}

/* ---------- boot ---------- */
document.addEventListener('DOMContentLoaded', () => {
  initIcons(); initAtmosphere();
  initDrawer(); initHero(); initPDP(); initGallery(); initOptions(); initSizes();
  initAcc(); initModals(); initBuy(); initFloats(); initSearch();
  Cart.paint(); renderCart(); initPolicy(); initCheckout(); initReviews();
});

window.WolfieCart = Cart;
window.WolfieCor = corDo;            // cor do item da sacola              // exposto para o frete.js e para debug
window.WolfieCatalog = CATALOG;        // preços e pesos
window.WOLFIE_META_ATACADO = META_ATACADO;
window.WolfieCheckout = checkoutWhatsApp; // pedido pelo WhatsApp
window.WolfieIcons = initIcons;        // injeta SVG em conteúdo criado depois
})();
