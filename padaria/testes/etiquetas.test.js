/* Etiquetas: código de barras, pacote pesado aqui e o que sai na bobina */
"use strict";
const test = require("node:test"), igual = require("node:assert/strict");
["util", "regras", "ui", "barras", "impressao", "telas/comum", "telas/vender"].forEach((m) => require("../assets/" + m + ".js"));
const P = globalThis.Padaria, { barras: B, impressao: I, util: U } = P;
P.app = { prefs: {}, D: { est: { config: {} } } };
const hoje = U.hoje(), produto = (x) => Object.assign({ id: "p1", codigo: "21", nome: "Queijo mussarela fatiado", unidade: "kg", preco: 64.9, promoPreco: null, promoDe: "", promoAte: "", validade: null, descricao: "", barras: "", tipo: "Revenda" }, x);

test("dígito verificador: aceita o certo e recusa o trocado", () => {
  igual.deepEqual(["7891000100103", "96385074", "036000291452"].map(B.certo), [true, true, true]);
  igual.deepEqual(["7891000100130", "96385075", "036000291453", "123", "", "789100010010a"].map(B.certo), [false, false, false, false, false, false]);
});

test("barras: as mesmas que qualquer leitor espera", () => {
  /* tabelas da GS1: 5901234123457 e 96385074 são os exemplos clássicos dos dois tamanhos */
  igual.equal(B.ler("5901234123457").bits, "10100010110100111011001100100110111101001110101010110011011011001000010101110010011101000100101");
  igual.equal(B.ler("96385074").bits, "1010001011010111101111010110111010101001110111001010001001011100101");
  igual.deepEqual([B.ler("036000291452").tipo, B.ler("036000291452").bits === B.ler("0036000291452").bits], ["EAN-13", true]); // UPC-A é o mesmo desenho com um zero na frente
  const c = B.ler("AB-12"); // Code 128 B: início, A, B, -, 1, 2, conta e fim
  igual.equal(c.tipo, "Code 128");
  igual.equal(c.bits.length, 11 * 7 + 13);
  igual.equal(c.bits.slice(0, 22), "1101001000010100011000");
  igual.equal(c.bits.slice(-13), "1100011101011");
  igual.equal(B.ler("1234").bits.slice(0, 11), "11010011100"); // só números em par: dois por símbolo
  igual.equal(B.ler("1234").bits.length, 11 * 4 + 13);
});

test("barras: texto que não cabe não vira desenho errado", () => {
  igual.deepEqual(["", null, "pão", "x".repeat(31)].map(B.ler), [null, null, null, null]);
});

test("pacote pesado aqui: a venda lê o código como se fosse da balança", () => {
  const V = P.telas.vender;
  for (const balanca of [undefined, { digitos: 5, conteudo: "preco" }, { digitos: 6, conteudo: "peso" }, { digitos: 4, conteudo: "peso" }]) {
    P.app.prefs = { balanca };
    const p = produto(), cod = V.codigoPesado(p, 0.35), lido = V.etiqueta(cod, [p]);
    igual.match(cod, /^2\d{12}$/);
    igual.ok(B.certo(cod));
    igual.equal(lido.p.id, "p1");
    igual.equal(U.r2(lido.qtd * p.preco), 22.72);
  }
  P.app.prefs = {};
  igual.equal(V.codigoPesado(produto({ codigo: "Q-1" }), 0.35), ""); // código com letra não cabe
  igual.equal(V.codigoPesado(produto({ codigo: "12345" }), 0.35), "");
});

test("pacote de produto em promoção sai com o preço da promoção", () => {
  const p = produto({ promoPreco: 50, promoAte: hoje }), d = I.dizeres(p, { tipo: "embalado", tamanho: "media", feito: hoje, barras: true }, 0.5);
  igual.equal(d.preco, "25,00");
  igual.equal(P.telas.vender.codigoPesado(p, 0.5).slice(6, 12), "002500");
});

test("bobina: faixa invertida, de e por, código de barras e corte entre uma e outra", () => {
  const p = produto({ nome: "Sonho de creme", unidade: "un", preco: 7.9, promoPreco: 5.9, promoAte: hoje, barras: "7891000100103" });
  const l = I.naBobina(p, { tipo: "promocao", tamanho: "bobina", faixa: "Promoção", barras: true }, null, 80), t = I.texto(l, 80);
  igual.match(t, /PROMOCAO/);
  igual.match(t, /de R\$ 7,90 por/);
  igual.match(t, /R\$ 5,90/);
  const b = Array.from(I.escpos(l.concat(l), { largura: 80, corte: true, gaveta: false })), txt = b.join(",");
  igual.ok(txt.includes("29,66,1,"), "liga o fundo preto");
  igual.ok(txt.includes("29,66,0,"), "e desliga");
  igual.ok(txt.includes("29,107,67,13," + Array.from("7891000100103", (x) => x.charCodeAt(0)).join(",")), "a impressora desenha as barras");
  igual.equal(txt.split("29,86,66,0").length - 1, 2); // corta depois de cada uma, e uma vez só no fim
  igual.ok(I.texto(l, 58).split("\n").every((x) => x.length <= 32));
});

test("cupom: diz quanto a pessoa economizou na promoção", () => {
  const R = P.regras, itens = [{ p: "p1", nome: "Sonho de creme", un: "un", cat: "Confeitaria", qtd: 2, preco: 5.9, cheio: 7.9, custo: 2.6 }, { p: "p2", nome: "Pão francês", un: "un", cat: "Pães", qtd: 10, preco: 1.1, custo: 0.45 }];
  const venda = (x) => R.montarVenda({ id: "v1", numero: "A-0001", data: "2026-12-28T15:40:00", aparelho: "", operador: "Ana", caixa: "", itens: x, desconto: 0, pagamentos: [R.pagamento(R.FORMAS_PADRAO.find((f) => f.tipo === "Pix"), R.fechar(x, 0).total, "2026-12-28")] });
  igual.match(I.texto(I.cupom(venda(itens), { nome: "Padaria" }), 80), /economizou R\$ 4,00/);
  igual.doesNotMatch(I.texto(I.cupom(venda(itens.slice(1)), { nome: "Padaria" }), 80), /economizou/);
});
