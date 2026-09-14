/*
 * ESTOQUE - PLANTÃO | Frontend GitHub Pages
 * COLE A URL DO SEU WEB APP DO GOOGLE APPS SCRIPT ABAIXO.
 */
const API_URL = 'COLE_AQUI_A_URL_DO_WEB_APP_DO_APPS_SCRIPT';

const $ = (id) => document.getElementById(id);
let fotoBase64 = '';
let signatureDirty = false;

document.addEventListener('DOMContentLoaded', () => {
  carregarColaboradores();
  setupFoto();
  setupAssinatura();
  $('retiradaForm').addEventListener('submit', registrar);
});

function setStatus(msg, type='') {
  const el = $('status');
  el.textContent = msg || '';
  el.className = 'status' + (type ? ' ' + type : '');
}

function apiConfigurada() {
  return API_URL && API_URL.startsWith('https://script.google.com/macros/s/');
}

function carregarColaboradores() {
  const select = $('plantonista');
  if (!apiConfigurada()) {
    select.innerHTML = '<option value="">Configure a URL do Apps Script</option>';
    setStatus('Falta configurar a URL do Web App no arquivo app.js.', 'error');
    return;
  }
  const callback = 'cbColaboradores_' + Date.now();
  const script = document.createElement('script');
  window[callback] = (res) => {
    try {
      const lista = Array.isArray(res) ? res : (res.colaboradores || []);
      select.innerHTML = '<option value="">Selecione o colaborador</option>';
      lista.filter(Boolean).sort((a,b)=>String(a).localeCompare(String(b),'pt-BR')).forEach(nome => {
        const opt = document.createElement('option');
        opt.value = String(nome);
        opt.textContent = String(nome);
        select.appendChild(opt);
      });
      if (!lista.length) select.innerHTML = '<option value="">Nenhum colaborador ativo</option>';
    } catch(e) {
      select.innerHTML = '<option value="">Erro ao carregar colaboradores</option>';
    }
    cleanup();
  };
  const cleanup = () => {
    try { delete window[callback]; script.remove(); } catch(e){}
  };
  script.src = API_URL + '?acao=colaboradores&callback=' + encodeURIComponent(callback);
  script.onerror = () => { cleanup(); select.innerHTML = '<option value="">Erro de conexão</option>'; setStatus('Não foi possível carregar os colaboradores.', 'error'); };
  document.body.appendChild(script);
}

function setupFoto() {
  $('fotoBtn').addEventListener('click', () => $('fotoInput').click());
  $('fotoInput').addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    try {
      fotoBase64 = await redimensionarImagem(file, 1280, .82);
      $('fotoPreview').classList.remove('empty');
      $('fotoPreview').innerHTML = '<img src="' + fotoBase64 + '" alt="Foto da retirada">';
      $('fotoBtn').textContent = '📷  TIRAR NOVA FOTO';
    } catch(err) {
      setStatus('Não foi possível preparar a foto.', 'error');
    }
  });
}

function redimensionarImagem(file, max, quality) {
  return new Promise((resolve,reject)=>{
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = () => {
      const img = new Image();
      img.onerror = reject;
      img.onload = () => {
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img,0,0,canvas.width,canvas.height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

function setupAssinatura() {
  const canvas = $('signatureCanvas');
  const ctx = canvas.getContext('2d');
  function resize() {
    const ratio = Math.max(window.devicePixelRatio || 1, 1);
    const rect = canvas.getBoundingClientRect();
    const old = signatureDirty ? canvas.toDataURL() : null;
    canvas.width = Math.round(rect.width * ratio);
    canvas.height = Math.round(rect.height * ratio);
    ctx.setTransform(ratio,0,0,ratio,0,0);
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#123f72';
    if (old) {
      const img = new Image();
      img.onload = () => ctx.drawImage(img,0,0,rect.width,rect.height);
      img.src = old;
    }
  }
  resize();
  window.addEventListener('resize', () => { if (!signatureDirty) resize(); });
  let drawing = false;
  function point(e) {
    const r = canvas.getBoundingClientRect();
    return {x:e.clientX-r.left,y:e.clientY-r.top};
  }
  canvas.addEventListener('pointerdown', e => { e.preventDefault(); drawing=true; canvas.setPointerCapture(e.pointerId); const p=point(e); ctx.beginPath(); ctx.moveTo(p.x,p.y); signatureDirty=true; $('signatureHint').style.display='none'; });
  canvas.addEventListener('pointermove', e => { if(!drawing)return; e.preventDefault(); const p=point(e); ctx.lineTo(p.x,p.y); ctx.stroke(); });
  canvas.addEventListener('pointerup', e => { drawing=false; });
  canvas.addEventListener('pointercancel', e => { drawing=false; });
  $('clearSignature').addEventListener('click', () => { ctx.clearRect(0,0,canvas.clientWidth,canvas.clientHeight); signatureDirty=false; $('signatureHint').style.display='grid'; });
  window._signatureData = () => signatureDirty ? canvas.toDataURL('image/png') : '';
}

function registrar(e) {
  e.preventDefault();
  if (!apiConfigurada()) return setStatus('Configure primeiro a URL do Web App do Apps Script.', 'error');
  const plantonista = $('plantonista').value.trim();
  const lacre = $('lacre').value.trim();
  const retirada = $('retirada').value.trim();
  const motivo = $('motivo').value.trim();
  const assinaturaBase64 = window._signatureData ? window._signatureData() : '';
  if (!plantonista) return setStatus('Selecione o plantonista.', 'error');
  if (!lacre) return setStatus('Informe o número do lacre.', 'error');
  if (!retirada) return setStatus('Descreva o que foi retirado.', 'error');
  if (!motivo) return setStatus('Informe o motivo da retirada.', 'error');
  if (!fotoBase64) return setStatus('Tire a foto dos materiais retirados.', 'error');
  if (!assinaturaBase64) return setStatus('Faça a assinatura para confirmar a retirada.', 'error');

  const btn = $('submitBtn');
  btn.disabled = true;
  btn.textContent = '⏳  REGISTRANDO...';
  setStatus('Enviando registro...', '');

  // Form POST para iframe oculto: funciona no GitHub Pages sem depender de CORS.
  const iframe = document.createElement('iframe');
  iframe.name = 'plantaoSubmit_' + Date.now();
  iframe.style.display = 'none';
  document.body.appendChild(iframe);
  const form = document.createElement('form');
  form.method = 'POST';
  form.action = API_URL;
  form.target = iframe.name;
  form.style.display = 'none';
  const dados = {plantonista,lacre,retirada,motivo,fotoBase64,assinaturaBase64};
  Object.entries(dados).forEach(([name,value]) => {
    const input = document.createElement('input');
    input.type = 'hidden'; input.name = name; input.value = value;
    form.appendChild(input);
  });
  document.body.appendChild(form);
  let finalizado = false;
  const concluir = (ok) => {
    if (finalizado) return; finalizado=true;
    setTimeout(()=>{iframe.remove();form.remove();},500);
    btn.disabled=false; btn.textContent='✓  REGISTRAR RETIRADA';
    if (ok) {
      setStatus('Retirada enviada. Aguarde alguns segundos para concluir o registro.', 'ok');
      $('retiradaForm').reset(); fotoBase64=''; signatureDirty=false;
      $('fotoPreview').className='preview empty'; $('fotoPreview').textContent='A foto aparecerá aqui'; $('fotoBtn').textContent='📷  TIRAR FOTO';
      const c=$('signatureCanvas'),x=c.getContext('2d');x.clearRect(0,0,c.clientWidth,c.clientHeight);$('signatureHint').style.display='grid';
    }
  };
  // Navegador não expõe a resposta do iframe; usamos onload + pequeno atraso.
  iframe.onload = () => { if (!finalizado) setTimeout(()=>concluir(true),900); };
  form.submit();
  setTimeout(()=>concluir(true),7000);
}
