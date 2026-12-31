/* Padaria: regras de negócio. Funções puras, sem tela e sem banco de dados.
   Tudo que é conta mora aqui e tem teste em testes/regras.test.js. */
(function (P) {
  "use strict";
  const U = P.util;
  const { r2, r3, r4, soma, dia } = U;

  const TIPOS = ["Produção própria", "Revenda", "Insumo"];
  const UNIDADES = ["un", "kg", "g", "L", "ml", "dz", "pct", "cx", "fatia"];
  const TIPOS_FORMA = ["Dinheiro", "Pix", "Cartão", "Vale", "Fiado", "Outro"];

  /* As taxas começam em zero de propósito: quem sabe é o contrato da maquininha */
  const FORMAS_PADRAO = [
    { nome: "Dinheiro", tipo: "Dinheiro", taxa: 0, prazo: 0, ativa: true },
    { nome: "Pix", tipo: "Pix", taxa: 0, prazo: 0, ativa: true },
    { nome: "Débito", tipo: "Cartão", taxa: 0, prazo: 1, ativa: true },
    { nome: "Crédito", tipo: "Cartão", taxa: 0, prazo: 30, ativa: true },
    { nome: "Vale-refeição", tipo: "Vale", taxa: 0, prazo: 30, ativa: true },
    { nome: "Fiado", tipo: "Fiado", taxa: 0, prazo: 30, ativa: true },
  ];

  /* "resultado" diz se a categoria entra no lucro. Compra de mercadoria não entra,
     porque o custo já é descontado na hora da venda; no fluxo de caixa ela entra. */
  const CATEGORIAS_PADRAO = [
    { nome: "Fornecedores", tipo: "Saída", resultado: false },
    { nome: "Salários e encargos", tipo: "Saída", resultado: true },
    { nome: "Aluguel", tipo: "Saída", resultado: true },
    { nome: "Energia, água e gás", tipo: "Saída", resultado: true },
    { nome: "Impostos e taxas", tipo: "Saída", resultado: true },
    { nome: "Embalagens e limpeza", tipo: "Saída", resultado: true },
    { nome: "Manutenção", tipo: "Saída", resultado: true },
    { nome: "Outras despesas", tipo: "Saída", resultado: true },
    { nome: "Equipamentos", tipo: "Saída", resultado: false },
    { nome: "Retirada dos sócios", tipo: "Saída", resultado: false },
    { nome: "Outras receitas", tipo: "Entrada", resultado: true },
    { nome: "Fiado recebido", tipo: "Entrada", resultado: false },
    { nome: "Sinal de encomenda", tipo: "Entrada", resultado: false },
    { nome: "Aporte dos sócios", tipo: "Entrada", resultado: false },
  ];

  const CONFIG_PADRAO = {
    nome: "", endereco: "", telefone: "", cnpj: "", logo: "", rodape: "Obrigado pela preferência!",
    margemMinima: 30, pixTipo: "", pixChave: "", pixNome: "", pixCidade: "",
    saldoInicial: 0, saldoData: "", limiteFiado: "", // vazio: sem limite
    horasSemana: "", // vazio: o limite da lei na data
  };

  /* ================= margem ================= */

  /* Margem sobre o preço de venda, em %. Sem preço ou sem custo, não dá para saber. */
  function margem(preco, custo) {
    if (!(preco > 0) || custo == null) return null;
    return ((preco - custo) / preco) * 100;
  }
  function precoParaMargem(custo, m) {
    if (custo == null || !(m < 100)) return null;
    return r2(custo / (1 - m / 100));
  }
  const minimoDe = (item, geral) => (item.min == null || item.min === "" ? Number(geral) || 0 : Number(item.min));

  /* Divide um valor em centavos na proporção dos pesos, sem sobrar nem faltar centavo */
  function ratear(total, pesos) {
    const cent = Math.round(r2(total) * 100);
    const tudo = soma(pesos);
    if (!cent || !(tudo > 0)) return pesos.map(() => 0);
    const partes = pesos.map((p, i) => { const x = (cent * p) / tudo; return { i, base: Math.floor(x + 1e-9), resto: x - Math.floor(x + 1e-9) }; });
    let falta = cent - soma(partes, (p) => p.base);
    partes.slice().sort((a, b) => b.resto - a.resto || a.i - b.i).forEach((p) => { if (falta > 0) { p.base += 1; falta -= 1; } });
    return partes.map((p) => p.base / 100);
  }

  /* Fecha as contas do carrinho. "desc" é o desconto do próprio item, em R$;
     "desconto" é o da venda inteira, repartido entre os itens. */
  function fechar(itens, desconto) {
    const linhas = itens.map((i) => {
      const bruto = r2(i.qtd * i.preco);
      const proprio = Math.min(bruto, Math.max(0, r2(i.desc || 0)));
      return { item: i, bruto, proprio, liquido: r2(bruto - proprio) };
    });
    const aposItens = r2(soma(linhas, (l) => l.liquido));
    const geral = Math.min(aposItens, Math.max(0, r2(desconto || 0)));
    ratear(geral, linhas.map((l) => l.liquido)).forEach((parte, k) => {
      const l = linhas[k];
      l.desc = r2(l.proprio + parte);
      l.total = r2(l.bruto - l.desc);
      l.custo = l.item.custo == null ? null : r4(l.item.custo * l.item.qtd);
      l.margem = l.custo == null ? null : margem(l.total, l.custo);
    });
    const subtotal = r2(soma(linhas, (l) => l.bruto));
    const total = r2(aposItens - geral);
    const custo = r4(soma(linhas, (l) => l.custo));
    const semCusto = r2(soma(linhas, (l) => (l.custo == null ? l.total : 0)));
    const base = r2(total - semCusto);
    return {
      linhas, subtotal, total, custo, semCusto, geral, base,
      desconto: r2(subtotal - total),
      lucro: r2(base - custo),
      margem: base > 0 ? ((base - custo) / base) * 100 : base === 0 && custo > 0 ? -100 : null,
    };
  }

  /* Margem mínima da venda: a de cada item, pesada pelo valor que ele tem no carrinho.
     Um carrinho só de leite (mínimo 8%) não pode ser cobrado pelo mínimo do pão (50%). */
  function minimoPonderado(linhas, geral) {
    const comCusto = linhas.filter((l) => l.custo != null);
    const peso = soma(comCusto, (l) => l.liquido) > 0 ? (l) => l.liquido : (l) => l.bruto;
    const total = soma(comCusto, peso);
    return total > 0 ? soma(comCusto, (l) => minimoDe(l.item, geral) * peso(l)) / total : Number(geral) || 0;
  }

  /* Controle de margem da venda.
     "bloqueia": um desconto levou o item ou a venda para baixo do mínimo, e só um administrador libera.
     "abaixo": o próprio preço de tabela já está abaixo do mínimo; avisa, não trava o caixa. */
  function controleMargem(itens, desconto, minimoGeral) {
    const f = fechar(itens, desconto);
    const problemas = [];
    itens.forEach((i, k) => {
      const l = f.linhas[k];
      if (l.custo == null) return;
      const min = minimoDe(i, minimoGeral);
      const m = l.liquido > 0 ? margem(l.liquido, l.custo) : l.custo > 0 ? -100 : null;
      if (m == null || m >= min - 1e-9) return;
      problemas.push({ indice: k, nome: i.nome, margem: m, minimo: min, desconto: l.proprio > 0, prejuizo: l.liquido < l.custo });
    });
    const minimo = minimoPonderado(f.linhas, minimoGeral);
    const vendaAbaixo = f.margem != null && f.margem < minimo - 1e-9;
    let nivel = "ok";
    if (problemas.length || vendaAbaixo) nivel = "abaixo";
    if (problemas.some((p) => p.desconto) || (f.geral > 0 && vendaAbaixo)) nivel = "bloqueia";
    return { nivel, margem: f.margem, minimo, lucro: f.lucro, semCusto: f.semCusto, problemas, fechamento: f };
  }

  /* Maior desconto na venda inteira que ainda respeita a margem mínima */
  function descontoMaximo(itens, minimoGeral) {
    const f = fechar(itens, 0);
    const comCusto = f.linhas.filter((l) => l.custo != null);
    const conhecido = soma(comCusto, (l) => l.liquido);
    if (!(conhecido > 0)) return f.total;
    const m = Math.min(minimoPonderado(f.linhas, minimoGeral), 99.99);
    /* o desconto se reparte por todos os itens, então só uma parte cai sobre os que têm custo */
    const livre = (conhecido - soma(comCusto, (l) => l.custo) / (1 - m / 100)) * (f.total / conhecido);
    let d = Math.max(0, Math.min(f.total, Math.floor(livre * 100 + 1e-6) / 100));
    for (let k = 0; k < 5 && d > 0 && controleMargem(itens, d, minimoGeral).nivel === "bloqueia"; k++) d = Math.max(0, r2(d - 0.01));
    return d;
  }

  /* ================= venda e pagamento ================= */

  function pagamento(forma, valor, data, cliente) {
    const p = {
      forma: forma.nome, tipo: forma.tipo, valor: r2(valor),
      taxa: r2((valor * (Number(forma.taxa) || 0)) / 100),
      recebe: U.somaDias(data, Number(forma.prazo) || 0),
    };
    if (cliente) p.cliente = cliente;
    return p;
  }

  function montarVenda(d) {
    const f = fechar(d.itens, d.desconto);
    const v = {
      id: d.id, numero: d.numero, data: d.data, aparelho: d.aparelho || "", operador: d.operador || "", caixa: d.caixa || "",
      itens: f.linhas.map((l) => ({
        p: l.item.p, codigo: l.item.codigo || "", nome: l.item.nome, un: l.item.un, cat: l.item.cat || "",
        qtd: r3(l.item.qtd), preco: r2(l.item.preco), desc: l.desc, total: l.total,
        custo: l.item.custo == null ? null : r4(l.item.custo),
      })).map((i, k) => (d.itens[k].cheio > i.preco ? Object.assign(i, { cheio: r2(d.itens[k].cheio) }) : i)), // em promoção, guarda também o preço normal
      subtotal: f.subtotal, desconto: f.desconto, total: f.total, custo: f.custo, semCusto: f.semCusto,
      pagamentos: d.pagamentos, situacao: "ok",
    };
    if (d.recebido != null) { v.recebido = r2(d.recebido); v.troco = r2(d.troco || 0); }
    if (d.cliente) v.cliente = d.cliente;
    if (d.liberada) v.liberada = true;
    if (d.acimaDoLimite) v.acimaDoLimite = true;
    if ((d.liberada || d.acimaDoLimite) && d.liberadaPor) v.liberadaPor = d.liberadaPor;
    if (d.quem) v.quem = d.quem;
    if (d.encomenda) v.encomenda = d.encomenda;
    if (d.consumo && d.consumo.length) v.consumo = d.consumo;
    return v;
  }
  /* O que já foi pago antes, na encomenda. Entrou no caixa no dia do sinal, por isso aqui não conta de novo. */
  const pagamentoSinal = (sinal, data) => ({ forma: "Sinal da encomenda", tipo: "Sinal", valor: r2(sinal.valor), taxa: 0, recebe: dia(data) });

  const pagoCerto = (v) => Math.abs(soma(v.pagamentos, (p) => p.valor) - v.total) < 0.005;
  const custoItem = (i) => (i.custo == null ? null : i.custo * i.qtd);

  /* ================= estoque ================= */

  /* Custo médio ponderado: 10 un a R$ 5 mais 10 un a R$ 6 dão R$ 5,50 */
  function custoMedio(estoque, custo, qtd, custoNovo) {
    if (custoNovo == null) return custo;
    if (custo == null || !(estoque > 0) || !(qtd > 0)) return r4(custoNovo);
    return r4((estoque * custo + qtd * custoNovo) / (estoque + qtd));
  }

  /* Uma contagem vale para tudo que aconteceu antes dela. Se a venda de um aparelho
     que estava offline chega depois da contagem, o item já não estava na prateleira
     quando foi contado: descontar de novo erraria o saldo. */
  const mexeNoSaldo = (p, data) => !!p.controla && !(p.contado && data <= p.contado);
  const SAI = { Perda: 1, Consumo: 1 }; // tipos de movimento que tiram do saldo

  /* ---- ficha técnica ---- */
  /* O que uma lista de produtos gasta de ingredientes: [{ p, qtd }], somando o que é igual */
  function gasto(linhas, produtos) {
    const m = new Map();
    linhas.forEach((l) => {
      const p = produtos.get(l.p), r = p && COMUM.lerReceita(p.receita);
      if (r) r.itens.forEach((i) => { const x = produtos.get(i.p); if (x && x.controla && i.p !== l.p) m.set(i.p, (m.get(i.p) || 0) + (l.qtd * i.qtd) / r.rende); });
    });
    return Array.from(m, (e) => ({ p: e[0], qtd: r3(e[1]) })).filter((x) => x.qtd > 0);
  }
  /* O que tem estoque próprio gasta os ingredientes na produção. O que é feito na hora, como o misto quente, gasta na venda. */
  const gastoDaProducao = (linhas, produtos) => gasto(linhas.filter((l) => (produtos.get(l.p) || {}).controla), produtos);
  const gastoDaVenda = (itens, produtos) => gasto(itens.filter((i) => produtos.has(i.p) && !produtos.get(i.p).controla), produtos);
  /* Custo de uma unidade pela ficha. "faltam" são os ingredientes sem custo: com eles, a conta sai menor que a real. */
  function custoDaReceita(receita, produtos) {
    const r = COMUM.lerReceita(receita);
    if (!r) return null;
    const faltam = r.itens.filter((i) => (produtos.get(i.p) || {}).custo == null).map((i) => (produtos.get(i.p) || i).nome);
    return { custo: r4(soma(r.itens, (i) => ((produtos.get(i.p) || {}).custo || 0) * i.qtd) / r.rende), faltam };
  }

  function aplicarEstoque(produtos, op) {
    const docs = [];
    const lancar = (tipo) => (l) => {
      const p0 = produtos.get(l.p);
      if (!p0) return;
      const p = Object.assign({}, p0);
      let delta = 0;
      if (tipo === "Contagem" || tipo === "Saldo inicial") {
        delta = r3(l.contado - (p.estoque || 0));
        p.estoque = r3(l.contado);
        p.contado = op.data;
        p.controla = true;
        if (l.custo != null) p.custo = r4(l.custo);
      } else {
        delta = SAI[tipo] ? -r3(l.qtd) : r3(l.qtd);
        if (delta > 0 && l.custo != null) p.custo = custoMedio(p.controla ? p.estoque : 0, p.custo, l.qtd, l.custo);
        if (mexeNoSaldo(p, op.data)) p.estoque = r3((p.estoque || 0) + delta);
      }
      produtos.set(p.id, p);
      docs.push(Object.assign({
        id: l.id, data: op.data, tipo, p: p.id, codigo: p.codigo || "", nome: p.nome, un: p.unidade, insumo: p.tipo === "Insumo",
        qtd: delta, custo: l.custo != null && tipo === "Compra" ? r4(l.custo) : p.custo, saldo: p.controla ? p.estoque : null,
        fornecedor: op.fornecedor || "", motivo: l.motivo || (tipo === "Consumo" ? "Produção" : op.motivo) || "", operador: op.operador || "", aparelho: op.aparelho || "", lote: op.id,
      }, l.vence && { vence: l.vence }));
    };
    (op.linhas || []).forEach(lancar(op.tipo));
    (op.consumo || []).forEach(lancar("Consumo")); // os ingredientes, pela ficha técnica
    return docs;
  }

  /* ================= operações: toda mudança passa por aqui ================= */

  function estadoVazio() {
    return {
      produtos: new Map(), financeiro: new Map(), caixas: new Map(), usuarios: new Map(), clientes: new Map(), encomendas: new Map(),
      formas: FORMAS_PADRAO.map((f) => Object.assign({}, f)),
      categorias: CATEGORIAS_PADRAO.map((c) => Object.assign({}, c)),
      config: Object.assign({}, CONFIG_PADRAO),
    };
  }
  const produtoVazio = (id) => ({
    id, codigo: "", nome: "", descricao: "", categoria: "", tipo: "Revenda", unidade: "un", preco: 0, custo: null,
    margemMinima: null, controla: true, estoque: 0, minimo: 0, perguntar: false, barras: "", ativo: true, contado: "",
    promoPreco: null, promoDe: "", promoAte: "", validade: null, receita: "",
  });
  const clienteVazio = (id) => ({ id, nome: "", telefone: "", limite: null, obs: "" });
  /* horarios: a semana de costume, com a data em que começou a valer. dias: o que foge dela, dia por dia. */
  const pessoaVazia = (id) => ({ id, nome: "", funcao: "", telefone: "", admissao: "", login: "", perfil: ACESSO.USUARIO, ativo: true, sangria: false, horarios: [], dias: {}, acesso: null, temChave: false });
  const encomendaVazia = (id) => ({ id, numero: "", criada: "", cliente: "", telefone: "", itens: [], total: 0, entrega: "", obs: "", sinal: null, situacao: "aberta", venda: "", fim: null, operador: "", quem: "", aparelho: "" });
  const totalEncomenda = (itens) => r2(soma(itens, (i) => r2(i.qtd * i.preco)));

  /* Aplica uma operação ao estado em memória. A planilha faz a mesma conta quando
     recebe a operação; aqui ela é antecipada para a tela responder na hora. */
  function aplicar(est, op) {
    const docs = { vendas: [], movimentos: [] };
    const daEncomenda = (id, muda) => { const e = id && est.encomendas.get(id); if (e) est.encomendas.set(id, Object.assign({}, e, muda)); };
    /* devolver diminui o fiado em aberto da venda, e cancelar acaba com ele */
    const baixarFiado = (venda, valor) => COMUM.abater(Array.from(est.financeiro.values()), venda, valor).muda.forEach((x) => { if (x.valor > 0) est.financeiro.set(x.id, Object.assign({}, est.financeiro.get(x.id), { valor: x.valor })); else est.financeiro.delete(x.id); });
    const mover = (id, delta, data) => {
      const p = est.produtos.get(id);
      if (p && mexeNoSaldo(p, data)) est.produtos.set(id, Object.assign({}, p, { estoque: r3((p.estoque || 0) + delta) }));
    };
    switch (op.op) {
      case "venda":
        op.venda.itens.concat(op.venda.consumo || []).forEach((i) => mover(i.p, -i.qtd, op.venda.data));
        daEncomenda(op.venda.encomenda, { situacao: "entregue", venda: op.venda.id, fim: { data: op.venda.data, quem: op.venda.operador || "" } });
        docs.vendas.push(op.venda);
        break;
      case "devolver":
        op.itens.forEach((i) => mover(i.p, i.qtd, op.data));
        baixarFiado(op.venda, op.fiado);
        docs.devolver = op;
        break;
      case "cancelar":
        (op.itens || []).concat(op.consumo || []).forEach((i) => mover(i.p, i.qtd, op.data));
        daEncomenda(op.encomenda, { situacao: "aberta", venda: "", fim: null }); // a encomenda volta a esperar, com o sinal que já tinha
        baixarFiado(op.venda, 1e9);
        docs.cancelar = { id: op.venda, dados: { data: op.data, motivo: op.motivo || "", operador: op.operador || "" } };
        if (op.liberadaPor) docs.cancelar.dados.liberou = op.liberadaPor;
        break;
      case "estoque": docs.movimentos = aplicarEstoque(est.produtos, op); break;
      case "produto": est.produtos.set(op.alvo, Object.assign(produtoVazio(op.alvo), est.produtos.get(op.alvo), op.campos)); break;
      case "produto.excluir": est.produtos.delete(op.alvo); break;
      case "cliente": est.clientes.set(op.alvo, Object.assign(clienteVazio(op.alvo), est.clientes.get(op.alvo), op.campos)); break;
      case "cliente.excluir": est.clientes.delete(op.alvo); break;
      case "encomenda": est.encomendas.set(op.alvo, Object.assign(encomendaVazia(op.alvo), est.encomendas.get(op.alvo), op.campos)); break;
      case "lancamento": est.financeiro.set(op.lancamento.id, op.lancamento); break;
      case "lancamento.excluir": est.financeiro.delete(op.alvo); break;
      case "caixa": est.caixas.set(op.caixa.id, op.caixa); break;
      case "caixa.mov": case "caixa.fechar": { const c = COMUM.mudarCaixa(Array.from(est.caixas.values()), op); if (c) est.caixas.set(c.id, c); break; }
      case "config": est.config = Object.assign({}, est.config, op.campos); break;
      case "formas": est.formas = op.lista; break;
      case "categorias": est.categorias = op.lista; break;
      case "usuario": est.usuarios.set(op.alvo, Object.assign(pessoaVazia(op.alvo), { acesso: op.acesso || null, temChave: !!op.k }, est.usuarios.get(op.alvo), op.campos)); break;
      case "escala": { const u = est.usuarios.get(op.alvo); if (u) est.usuarios.set(u.id, Object.assign({}, u, { dias: COMUM.juntarDias(u.dias, op.dias, op.em) })); break; }
      case "usuario.senha": case "usuario.chave": {
        const u = est.usuarios.get(op.alvo);
        if (!u) break;
        /* código dado por outra pessoa anula o de recuperação que havia */
        const acesso = op.acesso ? Object.assign({}, u.acesso && u.acesso.rec && !op.acesso.trocar ? { rec: u.acesso.rec } : {}, op.acesso) : u.acesso;
        est.usuarios.set(op.alvo, Object.assign({}, u, { acesso, temChave: true }));
        break;
      }
      default: throw new Error("Operação desconhecida: " + op.op);
    }
    return docs;
  }

  /* ================= resumos de venda ================= */

  const validas = (vendas) => vendas.filter((v) => v.situacao !== "cancelada");
  function acumular(mapa, chave, inicial) {
    if (!mapa.has(chave)) mapa.set(chave, inicial());
    return mapa.get(chave);
  }

  /* O que saiu com preço promocional, e quanto teria dado pelo preço normal */
  function promocao(ok) {
    const l = [];
    ok.forEach((v) => v.itens.forEach((i) => { if (i.cheio > i.preco) l.push(i); }));
    return { n: ok.filter((v) => v.itens.some((i) => i.cheio > i.preco)).length, receita: r2(soma(l, (i) => i.total)), abatido: r2(soma(l, (i) => (i.cheio - i.preco) * i.qtd)) };
  }

  function resumo(vendas) {
    const ok = validas(vendas);
    const canceladas = vendas.filter((v) => v.situacao === "cancelada");
    const formas = new Map(), categorias = new Map(), pessoas = new Map();
    /* pelo nome: é o que está escrito na venda, mesmo depois que a pessoa sai da equipe */
    const pessoa = (v) => acumular(pessoas, v.operador || "", () => ({ nome: v.operador || "Sem nome", receita: 0, custo: 0, semCusto: 0, desconto: 0, n: 0, liberadas: 0, canceladas: 0, valorCancelado: 0 }));
    canceladas.forEach((v) => { const x = pessoa(v); x.canceladas += 1; x.valorCancelado += v.total; });
    ok.forEach((v) => {
      const x = pessoa(v);
      x.n += 1; x.receita += v.total; x.custo += v.custo; x.semCusto += v.semCusto; x.desconto += v.desconto; if (v.liberada) x.liberadas += 1;
      v.pagamentos.forEach((p) => {
        const f = acumular(formas, p.forma, () => ({ nome: p.forma, valor: 0, taxa: 0, n: 0 }));
        f.valor += p.valor; f.taxa += p.taxa || 0; f.n += 1;
      });
      v.itens.forEach((i) => {
        const c = acumular(categorias, i.cat || "Sem categoria", () => ({ nome: i.cat || "Sem categoria", receita: 0, custo: 0, semCusto: 0 }));
        c.receita += i.total;
        if (i.custo == null) c.semCusto += i.total; else c.custo += custoItem(i);
      });
    });
    const receita = r2(soma(ok, (v) => v.total));
    const custo = r2(soma(ok, (v) => v.custo));
    const semCusto = r2(soma(ok, (v) => v.semCusto));
    const base = r2(receita - semCusto);
    const arr = (m, ordem) => Array.from(m.values()).map((x) => {
      Object.keys(x).forEach((k) => { if (typeof x[k] === "number" && !Number.isInteger(x[k])) x[k] = r2(x[k]); });
      return x;
    }).sort((a, b) => b[ordem] - a[ordem]);
    return {
      n: ok.length, receita, custo, semCusto, base,
      bruto: r2(soma(ok, (v) => v.subtotal)), desconto: r2(soma(ok, (v) => v.desconto)),
      lucro: r2(base - custo), margem: base > 0 ? ((base - custo) / base) * 100 : null,
      ticket: ok.length ? r2(receita / ok.length) : 0,
      itensPorVenda: ok.length ? soma(ok, (v) => v.itens.length) / ok.length : 0,
      taxas: r2(soma(ok, (v) => soma(v.pagamentos, (p) => p.taxa))),
      canceladas: canceladas.length, valorCancelado: r2(soma(canceladas, (v) => v.total)),
      liberadas: ok.filter((v) => v.liberada).length,
      devolvidas: ok.filter((v) => v.devolvidos).length, valorDevolvido: r2(soma(ok, (v) => soma(v.devolvidos || [], (d) => d.valor))),
      promocao: promocao(ok),
      formas: arr(formas, "valor"), categorias: arr(categorias, "receita"), pessoas: arr(pessoas, "receita"),
    };
  }

  function porDia(vendas, de, ate) {
    const m = new Map();
    for (let d = de; d <= ate; d = U.somaDias(d, 1)) m.set(d, { data: d, receita: 0, lucro: 0, n: 0 });
    validas(vendas).forEach((v) => {
      const x = m.get(dia(v.data));
      if (!x) return;
      x.receita += v.total; x.lucro += v.total - v.semCusto - v.custo; x.n += 1;
    });
    return Array.from(m.values()).map((x) => ({ data: x.data, receita: r2(x.receita), lucro: r2(x.lucro), n: x.n }));
  }

  /* ================= mais vendidos ================= */

  function agregarItens(vendas) {
    const m = new Map();
    validas(vendas).forEach((v) => {
      const vistos = new Set();
      v.itens.forEach((i) => {
        const x = acumular(m, i.p, () => ({ p: i.p, codigo: i.codigo, nome: i.nome, un: i.un, cat: i.cat, qtd: 0, receita: 0, custo: 0, semCusto: 0, n: 0 }));
        x.nome = i.nome; x.cat = i.cat; x.un = i.un;
        x.qtd += i.qtd; x.receita += i.total;
        if (i.custo == null) x.semCusto += i.total; else x.custo += custoItem(i);
        if (!vistos.has(i.p)) { x.n += 1; vistos.add(i.p); }
      });
    });
    return m;
  }

  /* criterio: "receita", "qtd", "lucro" ou "n" (em quantas vendas o item aparece) */
  function ranking(vendas, anteriores, criterio) {
    criterio = criterio || "receita";
    const antes = agregarItens(anteriores || []);
    const nVendas = validas(vendas).length;
    const lista = Array.from(agregarItens(vendas).values()).map((x) => {
      const a = antes.get(x.p);
      const base = x.receita - x.semCusto;
      return {
        p: x.p, codigo: x.codigo, nome: x.nome, un: x.un, cat: x.cat, n: x.n,
        qtd: r3(x.qtd), receita: r2(x.receita), custo: r2(x.custo), semCusto: r2(x.semCusto), lucro: r2(base - x.custo),
        margem: base > 0 ? ((base - x.custo) / base) * 100 : null,
        presenca: nVendas ? (x.n / nVendas) * 100 : 0,
        antesQtd: a ? r3(a.qtd) : 0,
        tendencia: a && a.qtd > 0 ? ((x.qtd - a.qtd) / a.qtd) * 100 : null,
      };
    });
    lista.sort((a, b) => b[criterio] - a[criterio] || b.receita - a.receita || (a.nome < b.nome ? -1 : 1));
    /* Curva ABC: A é quem forma os primeiros 80% do total, B os 15% seguintes, C o resto */
    const total = soma(lista, (x) => Math.max(0, x[criterio]));
    let acum = 0;
    lista.forEach((x, k) => {
      const parte = total > 0 ? (Math.max(0, x[criterio]) / total) * 100 : 0;
      x.pos = k + 1;
      x.classe = acum < 80 - 1e-9 ? "A" : acum < 95 - 1e-9 ? "B" : "C";
      acum += parte;
      x.parte = parte;
      x.acumulado = acum;
    });
    return lista;
  }

  /* Cruza procura e margem, como na engenharia de cardápio.
     Procura alta: aparece em pelo menos 70% da média de vendas por item. */
  function matriz(lista) {
    const comMargem = lista.filter((x) => x.margem != null);
    const base = soma(comMargem, (x) => x.receita - x.semCusto);
    const mediaMargem = base > 0 ? (soma(comMargem, (x) => x.lucro) / base) * 100 : 0;
    const corte = comMargem.length ? (soma(comMargem, (x) => x.n) / comMargem.length) * 0.7 : 0;
    const q = { estrela: [], movimento: [], oportunidade: [], repensar: [] };
    comMargem.forEach((x) => {
      const procura = x.n >= corte, boa = x.margem >= mediaMargem;
      q[procura ? (boa ? "estrela" : "movimento") : boa ? "oportunidade" : "repensar"].push(x);
    });
    Object.keys(q).forEach((k) => q[k].sort((a, b) => b.receita - a.receita));
    return { quadrantes: q, mediaMargem, corte };
  }

  /* Média de vendas por hora em cada dia da semana, contando só dias em que a loja abriu */
  function porHorario(vendas) {
    const dias = Array.from({ length: 7 }, () => new Set());
    const n = Array.from({ length: 7 }, () => new Array(24).fill(0));
    const receita = Array.from({ length: 7 }, () => new Array(24).fill(0));
    validas(vendas).forEach((v) => {
      const s = U.semana(v.data), h = +v.data.slice(11, 13);
      dias[s].add(dia(v.data)); n[s][h] += 1; receita[s][h] += v.total;
    });
    const media = (m) => m.map((l, s) => l.map((x) => (dias[s].size ? x / dias[s].size : 0)));
    const usadas = [];
    for (let h = 0; h < 24; h++) if (n.some((l) => l[h] > 0)) usadas.push(h);
    const horas = usadas.length ? Array.from({ length: usadas[usadas.length - 1] - usadas[0] + 1 }, (_, k) => usadas[0] + k) : [];
    return { n: media(n), receita: media(receita), dias: dias.map((d) => d.size), horas };
  }

  /* Unidade inteira ou 100 g, sempre para cima */
  const paraCima = (v, un) => (U.fracionada(un) ? Math.max(0, Math.ceil(r3(v) * 10 - 1e-9)) / 10 : Math.max(0, Math.ceil(r3(v) - 1e-9)));

  const abertas = (encomendas) => encomendas.filter((e) => e.situacao === "aberta");
  /* O que está encomendado e não saiu, somado por produto, nos dias em que "serve" diz sim. Com os produtos, conta
     também o que vai na receita do que é feito na hora: 50 mistos quentes pedem 50 pães. */
  function somarPedidos(encomendas, serve, produtos) {
    const m = new Map();
    abertas(encomendas || []).filter((e) => serve(dia(e.entrega))).forEach((e) => e.itens.concat(produtos ? gastoDaVenda(e.itens, produtos) : []).forEach((i) => {
      const x = acumular(m, i.p, () => ({ p: i.p, nome: i.nome, un: i.un, qtd: 0, n: 0 }));
      x.qtd = r3(x.qtd + i.qtd); x.n += 1;
    }));
    return m;
  }
  const encomendado = (encomendas, alvo) => somarPedidos(encomendas, (d) => d === alvo);

  /* Quanto produzir: média do que saiu no balcão nos últimos 4 dias iguais (as 4 últimas segundas, por exemplo), mais o
     que está encomendado para o dia, menos o que está na prateleira e não é de uma encomenda que sai antes */
  function previsao(vendas, produtos, alvo, encomendas) {
    const porId = new Map(Array.from(produtos.values(), (p) => [p.id, p])), pedidos = somarPedidos(encomendas, (d) => d === alvo, porId), antes = somarPedidos(encomendas, (d) => d < alvo, porId);
    vendas = vendas.filter((v) => !v.encomenda); // o que foi encomendado no passado não é procura do balcão
    const dsem = U.semana(alvo);
    const abertos = new Set(validas(vendas).map((v) => dia(v.data)));
    const datas = Array.from(abertos).filter((d) => d < alvo && U.semana(d) === dsem).sort().reverse().slice(0, 4);
    const qtd = new Map();
    validas(vendas).forEach((v) => {
      const k = datas.indexOf(dia(v.data));
      if (k < 0) return;
      v.itens.concat(v.consumo || []).forEach((i) => { acumular(qtd, i.p, () => datas.map(() => 0))[k] += i.qtd; });
    });
    const itens = [];
    produtos.forEach((p) => {
      const pedido = pedidos.has(p.id) ? pedidos.get(p.id).qtd : 0;
      if (p.tipo !== "Produção própria" || !p.ativo || !(qtd.has(p.id) || pedido)) return;
      const q = qtd.get(p.id) || [0];
      const media = datas.length ? soma(q) / datas.length : 0;
      const reservado = p.controla && antes.has(p.id) ? antes.get(p.id).qtd : 0;
      const saldo = p.controla ? Math.max(0, (p.estoque || 0) - reservado) : 0;
      const falta = Math.max(0, media + pedido - saldo);
      itens.push({
        p: p.id, nome: p.nome, un: p.unidade, media: r3(media), menor: r3(Math.min.apply(null, q)), maior: r3(Math.max.apply(null, q)), pedido,
        saldo: p.controla ? r3(p.estoque || 0) : null, reservado,
        produzir: paraCima(falta, p.unidade),
      });
    });
    itens.sort((a, b) => b.media + b.pedido - a.media - a.pedido);
    return { datas, itens };
  }

  /* Pares que saem juntos. "forca" compara com o acaso: 2 quer dizer o dobro do esperado */
  function juntos(vendas, minimo) {
    const ok = validas(vendas);
    const solo = new Map(), par = new Map(), nomes = new Map();
    ok.forEach((v) => {
      const ids = Array.from(new Set(v.itens.map((i) => { nomes.set(i.p, i.nome); return i.p; }))).sort();
      ids.forEach((a, i) => {
        solo.set(a, (solo.get(a) || 0) + 1);
        for (let j = i + 1; j < ids.length; j++) { const k = a + "\n" + ids[j]; par.set(k, (par.get(k) || 0) + 1); }
      });
    });
    const corte = Math.max(minimo || 5, ok.length * 0.01);
    return Array.from(par.entries()).filter((e) => e[1] >= corte).map((e) => {
      const ab = e[0].split("\n");
      return { a: nomes.get(ab[0]), b: nomes.get(ab[1]), n: e[1], parte: (e[1] / ok.length) * 100, forca: (e[1] * ok.length) / (solo.get(ab[0]) * solo.get(ab[1])) };
    }).filter((x) => x.forca > 1.1).sort((x, y) => y.n - x.n);
  }

  /* ================= financeiro ================= */

  function dre(d) {
    const s = resumo(d.vendas);
    const cat = new Map((d.categorias || []).map((c) => [c.nome, c]));
    const noPeriodo = (l) => dia(l.vencimento) >= d.de && dia(l.vencimento) <= d.ate;
    /* fiado e sinal já contam na venda; a compra, no custo do que é vendido */
    const conta = (l) => !/^(fiado|compra|encomenda):/.test(l.origem || "") && (!cat.has(l.categoria) || cat.get(l.categoria).resultado);
    const grupo = (tipo) => {
      const m = new Map();
      d.lancamentos.filter((l) => l.tipo === tipo && noPeriodo(l) && conta(l)).forEach((l) => {
        const x = acumular(m, l.categoria || "Sem categoria", () => ({ nome: l.categoria || "Sem categoria", valor: 0 }));
        x.valor += l.valor;
      });
      return Array.from(m.values()).map((x) => ({ nome: x.nome, valor: r2(x.valor) })).sort((a, b) => b.valor - a.valor);
    };
    const mov = (d.movimentos || []).filter((m) => dia(m.data) >= d.de && dia(m.data) <= d.ate);
    const perdas = r2(-soma(mov.filter((m) => m.tipo === "Perda"), (m) => m.qtd * (m.custo || 0)));
    /* Falta de insumo na contagem é consumo da produção, que já está no custo do produto */
    const diferencas = r2(-soma(mov.filter((m) => (m.tipo === "Contagem" || m.tipo === "Ajuste na planilha") && !m.insumo), (m) => m.qtd * (m.custo || 0)));
    const despesas = grupo("Saída"), outras = grupo("Entrada");
    const totalDespesas = r2(soma(despesas, (x) => x.valor)), totalOutras = r2(soma(outras, (x) => x.valor));
    const lucroBruto = r2(s.receita - s.custo);
    const resultado = r2(lucroBruto - s.taxas - perdas - diferencas - totalDespesas + totalOutras);
    return {
      bruto: s.bruto, descontos: s.desconto, receita: s.receita, cmv: s.custo, semCusto: s.semCusto, lucroBruto,
      margemBruta: s.receita > 0 ? (lucroBruto / s.receita) * 100 : null,
      taxas: s.taxas, perdas, diferencas, despesas, totalDespesas, outras, totalOutras, resultado,
      margemLiquida: s.receita > 0 ? (resultado / s.receita) * 100 : null, vendas: s,
    };
  }

  /* Fluxo de caixa dia a dia. Venda entra no dia em que o dinheiro cai (cartão depois do
     prazo e já sem a taxa). Até hoje, só o que foi pago; de amanhã em diante, o previsto. */
  function fluxo(d) {
    const inicioConta = d.dataSaldo || d.de;
    const de = d.de < inicioConta ? inicioConta : d.de;
    const dias = new Map();
    for (let x = de; x <= d.ate; x = U.somaDias(x, 1)) dias.set(x, { data: x, entradas: new Map(), saidas: new Map(), previsto: x > d.hoje });
    let saldo = Number(d.saldoInicial) || 0;
    const lancar = (data, sentido, nome, valor) => {
      if (data < inicioConta || !valor) return;
      if (data < de) { saldo += sentido === "entradas" ? valor : -valor; return; }
      const x = dias.get(data);
      if (x) x[sentido].set(nome, (x[sentido].get(nome) || 0) + valor);
    };
    validas(d.vendas).forEach((v) => v.pagamentos.forEach((p) => {
      if (p.tipo !== "Fiado" && p.tipo !== "Sinal") lancar(p.recebe || dia(v.data), "entradas", p.forma, p.valor - (p.taxa || 0));
    }));
    const atrasados = [];
    d.lancamentos.forEach((l) => {
      const sentido = l.tipo === "Entrada" ? "entradas" : "saidas";
      if (l.pago) lancar(dia(l.pagoEm || l.vencimento), sentido, l.categoria || "Sem categoria", l.valor);
      else if (dia(l.vencimento) > d.hoje) lancar(dia(l.vencimento), sentido, l.categoria || "Sem categoria", l.valor);
      else atrasados.push(l);
    });
    saldo = r2(saldo);
    const inicial = saldo;
    const linhas = Array.from(dias.values()).map((x) => {
      const e = r2(soma(Array.from(x.entradas.values()))), s = r2(soma(Array.from(x.saidas.values())));
      const linha = { data: x.data, ate: x.data, previsto: x.previsto, inicial: saldo, entradas: e, saidas: s, final: r2(saldo + e - s), porEntrada: x.entradas, porSaida: x.saidas };
      saldo = linha.final;
      return linha;
    });
    const total = (campo) => {
      const m = new Map();
      linhas.forEach((l) => l[campo].forEach((v, k) => m.set(k, (m.get(k) || 0) + v)));
      return Array.from(m.entries()).map((e) => ({ nome: e[0], valor: r2(e[1]) })).sort((a, b) => b.valor - a.valor);
    };
    return {
      de, ate: d.ate, inicial, linhas, final: linhas.length ? linhas[linhas.length - 1].final : inicial,
      entradas: r2(soma(linhas, (l) => l.entradas)), saidas: r2(soma(linhas, (l) => l.saidas)),
      porEntrada: total("porEntrada"), porSaida: total("porSaida"),
      menor: linhas.reduce((m, l) => (m == null || l.final < m.final ? l : m), null), atrasados,
    };
  }

  /* Junta os dias em semanas (de segunda a domingo) ou meses, para períodos longos */
  function agruparFluxo(linhas, modo) {
    if (modo === "dia") return linhas;
    const chave = (d) => (modo === "mes" ? d.slice(0, 7) : U.somaDias(d, -((U.semana(d) + 6) % 7)));
    const m = new Map();
    linhas.forEach((l) => {
      const k = chave(l.data);
      const g = m.get(k);
      if (!g) m.set(k, { data: l.data, ate: l.data, previsto: l.previsto, parcial: l.previsto, inicial: l.inicial, entradas: l.entradas, saidas: l.saidas, final: l.final });
      else {
        g.ate = l.data; g.final = l.final;
        g.entradas = r2(g.entradas + l.entradas); g.saidas = r2(g.saidas + l.saidas);
        g.previsto = g.previsto && l.previsto; // tudo previsto
        g.parcial = g.parcial || l.previsto; // parte já aconteceu, parte é previsão
      }
    });
    return Array.from(m.values());
  }

  /* ================= relatório de estoque ================= */

  function situacaoEstoque(p) {
    if (!p.controla) return "livre";
    if (p.estoque < 0) return "negativo";
    if (p.estoque === 0) return "zerado";
    return p.minimo > 0 && p.estoque <= p.minimo ? "baixo" : "ok";
  }

  /* vendas e movimentos: últimos 28 dias, para saber quantos dias o estoque aguenta. Os movimentos entram pelo
     consumo dos ingredientes, que não são vendidos. */
  function posicaoEstoque(produtos, vendas, movimentos) {
    const abertos = new Set(validas(vendas).map((v) => dia(v.data))).size;
    const saiu = new Map(Array.from(agregarItens(vendas), (e) => [e[0], e[1].qtd])), mais = (p, qtd) => saiu.set(p, (saiu.get(p) || 0) + qtd);
    validas(vendas).forEach((v) => (v.consumo || []).forEach((c) => mais(c.p, c.qtd)));
    (movimentos || []).filter((m) => m.tipo === "Consumo").forEach((m) => mais(m.p, -m.qtd));
    return produtos.filter((p) => p.ativo && p.controla).map((p) => {
      const media = abertos && saiu.has(p.id) ? saiu.get(p.id) / abertos : 0;
      const falta = situacaoEstoque(p) !== "ok";
      const alvo = Math.max((p.minimo || 0) * 2, (p.minimo || 0) + media * 7);
      const compra = falta && p.tipo !== "Produção própria" ? Math.max(0, alvo - Math.max(0, p.estoque)) : 0;
      return {
        p: p.id, codigo: p.codigo, nome: p.nome, un: p.unidade, tipo: p.tipo, categoria: p.categoria, estoque: p.estoque, minimo: p.minimo || 0,
        custo: p.custo, valor: p.custo == null ? null : r2(Math.max(0, p.estoque) * p.custo), venda: p.tipo === "Insumo" ? null : r2(Math.max(0, p.estoque) * p.preco),
        situacao: situacaoEstoque(p), media: r3(media), dias: media > 0 ? Math.max(0, p.estoque) / media : null,
        comprar: paraCima(compra, p.unidade),
      };
    });
  }

  /* O que está na prateleira e venceu ou está perto de vencer. O que chegou primeiro sai primeiro, então o saldo de
     agora é formado pelas entradas mais recentes. Entrada sem validade também ocupa o lugar dela na conta.
     "Perto" depende de quanto a coisa dura: um terço do prazo, até uma semana. Leite avisa dias antes; pão, só no
     último dia; e o que vence no dia em que é feito só aparece se sobrou, senão a fornada de hoje já nasceria na lista. */
  const avisarAntes = (vida) => (vida > 0 ? Math.min(7, Math.floor(vida / 3)) : -1);
  function vencendo(produtos, movimentos, hoje, dias) {
    const por = new Map(), r = [];
    movimentos.forEach((m) => { if (m.qtd > 0 && (m.tipo === "Compra" || m.tipo === "Produção")) acumular(por, m.p, () => []).push(m); });
    produtos.forEach((p) => {
      let resta = p.controla ? r3(p.estoque || 0) : 0;
      if (!(resta > 0) || !por.has(p.id)) return;
      const lotes = new Map();
      por.get(p.id).sort((a, b) => (a.data < b.data ? 1 : -1)).forEach((m) => {
        const q = Math.min(resta, m.qtd);
        if (!(q > 0)) return;
        resta = r3(resta - q);
        if (!m.vence) return;
        const x = acumular(lotes, m.vence, () => ({ qtd: 0, vida: 0 }));
        x.qtd = r3(x.qtd + q);
        x.vida = Math.max(x.vida, U.diasEntre(dia(m.data), m.vence));
      });
      lotes.forEach((x, vence) => {
        const faltam = U.diasEntre(hoje, vence);
        if (faltam <= (dias == null ? avisarAntes(x.vida) : dias)) r.push({ p: p.id, nome: p.nome, un: p.unidade, qtd: x.qtd, vence, dias: faltam, custo: p.custo, valor: p.custo == null ? null : r2(x.qtd * p.custo) });
      });
    });
    return r.sort((a, b) => (a.vence < b.vence ? -1 : a.vence > b.vence ? 1 : a.nome < b.nome ? -1 : 1));
  }

  function perdasPorProduto(movimentos) {
    const m = new Map();
    movimentos.filter((x) => x.tipo === "Perda").forEach((x) => {
      const g = acumular(m, x.p, () => ({ p: x.p, nome: x.nome, un: x.un, qtd: 0, valor: 0, motivos: new Map() }));
      g.qtd += -x.qtd; g.valor += -x.qtd * (x.custo || 0);
      const mot = x.motivo || "Sem motivo";
      g.motivos.set(mot, (g.motivos.get(mot) || 0) + -x.qtd);
    });
    return Array.from(m.values()).map((g) => ({
      p: g.p, nome: g.nome, un: g.un, qtd: r3(g.qtd), valor: r2(g.valor),
      motivo: Array.from(g.motivos.entries()).sort((a, b) => b[1] - a[1])[0][0],
    })).sort((a, b) => b.valor - a.valor);
  }

  /* ================= Pix ================= */

  function crc16(txt) {
    let crc = 0xffff;
    for (let i = 0; i < txt.length; i++) {
      crc ^= txt.charCodeAt(i) << 8;
      for (let b = 0; b < 8; b++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
    return crc.toString(16).toUpperCase().padStart(4, "0");
  }
  function chavePix(tipo, chave) {
    const s = String(chave || "").trim();
    if (tipo === "Celular") { const n = s.replace(/\D/g, ""); return "+" + (n.length > 11 ? n : "55" + n); }
    if (tipo === "CPF ou CNPJ") return s.replace(/[^0-9a-z]/gi, "").toUpperCase();
    return s.toLowerCase();
  }
  /* Código "copia e cola" estático com valor, no padrão BR Code do Banco Central */
  function pix(d) {
    const campo = (id, v) => id + String(v.length).padStart(2, "0") + v;
    const limpo = (s, n) => U.semAcento(s).replace(/[^A-Za-z0-9 .\-]/g, "").trim().slice(0, n).trim();
    const corpo = campo("00", "01") + campo("26", campo("00", "br.gov.bcb.pix") + campo("01", d.chave)) + campo("52", "0000") + campo("53", "986") +
      (d.valor > 0 ? campo("54", r2(d.valor).toFixed(2)) : "") + campo("58", "BR") + campo("59", limpo(d.nome, 25) || "PADARIA") +
      campo("60", limpo(d.cidade, 15) || "BRASIL") + campo("62", campo("05", (d.txid || "").replace(/[^A-Za-z0-9]/g, "").slice(0, 25) || "***")) + "6304";
    return corpo + crc16(corpo);
  }

  /* ================= quem pode o quê, e o que fica no histórico ================= */

/* >>> comum
   Este trecho é idêntico em assets/regras.js e em planilha/Codigo.gs: mude aqui, e "node testes/versao.js" copia
   para lá. O aparelho responde na hora, e a planilha, que é quem manda, refaz a mesma conta e confere de novo. */
const COMUM = (function () {
  function arred(x, casas) {
    const f = Math.pow(10, casas), v = Number(x) || 0, r = Math.round(Number((Math.abs(v) * f).toPrecision(14))) / f;
    return v < 0 && r ? -r : r;
  }
  const somar = function (lista, f) { return lista.reduce(function (s, x) { return s + (Number(f(x)) || 0); }, 0); };
  const curto = function (v, max) { return typeof v === 'string' ? v.slice(0, max) : ''; };

  /* ---- promoção ---- */
  /* "dia" é aaaa-mm-dd. Sem data de começo ou de fim, vale até alguém tirar. */
  function emPromocao(p, dia) {
    return p.promoPreco > 0 && p.promoPreco < p.preco && (!p.promoDe || dia >= p.promoDe) && (!p.promoAte || dia <= p.promoAte);
  }
  function precoDe(p, dia) { return emPromocao(p, dia) ? p.promoPreco : p.preco; }

  /* ---- fiado ---- */
  /* "Dona Lúcia" e "dona  lucia" são a mesma pessoa */
  function chaveNome(s) { return String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim(); }
  const DEVE = /^Fiado de (.+), venda /;
  /* Quem deve esta conta, ou "" quando ela não é fiado em aberto */
  function devedor(l) { const m = !l.pago && l.tipo === 'Entrada' && /^fiado:/.test(l.origem || '') ? DEVE.exec(l.descricao || '') : null; return m ? m[1] : ''; }
  function devendo(contas, nome) {
    const k = chaveNome(nome);
    return arred(somar(contas.filter(function (l) { return !!k && chaveNome(devedor(l)) === k; }), function (l) { return l.valor; }), 2);
  }
  /* Tira da conta em aberto do fiado de uma venda o que foi devolvido. "muda" diz como fica cada conta, e zero é para
     apagar; "falta" é o que a pessoa já tinha pago. Desconta do que houver agora: se ela pagou uma parte em outro
     aparelho, o pagamento continua valendo. */
  function abater(contas, venda, valor) {
    let falta = Math.round((Number(valor) || 0) * 100);
    const muda = [];
    contas.filter(function (l) { return l.origem === 'fiado:' + venda && l.tipo === 'Entrada' && !l.pago; }).sort(function (a, b) { return a.id < b.id ? -1 : 1; }).forEach(function (l) {
      const era = Math.round(l.valor * 100), parte = Math.min(falta, era);
      if (!(parte > 0)) return;
      falta -= parte;
      muda.push({ id: l.id, valor: (era - parte) / 100 });
    });
    return { muda: muda, falta: falta / 100 };
  }
  /* Até quanto a pessoa pode dever: o limite dela ou, sem um, o geral. null quando não há limite. */
  function limiteDe(clientes, config, nome) {
    const k = chaveNome(nome), c = clientes.filter(function (x) { return chaveNome(x.nome) === k; })[0], geral = config.limiteFiado;
    if (c && c.limite != null) return c.limite;
    return geral == null || geral === '' ? null : Number(geral);
  }

  /* ---- ficha técnica ---- */
  /* Mora no produto como texto: quanto rende e o que leva. Sem ficha, texto vazio. */
  function lerReceita(txt) {
    let r = null;
    try { r = txt ? JSON.parse(txt) : null; } catch (x) { r = null; }
    if (!r || typeof r !== 'object' || !(r.rende > 0 && r.rende < 1e6) || !Array.isArray(r.itens)) return null;
    const itens = r.itens.filter(function (i) { return !!i && typeof i.p === 'string' && !!i.p && i.qtd > 0 && i.qtd < 1e6; }).slice(0, 40)
      .map(function (i) { return { p: i.p.slice(0, 60), nome: curto(i.nome, 120), un: curto(i.un, 12), qtd: arred(i.qtd, 4) }; });
    return itens.length ? { rende: arred(r.rende, 3), itens: itens } : null;
  }
  function textoReceita(r) { const x = lerReceita(typeof r === 'string' ? r : JSON.stringify(r || null)); return x ? JSON.stringify(x) : ''; }

  /* ---- devolução de parte da venda ---- */
  /* d: { id, data, itens: [{ k, p, qtd }], forma, destino, motivo, operador, liberou }. Devolve { erro } ou a venda
     refeita: { venda, valor, itens, tirou, fiado }. O valor sai primeiro do fiado, que ainda não foi pago, depois da forma
     escolhida e, se faltar, das outras. O sinal da encomenda não entra nisso: ele é devolvido na encomenda. */
  function devolver(v, d) {
    const feitas = v.devolvidos || [];
    if (feitas.some(function (x) { return x.id === d.id; })) return { venda: v, valor: 0, itens: [], tirou: [], fiado: 0, repetida: true };
    if (v.situacao === 'cancelada') return { erro: 'Essa venda já foi cancelada.' };
    const sai = v.itens.map(function () { return 0; });
    let erro = '';
    (d.itens || []).forEach(function (x) {
      const cabe = function (k) { const i = v.itens[k]; return !!i && i.p === x.p && arred(i.qtd - sai[k], 3) >= x.qtd; };
      let k = cabe(x.k) ? x.k : -1;
      for (let j = 0; k < 0 && j < v.itens.length; j++) if (cabe(j)) k = j;
      if (!(x.qtd > 0) || k < 0) erro = 'A quantidade devolvida passa do que ainda está nesta venda.';
      else sai[k] = arred(sai[k] + x.qtd, 3);
    });
    if (erro || !sai.some(Boolean)) return { erro: erro || 'Escolha o que está sendo devolvido.' };
    const ficam = [], voltam = [];
    v.itens.forEach(function (i, k) {
      const resta = arred(i.qtd - sai[k], 3), valor = !sai[k] ? 0 : resta > 0 ? arred((i.total * sai[k]) / i.qtd, 2) : i.total, total = arred(i.total - valor, 2);
      if (sai[k]) voltam.push({ p: i.p, codigo: i.codigo || '', nome: i.nome, un: i.un, cat: i.cat || '', qtd: sai[k], preco: i.preco, valor: valor, custo: i.custo == null ? null : i.custo });
      if (resta > 0) ficam.push(sai[k] ? Object.assign({}, i, { qtd: resta, total: total, desc: Math.max(0, arred(arred(resta * i.preco, 2) - total, 2)) }) : i);
    });
    if (!ficam.length) return { erro: 'Para devolver tudo, cancele a venda.' };
    const valor = arred(somar(voltam, function (i) { return i.valor; }), 2), tirou = [], pagos = v.pagamentos.map(function (p) { return Object.assign({}, p); });
    let falta = Math.round(valor * 100);
    const ordem = function (p) { return p.tipo === 'Fiado' ? 0 : p.forma === d.forma ? 1 : 2; };
    pagos.filter(function (p) { return p.tipo !== 'Sinal'; }).sort(function (a, b) { return ordem(a) - ordem(b); }).forEach(function (p) {
      const parte = Math.min(falta, Math.round(p.valor * 100)) / 100, resta = arred(p.valor - parte, 2);
      if (!(parte > 0)) return;
      falta -= Math.round(parte * 100);
      tirou.push({ forma: p.forma, tipo: p.tipo, valor: parte });
      p.taxa = arred(((p.taxa || 0) * resta) / p.valor, 2);
      p.valor = resta;
    });
    if (falta > 0) return { erro: 'O valor passa do que foi pago na entrega, porque parte veio do sinal. Cancele a venda e refaça.' };
    const total = arred(somar(ficam, function (i) { return i.total; }), 2), subtotal = arred(somar(ficam, function (i) { return i.total + (i.desc || 0); }), 2);
    const nova = Object.assign({}, v, {
      itens: ficam, subtotal: subtotal, desconto: arred(subtotal - total, 2), total: total,
      custo: arred(somar(ficam, function (i) { return i.custo == null ? 0 : i.custo * i.qtd; }), 4), semCusto: arred(somar(ficam, function (i) { return i.custo == null ? i.total : 0; }), 2),
      pagamentos: pagos.filter(function (p) { return p.valor > 0; }),
      devolvidos: feitas.concat({ id: d.id, data: d.data, motivo: d.motivo || '', operador: d.operador || '', liberou: d.liberou || '', destino: d.destino === 'perda' ? 'perda' : 'estoque', itens: voltam, valor: valor, tirou: tirou }),
    });
    delete nova.recebido; // o troco dado na hora não bate mais com o que ficou
    delete nova.troco;
    return { venda: nova, valor: valor, itens: voltam, tirou: tirou, fiado: arred(somar(tirou, function (p) { return p.tipo === 'Fiado' ? p.valor : 0; }), 2) };
  }

  /* ---- caixa ---- */
  /* A gaveta tem o nome do aparelho que a abriu primeiro. Outro aparelho pode usar a mesma, e é por ela que um caixa
     continua de onde o anterior parou. */
  function gavetaDe(c) { return c.gaveta || c.aparelhoId || ''; }
  /* Em que caixa entra o que aconteceu às "quando": no que estava em uso, se ele ainda estava aberto. Se outro aparelho
     já o tinha fechado, no que foi aberto depois na mesma gaveta. Sem nenhum, fica nele mesmo. */
  function caixaDe(lista, id, quando) {
    const c = lista.filter(function (x) { return x.id === id; })[0];
    if (!c || !c.fechamento || quando <= c.fechamento) return c || null;
    return lista.filter(function (x) { return x.id !== id && gavetaDe(x) === gavetaDe(c) && x.abertura >= c.fechamento && x.abertura <= quando && (!x.fechamento || quando <= x.fechamento); })
      .sort(function (a, b) { return a.abertura < b.abertura ? -1 : 1; })[0] || c;
  }
  /* Quanto há na gaveta de um caixa fechado: o que foi contado, menos o que alguém levou em seguida */
  function naGaveta(c) {
    return arred((c.contado || 0) + somar(c.movs || [], function (m) { return m.data <= c.fechamento ? 0 : m.tipo === 'Sangria' ? -m.valor : m.valor; }), 2);
  }
  /* A venda como estava naquela hora: o cancelamento e a devolução feitos depois não mudam um caixa que já tinha fechado */
  function naHora(v, quando) {
    const depois = (v.devolvidos || []).filter(function (d) { return d.data > quando; }), valia = v.situacao === 'cancelada' && !!v.cancelada && v.cancelada.data > quando;
    if (!quando || (!valia && !depois.length)) return v;
    const pagos = v.pagamentos.map(function (p) { return Object.assign({}, p); });
    let total = v.total;
    depois.forEach(function (d) {
      total = arred(total + d.valor, 2);
      d.tirou.forEach(function (p) {
        const x = pagos.filter(function (y) { return y.forma === p.forma; })[0];
        if (x) x.valor = arred(x.valor + p.valor, 2); else pagos.push({ forma: p.forma, tipo: p.tipo, valor: p.valor });
      });
    });
    return Object.assign({}, v, { situacao: valia ? 'ok' : v.situacao, total: total, pagamentos: pagos });
  }
  /* A conta do caixa: quanto entrou, quanto saiu e quanto devia ter em dinheiro. O que veio depois do fechamento não entra. */
  function resumoCaixa(c, vendas, contas) {
    const antes = function (x) { return !c.fechamento || x.data <= c.fechamento; }, total = function (lista, f) { return arred(somar(lista, f || function (x) { return x.valor; }), 2); };
    const todas = vendas.filter(function (v) { return v.caixa === c.id && antes(v); }).map(function (v) { return naHora(v, c.fechamento); }), ok = todas.filter(function (v) { return v.situacao !== 'cancelada'; }), formas = [], vivo = [];
    ok.forEach(function (v) {
      v.pagamentos.forEach(function (p) {
        let f = formas.filter(function (x) { return x.nome === p.forma; })[0];
        if (!f) { f = { nome: p.forma, valor: 0, n: 0 }; formas.push(f); }
        f.valor = arred(f.valor + p.valor, 2);
        f.n += 1;
        if (p.tipo === 'Dinheiro') vivo.push(p);
      });
    });
    const movs = (c.movs || []).filter(antes), ligadas = (contas || []).filter(function (l) { return l.caixa === c.id && l.pago && (!l.hora || antes({ data: l.hora })); });
    const r = {
      n: ok.length, total: total(ok, function (v) { return v.total; }), descontos: total(ok, function (v) { return v.desconto; }), canceladas: todas.length - ok.length,
      formas: formas.sort(function (a, b) { return b.valor - a.valor; }), fundo: arred(c.fundo, 2), dinheiro: total(vivo),
      suprimentos: total(movs.filter(function (m) { return m.tipo === 'Suprimento'; })), sangrias: total(movs.filter(function (m) { return m.tipo === 'Sangria'; })),
      recebidos: total(ligadas.filter(function (l) { return l.tipo === 'Entrada'; })), pagos: total(ligadas.filter(function (l) { return l.tipo !== 'Entrada'; })),
      contas: ligadas.map(function (l) { return { tipo: l.tipo === 'Entrada' ? 'Entrada' : 'Saída', descricao: String(l.descricao || l.categoria || '').slice(0, 60), valor: l.valor }; }),
    };
    return Object.assign(r, { esperado: arred(r.fundo + r.dinheiro + r.suprimentos + r.recebidos - r.sangrias - r.pagos, 2) });
  }
  /* O que fica guardado com o fechamento */
  function fimDoCaixa(r, contado) {
    return { contado: arred(contado, 2), esperado: r.esperado, diferenca: arred(contado - r.esperado, 2),
      resumo: { n: r.n, total: r.total, formas: r.formas, dinheiro: r.dinheiro, suprimentos: r.suprimentos, sangrias: r.sangrias, recebidos: r.recebidos, pagos: r.pagos, contas: r.contas.slice(0, 100) } };
  }
  /* Venda, conta ou retirada de antes do fechamento que só chegou depois, de um aparelho que estava sem internet: muda o
     que devia ter na gaveta, e não o que foi contado. "tarde" guarda o que já entrou, para nada contar duas vezes.
     d: { n, total, dinheiro, suprimentos, sangrias, recebidos, pagos }. formas: [{ forma, valor, n }], quando é venda. */
  function acertar(c, id, d, formas) {
    if (!c.fechamento || (c.tarde || []).indexOf(id) >= 0) return c;
    const r = Object.assign({}, c.resumo), v = function (k) { return Number(d[k]) || 0; };
    Object.keys(d).forEach(function (k) { r[k] = arred((r[k] || 0) + v(k), 2); });
    if (formas) {
      r.formas = (r.formas || []).map(function (f) { return Object.assign({}, f); });
      formas.forEach(function (p) {
        let f = r.formas.filter(function (x) { return x.nome === p.forma; })[0];
        if (!f) { f = { nome: p.forma, valor: 0, n: 0 }; r.formas.push(f); }
        f.valor = arred(f.valor + p.valor, 2);
        f.n = (f.n || 0) + p.n;
      });
      r.formas = r.formas.filter(function (f) { return f.valor !== 0 || f.n > 0; });
    }
    const esperado = arred((c.esperado || 0) + v('dinheiro') + v('suprimentos') + v('recebidos') - v('sangrias') - v('pagos'), 2);
    return Object.assign({}, c, { resumo: r, esperado: esperado, diferenca: arred(c.contado - esperado, 2), tarde: (c.tarde || []).concat(id) });
  }
  /* Retirar, colocar e fechar são um passo cada, e não o caixa inteiro de novo: dois aparelhos na mesma gaveta não apagam
     o que o outro registrou. Devolve como o caixa fica, ou null quando ele não existe. */
  function mudarCaixa(lista, op) {
    const este = lista.filter(function (x) { return x.id === op.alvo; })[0] || null;
    if (op.op === 'caixa.fechar') return este && !este.fechamento ? Object.assign({}, este, op.fim) : este;
    const m = op.mov, c = caixaDe(lista, op.alvo, m.data);
    if (!c || (c.movs || []).some(function (x) { return x.id === m.id; })) return c;
    const novo = Object.assign({}, c, { movs: (c.movs || []).concat(m) });
    return c.fechamento && m.data <= c.fechamento ? acertar(novo, m.id, m.tipo === 'Sangria' ? { sangrias: m.valor } : { suprimentos: m.valor }) : novo;
  }

  /* ---- horário e escala ---- */
  /* O turno é um texto só: "06:00-14:20/60" vai das 6h às 14h20, com 60 minutos de intervalo. Pode passar da meia-noite. */
  const AUSENCIAS = ['Folga', 'Férias', 'Falta', 'Afastamento'], SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
  const dois = function (n) { return ('0' + n).slice(-2); };
  function turno(t) {
    const m = /^([01]\d|2[0-3]):([0-5]\d)-([01]\d|2[0-3]):([0-5]\d)\/(\d{1,3})$/.exec(t || '');
    if (!m) return null;
    const entra = Number(m[1]) * 60 + Number(m[2]), dura = (Number(m[3]) * 60 + Number(m[4]) - entra + 1440) % 1440, pausa = Number(m[5]);
    return dura > pausa ? { entra: entra, sai: entra + dura, pausa: pausa, minutos: dura - pausa } : null;
  }
  /* 440 minutos são "7h20" */
  function horas(min) { return Math.floor(min / 60) + 'h' + (min % 60 ? dois(min % 60) : ''); }
  function textoTurno(t, curto) {
    const x = turno(t), hora = function (m) { return dois(Math.floor(m / 60) % 24) + ':' + dois(m % 60); };
    return x ? hora(x.entra) + ' às ' + hora(x.sai) + (x.pausa && !curto ? ', com ' + (x.pausa < 60 ? x.pausa + ' min' : horas(x.pausa)) + ' de intervalo' : '') : '';
  }
  const ehDia = function (s) { return typeof s === 'string' && /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(s); };
  function semanaDe(dia) { return new Date(Date.UTC(Number(dia.slice(0, 4)), Number(dia.slice(5, 7)) - 1, Number(dia.slice(8, 10)))).getUTCDay(); }
  /* horarios: [{ de: "aaaa-mm-dd", dias: [7 turnos, a partir de domingo] }]. Vale o mais novo que já começou; "de" vazio é desde sempre. */
  function lerHorarios(lista) {
    const por = Object.create(null);
    (Array.isArray(lista) ? lista : []).forEach(function (h) {
      if (!h || (h.de && !ehDia(h.de)) || !Array.isArray(h.dias)) return;
      por[h.de || ''] = { de: h.de || '', dias: SEMANA.map(function (_, k) { return turno(h.dias[k]) ? h.dias[k] : ''; }) };
    });
    return Object.keys(por).sort().slice(-12).map(function (k) { return por[k]; });
  }
  function horarioEm(u, dia) { return (u.horarios || []).filter(function (h) { return h.de <= dia; }).slice(-1)[0] || null; }
  /* O que a pessoa tem no dia: um turno, uma ausência ou "" (folga de costume, ou sem horário nenhum) */
  function noDia(u, dia) {
    const x = (u.dias || {})[dia], h = horarioEm(u, dia);
    return x || (h ? h.dias[semanaDe(dia)] : '') || '';
  }
  function textoDia(v, curto) { return !v ? 'Folga' : textoTurno(v, curto) || v; }
  /* "seg a sex 06:00 às 14:20, com 1h de intervalo; sáb 06:00 às 12:00". A semana começa na segunda. */
  function textoHorarios(lista) {
    return (lista || []).map(function (h) {
      const turnos = [], ORDEM = [1, 2, 3, 4, 5, 6, 0];
      ORDEM.forEach(function (d) { if (h.dias[d] && turnos.indexOf(h.dias[d]) < 0) turnos.push(h.dias[d]); });
      const texto = turnos.map(function (t) {
        const levas = []; // dias seguidos: de três para cima, "seg a sex"
        ORDEM.forEach(function (d, k) { const l = levas[levas.length - 1]; if (h.dias[d] !== t) return; if (l && l[l.length - 1] === k - 1) l.push(k); else levas.push([k]); });
        return levas.map(function (l) { const nome = function (k) { return SEMANA[ORDEM[k]]; }; return l.length > 2 ? nome(l[0]) + ' a ' + nome(l[l.length - 1]) : l.map(nome).join(', '); }).join(', ') + ' ' + textoTurno(t);
      }).join('; ');
      return (h.de ? 'a partir de ' + h.de.slice(8, 10) + '/' + h.de.slice(5, 7) + '/' + h.de.slice(0, 4) + ': ' : '') + (texto || 'sem horário');
    }).join(' | ');
  }
  /* Junta as mudanças de dias com as que já havia. Vazio devolve o dia ao horário de costume. O que passou de um ano sai. */
  function juntarDias(antes, muda, hoje) {
    const r = {}, dia = String(hoje).slice(0, 10), corte = ehDia(dia) ? String(Number(dia.slice(0, 4)) - 1) + dia.slice(4) : '', todos = Object.assign({}, antes, muda);
    Object.keys(todos).sort().forEach(function (d) { const v = todos[d]; if (v && ehDia(d) && !(d < corte) && (AUSENCIAS.indexOf(v) >= 0 || turno(v))) r[d] = v; });
    return r;
  }
  return { arred: arred, emPromocao: emPromocao, precoDe: precoDe, chaveNome: chaveNome, devedor: devedor, devendo: devendo, limiteDe: limiteDe, abater: abater, lerReceita: lerReceita, textoReceita: textoReceita, devolver: devolver,
    gavetaDe: gavetaDe, caixaDe: caixaDe, naGaveta: naGaveta, naHora: naHora, resumoCaixa: resumoCaixa, fimDoCaixa: fimDoCaixa, acertar: acertar, mudarCaixa: mudarCaixa,
    AUSENCIAS: AUSENCIAS, turno: turno, horas: horas, textoTurno: textoTurno, ehDia: ehDia, semanaDe: semanaDe, lerHorarios: lerHorarios, horarioEm: horarioEm, noDia: noDia, textoDia: textoDia, textoHorarios: textoHorarios, juntarDias: juntarDias };
})();

/* Quem pode o quê, e o que fica no histórico. "g" mostra como está tudo antes da operação: produto(id), conta(id),
   caixa(id), venda(id), encomenda(id), cliente(id), usuario(id), config, formas, categorias e administradores(). */
const ACESSO = (function () {
  const ADMIN = 'Administrador', USUARIO = 'Usuário', SEM = 'Sem acesso';
  /* Quem é "Sem acesso" está no cadastro e na escala, mas não entra no aplicativo */
  function entra(u) { return !!u && !!u.ativo && u.perfil !== SEM; }
  /* Tirar dinheiro da gaveta: quem administra e quem foi autorizado no cadastro */
  function retira(u) { return entra(u) && (u.perfil === ADMIN || !!u.sangria); }

  /* ---- valores por extenso ---- */
  const nada = function (v) { return v == null || v === ''; };
  function decimal(v, min, max) {
    const p = (Number(v) || 0).toFixed(max).split('.');
    let casas = p[1] || '';
    while (casas.length > min && casas.charAt(casas.length - 1) === '0') casas = casas.slice(0, -1);
    return p[0].replace(/\B(?=(\d{3})+$)/g, '.') + (casas ? ',' + casas : '');
  }
  const texto = function (v) { return nada(v) ? '' : String(v); };
  const dinheiro = function (v, max) { return nada(v) ? '' : (v < 0 ? '-' : '') + 'R$ ' + decimal(Math.abs(v), 2, max); };
  const reais = function (v) { return dinheiro(v, 2); };
  const custo = function (v) { return dinheiro(v, 4); };
  const pct = function (v) { return nada(v) ? '' : decimal(v, 0, 2) + '%'; };
  const num = function (v) { return nada(v) ? '' : decimal(v, 0, 3); };
  const simNao = function (v) { return v ? 'Sim' : 'Não'; };
  const dia = function (v) { return nada(v) ? '' : v.slice(8, 10) + '/' + v.slice(5, 7) + '/' + v.slice(0, 4); };
  const imagem = function (v) { return nada(v) ? '' : 'imagem de ' + decimal((v.length * 0.75) / 1024, 0, 1) + ' KB'; };
  const pago = function (v) { return v ? 'Pago' : 'Pendente'; };
  const dias = function (v) { return nada(v) ? '' : num(v) + (Number(v) === 1 ? ' dia' : ' dias'); };
  const diaHora = function (v) { return nada(v) ? '' : dia(v) + ' ' + v.slice(11, 16); };
  const quanto = function (q, un) { return num(q) + (un === 'un' ? '' : ' ' + un); };
  const itens = function (l) { return (l || []).map(function (i) { return quanto(i.qtd, i.un) + ' ' + i.nome; }).join(', '); };
  const receita = function (v) { const r = COMUM.lerReceita(v); return r ? 'rende ' + num(r.rende) + ': ' + itens(r.itens) : ''; };
  const sinal = function (v) { return v && v.valor > 0 ? reais(v.valor) + ' em ' + v.forma : ''; };

  /* ---- o que se compara em cada cadastro: [campo, nome para quem lê, como escrever] ---- */
  const CAMPOS = {
    produto: [['nome', 'Nome', texto], ['codigo', 'Código', texto], ['descricao', 'Descrição', texto], ['categoria', 'Categoria', texto], ['tipo', 'Tipo', texto], ['unidade', 'Unidade', texto],
      ['preco', 'Preço', reais], ['custo', 'Custo', custo], ['margemMinima', 'Margem mínima', pct], ['controla', 'Controla estoque', simNao], ['minimo', 'Estoque mínimo', num],
      ['barras', 'Código de barras', texto], ['perguntar', 'Pergunta a quantidade', simNao], ['ativo', 'À venda', simNao],
      ['promoPreco', 'Preço promocional', reais], ['promoDe', 'Promoção de', dia], ['promoAte', 'Promoção até', dia], ['validade', 'Validade', dias], ['receita', 'Ficha técnica', receita]],
    conta: [['tipo', 'Tipo', texto], ['descricao', 'Descrição', texto], ['categoria', 'Categoria', texto], ['valor', 'Valor', reais], ['vencimento', 'Vencimento', dia], ['pago', 'Situação', pago],
      ['pagoEm', 'Pago em', dia], ['forma', 'Forma', texto], ['obs', 'Observação', texto]],
    config: [['nome', 'Nome da padaria', texto], ['endereco', 'Endereço', texto], ['telefone', 'Telefone', texto], ['cnpj', 'CNPJ', texto], ['logo', 'Logo', imagem], ['rodape', 'Frase do cupom', texto],
      ['margemMinima', 'Margem mínima', pct], ['pixTipo', 'Tipo da chave Pix', texto], ['pixChave', 'Chave Pix', texto], ['pixNome', 'Nome no Pix', texto], ['pixCidade', 'Cidade no Pix', texto],
      ['saldoInicial', 'Saldo de partida', reais], ['saldoData', 'Data do saldo', dia], ['limiteFiado', 'Limite de fiado', reais], ['horasSemana', 'Horas por semana', num]],
    cliente: [['nome', 'Nome', texto], ['telefone', 'Telefone', texto], ['limite', 'Limite de fiado', reais], ['obs', 'Observação', texto]],
    encomenda: [['cliente', 'Cliente', texto], ['telefone', 'Telefone', texto], ['entrega', 'Entrega', diaHora], ['itens', 'Itens', itens], ['total', 'Total', reais], ['sinal', 'Sinal', sinal], ['obs', 'Observação', texto]],
    usuario: [['nome', 'Nome', texto], ['funcao', 'Função', texto], ['telefone', 'Telefone', texto], ['admissao', 'Admissão', dia], ['login', 'Usuário', texto], ['perfil', 'Acesso', texto],
      ['sangria', 'Faz sangria', simNao], ['horarios', 'Horário', COMUM.textoHorarios], ['ativo', 'Ativo', simNao]],
  };
  const LISTAS = {
    formas: function (f) { return [f.tipo, f.taxa ? 'taxa de ' + pct(f.taxa) : '', f.prazo ? num(f.prazo) + (f.prazo === 1 ? ' dia' : ' dias') : 'na hora', f.ativa === false ? 'desligada' : ''].filter(Boolean).join(', '); },
    categorias: function (c) { return (c.tipo === 'Entrada' ? 'receita' : 'despesa') + (c.resultado === false ? ', só no fluxo de caixa' : ''); },
  };
  /* Um cadastro ou uma lista por extenso, para guardar e comparar depois */
  const foto = function (campos, x) { return campos.map(function (c) { return c[2](x[c[0]]); }); };
  const fotoLista = function (qual, lista) { return lista.map(function (x) { return [x.nome, LISTAS[qual](x)]; }); };

  function comparar(campos, antes, depois) {
    const r = [];
    campos.forEach(function (c, k) { if (depois[k] != null && (antes[k] || '') !== depois[k]) r.push([c[1], antes[k] || '', depois[k]]); });
    return r;
  }
  function compararListas(antes, depois) {
    const r = [], por = Object.create(null), fica = Object.create(null);
    antes.forEach(function (x) { por[x[0]] = x[1]; });
    depois.forEach(function (x) {
      fica[x[0]] = true;
      if (por[x[0]] !== x[1]) r.push([x[0], por[x[0]] || '', x[1]]);
    });
    antes.forEach(function (x) { if (!fica[x[0]]) r.push([x[0], x[1], 'excluída']); });
    const ordem = function (l) { return l.map(function (x) { return x[0]; }).join('|'); };
    return r.length || ordem(antes) === ordem(depois) ? r : [['Ordem', '', 'mudou']];
  }
  /* "atual" é como está onde a conta é feita. Se já ficou igual ao novo, porque a gravação parou no meio
     e está sendo refeita, vale "de": como estava no aparelho de quem mudou. */
  function mudancas(campos, atual, de, novo) {
    const f = function (x) { return campos.map(function (c) { return c[0] in x ? c[2](x[c[0]]) : null; }); };
    const depois = f(novo), agora = foto(campos, atual), antes = de ? f(de) : [];
    return comparar(campos, agora.map(function (v, k) { return v === depois[k] && antes[k] != null ? antes[k] : v; }), depois);
  }
  function mesmaConta(x, l) { return texto(x.origem) === texto(l.origem) && texto(x.caixa) === texto(l.caixa) && !comparar(CAMPOS.conta, foto(CAMPOS.conta, x), foto(CAMPOS.conta, l)).length; }
  function so(pares) { return pares.filter(function (p) { return !nada(p[1]); }).map(function (p) { return [p[0], '', String(p[1])]; }); }

  /* ---- o que fica no histórico ---- */
  /* Uma lista, quase sempre com um registro: { acao, tipo, alvo, sobre, mudou: [[o que, antes, depois]] }.
     A venda comum não entra: ela já leva o nome de quem vendeu. */
  function notar(op, g, liberou) {
    const r = [];
    const por = function (acao, tipo, alvo, sobre, mudou) { r.push({ acao: acao, tipo: tipo, alvo: alvo || '', sobre: String(sobre || '').slice(0, 120), mudou: mudou || [] }); };
    switch (op.op) {
      case 'venda': {
        /* venda comum não entra no histórico, só a que alguém precisou autorizar */
        const v = op.venda || {}, margem = v.liberada || v.semAutorizacao, fiado = v.acimaDoLimite || v.semLimite;
        const acao = margem ? 'Vendeu abaixo da margem' : fiado ? 'Vendeu fiado acima do limite' : liberou ? 'Vendeu' : '';
        if (acao) por(acao, 'Venda', v.id, v.numero, so([['Desconto', v.desconto ? reais(v.desconto) : ''], ['Total', reais(v.total)], ['Cliente', fiado ? v.cliente : ''], ['Fiado', margem && fiado ? 'também acima do limite' : ''], ['Autorização', v.semAutorizacao || v.semLimite ? 'não houve' : '']]));
        break;
      }
      case 'devolver': {
        const v = g.venda(op.venda), x = v ? COMUM.devolver(v, op) : null;
        if (x && x.venda && !x.repetida) por('Devolveu parte', 'Venda', v.id, v.numero, so([['Itens', itens(x.itens)], ['Valor', reais(x.valor)], ['Abateu do fiado', reais(x.fiado || null)], ['Destino', op.destino === 'perda' ? 'descarte' : 'volta ao estoque'], ['Vendida por', v.operador], ['Motivo', op.motivo]]));
        break;
      }
      case 'cancelar': {
        const v = g.venda(op.venda);
        if (v && v.situacao !== 'cancelada') por('Cancelou', 'Venda', v.id, v.numero, so([['Total', reais(v.total)], ['Vendida por', v.operador], ['Motivo', op.motivo]]));
        break;
      }
      case 'estoque': {
        const linhas = op.linhas || [], contou = op.tipo === 'Contagem' || op.tipo === 'Saldo inicial', mudou = [];
        linhas.slice(0, 12).forEach(function (l) {
          const p = g.produto(l.p);
          if (!p) return;
          const un = ' ' + p.unidade, delta = op.tipo === 'Perda' ? -l.qtd : l.qtd;
          if (contou) mudou.push([p.nome, p.controla ? num(p.estoque || 0) + un : '', num(l.contado) + un]);
          else if (p.controla && !(p.contado && op.data <= p.contado)) mudou.push([p.nome, num(p.estoque || 0) + un, num((p.estoque || 0) + delta) + un]);
          else mudou.push([p.nome, '', (delta > 0 ? '+' : '') + num(delta) + un]);
        });
        if (!mudou.length) break;
        const varios = linhas.length > 1;
        if (linhas.length > 12) mudou.push(['E mais', '', linhas.length - 12 + ' itens']);
        const gasto = (op.consumo || []).slice(0, 12).map(function (l) { const p = g.produto(l.p) || {}; return num(l.qtd) + ' ' + (p.unidade || '') + ' ' + (p.nome || ''); }).join(', ');
        por(op.tipo, 'Estoque', varios ? '' : linhas[0].p, varios ? linhas.length + ' itens' : mudou[0][0], mudou.concat(so([['Ingredientes usados', gasto], ['Fornecedor', op.fornecedor], ['Motivo', op.motivo || linhas[0].motivo]])));
        break;
      }
      case 'produto': {
        const x = op.campos || {}, p = g.produto(op.alvo), d = p ? mudancas(CAMPOS.produto, p, op.de, x) : [];
        if (!p || (op.novo && !d.length)) por('Criou', 'Produto', op.alvo, x.nome, so([['Preço', reais(x.preco)], ['Custo', custo(x.custo)], ['Unidade', x.unidade]]));
        else if (d.length) por('Mudou', 'Produto', op.alvo, (op.de && op.de.nome) || p.nome, d);
        break;
      }
      case 'produto.excluir': {
        const p = g.produto(op.alvo) || op.era;
        if (p) por('Excluiu', 'Produto', op.alvo, p.nome, so([['Preço', reais(p.preco)]]));
        break;
      }
      case 'lancamento': {
        const l = op.lancamento || {}, x = g.conta(l.id), sobre = l.descricao || l.categoria || l.tipo, quitou = l.tipo === 'Entrada' ? 'Recebeu' : 'Pagou';
        if (!x || (op.novo && mesmaConta(x, l))) {
          if (/^fiado:/.test(l.origem || '') && l.tipo === 'Entrada' && !l.pago) break; // nasceu com a venda, que já leva o nome de quem vendeu
          por(l.pago ? quitou : 'Lançou', 'Conta', l.id, sobre, so([['Valor', reais(l.valor)], ['Vencimento', l.pago ? '' : dia(l.vencimento)], ['Categoria', l.categoria], ['Forma', l.forma]]));
          break;
        }
        const d = mudancas(CAMPOS.conta, x, op.de, l), pagou = l.pago && d.some(function (y) { return y[0] === 'Situação'; });
        if (!d.length) break;
        const valor = pagou && !d.some(function (y) { return y[0] === 'Valor'; }) ? so([['Valor', reais(l.valor)]]) : [];
        por(pagou ? quitou : 'Mudou', 'Conta', l.id, (op.de && op.de.descricao) || x.descricao || x.categoria || x.tipo, valor.concat(d));
        break;
      }
      case 'lancamento.excluir': {
        const l = g.conta(op.alvo) || op.era;
        if (l) por('Excluiu', 'Conta', op.alvo, l.descricao || l.categoria || l.tipo, so([['Valor', reais(l.valor)], ['Vencimento', dia(l.vencimento)]]));
        break;
      }
      case 'caixa': {
        const c = op.caixa || {};
        por('Abriu', 'Caixa', c.id, c.aparelho, so([['Começou com', reais(c.fundo)], ['Tinha ficado', c.havia != null && c.havia !== c.fundo ? reais(c.havia) : '']]));
        break;
      }
      case 'caixa.mov': {
        const m = op.mov || {}, c = g.caixa(op.alvo);
        if (c) por(m.tipo, 'Caixa', c.id, c.aparelho, so([['Valor', reais(m.valor)], ['Motivo', m.motivo], ['Depois do fechamento', c.fechamento && m.data > c.fechamento ? 'sim' : ''], ['No acesso de', m.acesso]]));
        break;
      }
      case 'caixa.fechar': {
        const f = op.fim || {}, c = g.caixa(op.alvo);
        if (c) por('Fechou', 'Caixa', c.id, c.aparelho, so([['Começou com', reais(c.fundo)], ['Devia ter', reais(f.esperado)], ['Terminou com', reais(f.contado)], ['Diferença', reais(f.diferenca)], ['Observação', f.obs]]));
        break;
      }
      case 'encomenda': {
        const x = op.campos || {}, e = g.encomenda(op.alvo), d = e ? mudancas(CAMPOS.encomenda, e, op.de, x) : [], cancela = x.situacao === 'cancelada', f = x.fim || {};
        if (!e || (op.novo && !d.length)) por('Criou', 'Encomenda', op.alvo, x.numero, so([['Cliente', x.cliente], ['Entrega', diaHora(x.entrega)], ['Itens', itens(x.itens)], ['Total', reais(x.total)], ['Sinal', sinal(x.sinal)], ['Autorização', x.semAutorizacao ? 'não houve, preço abaixo da margem' : '']]));
        else if (cancela) por('Cancelou', 'Encomenda', op.alvo, e.numero, so([['Cliente', e.cliente], ['Total', reais(e.total)], ['Sinal', e.sinal ? sinal(e.sinal) + (f.sinal === 'fica' ? ', ficou com a padaria' : ', devolvido') : ''], ['Motivo', f.motivo]]));
        else if (d.length) por('Mudou', 'Encomenda', op.alvo, e.numero, d);
        break;
      }
      case 'cliente': {
        const x = op.campos || {}, p = g.cliente(op.alvo), d = p ? mudancas(CAMPOS.cliente, p, op.de, x) : [];
        if (!p || (op.novo && !d.length)) por('Criou', 'Cliente', op.alvo, x.nome, so([['Telefone', x.telefone], ['Limite de fiado', reais(x.limite)]]));
        else if (d.length) por('Mudou', 'Cliente', op.alvo, (op.de && op.de.nome) || p.nome, d);
        break;
      }
      case 'cliente.excluir': {
        const p = g.cliente(op.alvo) || op.era;
        if (p) por('Excluiu', 'Cliente', op.alvo, p.nome, so([['Limite de fiado', reais(p.limite)]]));
        break;
      }
      case 'config': {
        const d = mudancas(CAMPOS.config, g.config, op.de, op.campos || {});
        if (d.length) por('Mudou', 'Ajustes', '', '', d);
        break;
      }
      case 'formas': case 'categorias': {
        const depois = fotoLista(op.op, op.lista || []);
        let d = compararListas(fotoLista(op.op, g[op.op]), depois);
        if (!d.length && op.de) d = compararListas(fotoLista(op.op, op.de), depois);
        if (d.length) por('Mudou', 'Ajustes', '', op.op === 'formas' ? 'Formas de pagamento' : 'Categorias', d);
        break;
      }
      case 'usuario': {
        const x = op.campos || {}, u = g.usuario(op.alvo), d = u ? mudancas(CAMPOS.usuario, u, op.de, x) : [];
        if (!u || (op.novo && !d.length)) por('Criou', 'Funcionário', op.alvo, x.nome, so([['Função', x.funcao], ['Usuário', x.login], ['Acesso', x.perfil], ['Faz sangria', x.sangria ? 'Sim' : ''], ['Horário', COMUM.textoHorarios(x.horarios)]]));
        else if (d.length) por('Mudou', 'Funcionário', op.alvo, (op.de && op.de.nome) || u.nome, d);
        break;
      }
      case 'escala': {
        const u = g.usuario(op.alvo), grupos = [];
        if (!u) break;
        /* dias seguidos com a mesma mudança viram uma linha só, como em férias */
        Object.keys(op.dias || {}).sort().forEach(function (d) {
          const costume = { horarios: u.horarios }, agora = (u.dias || {})[d] || '', era = (agora === op.dias[d] && op.de ? op.de[d] : agora) || COMUM.noDia(costume, d), fica = op.dias[d] || COMUM.noDia(costume, d);
          const curto = COMUM.textoDia(era, true) !== COMUM.textoDia(fica, true), antes = COMUM.textoDia(era, curto), depois = COMUM.textoDia(fica, curto), p = grupos[grupos.length - 1];
          if (antes === depois) return;
          if (p && p.antes === antes && p.depois === depois && Date.parse(d + 'T00:00:00Z') - Date.parse(p.ate + 'T00:00:00Z') === 864e5) p.ate = d; else grupos.push({ de: d, ate: d, antes: antes, depois: depois });
        });
        if (grupos.length) por('Mudou', 'Escala', op.alvo, u.nome, grupos.map(function (p) { return [dia(p.de) + (p.ate === p.de ? '' : ' a ' + dia(p.ate)), p.antes, p.depois]; }));
        break;
      }
      case 'usuario.senha': {
        const u = g.usuario(op.alvo);
        if (u) por(op.kr ? 'Recuperou o acesso' : (op.acesso || {}).trocar ? 'Deu código novo' : op.so === 'rec' && u.acesso && u.acesso.prova === (op.acesso || {}).prova ? 'Gerou código de recuperação' : 'Trocou a senha', 'Funcionário', op.alvo, u.nome);
        break;
      }
      case 'importar':
        if (op.config || (op.produtos || []).length || (op.financeiro || []).length) por('Enviou', 'Dados', '', 'O que havia no aparelho', so([['Produtos', (op.produtos || []).length || ''], ['Contas', (op.financeiro || []).length || '']]));
        break;
      default: break;
    }
    return r;
  }
  const frase = function (mudou) { return mudou.map(function (m) { return m[0] + ': ' + (m[1] && m[2] ? m[1] + ' → ' + m[2] : m[1] ? m[1] + ' → vazio' : m[2]); }).join('; '); };

  /* ---- quem pode o quê ---- */
  /* Devolve o motivo da recusa, ou "" quando pode. "u" vazio quer dizer que ainda não há usuário nenhum:
     é o primeiro acesso. "liberou": quem autorizou esta operação com a própria senha. */
  function permitido(op, u, liberou, g) {
    if (op.op === 'caixa') {
      const c = op.caixa || {}, x = g.caixa(c.id);
      if (x && (x.abertura !== c.abertura || x.fundo !== c.fundo)) return 'Esse caixa já foi aberto, em ' + diaHora(x.abertura) + '.';
    }
    if (op.op === 'caixa.mov' || op.op === 'caixa.fechar') {
      const x = g.caixa(op.alvo), f = op.fim || {};
      if (!x) return 'Esse caixa não está na lista.';
      if (op.op === 'caixa.fechar' && x.fechamento && !(x.fechamento === f.fechamento && x.contado === f.contado)) return 'Esse caixa já foi fechado' + (x.fechou ? ' por ' + x.fechou : '') + ', em ' + diaHora(x.fechamento) + '.';
    }
    if (op.op === 'encomenda') {
      const e = g.encomenda(op.alvo);
      if (e && e.situacao !== 'aberta') return 'A encomenda ' + e.numero + ' já foi ' + e.situacao + '.';
    }
    if (op.op === 'usuario') {
      const x = g.usuario(op.alvo), c = op.campos || {}, sai = ('ativo' in c && !c.ativo) || ('perfil' in c && c.perfil !== ADMIN);
      if (x && x.ativo && x.perfil === ADMIN && sai && g.administradores() < 2) return 'Precisa ficar pelo menos um administrador ativo.';
    }
    if (!u || u.perfil === ADMIN || (liberou && liberou.perfil === ADMIN)) return '';
    switch (op.op) {
      case 'venda': {
        const v = op.venda || {};
        return v.liberada ? 'Desconto abaixo da margem precisa de um administrador.' : v.acimaDoLimite ? 'Fiado acima do limite precisa de um administrador.' : '';
      }
      case 'cancelar': return 'Cancelar venda precisa de um administrador.';
      case 'devolver': return 'Devolver parte da venda precisa de um administrador.';
      /* encomenda é do balcão. Mexer em dinheiro que já entrou, não. */
      case 'encomenda': {
        const x = op.campos || {}, e = g.encomenda(op.alvo);
        if (!e) return '';
        if ('sinal' in x) return 'Mudar o sinal da encomenda precisa de um administrador.';
        return x.situacao === 'cancelada' && e.sinal ? 'Cancelar encomenda com sinal precisa de um administrador.' : '';
      }
      case 'estoque':
        if (op.tipo !== 'Produção' && op.tipo !== 'Perda') return op.tipo + ' de estoque precisa de um administrador.';
        return (op.linhas || []).concat(op.consumo || []).some(function (l) { return l.custo != null; }) ? 'Mudar o custo precisa de um administrador.' : '';
      /* abrir, colocar dinheiro e fechar são do balcão. Retirar pede quem possa. */
      case 'caixa': case 'caixa.fechar': return '';
      case 'caixa.mov': return (op.mov || {}).tipo === 'Sangria' && !retira(u) ? 'Retirar dinheiro da gaveta pede a senha de quem pode fazer sangria.' : '';
      case 'lancamento': {
        const l = op.lancamento || {}, igual = g.conta(l.id), x = igual && op.novo && mesmaConta(igual, l) ? null : igual;
        /* fiado: nasce com a venda e é recebido no balcão, inteiro ou aos poucos */
        if (/^fiado:/.test(l.origem || '') && l.tipo === 'Entrada' && (!x || (x.origem === l.origem && !x.pago && l.valor <= x.valor))) return '';
        /* sinal: entra uma vez só, com o valor que está na encomenda */
        const m = /^encomenda:(.+)$/.exec(l.origem || ''), e = m ? g.encomenda(m[1]) : null;
        if (!x && e && e.situacao === 'aberta' && e.sinal && e.sinal.conta === l.id && e.sinal.valor === l.valor && l.tipo === 'Entrada' && l.pago) return '';
        /* despesa miúda paga com o dinheiro da gaveta: é uma sangria com destino certo */
        const c = !x && l.tipo === 'Saída' && l.pago && l.caixa ? g.caixa(l.caixa) : null;
        return !c ? 'Contas a pagar e a receber são com um administrador.' : retira(u) ? '' : 'Pagar com o dinheiro da gaveta pede a senha de quem pode fazer sangria.';
      }
      case 'usuario.senha': return op.alvo === u.id && !(op.acesso || {}).trocar ? '' : 'Só um administrador dá senha nova a outra pessoa.';
      default: return 'Só um administrador pode fazer isso.';
    }
  }
  return { ADMIN: ADMIN, USUARIO: USUARIO, SEM: SEM, entra: entra, retira: retira, reais: reais, CAMPOS: CAMPOS, LISTAS: LISTAS, foto: foto, fotoLista: fotoLista, comparar: comparar, compararListas: compararListas, notar: notar, frase: frase, permitido: permitido };
})();
/* <<< comum */

  /* ---------------- escala ---------------- */

  /* Desde quando vale, horas na semana, folgas na semana e minutos por dia. A Emenda Constitucional 141, de 2026,
     trouxe duas folgas e 42 horas, que passam a 40 um ano depois. As 8h24 por dia são as 42 horas em cinco dias. */
  const JORNADA = [["", 44, 1, 480], ["2026-12-16", 42, 2, 504], ["2027-12-16", 40, 2, 480]];
  const jornada = (dia, config) => { const x = JORNADA.filter((y) => y[0] <= dia).pop(); return { horas: (config && config.horasSemana) || x[1], folgas: x[2], minutos: x[3] }; };
  const segundaDe = (d) => U.somaDias(dia(d), -((U.semana(d) + 6) % 7));
  /* Quem é dono não tem jornada para conferir */
  const ehDono = (u) => /^(don[oa]|s[óo]ci[oa]|propriet[áa]ri[oa])(?![a-zà-ú])/i.test(u.funcao || "");
  /* O dia de uma pessoa. "sem": ainda não há horário no cadastro. "mudou": foge do horário de costume. */
  const diaDaPessoa = (u, d) => {
    const antes = !!u.admissao && d < u.admissao, v = antes ? "" : COMUM.noDia(u, d), costume = COMUM.horarioEm(u, d);
    return { dia: d, v, t: COMUM.turno(v), mudou: !antes && !!(u.dias || {})[d], sem: antes || (!v && !(costume && costume.dias.some(Boolean))) };
  };
  const temEscala = (u) => (u.horarios || []).some((x) => x.dias.some(Boolean)) || Object.keys(u.dias || {}).length > 0;

  /* A semana de uma pessoa, de segunda a domingo, e o que vale a pena conferir nela. São avisos, e nunca proibições:
     acordo do sindicato muda parte disso, e quem decide é a padaria. */
  function semanaDaPessoa(u, segunda, config) {
    const dias = [0, 1, 2, 3, 4, 5, 6].map((k) => diaDaPessoa(u, U.somaDias(segunda, k))), trabalha = dias.filter((x) => x.t), avisos = [];
    const minutos = soma(trabalha, (x) => x.t.minutos), r = { dias, minutos, trabalha: trabalha.length, avisos };
    if (!trabalha.length || ehDono(u)) return r;
    const lei = jornada(dias[6].dia, config), por = (tipo, texto) => avisos.push({ tipo, texto }), nome = (x) => U.DIAS[U.semana(x.dia)].slice(0, 3);
    const onde = (l) => (l.length > 3 ? "em " + l.length + " dias" : U.juntar(l.map(nome)));
    if (minutos > lei.horas * 60) por("horas", COMUM.horas(minutos) + " na semana, e o limite é " + U.num(lei.horas) + "h");
    const folgas = 7 - trabalha.length;
    if (folgas < lei.folgas) por("folgas", (folgas ? "só uma folga" : "nenhuma folga") + " na semana, e " + (lei.folgas > 1 ? "são " + lei.folgas : "é uma"));
    let seguidos = 0, maior = 0, ate = "";
    for (let k = -13; k < 7; k++) { seguidos = (k < 0 ? diaDaPessoa(u, U.somaDias(segunda, k)) : dias[k]).t ? seguidos + 1 : 0; if (k >= 0 && seguidos > maior) { maior = seguidos; ate = dias[k].dia; } }
    if (maior > 6) por("seguidos", maior > 13 ? "mais de 13 dias seguidos de trabalho" : maior + " dias seguidos de trabalho, até " + U.dataCurta(ate));
    if (dias[6].t && [7, 14].every((n) => diaDaPessoa(u, U.somaDias(dias[6].dia, -n)).t)) por("domingo", "terceiro domingo seguido de trabalho");
    const perto = dias.filter((x, k) => { const y = k ? dias[k - 1] : diaDaPessoa(u, U.somaDias(segunda, -1)); return x.t && y.t && 1440 + x.t.entra - y.t.sai < 660; });
    if (perto.length) por("descanso", "menos de 11h de descanso antes do turno (" + onde(perto) + ")");
    const longo = trabalha.filter((x) => x.t.minutos > lei.minutos);
    if (longo.length) por("dia", "turno com mais de " + COMUM.horas(lei.minutos) + " de trabalho (" + onde(longo) + ")");
    const hora = trabalha.filter((x) => x.t.minutos > 360 && x.t.pausa < 60), quarto = trabalha.filter((x) => x.t.minutos > 240 && x.t.minutos <= 360 && x.t.pausa < 15);
    if (hora.length) por("intervalo", "intervalo menor que 1h em turno de mais de 6h (" + onde(hora) + ")");
    if (quarto.length) por("intervalo", "intervalo menor que 15 min em turno de mais de 4h (" + onde(quarto) + ")");
    return r;
  }

  P.regras = {
    ACESSO, COMUM, TIPOS, UNIDADES, TIPOS_FORMA, FORMAS_PADRAO, CATEGORIAS_PADRAO, CONFIG_PADRAO,
    margem, precoParaMargem, minimoDe, ratear, fechar, controleMargem, descontoMaximo, pagamento, pagamentoSinal, montarVenda, pagoCerto,
    gastoDaProducao, gastoDaVenda, custoDaReceita, custoMedio, mexeNoSaldo, estadoVazio, produtoVazio, clienteVazio, pessoaVazia, encomendaVazia, totalEncomenda, encomendado, vencendo, aplicar, validas, resumo, porDia, ranking, matriz, porHorario, previsao, juntos,
    dre, fluxo, agruparFluxo, jornada, segundaDe, ehDono, diaDaPessoa, temEscala, semanaDaPessoa, resumoCaixa: COMUM.resumoCaixa, situacaoEstoque, posicaoEstoque, perdasPorProduto, crc16, chavePix, pix,
  };
})((globalThis.Padaria = globalThis.Padaria || {}));
