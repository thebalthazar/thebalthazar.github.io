/* Padaria: moldura do aplicativo. Rotas, menu, gerência, avisos de situação e primeiro uso. */
(function (P) {
  "use strict";
  const U = P.util, ui = P.ui, C = P.comum;
  const { h, trocar, icone, botao, aviso, acao, dialogo, campo } = ui;
  const TRANCA = 5 * 60 * 1000; // sem uso, a gerência tranca sozinha

  /* g: pede o PIN da gerência. extra: no celular fica em "Mais" */
  const TELAS = [
    { v: "vender", t: "Vender", i: "shopping-basket" },
    { v: "produtos", t: "Produtos", i: "tag", g: true, extra: true },
    { v: "estoque", t: "Estoque", i: "package" },
    { v: "caixa", t: "Caixa", i: "banknote" },
    { v: "financeiro", t: "Financeiro", i: "hand-coins", g: true, extra: true },
    { v: "relatorios", t: "Relatórios", i: "chart-column", g: true },
    { v: "ajustes", t: "Ajustes", i: "settings", g: true, extra: true },
  ];
  const SITUACAO = {
    local: ["monitor-smartphone", "Só neste aparelho"], ok: ["cloud-check", "Planilha em dia"], enviando: ["refresh-cw", "Sincronizando"],
    offline: ["cloud-off", "Sem conexão"], erro: ["cloud-alert", "Ver problema"],
  };

  const A = (P.app = { D: null, S: null, prefs: {}, instalar: null });
  const $ = (id) => document.getElementById(id);
  let atual = null, telaAtual = "", livre = false, tranca = 0, copiaVelha = false, novaVersao = null;

  /* ---------------- gerência ---------------- */

  A.temPin = () => !!A.D.est.config.pin;
  A.gerencia = () => !A.temPin() || livre;
  A.operador = () => { const c = A.D.caixaAberto(); return (c && c.operador) || ""; };
  function contarTranca() { clearTimeout(tranca); if (livre && A.temPin()) tranca = setTimeout(A.trancar, TRANCA); }
  A.trancar = () => {
    livre = false;
    moldar();
    if (TELAS.some((t) => t.v === telaAtual && t.g)) A.ir("vender"); else if (atual && atual.atualizar) atual.atualizar({});
  };
  const destravou = () => { livre = true; contarTranca(); moldar(); };
  A.liberarAgora = destravou; // quem acabou de criar o PIN não precisa digitá-lo de novo

  function pedirPin(texto) {
    const e = h("input", { type: "password", inputmode: "numeric", autocomplete: "off", maxlength: 12 }), c = campo("PIN da gerência", e);
    return dialogo({
      titulo: "Gerência", sub: texto, classe: "dialogo-pequeno", foco: e, corpo: c,
      acoes: [{ texto: "Voltar", valor: false }, { texto: "Liberar", principal: true, ao: () => {
        if (U.embaralhar(e.value) === A.D.est.config.pin) return true;
        c.dizer("Esse PIN não confere.", "erro"); e.select(); return undefined;
      } }],
    }).then((r) => !!r);
  }
  /* Uma autorização avulsa: não destranca o resto do sistema */
  A.autorizar = async (texto) => A.gerencia() || pedirPin(texto);
  async function entrarGerencia() { if (await pedirPin("Produtos, financeiro, relatórios e ajustes ficam abertos até 5 minutos sem uso.")) { destravou(); return true; } return false; }

  /* ---------------- rotas ---------------- */

  A.ir = (rota) => { if (location.hash === "#" + rota) navegar(); else location.hash = rota; };
  A.trocarRota = (rota) => { history.replaceState(null, "", "#" + rota); };
  const lerRota = () => { const p = decodeURIComponent(location.hash.slice(1)).split("/"); return { def: TELAS.find((t) => t.v === p[0]) || TELAS[0], partes: p.slice(1) }; };
  let destino = "", perguntando = false;
  async function navegar(primeira) {
    const convite = P.lerConvite(location.hash);
    if (convite) { history.replaceState(null, "", "#" + (telaAtual || "vender")); P.telas.ajustes.receberConvite(convite).catch(ui.erro); if (atual) return; }
    if (!A.D.iniciado) { boasVindas(); return; }
    const { def, partes } = lerRota();
    if (def.g && !A.gerencia()) {
      if (!telaAtual) abrirTela(TELAS[0], [], primeira);
      history.replaceState(null, "", "#" + telaAtual);
      destino = [def.v].concat(partes).join("/");
      if (perguntando) return; // uma pergunta de PIN por vez, para o último lugar pedido
      perguntando = true;
      let abriu = false;
      try { abriu = await entrarGerencia(); } finally { perguntando = false; }
      if (abriu) A.ir(destino);
      return;
    }
    abrirTela(def, partes, primeira);
  }
  function abrirTela(def, partes, primeira) {
    const el = $("tela");
    if (atual && atual.sair) atual.sair();
    telaAtual = def.v;
    trocar(el);
    el.scrollTop = 0;
    document.title = def.t + " | " + (A.D.est.config.nome || "Padaria");
    if (!primeira) el.focus({ preventScroll: true });
    atual = P.telas[def.v].montar(el, partes) || {};
    moldar();
  }

  /* ---------------- moldura ---------------- */

  function moldar() {
    const D = A.D, S = A.S, trancado = A.temPin() && !livre;
    const elo = (t) => h("a", { href: "#" + t.v, class: t.extra && "nav-extra", "aria-current": t.v === telaAtual ? "page" : null, onclick: (e) => { if (t.v === telaAtual && location.hash === "#" + t.v) { e.preventDefault(); navegar(); } } },
      h("span", { class: "nav-ico" }, icone(t.i), t.g && trancado && h("span", { class: "nav-cadeado" }, icone("lock", { rotulo: "pede o PIN" }))), h("span", null, t.t));
    const s = SITUACAO[S.situacao], fila = D.fila.length;
    const texto = S.situacao === "offline" && fila ? "Sem conexão, " + U.num(fila) + " na fila" : S.situacao === "enviando" && S.restam ? "Recebendo, faltam " + U.num(S.restam) : s[1];
    const maisAtual = TELAS.some((t) => t.extra && t.v === telaAtual);
    trocar($("trilho"), TELAS.map(elo),
      h("button", { type: "button", class: ["nav-mais", maisAtual && "atual"], onclick: acao(mais) }, h("span", { class: "nav-ico" }, icone(S.situacao === "erro" || S.situacao === "offline" ? s[0] : "menu")), h("span", null, "Mais")),
      h("div", { class: "trilho-pe" },
        A.temPin() && h("button", { type: "button", class: "situacao", onclick: acao(async () => { if (livre) { A.trancar(); aviso("Gerência trancada."); } else if (await entrarGerencia()) atual.atualizar({}); }) }, icone(livre ? "lock-open" : "lock"), livre ? "Trancar gerência" : "Gerência"),
        h("button", { type: "button", class: "situacao situacao-" + S.situacao, title: S.mensagem || (D.conexao && D.conexao.ultima ? "Última sincronização: " + U.dataHora(D.conexao.ultima) : ""), onclick: acao(verSituacao) }, icone(s[0]), texto)));
    faixas();
  }
  async function verSituacao() {
    const S = A.S;
    if (S.situacao === "local") { A.ir("ajustes/planilha"); return; }
    if (S.situacao === "erro" || S.situacao === "offline") {
      const n = A.D.fila.length;
      const r = await dialogo({ titulo: S.situacao === "offline" ? "Sem conexão com a planilha" : "A planilha não aceitou", classe: "dialogo-pequeno",
        corpo: h("div", { class: "prosa" }, h("p", null, S.mensagem), h("p", null, n ? U.plural(n, "registro espera", "registros esperam") + " neste aparelho e " + (n === 1 ? "será enviado" : "serão enviados") + " quando a conexão voltar. Pode continuar vendendo." : "Tudo que foi feito aqui já está na planilha. Pode continuar vendendo.")),
        acoes: [S.situacao === "erro" && { texto: "Ver conexão", valor: "ajustes" }, { texto: "Tentar agora", principal: true, valor: "tentar" }].filter(Boolean) });
      if (r === "ajustes") { A.ir("ajustes/planilha"); return; }
      if (r !== "tentar") return;
    }
    if (await S.agora()) aviso("Planilha em dia.");
  }
  async function mais() {
    const r = await dialogo({ titulo: "Mais", classe: "dialogo-pequeno", corpo: ({ fechar }) => h("div", { class: "opcoes" },
      TELAS.filter((t) => t.extra).map((t) => h("button", { type: "button", class: "opcao", onclick: () => fechar(t.v) }, icone(t.i), h("strong", null, t.t), icone(A.gerencia() ? "chevron-right" : "lock"), h("span", null, { produtos: "Preços, custos e cadastro", financeiro: "Contas a pagar, a receber e fiado", ajustes: "Impressão, planilha, PIN e cópia" }[t.v]))),
      h("button", { type: "button", class: "opcao", onclick: () => fechar("situacao") }, icone(SITUACAO[A.S.situacao][0]), h("strong", null, SITUACAO[A.S.situacao][1]), icone("chevron-right"), h("span", null, A.D.conexao ? (A.D.fila.length ? U.plural(A.D.fila.length, "registro na fila", "registros na fila") : "Nada na fila") : "Ligar à planilha do Google")),
      A.temPin() && livre && botao("Trancar gerência", { icone: "lock", ao: () => fechar("trancar") })) });
    if (r === "situacao") await verSituacao(); else if (r === "trancar") { A.trancar(); aviso("Gerência trancada."); } else if (r) A.ir(r);
  }

  /* Caixa de outro dia ainda aberto. A folga de 12 horas é para quem trabalha de madrugada. */
  function esquecido() {
    const c = A.D.caixaAberto();
    return !!c && U.dia(c.abertura) < U.hoje() && new Date(U.agora()) - new Date(c.abertura) > 12 * 36e5;
  }
  /* Um aviso por vez, o mais importante primeiro */
  function faixas() {
    const D = A.D, S = A.S, f = $("faixa");
    const por = (tipo, nome, texto, b, ao) => { f.className = "faixa" + (tipo ? " faixa-" + tipo : ""); f.hidden = false; trocar(f, icone(nome), h("p", null, texto), b && h("button", { type: "button", onclick: acao(ao) }, b)); };
    if (!D.iniciado) f.hidden = true;
    else if (D.temporario) por("erro", "triangle-alert", "Este navegador não está guardando dados. Tudo se perde ao fechar. Saia da janela anônima ou use o Chrome ou o Edge.");
    else if (S.situacao === "erro") por("erro", "cloud-alert", "A planilha não está recebendo as vendas. Elas continuam guardadas aqui.", "Ver", verSituacao);
    else if (D.problemas.length) por("erro", "circle-alert", U.plural(D.problemas.length, "registro foi recusado", "registros foram recusados") + " pela planilha.", "Resolver", () => A.ir("ajustes/planilha"));
    else if (Math.abs(D.desvio) >= 5) por("", "clock", "O relógio deste aparelho está " + (Math.abs(D.desvio) < 90 ? U.plural(Math.abs(D.desvio), "minuto", "minutos") : U.plural(Math.round(Math.abs(D.desvio) / 60), "hora", "horas")) + (D.desvio > 0 ? " adiantado" : " atrasado") + ". Acerte a hora dele, para vendas e estoque ficarem na ordem certa.");
    else if (novaVersao) por("", "download", "Há uma versão nova do aplicativo.", "Atualizar", atualizarApp);
    else if (D.exemplo) por("", "info", "Dados de exemplo, inventados. Mexa à vontade.", "Começar o meu", () => P.telas.ajustes.sairDoExemplo());
    else if (esquecido()) por("", "clock", "Caixa aberto desde " + U.dataBR(D.caixaAberto().abertura).slice(0, 5) + " às " + U.hora(D.caixaAberto().abertura) + ". Feche, confira e abra o de hoje.", "Ver caixa", () => A.ir("caixa"));
    else if (copiaVelha && !D.conexao) por("", "save", "Os dados existem só neste aparelho e a última cópia tem mais de 7 dias.", "Fazer cópia", async () => { await P.telas.ajustes.fazerCopia(); });
    else f.hidden = true;
  }
  A.verCopia = async () => {
    const [ultima, primeira] = await Promise.all([A.D.pref("copia"), A.D.primeiraVenda()]);
    const desde = ultima || primeira;
    copiaVelha = !!desde && !A.D.exemplo && U.diasEntre(desde, U.hoje()) > 7;
    if (A.D.iniciado) faixas();
  };

  /* ---------------- primeiro uso ---------------- */
  function boasVindas() {
    if (atual && atual.sair) atual.sair();
    atual = {}; telaAtual = "";
    document.body.classList.add("sem-menu");
    const opcao = (i, t, d, ao) => h("button", { type: "button", class: "opcao", onclick: acao(ao) }, icone(i), h("strong", null, t), icone("chevron-right"), h("span", null, d));
    trocar($("tela"), h("div", { class: "boas-vindas" }, h("div", null,
      h("header", null, h("img", { src: "assets/icones/icone.svg", alt: "", width: 64, height: 64 }), h("h1", null, "Vendas, estoque e caixa da padaria"), h("p", null, "Funciona sem internet e sem mensalidade. Os dados ficam neste aparelho e, se quiser, em uma planilha do seu Google Drive.")),
      h("div", { class: "opcoes" },
        opcao("play", "Ver com dados de exemplo", "Uma padaria inventada, com dois meses de vendas. Bom para conhecer.", A.usarExemplo),
        opcao("croissant", "Começar a minha padaria", "Cadastre os produtos aqui. A planilha pode ser ligada depois.", async () => { await A.D.comecar(); sairBoasVindas("ajustes/padaria"); }),
        opcao("sheet", "Já tenho a planilha", "Ligar este aparelho à planilha da padaria.", async () => { await A.D.comecar(); sairBoasVindas("ajustes/planilha"); })))));
    moldar();
  }
  const sairBoasVindas = (rota) => { document.body.classList.remove("sem-menu"); A.ir(rota); };
  A.usarExemplo = async () => {
    await P.telas.vender.esvaziar();
    await A.D.restaurar(P.exemplo({ aparelho: A.D.aparelho }), true);
    sairBoasVindas("vender");
  };
  A.recomecar = async () => { livre = false; await P.telas.vender.esvaziar(); await A.D.zerar(); history.replaceState(null, "", location.pathname + location.search); boasVindas(); };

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
  addEventListener("appinstalled", () => { A.instalar = null; });
  A.instalado = () => matchMedia("(display-mode: standalone), (display-mode: window-controls-overlay)").matches;

  /* ---------------- início ---------------- */
  const nomeDoAparelho = () => (/Android/i.test(navigator.userAgent) ? (/Mobile/i.test(navigator.userAgent) ? "Celular" : "Tablet") : "Computador");

  async function iniciar() {
    const canal = globalThis.BroadcastChannel ? new BroadcastChannel("padaria") : null, travas = navigator.locks;
    const recomecar = () => { if (performance.now() > 5000) location.reload(); }; // sem a base nada mais seria gravado; o tempo evita recarregar sem parar
    const D = (A.D = P.criarDados(await P.banco.abrir("padaria", recomecar), {
      nomeAparelho: nomeDoAparelho(), trava: travas ? (f) => travas.request("padaria", f) : undefined, canal: canal ? (v) => canal.postMessage(v) : undefined,
    }));
    await D.abrir();
    A.prefs = (await D.pref("aparelho")) || {};
    const S = (A.S = P.criarSincronia(D, { trava: travas ? (f) => travas.request("padaria-rede", { ifAvailable: true }, (l) => (l ? f() : undefined)) : undefined }));
    await P.telas.vender.preparar();
    if (canal) canal.onmessage = (e) => D.recarregar(e.data).catch(ui.erro);

    let pedido = 0;
    D.ouvir((m) => {
      moldar();
      if (!D.iniciado || !atual || !atual.atualizar) return;
      cancelAnimationFrame(pedido); // várias mudanças seguidas, um desenho só
      pedido = requestAnimationFrame(() => atual.atualizar && atual.atualizar(m));
    });
    S.ouvir(moldar);
    ["pointerdown", "keydown"].forEach((t) => addEventListener(t, contarTranca, { passive: true, capture: true }));
    addEventListener("hashchange", () => navegar());
    document.addEventListener("visibilitychange", () => { if (!document.hidden) A.verCopia().catch(() => {}); });

    if (D.iniciado) document.body.classList.remove("sem-menu");
    navegar(true).catch(ui.erro); // sem esperar: a pergunta do PIN não pode segurar a sincronização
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
