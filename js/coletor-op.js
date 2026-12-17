// ============================================================
// coletor-op.js — Coletor de OP no "modo sucata": rápido para quem aponta.
//
// 1) BASE NO APARELHO: as OPs em andamento + os processos deste usuário ficam
//    guardadas no celular (renovadas por trás a cada 1 min). Ler o QR abre a
//    tela de apontamento NA HORA, sem esperar o servidor.
// 2) FILA: o SALVAR guarda o apontamento numa fila do aparelho e volta ao
//    leitor na hora. A fila é enviada por trás (uma de cada vez, com o mesmo
//    idReq: reenviar nunca duplica). Sem internet, espera e tenta de novo.
//    Recusado pelo servidor → fica marcado como erro para o leitor avisar.
// Regras e gravação continuam no servidor: 33_ColetorOP.gs.
// ============================================================
const ColetorOP = (function () {
  const VALE_MS = 6 * 60 * 60 * 1000;   // abre com a base de até 6 h (o servidor confere ao gravar)
  const RENOVA_MS = 60 * 1000;          // renova por trás depois de 1 min
  const ALF = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

  function login() { const s = Sessao.ler(); return s && s.usuario ? s.usuario.login : ''; }
  function chave(n) { return 'pm_' + n + '|' + login(); }
  function ler(n) { try { return JSON.parse(localStorage.getItem(chave(n)) || 'null'); } catch (e) { return null; } }
  function gravar(n, v) { try { localStorage.setItem(chave(n), JSON.stringify(v)); } catch (e) { /* sem espaço: segue */ } }

  // ---------- base ----------
  let buscando = null;
  function base() { const g = ler('opbase'); return g && g.r && Date.now() - g.t < VALE_MS ? g.r : null; }
  function idade() { const g = ler('opbase'); return g ? Date.now() - g.t : Infinity; }
  function atualizar() {
    if (buscando) return buscando;
    buscando = Api.chamar('opColetorBase', {})
      .then(function (r) { gravar('opbase', { t: Date.now(), r: r }); return r; })
      .finally(function () { buscando = null; });
    return buscando;
  }
  function atualizarSeVelha() { if (idade() > RENOVA_MS && !document.hidden) atualizar().catch(function () { /* fica com a que tem */ }); }

  // Mesma conta do servidor (codigoCurtoOP)
  function codigoCurto(idItem) {
    let h = 0x811c9dc5;
    const t = 'PM|' + String(idItem || '').trim();
    for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    let c = '';
    for (let k = 0; k < 4; k++) { c += ALF[h % 32]; h = Math.floor(h / 32); }
    if (/^[0-9]+$/.test(c)) c = ALF[h % 24] + c.slice(1);
    if (/^(BER|TAM|BAG|EST|OP)/.test(c)) c = 'X' + c.slice(1);
    return c;
  }

  // Texto lido/digitado → OP da base (ou null: aí quem responde é o servidor)
  function acharCodigo(txt) {
    const b = base();
    if (!b) return null;
    const t = String(txt || '').trim().toUpperCase().replace(/\s+/g, '');
    const m = /^(?:OP-?)?0*(\d+)$/.exec(t);
    let achados = [];
    const ativa = function (o) { return !o.status || o.status === 'ABERTA' || o.status === 'EM_PRODUCAO'; };
    if (m) achados = b.ops.filter(function (o) { return o.op === m[1] && ativa(o); });
    else if (/^[A-HJ-NP-Z2-9]{4}$/.test(t)) achados = b.ops.filter(function (o) { return (o.curto || codigoCurto(o.id_item)) === t && ativa(o); });
    return achados.length === 1 || (m && achados.length) ? achados[achados.length - 1] : null;
  }
  function porId(id) { const b = base(); return b ? b.ops.filter(function (o) { return o.id_item === id; })[0] || null : null; }

  // Próximo processo depois do atual que este usuário aponta
  function sugerido(op) {
    const b = base();
    if (!b || !b.processos.length) return '';
    const ia = b.ordem.indexOf(op.atual);
    const prox = b.processos.filter(function (p) { return b.ordem.indexOf(p.processo) > ia; })[0];
    return (prox || b.processos[0]).processo;
  }
  // Mesmo formato do opColetorAbrir do servidor, montado com a base
  function dadosAbrir(id) {
    const b = base(), o = porId(id);
    if (!b || !o) return null;
    return Object.assign({}, o, { processos: b.processos, sugerido: sugerido(o), livre: b.livre, semSetor: b.semSetor, podeApontar: b.podeApontar });
  }

  // ---------- fila ----------
  function fila() { return ler('opfila') || []; }
  function salvarFila(f) { gravar('opfila', f); }
  // item: { idReq, id_item, processo, qtd, texto }
  //   ou { idReq, acao, dados, texto, ids: [id_item…], processo, bips: ['PROC|ETIQUETA'…] } (contar moldes)
  function enfileirar(item) {
    const f = fila();
    f.push(Object.assign({ t: Date.now(), estado: 'fila' }, item));
    salvarFila(f);
    // a base já mostra a OP no processo novo (o servidor confirma na próxima renovação)
    const g = ler('opbase');
    if (g && g.r) {
      const ids = item.ids || [item.id_item];
      g.r.ops.forEach(function (o) { if (ids.indexOf(o.id_item) !== -1) o.atual = item.processo; });
      if (item.bips) g.r.moldeBips = (g.r.moldeBips || []).concat(item.bips);
      gravar('opbase', g);
    }
  }
  let enviando = null;
  function processar() {
    if (enviando) return enviando;
    enviando = (async function () {
      while (true) {
        const f = fila();
        const it = f.filter(function (x) { return x.estado === 'fila'; })[0];
        if (!it) break;
        try {
          const r = it.acao
            ? await Api.chamar(it.acao, Object.assign({}, it.dados, { idReq: it.idReq }))
            : await Api.chamar('opColetorApontar', { idReq: it.idReq, id_item: it.id_item, processo: it.processo, qtd: it.qtd, etapas: it.etapas || [] });
          atualizarItem(it.idReq, { estado: 'ok', id: r.id || '', ids: r.ids || (r.id ? [r.id] : []), okEm: Date.now() });
        } catch (e) {
          if (e.codigo === 'SEM_CONEXAO' || e.codigo === 'ERRO_INTERNO' || e.codigo === 'SESSAO_EXPIRADA') break;   // tenta de novo depois
          atualizarItem(it.idReq, { estado: 'erro', msg: e.message || 'Não foi gravado.' });
        }
      }
      // limpa os confirmados antigos (o DESFAZER só vale nos primeiros minutos)
      salvarFila(fila().filter(function (x) { return x.estado !== 'ok' || Date.now() - x.okEm < 10 * 60 * 1000; }));
    })().finally(function () { enviando = null; avisar(); });
    avisar();
    return enviando;
  }
  function atualizarItem(idReq, mud) {
    const f = fila();
    f.forEach(function (x) { if (x.idReq === idReq) Object.assign(x, mud); });
    salvarFila(f);
    avisar();
  }
  // DESFAZER: ainda na fila → só tira dela; já gravado → desfaz no servidor
  async function desfazer(idReq) {
    if (enviando) await enviando.catch(function () {});
    const it = fila().filter(function (x) { return x.idReq === idReq; })[0];
    if (!it) throw new Error('Este apontamento não está mais disponível para desfazer.');
    if (it.estado === 'fila' || it.estado === 'erro') { salvarFila(fila().filter(function (x) { return x.idReq !== idReq; })); avisar(); return; }
    // várias máquinas = vários apontamentos: desfaz todos
    const ids = it.ids && it.ids.length ? it.ids : [it.id];
    for (let i = 0; i < ids.length; i++) await Api.chamar('opColetorDesfazer', { idReq: Api.idReq(), id: ids[i] });
    salvarFila(fila().filter(function (x) { return x.idReq !== idReq; }));
    atualizar().catch(function () {});
    avisar();
  }
  // ---------- sucata no aparelho (mesmo "modo sucata" da OP) ----------
  // Os recipientes ficam guardados o dia todo (renovados por trás a cada 1 min).
  // Enquanto houver lançamento de sucata na fila, a renovação não sobrescreve o
  // saldo que o aparelho já mostra (o servidor ainda não gravou).
  const SUC_VALE_MS = 12 * 60 * 60 * 1000;
  function sucBase() { const g = ler('sucbase'); return g && g.r && Date.now() - g.t < SUC_VALE_MS ? g : null; }
  function sucPendente() { return fila().some(function (x) { return /^suc/.test(x.acao || '') && x.estado === 'fila'; }); }
  function sucGravar(r, forcar) { if (!forcar && sucPendente()) return false; gravar('sucbase', { t: Date.now(), r: r }); return true; }

  // ---------- contar moldes (etiqueta do molde: M-3112-LD-5 / M-3112-5) ----------
  function lerMolde(txt) {
    let t = String(txt || '').trim();
    const q = /[?&](etq|c)=([^&#\s]+)/i.exec(t);
    if (q) { try { t = decodeURIComponent(q[2]); } catch (e) { t = q[2]; } }
    const m = /^M-?0*(\d+)-(?:(LD|LE)-)?(\d+)$/.exec(t.toUpperCase().replace(/\s+/g, ''));
    return m ? { op: m[1], lado: m[2] || '', n: Number(m[3]), codigo: 'M-' + m[1] + '-' + (m[2] ? m[2] + '-' : '') + Number(m[3]) } : null;
  }
  function opDoMolde(c) {
    const b = base();
    if (!b || !c) return null;
    const a = b.ops.filter(function (o) { return o.op === c.op; });
    return a[a.length - 1] || null;
  }
  // já bipada neste processo? (servidor + o que está na fila deste aparelho)
  function moldeBipado(processo, codigo) {
    const b = base();
    const k = processo + '|' + codigo;
    return !!(b && (b.moldeBips || []).indexOf(k) !== -1);
  }

  function pendentes() { return fila().filter(function (x) { return x.estado === 'fila'; }); }
  function erros() { return fila().filter(function (x) { return x.estado === 'erro'; }); }
  function descartarErro(idReq) { salvarFila(fila().filter(function (x) { return x.idReq !== idReq; })); avisar(); }

  // quem quiser saber quando a fila muda (o leitor mostra "enviando" / erros)
  const ouvintes = [];
  function aoMudar(fn) { ouvintes.push(fn); }
  function avisar() { ouvintes.forEach(function (fn) { try { fn(); } catch (e) { /* ignora */ } }); }

  // ---------- cabeçalho de coletor profissional ----------
  // Uma linha só: nome · setor | tema | ícone da pessoa. No menu do ícone:
  // Trocar usuário (sai) e, para quem tem outras páginas, Menu principal.
  function cabecalho(ctx) {
    const topo = document.querySelector('header.topo');
    if (!topo || topo.querySelector('.topo-nome')) return;
    const u = (ctx && ctx.usuario) || {};
    const setor = { FUNDICAO: 'FUNDIÇÃO', USINAGEM: 'USINAGEM' }[String(u.setor || '').toUpperCase()] || '';
    const nome = document.createElement('div');
    nome.className = 'topo-nome';
    nome.innerHTML = '<b>' + Ui.esc(String(u.nome || u.login || '').split(' ')[0]) + '</b>' + (setor ? '<span> · ' + setor + '</span>' : '');
    topo.insertBefore(nome, topo.querySelector('.topo-dir'));
    const menu = topo.querySelector('.menu-usuario');
    const sair = menu && menu.querySelector('[data-acao="sair"]');
    if (sair) sair.innerHTML = Ui.ic('i-sair') + 'Trocar usuário';
    if (menu && Sessao.modoDia() && Sessao.acessoColetor(ctx.paginas) === 'mais') {
      const b = document.createElement('button');
      b.type = 'button';
      b.innerHTML = Ui.ic('i-menu') + 'Menu principal';
      b.addEventListener('click', function (ev) { ev.stopPropagation(); Sessao.sairColetorDia(); location.href = Sessao.destinoMenu(ctx.paginas, ''); });
      menu.insertBefore(b, menu.querySelector('.cab').nextSibling);
    }
    if (!document.getElementById('css-topo-nome')) {
      const st = document.createElement('style');
      st.id = 'css-topo-nome';
      st.textContent = '.topo-nome{display:flex;align-items:baseline;gap:4px;min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font-size:15px;margin-left:4px}' +
        '.topo-nome b{font-size:17px;font-weight:800;color:var(--texto)}.topo-nome span{color:var(--texto-suave);font-weight:700;font-size:13px}' +
        'html.modo-terminal .topo .migalha{display:none}';
      document.head.appendChild(st);
    }
  }

  // ---------- celular: a tela acompanha o teclado (sem rolar) ----------
  // A altura vem da área visível (100dvh + viewport "resizes-content"). Com o
  // teclado aberto (campo em foco), entra o "modo teclado": some o cabeçalho
  // de cima e tudo fica mais baixo, para campo + botões caberem acima dele.
  // adaptativo: a tela se ajusta sozinha à altura (sucata); sem ele, aperta tudo quando o teclado abre
  function telaCelular(adaptativo) {
    if (!Sessao.ehCelular() || document.getElementById('css-tela-cel')) return;
    const vp = document.querySelector('meta[name="viewport"]');
    if (vp && vp.content.indexOf('interactive-widget') === -1) vp.content += ', interactive-widget=resizes-content';
    const st = document.createElement('style');
    st.id = 'css-tela-cel';
    st.textContent =
      '.app{height:100dvh !important}' +
      'html.teclado .app{grid-template-rows:1fr !important}html.teclado header.topo{display:none !important}' +
      (adaptativo ? '' :
      'html.teclado main.conteudo{padding-top:6px !important}' +
      'html.teclado .faixa{padding:6px 12px !important;margin-bottom:2px !important}html.teclado .faixa b{font-size:16px !important}' +
      'html.teclado .progresso{padding-bottom:6px !important}html.teclado .bp{margin-top:4px !important}' +
      'html.teclado .kv{padding:4px 2px !important}html.teclado .kv b{font-size:17px !important}html.teclado .kv span{font-size:12px !important}' +
      'html.teclado .info{padding-top:2px !important}html.teclado .etapa{margin-top:4px !important}' +
      'html.teclado .etapa .cx,html.teclado .etapa.ativa,html.teclado .col{gap:8px !important}' +
      'html.teclado .qtd,html.teclado .peso-g,html.teclado .lt-in,html.teclado .op-grande{height:56px !important;font-size:30px !important}' +
      'html.teclado .op-b,html.teclado .op-b.grande,html.teclado .op-b.enorme{min-height:48px !important}' +
      'html.teclado .rod{margin-top:4px !important;padding:4px 0 !important}html.teclado .rod .bn,html.teclado .bn{height:46px !important}' +
      'html.teclado .grande{height:52px !important}');
    document.head.appendChild(st);
    const campo = function (el) { return el && el.tagName === 'INPUT' && !/^(checkbox|radio|button)$/.test(el.type); };
    let tira = null;
    document.addEventListener('focusin', function (ev) {
      if (!campo(ev.target)) return;
      clearTimeout(tira);
      document.documentElement.classList.add('teclado');
      setTimeout(function () { try { ev.target.scrollIntoView({ block: 'center' }); } catch (e) { /* ignora */ } }, 250);
    });
    document.addEventListener('focusout', function (ev) {
      if (!campo(ev.target)) return;
      tira = setTimeout(function () { if (!campo(document.activeElement)) document.documentElement.classList.remove('teclado'); }, 150);
    });
  }

  return { sucBase: sucBase, sucGravar: sucGravar, sucPendente: sucPendente, lerMolde: lerMolde, opDoMolde: opDoMolde, moldeBipado: moldeBipado, telaCelular: telaCelular, cabecalho: cabecalho, base: base, atualizar: atualizar, atualizarSeVelha: atualizarSeVelha, acharCodigo: acharCodigo, dadosAbrir: dadosAbrir,
           enfileirar: enfileirar, processar: processar, desfazer: desfazer, pendentes: pendentes, erros: erros,
           descartarErro: descartarErro, aoMudar: aoMudar, ocupado: function () { return !!enviando; } };
})();
