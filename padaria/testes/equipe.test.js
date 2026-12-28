/* Entrar, trocar senha, equipe, liberação e histórico, com e sem planilha */
"use strict";
const test = require("node:test"), igual = require("node:assert/strict");
["util", "regras", "senha", "banco", "dados", "sincronia", "acesso"].forEach((m) => require("../assets/" + m + ".js"));
const { criarPlanilha } = require("./planilha-simulada.js");
const { util: U, regras: R, senha: S, banco, criarDados, criarSincronia, criarAcesso } = globalThis.Padaria, { ACESSO } = R;

const CHAVE = "chave-de-teste";
const forma = (nome) => R.FORMAS_PADRAO.find((f) => f.nome === nome);

function mundo() {
  const m = { t: Date.parse("2026-12-28T09:00:00Z") }; // 6h em São Paulo
  m.planilha = criarPlanilha({ relogio: () => m.t });
  m.planilha.instalar();
  m.novo = async (nome, bd) => {
    const a = { nome, bd: bd || banco.memoria(), rede: "boa" };
    a.reabrir = async () => {
      a.D = await criarDados(a.bd, { nomeAparelho: nome, relogio: () => new Date(m.t) }).abrir();
      a.C = criarAcesso(a.D, { voltas: 50, relogio: () => m.t, apresentar: (id, k) => a.S.apresentar(id, k) });
      a.avisos = [];
      a.D.ouvir((x) => { if (x.motivo) a.avisos.push(x.motivo); });
      a.S = criarSincronia(a.D, { manual: true, conferir: (x) => x, buscar: async (url, o) => {
        m.t += 700;
        if (a.rede === "fora") throw new TypeError("Failed to fetch");
        const txt = JSON.stringify(m.planilha.enviar(o.body));
        if (a.rede === "perde") { a.rede = "boa"; throw new TypeError("Failed to fetch"); }
        return { ok: true, text: async () => txt };
      } });
      return a;
    };
    return a.reabrir();
  };
  m.conectar = async (a) => { const x = await a.S.sondar("https://x/exec", CHAVE); return a.S.conectar(x.con, x.vazia, !x.usuarios); };
  m.linhas = (aba) => m.planilha.linhas(aba);
  m.historico = () => m.linhas("Alterações").map((l) => [l.Quem, l["Ação"], l["O que"], l.Qual, l.Detalhe, l["Autorizado por"]]);
  return m;
}
const item = (p, qtd) => ({ p: p.id, codigo: p.codigo, nome: p.nome, un: p.unidade, cat: p.categoria, preco: p.preco, custo: p.custo, qtd });
const vende = (a, nome, qtd, op, liberou) => {
  const p = produto(a, nome), itens = [item(p, qtd)], f = R.fechar(itens, 0);
  return a.D.vender(Object.assign({ itens, pagamentos: [R.pagamento(forma((op || {}).forma || "Pix"), f.total, U.dia(U.agora(new Date(2026, 11, 28))), "Zé")] }, op), liberou);
};
const produto = (a, nome) => Array.from(a.D.est.produtos.values()).find((p) => p.nome === nome);
const local = async (a) => (await a.D.alteracoes("2000", "2100")).map((r) => [r.nome, r.acao, r.tipo, r.sobre, ACESSO.frase(r.mudou), r.liberou]);
/* Carlos abre a padaria, cadastra pão e a Ana */
async function padaria(m, op) {
  const a = await m.novo("Balcão");
  a.recuperacao = await a.C.criarPrimeiro({ padaria: "Padaria do Zé", nome: "Carlos", login: "Carlos", senha: "forno-quente" });
  await a.D.salvarProduto(null, { nome: "Pão", preco: 0.8, custo: 0.3, controla: true }, 200);
  a.codigo = await a.C.criarUsuario({ nome: "Ana", login: "ana", perfil: ACESSO.USUARIO });
  if (op !== "sozinho") igual.equal(await m.conectar(a), true);
  return a;
}
async function entra(a, login, senha, nova) { const r = await a.C.entrar(login, senha); if (r.trocar) await a.C.criarSenha(r, nova); return a.D.sessao; }
const recusa = (p, re) => igual.rejects(p, re);

test("primeiro acesso: administrador criado, e daí em diante só com sessão", async () => {
  const a = await padaria(mundo(), "sozinho");
  igual.match(a.recuperacao, /^[0-9A-Z]{4}-[0-9A-Z]{4}-[0-9A-Z]{4}$/);
  igual.match(a.codigo, /^[0-9A-Z]{4}-[0-9A-Z]{4}$/);
  igual.deepEqual([a.D.sessao.nome, a.D.sessao.perfil, a.D.est.config.nome], ["Carlos", "Administrador", "Padaria do Zé"]);
  igual.deepEqual(await local(a), [["Carlos", "Criou", "Usuário", "Carlos", "Usuário: carlos; Perfil: Administrador", ""], ["Carlos", "Mudou", "Ajustes", "", "Nome da padaria: Padaria do Zé", ""],
    ["Carlos", "Criou", "Produto", "Pão", "Preço: R$ 0,80; Custo: R$ 0,30", ""], ["Carlos", "Saldo inicial", "Estoque", "Pão", "Pão: 0 un → 200 un", ""], ["Carlos", "Criou", "Usuário", "Ana", "Usuário: ana; Perfil: Usuário", ""]]);
  a.C.sair();
  igual.equal(a.D.sessao, null);
  await recusa(vende(a, "Pão", 1), /Entre com o seu usuário/);
  await recusa(a.D.salvarProduto(null, { nome: "X", preco: 1 }), /Entre com o seu usuário/);
  await recusa(a.C.criarPrimeiro({ nome: "Outro", login: "outro", senha: "abcdef" }), /Já existe um administrador/);
  /* nada de chave nem de senha no que fica guardado dos usuários */
  const guardado = JSON.stringify(await a.D.copia());
  igual.ok(!/forno-quente/.test(guardado) && !/"k":/.test(guardado));
});

test("entrar: senha errada, usuário que não existe, código do primeiro acesso", async () => {
  const m = mundo(), a = await padaria(m, "sozinho");
  a.C.sair();
  await recusa(a.C.entrar("", "x"), (e) => e.campo === "login");
  await recusa(a.C.entrar("joana", "x"), (e) => e.campo === "login" && /Não existe/.test(e.message));
  await recusa(a.C.entrar("carlos", ""), (e) => e.campo === "senha");
  await recusa(a.C.entrar("carlos", "Forno-quente"), (e) => e.campo === "senha");
  igual.equal((await entra(a, " CARLOS ", "forno-quente")).nome, "Carlos");
  a.C.sair();
  await recusa(a.C.entrar("ana", "123456"), /código novo/);
  const r = await a.C.entrar("Ana", a.codigo.toLowerCase().replace("-", " ")); // como a pessoa digitar
  igual.equal(r.trocar, true);
  igual.equal(a.D.sessao, null); // com o código, só cria a senha
  await recusa(a.C.criarSenha(r, "123456"), (e) => e.campo === "nova" && /fácil/.test(e.message));
  await recusa(a.C.criarSenha(r, "abc"), /pelo menos 6/);
  await a.C.criarSenha(r, "pão na chapa");
  igual.equal(a.D.sessao.nome, "Ana");
  a.C.sair();
  await recusa(a.C.entrar("ana", a.codigo), /não confere/); // o código valeu uma vez
  await entra(a, "ana", "pão na chapa");
  igual.deepEqual((await a.C.recentes()).map((u) => u.nome), ["Ana", "Carlos"]);
  /* cinco erros: espera */
  for (let k = 0; k < 5; k++) await recusa(a.C.entrar("carlos", "errada" + k), /não confere/);
  await recusa(a.C.entrar("carlos", "forno-quente"), /Espere 30 segundos/);
  m.t += 31000;
  await entra(a, "carlos", "forno-quente");
});

test("a sessão volta sozinha enquanto não passa o tempo parado", async () => {
  const m = mundo(), a = await padaria(m, "sozinho");
  m.t += 10 * 60000;
  await a.reabrir();
  igual.equal(await a.C.retomar(), true);
  igual.equal(a.D.sessao.nome, "Carlos");
  m.t += 10 * 60000; a.C.mexeu(); m.t += 10 * 60000; // mexeu no meio: conta de novo
  await new Promise((ok) => setTimeout(ok, 5));
  await a.reabrir();
  igual.equal(await a.C.retomar(), true);
  m.t += 16 * 60000;
  await a.reabrir();
  igual.equal(await a.C.retomar(), false);
  igual.equal(await a.D.pref("sessao"), undefined);
  await entra(a, "carlos", "forno-quente");
  await a.C.mudarTrava(0); // só quando alguém sair
  m.t += 30 * 864e5;
  await a.reabrir();
  igual.equal(await a.C.retomar(), true);
  a.C.sair();
  await new Promise((ok) => setTimeout(ok, 5));
  await a.reabrir();
  igual.equal(await a.C.retomar(), false);
});

test("parado: pede a senha com o aplicativo aberto, passado o tempo escolhido", async () => {
  const m = mundo(), a = await padaria(m, "sozinho");
  igual.equal(await a.C.parado(), false);
  m.t += 14 * 60000;
  igual.equal(await a.C.parado(), false);
  m.t += 60000;
  igual.equal(await a.C.parado(), true);
  a.C.mexeu(); // tocar na tela conta como estar ali
  await new Promise((ok) => setTimeout(ok, 5));
  igual.equal(await a.C.parado(), false);
  await a.C.mudarTrava(5);
  m.t += 6 * 60000;
  igual.equal(await a.C.parado(), true);
  await a.C.mudarTrava(0); // só quando alguém sair
  m.t += 9 * 36e5;
  igual.equal(await a.C.parado(), false);
  a.C.sair();
  await new Promise((ok) => setTimeout(ok, 5));
  igual.equal(await a.C.parado(), false);
});

test("duas janelas no mesmo aparelho: quem entra ou sai em uma vale na outra", async () => {
  const m = mundo(), a = await padaria(m, "sozinho");
  await entra(a, "ana", a.codigo, "pao-de-sal");
  await entra(a, "carlos", "forno-quente");
  const b = await m.novo("sozinho", a.bd); // a segunda janela usa o mesmo banco
  igual.equal(b.D.sessao, null);
  await b.C.espelhar();
  igual.equal(b.D.sessao.nome, "Carlos");
  await entra(a, "ana", "pao-de-sal");
  await new Promise((ok) => setTimeout(ok, 5));
  await b.C.espelhar();
  igual.deepEqual([b.D.sessao.nome, b.D.sessao.perfil], ["Ana", "Usuário"]);
  a.C.sair();
  await new Promise((ok) => setTimeout(ok, 5));
  await b.C.espelhar();
  igual.equal(b.D.sessao, null);
  await b.C.espelhar(); // repetir não muda nada
  igual.equal(b.D.sessao, null);
});

test("usuário atende; o que não é dele pede administrador, e a liberação fica escrita", async () => {
  const m = mundo(), a = await padaria(m);
  await a.S.agora();
  await entra(a, "ana", a.codigo, "pao-na-chapa");
  await a.D.abrirCaixa(100);
  const v = await vende(a, "Pão", 10, { forma: "Dinheiro" });
  igual.deepEqual([v.operador, v.quem], ["Ana", a.D.sessao.id]);
  igual.equal(a.D.caixaAberto().operador, "Ana");
  await a.D.movimentar({ tipo: "Produção", linhas: [{ p: produto(a, "Pão").id, qtd: 50 }] });
  await vende(a, "Pão", 5, { forma: "Fiado" });
  for (const p of [() => a.D.salvarProduto(produto(a, "Pão").id, { preco: 0.1 }), () => a.D.movimentar({ tipo: "Compra", linhas: [{ p: produto(a, "Pão").id, qtd: 1, custo: 1 }] }), () => a.D.configurar({ nome: "X" }), () => a.D.cancelarVenda(v.id, {}),
    () => a.D.lancar({ tipo: "Saída", valor: 10, vencimento: "2026-12-28" }), () => a.C.criarUsuario({ nome: "Z1", login: "z1" }), () => a.C.mudarUsuario(a.D.sessao.id, { perfil: ACESSO.ADMIN }), () => a.D.zerar(), () => a.D.desligar(), () => vende(a, "Pão", 1, { liberada: true })]) {
    await recusa(p(), (e) => e.codigo === "permissao", String(p));
  }
  igual.equal(produto(a, "Pão").preco, 0.8);
  /* Carlos digita a senha dele, e a Ana continua */
  await recusa(a.C.liberar("ana", "pao-na-chapa"), /Ana não é administrador/);
  await recusa(a.C.liberar("carlos", "chute"), /não confere/);
  const lib = await a.C.liberar("carlos", "forno-quente");
  await a.D.cancelarVenda(v.id, { motivo: "Desistiu" }, lib);
  await vende(a, "Pão", 1, { liberada: true }, lib);
  igual.equal(a.D.sessao.nome, "Ana");
  const antes = await local(a);
  igual.equal(await a.S.agora(), true);
  igual.deepEqual([a.D.problemas, a.D.fila], [[], []]);
  igual.deepEqual(await local(a), antes); // o que a planilha escreveu é igual ao que o aparelho já mostrava
  igual.deepEqual(m.historico().sort(), antes.slice().sort());
  igual.deepEqual(antes.filter((x) => x[5]), [["Ana", "Cancelou", "Venda", v.numero, "Total: R$ 8,00; Vendida por: Ana; Motivo: Desistiu", "Carlos"], ["Ana", "Vendeu abaixo da margem", "Venda", "A-0003", "Total: R$ 0,80", "Carlos"]]);
  igual.deepEqual((await a.D.venda(v.id)).cancelada, { data: (await a.D.venda(v.id)).cancelada.data, motivo: "Desistiu", operador: "Ana", liberou: "Carlos" });
});

test("dois aparelhos: cada pessoa entra em qualquer um, e todos veem o mesmo histórico", async () => {
  const m = mundo(), a = await padaria(m);
  const b = await m.novo("Celular");
  const x = await b.S.sondar("https://x/exec", CHAVE);
  igual.deepEqual([x.vazia, x.usuarios], [false, 2]);
  await b.S.conectar(x.con, false, false);
  igual.equal(b.D.sessao, null);
  igual.equal(b.D.est.usuarios.size, 2);
  await recusa(vende(b, "Pão", 1), /Entre com o seu usuário/);
  await entra(b, "ana", a.codigo, "pao-na-chapa"); // a chave do código não estava na planilha: Ana foi criada antes da ligação
  await vende(b, "Pão", 3);
  await b.S.agora(); await a.S.agora(); await b.S.agora();
  igual.deepEqual([a.D.problemas, b.D.problemas], [[], []]);
  igual.deepEqual((await a.D.alteracoes("2000", "2100")).map((r) => r.id).sort(), (await b.D.alteracoes("2000", "2100")).map((r) => r.id).sort());
  igual.equal((await a.D.ultimasVendas(1))[0].operador, "Ana");
  /* Ana troca a senha no celular; no balcão a sessão dela cai */
  await entra(a, "ana", "pao-na-chapa");
  await b.C.trocarSenha("pao-na-chapa", "broa-de-milho");
  igual.equal(b.D.sessao.nome, "Ana");
  await vende(b, "Pão", 1);
  await b.S.agora(); await a.S.agora();
  igual.equal(a.D.sessao, null);
  igual.match(a.avisos.at(-1), /A senha de Ana mudou/);
  igual.deepEqual(b.D.problemas, []);
  await recusa(a.C.entrar("ana", "pao-na-chapa"), /não confere/);
  await entra(a, "ana", "broa-de-milho");
  /* Carlos desliga a Ana pelo celular */
  a.C.sair();
  await entra(b, "carlos", "forno-quente");
  await entra(a, "ana", "broa-de-milho");
  await b.C.mudarUsuario(a.D.sessao.id, { ativo: false });
  await b.S.agora(); await a.S.agora();
  igual.equal(a.D.sessao, null);
  igual.match(a.avisos.at(-1), /O acesso de Ana foi desligado/);
  await recusa(a.C.entrar("ana", "broa-de-milho"), /está desligado/);
});

test("sem internet: vende, troca a senha e vende mais; tudo entra quando a rede volta", async () => {
  const m = mundo(), a = await padaria(m);
  await entra(a, "ana", a.codigo, "pao-na-chapa");
  await a.S.agora();
  a.rede = "fora";
  await vende(a, "Pão", 1);
  await a.C.trocarSenha("pao-na-chapa", "broa-de-milho");
  await vende(a, "Pão", 2);
  await a.reabrir();
  a.rede = "fora";
  igual.equal(await a.C.retomar(), true);
  await vende(a, "Pão", 3);
  a.rede = "perde"; // chega, mas a resposta se perde
  igual.equal(await a.S.agora(), false);
  igual.equal(await a.S.agora(), true);
  igual.deepEqual(a.D.problemas, []);
  igual.equal(m.linhas("Vendas").length, 3);
  igual.equal(m.linhas("Produtos")[0].Estoque, 194);
  igual.equal(m.historico().filter((x) => x[1] === "Trocou a senha").length, 2);
});

test("venda de quem perdeu o acesso sem saber fica à espera, e o administrador aceita ou descarta", async () => {
  const m = mundo(), a = await padaria(m), b = await m.novo("Celular");
  await m.conectar(b);
  await entra(b, "ana", a.codigo, "pao-na-chapa");
  await b.S.agora();
  b.rede = "fora";
  await a.C.mudarUsuario(b.D.sessao.id, { ativo: false });
  await a.S.agora();
  m.t += 3600000;
  await vende(b, "Pão", 1); await vende(b, "Pão", 2);
  b.rede = "boa";
  await b.S.agora();
  igual.equal(b.D.sessao, null);
  igual.equal(b.D.problemas.length, 2);
  igual.match(b.D.problemas[0].motivo, /Ana não tem mais acesso/);
  igual.equal((await b.D.ultimasVendas(9)).length, 2); // continuam à vista até alguém decidir
  await recusa(b.D.resolverProblema(0, true), /precisa de um administrador/);
  await entra(b, "carlos", "forno-quente");
  await b.D.resolverProblema(0, true);
  await b.D.resolverProblema(0, false);
  await b.S.agora();
  igual.deepEqual(b.D.problemas, []);
  igual.deepEqual(m.linhas("Vendas").map((v) => [v.Operador, v.Total]), [["Ana", 0.8]]);
  igual.equal((await b.D.ultimasVendas(9)).length, 1);
  const nota = m.historico().pop(); // a venda aceita depois fica escrita, com o nome dos dois
  igual.deepEqual([nota[0], nota[1], nota[2], nota[5]], ["Ana", "Vendeu", "Venda", "Carlos"]);
  igual.deepEqual((await b.D.alteracoes("2026", "2027")).filter((r) => r.acao === "Vendeu").map((r) => [r.nome, r.liberou, r.mudou]), [["Ana", "Carlos", [["Total", "", "R$ 0,80"]]]]);
  igual.equal(produto(b, "Pão").estoque, 199);
});

test("mudança recusada não fica no histórico, e cancelamento descartado volta a valer", async () => {
  const m = mundo(), a = await padaria(m), b = await m.novo("Celular");
  await a.C.criarUsuario({ nome: "Bia", login: "bia", perfil: ACESSO.ADMIN }).then((c) => { a.bia = c; });
  await a.S.agora();
  await m.conectar(b);
  await entra(b, "bia", a.bia, "bolo-de-fubá");
  await b.S.agora();
  const v = await vende(a, "Pão", 1);
  await a.S.agora(); await b.S.agora();
  b.rede = "fora";
  await a.C.mudarUsuario(b.D.sessao.id, { perfil: ACESSO.USUARIO });
  await a.S.agora();
  await b.D.salvarProduto(produto(b, "Pão").id, { preco: 5 });
  await b.D.cancelarVenda(v.id, { motivo: "x" });
  igual.equal((await local(b)).filter((x) => x[0] === "Bia" && x[1] !== "Trocou a senha").length, 2);
  b.rede = "boa";
  await b.S.agora();
  igual.deepEqual([b.D.problemas.length, b.D.sessao.perfil, produto(b, "Pão").preco], [2, "Usuário", 0.8]);
  igual.equal((await local(b)).filter((x) => x[0] === "Bia" && x[1] !== "Trocou a senha").length, 0);
  b.C.sair();
  await entra(b, "carlos", "forno-quente");
  await b.D.resolverProblema(1, false);
  igual.equal((await b.D.venda(v.id)).situacao, "ok");
  igual.equal((await b.D.venda(v.id)).cancelada, undefined);
  await b.D.resolverProblema(0, true); // Carlos concorda com o preço
  await b.S.agora();
  igual.equal(m.linhas("Produtos")[0]["Preço"], 5);
  igual.deepEqual((await local(b)).filter((x) => x[1] === "Mudou" && x[2] === "Produto"), [["Bia", "Mudou", "Produto", "Pão", "Preço: R$ 0,80 → R$ 5,00", "Carlos"]]);
});

test("administrador esqueceu a senha: o código de recuperação resolve, mesmo sem internet, e vem outro", async () => {
  const m = mundo(), a = await padaria(m);
  a.C.sair();
  a.rede = "fora";
  await recusa(a.C.recuperar("ana", "x", "y"), /não tem código de recuperação/);
  await recusa(a.C.recuperar("carlos", "ABCD-EFGH-JKMN", "outra-senha"), (e) => e.campo === "codigo");
  await recusa(a.C.recuperar("carlos", a.recuperacao, "abc"), (e) => e.campo === "nova");
  const outro = await a.C.recuperar("carlos", " " + a.recuperacao.toLowerCase(), "outra-senha");
  igual.notEqual(outro, a.recuperacao);
  igual.equal(a.D.sessao.nome, "Carlos");
  await a.D.configurar({ telefone: "(71) 3333-0000" });
  a.rede = "boa";
  await a.S.agora();
  igual.deepEqual(a.D.problemas, []);
  igual.equal(m.historico().at(-2)[1], "Recuperou o acesso");
  a.C.sair();
  await recusa(a.C.recuperar("carlos", a.recuperacao, "mais-uma"), /não confere/);
  await a.C.recuperar("carlos", outro, "mais-uma");
  /* código novo a pedido, com a mesma senha */
  const terceiro = await a.C.novaRecuperacao();
  await a.S.agora();
  igual.deepEqual(a.D.problemas, []);
  igual.equal(m.historico().at(-1)[1], "Gerou código de recuperação");
  a.C.sair();
  await entra(a, "carlos", "mais-uma");
  a.C.sair();
  await a.C.recuperar("carlos", terceiro, "ultima-senha");
});

test("quem administra recebe código de recuperação ao criar a senha, e código dado por outra pessoa anula o anterior", async () => {
  const m = mundo(), a = await padaria(m), codigoBia = await a.C.criarUsuario({ nome: "Bia", login: "bia", perfil: ACESSO.ADMIN });
  a.C.sair();
  const r = await a.C.entrar("bia", codigoBia), papel = await a.C.criarSenha(r, "broa-de-milho");
  igual.match(papel, /^[0-9A-Z]{4}-[0-9A-Z]{4}-[0-9A-Z]{4}$/);
  /* Bia redefine a de Carlos: o papel que ele guardava deixa de valer, no aparelho e na planilha */
  const codigo = await a.C.codigoNovo(a.C.achar("carlos").id);
  await recusa(a.C.recuperar("carlos", a.recuperacao, "do-intruso"), /não tem código de recuperação/);
  await a.S.agora();
  igual.equal(a.C.achar("carlos").acesso.rec, undefined);
  a.C.sair();
  const x = await a.C.entrar("carlos", codigo), novo = await a.C.criarSenha(x, "forno-novo");
  a.C.sair();
  igual.notEqual(await a.C.recuperar("carlos", novo, "forno-de-novo"), novo);
  await a.S.agora();
  igual.deepEqual(a.D.problemas, []);
  /* quem é Usuário não tem código de recuperação */
  a.C.sair();
  const y = await a.C.entrar("ana", a.codigo);
  igual.equal(await a.C.criarSenha(y, "pao-doce-1"), "");
});

test("quem sabia a senha antiga não retoma a conta por um aparelho que estava sem internet", async () => {
  const m = mundo(), a = await padaria(m), b = await m.novo("Celular");
  await m.conectar(b);
  b.rede = "fora";
  await a.C.trocarSenha("forno-quente", "forno-novo"); // Carlos desconfiou e trocou
  await a.S.agora();
  /* no celular sem internet, a antiga ainda abre: ele não tem como saber */
  await b.C.entrar("carlos", "forno-quente");
  await b.C.trocarSenha("forno-quente", "do-intruso");
  await b.C.criarUsuario({ nome: "Intruso", login: "intruso", perfil: ACESSO.ADMIN });
  await b.D.salvarProduto(produto(b, "Pão").id, { preco: 0.01 });
  b.rede = "boa";
  await b.S.agora();
  igual.equal(b.D.problemas.length, 3);
  igual.equal(b.D.sessao, null);
  igual.match(b.avisos.at(-1), /A senha de Carlos mudou/);
  await a.S.agora();
  igual.deepEqual([a.C.achar("intruso"), produto(a, "Pão").preco, produto(b, "Pão").preco, a.D.sessao.nome], [null, 0.8, 0.8, "Carlos"]);
  await recusa(b.C.entrar("carlos", "do-intruso"), /não confere/);
  await entra(b, "carlos", "forno-novo");
});

test("autorização de quem a planilha ainda não conhece: a chave vai direto, e nunca fica no aparelho", async () => {
  const m = mundo(), a = await padaria(m, "sozinho"), codigoBia = await a.C.criarUsuario({ nome: "Bia", login: "bia", perfil: ACESSO.ADMIN });
  a.C.sair(); await entra(a, "bia", codigoBia, "broa-de-milho");
  a.C.sair(); await entra(a, "ana", a.codigo, "pao-doce-1");
  a.C.sair(); await entra(a, "carlos", "forno-quente");
  await m.conectar(a); // a planilha só recebe a chave de quem ligou
  a.C.sair(); await entra(a, "ana", "pao-doce-1");
  await vende(a, "Pão", 2); await a.S.agora();
  const v = (await a.D.ultimasVendas(1))[0];
  a.rede = "fora";
  await recusa(a.C.liberar("bia", "broa-de-milho"), (e) => e.campo === "senha" && /autorizar depende de internet/.test(e.message));
  igual.deepEqual(await a.bd.todos("fila"), []);
  a.rede = "boa";
  const por = await a.C.liberar("bia", "broa-de-milho");
  igual.ok(!JSON.stringify([await a.bd.todos("fila"), await a.D.copia()]).includes(por.k));
  await a.D.cancelarVenda(v.id, { motivo: "Troca" }, por);
  igual.ok(!JSON.stringify(await a.bd.todos("fila")).includes(por.k));
  await a.S.agora();
  igual.deepEqual(a.D.problemas, []);
  igual.equal(m.historico().at(-1)[5], "Bia");
  igual.equal(a.C.achar("bia").temChave, true);
});

test("equipe: nomes e usuários não se repetem, código novo derruba a senha", async () => {
  const m = mundo(), a = await padaria(m);
  await recusa(a.C.criarUsuario({ nome: "ana", login: "ana2" }), (e) => e.campo === "nome");
  await recusa(a.C.criarUsuario({ nome: "Ana Souza", login: "Ána" }), (e) => e.campo === "login" && /já é de Ana/.test(e.message));
  await recusa(a.C.criarUsuario({ nome: "Z", login: "z9" }), (e) => e.campo === "nome");
  await recusa(a.C.criarUsuario({ nome: "Zeca", login: "!!" }), (e) => e.campo === "login");
  igual.deepEqual([a.C.sugerirLogin("João da Silva"), a.C.sugerirLogin("Ana Souza"), a.C.sugerirLogin("Ana"), a.C.sugerirLogin("  ")], ["joao", "anas", "ana2", ""]);
  const ana = a.C.achar("ana").id;
  await recusa(a.C.mudarUsuario(a.D.sessao.id, { ativo: false }), /pelo menos um administrador/);
  await a.C.mudarUsuario(ana, { nome: "Ana Lima", login: "ana.lima", perfil: ACESSO.USUARIO });
  const codigo = await a.C.codigoNovo(ana);
  await a.S.agora();
  igual.deepEqual(m.historico().slice(-2).map((x) => x.slice(0, 5)), [["Carlos", "Mudou", "Usuário", "Ana", "Nome: Ana → Ana Lima; Usuário: ana → ana.lima"], ["Carlos", "Deu código novo", "Usuário", "Ana Lima", ""]]);
  await recusa(a.C.entrar("ana.lima", a.codigo), /código novo/);
  await entra(a, "ana.lima", codigo, "pao-na-chapa");
  await vende(a, "Pão", 1);
  await a.S.agora();
  igual.deepEqual(a.D.problemas, []);
});

test("planilha com produtos digitados e sem equipe recebe a daqui", async () => {
  const m = mundo();
  m.planilha.digitar("Produtos", 2, { Produto: "Sonho", "Preço": "7" });
  const a = await m.novo("Balcão");
  await a.C.criarPrimeiro({ nome: "Carlos", login: "carlos", senha: "forno-quente" });
  await m.conectar(a);
  igual.deepEqual([a.D.sessao.nome, a.D.est.usuarios.size, produto(a, "Sonho").preco], ["Carlos", 1, 7]);
  await a.D.salvarProduto(produto(a, "Sonho").id, { preco: 8 });
  await a.S.agora();
  igual.deepEqual(a.D.problemas, []);
  igual.equal(m.linhas("Produtos")[0]["Preço"], 8);
});

test("aparelho novo, sem usuário, em planilha que já tem equipe: espera a resposta e pede para entrar", async () => {
  const m = mundo(), a = await padaria(m), b = await m.novo("Celular");
  const x = await b.S.sondar("https://x/exec", CHAVE);
  b.rede = "fora";
  igual.equal(await b.S.conectar(x.con, false, false), false);
  igual.equal(b.D.esperando(), true);
  b.rede = "boa";
  await b.S.agora();
  igual.deepEqual([b.D.esperando(), b.D.est.usuarios.size], [false, 2]);
  /* e um que já tinha a sua equipe passa a usar a da planilha */
  const c = await m.novo("Outro");
  await c.C.criarPrimeiro({ nome: "Dona Rosa", login: "rosa", senha: "forno-quente" });
  await m.conectar(c);
  igual.deepEqual([c.D.sessao, Array.from(c.D.est.usuarios.values()).map((u) => u.nome)], [null, ["Carlos", "Ana"]]);
  igual.equal(a.D.problemas.length, 0);
});

test("cópia de segurança leva a equipe e o histórico; quem restaura continua entrando", async () => {
  const m = mundo(), a = await padaria(m, "sozinho"), copia = JSON.parse(JSON.stringify(await a.D.copia()));
  await a.C.trocarSenha("forno-quente", "outra-senha");
  await a.D.restaurar(copia);
  igual.equal(a.D.sessao.nome, "Carlos");
  igual.deepEqual((await local(a)).at(-1).slice(0, 4), ["Carlos", "Restaurou", "Dados", "Cópia de segurança"]);
  a.C.sair();
  await entra(a, "carlos", "outra-senha");
  /* aparelho novo: entra com as senhas da cópia */
  const b = await m.novo("Novo");
  await b.D.restaurar(copia);
  igual.equal(b.D.sessao, null);
  await entra(b, "carlos", "forno-quente");
  igual.equal((await local(b)).length, 6);
  /* cópia antiga, de antes dos usuários: fica a equipe de agora */
  delete copia.tabelas.usuarios; delete copia.alteracoes;
  await b.D.restaurar(copia);
  igual.deepEqual(Array.from(b.D.est.usuarios.values()).map((u) => u.nome), ["Carlos", "Ana"]);
  a.C.sair();
  await recusa(a.D.restaurar(copia), /precisa de um administrador/);
});

test("o que foi feito antes de haver equipe vai para a planilha na frente do primeiro administrador", async () => {
  const m = mundo(), a = await m.novo("Balcão");
  await m.conectar(a);
  a.rede = "fora";
  await a.D.salvarProduto(null, { nome: "Pão", preco: 1 });
  await a.C.criarPrimeiro({ nome: "Carlos", login: "carlos", senha: "forno-quente" });
  await a.D.salvarProduto(produto(a, "Pão").id, { preco: 2 });
  a.rede = "boa";
  await a.S.agora();
  igual.deepEqual(a.D.problemas, []);
  igual.deepEqual(m.historico().map((x) => x.slice(0, 5)), [["", "Enviou", "Dados", "O que havia no aparelho", ""], ["", "Criou", "Produto", "Pão", "Preço: R$ 1,00"], ["Carlos", "Criou", "Usuário", "Carlos", "Usuário: carlos; Perfil: Administrador"], ["Carlos", "Mudou", "Produto", "Pão", "Preço: R$ 1,00 → R$ 2,00"]]);
});

test("salvar sem mudar nada não gera registro nem aparece no histórico", async () => {
  const m = mundo(), a = await m.novo("Balcão");
  await a.C.criarPrimeiro({ padaria: "Padaria da Praça", nome: "Carlos", login: "carlos", senha: "forno-quente" });
  await m.conectar(a);
  await a.D.salvarProduto(null, { nome: "Pão", preco: 1 });
  await a.S.agora();
  const antes = m.historico().length, pao = produto(a, "Pão"), e = a.D.est;
  a.rede = "fora";
  await a.D.configurar({ nome: "Padaria da Praça", margemMinima: 30, endereco: "" });
  await a.D.trocarLista("formas", JSON.parse(JSON.stringify(e.formas)));
  await a.D.trocarLista("categorias", JSON.parse(JSON.stringify(e.categorias)));
  await a.D.salvarProduto(pao.id, { nome: "Pão", preco: 1 });
  await a.C.mudarUsuario(a.D.sessao.id, { nome: "Carlos", login: "carlos" });
  igual.equal(a.D.fila.length, 0);
  /* e do que mudou, só vai o que mudou */
  await a.D.configurar({ nome: "Padaria da Praça", margemMinima: 35, endereco: "" });
  igual.deepEqual(a.D.fila.map((f) => f.op.campos), [{ margemMinima: 35 }]);
  a.rede = "boa";
  await a.S.agora();
  igual.deepEqual(m.historico().slice(antes).map((x) => x.slice(0, 5)), [["Carlos", "Mudou", "Ajustes", "", "Margem mínima: 30% → 35%"]]);
  /* todo ajuste tem nome no histórico: o que ficasse de fora mudaria sem deixar rastro, e nem sairia do aparelho */
  igual.deepEqual(Object.keys(R.CONFIG_PADRAO).sort(), R.ACESSO.CAMPOS.config.map((c) => c[0]).sort());
});
