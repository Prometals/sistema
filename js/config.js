// ============================================================
// config.js — Configuração do sistema (o ÚNICO arquivo que muda
// quando o backend é publicado de novo com outra URL).
// ============================================================
const CONFIG = {
  // URL do App da Web do Apps Script (termina em /exec).
  // Apps Script › Implantar › Gerenciar implantações › copiar "URL do app da Web".
  API_URL: 'https://script.google.com/macros/s/AKfycbwtiIyZ3ODFUV3g5X12EImnwFDLL9QHBw9gYXo4lILX67XHlCGb5GiyX9xHsw17e7JgHw/exec',

  VERSAO: '1.0.0',

  // Páginas já construídas. As outras aparecem no menu com a etiqueta
  // "em breve" até ficarem prontas (evita link quebrado durante a Fase 5).
  PAGINAS_PRONTAS: ['inicio', 'coletor', 'consulta', 'pcp', 'mapa', 'producao', 'gerencial', 'fusao', 'historico', 'manutencao', 'relmanutencao', 'comercial', 'plano', 'refugo', 'qualidade', 'estoque', 'compras', 'estprod', 'estprodcons', 'sucata', 'sucatamapa', 'produtos', 'insumos', 'bi', 'usuarios'],

  // Ícone de cada página no menu (id da página → símbolo do icones.js)
  ICONES: {
    inicio: 'i-home', coletor: 'i-tag', consulta: 'i-busca', pcp: 'i-tabela', mapa: 'i-cal',
    gerencial: 'i-clip', fusao: 'i-fogo', historico: 'i-hist', manutencao: 'i-ferramenta', relmanutencao: 'i-imp', comercial: 'i-moeda', plano: 'i-lista',
    producao: 'i-check', refugo: 'i-alerta', qualidade: 'i-graf', estoque: 'i-pacote', compras: 'i-carrinho', estprod: 'i-tag', estprodcons: 'i-lista', sucata: 'i-volta', sucatamapa: 'i-camadas',
    produtos: 'i-camadas', insumos: 'i-cubo', bi: 'i-tv', usuarios: 'i-usuarios'
  },

  // Tema padrão de cada página (o usuário troca pela lua; a escolha fica salva)
  TEMA_PADRAO: { comercial: 'claro', qualidade: 'claro', compras: 'claro' },

  TEMPO_LIMITE_MS: 45000   // desiste de uma chamada ao servidor depois de 45 s
};
