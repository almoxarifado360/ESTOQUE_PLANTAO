const API_URL = 'https://script.google.com/macros/s/AKfycbwZDLiYSGeuicSssCxnwYVk33UOw_mfVoY13pa-RK2lTCOF7QplEffFl1CXCZH4EZlGLA/exec';

const $ = (id) => document.getElementById(id);
let fotoBase64 = '';
let assinaturaBase64 = '';
let signatureCtx = null;
let drawing = false;
let signatureHasInk = false;
let ultimaRetiradaEnviada = null;
const WHATSAPP_DESTINO = '5521995886269';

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
    setStatus('Configure a URL do Web App no app.js.', 'error');
    return;
  }

  const callbackName = '__plantao_cb_' + Date.now();
  const script = document.createElement('script');
  const timeout = setTimeout(() => {
    cleanup();
    select.innerHTML = '<option value="">Não foi possível carregar os colaboradores</option>';
    setStatus('Não foi possível consultar os colaboradores. Verifique a implantação do Apps Script.', 'error');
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

    if (!lista.length) {
      setStatus('Nenhum colaborador ativo foi retornado pela planilha.', 'error');
    } else {
      setStatus('');
    }
  };

  script.src = API_URL + '?acao=colaboradores&callback=' + encodeURIComponent(callbackName) + '&_=' + Date.now();
  script.onerror = () => {
    cleanup();
    select.innerHTML = '<option value="">Erro ao consultar colaboradores</option>';
    setStatus('Erro ao conectar ao Apps Script.', 'error');
  };
  document.body.appendChild(script);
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
    input.value = value || '';
    form.appendChild(input);
  });

  document.body.appendChild(form);
  return form;
}

function prepararAvisoWhatsApp(registro, resposta) {
  const area = $('whatsappNotifyArea');
  const link = $('whatsappNotifyBtn');
  if (!area || !link || !registro) return;

  const linhas = [
    '🔔 *NOVA RETIRADA - ESTOQUE PLANTÃO 360*',
    '',
    '*Plantonista:* ' + (registro.plantonista || 'Não informado'),
    '*Lacre:* ' + (registro.lacre || 'Não informado'),
    '*Materiais retirados:* ' + (registro.retirada || 'Não informado'),
    '*Motivo:* ' + (registro.motivo || 'Não informado'),
    '*Data/hora:* ' + (resposta?.dataHora || 'Registrado agora'),
    '*Protocolo:* ' + (resposta?.id || 'Não informado'),
    '',
    'O registro foi realizado pelo aplicativo Estoque Plantão 360.'
  ];

  link.href = 'https://wa.me/' + WHATSAPP_DESTINO + '?text=' + encodeURIComponent(linhas.join('\n'));
  area.hidden = false;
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
      setStatus((event.data.mensagem || 'Retirada registrada com sucesso!') + (event.data.id ? ' ID: ' + event.data.id : ''), 'success');
      prepararAvisoWhatsApp(ultimaRetiradaEnviada, event.data);
      $('retiradaForm')?.reset();
      fotoBase64 = '';
      assinaturaBase64 = '';
      const preview = $('fotoPreview');
      if (preview) { preview.className = 'preview empty'; preview.textContent = 'A foto aparecerá aqui'; }
      const fotoBtn = $('fotoBtn');
      if (fotoBtn) fotoBtn.textContent = '📷 TIRAR FOTO';
      const canvas = $('signatureCanvas');
      if (canvas && signatureCtx) {
        const rect = canvas.getBoundingClientRect();
        signatureCtx.clearRect(0, 0, rect.width, rect.height);
        $('signatureHint').style.display = 'flex';
      }
    } else {
      setStatus(event.data.mensagem || 'Não foi possível registrar a retirada.', 'error');
    }
  });
}

function setupForm() {
  const form = $('retiradaForm');
  if (!form) return;

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const plantonista = $('plantonista')?.value.trim();
    const lacre = $('lacre')?.value.trim();
    const retirada = $('retirada')?.value.trim();
    const motivo = $('motivo')?.value.trim();

    if (!plantonista) return setStatus('Selecione o plantonista.', 'error');
    if (!lacre) return setStatus('Informe o número do lacre.', 'error');
    if (!retirada) return setStatus('Descreva o que foi retirado.', 'error');
    if (!motivo) return setStatus('Informe o motivo da retirada.', 'error');
    if (!fotoBase64) return setStatus('Tire a foto dos materiais retirados.', 'error');
    if (!signatureHasInk || !assinaturaBase64) return setStatus('Faça a assinatura para confirmar a retirada.', 'error');

    ultimaRetiradaEnviada = { plantonista, lacre, retirada, motivo };
    const whatsappArea = $('whatsappNotifyArea');
    if (whatsappArea) whatsappArea.hidden = true;

    const btn = $('submitBtn');
    btn.disabled = true;
    btn.textContent = '⏳ ENVIANDO...';
    setStatus('Registrando retirada...', 'loading');

    const formPost = makePostMessageForm({
      plantonista,
      lacre,
      retirada,
      motivo,
      fotoBase64,
      assinaturaBase64
    });
    formPost.submit();
    setTimeout(() => formPost.remove(), 3000);
  });
}

function init() {
  carregarColaboradores();
  setupCamera();
  setupSignature();
  setupPostMessageListener();
  setupForm();
}

document.addEventListener('DOMContentLoaded', init);
