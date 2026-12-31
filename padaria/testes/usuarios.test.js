/* A planilha conferindo quem fez: assinatura, perfil, troca de senha, recuperação e histórico */
"use strict";
const test = require("node:test"), igual = require("node:assert/strict");
["util", "regras", "senha"].forEach((m) => require("../assets/" + m + ".js"));
const { regras: R, senha: S } = globalThis.Padaria, { ACESSO } = R;
const { criarPlanilha } = require("./planilha-simulada.js");

const CHAVE = "chave-de-teste", AGORA = "2026-12-10T12:00:00";
let n = 0;
/* 10/12/2026 ao meio-dia em São Paulo, e o relógio anda quando o teste manda */
function mundo() {
  const m = { t: Date.parse("2026-12-10T15:00:00Z") };
  m.s = criarPlanilha({ relogio: () => m.t });
  m.s.instalar();
  m.pedir = (ops, extra) => m.s.enviar(Object.assign({ chave: CHAVE, aparelho: { id: "a1", nome: "Balcão" }, ops: ops || [], cursor: 0 }, extra));
  m.historico = () => m.s.linhas("Alterações").map((l) => [l.Quem, l["Ação"], l["O que"], l.Qual, l.Detalhe, l["Autorizado por"]]);
  m.usuario = (id) => m.pedir().tabelas.usuarios.dados.find((u) => u.id === id);
  return m;
}
const pessoa = async (id, nome, perfil, senha) => { const { acesso, k } = await S.nova(senha || nome + "-123", 50); return { id, nome, login: nome.toLowerCase(), perfil, acesso, k }; };
/* como o aparelho manda: texto, quem, assinatura e, se houver, a do administrador que liberou */
function assinada(quem, op, liberou, extra) {
  const o = Object.assign({ id: "op" + ++n, em: AGORA, quem: quem ? quem.id : "" }, op), t = JSON.stringify(o);
  const r = { id: o.id, t };
  if (quem) { r.q = quem.id; r.s = S.assinar(quem.k, t); }
  if (liberou) r.a = { q: liberou.id, s: S.assinar(liberou.k, t) };
  return Object.assign(r, extra);
}
const criar = (u, extra) => Object.assign({ op: "usuario", novo: true, alvo: u.id, campos: { nome: u.nome, login: u.login, perfil: u.perfil, ativo: true }, acesso: u.acesso, k: u.k }, extra);
const produto = (id, campos, extra) => Object.assign({ op: "produto", alvo: id, campos }, extra);
const venda = (id, extra) => { const itens = [{ p: "p1", nome: "Pão", un: "un", preco: 1, custo: 0.4, qtd: 3 }]; return R.montarVenda(Object.assign({ id, numero: "A-" + id, data: AGORA, itens, pagamentos: [{ forma: "Pix", tipo: "Pix", valor: 3, taxa: 0, recebe: "2026-12-10" }] }, extra)); };

/* Carlos administra; Ana atende */
async function equipe() {
  const m = mundo();
  m.carlos = await pessoa("u1", "Carlos", ACESSO.ADMIN);
  m.ana = await pessoa("u2", "Ana", ACESSO.USUARIO);
  igual.deepEqual(m.pedir([assinada(m.carlos, criar(m.carlos)), assinada(m.carlos, criar(m.ana)), assinada(m.carlos, produto("p1", { codigo: "1", nome: "Pão", preco: 1, custo: 0.4 }, { novo: true }))]).recusadas, []);
  return m;
}

test("o primeiro usuário nasce administrador, e a partir daí nada entra sem assinatura", async () => {
  const m = mundo(), carlos = await pessoa("u1", "Carlos", ACESSO.ADMIN), ana = await pessoa("u2", "Ana", ACESSO.USUARIO);
  igual.match(m.pedir([criar(ana, { id: "x1" })]).recusadas[0].motivo, /precisa ser administrador/);
  igual.deepEqual(m.pedir([produto("p1", { nome: "Pão", preco: 1 }, { id: "x2" })]).recusadas, []); // antes de haver usuário, passa
  igual.deepEqual(m.pedir([criar(carlos, { id: "x3", quem: "u1" })]).recusadas, []);
  const r = m.pedir([produto("p1", { preco: 2 }, { id: "x4" }), criar(ana, { id: "x5" })]);
  igual.equal(r.recusadas.length, 2);
  igual.match(r.recusadas[0].motivo, /antes de haver usuários/);
  igual.equal(m.s.linhas("Produtos")[0]["Preço"], 1);
  igual.deepEqual(m.s.linhas("Funcionários").map((l) => [l.Nome, l["Usuário"], l.Acesso, l.Ativo]), [["Carlos", "carlos", "Administrador", "Sim"]]);
  /* a chave não sai da planilha */
  const txt = JSON.stringify(m.pedir());
  igual.ok(!txt.includes(carlos.k));
  igual.deepEqual(m.usuario("u1"), { id: "u1", nome: "Carlos", funcao: "", telefone: "", admissao: "", login: "carlos", perfil: "Administrador", sangria: false, ativo: true, horarios: [], dias: {}, acesso: carlos.acesso, temChave: true });
  igual.deepEqual(m.historico(), [["", "Criou", "Produto", "Pão", "Preço: R$ 1,00", ""], ["Carlos", "Criou", "Funcionário", "Carlos", "Usuário: carlos; Acesso: Administrador", ""]]);
});

test("cada um assina o que faz, e a venda leva o nome de quem assinou", async () => {
  const m = await equipe();
  igual.deepEqual(m.pedir([assinada(m.ana, { op: "venda", venda: venda("v1", { operador: "Outra pessoa", quem: "u1" }) })]).recusadas, []);
  const v = m.pedir().vendas[0];
  igual.deepEqual([v.operador, v.quem], ["Ana", "u2"]);
  igual.equal(m.s.linhas("Vendas")[0].Operador, "Ana");
  /* texto mexido no caminho, assinatura de outra pessoa, assinatura inventada */
  const boa = assinada(m.ana, { op: "venda", venda: venda("v2") });
  const r = m.pedir([Object.assign({}, boa, { t: boa.t.replace('"total":3', '"total":1') }), Object.assign(assinada(m.ana, { op: "venda", venda: venda("v3") }), { q: "u1" }), Object.assign(assinada(m.ana, { op: "venda", venda: venda("v4") }), { s: "0".repeat(64) })]);
  igual.equal(r.recusadas.length, 3);
  igual.equal(m.s.linhas("Vendas").length, 1);
});

test("usuário não muda preço; com a liberação do administrador, muda, e os dois ficam registrados", async () => {
  const m = await equipe();
  const r = m.pedir([assinada(m.ana, produto("p1", { preco: 0.5 }))]);
  igual.match(r.recusadas[0].motivo, /Só um administrador/);
  igual.match(m.pedir([assinada(m.ana, produto("p1", { preco: 0.5 }), m.ana)]).recusadas[0].motivo, /não é mais administrador/); // liberar a si não vale
  igual.deepEqual(m.pedir([assinada(m.ana, produto("p1", { preco: 0.9 }), m.carlos)]).recusadas, []);
  igual.equal(m.s.linhas("Produtos")[0]["Preço"], 0.9);
  igual.deepEqual(m.historico().pop(), ["Ana", "Mudou", "Produto", "Pão", "Preço: R$ 1,00 → R$ 0,90", "Carlos"]);
  /* desconto liberado e cancelamento */
  m.pedir([assinada(m.ana, { op: "venda", venda: venda("v1", { liberada: true, desconto: 0 }) }, m.carlos)]);
  igual.equal(m.s.linhas("Vendas")[0]["Observação"], "Desconto abaixo da margem, liberado por Carlos");
  igual.equal(m.pedir([assinada(m.ana, { op: "cancelar", venda: "v1", data: AGORA, motivo: "Troca" })]).recusadas.length, 1);
  igual.deepEqual(m.pedir([assinada(m.ana, { op: "cancelar", venda: "v1", data: AGORA, motivo: "Troca" }, m.carlos)]).recusadas, []);
  igual.deepEqual(m.pedir().vendas[0].cancelada, { data: AGORA, motivo: "Troca", operador: "Ana", liberou: "Carlos" });
  igual.deepEqual(m.historico().pop(), ["Ana", "Cancelou", "Venda", "A-v1", "Total: R$ 3,00; Vendida por: Ana; Motivo: Troca", "Carlos"]);
});

test("senha trocada: a antiga ainda entrega o que ficou no aparelho sem internet, por três dias", async () => {
  const m = await equipe(), nova = await S.nova("Outra-senha", 50), antiga = Object.assign({}, m.ana);
  igual.deepEqual(m.pedir([assinada(m.ana, { op: "usuario.senha", alvo: "u2", acesso: nova.acesso, k: nova.k })]).recusadas, []);
  m.ana.k = nova.k;
  igual.deepEqual(m.usuario("u2").acesso, nova.acesso);
  const vende = (quem, id, em) => m.pedir([assinada(quem, { op: "venda", venda: venda(id), em })]).recusadas.length === 0;
  igual.ok(vende(m.ana, "v1", AGORA));
  igual.ok(vende(antiga, "v2", "2026-12-12T18:00:00"));
  igual.ok(!vende(antiga, "v3", "2026-12-14T18:00:00"));
  m.t += 20 * 864e5; // vinte dias depois, nem com data antiga
  igual.ok(!vende(antiga, "v4", AGORA));
  igual.ok(vende(m.ana, "v5", AGORA));
});

test("senha antiga só entrega o trabalho do balcão: não retoma a conta, não muda preço nem dá acesso a ninguém", async () => {
  const m = await equipe(), nova = await S.nova("Carlos-novo", 50), roubo = await S.nova("do-intruso", 50), hoje = Object.assign({}, m.carlos, { k: nova.k });
  m.pedir([assinada(m.ana, { op: "venda", venda: venda("v0") })]);
  igual.deepEqual(m.pedir([assinada(m.carlos, { op: "usuario.senha", alvo: "u1", acesso: nova.acesso, k: nova.k })]).recusadas, []);
  m.t += 3600e3;
  const tenta = (quem, op, lib) => { const r = m.pedir([assinada(quem, Object.assign({ em: "2026-12-10T12:30:00" }, op), lib)]).recusadas; return r.length ? r[0].motivo : "entrou"; }, mudou = /A senha de Carlos mudou/;
  igual.match(tenta(m.carlos, { op: "usuario.senha", alvo: "u1", acesso: roubo.acesso, k: roubo.k }), mudou);
  igual.match(tenta(m.carlos, { op: "usuario.senha", so: "rec", alvo: "u1", acesso: Object.assign({ rec: { sal: roubo.acesso.sal, prova: roubo.acesso.prova } }, m.carlos.acesso), k: m.carlos.k }), mudou);
  igual.match(tenta(m.carlos, criar(await pessoa("u9", "Intruso", ACESSO.ADMIN))), mudou);
  igual.match(tenta(m.carlos, produto("p1", { preco: 9 })), mudou);
  igual.match(tenta(m.ana, produto("p1", { preco: 9 }), m.carlos), mudou); // nem emprestando a antiga como autorização
  igual.deepEqual(m.usuario("u1").acesso, nova.acesso);
  /* o balcão que estava sem internet entrega tudo, até o que ele autorizou lá */
  igual.equal(tenta(m.carlos, { op: "venda", venda: venda("v1") }), "entrou");
  igual.equal(tenta(m.ana, { op: "cancelar", venda: "v0", data: AGORA, motivo: "Troca" }, m.carlos), "entrou");
  /* e o que ficou recusado entra quando um administrador responde por ele, com a senha de hoje */
  igual.equal(tenta(m.carlos, produto("p1", { preco: 1.1 }), hoje), "entrou");
  igual.equal(tenta(hoje, produto("p1", { preco: 1.2 })), "entrou");
});

test("administrador que saiu não volta atrasando o relógio do aparelho", async () => {
  const m = await equipe(), bia = await pessoa("u3", "Bia", ACESSO.ADMIN);
  m.pedir([assinada(m.carlos, criar(bia)), assinada(m.ana, { op: "venda", venda: venda("v0") })]);
  igual.deepEqual(m.pedir([assinada(m.carlos, { op: "usuario", alvo: "u3", campos: { ativo: false } })]).recusadas, []);
  m.t += 2 * 864e5;
  const tenta = (op) => { const r = m.pedir([assinada(bia, op)]).recusadas; return r.length ? r[0].motivo : "entrou"; }, fora = /Bia não tem mais acesso/; // assinada() data tudo de antes da saída
  igual.match(tenta(criar(await pessoa("u9", "Intruso", ACESSO.ADMIN))), fora);
  igual.match(tenta({ op: "usuario", alvo: "u3", campos: { ativo: true } }), fora);
  igual.match(tenta(produto("p1", { preco: 0.01 })), fora);
  igual.match(tenta({ op: "cancelar", venda: "v0", data: AGORA, motivo: "x" }), fora);
  igual.match(tenta({ op: "estoque", tipo: "Contagem", data: AGORA, linhas: [{ id: "m1", p: "p1", contado: 0 }] }), fora);
  igual.equal(tenta({ op: "venda", venda: venda("v1") }), "entrou"); // vendeu antes de sair, e só chegou agora
  igual.equal(tenta({ op: "estoque", tipo: "Perda", data: AGORA, linhas: [{ id: "m2", p: "p1", qtd: 2 }] }), "entrou");
  igual.equal(tenta({ op: "venda", venda: venda("v2", { desconto: 2.9 }) }), "entrou");
  igual.deepEqual(m.historico().pop().slice(0, 4), ["Bia", "Vendeu abaixo da margem", "Venda", "A-v2"]);
  igual.deepEqual([m.usuario("u3").ativo, m.usuario("u9")], [false, undefined]);
});

test("código dado pelo administrador derruba a senha na hora, e vira senha própria no primeiro acesso", async () => {
  const m = await equipe(), codigo = S.codigo(8), c = await S.nova(codigo, 0), antiga = Object.assign({}, m.ana);
  c.acesso.trocar = true;
  igual.equal(m.pedir([assinada(m.ana, { op: "usuario.senha", alvo: "u1", acesso: c.acesso, k: c.k })]).recusadas.length, 1); // Ana não troca a do Carlos
  igual.deepEqual(m.pedir([assinada(m.carlos, { op: "usuario.senha", alvo: "u2", acesso: c.acesso, k: c.k })]).recusadas, []);
  igual.equal(m.usuario("u2").acesso.trocar, true);
  igual.equal(m.pedir([assinada(antiga, { op: "venda", venda: venda("v1"), em: "2026-12-10T12:00:01" })]).recusadas.length, 1);
  igual.equal(m.pedir([assinada(antiga, { op: "venda", venda: venda("v2"), em: "2026-12-10T11:00:00" })]).recusadas.length, 0); // feita antes, chegou depois
  const k = await S.conferir(S.limparCodigo(S.mostrarCodigo(codigo)), m.usuario("u2").acesso), nova = await S.nova("Senha da Ana", 50);
  igual.deepEqual(m.pedir([assinada({ id: "u2", k }, { op: "usuario.senha", alvo: "u2", acesso: nova.acesso, k: nova.k })]).recusadas, []);
  igual.equal(m.usuario("u2").acesso.trocar, undefined);
  igual.deepEqual(m.historico().slice(-2).map((l) => l.slice(0, 4)), [["Carlos", "Deu código novo", "Funcionário", "Ana"], ["Ana", "Trocou a senha", "Funcionário", "Ana"]]);
});

test("quem sai da equipe perde o acesso, mas o que já tinha vendido entra", async () => {
  const m = await equipe();
  igual.deepEqual(m.pedir([assinada(m.carlos, { op: "usuario", alvo: "u2", campos: { ativo: false } })]).recusadas, []);
  const vende = (id, em, lib) => m.pedir([assinada(m.ana, { op: "venda", venda: venda(id), em }, lib)]).recusadas;
  igual.deepEqual(vende("v1", "2026-12-10T10:00:00"), []);
  igual.match(vende("v2", "2026-12-10T12:30:00")[0].motivo, /Ana não tem mais acesso/);
  igual.deepEqual(vende("v3", "2026-12-10T12:30:00", m.carlos), []); // o administrador aceita o registro atrasado
  /* o último administrador não sai */
  igual.match(m.pedir([assinada(m.carlos, { op: "usuario", alvo: "u1", campos: { ativo: false } })]).recusadas[0].motivo, /pelo menos um administrador/);
  igual.deepEqual(m.pedir([assinada(m.carlos, { op: "usuario", alvo: "u2", campos: { ativo: true, perfil: ACESSO.ADMIN } })]).recusadas, []);
  igual.deepEqual(vende("v4", "2026-12-10T13:30:00"), []);
  igual.deepEqual(m.pedir([assinada(m.carlos, { op: "usuario", alvo: "u1", campos: { perfil: ACESSO.USUARIO } })]).recusadas, []); // agora há outro
  igual.equal(m.pedir([assinada(m.carlos, produto("p1", { preco: 5 }))]).recusadas.length, 1);
});

test("código de recuperação devolve o acesso ao administrador uma vez só", async () => {
  const m = mundo(), carlos = await pessoa("u1", "Carlos", ACESSO.ADMIN), codigo = S.codigo(12), rec = await S.nova(codigo, 0);
  carlos.acesso.rec = { sal: rec.acesso.sal, prova: rec.acesso.prova };
  m.pedir([criar(carlos, { id: "x1", quem: "u1" })]);
  const pub = m.usuario("u1").acesso.rec, kr = await S.derivar(codigo, { sal: pub.sal, voltas: 0 });
  igual.equal(S.prova(kr), pub.prova);
  const nova = await S.nova("Senha nova", 50), rec2 = await S.nova(S.codigo(12), 0);
  nova.acesso.rec = { sal: rec2.acesso.sal, prova: rec2.acesso.prova };
  const op = (x) => ({ id: "r" + ++n, op: "usuario.senha", quem: "u1", alvo: "u1", em: AGORA, acesso: nova.acesso, k: nova.k, kr: x });
  igual.match(m.pedir([op("0".repeat(64))]).recusadas[0].motivo, /não confere/);
  igual.deepEqual(m.pedir([op(kr)]).recusadas, []);
  igual.deepEqual(m.pedir([assinada({ id: "u1", k: nova.k }, produto("p1", { nome: "Pão", preco: 1 }))]).recusadas, []);
  igual.equal(m.pedir([op(kr)]).recusadas.length, 1); // o código usado não serve de novo
  igual.deepEqual(m.historico()[1], ["Carlos", "Recuperou o acesso", "Funcionário", "Carlos", "", ""]);
});

test("código de recuperação antigo morre quando outra pessoa redefine a senha, e segue valendo quando é a própria", async () => {
  const m = await equipe(), papel = S.codigo(12), r = await S.nova(papel, 0), rec = { sal: r.acesso.sal, prova: r.acesso.prova }, bia = await pessoa("u3", "Bia", ACESSO.ADMIN);
  const kr = await S.derivar(papel, { sal: rec.sal, voltas: 0 }), dele = async () => { const x = await S.nova("do-intruso", 50); return m.pedir([{ id: "r" + ++n, op: "usuario.senha", quem: "u1", alvo: "u1", em: AGORA, acesso: x.acesso, k: x.k, kr }]).recusadas; };
  igual.deepEqual(m.pedir([assinada(m.carlos, criar(bia)), assinada(m.carlos, { op: "usuario.senha", so: "rec", alvo: "u1", acesso: Object.assign({ rec }, m.carlos.acesso), k: m.carlos.k })]).recusadas, []);
  const minha = await S.nova("Carlos-novo", 50);
  igual.deepEqual(m.pedir([assinada(m.carlos, { op: "usuario.senha", alvo: "u1", acesso: minha.acesso, k: minha.k })]).recusadas, []);
  igual.deepEqual(m.usuario("u1").acesso.rec, rec); // trocou a própria senha: o papel guardado ainda serve
  const c = await S.nova(S.codigo(8), 0);
  c.acesso.trocar = true;
  igual.deepEqual(m.pedir([assinada(bia, { op: "usuario.senha", alvo: "u1", acesso: c.acesso, k: c.k })]).recusadas, []);
  igual.equal(m.usuario("u1").acesso.rec, undefined);
  igual.match((await dele())[0].motivo, /não confere/);
  /* o menu da planilha também anula */
  const m2 = await equipe();
  m2.pedir([assinada(m2.carlos, { op: "usuario.senha", so: "rec", alvo: "u1", acesso: Object.assign({ rec }, m2.carlos.acesso), k: m2.carlos.k })]);
  m2.s.script.recuperarAcesso();
  igual.deepEqual([m2.usuario("u1").acesso.trocar, m2.usuario("u1").acesso.rec], [true, undefined]);
});

test("pelo menu da planilha, o dono devolve o acesso mesmo sem código nenhum", async () => {
  const m = await equipe();
  m.s.script.recuperarAcesso();
  const aviso = m.s.avisos.at(-1), codigo = /\n\n([0-9A-Z-]{14})\n\n/.exec(aviso)[1];
  igual.match(aviso, /usuário "carlos"/);
  const u = m.usuario("u1"), k = await S.conferir(S.limparCodigo(codigo), u.acesso);
  igual.ok(k);
  igual.equal(u.acesso.trocar, true);
  /* o que o balcão fez antes da troca entra; mudar preço já pede a senha nova */
  igual.deepEqual(m.pedir([assinada(m.carlos, { op: "venda", venda: venda("v1") })]).recusadas, []);
  igual.match(m.pedir([assinada(m.carlos, produto("p1", { preco: 3 }))]).recusadas[0].motivo, /A senha de Carlos mudou/);
  m.t += 60000;
  igual.equal(m.pedir([assinada(m.carlos, produto("p1", { preco: 4 }), null, {}), assinada(m.carlos, produto("p1", { preco: 4 }), null, {})].slice(0, 1).map((x) => Object.assign(x, assinada(m.carlos, produto("p1", { preco: 4 }, { em: "2026-12-10T12:01:00" }))))).recusadas.length, 1);
  igual.deepEqual(m.pedir([assinada({ id: "u1", k }, produto("p1", { preco: 4 }))]).recusadas, []);
  igual.deepEqual(m.historico().filter((l) => l[1] === "Deu código novo").map((l) => l.slice(0, 4)), [["Planilha", "Deu código novo", "Funcionário", "Carlos"]]);
  /* dois administradores: pergunta de quem é; cancelar não muda nada */
  m.pedir([assinada({ id: "u1", k }, { op: "usuario", alvo: "u2", campos: { perfil: ACESSO.ADMIN } })]);
  m.s.respostas = ["Aná"];
  m.s.script.recuperarAcesso();
  igual.match(m.s.avisos.at(-1), /usuário "ana"/);
  const antes = JSON.stringify(m.usuario("u2"));
  m.s.respostas = [];
  m.s.script.recuperarAcesso();
  igual.equal(JSON.stringify(m.usuario("u2")), antes);
  /* sem ninguém cadastrado, explica o caminho */
  const vazia = mundo();
  vazia.s.script.recuperarAcesso();
  igual.match(vazia.s.avisos.at(-1), /pede para criar o administrador/);
});

test("usuário digitado na planilha aparece no aplicativo à espera do código; perfil e ativo valem o que está lá", async () => {
  const m = await equipe();
  m.s.digitar("Funcionários", 4, { Nome: "Ana Souza" });
  m.s.digitar("Funcionários", 5, { Nome: "João", Acesso: "adm" });
  const us = m.pedir().tabelas.usuarios.dados;
  igual.deepEqual(us.map((u) => [u.nome, u.login, u.perfil, u.ativo, !!u.acesso]), [["Carlos", "carlos", "Administrador", true, true], ["Ana", "ana", "Usuário", true, true], ["Ana Souza", "ana2", "Usuário", true, false], ["João", "joao", "Administrador", true, false]]);
  igual.deepEqual(m.s.linhas("Funcionários").map((l) => [l["Usuário"], l.Acesso, l.Ativo]).slice(2), [["ana2", "Usuário", "Sim"], ["joao", "Administrador", "Sim"]]);
  igual.deepEqual(m.historico().slice(-2), [["Planilha", "Criou", "Funcionário", "Ana Souza", "Usuário: ana2; Acesso: Usuário", ""], ["Planilha", "Criou", "Funcionário", "João", "Usuário: joao; Acesso: Administrador", ""]]);
  /* linha copiada não leva a senha junto */
  m.s.digitar("Funcionários", 6, Object.assign({}, m.s.linhas("Funcionários")[0], { Nome: "Clone" }));
  const clone = m.pedir().tabelas.usuarios.dados.pop();
  igual.deepEqual([clone.login, clone.acesso, clone.temChave], ["carlos2", null, false]);
  /* desligado à mão */
  m.s.digitar("Funcionários", 3, { Ativo: "Não" });
  igual.match(m.pedir([assinada(m.ana, { op: "venda", venda: venda("v1"), em: "2026-12-10T12:00:09" })]).recusadas[0].motivo, /não tem mais acesso/);
  igual.deepEqual(m.historico().pop(), ["Planilha", "Mudou", "Funcionário", "Ana", "Ativo: Sim → Não", ""]);
});

test("nome de usuário não se repete, e chave que não combina com a senha é recusada", async () => {
  const m = await equipe(), outra = await pessoa("u3", "Bia", ACESSO.USUARIO);
  igual.match(m.pedir([assinada(m.carlos, criar(Object.assign({}, outra, { login: "ANA" })))]).recusadas[0].motivo, /Já existe alguém com o usuário "ana"/);
  igual.match(m.pedir([assinada(m.carlos, criar(Object.assign({}, outra, { k: "a".repeat(64) })))]).recusadas[0].motivo, /incompleta/);
  igual.equal(m.s.linhas("Funcionários").length, 2);
  /* criada sem chave (aparelho ainda desligado da planilha): a chave chega quando ela entra */
  igual.deepEqual(m.pedir([assinada(m.carlos, criar(outra, { k: undefined }))]).recusadas, []);
  igual.equal(m.usuario("u3").temChave, false);
  igual.match(m.pedir([assinada(outra, { op: "venda", venda: venda("v1") })]).recusadas[0].motivo, /ainda não tem a senha/);
  igual.equal(m.pedir([{ id: "k1", op: "usuario.chave", alvo: "u3", k: "b".repeat(64) }]).recusadas.length, 1);
  igual.deepEqual(m.pedir([assinada(outra, { op: "usuario.chave", alvo: "u3", k: outra.k }), assinada(outra, { op: "venda", venda: venda("v2") })]).recusadas, []);
  igual.equal(m.usuario("u3").temChave, true);
});

test("mudança feita à mão na planilha entra no histórico com o antes e o depois", async () => {
  const m = await equipe();
  m.pedir([assinada(m.carlos, { op: "lancamento", novo: true, lancamento: { id: "f1", tipo: "Saída", categoria: "Aluguel", descricao: "Aluguel", valor: 2500, vencimento: "2026-12-15", pago: false } }),
    assinada(m.carlos, { op: "estoque", tipo: "Saldo inicial", data: AGORA, linhas: [{ id: "m1", p: "p1", contado: 50 }] })]);
  const ja = m.historico().length;
  m.pedir();
  igual.equal(m.historico().length, ja); // o que o aplicativo mudou não parece digitado
  m.t += 60000;
  m.s.digitar("Produtos", 2, { "Preço": "1,20", Estoque: "80" });
  m.s.digitar("Produtos", 3, { Produto: "Sonho", "Preço": "7" });
  m.s.digitar("Financeiro", 2, { Valor: "2.700,00", "Situação": "Pago" });
  m.s.digitar("Configurações", 2, { Valor: "Padaria Nova" });
  m.s.digitar("Formas de pagamento", 4, { "Taxa %": "1,99" });
  m.pedir();
  const mao = (l) => l.filter((x) => x[0] === "Planilha").map((x) => x.slice(1, 5).join(" | "));
  igual.deepEqual(mao(m.historico()).sort(), ["Acertou o saldo | Estoque | Pão | Estoque: 50 un → 80 un", "Criou | Produto | Sonho | Unidade: un; Preço: R$ 7,00", "Mudou | Ajustes | Formas de pagamento | Débito: Cartão, 1 dia → Cartão, taxa de 1,99%, 1 dia",
    "Mudou | Ajustes |  | Nome da padaria: Padaria Nova", "Mudou | Conta | Aluguel | Valor: R$ 2.500,00 → R$ 2.700,00; Situação: Pendente → Pago; Pago em: 10/12/2026", "Mudou | Produto | Pão | Preço: R$ 1,00 → R$ 1,20"].sort());
  const total = m.historico().length;
  m.pedir(); m.pedir([assinada(m.ana, { op: "venda", venda: venda("v1") })]);
  igual.equal(m.historico().length, total);
  m.s.pasta.getSheetByName("Financeiro").deleteRow(2);
  m.pedir();
  igual.deepEqual(m.historico().pop().slice(0, 5), ["Planilha", "Excluiu", "Conta", "Aluguel", "Categoria: Aluguel; Valor: R$ 2.700,00; Vencimento: 15/12/2026; Situação: Pago"]);
  /* lista colada de uma vez vira uma linha só */
  for (let k = 0; k < 40; k++) m.s.digitar("Produtos", 4 + k, { Produto: "Item " + k, "Preço": "5" });
  m.pedir();
  igual.deepEqual(m.historico().pop().slice(0, 5), ["Planilha", "Criou", "Produto", "40 produtos", "Entre eles: Item 0, Item 1, Item 2, Item 3, Item 4"]);
  igual.equal(m.historico().length, total + 2);
});

test("resposta perdida: o reenvio não desfaz o que outra pessoa mudou nesse meio tempo", async () => {
  const m = await equipe(), a = assinada(m.carlos, produto("p1", { preco: 2 }));
  m.pedir([a]); // chegou, mas o aparelho não ficou sabendo
  m.pedir([assinada(m.carlos, produto("p1", { preco: 3 }))], { aparelho: { id: "a2", nome: "Celular" } });
  const r = m.pedir([Object.assign({ reenvio: true }, a)]);
  igual.deepEqual(r.feitas, [a.id]);
  igual.equal(m.s.linhas("Produtos")[0]["Preço"], 3);
  igual.deepEqual(m.historico().slice(-2).map((l) => l[4]), ["Preço: R$ 1,00 → R$ 2,00", "Preço: R$ 2,00 → R$ 3,00"]);
});

test("registro assinado vale uma vez só: cópia reenviada depois não refaz nada", async () => {
  const m = await equipe(), outro = { aparelho: { id: "a9", nome: "Emprestado" } };
  const usuario = (ativo) => assinada(m.carlos, { op: "usuario", alvo: "u2", campos: { ativo }, de: { nome: "Ana", ativo: !ativo } });
  const preco = (v, de) => assinada(m.carlos, produto("p1", { preco: v }, { de: { nome: "Pão", preco: de } }));
  const compra = assinada(m.carlos, { op: "estoque", tipo: "Compra", data: AGORA, linhas: [{ id: "c1", p: "p1", qtd: 10, custo: 0.4 }] });
  const fiado = assinada(m.carlos, { op: "lancamento", novo: true, lancamento: { id: "f1", tipo: "Entrada", valor: 50, descricao: "Fiado de Rui", origem: "fiado:v1", vencimento: "2026-12-20", pago: false } });
  const volta = usuario(true), barato = preco(0.5, 1), feitos = [usuario(false), volta, barato, compra, fiado];
  igual.deepEqual(m.pedir(feitos).recusadas, []);
  /* depois disso Ana sai, o preço sobe, o fiado é recebido e o movimento continua, com muito mais registros do que a planilha guarda por aparelho */
  igual.deepEqual(m.pedir([usuario(false), preco(3, 0.5), assinada(m.carlos, { op: "lancamento", lancamento: { id: "f1", tipo: "Entrada", valor: 50, descricao: "Fiado de Rui", origem: "fiado:v1", vencimento: "2026-12-20", pago: true, pagoEm: "2026-12-10" } })]).recusadas, []);
  igual.deepEqual(m.pedir(Array.from({ length: 350 }, (_, k) => assinada(m.carlos, { op: "estoque", tipo: "Produção", data: AGORA, linhas: [{ id: "x" + k, p: "p1", qtd: 1 }] }))).recusadas, []);
  const estado = () => [m.usuario("u2").ativo, m.s.linhas("Produtos")[0]["Preço"], m.s.linhas("Produtos")[0].Estoque, m.s.linhas("Financeiro")[0]["Situação"], m.historico().length], antes = estado();
  igual.deepEqual(antes.slice(0, 4), [false, 3, 360, "Pago"]);
  feitos.slice(1).forEach((x) => {
    igual.deepEqual(m.pedir([x], outro).feitas, [x.id]); // para quem só perdeu a resposta, conta como entregue
    igual.deepEqual(estado(), antes, "reenvio de " + x.t);
    igual.match(m.pedir([Object.assign({}, x, { id: "disfarce" + x.id })], outro).recusadas[0].motivo, /identificação/);
    igual.deepEqual(estado(), antes, "reenvio disfarçado de " + x.t);
  });
});

test("venda antiga reenviada não entra de novo, mesmo longe do fim da aba", async () => {
  const m = await equipe(), dia = (k) => "2026-12-0" + (1 + (k % 9)) + "T10:00:00";
  const velha = assinada(m.ana, { op: "venda", venda: venda("v1", { data: "2026-12-08T10:00:00" }), em: "2026-12-08T10:00:00" });
  igual.deepEqual(m.pedir([velha]).recusadas, []);
  igual.deepEqual(m.pedir([assinada(m.carlos, { op: "importar", vendas: Array.from({ length: 2300 }, (_, k) => venda("i" + k, { data: dia(k) })) })]).recusadas, []);
  igual.equal(m.s.linhas("Vendas").length, 2301);
  igual.deepEqual(m.pedir([velha], { aparelho: { id: "a9", nome: "Emprestado" } }).feitas, [velha.id]);
  igual.equal(m.s.linhas("Vendas").length, 2301);
});

test("desconto abaixo da margem que o aparelho não avisou: a planilha refaz a conta e deixa no histórico", async () => {
  const m = await equipe(), p2 = [{ p: "p2", nome: "Leite", un: "un", preco: 5, custo: 4.5, qtd: 2 }];
  igual.deepEqual(m.pedir([assinada(m.carlos, produto("p2", { codigo: "2", nome: "Leite", preco: 5, custo: 4.5 }, { novo: true }))]).recusadas, []);
  const vende = (id, extra, quem, lib) => assinada(quem || m.ana, { op: "venda", venda: venda(id, extra) }, lib), pix = (v) => [{ forma: "Pix", tipo: "Pix", valor: v, taxa: 0, recebe: "2026-12-10" }], antes = m.historico().length;
  const mudas = [vende("v1", { desconto: 1.9, pagamentos: pix(1.1) }), // calou o aviso
    vende("v2", { itens: [{ p: "p1", nome: "Pão", un: "un", preco: 0.3, custo: 0.01, qtd: 3 }], pagamentos: pix(0.9) })]; // inventou preço e custo
  const certas = [vende("v3", { desconto: 0.5, pagamentos: pix(2.5) }), // desconto dentro da margem
    vende("v4", { itens: p2, pagamentos: pix(10) }), // preço do cadastro já abaixo do mínimo: é escolha de quem administra
    vende("v5", { desconto: 1.9, pagamentos: pix(1.1), liberada: true }, m.ana, m.carlos), vende("v6", { desconto: 1.9, pagamentos: pix(1.1), liberada: true }, m.carlos)];
  igual.deepEqual(m.pedir(mudas.concat(certas)).recusadas, []);
  igual.deepEqual(m.pedir(mudas.map((x) => Object.assign({ reenvio: true }, x)), { aparelho: { id: "a9", nome: "Outro" } }).recusadas, []); // reenvio não repete o registro
  igual.deepEqual(m.historico().slice(antes), [["Ana", "Vendeu abaixo da margem", "Venda", "A-v1", "Desconto: R$ 1,90; Total: R$ 1,10; Autorização: não houve", ""], ["Ana", "Vendeu abaixo da margem", "Venda", "A-v2", "Total: R$ 0,90; Autorização: não houve", ""],
    ["Ana", "Vendeu abaixo da margem", "Venda", "A-v5", "Desconto: R$ 1,90; Total: R$ 1,10", "Carlos"], ["Carlos", "Vendeu abaixo da margem", "Venda", "A-v6", "Desconto: R$ 1,90; Total: R$ 1,10", ""]]);
  igual.deepEqual(m.pedir().vendas.filter((v) => v.semAutorizacao).map((v) => v.id), ["v1", "v2"]);
});

test("quantidade e valor negativos não passam: seriam estorno ou acerto de estoque sem autorização", async () => {
  const m = await equipe(), nega = (op) => igual.match(m.pedir([assinada(m.ana, op)]).recusadas[0].motivo, /inválido|incompleto/, JSON.stringify(op).slice(0, 120));
  nega({ op: "estoque", tipo: "Perda", data: AGORA, linhas: [{ id: "m1", p: "p1", qtd: -5 }] });
  nega({ op: "estoque", tipo: "Produção", data: AGORA, linhas: [{ id: "m2", p: "p1", qtd: 4 }, { id: "m3", p: "p1", qtd: -1 }] });
  const v = venda("v1");
  nega({ op: "venda", venda: Object.assign({}, v, { itens: [Object.assign({}, v.itens[0], { qtd: -3, total: -3 })], total: -3 }) });
  const caixa = (extra) => ({ op: "caixa", faz: "abrir", caixa: Object.assign({ id: "cx1", abertura: AGORA, fundo: 100, aparelhoId: "a1", aparelho: "Balcão", movs: [] }, extra) });
  nega(caixa({ fundo: -1 }));
  nega(caixa({ movs: [{ tipo: "Sangria", valor: -50, data: AGORA }] }));
  nega(caixa({ movs: [{ tipo: "Ajuste", valor: 50, data: AGORA }] }));
  igual.deepEqual(m.pedir([assinada(m.ana, caixa({ movs: [{ tipo: "Sangria", valor: 50, data: AGORA }] }))]).recusadas, []);
  igual.deepEqual([m.s.linhas("Vendas").length, m.s.linhas("Movimentos").length], [0, 0]);
  /* R$ 0,01 de queijo pesa menos de um grama e arredonda para zero: não é motivo para perder a venda */
  igual.deepEqual(m.pedir([assinada(m.ana, { op: "venda", venda: Object.assign({}, v, { itens: [v.itens[0], Object.assign({}, v.itens[0], { qtd: 0, total: 0.01 })] }) })]).recusadas, []);
});

test("aparelho adulterado: produção não leva custo, e venda não chega cancelada nem autorizada", async () => {
  const m = await equipe();
  igual.match(m.pedir([assinada(m.ana, { op: "estoque", tipo: "Produção", data: AGORA, linhas: [{ id: "m1", p: "p1", qtd: 1000, custo: 0.01 }] })]).recusadas[0].motivo, /Mudar o custo precisa de um administrador/);
  igual.equal(m.s.linhas("Produtos")[0].Custo, 0.4);
  igual.deepEqual(m.pedir([assinada(m.ana, { op: "venda", venda: Object.assign(venda("v1"), { situacao: "cancelada", cancelada: { data: AGORA, motivo: "Troca", liberou: "Carlos" }, liberadaPor: "Carlos" }) })]).recusadas, []);
  const v = m.pedir().vendas[0];
  igual.deepEqual([v.situacao, v.cancelada, v.liberadaPor, m.s.linhas("Vendas")[0]["Situação"]], ["ok", undefined, undefined, "Concluída"]);
});

test("valor do tipo errado em qualquer campo: só aquele registro é recusado, e o que passa não quebra os outros aparelhos", async () => {
  const m = await equipe(), HOJE = AGORA.slice(0, 10), limite = 1e9;
  const caminhos = (o, pre) => (o && typeof o === "object" ? Object.keys(o).flatMap((k) => [pre.concat(k)].concat(caminhos(o[k], pre.concat(k)))) : []);
  const modelos = [
    (i) => ({ op: "venda", venda: Object.assign(venda("v" + i), { recebido: 5, troco: 2, cliente: "Zé", caixa: "c1", pagamentos: [{ forma: "Dinheiro", tipo: "Dinheiro", valor: 3, taxa: 0, recebe: HOJE }] }) }),
    (i) => ({ op: "caixa", caixa: { id: "k" + i, aparelho: "Balcão", aparelhoId: "a1", operador: "Ana", abertura: AGORA, fundo: 50, movs: [{ tipo: "Sangria", valor: 5, data: AGORA, motivo: "cofre" }], fechamento: AGORA, contado: 45, esperado: 45, diferenca: 0, obs: "", resumo: { n: 1, total: 3, formas: [{ nome: "Pix", valor: 3, n: 1 }], contas: [{ tipo: "Entrada", descricao: "x", valor: 1 }] } } }),
    (i) => ({ op: "estoque", tipo: "Produção", data: AGORA, fornecedor: "", motivo: "", linhas: [{ id: "m" + i, p: "p1", qtd: 5 }] }),
    (i) => ({ op: "lancamento", novo: true, lancamento: { id: "f" + i, tipo: "Entrada", categoria: "Fiado", descricao: "Zé", valor: 3, vencimento: HOJE, pago: false, pagoEm: "", forma: "", obs: "", origem: "fiado:v" + i, caixa: "" } }),
  ];
  const ruins = [null, "x", -1, 1e300, true, [[1]], { a: 1 }, "2026-13-45T10:00:00", "__proto__"], ops = [];
  igual.deepEqual(m.pedir(modelos.map((f) => assinada(m.ana, f(++n)))).recusadas, []);
  modelos.forEach((f) => caminhos(Object.assign({ em: AGORA }, f(0)), []).forEach((c) => ruins.forEach((ruim) => {
    const o = f(++n); let x = Object.assign(o, { em: AGORA });
    c.slice(0, -1).forEach((k) => { x = x[k]; });
    x[c[c.length - 1]] = ruim;
    ops.push(assinada(m.ana, o));
  })));
  let recusados = 0;
  for (let i = 0; i < ops.length; i += 200) {
    const parte = ops.slice(i, i + 200), r = m.pedir(parte, { cursor: 1e6 });
    igual.equal(r.ok, true, JSON.stringify(r).slice(0, 200));
    igual.equal(r.feitas.length + r.recusadas.length, parte.length);
    recusados += r.recusadas.length;
    r.recusadas.forEach((x) => igual.doesNotMatch(x.motivo, /undefined|not a function|Cannot|null/, JSON.stringify(parte.find((y) => y.id === x.id))));
  }
  igual.ok(recusados > ops.length / 3, recusados + " de " + ops.length);
  const vendas = []; let r = { cursor: 0, mais: true };
  while (r.mais) { r = m.pedir([], { cursor: r.cursor, limite: 2000 }); vendas.push(...r.vendas); }
  const contas = r.tabelas.financeiro.dados, caixas = r.tabelas.caixas.dados, inteiro = (o) => { if (o && typeof o === "object") Object.values(o).forEach(inteiro); else if (typeof o === "number") igual.ok(isFinite(o)); };
  vendas.forEach((v) => [R.resumo([v]), R.ranking([v], [], "receita"), R.porHorario([v]), R.porDia([v], HOJE, HOJE)].forEach(inteiro));
  caixas.forEach((c) => { inteiro(R.resumoCaixa(c, vendas, contas)); igual.ok(Math.abs(c.fundo) < limite); });
  inteiro(R.dre({ vendas, movimentos: [], lancamentos: contas, categorias: R.CATEGORIAS_PADRAO, de: HOJE, ate: HOJE }));
});

test("carga inicial entra inteira ou não entra: uma conta ruim não deixa produtos e pessoas pela metade", async () => {
  const carlos = await pessoa("u1", "Carlos", ACESSO.ADMIN), ana = await pessoa("u2", "Ana", ACESSO.USUARIO);
  const carga = (muda) => {
    const o = Object.assign({ op: "importar", usuarios: [ana, carlos].map((p) => ({ id: p.id, nome: p.nome, login: p.login, perfil: p.perfil, ativo: true, acesso: p.acesso })), chaves: { u1: carlos.k },
      produtos: [{ id: "p1", codigo: "1", nome: "Pão", preco: 1, custo: 0.4, estoque: 10, controla: true, ativo: true, tipo: "Produção própria", unidade: "un" }], vendas: [venda("v1")], movimentos: [], caixas: [],
      financeiro: [{ id: "f1", tipo: "Saída", valor: 10, descricao: "Gás", vencimento: "2026-12-10", pago: false }], formas: R.FORMAS_PADRAO, categorias: R.CATEGORIAS_PADRAO, config: { nome: "Padaria do Zé", logo: "" } });
    if (muda) muda(o);
    return assinada(carlos, o);
  };
  const m = mundo(), tudo = () => ["Produtos", "Vendas", "Financeiro", "Funcionários"].map((aba) => m.s.linhas(aba).length), nome = () => m.pedir().tabelas.config.dados.nome;
  [[(o) => o.financeiro.push({ id: "f2", valor: 0 }), /sem valor/], [(o) => { o.financeiro[0].valor = 1e12; }, /sem valor/], [(o) => { o.config.logo = "data:image/png;base64,***"; }, /logo/], [(o) => { o.formas = [{ nome: " " }]; }, /Lista vazia/],
    [(o) => { o.chaves.u1 = "0".repeat(64); }, /incompleta/], [(o) => { o.vendas.push(Object.assign(venda("v2"), { total: "x" })); }, /valor inválido/]].forEach(([muda, motivo]) => {
    const r = m.pedir([carga(muda)]);
    igual.match(r.recusadas[0].motivo, motivo);
    igual.deepEqual([tudo(), nome()], [[0, 0, 0, 0], ""]);
  });
  igual.deepEqual(m.pedir([carga()]).recusadas, []);
  igual.deepEqual([tudo(), nome()], [[1, 1, 1, 2], "Padaria do Zé"]);
});

test("identificação que não foi o aplicativo que criou é recusada, e a planilha segue atendendo", async () => {
  const m = await equipe(), f = (id) => ({ id, tipo: "Saída", valor: 10, descricao: "Gás", vencimento: "2026-12-10", pago: false });
  ["__proto__", "constructor", "toString", "com espaço", "=1+1", "a".repeat(81), 7, ["x"]].forEach((ruim) => {
    const ops = [assinada(m.carlos, { op: "venda", venda: Object.assign(venda("v1"), { id: ruim }) }), assinada(m.carlos, { op: "produto", novo: true, alvo: ruim, campos: { codigo: "9", nome: "Bolo", preco: 5 } }),
      assinada(m.carlos, { op: "lancamento", novo: true, lancamento: f(ruim) }), assinada(m.carlos, { op: "cliente", novo: true, alvo: ruim, campos: { nome: "Zé" } }),
      assinada(m.carlos, { op: "estoque", tipo: "Compra", data: AGORA, linhas: [{ id: ruim, p: "p1", qtd: 5, custo: 1 }] }), assinada(m.carlos, { op: "importar", vendas: [Object.assign(venda("v2"), { id: ruim })] })];
    const r = m.pedir(ops);
    igual.equal(r.ok, true, r.mensagem);
    igual.deepEqual(r.recusadas.map((x) => x.id), ops.map((x) => x.id), String(ruim));
    r.recusadas.forEach((x) => igual.match(x.motivo, /identificação errada|incompleto|valor inválido|sem valor/));
  });
  igual.deepEqual([m.s.linhas("Vendas").length, m.s.linhas("Produtos").length, m.s.linhas("Financeiro").length, m.s.linhas("Clientes").length, m.s.linhas("Movimentos").length], [0, 1, 0, 0, 0]);
});

test("carga inicial com devolução ou cancelamento pela metade não entra, e a certa entra inteira", async () => {
  const volta = { id: "d1", data: AGORA, motivo: "Queimado", operador: "Ana", liberou: "Carlos", destino: "perda", itens: [{ p: "p1", codigo: "1", nome: "Pão", un: "un", cat: "", qtd: 1, preco: 1, valor: 1, custo: 0.4 }], valor: 1, tirou: [{ forma: "Pix", tipo: "Pix", valor: 1 }] };
  const m = await equipe(), sem = (o, k) => { const r = Object.assign({}, o); delete r[k]; return r; };
  [{ devolvidos: {} }, { devolvidos: [null] }, { devolvidos: [sem(volta, "itens")] }, { devolvidos: [sem(volta, "valor")] }, { devolvidos: [sem(volta, "data")] }, { devolvidos: [Object.assign({}, volta, { itens: [{ p: "p1", nome: "Pão" }] })] },
    { devolvidos: [Object.assign({}, volta, { tirou: "Pix" })] }, { situacao: "cancelada", cancelada: "ontem" }, { situacao: "cancelada", cancelada: { data: "ontem" } }].forEach((muda) => {
    const r = m.pedir([assinada(m.carlos, { op: "importar", vendas: [venda("v1"), Object.assign(venda("v2"), muda)] })]);
    igual.equal(r.ok, true, r.mensagem);
    igual.match(r.recusadas[0].motivo, /cancelamento ou devolução inválidos/, JSON.stringify(muda));
    igual.equal(m.s.linhas("Vendas").length, 0);
  });
  igual.deepEqual(m.pedir([assinada(m.carlos, { op: "importar", vendas: [Object.assign(venda("v1"), { devolvidos: [volta] }), Object.assign(venda("v2"), { situacao: "cancelada", cancelada: { data: AGORA, motivo: "Erro", operador: "Ana", liberou: "" } })] })]).recusadas, []);
  igual.equal(m.s.linhas("Vendas").length, 2);
});

test("encomenda que chega com o que era antes torto é recusada em português", async () => {
  const m = await equipe(), campos = { numero: "E1", cliente: "Zé", itens: [{ p: "p1", nome: "Pão", un: "un", preco: 1, qtd: 10 }], total: 10, entrega: "2026-12-12T08:00:00", criada: AGORA, situacao: "aberta" };
  igual.deepEqual(m.pedir([assinada(m.ana, { op: "encomenda", novo: true, alvo: "e1", campos })]).recusadas, []);
  [{ itens: "x" }, { itens: [null] }, { itens: [{ nome: "Pão" }] }, { entrega: 7 }, { entrega: ["x"] }, { sinal: { valor: "x" } }].forEach((de) => {
    const r = m.pedir([assinada(m.ana, { op: "encomenda", alvo: "e1", campos: { obs: "Sem açúcar", entrega: "2026-12-13T08:00:00" }, de })]);
    igual.match(r.recusadas[0].motivo, /^(Encomenda com valor inválido|Registro incompleto)\.$/, JSON.stringify(de));
  });
  igual.deepEqual(m.pedir([assinada(m.ana, { op: "encomenda", alvo: "e1", campos: { obs: "Sem açúcar" }, de: { obs: "" } })]).recusadas, []);
});

test("queda do Google em qualquer ponto: nada se perde nem se repete no histórico", async () => {
  const roteiro = async (falha) => {
    const m = await equipe();
    n = 9000;
    m.pedir([assinada(m.carlos, { op: "estoque", tipo: "Saldo inicial", data: AGORA, linhas: [{ id: "m1", p: "p1", contado: 50 }] })]);
    m.t += 60000;
    m.s.digitar("Produtos", 3, { Produto: "Digitado", "Preço": "9" });
    m.s.digitar("Configurações", 3, { Valor: "Rua Nova, 10" });
    const nova = await S.nova("Trocada-1", 50);
    const ops = [assinada(m.ana, { op: "venda", venda: venda("v1") }), assinada(m.carlos, produto("p1", { preco: 2 }, { de: { nome: "Pão", preco: 1 } })), assinada(m.carlos, produto("p9", { codigo: "90", nome: "Sonho", preco: 8 }, { novo: true })),
      assinada(m.ana, { op: "cancelar", venda: "v1", data: AGORA, motivo: "Troca" }, m.carlos), assinada(m.carlos, { op: "lancamento", novo: true, lancamento: { id: "f1", tipo: "Saída", valor: 10, descricao: "Gás", vencimento: "2026-12-10", pago: false } }),
      assinada(m.carlos, { op: "config", campos: { nome: "Nova" }, de: { nome: "" } }), assinada(m.ana, { op: "usuario.senha", alvo: "u2", acesso: nova.acesso, k: nova.k })];
    m.s.passos = 0;
    m.s.pararEm = falha;
    const r1 = m.pedir(ops);
    m.s.pararEm = 0;
    const r = falha ? m.pedir(ops.map((o) => Object.assign({ reenvio: true }, o))) : r1;
    igual.deepEqual(r.recusadas, [], "queda no passo " + falha);
    m.pedir();
    return { passos: m.s.passos, h: m.historico().map((l) => l.join(" | ")).sort(), p: m.s.linhas("Produtos").map((l) => [l.Produto, l["Preço"], l.Estoque]), v: m.s.linhas("Vendas").map((l) => l["Situação"]) };
  };
  const certo = await roteiro(0);
  igual.equal(certo.h.filter((x) => /^Planilha/.test(x)).length, 2);
  igual.deepEqual(certo.p, [["Pão", 2, 50], ["Digitado", 9, ""], ["Sonho", 8, 0]]);
  igual.ok(certo.passos > 15);
  for (let k = 1; k <= certo.passos; k++) { const x = await roteiro(k); igual.deepEqual([x.h, x.p, x.v], [certo.h, certo.p, certo.v], "queda no passo " + k); }
});

test("carga de um aparelho que já tinha usuários leva a equipe, a chave de quem está ligando e o histórico", async () => {
  const m = mundo(), carlos = await pessoa("u1", "Carlos", ACESSO.ADMIN), ana = await pessoa("u2", "Ana", ACESSO.USUARIO);
  const doc = (u) => ({ id: u.id, nome: u.nome, login: u.login, perfil: u.perfil, ativo: true, acesso: u.acesso, temChave: true });
  const nota = { id: "r-1", data: "2026-12-01T08:00:00", quem: "u1", nome: "Carlos", acao: "Mudou", tipo: "Produto", alvo: "p1", sobre: "Pão", mudou: [["Preço", "R$ 1,00", "R$ 2,00"]], liberou: "", aparelho: "Balcão" };
  const r = m.pedir([assinada(carlos, { op: "importar", usuarios: [doc(ana), doc(carlos)], chaves: { u1: carlos.k }, produtos: [Object.assign(R.produtoVazio("p1"), { nome: "Pão", preco: 2 })], financeiro: [] }), assinada(carlos, { op: "importar", vendas: [venda("v1", { operador: "Ana", quem: "u2" })] }),
    assinada(carlos, { op: "importar", alteracoes: [nota, { id: "ruim", data: "ontem", mudou: [] }, { id: "ruim2", data: AGORA }] })]);
  igual.deepEqual(r.recusadas, []);
  igual.deepEqual(m.pedir().tabelas.usuarios.dados.map((u) => [u.nome, u.temChave]), [["Ana", false], ["Carlos", true]]);
  igual.equal(m.pedir().vendas[0].operador, "Ana"); // a carga não troca quem vendeu
  igual.deepEqual(m.pedir().alteracoes.map((x) => x.id), [r.alteracoes[0].id, "r-1"]);
  igual.deepEqual(m.pedir().alteracoes[1], nota);
});

test("o que o aplicativo grava não volta parecendo digitado na planilha", async () => {
  const m = await equipe(), torto = "  com   espaço\n e quebra " + "x".repeat(600);
  const p = { nome: torto, descricao: torto, categoria: "=1+1", unidade: "Quilo", tipo: "", preco: 10.005, custo: 1 / 3, margemMinima: 100 / 3, minimo: 2 / 3, barras: "0007", codigo: "0012", perguntar: true };
  igual.deepEqual(m.pedir([assinada(m.carlos, produto("p5", p, { novo: true })), assinada(m.carlos, { op: "importar", produtos: [Object.assign({ id: "p6", estoque: 1 / 3 }, p, { codigo: "" })], config: { nome: torto, margemMinima: 100 / 3, saldoInicial: -10.555, saldoData: "2026-12-01" } }),
    assinada(m.carlos, { op: "lancamento", novo: true, lancamento: { id: "f1", tipo: "Saída", valor: 1 / 3, descricao: torto, categoria: "+x", obs: torto, vencimento: "2026-12-10", pago: true, pagoEm: "2026-12-11" } }),
    assinada(m.carlos, { op: "formas", lista: [{ nome: torto, tipo: "", taxa: 3.4999, prazo: 1.6 }, { nome: "Pix", tipo: "Pix", taxa: 0.99, prazo: 0 }] }), assinada(m.carlos, { op: "categorias", lista: [{ nome: torto, tipo: "x" }] })]).recusadas, []);
  const antes = m.historico();
  m.pedir(); m.pedir();
  igual.deepEqual(m.historico(), antes);
});

test("logo: só imagem, no tamanho que cabe na célula", async () => {
  const m = await equipe(), png = "data:image/png;base64," + "A".repeat(40000);
  igual.deepEqual(m.pedir([assinada(m.carlos, { op: "config", campos: { logo: png } })]).recusadas, []);
  igual.equal(m.pedir().tabelas.config.dados.logo, png);
  igual.equal(m.historico().pop()[4], "Logo: imagem de 29,3 KB");
  for (const ruim of ["https://exemplo.com/logo.png", "data:image/svg+xml;base64,AAAA", "data:image/png;base64," + "A".repeat(49000), 'data:image/png;base64,AAAA"><script>']) igual.equal(m.pedir([assinada(m.carlos, { op: "config", campos: { logo: ruim } })]).recusadas.length, 1, ruim.slice(0, 40));
  m.s.digitar("Configurações", 2 + m.s.linhas("Configurações").findIndex((l) => /^Logo/.test(l.Item)), { Valor: "minha logo" });
  igual.equal(m.pedir().tabelas.config.dados.logo, "");
  igual.deepEqual(m.pedir([assinada(m.carlos, { op: "config", campos: { logo: "" } })]).recusadas, []);
});
