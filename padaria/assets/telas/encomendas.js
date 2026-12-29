/* Padaria: encomendas. Pedido com dia e hora, com ou sem sinal. A entrega é uma venda e passa pelo cupom. */
(function (P) {
  "use strict";
  const U = P.util, R = P.regras, ui = P.ui, C = P.comum;
  const { h, trocar, icone, botao, aviso, acao, dialogo, campo } = ui;

  const aberta = (e) => e.situacao === "aberta";
  const passou = (e) => aberta(e) && e.entrega < U.agora();
  const falta = (e) => U.r2(e.total - (e.sinal ? e.sinal.valor : 0));
  const curto = (n) => n.replace("-", "\u2011"); // o número não se parte no fim da linha
  const porHora = (a, b) => (a.entrega < b.entrega ? -1 : a.entrega > b.entrega ? 1 : a.numero < b.numero ? -1 : 1);
  const lista = () => Array.from(P.app.D.est.encomendas.values());
  /* "hoje", "amanhã", "sexta, 2 de janeiro" */
  const porExtenso = (dia) => U.DIAS[U.semana(dia)] + ", " + +dia.slice(8, 10) + " de " + U.MESES[+dia.slice(5, 7) - 1];
  function diaDe(dia) {
    const d = U.diasEntre(U.hoje(), dia);
    return d === 0 ? "hoje" : d === 1 ? "amanhã" : d === -1 ? "ontem" : porExtenso(dia);
  }
  const maiuscula = (t) => t.charAt(0).toUpperCase() + t.slice(1);
  /* As de hoje e as que já passaram do dia: é o número que aparece no menu */
  const paraHoje = () => lista().filter((e) => aberta(e) && U.dia(e.entrega) <= U.hoje()).length;

  const entregar = (e) => P.telas.vender.trazer(e);

  /* ---------------- uma encomenda ---------------- */

  async function ver(id) {
    const A = P.app, D = A.D, e = D.est.encomendas.get(id);
    if (!e) { aviso("Essa encomenda não está mais neste aparelho. Ela continua na planilha.", { tipo: "alerta" }); return; }
    const linha = (a, b, classe) => h("div", { class: ["conta", classe] }, h("span", null, a), h("span", null, b)), s = e.sinal, f = e.fim || {};
    const r = await dialogo({
      titulo: "Encomenda " + curto(e.numero), sub: e.cliente + ", " + diaDe(U.dia(e.entrega)) + " às " + U.hora(e.entrega), classe: "dialogo-ficha",
      corpo: h("div", { class: "prosa" },
        passou(e) && h("p", { class: "recado recado-alerta" }, icone("clock"), h("span", null, "A hora da entrega já passou.")),
        e.situacao === "cancelada" && h("p", { class: "recado recado-critico" }, icone("circle-alert"), h("span", null, "Cancelada em " + U.dataHora(f.data) + (f.quem ? " por " + f.quem : "") + "." + (f.motivo ? " Motivo: " + f.motivo + "." : "") + (s ? (f.sinal === "fica" ? " O sinal ficou com a padaria." : " O sinal foi devolvido.") : ""))),
        e.situacao === "entregue" && h("p", { class: "recado recado-bom" }, icone("circle-check"), h("span", null, "Entregue em " + U.dataHora(f.data) + (f.quem ? " por " + f.quem : "") + ".")),
        h("ul", { class: "lista-linhas" }, e.itens.map((i) => h("li", null, h("div", null, h("strong", null, i.nome), h("small", null, U.qtd(i.qtd, i.un) + " × " + U.dinheiro(i.preco) + (i.cheio > i.preco ? ", em promoção" : ""))), h("span", { class: "forte" }, U.dinheiro(U.r2(i.qtd * i.preco)))))),
        h("div", null, linha("Total", h("strong", null, U.dinheiro(e.total)), "forte"),
          s && linha("Sinal em " + s.forma, U.dinheiro(-s.valor)), aberta(e) && s && linha("Falta pagar na entrega", h("strong", null, U.dinheiro(falta(e))), "forte"),
          e.telefone && linha("Telefone", h("a", { class: "elo", href: "tel:" + e.telefone.replace(/[^\d+]/g, "") }, e.telefone)),
          linha("Anotada", U.dataHora(e.criada) + (e.operador ? " por " + e.operador : ""), "fraco"),
          e.semAutorizacao && linha("Preço abaixo da margem", "sem autorização", "negativo")),
        e.obs && h("p", { class: "recado" }, icone("info"), h("span", null, e.obs)),
        C.historicoDe(e.id, "Quem anotou e quem mudou")),
      acoes: (aberta(e) ? [{ texto: "Cancelar encomenda", icone: "x", valor: "cancelar" }, { texto: "Mudar", icone: "pencil", valor: "mudar" }, { texto: "Imprimir", icone: "printer", valor: "imprimir" }, { texto: "Entregar", principal: true, valor: "entregar" }]
        : [{ texto: "Repetir pedido", icone: "copy", valor: "repetir" }, e.venda && { texto: "Ver a venda", icone: "shopping-basket", valor: "venda" }, { texto: "Fechar", principal: true, valor: "" }]).filter(Boolean),
    });
    if (r === "entregar") await entregar(D.est.encomendas.get(id));
    if (r === "mudar") await anotar(id);
    if (r === "repetir") await anotar(null, e);
    if (r === "imprimir") await P.impressao.encomenda(e);
    if (r === "venda") await C.verVenda(e.venda);
    if (r === "cancelar") await cancelar(e);
  }

  async function cancelar(e) {
    const A = P.app, D = A.D, s = e.sinal, liberou = s ? await A.autorizar("Cancelar a encomenda " + e.numero + ", com sinal de " + U.dinheiro(s.valor) + ".") : true;
    if (!liberou) return;
    const motivo = ui.sugestoes({ placeholder: "Escolha ou escreva" }, ["Cliente desistiu", "Não vai dar para produzir", "Não veio buscar", "Erro no registro"]);
    const formas = C.formasAtivas().filter((f) => f.tipo !== "Fiado").map((f) => f.nome), forma = ui.escolha(formas, s && formas.indexOf(s.forma) >= 0 ? s.forma : formas[0]), cForma = campo("Devolver em", forma, { ajuda: "Em dinheiro, sai da gaveta deste aparelho." });
    let destino = "devolve";
    const ok = await dialogo({
      titulo: "Cancelar a encomenda " + curto(e.numero) + "?", sub: e.cliente + ", " + U.dinheiro(e.total), classe: "dialogo-pequeno",
      corpo: h("div", { class: "prosa" }, campo("Motivo", motivo),
        s && h("div", { class: "campo" }, h("p", { class: "rotulo" }, "O sinal de " + U.dinheiro(s.valor)), ui.segmentos([{ v: "devolve", t: "Devolver ao cliente" }, { v: "fica", t: "Fica com a padaria" }], destino, (x) => { destino = x; cForma.hidden = x !== "devolve"; }, "O que fazer com o sinal")), s && cForma),
      acoes: [{ texto: "Voltar", valor: false }, { texto: "Cancelar encomenda", tipo: "perigo", principal: true, ao: async () => { await D.cancelarEncomenda(e.id, { motivo: motivo.ler(), sinal: destino, forma: forma.ler() }, liberou); return true; } }],
    });
    if (ok) aviso("Encomenda " + curto(e.numero) + " cancelada." + (s ? (destino === "fica" ? " O sinal virou receita." : " Devolva " + U.dinheiro(s.valor) + " ao cliente.") : ""), { tempo: 6000 });
  }

  /* ---------------- anotar ou mudar ---------------- */

  /* Combinar menos que o preço de hoje é dar desconto, e segue a mesma margem mínima da venda. O que já estava combinado não conta de novo. */
  function margemDosPrecos(linhas, antes) {
    const D = P.app.D, ja = new Map(((antes && antes.itens) || []).map((i) => [i.p, i.preco]));
    return R.controleMargem(linhas.map((l) => {
      const p = D.est.produtos.get(l.p), tabela = ja.get(l.p) === l.preco || !p ? l.preco : Math.max(l.preco, P.telas.vender.aVenda(p).preco);
      return Object.assign({}, l, { preco: tabela, desc: U.r2((tabela - l.preco) * l.qtd), custo: p ? p.custo : l.custo, min: p ? p.margemMinima : null });
    }), 0, D.est.config.margemMinima);
  }

  /* modelo: encomenda antiga que está sendo repetida */
  async function anotar(id, modelo) {
    const A = P.app, D = A.D, e = id ? D.est.encomendas.get(id) : null, base = e || modelo || {}, linhas = new Map();
    const cliente = ui.sugestoes({ value: base.cliente || "", placeholder: "Nome de quem encomendou" }, C.clientes()), telefone = ui.texto({ type: "tel", inputmode: "tel", value: base.telefone || "" });
    const dia = ui.data(e ? U.dia(e.entrega) : U.somaDias(U.hoje(), 1), e ? null : { min: U.hoje() }), hora = h("input", { type: "time", value: base.entrega ? U.hora(base.entrega) : "" }), obs = h("textarea", { rows: 2, maxlength: 300, placeholder: "Sabor, recheio, o que escrever no bolo" });
    obs.value = base.obs || "";
    const cCliente = campo("Cliente", cliente, { classe: "campo-8" }), cHora = campo("Hora", hora, { classe: "campo-6" }), cDia = campo("Dia da entrega", dia, { classe: "campo-6" });
    cliente.entrada.addEventListener("change", () => { if (!telefone.ler()) telefone.value = C.telefoneDe(cliente.ler()); });

    const itens = h("div", { class: "linhas-mov" }), conta = h("div", { "aria-live": "polite" });
    const formas = C.formasAtivas().filter((f) => f.tipo !== "Fiado").map((f) => f.nome);
    const sinal = ui.dinheiro({ dica: "0,00", aoMudar: () => somar() }), forma = ui.escolha(formas, formas.indexOf("Pix") >= 0 ? "Pix" : formas[0]);
    const cForma = campo("Pago em", forma, { classe: "campo-6 campo-tudo" }), cSinal = campo("Sinal já pago", Object.assign(h("div", { class: "com-atalho" }, sinal, h("button", { type: "button", class: "ficha", onclick: () => sinal.por(U.r2(total() / 2)) }, "Metade")), { entrada: sinal.entrada }), { classe: "campo-6 campo-tudo", opcional: true });
    const prontas = () => Array.from(linhas.values()).filter((l) => l.qtd > 0), total = () => R.totalEncomenda(prontas().map((l) => Object.assign({}, l, { preco: l.preco || 0 })));
    function somar() {
      const t = total(), s = e ? (e.sinal || { valor: 0 }).valor : sinal.ler() || 0;
      cForma.hidden = !(sinal.ler() > 0);
      trocar(conta, h("div", { class: "conta forte" }, h("span", null, "Total"), h("strong", null, U.dinheiro(t))), s > 0 && h("div", { class: "conta" }, h("span", null, s > t ? "O sinal passa do total em" : "Falta pagar na entrega"), h("strong", { class: s > t ? "negativo" : null }, U.dinheiro(Math.abs(U.r2(t - s))))));
    }
    /* de: a linha que já estava combinada; sem ela, vale o preço de hoje */
    function incluir(p, de) {
      const hoje = P.telas.vender.aVenda(p), l = de ? Object.assign({}, de) : { p: p.id, codigo: p.codigo, nome: p.nome, un: p.unidade, cat: p.categoria, qtd: null, preco: hoje.preco || null, custo: p.custo, cheio: hoje.cheio };
      linhas.set(l.p, l);
      const ajuda = h("small", null), acertar = () => { ajuda.textContent = l.qtd > 0 && l.preco > 0 ? "Dá " + U.dinheiro(U.r2(l.qtd * l.preco)) + (l.preco < hoje.preco ? ", abaixo do preço de hoje (" + U.dinheiro(hoje.preco) + ")" : "") : "por " + l.un + (hoje.cheio ? ", em promoção hoje" : ""); somar(); };
      const qtd = ui.numero({ casas: 0, casasMax: 3, valor: l.qtd, sufixo: l.un, rotulo: "Quantidade de " + l.nome, aoMudar: (v) => { l.qtd = v; acertar(); } });
      qtd.entrada.dataset.produto = l.p;
      const preco = ui.dinheiro({ valor: l.preco, rotulo: "Preço de " + l.nome, aoMudar: (v) => { l.preco = v; acertar(); } });
      const linha = h("div", { class: "linha-mov" }, h("div", null, h("strong", null, l.nome), ajuda), qtd, preco, ui.botaoIcone("x", "Tirar " + l.nome, () => { linhas.delete(l.p); linha.remove(); vazio.hidden = linhas.size > 0; somar(); }));
      itens.append(linha);
      vazio.hidden = true;
      acertar();
      return qtd.entrada;
    }
    const vazio = ui.vazio("Procure acima o que foi encomendado.");
    const produtos = () => Array.from(D.est.produtos.values()).filter((p) => p.ativo && p.tipo !== "Insumo" && !linhas.has(p.id));
    const busca = C.buscaProduto({ produtos, rotulo: "Adicionar produto", dica: "Adicionar produto", nota: (p) => U.dinheiro(P.telas.vender.aVenda(p).preco), aoEscolher: (p) => setTimeout(() => { const n = incluir(p); n.focus(); n.scrollIntoView({ block: "nearest" }); }, 0) });
    C.andarComEnter(itens, busca);
    (base.itens || []).forEach((i) => {
      const p = D.est.produtos.get(i.p) || { id: i.p, nome: i.nome, unidade: i.un, preco: i.preco, custo: i.custo };
      if (e) incluir(p, i); else if (D.est.produtos.has(i.p) && p.ativo) { const n = incluir(p); n.value = U.saldo(i.qtd, ""); n.dispatchEvent(new Event("input")); } // o pedido repetido sai pelo preço de hoje
    });
    somar();

    const feita = await dialogo({
      titulo: e ? "Mudar a encomenda " + curto(e.numero) : "Nova encomenda", sub: e ? "" : "O estoque só baixa na entrega.", classe: "dialogo-movimento", foco: ui.toque() ? ".botao-icone" : cliente.entrada,
      corpo: h("div", { class: "prosa" }, h("div", { class: "campos" }, cCliente, campo("Telefone", telefone, { classe: "campo-4 campo-tudo", opcional: true }), cDia, cHora),
        h("div", { class: "campo" }, h("p", { class: "rotulo" }, "O que foi encomendado"), busca), vazio, itens,
        h("div", { class: "campos" }, campo("Observação", obs, { opcional: true }), !e && cSinal, !e && cForma), conta),
      acoes: [{ texto: "Voltar", valor: null }, { texto: e ? "Salvar" : "Anotar encomenda", principal: true, ao: async () => {
        const falha = (c, texto, alvo) => { c.dizer(texto, "erro"); alvo.focus(); return undefined; };
        if (!cliente.ler()) return falha(cCliente, "Diga de quem é a encomenda.", cliente.entrada);
        if (!dia.ler()) return falha(cDia, "Informe o dia.", dia);
        if (!hora.value) return falha(cHora, "Informe a hora.", hora);
        const entrega = dia.ler() + "T" + hora.value.slice(0, 5) + ":00", todas = Array.from(linhas.values());
        if (entrega !== base.entrega && entrega < U.agora()) return falha(cHora, "Esse dia e essa hora já passaram.", hora);
        if (!todas.length) throw new Error("Escolha o que foi encomendado.");
        todas.forEach((l) => { if (!(l.qtd > 0)) throw new Error("Informe a quantidade de “" + l.nome + "”."); if (!(l.preco > 0)) throw new Error("Informe o preço de “" + l.nome + "”."); });
        const s = !e && sinal.ler() > 0 ? { valor: sinal.ler(), forma: forma.ler() } : null, ctl = margemDosPrecos(todas, e);
        let liberou = null;
        if (ctl.nivel === "bloqueia") {
          const texto = "O preço combinado deixa a encomenda com margem de " + U.pct(ctl.margem) + ". O mínimo é " + U.pct(ctl.minimo) + ".";
          liberou = A.adm() ? await ui.confirmar({ titulo: "Combinar abaixo da margem mínima?", texto, sim: "Combinar assim mesmo" }) : await A.autorizar(texto);
          if (!liberou) return undefined;
        }
        if (s && C.formasAtivas().some((f) => f.nome === s.forma && f.tipo === "Dinheiro") && !D.caixaAberto() && !(await C.abrirCaixa())) return undefined; // dinheiro de sinal também é da gaveta
        return D.salvarEncomenda(id, { cliente: cliente.ler(), telefone: telefone.ler(), itens: todas, entrega, obs: obs.value, sinal: s }, liberou);
      } }],
    });
    if (!feita) return;
    aviso("Encomenda " + curto(feita.numero) + (e ? " salva" : " anotada") + " para " + diaDe(U.dia(feita.entrega)) + " às " + U.hora(feita.entrega) + ".", { tempo: 8000, acao: { texto: "Imprimir", ao: () => P.impressao.encomenda(feita).catch(ui.erro) } });
  }

  /* ---------------- a tela ---------------- */

  const filtro = { termo: "", dia: "" };

  function linhaDe(e, comDia) {
    const s = e.sinal, resta = falta(e);
    return h("li", { class: passou(e) && "atrasada" },
      h("time", { datetime: e.entrega }, comDia && h("small", null, U.dataCurta(e.entrega)), U.hora(e.entrega)),
      h("button", { type: "button", class: "encomenda", onclick: acao(() => ver(e.id)) }, h("strong", null, e.cliente), h("span", null, U.resumir(e.itens.map(C.quanto), 4)), e.obs && h("small", null, e.obs)),
      h("p", null, h("strong", null, U.dinheiro(e.total)), h("small", null, !s ? "a pagar" : resta > 0 ? "falta " + U.dinheiro(resta) : "já paga")),
      botao("Entregar", { classe: "botao-pequeno", ao: acao(() => entregar(e)) }));
  }

  /* O que produzir para as encomendas de um dia, com o pedido de cada um embaixo */
  function paraFazer(dia) {
    const D = P.app.D, m = new Map();
    lista().filter((e) => aberta(e) && U.dia(e.entrega) === dia).sort(porHora).forEach((e) => e.itens.forEach((i) => {
      if (!m.has(i.p)) m.set(i.p, { p: i.p, nome: i.nome, un: i.un, qtd: 0, de: [], produto: D.est.produtos.get(i.p) || null });
      const x = m.get(i.p);
      x.qtd = U.r3(x.qtd + i.qtd);
      x.de.push({ hora: U.hora(e.entrega), cliente: e.cliente, qtd: i.qtd, obs: e.obs });
    }));
    return Array.from(m.values()).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  }

  function montar(el, partes) {
    const A = P.app, ABAS = ["entregas", "fazer", "encerradas"], aba = ABAS.indexOf(partes[0]) < 0 ? "entregas" : partes[0], corpo = h("div", { class: "prosa-larga" }), abas = h("div");
    el.append(h("div", { class: "pagina" }, h("header", { class: "topo" }, h("h1", null, "Encomendas"), h("div", { class: "topo-acoes" }, botao("Nova encomenda", { tipo: "principal", icone: "plus", ao: acao(() => anotar()) }))), abas, corpo));
    const busca = h("input", { type: "search", placeholder: "Cliente, número ou produto", "aria-label": "Buscar encomenda", value: filtro.termo, autocomplete: "off", oninput: () => { filtro.termo = busca.value; listar(); } }), achados = h("div", { class: "prosa-larga" });
    const combina = (e) => { const t = U.normalizar(filtro.termo); return !t || U.normalizar([e.numero, e.cliente, e.telefone, e.obs].concat(e.itens.map((i) => i.nome)).join(" ")).indexOf(t) >= 0; };
    const comBusca = (n) => { const tem = n > 8 || !!filtro.termo; return tem && h("div", { class: "filtros" }, h("div", { class: "busca" }, icone("search"), busca)); };

    function listar() {
      const todas = lista();
      if (aba === "encerradas") {
        const fins = todas.filter((e) => !aberta(e) && combina(e)).sort((a, b) => ((a.fim || {}).data < (b.fim || {}).data ? 1 : -1));
        trocar(achados, h("section", { class: "cartao" }, h("div", { class: "tabela-solta" }, ui.tabela({
          legenda: "Encomendas encerradas", linhas: fins, limite: 60, vazio: filtro.termo ? "Nada com esse filtro." : "Nenhuma encomenda entregue ou cancelada nos últimos 90 dias.", aoClicar: (e) => ver(e.id).catch(ui.erro),
          colunas: [{ t: "Cliente", v: (e) => [e.cliente, h("small", null, curto(e.numero) + ", " + U.dataHora(e.entrega))] }, { t: "Itens", so: "medio", v: (e) => U.resumir(e.itens.map(C.quanto), 3) },
            { t: "Situação", v: (e) => (e.situacao === "cancelada" ? ui.selo("Cancelada", "critico") : ui.selo("Entregue", "bom")) }, { t: "Total", n: true, v: (e) => U.dinheiro(e.total) }],
        }))));
        return;
      }
      const hoje = U.hoje(), grupos = new Map();
      todas.filter((e) => aberta(e) && combina(e)).sort(porHora).forEach((e) => { const d = U.dia(e.entrega), k = d < hoje ? "" : d; if (!grupos.has(k)) grupos.set(k, []); grupos.get(k).push(e); });
      trocar(achados, grupos.size ? Array.from(grupos).map(([k, g]) => {
        const d = k ? diaDe(k) : "", perto = d === "hoje" || d === "amanhã";
        return ui.cartao(k ? maiuscula(d) : "Atrasadas", h("ul", { class: "encomendas" }, g.map((e) => linhaDe(e, !k))), { classe: !k && "cartao-critico", sub: (perto ? porExtenso(k) + ". " : "") + U.plural(g.length, "encomenda", "encomendas") + ", " + U.dinheiro(U.soma(g, (e) => e.total)) });
      }) : ui.cartao(null, filtro.termo ? ui.vazio("Nada com esse filtro.") : ui.vazio("Nenhuma encomenda aberta. O pedido anotado aqui aparece com dia e hora, entra na lista do que fazer e na previsão de produção.", botao("Anotar a primeira", { icone: "plus", ao: acao(() => anotar()) }))));
    }

    function fazer() {
      const dias = Array.from(lista().filter(aberta).reduce((m, e) => m.set(U.dia(e.entrega), (m.get(U.dia(e.entrega)) || 0) + 1), new Map())).sort((a, b) => (a[0] < b[0] ? -1 : 1));
      if (!dias.length) { trocar(corpo, ui.cartao(null, ui.vazio("Nada encomendado para fazer."))); return; }
      if (!dias.some((d) => d[0] === filtro.dia)) filtro.dia = (dias.find((d) => d[0] >= U.hoje()) || dias[dias.length - 1])[0];
      const l = paraFazer(filtro.dia), proprios = l.filter((x) => x.produto && x.produto.tipo === "Produção própria"), comEstoque = l.some((x) => x.produto && x.produto.controla);
      trocar(corpo, h("div", { class: "fichas", role: "group", "aria-label": "Dia" }, dias.map((d) => h("button", { type: "button", class: "ficha", "aria-pressed": String(d[0] === filtro.dia), onclick: () => { filtro.dia = d[0]; fazer(); } }, maiuscula(U.diasEntre(U.hoje(), d[0]) > 1 || d[0] < U.hoje() ? U.DIAS[U.semana(d[0])] + " " + U.dataCurta(d[0]) : diaDe(d[0])) + " (" + d[1] + ")"))),
        ui.cartao("Para fazer " + diaDe(filtro.dia), h("div", { class: "tabela-solta" }, ui.tabela({
          legenda: "O que foi encomendado para " + diaDe(filtro.dia), linhas: l,
          colunas: [{ t: "Produto", v: (x) => [x.nome, h("small", null, x.de.map((d) => d.hora + " " + d.cliente + (x.de.length > 1 ? ": " + U.saldo(d.qtd, "") : "")).join(" · "))] },
            { t: "Fazer", n: true, v: (x) => h("strong", { class: "grande" }, U.saldo(x.qtd, x.un)) },
            comEstoque && { t: "Na prateleira", n: true, so: "medio", v: (x) => (x.produto && x.produto.controla ? U.saldo(x.produto.estoque, x.un) : "") }].filter(Boolean),
        })), { sub: maiuscula(porExtenso(filtro.dia)), acoes: [botao("Imprimir", { classe: "botao-pequeno", icone: "printer", ao: acao(() => P.impressao.paraFazer(filtro.dia, l)) }), proprios.length > 0 && botao("Já produzi", { classe: "botao-pequeno", icone: "chef-hat", ao: acao(() => P.telas.estoque.movimento("Produção", proprios.map((x) => ({ p: x.p, q: x.qtd })), true)) })].filter(Boolean) }),
        A.adm() && h("p", { class: "nota" }, "Aqui está só o que foi encomendado. A previsão com o balcão fica em ", h("a", { class: "elo", href: "#relatorios/vendidos" }, "Relatórios, Mais vendidos"), "."));
    }
    function desenhar() {
      const abertas = lista().filter(aberta);
      trocar(abas, ui.abas([{ v: "entregas", t: "Entregas", n: paraHoje() }, { v: "fazer", t: "Para fazer" }, { v: "encerradas", t: "Encerradas" }], aba, (v) => A.ir("encomendas/" + v), "Encomendas"));
      if (aba === "fazer") { fazer(); return; }
      if (!achados.isConnected) trocar(corpo, comBusca(aba === "encerradas" ? lista().length - abertas.length : abertas.length), achados);
      listar();
    }
    desenhar();
    return { atualizar: desenhar };
  }

  P.telas.encomendas = { montar, ver, anotar, paraHoje };
})((globalThis.Padaria = globalThis.Padaria || {}));
