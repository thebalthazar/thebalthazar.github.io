/* Uma padaria inteira para os testes: aparelhos com banco na memória, a planilha simulada e o relógio na mão */
"use strict";
const igual = require("node:assert/strict");
["util", "regras", "senha", "banco", "dados", "sincronia", "acesso"].forEach((m) => require("../assets/" + m + ".js"));
const { criarPlanilha } = require("./planilha-simulada.js");
const { util: U, regras: R, banco, criarDados, criarSincronia, criarAcesso } = globalThis.Padaria, { ACESSO } = R;

const CHAVE = "chave-de-teste";
const forma = (nome) => R.FORMAS_PADRAO.find((f) => f.nome === nome);

function mundo() {
  const m = { t: Date.parse("2026-12-28T09:00:00Z") }; // 6h em São Paulo
  m.planilha = criarPlanilha({ relogio: () => m.t });
  m.planilha.instalar();
  m.novo = async (nome, bd) => {
    const a = { nome, bd: bd || banco.memoria(), rede: "boa", adianta: 0, ida: 700, volta: 0 }; // adianta: quanto o relógio dele está à frente, em ms
    a.reabrir = async () => {
      a.D = await criarDados(a.bd, { nomeAparelho: nome, relogio: () => new Date(m.t + a.adianta) }).abrir();
      a.C = criarAcesso(a.D, { voltas: 50, relogio: () => m.t, apresentar: (id, k) => a.S.apresentar(id, k) });
      a.avisos = [];
      a.D.ouvir((x) => { if (x.motivo) a.avisos.push(x.motivo); });
      a.S = criarSincronia(a.D, { manual: true, conferir: (x) => x, buscar: async (url, o) => {
        m.t += a.ida;
        if (a.rede === "fora") throw new TypeError("Failed to fetch");
        const txt = JSON.stringify(m.planilha.enviar(o.body));
        m.t += a.volta;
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

module.exports = { P: globalThis.Padaria, CHAVE, forma, mundo, item, vende, produto, local, padaria, entra, recusa };
