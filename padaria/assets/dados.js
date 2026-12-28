/* Padaria: estado do aplicativo e as operações que o mudam.

   Sozinho, o aparelho aplica cada operação direto nos próprios dados.
   Ligado à planilha, o que aparece na tela é a última cópia recebida dela ("base") mais
   as operações que ainda estão na fila. Por isso dá para vender sem internet: quando ela
   volta, a fila é entregue, a planilha faz a conta oficial e a base é trocada. */
(function (P) {
  "use strict";
  const U = P.util, R = P.regras;
  const { r2, r3 } = U;
  const TABELAS = ["produtos", "financeiro", "caixas", "formas", "categorias", "config"];
  const MAPAS = { produtos: 1, financeiro: 1, caixas: 1 };
  const MEXE = { venda: "produtos", cancelar: "produtos", estoque: "produtos", produto: "produtos", "produto.excluir": "produtos",
    lancamento: "financeiro", "lancamento.excluir": "financeiro", caixa: "caixas", config: "config", formas: "formas", categorias: "categorias" };
  const HISTORICO = 400; // dias de vendas que cada aparelho guarda ao se ligar à planilha

  P.criarDados = function (bd, op) {
    op = op || {};
    const ouvintes = new Set();
    const relogio = op.relogio || (() => new Date());
    const hoje = () => U.dia(U.agora(relogio()));
    let vez = Promise.resolve();
    let ultima = 0;
    /* Duas operações nunca ficam no mesmo segundo: a contagem de estoque vale para o que veio
       antes dela, então a ordem precisa ser clara. Se o relógio for acertado, segue o relógio. */
    function agora() {
      let t = Math.floor(relogio().getTime() / 1000);
      if (t <= ultima && ultima - t < 30) t = ultima + 1;
      ultima = t;
      return U.agora(new Date(t * 1000));
    }
    let versao = 0;
    let base = {};
    const D = {
      est: R.estadoVazio(), aparelho: null, conexao: null, fila: [], problemas: [], marcas: {}, cursor: 0, aparelhos: [], exemplo: false, iniciado: false, temporario: !!bd.temporario,
      desvio: 0, // minutos que o relógio daqui está adiante (+) ou atrás (-) do da planilha
      HISTORICO,
    };

    /* ---------------- montar e guardar ---------------- */

    function deBase(b) {
      const e = R.estadoVazio();
      TABELAS.forEach((k) => {
        if (b[k] == null) return;
        if (MAPAS[k]) e[k] = new Map(b[k].map((x) => [x.id, x]));
        else if (k === "config") e.config = Object.assign({}, R.CONFIG_PADRAO, b.config);
        else if (b[k].length) e[k] = b[k];
      });
      return e;
    }
    function montar() {
      const e = deBase(base);
      D.fila.forEach((f) => { if (f.op.op !== "importar") R.aplicar(e, f.op); });
      D.est = e;
    }
    const tabela = (k) => (MAPAS[k] ? Array.from(D.est[k].values()) : D.est[k]);

    async function carregar() {
      const g = await bd.ler(TABELAS.concat(["aparelho", "conexao", "problemas", "marcas", "cursor", "aparelhos", "exemplo", "versao", "iniciado"]));
      base = {};
      TABELAS.forEach((k) => { base[k] = g[k]; });
      D.fila = (await bd.todos("fila")).sort((a, b) => a.n - b.n);
      D.aparelho = g.aparelho || null;
      D.conexao = g.conexao || null;
      D.problemas = g.problemas || [];
      D.marcas = g.marcas || {};
      D.cursor = g.cursor || 0;
      D.aparelhos = g.aparelhos || [];
      D.exemplo = !!g.exemplo;
      D.iniciado = !!g.iniciado;
      versao = g.versao || 0;
      montar();
    }

    /* Uma mudança por vez. No navegador, a trava vale entre as janelas abertas do aplicativo. */
    function emFila(f) {
      const rodar = async () => {
        const g = await bd.ler(["versao"]);
        if ((g.versao || 0) !== versao) await carregar(); // outra janela mudou algo
        return f();
      };
      const trava = op.trava || ((g) => g());
      const r = vez.then(() => trava(rodar));
      vez = r.catch(() => {});
      return r;
    }
    async function gravar(lote, oque) {
      lote.kv = Object.assign({}, lote.kv, { versao: versao + 1 });
      try {
        await bd.mudar(lote);
      } catch (e) {
        await carregar(); // o que estava na memória não vale mais que o disco
        throw e;
      }
      versao += 1;
      avisar(oque || {});
      if (op.canal) op.canal(versao);
    }
    const avisar = (oque) => ouvintes.forEach((f) => { try { f(oque); } catch (e) { console.error(e); } });
    D.ouvir = (f) => { ouvintes.add(f); return () => ouvintes.delete(f); };

    D.abrir = async () => {
      await carregar();
      if (!D.aparelho) {
        D.aparelho = { id: U.novoId("a"), nome: op.nomeAparelho || "Aparelho", letra: "A", contador: 0 };
        await bd.mudar({ kv: { aparelho: D.aparelho } });
      }
      return D;
    };
    /* outra janela avisou que mudou */
    D.recarregar = async (v) => { if (v == null || v !== versao) { await carregar(); avisar({ tudo: true }); } };

    /* ---------------- aplicar operações ---------------- */

    /* "ops" pode ser uma função, chamada quando já é a vez desta mudança */
    D.executar = (ops) => emFila(async () => {
      if (typeof ops === "function") ops = await ops();
      if (!ops.length) return ops;
      ops.forEach((o) => { o.id = o.id || U.novoId("o"); });
      const lote = { kv: {}, por: { vendas: [], movimentos: [], fila: [] } };
      const novas = new Map();
      try {
        for (const o of ops) {
          const d = R.aplicar(D.est, o);
          d.vendas.forEach((v) => novas.set(v.id, v));
          lote.por.movimentos.push.apply(lote.por.movimentos, d.movimentos);
          if (d.cancelar) {
            const v = novas.get(d.cancelar.id) || (await bd.um("vendas", d.cancelar.id));
            if (v) novas.set(v.id, Object.assign({}, v, { situacao: "cancelada", cancelada: d.cancelar.dados }));
          }
          if (o.op === "venda") lote.kv.aparelho = D.aparelho = Object.assign({}, D.aparelho, { contador: maiorNumero([o.venda], D.aparelho.letra, D.aparelho.contador) });
        }
      } catch (e) {
        montar();
        throw e;
      }
      lote.por.vendas = Array.from(novas.values());
      if (D.conexao) {
        let n = D.fila.length ? D.fila[D.fila.length - 1].n : 0;
        n = Math.max(n, D.ultimoN || 0);
        lote.por.fila = ops.map((o) => ({ n: ++n, op: o, t: 0 }));
        D.ultimoN = n;
        D.fila = D.fila.concat(lote.por.fila);
      } else {
        ops.forEach((o) => { const k = MEXE[o.op]; lote.kv[k] = base[k] = tabela(k); });
      }
      if (!D.iniciado) { D.iniciado = true; lote.kv.iniciado = true; }
      await gravar(lote, { ops, vendas: lote.por.vendas, movimentos: lote.por.movimentos });
      return ops;
    });

    /* ---------------- consultas ---------------- */
    D.vendas = (de, ate) => bd.periodo("vendas", de, ate);
    D.venda = (id) => bd.um("vendas", id);
    D.ultimasVendas = (n) => bd.ultimos("vendas", n);
    D.movimentos = (de, ate) => bd.periodo("movimentos", de, ate);
    D.ultimosMovimentos = (n) => bd.ultimos("movimentos", n);
    D.movimentosDe = (p) => bd.doProduto(p);
    D.contar = (loja) => bd.contar(loja);
    D.primeiraVenda = () => bd.primeiraData("vendas");
    /* preferências deste aparelho: não vão para a planilha */
    D.pref = async (chave) => (await bd.ler(["pref." + chave]))["pref." + chave];
    D.guardarPref = (chave, valor) => bd.mudar({ kv: { ["pref." + chave]: valor } });

    /* ---------------- vender ---------------- */

    D.caixaAberto = () => tabela("caixas").find((c) => !c.fechamento && c.aparelhoId === D.aparelho.id) || null;
    const maiorNumero = (vendas, letra, m) => vendas.reduce((x, v) => { const n = String(v.numero).split("-"); return n[0] === letra ? Math.max(x, +n[1] || 0) : x; }, m);
    const numero = () => D.aparelho.letra + "-" + String(D.aparelho.contador + 1).padStart(4, "0");

    /* d: itens, desconto, pagamentos, recebido, troco, cliente, liberada, operador */
    D.vender = async (d) => {
      const ops = await D.executar(() => {
        const caixa = D.caixaAberto();
        const v = R.montarVenda(Object.assign({}, d, { id: U.novoId("v"), numero: numero(), data: d.data || agora(), aparelho: D.aparelho.nome, caixa: caixa ? caixa.id : "" }));
        if (!v.itens.length) throw new Error("A venda está sem itens.");
        if (!R.pagoCerto(v)) throw new Error("O pagamento não fecha com o total da venda.");
        const lista = [{ op: "venda", venda: v }];
        v.pagamentos.filter((p) => p.tipo === "Fiado").forEach((p) => lista.push({ op: "lancamento", lancamento: {
          id: U.novoId("f"), tipo: "Entrada", categoria: "Fiado recebido", descricao: "Fiado de " + (p.cliente || v.cliente || "cliente") + ", venda " + v.numero,
          valor: p.valor, vencimento: p.recebe, pago: false, pagoEm: "", forma: "", obs: "", origem: "fiado:" + v.id, caixa: "",
        } }));
        return lista;
      });
      return ops[0].venda;
    };

    /* O nome da forma pode mudar nos ajustes. Quem diz que é dinheiro vivo é o tipo. */
    const emDinheiro = (nome) => nome === "Dinheiro" || D.est.formas.some((f) => f.nome === nome && f.tipo === "Dinheiro");

    /* O dinheiro de uma venda está na gaveta em que ela foi feita. Devolver por outra, com
       aquela ainda aberta, faria as duas fecharem erradas. */
    D.caixaDeOutro = (v) => {
      const c = v.caixa ? D.est.caixas.get(v.caixa) : null;
      return c && !c.fechamento && c.aparelhoId !== D.aparelho.id && v.pagamentos.some((p) => p.tipo === "Dinheiro" && p.valor > 0) ? c : null;
    };

    /* Cancelar devolve o estoque, tira o fiado em aberto e, quando o dinheiro saiu de um
       caixa que já fechou, registra a devolução na gaveta de agora. */
    D.cancelarVenda = (id, d) => D.executar(async () => {
      const v = await bd.um("vendas", id);
      if (!v) throw new Error("Não encontrei essa venda neste aparelho.");
      if (v.situacao === "cancelada") throw new Error("Essa venda já foi cancelada.");
      const outro = D.caixaDeOutro(v);
      if (outro) throw new Error("A venda foi paga em dinheiro no caixa de “" + outro.aparelho + "”, que está aberto. Cancele por lá, ou feche aquele caixa antes.");
      const quando = agora();
      const lista = [{ op: "cancelar", venda: v.id, itens: v.itens.map((i) => ({ p: i.p, qtd: i.qtd })), data: quando, motivo: (d && d.motivo) || "", operador: (d && d.operador) || "" }];
      const caixa = D.caixaAberto();
      const naGaveta = (valor, motivo) => {
        if (!caixa || !(valor > 0)) return;
        lista.push({ op: "caixa", caixa: Object.assign({}, caixa, { movs: (caixa.movs || []).concat({ tipo: "Sangria", valor: r2(valor), data: quando, motivo }) }) });
      };
      const dinheiro = U.soma(v.pagamentos.filter((p) => p.tipo === "Dinheiro"), (p) => p.valor);
      if (caixa && v.caixa !== caixa.id) naGaveta(dinheiro, "Devolução da venda " + v.numero);
      tabela("financeiro").filter((l) => l.origem === "fiado:" + v.id && l.tipo === "Entrada").forEach((l) => {
        if (!l.pago) lista.push({ op: "lancamento.excluir", alvo: l.id });
        else lista.push({ op: "lancamento", lancamento: { id: U.novoId("f"), tipo: "Saída", categoria: l.categoria, descricao: "Devolução do fiado da venda " + v.numero, valor: l.valor,
          vencimento: U.dia(quando), pago: true, pagoEm: U.dia(quando), forma: l.forma, obs: "", origem: l.origem, caixa: caixa && (l.caixa || emDinheiro(l.forma)) ? caixa.id : "" } });
      });
      return lista;
    });

    /* ---------------- produtos e estoque ---------------- */

    D.proximoCodigo = () => {
      let m = 0;
      D.est.produtos.forEach((p) => { if (/^\d{1,5}$/.test(p.codigo)) m = Math.max(m, +p.codigo); });
      return String(m + 1);
    };
    const CAMPOS = ["codigo", "nome", "descricao", "categoria", "tipo", "unidade", "preco", "custo", "margemMinima", "controla", "minimo", "barras", "ativo"];
    /* Só o que mudou vai para a planilha: quem está com a ficha aberta não desfaz o preço que outro acabou de mudar */
    D.salvarProduto = (id, campos, saldo) => D.executar(() => {
      const atual = id ? D.est.produtos.get(id) : null;
      const alvo = id || U.novoId("p");
      const muda = {};
      CAMPOS.forEach((k) => { if (k in campos && (!atual || atual[k] !== campos[k])) muda[k] = campos[k]; });
      if (!atual && !muda.codigo) muda.codigo = D.proximoCodigo();
      const lista = Object.keys(muda).length ? [{ op: "produto", alvo, campos: muda }] : [];
      const controla = "controla" in campos ? campos.controla : atual && atual.controla;
      if (controla && saldo != null && (!atual || !atual.controla || r3(saldo) !== r3(atual.estoque))) {
        lista.push({ op: "estoque", tipo: atual && atual.controla ? "Contagem" : "Saldo inicial", data: agora(), aparelho: D.aparelho.nome, operador: campos.operador || "", motivo: atual ? "Acerto na ficha do produto" : "",
          linhas: [{ id: U.novoId("m"), p: alvo, contado: r3(saldo) }] });
      }
      return lista;
    });
    D.excluirProduto = (id) => D.executar([{ op: "produto.excluir", alvo: id }]);

    /* d: tipo, linhas [{p, qtd|contado, custo, motivo}], fornecedor, motivo, operador, conta (só na compra) */
    D.movimentar = (d) => D.executar(() => {
      const lote = U.novoId("o"), quando = agora();
      const lista = [{ id: lote, op: "estoque", tipo: d.tipo, data: quando, aparelho: D.aparelho.nome, operador: d.operador || "", fornecedor: d.fornecedor || "", motivo: d.motivo || "",
        linhas: d.linhas.map((l) => Object.assign({}, l, { id: U.novoId("m") })) }];
      const c = d.conta;
      if (c && c.valor > 0) {
        const caixa = c.pago && c.doCaixa && emDinheiro(c.forma) ? D.caixaAberto() : null;
        lista.push({ op: "lancamento", lancamento: { id: U.novoId("f"), tipo: "Saída", categoria: "Fornecedores", descricao: "Compra" + (d.fornecedor ? " de " + d.fornecedor : ""), valor: r2(c.valor),
          vencimento: c.vencimento || U.dia(quando), pago: !!c.pago, pagoEm: c.pago ? U.dia(quando) : "", forma: c.pago ? c.forma || "" : "", obs: "", origem: "compra:" + lote, caixa: caixa ? caixa.id : "" } });
      }
      return lista;
    });

    /* ---------------- caixa e financeiro ---------------- */

    D.abrirCaixa = (fundo, operador) => D.executar(() => {
      if (D.caixaAberto()) throw new Error("O caixa deste aparelho já está aberto.");
      return [{ op: "caixa", caixa: { id: U.novoId("c"), aparelho: D.aparelho.nome, aparelhoId: D.aparelho.id, operador: operador || "", abertura: agora(), fundo: r2(fundo), movs: [], fechamento: "" } }];
    });
    const caixaVivo = (id) => { const c = D.est.caixas.get(id); if (!c || c.fechamento) throw new Error("Esse caixa já foi fechado."); return c; };
    D.mexerCaixa = (id, tipo, valor, motivo) => D.executar(() => {
      const c = caixaVivo(id);
      if ((c.movs || []).length >= 200) throw new Error("Este caixa já tem 200 sangrias e suprimentos. Feche e abra outro.");
      return [{ op: "caixa", caixa: Object.assign({}, c, { movs: (c.movs || []).concat({ tipo, valor: r2(valor), data: agora(), motivo: String(motivo || "").slice(0, 100) }) }) }];
    });
    D.resumoCaixa = async (c) => R.resumoCaixa(c, await bd.periodo("vendas", c.abertura, hoje()), tabela("financeiro"));
    D.fecharCaixa = (id, contado, obs) => D.executar(async () => {
      const c = caixaVivo(id);
      const r = await D.resumoCaixa(c);
      return [{ op: "caixa", caixa: Object.assign({}, c, { fechamento: agora(), contado: r2(contado), esperado: r.esperado, diferenca: r2(contado - r.esperado), obs: obs || "",
        resumo: { n: r.n, total: r.total, formas: r.formas, dinheiro: r.dinheiro, suprimentos: r.suprimentos, sangrias: r.sangrias, recebidos: r.recebidos, pagos: r.pagos, contas: r.contas.slice(0, 100) } }) }];
    });

    /* "vezes" repete a conta nos meses seguintes: aluguel, salário, parcela */
    D.lancar = (l, vezes) => D.executar(() => Array.from({ length: Math.max(1, vezes || 1) }, (_, k) => ({ op: "lancamento", lancamento: Object.assign(
      { categoria: "", descricao: "", forma: "", obs: "", origem: "", caixa: "" }, l,
      { id: l.id && !k ? l.id : U.novoId("f"), valor: r2(l.valor), vencimento: k ? U.somaMeses(l.vencimento, k) : l.vencimento, pago: k ? false : !!l.pago, pagoEm: k || !l.pago ? "" : l.pagoEm || l.vencimento }) })));
    D.quitar = (id, d) => D.executar(() => {
      const l = D.est.financeiro.get(id), caixa = d.doCaixa && emDinheiro(d.forma) ? D.caixaAberto() : null;
      if (!l) throw new Error("Essa conta não existe mais. Alguém deve ter excluído em outro aparelho.");
      if (l.pago) throw new Error("Essa conta já foi quitada em " + U.dataBR(l.pagoEm) + ".");
      return [{ op: "lancamento", lancamento: Object.assign({}, l, { pago: true, pagoEm: d.pagoEm || hoje(), forma: d.forma || "", caixa: caixa ? caixa.id : "" }) }];
    });
    /* Fiado pago aos poucos: o valor quita as contas mais antigas e divide a última */
    D.receberFiado = (ids, valor, d) => D.executar(() => {
      const caixa = d.doCaixa && emDinheiro(d.forma) ? D.caixaAberto() : null;
      const pago = { pago: true, pagoEm: d.pagoEm || hoje(), forma: d.forma || "", caixa: caixa ? caixa.id : "" };
      const abertas = ids.map((id) => D.est.financeiro.get(id)).filter((l) => l && !l.pago).sort((a, b) => (a.vencimento < b.vencimento ? -1 : a.vencimento > b.vencimento ? 1 : 0));
      let resta = Math.round(r2(valor) * 100);
      if (!(resta > 0)) throw new Error("Informe o valor recebido.");
      const lista = [];
      abertas.forEach((l) => {
        if (resta <= 0) return;
        const total = Math.round(l.valor * 100), parte = Math.min(resta, total);
        resta -= parte;
        if (parte === total) { lista.push({ op: "lancamento", lancamento: Object.assign({}, l, pago) }); return; }
        lista.push({ op: "lancamento", lancamento: Object.assign({}, l, pago, { id: U.novoId("f"), valor: parte / 100, obs: "Parte de " + U.dinheiro(l.valor) }) },
          { op: "lancamento", lancamento: Object.assign({}, l, { valor: (total - parte) / 100 }) });
      });
      if (resta > 0) throw new Error("O valor é maior que o fiado em aberto.");
      return lista;
    });
    D.excluirLancamento = (id) => D.executar([{ op: "lancamento.excluir", alvo: id }]);
    D.configurar = (campos) => D.executar([{ op: "config", campos }]);
    D.trocarLista = (qual, lista) => D.executar([{ op: qual, lista }]);

    /* ---------------- conversa com a planilha ---------------- */

    /* A tentativa é anotada antes de sair: se a resposta se perder, o reenvio avisa a
       planilha para conferir se já recebeu, e nada entra duas vezes. */
    D.prepararEnvio = (max) => emFila(async () => {
      const lote = [];
      let tamanho = 0;
      for (const f of D.fila) {
        tamanho += JSON.stringify(f.op).length;
        if (lote.length && (lote.length >= max || tamanho > 600000)) break;
        lote.push(f);
      }
      const ops = lote.map((f) => (f.t ? Object.assign({}, f.op, { reenvio: true }) : f.op));
      if (lote.length) {
        lote.forEach((f) => { f.t += 1; });
        await bd.mudar({ por: { fila: lote }, kv: { versao: versao + 1 } }); // outra janela relê a fila antes de usar
        versao += 1;
      }
      return ops;
    });

    D.receber = (r, con) => emFila(async () => {
      if (!D.conexao || D.conexao.url !== con.url || D.conexao.chave !== con.chave) return; // desligaram no meio
      const feitas = new Set(r.feitas), recusadas = new Map(r.recusadas.map((x) => [x.id, x.motivo]));
      const saem = D.fila.filter((f) => feitas.has(f.op.id) || recusadas.has(f.op.id));
      const lote = { kv: {}, por: { vendas: r.vendas, movimentos: r.movimentos }, tirar: { fila: saem.map((f) => f.n) } };
      saem.filter((f) => recusadas.has(f.op.id)).forEach((f) => { D.problemas = D.problemas.concat({ op: f.op, motivo: recusadas.get(f.op.id), data: U.agora(relogio()) }).slice(-50); lote.kv.problemas = D.problemas; });
      D.fila = D.fila.filter((f) => saem.indexOf(f) < 0);
      /* cancelamento que ainda está na fila não pode ser desfeito pela cópia antiga da venda */
      D.fila.forEach((f) => {
        if (f.op.op !== "cancelar") return;
        lote.por.vendas = lote.por.vendas.map((v) => (v.id === f.op.venda && v.situacao !== "cancelada" ? Object.assign({}, v, { situacao: "cancelada", cancelada: { data: f.op.data, motivo: f.op.motivo, operador: f.op.operador } }) : v));
      });
      Object.keys(r.tabelas).forEach((k) => {
        if (TABELAS.indexOf(k) < 0) return;
        base[k] = lote.kv[k] = r.tabelas[k].dados;
        D.marcas = Object.assign({}, D.marcas, { [k]: r.tabelas[k].marca });
        lote.kv.marcas = D.marcas;
      });
      if (r.cursor !== D.cursor) lote.kv.cursor = D.cursor = r.cursor;
      /* a letra vem da planilha; a contagem segue depois da maior venda já vista com ela */
      const eu = (r.aparelhos || []).find((a) => a.id === D.aparelho.id);
      const letra = eu ? eu.letra : D.aparelho.letra, nova = letra !== D.aparelho.letra;
      const contador = maiorNumero(nova ? (await bd.todos("vendas")).concat(r.vendas) : r.vendas, letra, nova ? 0 : D.aparelho.contador);
      if (nova || contador !== D.aparelho.contador) lote.kv.aparelho = D.aparelho = Object.assign({}, D.aparelho, { letra, contador });
      D.aparelhos = lote.kv.aparelhos = r.aparelhos || [];
      if (r.agora) D.desvio = Math.round((Date.parse(U.agora(relogio()) + "Z") - Date.parse(r.agora + "Z")) / 60000);
      D.conexao = lote.kv.conexao = Object.assign({}, D.conexao, { planilha: r.planilha, ultima: U.agora(relogio()) });
      montar();
      await gravar(lote, { remoto: true, vendas: r.vendas, movimentos: r.movimentos, tabelas: Object.keys(r.tabelas) });
    });

    /* Recomeça do zero, mantendo a identidade do aparelho */
    function limpo(kv) {
      base = {};
      Object.assign(D, { conexao: null, fila: [], problemas: [], marcas: {}, cursor: 0, aparelhos: [], exemplo: false, desvio: 0 });
      const lote = { limpar: ["vendas", "movimentos", "fila"], kv: { conexao: undefined, problemas: undefined, marcas: undefined, cursor: undefined, aparelhos: undefined, exemplo: undefined } };
      TABELAS.forEach((k) => { lote.kv[k] = undefined; });
      Object.assign(lote.kv, kv);
      return lote;
    }
    D.zerar = () => emFila(async () => {
      D.aparelho = Object.assign({}, D.aparelho, { letra: "A", contador: 0 });
      D.iniciado = false;
      const lote = limpo({ aparelho: D.aparelho, iniciado: undefined });
      montar();
      await gravar(lote, { tudo: true });
    });
    D.comecar = () => emFila(() => { D.iniciado = true; return gravar({ kv: { iniciado: true } }, { tudo: true }); });
    D.nomear = (nome) => emFila(() => { D.aparelho = Object.assign({}, D.aparelho, { nome }); return gravar({ kv: { aparelho: D.aparelho } }, { tudo: true }); });

    const pedacos = (lista, n) => Array.from({ length: Math.ceil(lista.length / n) }, (_, k) => lista.slice(k * n, (k + 1) * n));
    D.vazio = () => !D.est.produtos.size && !D.est.financeiro.size && !D.est.caixas.size;

    /* Liga o aparelho à planilha.
       enviar: a planilha está vazia e recebe tudo que já existe aqui.
       senão: o que existe aqui dá lugar ao que está na planilha. */
    D.ligar = (con, enviar) => emFila(async () => {
      const conexao = Object.assign({ desde: U.somaDias(hoje(), -HISTORICO) }, con);
      if (!enviar || D.exemplo) {
        const lote = limpo({ conexao, iniciado: true });
        D.conexao = conexao;
        D.iniciado = true;
        montar();
        return gravar(lote, { tudo: true });
      }
      const ops = [{ op: "importar", produtos: tabela("produtos"), financeiro: tabela("financeiro"), caixas: tabela("caixas"), formas: D.est.formas, categorias: D.est.categorias, config: D.est.config }];
      pedacos(await bd.todos("vendas"), 200).forEach((vendas) => ops.push({ op: "importar", vendas }));
      pedacos(await bd.todos("movimentos"), 500).forEach((movimentos) => ops.push({ op: "importar", movimentos }));
      let n = D.ultimoN || 0;
      const fila = ops.map((o) => ({ n: ++n, op: Object.assign({ id: U.novoId("o") }, o), t: 0 }));
      D.ultimoN = n;
      D.conexao = conexao;
      D.fila = fila;
      D.marcas = {};
      D.cursor = 0;
      montar();
      return gravar({ kv: { conexao, marcas: {}, cursor: 0 }, limpar: ["fila"], por: { fila } }, { tudo: true });
    });
    /* A mesma planilha com endereço ou chave novos: a fila e o histórico continuam */
    D.renovar = (con) => emFila(() => {
      D.conexao = Object.assign({}, D.conexao, { url: con.url, chave: con.chave });
      return gravar({ kv: { conexao: D.conexao } }, { tudo: true });
    });
    /* Desliga e continua com a cópia que está aqui */
    D.desligar = () => emFila(async () => {
      const kv = { conexao: undefined, marcas: undefined, cursor: undefined, aparelhos: undefined };
      TABELAS.forEach((k) => { kv[k] = base[k] = tabela(k); });
      Object.assign(D, { conexao: null, fila: [], marcas: {}, cursor: 0, aparelhos: [], desvio: 0 });
      await gravar({ kv, limpar: ["fila"] }, { tudo: true });
    });
    D.resolverProblema = (k, repetir) => emFila(async () => {
      const x = D.problemas[k];
      if (!x) return;
      D.problemas = D.problemas.filter((_, i) => i !== k);
      const lote = { kv: { problemas: D.problemas } };
      if (repetir && D.conexao) {
        const f = { n: Math.max(D.ultimoN || 0, D.fila.length ? D.fila[D.fila.length - 1].n : 0) + 1, op: x.op, t: 1 };
        D.ultimoN = f.n;
        D.fila = D.fila.concat(f);
        lote.por = { fila: [f] };
        montar();
      }
      await gravar(lote, { tudo: true });
    });

    /* ---------------- cópia de segurança e exemplo ---------------- */

    D.copia = async () => ({
      programa: "padaria", versao: 1, data: agora(), nome: D.est.config.nome,
      tabelas: Object.fromEntries(TABELAS.map((k) => [k, tabela(k)])), vendas: await bd.todos("vendas"), movimentos: await bd.todos("movimentos"),
    });
    D.restaurar = (c, exemplo) => emFila(async () => {
      if (!c || c.programa !== "padaria" || !c.tabelas || !Array.isArray(c.vendas)) throw new Error("Esse arquivo não é uma cópia da Padaria.");
      if (D.conexao) throw new Error("Desligue a planilha antes de restaurar uma cópia.");
      D.aparelho = Object.assign({}, D.aparelho, { contador: maiorNumero(c.vendas, D.aparelho.letra, exemplo || D.exemplo ? 0 : D.aparelho.contador) });
      const lote = limpo({ aparelho: D.aparelho, iniciado: true, exemplo: exemplo ? true : undefined });
      TABELAS.forEach((k) => { lote.kv[k] = base[k] = c.tabelas[k]; });
      lote.por = { vendas: c.vendas, movimentos: c.movimentos || [] };
      D.iniciado = true;
      D.exemplo = !!exemplo;
      montar();
      await gravar(lote, { tudo: true });
    });

    /* Em quantas vendas cada item saiu nos últimos 30 dias: ordena a tela de venda */
    D.procura = async () => {
      const n = new Map();
      R.validas(await D.vendas(U.somaDias(hoje(), -30), hoje())).forEach((v) => v.itens.forEach((i) => n.set(i.p, (n.get(i.p) || 0) + 1)));
      return n;
    };
    return D;
  };
})((globalThis.Padaria = globalThis.Padaria || {}));
