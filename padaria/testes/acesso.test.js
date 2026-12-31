/* Quem pode o quê e o que fica no histórico. O mesmo trecho roda no aparelho e na planilha. */
"use strict";
const test = require("node:test"), igual = require("node:assert/strict"), { comum } = require("./versao.js");
["util", "regras"].forEach((m) => require("../assets/" + m + ".js"));
const { regras: R } = globalThis.Padaria, { ACESSO } = R;

test("o trecho comum é idêntico no aplicativo e na planilha (senão, rode node testes/versao.js)", () => { igual.equal(comum("assets/regras.js"), comum("planilha/Codigo.gs")); });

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
const caixa = { id: "c1", aparelho: "Balcão", aparelhoId: "a1", operador: "Ana", abertura: "2026-12-10T06:00:00", fundo: 100, movs: [{ id: "g1", tipo: "Sangria", valor: 50, data: "2026-12-10T09:00:00", motivo: "Troco" }], fechamento: "" };
const fechado = Object.assign({}, caixa, { id: "c2", fechamento: "2026-12-09T20:00:00", fechou: "Ana", contado: 90, esperado: 100, diferenca: -10 });
const carlos = { id: "u1", nome: "Carlos", login: "carlos", perfil: "Administrador", ativo: true }, ana = { id: "u2", nome: "Ana", login: "ana", perfil: "Usuário", ativo: true };
const rafael = { id: "u3", nome: "Rafael", login: "rafael", perfil: "Usuário", ativo: true, sangria: true, horarios: [{ de: "", dias: ["", "06:00-15:00/60", "06:00-15:00/60", "06:00-15:00/60", "06:00-15:00/60", "06:00-15:00/60", ""] }], dias: { "2026-12-12": "Falta" } }, davi = { id: "u4", nome: "Davi", perfil: "Sem acesso", ativo: true };
const venda = { id: "v9", numero: "A-0009", total: 30, operador: "Rafael", situacao: "ok", itens: [] };
const mundo = (op) => {
  const achar = (l) => (id) => l.find((x) => x.id === id);
  return Object.assign({ produto: achar([pao]), conta: achar([conta, fiado, quitado]), caixa: achar([caixa, fechado]), venda: achar([venda]), usuario: achar([carlos, ana, rafael, davi]), config: Object.assign({}, R.CONFIG_PADRAO, { nome: "Padaria do Zé" }),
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
    "abrir o caixa": { op: "caixa", caixa: { id: "c9", aparelhoId: "a1", movs: [] } },
    "abrir o caixa de outro aparelho": { op: "caixa", caixa: { id: "c9", aparelhoId: "a2", movs: [] } },
    "pôr dinheiro na gaveta": { op: "caixa.mov", alvo: "c1", mov: { id: "g9", tipo: "Suprimento", valor: 10, data: "2026-12-10T10:00:00" } },
    "fechar o caixa": { op: "caixa.fechar", alvo: "c1", fim: { fechamento: "2026-12-10T20:00:00", contado: 1 } },
    "vender fiado": novo({ tipo: "Entrada", origem: "fiado:v1" }),
    "receber fiado": muda(fiado, { pago: true, pagoEm: "2026-12-11" }),
    "receber parte do fiado": muda(fiado, { valor: 10 }),
    "trocar a própria senha": { op: "usuario.senha", alvo: "u2", acesso: {} },
  };
  /* tirar dinheiro da gaveta é de quem administra e de quem foi autorizado, sempre com a senha de quem tira */
  const retirar = {
    "sangria": { op: "caixa.mov", alvo: "c1", mov: { id: "g9", tipo: "Sangria", valor: 10, data: "2026-12-10T10:00:00" } },
    "pagar despesa miúda com a gaveta": novo({ pago: true, caixa: "c1" }),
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
    "mudar a escala": { op: "escala", alvo: "u2", dias: { "2026-12-10": "Folga" } },
    "autorizar a própria sangria": { op: "usuario", alvo: "u2", campos: { sangria: true } },
    "ajustes": { op: "config", campos: { nome: "X" } },
    "formas de pagamento": { op: "formas", lista: [] },
    "criar usuário": { op: "usuario", alvo: "u9", campos: { nome: "X", perfil: "Administrador" } },
    "virar administrador": { op: "usuario", alvo: "u2", campos: { perfil: "Administrador" } },
    "trocar a senha de outra pessoa": { op: "usuario.senha", alvo: "u1", acesso: {} },
    "enviar dados": { op: "importar" },
  };
  Object.keys(sim).forEach((k) => { igual.ok(pode(sim[k], ana), k); igual.ok(pode(sim[k], carlos), k); });
  Object.keys(retirar).forEach((k) => {
    igual.match(ACESSO.permitido(retirar[k], ana, null, mundo()), /pede a senha de quem pode fazer sangria/, k);
    igual.deepEqual([pode(retirar[k], rafael), pode(retirar[k], carlos), pode(retirar[k], ana, carlos), pode(retirar[k], ana, rafael)], [true, true, true, false], k); // só um administrador autoriza por outra pessoa
  });
  igual.deepEqual([carlos, ana, rafael, davi, Object.assign({}, davi, { sangria: true }), Object.assign({}, rafael, { ativo: false }), null].map((u) => [ACESSO.entra(u), ACESSO.retira(u)]), [[true, true], [true, false], [true, true], [false, false], [false, false], [false, false], [false, false]]);
  Object.keys(nao).forEach((k) => { igual.ok(!pode(nao[k], ana), k); igual.ok(pode(nao[k], carlos), k + " (administrador)"); igual.ok(pode(nao[k], ana, carlos), k + " (liberado)"); igual.ok(!pode(nao[k], ana, rafael), k + " (quem só faz sangria não libera)"); igual.ok(pode(nao[k], null), k + " (sem usuários)"); });
});

test("o que nem administrador faz: abrir ou fechar o mesmo caixa duas vezes e ficar sem administrador", () => {
  const fim = { fechamento: fechado.fechamento, contado: 90 }, motivo = (op) => ACESSO.permitido(op, carlos, null, mundo());
  igual.match(motivo({ op: "caixa.fechar", alvo: "c2", fim: { fechamento: "2026-12-09T20:01:00", contado: 90 } }), /já foi fechado por Ana, em 09\/12\/2026/);
  igual.match(motivo({ op: "caixa.fechar", alvo: "c2", fim: Object.assign({}, fim, { contado: 100 }) }), /já foi fechado por Ana/);
  igual.ok(pode({ op: "caixa.fechar", alvo: "c2", fim }, ana)); // a mesma informação reenviada
  igual.match(motivo({ op: "caixa", caixa: Object.assign({}, caixa, { fundo: 10 }) }), /já foi aberto, em 10\/12\/2026/);
  igual.ok(pode({ op: "caixa", caixa: Object.assign({}, caixa) }, ana));
  ["caixa.mov", "caixa.fechar"].forEach((op) => igual.match(motivo({ op, alvo: "sumiu", mov: {}, fim: {} }), /não está na lista/));
  igual.match(ACESSO.permitido({ op: "usuario", alvo: "u1", campos: { perfil: "Sem acesso" } }, carlos, null, mundo()), /pelo menos um administrador/);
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
    [{ op: "caixa", caixa: { id: "c9", aparelho: "Balcão", fundo: 150, movs: [] } }, "Abriu | Caixa | Balcão | Começou com: R$ 150,00"],
    [{ op: "caixa", caixa: { id: "c9", aparelho: "Balcão", fundo: 150, havia: 150, movs: [] } }, "Abriu | Caixa | Balcão | Começou com: R$ 150,00"],
    [{ op: "caixa", caixa: { id: "c9", aparelho: "Balcão", fundo: 140, havia: 150, movs: [] } }, "Abriu | Caixa | Balcão | Começou com: R$ 140,00; Tinha ficado: R$ 150,00"],
    [{ op: "caixa.mov", alvo: "c1", mov: { id: "g9", tipo: "Suprimento", valor: 40, motivo: "Moedas" } }, "Suprimento | Caixa | Balcão | Valor: R$ 40,00; Motivo: Moedas"],
    [{ op: "caixa.mov", alvo: "c1", mov: { id: "g9", tipo: "Sangria", valor: 40, motivo: "Cofre", acesso: "Ana" } }, "Sangria | Caixa | Balcão | Valor: R$ 40,00; Motivo: Cofre; No acesso de: Ana"],
    [{ op: "caixa.mov", alvo: "c2", mov: { id: "g9", tipo: "Sangria", valor: 40, data: "2026-12-09T20:05:00" } }, "Sangria | Caixa | Balcão | Valor: R$ 40,00; Depois do fechamento: sim"],
    [{ op: "caixa.fechar", alvo: "c1", fim: { fechamento: "2026-12-10T20:00:00", contado: 95, esperado: 100, diferenca: -5 } }, "Fechou | Caixa | Balcão | Começou com: R$ 100,00; Devia ter: R$ 100,00; Terminou com: R$ 95,00; Diferença: -R$ 5,00"],
    [{ op: "config", campos: { nome: "Padaria do Zé", telefone: "(71) 3333-0000", logo: "x".repeat(4096) } }, "Mudou | Ajustes |  | Telefone: (71) 3333-0000; Logo: imagem de 3 KB"],
    [{ op: "formas", lista: R.FORMAS_PADRAO.slice(1).map((f) => (f.nome === "Débito" ? Object.assign({}, f, { taxa: 1.99 }) : f)) }, "Mudou | Ajustes | Formas de pagamento | Débito: Cartão, 1 dia → Cartão, taxa de 1,99%, 1 dia; Dinheiro: Dinheiro, na hora → excluída"],
    [{ op: "categorias", lista: R.CATEGORIAS_PADRAO.slice().reverse() }, "Mudou | Ajustes | Categorias | Ordem: mudou"],
    [{ op: "usuario", alvo: "u9", campos: { nome: "Rafael", login: "rafael", perfil: "Usuário", ativo: true } }, "Criou | Funcionário | Rafael | Usuário: rafael; Acesso: Usuário"],
    [{ op: "usuario", alvo: "u9", campos: { nome: "Davi", funcao: "Padeiro", perfil: "Sem acesso", ativo: true, horarios: [{ de: "", dias: ["", "03:00-12:00/60", "03:00-12:00/60", "03:00-12:00/60", "", "03:00-12:00/60", "03:00-09:00/15"] }] } },
      "Criou | Funcionário | Davi | Função: Padeiro; Acesso: Sem acesso; Horário: seg a qua, sex 03:00 às 12:00, com 1h de intervalo; sáb 03:00 às 09:00, com 15 min de intervalo"],
    [{ op: "usuario", alvo: "u2", campos: { perfil: "Administrador" } }, "Mudou | Funcionário | Ana | Acesso: Usuário → Administrador"],
    [{ op: "usuario", alvo: "u2", campos: { sangria: true } }, "Mudou | Funcionário | Ana | Faz sangria: Não → Sim"],
    [{ op: "escala", alvo: "u3", dias: { "2026-12-14": "Férias", "2026-12-15": "Férias", "2026-12-16": "Férias", "2026-12-18": "08:00-17:00/60", "2026-12-19": "Folga" } }, "Mudou | Escala | Rafael | 14/12/2026 a 16/12/2026: 06:00 às 15:00 → Férias; 18/12/2026: 06:00 às 15:00 → 08:00 às 17:00"], // sábado já era folga
    [{ op: "escala", alvo: "u3", dias: { "2026-12-12": "", "2026-12-14": "06:00-15:00/30" } }, "Mudou | Escala | Rafael | 12/12/2026: Falta → Folga; 14/12/2026: 06:00 às 15:00, com 1h de intervalo → 06:00 às 15:00, com 30 min de intervalo"],
    [{ op: "usuario.senha", alvo: "u2", acesso: { trocar: true } }, "Deu código novo | Funcionário | Ana | "],
    [{ op: "usuario.senha", alvo: "u2", acesso: {}, k: "segredo" }, "Trocou a senha | Funcionário | Ana | "],
    [{ op: "usuario.chave", alvo: "u2", k: "segredo" }, undefined],
  ];
  casos.forEach(([op, espera]) => { igual.equal(nota(op)[0], espera, op.op); igual.ok(nota(op).length < 2); });
});

test("gravação refeita depois de uma queda registra a mudança de verdade", () => {
  igual.deepEqual(nota({ op: "produto", alvo: "p1", campos: { preco: 0.8 }, de: { nome: "Pão francês", preco: 0.7 } }), ["Mudou | Produto | Pão francês | Preço: R$ 0,70 → R$ 0,80"]);
  igual.deepEqual(nota({ op: "produto", novo: true, alvo: "p1", campos: { nome: "Pão francês", preco: 0.8, unidade: "un" } }), ["Criou | Produto | Pão francês | Preço: R$ 0,80; Unidade: un"]);
  igual.deepEqual(nota({ op: "lancamento.excluir", alvo: "sumiu", era: { descricao: "Gás", valor: 90, vencimento: "2026-12-01" } }), ["Excluiu | Conta | Gás | Valor: R$ 90,00; Vencimento: 01/12/2026"]);
  igual.deepEqual(nota({ op: "caixa", caixa: Object.assign({}, caixa) }), ["Abriu | Caixa | Balcão | Começou com: R$ 100,00"]);
  igual.deepEqual(nota({ op: "caixa.mov", alvo: "c1", mov: caixa.movs[0] }), ["Sangria | Caixa | Balcão | Valor: R$ 50,00; Motivo: Troco"]);
  igual.deepEqual(nota({ op: "caixa.fechar", alvo: "c2", fim: { fechamento: fechado.fechamento, contado: 90, esperado: 100, diferenca: -10 } }), ["Fechou | Caixa | Balcão | Começou com: R$ 100,00; Devia ter: R$ 100,00; Terminou com: R$ 90,00; Diferença: -R$ 10,00"]);
  igual.deepEqual(nota({ op: "escala", alvo: "u3", dias: { "2026-12-12": "Falta" }, de: { "2026-12-12": "" } }), ["Mudou | Escala | Rafael | 12/12/2026: Folga → Falta"]);
  igual.deepEqual(nota({ op: "formas", lista: R.FORMAS_PADRAO, de: R.FORMAS_PADRAO.slice(0, 5) }), ["Mudou | Ajustes | Formas de pagamento | Fiado: Fiado, 30 dias"]);
});

test("a chave e o código nunca aparecem no histórico", () => {
  const segredo = "f".repeat(64), acesso = { sal: "salsalsal", voltas: 0, prova: "e".repeat(64), trocar: true, rec: { sal: "s", prova: "d".repeat(64) } };
  const tudo = JSON.stringify([{ op: "usuario", alvo: "u9", campos: { nome: "X", login: "x" }, acesso, k: segredo }, { op: "usuario.senha", alvo: "u2", acesso, k: segredo, kr: segredo }].map((op) => ACESSO.notar(op, mundo())));
  igual.ok(!/ffff|eeee|dddd|salsal/.test(tudo));
});
