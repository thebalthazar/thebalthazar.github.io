/* Padaria: pôr o aplicativo no aparelho. Cada sistema tem o seu caminho, e o iPhone tem uma armadilha: o que
   se faz no Safari não aparece no ícone da Tela de Início, e o Safari apaga os dados de um site que passa
   sete dias sem uso. Por isso, no iPhone, instalar vem antes de tudo. */
(function (P) {
  "use strict";
  const ui = P.ui, { h, trocar, icone, botao, aviso, acao, dialogo } = ui;

  const iphone = () => /iPhone|iPod|iPad/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1); // o iPad se apresenta como Mac
  const android = () => /Android/i.test(navigator.userAgent);
  const instalado = () => navigator.standalone === true || matchMedia("(display-mode: standalone), (display-mode: window-controls-overlay)").matches;
  /* aberto de uma pasta, ou dentro da página de outro site, não há o que instalar */
  const publicado = () => /^https?:$/.test(location.protocol) && !!document.querySelector("link[rel=manifest]") && window.top === window;
  const falta = () => publicado() && !instalado();
  const nome = () => (iphone() ? (/iPhone|iPod/.test(navigator.userAgent) ? "Celular" : "Tablet") : android() ? (/Mobile/i.test(navigator.userAgent) ? "Celular" : "Tablet") : "Computador");
  const qual = () => (nome() === "Tablet" ? "iPad" : "iPhone");

  const passo = (titulo, texto, extra) => h("li", null, h("p", null, h("strong", null, titulo), texto && [" ", texto]), extra);
  const NO_IPHONE = [
    ["Toque em Compartilhar", "e, na lista, em Adicionar à Tela de Início. No Safari mais novo, Compartilhar fica dentro dos três pontos."],
    ["Confirme em Adicionar.", "Se houver uma chave para abrir como app, deixe ligada."],
  ];
  function passos() {
    if (iphone()) return NO_IPHONE.concat([["Abra pelo ícone novo.", "Daqui em diante, use sempre ele."]]);
    if (android()) return [["Abra o menu do Chrome,", "nos três pontos do alto."], ["Toque em Instalar.", "Conforme a versão, está em “Instalar e criar atalho” ou em “Adicionar à tela inicial”."], ["Abra pelo ícone novo.", "Ele fica junto dos outros aplicativos."]];
    return [["Clique no ícone de instalar,", "no fim da barra de endereço do Chrome ou do Edge."], ["Não apareceu?", "No Chrome, abra os três pontos > Transmitir, salvar e compartilhar > Instalar esta página como um app. No Edge, os três pontos > Mais ferramentas > Aplicativos > Instalar este site como um aplicativo."], ["Abra pelo ícone novo.", "Dá para fixar na barra de tarefas."]];
  }
  const lista = () => h("ol", { class: "passo-a-passo" }, passos().map((p) => passo(p[0], p[1])));

  /* No iPhone o aplicativo instalado começa vazio: o convite, ou a cópia dos dados, vai junto pela mão da pessoa.
     Devolve true se ela preferiu continuar no Safari. */
  async function noIphone(convite, chegou) {
    const A = P.app, D = A.D, temAqui = D.iniciado && !D.exemplo && !D.conexao;
    const levar = convite
      ? passo("Copie o convite.", "", botao("Copiar convite", { icone: "copy", ao: acao(async () => { if (!(await ui.copiar(convite))) throw new Error("O Safari não deixou copiar. Tente de novo."); aviso("Convite copiado. Agora instale."); }) }))
      : temAqui && passo("Baixe uma cópia dos dados.", "O aplicativo instalado começa vazio, e ela leva tudo para ele.", A.adm() && A.D.sessao ? botao("Baixar cópia", { icone: "download", ao: acao(() => P.telas.ajustes.fazerCopia()) }) : h("p", { class: "nota" }, "Quem faz é um administrador, em Ajustes > Aparelho."));
    const depois = convite ? ["Abra pelo ícone novo,", "toque em “Já tenho a planilha” e em “Colar convite”."] : temAqui ? ["Abra pelo ícone novo", "e toque em “Restaurar uma cópia”."] : ["Abra pelo ícone novo.", "Daqui em diante, use sempre ele."];
    return dialogo({
      titulo: "Instale neste " + qual(), sub: "No Safari, os dados somem depois de 7 dias sem uso. No aplicativo instalado, ficam.", classe: "dialogo-pequeno",
      corpo: h("ol", { class: "passo-a-passo" }, levar, NO_IPHONE.map((p) => passo(p[0], p[1])), passo(depois[0], depois[1])),
      acoes: [chegou && { texto: "Usar no Safari mesmo assim", valor: true }, { texto: "Entendi", principal: true, valor: false }].filter(Boolean),
    });
  }

  /* O navegador que sabe instalar sozinho mostra a janela dele. Nos outros, o caminho é explicado. */
  async function abrir() {
    const A = P.app;
    if (A.instalar) { const e = A.instalar; A.instalar = null; await e.prompt(); return; }
    if (iphone()) { await noIphone(A.D.conexao ? A.S.convite(location.origin + location.pathname) : ""); return; }
    await dialogo({ titulo: "Instalar neste aparelho", sub: "Abre em janela própria, com ícone, e funciona sem internet.", classe: "dialogo-pequeno", corpo: lista(), acoes: [{ texto: "Entendi", principal: true }] });
  }
  /* uma linha discreta, para a tela de entrada. Some quando já está instalado. */
  const chamada = () => falta() && h("button", { type: "button", class: "elo elo-icone", onclick: acao(abrir) }, icone("download"), "Instalar neste aparelho");

  P.instalacao = { iphone, android, instalado, publicado, falta, nome, lista, noIphone, abrir, chamada };
})((globalThis.Padaria = globalThis.Padaria || {}));
