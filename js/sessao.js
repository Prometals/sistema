// ============================================================
// sessao.js — Login, token e "porteiro" de cada página.
//
// O token fica no sessionStorage: a sessão ACABA ao fechar o
// navegador (regra aprovada no mockup). No servidor, ela também
// expira depois de 6 h sem uso.
//
// COLETOR (usuário marcado como coletor — celular da empresa com o leitor):
// a sessão fica no localStorage do aparelho e NÃO expira (nem por 10 min
// sem uso, nem ao fechar o app); só sai no botão Sair ou se o admin
// desligar o usuário. Ele entra direto no Coletor, sem menu, e só abre as
// páginas do coletor (PAGINAS_COLETOR).
//
// COLETOR DO DIA (login de cada um): quem tem o Coletor e toca em COLETOR na
// tela de escolha (escolha.html) fica com o aparelho abrindo direto no leitor
// até a MEIA-NOITE (manhã e tarde sem login de novo). Sem menu, sem saída por
// inatividade; o topo do leitor mostra quem está logado + TROCAR.
//
// Toda página (menos o login) começa assim:
//   Sessao.iniciarPagina('pcp').then(function (ctx) {
//     // ctx.usuario, ctx.nivel ('VER' | 'EDITAR'), ctx.podeEditar, ctx.paginas
//   });
// ============================================================

const Sessao = (function () {
  const CHAVE = 'pm_sessao';
  const CHAVE_AVISO = 'pm_aviso';
  const CHAVE_COLETOR = 'pm_sessao_coletor';                  // sessão do coletor (fica no aparelho)
  const PAGINAS_COLETOR = ['coletor', 'sucata', 'estprod'];   // o que o coletor abre
  const CHAVE_DIA = 'pm_sessao_dia';                          // coletor do dia (vence à meia-noite)
  function hoje() { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }

  function ler() {
    try {
      let s = JSON.parse(sessionStorage.getItem(CHAVE) || 'null');
      if (!s) s = JSON.parse(localStorage.getItem(CHAVE_COLETOR) || 'null');   // coletor: aba nova / app reaberto
      if (!s) s = JSON.parse(localStorage.getItem(CHAVE_DIA) || 'null');       // coletor do dia: app reaberto
      if (s && s.modoDia && s.modoDia !== hoje()) { limpar(); return null; }   // passou da meia-noite: entra de novo
      return s;
    } catch (e) { return null; }
  }
  function ehColetor(s) { return !!(s && ((s.usuario && s.usuario.coletor) || s.modoDia === hoje())); }
  function salvar(s) {
    sessionStorage.setItem(CHAVE, JSON.stringify(s));
    try {
      if (s.usuario && s.usuario.coletor) localStorage.setItem(CHAVE_COLETOR, JSON.stringify(s));
      else localStorage.removeItem(CHAVE_COLETOR);   // outro usuário entrou neste aparelho
      if (s.modoDia) localStorage.setItem(CHAVE_DIA, JSON.stringify(s));
      else localStorage.removeItem(CHAVE_DIA);
    } catch (e) { /* ignora */ }
  }
  // As respostas guardadas ficam (são separadas por usuário e apagadas a cada gravação):
  // assim, ao entrar de novo, as páginas já abrem na hora.
  function limpar() {
    sessionStorage.removeItem(CHAVE);
    try { localStorage.removeItem(CHAVE_COLETOR); localStorage.removeItem(CHAVE_DIA); } catch (e) { /* ignora */ }
  }
  function token() { const s = ler(); return s ? s.token : ''; }
  // Tema do usuário (vem do servidor): guarda a cópia do aparelho para
  // as páginas abrirem já na cor certa. Sem tema salvo, fica o do aparelho.
  function guardarTema(u) { return Tema.guardar(u && u.tema); }

  // Login: guarda token, usuário e páginas liberadas.
  async function entrar(login, pin) {
    const r = await Api.chamar('login', { login: login, pin: pin }, { semToken: true });
    salvar({ token: r.token, usuario: r.usuario, paginas: r.paginas, conferidoEm: Date.now(), entrouEm: Date.now() });
    try { localStorage.removeItem('pm_precarga'); } catch (e) { /* ignora */ }   // login novo: pré-carrega de novo
    marcarAtivo();   // login novo: o relógio da inatividade começa agora
    guardarTema(r.usuario);
    return r;
  }

  // Para onde ir depois do login:
  // 1) a página que pediu o login (?volta=pcp.html), se o usuário puder abrir;
  // 2) se ele só tem UMA página (ex.: operador do refugo), direto nela;
  // 3) senão, a Visão geral.
  // Terminal do Estoque: quem só tem o Estoque · Operador liberado
  // (a Visão geral e o Dashboard BI não contam). Entra direto nele, sem menu,
  // e não consegue abrir nenhuma outra página.
  function ehTerminalEstoque(paginas) {
    const lib = (paginas || []).filter(function (p) { return p.nivel !== 'NENHUM' && p.id !== 'inicio' && p.id !== 'bi'; });
    return lib.length === 1 && lib[0].id === 'estoque';
  }

  // Tem o Coletor liberado? 'so' = só ele (fora a Visão geral e o BI) · 'mais' = ele e outras · '' = não tem
  function acessoColetor(paginas) {
    const lib = (paginas || []).filter(function (p) { return p.nivel !== 'NENHUM' && p.id !== 'inicio' && p.id !== 'bi'; });
    if (!lib.some(function (p) { return p.id === 'coletor'; })) return '';
    return lib.length === 1 ? 'so' : 'mais';
  }

  // Celular ou tablet (o navegador informa). Notebook com tela de toque continua sendo PC.
  function ehCelular() {
    const ua = navigator.userAgent || '';
    return /Android|iPhone|iPad|iPod|Mobile/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);   // iPad novo se diz "Macintosh"
  }

  function destino(paginas, volta) {
    if (ehTerminalEstoque(paginas)) return 'estoque.html';
    if (ehColetor(ler())) {   // coletor: volta para a página do coletor que pediu o login, senão o leitor
      const mc = /^([a-z]+)\.html$/.exec(volta || '');
      return mc && (PAGINAS_COLETOR.indexOf(mc[1]) !== -1 || mc[1] === 'opcoletor') ? mc[1] + '.html' : 'coletor.html';
    }
    // Login de cada um com o Coletor: escolhe MENU PRINCIPAL ou COLETOR (só o coletor: entra direto nele).
    // Só no celular/tablet: no PC não se lê QR, vai direto para o menu (ou para o coletor, se só tiver ele).
    const ac = acessoColetor(paginas);
    if (!ehCelular()) return ac === 'so' ? 'coletor.html' : destinoMenu(paginas, volta);
    if (ac === 'so') return 'escolha.html?auto=1';
    if (ac === 'mais' && !volta) return 'escolha.html';
    return destinoMenu(paginas, volta);
  }
  function destinoMenu(paginas, volta) {
    const abre = function (id) {
      const p = paginas.find(function (x) { return x.id === id; });
      return p && p.nivel !== 'NENHUM' && CONFIG.PAGINAS_PRONTAS.indexOf(id) !== -1;
    };
    const m = /^([a-z]+)\.html$/.exec(volta || '');
    if (m && abre(m[1])) return m[1] + '.html';
    const liberadas = paginas.filter(function (p) { return p.id !== 'inicio' && p.nivel !== 'NENHUM'; });
    if (liberadas.length === 1 && abre(liberadas[0].id)) return liberadas[0].id + '.html';
    return 'inicio.html';
  }

  // Sai NA HORA: o aviso de logout vai para o servidor "por baixo" (sem esperar resposta).
  // Tocou em COLETOR: o aparelho abre direto no leitor até a meia-noite.
  async function ativarColetorDia() {
    await Api.chamar('coletorDoDia', {});
    const s = ler();
    s.modoDia = hoje();
    salvar(s);
  }
  // Botão MENU do leitor: volta a ser um login normal (com menu e saída por inatividade).
  function sairColetorDia() {
    const s = ler();
    if (!s) return;
    delete s.modoDia;
    s.entrouEm = Date.now();
    salvar(s);
    marcarAtivo();
  }

  function sair() {
    try {
      const corpo = JSON.stringify({ acao: 'logout', token: token(), dados: {} });
      const enviado = navigator.sendBeacon && navigator.sendBeacon(CONFIG.API_URL, new Blob([corpo], { type: 'text/plain;charset=utf-8' }));
      if (!enviado) fetch(CONFIG.API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: corpo, keepalive: true }).catch(function () {});
    } catch (e) { /* sai mesmo sem internet */ }
    limpar();
    location.href = 'index.html';
  }

  // ---------- Saída automática por inatividade ----------
  // 10 min sem mexer (mouse, teclado, toque ou rolagem) em NENHUMA aba do sistema:
  // aparece o aviso com 30 s para continuar; sem resposta, sai sozinho.
  const INATIVO_MS = 10 * 60 * 1000, AVISO_S = 30, CHAVE_ATIVO = 'pm_ativo';
  function marcarAtivo() {
    try { localStorage.setItem(CHAVE_ATIVO, String(Date.now())); } catch (e) { /* ignora */ }
  }
  // Última atividade = a mais recente entre o último uso (todas as abas) e a hora do login
  // desta sessão. Assim uma marca velha no aparelho NUNCA derruba quem acabou de entrar.
  function ultimaAtividade() {
    let t = 0;
    try { t = Number(localStorage.getItem(CHAVE_ATIVO)) || 0; } catch (e) { t = 0; }
    const s = ler();
    const v = Math.max(t, (s && s.entrouEm) || 0);
    return v || Date.now();
  }
  function sairPorInatividade() {
    sessionStorage.setItem(CHAVE_AVISO, 'Você saiu por inatividade (' + (INATIVO_MS / 60000) + ' minutos sem uso). Entre novamente.');
    const aviso = sessionStorage.getItem(CHAVE_AVISO);
    try {
      const corpo = JSON.stringify({ acao: 'logout', token: token(), dados: {} });
      if (!(navigator.sendBeacon && navigator.sendBeacon(CONFIG.API_URL, new Blob([corpo], { type: 'text/plain;charset=utf-8' })))) {
        fetch(CONFIG.API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: corpo, keepalive: true }).catch(function () {});
      }
    } catch (e) { /* sai mesmo sem internet */ }
    limpar();
    sessionStorage.setItem(CHAVE_AVISO, aviso);
    location.href = 'index.html';
  }
  // Regra: 10 min sem uso → aviso de 30 s → sai. A conta é feita pelo RELÓGIO
  // (hora da última atividade), e não por contagem de segundos: com a aba em
  // segundo plano, a tela bloqueada ou o celular em outro app, o navegador
  // congela os contadores. Ao voltar, se já passou do prazo, sai na hora.
  let avisando = false;
  function vigiarInatividade() {
    let ultimoMarcado = 0;
    const prazoAviso = function () { return ultimaAtividade() + INATIVO_MS; };            // começa o aviso
    const prazoSaida = function () { return prazoAviso() + AVISO_S * 1000; };             // sai
    const atividade = function () {
      if (avisando) return;
      const agora = Date.now();
      // voltou depois do prazo: o mexer do mouse/toque NÃO conta como atividade
      if (agora >= prazoAviso()) { verificar(); return; }
      if (agora - ultimoMarcado > 5000) { ultimoMarcado = agora; marcarAtivo(); }   // grava no máx. a cada 5 s
    };
    ['mousemove', 'mousedown', 'keydown', 'touchstart', 'wheel', 'scroll'].forEach(function (ev) {
      window.addEventListener(ev, atividade, { passive: true, capture: true });
    });
    // Página aberta de novo (ex.: app do celular reaberto) depois do prazo: sai na hora.
    // Só para sessões novas (com a hora do login); sessão antiga só renova a marca.
    const sess = ler();
    if (token() && sess && sess.entrouEm && Date.now() >= prazoSaida()) { sairPorInatividade(); return; }
    marcarAtivo();

    function verificar() {
      if (avisando || !token()) return;
      const agora = Date.now();
      if (agora < prazoAviso()) return;
      if (agora >= prazoSaida()) { sairPorInatividade(); return; }   // passou de tudo (aba parada/escondida): sai direto
      avisando = true;
      const restante = function () { return Math.max(0, Math.ceil((prazoSaida() - Date.now()) / 1000)); };
      const timer = setInterval(function () {
        const el = document.querySelector('[data-resta]');
        if (el) el.textContent = restante();
        if (Date.now() < prazoAviso()) {   // mexeu em outra aba: continua
          clearInterval(timer); avisando = false;
          document.querySelectorAll('.modal-fundo').forEach(function (m) { if (m.querySelector('[data-resta]')) m.remove(); });
          return;
        }
        if (restante() <= 0) { clearInterval(timer); sairPorInatividade(); }
      }, 1000);
      Ui.janela({
        titulo: 'Você ainda está aí?',
        corpo: '<p style="margin:0">Sem uso há ' + (INATIVO_MS / 60000) + ' minutos. O sistema vai sair em <b data-resta>' + restante() + '</b> segundos.</p>',
        botoes: [{ texto: 'Sair agora', valor: 'sair' }, { texto: 'Continuar aqui', classe: 'pri', valor: 'ficar' }]
      }).then(function (v) {
        clearInterval(timer);
        if (v === 'sair' || Date.now() >= prazoSaida()) { sairPorInatividade(); return; }
        avisando = false;
        marcarAtivo();
      });
    }
    setInterval(verificar, 5000);
    // Voltou para a aba / desbloqueou o celular / reabriu o app: confere na hora
    document.addEventListener('visibilitychange', function () { if (!document.hidden) verificar(); });
    window.addEventListener('focus', verificar);
    window.addEventListener('pageshow', verificar);
    verificar();
  }

  // Chamado pelo api.js quando o servidor responde SESSAO_EXPIRADA.
  function expirou(mensagem) {
    limpar();
    sessionStorage.setItem(CHAVE_AVISO, mensagem || 'Sua sessão expirou. Entre novamente.');
    location.href = 'index.html?volta=' + encodeURIComponent(paginaAtual());
  }

  function paginaAtual() {
    return location.pathname.split('/').pop() || 'inicio.html';
  }

  // Aviso deixado para a tela de login (ex.: "sessão expirou").
  function pegarAviso() {
    const a = sessionStorage.getItem(CHAVE_AVISO);
    sessionStorage.removeItem(CHAVE_AVISO);
    return a;
  }

  // Porteiro da página: exige login, atualiza as permissões no servidor,
  // monta o menu/topo e bloqueia a página se o nível for NENHUM.
  let temaAoAbrir = null;   // para não desfazer uma troca de tema feita enquanto a página carregava
  async function iniciarPagina(idPagina) {
    let s = ler();
    if (s) guardarTema(s.usuario);
    Shell.aplicarTema();
    try { temaAoAbrir = localStorage.getItem('pm_tema'); } catch (e) { /* ignora */ }
    if (!s || !s.token) {
      location.replace('index.html?volta=' + encodeURIComponent(paginaAtual()));
      return new Promise(function () {});
    }
    // Já tem as permissões guardadas (do login ou da última página)?
    // Monta o menu NA HORA com elas e confere no servidor em segundo plano.
    // Assim o menu não "some" enquanto o Apps Script responde.
    if (s.paginas && s.paginas.length) {
      conferirAcessoEmSegundoPlano(s, idPagina);
    } else {
      try {
        const r = await Api.chamar('meuAcesso', {});
        s.usuario = r.usuario;
        s.paginas = r.paginas;
        salvar(s);
      } catch (e) {
        if (e.codigo !== 'SEM_CONEXAO') throw e;
        Ui.toast('Mostrando o menu da última conexão.', 'aviso', 'Sem conexão');
      }
    }
    // Terminal do Estoque: qualquer outra página volta para o Estoque · Operador
    const terminal = ehTerminalEstoque(s.paginas);
    if (terminal && idPagina !== 'estoque') {
      location.replace('estoque.html');
      return new Promise(function () {});
    }
    if (terminal) document.documentElement.classList.add('modo-terminal');
    // Coletor: sem menu e só as páginas do coletor (qualquer outra volta para o leitor)
    const coletor = ehColetor(s);
    if (coletor && PAGINAS_COLETOR.indexOf(idPagina) === -1) {
      location.replace('coletor.html');
      return new Promise(function () {});
    }
    if (coletor) document.documentElement.classList.add('modo-terminal');
    // A Visão geral é a página inicial de TODOS: nunca fica bloqueada, seja qual for o cargo
    s.paginas = s.paginas.map(function (p) { return p.id === 'inicio' && p.nivel === 'NENHUM' ? Object.assign({}, p, { nivel: 'VER' }) : p; });
    const pagina = s.paginas.find(function (p) { return p.id === idPagina; }) || { id: idPagina, nome: idPagina, grupo: '', nivel: 'NENHUM' };
    Shell.montar({ pagina: pagina, usuario: s.usuario, paginas: s.paginas });
    if (idPagina !== 'bi' && !coletor) vigiarInatividade();   // BI (TV 24 h) e coletor (celular da empresa): nunca saem sozinhos
    // Depois que esta página carregar o que precisa, busca por trás os dados das outras
    setTimeout(function () { try { Api.preCarregar(s.paginas); } catch (e) { /* ignora */ } }, 4000);
    if (pagina.nivel === 'NENHUM') {
      Shell.semPermissao(pagina);
      return new Promise(function () {});
    }
    return {
      usuario: s.usuario, paginas: s.paginas, pagina: pagina,
      nivel: pagina.nivel, podeEditar: pagina.nivel === 'EDITAR',
      nivelDe: function (id) { const p = s.paginas.find(function (x) { return x.id === id; }); return p ? p.nivel : 'NENHUM'; }
    };
  }

  // Pergunta ao servidor as permissões atuais. Se o admin mudou algo
  // (menu ou nível desta página), guarda o novo e recarrega a página
  // uma vez para ela já abrir com o acesso certo.
  async function conferirAcessoEmSegundoPlano(s, idPagina) {
    // No máximo a cada 10 min (antes: a cada troca de página = uma chamada a mais no servidor)
    if (s.conferidoEm && Date.now() - s.conferidoEm < 10 * 60 * 1000) return;
    try {
      const r = await Api.chamar('meuAcesso', {});
      const fresca = ler();
      if (fresca) { fresca.conferidoEm = Date.now(); salvar(fresca); }
      // tema trocado em outro aparelho: aplica na hora, sem recarregar
      // (se a pessoa trocou o tema nesta página enquanto carregava, vale o dela)
      let agora = null;
      try { agora = localStorage.getItem('pm_tema'); } catch (e) { /* ignora */ }
      if (agora === temaAoAbrir && guardarTema(r.usuario)) Shell.aplicarTema();
      const chave = function (u) { u = u || {}; return [u.login, u.nome, u.cargo, u.setor || ''].join('|'); };
      const mudou = JSON.stringify(r.paginas) !== JSON.stringify(s.paginas) || chave(r.usuario) !== chave(s.usuario);
      if (!mudou) return;
      const atual = ler() || s;
      atual.usuario = r.usuario;
      atual.paginas = r.paginas;
      salvar(atual);
      location.reload();
    } catch (e) {
      if (e.codigo === 'SEM_CONEXAO') Ui.toast('Mostrando o menu da última conexão.', 'aviso', 'Sem conexão');
      // sessão expirada: o Api já leva para o login
    }
  }

  return {
    ler: ler, token: token, entrar: entrar, destino: destino, sair: sair,
    expirou: expirou, pegarAviso: pegarAviso, iniciarPagina: iniciarPagina, limpar: limpar, ehTerminalEstoque: ehTerminalEstoque,
    ehColetor: function () { return ehColetor(ler()); },
    ehCelular: ehCelular, acessoColetor: acessoColetor, destinoMenu: destinoMenu, ativarColetorDia: ativarColetorDia, sairColetorDia: sairColetorDia,
    modoDia: function () { const s = ler(); return !!(s && s.modoDia === hoje()); }
  };
})();

// ============================================================
// App instalável (PWA). Roda em TODAS as páginas, porque todas
// carregam este arquivo. Só funciona em https (GitHub Pages) ou
// localhost; abrindo o HTML direto do computador, não faz nada.
// ============================================================
(function () {
  if (location.protocol !== 'https:' && location.hostname !== 'localhost') return;
  const cab = document.head;
  function tag(nome, attrs) { const el = document.createElement(nome); Object.keys(attrs).forEach(function (k) { el.setAttribute(k, attrs[k]); }); cab.appendChild(el); }
  tag('link', { rel: 'manifest', href: 'manifest.webmanifest' });
  tag('meta', { name: 'theme-color', content: '#0f1720' });
  tag('link', { rel: 'icon', type: 'image/png', href: 'icones/favicon.png' });
  tag('link', { rel: 'apple-touch-icon', href: 'icones/apple-touch-icon.png' });
  tag('meta', { name: 'apple-mobile-web-app-capable', content: 'yes' });
  tag('meta', { name: 'apple-mobile-web-app-title', content: 'Prometals' });
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').catch(function () { /* sem PWA, o site segue normal */ });
    });
  }
})();
