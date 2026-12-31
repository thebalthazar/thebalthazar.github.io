/* O aplicativo não tem etapa de montagem: estes testes pegam o que um compilador pegaria. */
"use strict";
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path");
const { RAIZ, arquivos, novo, listar } = require("./versao.js");
const ler = (a) => fs.readFileSync(path.join(RAIZ, a), "utf8");
const scripts = listar("assets").filter((a) => /\.js$/.test(a));

test("sw.js tem a lista e a versão em dia (senão, rode node testes/versao.js)", () => {
  const sw = ler("sw.js");
  assert.equal(sw, novo(sw));
});

test("index.html carrega todos os scripts, e só os que existem", () => {
  const html = ler("index.html"), pedidos = Array.from(html.matchAll(/<script src="([^"]+)"/g), (m) => m[1]);
  assert.deepEqual(pedidos.slice().sort(), scripts.slice().sort());
  assert.equal(pedidos[pedidos.length - 1], "assets/app.js"); // o início depende de todos os outros
  Array.from(html.matchAll(/<link [^>]*href="([^"]+)"/g), (m) => m[1]).forEach((a) => assert.ok(fs.existsSync(path.join(RAIZ, a)), a));
});

test("o manifesto aponta para ícones que existem, no tamanho que diz", () => {
  JSON.parse(ler("manifest.webmanifest")).icons.forEach((i) => {
    const png = fs.readFileSync(path.join(RAIZ, i.src));
    assert.equal(png.readUInt32BE(16) + "x" + png.readUInt32BE(20), i.sizes, i.src);
  });
});

test("todo ícone pedido existe em icones.js", () => {
  const tem = new Set(Array.from(ler("assets/icones.js").matchAll(/^ {4}"([a-z0-9-]+)": "/gm), (m) => m[1]));
  assert.ok(tem.size > 40);
  scripts.filter((a) => !/icones\.js|qrcode\.js/.test(a)).forEach((a) => {
    const js = ler(a);
    for (const m of js.matchAll(/\b(?:icone\(|botaoIcone\(|icone: )([^,;){}\n]+)/g)) for (const n of m[1].replace(/[!=]== "[^"]*"/g, "").matchAll(/"([a-z][a-z0-9-]*)"/g)) assert.ok(tem.has(n[1]), a + ": ícone " + n[1]);
  });
});

test("nada é escrito como HTML nem como estilo na marcação: a política de segurança bloquearia", () => {
  scripts.filter((a) => !/icones\.js|qrcode\.js/.test(a)).forEach((a) => {
    const js = ler(a);
    assert.doesNotMatch(js, /innerHTML|insertAdjacentHTML|document\.write|\beval\(|new Function/, a);
  });
  assert.doesNotMatch(ler("index.html"), / style="| on[a-z]+="|<script>/);
});

test("o código da planilha tem as linhas que o botão Copiar código preenche", () => {
  const gs = ler("planilha/Codigo.gs");
  ["CHAVE", "FUSO", "APLICATIVO"].forEach((k) => assert.match(gs, new RegExp("^const " + k + " = '[^'\\n]*';$", "m")));
  assert.match(gs, /^const CHAVE = 'TROQUE-ESTA-CHAVE';$/m); // nenhuma chave de verdade no repositório
});

/* Desenhar dentro do aviso de mudança de tamanho muda o tamanho outra vez. O navegador acusa um laço, que no
   iPhone aparece na tela só como "Script error.". O desenho espera o quadro seguinte. */
test("quem observa o tamanho de uma caixa só desenha no quadro seguinte", () => {
  let achou = 0;
  scripts.forEach((a) => ler(a).split("\n").filter((l) => /new ResizeObserver\(/.test(l)).forEach((l) => { achou += 1; assert.match(l, /requestAnimationFrame\(/, a + ": " + l.trim().slice(0, 80)); }));
  assert.ok(achou > 0);
});

/* O navegador dá altura própria a todo popover. No iPhone e no Safari ela vira a tela inteira, e o aviso de "venda registrada" cobria tudo. */
test("quem abre como popover diz a própria altura", () => {
  const css = ler("assets/estilo.css"), classes = scripts.flatMap((a) => Array.from(ler(a).matchAll(/class: "([\w-]+)"[^}]*popover:/g), (m) => m[1]));
  assert.ok(classes.length > 0);
  classes.forEach((c) => assert.match(css, new RegExp("^\\." + c + " \\{[^}]*; height: auto;", "m"), c));
});

test("pacote para publicar: leva o aplicativo inteiro, sem testes nem README, e o zip abre", () => {
  const { conteudo, zipar } = require("./pacote.js"), zlib = require("node:zlib"), lista = conteudo();
  arquivos().concat("index.html", "sw.js", "assets/LICENCA-Lucide.txt").forEach((a) => assert.ok(lista.includes(a), a));
  assert.deepEqual(lista.filter((a) => /^testes|README/.test(a)), []);
  const itens = [["a.txt", Buffer.from("pão ".repeat(200))], ["pasta/ç.bin", Buffer.from([1, 2, 3])]], z = zipar(itens), pe = z.length - 22;
  assert.equal(z.readUInt32LE(pe), 0x06054b50);
  let k = z.readUInt32LE(pe + 16);
  const lidos = Array.from({ length: z.readUInt16LE(pe + 10) }, () => { // o índice, como faz quem descompacta
    const n = z.readUInt16LE(k + 28), nome = z.toString("utf8", k + 46, k + 46 + n), onde = z.readUInt32LE(k + 42), tam = z.readUInt32LE(k + 20), ini = onde + 30 + z.readUInt16LE(onde + 26), corpo = z.subarray(ini, ini + tam), dados = z.readUInt16LE(k + 10) ? zlib.inflateRawSync(corpo) : corpo;
    assert.equal(zlib.crc32(dados), z.readUInt32LE(k + 16));
    k += 46 + n;
    return [nome, dados];
  });
  assert.deepEqual(lidos.map((x) => [x[0], x[1].toString("hex")]), itens.map((x) => [x[0], x[1].toString("hex")]));
});

/* Os outros testes não abrem as telas: uma peça de ui.js usada sem ser declarada só apareceria no balcão, como tela em branco */
test("cada tela declara as peças de ui.js que usa", () => {
  const pecas = ["h", "trocar", "icone", "botao", "botaoIcone", "aviso", "acao", "dialogo", "campo"], faltam = [];
  for (const f of fs.readdirSync(path.join(RAIZ, "assets/telas")).map((x) => "assets/telas/" + x).concat("assets/app.js", "assets/impressao.js")) {
    const t = ler(f).replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "").replace(/"(?:[^"\\\n]|\\.)*"/g, '""'), tem = (t.match(/\{ ([^}]*) \} = (?:P\.)?ui[;,]/) || ["", ""])[1].split(/,\s*/);
    pecas.forEach((x) => { if (new RegExp("(?<![.\\w])" + x + "\\(").test(t) && !tem.includes(x) && !new RegExp("(?:const|let|function) " + x + "\\b|[,({] ?" + x + "(?: =[^=]|[,)])").test(t)) faltam.push(f + ": " + x); });
  }
  assert.deepEqual(faltam, []);
});
