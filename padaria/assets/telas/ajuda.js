/* Padaria: a ajuda. Mostra os manuais de manual.js, com busca, e abre na parte que fala da tela de onde a pessoa
   veio. Quem é Usuário vê o dele. Os PDFs (testes/manual.js) usam os mesmos blocos, com as fotos. */
(function (P) {
  "use strict";
  const U = P.util, ui = P.ui, M = P.manual, { h, trocar, icone, botao } = ui;

  /* endereço não se parte no fim da linha: quem copia precisa dele inteiro */
  const rico = (texto) => M.pedacos(texto).map((p) => (p.t === "texto" ? p.v : h("strong", { class: p.t === "fora" && !/\s/.test(p.v) ? "inteiro" : null }, p.v)));
  const recado = (figura, classe, texto) => h("p", { class: ["recado", classe] }, icone(figura), h("span", null, rico(texto)));
  const grade = (cab, linhas) => ui.tabela({ leve: true, linhas, colunas: cab.map((t, k) => ({ t, v: (x) => rico(x[k]) })) });
  const DIZ = { sim: "Sim", com: "Com autorização", senha: "Se tiver permissão", nao: "Não" }, PEDE = { com: "Com a senha de um administrador", senha: "Com a senha de quem pode fazer sangria", nao: "Só um administrador faz" };
  /* a tabela de permissões sai da tela Funcionários: uma só, para as duas nunca discordarem */
  const perfis = (quem) => h("div", { class: "perfis" }, quem === "usuario"
    ? grade(["O que você quer fazer", "Como fica"], P.equipe.PODE.filter((x) => x[1] !== "sim").map((x) => [x[0], PEDE[x[1]]]))
    : grade(["O que", "Usuário", "Administrador"], P.equipe.PODE.map((x) => [x[0], DIZ[x[1]], "Sim"])));

  function bloco(b, foto) {
    if (typeof b === "string") return h("p", null, rico(b));
    if (b.h) return h("h3", null, b.h);
    if (b.p) return h("ol", { class: "passo-a-passo" }, b.p.map((x) => h("li", null, h("p", null, rico(x)))));
    if (b.l) return h("ul", { class: "manual-lista" }, b.l.map((x) => h("li", null, rico(x))));
    if (b.t) return grade(b.cab, b.t);
    if (b.perfis) return perfis(b.perfis);
    if (b.dica) return recado("lightbulb", null, b.dica);
    if (b.cuidado) return recado("triangle-alert", "recado-alerta", b.cuidado);
    return foto ? foto(b) : null;
  }
  const corpo = (parte, foto) => h("div", { class: "manual" }, parte.c.map((b) => bloco(b, foto)));

  let assunto = "", procura = ""; // de que tela a pessoa veio e o que ela procurava, enquanto anda pela ajuda
  function montar(el, partes) {
    const A = P.app, manuais = A.adm() ? [M.administrador, M.usuario] : [M.usuario];
    if (A.veioDe !== "ajuda") { assunto = A.veioDe; procura = ""; }
    const qual = manuais.find((m) => m.v === partes[0]) || manuais[0], lista = qual.partes;
    const ir = (id) => A.ir("ajuda/" + qual.v + (id ? "/" + id : ""));
    /* quem abre a ajuda a partir do Caixa quer saber do caixa */
    const daqui = lista.find((x) => assunto && (x.ir || "").split("/")[0] === assunto), pedida = lista.find((x) => x.id === partes[1]), aberta = pedida || daqui || lista[0];
    const chaves = new Map(manuais.flatMap((m) => m.partes).map((x) => [x, U.normalizar(M.textos(x).join(" ").replace(/[[\]{}*]/g, ""))]));
    const indice = h("ol", { class: "ajuda-lista" }), busca = h("input", { type: "search", value: procura, placeholder: "Procurar na ajuda", "aria-label": "Procurar na ajuda", autocomplete: "off", oninput: () => { procura = busca.value; listar(); } });
    function listar() {
      const palavras = U.normalizar(busca.value).split(/\s+/).filter(Boolean), tem = (x) => palavras.every((p) => chaves.get(x).includes(p));
      const item = (m) => (x) => h("li", null, h("button", { type: "button", "aria-current": x === aberta && (pedida || !estreita()) ? "true" : null, onclick: () => A.ir("ajuda/" + m.v + "/" + x.id) }, icone(x.i), h("span", null, h("strong", null, M.titulo(x)), h("small", null, x.r)), icone("chevron-right")));
      const aqui = lista.filter(tem), la = palavras.length ? manuais.filter((m) => m !== qual).map((m) => [m, m.partes.filter(tem)]).filter((x) => x[1].length) : [];
      trocar(indice, aqui.map(item(qual)), la.map(([m, l]) => [h("li", { class: "nota" }, m.t), l.map(item(m))]),
        !aqui.length && !la.length && h("li", { class: "nota" }, "Nada com essas palavras. Tente uma só, como “troco” ou “etiqueta”."));
    }
    const estreita = () => matchMedia("(max-width: 860px)").matches;
    const k = lista.indexOf(aberta), vizinha = (x, texto, seta) => x && h("button", { type: "button", class: ["ajuda-vizinha", seta === "chevron-right" && "ajuda-proxima"], onclick: () => ir(x.id) }, icone(seta), h("span", null, h("small", null, texto), h("strong", null, M.titulo(x))));
    listar();
    el.append(h("div", { class: ["pagina", "ajuda-pagina", pedida && "no-assunto"] },
      h("header", { class: "topo" }, h("h1", null, "Ajuda"), h("div", { class: "topo-acoes" },
        P.instalacao.publicado() && navigator.onLine && h("a", { class: "botao", href: qual.pdf, target: "_blank", rel: "noopener" }, icone("printer"), h("span", null, "Manual para imprimir")))),
      manuais.length > 1 && ui.abas(manuais.map((m) => ({ v: m.v, t: m.t })), qual.v, (v) => A.ir("ajuda/" + v), "Manual"),
      h("div", { class: "ajuda" },
        h("nav", { class: "cartao ajuda-indice", "aria-label": "Assuntos" }, h("div", { class: "busca" }, icone("search"), busca), indice),
        h("article", { class: "cartao ajuda-assunto" },
          h("button", { type: "button", class: "elo elo-icone ajuda-voltar", onclick: () => ir("") }, icone("chevron-left"), "Todos os assuntos"),
          h("header", { class: "ajuda-titulo" }, h("h2", null, M.titulo(aberta)), h("p", null, aberta.r)),
          corpo(aberta),
          aberta.ir && h("div", null, botao("Abrir esta tela", { icone: "external-link", ao: () => A.ir(aberta.ir) })),
          h("div", { class: "ajuda-vizinhas" }, vizinha(lista[k - 1], "Antes", "chevron-left"), vizinha(lista[k + 1], "Depois", "chevron-right"))))));
    return { atualizar() {}, sair() {} };
  }

  P.telas.ajuda = { montar };
  P.ajuda = { corpo };
})((globalThis.Padaria = globalThis.Padaria || {}));
