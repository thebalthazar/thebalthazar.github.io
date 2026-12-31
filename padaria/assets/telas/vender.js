/* Padaria: tela de venda. */
(function (P) {
  "use strict";
  const U = P.util, R = P.regras, ui = P.ui, C = P.comum;
  const { r2, r3 } = U;
  const { h, trocar, icone, botao, botaoIcone, aviso, acao, dialogo, campo } = ui;

  /* O cupom em andamento vive fora da tela: trocar de tela ou fechar o aplicativo não o perde */
  const LINHAS = 150; // por cupom: uma venda precisa caber em uma célula da planilha
  const novo = () => ({ itens: [], desc: null });
  let c = novo(), espera = [];
  /* Venda abaixo da margem que um administrador autorizou: vale para este cupom, do jeito que está, e enquanto
     a tela não muda. Fica só na memória, porque leva a chave de quem autorizou. */
  let liberacao = null; // { cupom, por }
  let ordem = new Map(), ordemDe = "";
  let visor = null; // última linha do visor: { nome, valor }
  let troco = null; // depois da venda, o visor mostra o troco até o próximo item
  let verCupom = false; // no celular, a entrega de uma encomenda já abre no cupom

  const guardar = () => P.app.D.guardarPref("carrinho", c).catch(ui.erro);
  const porEmEspera = () => espera.push({ hora: U.agora(), total: R.fechar(c.itens, descontoDaVenda()).total, cupom: c });
  async function preparar() {
    const D = P.app.D, [a, b, o] = await Promise.all([D.pref("carrinho"), D.pref("espera"), D.pref("procura")]);
    c = a && a.itens ? a : novo();
    espera = b || [];
    if (o && o.dia === U.hoje()) { ordem = new Map(o.lista); ordemDe = o.dia; } else { ordem = new Map(); ordemDe = ""; }
  }
  /* A ordem dos itens muda uma vez por dia, para ninguém procurar o botão no lugar errado */
  async function atualizarOrdem() {
    if (ordemDe === U.hoje()) return false;
    ordem = await P.app.D.procura();
    ordemDe = U.hoje();
    if (ordem.size) await P.app.D.guardarPref("procura", { dia: ordemDe, lista: Array.from(ordem) });
    return true;
  }
  async function esvaziar() {
    c = novo(); espera = []; visor = troco = null; ordem = new Map(); ordemDe = "";
    await Promise.all(["carrinho", "espera", "procura"].map((k) => P.app.D.guardarPref(k, undefined)));
  }

  /* O produto com o preço de hoje. Em promoção, o preço normal fica em "cheio" e segue junto até os relatórios. */
  const aVenda = (p) => { const preco = R.COMUM.precoDe(p, U.hoje()); return preco === p.preco ? p : Object.assign({}, p, { preco, cheio: p.preco }); };

  /* ---------------- contas do cupom ---------------- */
  const conta = (i) => (U.fracionada(i.un) ? U.qtd(i.qtd, i.un) : U.num(i.qtd, i.qtd % 1 ? 3 : 0)) + " × " + U.dinheiro(i.preco);
  function descontoDaVenda() {
    if (!c.desc) return 0;
    const t = R.fechar(c.itens, 0).total;
    return Math.min(t, c.desc.modo === "%" ? r2((t * c.desc.v) / 100) : c.desc.v);
  }
  const controle = () => R.controleMargem(c.itens, descontoDaVenda(), P.app.D.est.config.margemMinima);
  const assinatura = () => JSON.stringify([c.itens.map((i) => [i.p, i.qtd, i.preco, i.desc]), c.desc]);
  function acertarDesconto(i) {
    const bruto = r2(i.qtd * i.preco);
    i.desc = !i.dv ? 0 : Math.min(bruto, i.dm === "%" ? r2((bruto * i.dv) / 100) : i.dv);
  }

  /* ---------------- entrega de encomenda ---------------- */

  /* Entregar é vender: os itens vêm com o preço combinado, e o que estava no cupom espera a vez. O cupom leva "de", a
     encomenda como ela era, para ser refeito se alguém mudar o pedido enquanto ele está parado. */
  async function trazer(e) {
    const D = P.app.D, de = JSON.stringify(e.itens), mesma = (x) => x.encomenda === e.id && x.de === de;
    if (!mesma(c)) {
      const parada = espera.find((x) => mesma(x.cupom));
      espera = espera.filter((x) => x.cupom.encomenda !== e.id);
      if (c.itens.length && c.encomenda !== e.id) porEmEspera();
      c = parada ? parada.cupom : { desc: null, encomenda: e.id, numero: e.numero, cliente: e.cliente, de, itens: e.itens.map((i) => {
        const p = D.est.produtos.get(i.p);
        return Object.assign({ p: i.p, codigo: i.codigo, nome: i.nome, un: i.un, cat: i.cat, qtd: i.qtd, preco: i.preco, custo: p ? p.custo : i.custo, min: p ? p.margemMinima : null, desc: 0 }, i.cheio && { cheio: i.cheio });
      }) };
      visor = troco = liberacao = null;
      await D.guardarPref("espera", espera);
      await D.guardarPref("carrinho", c);
    }
    verCupom = true;
    P.app.ir("vender");
  }
  const pedido = () => (c.encomenda ? P.app.D.est.encomendas.get(c.encomenda) || null : null);

  /* ---------------- diálogos do cupom ---------------- */

  /* No toque, o cursor não entra no campo sozinho, para o teclado do celular não abrir. Se houver um teclado ligado ao
     aparelho, o primeiro algarismo leva o cursor para lá */
  function levarAoCampo(ev, onde) {
    const alvo = /^[\d.,]$/.test(ev.key) && !ev.ctrlKey && !ev.altKey && !ev.metaKey && ev.target.type !== "text" && onde.querySelector("input[data-numero]");
    if (alvo) alvo.focus();
  }

  /* Quanto? Pelo peso, pela quantidade ou por valor ("me vê cinco reais de pão") */
  const QUANTOS = [1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 30];
  function medir(p) {
    const peso = U.fracionada(p.unidade), quilo = /^(kg|l)$/i.test(p.unidade), toque = ui.toque();
    let modo = "medida", qtd = null;
    const leitura = h("div", { class: "leitura" }), conta = h("p", { class: "leitura-conta", "aria-live": "polite" }), atalhos = h("div"), teclas = h("div");
    return dialogo({
      titulo: p.nome, sub: U.dinheiro(p.preco) + (peso ? " por " + p.unidade : " cada") + (p.cheio ? ", em promoção (normal " + U.dinheiro(p.cheio) + ")" : ""), classe: "dialogo-pequeno", foco: toque ? null : ".leitura input",
      tecla: (e) => levarAoCampo(e, leitura),
      leitor: () => aviso("Diga quanto de " + p.nome + " antes de passar o próximo produto.", { tipo: "alerta" }),
      corpo: ({ principal, fechar }) => {
        const calcular = (v) => {
          qtd = !(v > 0) ? null : modo === "medida" ? v : peso ? r2(v) / p.preco : Math.floor(r2(v) / p.preco + 1e-9);
          const sobra = modo === "valor" && !peso && qtd ? r2(v - qtd * p.preco) : 0;
          trocar(conta, qtd ? [modo === "medida" ? "" : U.qtd(qtd, p.unidade) + " = ", h("strong", null, U.dinheiro(qtd * p.preco)), sobra > 0 && ", sobram " + U.dinheiro(sobra)]
            : h("span", { class: "fraco" }, v > 0 ? "Não chega ao preço de um" : modo === "valor" ? "Digite o valor pedido" : peso ? "Digite o peso da balança" : "Ou digite outra quantidade"));
          principal.disabled = !qtd;
        };
        const desenhar = () => {
          const e = modo === "valor" ? ui.dinheiro({ rotulo: "Valor", semTeclado: toque, aoMudar: calcular, dica: "0,00" })
            : peso ? ui.numero({ casas: 3, peso: quilo, sufixo: p.unidade, rotulo: "Peso", semTeclado: toque, aoMudar: calcular, dica: "0,000" }) : ui.numero({ casas: 0, sufixo: U.unidade(2, p.unidade), rotulo: "Quantidade", semTeclado: toque, aoMudar: calcular, dica: "0" });
          trocar(leitura, e, conta);
          /* a quantidade de sempre entra com um toque; peso e valor a pessoa confere antes */
          if (modo === "medida" && !peso) trocar(atalhos, h("div", { class: "quantos", role: "group", "aria-label": "Quantidade" }, QUANTOS.map((x) => h("button", { type: "button", onclick: () => fechar(x) }, h("b", null, x), h("small", null, U.valor(x * p.preco))))));
          else trocar(atalhos, h("div", { class: "atalhos" }, (modo === "valor" ? (peso ? [5, 10, 15, 20] : [2, 3, 5, 10, 20]) : [0.1, 0.2, 0.3, 0.5, 1]).map((x) => h("button", { type: "button", class: "ficha", onclick: () => e.por(x) }, modo === "valor" ? "R$ " + x : quilo && x < 1 ? x * 1000 + (/l/i.test(p.unidade) ? " ml" : " g") : U.num(x) + " " + p.unidade))));
          trocar(teclas, toque && ui.teclado(e, modo === "valor" ? 2 : peso ? 3 : 0));
          calcular(null);
          if (!toque) setTimeout(() => e.entrada.focus(), 0);
        };
        desenhar();
        const partes = peso ? [leitura, atalhos] : [atalhos, leitura];
        return h("div", null, ui.segmentos([{ v: "medida", t: peso ? "Por peso" : "Por quantidade" }, { v: "valor", t: "Por valor" }], modo, (m) => { modo = m; desenhar(); }, "Como o cliente pediu"), partes, teclas);
      },
      acoes: [{ texto: "Adicionar", principal: true, ao: () => qtd }],
    });
  }

  function campoDesconto(modo, valor, aoMudar) {
    let e;
    const lugar = h("div"), por = (m, v) => { modo = m; e = m === "%" ? ui.numero({ casas: 0, casasMax: 2, sufixo: "%", valor: v, rotulo: "Desconto em %", aoMudar }) : ui.dinheiro({ valor: v, rotulo: "Desconto em reais", aoMudar }); trocar(lugar, e); };
    por(modo, valor);
    const seg = ui.segmentos([{ v: "R$", t: "Em reais" }, { v: "%", t: "Em %" }], modo, (m) => { por(m, null); aoMudar(null); e.entrada.focus(); }, "Tipo de desconto");
    const caixa = h("div", { class: "prosa" }, seg, lugar);
    caixa.modo = () => modo;
    caixa.ler = () => e.ler() || 0;
    caixa.por = (m, v) => { seg.por(m); por(m, v); aoMudar(v); };
    return caixa;
  }

  function editarItem(k) {
    const A = P.app, i = c.itens[k], cheio = U.fracionada(i.un), copia = Object.assign({}, i);
    let mexeuQtd = false;
    const resumo = h("div", { "aria-live": "polite" });
    const mostrar = () => {
      acertarDesconto(copia);
      const m = R.controleMargem([copia], 0, A.D.est.config.margemMinima), l = m.fechamento.linhas[0];
      trocar(resumo, h("div", { class: "conta forte" }, h("span", null, "Fica em"), h("strong", null, U.dinheiro(l.total))),
        A.adm() && l.margem != null && h("div", { class: "conta fraco" }, h("span", null, "Margem do item"), h("span", { class: m.nivel === "ok" ? null : "negativo" }, U.pct(l.margem) + " (mínimo " + U.pct(R.minimoDe(copia, A.D.est.config.margemMinima), 0) + ")")),
        m.nivel === "bloqueia" && h("p", { class: "campo-ajuda campo-alerta" }, "Abaixo da margem mínima." + (A.adm() ? "" : " A venda vai pedir a senha de um administrador.")));
    };
    const qtd = ui.numero({ casas: cheio ? 3 : 0, casasMax: 3, peso: /^(kg|l)$/i.test(i.un), sufixo: i.un, valor: r3(i.qtd), aoMudar: (v) => { mexeuQtd = true; if (v > 0) { copia.qtd = r3(v); mostrar(); } } });
    const desc = campoDesconto(i.dm || "R$", i.dv || null, (v) => { copia.dv = Math.max(0, v || 0); copia.dm = desc ? desc.modo() : i.dm; mostrar(); });
    mostrar();
    return dialogo({
      titulo: i.nome, sub: U.dinheiro(i.preco) + " por " + i.un + (i.cheio ? ", em promoção" : ""), classe: "dialogo-pequeno",
      corpo: h("div", { class: "prosa" }, campo(cheio ? "Peso" : "Quantidade", qtd), h("div", { class: "campo" }, h("p", { class: "forte" }, "Desconto neste item"), desc), resumo),
      acoes: [{ texto: "Tirar do cupom", icone: "trash-2", valor: "tirar" }, { texto: "Pronto", principal: true, ao: () => {
        const q = qtd.ler();
        if (!(q > 0)) throw new Error("A quantidade precisa ser maior que zero.");
        copia.dm = desc.modo(); copia.dv = desc.ler();
        if (!mexeuQtd) copia.qtd = i.qtd; // o peso da etiqueta tem mais casas do que a tela mostra
        acertarDesconto(copia);
        return "ok";
      } }],
    }).then((r) => { if (r === "tirar") c.itens.splice(k, 1); else if (r === "ok") c.itens[k] = copia; return !!r; });
  }

  function darDesconto() {
    if (!c.itens.length) { aviso("Adicione um item antes de dar desconto.", { tipo: "alerta" }); return Promise.resolve(false); }
    const A = P.app, total = R.fechar(c.itens, 0).total, maximo = R.descontoMaximo(c.itens, A.D.est.config.margemMinima);
    const antes = c.desc, resumo = h("div", { "aria-live": "polite" });
    const mostrar = () => {
      const v = desc ? desc.ler() : (antes && antes.v) || 0, modo = desc ? desc.modo() : (antes && antes.modo) || "R$";
      const d = Math.min(total, Math.max(0, modo === "%" ? r2((total * v) / 100) : v));
      trocar(resumo, h("div", { class: "conta" }, h("span", null, "Desconto"), h("span", null, U.dinheiro(-d))), h("div", { class: "conta forte" }, h("span", null, "Total com desconto"), h("strong", null, U.dinheiro(total - d))),
        h("p", { class: ["campo-ajuda", d > maximo && "campo-alerta"] }, !A.adm() ? (d > maximo ? "Passa do limite. A venda vai pedir a senha de um administrador." : maximo > 0 ? "Até " + U.dinheiro(maximo) + " (" + U.pct((maximo / total) * 100) + ") você pode dar sem autorização." : "Qualquer desconto aqui precisa de autorização.")
          : d > maximo ? "Passa do limite da margem mínima." : maximo > 0 ? "Até " + U.dinheiro(maximo) + " (" + U.pct((maximo / total) * 100) + ") respeita a margem mínima." : "Qualquer desconto aqui passa do limite da margem mínima."));
    };
    let desc = null;
    desc = campoDesconto((antes && antes.modo) || "%", (antes && antes.v) || null, () => mostrar());
    mostrar();
    return dialogo({
      titulo: "Desconto na venda", sub: "Total do cupom: " + U.dinheiro(total), classe: "dialogo-pequeno",
      corpo: h("div", { class: "prosa" }, desc, h("div", { class: "atalhos" }, [5, 10, 15].map((x) => h("button", { type: "button", class: "ficha", onclick: () => desc.por("%", x) }, x + "%"))), resumo),
      acoes: [antes && { texto: "Tirar desconto", valor: "tirar" }, { texto: "Aplicar", principal: true, ao: () => "ok" }].filter(Boolean),
    }).then((r) => {
      if (r === "tirar") c.desc = null;
      else if (r === "ok") c.desc = desc.ler() > 0 ? { modo: desc.modo(), v: desc.modo() === "%" ? Math.min(100, desc.ler()) : r2(desc.ler()) } : null;
      return !!r;
    });
  }

  async function liberar(ctl) {
    const A = P.app, itens = ctl.problemas.filter((p) => p.desconto), f = ctl.fechamento;
    const motivo = "O desconto deixa a venda com margem de " + U.pct(ctl.margem) + ". O mínimo é " + U.pct(ctl.minimo) + ".";
    if (!A.adm()) return A.autorizar("Desconto de " + U.dinheiro(f.desconto) + " em uma venda de " + U.dinheiro(f.subtotal) + ". Passa do limite da margem mínima.");
    return ui.confirmar({ titulo: "Vender abaixo da margem mínima?", texto: [motivo].concat(itens.map((p) => p.nome + ": margem de " + U.pct(p.margem) + (p.prejuizo ? ", abaixo do custo." : "."))), sim: "Vender assim mesmo" });
  }

  /* ---------------- pagamento ---------------- */

  /* Notas que o cliente costuma dar por esse valor */
  function notas(v) {
    const r = [];
    [5, 10, 20, 50, 100, 200].forEach((n) => { const x = Math.ceil(r2(v) / n - 1e-9) * n; if (x > v && r.indexOf(x) < 0) r.push(x); });
    return r.sort((a, b) => a - b).slice(0, 4);
  }

  let lido = ""; // código de barras passado com a janela do pagamento aberta
  const conhece = (codigo) => { const todos = Array.from(P.app.D.est.produtos.values()).filter((p) => p.ativo && p.tipo !== "Insumo"); return todos.some((p) => p.barras === codigo || p.codigo === codigo) || !!(etiqueta(codigo, todos) || {}).p; };
  function pagar(liberada, liberou) {
    const A = P.app, D = A.D, cfg = D.est.config, desconto = descontoDaVenda(), total = R.fechar(c.itens, desconto).total;
    const formas = C.formasAtivas(), toque = ui.toque(), e = pedido(), pagos = e && e.sinal ? [R.pagamentoSinal(e.sinal, U.hoje())] : [];
    const acima = new Map(); // de cada fiado que passa do limite, quem autorizou
    const entregue = new Map(); // de cada pagamento em dinheiro, quanto o cliente deu
    let atual = null, vendida = null, tela;
    const falta = () => r2(total - U.soma(pagos, (p) => p.valor));
    const lado = h("div", { class: "pagar-lado" }), centro = h("div", { class: "pagar-lado" }), corpo = h("div", null, h("div", { class: "pagar" }, lado, centro));
    let confirmarForma = null, confirmando = false, atalho = 0;

    const registrar = acao(async () => {
      if (vendida) return;
      const recebido = entregue.size ? r2(U.soma(Array.from(entregue.values()))) : null;
      vendida = await D.vender({ itens: c.itens, desconto, pagamentos: pagos, recebido, troco: recebido == null ? null : r2(recebido - U.soma(Array.from(entregue.keys()), (p) => p.valor)), cliente: (pagos.find((p) => p.cliente) || {}).cliente || c.cliente || "", encomenda: c.encomenda || "", liberada, acimaDoLimite: acima.size > 0 }, liberou || Array.from(acima.values())[0]);
      c = novo();
      liberacao = null;
      guardar();
      visor = null;
      troco = vendida.troco > 0 ? vendida.troco : null;
      fim();
      if (P.impressao.opcoes().automatica) P.impressao.venda(vendida).catch(ui.erro);
    });
    function receber(forma, valor, cliente, por) {
      const p = R.pagamento(forma, Math.min(r2(valor), falta()), U.hoje(), cliente);
      if (forma.tipo === "Dinheiro") entregue.set(p, r2(valor));
      pagos.push(p);
      if (por) acima.set(p, por);
      atual = null;
      desenhar();
      if (falta() <= 0) registrar();
    }
    /* Quanto a pessoa deve, contando o que já foi anotado neste mesmo pagamento, e até quanto pode dever */
    function fiadoDe(nome) {
      const k = R.COMUM.chaveNome, d = D.fiadoDe(nome);
      return { deve: r2(d.deve + U.soma(pagos.filter((p) => p.tipo === "Fiado" && k(p.cliente) === k(nome)), (p) => p.valor)), limite: d.limite };
    }
    const passaDoLimite = (d, valor) => d.limite != null && d.deve + valor > d.limite + 0.004;
    function liberarFiado(nome, valor, d) {
      const texto = nome + (d.deve > 0 ? " já deve " + U.dinheiro(d.deve) + " e" : "") + " pode dever até " + U.dinheiro(d.limite) + ". Com esta venda, passa a dever " + U.dinheiro(d.deve + valor) + ".";
      return A.adm() ? ui.confirmar({ titulo: "Passar do limite do fiado?", texto, sim: "Vender assim mesmo" }) : A.autorizar("Fiado acima do limite. " + texto);
    }
    function desenharLado() {
      const f = falta();
      trocar(lado, h("div", { class: "visor" }, h("p", { class: "visor-linha" }, h("span", null, U.plural(c.itens.length, "item", "itens")), desconto > 0 && h("span", null, "desconto " + U.valor(desconto))), h("p", { class: "visor-total" }, h("span", null, pagos.length ? "FALTA" : "TOTAL"), h("strong", null, U.valor(pagos.length ? f : total)))),
        pagos.length > 0 && h("ul", { class: "pagar-lista" }, pagos.map((p, k) => h("li", null, icone(C.SIMBOLO[p.tipo] || "wallet"), h("span", null, p.forma), U.dinheiro(p.valor), f > 0 && p.tipo !== "Sinal" && ui.botaoIcone("x", "Tirar " + p.forma, () => { entregue.delete(p); acima.delete(p); pagos.splice(k, 1); atual = null; desenhar(); })))),
        !pagos.length && !atual && h("p", { class: "nota" }, "Para dividir, escolha uma forma e mude o valor. O restante fica para a próxima."));
    }
    function escolha() {
      confirmarForma = null;
      trocar(centro, h("div", { class: "formas" }, formas.map((f, k) => h("button", { type: "button", class: "forma", onclick: () => { atual = f; desenhar(); } }, icone(C.SIMBOLO[f.tipo] || "wallet"), h("span", null, f.nome), k < 9 && h("kbd", null, k + 1)))));
      if (!toque) { const b = centro.querySelector("button"); if (b) b.focus(); }
    }
    function formulario(f) {
      const devido = falta(), partes = [];
      let entrada, quem = null, valor = devido;
      const topo = h("p", { class: "pagar-forma-topo" }, botaoIcone("chevron-left", "Escolher outra forma", () => { atual = null; desenhar(); }), f.nome);
      const ok = botao("", { tipo: "principal", enviar: true, classe: "cobrar" });
      const rotulo = (t) => ok.replaceChildren(h("span", null, t));
      if (f.tipo === "Dinheiro") {
        const saida = h("div", { "aria-live": "polite" });
        const mostrar = (v) => {
          valor = v == null ? devido : v;
          const x = r2(valor - devido);
          trocar(saida, h("p", { class: ["troco", x < 0 && "troco-falta"] }, h("span", null, x < 0 ? "Ainda falta" : "Troco"), h("strong", null, U.dinheiro(Math.abs(x)))));
          rotulo(x < 0 ? "Receber parte" : "Confirmar");
        };
        entrada = ui.dinheiro({ dica: U.valor(devido), semTeclado: toque, aoMudar: mostrar });
        partes.push(campo("Quanto o cliente deu", entrada), h("div", { class: "atalhos" }, h("button", { type: "button", class: "ficha", onclick: () => entrada.por(devido) }, "Certinho"), notas(devido).map((n) => h("button", { type: "button", class: "ficha", onclick: () => entrada.por(n) }, "R$ " + n))), saida, toque && ui.teclado(entrada, 2));
        mostrar(null);
        confirmarForma = () => { if (!(valor > 0)) throw new Error("Informe quanto o cliente deu."); receber(f, valor); };
      } else {
        const qr = h("div", { class: "pix" });
        const chave = f.tipo === "Pix" && cfg.pixChave ? R.chavePix(cfg.pixTipo, cfg.pixChave) : "";
        let copia = "", dizerFiado = null;
        const mostrar = (v) => {
          valor = v == null ? devido : v;
          if (dizerFiado) dizerFiado();
          rotulo(valor < devido ? "Receber parte" : f.tipo === "Fiado" ? "Anotar fiado" : f.tipo === "Pix" ? "Pix recebido" : "Confirmar");
          if (!chave) return;
          copia = R.pix({ chave, valor: Math.min(valor, devido), nome: cfg.pixNome || cfg.nome, cidade: cfg.pixCidade });
          trocar(qr, P.qr(copia), botao("Copiar código Pix", { icone: "copy", classe: "botao-pequeno", ao: acao(async () => { if (await ui.copiar(copia)) aviso("Código Pix copiado."); }) }));
        };
        entrada = ui.dinheiro({ valor: devido, aoMudar: mostrar });
        if (f.tipo === "Fiado") {
          const deve = h("p", { class: "campo-ajuda", "aria-live": "polite" });
          quem = ui.sugestoes({ placeholder: "Nome do cliente", value: c.cliente || "" }, C.clientes());
          dizerFiado = () => {
            const d = fiadoDe(quem.ler()), passa = passaDoLimite(d, valor || 0);
            deve.hidden = !quem.ler() || (!d.deve && d.limite == null);
            deve.className = "campo-ajuda" + (passa ? " campo-alerta" : "");
            deve.textContent = (d.deve > 0 ? "Já deve " + U.dinheiro(d.deve) + ". " : "") + (d.limite == null ? "" : passa ? "Passa do limite de " + U.dinheiro(d.limite) + (A.adm() ? "." : ": vai pedir a senha de um administrador.") : "O limite é " + U.dinheiro(d.limite) + ".");
          };
          quem.entrada.addEventListener("input", () => dizerFiado());
          partes.push(campo("Cliente", quem), deve);
        }
        partes.push(campo("Valor", entrada), f.tipo === "Pix" && (chave ? qr : h("p", { class: "nota" }, "Para mostrar o QR code com o valor aqui, cadastre a chave Pix em Ajustes.")));
        if (f.tipo === "Pix") partes.push(h("p", { class: "nota" }, "Confira no aplicativo do banco antes de confirmar: o recebimento não é verificado sozinho."));
        mostrar(devido);
        confirmarForma = async () => {
          const v = entrada.ler();
          if (!(v > 0)) throw new Error("Informe o valor.");
          if (v > devido) throw new Error("O valor passa do que falta pagar. Troco só existe em dinheiro.");
          if (quem && !quem.ler()) { quem.entrada.focus(); throw new Error("Diga quem está levando fiado."); }
          const d = quem && fiadoDe(quem.ler()), por = quem && passaDoLimite(d, v) ? await liberarFiado(quem.ler(), v, d) : null;
          if (por === false) return;
          receber(f, v, quem ? quem.ler() : "", por);
        };
      }
      trocar(centro, topo, h("div", { class: "pagar-forma" }, partes), ok);
      if (!toque || (quem && !quem.ler())) (quem && !quem.ler() ? quem : entrada).entrada.focus();
    }
    function pronto() {
      confirmarForma = registrar;
      trocar(centro, h("p", null, total > 0 ? "Pagamento completo." : "O desconto cobre a venda inteira. Nada a receber."), botao("Registrar venda", { tipo: "principal", enviar: true, classe: "cobrar" }));
      const b = centro.querySelector("button"); if (b) b.focus();
    }
    function desenhar() { desenharLado(); if (falta() <= 0) pronto(); else if (atual) formulario(atual); else escolha(); }
    function fim() {
      confirmarForma = () => tela.fechar(true);
      tela.titulo("Venda " + vendida.numero + " registrada");
      const b = botao("Nova venda", { tipo: "principal", enviar: true, classe: "cobrar", tecla: "Enter" });
      trocar(corpo, h("div", { class: "feito" }, icone("circle-check"),
        troco ? [h("div", { class: "feito-troco" }, h("p", null, "Troco"), h("p", { class: "feito-valor" }, U.dinheiro(troco))), h("p", { class: "fraco" }, "Recebido " + U.dinheiro(vendida.recebido) + " por " + U.dinheiro(vendida.recebido - vendida.troco) + (vendida.pagamentos.length > 1 ? " em dinheiro" : ""))]
          : [h("p", { class: "feito-valor" }, U.dinheiro(vendida.total)), h("p", { class: "fraco" }, C.comoPagou(vendida))]),
        h("div", { class: "prosa" }, botao("Imprimir cupom", { icone: "printer", ao: acao(async () => { try { await P.impressao.venda(vendida); } finally { b.focus(); } }) }), b)); // o Enter seguinte é da próxima venda, não de outro cupom
      b.focus();
    }
    return dialogo({
      titulo: "Receber", classe: "dialogo-pagar",
      corpo: (t) => { tela = t; desenhar(); return corpo; },
      enviar: async () => {
        if (confirmando || !confirmarForma) return;
        confirmando = true;
        try { await confirmarForma(); } catch (x) { aviso(x.message, { tipo: "alerta" }); } finally { confirmando = false; }
      },
      tecla: (e) => {
        if (vendida || e.ctrlKey || e.altKey || e.metaKey) return;
        if (atual) { levarAoCampo(e, centro); return; }
        const f = falta() > 0 && /^[1-9]$/.test(e.key) && formas[+e.key - 1];
        if (f) { e.preventDefault(); atalho = e.timeStamp; atual = f; desenhar(); }
      },
      /* Passar um produto aqui é pedir mais um item, ou começar a próxima venda. Com parte já recebida, não dá para voltar */
      leitor: (codigo, desde) => {
        if (confirmando) { aviso("A venda ainda estava sendo gravada. Passe o produto de novo.", { tipo: "alerta" }); return; }
        if (!vendida && atual && atalho >= desde) { atual = null; desenhar(); } // um algarismo do código tinha escolhido a forma
        if (vendida || (!pagos.length && conhece(codigo))) { lido = codigo; tela.fechar(!!vendida); return; }
        aviso(pagos.length ? "Esta venda já tem uma parte paga. Termine e passe o produto na próxima." : "Nenhum produto com “" + codigo + "”.", { tipo: "alerta" });
      },
      foco: toque ? "h2" : ".forma, .cobrar",
    }).then(() => !!vendida);
  }

  /* ---------------- a tela ---------------- */

  /* "3*101" ou "3x pão": quantidade e depois o item */
  function interpretar(txt) {
    const m = /^\s*(\d+(?:[.,]\d+)?)\s*[*xX×]\s*(.*)$/.exec(txt);
    return m ? { qtd: U.lerNumero(m[1], { peso: true }), termo: m[2].trim() } : { qtd: null, termo: txt.trim() };
  }
  const balanca = () => Object.assign({ digitos: 4, conteudo: "preco" }, P.app.prefs.balanca);
  const comeco = (n) => (n === 4 ? 6 : 1 + n); // onde o valor começa: com código de 4 dígitos, há um zero no meio
  /* O contrário: o código de um pacote pesado aqui, para o leitor ler como se fosse da balança */
  function codigoPesado(p, peso) {
    const b = balanca(), n = +b.digitos, casas = 12 - comeco(n), v = String(b.conteudo === "peso" ? Math.round(peso * 1000) : Math.round(r2(R.COMUM.precoDe(p, U.hoje()) * peso) * 100));
    if (!/^\d+$/.test(p.codigo) || String(+p.codigo).length > n || v.length > casas) return "";
    const s = ("2" + String(+p.codigo).padStart(n, "0")).padEnd(comeco(n), "0") + v.padStart(casas, "0");
    return "0123456789".split("").map((d) => s + d).find(P.barras.certo);
  }
  /* Etiqueta de balança: 2, código do item, valor (ou peso) e dígito verificador */
  function etiqueta(txt, produtos) {
    if (!/^2\d{12}$/.test(txt) || !P.barras.certo(txt)) return null;
    const b = balanca(), n = +b.digitos;
    const p = produtos.find((x) => /^\d+$/.test(x.codigo) && +x.codigo === +txt.slice(1, 1 + n));
    const v = +txt.slice(comeco(n), 12);
    if (!p) return { erro: "A etiqueta é do item " + +txt.slice(1, 1 + n) + ", que não está cadastrado." };
    if (!(v > 0) || !(p.preco > 0)) return { erro: "A etiqueta de “" + p.nome + "” veio sem valor." };
    return { p, qtd: b.conteudo === "peso" ? v / 1000 : v / 100 / p.preco };
  }

  function montar(el) {
    const A = P.app, D = A.D;
    let categoria = "", ladrilhos = new Map();
    const busca = h("input", { type: "search", placeholder: "Nome, código ou código de barras", "aria-label": "Buscar produto para vender", autocomplete: "off", spellcheck: "false", enterkeyhint: "done" });
    const limpar = botaoIcone("x", "Limpar busca", () => { busca.value = ""; vitrinar(); busca.focus(); }, { hidden: true });
    const tecla = h("kbd", null, "F3");
    const fichas = h("div", { class: "fichas", role: "group", "aria-label": "Categorias" });
    const vitrine = h("div", { class: "vitrine", role: "group", "aria-label": "Produtos" });
    const comanda = h("section", { class: "comanda", "aria-label": "Cupom" }), barra = h("button", { type: "button", class: "barra-cupom", onclick: (e) => { if (barra.classList.contains("fechado")) { abrirAgora(e); return; } raiz.classList.add("com-comanda"); comanda.querySelector("button").focus({ preventScroll: true }); } });
    const raiz = h("div", { class: "vender" }, h("h1", { class: "so-leitor" }, "Vender"), h("div", { class: "balcao" }, h("div", { class: "balcao-topo" }, h("div", { class: "busca" }, icone("search"), busca, limpar, tecla)), fichas, vitrine), comanda, barra);
    el.append(raiz);

    const vendaveis = () => Array.from(D.est.produtos.values()).filter((p) => p.ativo && p.tipo !== "Insumo").map(aVenda);
    const porProcura = (a, b) => (ordem.get(b.id) || 0) - (ordem.get(a.id) || 0) || a.nome.localeCompare(b.nome, "pt-BR");

    function fichar() {
      const m = new Map();
      vendaveis().forEach((p) => { const k = p.categoria || "Sem categoria"; m.set(k, (m.get(k) || 0) + (ordem.get(p.id) || 0)); });
      const nomes = Array.from(m.keys()).sort((a, b) => m.get(b) - m.get(a) || a.localeCompare(b, "pt-BR"));
      if (nomes.indexOf(categoria) < 0) categoria = "";
      fichas.hidden = nomes.length < 2;
      trocar(fichas, [""].concat(nomes).map((k) => h("button", { type: "button", class: "ficha", "aria-pressed": String(k === categoria), onclick: () => { categoria = k; busca.value = ""; fichar(); vitrinar(); vitrine.scrollTop = 0; } }, k || "Tudo")));
    }
    function vitrinar() {
      const { termo } = interpretar(busca.value);
      const todos = vendaveis(), lista = termo ? C.procurar(todos, termo, ordem) : todos.filter((p) => !categoria || (p.categoria || "Sem categoria") === categoria).sort(porProcura);
      limpar.hidden = !busca.value;
      tecla.hidden = !!busca.value;
      ladrilhos = new Map();
      const parte = lista.slice(0, 300);
      trocar(vitrine, parte.map((p, k) => {
        const s = R.situacaoEstoque(p), n = h("span", { class: "produto-qtd", hidden: true });
        const b = h("button", { type: "button", class: ["produto", termo && k === 0 && "primeiro", p.cheio && "em-promocao"], onclick: acao(() => escolher(p)) }, h("span", { class: "produto-nome" }, p.nome),
          h("span", { class: "produto-pe" }, p.preco > 0 ? h("span", { class: "produto-preco" }, p.cheio && h("s", { "aria-label": "Preço normal " + U.valor(p.cheio) + ", em promoção por" }, U.valor(p.cheio)), U.valor(p.preco), p.unidade !== "un" && h("small", null, "/" + p.unidade)) : h("span", { class: "produto-saldo" }, "sem preço"),
            s === "zerado" || s === "negativo" ? h("span", { class: "produto-saldo zerado" }, "sem saldo") : s === "baixo" && h("span", { class: "produto-saldo" }, "só " + (U.fracionada(p.unidade) ? U.num(p.estoque, 1) + "\u00a0" + p.unidade : U.num(p.estoque, p.estoque % 1 ? 1 : 0)))), n);
        ladrilhos.set(p.id, { b, n, un: p.unidade });
        return b;
      }));
      if (!parte.length) vitrine.append(todos.length ? ui.vazio(termo ? "Nenhum produto com “" + termo + "”." : "Nenhum produto nesta categoria.") : ui.vazio("Nenhum produto para vender ainda.", A.adm() && botao("Cadastrar produto", { tipo: "principal", icone: "plus", ao: () => A.ir("produtos/novo") })));
      if (lista.length > parte.length) vitrine.append(ui.vazio("Mostrando 300 de " + U.num(lista.length) + ". Use a busca para achar os outros."));
      marcar();
    }
    /* Só acerta as etiquetas de quantidade, sem refazer os botões que a pessoa está tocando */
    function marcar() {
      const m = new Map();
      c.itens.forEach((i) => m.set(i.p, r3((m.get(i.p) || 0) + i.qtd)));
      ladrilhos.forEach((l, id) => { const q = m.get(id); l.n.hidden = !q; l.n.textContent = q ? U.qtd(q, "") : ""; l.b.classList.toggle("no-cupom", !!q); });
    }

    const itemDe = (p, qtd) => Object.assign({ p: p.id, codigo: p.codigo, nome: p.nome, un: p.unidade, cat: p.categoria, qtd, preco: p.preco, custo: p.custo, min: p.margemMinima, desc: 0 }, p.cheio && { cheio: p.cheio });
    function incluir(p, qtd) {
      const inteiro = !U.fracionada(p.unidade), igual = inteiro && c.itens.find((i) => i.p === p.id && !i.dv && i.preco === p.preco);
      if (!igual && c.itens.length >= LINHAS) throw new Error("Este cupom chegou a " + LINHAS + " linhas. Receba esta parte e continue em outra venda.");
      if (igual) igual.qtd = r3(igual.qtd + qtd); else c.itens.push(itemDe(p, qtd));
      const i = igual || c.itens[c.itens.length - 1];
      visor = { nome: (inteiro ? U.num(qtd, qtd % 1 ? 3 : 0) + " " : U.qtd(qtd, p.unidade) + " ") + p.nome, valor: r2(qtd * p.preco) };
      troco = null;
      mudou(c.itens.indexOf(i));
    }
    async function escolher(p, qtd) {
      p = aVenda(D.est.produtos.get(p.id) || p); // a promoção pode ter acabado com a tela aberta
      if (!(p.preco > 0)) { aviso("“" + p.nome + "” está sem preço." + (A.adm() ? "" : " Avise um administrador."), { tipo: "alerta", acao: A.adm() && { texto: "Cadastrar", ao: () => A.ir("produtos/" + p.id) } }); return; }
      const procurado = busca.value;
      if (qtd == null && (U.fracionada(p.unidade) || p.perguntar)) { qtd = await medir(p); if (qtd == null) return; }
      incluir(p, qtd == null ? 1 : qtd);
      if (procurado) { busca.value = busca.value.indexOf(procurado) === 0 ? busca.value.slice(procurado.length) : ""; vitrinar(); } // o que veio depois já é o próximo item
    }
    const porEnter = acao(async () => {
      const { qtd, termo } = interpretar(busca.value);
      if (!termo) return;
      const todos = vendaveis(), e = todos.some((p) => p.barras === termo) ? null : etiqueta(termo, todos);
      if (e && e.erro) { busca.select(); throw new Error(e.erro); }
      if (e) { busca.value = ""; vitrinar(); incluir(e.p, e.qtd); return; }
      const p = C.procurar(todos, termo, ordem)[0];
      if (!p) { busca.select(); aviso("Nenhum produto com “" + termo + "”.", { tipo: "alerta" }); return; }
      if (qtd != null && !(qtd > 0)) throw new Error("A quantidade precisa ser maior que zero.");
      await escolher(p, qtd);
    });

    /* Sem caixa aberto não há venda: é a primeira coisa a fazer no dia, e a tela diz isso antes do primeiro cliente */
    const abrirAgora = acao(async () => { if (await C.abrirCaixa() && !ui.toque()) busca.focus(); });
    function comandar(novoItem) {
      const ctl = controle(), f = ctl.fechamento, n = c.itens.length, caixa = D.caixaAberto();
      const foco = comanda.contains(document.activeElement) ? document.activeElement.getAttribute("data-foco") : null;
      const rolagem = comanda.querySelector(".comanda-itens"), onde = rolagem ? rolagem.scrollTop : 0;
      const fechado = !caixa && !n && !troco;
      const ultima = visor || (n ? { nome: c.itens[n - 1].nome, valor: f.linhas[n - 1].bruto } : null);
      const noCupom = new Map();
      c.itens.forEach((i) => noCupom.set(i.p, r3((noCupom.get(i.p) || 0) + i.qtd)));
      const falta = (i) => { const p = D.est.produtos.get(i.p); return p && p.controla && noCupom.get(i.p) > p.estoque ? (p.estoque > 0 ? "só há " + U.qtd(p.estoque, U.fracionada(p.unidade) ? p.unidade : "") + " no estoque" : "sem saldo no estoque") : ""; };
      const linha = (i, k) => {
        const l = f.linhas[k], alerta = falta(i), inteiro = !U.fracionada(i.un);
        const mudar = (d) => { i.qtd = r3(i.qtd + d); if (i.qtd <= 0) c.itens.splice(k, 1); else acertarDesconto(i); visor = null; mudou(); };
        return h("li", { class: ["comanda-item", k === novoItem && "novo"] },
          h("button", { type: "button", class: "comanda-nome", "data-foco": "nome" + k, onclick: acao(async () => { if (await editarItem(k)) { visor = null; mudou(); } }), title: "Mudar quantidade ou dar desconto" }, h("strong", null, i.nome),
            h("small", null, conta(i), i.cheio && h("span", { class: "promocao" }, " em promoção"), l.proprio > 0 && ", desconto " + U.valor(l.proprio), alerta && h("span", { class: "alerta" }, ", " + alerta))),
          inteiro ? h("div", { class: "passos" }, h("button", { type: "button", "data-foco": "menos" + k, "aria-label": i.qtd > 1 ? "Menos um " + i.nome : "Tirar " + i.nome, onclick: () => mudar(-1) }, icone(i.qtd > 1 ? "minus" : "trash-2")), h("b", null, U.num(i.qtd, i.qtd % 1 ? 3 : 0)), h("button", { type: "button", "data-foco": "mais" + k, "aria-label": "Mais um " + i.nome, onclick: () => mudar(1) }, icone("plus")))
            : botaoIcone("trash-2", "Tirar " + i.nome, () => { c.itens.splice(k, 1); visor = null; mudou(); }, { "data-foco": "tirar" + k }),
          h("span", { class: "comanda-valor" }, U.valor(l.liquido)));
      };
      const itens = h("div", { class: "comanda-itens" }, n ? h("ul", null, c.itens.map(linha)) : fechado ? h("div", { class: "caixa-convite" }, icone("lock"), h("h2", null, "O caixa está fechado"), h("p", null, C.semCaixa()), botao("Abrir o caixa", { tipo: "principal", icone: "lock-open", ao: abrirAgora })) : ui.vazio(troco ? null : "Toque em um produto, digite o nome ou use o leitor de código de barras."));
      trocar(comanda,
        h("div", { class: "comanda-topo" },
          h("div", { class: "comanda-acoes" }, botao("Produtos", { icone: "chevron-left", classe: "voltar-vitrine botao-pequeno", ao: () => raiz.classList.remove("com-comanda") }), h("p", null, n ? U.plural(n, "item", "itens") : caixa ? (caixa.operador ? "Caixa de " + caixa.operador : "Caixa aberto") : "Caixa fechado"),
            botaoIcone("history", "Últimas vendas", acao(C.ultimasVendas), { "data-foco": "ultimas" }),
            espera.length > 0 && h("button", { type: "button", class: "botao botao-pequeno", onclick: acao(verEspera) }, icone("play"), h("span", null, "Em espera: " + espera.length)),
            n > 0 && [botaoIcone("pause", "Deixar este cupom em espera", acao(pausar)), botaoIcone("trash-2", "Limpar o cupom", acao(limparCupom))]),
          h("div", { class: "visor", role: "status" }, h("p", { class: "visor-linha" }, h("span", null, troco ? "Troco" : ultima ? ultima.nome : caixa ? "Caixa livre" : "Caixa fechado"), h("span", null, troco ? U.valor(troco) : ultima ? U.valor(ultima.valor) : "")), h("p", { class: "visor-total" }, h("span", null, "TOTAL"), h("strong", null, U.valor(f.total)))),
          c.encomenda && n > 0 && faixaDaEncomenda()),
        itens,
        h("div", { class: "comanda-pe" },
          f.desconto > 0 && h("div", { class: "conta fraco" }, h("span", null, "Subtotal"), h("span", null, U.dinheiro(f.subtotal))),
          h("div", { class: "conta" }, h("button", { type: "button", class: "elo", "data-foco": "desconto", onclick: acao(async () => { if (await darDesconto()) mudou(); }) }, f.geral > 0 ? "Desconto na venda" + (c.desc.modo === "%" ? " (" + U.num(c.desc.v, c.desc.v % 1 ? 2 : 0) + "%)" : "") : "Dar desconto"), f.geral > 0 ? h("span", null, U.dinheiro(-f.geral)) : h("kbd", null, "F4")),
          n > 0 && A.adm() && A.prefs.verMargem !== false && margem(ctl),
          h("button", { type: "button", class: "botao botao-principal cobrar", "data-foco": "cobrar", disabled: !n, onclick: cobrar }, h("span", null, "Cobrar"), h("kbd", null, "F2"))));
      const rola = comanda.querySelector(".comanda-itens");
      if (novoItem === n - 1) rola.scrollTop = rola.scrollHeight; else rola.scrollTop = onde;
      if (foco) { const e = comanda.querySelector('[data-foco="' + foco + '"]') || comanda.querySelector('[data-foco="cobrar"]'); if (e) e.focus({ preventScroll: true }); }
      barra.classList.toggle("fechado", fechado);
      if (fechado) trocar(barra, icone("lock"), h("span", null, "O caixa está fechado"), h("b", null, "Abrir"));
      else trocar(barra, h("span", null, n ? U.plural(n, "item", "itens") + (ultima ? ", " + ultima.nome : "") : troco ? "Troco " + U.valor(troco) : caixa ? "Caixa livre" : "Caixa fechado"), h("strong", null, U.valor(f.total)), icone("chevron-right"));
      if (!n && raiz.classList.contains("com-comanda")) raiz.classList.remove("com-comanda");
    }
    function faixaDaEncomenda() {
      const e = pedido();
      return h("button", { type: "button", class: "comanda-encomenda", "data-foco": "encomenda", onclick: acao(() => P.telas.encomendas.ver(c.encomenda)) }, icone("calendar-clock"),
        h("span", null, h("strong", null, "Encomenda " + c.numero.replace("-", "\u2011") + ", " + c.cliente), h("small", null, !e || e.situacao !== "aberta" ? "Já foi " + (e && e.situacao === "cancelada" ? "cancelada" : "entregue") + ". Limpe este cupom." : JSON.stringify(e.itens) !== c.de ? "O pedido mudou. Abra e toque em Entregar para atualizar." : e.sinal ? "Já pagou " + U.dinheiro(e.sinal.valor) + " de sinal" : "Sem sinal")), icone("chevron-right"));
    }
    /* Margem da venda, só para quem administra: barra até a margem e risco no mínimo */
    function margem(ctl) {
      if (ctl.margem == null) return h("p", { class: "margem" }, h("span", { class: "margem-linha" }, h("span", null, "Margem"), h("span", null, "sem custo cadastrado")));
      const vendaAbaixo = ctl.margem < ctl.minimo - 1e-9, ruins = ctl.problemas;
      const texto = ctl.nivel === "ok" ? "lucro bruto " + U.dinheiro(ctl.lucro) : vendaAbaixo || !ruins.length ? "abaixo do mínimo de " + U.pct(ctl.minimo, 0) : ruins[0].nome + (ruins.length > 1 ? " e mais " + (ruins.length - 1) : "") + " abaixo do mínimo";
      return h("div", { class: ["margem", "margem-" + ctl.nivel] }, h("div", { class: "margem-linha" }, h("span", null, "Margem " + U.pct(ctl.margem)), h("span", { class: ctl.nivel === "bloqueia" ? "negativo" : "fraco" }, texto)),
        h("div", { class: "margem-trilho", "aria-hidden": "true" }, h("i", { style: { width: Math.max(0, Math.min(100, ctl.margem)) + "%" } }), h("b", { style: { left: Math.min(99, ctl.minimo) + "%" } })));
    }
    function mudou(novoItem) { comandar(novoItem); marcar(); guardar(); }

    async function limparCupom() {
      if (c.itens.length > 1 && !(await ui.confirmar({ titulo: "Limpar o cupom?", texto: "Os " + c.itens.length + " itens saem da tela. Nada foi vendido ainda" + (c.encomenda ? ", e a encomenda não muda." : "."), sim: "Limpar", perigo: true }))) return;
      c = novo(); visor = troco = null; mudou();
    }
    async function pausar() {
      porEmEspera();
      c = novo(); visor = null;
      const gravou = D.guardarPref("espera", espera);
      mudou(); // sem esperar a gravação: um toque nesse meio tempo cairia no cupom que acabou de sair
      await gravou;
      aviso("Cupom em espera. Atenda o próximo e retome quando quiser.");
    }
    async function verEspera() {
      const k = await dialogo({ titulo: "Cupons em espera", classe: "dialogo-pequeno", corpo: ({ fechar }) => h("ul", { class: "lista-linhas" }, espera.map((x, k) => h("li", null, h("div", null, h("strong", null, U.dinheiro(x.total)), h("small", null, (x.cupom.encomenda ? "Encomenda de " + x.cupom.cliente + ", desde " : "Desde ") + U.hora(x.hora) + ": " + U.juntar(x.cupom.itens.slice(0, 3).map((i) => i.nome)) + (x.cupom.itens.length > 3 ? "..." : ""))), botao("Retomar", { classe: "botao-pequeno", ao: () => fechar(k) })))) });
      if (k == null) return;
      const x = espera.splice(k, 1)[0];
      if (c.itens.length) porEmEspera();
      c = x.cupom; visor = troco = null;
      const gravou = D.guardarPref("espera", espera);
      mudou();
      await gravou;
    }
    const cobrar = acao(async () => {
      if (!c.itens.length) { aviso("Adicione um item antes de cobrar.", { tipo: "alerta" }); return; }
      const ctl = controle(), abaixo = ctl.nivel === "bloqueia", cupom = assinatura(), e = pedido();
      if (c.encomenda && (!e || e.situacao !== "aberta")) { aviso("A encomenda " + c.numero + " já foi " + (e && e.situacao === "cancelada" ? "cancelada" : "entregue") + ". Limpe este cupom.", { tipo: "alerta" }); return; }
      if (e && e.sinal && ctl.fechamento.total < e.sinal.valor) { aviso("O total ficou menor que o sinal de " + U.dinheiro(e.sinal.valor) + ". Cancele a encomenda, devolvendo o sinal, e venda sem ela.", { tipo: "alerta", tempo: 9000 }); return; }
      if (abaixo && !(liberacao && liberacao.cupom === cupom)) { const por = await liberar(ctl); if (!por) return; liberacao = { cupom, por }; }
      if (!D.caixaAberto() && !(await C.abrirCaixa())) return;
      const vendeu = await pagar(abaixo, abaixo ? liberacao.por : null);
      if (vendeu) { raiz.classList.remove("com-comanda"); mudou(); if (!ui.toque()) busca.focus(); } else comandar();
      if (lido) {
        const antes = assinatura();
        busca.value = lido; lido = "";
        await porEnter();
        if (!vendeu && assinatura() !== antes) aviso("O produto entrou no cupom. Confira o total e cobre de novo.");
      }
    });

    busca.addEventListener("input", vitrinar);
    busca.addEventListener("keydown", (e) => {
      if (e.key === "Enter") { e.preventDefault(); porEnter(); }
      else if (e.key === "Escape" && busca.value) { e.preventDefault(); busca.value = ""; vitrinar(); }
    });
    /* Letra ou número digitado em qualquer lugar vai para a busca: é assim que o leitor de código de barras funciona */
    function teclas(e) {
      if (ui.dialogoAberto()) return;
      if (e.key === "F2") { e.preventDefault(); cobrar(); }
      else if (e.key === "F3") { e.preventDefault(); busca.focus(); busca.select(); }
      else if (e.key === "F4" && !e.altKey) { e.preventDefault(); acao(async () => { if (await darDesconto()) mudou(); })(); }
      else if (!e.ctrlKey && !e.metaKey && !e.altKey && e.key.length === 1 && e.key !== " " && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) busca.focus();
    }
    document.addEventListener("keydown", teclas);

    fichar(); vitrinar(); comandar();
    if (verCupom) raiz.classList.add("com-comanda");
    verCupom = false;
    atualizarOrdem().then((mudouOrdem) => { if (mudouOrdem && raiz.isConnected) { fichar(); vitrinar(); } }).catch(ui.erro);
    if (!ui.toque() && !ui.dialogoAberto()) busca.focus({ preventScroll: true });
    return {
      atualizar() { const y = vitrine.scrollTop; fichar(); vitrinar(); vitrine.scrollTop = y; comandar(); },
      sair() { document.removeEventListener("keydown", teclas); liberacao = null; },
    };
  }

  P.telas.vender = { montar, preparar, esvaziar, trazer, aVenda, etiqueta, codigoPesado, interpretar, notas };
})((globalThis.Padaria = globalThis.Padaria || {}));
