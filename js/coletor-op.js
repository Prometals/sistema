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
    if (m) achados = b.ops.filter(function (o) { return o.op === m[1]; });
    else if (/^[A-HJ-NP-Z2-9]{4}$/.test(t)) achados = b.ops.filter(function (o) { return (o.curto || codigoCurto(o.id_item)) === t; });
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
  function enfileirar(item) {
    const f = fila();
    f.push(Object.assign({ t: Date.now(), estado: 'fila' }, item));
    salvarFila(f);
    // a base já mostra a OP no processo novo (o servidor confirma na próxima renovação)
    const g = ler('opbase');
    if (g && g.r) { g.r.ops.forEach(function (o) { if (o.id_item === item.id_item) o.atual = item.processo; }); gravar('opbase', g); }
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
          const r = await Api.chamar('opColetorApontar', { idReq: it.idReq, id_item: it.id_item, processo: it.processo, qtd: it.qtd });
          atualizarItem(it.idReq, { estado: 'ok', id: r.id || '', okEm: Date.now() });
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
    await Api.chamar('opColetorDesfazer', { idReq: Api.idReq(), id: it.id });
    salvarFila(fila().filter(function (x) { return x.idReq !== idReq; }));
    atualizar().catch(function () {});
    avisar();
  }
  function pendentes() { return fila().filter(function (x) { return x.estado === 'fila'; }); }
  function erros() { return fila().filter(function (x) { return x.estado === 'erro'; }); }
  function descartarErro(idReq) { salvarFila(fila().filter(function (x) { return x.idReq !== idReq; })); avisar(); }

  // quem quiser saber quando a fila muda (o leitor mostra "enviando" / erros)
  const ouvintes = [];
  function aoMudar(fn) { ouvintes.push(fn); }
  function avisar() { ouvintes.forEach(function (fn) { try { fn(); } catch (e) { /* ignora */ } }); }

  return { base: base, atualizar: atualizar, atualizarSeVelha: atualizarSeVelha, acharCodigo: acharCodigo, dadosAbrir: dadosAbrir,
           enfileirar: enfileirar, processar: processar, desfazer: desfazer, pendentes: pendentes, erros: erros,
           descartarErro: descartarErro, aoMudar: aoMudar, ocupado: function () { return !!enviando; } };
})();
