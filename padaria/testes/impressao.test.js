/* Cupom: o que vai no papel, com a logo e sem, e os comandos da impressora térmica */
"use strict";
const test = require("node:test"), igual = require("node:assert/strict");
["util", "regras", "ui", "impressao"].forEach((m) => require("../assets/" + m + ".js"));
const { regras: R, impressao: I } = globalThis.Padaria;

const forma = (nome) => R.FORMAS_PADRAO.find((f) => f.nome === nome);
const casa = { nome: "Padaria do Zé", telefone: "(71) 3333-0000", endereco: "", cnpj: "", rodape: "Volte sempre", logo: "data:image/png;base64,AAAA" };
const venda = () => {
  const itens = [{ p: "p1", nome: "Pão francês", un: "un", cat: "Pães", qtd: 12, preco: 1.1, custo: 0.45 }, { p: "p2", nome: "Queijo mussarela fatiado", un: "kg", cat: "Frios", qtd: 0.212, preco: 64.9, custo: 41 }];
  return R.montarVenda({ id: "v1", numero: "A-0036", data: "2026-12-28T15:40:00", aparelho: "Balcão", operador: "Ana Souza", caixa: "", itens, desconto: 0, pagamentos: [R.pagamento(forma("Dinheiro"), R.fechar(itens, 0).total, "2026-12-28")], recebido: 30, troco: 3.04 });
};

test("cupom: pão sai por unidade, queijo por peso, com quem atendeu e o troco", () => {
  const t = I.texto(I.cupom(venda(), casa), 80);
  igual.match(t, /Pao frances\n +12 un x 1,10 +13,20/); // a térmica recebe sem acento
  igual.match(t, /Queijo mussarela fatiado\n +0,212 kg x 64,90 +13,76/);
  igual.match(t, /TOTAL +R\$ 26,96/);
  igual.match(t, /Atendimento: Ana Souza/);
  igual.match(t, /Troco +3,04/);
  igual.match(t, /Nao e documento fiscal/);
});

test("topo do cupom: logo e nome, só a logo, ou só o nome", () => {
  const nomes = (l) => l.filter((x) => x.casa).length, logos = (l) => l.filter((x) => x.logo).length, l = I.cupom(venda(), casa);
  igual.deepEqual([logos(I.comLogo(l, "junto")), nomes(I.comLogo(l, "junto"))], [1, 1]);
  igual.deepEqual([logos(I.comLogo(l, "so")), nomes(I.comLogo(l, "so"))], [1, 0]);
  igual.deepEqual([logos(I.comLogo(l, "nao")), nomes(I.comLogo(l, "nao"))], [0, 1]);
  const sem = I.cupom(venda(), Object.assign({}, casa, { logo: "" }));
  igual.deepEqual([logos(I.comLogo(sem, "so")), nomes(I.comLogo(sem, "so"))], [0, 1]); // sem logo cadastrada, o nome nunca some
});

test("térmica: a logo vai em faixas, e o tamanho bate com os pontos enviados", () => {
  const altura = 130, bytes = 42, dados = new Uint8Array(altura * bytes).fill(0xa5);
  const b = Array.from(I.escpos(I.cupom(venda(), casa), { largura: 80, corte: true, gaveta: true, pontos: { bytes, altura, dados } }));
  const faixas = [];
  for (let k = 0; k < b.length - 8; k++) if (b[k] === 0x1d && b[k + 1] === 0x76 && b[k + 2] === 0x30) { const n = b[k + 6] + 256 * b[k + 7], larg = b[k + 4] + 256 * b[k + 5]; igual.equal(larg, bytes); igual.ok(b.slice(k + 8, k + 8 + larg * n).every((x) => x === 0xa5)); faixas.push(n); k += 7 + larg * n; }
  igual.deepEqual(faixas, [64, 64, 2]);
  igual.deepEqual(b.slice(0, 2), [0x1b, 0x40]);
  const fim = b.slice(-9);
  igual.deepEqual(fim, [0x1d, 0x56, 0x42, 0, 0x1b, 0x70, 0, 0x19, 0xfa]); // corta e abre a gaveta
});

test("térmica: sem a imagem o cupom sai do mesmo jeito, e nenhum texto passa da largura", () => {
  for (const largura of [80, 58]) {
    const b = Array.from(I.escpos(I.cupom(venda(), casa), { largura, corte: false, gaveta: false }));
    igual.equal(b.join(",").indexOf("29,118,48"), -1);
    igual.ok(I.texto(I.cupom(venda(), casa), largura).split("\n").every((l) => l.length <= (largura === 80 ? 48 : 32)));
  }
});
