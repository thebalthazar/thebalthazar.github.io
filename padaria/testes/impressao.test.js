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

const encomenda = (muda) => Object.assign({ id: "e1", numero: "EA-007", criada: "2026-12-26T10:20:00", cliente: "Dona Lúcia", telefone: "(31) 95555-0101", entrega: "2026-12-28T17:30:00", obs: "Escrever no bolo: Parabéns, Theo", total: 142.9, operador: "Ana Souza", situacao: "aberta", sinal: { valor: 50, forma: "Pix", conta: "f1" },
  itens: [{ p: "p1", nome: "Pão francês", un: "un", qtd: 80, preco: 1.1 }, { p: "p2", nome: "Bolo de chocolate inteiro", un: "un", qtd: 1, preco: 54.9 }] }, muda);

test("comanda da encomenda: dia, hora, recado, sinal e quanto falta pagar", () => {
  const t = I.texto(I.comanda(encomenda(), casa), 80);
  igual.match(t, /ENCOMENDA EA-007/);
  igual.match(t, /Entrega +28\/12\/2026 17:30\nsegunda-feira/);
  igual.match(t, /Pao frances\n +80 un x 1,10 +88,00/);
  igual.match(t, /Sinal \(Pix\) +-50,00\nFalta pagar +92,90/);
  igual.match(t, /Obs\.: Escrever no bolo: Parabens, Theo/);
  igual.doesNotMatch(I.texto(I.comanda(encomenda({ sinal: null }), casa), 80), /Sinal|Falta pagar/);
  igual.match(I.texto(I.comanda(encomenda({ situacao: "cancelada" }), casa), 80), /CANCELADA/);
});

test("lista do que fazer: total de cada produto e, embaixo, de quem é", () => {
  const lista = [{ p: "p1", nome: "Pão francês", un: "un", qtd: 200, de: [{ hora: "07:00", cliente: "Escola Girassol", qtd: 120, obs: "" }, { hora: "17:30", cliente: "Dona Lúcia", qtd: 80, obs: "" }] }, { p: "p2", nome: "Bolo de chocolate inteiro", un: "un", qtd: 1, de: [{ hora: "17:30", cliente: "Dona Lúcia", qtd: 1, obs: "Parabéns, Theo" }] }];
  const t = I.texto(I.listaParaFazer("2026-12-28", lista), 80);
  igual.match(t, /segunda-feira, 28\/12\/2026/);
  igual.match(t, /Pao frances +200 un\n +07:00 Escola Girassol: 120\n +17:30 Dona Lucia: 80/);
  igual.match(t, /Bolo de chocolate inteiro +1 un\n +17:30 Dona Lucia\. Parabens, Theo/);
  [I.listaParaFazer("2026-12-28", lista), I.comanda(encomenda(), casa)].forEach((l) => igual.ok(I.texto(l, 58).split("\n").every((x) => x.length <= 32)));
});

test("cupom de venda com devolução: mostra o que voltou, e o total é o que ficou", () => {
  const v = R.COMUM.devolver(venda(), { id: "o1", data: "2026-12-28T16:02:00", itens: [{ k: 0, p: "p1", qtd: 2 }], forma: "Dinheiro", destino: "estoque" }).venda;
  const t = I.texto(I.cupom(v, casa), 80);
  igual.match(t, /TOTAL +R\$ 24,76/);
  igual.match(t, /Devolvido em 28\/12\/2026 16:02\n +2 un Pao frances +2,20/);
  igual.doesNotMatch(t, /Troco/); // o troco de antes não bate com o que ficou
});
