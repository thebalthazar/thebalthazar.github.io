/* O leitor de código de barras escreve como um teclado. O aplicativo o separa de gente pela rapidez. */
"use strict";
const { test } = require("node:test"), assert = require("node:assert/strict");
require("../assets/util.js");
const U = globalThis.Padaria.util;

/* teclas: texto ou lista; passo: milésimos entre uma e outra. Devolve o que o ouvinte disse na última */
function digitar(ouvir, teclas, passo, comeco) {
  let hora = comeco || 0, r = {};
  for (const t of teclas) { r = ouvir(t, hora); hora += passo; }
  return Object.assign({ hora }, r);
}

test("a leitura termina com Enter ou Tab e devolve o código", () => {
  for (const fim of ["Enter", "Tab"]) for (const passo of [0, 2, 20, 60]) assert.equal(digitar(U.ouvirLeitor(), [..."7891234567895", fim], passo).codigo, "7891234567895", fim + " a cada " + passo);
  assert.equal(digitar(U.ouvirLeitor(), [..."12345670", "Enter"], 5).codigo, "12345670", "EAN-8");
  assert.equal(digitar(U.ouvirLeitor(), [..."17891234567892", "Enter"], 5).codigo, "17891234567892", "caixa fechada, 14 algarismos");
});

test("gente digitando não vira código", () => {
  assert.equal(digitar(U.ouvirLeitor(), [..."31955550101", "Enter"], 130).codigo, undefined, "telefone digitado depressa");
  assert.equal(digitar(U.ouvirLeitor(), [..."150", "Enter"], 10).codigo, undefined, "quantidade curta");
  assert.equal(digitar(U.ouvirLeitor(), [..."7891234567895"], 10).codigo, undefined, "sem Enter não termina");
  const ouvir = U.ouvirLeitor(), r = digitar(ouvir, "7891234567895", 5);
  assert.equal(ouvir("Enter", r.hora + 900).codigo, undefined, "Enter muito depois é da pessoa");
});

test("o que a pessoa digitou antes não entra no código, e o começo da leitura é avisado", () => {
  const ouvir = U.ouvirLeitor();
  assert.equal(ouvir("1", 0).comeco, true);
  assert.equal(ouvir("2", 150).comeco, true, "cada tecla solta é um começo");
  assert.equal(ouvir("7", 1000).comeco, true, "a leitura começa aqui, com 12 já escrito no campo");
  let hora = 1000;
  for (const t of "891234567895") assert.equal(ouvir(t, (hora += 8)).comeco, false);
  assert.equal(ouvir("Shift", (hora += 8)).codigo, undefined);
  assert.equal(ouvir("Enter", (hora += 8)).codigo, "7891234567895");
  assert.equal(ouvir("Enter", (hora += 8)).codigo, undefined, "o código sai uma vez só");
});

test("vírgula ou letra no meio desfaz a leva", () => {
  assert.equal(digitar(U.ouvirLeitor(), [..."1234", ",", ..."5678", "Enter"], 5).codigo, undefined);
  assert.equal(digitar(U.ouvirLeitor(), [..."3*7891234567895", "Enter"], 5).codigo, "7891234567895");
});
