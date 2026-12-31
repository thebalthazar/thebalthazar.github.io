/* Padaria: guarda o aplicativo no aparelho, para abrir sem internet.
   As vendas não passam por aqui: elas ficam no banco local e seguem para a planilha.

   Mudou algum arquivo? Rode "node testes/versao.js", que atualiza a linha abaixo. É ela
   que faz os aparelhos baixarem a versão nova. */
const VERSAO = "bf017b6fd9";
const NOME = "padaria-" + VERSAO;
const ARQUIVOS = [
  "./",
  "manifest.webmanifest",
  "planilha/Codigo.gs",
  "assets/acesso.js",
  "assets/app.js",
  "assets/banco.js",
  "assets/barras.js",
  "assets/dados.js",
  "assets/estilo.css",
  "assets/exemplo.js",
  "assets/fontes.css",
  "assets/fontes/barlow-condensed-latin-600-normal.woff2",
  "assets/fontes/barlow-condensed-latin-700-normal.woff2",
  "assets/fontes/public-sans-latin-400-normal.woff2",
  "assets/fontes/public-sans-latin-600-normal.woff2",
  "assets/fontes/public-sans-latin-700-normal.woff2",
  "assets/graficos.js",
  "assets/icones.js",
  "assets/icones/icone-192.png",
  "assets/icones/icone-512.png",
  "assets/icones/icone-mascara-512.png",
  "assets/icones/icone.svg",
  "assets/impressao.js",
  "assets/logo.js",
  "assets/manual.js",
  "assets/qrcode.js",
  "assets/regras.js",
  "assets/senha.js",
  "assets/sincronia.js",
  "assets/telas/ajuda.js",
  "assets/telas/ajustes.js",
  "assets/telas/caixa.js",
  "assets/telas/comum.js",
  "assets/telas/encomendas.js",
  "assets/telas/entrar.js",
  "assets/telas/equipe.js",
  "assets/telas/escala.js",
  "assets/telas/estoque.js",
  "assets/telas/etiquetas.js",
  "assets/telas/financeiro.js",
  "assets/telas/instalar.js",
  "assets/telas/produtos.js",
  "assets/telas/relatorios.js",
  "assets/telas/vender.js",
  "assets/ui.js",
  "assets/util.js",
];

self.addEventListener("install", (e) => {
  /* "reload" pula a memória do navegador: a versão nova chega inteira, ou não chega */
  e.waitUntil(caches.open(NOME).then((c) => c.addAll(ARQUIVOS.map((a) => new Request(a, { cache: "reload" })))));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((nomes) => Promise.all(nomes.filter((n) => n.startsWith("padaria-") && n !== NOME).map((n) => caches.delete(n)))).then(() => self.clients.claim()));
});
/* A troca de versão espera a pessoa tocar em "Atualizar": ninguém perde uma venda no meio */
self.addEventListener("message", (e) => { if (e.data === "trocar") self.skipWaiting(); });

/* os manuais em PDF vêm da internet: guardados no aparelho, dobrariam o tamanho do aplicativo */
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== self.location.origin || /\.pdf$/.test(url.pathname)) return;
  e.respondWith(caches.open(NOME).then(async (c) => (await c.match(e.request, { ignoreSearch: true })) || (e.request.mode === "navigate" && (await c.match("./"))) || fetch(e.request)));
});
