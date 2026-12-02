const API_URL = 'https://script.google.com/macros/s/AKfycbwZDLiYSGeuicSssCxnwYVk33UOw_mfVoY13pa-RK2lTCOF7QplEffFl1CXCZH4EZlGLA/exec';
const STOCK_API_URL = 'https://script.google.com/macros/s/AKfycbyxONwGIp_U8GnygyDBLEL6-UzfzXmeL31UzQ_QrKGis6h0h62h9T1j1IhHi0xEIZm2Yg/exec';

const $ = (id) => document.getElementById(id);
let fotoBase64 = '';
let assinaturaBase64 = '';
let signatureCtx = null;
let drawing = false;
let signatureHasInk = false;
let selectedProduct = null;
let selectedItems = [];
let searchTimer = null;
let searchSequence = 0;
let requestId = '';

function setStatus(message, type = '') {
  const el = $('status');
  if (!el) return;
  el.textContent = message || '';
  el.className = 'status' + (type ? ' ' + type : '');
}

function normalizarColaborador(item) {
  if (typeof item === 'string') return { nome: item };
  return {
    nome: item?.nome || item?.NOME || item?.name || item?.Nome || item?.colaborador || item?.COLABORADOR || '',
    codigo: item?.codigo || item?.CODIGO || '',
    empresa: item?.empresa || item?.EMPRESA || '',
    funcao: item?.funcao || item?.FUNCAO || item?.['FUNÇÃO'] || ''
  };
}

function carregarColaboradores() {
  const select = $('plantonista');
  if (!select) return;
  select.innerHTML = '<option value="">Carregando colaboradores...</option>';

  if (!API_URL || API_URL.includes('COLE_AQUI')) {
    select.innerHTML = '<option value="">Configure a URL do Apps Script</option>';
    setStatus('Configure a URL do Web App do Plantão no app.js.', 'error');
    return;
  }

  const callbackName = '__plantao_cb_' + Date.now();
  const script = document.createElement('script');
  const timeout = setTimeout(() => {
    cleanup();
    select.innerHTML = '<option value="">Não foi possível carregar os colaboradores</option>';
    setStatus('Não foi possível consultar os colaboradores. Verifique a implantação do Apps Script do Plantão.', 'error');
  }, 15000);

  function cleanup() {
    clearTimeout(timeout);
    try { delete window[callbackName]; } catch (_) { window[callbackName] = undefined; }
    script.remove();
  }

  window[callbackName] = (data) => {
    cleanup();
    const lista = Array.isArray(data) ? data : (Array.isArray(data?.colaboradores) ? data.colaboradores : []);
    select.innerHTML = '<option value="">Selecione o colaborador</option>';
    lista.map(normalizarColaborador)
      .filter(c => c.nome)
      .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
      .forEach(c => {
        const opt = document.createElement('option');
        opt.value = c.nome;
        opt.textContent = c.nome;
        select.appendChild(opt);
      });

    if (!lista.length) setStatus('Nenhum colaborador ativo foi retornado pela planilha.', 'error');
    else setStatus('');
  };

  script.src = API_URL + '?acao=colaboradores&callback=' + encodeURIComponent(callbackName) + '&_=' + Date.now();
  script.onerror = () => {
    cleanup();
    select.innerHTML = '<option value="">Erro ao consultar colaboradores</option>';
    setStatus('Erro ao conectar ao Apps Script do Plantão.', 'error');
  };
  document.body.appendChild(script);
}

function buscarProdutos(query) {
  const term = String(query || '').trim();
  const results = $('productResults');
  if (!results) return;
  results.innerHTML = '';
  if (term.length < 2) {
    results.classList.remove('show');
    return;
  }

  const seq = ++searchSequence;
  const callbackName = '__estoque_produtos_' + Date.now() + '_' + seq;
  const script = document.createElement('script');
  let finished = false;
  const timeout = setTimeout(() => {
    if (finished || seq !== searchSequence) return;
    finished = true;
    cleanup();
    mostrarMensagemResultados('A consulta demorou. Tente pesquisar novamente.', true);
  }, 12000);

  function cleanup() {
    clearTimeout(timeout);
    try { delete window[callbackName]; } catch (_) { window[callbackName] = undefined; }
    script.remove();
  }

  window[callbackName] = (data) => {
    if (finished) return;
    finished = true;
    cleanup();
    if (seq !== searchSequence) return;
    if (!data || data.ok !== true || !Array.isArray(data.products)) {
      mostrarMensagemResultados(data?.error || 'Não foi possível consultar o cadastro de estoque.', true);
      return;
    }
    renderizarResultados(data.products);
  };

  script.onerror = () => {
    if (finished) return;
    finished = true;
    cleanup();
    if (seq === searchSequence) mostrarMensagemResultados('Falha ao conectar à API do Estoque 360.', true);
  };
  script.src = STOCK_API_URL + '?action=products&q=' + encodeURIComponent(term) + '&callback=' + encodeURIComponent(callbackName) + '&_=' + Date.now();
  document.body.appendChild(script);
}

function mostrarMensagemResultados(message, erro = false) {
  const box = $('productResults');
  box.innerHTML = '';
  const div = document.createElement('div');
  div.className = 'items-empty';
  div.textContent = message;
  if (erro) div.style.color = '#a52b2b';
  box.appendChild(div);
  box.classList.add('show');
}

function renderizarResultados(products) {
  const box = $('productResults');
  box.innerHTML = '';
  if (!products.length) {
    mostrarMensagemResultados('Nenhum material encontrado no cadastro oficial. Confira o código ou a descrição.');
    return;
  }
  products.forEach(product => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'product-result';
    const stock = Number(product.stock) || 0;
    button.disabled = stock <= 0;
    const title = document.createElement('strong');
    title.textContent = `${product.code || ''} — ${product.description || ''}`;
    const detail = document.createElement('span');
    detail.textContent = `Marca: ${product.brand || '—'} | Saldo: ${formatNumber(stock)} ${product.unit || 'UN'}${stock <= 0 ? ' | SEM ESTOQUE' : ''}`;
    button.append(title, detail);
    if (stock > 0) button.addEventListener('click', () => selecionarProduto(product));
    box.appendChild(button);
  });
  box.classList.add('show');
}

function selecionarProduto(product) {
  selectedProduct = {
    code: String(product.code || '').trim(),
    description: String(product.description || '').trim(),
    stock: Number(product.stock) || 0,
    unit: String(product.unit || 'Unidade (UN)').trim()
  };
  $('selectedProductInfo').textContent = `${selectedProduct.code} — ${selectedProduct.description} | Saldo disponível na consulta: ${formatNumber(selectedProduct.stock)} ${selectedProduct.unit}`;
  $('addProductBtn').disabled = selectedProduct.stock <= 0;
  $('productResults').classList.remove('show');
  $('productSearch').value = `${selectedProduct.code} — ${selectedProduct.description}`;
  $('productQty').value = '1';
}

function adicionarProduto() {
  if (!selectedProduct) return setStatus('Pesquise e selecione um material antes de adicionar.', 'error');
  const qty = Number($('productQty').value);
  if (!Number.isFinite(qty) || qty <= 0) return setStatus('Informe uma quantidade válida para o material.', 'error');
  if (qty > selectedProduct.stock) return setStatus(`Quantidade maior que o saldo consultado de ${formatNumber(selectedProduct.stock)} ${selectedProduct.unit}.`, 'error');

  const key = normalizarCodigo(selectedProduct.code);
  const existing = selectedItems.find(item => normalizarCodigo(item.code) === key);
  if (existing) {
    const total = existing.qty + qty;
    if (total > existing.stock) return setStatus(`A quantidade total de ${existing.code} ultrapassa o saldo consultado.`, 'error');
    existing.qty = total;
  } else {
    if (selectedItems.length >= 20) return setStatus('O limite é de 20 materiais por retirada.', 'error');
    selectedItems.push({...selectedProduct, qty});
  }

  selectedProduct = null;
  $('productSearch').value = '';
  $('productQty').value = '1';
  $('selectedProductInfo').textContent = 'Pesquise e selecione outro material, se necessário.';
  $('addProductBtn').disabled = true;
  $('productResults').classList.remove('show');
  setStatus('Material adicionado à retirada.');
  renderizarItensSelecionados();
}

function removerProduto(code) {
  selectedItems = selectedItems.filter(item => normalizarCodigo(item.code) !== normalizarCodigo(code));
  renderizarItensSelecionados();
}

function alterarQuantidade(code, rawValue, inputElement) {
  const item = selectedItems.find(x => normalizarCodigo(x.code) === normalizarCodigo(code));
  if (!item) return;
  const qty = Number(rawValue);
  if (!Number.isFinite(qty) || qty <= 0) {
    inputElement.setCustomValidity('Informe uma quantidade maior que zero.');
    inputElement.reportValidity();
    inputElement.value = String(item.qty);
    inputElement.setCustomValidity('');
    return;
  }
  if (qty > item.stock) {
    inputElement.setCustomValidity(`O saldo consultado é ${formatNumber(item.stock)} ${item.unit}.`);
    inputElement.reportValidity();
    inputElement.value = String(item.qty);
    inputElement.setCustomValidity('');
    return;
  }
  item.qty = qty;
  $('itemCount').textContent = `${selectedItems.length}/20`;
}

function renderizarItensSelecionados() {
  const box = $('selectedItems');
  box.innerHTML = '';
  $('itemCount').textContent = `${selectedItems.length}/20`;
  if (!selectedItems.length) {
    const empty = document.createElement('div');
    empty.className = 'items-empty';
    empty.textContent = 'Nenhum material adicionado.';
    box.appendChild(empty);
    return;
  }
  selectedItems.forEach(item => {
    const row = document.createElement('div');
    row.className = 'selected-item';
    const main = document.createElement('div');
    main.className = 'selected-item-main';
    const code = document.createElement('strong');
    code.textContent = item.code;
    const desc = document.createElement('span');
    desc.textContent = item.description;
    const stock = document.createElement('small');
    stock.textContent = `Saldo consultado: ${formatNumber(item.stock)} ${item.unit}`;
    main.append(code, desc, stock);

    const qty = document.createElement('input');
    qty.type = 'number';
    qty.min = '0.001';
    qty.step = '0.001';
    qty.value = String(item.qty);
    qty.setAttribute('aria-label', `Quantidade de ${item.code}`);
    qty.addEventListener('change', () => alterarQuantidade(item.code, qty.value, qty));

    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'remove-item-btn';
    remove.textContent = '×';
    remove.setAttribute('aria-label', `Remover ${item.code}`);
    remove.addEventListener('click', () => removerProduto(item.code));
    row.append(main, qty, remove);
    box.appendChild(row);
  });
}

function normalizarCodigo(value) {
  return String(value || '').trim().toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}
function formatNumber(value) {
  return new Intl.NumberFormat('pt-BR', {maximumFractionDigits: 3}).format(Number(value) || 0);
}
function obterProtocolo() {
  if (!requestId) {
    const random = Math.random().toString(36).slice(2, 9).toUpperCase();
    requestId = `PLT-${Date.now()}-${random}`;
  }
  return requestId;
}

function resizeImage(file, maxSize = 1280, quality = 0.82) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        let w = img.naturalWidth;
        let h = img.naturalHeight;
        const scale = Math.min(1, maxSize / Math.max(w, h));
        w = Math.round(w * scale);
        h = Math.round(h * scale);
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = reject;
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

function setupCamera() {
  const input = $('fotoInput');
  const btn = $('fotoBtn');
  const preview = $('fotoPreview');
  if (!input || !btn) return;

  btn.addEventListener('click', () => input.click());
  input.addEventListener('change', async () => {
    const file = input.files?.[0];
    if (!file) return;
    try {
      btn.disabled = true;
      btn.textContent = '⏳ PROCESSANDO FOTO...';
      fotoBase64 = await resizeImage(file);
      preview.classList.remove('empty');
      preview.innerHTML = '<img alt="Prévia da foto da retirada">';
      preview.querySelector('img').src = fotoBase64;
      btn.disabled = false;
      btn.textContent = '📷 TIRAR NOVA FOTO';
    } catch (err) {
      btn.disabled = false;
      btn.textContent = '📷 TIRAR FOTO';
      setStatus('Não foi possível processar a foto.', 'error');
    }
  });
}

function setupSignature() {
  const canvas = $('signatureCanvas');
  const hint = $('signatureHint');
  const clear = $('clearSignature');
  if (!canvas) return;

  function fitCanvas() {
    const rect = canvas.getBoundingClientRect();
    const ratio = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    canvas.width = Math.round(rect.width * ratio);
    canvas.height = Math.round(rect.height * ratio);
    signatureCtx = canvas.getContext('2d');
    signatureCtx.setTransform(ratio, 0, 0, ratio, 0, 0);
    signatureCtx.lineWidth = 2.4;
    signatureCtx.lineCap = 'round';
    signatureCtx.lineJoin = 'round';
    signatureCtx.strokeStyle = '#123a73';
    signatureHasInk = false;
    assinaturaBase64 = '';
    if (hint) hint.style.display = 'flex';
  }

  function point(e) {
    const rect = canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    drawing = true;
    canvas.setPointerCapture?.(e.pointerId);
    const p = point(e);
    signatureCtx.beginPath();
    signatureCtx.moveTo(p.x, p.y);
    signatureHasInk = true;
    if (hint) hint.style.display = 'none';
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!drawing) return;
    e.preventDefault();
    const p = point(e);
    signatureCtx.lineTo(p.x, p.y);
    signatureCtx.stroke();
  });

  const stop = () => {
    if (!drawing) return;
    drawing = false;
    assinaturaBase64 = canvas.toDataURL('image/png');
  };
  canvas.addEventListener('pointerup', stop);
  canvas.addEventListener('pointercancel', stop);
  canvas.addEventListener('pointerleave', stop);

  clear?.addEventListener('click', () => {
    const rect = canvas.getBoundingClientRect();
    signatureCtx.clearRect(0, 0, rect.width, rect.height);
    assinaturaBase64 = '';
    signatureHasInk = false;
    if (hint) hint.style.display = 'flex';
  });

  window.addEventListener('resize', () => {
    if (!signatureHasInk) fitCanvas();
  });
  requestAnimationFrame(fitCanvas);
}

function makePostMessageForm(payload) {
  const form = document.createElement('form');
  form.method = 'POST';
  form.action = API_URL;
  form.target = 'plantao_submit_frame';
  form.style.display = 'none';

  Object.entries(payload).forEach(([key, value]) => {
    const input = document.createElement('input');
    input.type = 'hidden';
    input.name = key;
    input.value = value == null ? '' : String(value);
    form.appendChild(input);
  });

  document.body.appendChild(form);
  return form;
}

function limparFormularioAposSucesso() {
  $('retiradaForm')?.reset();
  fotoBase64 = '';
  assinaturaBase64 = '';
  selectedProduct = null;
  selectedItems = [];
  requestId = '';
  const preview = $('fotoPreview');
  if (preview) { preview.className = 'preview empty'; preview.textContent = 'A foto aparecerá aqui'; }
  const fotoBtn = $('fotoBtn');
  if (fotoBtn) fotoBtn.textContent = '📷 TIRAR FOTO';
  $('selectedProductInfo').textContent = 'Pesquise e selecione um material para adicioná-lo à retirada.';
  $('productResults').innerHTML = '';
  $('productResults').classList.remove('show');
  $('addProductBtn').disabled = true;
  renderizarItensSelecionados();
  const canvas = $('signatureCanvas');
  if (canvas && signatureCtx) {
    const rect = canvas.getBoundingClientRect();
    signatureCtx.clearRect(0, 0, rect.width, rect.height);
    signatureHasInk = false;
    $('signatureHint').style.display = 'flex';
  }
}

function setupPostMessageListener() {
  window.addEventListener('message', (event) => {
    if (!event.data || event.data.source !== 'ESTOQUE_PLANTAO') return;
    const btn = $('submitBtn');
    if (btn) {
      btn.disabled = false;
      btn.textContent = '✓  REGISTRAR RETIRADA';
    }
    if (event.data.success) {
      setStatus((event.data.mensagem || 'Retirada registrada com sucesso!') + (event.data.id ? ' Protocolo: ' + event.data.id : '') + ' Estoque atualizado.', 'success');
      limparFormularioAposSucesso();
      window.scrollTo({top:0,behavior:'smooth'});
    } else {
      setStatus(event.data.mensagem || 'Não foi possível concluir a retirada. O estoque não foi confirmado.', 'error');
    }
  });
}

function setupProductSearch() {
  $('productSearch').addEventListener('input', () => {
    selectedProduct = null;
    $('addProductBtn').disabled = true;
    $('selectedProductInfo').textContent = 'Selecione um material na lista de resultados.';
    clearTimeout(searchTimer);
    const query = $('productSearch').value.trim();
    if (query.length < 2) {
      $('productResults').classList.remove('show');
      $('productResults').innerHTML = '';
      return;
    }
    $('productResults').innerHTML = '';
    const wait = document.createElement('div');
    wait.className = 'items-empty';
    wait.textContent = 'Pesquisando no estoque oficial...';
    $('productResults').appendChild(wait);
    $('productResults').classList.add('show');
    searchTimer = setTimeout(() => buscarProdutos(query), 300);
  });
  $('addProductBtn').addEventListener('click', adicionarProduto);
}

function setupForm() {
  const form = $('retiradaForm');
  if (!form) return;

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const plantonista = $('plantonista')?.value.trim();
    const lacre = $('lacre')?.value.trim();
    const motivo = $('motivo')?.value.trim();

    if (!plantonista) return setStatus('Selecione o plantonista.', 'error');
    if (!lacre) return setStatus('Informe o número do lacre.', 'error');
    if (!selectedItems.length) return setStatus('Adicione pelo menos um material pelo código interno.', 'error');
    if (selectedItems.length > 20) return setStatus('O limite é de 20 materiais por retirada.', 'error');
    if (!motivo) return setStatus('Informe o motivo da retirada.', 'error');
    if (!fotoBase64) return setStatus('Tire a foto dos materiais retirados.', 'error');
    if (!signatureHasInk || !assinaturaBase64) return setStatus('Faça a assinatura para confirmar a retirada.', 'error');

    const btn = $('submitBtn');
    btn.disabled = true;
    btn.textContent = '⏳ ENVIANDO E DANDO BAIXA...';
    setStatus('Registrando a retirada e atualizando o estoque oficial...', 'loading');

    const resumo = selectedItems.map(item => `${item.code} — ${item.description} | ${formatNumber(item.qty)} ${item.unit}`).join('\n');
    const formPost = makePostMessageForm({
      requestId: obterProtocolo(),
      plantonista,
      lacre,
      retirada: resumo,
      motivo,
      itens: JSON.stringify(selectedItems.map(item => ({code:item.code, description:item.description, qty:item.qty, unit:item.unit}))),
      fotoBase64,
      assinaturaBase64
    });
    formPost.submit();
    setTimeout(() => formPost.remove(), 15000);
  });
}

function init() {
  carregarColaboradores();
  setupCamera();
  setupSignature();
  setupProductSearch();
  setupPostMessageListener();
  setupForm();
  renderizarItensSelecionados();
}

document.addEventListener('DOMContentLoaded', init);
