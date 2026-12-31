/* Padaria: funcionários. O cadastro de cada pessoa, o acesso dela ao aplicativo e o horário de trabalho, que a tela
   Escala usa. Também o que cada acesso pode fazer; as regras em si estão em regras.js (ACESSO). */
(function (P) {
  "use strict";
  const U = P.util, ui = P.ui, R = P.regras, { ACESSO, COMUM } = R;
  const { h, trocar, icone, botao, aviso, acao, dialogo, campo } = ui;

  const PERFIS = [{ v: ACESSO.SEM, t: "Sem acesso" }, { v: ACESSO.USUARIO, t: "Usuário" }, { v: ACESSO.ADMIN, t: "Administrador" }];
  const EXPLICA = {
    [ACESSO.SEM]: "Fica no cadastro e na escala, mas não entra no aplicativo. Serve, por exemplo, para quem trabalha só na produção.",
    [ACESSO.USUARIO]: "Vende, abre e fecha o caixa, anota encomenda, imprime etiqueta, lança produção e perda, anota e recebe fiado. Não vê custo, lucro nem relatórios.",
    [ACESSO.ADMIN]: "Faz tudo: preços, custos, estoque, contas, relatórios, funcionários e ajustes. Pode fazer sangria e autoriza, com a própria senha, o que passa do limite dos outros.",
  };
  const FUNCOES = ["Atendente", "Caixa", "Padeiro", "Padeira", "Confeiteiro", "Confeiteira", "Ajudante de produção", "Limpeza", "Entregas", "Gerente", "Dono", "Dona"];
  /* sim; com: pede a senha de um administrador na hora; senha: pede a senha de quem pode fazer sangria; não */
  const PODE = [
    ["Vender, imprimir e reimprimir o cupom", "sim"], ["Abrir e fechar o caixa, e colocar troco", "sim"], ["Lançar produção e perda", "sim"], ["Anotar e receber fiado", "sim"],
    ["Anotar, mudar e entregar encomenda", "sim"], ["Imprimir etiquetas e plaquinhas", "sim"], ["Ver a escala", "sim"],
    ["Fazer sangria ou pagar despesa com o dinheiro da gaveta", "senha"],
    ["Desconto abaixo da margem mínima", "com"], ["Fiado acima do limite do cliente", "com"], ["Cancelar venda ou devolver uma parte", "com"], ["Cancelar encomenda que tem sinal", "com"], ["Compra e contagem de estoque", "com"],
    ["Ver custos, margem, financeiro e relatórios", "nao"], ["Mudar preços, promoções e cadastro de produtos", "nao"], ["Limite de fiado dos clientes", "nao"], ["Funcionários, horários, ajustes, planilha e cópia", "nao"],
  ];
  const TEMPOS = [[5, "5 minutos"], [15, "15 minutos"], [30, "30 minutos"], [60, "1 hora"], [0, "Nunca, só quando alguém sair"]];
  const SEMANA = [[1, "Seg"], [2, "Ter"], [3, "Qua"], [4, "Qui"], [5, "Sex"], [6, "Sáb"], [0, "Dom"]];
  const PAUSAS = [0, 15, 30, 45, 60, 75, 90, 120], UTEIS = [1, 2, 3, 4, 5];

  function situacao(u) {
    if (!u.ativo) return ui.selo("Desligado");
    if (u.perfil === ACESSO.SEM) return h("span", { class: "fraco" }, "Só cadastro");
    if (!u.acesso) return ui.selo("Sem senha", "alerta");
    return u.acesso.trocar ? ui.selo("Falta criar a senha", "alerta") : ui.selo("Ativo", "bom");
  }

  /* ---------------- horário ---------------- */

  /* Entrada, saída e intervalo de um turno: serve ao horário da semana e a um dia só da escala */
  function campoTurno(valor, aoMudar) {
    const partes = /^(\d\d:\d\d)-(\d\d:\d\d)\/(\d+)$/.exec(valor || "") || [], minutos = partes[3] == null ? 60 : +partes[3];
    const hora = (v) => h("input", { type: "time", value: v || "" }), entra = hora(partes[1]), sai = hora(partes[2]);
    const pausa = ui.escolha((PAUSAS.indexOf(minutos) < 0 ? PAUSAS.concat(minutos).sort((a, b) => a - b) : PAUSAS).map((m) => ({ v: String(m), t: m ? (m < 60 ? m + " min" : COMUM.horas(m)) : "Sem" })), String(minutos));
    const cEntra = campo("Entra", entra), cSai = campo("Sai", sai), cPausa = campo("Intervalo", pausa), texto = () => entra.value.slice(0, 5) + "-" + sai.value.slice(0, 5) + "/" + pausa.value;
    [entra, sai, pausa].forEach((e) => e.addEventListener("input", () => aoMudar && aoMudar()));
    return {
      no: h("div", { class: "turno-campos" }, cEntra, cSai, cPausa), vazio: () => !entra.value && !sai.value, valor: () => (COMUM.turno(texto()) ? texto() : ""),
      /* diz o que falta e devolve null, ou devolve o turno */
      ler() {
        const falta = !entra.value ? [cEntra, entra, "Falta a hora."] : !sai.value ? [cSai, sai, "Falta a hora."] : !COMUM.turno(texto()) ? [cSai, sai, "Confira a hora."] : null;
        if (!falta) return texto();
        falta[0].dizer(falta[2], "erro"); falta[1].focus();
        return null;
      },
    };
  }
  /* A semana de costume: um turno e os dias em que ele vale. Quem tem mais de um turno ganha outro bloco. */
  function semanaDeCostume(dias, pessoa) {
    const blocos = [], lugar = h("div", { class: "turnos" }), resumo = h("div", { class: "prosa", "aria-live": "polite" });
    const mais = botao("Definir o horário", { icone: "plus", classe: "botao-pequeno", ao: () => { bloco("", blocos.length ? [] : UTEIS).focar(); somar(); } });
    function bloco(t, marcados) {
      const b = { dias: new Set(marcados), turno: campoTurno(t, () => somar()) };
      const erro = h("p", { class: "campo-ajuda campo-erro", hidden: true }), fichas = SEMANA.map(([d, nome]) => {
        const e = h("button", { type: "button", class: "ficha", "aria-label": U.DIAS[d], onclick: () => {
          const tinha = b.dias.has(d);
          blocos.forEach((x) => x.dias.delete(d)); // um dia tem um turno só
          if (!tinha) b.dias.add(d);
          erro.hidden = true;
          somar();
        } }, nome);
        return [d, e];
      });
      b.pintar = () => fichas.forEach(([d, e]) => e.setAttribute("aria-pressed", String(b.dias.has(d))));
      b.semDias = () => { trocar(erro, "Marque os dias deste horário."); erro.hidden = false; fichas[0][1].focus(); };
      b.focar = () => b.turno.no.querySelector("input").focus();
      const tirar = ui.botaoIcone("x", "Tirar este horário", () => { blocos.splice(blocos.indexOf(b), 1); b.no.remove(); somar(); });
      b.no = h("div", { class: "turno" }, b.turno.no, h("div", { class: "turno-dias", role: "group", "aria-label": "Dias deste horário" }, fichas.map((x) => x[1])), tirar, erro);
      blocos.push(b);
      lugar.append(b.no);
      return b;
    }
    const juntar = () => { const r = Array(7).fill(""); blocos.forEach((b) => { const t = b.turno.valor(); if (t) b.dias.forEach((d) => { r[d] = t; }); }); return r; };
    function somar() {
      blocos.forEach((b) => b.pintar());
      mais.querySelector("span").textContent = blocos.length ? "Outro horário em alguns dias" : "Definir o horário";
      const l = juntar(), n = l.filter(Boolean).length, x = R.semanaDaPessoa({ funcao: pessoa(), horarios: [{ de: "", dias: l }] }, R.segundaDe(U.hoje()), P.app.D.est.config);
      const avisos = x.avisos.filter((a) => a.tipo !== "domingo" && a.tipo !== "seguidos").map((a) => a.texto);
      if (l[0] && x.avisos.length && x.avisos.some((a) => a.tipo === "domingo")) avisos.push("trabalha todo domingo: marque na escala um de folga a cada três semanas");
      trocar(resumo, n > 0 && h("p", { class: "nota" }, U.plural(n, "dia", "dias") + " e " + COMUM.horas(x.minutos) + " por semana, sem contar os intervalos."),
        n > 0 && avisos.length > 0 && h("div", { class: "recado recado-alerta" }, icone("triangle-alert"), h("div", null, h("p", null, h("strong", null, "Confira: ")), h("ul", null, avisos.map((a) => h("li", null, a))))));
    }
    const turnos = Array.from(new Set(SEMANA.map(([d]) => dias[d]).filter(Boolean)));
    turnos.forEach((t) => bloco(t, SEMANA.map((x) => x[0]).filter((d) => dias[d] === t)));
    if (!turnos.length) bloco("", UTEIS);
    somar();
    return {
      no: h("div", { class: "prosa" }, lugar, h("div", null, mais), resumo), somar,
      /* os sete dias, a partir de domingo; null quando falta alguma coisa. Bloco sem hora nenhuma é como se não existisse. */
      ler() {
        for (const b of blocos) { if (b.turno.vazio()) continue; if (b.turno.ler() == null) return null; if (!b.dias.size) { b.semDias(); return null; } }
        return juntar();
      },
    };
  }

  /* ---------------- cadastro ---------------- */

  /* O mesmo formulário para cadastrar e para mudar */
  function ficha(u, op) {
    const A = P.app, D = A.D, novo = !u.id, eu = op && op.eu, hoje = U.hoje();
    const nome = ui.texto({ value: u.nome, maxlength: 60, autocapitalize: "words" }), funcao = ui.sugestoes({ value: u.funcao, maxlength: 40, placeholder: "Atendente, padeiro..." }, Array.from(D.est.usuarios.values()).map((x) => x.funcao).concat(FUNCOES));
    const telefone = ui.texto({ type: "tel", inputmode: "tel", value: u.telefone }), admissao = ui.data(u.admissao, { max: U.somaDias(hoje, 365) });
    const login = ui.texto({ value: u.login, maxlength: 30, autocapitalize: "none", spellcheck: "false" }), sangria = ui.chave("Pode fazer sangria", u.sangria, { ajuda: "Retira dinheiro da gaveta com a própria senha, e também paga despesa com ele." });
    const explica = h("p", { class: "nota" }), perfil = ui.segmentos(PERFIS, u.perfil, () => mostrar(), "Acesso ao aplicativo");
    const cNome = campo("Nome", nome, { classe: "campo-6 campo-tudo", ajuda: "Sai no cupom e no histórico." }), cFuncao = campo("Função", funcao, { classe: "campo-6 campo-tudo", opcional: true }), cAdmissao = campo("Admissão", admissao, { classe: "campo-6", opcional: true });
    const cLogin = campo("Usuário", login, { ajuda: "O que a pessoa digita para entrar. Sem espaço nem acento." });
    /* o horário em vigor, e o que já está combinado para depois */
    const vale = R.COMUM.horarioEm(u, hoje), depois = (u.horarios || []).filter((x) => x.de > hoje), dias = (vale || {}).dias || Array(7).fill("");
    const semana = semanaDeCostume(dias, () => funcao.ler()), desde = ui.data(hoje), cDesde = campo("Vale a partir de", desde, { classe: "campo-6", ajuda: "Os dias anteriores ficam na escala como estavam." }), futuro = h("div");
    let mexeu = !!u.login, combinados = depois.slice();
    const tinha = !!vale, mostrarDepois = () => trocar(futuro, combinados.map((x) => h("p", { class: "nota" }, "Já combinado: " + COMUM.textoHorarios([x]) + ". ", h("button", { type: "button", class: "elo", onclick: () => { combinados = combinados.filter((y) => y !== x); mostrarDepois(); } }, "Tirar"))));
    function mostrar() {
      const p = perfil.ler();
      explica.textContent = EXPLICA[p];
      cLogin.hidden = p === ACESSO.SEM; sangria.hidden = p !== ACESSO.USUARIO;
      if (p !== ACESSO.SEM && !mexeu) login.value = A.acesso.sugerirLogin(nome.value);
    }
    nome.addEventListener("input", () => { if (!mexeu) login.value = A.acesso.sugerirLogin(nome.value); });
    login.addEventListener("input", () => { mexeu = !!login.value; });
    funcao.entrada.addEventListener("input", () => semana.somar());
    mostrar();
    mostrarDepois();
    return {
      nome, campos: { nome: cNome, login: cLogin, admissao: cAdmissao },
      corpo: h("div", { class: "ficha-pessoa" },
        h("div", { class: "campos" }, cNome, cFuncao, campo("Telefone", telefone, { classe: "campo-6", opcional: true }), cAdmissao),
        h("section", { class: "secao" }, h("h2", null, "Acesso ao aplicativo"), perfil, explica, cLogin, sangria),
        h("section", { class: "secao" }, h("h2", null, "Horário de trabalho"), h("p", { class: "nota" }, "O da semana de costume. Folga trocada, férias e falta são marcadas na Escala." + (novo ? " Pode ficar para depois." : "")), semana.no, tinha && h("div", { class: "campos" }, cDesde), futuro),
        op && op.extra),
      /* null: falta alguma coisa no horário, e o campo já diz o quê */
      ler() {
        const l = semana.ler(), d = { nome: nome.ler(), funcao: funcao.ler(), telefone: telefone.ler(), admissao: admissao.ler(), login: login.ler(), perfil: perfil.ler(), sangria: perfil.ler() === ACESSO.USUARIO && sangria.ler() };
        if (!l) return null;
        const outros = (u.horarios || []).filter((x) => x.de <= hoje || combinados.indexOf(x) >= 0), mudou = JSON.stringify(l) !== JSON.stringify(dias), de = tinha ? desde.ler() || "" : "";
        /* o novo toma o lugar do que valia desse dia até hoje; sem data, de tudo que já passou */
        d.horarios = !mudou ? outros : outros.filter((x) => (de && x.de < de) || (x.de > hoje && x.de !== de)).concat({ de, dias: l });
        if (!novo && !mudou && outros.length === (u.horarios || []).length) delete d.horarios;
        if (eu) delete d.ativo;
        return d;
      },
    };
  }

  async function criar() {
    const A = P.app, f = ficha({ nome: "", funcao: "", telefone: "", admissao: "", login: "", perfil: ACESSO.USUARIO, sangria: false, horarios: [] });
    let d = null;
    const codigo = await dialogo({ titulo: "Cadastrar pessoa", classe: "dialogo-ficha", foco: f.nome, corpo: f.corpo,
      acoes: [{ texto: "Voltar", valor: null }, { texto: "Cadastrar", principal: true, ao: () => P.entrada.tentar(f.campos, async () => { d = f.ler(); if (!d) return undefined; return (await A.acesso.criarUsuario(d)) || "sem"; }) }] });
    if (!codigo) return;
    if (codigo === "sem") aviso(d.nome + " está no cadastro" + (d.horarios.some((x) => x.dias.some(Boolean)) ? " e na escala." : "."));
    else await P.entrada.mostrarPrimeiroAcesso(d.nome, A.acesso.limparLogin(d.login), codigo);
  }

  async function mudar(id) {
    const A = P.app, D = A.D, u = D.est.usuarios.get(id), eu = !!D.sessao && D.sessao.id === id;
    if (!u) return;
    const ativo = ui.chave("Trabalha na padaria", u.ativo, { ajuda: "Desligue quando a pessoa sair. Ela perde o acesso e some da escala, e o que fez continua no histórico, com o nome dela." });
    let ver = () => {}, d = null, codigo = "";
    const f = ficha(u, { eu, extra: h("section", { class: "secao" }, !eu && ativo, h("p", null, h("button", { type: "button", class: "elo", onclick: () => ver() }, "Ver o que " + (eu ? "você" : "esta pessoa") + " fez"))) });
    const r = await dialogo({ titulo: u.nome, sub: [eu && "É você", u.funcao].filter(Boolean).join(", "), classe: "dialogo-ficha", foco: ui.toque() ? ".botao-icone" : f.nome, corpo: ({ fechar }) => { ver = () => { fechar(""); P.telas.relatorios.verPessoa(id); }; return f.corpo; },
      acoes: [!eu && ACESSO.entra(u) && { texto: "Dar código novo", icone: "key-round", valor: "codigo" }, { texto: "Salvar", principal: true, ao: () => P.entrada.tentar(f.campos, async () => {
        d = f.ler();
        if (!d) return undefined;
        const saiu = u.ativo && !eu && !ativo.ler();
        if (eu && d.perfil !== u.perfil && !(await ui.confirmar({ titulo: "Deixar de ser administrador?", texto: "Você perde agora o acesso aos relatórios, aos preços e aos ajustes. Só outro administrador pode devolver.", sim: "Mudar o meu acesso", perigo: true }))) return undefined;
        codigo = await A.acesso.mudarUsuario(id, Object.assign(d, eu ? {} : { ativo: ativo.ler() }));
        return codigo ? "acesso" : ACESSO.entra(u) && (saiu || d.perfil === ACESSO.SEM) ? "desligou" : "ok";
      }) }].filter(Boolean) });
    if (r === "ok") aviso("Cadastro salvo.");
    else if (r === "acesso") await P.entrada.mostrarPrimeiroAcesso(d.nome, A.acesso.limparLogin(d.login), codigo);
    else if (r === "desligou") {
      if (D.conexao) await dialogo({ titulo: "Acesso desligado", classe: "dialogo-pequeno", corpo: h("div", { class: "prosa" }, h("p", null, u.nome + " não entra mais em nenhum aparelho, e a planilha recusa o que vier com o nome dessa pessoa."), h("p", null, "Se ela usava o próprio celular, troque também a chave em Ajustes > Planilha. Sem isso, aquele aparelho continua recebendo os dados.")),
        acoes: [{ texto: "Ir para Planilha", valor: true }, { texto: "Entendi", principal: true, valor: false }] }).then((ir) => { if (ir) A.ir("ajustes/planilha"); });
      else aviso("Acesso de " + u.nome + " desligado.");
    } else if (r === "codigo" && (await ui.confirmar({ titulo: "Dar código novo a " + u.nome + "?", texto: "A senha atual deixa de valer agora. A pessoa entra com o código e cria outra.", sim: "Dar código novo" }))) {
      await P.entrada.mostrarPrimeiroAcesso(u.nome, u.login, await A.acesso.codigoNovo(id));
    }
  }

  function montar(lugar) {
    const A = P.app, D = A.D, lista = h("div"), eu = h("div");
    const tempo = ui.escolha(TEMPOS.map((x) => ({ v: String(x[0]), t: x[1] })), "15", { onchange: acao(async () => { await A.mudarTrava(+tempo.ler()); aviso("Tempo salvo neste aparelho."); }) });
    A.acesso.trava().then((m) => { tempo.value = String(m); }).catch(ui.erro);
    const marca = { sim: () => [icone("circle-check"), h("span", null, "Sim")], com: () => [icone("key-round"), h("span", null, "Com autorização")], senha: () => [icone("key-round"), h("span", null, "Se tiver permissão")], nao: () => [icone("minus"), h("span", null, "Não")] };
    trocar(lugar, lista, eu,
      ui.cartao("O que cada acesso faz", ui.tabela({ legenda: "O que cada acesso faz", densa: true, linhas: PODE, colunas: [{ t: "", leitor: "O que pode fazer", v: (x) => x[0] }, { t: "Usuário", v: (x) => h("span", { class: ["pode", "pode-" + (x[1] === "senha" ? "com" : x[1])] }, marca[x[1]]()) }, { t: "Administrador", so: "medio", v: () => h("span", { class: "pode pode-sim" }, marca.sim()) }] }),
        { sub: "“Com autorização” pede, na hora, a senha de um administrador, e os dois nomes ficam no histórico. A sangria pede sempre a senha de quem retira." }),
      ui.cartao("Tela parada", h("div", { class: "campos" }, campo("Pedir a senha de novo depois de", tempo, { classe: "campo-6 campo-tudo", ajuda: "Conta o tempo sem ninguém tocar na tela. Vale para este aparelho." }))),
      ui.cartao("Até onde vai esta proteção", h("div", { class: "prosa" },
        h("p", null, D.conexao ? "Tudo que muda dados vai assinado por quem fez, e a planilha confere a assinatura e o acesso antes de aceitar. Quem mexe direto na planilha pelo Google não passa por aqui: aparece no histórico como “Planilha”." : "Neste aparelho, cada mudança fica registrada com o nome de quem fez. Com a planilha ligada, ela também confere o acesso antes de aceitar."),
        h("p", null, "Ver é diferente de mudar: cada aparelho guarda uma cópia dos dados para funcionar sem internet. Os custos e relatórios ficam fora da tela de quem é Usuário, mas quem entende de computador consegue ler o que está no próprio aparelho. Ligue só aparelhos de confiança."))));
    const desenhar = () => {
      const todos = Array.from(D.est.usuarios.values()).sort((a, b) => (a.ativo === b.ativo ? a.nome.localeCompare(b.nome, "pt-BR") : a.ativo ? -1 : 1)), s = D.sessao, hoje = U.hoje();
      const horario = (u) => { const x = COMUM.horarioEm(u, hoje); return x && x.dias.some(Boolean) ? COMUM.textoHorarios([{ de: "", dias: x.dias.map((t) => t.replace(/\/\d+$/, "/0")) }]).split("; ").map((t, k) => [k > 0 && h("br"), t]) : h("span", { class: "fraco" }, "Sem horário"); };
      trocar(lista, ui.cartao("Pessoas", todos.length ? ui.tabela({ legenda: "Funcionários", linhas: todos, aoClicar: (u) => mudar(u.id).catch(ui.erro), classe: (u) => !u.ativo && "linha-apagada",
        colunas: [{ t: "Nome", v: (u) => h("span", { class: "com-rosto" }, P.entrada.rosto(u.nome), h("span", null, u.nome, h("small", null, [u.funcao, s && s.id === u.id && "é você"].filter(Boolean).join(", ") || u.login))) }, { t: "Horário", so: "medio", v: horario },
          { t: "Acesso", v: (u) => [u.perfil, ACESSO.retira(u) && h("small", null, "faz sangria")] }, { t: "Situação", v: situacao }] }) : ui.vazio("Ninguém cadastrado ainda."),
      { sub: "Cada pessoa com o próprio acesso: é assim que o histórico mostra quem fez cada coisa. Toque em alguém para mudar o cadastro, o acesso ou o horário." }));
      const adm = !!s && s.perfil === ACESSO.ADMIN, recupera = adm && !!((D.est.usuarios.get(s.id) || {}).acesso || {}).rec;
      trocar(eu, s && ui.cartao("O meu acesso", h("div", { class: "acoes-form" }, botao("Trocar minha senha", { icone: "key-round", ao: acao(P.entrada.trocarSenha) }), adm && botao("Gerar código de recuperação", { icone: "shield-check", ao: acao(async () => {
        if (!recupera || await ui.confirmar({ titulo: "Gerar outro código?", texto: "O anterior deixa de valer. O novo aparece uma vez só: anote na hora.", sim: "Gerar" })) await P.entrada.mostrarRecuperacao(await A.acesso.novaRecuperacao());
      }) })), { sub: !adm ? "" : recupera ? "O código de recuperação deixa você criar outra senha se esquecer a sua. Guarde fora do balcão." : "Falta gerar o seu código de recuperação. É ele que deixa você criar outra senha se esquecer a sua." }));
    };
    desenhar();
    return desenhar;
  }

  P.telas.funcionarios = {
    montar(el) {
      const lugar = h("div", { class: "prosa-larga" });
      el.append(h("div", { class: "pagina pagina-estreita" }, h("header", { class: "topo" }, h("h1", null, "Funcionários"), h("div", { class: "topo-acoes" }, botao("Ver a escala", { icone: "calendar-days", ao: () => P.app.ir("escala") }), botao("Cadastrar pessoa", { tipo: "principal", icone: "user-plus", ao: acao(criar) }))), lugar));
      return { atualizar: montar(lugar) };
    },
  };
  P.equipe = { montar, PODE, campoTurno, mudar };
})((globalThis.Padaria = globalThis.Padaria || {}));
