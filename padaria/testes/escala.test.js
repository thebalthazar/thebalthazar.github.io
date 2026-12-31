/* Funcionários: cadastro, acesso, horário de costume e o que muda em cada dia. E os avisos da semana. */
"use strict";
const test = require("node:test"), igual = require("node:assert/strict");
const { P, mundo, padaria, entra, recusa } = require("./mundo.js");
const { util: U, regras: R } = P, { COMUM } = R;

const DIA = "06:00-15:00/60", TARDE = "12:00-21:00/60";
const semana = (o) => ["dom", "seg", "ter", "qua", "qui", "sex", "sab"].map((d) => o[d] || ""), util = (t) => semana({ seg: t, ter: t, qua: t, qui: t, sex: t });
const pessoa = (o) => Object.assign({ nome: "Zé", funcao: "Padeiro", horarios: [], dias: {} }, o);
const de = (dias, quando) => [{ de: quando || "", dias }];
const alguem = (a, nome) => Array.from(a.D.est.usuarios.values()).find((u) => u.nome === nome);
const linha = (m, nome) => m.linhas("Funcionários").find((l) => l.Nome === nome);
const outro = async (m, nome, login, senha) => { const b = await m.novo(nome); await m.conectar(b); await entra(b, login, senha); return b; };

/* ---------------- a conta ---------------- */

test("turno: horas certas, inclusive o que passa da meia-noite; o que não é turno não vira um", () => {
  igual.deepEqual(COMUM.turno("06:00-14:20/60"), { entra: 360, sai: 860, pausa: 60, minutos: 440 });
  igual.deepEqual(COMUM.turno("22:00-05:00/30"), { entra: 1320, sai: 1740, pausa: 30, minutos: 390 });
  ["", null, undefined, "Folga", "6:00-14:00/0", "06:00-06:30/30", "06:00-06:00/0", "24:00-05:00/0", "06:60-07:00/0", "06:00-14:00", "x06:00-14:00/0", "06:00-14:00/0 "].forEach((t) => igual.equal(COMUM.turno(t), null, String(t)));
  igual.deepEqual([440, 480, 45, 605].map(COMUM.horas), ["7h20", "8h", "0h45", "10h05"]);
  igual.deepEqual(["06:00-14:20/60", "06:00-12:00/15", "06:00-10:00/0", "22:00-05:00/90"].map((t) => COMUM.textoTurno(t)), ["06:00 às 14:20, com 1h de intervalo", "06:00 às 12:00, com 15 min de intervalo", "06:00 às 10:00", "22:00 às 05:00, com 1h30 de intervalo"]);
  igual.equal(COMUM.textoTurno("06:00-14:20/60", true), "06:00 às 14:20");
});

test("horário de costume: vale o mais novo que já começou; a mudança do dia passa na frente; ausência não é turno", () => {
  const u = pessoa({ horarios: COMUM.lerHorarios([{ de: "2027-01-04", dias: util(TARDE) }, { de: "", dias: util(DIA) }]), dias: { "2026-12-30": "Folga", "2027-01-05": "08:00-12:00/0", "2027-01-09": DIA } });
  igual.deepEqual(["2026-12-28", "2026-12-30", "2027-01-01", "2027-01-03", "2027-01-04", "2027-01-05", "2027-01-09"].map((d) => COMUM.noDia(u, d)), [DIA, "Folga", DIA, "", TARDE, "08:00-12:00/0", DIA]);
  igual.deepEqual(R.diaDaPessoa(u, "2027-01-03"), { dia: "2027-01-03", v: "", t: null, mudou: false, sem: false }); // folga de costume
  igual.deepEqual([R.diaDaPessoa(pessoa(), "2027-01-05").sem, R.diaDaPessoa(pessoa({ horarios: de(semana({})) }), "2027-01-05").sem, R.diaDaPessoa(pessoa({ admissao: "2027-02-01", horarios: de(util(DIA)) }), "2027-01-05").sem], [true, true, true]);
  igual.equal(COMUM.textoHorarios(u.horarios), "seg a sex 06:00 às 15:00, com 1h de intervalo | a partir de 04/01/2027: seg a sex 12:00 às 21:00, com 1h de intervalo");
  igual.equal(COMUM.textoHorarios(de(semana({ seg: DIA, ter: DIA, qui: TARDE, sab: DIA, dom: DIA }))), "seg, ter, sáb, dom 06:00 às 15:00, com 1h de intervalo; qui 12:00 às 21:00, com 1h de intervalo");
  igual.deepEqual(COMUM.lerHorarios([null, { de: "ontem", dias: [] }, { de: "", dias: "x" }, { de: "", dias: ["", "xx", DIA] }]), [{ de: "", dias: ["", "", DIA, "", "", "", ""] }]);
});

test("mudança de dias: vazio volta ao costume, o que não é nada não entra, e o que passou de um ano sai", () => {
  const antes = { "2025-12-27": "Falta", "2025-12-28": "Férias", "2026-12-24": "Folga" };
  igual.deepEqual(COMUM.juntarDias(antes, { "2026-12-24": "", "2026-12-25": "Folga", "2026-12-26": DIA, "2026-13-01": "Folga", "2026-12-27": "Viajou" }, "2026-12-28T10:00:00"), { "2025-12-28": "Férias", "2026-12-25": "Folga", "2026-12-26": DIA });
});

test("avisos da semana: o que a lei pede em cada data, sem proibir nada", () => {
  const avisos = (o, seg, config) => R.semanaDaPessoa(pessoa(o), seg || "2027-01-04", config).avisos.map((a) => a.tipo + ": " + a.texto);
  const t = (h, p) => "06:00-" + ("0" + (6 + h)).slice(-2) + ":00/" + p, seis = (x) => semana({ seg: x, ter: x, qua: x, qui: x, sex: x, sab: x });
  igual.deepEqual(avisos({ horarios: de(util(DIA)) }), []); // 40h, sábado e domingo livres
  igual.deepEqual(avisos({ horarios: de(util("06:00-15:24/60")) }), []); // as 42h em cinco dias
  igual.deepEqual(avisos({ horarios: de(util("06:00-15:24/60")) }, "2027-12-20"), ["horas: 42h na semana, e o limite é 40h", "dia: turno com mais de 8h de trabalho (em 5 dias)"]);
  /* a mesma semana de seis dias e 44 horas, antes e depois de 16/12/2026 */
  const seisDias = { horarios: de(semana({ seg: t(9, 60), ter: t(9, 60), qua: t(9, 60), qui: t(9, 60), sex: t(9, 60), sab: "06:00-10:00/0" })) };
  igual.deepEqual(avisos(seisDias, "2026-12-07"), []);
  igual.deepEqual(avisos(seisDias), ["horas: 44h na semana, e o limite é 42h", "folgas: só uma folga na semana, e são 2"]);
  igual.deepEqual(avisos(seisDias, null, { horasSemana: 44 }), ["folgas: só uma folga na semana, e são 2"]); // limite do acordo, posto pela padaria
  igual.deepEqual(avisos({ horarios: de(semana({ seg: t(5, 0), ter: t(8, 30) })) }), ["intervalo: intervalo menor que 1h em turno de mais de 6h (ter)", "intervalo: intervalo menor que 15 min em turno de mais de 4h (seg)"]);
  igual.deepEqual(avisos({ horarios: de(semana({ seg: "14:00-22:00/60", ter: "06:00-14:00/60" })) }), ["descanso: menos de 11h de descanso antes do turno (ter)"]);
  igual.deepEqual(avisos({ horarios: de(semana({ dom: "15:00-22:00/60", seg: "06:00-13:00/60" })) }, null).filter((x) => /^descanso/.test(x)), ["descanso: menos de 11h de descanso antes do turno (seg)"]); // o domingo da semana anterior conta
  /* domingos e dias seguidos olham para trás */
  igual.deepEqual(avisos({ horarios: de(semana({ sab: DIA, dom: DIA })) }), ["domingo: terceiro domingo seguido de trabalho"]);
  igual.deepEqual(avisos({ horarios: de(semana({ sab: DIA, dom: DIA })), dias: { "2027-01-03": "Folga" } }), []);
  igual.deepEqual(avisos({ horarios: de(util(t(4, 0))), dias: { "2027-01-09": t(4, 0), "2027-01-10": t(4, 0) } }), ["folgas: nenhuma folga na semana, e são 2", "seguidos: 7 dias seguidos de trabalho, até 10/01"]);
  igual.deepEqual(avisos({ horarios: de(seis(t(4, 0)).map((x) => x || t(4, 0))) }).filter((x) => /^seguidos/.test(x)), ["seguidos: mais de 13 dias seguidos de trabalho"]);
  /* ausência não conta como trabalho; dono não tem jornada; quem ainda não entrou não aparece */
  igual.deepEqual(avisos(Object.assign({ dias: { "2027-01-05": "Falta", "2027-01-06": "Férias" } }, seisDias)), []);
  ["Dono", "dona", "Sócia", "Sócio-gerente", "Proprietária"].forEach((funcao) => igual.deepEqual(avisos(Object.assign({ funcao }, seisDias)), [], funcao));
  igual.ok(avisos(Object.assign({ funcao: "Donato" }, seisDias)).length > 0);
  igual.deepEqual(avisos(Object.assign({ admissao: "2027-01-07" }, seisDias)), []);
  igual.deepEqual([R.jornada("2026-12-15").horas, R.jornada("2026-12-16").horas, R.jornada("2027-12-15").horas, R.jornada("2027-12-16").horas], [44, 42, 42, 40]);
});

/* ---------------- no aparelho e na planilha ---------------- */

test("cadastro sem acesso: aparece na equipe e na planilha, não entra no aplicativo, e pode ganhar acesso depois", async () => {
  const m = mundo(), a = await padaria(m);
  igual.equal(await a.C.criarUsuario({ nome: "Davi", funcao: "Padeiro", telefone: "(31) 95555-0101", admissao: "2024-03-01", perfil: "Sem acesso", login: "davi", horarios: de(util(DIA)) }), "");
  await a.S.agora();
  const l = linha(m, "Davi");
  igual.deepEqual([l["Função"], l.Telefone, l["Usuário"], l.Acesso, l["Faz sangria"], l.Ativo, l["Horário"]], ["Padeiro", "(31) 95555-0101", "", "Sem acesso", "Não", "Sim", "seg a sex 06:00 às 15:00, com 1h de intervalo"]);
  igual.deepEqual(m.historico().pop().slice(0, 5), ["Carlos", "Criou", "Funcionário", "Davi", "Função: Padeiro; Acesso: Sem acesso; Horário: seg a sex 06:00 às 15:00, com 1h de intervalo"]);
  const b = await outro(m, "Celular", "carlos", "forno-quente"), davi = alguem(b, "Davi");
  igual.deepEqual([davi.funcao, davi.admissao, davi.horarios[0].dias[1], davi.acesso], ["Padeiro", "2024-03-01", DIA, null]);
  await recusa(b.C.entrar("davi", "qualquer-coisa"), /não encontr|não confere|não existe/i);
  await recusa(b.C.mudarUsuario(davi.id, { perfil: "Usuário" }), /Escolha o usuário/);
  const codigo = await b.C.mudarUsuario(davi.id, { perfil: "Usuário", login: "Davi", sangria: true });
  igual.match(codigo, /^[A-Z0-9]{4}-[A-Z0-9]{4}$/);
  await b.S.agora(); await a.S.agora();
  a.C.sair(); igual.equal((await entra(a, "davi", codigo, "broa-de-milho")).nome, "Davi");
  igual.ok(R.ACESSO.retira(alguem(a, "Davi")));
  await a.S.agora();
  /* e perde: quem estava dentro sai, e o que ele fizer daí em diante não entra */
  m.t += 6e4; // dali a um minuto
  await b.C.mudarUsuario(davi.id, { perfil: "Sem acesso" });
  await b.S.agora();
  await a.S.agora();
  igual.equal(a.D.sessao, null);
  igual.deepEqual([linha(m, "Davi").Acesso, linha(m, "Davi")["Usuário"]], ["Sem acesso", "davi"]);
  await recusa(a.C.entrar("davi", "broa-de-milho"), /./);
});

test("a escala muda dia por dia: dois administradores sem internet, em dias diferentes, não desfazem um ao outro", async () => {
  const m = mundo(), a = await padaria(m);
  await a.C.criarUsuario({ nome: "Davi", perfil: "Sem acesso", horarios: de(util(DIA)) });
  await a.S.agora();
  const b = await outro(m, "Celular", "carlos", "forno-quente"), id = alguem(a, "Davi").id;
  a.rede = b.rede = "fora";
  await a.D.escalar(id, { "2026-12-29": "Folga", "2026-12-30": "Falta" });
  await b.D.escalar(id, { "2026-12-30": "Afastamento", "2026-12-31": TARDE });
  a.rede = "boa"; b.rede = "perde"; // e o segundo chega duas vezes
  await a.S.agora(); await b.S.agora(); await b.S.agora(); await a.S.agora();
  const fica = { "2026-12-29": "Folga", "2026-12-30": "Afastamento", "2026-12-31": TARDE };
  igual.deepEqual([alguem(a, "Davi").dias, alguem(b, "Davi").dias], [fica, fica]);
  igual.deepEqual([linha(m, "Davi")["Horário"], linha(m, "Davi")["Mudanças na escala"]], ["seg a sex 06:00 às 15:00, com 1h de intervalo", "29/12 Folga; 30/12 Afastamento; 31/12 12:00 às 21:00, com 1h de intervalo"]);
  igual.deepEqual(m.historico().filter((l) => l[2] === "Escala").map((l) => l[4]), ["29/12/2026: 06:00 às 15:00 → Folga; 30/12/2026: 06:00 às 15:00 → Falta", "30/12/2026: Falta → Afastamento; 31/12/2026: 06:00 às 15:00 → 12:00 às 21:00"]);
  await a.D.escalar(id, { "2026-12-29": "", "2026-12-31": TARDE }); // só o que muda vira registro
  igual.deepEqual(a.D.fila.map((f) => f.op.dias), [{ "2026-12-29": "" }]);
  await a.S.agora();
  igual.deepEqual(Object.keys(alguem(a, "Davi").dias), ["2026-12-30", "2026-12-31"]);
  igual.deepEqual(await a.D.escalar(id, { "2026-12-31": TARDE }), []);
  igual.equal(a.D.problemas.length + b.D.problemas.length, 0);
});

test("usuário vê a escala e não muda; mudar o cadastro não apaga as férias marcadas", async () => {
  const m = mundo(), a = await padaria(m), ana = alguem(a, "Ana"), ferias = {};
  for (let d = "2027-02-01"; d <= "2027-03-02"; d = U.somaDias(d, 1)) ferias[d] = "Férias";
  await a.C.mudarUsuario(ana.id, { horarios: de(util(DIA)) });
  await a.D.escalar(ana.id, ferias);
  await a.C.mudarUsuario(ana.id, { funcao: "Atendente", horarios: de(util(DIA)).concat(de(util(TARDE), "2027-01-10")) });
  await a.S.agora();
  igual.equal(linha(m, "Ana")["Mudanças na escala"], "01/02 a 02/03 Férias");
  igual.equal(linha(m, "Ana")["Horário"], "seg a sex 06:00 às 15:00, com 1h de intervalo | a partir de 10/01/2027: seg a sex 12:00 às 21:00, com 1h de intervalo");
  igual.equal(m.historico().filter((l) => l[2] === "Escala").pop()[4].split("; ")[0], "01/02/2027 a 05/02/2027: 06:00 às 15:00 → Férias");
  const b = await m.novo("Celular"); await m.conectar(b); await entra(b, "ana", a.codigo, "pao-com-manteiga");
  igual.equal(COMUM.noDia(alguem(b, "Ana"), "2027-02-10"), "Férias");
  await recusa(b.D.escalar(ana.id, { "2027-02-10": "" }), /Só um administrador/);
  await recusa(b.C.mudarUsuario(ana.id, { sangria: true }), /Só um administrador/);
});

test("escala que não faz sentido é recusada pela planilha, e o que for digitado à mão no horário não estraga nada", async () => {
  const m = mundo(), a = await padaria(m), ana = alguem(a, "Ana");
  const manda = async (dias) => { const antes = a.D.problemas.length; await a.D.executar([{ op: "escala", alvo: ana.id, dias }]); await a.S.agora(); return a.D.problemas.length - antes; };
  const muitos = {}; for (let k = 0; k < 371; k++) muitos[U.somaDias("2027-01-01", k)] = "Folga";
  igual.equal(await manda({ "2027-02-30": "Folga" }), 1);
  igual.equal(await manda({ "2027-02-10": "Viagem" }), 1);
  igual.equal(await manda({ "2027-02-10": "06:00-06:10/30" }), 1);
  igual.equal(await manda(muitos), 1);
  igual.equal(await manda({ "2027-02-10": "Folga" }), 0);
  const n = 2 + m.linhas("Funcionários").findIndex((l) => l.Nome === "Ana");
  m.planilha.digitar("Funcionários", n, { "Horário": "de manhã", "_dias": "{quebrado", "_horarios": "[1,2", "Faz sangria": "sim", "Admissão": "sei lá" });
  await a.S.agora();
  const u = alguem(a, "Ana");
  igual.deepEqual([u.horarios, u.dias, u.sangria, u.admissao, u.ativo], [[], {}, true, "", true]);
});

test("na planilha, a coluna Faz sangria diz o que vale: quem é administrador sempre pode", async () => {
  const m = mundo(), a = await padaria(m), linha = (nome) => 2 + m.linhas("Funcionários").findIndex((l) => l.Nome === nome), faz = () => m.linhas("Funcionários").map((l) => [l.Nome, l.Acesso, l["Faz sangria"]]);
  const pode = (nome) => R.ACESSO.retira(alguem(a, nome));
  await a.S.agora();
  igual.deepEqual(faz(), [["Carlos", "Administrador", "Sim"], ["Ana", "Usuário", "Não"]]);
  const antes = m.historico().length;
  m.planilha.digitar("Funcionários", linha("Carlos"), { "Faz sangria": "Não" }); // não muda nada, e a planilha volta a dizer o certo
  await a.S.agora();
  igual.deepEqual([faz()[0][2], pode("Carlos"), m.historico().length], ["Sim", true, antes]);
  await a.C.mudarUsuario(alguem(a, "Ana").id, { perfil: "Administrador", sangria: false }); await a.S.agora();
  igual.deepEqual([faz()[1], pode("Ana")], [["Ana", "Administrador", "Sim"], true]);
  await a.C.mudarUsuario(alguem(a, "Ana").id, { perfil: "Usuário", sangria: false }); await a.S.agora();
  igual.deepEqual([faz()[1], pode("Ana")], [["Ana", "Usuário", "Não"], false]);
  /* deixar de ser administrador à mão: vale o que está escrito na linha, e o histórico conta as duas coisas */
  await a.C.mudarUsuario(alguem(a, "Ana").id, { perfil: "Administrador", sangria: false }); await a.S.agora();
  m.planilha.digitar("Funcionários", linha("Ana"), { Acesso: "Usuário" }); await a.S.agora();
  igual.deepEqual([faz()[1], pode("Ana")], [["Ana", "Usuário", "Sim"], true]);
  igual.match(JSON.stringify(m.linhas("Alterações").at(-1)), /Planilha.*Acesso: Administrador → Usuário.*Faz sangria: Não → Sim/);
});
