/* Faz os dois manuais em PDF, com o texto de assets/manual.js e fotos tiradas na hora: node testes/manual.js
   Precisa do Playwright com o Chromium. Nada vai para a internet: o endereço da padaria e o do Google são respondidos aqui.
   node testes/manual.js fotos PASTA   só as fotos, para conferir
   Mudou uma tela ou o texto? Rode de novo, e depois node testes/pacote.js. */
"use strict";
const fs = require("node:fs"), path = require("node:path"), os = require("node:os"), { pathToFileURL } = require("node:url");
const { chromium } = require("playwright"), { criarPlanilha } = require("./planilha-simulada.js");
const RAIZ = path.join(__dirname, ".."), CASA = "https://padaria-do-ze.netlify.app/", GOOGLE = "https://script.google.com/macros/s/AKfycbEXEMPLO/exec", AGORA = "2026-12-28T15:40:00-03:00";
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "application/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json", ".gs": "text/plain; charset=utf-8" };
const SAFARI = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1";
/* telas estreitas de propósito: na folha, a letra da foto fica maior. As janelas de lista são tiradas em 620 */
const JANELA = [620, 900], PC = { viewport: { width: 900, height: 560 } }, CEL = { viewport: { width: 390, height: 760 }, hasTouch: true, isMobile: true };

/* ---------------- fotos ---------------- */
async function abrir(b, pasta, op) {
  const c = await b.newContext({ locale: "pt-BR", timezoneId: "America/Sao_Paulo", serviceWorkers: "block", deviceScaleFactor: 2, permissions: ["clipboard-read", "clipboard-write"], ...op.tela });
  let planilha = null;
  await c.route("**/*", (r) => {
    const u = new URL(r.request().url());
    if (u.origin + "/" === CASA) {
      const a = path.join(RAIZ, u.pathname === "/" ? "index.html" : decodeURIComponent(u.pathname));
      return fs.existsSync(a) ? r.fulfill({ body: fs.readFileSync(a), contentType: TIPOS[path.extname(a)] || "application/octet-stream" }) : r.fulfill({ status: 404, body: "" });
    }
    if (r.request().url() === GOOGLE && planilha) return r.fulfill({ body: JSON.stringify(planilha.enviar(r.request().postData())), contentType: "application/json", headers: { "access-control-allow-origin": "*" } });
    return r.abort();
  });
  const p = await c.newPage(), erros = [];
  p.setDefaultTimeout(8000);
  p.on("pageerror", (e) => erros.push(e.message)); p.on("console", (m) => { if (m.type() === "error") erros.push(m.text()); });
  await p.clock.install({ time: new Date(AGORA) });
  const espera = async (ms) => { await p.clock.runFor(ms || 300); await p.waitForTimeout(120); };
  /* a tela pronta para a foto: com conteúdo, gráficos desenhados e parada. Com o computador ocupado, a foto saía antes do desenho */
  const pronta = async (nome) => {
    let antes = "", iguais = 0;
    for (let k = 0; k < 60; k++) {
      const agora = await p.evaluate(() => {
        const t = document.getElementById("tela"), g = Array.from(document.querySelectorAll("#tela .grafico"));
        return t.innerText.length < 150 || g.some((x) => !x.querySelector("svg")) ? "" : [t.innerText.length, document.querySelectorAll("*").length, document.body.scrollHeight].join();
      });
      iguais = agora && agora === antes ? iguais + 1 : 0;
      if (iguais === 3) return;
      antes = agora;
      await espera(80);
    }
    throw new Error("A tela não ficou pronta para a foto " + nome);
  };
  await p.goto(CASA);
  await p.waitForSelector(".opcao");
  await espera(300);
  const j = {
    p, erros, espera, fotos: {},
    exemplo: async () => { await p.click(".opcao >> nth=0"); await p.waitForSelector(".produto"); await espera(500); },
    quem: async (login) => { await p.evaluate((q) => { const A = Padaria.app; return A.segurar(async () => { A.acesso.sair(); if (q) await A.acesso.entrar(q, Padaria.entrada.SENHA_EXEMPLO); }); }, login); await espera(400); },
    ir: async (rota) => { await p.evaluate((h) => { location.hash = h; }, rota); await espera(500); },
    toca: async (sel) => { await p.click(sel); await espera(350); },
    escreve: async (rotulo, texto) => { await p.locator("dialog[open]").last().getByLabel(rotulo, { exact: false }).first().fill(texto); await espera(120); },
    fecha: async () => { for (let k = 0; k < 4 && await p.$("dialog[open]"); k++) { await p.keyboard.press("Escape"); await espera(250); } },
    tamanho: async (l, a) => { await p.setViewportSize({ width: l, height: a }); await espera(200); },
    ligar: (codigo) => { planilha = criarPlanilha({ codigo, relogio: () => +new Date(AGORA) }); planilha.instalar(); },
    /* marcas: [seletor, o que é, lado]. Viram números na foto, ao lado do que apontam, e uma legenda embaixo dela */
    foto: async (nome, sel, marcas) => {
      await p.evaluate((janela) => {
        globalThis.estava = document.activeElement; if (globalThis.estava) globalThis.estava.blur();
        document.documentElement.classList.toggle("so-janela", janela);
        document.querySelectorAll(".aviso").forEach((x) => x.remove());
        document.querySelectorAll("dialog[open] .dialogo-corpo").forEach((x) => { x.scrollTop = 0; });
        document.querySelectorAll("p").forEach((x) => { if (/^No exemplo/.test(x.innerText)) x.hidden = true; });
      }, !!sel);
      await p.mouse.move(1, 1);
      await espera(200);
      await pronta(nome);
      const alvo = sel ? p.locator(sel).last() : null, caixa = alvo ? await alvo.boundingBox() : { x: 0, y: 0, ...p.viewportSize() }, arquivo = path.join(pasta, nome + ".jpg");
      await (alvo || p).screenshot({ path: arquivo, type: "jpeg", quality: 86 });
      const pontos = [];
      for (const [s, t, lado] of marcas || []) {
        const q = await p.locator(s).first().boundingBox();
        if (!q) throw new Error(nome + ": não achei " + s);
        const x = lado === "cima" ? q.x + q.width / 2 : lado === "direita" ? q.x + q.width + 16 : lado === "dentro" ? q.x + 26 : q.x - 2, y = lado === "cima" ? q.y + q.height / 2 - 30 : lado ? q.y + q.height / 2 : q.y - 2;
        pontos.push({ x: (x - caixa.x) / caixa.width, y: (y - caixa.y) / caixa.height, t });
      }
      j.fotos[nome] = { l: Math.round(caixa.width), a: Math.round(caixa.height), pontos };
      await p.evaluate(() => { if (globalThis.estava && globalThis.estava.isConnected) globalThis.estava.focus(); });
    },
  };
  /* o que não ajuda quem lê: a faixa do exemplo, o cursor piscando e o escuro em volta das janelas */
  await p.addStyleTag({ url: CASA + "testes/manual-foto.css" });
  return j;
}

/* Cada roteiro tem o seu navegador, e os quatro andam ao mesmo tempo */
const ROTEIROS = {
  async balcao(j) {
    const { p } = j;
    await j.exemplo(); await j.quem("ana"); await j.ir("vender");
    await j.toca('.produto:has-text("Pão francês")'); await j.foto("quantidade", "dialog[open]"); await p.keyboard.type("6"); await p.keyboard.press("Enter"); await j.espera(300);
    await j.toca('.produto:has-text("Café com leite")'); await j.toca('.produto:has-text("Sonho de creme")'); await j.toca('.produto:has-text("Queijo mussarela")'); await p.keyboard.type("0,25"); await p.keyboard.press("Enter"); await j.espera(300);
    await j.tamanho(1024, 724); await p.evaluate(() => { document.querySelector(".vitrine").scrollTop = 0; }); await j.foto("vender", null, [[".balcao .busca", "Busca por nome, código ou leitor"], ['.produto:has-text("Sonho de creme")', "Produto em promoção"], ['[aria-label="Últimas vendas"]', "Relógio: últimas vendas", "cima"], ['[aria-label="Deixar este cupom em espera"]', "Pausa: deixa o cupom em espera", "cima"], ['.comanda [aria-label^="Mais um Pão"]', "Mais e menos", "direita"], [".cobrar", "Cobrar", "dentro"]]); await j.tamanho(...JANELA);
    await p.keyboard.press("F2"); await j.espera(300); await j.toca('.forma:has-text("Dinheiro")'); await p.keyboard.type("50"); await j.espera(200); await j.foto("troco", "dialog[open]"); await j.fecha();
    await j.tamanho(900, 560); await j.ir("caixa");
    await j.toca('#tela tbody tr:has-text("A-4167")'); await j.toca('dialog button:has-text("Cancelar venda")'); await j.foto("autorizar", "dialog[open]"); await j.fecha();
    await j.toca('#tela button:has-text("Sangria")'); await p.keyboard.type("150"); await j.escreve("Motivo", "Depósito no banco"); await j.escreve("Senha", await p.evaluate(() => Padaria.entrada.SENHA_EXEMPLO)); await j.tamanho(620, 760); await j.foto("sangria", "dialog[open]"); await j.fecha();
    /* o dia inteiro: conta certo, fecha, deixa na gaveta e abre de novo */
    await j.tamanho(900, 560); await j.toca('#tela button:has-text("Fechar o caixa")'); await p.keyboard.type(await p.evaluate(async () => Padaria.util.valor((await Padaria.app.D.resumoCaixa(Padaria.app.D.caixaAberto())).esperado))); await j.espera(150); await j.foto("fechar", "dialog[open]");
    await j.toca('dialog[open] .botao-principal'); await j.toca('dialog[open] .botao-principal'); await p.waitForSelector('dialog[open]:has-text("Caixa fechado")'); await j.foto("fechado", "dialog[open]"); await j.toca('dialog[open] button:has-text("Deixar na gaveta")');
    await j.toca('#tela button:has-text("Abrir o caixa")'); await j.toca('dialog[open] .elo'); await j.foto("abrir", "dialog[open]"); await j.toca('dialog[open] .botao-principal');
    await j.ir("estoque"); await j.toca('#tela button:has-text("Produção")'); await j.tamanho(...JANELA); await por(j, "Pão francês", "150"); await j.foto("producao", "dialog[open]"); await j.fecha();
    await j.tamanho(1100, 640); await j.ir("etiquetas"); await j.foto("etiquetas");
  },
  async gestao(j) {
    const { p } = j;
    await j.exemplo(); await j.ir("produtos"); await j.toca('#tela tbody tr:has-text("Coxinha de frango")'); await j.tamanho(620, 794); await j.foto("produto", "dialog[open]");
    await j.fecha(); await j.tamanho(900, 560); await j.toca('#tela tbody tr:has-text("Pão francês")'); await j.tamanho(...JANELA); await j.toca('dialog button:has-text("Abrir a ficha")'); await j.foto("ficha", "dialog[open]"); await j.fecha(); await j.tamanho(900, 560);
    await j.toca('#tela button:has-text("Promoção")'); await j.tamanho(...JANELA); await por(j, "Pão de queijo", ""); await por(j, "Croissant de manteiga", ""); await p.locator("dialog[open]").getByLabel("Desconto em %").fill("20"); await j.toca('dialog button:has-text("Aplicar")'); await j.escreve("Começa em", "2026-12-28"); await j.escreve("Vai até", "2027-01-03"); await j.foto("promocao", "dialog[open]"); await j.fecha();
    await j.tamanho(1100, 660); await j.ir("etiquetas"); await j.toca('.etiquetar-tipo label:has-text("Promoção")'); await j.foto("plaquinha");
    await j.tamanho(900, 440); await j.ir("estoque"); await p.waitForSelector("#tela .tabela"); await j.foto("estoque"); await j.tamanho(900, 560); await j.ir("financeiro/clientes"); await j.foto("clientes"); await j.tamanho(900, 690); await j.ir("relatorios"); await j.foto("relatorio");
    await j.tamanho(900, 640); await j.ir("caixa"); await j.toca('#tela button:has-text("Sangria")'); await p.keyboard.type("100"); await j.escreve("Motivo", "Cofre"); await j.escreve("Senha", await p.evaluate(() => Padaria.entrada.SENHA_EXEMPLO)); await j.toca('dialog[open] .botao-principal'); await p.waitForSelector("dialog[open]", { state: "detached" }); await j.foto("caixa");
    await j.tamanho(1000, 730); await j.ir("escala"); await j.foto("escala"); await j.toca('#tela .escala tbody tr:has-text("Beatriz") td:nth-child(5) button'); await j.toca('dialog[open] label:has-text("Trocar com")'); await j.tamanho(620, 760); await j.foto("mudar-dia", "dialog[open]"); await j.fecha();
    await j.tamanho(900, 610); await j.ir("funcionarios"); await j.foto("funcionarios"); await j.tamanho(900, 560); await j.toca('#tela button:has-text("Cadastrar pessoa")'); await j.escreve("Nome", "Camila Reis"); await j.escreve("Função", "Atendente"); await j.toca('dialog[open] .botao-principal'); await p.waitForSelector(".codigo-grande"); await j.espera(300); await j.foto("codigo", "dialog[open]");
  },
  async instalacao(j) {
    const { p } = j;
    await j.foto("inicio"); await j.toca('.opcao:has-text("Começar a minha padaria")');
    await p.getByLabel("Nome da padaria").fill("Padaria do Zé"); await p.getByLabel("Seu nome").fill("Carlos Moreira"); await p.getByLabel("Senha nova").fill("forno8quente"); await p.getByLabel("Repita a senha").fill("forno8quente");
    await p.click('button:has-text("Criar e entrar")'); for (let k = 0; k < 40 && !(await p.$(".codigo-grande")); k++) await j.espera(200);
    await j.toca('button:has-text("Já anotei")'); await j.ir("ajustes/planilha"); await j.foto("planilha");
    await j.toca('button:has-text("Copiar código")'); await j.espera(300); j.ligar(await p.evaluate(() => navigator.clipboard.readText()));
    await p.getByLabel("Endereço do App da Web").fill(GOOGLE); await p.click('button:has-text("Ligar planilha")'); for (let k = 0; k < 40 && !(await p.$(".convite")); k++) await j.espera(200);
    await j.tamanho(620, 700); await p.locator(".convite").scrollIntoViewIfNeeded(); await j.foto("qr", ".cartao:has(.convite)");
  },
  async celular(j) { await j.exemplo(); await j.quem(""); await j.toca('.porta button:has-text("Ana Souza")'); await j.foto("entrar"); await j.quem("ana"); await j.ir("vender"); await j.toca('.produto:has-text("Café com leite")'); await j.toca('.produto:has-text("Pão de leite")'); await j.fecha(); await j.foto("bolso");
    await j.tamanho(390, 900); await j.ir("escala"); await j.foto("minha-escala"); await j.tamanho(390, 760);
    await j.ir("encomendas"); await j.tamanho(390, 1010); await j.toca('button:has-text("Nova encomenda")'); await j.escreve("Cliente", "Dona Lúcia"); await j.escreve("Dia da entrega", "2026-12-31"); await j.escreve("Hora", "17:00"); await por(j, "Bolo de chocolate inteiro", "1"); await j.escreve("Observação", "Escrever no bolo: Feliz 2027"); await j.escreve("Sinal já pago", "20"); await j.foto("encomenda", "dialog[open]");
  },
  async iphone(j) {
    await j.p.goto("about:blank"); await j.p.goto(CASA + "#conectar=" + Buffer.from(JSON.stringify([GOOGLE, "chave-de-exemplo-para-a-foto"])).toString("base64url")); await j.p.waitForSelector("dialog[open]"); await j.espera(400);
    await j.p.addStyleTag({ url: CASA + "testes/manual-foto.css" }); await j.foto("iphone", "dialog[open]");
  },
};
const TELA = { balcao: PC, gestao: PC, instalacao: PC, celular: CEL, iphone: { ...CEL, userAgent: SAFARI } };
/* nas janelas de lista, procura o produto e diz a quantidade */
async function por(j, nome, quanto) {
  const d = j.p.locator("dialog[open]").last(), q = d.locator(".busca input").first();
  await q.fill(nome); await j.espera(250); await q.press("Enter"); await j.espera(250);
  if (quanto) { await j.p.keyboard.type(quanto); await j.espera(150); }
}
async function fotografar(b, pasta) {
  const partes = await Promise.all(Object.keys(ROTEIROS).map(async (r) => {
    const j = await abrir(b, pasta, { tela: TELA[r] });
    try { await ROTEIROS[r](j); } catch (e) { await j.p.screenshot({ path: path.join(pasta, "falhou-" + r + ".png") }); throw new Error("Roteiro " + r + ": " + e.message.split("\n").slice(0, 3).join(" ")); }
    if (j.erros.length) throw new Error("Roteiro " + r + ": " + j.erros.join("; "));
    return j.fotos;
  }));
  return Object.assign({}, ...partes);
}

/* ---------------- livro ---------------- */
/* Roda dentro da página, com as peças do aplicativo: o texto do PDF é o mesmo da tela Ajuda */
function compor({ qual, fotos, paginas, quando }) {
  const P = globalThis.Padaria, { h, icone } = P.ui, M = P.manual, m = M[qual];
  const caixa = (figura, titulo, texto, classe) => h("div", { class: ["peca", classe] }, icone(figura), h("strong", null, titulo), h("span", null, texto));
  const seta = (texto, volta) => h("div", { class: "seta" }, h("span", null, texto), h("svg", { viewBox: "0 0 60 12", "aria-hidden": "true" }, h("path", { d: volta ? "M10 6H50M50 6l-6-4.5M50 6l-6 4.5M10 6l6-4.5M10 6l6 4.5" : "M4 6H54M54 6l-6-4.5M54 6l-6 4.5" })));
  const esquema = (b) => h("figure", { class: "foto foto-desenho" }, h("div", { class: "esquema" },
    caixa("upload", "Página da padaria", "Endereço próprio, gratuito. Não guarda dados.", "peca-lado"), seta("aplicativo e atualizações"),
    h("div", { class: "aparelhos" }, caixa("monitor-smartphone", "Os aparelhos", "Windows, Android e iPhone. Vendem mesmo sem internet.")), seta("vendas, preços, estoque", true),
    caixa("sheet", "Planilha no Google Drive", "Junta tudo e deixa os aparelhos iguais.", "peca-lado")), h("figcaption", null, b.leg));
  const foto = (b) => {
    if (b.tipo === "desenho") return esquema(b);
    const f = fotos[b.foto];
    if (!f) throw new Error("Falta a foto " + b.foto);
    const largura = b.mm || (b.tipo === "pc" ? 150 : b.tipo === "cel" ? 50 : Math.min(112, Math.max(72, f.l * 0.16)));
    return h("figure", { class: ["foto", "foto-" + b.tipo], style: { width: largura + "mm" } },
      h("div", { class: "foto-caixa" }, h("img", { src: b.foto + ".jpg", alt: b.leg }), f.pontos.map((q, k) => h("b", { class: "ponto", style: { left: q.x * 100 + "%", top: q.y * 100 + "%" } }, k + 1))),
      h("figcaption", null, b.leg), f.pontos.length > 0 && h("ol", { class: "legenda" }, f.pontos.map((q, k) => h("li", null, h("b", { class: "ponto" }, k + 1), q.t))));
  };
  const parte = (x) => {
    const c = P.ajuda.corpo(x, foto);
    /* a foto com "lado: 3" fica à direita dos três blocos seguintes, e os quatro não se separam. As outras, seguidas, ficam em fila */
    const blocos = Array.from(c.children);
    x.c.forEach((b, k) => { if (!b.lado) return; const g = h("div", { class: "ao-lado" }); blocos[k].before(g); g.append(...blocos.slice(k, k + 1 + b.lado)); });
    Array.from(c.children).forEach((e) => { if (!e.matches(".foto-janela, .foto-cel")) return; const antes = e.previousElementSibling; if (antes && antes.matches(".fotos")) antes.append(e); else { const g = h("div", { class: "fotos" }); e.before(g); g.append(e); } });
    return h("section", { class: ["parte", x.pdf && "parte-" + x.pdf], id: "p-" + x.id }, // o "p-" evita os nomes que o estilo do aplicativo já usa
       h("header", null, icone(x.i), h("div", null, h("h2", null, M.titulo(x)), h("p", null, x.r))), c);
  };
  const linha = (t) => h("p", null, h("span", null, t), h("i"));
  document.title = m.titulo + " | Padaria";
  document.body.className = "livro";
  document.body.replaceChildren(
    h("section", { class: "capa" }, h("p", { class: "capa-marca" }, h("img", { src: globalThis.ICONE, alt: "" }), "Padaria"),
      h("div", { class: "capa-etiqueta" }, h("p", null, "Manual do"), h("h1", null, m.titulo.replace(/^Manual do /, ""))),
      h("p", { class: "capa-sub" }, m.sub), h("div", { class: "capa-campos" }, m.anote.map(linha)), h("p", { class: "capa-pe" }, quando + ". O mesmo texto está no aplicativo, no menu Ajuda.")),
    h("section", { class: "indice" }, h("h2", null, "Neste manual"), h("ol", null, m.partes.map((x) => h("li", null, h("a", { href: "#p-" + x.id }, icone(x.i), h("span", null, h("strong", null, M.titulo(x)), h("small", null, x.r)), h("b", null, paginas ? paginas[x.id] : "00")))))),
    ...m.partes.map(parte));
}
/* Em que folha cada parte caiu: o PDF guarda o destino de cada link do índice, e a ordem das folhas */
function folhas(pdf, ids) {
  const t = pdf.toString("latin1"), objeto = (n) => { const i = t.indexOf("\n" + n + " 0 obj"); return t.slice(i, t.indexOf("endobj", i)); };
  const abrirNo = (n) => { const o = objeto(n), filhos = /\/Kids\s*\[([^\]]*)\]/.exec(o); return filhos ? Array.from(filhos[1].matchAll(/(\d+) 0 R/g)).flatMap((x) => abrirNo(x[1])) : [n]; };
  const catalogo = /\/Type \/Catalog[\s\S]*?endobj/.exec(t)[0], ordem = abrirNo(/\/Pages (\d+) 0 R/.exec(catalogo)[1]), destinos = objeto(/\/Dests (\d+) 0 R/.exec(catalogo)[1]);
  return { total: ordem.length, de: Object.fromEntries(ids.map((id) => [id, ordem.indexOf(new RegExp("/p-" + id + " \\[(\\d+) 0 R").exec(destinos)[1]) + 1])) };
}
async function encadernar(b, pasta, qual, fotos) {
  const url = (a) => pathToFileURL(path.join(RAIZ, a)).href, scripts = Array.from(fs.readFileSync(path.join(RAIZ, "index.html"), "utf8").matchAll(/<script src="([^"]+)"/g)).map((x) => x[1]).filter((x) => x !== "assets/app.js");
  const casa = path.join(pasta, qual + ".html");
  fs.writeFileSync(casa, '<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>Manual</title>' + ["assets/fontes.css", "assets/estilo.css", "testes/manual-livro.css"].map((a) => '<link rel="stylesheet" href="' + url(a) + '">').join("") + "</head><body>" + scripts.map((a) => '<script src="' + url(a) + '"></script>').join("") + "</body></html>");
  const p = await b.newPage(), erros = [], m = await (async () => { p.on("pageerror", (e) => erros.push(e.message)); await p.goto(pathToFileURL(casa).href); await p.emulateMedia({ media: "screen" }); await p.evaluate((i) => { globalThis.ICONE = i; }, url("assets/icones/icone.svg")); return p.evaluate((q) => Padaria.manual[q].partes.map((x) => x.id), qual); })();
  const dados = { qual, fotos, quando: maiuscula(new Date(AGORA).toLocaleDateString("pt-BR", { month: "long", year: "numeric", timeZone: "America/Sao_Paulo" })) }, papel = { preferCSSPageSize: true, printBackground: true };
  const pronto = () => p.evaluate(async () => { await document.fonts.ready; await Promise.all(Array.from(document.images).map((i) => i.decode())); });
  /* o navegador só sabe em que folha cada parte cai depois de fazer o PDF: a primeira vez é para contar, a segunda vale */
  await p.evaluate(compor, dados); await pronto();
  const antes = folhas(await p.pdf(papel), m);
  await p.evaluate(compor, { ...dados, paginas: antes.de }); await pronto();
  const pdf = await p.pdf({ ...papel, outline: true, tagged: true }), depois = folhas(pdf, m);
  if (erros.length) throw new Error(erros.join("; "));
  if (JSON.stringify(antes) !== JSON.stringify(depois)) throw new Error("O índice não bate com as páginas do PDF.");
  await p.close();
  return { pdf, paginas: depois.total };
}
const maiuscula = (t) => t.charAt(0).toUpperCase() + t.slice(1);

if (require.main === module) (async () => {
  const soFotos = process.argv[2] === "fotos", pasta = soFotos ? path.resolve(process.argv[3] || ".") : fs.mkdtempSync(path.join(os.tmpdir(), "manual-"));
  fs.mkdirSync(pasta, { recursive: true });
  const b = await chromium.launch({ args: ["--lang=pt-BR"], env: { ...process.env, LANGUAGE: "pt_BR", LANG: "pt_BR.UTF-8" } });
  try {
    const fotos = await fotografar(b, pasta);
    if (soFotos) { console.log(Object.keys(fotos).length + " fotos em " + pasta); return; }
    fs.mkdirSync(path.join(RAIZ, "manual"), { recursive: true });
    await Promise.all([["usuario", "manual-do-usuario"], ["administrador", "manual-do-administrador"]].map(async ([qual, nome]) => {
      const r = await encadernar(b, pasta, qual, fotos), destino = path.join(RAIZ, "manual", nome + ".pdf");
      fs.writeFileSync(destino, r.pdf);
      console.log("manual/" + nome + ".pdf: " + r.paginas + " páginas, " + Math.round(r.pdf.length / 1024) + " KB");
    }));
    fs.rmSync(pasta, { recursive: true });
  } finally { await b.close(); }
})().catch((e) => { console.error(e.message); process.exit(1); });
