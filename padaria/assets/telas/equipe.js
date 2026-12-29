/* Padaria: usuários. Quem tem acesso, com que perfil, e o que fazer quando alguém entra, sai ou esquece a senha.
   As regras de cada perfil estão em regras.js (ACESSO). */
(function (P) {
  "use strict";
  const U = P.util, ui = P.ui, { ACESSO } = P.regras;
  const { h, trocar, icone, botao, aviso, acao, dialogo, campo } = ui;

  const PERFIS = [{ v: ACESSO.USUARIO, t: "Usuário" }, { v: ACESSO.ADMIN, t: "Administrador" }];
  const EXPLICA = {
    [ACESSO.USUARIO]: "Vende, anota encomenda, imprime etiqueta, cuida do caixa em que trabalha, lança produção e perda, anota e recebe fiado. Não vê custo, lucro nem relatórios.",
    [ACESSO.ADMIN]: "Faz tudo: preços, custos, estoque, contas, relatórios, usuários e ajustes. Autoriza com a senha dele o que passa do limite dos outros.",
  };
  /* sim, com: pede a senha de um administrador na hora, não */
  const PODE = [
    ["Vender, imprimir e reimprimir o cupom", "sim"], ["Abrir, movimentar e fechar o caixa do aparelho", "sim"], ["Lançar produção e perda", "sim"], ["Anotar e receber fiado", "sim"], ["Pagar despesa miúda com dinheiro da gaveta", "sim"],
    ["Anotar, mudar e entregar encomenda", "sim"], ["Imprimir etiquetas e plaquinhas", "sim"],
    ["Desconto abaixo da margem mínima", "com"], ["Fiado acima do limite do cliente", "com"], ["Cancelar venda ou devolver uma parte", "com"], ["Cancelar encomenda que tem sinal", "com"], ["Compra e contagem de estoque", "com"],
    ["Ver custos, margem, financeiro e relatórios", "nao"], ["Mudar preços, promoções e cadastro de produtos", "nao"], ["Limite de fiado dos clientes", "nao"], ["Usuários, ajustes, planilha e cópia", "nao"],
  ];
  const TEMPOS = [[5, "5 minutos"], [15, "15 minutos"], [30, "30 minutos"], [60, "1 hora"], [0, "Nunca, só quando alguém sair"]];

  function situacao(u) {
    if (!u.ativo) return ui.selo("Desligado");
    if (!u.acesso) return ui.selo("Sem senha", "alerta");
    return u.acesso.trocar ? ui.selo("Falta criar a senha", "alerta") : ui.selo("Ativo", "bom");
  }

  /* Nome, usuário e perfil: o mesmo formulário para criar e para mudar */
  function ficha(u, extra) {
    const A = P.app, nome = ui.texto({ value: u.nome, maxlength: 60, autocapitalize: "words" }), login = ui.texto({ value: u.login, maxlength: 30, autocapitalize: "none", spellcheck: "false" });
    const explica = h("p", { class: "nota" }), perfil = ui.segmentos(PERFIS, u.perfil, (v) => mudar(v), "Perfil"), mudar = (v) => { explica.textContent = EXPLICA[v]; };
    const cNome = campo("Nome", nome, { ajuda: "Sai no cupom e no histórico." }), cLogin = campo("Usuário", login, { ajuda: "O que a pessoa digita para entrar. Sem espaço nem acento." });
    let mexeu = !!u.login;
    nome.addEventListener("input", () => { if (!mexeu) login.value = A.acesso.sugerirLogin(nome.value); });
    login.addEventListener("input", () => { mexeu = !!login.value; });
    mudar(u.perfil);
    return { corpo: h("div", { class: "prosa" }, cNome, cLogin, h("div", { class: "campo" }, h("p", { class: "rotulo" }, "Perfil"), perfil), explica, extra), campos: { nome: cNome, login: cLogin }, nome, ler: () => ({ nome: nome.ler(), login: login.ler(), perfil: perfil.ler() }) };
  }

  async function criar() {
    const A = P.app, f = ficha({ nome: "", login: "", perfil: ACESSO.USUARIO });
    let d;
    const codigo = await dialogo({ titulo: "Novo usuário", classe: "dialogo-pequeno", foco: f.nome, corpo: f.corpo,
      acoes: [{ texto: "Voltar", valor: "" }, { texto: "Criar acesso", principal: true, ao: () => P.entrada.tentar(f.campos, () => { d = f.ler(); return A.acesso.criarUsuario(d); }) }] });
    if (codigo) await P.entrada.mostrarPrimeiroAcesso(d.nome, A.acesso.limparLogin(d.login), codigo);
  }

  async function mudar(id) {
    const A = P.app, D = A.D, u = D.est.usuarios.get(id), eu = D.sessao && D.sessao.id === id;
    if (!u) return;
    const ativo = ui.chave("Pode entrar", u.ativo, { ajuda: "Desligue quando a pessoa sair da equipe. O que ela fez continua no histórico, com o nome dela." });
    const f = ficha(u, [!eu && ativo, h("p", null, h("button", { type: "button", class: "elo", onclick: () => ver() }, "Ver o que " + (eu ? "você" : "esta pessoa") + " fez"))]);
    let ver = () => {};
    const r = await dialogo({ titulo: u.nome, sub: eu ? "É você." : "", classe: "dialogo-pequeno", foco: f.nome, corpo: ({ fechar }) => { ver = () => { fechar(""); P.telas.relatorios.verPessoa(id); }; return f.corpo; },
      acoes: [!eu && { texto: "Dar código novo", icone: "key-round", valor: "codigo" }, { texto: "Salvar", principal: true, ao: () => P.entrada.tentar(f.campos, async () => {
        const d = f.ler(), desligou = u.ativo && !eu && !ativo.ler();
        if (eu && d.perfil !== u.perfil && !(await ui.confirmar({ titulo: "Deixar de ser administrador?", texto: "Você perde agora o acesso aos relatórios, aos preços e aos ajustes. Só outro administrador pode devolver.", sim: "Mudar o meu perfil", perigo: true }))) return undefined;
        await A.acesso.mudarUsuario(id, Object.assign(d, eu ? {} : { ativo: ativo.ler() }));
        return desligou ? "desligou" : "ok";
      }) }].filter(Boolean) });
    if (r === "ok") aviso("Cadastro salvo.");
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
    const marca = { sim: () => [icone("circle-check"), h("span", null, "Sim")], com: () => [icone("key-round"), h("span", null, "Com autorização")], nao: () => [icone("minus"), h("span", null, "Não")] };
    trocar(lugar, lista, eu,
      ui.cartao("O que cada perfil faz", ui.tabela({ legenda: "O que cada perfil faz", densa: true, linhas: PODE, colunas: [{ t: "", leitor: "O que pode fazer", v: (x) => x[0] }, { t: "Usuário", v: (x) => h("span", { class: ["pode", "pode-" + x[1]] }, marca[x[1]]()) }, { t: "Administrador", so: "medio", v: () => h("span", { class: "pode pode-sim" }, marca.sim()) }] }),
        { sub: "“Com autorização” pede, na hora, a senha de um administrador. Os dois nomes ficam no histórico." }),
      ui.cartao("Tela parada", h("div", { class: "campos" }, campo("Pedir a senha de novo depois de", tempo, { classe: "campo-6 campo-tudo", ajuda: "Conta o tempo sem ninguém tocar na tela. Vale para este aparelho." }))),
      ui.cartao("Até onde vai esta proteção", h("div", { class: "prosa" },
        h("p", null, D.conexao ? "Tudo que muda dados vai assinado por quem fez, e a planilha confere a assinatura e o perfil antes de aceitar. Quem mexe direto na planilha pelo Google não passa por aqui: aparece no histórico como “Planilha”." : "Neste aparelho, cada mudança fica registrada com o nome de quem fez. Com a planilha ligada, ela também confere o perfil antes de aceitar."),
        h("p", null, "Ver é diferente de mudar: cada aparelho guarda uma cópia dos dados para funcionar sem internet. Os custos e relatórios ficam fora da tela de quem é Usuário, mas quem entende de computador consegue ler o que está no próprio aparelho. Ligue só aparelhos de confiança."))));
    const desenhar = () => {
      const todos = Array.from(D.est.usuarios.values()).sort((a, b) => (a.ativo === b.ativo ? a.nome.localeCompare(b.nome, "pt-BR") : a.ativo ? -1 : 1)), s = D.sessao;
      trocar(lista, ui.cartao("Pessoas", todos.length ? ui.tabela({ legenda: "Pessoas com acesso", linhas: todos, aoClicar: (u) => mudar(u.id).catch(ui.erro), classe: (u) => !u.ativo && "linha-apagada",
        colunas: [{ t: "Nome", v: (u) => h("span", { class: "com-rosto" }, P.entrada.rosto(u.nome), h("span", null, u.nome, h("small", null, u.login + (s && s.id === u.id ? ", é você" : "")))) }, { t: "Perfil", v: (u) => u.perfil }, { t: "Situação", v: situacao }] }) : ui.vazio("Ninguém cadastrado ainda."),
      { sub: "Uma pessoa, um acesso: é assim que o histórico mostra quem fez cada coisa. Toque em alguém para mudar o perfil, dar um código novo ou desligar." }));
      const adm = !!s && s.perfil === ACESSO.ADMIN, recupera = adm && !!((D.est.usuarios.get(s.id) || {}).acesso || {}).rec;
      trocar(eu, s && ui.cartao("O meu acesso", h("div", { class: "acoes-form" }, botao("Trocar minha senha", { icone: "key-round", ao: acao(P.entrada.trocarSenha) }), adm && botao("Gerar código de recuperação", { icone: "shield-check", ao: acao(async () => {
        if (!recupera || await ui.confirmar({ titulo: "Gerar outro código?", texto: "O anterior deixa de valer. O novo aparece uma vez só: anote na hora.", sim: "Gerar" })) await P.entrada.mostrarRecuperacao(await A.acesso.novaRecuperacao());
      }) })), { sub: !adm ? "" : recupera ? "O código de recuperação deixa você criar outra senha se esquecer a sua. Guarde fora do balcão." : "Falta gerar o seu código de recuperação. É ele que deixa você criar outra senha se esquecer a sua." }));
    };
    desenhar();
    return desenhar;
  }

  P.telas.usuarios = {
    montar(el) {
      const lugar = h("div", { class: "prosa-larga" });
      el.append(h("div", { class: "pagina pagina-estreita" }, h("header", { class: "topo" }, h("h1", null, "Usuários"), h("div", { class: "topo-acoes" }, botao("Novo usuário", { tipo: "principal", icone: "user-plus", ao: acao(criar) }))), lugar));
      return { atualizar: montar(lugar) };
    },
  };
  P.equipe = { montar, PODE };
})((globalThis.Padaria = globalThis.Padaria || {}));
