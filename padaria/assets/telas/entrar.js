/* Padaria: a porta. Primeiro uso, cadastro de quem administra, entrada com usuário e senha,
   e as janelas que tratam de pessoas: trocar a senha, trocar de usuário, autorizar.
   As regras estão em acesso.js. Aqui é só a conversa com quem está na frente da tela. */
(function (P) {
  "use strict";
  const U = P.util, ui = P.ui, { ACESSO } = P.regras;
  const { h, trocar, icone, botao, aviso, acao, dialogo, campo } = ui;
  const SENHA_EXEMPLO = "padaria";

  /* ---------------- peças ---------------- */

  const primeiroNome = (nome) => String(nome || "").trim().split(/\s+/)[0] || "";
  const iniciais = (nome) => { const p = String(nome || "").trim().split(/\s+/).filter((x) => !/^(d[aeo]s?|e)$/i.test(x)); return ((p[0] || "?").charAt(0) + (p.length > 1 ? p[p.length - 1].charAt(0) : "")).toUpperCase(); };
  const rosto = (nome) => h("span", { class: "rosto", "aria-hidden": "true" }, iniciais(nome));
  const marca = (classe) => { const logo = P.app.D.est.config.logo; return logo ? h("span", { class: ["marca", "marca-logo", classe] }, h("img", { src: logo, alt: "" })) : h("span", { class: ["marca", classe] }, h("img", { src: "assets/icones/icone.svg", alt: "", width: 64, height: 64 })); };

  /* Os erros de acesso.js dizem de que campo são. Os outros seguem o caminho comum, de aviso no rodapé. */
  async function tentar(campos, f) {
    Object.keys(campos).forEach((k) => campos[k].dizer(""));
    try { return await f(); } catch (e) {
      const c = campos[e.campo];
      if (!c) throw e;
      c.dizer(e.message, "erro");
      const alvo = c.querySelector("input, select");
      alvo.focus();
      if (alvo.select) alvo.select();
      return undefined;
    }
  }
  function senha(op) {
    const e = h("input", Object.assign({ type: "password", autocomplete: "current-password", maxlength: 80, spellcheck: "false", autocapitalize: "none" }, op));
    const olho = ui.botaoIcone("eye", "Mostrar a senha", () => {
      const ver = e.type === "password";
      e.type = ver ? "text" : "password";
      trocar(olho, icone(ver ? "eye-off" : "eye"));
      olho.title = ver ? "Esconder a senha" : "Mostrar a senha";
      olho.setAttribute("aria-label", olho.title);
      e.focus();
    });
    const caixa = h("span", { class: "entrada entrada-senha" }, e, olho);
    caixa.entrada = e;
    caixa.ler = () => e.value;
    return caixa;
  }
  /* A senha nova é digitada duas vezes, porque ninguém consegue ver nem recuperar o que foi escrito */
  function senhaNova() {
    const a = senha({ autocomplete: "new-password" }), b = senha({ autocomplete: "new-password" });
    const nova = campo("Senha nova", a, { classe: "campo-6 campo-tudo", ajuda: "Pelo menos " + P.app.acesso.MINIMO + " letras ou números." }), repete = campo("Repita a senha", b, { classe: "campo-6 campo-tudo" });
    return { nova, repete, entrada: a.entrada, ler: () => { if (a.ler() !== b.ler() && a.ler()) throw Object.assign(new Error("As duas não estão iguais."), { campo: "repete" }); return a.ler(); } };
  }

  /* Código que só aparece uma vez: primeiro acesso de alguém ou recuperação de quem administra */
  function mostrarCodigo(d) {
    const linhas = [{ t: P.app.D.est.config.nome || "Padaria", c: 1, f: 1 }, { fio: 1 }, { t: d.titulo, c: 1 }, { t: d.codigo, c: 1, f: 1, g: 1 }].concat(d.dados || [], { fio: 1 }, { t: d.papel, c: 1 });
    return dialogo({
      titulo: d.titulo, classe: "dialogo-pequeno", persistente: true, foco: ".dialogo-pe .botao-principal",
      corpo: h("div", { class: "prosa" }, h("p", { class: "codigo-grande" }, d.codigo), [].concat(d.texto).map((t) => h("p", null, t)),
        h("div", { class: "acoes-form" }, botao("Copiar", { icone: "copy", classe: "botao-pequeno", ao: acao(async () => { if (await ui.copiar(d.codigo)) aviso("Código copiado."); }) }), botao("Imprimir", { icone: "printer", classe: "botao-pequeno", ao: acao(() => P.impressao.imprimir(linhas, false)) }))),
      acoes: [{ texto: d.sair || "Já anotei", principal: true, valor: true }],
    });
  }
  const mostrarRecuperacao = (codigo) => mostrarCodigo({
    titulo: "Código de recuperação", codigo, papel: "Guarde fora da vista do balcão.",
    texto: ["Anote e guarde fora do balcão. Se você esquecer a senha, é ele que deixa criar outra.", "Serve uma vez só e não aparece de novo. Para gerar outro, abra o menu Funcionários."],
  });
  const mostrarPrimeiroAcesso = (nome, login, codigo) => mostrarCodigo({
    titulo: "Código de " + primeiroNome(nome), codigo, papel: "Na primeira entrada, este código vale como senha. O sistema pede uma senha nova em seguida.", dados: [{ e: "Usuário", d: login }],
    texto: [h("span", null, "Passe a ", nome, " o usuário ", h("strong", null, login), " e este código. Na primeira entrada ele vale como senha, e em seguida o sistema pede uma senha que só a própria pessoa conhece."), "Não aparece de novo. Se perder, gere outro na ficha da pessoa."], sair: "Pronto",
  });

  /* ---------------- janelas ---------------- */

  /* Autoriza uma única coisa. Devolve quem autorizou, ou false. */
  async function pedirAdministrador(texto) {
    const A = P.app, adms = A.D.administradores(), so = adms.length === 1, s = senha({ autocomplete: "off" });
    if (!adms.length) throw new Error("Não há administrador ativo para autorizar.");
    const quem = ui.escolha(adms.map((u) => ({ v: u.login, t: u.nome })), adms[0].login);
    const cQuem = campo("Administrador", quem), cSenha = campo("Senha de " + (so ? adms[0].nome : "administrador"), s, { ajuda: A.D.exemplo ? "No exemplo, a senha é “" + SENHA_EXEMPLO + "”." : "" });
    const r = await dialogo({
      titulo: "Precisa de um administrador", sub: texto, classe: "dialogo-pequeno", foco: s.entrada, corpo: h("div", { class: "prosa" }, !so && cQuem, cSenha),
      acoes: [{ texto: "Voltar", valor: false }, { texto: "Autorizar", icone: "key-round", principal: true, ao: () => tentar({ login: so ? cSenha : cQuem, senha: cSenha }, () => A.acesso.liberar(quem.ler(), s.ler())) }],
    });
    return r || false;
  }

  async function trocarSenha() {
    const A = P.app, atual = senha(), n = senhaNova(), cAtual = campo("Senha atual", atual);
    const ok = await dialogo({ titulo: "Trocar minha senha", sub: "Vale em todos os aparelhos ligados à planilha.", classe: "dialogo-pequeno", foco: atual.entrada, corpo: h("div", { class: "campos" }, cAtual, n.nova, n.repete),
      acoes: [{ texto: "Voltar", valor: false }, { texto: "Trocar", principal: true, ao: () => tentar({ atual: cAtual, nova: n.nova, repete: n.repete }, async () => { const nova = n.ler(); await A.acesso.trocarSenha(atual.ler(), nova); return true; }) }] });
    if (ok) aviso("Senha trocada.");
  }

  async function recuperar(login) {
    const A = P.app, usuario = ui.texto({ value: login || "", autocapitalize: "none", spellcheck: "false" }), codigo = ui.texto({ placeholder: "XXXX-XXXX-XXXX", autocapitalize: "characters", spellcheck: "false" }), n = senhaNova();
    const cUsuario = campo("Usuário", usuario), cCodigo = campo("Código de recuperação", codigo, { ajuda: "O último que apareceu para você." });
    const proximo = await dialogo({
      titulo: "Criar outra senha", classe: "dialogo-pequeno", foco: login ? codigo : usuario,
      corpo: h("div", { class: "prosa" }, h("p", null, "Quem é Usuário pede um código novo a um administrador, que gera no menu Funcionários."), h("p", null, "Administrador usa o código de recuperação:"), h("div", { class: "campos" }, cUsuario, cCodigo, n.nova, n.repete),
        h("p", { class: "nota" }, "Sem o código: quem é dono da planilha abre nela o menu Padaria > Recuperar o acesso de um administrador.")),
      acoes: [{ texto: "Voltar", valor: "" }, { texto: "Criar senha", principal: true, ao: () => tentar({ login: cUsuario, codigo: cCodigo, nova: n.nova, repete: n.repete }, async () => { const nova = n.ler(); return A.acesso.recuperar(usuario.ler(), codigo.ler(), nova); }) }],
    });
    if (proximo) await mostrarRecuperacao(proximo);
  }

  /* Quem está usando: trocar de pessoa em um toque, trocar a senha, sair */
  async function pessoa() {
    const A = P.app, D = A.D, eu = D.est.usuarios.get(D.sessao.id), outros = (D.exemplo ? Array.from(D.est.usuarios.values()).filter(ACESSO.entra) : await A.acesso.recentes()).filter((u) => u.id !== eu.id);
    const r = await dialogo({
      titulo: eu.nome, sub: eu.perfil + ", usuário " + eu.login, classe: "dialogo-pequeno", foco: ".opcao",
      corpo: ({ fechar }) => h("div", { class: "prosa" },
        outros.length > 0 && h("div", null, h("p", { class: "rotulo" }, D.exemplo ? "Ver como outra pessoa" : "Trocar para"), h("div", { class: "pessoas" }, outros.map((u) => botaoPessoa(u, false, () => fechar({ id: u.id }))))),
        h("div", { class: "opcoes" },
          h("button", { type: "button", class: "opcao", onclick: () => fechar("senha") }, icone("key-round"), h("strong", null, "Trocar minha senha"), icone("chevron-right"), h("span", null, "Só você fica sabendo a nova")),
          A.adm() && h("button", { type: "button", class: "opcao", onclick: () => fechar("funcionarios") }, icone("users"), h("strong", null, "Funcionários"), icone("chevron-right"), h("span", null, "Cadastrar pessoas, dar acesso e definir horários")),
          h("button", { type: "button", class: "opcao", onclick: () => fechar("sair") }, icone("log-out"), h("strong", null, "Sair"), icone("chevron-right"), h("span", null, "O cupom em andamento continua guardado")))),
    });
    if (r === "senha") await trocarSenha();
    else if (r === "funcionarios") A.ir("funcionarios");
    else if (r === "sair") A.sair();
    else if (r && r.id) {
      if (D.exemplo) await A.segurar(() => A.acesso.entrar(D.est.usuarios.get(r.id).login, SENHA_EXEMPLO)); // dados inventados: ver como o outro perfil não pede senha
      else A.sair(r.id);
    }
  }
  const botaoPessoa = (u, escolhida, ao) => h("button", { type: "button", class: "pessoa", "aria-pressed": String(!!escolhida), "data-id": u.id, onclick: ao }, rosto(u.nome), h("span", null, h("strong", null, u.nome), h("small", null, u.perfil)));

  /* ---------------- a porta ---------------- */

  /* Relógio grande: a tela de entrada fica parada no balcão, então que sirva para alguma coisa */
  function relogio() {
    const hora = h("p", { class: "relogio" }), dia = h("p", null);
    const acertar = () => { const a = U.hoje(); hora.textContent = U.hora(U.agora()); dia.textContent = U.diaExtenso(a).replace(/^./, (x) => x.toUpperCase()) + ", " + +a.slice(8) + " de " + U.MESES[+a.slice(5, 7) - 1]; };
    acertar();
    const t = setInterval(acertar, 5000);
    return { no: h("div", { class: "so-largo" }, hora, dia), parar: () => clearInterval(t) };
  }
  const formulario = (campos, texto, enviar, extra) => h("form", { class: "prosa", novalidate: true, onsubmit: (e) => { e.preventDefault(); enviar({ currentTarget: e.submitter }); } }, campos, h("div", { class: "acoes-form" }, botao(texto, { tipo: "principal", enviar: true, classe: "botao-largo" })), extra);

  function montar(el, qual) {
    const A = P.app, D = A.D;
    let parar = () => {}, atualizar = () => {};
    const simples = (...partes) => { parar(); parar = () => {}; trocar(el, h("div", { class: "boas-vindas" }, h("div", null, partes))); };
    const topo = (titulo, texto) => h("header", null, marca(), h("h1", null, titulo), texto && h("p", null, texto));
    const voltar = (ao) => h("div", null, h("button", { type: "button", class: "elo", onclick: ao }, "Voltar"));

    /* primeira tela de um aparelho novo */
    function inicio() {
      const opcao = (i, t, d, ao) => h("button", { type: "button", class: "opcao", onclick: acao(ao) }, icone(i), h("strong", null, t), icone("chevron-right"), h("span", null, d));
      simples(topo("Vendas, estoque e caixa da padaria", "Funciona sem internet e sem mensalidade. Os dados ficam neste aparelho e, se quiser, em uma planilha do seu Google Drive."),
        h("div", { class: "opcoes" },
          opcao("play", "Ver com dados de exemplo", "Uma padaria inventada, com dois meses de vendas. Bom para conhecer.", A.usarExemplo),
          opcao("croissant", "Começar a minha padaria", "Crie o seu acesso e cadastre os produtos. A planilha pode ser ligada depois.", primeiro),
          opcao("sheet", "Já tenho a planilha", "Ligar este aparelho à planilha da padaria.", ligar)),
        h("p", { class: "nota" }, "Trocou de aparelho e não usa a planilha? ", h("button", { type: "button", class: "elo", onclick: acao(() => P.telas.ajustes.restaurarCopia()) }, "Restaurar uma cópia"), "."), P.instalacao.chamada());
      /* no iPhone, o que for feito no Safari não passa para o aplicativo instalado */
      if (P.instalacao.iphone() && P.instalacao.falta()) el.querySelector(".opcoes").before(h("div", { class: "recado recado-alerta" }, icone("monitor-smartphone"), h("div", null, h("p", null, h("strong", null, "Instale antes de começar."), " No Safari, os dados somem depois de 7 dias sem uso."), h("button", { type: "button", class: "elo", onclick: acao(P.instalacao.abrir) }, "Como instalar"))));
    }

    /* quem cria a padaria é o primeiro administrador */
    function primeiro() {
      const cfg = D.est.config, casa = ui.texto({ value: cfg.nome, maxlength: 60, autocomplete: "organization" }), nome = ui.texto({ maxlength: 60, autocomplete: "name" }), login = ui.texto({ maxlength: 30, autocapitalize: "none", spellcheck: "false", autocomplete: "username" }), n = senhaNova();
      const cCasa = campo("Nome da padaria", casa), cNome = campo("Seu nome", nome, { classe: "campo-6 campo-tudo", ajuda: "Sai no cupom, como atendimento." }), cLogin = campo("Usuário", login, { classe: "campo-6 campo-tudo", ajuda: "É o que você digita para entrar." });
      let mexeu = false;
      nome.addEventListener("input", () => { if (!mexeu) login.value = A.acesso.sugerirLogin(nome.value); });
      login.addEventListener("input", () => { mexeu = !!login.value; });
      const criar = acao(async () => {
        const ja = D.iniciado && D.est.produtos.size > 0;
        const codigo = await tentar({ nome: cNome, login: cLogin, nova: n.nova, repete: n.repete }, () => A.segurar(() => A.acesso.criarPrimeiro({ padaria: casa.ler(), nome: nome.ler(), login: login.ler(), senha: n.ler() })));
        if (!codigo) return;
        A.ir(ja ? "vender" : "ajustes/padaria");
        await mostrarRecuperacao(codigo);
      });
      simples(topo("Crie o seu acesso", D.iniciado ? "Esta padaria ainda não tem usuários. O primeiro é o de quem administra." : "Você será o administrador: vê custos e relatórios, muda preços e cadastra o resto da equipe."),
        formulario(h("div", { class: "campos" }, cCasa, cNome, cLogin, n.nova, n.repete), "Criar e entrar", criar), !D.iniciado && voltar(inicio));
      (cfg.nome ? nome : casa).focus();
    }

    /* O convite resolve com uma colagem só. Endereço e chave ficam para quem não tem outro aparelho por perto. */
    function ligar() {
      const convite = ui.texto({ type: "url", inputmode: "url", placeholder: "https://...#conectar=...", spellcheck: "false", autocapitalize: "none", autocomplete: "off" }), cConvite = campo("Convite", convite);
      const url = ui.texto({ type: "url", inputmode: "url", placeholder: "https://script.google.com/macros/s/.../exec", spellcheck: "false" }), chave = ui.texto({ spellcheck: "false", autocapitalize: "none" }), cUrl = campo("Endereço do App da Web", url), cChave = campo("Chave", chave);
      /* com o campo vazio, o botão cola e liga: quem acabou de copiar o convite não precisa de mais nada */
      const ok = botao("", { tipo: "principal", enviar: true, classe: "botao-largo" }), rotular = () => trocar(ok, convite.ler() ? h("span", null, "Ligar") : [icone("clipboard-paste"), h("span", null, "Colar convite")]);
      const comConvite = acao(async () => {
        if (!convite.ler()) {
          try { convite.value = (await navigator.clipboard.readText()).trim(); } catch (e) { convite.focus(); cConvite.dizer("Toque no campo e escolha Colar.", "alerta"); return; }
          rotular();
        }
        const con = P.lerConvite(convite.ler());
        cConvite.dizer(con ? "" : convite.ler() ? "Isso não é um convite da Padaria. Ele começa com https e tem “#conectar=” no meio." : "Não há nada copiado. Copie o convite e volte aqui.", con ? "" : "erro");
        if (con) await P.telas.ajustes.receberConvite(con); else convite.focus();
      });
      convite.addEventListener("input", rotular);
      rotular();
      const tentarLigar = acao(async () => {
        cUrl.dizer(""); cChave.dizer("");
        if (P.lerConvite(url.ler())) { await P.telas.ajustes.receberConvite(P.lerConvite(url.ler())); return; } // colou o convite no campo de baixo
        if (!url.ler()) { cUrl.dizer("Cole o endereço que termina em /exec.", "erro"); url.focus(); return; }
        try { await P.telas.ajustes.ligar(url.ler(), chave.ler()); } catch (e) { (e.codigo === "chave" ? cChave : cUrl).dizer(e.message, "erro"); }
      });
      const semConvite = h("details", { class: "abre-fecha" }, h("summary", null, "Tenho só o endereço e a chave"), h("p", { class: "nota" }, "Os dois estão na planilha, no menu Padaria > Ver dados de conexão."), formulario([cUrl, cChave], "Ligar", tentarLigar));
      const onde = "O convite está em um aparelho já ligado, em Ajustes > Planilha. ";
      simples(topo("Ligar à planilha da padaria"),
        h("p", { class: "recado" }, icone("qr-code"), h("span", null, onde + (P.instalacao.iphone() ? "Aponte a câmera deste para o QR code de lá e toque em Copiar convite. Depois, volte aqui e cole." : "Aponte a câmera deste para o QR code de lá, ou copie o link e cole aqui."))),
        h("form", { class: "prosa", novalidate: true, onsubmit: (e) => { e.preventDefault(); comConvite({ currentTarget: e.submitter }); } }, cConvite, h("div", { class: "acoes-form" }, ok)), semConvite,
        h("p", { class: "nota" }, "Ainda não tem a planilha? Volte e escolha “Começar a minha padaria”. O passo a passo dela está em Ajustes > Planilha."), voltar(inicio));
      if (!ui.toque()) convite.focus();
    }

    /* ligado, mas a planilha ainda não disse quem são os usuários */
    function esperando() {
      const texto = h("p", { "aria-live": "polite" }), botoes = h("div", { class: "acoes-form" });
      simples(topo("Buscando os dados da planilha"), texto, botoes);
      atualizar = () => {
        const S = A.S, parou = S.situacao === "erro" || S.situacao === "offline";
        texto.textContent = parou ? S.mensagem : S.restam ? "Faltam " + U.num(S.restam) + " registros. A primeira vez demora mais." : "A primeira vez leva alguns segundos.";
        trocar(botoes, parou && botao("Tentar de novo", { tipo: "principal", icone: "refresh-cw", ao: acao(() => S.agora()) }), parou && botao("Desistir", { ao: acao(A.recomecar) }));
      };
      atualizar();
    }

    /* ---------------- entrar ---------------- */
    function entrar() {
      const r = relogio(), lado = h("div", { class: "porta-lado" }), cabeca = h("div", { class: "porta-casa" }), pe = h("p", { class: "porta-pe" });
      let recentes = [];
      const usuario = ui.texto({ maxlength: 30, autocapitalize: "none", spellcheck: "false", autocomplete: "username" }), s = senha(), cUsuario = campo("Usuário", usuario), cSenha = campo("Senha", s);
      const chips = h("div", { class: "pessoas" }), caixaChips = h("div", { hidden: true }, h("p", { class: "rotulo" }, "Quem está entrando"), chips);
      const marcar = () => { const u = A.acesso.achar(usuario.value); Array.from(chips.children).forEach((b) => b.setAttribute("aria-pressed", String(!!u && b.dataset.id === u.id))); };
      const escolher = (u) => { usuario.value = u.login; s.entrada.value = ""; cUsuario.dizer(""); cSenha.dizer(""); marcar(); s.entrada.focus(); };
      usuario.addEventListener("input", marcar);

      /* Senha trocada ou pessoa cadastrada em outro aparelho: a planilha é consultada enquanto a pessoa digita
         e, se ainda assim não conferir, mais uma vez antes de dizer que está errado */
      if (D.conexao) A.S.agora();
      const velha = () => { const c = D.conexao; return !!c && (!c.ultima || Date.parse(U.agora() + "Z") - Date.parse(c.ultima + "Z") > 30000); };
      async function conferir(f) {
        const foto = () => JSON.stringify(A.acesso.achar(usuario.value) || "");
        try { return await f(); } catch (e) {
          if (!e.campo || !velha() || A.acesso.espera()) throw e;
          const antes = foto();
          await A.S.agora();
          if (foto() === antes) throw e;
          return f();
        }
      }
      const abrir = acao(async () => {
        const quem = await tentar({ login: cUsuario, senha: cSenha }, () => conferir(() => A.acesso.entrar(usuario.value, s.ler())));
        if (quem && quem.trocar) primeiraSenha(quem);
      });
      function primeiraSenha(quem) {
        const n = senhaNova();
        const criar = acao(async () => {
          const codigo = await tentar({ nova: n.nova, repete: n.repete }, async () => { const nova = n.ler(); return A.acesso.criarSenha(quem, nova); });
          if (codigo) await mostrarRecuperacao(codigo);
        });
        trocar(lado, h("div", null, h("h2", null, "Olá, " + primeiroNome(quem.nome)), h("p", { class: "nota" }, "O código conferiu. Agora crie a sua senha, que só você vai saber."), formulario([n.nova, n.repete], "Criar senha e entrar", criar), voltar(() => { formulas(); s.entrada.value = ""; s.entrada.focus(); })));
        n.entrada.focus();
      }
      function formulas() {
        trocar(lado, h("div", null, h("h2", null, "Entrar"), caixaChips, formulario([cUsuario, cSenha], "Entrar", abrir,
          h("div", null, h("button", { type: "button", class: "elo", onclick: acao(() => recuperar(usuario.ler())) }, "Esqueci a senha"))),
        D.exemplo && h("p", { class: "recado" }, icone("info"), h("span", null, "No exemplo, a senha de todos é “" + SENHA_EXEMPLO + "”.")), pe, !D.exemplo && P.instalacao.chamada()));
      }
      parar();
      parar = r.parar;
      formulas();
      trocar(el, h("div", { class: "porta" }, h("aside", { class: "porta-marca" }, cabeca, r.no), lado));
      atualizar = () => {
        const S = A.S, c = D.caixaAberto();
        trocar(cabeca, marca(), h("div", null, h("h1", null, D.est.config.nome || "Padaria"), h("p", { class: "so-largo" }, c ? "Caixa aberto às " + U.hora(c.abertura) + (c.operador ? " por " + c.operador : "") : "Caixa fechado")));
        trocar(pe, D.conexao ? [{ ok: "Planilha em dia.", enviando: "Conversando com a planilha.", offline: "Sem conexão. Dá para entrar e vender assim mesmo.", erro: "A planilha não está respondendo." }[S.situacao] || "", S.situacao !== "enviando" && [" ", h("button", { type: "button", class: "elo", onclick: acao(() => S.agora()) }, "Atualizar")]] : "");
        const certos = recentes.map((u) => D.est.usuarios.get(u.id)).filter(ACESSO.entra);
        caixaChips.hidden = !certos.length;
        trocar(chips, certos.map((u) => botaoPessoa(u, false, () => escolher(u))));
        marcar();
      };
      atualizar();
      (D.exemplo ? Promise.resolve(Array.from(D.est.usuarios.values()).filter(ACESSO.entra)) : A.acesso.recentes()).then((l) => {
        recentes = l;
        if (!el.contains(lado)) return;
        atualizar();
        const quem = D.est.usuarios.get(A.quemEntra) || (l.length === 1 ? l[0] : null);
        A.quemEntra = "";
        if (ACESSO.entra(quem) && !usuario.value) escolher(quem); else if (!ui.toque() && !usuario.value) usuario.focus();
      }).catch(ui.erro);
    }

    ({ inicio, primeiro, esperando, entrar })[qual]();
    return { atualizar: () => atualizar(), sair: () => parar() };
  }

  P.entrada = { SENHA_EXEMPLO, montar, tentar, senha, rosto, marca, primeiroNome, pedirAdministrador, trocarSenha, pessoa, mostrarRecuperacao, mostrarPrimeiroAcesso, perfis: [ACESSO.USUARIO, ACESSO.ADMIN] };
})((globalThis.Padaria = globalThis.Padaria || {}));
