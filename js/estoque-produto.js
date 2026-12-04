// ============================================================
// estoque-produto.js — apoio das páginas Estoque de Produtos
// (Lançamento e Consulta): nomes, formato e a ETIQUETA de estoque.
//
// Etiqueta: mesmo tamanho da etiqueta de OP do PCP (100 × 50 mm),
// preto no branco. Esquerda: ESTOQUE PROMETALS (topo), código, tipo,
// lado (com moldura) e a data do inventário (rodapé). Direita: QR e o
// código da etiqueta (EST-0042) embaixo. O QR é o LINK da Saída com a
// etiqueta preenchida (estprod.html?etq=EST-0042): a câmera do celular abre direto.
// QR: js/qrcode.js (qrcode-generator, licença MIT).
// ============================================================
window.EstProd = (function () {
  const TIPOS = [['SEGMENTO', 'Segmento'], ['DISCO', 'Disco'], ['JOGO', 'Jogo'], ['TERCEIROS', 'Terceiros']];
  const NOME_TIPO = { SEGMENTO: 'Segmento', DISCO: 'Disco', JOGO: 'Jogo', TERCEIROS: 'Terceiros' };
  const NOME_LADO = { LD: 'LD', LE: 'LE', NA: 'N/A' };
  const NOME_DESTINO = { PEDIDO: 'Pedido', OP: 'OP', OUTRO: '' };

  function esc(v) { return String(v === null || v === undefined ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  // Mesma regra do servidor (27_EstoqueProduto.gs): segmento e disco sem as letras
  function codigo(codProduto, tipo) {
    const c = String(codProduto || '').toUpperCase().replace(/\s+/g, '');
    if (tipo !== 'SEGMENTO' && tipo !== 'DISCO') return c;
    const base = c.replace(/^[A-Z]+/, '').replace(/^(\d+)(TF|TT|SF|ST|F|T)(?=\d)/, '$1');
    return /\d/.test(base) ? base : c;
  }
  function descricao(codProduto, descProduto, tipo) {
    if (tipo !== 'SEGMENTO' && tipo !== 'DISCO') return descProduto || codProduto;
    const m = /^(\d+)(TF|TT|SF|ST|F|T)(?=\d)/.exec(String(codProduto || '').toUpperCase().replace(/\s+/g, '').replace(/^[A-Z]+/, ''));
    return tipo + (m ? ' ' + m[1] + '"' : '');
  }
  // "est-42", "42", "EST-0042" → "EST-0042"
  function idEtiqueta(v) { const m = /(\d+)/.exec(String(v || '')); return m ? 'EST-' + String(Number(m[1])).padStart(4, '0') : ''; }
  // Linha do tipo na etiqueta: segmento/disco com o diâmetro; jogo/terceiros só o tipo
  function linhaTipo(p) { return p.tipo === 'SEGMENTO' || p.tipo === 'DISCO' ? p.descricao : p.tipo; }

  // Link que o QR abre: a página de Lançamento (mesma pasta do sistema) já na Saída
  function linkEtiqueta(id) {
    return location.href.split('#')[0].split('?')[0].replace(/[^/]*$/, '') + 'estprod.html?etq=' + encodeURIComponent(id);
  }

  function qrSvg(texto) {
    if (typeof qrcode !== 'function') return '';
    const q = qrcode(0, 'M');
    q.addData(texto);
    q.make();
    return q.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
  }

  // HTML de uma etiqueta (p = posição devolvida pelo servidor)
  function htmlEtiqueta(p, quebra) {
    const inv = String(p.ultInv || '').slice(0, 10);
    return '<div class="etq' + (quebra ? ' quebra' : '') + '">' +
      '<div class="c1"><div class="tit">ESTOQUE PROMETALS</div>' +
        '<div class="meio"><div class="big">' + esc(p.cod) + '</div><div class="tipo">' + esc(linhaTipo(p)) + '</div>' +
        '<div><span class="lado">' + esc(NOME_LADO[p.lado] || p.lado) + '</span></div></div>' +
        '<div class="rod">' + (inv ? 'Inventário ' + esc(inv) : '') + '</div></div>' +
      '<div class="c2"><div class="qr">' + qrSvg(linkEtiqueta(p.id)) + '</div><div class="est">' + esc(p.id) + '</div></div></div>';
  }

  const CSS_ETIQUETA =
    '@page{size:100mm 50mm;margin:0}html,body{margin:0;padding:0;width:100mm}' +
    '*{-webkit-print-color-adjust:exact !important;print-color-adjust:exact !important;box-sizing:border-box}' +
    '.etq{width:100mm;height:50mm;background:#fff;color:#000;padding:3mm 4mm;display:grid;grid-template-columns:1fr 34mm;gap:3mm;font-family:Arial,sans-serif;overflow:hidden}' +
    '.etq.quebra{page-break-after:always;break-after:page}' +
    '.c1{display:flex;flex-direction:column;justify-content:space-between;min-width:0}' +
    '.meio{flex:1;display:flex;flex-direction:column;justify-content:space-evenly;padding-left:5mm;min-width:0}' +
    '.tit{font-size:9pt;font-weight:bold;letter-spacing:.3px}' +
    '.big{font-size:22pt;font-weight:bold;line-height:1;white-space:nowrap;overflow:hidden}' +
    '.tipo{font-size:12pt;line-height:1.2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
    '.lado{display:inline-block;font-size:16pt;font-weight:bold;border:2px solid #000;border-radius:2mm;padding:0 2.5mm;line-height:1.2}' +
    '.rod{font-size:7.5pt}' +
    '.c2{display:flex;flex-direction:column;align-items:center;justify-content:space-evenly}' +
    '.qr svg{width:27mm;height:27mm;display:block}' +
    '.est{font-size:18pt;font-weight:bold;line-height:1;white-space:nowrap;margin-top:2mm}';

  // Abre a janela de impressão com 1 etiqueta (ou várias) por página
  function imprimirEtiquetas(lista, copias) {
    copias = Math.max(1, Math.min(50, Number(copias) || 1));
    let html = '';
    const todas = [];
    lista.forEach(function (p) { for (let i = 0; i < copias; i++) todas.push(p); });
    todas.forEach(function (p, k) { html += htmlEtiqueta(p, k < todas.length - 1); });
    const w = window.open('', '_blank');
    if (!w) { Ui.toast('O navegador bloqueou a janela de impressão. Libere pop-ups para este site.', 'erro'); return; }
    w.document.write('<!DOCTYPE html><html><head><meta charset="UTF-8"><title>Etiqueta ' + esc(lista.length === 1 ? lista[0].id : 'estoque') + '</title><style>' +
      CSS_ETIQUETA + '</style></head><body>' + html + '<script>window.onload=function(){window.print();};<\/script></body></html>');
    w.document.close();
  }

  return { TIPOS: TIPOS, NOME_TIPO: NOME_TIPO, NOME_LADO: NOME_LADO, NOME_DESTINO: NOME_DESTINO, esc: esc,
    codigo: codigo, descricao: descricao, idEtiqueta: idEtiqueta, linkEtiqueta: linkEtiqueta, htmlEtiqueta: htmlEtiqueta, CSS_ETIQUETA: CSS_ETIQUETA,
    imprimirEtiquetas: imprimirEtiquetas };
})();
