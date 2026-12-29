/* Preço promocional: quando vale, na venda, na margem e na planilha */
"use strict";
const test = require("node:test"), igual = require("node:assert/strict");
const { P, forma, mundo, item, produto, padaria, entra, recusa } = require("./mundo.js");
const { util: U, regras: R } = P, { COMUM, ACESSO } = R;

const sonho = { preco: 6, custo: 2, promoPreco: 4, promoDe: "2026-12-28", promoAte: "2026-12-30" };

test("a promoção vale do primeiro ao último dia, e só se for mais barata", () => {
  const vale = (muda, dia) => COMUM.emPromocao(Object.assign({}, sonho, muda), dia);
  igual.deepEqual(["2026-12-27", "2026-12-28", "2026-12-30", "2026-12-31"].map((d) => vale({}, d)), [false, true, true, false]);
  igual.equal(vale({ promoDe: "", promoAte: "" }, "2030-01-01"), true);
  igual.equal(vale({ promoPreco: 6 }, "2026-12-28"), false);
  igual.equal(vale({ promoPreco: null }, "2026-12-28"), false);
  igual.equal(vale({ promoPreco: 0 }, "2026-12-28"), false);
  igual.equal(COMUM.precoDe(sonho, "2026-12-29"), 4);
  igual.equal(COMUM.precoDe(sonho, "2027-01-02"), 6);
});

test("a venda guarda o preço normal junto do promocional, e o relatório mostra quanto saiu", () => {
  const i = (preco, cheio, qtd) => Object.assign({ p: "s", nome: "Sonho", un: "un", preco, qtd, custo: 2 }, cheio && { cheio });
  const v = (itens) => { const f = R.fechar(itens, 0); return R.montarVenda({ id: "v", numero: "A-1", data: "2026-12-28T08:00:00", itens, pagamentos: [R.pagamento(forma("Pix"), f.total, "2026-12-28")] }); };
  const a = v([i(4, 6, 3)]), b = v([i(6, null, 1)]);
  igual.deepEqual([a.itens[0].preco, a.itens[0].cheio, a.total, a.desconto], [4, 6, 12, 0]);
  igual.equal("cheio" in b.itens[0], false);
  igual.deepEqual(R.resumo([a, b]).promocao, { n: 1, receita: 12, abatido: 6 });
  /* preço de promoção abaixo da margem avisa, mas não trava: quem decidiu foi o administrador, no cadastro */
  igual.equal(R.controleMargem([Object.assign(i(2.5, 6, 1), { min: 50 })], 0, 30).nivel, "abaixo");
  igual.equal(R.controleMargem([Object.assign(i(4, 6, 1), { min: 50 })], 1, 30).nivel, "bloqueia");
});

async function comPromocao(m) {
  const a = await padaria(m);
  await a.D.salvarProduto(null, Object.assign({ nome: "Sonho", controla: true, margemMinima: 60 }, sonho), 50);
  await a.S.agora();
  return a;
}
const vendeA = (a, p, qtd, preco, cheio, extra) => {
  const itens = [Object.assign(item(p, qtd), { preco }, cheio && { cheio })], f = R.fechar(itens, 0);
  return a.D.vender(Object.assign({ itens, pagamentos: [R.pagamento(forma("Pix"), f.total, "2026-12-28")] }, extra));
};

test("promoção vai e volta da planilha, no cadastro e na venda", async () => {
  const m = mundo(), a = await comPromocao(m);
  let l = m.linhas("Produtos").find((x) => x.Produto === "Sonho");
  igual.deepEqual([l["Preço promocional"], l["Promoção de"] instanceof Date, l["Promoção até"] instanceof Date], [4, true, true]);
  igual.deepEqual(m.historico().filter((x) => x[3] === "Sonho")[0][4], "Preço: R$ 6,00; Custo: R$ 2,00");
  /* o segundo aparelho recebe igual */
  const b = await m.novo("Celular");
  await m.conectar(b);
  igual.deepEqual(["promoPreco", "promoDe", "promoAte", "preco"].map((k) => produto(b, "Sonho")[k]), [4, "2026-12-28", "2026-12-30", 6]);
  /* acabar com a promoção à mão, na planilha */
  m.planilha.digitar("Produtos", m.linhas("Produtos").findIndex((x) => x.Produto === "Sonho") + 2, { "Preço promocional": "", "Promoção de": "", "Promoção até": "" });
  await a.S.agora();
  igual.deepEqual(["promoPreco", "promoDe", "promoAte"].map((k) => produto(a, "Sonho")[k]), [null, "", ""]);
  igual.match(m.historico().pop()[4], /Preço promocional: R\$ 4,00 → vazio; Promoção de: 28\/12\/2026 → vazio; Promoção até: 30\/12\/2026 → vazio/);
  await a.D.salvarProduto(produto(a, "Sonho").id, { promoPreco: 4.5 });
  await a.S.agora();
  l = m.linhas("Produtos").find((x) => x.Produto === "Sonho");
  igual.deepEqual([l["Preço promocional"], l["Promoção até"]], [4.5, ""]);
  igual.equal(m.historico().pop()[4], "Preço promocional: R$ 4,50");
});

test("usuário vende em promoção sem precisar de ninguém; preço inventado aparece no histórico", async () => {
  const m = mundo(), a = await comPromocao(m);
  a.C.sair();
  await entra(a, "ana", a.codigo, "pão na chapa");
  const ok = await vendeA(a, produto(a, "Sonho"), 2, 4, 6);
  await a.S.agora();
  igual.deepEqual(a.D.problemas, []);
  const v = await a.D.venda(ok.id);
  igual.deepEqual([v.semAutorizacao, v.itens[0].cheio, v.total], [undefined, 6, 8]);
  /* a mesma margem, sem promoção que explique */
  await a.D.vender({ itens: [Object.assign(item(produto(a, "Sonho"), 1), { preco: 3.5, cheio: 6 })], pagamentos: [R.pagamento(forma("Pix"), 3.5, "2026-12-28")] });
  await a.S.agora();
  const h = m.historico().pop();
  igual.deepEqual([h[0], h[1], /não houve/.test(h[4])], ["Ana", "Vendeu abaixo da margem", true]);
});

test("venda feita sem internet no último dia da promoção chega depois e continua certa", async () => {
  const m = mundo(), a = await comPromocao(m);
  a.C.sair();
  await entra(a, "ana", a.codigo, "pão na chapa");
  await a.S.agora();
  const p = produto(a, "Sonho");
  a.rede = "fora";
  await vendeA(a, p, 1, 4, 6);
  m.t += 5 * 864e5; // cinco dias depois
  a.rede = "boa";
  await a.S.agora();
  igual.equal(m.historico().some((x) => x[1] === "Vendeu abaixo da margem"), false);
  igual.equal(m.linhas("Vendas").pop().Total, 4);
});

test("só o administrador põe em promoção", async () => {
  const m = mundo(), a = await comPromocao(m);
  a.C.sair();
  await entra(a, "ana", a.codigo, "pão na chapa");
  await recusa(a.D.salvarProduto(produto(a, "Sonho").id, { promoPreco: 1 }), /administrador/);
});

test("valores estranhos digitados na planilha não derrubam a leitura", async () => {
  const m = mundo(), a = await comPromocao(m), linha = m.linhas("Produtos").findIndex((x) => x.Produto === "Sonho") + 2;
  m.planilha.digitar("Produtos", linha, { "Preço promocional": "barato", "Promoção de": "ontem", "Promoção até": "31/12/2026", "Validade (dias)": "dois" });
  await a.S.agora();
  igual.deepEqual(["promoPreco", "promoDe", "promoAte", "validade"].map((k) => produto(a, "Sonho")[k]), [null, "", "2026-12-31", null]);
  igual.equal(ACESSO.CAMPOS.produto.length, 19);
});
