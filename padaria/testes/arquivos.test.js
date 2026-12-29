/* O aplicativo não tem etapa de montagem: estes testes pegam o que um compilador pegaria. */
"use strict";
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path");
const { RAIZ, novo, listar } = require("./versao.js");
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
