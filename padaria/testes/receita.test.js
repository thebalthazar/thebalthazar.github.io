/* Ficha técnica, baixa dos ingredientes e validade */
"use strict";
const test = require("node:test"), igual = require("node:assert/strict");
const { P, forma, mundo, item, produto, padaria, entra } = require("./mundo.js");
const { regras: R } = P, { COMUM } = R;
const HOJE = "2026-12-28";

const receita = (rende, ...itens) => JSON.stringify({ rende, itens: itens.map((i) => ({ p: i[0], nome: i[1], un: i[2], qtd: i[3] })) });

test("a ficha é texto guardado no produto: o que não serve vira vazio", () => {
  const boa = receita(50, ["f", "Farinha", "kg", 2.5], ["s", "Sal", "kg", 0.05]);
  igual.equal(COMUM.textoReceita(boa), boa);
  igual.equal(COMUM.textoReceita(JSON.parse(boa)), boa);
  for (const ruim of ["", null, undefined, "{", "[]", "3", '{"rende":0,"itens":[{"p":"f","qtd":1}]}', '{"rende":10,"itens":[]}', '{"rende":10,"itens":[{"p":"","qtd":1},{"p":"x","qtd":-1}]}', '{"rende":"muito","itens":[{"p":"f","qtd":1}]}']) igual.equal(COMUM.textoReceita(ruim), "", String(ruim));
  igual.deepEqual(COMUM.lerReceita('{"rende":10,"itens":[{"p":"f","qtd":1.23456,"nome":5,"x":1}]}'), { rende: 10, itens: [{ p: "f", nome: "", un: "", qtd: 1.2346 }] });
});

const mapa = (...l) => new Map(l.map((p) => [p.id, Object.assign({ controla: true, estoque: 100, custo: null, receita: "", unidade: "kg" }, p)]));

test("gasto na produção e na venda, e custo pela ficha", () => {
  const ps = mapa({ id: "f", nome: "Farinha", custo: 5 }, { id: "o", nome: "Ovo", custo: 0.8 }, { id: "q", nome: "Queijo", custo: null }, { id: "t", nome: "Sal", controla: false, custo: 2 },
    { id: "p", nome: "Pão", receita: receita(50, ["f", "Farinha", "kg", 2.5], ["t", "Sal", "kg", 0.05]) },
    { id: "b", nome: "Bolo", receita: receita(1, ["f", "Farinha", "kg", 0.5], ["o", "Ovo", "un", 3]) },
    { id: "m", nome: "Misto", controla: false, receita: receita(1, ["p", "Pão", "un", 1], ["q", "Queijo", "kg", 0.04]) });
  igual.deepEqual(R.gastoDaProducao([{ p: "p", qtd: 100 }, { p: "b", qtd: 2 }, { p: "m", qtd: 1 }], ps), [{ p: "f", qtd: 6 }, { p: "o", qtd: 6 }]);
  igual.deepEqual(R.gastoDaVenda([{ p: "p", qtd: 10 }, { p: "m", qtd: 3 }, { p: "sumiu", qtd: 1 }], ps), [{ p: "p", qtd: 3 }, { p: "q", qtd: 0.12 }]);
  igual.deepEqual(R.custoDaReceita(ps.get("p").receita, ps), { custo: 0.252, faltam: [] });
  igual.deepEqual(R.custoDaReceita(ps.get("m").receita, ps), { custo: 0, faltam: ["Pão", "Queijo"] });
  igual.equal(R.custoDaReceita("", ps), null);
});

test("produzir 50 pães baixa a farinha, com a validade do lote; o misto baixa na venda", async () => {
  const m = mundo(), a = await padaria(m), P1 = () => produto(a, "Pão");
  await a.D.salvarProduto(null, { nome: "Farinha", tipo: "Insumo", unidade: "kg", preco: 0, custo: 5, controla: true }, 25);
  await a.D.salvarProduto(null, { nome: "Queijo", unidade: "kg", preco: 50, custo: 30, controla: true }, 4);
  await a.D.salvarProduto(P1().id, { validade: 1, receita: receita(50, [produto(a, "Farinha").id, "Farinha", "kg", 2.5]) });
  await a.D.salvarProduto(null, { nome: "Misto quente", preco: 9, custo: 3, controla: false, receita: receita(1, [P1().id, "Pão", "un", 1], [produto(a, "Queijo").id, "Queijo", "kg", 0.04]) });
  await a.S.agora();
  a.C.sair();
  await entra(a, "ana", a.codigo, "pão na chapa"); // produção é do dia a dia de qualquer pessoa
  await a.D.movimentar({ tipo: "Produção", linhas: [{ p: P1().id, qtd: 100 }] });
  igual.deepEqual([P1().estoque, produto(a, "Farinha").estoque], [300, 20]);
  const mi = produto(a, "Misto quente"), v = await a.D.vender({ itens: [item(mi, 2)], pagamentos: [R.pagamento(forma("Pix"), 18, HOJE)] });
  igual.deepEqual([P1().estoque, produto(a, "Queijo").estoque, v.consumo.length], [298, 3.92, 2]);
  await a.S.agora();
  igual.deepEqual(a.D.problemas, []);
  igual.deepEqual(["Pão", "Farinha", "Queijo"].map((n) => m.linhas("Produtos").find((l) => l.Produto === n).Estoque), [298, 20, 3.92]);
  igual.deepEqual(m.linhas("Movimentos").slice(-2).map((l) => [l.Tipo, l.Produto, l.Quantidade, l.Motivo, l["Vence em"] instanceof Date]), [["Produção", "Pão", 100, "", true], ["Consumo", "Farinha", -5, "Produção", false]]);
  igual.equal(m.historico().pop()[4], "Pão: 200 un → 300 un; Ingredientes usados: 5 kg Farinha");
  /* segundo aparelho: mesmo saldo, mesma ficha, mesma validade */
  const b = await m.novo("Celular");
  await m.conectar(b);
  igual.deepEqual(["Pão", "Farinha", "Queijo"].map((n) => produto(b, n).estoque), [298, 20, 3.92]);
  igual.deepEqual([produto(b, "Pão").validade, COMUM.lerReceita(produto(b, "Pão").receita).itens[0].nome], [1, "Farinha"]);
  igual.deepEqual((await b.D.movimentos("2026-12-01", "2026-12-31")).filter((x) => x.vence).map((x) => [x.nome, x.vence]), [["Pão", "2026-12-29"]]);
  /* cancelar a venda devolve também os ingredientes */
  await a.D.cancelarVenda(v.id, { motivo: "Errei" }, await a.C.liberar("carlos", "forno-quente"));
  await a.S.agora();
  igual.deepEqual(["Pão", "Farinha", "Queijo"].map((n) => m.linhas("Produtos").find((l) => l.Produto === n).Estoque), [300, 20, 4]);
  igual.deepEqual(a.D.problemas, []);
});

test("sem ficha, nada muda; e ingrediente apagado do cadastro não derruba a produção", async () => {
  const m = mundo(), a = await padaria(m);
  await a.D.salvarProduto(null, { nome: "Farinha", tipo: "Insumo", unidade: "kg", preco: 0, custo: 5, controla: true }, 25);
  await a.D.salvarProduto(produto(a, "Pão").id, { receita: receita(50, [produto(a, "Farinha").id, "Farinha", "kg", 2.5]) });
  await a.D.excluirProduto(produto(a, "Farinha").id);
  await a.D.movimentar({ tipo: "Produção", linhas: [{ p: produto(a, "Pão").id, qtd: 50 }] });
  await a.S.agora();
  igual.deepEqual([a.D.problemas, produto(a, "Pão").estoque, m.linhas("Movimentos").pop().Tipo], [[], 250, "Produção"]);
});

test("perto de vencer: conta só o que ainda deve estar na prateleira", () => {
  const p = [{ id: "p", nome: "Pão", unidade: "un", controla: true, ativo: true, estoque: 60, validade: 2, custo: 0.3 }, { id: "q", nome: "Queijo", unidade: "kg", controla: true, ativo: true, estoque: 0, validade: 30, custo: 30 }];
  const mov = (id, dia, qtd, vence, pr) => ({ id, p: pr || "p", tipo: "Produção", data: dia + "T06:00:00", qtd, vence });
  const l = R.vencendo(p, [mov("a", "2026-12-26", 100, "2026-12-28"), mov("b", "2026-12-27", 40, "2026-12-29"), mov("c", "2026-12-28", 30, "2026-12-30"), mov("q", "2026-12-01", 5, "2026-12-29", "q")], HOJE, 1);
  igual.deepEqual(l.map((x) => [x.p || x.produto.id, x.vence, x.qtd]), [["p", "2026-12-29", 30]]); // os 60 são os mais novos: 30 de hoje e 30 de ontem
});
