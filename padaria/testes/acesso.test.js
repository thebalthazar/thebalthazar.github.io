/* Quem pode o quê e o que fica no histórico. O mesmo trecho roda no aparelho e na planilha. */
"use strict";
const test = require("node:test"), igual = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path");
["util", "regras"].forEach((m) => require("../assets/" + m + ".js"));
const { regras: R } = globalThis.Padaria, { ACESSO } = R;

const trecho = (a) => { const m = /\/\* >>> acesso[\s\S]*?\/\* <<< acesso \*\//.exec(fs.readFileSync(path.join(__dirname, "..", a), "utf8")); igual.ok(m, a); return m[0]; };
test("o trecho de acesso é idêntico no aplicativo e na planilha", () => { igual.equal(trecho("assets/regras.js"), trecho("planilha/Codigo.gs")); });

test("nenhum campo de cadastro fica fora do histórico", () => {
  const nomes = (k) => ACESSO.CAMPOS[k].map((c) => c[0]);
  igual.deepEqual(nomes("config").sort(), Object.keys(R.CONFIG_PADRAO).sort());
  igual.deepEqual(nomes("produto").sort(), Object.keys(R.produtoVazio("x")).filter((k) => ["id", "estoque", "contado"].indexOf(k) < 0).sort()); // saldo aparece nos movimentos
});

/* um dia qualquer da padaria */
const pao = Object.assign(R.produtoVazio("p1"), { nome: "Pão francês", codigo: "1", preco: 0.8, custo: 0.35, estoque: 120 });
const conta = { id: "f1", tipo: "Saída", categoria: "Aluguel", descricao: "Aluguel de dezembro", valor: 2500, vencimento: "2026-12-10", pago: false, pagoEm: "", forma: "", obs: "", origem: "", caixa: "" };
const fiado = { id: "f2", tipo: "Entrada", categoria: "Fiado recebido", descricao: "Fiado de Zé, venda A-0009", valor: 30, vencimento: "2026-12-30", pago: false, pagoEm: "", forma: "", obs: "", origem: "fiado:v9", caixa: "" };
const quitado = Object.assign({}, fiado, { id: "f3", pago: true, pagoEm: "2026-12-05", forma: "Pix", origem: "fiado:v7" });
const caixa = { id: "c1", aparelho: "Balcão", aparelhoId: "a1", operador: "Ana", abertura: "2026-12-10T06:00:00", fundo: 100, movs: [{ tipo: "Sangria", valor: 50, data: "2026-12-10T09:00:00", motivo: "Troco" }], fechamento: "" };
const fechado = Object.assign({}, caixa, { id: "c2", fechamento: "2026-12-09T20:00:00", contado: 90, esperado: 100, diferenca: -10 });
const carlos = { id: "u1", nome: "Carlos", login: "carlos", perfil: "Administrador", ativo: true }, ana = { id: "u2", nome: "Ana", login: "ana", perfil: "Usuário", ativo: true };
const venda = { id: "v9", numero: "A-0009", total: 30, operador: "Rafael", situacao: "ok", itens: [] };
const mundo = (op) => {
  const achar = (l) => (id) => l.find((x) => x.id === id);
  return Object.assign({ produto: achar([pao]), conta: achar([conta, fiado, quitado]), caixa: achar([caixa, fechado]), venda: achar([venda]), usuario: achar([carlos, ana]), config: Object.assign({}, R.CONFIG_PADRAO, { nome: "Padaria do Zé" }),
    formas: R.FORMAS_PADRAO, categorias: R.CATEGORIAS_PADRAO, aparelho: "a1", administradores: () => 1 }, op);
};
const pode = (op, u, liberou, g) => ACESSO.permitido(op, u, liberou, g || mundo()) === "";

test("usuário atende o balcão e nada além disso; administrador faz tudo", () => {
  const novo = (o) => ({ op: "lancamento", novo: true, lancamento: Object.assign({}, conta, { id: "f9" }, o) });
  const muda = (l, o) => ({ op: "lancamento", lancamento: Object.assign({}, l, o) });
  const sim = {
    "vender": { op: "venda", venda: { id: "v1" } },
    "produzir": { op: "estoque", tipo: "Produção", linhas: [] },
    "registrar perda": { op: "estoque", tipo: "Perda", linhas: [] },
    "abrir o caixa daqui": { op: "caixa", caixa: { id: "c9", aparelhoId: "a1", movs: [] } },
    "sangria no caixa daqui": { op: "caixa", caixa: Object.assign({}, caixa, { movs: caixa.movs.concat({ tipo: "Sangria", valor: 10, data: "2026-12-10T10:00:00" }) }) },
    "fechar o caixa daqui": { op: "caixa", caixa: Object.assign({}, caixa, { fechamento: "2026-12-10T20:00:00", contado: 1 }) },
    "vender fiado": novo({ tipo: "Entrada", origem: "fiado:v1" }),
    "receber fiado": muda(fiado, { pago: true, pagoEm: "2026-12-11" }),
    "receber parte do fiado": muda(fiado, { valor: 10 }),
    "pagar despesa miúda com a gaveta": novo({ pago: true, caixa: "c1" }),
    "trocar a própria senha": { op: "usuario.senha", alvo: "u2", acesso: {} },
  };
  const nao = {
    "desconto além do limite": { op: "venda", venda: { id: "v1", liberada: true } },
    "cancelar venda": { op: "cancelar", venda: "v9" },
    "compra": { op: "estoque", tipo: "Compra", linhas: [] },
    "contagem": { op: "estoque", tipo: "Contagem", linhas: [] },
    "saldo inicial": { op: "estoque", tipo: "Saldo inicial", linhas: [] },
    "mudar preço": { op: "produto", alvo: "p1", campos: { preco: 1 } },
    "excluir produto": { op: "produto.excluir", alvo: "p1" },
    "lançar conta": novo({}),
    "pagar conta da casa": muda(conta, { pago: true, caixa: "c1" }),
    "aumentar fiado": muda(fiado, { valor: 31 }),
    "reabrir fiado pago": muda(quitado, { pago: false, pagoEm: "", forma: "" }),
    "trocar uma conta por fiado": { op: "lancamento", lancamento: Object.assign({}, conta, { tipo: "Entrada", origem: "fiado:v9" }) },
    "trocar uma conta por fiado dizendo que é nova": { op: "lancamento", novo: true, lancamento: Object.assign({}, conta, { tipo: "Entrada", origem: "fiado:v1", valor: 1 }) },
    "excluir conta": { op: "lancamento.excluir", alvo: "f1" },
    "caixa de outro aparelho": { op: "caixa", caixa: { id: "c9", aparelhoId: "a2", movs: [] } },
    "apagar uma sangria": { op: "caixa", caixa: Object.assign({}, caixa, { movs: [] }) },
    "mudar o fundo de troco": { op: "caixa", caixa: Object.assign({}, caixa, { fundo: 10 }) },
    "ajustes": { op: "config", campos: { nome: "X" } },
    "formas de pagamento": { op: "formas", lista: [] },
    "criar usuário": { op: "usuario", alvo: "u9", campos: { nome: "X", perfil: "Administrador" } },
    "virar administrador": { op: "usuario", alvo: "u2", campos: { perfil: "Administrador" } },
    "trocar a senha de outra pessoa": { op: "usuario.senha", alvo: "u1", acesso: {} },
    "enviar dados": { op: "importar" },
  };
  Object.keys(sim).forEach((k) => { igual.ok(pode(sim[k], ana), k); igual.ok(pode(sim[k], carlos), k); });
  Object.keys(nao).forEach((k) => { igual.ok(!pode(nao[k], ana), k); igual.ok(pode(nao[k], carlos), k + " (administrador)"); igual.ok(pode(nao[k], ana, true), k + " (liberado)"); igual.ok(pode(nao[k], null), k + " (sem usuários)"); });
});

test("o que nem administrador faz: mudar caixa fechado e ficar sem administrador", () => {
  igual.match(ACESSO.permitido({ op: "caixa", caixa: Object.assign({}, fechado, { contado: 100 }) }, carlos, null, mundo()), /já foi fechado, em 09\/12\/2026/);
  igual.ok(pode({ op: "caixa", caixa: Object.assign({}, fechado) }, ana)); // a mesma informação reenviada
  igual.match(ACESSO.permitido({ op: "usuario", alvo: "u1", campos: { ativo: false } }, carlos, null, mundo()), /pelo menos um administrador/);
  igual.match(ACESSO.permitido({ op: "usuario", alvo: "u1", campos: { perfil: "Usuário" } }, carlos, null, mundo()), /pelo menos um administrador/);
  igual.ok(pode({ op: "usuario", alvo: "u1", campos: { ativo: false } }, carlos, null, mundo({ administradores: () => 2 })));
  igual.ok(pode({ op: "usuario", alvo: "u1", campos: { nome: "Carlos Lima" } }, carlos));
});

const nota = (op, g) => ACESSO.notar(op, g || mundo()).map((n) => [n.acao, n.tipo, n.sobre, ACESSO.frase(n.mudou)].join(" | "));
test("o histórico diz o que era e o que ficou", () => {
  const casos = [
    [{ op: "produto", alvo: "p1", campos: { preco: 0.9, custo: 0.352 } }, "Mudou | Produto | Pão francês | Preço: R$ 0,80 → R$ 0,90; Custo: R$ 0,35 → R$ 0,352"],
    [{ op: "produto", alvo: "p1", campos: { preco: 0.8 } }, undefined],
    [{ op: "produto", alvo: "p1", campos: { custo: null, margemMinima: 45.5, ativo: false } }, "Mudou | Produto | Pão francês | Custo: R$ 0,35 → vazio; Margem mínima: 45,5%; À venda: Sim → Não"],
    [{ op: "produto", alvo: "p2", campos: { nome: "Sonho", preco: 1234.5, unidade: "un" } }, "Criou | Produto | Sonho | Preço: R$ 1.234,50; Unidade: un"],
    [{ op: "produto.excluir", alvo: "p1" }, "Excluiu | Produto | Pão francês | Preço: R$ 0,80"],
    [{ op: "estoque", tipo: "Contagem", data: "2026-12-10T10:00:00", linhas: [{ p: "p1", contado: 100 }] }, "Contagem | Estoque | Pão francês | Pão francês: 120 un → 100 un"],
    [{ op: "estoque", tipo: "Perda", data: "2026-12-10T10:00:00", motivo: "Queimou", linhas: [{ p: "p1", qtd: 20 }] }, "Perda | Estoque | Pão francês | Pão francês: 120 un → 100 un; Motivo: Queimou"],
    [{ op: "lancamento", lancamento: Object.assign({}, conta, { pago: true, pagoEm: "2026-12-10", forma: "Pix" }) }, "Pagou | Conta | Aluguel de dezembro | Valor: R$ 2.500,00; Situação: Pendente → Pago; Pago em: 10/12/2026; Forma: Pix"],
    [{ op: "lancamento", lancamento: Object.assign({}, conta, { valor: 2600 }) }, "Mudou | Conta | Aluguel de dezembro | Valor: R$ 2.500,00 → R$ 2.600,00"],
    [{ op: "lancamento", novo: true, lancamento: Object.assign({}, conta, { id: "f7" }) }, "Lançou | Conta | Aluguel de dezembro | Valor: R$ 2.500,00; Vencimento: 10/12/2026; Categoria: Aluguel"],
    [{ op: "lancamento", novo: true, lancamento: Object.assign({}, fiado, { id: "f8" }) }, undefined], // a venda fiado já diz quem vendeu
    [{ op: "lancamento", lancamento: Object.assign({}, fiado, { pago: true, pagoEm: "2026-12-11", forma: "Dinheiro" }) }, "Recebeu | Conta | Fiado de Zé, venda A-0009 | Valor: R$ 30,00; Situação: Pendente → Pago; Pago em: 11/12/2026; Forma: Dinheiro"],
    [{ op: "lancamento.excluir", alvo: "f1" }, "Excluiu | Conta | Aluguel de dezembro | Valor: R$ 2.500,00; Vencimento: 10/12/2026"],
    [{ op: "cancelar", venda: "v9", motivo: "Cliente desistiu" }, "Cancelou | Venda | A-0009 | Total: R$ 30,00; Vendida por: Rafael; Motivo: Cliente desistiu"],
    [{ op: "venda", venda: { id: "v1", numero: "A-1" } }, undefined],
    [{ op: "venda", venda: { id: "v1", numero: "A-1", liberada: true, desconto: 5, total: 5 } }, "Vendeu abaixo da margem | Venda | A-1 | Desconto: R$ 5,00; Total: R$ 5,00"],
    [{ op: "caixa", caixa: { id: "c9", aparelho: "Balcão", fundo: 150, movs: [] } }, "Abriu | Caixa | Balcão | Fundo de troco: R$ 150,00"],
    [{ op: "caixa", caixa: Object.assign({}, caixa, { movs: caixa.movs.concat({ tipo: "Suprimento", valor: 40, motivo: "Moedas" }) }) }, "Suprimento | Caixa | Balcão | Valor: R$ 40,00; Motivo: Moedas"],
    [{ op: "caixa", caixa: Object.assign({}, caixa, { fechamento: "2026-12-10T20:00:00", contado: 95, esperado: 100, diferenca: -5 }) }, "Fechou | Caixa | Balcão | Devia haver: R$ 100,00; Contado: R$ 95,00; Diferença: -R$ 5,00"],
    [{ op: "config", campos: { nome: "Padaria do Zé", telefone: "(71) 3333-0000", logo: "x".repeat(4096) } }, "Mudou | Ajustes |  | Telefone: (71) 3333-0000; Logo: imagem de 3 KB"],
    [{ op: "formas", lista: R.FORMAS_PADRAO.slice(1).map((f) => (f.nome === "Débito" ? Object.assign({}, f, { taxa: 1.99 }) : f)) }, "Mudou | Ajustes | Formas de pagamento | Débito: Cartão, 1 dia → Cartão, taxa de 1,99%, 1 dia; Dinheiro: Dinheiro, na hora → excluída"],
    [{ op: "categorias", lista: R.CATEGORIAS_PADRAO.slice().reverse() }, "Mudou | Ajustes | Categorias | Ordem: mudou"],
    [{ op: "usuario", alvo: "u9", campos: { nome: "Rafael", login: "rafael", perfil: "Usuário", ativo: true } }, "Criou | Usuário | Rafael | Usuário: rafael; Perfil: Usuário"],
    [{ op: "usuario", alvo: "u2", campos: { perfil: "Administrador" } }, "Mudou | Usuário | Ana | Perfil: Usuário → Administrador"],
    [{ op: "usuario.senha", alvo: "u2", acesso: { trocar: true } }, "Deu código novo | Usuário | Ana | "],
    [{ op: "usuario.senha", alvo: "u2", acesso: {}, k: "segredo" }, "Trocou a senha | Usuário | Ana | "],
    [{ op: "usuario.chave", alvo: "u2", k: "segredo" }, undefined],
  ];
  casos.forEach(([op, espera]) => { igual.equal(nota(op)[0], espera, op.op); igual.ok(nota(op).length < 2); });
});

test("gravação refeita depois de uma queda registra a mudança de verdade", () => {
  igual.deepEqual(nota({ op: "produto", alvo: "p1", campos: { preco: 0.8 }, de: { nome: "Pão francês", preco: 0.7 } }), ["Mudou | Produto | Pão francês | Preço: R$ 0,70 → R$ 0,80"]);
  igual.deepEqual(nota({ op: "produto", novo: true, alvo: "p1", campos: { nome: "Pão francês", preco: 0.8, unidade: "un" } }), ["Criou | Produto | Pão francês | Preço: R$ 0,80; Unidade: un"]);
  igual.deepEqual(nota({ op: "lancamento.excluir", alvo: "sumiu", era: { descricao: "Gás", valor: 90, vencimento: "2026-12-01" } }), ["Excluiu | Conta | Gás | Valor: R$ 90,00; Vencimento: 01/12/2026"]);
  igual.deepEqual(nota({ op: "caixa", faz: "mexer", caixa: Object.assign({}, caixa) }), ["Sangria | Caixa | Balcão | Valor: R$ 50,00; Motivo: Troco"]);
  igual.deepEqual(nota({ op: "caixa", faz: "fechar", caixa: Object.assign({}, fechado) }), ["Fechou | Caixa | Balcão | Devia haver: R$ 100,00; Contado: R$ 90,00; Diferença: -R$ 10,00"]);
  igual.deepEqual(nota({ op: "formas", lista: R.FORMAS_PADRAO, de: R.FORMAS_PADRAO.slice(0, 5) }), ["Mudou | Ajustes | Formas de pagamento | Fiado: Fiado, 30 dias"]);
});

test("a chave e o código nunca aparecem no histórico", () => {
  const segredo = "f".repeat(64), acesso = { sal: "salsalsal", voltas: 0, prova: "e".repeat(64), trocar: true, rec: { sal: "s", prova: "d".repeat(64) } };
  const tudo = JSON.stringify([{ op: "usuario", alvo: "u9", campos: { nome: "X", login: "x" }, acesso, k: segredo }, { op: "usuario.senha", alvo: "u2", acesso, k: segredo, kr: segredo }].map((op) => ACESSO.notar(op, mundo())));
  igual.ok(!/ffff|eeee|dddd|salsal/.test(tudo));
});
