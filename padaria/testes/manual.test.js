/* Os manuais falam dos botões pelo nome. Se um botão muda de nome, o teste acusa, e o manual muda junto. */
"use strict";
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path");
const RAIZ = path.join(__dirname, ".."), ler = (a) => fs.readFileSync(path.join(RAIZ, a), "utf8");
require("../assets/manual.js");
const M = globalThis.Padaria.manual, MANUAIS = [M.usuario, M.administrador];
const telas = ["assets/app.js"].concat(fs.readdirSync(path.join(RAIZ, "assets/telas")).filter((a) => a !== "ajuda.js").map((a) => "assets/telas/" + a)).map(ler).join("\n");
const script = ler("planilha/Codigo.gs");
const literal = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const cada = (ao) => MANUAIS.forEach((m) => m.partes.forEach((x) => M.textos(x).forEach((t) => ao(t, m.v + "/" + x.id))));

test("manual: todo botão citado existe na tela com aquele nome", () => {
  const faltam = [];
  /* um rótulo é um texto inteiro no código, ou o começo de um que continua, como "Em espera: 2", "Quanto produzir amanhã" e "Continuar com 3 etiquetas" */
  cada((t, onde) => M.pedacos(t).filter((p) => p.t === "rotulo").forEach((p) => { if (!new RegExp('"' + literal(p.v) + '(:? |:? com )?"').test(telas)) faltam.push(onde + ": " + p.v); }));
  assert.deepEqual(faltam, []);
});
test("manual: o que é citado do menu da planilha existe no código dela", () => {
  ["Padaria", "Ver dados de conexão", "Instalar ou reparar as abas", "Recuperar o acesso de um administrador"].forEach((r) => {
    let citado = false;
    cada((t) => { if (t.includes("{{" + r + "}}")) citado = true; });
    assert.ok(citado, "o manual não fala de " + r);
    assert.ok(script.includes("'" + r + "'"), r);
  });
  assert.match(script, /function instalar\(/);
});
test("manual: telas, ícones e partes no lugar, e o do usuário só leva aonde ele pode ir", () => {
  const icones = ler("assets/icones.js"), menu = Array.from(ler("assets/app.js").matchAll(/\{ v: "(\w+)", t: "[^"]+", i: "[^"]+"(, g: true)?/g)), livre = menu.filter((x) => !x[2]).map((x) => x[1]), todas = menu.map((x) => x[1]);
  assert.ok(livre.includes("vender") && !livre.includes("usuarios") && todas.includes("ajuda"));
  MANUAIS.forEach((m) => {
    assert.equal(new Set(m.partes.map((x) => x.id)).size, m.partes.length);
    m.partes.forEach((x) => {
      assert.ok(icones.includes('"' + x.i + '"'), "ícone " + x.i);
      if (x.ir) assert.ok((m === M.usuario ? livre : todas).includes(x.ir.split("/")[0]), x.id + " leva a " + x.ir);
      x.c.forEach((b) => { if (b.t) b.t.forEach((l) => assert.equal(l.length, b.cab.length, x.id)); });
    });
    const numeradas = m.partes.filter((x) => x.n).map((x) => x.n);
    assert.deepEqual(numeradas, numeradas.map((_, k) => k + 1));
  });
});
test("manual: marcas fechadas e nenhum travessão", () => {
  cada((t, onde) => { assert.doesNotMatch(M.pedacos(t).map((p) => p.v).join(""), /\[\[|\]\]|\{\{|\}\}|\*\*|[—–]/, onde + ": " + t.slice(0, 80)); });
});
test("manual: os números ditos são os do código", () => {
  const diz = (q, er) => assert.ok(M[q].partes.some((x) => M.textos(x).some((t) => er.test(t))), String(er));
  const minimo = /const MINIMO = (\d+)/.exec(ler("assets/acesso.js"))[1];
  diz("usuario", new RegExp("pelo menos " + minimo + " letras"));
  assert.match(telas, /\[15, "15 minutos"\]/); diz("usuario", /Depois de 15 minutos/);
  assert.match(telas, /const DIAS = 7\b/); diz("administrador", /Preço mudou nos últimos 7 dias/);
});
