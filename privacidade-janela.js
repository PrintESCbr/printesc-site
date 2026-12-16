// Abre a política de privacidade numa janela, sem sair da página.
// Qualquer link para /privacidade passa a abrir a janela; sem JavaScript, o link continua levando à página.
(function () {
  var css = '' +
    '.pv-dlg{width:min(860px,calc(100vw - 32px));max-height:min(86vh,900px);padding:0;border:0;border-radius:22px;background:#F5F7FB;color:#0A1F44;box-shadow:0 40px 100px -20px rgba(3,7,15,.6);overflow:hidden;font-family:"Inter Tight",-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;opacity:0;transform:translateY(12px) scale(.98);transition:opacity 220ms cubic-bezier(0.23,1,0.32,1),transform 220ms cubic-bezier(0.23,1,0.32,1)}' +
    '.pv-dlg[open]{display:flex;flex-direction:column}' +
    '.pv-dlg.pv-on{opacity:1;transform:none}' +
    '.pv-dlg::backdrop{background:rgba(3,7,15,.55);backdrop-filter:blur(4px);-webkit-backdrop-filter:blur(4px)}' +
    '.pv-top{flex:none;display:flex;align-items:center;justify-content:space-between;gap:16px;padding:14px 14px 14px 28px;background:#FFFFFF;border-bottom:1px solid #E1E7F0}' +
    '.pv-top b{font-size:17px;letter-spacing:-0.01em}' +
    '.pv-x{width:44px;height:44px;border:0;border-radius:12px;background:transparent;color:#0A1F44;display:grid;place-items:center;cursor:pointer;transition:background-color 160ms ease}' +
    '.pv-x:hover{background:#EEF2F8}' +
    '.pv-x:focus-visible{outline:2px solid #2563EB;outline-offset:2px}' +
    '.pv-body:focus{outline:none}' +
    '.pv-body{flex:1;overflow-y:auto;overscroll-behavior:contain;padding:8px 36px 40px;font-size:16px;line-height:1.65}' +
    '.pv-body h1{margin:24px 0 0;font-size:34px;line-height:1.1;letter-spacing:-0.035em}' +
    '.pv-body .up{margin:8px 0 0;color:#5A6E8A;font-size:14px}' +
    '.pv-body h2{margin:34px 0 0;font-size:18px;line-height:1.3;scroll-margin-top:16px}' +
    '.pv-body p{margin:12px 0 0;color:#33465F;text-align:justify}' +
    '.pv-body p b{color:#0A1F44}' +
    '.pv-body a{color:#0A1F44;font-weight:600}' +
    '.pv-body .toc{margin-top:24px;padding:18px 22px;border-radius:14px;background:#FFFFFF;box-shadow:0 0 0 1px #E1E7F0}' +
    '.pv-body .toc-t{margin:0;font-weight:700;text-align:left}' +
    '.pv-body .toc ol{margin:10px 0 0;padding-left:22px;columns:2;column-gap:32px;font-size:14px}' +
    '.pv-body .toc li{break-inside:avoid;padding:2px 0;color:#5A6E8A}' +
    '.pv-body .toc a{font-weight:500;text-decoration:none}' +
    '.pv-load{padding:40px 0;color:#5A6E8A}' +
    '@media (max-width:700px){.pv-dlg{width:100vw;max-width:100vw;height:100dvh;max-height:100dvh;margin:0;border-radius:0}.pv-top{padding-left:20px}.pv-body{padding:4px 20px 32px}.pv-body h1{font-size:28px}.pv-body p{text-align:left}.pv-body .toc ol{columns:1}.pv-body .toc a{display:inline-flex;align-items:center;min-height:40px}}' +
    '@media (prefers-reduced-motion:reduce){.pv-dlg{transition:none}}';
  var dlg, body, cache;

  function montar() {
    if (dlg) return;
    var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
    dlg = document.createElement('dialog');
    dlg.className = 'pv-dlg';
    dlg.setAttribute('aria-labelledby', 'pv-t');
    dlg.innerHTML = '<div class="pv-top"><b id="pv-t">Política de Privacidade</b><button class="pv-x" type="button" aria-label="Fechar"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div><div class="pv-body" tabindex="0"><p class="pv-load">Carregando…</p></div>';
    document.body.appendChild(dlg);
    body = dlg.querySelector('.pv-body');
    dlg.querySelector('.pv-x').addEventListener('click', fechar);
    dlg.addEventListener('click', function (e) { if (e.target === dlg) fechar(); });
    dlg.addEventListener('cancel', function (e) { e.preventDefault(); fechar(); });
    body.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('a[href^="#"]');
      if (!a) return;
      var alvo = body.querySelector(a.getAttribute('href'));
      if (alvo) { e.preventDefault(); alvo.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
    });
  }

  function carregar() {
    if (cache) { body.innerHTML = cache; return Promise.resolve(); }
    return fetch('/privacidade', { credentials: 'same-origin' })
      .then(function (r) { if (!r.ok) throw 0; return r.text(); })
      .then(function (html) {
        var doc = new DOMParser().parseFromString(html, 'text/html');
        var art = doc.querySelector('article');
        if (!art) throw 0;
        var t = art.querySelector('h1'); if (t) t.remove();
        cache = art.innerHTML;
        body.innerHTML = cache;
      });
  }

  function abrir(link) {
    montar();
    if (typeof dlg.showModal !== 'function') { location.href = link.href; return; }
    body.scrollTop = 0;
    dlg.showModal();
    body.focus({ preventScroll: true });
    requestAnimationFrame(function () { dlg.classList.add('pv-on'); });
    carregar().catch(function () { fechar(); location.href = link.href; });
  }

  function fechar() {
    if (!dlg || !dlg.open) return;
    dlg.classList.remove('pv-on');
    setTimeout(function () { dlg.close(); }, 180);
  }

  document.addEventListener('click', function (e) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var a = e.target.closest && e.target.closest('a[href="/privacidade"]');
    if (!a) return;
    e.preventDefault();
    abrir(a);
  });
})();
