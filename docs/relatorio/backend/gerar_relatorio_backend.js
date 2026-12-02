// Gera o Relatório Final de Back-end (DOCX), seguindo o roteiro “Relatório Final de Back-end:
// Roteiro de Elaboração”. Imagens em docs/img.
// Uso (duas passadas, para o sumário receber as páginas — ver backend/paginar.py):
//   cd docs/relatorio && npm install && npm run backend
//   soffice --headless --convert-to pdf --outdir backend backend/Relatorio_Final_Backend_GSA.docx

const fs = require("fs");
const path = require("path");
const {
  AlignmentType, BorderStyle, Document, Footer, Header, HeadingLevel, ImageRun, LevelFormat,
  PageBreak, PageNumber, Packer, Paragraph, ShadingType, Table, TableCell, TableRow, TabStopType,
  TextRun, VerticalAlign, WidthType,
} = require("docx");

const IMG = path.join(__dirname, "..", "..", "img");
const SAIDA = path.join(__dirname, "Relatorio_Final_Backend_GSA.docx");
const ARQ_PAGINAS = path.join(__dirname, "paginas.json");
const PAGINAS = fs.existsSync(ARQ_PAGINAS) ? JSON.parse(fs.readFileSync(ARQ_PAGINAS, "utf8")) : {};

// ---------- Identidade visual ----------
const COR = {
  titulo: "1F3A5F",
  acento: "2A78D6",
  texto: "1A1A1A",
  suave: "5F5E5A",
  borda: "C9CDD2",
  cabecalho: "1F3A5F",
  faixa: "F3F6FA",
  ok: "E3F4EA", okTexto: "1E6B3A",
  parcial: "FFF1D1", parcialTexto: "7A5300",
  nao: "ECEEF1", naoTexto: "44505C",
  codigo: "F4F5F7",
};
const FONTE = "Calibri";
const MONO = "Courier New";
const LARGURA = 9638; // A4 com margens de 2 cm, em DXA

// ---------- Numeração de tabelas e figuras ----------
// A ordem abaixo é a ordem em que aparecem no documento; o texto usa [[T:chave]] e [[F:chave]].
const ORDEM_TAB = [
  "escopo", "rnf", "manifestos", "stack", "convencoes", "config", "simulador", "endpoints",
  "codigos", "tabelas", "perfis", "praticas", "limitacoes", "integracoes", "ambientes", "ci",
  "piramide", "validacao", "malha", "cronograma", "marcos", "divida", "pendencias", "anexos",
];
const ORDEM_FIG = ["fluxo", "arquitetura", "simulador", "swagger", "er", "comparacao", "cronograma"];
const DEFINIDAS = { T: [], F: [] };

function numerar(texto) {
  return texto.replace(/\[\[(T|F):([a-z_]+)\]\]/g, (_, tipo, chave) => {
    const ordem = tipo === "T" ? ORDEM_TAB : ORDEM_FIG;
    const i = ordem.indexOf(chave);
    if (i < 0) throw new Error(`referência desconhecida: ${tipo}:${chave}`);
    return String(i + 1);
  });
}

function registrar(texto) {
  const m = texto.match(/^(Tabela|Figura) \[\[(T|F):([a-z_]+)\]\] —/);
  if (!m) throw new Error(`rótulo sem numeração automática: ${texto}`);
  DEFINIDAS[m[2]].push(m[3]);
}

// ---------- Auxiliares ----------
const t = (texto, opts = {}) => new TextRun({ text: numerar(texto), font: FONTE, ...opts });
const b = (texto, opts = {}) => t(texto, { bold: true, ...opts });
const mono = (texto, opts = {}) => new TextRun({ text: numerar(texto), font: MONO, size: 18, ...opts });

function p(conteudo, opts = {}) {
  const children = typeof conteudo === "string" ? [t(conteudo)] : conteudo;
  return new Paragraph({
    children,
    alignment: AlignmentType.JUSTIFIED,
    spacing: { after: 110, line: 276 },
    ...opts,
  });
}

const TITULOS = [];
function h1(texto, novaPagina = false) {
  TITULOS.push(texto);
  return new Paragraph({
    heading: HeadingLevel.HEADING_1,
    pageBreakBefore: novaPagina,
    children: [t(texto)],
  });
}

function h2(texto) {
  return new Paragraph({ heading: HeadingLevel.HEADING_2, children: [t(texto)] });
}

function h3(texto) {
  return new Paragraph({
    keepNext: true,
    spacing: { before: 160, after: 60 },
    children: [t(texto, { bold: true, color: COR.titulo, size: 22 })],
  });
}

function bullet(conteudo, nivel = 0) {
  const children = typeof conteudo === "string" ? [t(conteudo)] : conteudo;
  return new Paragraph({
    numbering: { reference: "marcadores", level: nivel },
    children,
    alignment: AlignmentType.JUSTIFIED,
    spacing: { after: 80, line: 276 },
  });
}

// item com rótulo em negrito: “Rótulo: texto”
const item = (rotulo, ...resto) => bullet([b(`${rotulo}: `), ...resto.map((r) => (typeof r === "string" ? t(r) : r))]);

function legenda(texto) {
  return new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { before: 60, after: 240 },
    children: [t(texto, { italics: true, size: 18, color: COR.suave })],
  });
}

function rotuloTabela(texto) {
  registrar(texto);
  return new Paragraph({
    keepNext: true,
    spacing: { before: 200, after: 80 },
    children: [t(texto, { bold: true, size: 19, color: COR.titulo })],
  });
}

function dimensoesPng(caminho) {
  const buf = fs.readFileSync(caminho);
  return { largura: buf.readUInt32BE(16), altura: buf.readUInt32BE(20) };
}

function figura(arquivo, larguraPol, textoLegenda, novaPagina = false) {
  registrar(textoLegenda);
  const caminho = path.join(IMG, arquivo);
  const { largura, altura } = dimensoesPng(caminho);
  const w = Math.round(larguraPol * 96);
  const h = Math.round((w * altura) / largura);
  return [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 120, after: 0 },
      keepNext: true,
      pageBreakBefore: novaPagina,
      children: [
        new ImageRun({
          type: "png",
          data: fs.readFileSync(caminho),
          transformation: { width: w, height: h },
          altText: { title: numerar(textoLegenda), description: numerar(textoLegenda), name: arquivo },
        }),
      ],
    }),
    legenda(textoLegenda),
  ];
}

const bordaFina = { style: BorderStyle.SINGLE, size: 4, color: COR.borda };
const BORDAS = { top: bordaFina, bottom: bordaFina, left: bordaFina, right: bordaFina };

function celula(conteudo, largura, opts = {}) {
  const { fundo, negrito, cor, alinhamento, tamanho, monoespacado } = opts;
  const children = [
    new Paragraph({
      alignment: alinhamento || AlignmentType.LEFT,
      spacing: { before: 0, after: 0, line: 252 },
      children: (Array.isArray(conteudo) ? conteudo : [conteudo]).map((c) =>
        typeof c === "string"
          ? (monoespacado ? mono : t)(c, { bold: negrito, color: cor, size: tamanho || (monoespacado ? 16 : 18) })
          : c,
      ),
    }),
  ];
  return new TableCell({
    width: { size: largura, type: WidthType.DXA },
    borders: BORDAS,
    shading: fundo ? { type: ShadingType.CLEAR, color: "auto", fill: fundo } : undefined,
    margins: { top: 45, bottom: 45, left: 100, right: 100 },
    verticalAlign: VerticalAlign.CENTER,
    children,
  });
}

function tabela(colunas, linhas, opts = {}) {
  const total = colunas.reduce((s, c) => s + c.largura, 0);
  const larguras = colunas.map((c) => Math.round((c.largura * LARGURA) / total));
  const cab = new TableRow({
    tableHeader: true,
    children: colunas.map((c, j) =>
      celula(c.titulo, larguras[j], { fundo: COR.cabecalho, negrito: true, cor: "FFFFFF" }),
    ),
  });
  const corpo = linhas.map(
    (linha, i) =>
      new TableRow({
        cantSplit: true,
        children: linha.map((valor, j) => {
          const fmt = (opts.formatar && opts.formatar(valor, j, linha)) || {};
          const zebra = opts.zebra && i % 2 === 1 ? COR.faixa : undefined;
          return celula(valor, larguras[j], { fundo: zebra, ...fmt });
        }),
      }),
  );
  return new Table({
    width: { size: LARGURA, type: WidthType.DXA },
    columnWidths: larguras,
    rows: [cab, ...corpo],
  });
}

function estado(valor) {
  const v = String(valor);
  if (/^(Implementad|Concluíd|Sim|Atendid|Aprovad|Em uso|Configurad|Executad)/.test(v))
    return { fundo: COR.ok, cor: COR.okTexto, negrito: true };
  if (/^(Parcial|Preparad|Exemplo|Opcional|A fazer|Pendente|Externa)/.test(v))
    return { fundo: COR.parcial, cor: COR.parcialTexto, negrito: true };
  if (/^(Não|Fora)/.test(v)) return { fundo: COR.nao, cor: COR.naoTexto, negrito: true };
  return null;
}

function espaco(pts = 120) {
  return new Paragraph({ spacing: { before: 0, after: pts }, children: [] });
}

function blocoCodigo(linhas) {
  return linhas.map(
    (linha, i) =>
      new Paragraph({
        shading: { type: ShadingType.CLEAR, color: "auto", fill: COR.codigo },
        spacing: { before: i === 0 ? 80 : 0, after: i === linhas.length - 1 ? 140 : 0, line: 204 },
        indent: { left: 160, right: 160 },
        keepLines: true,
        keepNext: i < linhas.length - 1,
        children: [mono(linha.replace(/ /g, " "), { size: 16 })],
      }),
  );
}

function quadro(titulo, linhas, fundo = COR.faixa) {
  const filhos = [
    new Paragraph({ spacing: { before: 40, after: 60 }, children: [b(titulo, { color: COR.titulo })] }),
    ...linhas.map((l) => p(typeof l === "string" ? [t(l)] : l, { spacing: { after: 60, line: 276 } })),
  ];
  return new Table({
    width: { size: LARGURA, type: WidthType.DXA },
    columnWidths: [LARGURA],
    rows: [
      new TableRow({
        cantSplit: true,
        children: [
          new TableCell({
            width: { size: LARGURA, type: WidthType.DXA },
            borders: BORDAS,
            shading: { type: ShadingType.CLEAR, color: "auto", fill: fundo },
            margins: { top: 100, bottom: 100, left: 180, right: 180 },
            children: filhos,
          }),
        ],
      }),
    ],
  });
}


// ---------- Dados do projeto ----------
const EQUIPE = [
  ["Délcio Farias Dias Neto", "04183547", "Líder técnico — arquitetura e motor de cálculo"],
  ["João Pedro Bezerra dos Santos Ranieri", "04184381", "Banco de dados — modelagem, ORM e migrações"],
  ["Erick Eduardo Campos Matias", "04186589", "API — endpoints de cadastro e de leituras"],
  ["Nelson Paulo Santiago Barroso", "04180548", "Qualidade e documentação — testes, Swagger e relatórios"],
];
const REPOSITORIO = "https://github.com/DelcioFDNeto/GSA";

// ---------- Capa ----------
function capa() {
  return [
    espaco(500),
    p([t("BACK-END FRAMEWORKS", { bold: true, color: COR.acento, size: 22, characterSpacing: 40 })], { alignment: AlignmentType.LEFT }),
    p([t("Relatório Final de Back-end", { bold: true, color: COR.titulo, size: 56 })], { alignment: AlignmentType.LEFT, spacing: { after: 60 } }),
    p([t("GSA — Sistema de Gestão Semafórica Adaptativa", { color: COR.titulo, size: 34 })], { alignment: AlignmentType.LEFT, spacing: { after: 100 } }),
    p([t("Documentação técnica da camada de servidor do MVP", { italics: true, color: COR.suave, size: 24 })], { alignment: AlignmentType.LEFT, spacing: { after: 560 } }),
    p([b("Equipe", { color: COR.titulo, size: 24 })], { alignment: AlignmentType.LEFT, spacing: { after: 100 } }),
    tabela(
      [
        { titulo: "Integrante", largura: 3700 },
        { titulo: "Matrícula", largura: 1300 },
        { titulo: "Função no projeto", largura: 4638 },
      ],
      EQUIPE,
      { zebra: true },
    ),
    espaco(240),
    p([b("Orientador: "), t("Wilson Cosmos")], { alignment: AlignmentType.LEFT, spacing: { after: 60 } }),
    p([b("Disciplina: "), t("Back-end Frameworks")], { alignment: AlignmentType.LEFT, spacing: { after: 60 } }),
    p([b("Repositório oficial: "), t(REPOSITORIO)], { alignment: AlignmentType.LEFT, spacing: { after: 60 } }),
    p([b("Versão do back-end: "), t("1.2.0")], { alignment: AlignmentType.LEFT, spacing: { after: 60 } }),
    p([b("Data: "), t("2 de dezembro de 2026")], { alignment: AlignmentType.LEFT }),
    new Paragraph({ children: [new PageBreak()] }),
  ];
}

// ---------- Sumário ----------
const SECOES = [
  "1. Objetivo do Documento",
  "2. Escopo do MVP e Contexto do Back-end",
  "3. Repositório Oficial e Organização do Código",
  "4. Stack Técnico do Back-end",
  "5. Arquitetura e Organização Interna",
  "6. API — Modelagem e Documentação",
  "7. Banco de Dados e Persistência",
  "8. Autenticação, Autorização e Segurança",
  "9. APIs Externas e Integrações",
  "10. Deploy, Infraestrutura e Ambientes",
  "11. Testes e Qualidade do Back-end",
  "12. Cronograma e Histórico de Desenvolvimento",
  "13. Desafios Técnicos e Lições Aprendidas",
  "14. Próximos Passos e Evolução Técnica",
  "15. Referências e Anexos",
  "Apêndice A — Exemplos de Documentação de Endpoints",
  "Apêndice B — Checklist Final de Revisão",
];

function sumario() {
  return [
    new Paragraph({ heading: HeadingLevel.HEADING_1, children: [t("Sumário")] }),
    ...SECOES.map(
      (s) =>
        new Paragraph({
          tabStops: [{ type: TabStopType.RIGHT, position: LARGURA, leader: "dot" }],
          spacing: { after: 110, line: 276 },
          children: [t(s, { size: 21 }), t(`\t${PAGINAS[s] || "—"}`, { size: 21 })],
        }),
    ),
  ];
}

// ---------- 1 ----------
function secao1() {
  return [
    h1("1. Objetivo do Documento", true),
    p("Este relatório documenta a camada de servidor (back-end) do MVP do Sistema de Gestão Semafórica Adaptativa (GSA): os frameworks e bibliotecas utilizados, a arquitetura interna, a API, o banco de dados, os mecanismos de segurança, as integrações, a infraestrutura de execução, a estratégia de testes e o histórico de desenvolvimento."),
    p("O documento foi escrito para ser autocontido. Um leitor técnico que não participou do projeto deve conseguir, apenas com este relatório e com o repositório oficial, entender a arquitetura, reproduzir o ambiente de execução e dar continuidade ao desenvolvimento. Por isso, cada afirmação sobre o código indica o arquivo ou o comando em que pode ser conferida."),
    quadro("Escopo e convenções do documento", [
      [b("Versão descrita: "), t("back-end 1.2.0, repositório "), mono(REPOSITORIO), t(".")],
      [b("Medições: "), t("testes, cobertura, benchmark e validação em ambiente limpo executados em 2 de dezembro de 2026 (seção 11). Os números da simulação de tráfego vêm de demanda sintética e não são medições em campo.")],
      [b("Convenções: "), t("rotas, arquivos e comandos aparecem em fonte monoespaçada; “JSON” refere-se sempre ao formato com chaves em camelCase usado pela API.")],
    ]),
  ];
}

// ---------- 2 ----------
function secao2() {
  return [
    h1("2. Escopo do MVP e Contexto do Back-end"),
    p("O GSA calcula automaticamente a temporização de semáforos a partir do volume real de tráfego. Um sistema externo de visão computacional conta os veículos de cada via e envia as contagens ao back-end; o back-end aplica regras de negócio configuráveis, calcula o tempo de verde de cada semáforo e guarda o histórico de leituras, ciclos e falhas. A decisão de temporização não usa inteligência artificial: a visão computacional apenas conta veículos, e o cálculo segue regras determinísticas e auditáveis."),
    h2("2.1 Papel do back-end no produto"),
    item("Regras de negócio", "cálculo de demanda, classificação do fluxo, distribuição do verde entre estágios (regra proporcional ou de Webster), limites de verde mínimo e máximo e modo de segurança."),
    item("Persistência", "cadastros de cruzamentos, vias, semáforos e usuários; leituras de tráfego; ciclos calculados; falhas; parâmetros do algoritmo."),
    item("Autenticação e autorização", "login com token JWT para administradores e operadores e chave de API para o sistema de detecção."),
    item("Processamento contínuo", "verificação periódica de ausência de leituras e publicação de eventos em tempo real para o painel."),
    item("Integração", "recebimento das contagens enviadas pelo sistema de detecção (YOLO) por meio da API REST."),
    h2("2.2 Escopo do back-end"),
    rotuloTabela("Tabela [[T:escopo]] — Escopo do back-end"),
    tabela(
      [
        { titulo: "Responsabilidade", largura: 2900 },
        { titulo: "Incluída no MVP", largura: 1250 },
        { titulo: "Estado", largura: 1600 },
        { titulo: "Observação", largura: 3888 },
      ],
      [
        ["Autenticação de usuários", "Sim", "Implementada", "E-mail e senha (OAuth2 password flow) com JWT; perfis administrador e operador"],
        ["Autenticação do sistema de detecção", "Sim", "Implementada", "Cabeçalho X-API-Key com chave configurada por variável de ambiente"],
        ["Cadastros de cruzamentos, vias, semáforos e usuários", "Sim", "Implementada", "Validação no servidor; cruzamento com desativação lógica"],
        ["Recebimento de leituras de tráfego", "Sim", "Implementada", "Lote por cruzamento (validação tudo ou nada) e leitura avulsa por via"],
        ["Motor de cálculo (proporcional, Webster, estágios)", "Sim", "Implementada", "Lógica pura em app/motor, sem banco nem HTTP"],
        ["Geração e histórico de ciclos", "Sim", "Implementada", "Um ciclo a cada lote; cálculo manual e simulação sem gravar"],
        ["Consultas de situação e histórico", "Sim", "Implementada", "Situação atual por via e resumo estatístico por período"],
        ["Parâmetros do algoritmo", "Sim", "Implementada", "Editáveis pela API pelo administrador"],
        ["Falhas e modo de segurança", "Sim", "Implementada", "Sem leitura recente, o cruzamento usa o plano fixo"],
        ["Eventos em tempo real (SSE)", "Sim", "Implementada", "Canal em memória, válido para um processo"],
        ["Painel web e simulador visual", "Sim", "Implementada", "Servidos pela própria API; simulador desligado por padrão"],
        ["Detecção de veículos (YOLO)", "Externa", "Exemplo funcional", "Fora da API; validada com vídeo de amostra"],
        ["Deploy em produção", "Parcial", "Preparado", "Docker e blueprint do Render prontos; publicação não realizada"],
        ["Integração com controladores físicos", "Não", "Fora do escopo", "Prevista para a próxima fase"],
        ["Notificações (e-mail, push)", "Não", "Fora do escopo", "Não exigidas pelos requisitos do MVP"],
      ],
      { formatar: (v, j) => (j === 1 || j === 2 ? estado(v) : null) },
    ),
    h2("2.3 Contrato com o frontend e com os clientes da API"),
    p("A comunicação entre as camadas foi definida como API REST com corpo JSON, complementada por Server-Sent Events (SSE) para atualização em tempo real. Os consumidores da API são: o sistema de detecção de veículos (envio de leituras), o painel web ao vivo servido em /painel, o simulador visual em /simulador, a documentação interativa (Swagger UI) e operadores ou administradores que usam a API diretamente."),
    p("O contrato principal — o lote de leituras do requisito RF04 — foi fixado no documento de requisitos e implementado na fase 4 do cronograma (21/09 a 28/09/2026). As mudanças posteriores foram aditivas: campos como regraTemporizacao, estagio, modoOperacao e grauSaturacao entraram na versão 1.1 com valores padrão no banco (migração 0003), de modo que clientes antigos continuaram funcionando. Não há versionamento por URL; a política adotada está na seção 6.4."),
    h2("2.4 Requisitos não funcionais considerados"),
    rotuloTabela("Tabela [[T:rnf]] — Requisitos não funcionais e evidências"),
    tabela(
      [
        { titulo: "Aspecto", largura: 1900 },
        { titulo: "Decisão ou meta", largura: 4100 },
        { titulo: "Evidência", largura: 3638 },
      ],
      [
        ["Desempenho (RNF10)", "Processar um lote e gerar o ciclo bem abaixo do intervalo entre contagens (90 s)", "p95 de 20,0 ms (SQLite) e 27,9 ms (PostgreSQL 16) — seção 11.7"],
        ["Disponibilidade", "O cruzamento nunca fica sem plano; falha de câmera leva ao plano fixo", "Modo de segurança e GET /health — seções 7 e 8"],
        ["Escalabilidade", "Volume do MVP: um lote a cada 90 s por cruzamento, poucos cruzamentos", "Capacidade estimada na seção 14.3; um processo de API"],
        ["Custo", "Somente software livre e planos gratuitos; nenhuma API paga", "Seções 9 e 10"],
        ["Manutenibilidade (RNF09)", "Regras de temporização trocáveis sem alterar rotas nem banco", "Protocolo RegraTemporizacao em app/motor/regras.py"],
        ["Segurança (RNF07)", "Operações de escrita protegidas por perfil ou chave", "Seção 8"],
      ],
      { zebra: true },
    ),
  ];
}

// ---------- 3 ----------
function secao3() {
  return [
    h1("3. Repositório Oficial e Organização do Código"),
    h2("3.1 Link e acesso"),
    p([t("O repositório oficial é público e contém todo o back-end, o painel, o simulador, o sistema de detecção de exemplo, os testes e a documentação: "), mono(REPOSITORIO), t(". A branch padrão é "), mono("main"), t(". Para clonar e executar:")]),
    ...blocoCodigo([
      "git clone https://github.com/DelcioFDNeto/GSA.git && cd GSA",
      "python3.11 -m venv .venv && source .venv/bin/activate",
      "pip install -r requirements-dev.txt",
      "cp .env.example .env      # definir GSA_JWT_SEGREDO e GSA_CHAVE_API_DETECCAO",
      "alembic upgrade head      # cria as tabelas",
      "python -m scripts.seed    # dados de demonstração",
      "uvicorn app.main:app --reload",
    ]),
    p("Esse roteiro foi executado do zero em um clone novo do repositório público, em ambiente Linux com Python 3.11 (seção 11.7): a API subiu, respondeu em /health, /docs e /painel e passou nos cenários da coleção do Postman."),
    h2("3.2 Estrutura de diretórios"),
    ...blocoCodigo([
      "GSA/",
      "├── app/                    # back-end (FastAPI)",
      "│   ├── api/routes/         # controllers: rotas REST e /eventos (SSE)",
      "│   ├── api/deps.py         # sessão do banco, autenticação e perfis",
      "│   ├── services/           # regras de negócio e validações",
      "│   ├── repositories/       # acesso ao banco (SQLAlchemy)",
      "│   ├── motor/              # cálculo da temporização (lógica pura)",
      "│   ├── models/             # entidades do banco (ORM)",
      "│   ├── schemas/            # contratos JSON (Pydantic)",
      "│   ├── core/               # configuração, exceções, segurança, eventos",
      "│   ├── db/                 # engine, sessão e tipos",
      "│   ├── painel/             # painel web ao vivo (HTML, CSS e JS)",
      "│   └── main.py             # aplicação, handlers de erro e tarefas",
      "├── alembic/versions/       # migrações 0001 a 0003",
      "├── simulador/              # simulador visual (opcional, demonstração)",
      "├── deteccao/               # sistema de detecção de exemplo (YOLO)",
      "├── simulacao/              # modelo de filas da simulação comparativa",
      "├── scripts/                # seed, benchmark, exportação da API etc.",
      "├── tests/                  # pytest e tests/js (node --test)",
      "├── docs/                   # relatórios, API, diagramas, imagens e vídeos",
      "├── .github/workflows/      # integração contínua",
      "├── Dockerfile · docker-compose.yml · render.yaml",
      "├── requirements*.txt · pyproject.toml · alembic.ini",
      "└── .env.example · README.md",
    ]),
    h2("3.3 Fluxo de trabalho no Git"),
    p([t("A branch "), mono("main"), t(" guarda a versão estável, destinada ao deploy. A branch "), mono("dev"), t(" concentra a integração do desenvolvimento: as mudanças chegam a ela por pull request de branches "), mono("feature/<assunto>"), t(" ou "), mono("fix/<assunto>"), t(" e seguem de "), mono("dev"), t(" para "), mono("main"), t(" por pull request revisado por outro integrante, com a integração contínua aprovada antes do merge. O fluxo está descrito na seção “Fluxo de trabalho no Git” do README.")]),
    p([t("O repositório foi recriado em 26/11/2026. Nessa ocasião, o histórico anterior foi consolidado no commit "), mono("chore: initial commit"), t(", e o simulador visual entrou em seguida, em 27/11/2026, no commit "), mono("feat: add closed-loop traffic simulator served at /simulador/"), t(". Em 02/12/2026, os ajustes desta entrega — relatório, CI, anexos da API e correção de testes — entraram na branch "), mono("dev"), t(". O detalhamento das fases anteriores está na seção 12, reconstituído a partir do cronograma e dos relatórios parcial e final.")]),
    h2("3.4 Padrão de commits"),
    p([t("A partir da recriação do repositório, a equipe adotou o padrão Conventional Commits (CONVENTIONAL COMMITS, 2019), com os prefixos "), mono("feat:"), t(", "), mono("fix:"), t(", "), mono("docs:"), t(", "), mono("test:"), t(" e "), mono("chore:"), t(". Cada commit deve corresponder a uma mudança coesa — uma funcionalidade, uma correção ou um ajuste de documentação — com o código, os testes e a documentação afetados juntos.")]),
    h2("3.5 Gestão de dependências e versões"),
    rotuloTabela("Tabela [[T:manifestos]] — Manifestos de dependências"),
    tabela(
      [
        { titulo: "Arquivo", largura: 2600 },
        { titulo: "Conteúdo", largura: 4200 },
        { titulo: "Fixação de versões", largura: 2838 },
      ],
      [
        ["requirements.txt", "Dependências de execução da API", "Versões exatas (==)"],
        ["requirements-dev.txt", "Execução + pytest, pytest-cov, Ruff e httpx2", "Versões exatas (==)"],
        ["requirements-yolo.txt", "Sistema de detecção de exemplo (fora da API)", "ultralytics exata; lap e OpenCV com versão mínima"],
        ["pyproject.toml", "Metadados (versão 1.2.0), pytest e Ruff", "Python ≥ 3.11"],
        ["simulador/web/package.json", "Módulos JavaScript do simulador (sem dependências)", "Não se aplica"],
        ["docs/relatorio/package.json", "Gerador dos relatórios (docx)", "package-lock.json"],
      ],
      { zebra: true, formatar: (v, j) => (j === 0 ? { monoespacado: true } : null) },
    ),
    h2("3.6 Qualidade automatizada"),
    item("Ruff", "lint (regras E, F, I, UP e B) e formatação, configurados em pyproject.toml com linhas de até 100 caracteres."),
    item("pytest e pytest-cov", "testes automatizados e medição de cobertura do pacote app/, com mínimo de 90% exigido no CI."),
    item("GitHub Actions", "workflow .github/workflows/ci.yml executado a cada push em main e dev e a cada pull request (detalhes na seção 10.3)."),
    item("Hooks de pré-commit", "não configurados. A verificação local depende de o desenvolvedor rodar ruff e pytest antes do push; o CI é a barreira obrigatória."),
    quadro("Consistência entre relatório e repositório", [
      "As versões citadas neste relatório foram conferidas nos manifestos de dependências; a estrutura de pastas e os exemplos de código correspondem à versão 1.2.0. O arquivo .env.example documenta todas as variáveis de ambiente lidas pela aplicação (Anexo 15.3).",
    ]),
  ];
}

// ---------- 4 ----------
function secao4() {
  return [
    h1("4. Stack Técnico do Back-end"),
    p("A stack foi escolhida no início do projeto — Python, FastAPI, SQLAlchemy, SQLite/PostgreSQL, Pydantic e Swagger/OpenAPI — e complementada ao longo do desenvolvimento pelas ferramentas da Tabela [[T:stack]]."),
    rotuloTabela("Tabela [[T:stack]] — Inventário do stack de back-end"),
    tabela(
      [
        { titulo: "Categoria", largura: 1700 },
        { titulo: "Tecnologia", largura: 2200 },
        { titulo: "Versão", largura: 1100 },
        { titulo: "Justificativa", largura: 4638 },
      ],
      [
        ["Linguagem", "Python", "3.11", "Tipagem opcional, ecossistema maduro para APIs e para visão computacional (YOLO); testado também em 3.12 no CI"],
        ["Framework web", "FastAPI", "0.142.2", "Gera OpenAPI/Swagger automaticamente, integra a validação do Pydantic e a injeção de dependências usada na autenticação"],
        ["Base ASGI", "Starlette", "1.10.0", "Roteamento, arquivos estáticos (painel) e respostas em fluxo (SSE)"],
        ["Servidor", "Uvicorn", "0.50.2", "Servidor ASGI recomendado para o FastAPI"],
        ["ORM", "SQLAlchemy", "2.1.1", "Modelos tipados e troca de SQLite por PostgreSQL só pela URL do banco"],
        ["Migrações", "Alembic", "1.20.0", "Versionamento do esquema, com modo batch para o SQLite"],
        ["Validação", "Pydantic + pydantic-settings", "2.13.4 / 2.14.2", "Rejeita dados inválidos antes da regra de negócio; configuração por variáveis de ambiente"],
        ["Driver PostgreSQL", "psycopg (binary)", "3.3.6", "Driver atual do PostgreSQL para Python"],
        ["Autenticação", "PyJWT + python-multipart", "2.15.0 / 0.0.34", "Tokens JWT assinados e formulário de login OAuth2 (botão Authorize do Swagger)"],
        ["Hash de senhas", "hashlib (biblioteca padrão)", "—", "PBKDF2-HMAC-SHA256 sem dependência extra (seção 8.3)"],
        ["Cliente HTTP", "httpx", "0.28.1", "Ponte do simulador para a API e scripts"],
        ["Testes", "pytest + pytest-cov + httpx2", "9.1.1 / 7.1.0 / 2.16.2", "Testes unitários e de integração pelo TestClient, com cobertura"],
        ["Testes do simulador", [mono("node --test", { size: 16 }), t(" (Node.js)", { size: 18 })], "22", "Executor de testes nativo do Node, sem dependências"],
        ["Qualidade", "Ruff", "0.16.10", "Lint e formatação em uma só ferramenta"],
        ["Banco de dados", "SQLite / PostgreSQL", "3 / 16", "SQLite no desenvolvimento e nos testes; PostgreSQL no docker compose, no CI e no deploy"],
        ["Contêineres", "Docker + docker compose", "—", "Imagem python:3.11-slim com usuário sem privilégios; API + PostgreSQL com um comando"],
      ],
      { zebra: true, formatar: (v, j) => (j === 1 ? { negrito: true } : null) },
    ),
    h2("4.1 Runtime e ferramentas de execução"),
    p("A API roda como um único processo Uvicorn. No desenvolvimento, uvicorn app.main:app --reload recarrega o código a cada alteração; no contêiner, o script scripts/iniciar.sh aplica as migrações pendentes, popula a demonstração quando GSA_SEED_AO_INICIAR=1 e inicia o Uvicorn na porta indicada por $PORT. Não há gerenciador de processos adicional (Gunicorn, PM2 ou systemd): no deploy previsto, a reinicialização do processo fica a cargo da plataforma de contêineres. O uso de um único processo é também uma exigência do canal de eventos em memória (seção 13)."),
    h2("4.2 Alternativas avaliadas"),
    item("Flask", "descartado porque a validação de dados, a documentação OpenAPI e o suporte a rotas assíncronas dependeriam de extensões separadas, enquanto o FastAPI os entrega integrados — e a documentação Swagger era um requisito (RNF05)."),
    item("Django com Django REST Framework", "descartado por trazer recursos que o MVP não usa (templates, painel administrativo, ORM próprio) e por acoplar a modelagem ao ORM do Django, quando a equipe queria o SQLAlchemy com migrações independentes."),
    item("bcrypt ou Argon2 para senhas", "não adotados para evitar dependências nativas; o PBKDF2-HMAC-SHA256 da biblioteca padrão atende à recomendação do OWASP com 600.000 iterações (OWASP, [2026])."),
  ];
}

// ---------- 5 ----------
function secao5() {
  return [
    h1("5. Arquitetura e Organização Interna"),
    h2("5.1 Padrão arquitetural"),
    p("O back-end é um monólito modular organizado em camadas: rotas (controllers) → serviços (regras de negócio) → repositórios (acesso a dados) → banco, com o motor de cálculo isolado como lógica pura, sem dependência de banco nem de HTTP. A Figura [[F:fluxo]] mostra o caminho de uma requisição; a Figura [[F:arquitetura]], os módulos e os clientes da API."),
    ...figura("fluxo_requisicao.png", 6.6, "Figura [[F:fluxo]] — Fluxo de uma requisição: da rota à persistência, com autenticação, validação e tratamento de erros"),
    ...figura("arquitetura.png", 5.4, "Figura [[F:arquitetura]] — Arquitetura em camadas da API, clientes e canal de eventos"),
    h2("5.2 Fluxo de uma requisição"),
    p("O envio de um lote de leituras (POST /cruzamentos/{id}/leituras) percorre todas as camadas:"),
    bullet([b("Roteamento: "), t("o Uvicorn entrega a requisição ao FastAPI, que identifica a rota em app/api/routes/leituras.py.")]),
    bullet([b("Dependências: "), t("app/api/deps.py abre a sessão do banco e verifica a chave X-API-Key ou o token Bearer; sem credencial válida, responde 401.")]),
    bullet([b("Validação: "), t("o schema LeituraLoteCreate (Pydantic) confere tipos, limites (0 a 10.000 veículos) e vias repetidas; dados inválidos geram 400 com a lista de campos rejeitados.")]),
    bullet([b("Serviço: "), t("LeituraService verifica se o cruzamento está ativo e se as vias pertencem a ele, grava as leituras, encerra falhas de ausência de leitura e publica o evento leituras.")]),
    bullet([b("Motor: "), t("CicloService monta as entradas, escolhe a regra (a do cruzamento ou, sem leituras recentes, o plano fixo) e chama o motor; o ciclo é gravado e publicado no canal de eventos.")]),
    bullet([b("Resposta: "), t("201 com as leituras gravadas e o ciclo gerado; qualquer exceção de domínio é convertida no formato de erro padronizado por handlers registrados em app/main.py.")]),
    h2("5.3 Separação de responsabilidades"),
    item("Transporte (HTTP)", "fica nas rotas, que apenas recebem parâmetros já validados, chamam um serviço e devolvem o schema de resposta."),
    item("Regras de negócio", "ficam nos serviços, que lançam exceções de domínio (RecursoNaoEncontrado, RegraDeNegocioViolada, NaoAutenticado, AcessoNegado) sem conhecer códigos HTTP."),
    item("Cálculo", "fica em app/motor, que recebe estruturas simples (EntradaVia) e devolve o resultado — testável sem banco e reaproveitado pela simulação e pelo simulador."),
    item("Persistência", "fica nos repositórios, únicos módulos que montam consultas SQLAlchemy."),
    h2("5.4 Padrões e convenções internas"),
    rotuloTabela("Tabela [[T:convencoes]] — Convenções da API e do código"),
    tabela(
      [
        { titulo: "Tema", largura: 2000 },
        { titulo: "Convenção adotada", largura: 7638 },
      ],
      [
        ["Nomes no código", "Português, snake_case para módulos, funções e campos; classes em PascalCase (CicloService, LeituraRepository)"],
        ["Nomes no JSON", "camelCase gerado automaticamente a partir dos campos (alias); a API aceita também snake_case na entrada"],
        ["Rotas", "Substantivos no plural e recursos aninhados (/cruzamentos/{id}/vias); ações como sub-recurso (/ativar, /calcular-ciclo)"],
        ["Erros", "Corpo único {status, erro, mensagem, detalhes}; validação devolve 400 em vez do 422 padrão do FastAPI"],
        ["Paginação", "Parâmetro limite com teto (500 ciclos, 1.000 leituras e falhas); não há deslocamento (offset) nem cursor"],
        ["Filtros", "inicio e fim em ISO 8601, status, tipo, viaId e cruzamentoId, conforme o recurso"],
        ["Ordenação", "Fixa, do mais recente para o mais antigo, nas listagens históricas"],
        ["Datas", "Sempre em UTC e com fuso (tipo UTCDateTime), inclusive no SQLite"],
      ],
      { zebra: true, formatar: (v, j) => (j === 0 ? { negrito: true } : null) },
    ),
    h2("5.5 Configuração e ambientes"),
    p("A configuração é lida por pydantic-settings (app/core/config.py) de variáveis de ambiente com prefixo GSA_ ou do arquivo .env. Valores inválidos impedem a inicialização (por exemplo, limites de fluxo fora de ordem). Os parâmetros do algoritmo são lidos do ambiente apenas na primeira execução; depois passam a ser editados pela API e gravados no banco."),
    rotuloTabela("Tabela [[T:config]] — O que muda entre os ambientes"),
    tabela(
      [
        { titulo: "Item", largura: 2200 },
        { titulo: "Desenvolvimento", largura: 2400 },
        { titulo: "Testes (local e CI)", largura: 2400 },
        { titulo: "Produção prevista", largura: 2638 },
      ],
      [
        ["Banco", "SQLite (gsa.db)", "SQLite em memória ou PostgreSQL 16 (GSA_TESTE_DATABASE_URL)", "PostgreSQL gerenciado"],
        ["Segredo JWT", "Do .env ou aleatório a cada início", "Gerado pelos testes", "Gerado pela plataforma"],
        ["Dados", "scripts.seed com senhas de demonstração", "Fixtures por teste", "Seed com senhas por variável de ambiente"],
        ["Servidor", "uvicorn --reload", "TestClient (sem rede)", "Contêiner Docker, porta $PORT"],
        ["Simulador", "python -m simulador (banco próprio)", [t("Testado pela ponte e por ", { size: 18 }), mono("node --test", { size: 16 })], "Desligado"],
      ],
      { zebra: true, formatar: (v, j) => (j === 0 ? { negrito: true } : null) },
    ),
    h2("5.6 Simulador visual: o back-end em malha fechada"),
    p("Além do painel, a API pode servir em /simulador um simulador visual de tráfego — um gêmeo digital do cruzamento de demonstração B. Ele não tem algoritmo de temporização próprio: os semáforos simulados executam os ciclos que o motor do GSA calcula a partir das contagens produzidas pelos próprios veículos simulados. O simulador exercita, assim, o back-end inteiro — recebimento de leituras, cálculo do ciclo, modo de segurança e eventos — em malha fechada, sem câmera real."),
    rotuloTabela("Tabela [[T:simulador]] — Componentes do simulador visual"),
    tabela(
      [
        { titulo: "Componente", largura: 1700 },
        { titulo: "Onde roda", largura: 1900 },
        { titulo: "Função", largura: 6038 },
      ],
      [
        ["Modelo de tráfego", "Navegador (simulador/web/js)", "Veículos pelo Intelligent Driver Model (TREIBER; HENNECKE; HELBING, 2000), com passo de 0,05 s; carros, motos, ônibus e caminhões na proporção 78/12/4/6%; chegadas de Poisson reproduzíveis pela semente; descarga de cerca de 1.800 veículos/h por faixa, o fluxo de saturação do GSA"],
        ["Câmera sintética", "Navegador", "Duas vezes por segundo, gera para cada veículo visível uma detecção no formato YOLO + ByteTrack: id persistente, classe COCO, caixa normalizada e confiança"],
        ["Ponte com o GSA", "Servidor (simulador/servidor.py), no processo da API", "Filtra a confiança (0,3), conta veículos distintos por zona com deteccao.zonas — o mesmo código do contador YOLO — e, a cada janela de intervaloContagem segundos simulados, envia o lote a POST /cruzamentos/{id}/leituras com a chave do detector"],
        ["Controlador semafórico", "Navegador", "Converte o cicloGerado em estágios com o agrupamento do próprio motor e aplica o plano novo só no fim do ciclo em andamento; recusa planos que abram movimentos conflitantes ou violem os tempos cadastrados; sem resposta do GSA por duas janelas e um ciclo, volta ao plano fixo local"],
        ["Interface", "Navegador (Canvas 2D)", "Cruzamento visto de cima a 60 quadros/s, caixas e zonas da câmera, velocidade de 1× a 10×, cenários (horário, fluxo por via, congestionamento, falha de câmera) e modo comparativo com tempo fixo"],
      ],
      { zebra: true, formatar: (v, j) => (j === 0 ? { negrito: true } : null) },
    ),
    p("O servidor do simulador tem rotas próprias em /simulador/api — estado, configuração do cruzamento, plano fixo de comparação, sessões de câmera e envio de quadros —, que não fazem parte do contrato da API do GSA nem do Swagger. Ele só é montado com GSA_SIMULADOR_HABILITADO=1; o comando python -m simulador o liga com um banco de demonstração próprio (gsa_simulador.db), aplica as migrações, popula o seed e gera uma chave de detector que fica apenas no servidor. Como a rota de quadros envia leituras sem pedir login, o simulador fica desligado por padrão e restrito à demonstração (seção 8.6).", { spacing: { before: 120, after: 110, line: 276 } }),
    p("As janelas de contagem correm em tempo simulado: a 10×, uma janela de 90 segundos simulados fecha a cada 9 segundos reais e continua representando 90 segundos, de modo que a conversão da regra de Webster (q = veículos × 3600 / intervaloContagem) permanece correta em qualquer velocidade. A validação feita com o simulador está na seção 11.8."),
    ...figura("simulador.png", 6.2, "Figura [[F:simulador]] — Simulador visual no pico da manhã: semáforos comandados pelo GSA, detecções sintéticas no formato YOLO + ByteTrack e, no painel lateral, o plano em execução e o próximo"),
  ];
}

// ---------- 6 ----------
const ENDPOINTS = [
  ["POST", "/auth/login", "Login e emissão do token JWT", "Não"],
  ["GET", "/auth/me", "Usuário logado", "Token"],
  ["GET", "/usuarios", "Listar usuários", "Admin."],
  ["POST", "/usuarios", "Cadastrar usuário", "Admin."],
  ["GET", "/cruzamentos", "Listar cruzamentos (filtro status)", "Não"],
  ["POST", "/cruzamentos", "Cadastrar cruzamento", "Admin."],
  ["GET", "/cruzamentos/{id}", "Detalhar cruzamento, com vias", "Não"],
  ["PUT", "/cruzamentos/{id}", "Atualizar cruzamento", "Admin."],
  ["DELETE", "/cruzamentos/{id}", "Exclusão lógica (desativação)", "Admin."],
  ["POST", "/cruzamentos/{id}/ativar", "Ativar cruzamento", "Admin."],
  ["POST", "/cruzamentos/{id}/desativar", "Desativar cruzamento", "Admin."],
  ["GET", "/cruzamentos/{id}/vias", "Listar vias", "Não"],
  ["POST", "/cruzamentos/{id}/vias", "Cadastrar via", "Admin."],
  ["GET", "/vias/{id}", "Detalhar via", "Não"],
  ["PUT", "/vias/{id}", "Atualizar via", "Admin."],
  ["GET", "/vias/{id}/semaforo", "Obter semáforo da via", "Não"],
  ["POST", "/vias/{id}/semaforo", "Cadastrar semáforo da via", "Admin."],
  ["GET", "/cruzamentos/{id}/semaforos", "Listar semáforos do cruzamento", "Não"],
  ["GET", "/semaforos/{id}", "Detalhar semáforo", "Não"],
  ["PUT", "/semaforos/{id}", "Atualizar semáforo", "Admin."],
  ["GET", "/cruzamentos/{id}/leituras", "Listar leituras do cruzamento", "Não"],
  ["POST", "/cruzamentos/{id}/leituras", "Receber lote de leituras e gerar ciclo", "Chave ou token"],
  ["GET", "/vias/{id}/leituras", "Listar leituras da via", "Não"],
  ["POST", "/vias/{id}/leituras", "Registrar leitura de uma via", "Chave ou token"],
  ["POST", "/cruzamentos/{id}/calcular-ciclo", "Calcular ciclo (simular=true não grava)", "Operador"],
  ["GET", "/cruzamentos/{id}/ciclos", "Histórico de ciclos", "Não"],
  ["GET", "/ciclos/{id}", "Detalhar ciclo", "Não"],
  ["GET", "/cruzamentos/{id}/situacao", "Situação atual do cruzamento", "Não"],
  ["GET", "/cruzamentos/{id}/historico", "Histórico de trânsito por período", "Não"],
  ["GET", "/parametros", "Consultar parâmetros do algoritmo", "Não"],
  ["PUT", "/parametros", "Alterar parâmetros do algoritmo", "Admin."],
  ["GET", "/falhas", "Listar falhas (filtros)", "Não"],
  ["GET", "/cruzamentos/{id}/falhas", "Listar falhas do cruzamento", "Não"],
  ["POST", "/cruzamentos/{id}/falhas", "Registrar falha manualmente", "Operador"],
  ["POST", "/falhas/{id}/resolver", "Resolver falha", "Operador"],
  ["POST", "/falhas/verificar", "Verificar ausência de leituras agora", "Operador"],
  ["GET", "/eventos", "Eventos em tempo real (SSE)", "Não"],
  ["GET", "/health", "Saúde da API e do banco", "Não"],
];

function secao6() {
  return [
    h1("6. API — Modelagem e Documentação"),
    h2("6.1 Estilo da API"),
    p("A API segue o estilo REST, com recursos identificados por URL, métodos HTTP com semântica padrão e corpo JSON. A escolha se deve à natureza dos clientes: o sistema de detecção envia um lote a cada intervalo de contagem e o painel consulta recursos bem definidos, sem necessidade de consultas flexíveis que justificassem GraphQL. Para o tempo real, em vez de WebSockets, foi usado Server-Sent Events (WHATWG, [2026]): a comunicação é apenas do servidor para o navegador, o protocolo é HTTP comum e o navegador reconecta sozinho."),
    h2("6.2 Inventário de endpoints"),
    p("A API expõe 38 operações, todas concluídas e documentadas no Swagger. Na coluna Auth, “Não” indica consulta aberta; “Token”, qualquer usuário logado; “Operador”, perfis operador ou administrador; “Admin.”, apenas administrador; “Chave ou token”, a chave X-API-Key do sistema de detecção ou um usuário logado."),
    rotuloTabela("Tabela [[T:endpoints]] — Inventário de endpoints (versão 1.2.0)"),
    tabela(
      [
        { titulo: "Método", largura: 950 },
        { titulo: "Rota", largura: 3350 },
        { titulo: "Descrição", largura: 3000 },
        { titulo: "Auth", largura: 1150 },
        { titulo: "Status", largura: 1188 },
      ],
      ENDPOINTS.map((e) => [...e, "Concluído"]),
      {
        zebra: true,
        formatar: (v, j) => (j === 1 ? { monoespacado: true } : j === 4 ? { ...estado(v), tamanho: 16 } : j === 0 ? { negrito: true } : null),
      },
    ),
    h2("6.3 Formatos de requisição e resposta"),
    item("Corpo", "JSON com chaves em camelCase (application/json); o login usa formulário (application/x-www-form-urlencoded), como define o fluxo password do OAuth2 (HARDT, 2012), e devolve access_token, token_type e expires_in."),
    item("Cabeçalhos", "Authorization: Bearer <token> para usuários; X-API-Key: <chave> para o sistema de detecção; GET /eventos responde com Content-Type: text/event-stream."),
    item("Erros", "corpo único {status, erro, mensagem, detalhes}, com a lista de campos rejeitados em detalhes quando há erro de validação."),
    rotuloTabela("Tabela [[T:codigos]] — Códigos de status utilizados"),
    tabela(
      [
        { titulo: "Código", largura: 1100 },
        { titulo: "Uso", largura: 8538 },
      ],
      [
        ["200", "Consulta ou alteração bem-sucedida; prévia de ciclo com simular=true"],
        ["201", "Recurso criado (cadastros, lote de leituras, ciclo calculado, falha registrada)"],
        ["400", "Dados inválidos (validação do Pydantic) ou regra de negócio violada (ex.: via de outro cruzamento)"],
        ["401", "Credencial ausente, token inválido ou expirado, chave de API incorreta"],
        ["403", "Usuário autenticado sem o perfil exigido"],
        ["404", "Recurso ou rota inexistente"],
        ["500", "Erro inesperado; a mensagem é genérica e o detalhe vai apenas para o log do servidor"],
      ],
      { formatar: (v, j) => (j === 0 ? { negrito: true, alinhamento: AlignmentType.CENTER } : null) },
    ),
    h2("6.4 Versionamento"),
    p([t("A API não usa prefixo de versão na URL. A versão aparece no documento OpenAPI (info.version = 1.2.0) e em GET /health. A política de compatibilidade adotada é: mudanças aditivas (novos campos opcionais, novos endpoints) entram sem nova versão, desde que os clientes existentes continuem funcionando, como ocorreu na versão 1.1; uma mudança incompatível exigiria publicar as rotas novas sob "), mono("/v2"), t(" e manter as atuais durante um período de transição. Até a versão 1.2.0 não houve mudança incompatível.")]),
    h2("6.5 Documentação automática"),
    p([t("O FastAPI gera a especificação OpenAPI 3.1 (SWAGGER, 2021) a partir das rotas e dos schemas. Com a API em execução, a documentação fica em "), mono("/docs"), t(" (Swagger UI, com o botão Authorize para login e chave de API), "), mono("/redoc"), t(" e "), mono("/openapi.json"), t(". Uma cópia estática da especificação e uma coleção do Postman gerada a partir dela estão em "), mono("docs/api/"), t(" e são regeneradas por "), mono("python -m scripts.exportar_api"), t(".")]),
    ...figura("swagger_v12_endpoints.png", 6.6, "Figura [[F:swagger]] — Swagger UI da versão 1.2.0: as 38 operações, agrupadas por tag; o cadeado indica rota protegida"),
    h2("6.6 Exemplos"),
    p("Os exemplos completos de requisição e resposta dos principais grupos de endpoints — autenticação, leituras com geração de ciclo, consultas e cadastros, incluindo respostas de erro — estão no Apêndice A. Todos foram capturados da API em execução, sobre o banco de demonstração."),
  ];
}

// ---------- 7 ----------
function secao7() {
  return [
    h1("7. Banco de Dados e Persistência"),
    h2("7.1 SGBD escolhido"),
    p("O modelo é relacional: cruzamentos têm vias, vias têm semáforos e leituras, ciclos têm um tempo por semáforo — relações com integridade referencial que se ajustam bem a tabelas e chaves estrangeiras. Foram adotados dois SGBDs com o mesmo esquema, graças ao SQLAlchemy:"),
    item("SQLite", "no desenvolvimento e nos testes, por não exigir instalação e permitir banco em memória, o que deixa a suíte de testes rápida."),
    item("PostgreSQL 16", "no docker compose, no CI e no deploy previsto, por suportar escrita concorrente, ser o padrão dos provedores de nuvem e oferecer transações robustas."),
    p("O volume esperado no MVP é pequeno: cada cruzamento gera um lote a cada 90 segundos (cerca de 960 lotes e um ciclo por lote a cada 24 horas). A suíte completa de testes e as migrações foram executadas nos dois SGBDs (seção 11.7)."),
    h2("7.2 Modelo de dados"),
    ...figura("er.png", 6.6, "Figura [[F:er]] — Diagrama ER simplificado: tabelas, chaves e cardinalidades (linhas tracejadas indicam relação opcional ou derivada)"),
    rotuloTabela("Tabela [[T:tabelas]] — Tabelas do banco"),
    tabela(
      [
        { titulo: "Tabela", largura: 2300 },
        { titulo: "Descrição", largura: 7338 },
      ],
      [
        ["cruzamentos", "Cruzamento monitorado: localização, duração de ciclo própria (opcional), regra de temporização (proporcional ou webster) e status"],
        ["vias", "Aproximação do cruzamento: direção, número de faixas (≥ 1) e estágio; vias com o mesmo estágio recebem verde juntas"],
        ["semaforos", "Um por via (via_id único): verde mínimo e máximo, amarelo, vermelho de segurança e status"],
        ["leituras_trafego", "Contagem de veículos (≥ 0) de uma via em um instante, enviada pelo sistema de detecção"],
        ["ciclos_semaforicos", "Ciclo calculado: origem, modo de operação, regra aplicada, duração, total de veículos e grau de saturação"],
        ["tempos_semaforicos", "Tempo de cada semáforo em um ciclo: demanda, classificação de fluxo, verde, amarelo, vermelho e ajuste aplicado"],
        ["falhas", "Situação anormal: ausência de leitura, cálculo indisponível ou registro manual; aberta ou resolvida"],
        ["parametros_algoritmo", "Linha única com a configuração do algoritmo (ciclo padrão, limites de fluxo, tolerância sem leitura, Webster)"],
        ["usuarios", "Administradores e operadores: e-mail único, hash da senha, perfil e indicador de ativo"],
      ],
      { zebra: true, formatar: (v, j) => (j === 0 ? { monoespacado: true } : null) },
    ),
    h2("7.3 Migrações"),
    p([t("O esquema é versionado com o Alembic (ALEMBIC, [2026]) em "), mono("alembic/versions/"), t(": "), mono("0001"), t(" (modelagem inicial), "), mono("0002"), t(" (ciclos, parâmetros, falhas e usuários) e "), mono("0003"), t(" (estágios, regra de Webster e modo de segurança, com valores padrão para as linhas existentes). Em qualquer ambiente, as migrações são aplicadas com "), mono("alembic upgrade head"), t("; no contêiner, isso acontece automaticamente a cada início. No SQLite, as migrações usam o modo batch, que recria a tabela para alterar colunas; para não violar chaves estrangeiras durante a recriação, o "), mono("alembic/env.py"), t(" usa uma conexão própria sem a verificação de chaves e confere a integridade ao final. O CI executa upgrade, "), mono("alembic check"), t(" (modelo e migrações sem divergência) e downgrade completo no PostgreSQL 16.")]),
    h2("7.4 Índices e otimizações"),
    p("As consultas críticas foram identificadas a partir das rotas mais usadas e receberam índices compostos:"),
    item("Última leitura de cada via", "usada em todo cálculo de ciclo e na situação atual — índice ix_leituras_via_data_hora (via_id, data_hora)."),
    item("Histórico de ciclos de um cruzamento", "índice ix_ciclos_cruzamento_data (cruzamento_id, data_hora_inicio)."),
    item("Falhas abertas de um cruzamento", "usadas na situação e na verificação periódica — índice ix_falhas_cruzamento_status (cruzamento_id, status)."),
    item("Chaves estrangeiras frequentes", "índices simples em vias.cruzamento_id, ciclos_semaforicos.cruzamento_id e tempos_semaforicos.ciclo_id."),
    h2("7.5 Integridade e consistência"),
    item("Restrições", "chaves estrangeiras em todas as relações; UNIQUE em semaforos.via_id e usuarios.email; CHECK em quantidade_faixas ≥ 1, quantidade_veiculos ≥ 0, verde mínimo > 0, verde máximo ≥ mínimo, amarelo > 0 e vermelho ≥ 0. No SQLite, as chaves estrangeiras são ativadas em cada conexão (PRAGMA foreign_keys=ON)."),
    item("Validação em duas camadas", "os schemas Pydantic e os serviços validam antes de gravar; as restrições do banco são a última barreira."),
    item("Transações", "cada operação de escrita é confirmada pelo repositório. No lote de leituras, as leituras são gravadas e confirmadas antes do cálculo do ciclo: se o cálculo falhar (por exemplo, sem semáforo ativo), as leituras permanecem, a resposta traz um aviso e uma falha de “cálculo indisponível” é registrada. A decisão é intencional — a contagem é um dado de campo que não deve se perder —, mas o lote não é atômico (seção 13.4)."),
    item("Exclusão", "cruzamentos usam exclusão lógica (status inativo), preservando o histórico; vias e semáforos não têm exclusão pela API; falhas são resolvidas, não apagadas."),
    item("Dados sensíveis", "o banco guarda apenas o hash das senhas, nunca a senha. Datas são gravadas em UTC com fuso."),
    h2("7.6 Backup e recuperação"),
    p([t("O MVP não tem rotina automática de backup. O procedimento definido é: no PostgreSQL, "), mono("pg_dump"), t(" diário do banco com retenção de sete dias e restauração por "), mono("pg_restore"), t(" seguida de "), mono("alembic upgrade head"), t("; no SQLite de desenvolvimento, cópia do arquivo com a API parada. Os dados de demonstração podem ser recriados a qualquer momento com "), mono("scripts.seed"), t(". A automação do backup está registrada como dívida técnica (seção 13.4).")]),
  ];
}

// ---------- 8 ----------
function secao8() {
  return [
    h1("8. Autenticação, Autorização e Segurança"),
    p("Esta seção descreve apenas o que está implementado na versão 1.2.0; o que não foi implementado aparece explicitamente como limitação na seção 8.6."),
    h2("8.1 Autenticação"),
    item("Usuários", "login por POST /auth/login com e-mail e senha (OAuth2 password flow). A API devolve um token JWT (JONES; BRADLEY; SAKIMURA, 2015) assinado com HS256, com as claims sub (id do usuário), perfil, iat e exp, válido por 60 minutos (GSA_JWT_EXPIRACAO_MINUTOS). O cliente envia o token em Authorization: Bearer. A cada requisição, o token é validado (assinatura, expiração e claims obrigatórias) e o usuário é recarregado do banco: usuário removido ou inativo perde o acesso imediatamente."),
    item("Renovação e logout", "não há refresh token nem revogação: ao expirar o token, o usuário faz login de novo; o logout consiste em o cliente descartar o token, que continua válido até expirar."),
    item("Sistema de detecção", "autentica-se com o cabeçalho X-API-Key, comparado com GSA_CHAVE_API_DETECCAO em tempo constante (hmac.compare_digest). Sem chave configurada no servidor, nenhuma chave é aceita."),
    h2("8.2 Autorização"),
    rotuloTabela("Tabela [[T:perfis]] — Perfis e permissões"),
    tabela(
      [
        { titulo: "Quem", largura: 2300 },
        { titulo: "Credencial", largura: 2500 },
        { titulo: "Pode", largura: 4838 },
      ],
      [
        ["Qualquer cliente", "Nenhuma", "Consultas (GET), /eventos, painel e /health"],
        ["Sistema de detecção", "X-API-Key", "Enviar leituras"],
        ["Operador", "Token (perfil operador)", "Enviar leituras, calcular ciclo manualmente, registrar e resolver falhas"],
        ["Administrador", "Token (perfil administrador)", "Tudo o que o operador faz, mais cadastros, parâmetros, ativação de cruzamentos e usuários"],
      ],
      { zebra: true, formatar: (v, j) => (j === 0 ? { negrito: true } : null) },
    ),
    p("A verificação é feita por dependências do FastAPI declaradas nas rotas (ApenasAdministrador, AdministradorOuOperador, SistemaDeteccao), o que deixa a exigência de perfil visível em cada endpoint e no Swagger. Não há controle por propriedade de recurso (ownership): os perfis valem para todos os cruzamentos."),
    h2("8.3 Proteção de senhas e segredos"),
    item("Senhas", "PBKDF2-HMAC-SHA256 com sal aleatório de 16 bytes e 600.000 iterações (configurável por GSA_HASH_ITERACOES), o valor recomendado pelo OWASP para esse algoritmo (OWASP, [2026]; NIST, 2010). O hash guarda o algoritmo e o número de iterações, o que permite aumentá-lo no futuro sem invalidar senhas antigas."),
    item("Segredos", "o segredo do JWT, a chave do sistema de detecção, a URL do banco e as senhas do seed vêm de variáveis de ambiente — nunca do código. O .env está no .gitignore e o .env.example traz apenas nomes e valores de exemplo. Sem GSA_JWT_SEGREDO, a API gera um segredo aleatório a cada início e registra um aviso no log."),
    h2("8.4 Validação de entrada"),
    item("Payloads", "todos os corpos passam por schemas Pydantic com tipos, limites (por exemplo, 0 a 10.000 veículos, ciclo de 30 a 300 s, até 300 caracteres em descrições) e validações cruzadas (limites de fluxo crescentes, verde máximo ≥ mínimo, vias sem repetição no lote)."),
    item("SQL injection", "todas as consultas passam pelo SQLAlchemy com parâmetros vinculados; não há SQL montado por concatenação de texto."),
    item("XSS", "a API devolve apenas JSON. O painel e o simulador inserem dados na página com textContent e elementos criados por código, sem innerHTML."),
    h2("8.5 Boas práticas adicionais"),
    rotuloTabela("Tabela [[T:praticas]] — Práticas de segurança: situação real"),
    tabela(
      [
        { titulo: "Prática", largura: 2400 },
        { titulo: "Situação", largura: 1700 },
        { titulo: "Detalhe", largura: 5538 },
      ],
      [
        ["HTTPS", "Não configurado", "Depende da plataforma de deploy; a publicação ainda não foi feita"],
        ["CORS", "Não configurado", "Não há CORSMiddleware: o navegador bloqueia chamadas de outras origens; painel e simulador usam a mesma origem da API"],
        ["Rate limiting", "Não implementado", "Nenhum limite de requisições por cliente (dívida técnica)"],
        ["Headers de segurança", "Não implementado", "Sem CSP, HSTS ou X-Frame-Options (dívida técnica)"],
        ["Logs sem dados sensíveis", "Implementado", "Os logs registram rota, status e exceções; não registram corpos, senhas, tokens ou chaves"],
        ["Erros sem detalhes internos", "Implementado", "O erro 500 devolve mensagem genérica; o rastreamento vai só para o log"],
        ["Contêiner sem root", "Implementado", "A imagem roda com o usuário gsa (uid 1000)"],
      ],
      { zebra: true, formatar: (v, j) => (j === 1 ? estado(v) : j === 0 ? { negrito: true } : null) },
    ),
    h2("8.6 Vulnerabilidades e limitações conhecidas"),
    p("As limitações abaixo foram aceitas conscientemente para o MVP; o plano de mitigação está na seção 14.4."),
    rotuloTabela("Tabela [[T:limitacoes]] — Limitações de segurança aceitas"),
    tabela(
      [
        { titulo: "Limitação", largura: 3300 },
        { titulo: "Risco", largura: 3200 },
        { titulo: "Mitigação prevista", largura: 3138 },
      ],
      [
        ["Consultas (GET) e /eventos públicos", "Exposição dos dados de tráfego e da configuração", "Exigir token nas consultas em produção"],
        ["Sem rate limiting", "Força bruta no login e abuso do envio de leituras", "Limitar por IP e por credencial"],
        ["Token sem revogação", "Token vazado vale até expirar (60 min)", "Refresh token curto e lista de revogação"],
        ["Chave única do detector", "Uma chave vazada permite enviar leituras a qualquer cruzamento", "Chave por cruzamento e assinatura HMAC do corpo"],
        ["Simulador, quando habilitado", "Envia leituras com a chave do detector sem pedir login", "Desligado por padrão; usar só em banco de demonstração"],
        ["Senhas padrão do seed", "admin123/operador123 em ambientes locais", "Senhas por variável de ambiente no deploy (render.yaml)"],
      ],
      { zebra: true },
    ),
  ];
}

// ---------- 9 ----------
function secao9() {
  return [
    h1("9. APIs Externas e Integrações"),
    p("O back-end não consome APIs pagas nem serviços de terceiros em tempo de execução: todas as integrações são de entrada (sistemas que chamam a API do GSA) ou de infraestrutura. A Tabela [[T:integracoes]] lista o que o projeto utiliza de fora."),
    rotuloTabela("Tabela [[T:integracoes]] — Inventário de integrações externas"),
    tabela(
      [
        { titulo: "Serviço", largura: 1900 },
        { titulo: "Finalidade", largura: 2300 },
        { titulo: "Tipo", largura: 1500 },
        { titulo: "Plano / limite", largura: 1600 },
        { titulo: "Tratamento de falha", largura: 2338 },
      ],
      [
        ["Sistema de detecção (YOLO + ByteTrack)", "Enviar a contagem de veículos por via", "REST de entrada, X-API-Key", "Software livre; roda fora da API", "Modo de segurança: plano fixo e falha registrada"],
        ["Pesos do YOLO (Ultralytics)", "Modelo usado pelo contador de exemplo", "Download na 1ª execução", "Gratuito", "Contador não inicia; API não é afetada"],
        ["GSA remoto (simulador)", "Câmera sintética enviando a outro GSA", "REST (httpx)", "Próprio", "Tempo limite de 10 s; após duas janelas e um ciclo sem resposta, plano fixo local"],
        ["GitHub Actions", "Integração contínua", "Plataforma", "Gratuito para repositório público", "Merge bloqueado com CI vermelho"],
        ["Render (previsto)", "Hospedagem da API e do PostgreSQL", "Plataforma (Docker)", "Plano gratuito", "Não aplicável: publicação não realizada"],
      ],
      { zebra: true, formatar: (v, j) => (j === 0 ? { negrito: true } : null) },
    ),
    h2("9.1 Tratamento de falhas"),
    p("A dependência mais crítica é o sistema de detecção. Se ele para de enviar dados, a API não fica sem plano: ao calcular um ciclo, qualquer via sem leitura há mais de tempoMaximoSemLeitura segundos (300 s por padrão) leva o cruzamento ao modo de segurança, com plano fixo de verde igual entre os estágios; a verificação periódica (a cada 60 s) registra uma falha de ausência de leitura, publicada em tempo real no painel; quando a leitura volta, a falha é encerrada e o cálculo adaptativo retorna sozinho. Não há retries nem circuit breaker na API, porque ela não faz chamadas de saída; o cliente do simulador usa tempo limite e trata erros de rede como GSA indisponível."),
    h2("9.2 Chaves e credenciais"),
    p("A única credencial de integração é a chave do sistema de detecção, armazenada em variável de ambiente no servidor e no cliente. A rotação é manual: gera-se uma chave nova, atualiza-se a variável nos dois lados e reinicia-se o processo. No simulador, a chave fica no servidor e nunca chega ao navegador. No deploy previsto, o render.yaml faz a plataforma gerar a chave, o segredo do JWT e as senhas de demonstração."),
    h2("9.3 Limites, custos e webhooks"),
    p("Nenhum serviço consumido tem custo ou limite de requisições que afete o MVP. As condições dos planos gratuitos do Render e do GitHub Actions devem ser conferidas no site de cada plataforma antes do deploy, porque mudam com o tempo. O produto não recebe webhooks de terceiros; o envio de leituras funciona como um push autenticado por chave, sem assinatura do corpo — a assinatura HMAC está entre as melhorias de segurança da seção 14.4."),
  ];
}

// ---------- 10 ----------
function secao10() {
  return [
    h1("10. Deploy, Infraestrutura e Ambientes"),
    h2("10.1 Ambientes"),
    rotuloTabela("Tabela [[T:ambientes]] — Ambientes de execução"),
    tabela(
      [
        { titulo: "Ambiente", largura: 1900 },
        { titulo: "Onde roda", largura: 2500 },
        { titulo: "Como o código chega", largura: 2600 },
        { titulo: "Situação", largura: 2638 },
      ],
      [
        ["Desenvolvimento", "Máquina do desenvolvedor, SQLite", "Clone do repositório e uvicorn --reload", "Em uso"],
        ["Testes / CI", "GitHub Actions: SQLite e PostgreSQL 16", "Cada push em main e dev e cada pull request", "Configurado"],
        ["Demonstração", "python -m simulador ou docker compose", "Execução local a partir da main", "Em uso"],
        ["Homologação", "—", "—", "Não existe; a branch dev cumpre o papel de integração"],
        ["Produção", "Render: serviço Docker + PostgreSQL", "Blueprint render.yaml a partir da main", "Preparado, não publicado"],
      ],
      { zebra: true, formatar: (v, j) => (j === 3 ? estado(v) : j === 0 ? { negrito: true } : null) },
    ),
    h2("10.2 Plataforma de deploy"),
    p("A plataforma escolhida para a publicação é o Render, por três motivos: executa a mesma imagem Docker usada no desenvolvimento e no CI; oferece PostgreSQL gerenciado; e permite descrever todo o ambiente em um arquivo versionado (render.yaml), em que a própria plataforma gera os segredos (GSA_JWT_SEGREDO, GSA_CHAVE_API_DETECCAO e as senhas do seed). Para o volume do MVP, um plano gratuito é suficiente; a desvantagem é que serviços gratuitos podem hibernar quando ficam sem acesso. Até a data deste relatório, a publicação não foi realizada; o render.yaml e a imagem estão prontos e a imagem é testada pelo CI."),
    h2("10.3 Pipeline de CI/CD"),
    rotuloTabela("Tabela [[T:ci]] — Jobs do workflow .github/workflows/ci.yml"),
    tabela(
      [
        { titulo: "Job", largura: 3000 },
        { titulo: "Etapas", largura: 6638 },
      ],
      [
        ["Lint e testes (SQLite, Python 3.11 e 3.12)", "Instala dependências e Node.js 22; ruff check; ruff format --check; pytest com cobertura do app/ e mínimo de 90%"],
        ["Migrações e testes (PostgreSQL 16)", "Sobe um PostgreSQL 16 como serviço; alembic upgrade head, alembic check e downgrade base; pytest completo no PostgreSQL"],
        ["Imagem Docker e docker compose", "Constrói a imagem, sobe API e banco com docker compose e espera /health responder"],
      ],
      { formatar: (v, j) => (j === 0 ? { negrito: true } : null) },
    ),
    p("Os gatilhos são push nas branches main e dev e qualquer pull request. A etapa de deploy contínuo não está automatizada: a publicação no Render, quando feita, seguirá a branch main. O workflow estava presente no histórico anterior à recriação do repositório, com os quatro jobs aprovados em 24/11/2026; na recriação ele havia ficado de fora e foi restaurado em 02/12/2026, com a medição de cobertura e o Node.js 22 acrescentados. A primeira execução no repositório recriado, na branch dev, aprovou os quatro jobs."),
    h2("10.4 Containerização"),
    item("Dockerfile", "imagem python:3.11-slim, dependências de requirements.txt, código da API, migrações, scripts, simulação, detecção e simulador; usuário sem privilégios; inicia por scripts/iniciar.sh (migrações, seed opcional e Uvicorn em $PORT)."),
    item("docker-compose.yml", "API + PostgreSQL 16 com volume persistente e health check do banco; exige GSA_JWT_SEGREDO e GSA_CHAVE_API_DETECCAO no .env e publica a porta 8000."),
    h2("10.5 Logs e monitoramento"),
    p("Os logs vão para a saída padrão do processo: o Uvicorn registra cada requisição (método, rota e status) e o logger gsa registra avisos (segredo JWT ausente, novas falhas de ausência de leitura) e exceções não tratadas com rastreamento. Na plataforma, esses logs ficam no painel do serviço. O endpoint GET /health confirma que a API responde e que o banco aceita consultas, e é usado pelo health check. Não há ferramenta de APM, métricas ou alertas; as falhas de operação dos cruzamentos ficam registradas na própria API (seção 9.1)."),
    h2("10.6 Domínio, HTTPS e variáveis de ambiente"),
    p("Não há domínio próprio nem certificado configurado, porque a publicação não foi realizada; no plano previsto, a API usaria o subdomínio e o HTTPS fornecidos pela plataforma. Em produção, os segredos ficam nas variáveis de ambiente do serviço, gerados pela plataforma a partir do render.yaml, e nunca no repositório. Todas as variáveis aceitas estão documentadas no .env.example (Anexo 15.3)."),
  ];
}

// ---------- 11 ----------
function secao11() {
  return [
    h1("11. Testes e Qualidade do Back-end"),
    h2("11.1 Estratégia de testes"),
    p("A estratégia segue a pirâmide de testes: muitos testes unitários rápidos na base (motor de cálculo e lógica pura), testes de integração das rotas com banco real no meio e poucos testes ponta a ponta no topo. Os testes de integração usam o TestClient do FastAPI, que executa a aplicação inteira — dependências, validação, serviços e banco — sem rede."),
    rotuloTabela("Tabela [[T:piramide]] — Pirâmide de testes"),
    tabela(
      [
        { titulo: "Camada", largura: 2000 },
        { titulo: "Ferramenta", largura: 1900 },
        { titulo: "Testes", largura: 900 },
        { titulo: "O que cobrem", largura: 4838 },
      ],
      [
        ["Unitários — motor de cálculo", "pytest", "32", "Regras proporcional, de Webster e plano fixo, estágios, classificação do fluxo, limites e arredondamento"],
        ["Unitários — apoio", "pytest", "27", "Zonas do detector (16), configuração (4), simulação (3), segurança (2) e canal de eventos (2)"],
        ["Integração — rotas e banco", "pytest + TestClient", "52", "Autenticação (10), leituras e ciclos (10), cadastros (8), falhas (6), consultas (5), modos e regras (5), tempo real (5), migrações (2), lote do detector (1)"],
        ["Simulador (ponte e servidor)", "pytest + TestClient", "16", "Configuração, zonas, envio ao GSA, janelas, modo de segurança e planos; inclui o teste que executa os testes JavaScript"],
        ["Unitários (JavaScript)", [mono("node --test", { size: 16 })], "39", "Núcleo do simulador: movimento, filas, colisões, controlador, chegadas, câmera e comunicação"],
        ["Contrato da API", "Postman / Newman", "8 cenários", "Fluxo principal e erros 400, 401 e 404 contra a API em execução"],
        ["Ponta a ponta", "Playwright (opcional)", "7", "Controles do simulador no navegador; executados só com GSA_TESTE_NAVEGADOR=1"],
        ["Malha fechada", "simulador/comparar.mjs", "22 cenários", "Simulador sem desenho contra a API real, comparando tempo fixo e GSA (seção 11.8)"],
      ],
      { zebra: true, formatar: (v, j) => (j === 0 ? { negrito: true } : j === 2 ? { alinhamento: AlignmentType.CENTER } : null) },
    ),
    p("Os 127 testes Python estão em 15 arquivos de tests/, além do arquivo opcional de testes no navegador; os 39 testes JavaScript são executados por um teste Python (test_nucleo_javascript_do_simulador), de modo que um único pytest cobre as duas linguagens quando o Node.js está instalado."),
    h2("11.2 Cobertura"),
    p([t("A cobertura é medida com pytest-cov sobre o pacote "), mono("app/"), t(" e verificada no CI com "), mono("--cov-fail-under=90"), t(". Na medição de 02/12/2026, a cobertura do back-end foi de "), b("95,18%"), t(" (1.952 instruções, 94 não executadas). O motor de cálculo e os modelos têm entre 99% e 100%; os schemas, entre 92% e 100%; serviços e repositórios, entre 84% e 100%. Os trechos não cobertos são principalmente o código de inicialização em app/main.py (75%), como a montagem condicional do simulador e a tarefa periódica, e ramos de erro raros. Incluindo detecção, simulação e simulador, a cobertura total é de 86%; os módulos sem cobertura são os pontos de entrada que dependem de vídeo e do modelo YOLO (deteccao/contador_yolo.py) e a geração de gráficos.")]),
    h2("11.3 Dados de teste"),
    item("Fixtures", "tests/conftest.py cria, para cada teste, um banco SQLite em memória (ou o PostgreSQL de GSA_TESTE_DATABASE_URL), usuários administrador e operador com tokens, a chave do detector e um cruzamento com o exemplo do documento de requisitos (vias de 2 e 1 faixas, verde de 20 a 70 s)."),
    item("Isolamento", "cada teste começa com o banco vazio; nenhum teste depende da ordem de execução."),
    item("Seeds", "scripts/seed.py popula a demonstração (2 usuários, 2 cruzamentos e 6 horas de leituras), com resultado igual a cada execução (semente fixa)."),
    h2("11.4 Testes de API"),
    p([t("Os cenários de erro (400, 401, 403 e 404) estão cobertos nos testes de integração. Além disso, a coleção "), mono("docs/api/GSA.postman_collection.json"), t(", gerada a partir do OpenAPI, traz todas as operações agrupadas como no Swagger e uma pasta “Cenários de teste” com asserções de status. Executada com o Newman contra a API recém-instalada a partir do repositório público, passou em 8 de 8 asserções.")]),
    h2("11.5 Qualidade estática"),
    p("O Ruff verifica lint e formatação localmente e no CI, com regras de estilo (E), erros (F), ordenação de imports (I), modernização (UP) e erros comuns (B). Não há checagem de tipos (mypy ou pyright) no pipeline, embora o código use anotações de tipo em todo o back-end; a adoção está entre os próximos passos."),
    h2("11.6 Definição de pronto"),
    p("Um endpoint foi considerado concluído quando atendia a todos os critérios abaixo:"),
    bullet("schema de entrada e de saída definidos no Pydantic, com exemplo no Swagger;"),
    bullet("regra de negócio no serviço, sem lógica de negócio na rota;"),
    bullet("testes de integração do caminho de sucesso e dos erros esperados (400, 401/403, 404);"),
    bullet("exigência de perfil declarada na rota e visível no Swagger;"),
    bullet("migração criada quando o modelo mudou, testada no SQLite e no PostgreSQL;"),
    bullet("Ruff e pytest sem falhas, CI verde e revisão por outro integrante no pull request."),
    h2("11.7 Resultados da validação de 02/12/2026"),
    rotuloTabela("Tabela [[T:validacao]] — Execuções de validação"),
    tabela(
      [
        { titulo: "Verificação", largura: 4300 },
        { titulo: "Resultado", largura: 5338 },
      ],
      [
        ["Ruff (lint e formatação)", "Sem apontamentos"],
        ["pytest em SQLite, com cobertura", "127 aprovados; arquivo opcional de navegador ignorado; cobertura de 95,18%"],
        ["pytest em PostgreSQL 16.15", "127 aprovados; arquivo opcional de navegador ignorado"],
        ["Migrações em PostgreSQL 16.15", "upgrade head, check (sem divergência) e downgrade base sem erros"],
        ["Clone limpo seguindo o README", "Instalação, migrações, seed, /health, /docs, /painel e simulador em funcionamento"],
        ["Testes no clone limpo (versão publicada antes desta entrega)", [t("126 aprovados e 1 falha: o comando ", { size: 18 }), mono("node --test tests/js/", { size: 16 }), t(" não funciona no Node.js 22; corrigido nesta entrega", { size: 18 })]],
        ["Coleção do Postman (Newman 6.2.3)", "8 requisições, 8 asserções aprovadas"],
        ["Benchmark, SQLite (500 lotes de 4 leituras)", "Lote + ciclo: p50 13,8 ms, p95 20,0 ms; situação: p50 7,0 ms, p95 10,5 ms; 44 lotes/s"],
        ["Benchmark, PostgreSQL 16", "Lote + ciclo: p50 20,2 ms, p95 27,9 ms; situação: p50 10,8 ms, p95 14,8 ms; 31 lotes/s"],
        ["Integração contínua (branch dev)", "Quatro jobs aprovados no GitHub Actions, incluindo cobertura mínima e PostgreSQL 16"],
        ["Imagem Docker", "Aprovada no job de CI (docker compose e /health); não executada no ambiente local da validação"],
        ["Testes no navegador (Playwright)", "Não executados nesta validação (opcionais; exigem o pacote playwright)"],
      ],
      { zebra: true, formatar: (v, j) => (j === 0 ? { negrito: true } : null) },
    ),
    p([t("O benchmark ("), mono("python -m scripts.benchmark --lotes 500"), t(") roda a API em processo, sem rede, em um contêiner Linux com 4 vCPUs; os valores indicam o custo do processamento no servidor, não a latência percebida por um cliente remoto.")], { spacing: { before: 120, after: 120 } }),
    h2("11.8 Validação em malha fechada com o simulador"),
    p([t("O script "), mono("simulador/comparar.mjs"), t(" executa o simulador sem desenho, com os mesmos módulos da interface, contra a API real: cada lote enviado gera um ciclo no motor do GSA, que volta para o controlador simulado. No modo comparativo, um único gerador de chegadas alimenta dois cruzamentos — A, com tempo fixo, e B, comandado pelo GSA —, com os veículos chegando nos mesmos instantes e com as mesmas características. O cruzamento A usa um de dois planos calculados pelo próprio motor: o verde igual (o plano fixo de segurança, ciclo de 120 s) ou o plano ajustado à demanda média das 6h às 22h, como um técnico programaria um semáforo convencional. Meia hora simulada roda em cerca de 2 segundos. Em 02/12/2026 foram executados 22 cenários, resumidos na Tabela [[T:malha]].")]),
    rotuloTabela("Tabela [[T:malha]] — Espera média por veículo atendido, A (tempo fixo) → B (GSA), 30 minutos simulados"),
    tabela(
      [
        { titulo: "Cenário", largura: 3000 },
        { titulo: "Plano de A", largura: 1900 },
        { titulo: "Semente 2026", largura: 2369 },
        { titulo: "Semente 11", largura: 2369 },
      ],
      [
        ["7h", "Verde igual", "18,2 → 7,5 s (−58%)", "15,9 → 7,4 s (−54%)"],
        ["7h", "Ajustado à média", "7,6 → 7,5 s (−1%)", "6,7 → 7,4 s (+10%)"],
        ["8h, pico da manhã", "Verde igual", "18,2 → 11,6 s (−37%)", "17,6 → 13,5 s (−23%)"],
        ["8h, pico da manhã", "Ajustado à média", "44,3 → 11,6 s (−74%)", "53,8 → 13,5 s (−75%)"],
        ["12h", "Verde igual", "16,9 → 6,5 s (−61%)", "13,7 → 6,1 s (−55%)"],
        ["12h", "Ajustado à média", "6,0 → 6,5 s (+10%)", "6,0 → 6,1 s (+2%)"],
        ["18h, pico da tarde", "Verde igual", "18,1 → 8,5 s (−53%)", "18,3 → 15,2 s (−17%)"],
        ["18h, pico da tarde", "Ajustado à média", "37,0 → 8,5 s (−77%)", "79,9 → 15,2 s (−81%)"],
        ["6h30 → 9h, relógio avançando (150 min)", "Verde igual", "18,5 → 8,0 s (−57%)", "—"],
        ["6h30 → 9h, relógio avançando (150 min)", "Ajustado à média", "63,8 → 8,0 s (−87%)", "—"],
        ["8h, congestionamento ×1,5 na avenida", "Verde igual", "106,5 → 93,2 s (−12%)", "—"],
        ["8h, zona “faixa de entrada”", "Verde igual", "18,2 → 14,0 s (−23%)", "—"],
        ["18h, zona “faixa de entrada”", "Verde igual", "18,1 → 17,1 s (−6%)", "—"],
      ],
      { zebra: true, formatar: (v, j) => (j === 0 ? { negrito: true } : null) },
    ),
    p("Nas linhas sem indicação de zona, a câmera conta a aproximação inteira (configuração padrão). Os percentuais comparam B com A: negativo significa menos espera com o GSA. Os valores de 7h a 18h, do relógio avançando e do congestionamento coincidem exatamente com os publicados no README do repositório, o que confirma que a simulação é determinística para cada semente.", { spacing: { before: 120, after: 110, line: 276 } }),
    item("Integridade", "em todos os 22 cenários, as chegadas foram idênticas em A e B, nenhuma janela teve erro de envio ao GSA, não houve sobreposição de veículos e nenhum plano calculado pelo GSA foi recusado pelo controlador."),
    item("Quando o GSA ganha", "nos picos e quando a demanda muda ao longo do tempo: com o relógio avançando das 6h30 às 9h, a espera caiu 87% em relação ao plano ajustado à média, que fica curto no pico."),
    item("Quando empata", "com demanda estável fora do pico, um plano fixo bem ajustado empata com o GSA ou é ligeiramente melhor (até 10% menos espera às 7h e às 12h)."),
    item("Congestionamento", "a redução da espera é menor (12%), mas o GSA atendeu 5% mais veículos (2.229 contra 2.116) e reduziu a fila máxima de 343 para 259 veículos."),
    item("Desenho da zona", "com a faixa de entrada no lugar da aproximação inteira, a redução às 18h caiu de 53% para 6%, porque a câmera deixa de perceber a fila acumulada (seção 13.1)."),
    p("Os números vêm de demanda sintética e de um modelo de simulação: comparam estratégias sob as mesmas chegadas e não substituem a medição em campo."),
    ...figura("simulador_comparacao.png", 5.4, "Figura [[F:comparacao]] — Modo comparativo do simulador: cruzamento A com tempo fixo e B com o GSA, alimentados pelas mesmas chegadas"),
  ];
}

// ---------- 12 ----------
function secao12() {
  return [
    h1("12. Cronograma e Histórico de Desenvolvimento"),
    p("O projeto começou em 03/09/2026 (semana S1) e foi organizado em oito fases técnicas, cada uma com um responsável principal e apoio dos demais integrantes. A Tabela [[T:cronograma]] compara o planejado com o realizado; a Figura [[F:cronograma]] mostra a linha do tempo."),
    rotuloTabela("Tabela [[T:cronograma]] — Cronograma técnico: planejado × realizado"),
    tabela(
      [
        { titulo: "Fase técnica", largura: 3200 },
        { titulo: "Responsável", largura: 1500 },
        { titulo: "Previsão", largura: 1350 },
        { titulo: "Realizado", largura: 1350 },
        { titulo: "Observações", largura: 2238 },
      ],
      [
        ["1. Estruturação do projeto", "Délcio", "S1 (03–09/09)", "S1", "Camadas, configuração e primeiro endpoint"],
        ["2. Modelagem do banco + migrações", "João Pedro", "S1–S2", "S1–S2", "Seis tabelas e migração 0001"],
        ["3. Cadastros (CRUD)", "Erick", "S2–S3", "S2–S3", "Cruzamentos, vias e semáforos"],
        ["4. Recebimento de leituras", "Erick", "S3–S4", "S3–S4", "Contrato do RF04 estabilizado"],
        ["5. Motor de cálculo e testes", "Délcio · Nelson", "S3–S4", "S3–S4", "Exemplo do documento como teste"],
        ["Relatório parcial", "Nelson", "S4–S5", "01/10", "Entregue"],
        ["6. Geração de ciclos e histórico", "João Pedro", "S5–S7", "S5–S7", "Migração 0002"],
        ["7. Consultas e configurações", "Erick", "S7–S9", "S7–S9", "Situação, histórico, parâmetros e falhas"],
        ["8. Documentação, segurança e testes", "Nelson · Délcio", "S9–S11", "S9–S11", "JWT, perfis, CI e benchmark"],
        ["Revisão e relatório final", "Equipe", "S11–S12", "24/11", "Entregue"],
        ["Incrementos (estágios, Webster, painel, YOLO)", "Equipe", "Não previsto", "24/11", "Migração 0003; versões 1.1 e 1.2"],
        ["Simulador visual", "Equipe", "Não previsto", "27/11", "Gêmeo digital em /simulador"],
        ["Deploy de produção", "Equipe", "S12", "Pendente", "Blueprint pronto; publicação não feita"],
      ],
      { zebra: true, formatar: (v, j) => (j === 3 ? (v === "Pendente" ? estado(v) : null) : j === 0 ? { negrito: true } : null) },
    ),
    ...figura("cronograma.png", 6.0, "Figura [[F:cronograma]] — Linha do tempo das fases (datas de 2026)"),
    h2("12.1 Linha do tempo real"),
    p("As oito fases previstas foram concluídas nas semanas planejadas. Depois do relatório final, a equipe acrescentou recursos que não constavam do cronograma — estágios, regra de Webster, modo de segurança, simulação comparativa, painel ao vivo, contador YOLO e preparação do deploy (24/11) — e o simulador visual (27/11). Em 26/11 o repositório foi recriado, com o histórico consolidado em um commit inicial. Em 02/12 foram feitos os ajustes de organização desta entrega — restauração do CI, medição de cobertura, correção do teste JavaScript, exportação da documentação da API e diagramas —, publicados na branch dev com o CI aprovado."),
    h2("12.2 Desvios e ajustes"),
    item("Escopo técnico ampliado", "a regra proporcional do documento de requisitos não considera o número de faixas; a simulação mostrou que a regra de Webster reduz mais a espera, e ela foi acrescentada como alternativa por cruzamento, sem mudar o contrato existente."),
    item("Recriação do repositório", "consolidou o histórico em um commit inicial; o workflow de CI ficou de fora e foi restaurado nesta entrega."),
    item("Compatibilidade com Node.js 22", "o teste do simulador passava um diretório ao ", mono("node --test"), ", o que não funciona no Node 22; o comando passou a usar o padrão ", mono("tests/js/*.test.mjs"), "."),
    item("Deploy", "previsto para a última semana, permanece pendente; a configuração está pronta e testada no CI."),
    h2("12.3 Marcos técnicos"),
    rotuloTabela("Tabela [[T:marcos]] — Marcos técnicos"),
    tabela(
      [
        { titulo: "Marco", largura: 5200 },
        { titulo: "Quando", largura: 4438 },
      ],
      [
        ["Primeira migração aplicada (0001)", "Fase 2 (S1–S2)"],
        ["Contrato de leituras (RF04) estabilizado", "Fase 4 (S3–S4)"],
        ["Exemplo do documento reproduzido pelo motor (30 e 10 veículos → 60 s e 20 s)", "Fase 5 (S3–S4)"],
        ["Integração contínua com os quatro jobs aprovados", "24/11/2026; no repositório recriado, 02/12/2026"],
        ["API consumida pelo painel ao vivo pela primeira vez", "24/11/2026"],
        ["Malha fechada com o simulador visual", "27/11/2026"],
        ["Cobertura mínima de 90% verificada (95,18%)", "02/12/2026"],
        ["Primeiro deploy em produção", "Pendente"],
      ],
      { zebra: true },
    ),
    h2("12.4 Metodologia de trabalho"),
    p("O trabalho foi organizado em ciclos semanais, alinhados às semanas S1 a S12 do cronograma. Cada fase tinha um responsável principal, que dividia o trabalho em tarefas técnicas (por endpoint, tabela ou regra do motor) acompanhadas pela equipe. Uma reunião semanal servia para revisar o que foi entregue, ajustar o plano da semana seguinte e distribuir as revisões de código; dúvidas técnicas eram resolvidas com o orientador nos encontros da disciplina."),
  ];
}

// ---------- 13 ----------
function desafio(titulo, linhas) {
  return [
    h3(titulo),
    tabela(
      [
        { titulo: "Etapa", largura: 1700 },
        { titulo: "Descrição", largura: 7938 },
      ],
      linhas,
      { formatar: (v, j) => (j === 0 ? { negrito: true, fundo: COR.faixa } : null) },
    ),
    espaco(80),
  ];
}

function secao13() {
  return [
    h1("13. Desafios Técnicos e Lições Aprendidas"),
    h2("13.1 Desafios técnicos"),
    ...desafio("Desafio 1 — Migração do SQLite com dados existentes", [
      ["Contexto", "A migração 0002 alterava colunas de tabelas que já tinham dados de demonstração."],
      ["Problema", "No SQLite, alterar colunas exige recriar a tabela (modo batch); com as chaves estrangeiras ativas, a recriação falhava por violar referências durante a cópia."],
      ["Alternativas", "Apagar e recriar o banco a cada versão; escrever SQL manual por SGBD; desativar a verificação de chaves só durante a migração."],
      ["Decisão", "O alembic/env.py passou a usar uma conexão própria, sem a verificação de chaves, e a executar PRAGMA foreign_key_check ao final."],
      ["Resultado", "Migrações 0002 e 0003 aplicadas sobre dados existentes no SQLite e no PostgreSQL, com teste automatizado de regressão (tests/test_migracoes.py)."],
      ["Aprendizado", "Migrações precisam ser testadas com dados, não só com banco vazio, e em todos os SGBDs suportados."],
    ]),
    ...desafio("Desafio 2 — A regra do documento não considerava as faixas", [
      ["Contexto", "A regra proporcional dos requisitos divide o verde pelo número de veículos de cada via."],
      ["Problema", "Uma avenida de três faixas com 40 veículos escoa mais rápido que uma rua de uma faixa com 40 veículos; a regra os trata igual e mantém o ciclo fixo mesmo no pico."],
      ["Alternativas", "Ajustar a regra proporcional por faixa; adotar uma regra consagrada da engenharia de tráfego."],
      ["Decisão", "Manter a regra do documento e acrescentar a de Webster (WEBSTER, 1958) como alternativa por cruzamento, atrás do mesmo protocolo RegraTemporizacao."],
      ["Resultado", "Na simulação com demanda sintética, a espera média com demanda alta caiu de 64,7 s (tempo fixo de 90 s) para 28,4 s (proporcional) e 15,6 s (Webster)."],
      ["Aprendizado", "Isolar a regra no motor permitiu trocar o algoritmo sem tocar em rotas nem no banco — o requisito de manutenibilidade se pagou na prática."],
    ]),
    ...desafio("Desafio 3 — Tempo real com rotas síncronas", [
      ["Contexto", "O painel precisava ver novos ciclos, leituras e falhas sem recarregar a página."],
      ["Problema", "Os serviços rodam em threads (rotas síncronas), enquanto as conexões SSE vivem no laço de eventos assíncrono."],
      ["Alternativas", "Consulta periódica (polling) pelo navegador; WebSockets; um intermediário externo (Redis) desde o início."],
      ["Decisão", "SSE com um canal em memória que entrega mensagens de forma segura entre threads (call_soon_threadsafe) e descarta o evento mais antigo para assinantes lentos."],
      ["Resultado", "Painel atualizado em tempo real, sem dependência nova e testado (tests/test_tempo_real.py)."],
      ["Aprendizado", "A solução simples impõe um limite claro — um único processo — que precisa estar documentado (seção 14.2)."],
    ]),
    ...desafio("Desafio 4 — Detecção em vídeo e desenho das zonas", [
      ["Contexto", "O contador YOLO de exemplo e o simulador precisavam produzir contagens que fizessem sentido para a regra de Webster."],
      ["Problema", "Em vídeo filmado de cima, o modelo pequeno do YOLO confundiu carros com outros objetos; no simulador, zonas estreitas na entrada do quadro não percebiam filas além do campo de visão."],
      ["Alternativas", "Modelos maiores; câmeras em ângulo oblíquo; zona na aproximação inteira ou faixa estreita (laço virtual)."],
      ["Decisão", "Usar o modelo médio no exemplo e a zona da aproximação inteira como padrão, documentando os efeitos de cada escolha."],
      ["Resultado", "Pipeline validado de ponta a ponta. No simulador, às 18h, a redução da espera foi de 53% com a zona da aproximação inteira e de 6% com a faixa de entrada (seção 11.8)."],
      ["Aprendizado", "O back-end só enxerga o que a câmera conta: posicionamento da câmera e desenho das zonas são parte do produto."],
    ]),
    h2("13.2 Trade-offs assumidos"),
    item("Simplicidade × escalabilidade", "canal de eventos em memória e um único processo, em vez de Redis e vários workers."),
    item("Preservação do dado × atomicidade", "leituras gravadas antes do cálculo do ciclo: a contagem não se perde se o cálculo falhar, mas o lote não é uma única transação."),
    item("Stateless × controle de sessão", "JWT sem estado no servidor, em troca da impossibilidade de revogar um token antes de expirar."),
    item("Transparência × privacidade", "consultas públicas facilitam o painel e a demonstração, mas expõem dados de tráfego."),
    item("Sem dependências × algoritmo", "PBKDF2 da biblioteca padrão em vez de Argon2, que exigiria biblioteca nativa."),
    h2("13.3 Lições coletivas"),
    bullet("Testes de integração com banco real encontraram problemas que os testes unitários não pegariam, como a migração com dados existentes."),
    bullet("Escrever o exemplo do documento de requisitos como teste automatizado deu à equipe uma referência objetiva de que o motor estava certo."),
    bullet("Documentar limitações com a mesma clareza que as funcionalidades evitou promessas que o MVP não cumpre."),
    bullet("Se o projeto recomeçasse, a equipe configuraria o CI e o deploy de homologação já na primeira semana, em vez de na fase 8."),
    h2("13.4 Dívida técnica"),
    rotuloTabela("Tabela [[T:divida]] — Dívida técnica e plano de pagamento"),
    tabela(
      [
        { titulo: "Item", largura: 3100 },
        { titulo: "Impacto", largura: 3200 },
        { titulo: "Plano", largura: 3338 },
      ],
      [
        ["Sem rate limiting nem headers de segurança", "Força bruta e abuso", "Middleware de limite por IP/credencial e headers padrão"],
        ["Lote de leituras não atômico", "Leituras sem ciclo em caso de erro", "Mantido por decisão; registrar em falha (já feito)"],
        ["Paginação só por limite", "Histórico antigo inacessível pela API sem filtro de datas", "Paginação por cursor (data e id)"],
        ["Sem backup automático", "Perda de dados em produção", "pg_dump agendado ou backup gerenciado da plataforma"],
        ["Canal de eventos em memória", "Impede vários processos", "Pub/sub no Redis"],
        ["Sem checagem de tipos no CI", "Erros de tipo só aparecem em execução", "mypy ou pyright no pipeline"],
        ["Sem hooks de pré-commit", "Erros de lint chegam ao CI", "pre-commit com Ruff"],
      ],
      { zebra: true },
    ),
    h2("13.5 Lições individuais"),
    bullet([b("Délcio Farias Dias Neto (arquitetura e motor): "), t("isolar o cálculo em uma camada pura facilitou testar as regras e acrescentar a de Webster sem retrabalho; definir as interfaces entre as camadas antes de implementar evitou mudanças em cascata.")]),
    bullet([b("João Pedro Bezerra dos Santos Ranieri (banco de dados): "), t("migrações precisam ser pensadas para bancos que já têm dados, e as restrições no banco (CHECK, UNIQUE e chaves) são a última defesa contra dados inconsistentes.")]),
    bullet([b("Erick Eduardo Campos Matias (API): "), t("um formato de erro único e schemas bem definidos tornaram a API previsível para o painel e para o sistema de detecção, e o Swagger gerado automaticamente reduziu o trabalho de documentação.")]),
    bullet([b("Nelson Paulo Santiago Barroso (qualidade e documentação): "), t("testes automatizados e CI deram segurança para as mudanças das últimas semanas, e manter a documentação junto do código evitou divergências entre o que se escreve e o que se entrega.")]),
  ];
}

// ---------- 14 ----------
function secao14() {
  return [
    h1("14. Próximos Passos e Evolução Técnica"),
    h2("14.1 Funcionalidades pendentes"),
    rotuloTabela("Tabela [[T:pendencias]] — Pendências priorizadas"),
    tabela(
      [
        { titulo: "Prioridade", largura: 1200 },
        { titulo: "Item", largura: 3700 },
        { titulo: "Motivo", largura: 4738 },
      ],
      [
        ["Alta", "Deploy em produção com HTTPS", "Configuração pronta; falta publicar e validar"],
        ["Alta", "Segurança: rate limiting, headers e consultas autenticadas", "Pré-requisito para expor a API publicamente"],
        ["Alta", "Validação com vídeo de um cruzamento real", "A detecção só foi validada com vídeo de amostra"],
        ["Média", "Integração com controladores semafóricos físicos", "Hoje o GSA calcula e publica o plano, mas não o envia ao controlador"],
        ["Média", "Paginação por cursor e backup automático", "Necessários com histórico crescente"],
        ["Baixa", "Coordenação entre cruzamentos vizinhos (onda verde)", "Exige modelar a rede de cruzamentos"],
        ["Baixa", "Conversões no simulador", "O simulador só tem movimentos em linha reta"],
      ],
      { zebra: true, formatar: (v, j) => (j === 0 ? { negrito: true } : null) },
    ),
    h2("14.2 Evolução da arquitetura"),
    item("Vários processos", "com mais cruzamentos ou mais acessos ao painel, a API passaria a rodar com vários workers atrás de um balanceador; para isso, o canal de eventos migraria para pub/sub no Redis."),
    item("Processamento assíncrono", "o cálculo do ciclo poderia sair da requisição de leituras para uma fila, devolvendo 202 ao detector."),
    item("Banco", "particionamento ou retenção da tabela de leituras por data, que é a que mais cresce; réplica de leitura para as consultas do painel."),
    item("Cache", "a situação atual de cada cruzamento muda só quando chega um lote e poderia ser mantida em cache até a próxima leitura."),
    h2("14.3 Escalabilidade e custos"),
    p("Com os números medidos (seção 11.7), um único processo processa cerca de 31 lotes por segundo no PostgreSQL. Como cada cruzamento envia um lote a cada 90 segundos, a capacidade teórica de um processo seria da ordem de 2.800 cruzamentos. Essa estimativa não considera latência de rede, conexões simultâneas do painel nem crescimento do banco, e deve ser tratada como limite superior. Na prática, o primeiro ponto de ruptura esperado é o canal de eventos em memória, que impede escalar para vários processos. Os custos atuais são nulos (software livre e planos gratuitos); a primeira despesa viria do banco gerenciado e de um plano pago da plataforma quando o volume exigir."),
    h2("14.4 Segurança futura"),
    bullet("Rate limiting, headers de segurança e CORS explícito antes da exposição pública."),
    bullet("Refresh tokens com revogação e bloqueio após tentativas de login sem sucesso."),
    bullet("Chave por cruzamento e assinatura HMAC dos lotes enviados pelo sistema de detecção."),
    bullet("Trilha de auditoria das ações administrativas (quem alterou parâmetros, cadastros e falhas)."),
    bullet("Testes de invasão com base no OWASP Top 10 (OWASP, 2021) antes de uma implantação real."),
    bullet("LGPD (BRASIL, 2018): o back-end trata dados pessoais apenas de usuários (nome e e-mail); as imagens das câmeras não chegam à API, que recebe só contagens. Em uma implantação real, seriam necessários política de retenção das leituras, termo de uso para os usuários e avaliação do tratamento de imagens no sistema de detecção."),
    h2("14.5 Reflexão final"),
    p("A arquitetura em camadas, com o motor de cálculo isolado, mostrou-se adequada ao MVP: permitiu acrescentar uma segunda regra de temporização, o modo de segurança, o tempo real e um simulador em malha fechada sem reescrever o núcleo, com a suíte de testes protegendo cada mudança. Os pontos fracos estão na infraestrutura e na segurança de borda — deploy, rate limiting e escalabilidade horizontal —, deixadas para depois de forma consciente. Se o projeto recomeçasse hoje, a equipe manteria a arquitetura e as escolhas de stack, mas configuraria desde a primeira semana o CI, um ambiente de homologação publicado e a autenticação das consultas, para que a evolução do produto acontecesse sobre uma base já pronta para produção."),
  ];
}

// ---------- 15 ----------
const REFERENCIAS = [
  "ALEMBIC. Alembic documentation. [S. l.], [2026]. Disponível em: https://alembic.sqlalchemy.org/en/latest/.",
  "ASTRAL. Ruff documentation. [S. l.], [2026]. Disponível em: https://docs.astral.sh/ruff/.",
  "BRASIL. Lei n. 13.709, de 14 de agosto de 2018. Lei Geral de Proteção de Dados Pessoais (LGPD). Brasília, DF: Presidência da República, 2018. Disponível em: https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm.",
  "CONVENTIONAL COMMITS. Conventional Commits 1.0.0. [S. l.], 2019. Disponível em: https://www.conventionalcommits.org/pt-br/v1.0.0/.",
  "DOCKER. Docker Compose documentation. [S. l.]: Docker Inc., [2026]. Disponível em: https://docs.docker.com/compose/.",
  "FASTAPI. FastAPI documentation. [S. l.], [2026]. Disponível em: https://fastapi.tiangolo.com/.",
  "GITHUB. GitHub Actions documentation. [S. l.]: GitHub Inc., [2026]. Disponível em: https://docs.github.com/en/actions.",
  "HARDT, D. (ed.). The OAuth 2.0 Authorization Framework. RFC 6749. [S. l.]: IETF, 2012. Disponível em: https://www.rfc-editor.org/rfc/rfc6749.",
  "JONES, M.; BRADLEY, J.; SAKIMURA, N. JSON Web Token (JWT). RFC 7519. [S. l.]: IETF, 2015. Disponível em: https://www.rfc-editor.org/rfc/rfc7519.",
  "NIST. Recommendation for Password-Based Key Derivation: Part 1: Storage Applications. NIST Special Publication 800-132. Gaithersburg: National Institute of Standards and Technology, 2010. Disponível em: https://csrc.nist.gov/pubs/sp/800/132/final.",
  "OWASP. OWASP Top 10:2021. [S. l.]: OWASP Foundation, 2021. Disponível em: https://owasp.org/Top10/.",
  "OWASP. Password Storage Cheat Sheet. [S. l.]: OWASP Foundation, [2026]. Disponível em: https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html.",
  "POSTGRESQL GLOBAL DEVELOPMENT GROUP. PostgreSQL 16 documentation. [S. l.], [2026]. Disponível em: https://www.postgresql.org/docs/16/.",
  "PYDANTIC. Pydantic documentation. [S. l.], [2026]. Disponível em: https://docs.pydantic.dev/latest/.",
  "PYJWT. PyJWT documentation. [S. l.], [2026]. Disponível em: https://pyjwt.readthedocs.io/en/stable/.",
  "PYTEST. pytest documentation. [S. l.], [2026]. Disponível em: https://docs.pytest.org/en/stable/.",
  "RENDER. Blueprint YAML reference. [S. l.]: Render Services, [2026]. Disponível em: https://render.com/docs/blueprint-spec.",
  "SQLALCHEMY. SQLAlchemy 2.0 documentation. [S. l.], [2026]. Disponível em: https://docs.sqlalchemy.org/en/20/.",
  "SQLITE. SQLite documentation. [S. l.], [2026]. Disponível em: https://www.sqlite.org/docs.html.",
  "SWAGGER. OpenAPI Specification. [S. l.]: SmartBear Software, 2021. Disponível em: https://swagger.io/specification/.",
  "TREIBER, M.; HENNECKE, A.; HELBING, D. Congested traffic states in empirical observations and microscopic simulations. Physical Review E, v. 62, n. 2, p. 1805–1824, 2000. DOI: 10.1103/PhysRevE.62.1805.",
  "ULTRALYTICS. Ultralytics YOLO documentation. [S. l.], [2026]. Disponível em: https://docs.ultralytics.com/.",
  "UVICORN. Uvicorn documentation. [S. l.], [2026]. Disponível em: https://www.uvicorn.org/.",
  "WEBSTER, F. V. Traffic signal settings. London: Road Research Laboratory, 1958. (Road Research Technical Paper, n. 39).",
  "WHATWG. HTML Living Standard: server-sent events. [S. l.], [2026]. Disponível em: https://html.spec.whatwg.org/multipage/server-sent-events.html.",
  "ZHANG, Y. et al. ByteTrack: multi-object tracking by associating every detection box. In: EUROPEAN CONFERENCE ON COMPUTER VISION (ECCV), 2022. Proceedings [...]. Cham: Springer, 2022. Disponível em: https://arxiv.org/abs/2110.06864.",
];

function secao15() {
  const env = fs.readFileSync(path.join(__dirname, "..", "..", "..", ".env.example"), "utf8").trimEnd().split("\n");
  return [
    h1("15. Referências e Anexos"),
    h2("15.1 Referências"),
    p("Referências no formato ABNT (NBR 6023), em ordem alfabética. As documentações oficiais citadas correspondem às bibliotecas e versões listadas na seção 4."),
    ...REFERENCIAS.map((r) => p(r, { alignment: AlignmentType.LEFT, spacing: { after: 140, line: 264 } })),
    h2("15.2 Anexos"),
    rotuloTabela("Tabela [[T:anexos]] — Anexos disponíveis no repositório"),
    tabela(
      [
        { titulo: "Anexo", largura: 3300 },
        { titulo: "Local", largura: 6338 },
      ],
      [
        ["README com instalação e execução", "README.md"],
        ["Variáveis de ambiente comentadas", ".env.example (reproduzido na seção 15.3)"],
        ["Documentação Swagger/OpenAPI", "/docs, /redoc e /openapi.json com a API em execução; docs/api/openapi.json"],
        ["Coleção do Postman com os cenários de teste", "docs/api/GSA.postman_collection.json"],
        ["Pipeline de CI", ".github/workflows/ci.yml; execuções na aba Actions do repositório"],
        ["Vídeos de demonstração", "docs/demo/demo_painel.mp4 (painel ao vivo) e docs/demo/yolo_validacao.mp4 (detecção)"],
        ["Diagramas (fonte Graphviz)", "docs/diagramas/*.dot e imagens em docs/img/"],
        ["Relatórios anteriores", "docs/relatorio/parcial/ e docs/relatorio/Relatorio_Final_GSA.pdf"],
      ],
      { zebra: true, formatar: (v, j) => (j === 1 ? { monoespacado: true } : j === 0 ? { negrito: true } : null) },
    ),
    h2("15.3 Arquivo .env.example"),
    ...blocoCodigo(env),
  ];
}

// ---------- Apêndice A ----------
function endpoint(titulo, descricao, requisicao, respostas) {
  return [h2(titulo), p(descricao), ...blocoCodigo([...requisicao, "", "Respostas:", ...respostas])];
}

function apendiceA() {
  return [
    h1("Apêndice A — Exemplos de Documentação de Endpoints"),
    p("Exemplos capturados da API em execução sobre o banco de demonstração (scripts.seed), em 02/12/2026. Corpos longos foram encurtados com “…”. Os demais endpoints seguem o mesmo padrão e estão documentados no Swagger."),
    ...endpoint(
      "A.1 Login",
      "Emite o token JWT de um administrador ou operador.",
      [
        "POST /auth/login",
        "Content-Type: application/x-www-form-urlencoded",
        "",
        "username=admin@gsa.local&password=<senha>",
      ],
      [
        "200 OK",
        '{ "access_token": "eyJhbGciOiJIUzI1NiIs…", "token_type": "bearer",',
        '  "expires_in": 3600 }',
        "401 Unauthorized → e-mail ou senha incorretos, ou usuário inativo",
        "400 Bad Request  → campos ausentes",
      ],
    ),
    ...endpoint(
      "A.2 Receber lote de leituras e gerar o ciclo",
      "Endpoint usado pelo sistema de detecção. Grava as leituras e devolve o ciclo calculado — aqui, o exemplo do documento de requisitos.",
      [
        "POST /cruzamentos/1/leituras",
        "X-API-Key: <chave do sistema de detecção>",
        "Content-Type: application/json",
        "",
        "Requisição:",
        '{ "cruzamentoId": 1,',
        '  "leituras": [ { "viaId": 1, "quantidadeVeiculos": 30 },',
        '                { "viaId": 2, "quantidadeVeiculos": 10 } ] }',
      ],
      [
        "201 Created",
        '{ "cruzamentoId": 1, "quantidadeRegistrada": 2, "leituras": [ … ],',
        '  "cicloGerado": { "id": 52, "origem": "automatico",',
        '    "modoOperacao": "adaptativo", "regraAplicada": "proporcional_com_limites",',
        '    "duracaoTotal": 90, "verdeDisponivel": 80, "totalVeiculos": 40,',
        '    "tempos": [ { "viaId": 1, "demandaPercentual": 75.0,',
        '                  "classificacaoFluxo": "moderado", "tempoVerde": 60, … },',
        '                { "viaId": 2, "demandaPercentual": 25.0, "tempoVerde": 20, … } ] },',
        '  "avisos": [] }',
        "",
        "400 Bad Request",
        '{ "status": 400, "erro": "Dados inválidos",',
        '  "mensagem": "A requisição contém dados inválidos",',
        '  "detalhes": [ "leituras.0.quantidadeVeiculos: Input should be greater',
        '                than or equal to 0" ] }',
        "",
        "401 Unauthorized (sem chave nem token)",
        '{ "status": 401, "erro": "Não autenticado",',
        '  "mensagem": "Envie a chave do sistema de detecção (X-API-Key) ou um token',
        '               Bearer", "detalhes": null }',
        "404 Not Found → cruzamento ou via inexistente",
      ],
    ),
    ...endpoint(
      "A.3 Situação atual do cruzamento",
      "Consulta aberta usada pelo painel: modo de operação, regra, falhas abertas e, por via, a última leitura, o fluxo e o verde recomendado.",
      ["GET /cruzamentos/1/situacao"],
      [
        "200 OK",
        '{ "cruzamentoId": 1, "status": "ativo", "regraTemporizacao": "proporcional",',
        '  "modoOperacao": "adaptativo", "totalVeiculos": 40, "falhasAbertas": 0,',
        '  "ultimoCiclo": { "id": 52, "duracaoTotal": 90, … },',
        '  "vias": [ { "viaId": 1, "quantidadeFaixas": 2, "estagio": null,',
        '              "ultimaLeitura": { "quantidadeVeiculos": 30, … },',
        '              "leituraDesatualizada": false, "classificacaoFluxo": "moderado",',
        '              "tempoVerdeRecomendado": 60 }, … ] }',
        "404 Not Found → cruzamento inexistente",
      ],
    ),
    ...endpoint(
      "A.4 Cadastrar cruzamento",
      "Exemplo de cadastro protegido por perfil de administrador.",
      [
        "POST /cruzamentos",
        "Authorization: Bearer <token de administrador>",
        "Content-Type: application/json",
        "",
        "Requisição:",
        '{ "nome": "Av. Brasil x Rua Sete", "latitude": -1.4558,',
        '  "longitude": -48.4902, "duracaoCiclo": 90 }',
      ],
      [
        "201 Created",
        '{ "id": 3, "nome": "Av. Brasil x Rua Sete", "status": "ativo",',
        '  "duracaoCiclo": 90, "regraTemporizacao": "proporcional",',
        '  "criadoEm": "2026-12-02T14:36:49.716942Z", … }',
        "401 Unauthorized → sem token",
        "403 Forbidden",
        '{ "status": 403, "erro": "Acesso negado",',
        '  "mensagem": "Operação permitida apenas para o perfil: administrador" }',
      ],
    ),
  ];
}

// ---------- Apêndice B ----------
function apendiceB() {
  const itens = [
    ["Capa com nome do produto, equipe, disciplina e data", "Atendido"],
    ["Sumário com numeração de páginas correta", "Atendido"],
    ["Link do repositório oficial funcionando e com acesso garantido ao avaliador", "Atendido (repositório público)"],
    ["Escopo do back-end descrito e coerente com o código entregue", "Atendido"],
    ["Versões de linguagem, framework e bibliotecas conferidas no manifesto de dependências", "Atendido"],
    ["Diagrama de arquitetura presente e legível", "Atendido (Figuras [[F:fluxo]] e [[F:arquitetura]])"],
    ["Inventário de endpoints completo, com exemplos de requisição e resposta", "Atendido (Tabela [[T:endpoints]] e Apêndice A)"],
    ["Diagrama ER simplificado das principais entidades", "Atendido (Figura [[F:er]])"],
    ["Seção de segurança descrevendo apenas o que foi efetivamente implementado", "Atendido"],
    ["Cronograma comparado: planejado versus realizado", "Atendido (Tabela [[T:cronograma]])"],
    ["Desafios documentados na estrutura contexto → decisão → resultado", "Atendido (seção 13.1)"],
    ["Instruções de execução do README testadas em máquina limpa ou contêiner", "Atendido (seção 11.7)"],
    ["Referências em formato único e consistente", "Atendido (ABNT)"],
    ["Revisão ortográfica e de formatação por ao menos dois integrantes", "A fazer pela equipe"],
    ["Arquivo exportado em PDF com texto selecionável", "Atendido"],
  ];
  return [
    h1("Apêndice B — Checklist Final de Revisão"),
    p("Checklist do roteiro de elaboração, com a situação desta versão do relatório."),
    tabela(
      [
        { titulo: "Item", largura: 6300 },
        { titulo: "Situação", largura: 3338 },
      ],
      itens,
      { formatar: (v, j) => (j === 1 ? estado(v) : null) },
    ),
    espaco(200),
    quadro("Validação do zero", [
      "O roteiro recomenda que um integrante clone o repositório, siga o README e suba o back-end localmente. Esse procedimento foi executado em 02/12/2026 em ambiente Linux limpo (seção 11.7); recomenda-se que um integrante o repita na própria máquina antes da entrega.",
    ]),
  ];
}

// ---------- Documento ----------
const cabecalho = new Header({
  children: [
    new Paragraph({
      alignment: AlignmentType.RIGHT,
      children: [t("Relatório Final de Back-end · GSA — Sistema de Gestão Semafórica Adaptativa", { size: 16, color: COR.suave })],
    }),
  ],
});

const rodape = new Footer({
  children: [
    new Paragraph({
      alignment: AlignmentType.RIGHT,
      children: [
        t("Back-end Frameworks · página ", { size: 16, color: COR.suave }),
        new TextRun({ children: [PageNumber.CURRENT], font: FONTE, size: 16, color: COR.suave }),
        t(" de ", { size: 16, color: COR.suave }),
        new TextRun({ children: [PageNumber.TOTAL_PAGES], font: FONTE, size: 16, color: COR.suave }),
      ],
    }),
  ],
});

const conteudo = [
  ...capa(),
  ...sumario(),
  ...secao1(),
  ...secao2(),
  ...secao3(),
  ...secao4(),
  ...secao5(),
  ...secao6(),
  ...secao7(),
  ...secao8(),
  ...secao9(),
  ...secao10(),
  ...secao11(),
  ...secao12(),
  ...secao13(),
  ...secao14(),
  ...secao15(),
  ...apendiceA(),
  ...apendiceB(),
];

const doc = new Document({
  creator: "Equipe GSA",
  title: "Relatório Final de Back-end — GSA",
  description: "Documentação técnica da camada de servidor do MVP do Sistema de Gestão Semafórica Adaptativa",
  styles: {
    default: { document: { run: { font: FONTE, size: 21, color: COR.texto } } },
    paragraphStyles: [
      {
        id: "Heading1", name: "Heading 1", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { font: FONTE, size: 34, bold: true, color: COR.titulo },
        paragraph: { spacing: { before: 420, after: 180 }, keepNext: true, outlineLevel: 0 },
      },
      {
        id: "Heading2", name: "Heading 2", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { font: FONTE, size: 25, bold: true, color: COR.titulo },
        paragraph: { spacing: { before: 220, after: 100 }, keepNext: true, outlineLevel: 1 },
      },
    ],
  },
  numbering: {
    config: [
      {
        reference: "marcadores",
        levels: [
          {
            level: 0, format: LevelFormat.BULLET, text: "•", alignment: AlignmentType.LEFT,
            style: { paragraph: { indent: { left: 360, hanging: 240 } }, run: { color: COR.acento } },
          },
        ],
      },
    ],
  },
  sections: [
    {
      properties: {
        titlePage: true,
        page: { margin: { top: 1134, bottom: 1134, left: 1134, right: 1134, header: 567, footer: 567 } },
      },
      headers: { default: cabecalho, first: new Header({ children: [] }) },
      footers: { default: rodape, first: new Footer({ children: [] }) },
      children: conteudo,
    },
  ],
});

for (const [tipo, ordem] of [["T", ORDEM_TAB], ["F", ORDEM_FIG]]) {
  if (DEFINIDAS[tipo].join() !== ordem.join()) {
    throw new Error(`numeração de ${tipo} fora de ordem: ${DEFINIDAS[tipo].join()} ≠ ${ordem.join()}`);
  }
}
fs.writeFileSync(path.join(__dirname, "titulos.json"), JSON.stringify(TITULOS, null, 2) + "\n");
Packer.toBuffer(doc).then((buf) => {
  fs.writeFileSync(SAIDA, buf);
  console.log(`Gerado ${SAIDA}`);
});
