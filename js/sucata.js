// ============================================================
// sucata.js — apoio das páginas Sucata e Retorno (Lançamento e Mapa):
// nomes, formatos e as IMPRESSÕES (preto no branco):
//   - Etiqueta mestre do recipiente (fica no display de acrílico):
//     código, tipo, tara e QR (o QR guarda só o código: BER-001).
//     UM desenho só, que se ajusta ao papel escolhido na impressão:
//     impressora de etiqueta = 100 × 50 mm; folha A4 = a mesma etiqueta
//     ampliada (A4 deitada).
//   - Etiqueta DO MATERIAL (separada da mestre): o que tem dentro —
//     cada lote com liga, lote e peso, e o total; QR com o código também.
//   - Ficha de movimentação (redundância para a correria).
//   - Folha do mapa: mapa das ruas + lista e totais.
// QR: js/qrcode.js (qrcode-generator, licença MIT).
// ============================================================
window.Sucata = (function () {
  const TIPOS_REC = [['BERCO', 'Berço'], ['TAMBOR', 'Tambor'], ['BAG', 'Bag']];
  const NOME_REC = { BERCO: 'Berço', TAMBOR: 'Tambor', BAG: 'Bag' };
  const NOME_CLASSE = { RETORNO: 'Retorno', SUCATA: 'Sucata' };
  const NOME_DESTINO = { FORNO: 'Forno', VENDA: 'Venda', DEVOLUCAO: 'Devolução', OUTRO: 'Outro' };
  const NOME_MOV = { ENTRADA: 'Entrou', SAIDA: 'Tirou', PESAGEM: 'Pesou', MOVER: 'Mudou de lugar', CARGA: 'Carga inicial', CADASTRO: 'Cadastro', EDICAO: 'Edição', BAIXA: 'Baixa', LOTE: 'Lote' };
  const DONO_CASA = 'PROMETALS';

  function esc(v) { return String(v === null || v === undefined ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  // 1234.5 → "1.234,5"
  function kg(n) { return (Math.round((Number(n) || 0) * 10) / 10).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }); }
  function nomeLote(l) { return l ? l : 'Sem lote'; }
  function nomeDono(d) { return !d || d === DONO_CASA ? 'Prometals' : 'Cliente ' + d; }
  function ehCliente(d) { return !!d && d !== DONO_CASA; }

  // Mesma regra do servidor: "ber1", "BER-001" → "BER-001"
  function idRec(v) {
    const m = /^\s*(BER|TAM|BAG)\s*-?\s*0*(\d+)\s*$/i.exec(String(v || ''));
    return m ? m[1].toUpperCase() + '-' + String(Number(m[2])).padStart(3, '0') : '';
  }
  // "R1-A1" → { rua: 1, andar: 'A', pos: 1 }; outro texto → null
  function partesEnd(end) {
    const m = /^R(\d+)-([A-Z])(\d+)$/.exec(String(end || ''));
    return m ? { rua: Number(m[1]), andar: m[2], pos: Number(m[3]) } : null;
  }

  // ---------- QR em SVG (quadradinhos desenhados direto no desenho da etiqueta) ----------
  function qrPath(texto, x, y, tam) {
    if (typeof qrcode !== 'function') return '';
    const q = qrcode(0, 'M');
    q.addData(texto);
    q.make();
    const n = q.getModuleCount(), m = tam / n;
    let d = '';
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (q.isDark(r, c)) d += 'M' + (x + c * m).toFixed(3) + ' ' + (y + r * m).toFixed(3) + 'h' + m.toFixed(3) + 'v' + m.toFixed(3) + 'h-' + m.toFixed(3) + 'z';
      }
    }
    return '<path d="' + d + '" fill="#000" shape-rendering="crispEdges"/>';
  }

  // Largura aproximada de um texto em Arial negrito (em mm) — para a moldura da tara
  function larguraTxt(t, tam) {
    const em = { ' ': .278, ',': .278, '.': .278, ':': .333, '_': .556, T: .611, A: .722, R: .722, k: .556, g: .611 };
    let w = 0;
    for (let i = 0; i < t.length; i++) w += em[t[i]] !== undefined ? em[t[i]] : (/[MW]/.test(t[i]) ? .89 : /[A-Z]/.test(t[i]) ? .722 : .556);
    return w * tam;
  }

  // ---------- Etiqueta mestre: desenho de 100 × 50 (unidade = mm) ----------
  function svgEtiqueta(r) {
    // "TARA:" menor e o valor maior, sem moldura; largura estimada (se passar do espaço, ajusta para caber)
    const valor = r.tara === null || r.tara === undefined || r.tara === '' ? '___ kg' : kg(r.tara) + ' kg';
    const T1 = 5, T2 = 9;   // tamanho de "TARA:" e do valor
    const est = larguraTxt('TARA: ', T1) + larguraTxt(valor, T2), cabe = Math.min(est, 51.5);
    const cad = String(r.criado || '').slice(0, 10);
    const rodape = (NOME_REC[r.tipo] || r.tipo || '').toUpperCase() + (cad ? ' · Cadastro ' + cad : '');
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 50" preserveAspectRatio="xMidYMid meet" font-family="Arial, Helvetica, sans-serif">' +
      '<rect width="100" height="50" fill="#fff"/>' +
      '<text x="4" y="7" font-size="3.2" font-weight="bold" letter-spacing=".1">SUCATA E RETORNO · PROMETALS</text>' +
      '<text x="9" y="21.5" font-size="10" font-weight="bold">' + esc(r.id) + '</text>' +
      '<text x="9" y="36.3" font-weight="bold"' + (est > cabe ? ' textLength="' + cabe.toFixed(1) + '" lengthAdjust="spacingAndGlyphs"' : '') + '>' +
        '<tspan font-size="' + T1 + '">TARA: </tspan><tspan font-size="' + T2 + '">' + esc(valor) + '</tspan></text>' +
      '<text x="4" y="47" font-size="2.65">' + esc(rodape) + '</text>' +
      qrPath(r.id, 66, 4, 28) +
      '<text x="80" y="41.5" font-size="5.6" font-weight="bold" text-anchor="middle">' + esc(r.id) + '</text>' +
      '</svg>';
  }

  // Uma etiqueta por página. Sem tamanho fixo de papel: o desenho ocupa a
  // página que for escolhida (etiqueta 100 × 50 ou A4 deitada).
  function imprimirEtiquetas(lista) { imprimirSvgs('Etiqueta mestre ' + (lista.length === 1 ? lista[0].id : 'recipientes'), lista.map(svgEtiqueta)); }

  // ---------- Etiqueta DO MATERIAL (o que tem dentro; muda a cada movimento) ----------
  // Separada da mestre. Esquerda: o material; direita: QR (só o código) e o código embaixo.
  // evento (opcional) = etiqueta de um movimento do histórico: vai no rodapé (ex.: "Carga inicial 04/12/2026 12:00")
  function svgMaterial(r, evento) {
    const tx = function (x, y, tam, txt, extra) { return '<text x="' + x + '" y="' + y + '" font-size="' + tam + '"' + (extra || '') + '>' + esc(txt) + '</text>'; };
    const B = ' font-weight="bold"', DIR = ' text-anchor="end"', X2 = 67;   // X2 = fim da área do material
    const agora = new Date(), p2 = function (n) { return String(n).padStart(2, '0'); };
    const quando = p2(agora.getDate()) + '/' + p2(agora.getMonth() + 1) + '/' + agora.getFullYear() + ' ' + p2(agora.getHours()) + ':' + p2(agora.getMinutes());
    const info = [r.endereco || '', r.classe ? (NOME_CLASSE[r.classe] || r.classe).toUpperCase() : '', ehCliente(r.dono) ? 'CLIENTE ' + r.dono : ''].filter(Boolean).join(' · ');
    let h = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 50" preserveAspectRatio="xMidYMid meet" font-family="Arial, Helvetica, sans-serif">' +
      '<rect width="100" height="50" fill="#fff"/>' +
      tx(4, 7, 3.1, 'MATERIAL · SUCATA E RETORNO', B + ' letter-spacing=".1"') +
      tx(4, 12.6, 3.3, info) +
      qrPath(r.id, 72, 4, 24) +
      tx(84, 34.5, 5, r.id, B + ' text-anchor="middle"');
    const ls = r.lotes || [];
    const loteTxt = function (l) { return l.lote ? l.lote : 'sem lote'; };
    if (!ls.length) {
      h += tx(35, 31, 10, 'VAZIO', B + ' text-anchor="middle"');
    } else if (ls.length === 1) {
      // 1 lote: liga e peso grandes, um embaixo do outro; o lote por último
      const l = ls[0];
      h += tx(4, 23.5, 8.5, l.liga, B) + tx(4, 34, 8.5, kg(l.peso) + ' kg', B) + tx(4, 41, 4.2, 'Lote: ' + loteTxt(l));
    } else {
      // 2 ou 3 lotes: uma linha por lote (liga · lote · peso) e o total
      const cfg = ls.length === 2 ? { y0: 22, dy: 8.5, liga: 6, lote: 3.7, peso: 6 } : { y0: 19.6, dy: 7, liga: 5.4, lote: 3.5, peso: 5.4 };
      const xLote = 4 + Math.max.apply(null, ls.map(function (l) { return larguraTxt(l.liga, cfg.liga); })) + 2.5;
      ls.forEach(function (l, i) {
        const y = cfg.y0 + i * cfg.dy;
        h += tx(4, y, cfg.liga, l.liga, B) + tx(xLote.toFixed(1), y, cfg.lote, loteTxt(l)) + tx(X2, y, cfg.peso, kg(l.peso) + ' kg', B + DIR);
      });
      h += tx(X2, 42, 4.4, 'TOTAL ' + kg(r.peso) + ' kg', B + DIR);
    }
    return h + tx(4, 47.5, 2.65, evento ? evento + ' · impresso ' + quando.slice(0, 5) + ' ' + quando.slice(11) : (NOME_REC[r.tipo] || r.tipo || '').toUpperCase() + ' · Impresso em ' + quando) + '</svg>';
  }
  function imprimirMaterial(lista) { imprimirSvgs('Etiqueta do material ' + (lista.length === 1 ? lista[0].id : 'recipientes'), lista.map(function (r) { return svgMaterial(r); })); }

  // Etiqueta de UM movimento do histórico (carga inicial, entrada, saída, pesagem):
  // o material daquele lançamento, com o que aconteceu e quando no rodapé.
  // Entrada / carga / saída = o peso movimentado; pesagem = o peso que ficou.
  function svgMovimento(r, m) {
    const peso = m.mov === 'PESAGEM' ? m.depois : Math.abs(m.peso || 0);
    const r2 = { id: r.id, tipo: r.tipo, endereco: r.endereco, classe: m.classe, dono: m.dono, peso: peso,
      lotes: [{ classe: m.classe, liga: m.liga, lote: m.lote, dono: m.dono, peso: peso }] };
    const ev = (NOME_MOV[m.mov] || m.mov) + (m.destinoTipo ? ' ' + (NOME_DESTINO[m.destinoTipo] || '') + (m.destino ? ' ' + m.destino : '') : '') + ' ' + m.data;
    return svgMaterial(r2, ev);
  }
  function imprimirMovimento(r, m) { imprimirSvgs('Etiqueta ' + r.id + ' · ' + (NOME_MOV[m.mov] || m.mov), [svgMovimento(r, m)]); }
  // Várias de uma vez (ex.: as saídas do período): pares = [{ r: recipiente, m: movimento }]
  function imprimirMovimentos(pares) { imprimirSvgs('Etiquetas do material · saídas', pares.map(function (p) { return svgMovimento(p.r, p.m); })); }

  // Uma etiqueta por página, ocupando o papel escolhido (etiqueta 100 × 50 ou A4 deitada)
  function imprimirSvgs(titulo, svgs) {
    const w = abrir(titulo);
    if (!w) return;
    w.document.write('<style>@page{size:landscape;margin:0}html,body{margin:0;padding:0;background:#fff}' +
      '*{-webkit-print-color-adjust:exact !important;print-color-adjust:exact !important;box-sizing:border-box}' +
      '.pg{width:100vw;height:100vh;display:flex;align-items:center;justify-content:center;overflow:hidden;page-break-after:always;break-after:page}' +
      '.pg:last-child{page-break-after:auto;break-after:auto}.pg svg{width:100%;height:100%;display:block}</style></head><body>' +
      svgs.map(function (s) { return '<div class="pg">' + s + '</div>'; }).join('') + fimImpressao());
    w.document.close();
  }

  // ---------- Ficha de movimentação (para preencher à mão) ----------
  function imprimirFicha(folhas) {
    folhas = Math.max(1, Math.min(20, Number(folhas) || 1));
    const w = abrir('Ficha · Sucata e Retorno');
    if (!w) return;
    const linhas = new Array(13).fill('<tr><td></td><td></td><td></td><td></td><td></td><td></td><td></td><td></td><td></td><td></td></tr>').join('');
    let html = '';
    for (let i = 0; i < folhas; i++) {
      html += '<div class="folha' + (i < folhas - 1 ? ' quebra' : '') + '">' +
        '<h2>FICHA DE MOVIMENTAÇÃO · SUCATA E RETORNO</h2>' +
        '<div class="cab"><span>Operador: ________________________________</span><span>Folha nº ______</span></div>' +
        '<table><thead><tr><th style="width:9%">DATA</th><th style="width:7%">HORA</th><th style="width:11%">RECIPIENTE</th><th style="width:8%">AÇÃO<br><small>E · T · P · M</small></th>' +
        '<th style="width:7%">TIPO<br><small>R · S</small></th><th style="width:9%">LIGA</th><th style="width:10%">LOTE</th><th style="width:9%">PESO (kg)</th><th>DESTINO / CORRIDA / NOVO ENDEREÇO</th><th style="width:9%">VISTO</th></tr></thead>' +
        '<tbody>' + linhas + '</tbody></table>' +
        '<div class="leg"><p>AÇÃO: E = Entrar (pesar o que colocou) · T = Tirar (pesar o que tirou) · P = Pesar o recipiente (conferência) · M = Mover para outro endereço</p>' +
        '<p>TIPO: R = Retorno · S = Sucata &nbsp;&nbsp;|&nbsp;&nbsp; DESTINO do T: Forno + nº da corrida · Venda · Devolução ao cliente · Outro &nbsp;&nbsp;|&nbsp;&nbsp; Material de cliente: escreva o nome do cliente</p></div>' +
        '<div class="ass"><span>Lançado no sistema por: ______________________ em ____/____/______</span><span>Visto do responsável: ______________________</span></div></div>';
    }
    w.document.write('<style>@page{size:A4 landscape;margin:10mm}body{font-family:Arial,sans-serif;margin:0;color:#000;background:#fff}' +
      '.folha{display:flex;flex-direction:column;min-height:182mm}.quebra{page-break-after:always;break-after:page}' +
      'h2{font-size:17px;margin:0 0 6px}.cab{display:flex;justify-content:space-between;font-size:12.5px;margin-bottom:8px}' +
      'table{width:100%;border-collapse:collapse}th,td{border:1px solid #000;font-size:11px;padding:3px 4px;text-align:center}th{font-weight:bold}th small{font-weight:normal;font-size:9.5px}' +
      'td{height:9mm}.leg{font-size:10.5px;margin-top:6px}.leg p{margin:2px 0}' +
      '.ass{display:flex;justify-content:space-between;font-size:12px;margin-top:auto;padding-top:10px}</style></head><body>' + html + fimImpressao());
    w.document.close();
  }

  // ---------- Folha do mapa: 1) mapa das ruas  2) lista e totais ----------
  // recs = recipientes (já filtrados pela tela); filtro = texto do filtro
  function imprimirMapa(recs, filtro) {
    const w = abrir('Mapa · Sucata e Retorno');
    if (!w) return;
    const total = recs.reduce(function (s, r) { return s + r.peso; }, 0);
    const emitido = new Date().toLocaleString('pt-BR');
    const sub = '<div class="sub">' + recs.length + ' recipiente' + (recs.length === 1 ? '' : 's') + ' &nbsp;|&nbsp; ' + kg(total) + ' kg' +
      (filtro ? ' &nbsp;|&nbsp; Filtro: ' + esc(filtro) : '') + ' &nbsp;|&nbsp; Emitido em: ' + esc(emitido) + '</div>';

    // Folha 1 — mapa
    const ruas = {}, fora = [];
    recs.forEach(function (r) {
      const p = partesEnd(r.endereco);
      if (!p) { fora.push(r); return; }
      (ruas[p.rua] = ruas[p.rua] || []).push(Object.assign({ _p: p }, r));
    });
    const caixa = function (r) {
      const corpo = r.lotes.length
        ? r.lotes.map(function (l) { return '<div>' + esc(l.liga) + ' · ' + esc(nomeLote(l.lote)) + ' · ' + kg(l.peso) + ' kg</div>'; }).join('') +
          (r.lotes.length > 1 ? '<div>Total ' + kg(r.peso) + ' kg</div>' : '') +
          (ehCliente(r.dono) ? '<div>CLIENTE: ' + esc(r.dono) + '</div>' : '')
        : '<div><i>recipiente vazio</i></div>';
      return '<div class="rc"><div class="rid">' + esc(r.id) + (r.classe ? ' · ' + (r.classe === 'RETORNO' ? 'R' : 'S') : '') + '</div>' + corpo + '</div>';
    };
    let mapa = '';
    Object.keys(ruas).map(Number).sort(function (a, b) { return a - b; }).forEach(function (n) {
      const l = ruas[n];
      const maxPos = Math.max(7, Math.max.apply(null, l.map(function (r) { return r._p.pos; })));   // fileira: posições 1 a 7
      const andares = ['A'].concat(l.map(function (r) { return r._p.andar; })).filter(function (a, i, arr) { return arr.indexOf(a) === i; }).sort().reverse();
      let t = '<div class="rua"><table><thead><tr><th class="and">RUA ' + n + '</th>';
      for (let p = 1; p <= maxPos; p++) t += '<th>' + p + '</th>';
      t += '</tr></thead><tbody>';
      andares.forEach(function (a) {
        t += '<tr><th class="and">' + a + '</th>';
        for (let p = 1; p <= maxPos; p++) {
          const aqui = l.filter(function (r) { return r._p.andar === a && r._p.pos === p; });
          t += '<td>' + (aqui.length ? aqui.map(caixa).join('') : '<i class="vz">espaço vazio</i>') + '</td>';
        }
        t += '</tr>';
      });
      mapa += t + '</tbody></table></div>';
    });
    if (fora.length) {
      mapa += '<div class="rua"><table><thead><tr><th class="and">FORA DAS RUAS</th><th>Recipientes</th></tr></thead><tbody>' +
        fora.map(function (r) { return '<tr><th class="and">' + esc(r.endereco || '—') + '</th><td class="esq">' + caixa(r) + '</td></tr>'; }).join('') + '</tbody></table></div>';
    }

    // Folha 2 — lista e totais
    const linhas = [];
    recs.forEach(function (r) {
      if (!r.lotes.length) { linhas.push('<tr><td>' + esc(r.endereco) + '</td><td>' + esc(r.id) + '</td><td>' + esc(NOME_REC[r.tipo] || r.tipo) + '</td><td colspan="4"><i>recipiente vazio</i></td><td class="n">0,0</td></tr>'); return; }
      r.lotes.forEach(function (l) {
        linhas.push('<tr><td>' + esc(r.endereco) + '</td><td>' + esc(r.id) + '</td><td>' + esc(NOME_REC[r.tipo] || r.tipo) + '</td><td>' + esc(NOME_CLASSE[l.classe] || l.classe) + '</td>' +
          '<td>' + esc(l.liga) + '</td><td>' + esc(nomeLote(l.lote)) + '</td><td>' + esc(nomeDono(l.dono)) + '</td><td class="n">' + kg(l.peso) + '</td></tr>');
      });
    });
    const tot = totais(recs);
    const linhasTot = ['RETORNO', 'SUCATA'].map(function (c) {
      const ls = tot.porLiga.filter(function (x) { return x.classe === c; });
      if (!ls.length) return '';
      return ls.map(function (x) { return '<tr><td>' + esc(NOME_CLASSE[c]) + '</td><td>' + esc(x.liga) + '</td><td class="n">' + kg(x.peso) + '</td></tr>'; }).join('') +
        '<tr><td colspan="2">Total ' + esc(NOME_CLASSE[c].toLowerCase()) + '</td><td class="n">' + kg(tot[c]) + '</td></tr>';
    }).join('');

    w.document.write('<style>@page{size:A4 landscape;margin:10mm}body{font-family:Arial,sans-serif;margin:0;color:#000;background:#fff}' +
      'h2{font-size:17px;margin:0 0 4px}.sub{font-size:11.5px;margin-bottom:8px}' +
      'table{width:100%;border-collapse:collapse}th,td{border:1px solid #000;font-size:10.5px;padding:3px 4px;text-align:left;vertical-align:top;font-weight:normal}' +
      'th{font-weight:bold}thead{display:table-header-group}tr{page-break-inside:avoid;break-inside:avoid}' +
      '.rua{margin-bottom:8px;page-break-inside:avoid;break-inside:avoid}.rua td{width:13%}.rua th.and{width:6%;text-align:center;vertical-align:middle}.rua td.esq{width:auto}' +
      '.rc{border-top:1px dashed #000;padding:2px 0}.rc:first-child{border-top:0}.rid{text-decoration:underline}i.vz{font-size:9.5px}' +
      '.n{text-align:right;white-space:nowrap}.quebra{page-break-before:always;break-before:page}' +
      '.tot{width:55%;margin-top:10px}.ass{display:flex;justify-content:space-between;font-size:12px;margin-top:16px}</style></head><body>' +
      '<h2>MAPA · SUCATA E RETORNO</h2>' + sub + (mapa || '<p>Nada neste filtro.</p>') +
      '<div class="quebra"><h2>LISTA E TOTAIS · SUCATA E RETORNO</h2>' + sub +
      '<table><thead><tr><th>ENDEREÇO</th><th>RECIPIENTE</th><th>RECIPIENTE TIPO</th><th>TIPO</th><th>LIGA</th><th>LOTE</th><th>DONO</th><th class="n">PESO (kg)</th></tr></thead><tbody>' + linhas.join('') + '</tbody></table>' +
      '<table class="tot"><thead><tr><th>TIPO</th><th>LIGA</th><th class="n">PESO (kg)</th></tr></thead><tbody>' + linhasTot +
      '<tr><td colspan="2">Material de cliente</td><td class="n">' + kg(tot.cliente) + '</td></tr>' +
      '<tr><td colspan="2">Total geral</td><td class="n">' + kg(tot.geral) + '</td></tr></tbody></table>' +
      '<div class="ass"><span>Emitido em: ' + esc(emitido) + '</span><span>Visto do responsável: ______________________</span></div></div>' + fimImpressao());
    w.document.close();
  }

  // Totais por tipo e liga (e de cliente)
  function totais(recs) {
    const t = { RETORNO: 0, SUCATA: 0, cliente: 0, geral: 0, porLiga: [] }, m = {};
    recs.forEach(function (r) {
      r.lotes.forEach(function (l) {
        t[l.classe] = (t[l.classe] || 0) + l.peso;
        t.geral += l.peso;
        if (ehCliente(l.dono)) t.cliente += l.peso;
        const k = l.classe + '|' + l.liga;
        if (!m[k]) { m[k] = { classe: l.classe, liga: l.liga, peso: 0 }; t.porLiga.push(m[k]); }
        m[k].peso += l.peso;
      });
    });
    t.porLiga.sort(function (a, b) { return b.peso - a.peso; });
    return t;
  }

  function abrir(titulo) {
    const w = window.open('', '_blank');
    if (!w) { Ui.toast('O navegador bloqueou a janela de impressão. Libere pop-ups para este site.', 'erro'); return null; }
    w.document.write('<!DOCTYPE html><html><head><meta charset="UTF-8"><title>' + esc(titulo) + '</title>');
    return w;
  }
  function fimImpressao() { return '<script>window.onload=function(){window.print();};<\/script></body></html>'; }

  return {
    TIPOS_REC: TIPOS_REC, NOME_REC: NOME_REC, NOME_CLASSE: NOME_CLASSE, NOME_DESTINO: NOME_DESTINO, NOME_MOV: NOME_MOV, DONO_CASA: DONO_CASA,
    esc: esc, kg: kg, nomeLote: nomeLote, nomeDono: nomeDono, ehCliente: ehCliente, idRec: idRec, partesEnd: partesEnd, totais: totais,
    svgEtiqueta: svgEtiqueta, imprimirEtiquetas: imprimirEtiquetas, svgMaterial: svgMaterial, imprimirMaterial: imprimirMaterial, imprimirMovimento: imprimirMovimento, imprimirMovimentos: imprimirMovimentos, imprimirFicha: imprimirFicha, imprimirMapa: imprimirMapa
  };
})();
