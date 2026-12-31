/* Padaria: ajustes. Dados da casa e logo, margem, formas de pagamento, impressão, planilha e cópia. As pessoas estão em equipe.js. */
(function (P) {
  "use strict";
  const U = P.util, R = P.regras, ui = P.ui, C = P.comum;
  const { h, trocar, icone, botao, aviso, acao, dialogo, campo } = ui;

  const recado = (tipo, nome, ...partes) => h("div", { class: "recado" + (tipo ? " recado-" + tipo : "") }, icone(nome), h("div", null, partes));
  const elo = (texto, ao) => h("button", { type: "button", class: "elo", onclick: acao(ao) }, texto);
  /* Formulário com botão próprio: nada é gravado enquanto a pessoa ainda está digitando */
  const formulario = (campos, salvar, extra) => h("form", { class: "campos", novalidate: true, onsubmit: (e) => { e.preventDefault(); acao(salvar)({ currentTarget: e.submitter }); } }, campos, h("div", { class: "campo acoes-form" }, botao("Salvar", { tipo: "principal", enviar: true }), extra));

  /* ================= padaria ================= */
  const TIPOS_PIX = [{ v: "", t: "Não mostrar Pix na tela" }, "CPF ou CNPJ", "Celular", "E-mail", "Chave aleatória"];
  function conferirPix(tipo, chave) {
    const c = R.chavePix(tipo, chave);
    const certo = { "CPF ou CNPJ": /^(\d{11}|[0-9A-Z]{12}\d{2})$/, Celular: /^\+\d{12,13}$/, "E-mail": /^[^\s@]+@[^\s@]+\.[^\s@]+$/, "Chave aleatória": /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/ }[tipo];
    if (!certo.test(c)) throw new Error({ "CPF ou CNPJ": "A chave deve ter 11 números (CPF) ou 14 caracteres (CNPJ).", Celular: "Informe o celular com DDD, como (11) 91234-5678.", "E-mail": "Esse e-mail não parece completo.", "Chave aleatória": "A chave aleatória tem 32 letras e números, separados por traços. Copie do aplicativo do banco." }[tipo]);
    return c;
  }
  /* A logo fica na mesma lista de ajustes, como imagem pequena, e chega a todos os aparelhos */
  function cartaoLogo() {
    const A = P.app, D = A.D, lugar = h("div", { class: "logo-escolha" }), estado = h("p", { class: "nota" });
    const escolher = acao(async () => {
      const arq = await ui.escolherArquivo("image/png,image/jpeg,image/webp,image/svg+xml");
      if (!arq) return;
      const logo = await P.logo.preparar(arq);
      await D.configurar({ logo });
      desenhar();
      aviso("Logo salva.", { acao: { texto: "Ver no cupom", ao: () => A.ir("ajustes/impressao") } });
    });
    const tirar = acao(async () => {
      if (!(await ui.confirmar({ titulo: "Tirar a logo?", texto: "O cupom e os relatórios voltam a sair só com o nome da padaria.", sim: "Tirar" }))) return;
      await D.configurar({ logo: "" });
      desenhar();
      aviso("Logo retirada.");
    });
    function desenhar() {
      const logo = D.est.config.logo;
      estado.textContent = logo ? "Aparece na tela de entrada, no topo do cupom e nos relatórios." : "Escolha uma imagem PNG, JPG ou SVG. O sistema corta as sobras e ajusta o tamanho.";
      trocar(lugar, h("div", { class: ["logo-previa", !logo && "logo-vazia"] }, logo ? h("img", { src: logo, alt: "Logo da padaria" }) : icone("image")),
        h("div", { class: "prosa" }, estado, h("div", { class: "acoes-form" }, botao(logo ? "Trocar imagem" : "Escolher imagem", { icone: "upload", tipo: logo ? "" : "principal", ao: escolher }), logo && botao("Tirar", { icone: "trash-2", ao: tirar }))));
    }
    desenhar();
    return ui.cartao("Logo", lugar);
  }
  function daPadaria(lugar) {
    const D = P.app.D, c = D.est.config, t = (chave, op) => ui.texto(Object.assign({ value: c[chave] }, op));
    const nome = t("nome", { maxlength: 60 }), telefone = t("telefone", { inputmode: "tel", maxlength: 30 }), endereco = t("endereco", { maxlength: 120 }), cnpj = t("cnpj", { maxlength: 25 }), rodape = t("rodape", { maxlength: 160 });
    const tipo = ui.escolha(TIPOS_PIX, c.pixTipo, { onchange: () => mudar() }), chave = t("pixChave", { maxlength: 80 }), dono = t("pixNome", { maxlength: 25 }), cidade = t("pixCidade", { maxlength: 15 });
    const cChave = campo("Chave", chave, { classe: "campo-6 campo-tudo" }), cDono = campo("Nome de quem recebe", dono, { classe: "campo-6", ajuda: "Como está no banco, até 25 letras." }), cCidade = campo("Cidade", cidade, { classe: "campo-6" });
    const mudar = () => { [cChave, cDono, cCidade].forEach((x) => { x.hidden = !tipo.ler(); }); chave.inputMode = { Celular: "tel", "E-mail": "email", "CPF ou CNPJ": "text" }[tipo.ler()] || "text"; };
    mudar();
    async function salvarPix() {
      const tp = tipo.ler();
      cChave.dizer("");
      if (tp) {
        let limpa;
        try { limpa = conferirPix(tp, chave.ler()); } catch (e) { cChave.dizer(e.message, "erro"); chave.focus(); return; }
        if (!dono.ler() || !cidade.ler()) throw new Error("O código Pix precisa do nome de quem recebe e da cidade.");
        await D.configurar({ pixTipo: tp, pixChave: chave.ler(), pixNome: dono.ler(), pixCidade: cidade.ler() });
        const copia = R.pix({ chave: limpa, valor: 0.01, nome: dono.ler(), cidade: cidade.ler() });
        await dialogo({ titulo: "Confira o Pix", sub: "Leia com o aplicativo de outro banco e veja se aparece o nome certo. Não precisa pagar.", classe: "dialogo-pequeno", corpo: h("div", { class: "pix" }, P.qr(copia), h("p", { class: "nota" }, "Teste de " + U.dinheiro(0.01) + ". Na venda, o código sai com o valor dela.")), acoes: [{ texto: "Pronto", principal: true }] });
      } else await D.configurar({ pixTipo: "", pixChave: "", pixNome: "", pixCidade: "" });
      aviso("Pix salvo.");
    }
    trocar(lugar,
      cartaoLogo(),
      ui.cartao("Dados da padaria", formulario([campo("Nome", nome, { classe: "campo-8 campo-tudo" }), campo("Telefone", telefone, { classe: "campo-4 campo-tudo", opcional: true }), campo("Endereço", endereco, { opcional: true }), campo("CNPJ", cnpj, { classe: "campo-4 campo-tudo", opcional: true }), campo("Frase no fim do cupom", rodape, { classe: "campo-8 campo-tudo", opcional: true })],
        async () => { await D.configurar({ nome: nome.ler(), telefone: telefone.ler(), endereco: endereco.ler(), cnpj: cnpj.ler(), rodape: rodape.ler() }); aviso("Dados salvos."); }), { sub: "Saem no topo do cupom e dos relatórios." }),
      ui.cartao("Pix com QR code", formulario([campo("Tipo de chave", tipo, { classe: "campo-6 campo-tudo" }), cChave, cDono, cCidade], salvarPix), { sub: "Na hora de cobrar, o código aparece na tela já com o valor. O dinheiro cai direto na conta, sem intermediário. O sistema não consulta o banco: confira o recebimento antes de entregar." }));
  }

  /* ================= venda e margem ================= */
  function daVenda(lugar) {
    const A = P.app, D = A.D, c = D.est.config, b = Object.assign({ digitos: 4, conteudo: "preco" }, A.prefs.balanca);
    const conta = h("p", { class: "nota" }), margem = ui.numero({ casas: 0, casasMax: 1, sufixo: "%", valor: c.margemMinima, aoMudar: () => mudar() }), limite = ui.dinheiro({ valor: c.limiteFiado === "" ? null : c.limiteFiado, dica: "sem limite" });
    const mudar = () => { const m = margem.ler(); conta.textContent = m >= 0 && m < 100 ? "Exemplo: o que custa R$ 5,00 não sai por menos de " + U.dinheiro(R.precoParaMargem(5, m)) + " sem um administrador." : ""; };
    mudar();
    const teste = ui.texto({ inputmode: "numeric", maxlength: 13, placeholder: "Passe uma etiqueta aqui", oninput: () => ler() }), cTeste = campo("Testar", teste, { ajuda: "A etiqueta tem 13 números e começa com 2." });
    const ler = () => {
      const x = teste.value.trim();
      if (x.length < 13) { cTeste.dizer(""); return; }
      const e = P.telas.vender.etiqueta(x, Array.from(D.est.produtos.values(), P.telas.vender.aVenda));
      if (!e) cTeste.dizer("Não é etiqueta de balança, ou o número foi lido com erro.", "erro");
      else if (e.erro) cTeste.dizer(e.erro, "erro");
      else cTeste.dizer(e.p.nome + ": " + U.qtd(e.qtd, e.p.unidade) + ", " + U.dinheiro(e.qtd * e.p.preco) + ". Se bate com a etiqueta, está certo.", "bom");
    };
    const digitos = ui.escolha([{ v: "4", t: "4 números" }, { v: "5", t: "5 números" }, { v: "6", t: "6 números" }], String(b.digitos), { onchange: () => guardar() });
    const conteudo = ui.escolha([{ v: "preco", t: "O valor a pagar" }, { v: "peso", t: "O peso" }], b.conteudo, { onchange: () => guardar() });
    const guardar = () => A.preferir({ balanca: { digitos: +digitos.ler(), conteudo: conteudo.ler() } }).then(ler).catch(ui.erro);
    trocar(lugar,
      ui.cartao("Margem mínima", [formulario([campo("Margem mínima da casa", margem, { classe: "campo-6 campo-tudo" }), h("div", { class: "campo" }, conta)], async () => {
        const m = margem.ler();
        if (!(m >= 0 && m < 100)) throw new Error("Informe uma margem de 0 a 99%.");
        await D.configurar({ margemMinima: U.r2(m) }); aviso("Margem mínima salva.");
      }), h("div", { class: "separado" }, ui.chave("Mostrar a margem durante a venda", A.prefs.verMargem !== false, { ajuda: "Só administradores veem. Vale para este aparelho.", aoMudar: (v) => A.preferir({ verMargem: v }).catch(ui.erro) }))],
      { sub: "Margem é quanto do preço sobra depois do custo. Desconto que deixe a venda abaixo do mínimo só passa com a senha de um administrador, e fica no histórico. Cada produto pode ter um mínimo próprio." }),
      ui.cartao("Limite do fiado", formulario([campo("Até quanto cada cliente pode dever", limite, { classe: "campo-6 campo-tudo", ajuda: "Vazio é sem limite." })], async () => {
        const v = limite.ler();
        if (v < 0) throw new Error("O limite não pode ser negativo.");
        await D.configurar({ limiteFiado: v == null ? "" : U.r2(v) }); aviso(v == null ? "Fiado sem limite." : "Limite do fiado salvo.");
      }), { sub: "Acima do limite, a venda só passa com a senha de um administrador, e fica no histórico. Um cliente pode ter o próprio limite, em Financeiro, Clientes." }),
      ui.cartao("Etiqueta da balança", h("div", { class: "campos" }, campo("Código do produto na etiqueta", digitos, { classe: "campo-6 campo-tudo" }), campo("O que a etiqueta traz", conteudo, { classe: "campo-6 campo-tudo" }), cTeste), { sub: "Para balança que imprime código de barras. O código do item na balança precisa ser o mesmo do cadastro. Vale para este aparelho." }));
  }

  /* ================= formas de pagamento e categorias ================= */
  async function forma(k) {
    const D = P.app.D, lista = D.est.formas, f = k == null ? { nome: "", tipo: "Cartão", taxa: 0, prazo: 1, ativa: true } : lista[k];
    const nome = ui.texto({ value: f.nome, maxlength: 30 }), tipo = ui.escolha(R.TIPOS_FORMA, f.tipo, { onchange: () => mudar() }), taxa = ui.numero({ casas: 2, sufixo: "%", valor: f.taxa || 0 }), prazo = ui.numero({ casas: 0, sufixo: "dias", valor: f.prazo || 0 }), ativa = ui.chave("Aparece na hora de cobrar", f.ativa);
    const lugares = lista.length + (k == null ? 1 : 0), lugar = ui.escolha(Array.from({ length: lugares }, (_, i) => ({ v: String(i), t: i + 1 + "º" })), String(k == null ? lista.length : k));
    const cTaxa = campo("Taxa", taxa, { classe: "campo-6", ajuda: "Quanto a maquininha desconta de cada venda." }), cPrazo = campo("Cai na conta em", prazo, { classe: "campo-6" });
    const mudar = () => { const t = tipo.ler(); cTaxa.hidden = t === "Dinheiro" || t === "Fiado"; cPrazo.hidden = t === "Dinheiro"; cPrazo.querySelector("label").textContent = t === "Fiado" ? "Cliente paga em" : "Cai na conta em"; };
    mudar();
    const r = await dialogo({ titulo: k == null ? "Nova forma de pagamento" : f.nome, classe: "dialogo-pequeno", foco: k == null ? nome : taxa.entrada,
      corpo: h("div", { class: "campos" }, campo("Nome", nome, { classe: "campo-6 campo-tudo", ajuda: k == null ? "" : "O nome novo vale para as próximas vendas." }), campo("Tipo", tipo, { classe: "campo-6 campo-tudo" }), cTaxa, cPrazo, campo("Lugar na lista", lugar, { classe: "campo-6" }), h("div", { class: "campo" }, ativa)),
      acoes: [k != null && { texto: "Excluir", icone: "trash-2", valor: "excluir" }, { texto: "Salvar", principal: true, ao: () => {
        const tp = tipo.ler(), nova = { nome: nome.ler(), tipo: tp, taxa: cTaxa.hidden ? 0 : U.r2(taxa.ler() || 0), prazo: cPrazo.hidden ? 0 : Math.round(prazo.ler() || 0), ativa: ativa.ler() };
        if (!nova.nome) throw new Error("Dê um nome à forma de pagamento.");
        if (lista.some((x, i) => i !== k && U.normalizar(x.nome) === U.normalizar(nova.nome))) throw new Error("Já existe uma forma com esse nome.");
        if (nova.taxa < 0 || nova.taxa >= 100) throw new Error("A taxa precisa ficar entre 0 e 99%.");
        if (nova.prazo < 0 || nova.prazo > 365) throw new Error("O prazo precisa ficar entre 0 e 365 dias.");
        const l = lista.filter((_, i) => i !== k);
        l.splice(+lugar.ler(), 0, nova);
        return gravar(l);
      } }].filter(Boolean) });
    async function gravar(l) {
      if (!l.some((x) => x.ativa)) throw new Error("Deixe pelo menos uma forma ligada.");
      await D.trocarLista("formas", l);
      return "ok";
    }
    if (r === "ok") aviso("Forma de pagamento salva.");
    if (r === "excluir" && (await ui.confirmar({ titulo: "Excluir " + f.nome + "?", texto: "As vendas já feitas continuam como estão. Se for só por um tempo, desligue em vez de excluir.", sim: "Excluir", perigo: true }))) { await gravar(lista.filter((_, i) => i !== k)); aviso("Forma excluída."); }
  }
  const DO_SISTEMA = ["Fornecedores", "Fiado recebido", "Sinal de encomenda"]; // o aplicativo lança nelas sozinho
  async function categoria(k) {
    const D = P.app.D, lista = D.est.categorias, c = k == null ? { nome: "", tipo: "Saída", resultado: true } : lista[k], fixa = k != null && DO_SISTEMA.indexOf(c.nome) >= 0;
    const usos = k == null ? 0 : Array.from(D.est.financeiro.values()).filter((l) => l.categoria === c.nome).length;
    const nome = ui.texto({ value: c.nome, maxlength: 40, disabled: fixa }), tipo = ui.segmentos([{ v: "Saída", t: "Despesa" }, { v: "Entrada", t: "Receita" }], c.tipo, null, "Tipo"), conta = ui.chave("Entra no resultado", c.resultado, { ajuda: "Desligue para o que só movimenta dinheiro: compra de mercadoria, retirada dos sócios, equipamento." });
    const r = await dialogo({ titulo: k == null ? "Nova categoria" : c.nome, sub: fixa ? "Usada pelo sistema: o nome não muda." : usos ? "Usada em " + U.plural(usos, "conta", "contas") + "." : "", classe: "dialogo-pequeno", corpo: h("div", { class: "prosa" }, campo("Nome", nome), !fixa && tipo, conta),
      acoes: [k != null && !fixa && { texto: "Excluir", icone: "trash-2", valor: "excluir" }, { texto: "Salvar", principal: true, ao: async () => {
        const nova = { nome: nome.ler(), tipo: fixa ? c.tipo : tipo.ler(), resultado: conta.ler() };
        if (!nova.nome) throw new Error("Dê um nome à categoria.");
        if (lista.some((x, i) => i !== k && U.normalizar(x.nome) === U.normalizar(nova.nome))) throw new Error("Já existe uma categoria com esse nome.");
        /* as contas guardam o nome: mudar o nome leva junto o que já foi lançado */
        if (k != null && nova.nome !== c.nome) for (const l of Array.from(D.est.financeiro.values()).filter((x) => x.categoria === c.nome)) await D.lancar(Object.assign({}, l, { categoria: nova.nome }));
        await D.trocarLista("categorias", k == null ? lista.concat(nova) : lista.map((x, i) => (i === k ? nova : x)));
        return "ok";
      } }].filter(Boolean) });
    if (r === "ok") aviso("Categoria salva.");
    if (r === "excluir" && (await ui.confirmar({ titulo: "Excluir " + c.nome + "?", texto: usos ? "As contas lançadas nela continuam, e passam a contar como categoria fora da lista." : "Nenhuma conta usa esta categoria.", sim: "Excluir", perigo: true }))) { await D.trocarLista("categorias", lista.filter((_, i) => i !== k)); aviso("Categoria excluída."); }
  }
  function dosPagamentos(lugar) {
    const D = P.app.D;
    const desenhar = () => {
      const formas = D.est.formas.map((f, k) => Object.assign({ k }, f)), cats = D.est.categorias.map((c, k) => Object.assign({ k }, c)), semTaxa = formas.filter((f) => f.ativa && /Cartão|Vale/.test(f.tipo) && !f.taxa);
      trocar(lugar,
        ui.cartao("Formas de pagamento", [semTaxa.length > 0 && recado("alerta", "percent", U.juntar(semTaxa.map((f) => f.nome)) + " com taxa de 0%. Informe o que está no contrato da maquininha para o lucro e o fluxo de caixa ficarem certos."),
          ui.tabela({ legenda: "Formas de pagamento", linhas: formas, aoClicar: (f) => forma(f.k).catch(ui.erro), classe: (f) => !f.ativa && "linha-apagada", colunas: [{ t: "Forma", v: (f) => [f.nome, (!f.ativa || f.tipo !== f.nome) && h("small", null, f.ativa ? f.tipo : "desligada")] }, { t: "Taxa", n: true, v: (f) => (f.tipo === "Dinheiro" || f.tipo === "Fiado" ? "" : U.pct(f.taxa, 2)) }, { t: "Cai na conta", n: true, v: (f) => (f.prazo ? "em " + U.plural(f.prazo, "dia", "dias") : "na hora") }] })],
        { sub: "Aparecem nesta ordem na hora de cobrar. Toque em uma para mudar.", acoes: [botao("Nova", { classe: "botao-pequeno", icone: "plus", ao: acao(() => forma(null)) })] }),
        ui.cartao("Categorias do financeiro", ui.tabela({ legenda: "Categorias", linhas: cats, aoClicar: (c) => categoria(c.k).catch(ui.erro), colunas: [{ t: "Categoria", v: (c) => c.nome }, { t: "Tipo", v: (c) => (c.tipo === "Entrada" ? "Receita" : "Despesa") }, { t: "Entra no resultado", v: (c) => (c.resultado ? "Sim" : h("span", { class: "fraco" }, "Não, só no fluxo")) }] }), { sub: "Usadas nas despesas e receitas. Toque em uma para mudar.", acoes: [botao("Nova", { classe: "botao-pequeno", icone: "plus", ao: acao(() => categoria(null)) })] }));
    };
    desenhar();
    return desenhar;
  }

  /* ================= impressão ================= */
  const MODOS = [
    { v: "sistema", t: "Pela janela de impressão", d: "Serve para qualquer impressora instalada no Windows ou no Android. No computador, dá para pular a janela: veja a dica no fim da página." },
    { v: "serial", t: "Direto na térmica, por cabo ou Bluetooth", d: "Para impressora de cupom que entende ESC/POS e aparece como porta (COM) ou está pareada por Bluetooth. Precisa do Chrome ou do Edge." },
    { v: "rawbt", t: "Pelo aplicativo RawBT, no Android", d: "Instale o RawBT da Play Store e escolha a impressora nele. A Padaria manda o cupom e ele imprime." },
  ];
  function daImpressao(lugar) {
    const A = P.app, I = P.impressao, previa = h("div", { class: "previa" }), ajuda = h("p", { class: "nota" });
    let ultima = null;
    const op = () => I.opcoes();
    const guardar = (muda) => A.preferir({ impressao: Object.assign(op(), muda) }).then(mostrar).catch(ui.erro);
    const modo = ui.escolha(MODOS.map((m) => ({ v: m.v, t: m.t })), op().modo, { onchange: () => guardar({ modo: modo.ler() }) });
    const largura = ui.segmentos([{ v: "80", t: "80 mm" }, { v: "58", t: "58 mm" }], String(op().largura), (v) => guardar({ largura: +v }), "Largura da bobina");
    const chaves = [ui.chave("Imprimir sozinho ao fechar a venda", op().automatica, { aoMudar: (v) => guardar({ automatica: v }) })];
    const noTopo = A.D.est.config.logo && h("div", { class: "campo" }, h("p", { class: "rotulo" }, "Topo do cupom"), ui.segmentos([{ v: "junto", t: "Logo e nome" }, { v: "so", t: "Só a logo" }, { v: "nao", t: "Só o nome" }], op().logo, (v) => guardar({ logo: v }), "Topo do cupom"), h("p", { class: "campo-ajuda" }, "Só a logo é para quando ela já traz o nome. Se a impressora demorar ou borrar a imagem, use só o nome."));
    const daTermica = [ui.chave("Cortar o papel no fim", op().corte, { aoMudar: (v) => guardar({ corte: v }) }), ui.chave("Abrir a gaveta quando houver dinheiro", op().gaveta, { ajuda: "Para gaveta ligada no cabo da impressora.", aoMudar: (v) => guardar({ gaveta: v }) })];
    const velocidade = ui.escolha(["9600", "19200", "38400", "57600", "115200"], String(op().velocidade), { onchange: () => guardar({ velocidade: +velocidade.ler() }) }), cVel = campo("Velocidade da porta", velocidade, { classe: "campo-6 campo-tudo", ajuda: "Está no teste que a impressora faz sozinha. Por Bluetooth, tanto faz." });
    const escolherPorta = botao("Escolher impressora", { icone: "printer", ao: acao(async () => { await I.porta(true); aviso("Impressora escolhida. Imprima o teste."); }) });
    function mostrar() {
      const o = op(), cfg = A.D.est.config;
      ajuda.textContent = MODOS.find((m) => m.v === o.modo).d;
      daTermica.forEach((x) => { x.hidden = o.modo === "sistema"; });
      cVel.hidden = escolherPorta.hidden = o.modo !== "serial";
      trocar(previa, I.folhaCupom(ultima ? I.cupom(ultima, cfg) : I.teste(cfg), o.largura));
    }
    trocar(lugar, h("div", { class: "colunas-2" },
      ui.cartao("Impressora", [h("div", { class: "campos" }, campo("Como imprimir", modo), h("div", { class: "campo" }, ajuda), cVel, h("div", { class: "campo" }, h("p", { class: "rotulo" }, "Largura da bobina"), largura), noTopo, h("div", { class: "prosa" }, chaves, daTermica), h("div", { class: "campo acoes-form" }, botao("Imprimir teste", { tipo: "principal", icone: "printer", ao: acao(() => I.imprimir(I.teste(A.D.est.config), false)) }), escolherPorta))], { sub: "Vale para este aparelho." }),
      ui.cartao("Como o cupom vai sair", previa)),
      ui.cartao("Dicas", h("div", { class: "prosa dicas" },
        h("p", null, h("strong", null, "Papel com sobra ou cortado: "), "na janela de impressão, escolha o tamanho da bobina (58 ou 80 mm), margens “Nenhuma” e escala 100%."),
        h("p", null, h("strong", null, "Sem a janela, no Windows: "), "deixe a térmica como impressora padrão e, no atalho que abre a Padaria, acrescente ", h("code", { class: "codigo" }, "--kiosk-printing"), " no fim do campo Destino, com todas as janelas do Chrome fechadas. O cupom passa a sair direto."),
        h("p", null, h("strong", null, "Relatórios: "), "saem em folha A4 pela janela de impressão, onde também dá para salvar em PDF."))));
    mostrar();
    A.D.ultimasVendas(1).then((v) => { ultima = v[0] || null; mostrar(); }).catch(ui.erro);
  }

  /* ================= planilha ================= */
  const publicado = () => location.protocol === "https:";
  const nomeCurto = (n) => (n || "Planilha").replace(/^(.{40}).+$/, "$1...");

  /* Decide para que lado os dados vão e liga. Só pergunta quando algo daqui seria substituído. */
  const DA_CASA = ["nome", "telefone", "endereco", "cnpj", "rodape", "logo"];
  async function ligar(url, chave) {
    const A = P.app, D = A.D, S = A.S;
    const r = await S.sondar(url, chave), meu = D.iniciado && !D.exemplo, temAqui = meu && !D.vazio();
    const la = U.plural(r.produtos, "produto", "produtos") + " e " + U.plural(r.vendas, "venda", "vendas");
    const enviar = r.vazia && meu, cfg = meu ? Object.assign({}, D.est.config) : {};
    if (!r.vazia && temAqui) {
      const x = await dialogo({ titulo: "Os dois lados têm dados", classe: "dialogo-pequeno", corpo: h("div", { class: "prosa" }, h("p", null, "A planilha “" + nomeCurto(r.nome) + "” tem " + la + ". Este aparelho tem " + U.plural(D.est.produtos.size, "produto", "produtos") + "."), h("p", null, "Ao ligar, vale o que está na planilha" + (r.usuarios ? ", com os usuários dela" : "") + ". O que existe só neste aparelho sai daqui, por isso uma cópia dele é baixada antes.")),
        acoes: [{ texto: "Voltar", valor: false }, { texto: "Baixar cópia e ligar", principal: true, valor: true }] });
      if (!x) return false;
      await fazerCopia(true);
    }
    if (!enviar) await P.telas.vender.esvaziar();
    const ok = await S.conectar(r.con, enviar, !r.usuarios);
    if (!ok) throw new Error(S.mensagem || "A ligação foi salva, mas a primeira sincronização falhou. O sistema tenta de novo sozinho.");
    /* planilha com a lista de preços digitada, mas sem os dados da casa: vão os que já estavam aqui */
    const falta = D.sessao ? DA_CASA.filter((k) => cfg[k] && !D.est.config[k]) : [];
    if (falta.length) await D.configurar(Object.fromEntries(falta.map((k) => [k, cfg[k]])));
    aviso(enviar ? "Planilha ligada. Os dados deste aparelho já estão nela." : r.produtos + r.vendas > 0 ? "Planilha ligada. Chegaram " + la + "." : "Planilha ligada.");
    return true;
  }

  let codigoPronto = null;
  async function codigoDaPlanilha(chave) {
    if (!codigoPronto) {
      try { const r = await fetch("planilha/Codigo.gs"); if (!r.ok) throw new Error(r.status); codigoPronto = await r.text(); } catch (e) { throw new Error("Não consegui abrir o código. Se o aplicativo foi aberto direto de uma pasta, copie do arquivo planilha/Codigo.gs."); }
    }
    let fuso = "";
    try { fuso = Intl.DateTimeFormat().resolvedOptions().timeZone; } catch (e) { fuso = ""; }
    const troca = { CHAVE: chave };
    if (/^America\/[A-Za-z_/]+$/.test(fuso)) troca.FUSO = fuso;
    if (publicado()) troca.APLICATIVO = location.origin + location.pathname;
    return Object.keys(troca).reduce((txt, k) => {
      const linha = new RegExp("^const " + k + " = '[^'\\n]*';$", "m");
      if (!linha.test(txt)) throw new Error("O código da planilha está incompleto. Atualize o aplicativo e tente de novo.");
      return txt.replace(linha, "const " + k + " = '" + troca[k] + "';");
    }, codigoPronto);
  }
  async function chaveNova() {
    const D = P.app.D;
    let c = await D.pref("chaveNova");
    if (!c) { c = U.aleatorio(28); await D.guardarPref("chaveNova", c); }
    return c;
  }

  function descrever(op) {
    const D = P.app.D, p = D.est.produtos.get(op.alvo), l = op.lancamento, u = D.est.usuarios.get(op.alvo), de = (op.campos && op.campos.nome) || (op.de && op.de.nome) || (u && u.nome) || "";
    switch (op.op) {
      case "venda": return "Venda " + op.venda.numero + ", " + U.dinheiro(op.venda.total);
      case "cancelar": return "Cancelamento de venda";
      case "devolver": return "Devolução de parte de uma venda";
      case "encomenda": { const e = D.est.encomendas.get(op.alvo); return "Encomenda " + ((op.campos && op.campos.numero) || (e && e.numero) || op.alvo); }
      case "cliente": { const c = D.est.clientes.get(op.alvo); return "Cliente " + (de || (c && c.nome) || op.alvo); }
      case "cliente.excluir": return "Exclusão de cliente";
      case "estoque": return op.tipo + " de estoque, " + U.plural(op.linhas.length, "item", "itens");
      case "produto": return "Produto " + ((op.campos && op.campos.nome) || (p && p.nome) || op.alvo);
      case "produto.excluir": return "Exclusão de produto";
      case "lancamento": return "Conta " + (l.descricao || l.categoria) + ", " + U.dinheiro(l.valor);
      case "lancamento.excluir": return "Exclusão de conta";
      case "caixa": return "Abertura do caixa, em " + U.dataHora(op.caixa.abertura);
      case "caixa.mov": return op.mov.tipo + " de " + U.dinheiro(op.mov.valor);
      case "caixa.fechar": return "Fechamento do caixa com " + U.dinheiro(op.fim.contado) + " na gaveta, em " + U.dataHora(op.fim.fechamento);
      case "escala": return "Escala de " + de;
      case "usuario": return "Cadastro de " + de;
      case "usuario.senha": return "Senha de " + de;
      case "importar": return "Envio dos dados deste aparelho";
      default: return "Ajustes";
    }
  }
  /* venda recusada segura também o fiado e o sinal que dependem dela: resolver uma resolve todos */
  const comEste = (x) => (x.junto && x.junto.length ? " Junto com este registro: " + U.juntar(x.junto.map(descrever)) + "." : "");
  const autor = (op) => { const u = P.app.D.est.usuarios.get(op.quem); return u ? u.nome : ""; };
  /* O que outro aparelho já resolveu: o mesmo caixa fechado lá, a mesma conta já quitada. Mandar de novo daria na mesma
     recusa. Se a conta voltar a ficar em aberto, o botão volta. */
  function jaResolvido(op) {
    const E = P.app.D.est, l = op.lancamento || {};
    if (op.op === "caixa.fechar") return !!(E.caixas.get(op.alvo) || {}).fechamento;
    return op.op === "lancamento" && !!l.pago && !!op.de && op.de.pago === false && !!(E.financeiro.get(l.id) || {}).pago;
  }

  function daPlanilha(lugar) {
    const A = P.app, D = A.D, S = A.S;
    let montado = null;
    const estado = h("div", { class: "prosa-larga" });

    async function passos() {
      const chave = await chaveNova(), url = ui.texto({ type: "url", inputmode: "url", placeholder: "https://script.google.com/macros/s/.../exec" }), senha = ui.texto({ value: chave, spellcheck: "false" });
      const cUrl = campo("Endereço do App da Web", url), cSenha = campo("Chave", senha, { ajuda: "Já é a que vai dentro do código copiado no passo 2." });
      const tentar = acao(async () => {
        cUrl.dizer(""); cSenha.dizer("");
        if (!url.ler()) { cUrl.dizer("Cole o endereço que o Google mostrou no fim da implantação.", "erro"); url.focus(); return; }
        const convite = P.lerConvite(url.ler());
        if (convite) { url.value = convite.url; senha.value = convite.chave; }
        try { if (await ligar(url.ler(), senha.ler())) await D.guardarPref("chaveNova", null); } catch (e) { (e.codigo === "chave" ? cSenha : cUrl).dizer(e.message, "erro"); }
      });
      codigoDaPlanilha(chave).catch(() => {}); // deixa pronto: o navegador só copia logo depois do toque
      return [
        ui.cartao("Ligar à planilha do Google", [
          h("div", { class: "prosa" }, h("p", null, "Uma planilha no seu Google Drive vira a base da padaria. Os aparelhos ligados a ela ficam iguais, e preços e produtos podem ser mudados aqui ou direto nela. É feito uma vez só, de preferência no computador."), h("p", { class: "nota" }, "Sem internet, a venda continua: cada aparelho guarda tudo e envia depois."), D.exemplo && recado("", "info", "Você está no exemplo. Ao ligar, os dados inventados saem deste aparelho e não vão para a planilha.")),
          h("ol", { class: "passo-a-passo" },
            h("li", null, h("p", null, h("strong", null, "Crie a planilha."), " Entre com a conta Google da padaria e dê um nome a ela."), h("a", { class: "botao", href: "https://docs.google.com/spreadsheets/create", target: "_blank", rel: "noopener noreferrer" }, icone("external-link"), h("span", null, "Abrir planilha nova"))),
            h("li", null, h("p", null, h("strong", null, "Cole o código."), " Na planilha, abra Extensões > Apps Script. Apague o que estiver escrito, cole o código e salve com Ctrl + S."), botao("Copiar código", { icone: "copy", ao: acao(() => copiarCodigo(senha.ler() || chave, "Código copiado, já com a sua chave.")) })),
            h("li", null, h("p", null, h("strong", null, "Crie as abas."), " No alto do editor, com a função “instalar” escolhida, clique em Executar. O Google pede autorização: escolha a conta, clique em Avançado e em Acessar (aparece “não seguro”), marque todas as permissões e confirme."), h("p", { class: "nota" }, "O aviso de “app não verificado” vem porque o código é seu, e não de uma empresa cadastrada no Google. A permissão é para planilhas, e ele só mexe nesta.")),
            h("li", null, h("p", null, h("strong", null, "Publique."), " Clique em Implantar > Nova implantação. Na engrenagem, escolha App da Web. Em “Executar como”, deixe Eu. Em “Quem pode acessar”, escolha Qualquer pessoa, e não a opção que fala em Conta do Google. Clique em Implantar e copie o endereço que termina em /exec."), h("p", { class: "nota" }, "“Qualquer pessoa” só deixa o aplicativo chegar até o código. Ele não responde a quem não tem a chave.")),
            h("li", null, h("p", null, h("strong", null, "Ligue.")), h("div", { class: "prosa largo" }, cUrl, cSenha, h("div", { class: "acoes-form" }, botao("Ligar planilha", { tipo: "principal", icone: "link", ao: tentar }))))),
        ]),
        ui.cartao("A planilha já está ligada em outro aparelho?", h("div", { class: "prosa" }, h("p", null, "Naquele aparelho, abra Ajustes > Planilha e aponte a câmera deste para o QR code. O link abre a Padaria já ligada."), h("p", null, "Sem o outro por perto: na planilha, abra o menu Padaria > Ver dados de conexão. O convite que aparece lá também serve, e pode ser colado no passo 5."))),
      ];
    }

    async function copiarCodigo(chave, feito) {
      if (!(await ui.copiar(await codigoDaPlanilha(chave)))) throw new Error("O navegador não deixou copiar. Tente de novo.");
      aviso(feito);
    }
    /* A fila e o histórico ficam: só muda a porta de entrada da mesma planilha */
    async function trocarLigacao() {
      const url = ui.texto({ value: D.conexao.url, type: "url", inputmode: "url" }), senha = ui.texto({ value: D.conexao.chave, spellcheck: "false" });
      const cUrl = campo("Endereço do App da Web", url), cSenha = campo("Chave", senha);
      const ok = await dialogo({ titulo: "Trocar chave ou endereço", sub: "O que ainda não foi enviado continua guardado.", foco: ".passo-a-passo .botao",
        corpo: h("ol", { class: "passo-a-passo" },
          h("li", null, h("p", null, h("strong", null, "Copie o código."), " Ele leva uma chave nova, que já entra no campo do passo 3."), botao("Copiar código com chave nova", { icone: "copy", ao: acao(async () => { const nova = await chaveNova(); await copiarCodigo(nova, "Código copiado, com a chave nova."); senha.value = nova; }) })),
          h("li", null, h("p", null, h("strong", null, "Publique."), " No Apps Script, cole no lugar do antigo e salve. Em Implantar > Gerenciar implantações, clique no lápis, escolha Nova versão e Implantar. Assim o endereço continua o mesmo.")),
          h("li", null, h("p", null, h("strong", null, "Confirme.")), h("div", { class: "prosa largo" }, cUrl, cSenha))),
        acoes: [{ texto: "Voltar", valor: false }, { texto: "Trocar", principal: true, ao: async () => {
          cUrl.dizer(""); cSenha.dizer("");
          try {
            if (!(await S.renovar(url.ler(), senha.ler()))) { cUrl.dizer("Esse endereço é de outra planilha. Para mudar de planilha, desligue desta primeiro.", "erro"); return undefined; }
          } catch (e) { (e.codigo === "chave" ? cSenha : cUrl).dizer(e.codigo === "chave" ? "A planilha não aceita essa chave. Confira se publicou como Nova versão." : e.message, "erro"); return undefined; }
          await D.guardarPref("chaveNova", null);
          return true;
        } }] });
      if (!ok) return;
      montado = null;
      desenhar();
      aviso("Ligação atualizada. Nos outros aparelhos, abra o QR code novo.");
    }

    function ligada() {
      codigoDaPlanilha(D.conexao.chave).catch(() => {}); // deixa pronto para o botão de copiar
      const convite = S.convite(location.origin + location.pathname);
      return [estado,
        ui.cartao("Ligar outro aparelho", publicado() || location.hostname === "127.0.0.1" ? h("div", { class: "convite" }, h("div", { class: "convite-qr" }, P.qr(convite)), h("div", { class: "prosa" }, h("p", null, "Aponte a câmera do outro celular ou tablet para o código. A Padaria abre ligada à mesma planilha. No iPhone, ela mostra antes como instalar."), h("p", null, "Para um computador, copie o link e abra nele."), h("p", null, "Quem tem este código ou o link recebe uma cópia dos dados no aparelho. Para mudar qualquer coisa, ainda precisa de usuário e senha. Mostre só para quem trabalha na padaria."), h("div", { class: "acoes-form" }, botao("Copiar link", { icone: "copy", ao: acao(async () => { if (await ui.copiar(convite)) aviso("Link copiado. Mande só para quem é da padaria."); }) }))))
          : h("p", null, "Abra a Padaria pelo endereço da internet para gerar o convite. Do jeito que está, aberta de uma pasta, ela só funciona neste computador.")),
        ui.cartao("Código e chave", h("div", { class: "prosa" }, h("p", null, "Troque a chave se o link vazou, ou se saiu da equipe alguém que usava o próprio aparelho: quem não receber a nova para de receber os dados."), h("div", { class: "acoes-form" }, botao("Copiar código", { icone: "copy", ao: acao(() => copiarCodigo(D.conexao.chave, "Código copiado, com a chave atual.")) }), botao("Trocar chave ou endereço", { icone: "lock", ao: acao(trocarLigacao) })))),
        ui.cartao("Desligar", h("div", { class: "prosa" }, h("p", null, "Este aparelho continua com a cópia dos dados que tem hoje e para de conversar com a planilha. A planilha e os outros aparelhos seguem como estão."), h("div", null, botao("Desligar da planilha", { icone: "unlink", ao: acao(desligar) }))))];
    }
    async function desligar() {
      const n = D.fila.length;
      if (!(await ui.confirmar({ titulo: "Desligar da planilha?", texto: n ? "Há " + U.plural(n, "registro que ainda não foi enviado", "registros que ainda não foram enviados") + ". Eles ficam só neste aparelho." : "Tudo que foi feito aqui já está na planilha.", sim: "Desligar", perigo: n > 0 }))) return;
      await S.desconectar();
      aviso("Planilha desligada deste aparelho.");
    }
    function situacao() {
      const c = D.conexao, n = D.fila.length, pl = c.planilha || {}, T = { ok: ["bom", "cloud-check", "Em dia"], enviando: ["", "refresh-cw", "Sincronizando"], offline: ["alerta", "cloud-off", "Sem conexão"], erro: ["critico", "cloud-alert", "Com problema"], local: ["", "cloud-off", "Desligada"] }[S.situacao];
      trocar(estado,
        ui.cartao(nomeCurto(pl.nome), [h("div", { class: "prosa" },
          h("p", null, ui.selo(T[2], T[0], T[1]), " ", h("span", { class: "fraco" }, S.situacao === "enviando" && S.restam ? "Recebendo o histórico, faltam " + U.num(S.restam) + "." : c.ultima ? "Última conversa em " + U.dataHora(c.ultima) + "." : "")),
          S.mensagem && recado(S.situacao === "erro" ? "critico" : "alerta", "circle-alert", S.mensagem),
          h("p", null, n ? U.plural(n, "registro espera envio", "registros esperam envio") + "." : "Nada esperando envio."))],
        { acoes: [pl.url && h("a", { class: "botao botao-pequeno", href: pl.url, target: "_blank", rel: "noopener noreferrer" }, icone("sheet"), h("span", null, "Abrir planilha")), botao("Sincronizar", { classe: "botao-pequeno", icone: "refresh-cw", desligado: S.situacao === "enviando", ao: acao(async () => { if (await S.agora()) aviso("Planilha em dia."); }) })].filter(Boolean) }),
        D.problemas.length > 0 && ui.cartao("Registros recusados", h("ul", { class: "lista-linhas lista-quebra" }, D.problemas.map((x, k) => h("li", null, h("div", null, h("strong", null, descrever(x.op) + (autor(x.op) ? ", por " + autor(x.op) : "")), h("small", null, U.dataHora(x.data) + ". " + x.motivo + (jaResolvido(x.op) ? " Vale o que chegou primeiro: confira o dinheiro e descarte este." : "") + comEste(x))), x.op.op !== "usuario.senha" && !jaResolvido(x.op) && botao(D.sessao ? "Autorizar e enviar" : "Tentar de novo", { classe: "botao-pequeno", ao: acao(async () => { await D.resolverProblema(k, true); await S.agora(); }) }), botao("Descartar", { classe: "botao-pequeno", ao: acao(async () => { if (await ui.confirmar({ titulo: "Descartar este registro?", texto: descrever(x.op) + "." + comEste(x) + " Não vai para a planilha e não volta.", sim: "Descartar", perigo: true })) await D.resolverProblema(k, false); }) })))), { sub: "A planilha não aceitou estes registros, e o motivo está em cada um." + (D.problemas.some((x) => !jaResolvido(x.op)) ? " Ao autorizar, o seu nome fica no histórico junto com o de quem fez." : "") }),
        D.aparelhos.length > 0 && ui.cartao("Aparelhos ligados", ui.tabela({ legenda: "Aparelhos", densa: true, linhas: D.aparelhos, colunas: [{ t: "Aparelho", v: (a) => [a.nome, a.id === D.aparelho.id && h("small", null, "este")] }, { t: "Vendas com a letra", v: (a) => a.letra }, { t: "Visto", n: true, v: (a) => (a.visto ? C.quando(a.visto) : "") }] })));
    }
    const desenhar = () => {
      const ha = !!D.conexao;
      if (montado !== ha) { montado = ha; if (ha) trocar(lugar, ligada()); else passos().then((x) => { if (montado === false) trocar(lugar, x); }).catch(ui.erro); }
      if (ha) situacao();
    };
    desenhar();
    return desenhar;
  }

  /* ================= aparelho e cópia ================= */
  async function fazerCopia(calado) {
    const A = P.app, D = A.D, c = await D.copia();
    ui.baixar("padaria-copia-" + U.hoje() + ".json", JSON.stringify(c), "application/json");
    if (!D.exemplo) await D.guardarPref("copia", U.hoje());
    await A.verCopia();
    if (calado !== true) aviso("Cópia baixada. Guarde fora deste aparelho, no Drive ou em um pen drive.");
  }
  async function restaurarCopia() {
    const D = P.app.D, arq = await ui.escolherArquivo(".json,application/json");
    if (!arq) return;
    let c;
    try { c = JSON.parse(await arq.text()); } catch (e) { throw new Error("Esse arquivo não é uma cópia da Padaria."); }
    if (!c || c.programa !== "padaria" || !c.tabelas || !Array.isArray(c.vendas)) throw new Error("Esse arquivo não é uma cópia da Padaria.");
    const temAqui = !D.exemplo && !D.vazio();
    if (!(await ui.confirmar({ titulo: "Restaurar esta cópia?", texto: ["Ela é de " + U.dataHora(c.data) + (c.nome ? ", de " + c.nome : "") + ", com " + U.plural((c.tabelas.produtos || []).length, "produto", "produtos") + " e " + U.plural(c.vendas.length, "venda", "vendas") + "."].concat(temAqui ? "Tudo que está neste aparelho agora será substituído. Uma cópia do que existe hoje é baixada antes." : []), sim: "Restaurar", perigo: temAqui }))) return;
    if (temAqui) await fazerCopia(true);
    await P.telas.vender.esvaziar();
    await D.restaurar(c);
    aviso("Cópia restaurada.");
  }
  async function recomecar() {
    const A = P.app, D = A.D, n = D.fila.length;
    const texto = D.exemplo ? "Os dados de exemplo saem deste aparelho." : D.conexao ? "Os dados saem só deste aparelho. A planilha e os outros aparelhos continuam como estão." + (n ? " Atenção: " + U.plural(n, "registro ainda não foi enviado e se perde", "registros ainda não foram enviados e se perdem") + "." : "") : "Produtos, vendas, estoque e contas deste aparelho são apagados, e não há planilha para trazê-los de volta. Baixe uma cópia antes.";
    if (await ui.confirmar({ titulo: D.exemplo ? "Sair do exemplo?" : "Apagar os dados deste aparelho?", texto, sim: D.exemplo ? "Sair do exemplo" : "Apagar tudo", perigo: !D.exemplo })) { A.S.parar(); await A.recomecar(); }
  }

  function doAparelho(lugar) {
    const A = P.app, D = A.D, N = P.instalacao;
    const nome = ui.texto({ value: D.aparelho.nome, maxlength: 30 });
    const desenhar = () => {
      trocar(lugar,
        ui.cartao("Cópia de segurança", h("div", { class: "prosa" }, h("p", null, D.conexao ? "Com a planilha ligada, os dados já estão no seu Google Drive. A cópia em arquivo é um reforço." : "Os dados existem só neste aparelho. Baixe uma cópia toda semana, ou ligue a planilha para isso ser automático."), h("div", { class: "acoes-form" }, botao("Baixar cópia", { icone: "download", ao: acao(() => fazerCopia()) }), botao("Restaurar cópia", { icone: "upload", desligado: !!D.conexao, ao: acao(restaurarCopia) })), D.conexao && h("p", { class: "nota" }, "Para restaurar uma cópia, desligue a planilha primeiro."))),
        ui.cartao("Este aparelho", [h("form", { class: "campos", novalidate: true, onsubmit: (e) => { e.preventDefault(); acao(async () => { if (!nome.ler()) throw new Error("Dê um nome ao aparelho."); await D.nomear(nome.ler()); aviso("Nome salvo."); })({ currentTarget: e.submitter }); } }, campo("Nome", nome, { classe: "campo-6 campo-tudo", ajuda: "Aparece no caixa e nos relatórios, como “Balcão” ou “Celular da gerente”." }), h("div", { class: "campo acoes-form" }, botao("Salvar nome", { enviar: true })))]),
        ui.cartao("Instalar como aplicativo", h("div", { class: "prosa" }, N.instalado() ? h("p", null, icone("circle-check"), " Já está instalado e abre em janela própria, mesmo sem internet.")
          : !N.publicado() ? h("p", null, "Aberto direto de uma pasta, o aplicativo funciona, mas não se instala nem se atualiza sozinho. Para isso, abra pelo endereço na internet.")
          : [h("p", null, "Abre em janela própria, com ícone, e funciona sem internet."), A.instalar || N.iphone() ? h("div", null, botao(A.instalar ? "Instalar" : "Como instalar", { tipo: "principal", icone: "download", ao: acao(async () => { await N.abrir(); desenhar(); }) })) : N.lista()])),
        ui.cartao(D.exemplo ? "Sair do exemplo" : "Recomeçar", h("div", { class: "prosa" }, h("p", null, D.exemplo ? "Tira os dados inventados e abre a tela inicial, para começar a sua padaria." : "Apaga os dados deste aparelho e volta para a tela inicial."), h("div", null, botao(D.exemplo ? "Sair do exemplo" : "Apagar os dados deste aparelho", { icone: D.exemplo ? "undo-2" : "trash-2", ao: acao(recomecar) })))));
    };
    desenhar();
    return () => { if (document.activeElement !== nome) desenhar(); };
  }

  /* ================= convite de outro aparelho ================= */
  async function receberConvite(con) {
    const A = P.app, D = A.D;
    if (D.conexao && D.conexao.url === con.url && D.conexao.chave === con.chave) { aviso("Este aparelho já está ligado a essa planilha."); return; }
    if (D.conexao && (await A.S.renovar(con.url, con.chave))) { aviso("Ligação atualizada. Nada se perdeu."); return; }
    if (D.iniciado && !D.exemplo && !A.adm()) {
      await dialogo({ titulo: "Precisa de um administrador", classe: "dialogo-pequeno", corpo: h("p", null, "Este aparelho já tem os dados de " + (D.est.config.nome || "uma padaria") + ". Para trocar pela outra planilha, entre como administrador e abra o convite de novo."), acoes: [{ texto: "Entendi", principal: true }] });
      return;
    }
    if (P.instalacao.iphone() && P.instalacao.falta() && !(await P.instalacao.noIphone(P.fazerConvite(location.origin + location.pathname, con), true))) return;
    const nome = ui.texto({ value: D.aparelho.nome, maxlength: 30 });
    const r = await dialogo({ titulo: "Ligar este aparelho à planilha?", sub: "Você abriu um convite da Padaria.", classe: "dialogo-pequeno", foco: nome,
      corpo: h("div", { class: "prosa" }, h("p", null, "Produtos, vendas, estoque e caixa passam a ser os mesmos dos outros aparelhos. Em seguida, cada pessoa entra com o próprio usuário e senha."), campo("Nome deste aparelho", nome, { ajuda: "Para saber de onde veio cada venda." }), D.conexao && recado("alerta", "triangle-alert", "Este aparelho já está ligado a outra planilha e vai trocar para esta.")),
      acoes: [{ texto: "Agora não", valor: false }, { texto: "Ligar", principal: true, ao: async () => {
        await D.nomear(nome.ler() || D.aparelho.nome);
        if (D.conexao) { if (D.fila.length && !(await A.S.agora())) throw new Error("Há registros que ainda não foram para a planilha atual. Conecte à internet e tente de novo."); await A.S.desconectar(); }
        return ligar(con.url, con.chave);
      } }] });
    if (r) A.ir("vender");
  }

  /* ================= moldura ================= */
  const ABAS = [["padaria", "Padaria", daPadaria], ["venda", "Venda e margem", daVenda], ["pagamento", "Pagamentos", dosPagamentos], ["impressao", "Impressão", daImpressao], ["planilha", "Planilha", daPlanilha], ["aparelho", "Aparelho", doAparelho]];
  function montar(el, partes) {
    const A = P.app, aba = ABAS.find((a) => a[0] === partes[0]) || ABAS[0], lugar = h("div", { class: "prosa-larga" });
    el.append(h("div", { class: "pagina pagina-estreita" }, h("header", { class: "topo" }, h("h1", null, "Ajustes")), ui.abas(ABAS.map((a) => ({ v: a[0], t: a[1], n: a[0] === "planilha" ? A.D.problemas.length : 0 })), aba[0], (v) => A.ir("ajustes/" + v), "Ajustes"), lugar));
    const atualizar = aba[2](lugar) || (() => {});
    const parar = A.S.ouvir(() => atualizar());
    return { atualizar, sair: parar };
  }

  P.telas.ajustes = { montar, ligar, receberConvite, sairDoExemplo: recomecar, fazerCopia, restaurarCopia, codigoDaPlanilha, conferirPix };
})((globalThis.Padaria = globalThis.Padaria || {}));
