/* Padaria: moldura do aplicativo. Rotas, menu, quem está usando, avisos de situação e a porta de entrada. */
(function (P) {
  "use strict";
  const U = P.util, ui = P.ui, { ACESSO } = P.regras;
  const { h, trocar, icone, botao, aviso, acao, dialogo } = ui;

  /* g: só para administrador. extra: no celular fica em "Mais"; "adm", só para quem administra. n: o número que aparece em cima do desenho */
  const TELAS = [
    { v: "vender", t: "Vender", i: "shopping-basket" },
    { v: "encomendas", t: "Encomendas", i: "calendar-clock", extra: "adm", n: () => P.telas.encomendas.paraHoje() },
    { v: "produtos", t: "Produtos", i: "tag", g: true, extra: true },
    { v: "etiquetas", t: "Etiquetas", i: "tags", extra: true },
    { v: "estoque", t: "Estoque", i: "package" },
    { v: "caixa", t: "Caixa", i: "banknote" },
    { v: "financeiro", t: "Financeiro", i: "hand-coins", g: true, extra: true },
    { v: "relatorios", t: "Relatórios", i: "chart-column", g: true },
    { v: "funcionarios", t: "Funcionários", i: "users", g: true, extra: true },
    { v: "escala", t: "Escala", i: "calendar-days", extra: true },
    { v: "ajustes", t: "Ajustes", i: "settings", g: true, extra: true },
    { v: "ajuda", t: "Ajuda", i: "book-open", extra: true },
  ];
  const SITUACAO = {
    local: ["monitor-smartphone", "Só neste aparelho"], ok: ["cloud-check", "Planilha em dia"], enviando: ["refresh-cw", "Sincronizando"],
    offline: ["cloud-off", "Sem conexão"], erro: ["cloud-alert", "Ver problema"],
  };

  const A = (P.app = { D: null, S: null, acesso: null, prefs: {}, instalar: null, quemEntra: "" });
  const $ = (id) => document.getElementById(id);
  let atual = null, telaAtual = "", naPorta = "", vista = "", presa = 0, copiaVelha = false, novaVersao = null;

  /* ---------------- quem está usando ---------------- */

  /* Padaria que ainda não tem usuários: está no primeiro cadastro, e nada é proibido */
  A.adm = () => !A.D.est.usuarios.size || (!!A.D.sessao && A.D.sessao.perfil === ACESSO.ADMIN);
  /* Uma autorização avulsa, que não troca quem está usando. Devolve true para quem já é administrador,
     { id, nome, k } de quem autorizou, ou false. O que voltar vai para D como "liberou". */
  A.autorizar = async (texto) => A.adm() || P.entrada.pedirAdministrador(texto);
  const fecharDialogos = () => Array.from(document.querySelectorAll("dialog[open]")).reverse().forEach((d) => d.close());
  /* quem: já aparece escolhido na tela de entrada */
  A.sair = (quem) => { A.quemEntra = quem || ""; fecharDialogos(); A.D.sair(); conferirPorta(); };

  /* Tempo parado: a tela volta para a entrada sozinha */
  let trava = 0, relogioTrava = 0;
  function contarTrava() { clearTimeout(relogioTrava); if (trava && A.D.sessao) relogioTrava = setTimeout(conferirTrava, trava * 60000); }
  async function conferirTrava() { if (await A.acesso.parado()) A.sair(A.D.sessao && A.D.sessao.id); else contarTrava(); }
  A.mudarTrava = async (min) => { await A.acesso.mudarTrava(min); trava = min; contarTrava(); };

  /* ---------------- rotas ---------------- */

  A.ir = (rota) => { if (location.hash === "#" + rota) navegar(); else location.hash = rota; };
  /* muda o endereço sem criar um passo no botão Voltar. Visualizador que mostra o arquivo dentro de outra página não deixa: aí vai pelo caminho comum */
  A.trocarRota = (rota) => { try { history.replaceState(null, "", rota ? "#" + rota : location.pathname + location.search); } catch (e) { location.hash = rota; } };
  const lerRota = () => { const p = decodeURIComponent(location.hash.slice(1)).replace(/^(ajustes\/)?(equipe|usuarios)$/, "funcionarios").split("/"); return { def: TELAS.find((t) => t.v === p[0]) || TELAS[0], partes: p.slice(1) }; };

  /* O que precisa acontecer antes de usar. Vazio: pode entrar. */
  const porta = () => { const D = A.D; return !D.iniciado ? "inicio" : D.esperando() ? "esperando" : !D.est.usuarios.size ? "primeiro" : !D.sessao ? "entrar" : ""; };
  const quem = () => (A.D.sessao ? A.D.sessao.id + A.D.sessao.perfil : "");
  /* Trocou a pessoa ou o perfil: a tela é montada de novo, com o que essa pessoa pode ver */
  function conferirPorta() { if (presa || (porta() === naPorta && quem() === vista)) return false; navegar(); return true; }
  /* Durante "f" a tela espera: entre criar o acesso e entrar com ele, por exemplo, não há o que mostrar */
  A.segurar = async (f) => { presa += 1; try { return await f(); } finally { presa -= 1; conferirPorta(); } };

  function navegar(primeira) {
    const convite = P.lerConvite(location.hash);
    if (convite) { A.trocarRota(telaAtual || "vender"); P.telas.ajustes.receberConvite(convite).catch(ui.erro); if (atual) return; }
    const qual = porta();
    let { def, partes } = lerRota();
    vista = quem();
    if (qual) { abrirPorta(qual); return; }
    if (def.g && !A.adm()) { def = TELAS[0]; partes = []; A.trocarRota(def.v); }
    abrirTela(def, partes, primeira);
  }
  function abrirPorta(qual) {
    if (naPorta === qual) { atual.atualizar(); return; } // o que a pessoa já digitou fica
    if (atual && atual.sair) atual.sair();
    naPorta = qual;
    telaAtual = "";
    document.body.classList.add("sem-menu");
    document.title = A.D.est.config.nome || "Padaria";
    trocar($("tela"));
    atual = P.entrada.montar($("tela"), qual);
    moldar();
  }
  function abrirTela(def, partes, primeira) {
    const el = $("tela");
    if (atual && atual.sair) atual.sair();
    if (naPorta) ui.calar(); // o aviso da entrada, como "o acesso foi desligado", não é para quem entrou agora
    naPorta = "";
    A.veioDe = telaAtual; // a ajuda abre na parte que fala da tela de onde a pessoa veio
    telaAtual = def.v;
    document.body.classList.remove("sem-menu");
    trocar(el);
    el.scrollTop = 0;
    document.title = def.t + " | " + (A.D.est.config.nome || "Padaria");
    if (!primeira) el.focus({ preventScroll: true });
    atual = P.telas[def.v].montar(el, partes) || {};
    moldar();
  }

  /* ---------------- moldura ---------------- */

  const visiveis = () => TELAS.filter((t) => !t.g || A.adm());
  const noMais = (t) => t.extra === true || (t.extra === "adm" && A.adm()); // cinco lugares na barra do celular: quem administra tem mais telas
  function moldar() {
    const D = A.D, S = A.S;
    faixas();
    if (naPorta) return;
    const conta = (n) => n > 0 && h("b", { class: "nav-n", "aria-label": U.plural(n, "encomenda para hoje", "encomendas para hoje") }, n > 99 ? "99" : n), escondidas = U.soma(visiveis().filter((t) => noMais(t) && t.n), (t) => t.n());
    const elo = (t) => h("a", { href: "#" + t.v, class: noMais(t) && "nav-extra", "aria-current": t.v === telaAtual ? "page" : null, onclick: (e) => { if (t.v === telaAtual && location.hash === "#" + t.v) { e.preventDefault(); navegar(); } } },
      h("span", { class: "nav-ico" }, icone(t.i), conta(t.n ? t.n() : 0)), h("span", null, t.t));
    const s = SITUACAO[S.situacao], fila = D.fila.length, eu = D.sessao;
    const texto = S.situacao === "offline" && fila ? "Sem conexão, " + U.num(fila) + " na fila" : S.situacao === "enviando" && S.restam ? "Recebendo, faltam " + U.num(S.restam) : s[1];
    const maisAtual = TELAS.some((t) => noMais(t) && t.v === telaAtual);
    trocar($("trilho"), visiveis().map(elo),
      h("button", { type: "button", class: ["nav-mais", maisAtual && "atual"], onclick: acao(mais) }, h("span", { class: "nav-ico" }, S.situacao === "erro" || S.situacao === "offline" ? icone(s[0]) : eu ? P.entrada.rosto(eu.nome) : icone("menu"), conta(escondidas)), h("span", null, "Mais")),
      h("div", { class: "trilho-pe" },
        h("button", { type: "button", class: "situacao situacao-" + S.situacao, title: S.mensagem || (D.conexao && D.conexao.ultima ? "Última sincronização: " + U.dataHora(D.conexao.ultima) : ""), onclick: acao(verSituacao) }, icone(s[0]), texto),
        eu && h("button", { type: "button", class: "quem", title: "Trocar de usuário, trocar a senha ou sair", onclick: acao(P.entrada.pessoa) }, P.entrada.rosto(eu.nome), h("span", null, h("strong", null, eu.nome), h("small", null, eu.perfil)))));
  }
  async function verSituacao() {
    const S = A.S;
    if (S.situacao === "local") { if (A.adm()) A.ir("ajustes/planilha"); else aviso("Os dados estão só neste aparelho. Um administrador pode ligar à planilha em Ajustes.", { tipo: "alerta" }); return; }
    if (S.situacao === "erro" || S.situacao === "offline") {
      const n = A.D.fila.length;
      const r = await dialogo({ titulo: S.situacao === "offline" ? "Sem conexão com a planilha" : "A planilha não aceitou", classe: "dialogo-pequeno",
        corpo: h("div", { class: "prosa" }, h("p", null, S.mensagem), h("p", null, n ? U.plural(n, "registro espera", "registros esperam") + " neste aparelho e " + (n === 1 ? "será enviado" : "serão enviados") + " quando a conexão voltar. Pode continuar vendendo." : "Tudo que foi feito aqui já está na planilha. Pode continuar vendendo.")),
        acoes: [S.situacao === "erro" && A.adm() && { texto: "Ver conexão", valor: "ajustes" }, { texto: "Tentar agora", principal: true, valor: "tentar" }].filter(Boolean) });
      if (r === "ajustes") { A.ir("ajustes/planilha"); return; }
      if (r !== "tentar") return;
    }
    if (await S.agora()) aviso("Planilha em dia.");
  }
  async function mais() {
    const opcao = (valor, figura, titulo, texto) => ({ fechar }) => h("button", { type: "button", class: "opcao", onclick: () => fechar(valor) }, figura, h("strong", null, titulo), icone("chevron-right"), h("span", null, texto));
    const eu = A.D.sessao, s = SITUACAO[A.S.situacao], opcoes = visiveis().filter(noMais).map((t) => opcao(t.v, icone(t.i), t.t, { encomendas: "Pedidos com dia e hora de entrega", produtos: "Preços, promoções, custos e cadastro", etiquetas: "Preço, promoção e embalado para imprimir", financeiro: "Contas a pagar, a receber e fiado", funcionarios: "Cadastro, acesso e horário de cada pessoa", escala: "Quem trabalha em cada dia da semana", ajustes: "Padaria, impressão, planilha e cópia", ajuda: "O passo a passo de cada coisa" }[t.v]));
    if (A.adm() || A.D.conexao) opcoes.push(opcao("situacao", icone(s[0]), s[1], A.D.conexao ? (A.D.fila.length ? U.plural(A.D.fila.length, "registro na fila", "registros na fila") : "Nada na fila") : "Ligar à planilha do Google"));
    if (eu) opcoes.push(opcao("pessoa", P.entrada.rosto(eu.nome), eu.nome, "Trocar de usuário, trocar a senha ou sair"));
    const r = await dialogo({ titulo: "Mais", classe: "dialogo-pequeno", corpo: (d) => h("div", { class: "opcoes" }, opcoes.map((f) => f(d))) });
    if (r === "situacao") await verSituacao(); else if (r === "pessoa") await P.entrada.pessoa(); else if (r) A.ir(r);
  }

  /* Caixa de outro dia ainda aberto. A folga de 12 horas é para quem trabalha de madrugada. */
  function esquecido() {
    const c = A.D.caixaAberto();
    return !!c && U.dia(c.abertura) < U.hoje() && new Date(U.agora()) - new Date(c.abertura) > 12 * 36e5;
  }
  /* Um aviso por vez, o mais importante primeiro. Na entrada, só o que vale para quem ainda não entrou. */
  function faixas() {
    const D = A.D, S = A.S, f = $("faixa"), dentro = !naPorta;
    const por = (tipo, nome, texto, b, ao) => { f.className = "faixa" + (tipo ? " faixa-" + tipo : ""); f.hidden = false; trocar(f, icone(nome), h("p", null, texto), b && h("button", { type: "button", onclick: acao(ao) }, b)); };
    if (!D.iniciado) f.hidden = true;
    else if (D.temporario) por("erro", "triangle-alert", "Este navegador não está guardando dados. Tudo se perde ao fechar. Saia da janela anônima ou use o Chrome ou o Edge.");
    else if (dentro && S.situacao === "erro") por("erro", "cloud-alert", "A planilha não está recebendo as vendas. Elas continuam guardadas aqui.", "Ver", verSituacao);
    else if (dentro && D.problemas.length) por("erro", "circle-alert", U.plural(D.problemas.length, "registro foi recusado", "registros foram recusados") + " pela planilha." + (A.adm() ? "" : " Avise um administrador."), A.adm() && "Resolver", () => A.ir("ajustes/planilha"));
    else if (Math.abs(D.desvio) >= 5) por("", "clock", "O relógio deste aparelho está " + (Math.abs(D.desvio) < 90 ? U.plural(Math.abs(D.desvio), "minuto", "minutos") : U.plural(Math.round(Math.abs(D.desvio) / 60), "hora", "horas")) + (D.desvio > 0 ? " adiantado" : " atrasado") + ". Acerte a hora dele, para vendas e estoque ficarem na ordem certa.");
    else if (novaVersao) por("", "download", "Há uma versão nova do aplicativo.", "Atualizar", atualizarApp);
    else if (D.exemplo) por("", "info", "Dados de exemplo, inventados. Mexa à vontade.", "Começar o meu", () => P.telas.ajustes.sairDoExemplo());
    else if (P.instalacao.iphone() && P.instalacao.falta()) por("", "monitor-smartphone", "No Safari, os dados somem depois de 7 dias sem uso. Instale na Tela de Início.", "Como instalar", P.instalacao.abrir);
    else if (dentro && esquecido()) por("", "clock", "Caixa aberto desde " + U.dataBR(D.caixaAberto().abertura).slice(0, 5) + " às " + U.hora(D.caixaAberto().abertura) + ". Feche, confira e abra o de hoje.", "Ver caixa", () => A.ir("caixa"));
    else if (dentro && copiaVelha && !D.conexao && A.adm()) por("", "save", "Os dados existem só neste aparelho e a última cópia tem mais de 7 dias.", "Fazer cópia", async () => { await P.telas.ajustes.fazerCopia(); });
    else f.hidden = true;
  }
  A.verCopia = async () => {
    const [ultima, primeira] = await Promise.all([A.D.pref("copia"), A.D.primeiraVenda()]);
    const desde = ultima || primeira;
    copiaVelha = !!desde && !A.D.exemplo && U.diasEntre(desde, U.hoje()) > 7;
    if (A.D.iniciado) faixas();
  };

  /* ---------------- exemplo e recomeço ---------------- */
  A.usarExemplo = () => A.segurar(async () => {
    await P.telas.vender.esvaziar();
    P.etiquetas.esvaziar();
    await A.D.restaurar(P.exemplo({ aparelho: A.D.aparelho }), true);
    await entrarNoExemplo();
    A.trocarRota("vender");
  });
  /* Dados inventados: quem abre já entra como administrador, sem digitar nada */
  const entrarNoExemplo = () => A.acesso.entrar(A.D.administradores()[0].login, P.entrada.SENHA_EXEMPLO);
  A.recomecar = async () => {
    await P.telas.vender.esvaziar();
    P.etiquetas.esvaziar();
    await A.D.zerar();
    A.trocarRota("");
    await A.S.agora(); // sem ligação, volta para "só neste aparelho"
    conferirPorta();
  };

  /* ---------------- preferências deste aparelho ---------------- */
  A.preferir = async (muda) => { A.prefs = Object.assign({}, A.prefs, muda); await A.D.guardarPref("aparelho", A.prefs); };

  /* ---------------- instalação e versão nova ---------------- */
  function servico() {
    if (!("serviceWorker" in navigator) || !/^https?:$/.test(location.protocol)) return;
    navigator.serviceWorker.register("sw.js").then((r) => {
      if (!r) return;
      const ver = (w) => { if (!w) return; const x = () => { if (w.state === "installed" && navigator.serviceWorker.controller) { novaVersao = w; moldar(); } }; x(); w.addEventListener("statechange", x); };
      ver(r.waiting);
      r.addEventListener("updatefound", () => ver(r.installing));
      setInterval(() => r.update().catch(() => {}), 6 * 36e5);
    }).catch((e) => console.warn("Sem modo offline:", e));
  }
  function atualizarApp() {
    navigator.serviceWorker.addEventListener("controllerchange", () => location.reload());
    novaVersao.postMessage("trocar");
  }
  addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); A.instalar = e; if (telaAtual === "ajustes" && atual.atualizar) atual.atualizar({}); });
  addEventListener("appinstalled", () => { A.instalar = null; aviso("Instalado. Abra pelo ícone novo."); });

  /* ---------------- início ---------------- */

  async function iniciar() {
    const canal = globalThis.BroadcastChannel ? new BroadcastChannel("padaria") : null, travas = navigator.locks;
    const recomecar = () => { if (performance.now() > 5000) location.reload(); }; // sem a base nada mais seria gravado; o tempo evita recarregar sem parar
    const D = (A.D = P.criarDados(await P.banco.abrir("padaria", recomecar), {
      nomeAparelho: P.instalacao.nome(), trava: travas ? (f) => travas.request("padaria", f) : undefined, canal: canal ? (v) => canal.postMessage(v) : undefined,
    }));
    await D.abrir();
    const horaDaPlanilha = () => U.acertar((D.conexao || {}).acerto);
    horaDaPlanilha();
    A.prefs = (await D.pref("aparelho")) || {};
    const S = (A.S = P.criarSincronia(D, { trava: travas ? (f) => travas.request("padaria-rede", { ifAvailable: true }, (l) => (l ? f() : undefined)) : undefined }));
    A.acesso = P.criarAcesso(D, { canal: canal ? () => canal.postMessage("sessao") : undefined, apresentar: S.apresentar });
    await P.telas.vender.preparar();
    trava = await A.acesso.trava();
    if (!(await A.acesso.retomar()) && D.exemplo) await entrarNoExemplo();
    /* outra janela do aplicativo: mudou algum dado, ou trocou quem está usando */
    if (canal) canal.onmessage = (e) => (e.data === "sessao" ? A.acesso.espelhar() : D.recarregar(e.data)).catch(ui.erro);

    let pedido = 0;
    D.ouvir((m) => {
      horaDaPlanilha();
      if (m.motivo) aviso(m.motivo, { tipo: "alerta", tempo: 9000 });
      if (m.sessao) { if (!D.sessao) fecharDialogos(); contarTrava(); }
      moldar();
      cancelAnimationFrame(pedido); // várias mudanças seguidas, um desenho só
      pedido = requestAnimationFrame(() => { if (!presa && !conferirPorta() && atual && atual.atualizar) atual.atualizar(m); });
    });
    S.ouvir(() => { moldar(); if (naPorta && !presa) atual.atualizar(); });
    ["pointerdown", "keydown"].forEach((t) => addEventListener(t, () => { A.acesso.mexeu(); contarTrava(); }, { passive: true, capture: true }));
    addEventListener("hashchange", () => navegar());
    document.addEventListener("visibilitychange", () => { if (!document.hidden) { conferirTrava().catch(() => {}); A.verCopia().catch(() => {}); } });

    ui.vigiarLeitor();
    navegar(true);
    contarTrava();
    A.verCopia().catch(() => {});
    S.iniciar();
    servico();
    if (navigator.storage && navigator.storage.persist && D.iniciado) navigator.storage.persist().catch(() => {});
  }
  iniciar().catch((e) => {
    console.error(e);
    trocar($("tela"), h("div", { class: "boas-vindas" }, h("div", null, h("h1", null, "Não consegui abrir"), h("p", null, "Feche todas as janelas da Padaria e abra de novo. Os dados continuam guardados. Detalhe do erro: " + (e && e.message)), botao("Tentar de novo", { tipo: "principal", ao: () => location.reload() }))));
  });
})((globalThis.Padaria = globalThis.Padaria || {}));
