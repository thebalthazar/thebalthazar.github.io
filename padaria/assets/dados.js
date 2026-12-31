/* Padaria: estado do aplicativo e as operações que o mudam.

   Sozinho, o aparelho aplica cada operação direto nos próprios dados.
   Ligado à planilha, o que aparece na tela é a última cópia recebida dela ("base") mais
   as operações que ainda estão na fila. Por isso dá para vender sem internet: quando ela
   volta, a fila é entregue, a planilha faz a conta oficial e a base é trocada.

   Toda operação leva quem fez, a hora e a assinatura dessa pessoa. O perfil é conferido aqui,
   para responder na hora, e de novo na planilha, que é quem manda. */
(function (P) {
  "use strict";
  const U = P.util, R = P.regras, { ACESSO, COMUM } = R;
  const { r2, r3 } = U;
  const TABELAS = ["produtos", "financeiro", "caixas", "formas", "categorias", "config", "usuarios", "clientes", "encomendas"];
  const MAPAS = { produtos: 1, financeiro: 1, caixas: 1, usuarios: 1, clientes: 1, encomendas: 1 };
  const MEXE = { venda: ["produtos", "encomendas"], cancelar: ["produtos", "encomendas", "financeiro"], devolver: ["produtos", "financeiro"], estoque: ["produtos"], produto: ["produtos"], "produto.excluir": ["produtos"],
    lancamento: ["financeiro"], "lancamento.excluir": ["financeiro"], caixa: ["caixas"], "caixa.mov": ["caixas"], "caixa.fechar": ["caixas"], config: ["config"], formas: ["formas"], categorias: ["categorias"],
    usuario: ["usuarios"], escala: ["usuarios"], "usuario.senha": ["usuarios"], "usuario.chave": ["usuarios"], cliente: ["clientes"], "cliente.excluir": ["clientes"], encomenda: ["encomendas"] };
  const HISTORICO = 400; // dias de vendas que cada aparelho guarda ao se ligar à planilha
  const ENTREGUES = 90; // dias que uma encomenda encerrada ainda fica no aparelho; na planilha ela fica para sempre

  const falha = (codigo, mensagem) => Object.assign(new Error(mensagem), { codigo });
  const pegar = (x, campos) => { const r = {}; campos.forEach((k) => { if (x[k] !== undefined) r[k] = x[k]; }); return r; };
  const idNota = (id, k) => "r-" + id + (k ? "-" + k : ""); // o mesmo que a planilha dá

  /* Como estava antes, para o histórico sair certo mesmo se a gravação na planilha parar no meio e for refeita */
  function completar(o, g) {
    if (o.op === "produto" || o.op === "usuario" || o.op === "cliente" || o.op === "encomenda") {
      const x = g[o.op](o.alvo);
      if (x) o.de = pegar(x, [o.op === "encomenda" ? "numero" : "nome"].concat(Object.keys(o.campos))); else o.novo = true;
    } else if (o.op === "lancamento") {
      const l = o.lancamento, x = g.conta(l.id);
      if (x) o.de = pegar(x, ["descricao", "categoria", "tipo"].concat(ACESSO.CAMPOS.conta.map((c) => c[0]).filter((k) => x[k] !== l[k]))); else o.novo = true;
    } else if (o.op === "escala") {
      const dias = (g.usuario(o.alvo) || {}).dias || {};
      o.de = {};
      Object.keys(o.dias).forEach((d) => { o.de[d] = dias[d] || ""; });
    } else if (o.op === "produto.excluir") o.era = pegar(g.produto(o.alvo) || {}, ["nome", "preco"]);
    else if (o.op === "cliente.excluir") o.era = pegar(g.cliente(o.alvo) || {}, ["nome", "limite"]);
    else if (o.op === "lancamento.excluir") o.era = pegar(g.conta(o.alvo) || {}, ["descricao", "categoria", "tipo", "valor", "vencimento"]);
    else if (o.op === "config") o.de = pegar(g.config, Object.keys(o.campos).filter((k) => k !== "logo"));
    else if (o.op === "formas" || o.op === "categorias") o.de = g[o.op];
  }
  /* O nome de quem fez vai no próprio registro. A planilha escreve o mesmo, tirado da assinatura. */
  function nomear(o, eu, adm, g) {
    if (o.op === "venda") {
      Object.assign(o.venda, { quem: eu.id, operador: eu.nome });
      if (o.venda.liberada || o.venda.acimaDoLimite) o.venda.liberadaPor = (adm || eu).nome;
    } else if (o.op === "cancelar" || o.op === "devolver") {
      o.operador = eu.nome;
      if (adm) o[o.op === "cancelar" ? "liberadaPor" : "liberou"] = adm.nome;
    } else if (o.op === "encomenda") {
      if (!g.encomenda(o.alvo)) Object.assign(o.campos, { operador: eu.nome, quem: eu.id });
      if (o.campos.fim) o.campos.fim.quem = eu.nome;
    } else if (o.op === "estoque") o.operador = eu.nome;
    else if (o.op === "caixa") o.caixa.operador = eu.nome;
    else if (o.op === "caixa.mov") o.mov.por = eu.nome;
    else if (o.op === "caixa.fechar") o.fim.fechou = eu.nome;
  }
  /* Troca de senha recusada não se repete: a pessoa troca de novo. A chave não precisa ficar guardada. */
  const semChave = (o) => { if (o.op !== "usuario.senha") return o; const r = Object.assign({}, o); delete r.k; delete r.kr; return r; };
  /* Primeira chave e código de recuperação provam sozinhos quem é a pessoa */
  const sozinha = (o) => o.op === "usuario.chave" || (o.op === "usuario.senha" && !!o.kr);

  P.criarDados = function (bd, op) {
    op = op || {};
    const ouvintes = new Set();
    /* O relógio do aparelho, com o acerto que vem da planilha. Uns minutos de diferença são comuns e bastariam para trocar
       a ordem entre aparelhos: a venda de antes do fechamento pareceria ter sido feita depois dele. */
    const doAparelho = op.relogio || (() => new Date());
    const relogio = () => new Date(doAparelho().getTime() + ((D.conexao || {}).acerto || 0) * 1000);
    const parede = (d) => Date.parse(U.agora(d) + "Z") / 1000; // a hora que se lê no relógio, em segundos
    let partiu = 0; // quando o último pedido saiu, pelo relógio do aparelho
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
      desvio: 0, // minutos que o relógio daqui está adiante (+) ou atrás (-) do da planilha, quando é demais para acertar sozinho
      sessao: null, // quem está usando: { id, nome, perfil, k, prova }
      gaveta: "", // a gaveta de dinheiro que este aparelho usa, quando não é a dele: o nome dela é o do aparelho que a abriu primeiro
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
      const g = await bd.ler(TABELAS.concat(["aparelho", "conexao", "problemas", "marcas", "cursor", "aparelhos", "exemplo", "versao", "iniciado", "pref.gaveta"]));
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
      D.gaveta = g["pref.gaveta"] || "";
      versao = g.versao || 0;
      montar();
      conferirSessao();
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
    /* ---------------- quem está usando ---------------- */

    /* Entra quem tem a chave certa. acesso.js tira a chave da senha. */
    D.entrarComo = (id, k) => {
      const u = D.est.usuarios.get(id);
      if (!ACESSO.entra(u) || !u.acesso || P.senha.prova(k) !== u.acesso.prova) return false;
      D.sessao = { id, nome: u.nome, perfil: u.perfil, k, prova: u.acesso.prova };
      avisar({ sessao: true });
      return true;
    };
    D.sair = (motivo) => { if (D.sessao) { D.sessao = null; avisar({ sessao: true, motivo: motivo || "" }); } };
    /* Pessoa desligada ou senha trocada em outro lugar: a sessão daqui acaba na hora */
    function conferirSessao() {
      const s = D.sessao, u = s && D.est.usuarios.get(s.id);
      if (!s) return;
      const motivo = !u ? "Seu usuário não está mais na lista. Entre de novo." : !ACESSO.entra(u) ? "O acesso de " + u.nome + " foi desligado." : !u.acesso || u.acesso.prova !== s.prova ? "A senha de " + u.nome + " mudou. Entre de novo." : "";
      if (motivo) D.sair(motivo);
      else if (u.nome !== s.nome || u.perfil !== s.perfil) { D.sessao = Object.assign({}, s, { nome: u.nome, perfil: u.perfil }); avisar({ sessao: true }); }
    }
    const soAdministrador = (oque) => { if (D.est.usuarios.size && !D.exemplo && !(D.sessao && D.sessao.perfil === ACESSO.ADMIN)) throw falha("permissao", oque + " precisa de um administrador."); };
    D.administradores = () => tabela("usuarios").filter((u) => u.ativo && u.perfil === ACESSO.ADMIN);
    /* Ligado a uma planilha que ainda não respondeu: não dá para saber quem são os usuários */
    D.esperando = () => !!D.conexao && !D.conexao.ultima && !D.est.usuarios.size;

    /* outra janela avisou que mudou */
    D.recarregar = async (v) => { if (v == null || v !== versao) { await carregar(); avisar({ tudo: true }); } };

    /* ---------------- aplicar operações ---------------- */

    /* O que ACESSO consulta para decidir quem pode e para escrever o histórico */
    const olhar = (vendas) => ({
      produto: (id) => D.est.produtos.get(id), encomenda: (id) => D.est.encomendas.get(id), cliente: (id) => D.est.clientes.get(id), conta: (id) => D.est.financeiro.get(id), caixa: (id) => D.est.caixas.get(id), venda: (id) => vendas.get(id), usuario: (id) => D.est.usuarios.get(id),
      config: D.est.config, formas: D.est.formas, categorias: D.est.categorias, administradores: () => D.administradores().length,
    });
    /* A hora do registro. Não passa à frente de agora(): só repete o último segundo dado, se for o caso. */
    const momento = () => { const t = Math.floor(relogio().getTime() / 1000); return U.agora(new Date((t < ultima && ultima - t < 30 ? ultima : t) * 1000)); };
    const assinar = (quem, o) => ({ q: quem.id, s: P.senha.assinar(quem.k, JSON.stringify(o)) });
    /* Põe na fila de envio, assinado. O texto assinado é o próprio registro, que daqui em diante não muda mais. */
    function enfileirar(itens) {
      let n = Math.max(D.ultimoN || 0, D.fila.length ? D.fila[D.fila.length - 1].n : 0);
      const novos = itens.map((x) => Object.assign({ n: ++n, op: x.op, t: x.t || 0, notas: x.notas || 0 }, x.antes && { antes: x.antes }, x.quem && assinar(x.quem, x.op), x.adm && { a: assinar(x.adm, x.op) }));
      D.ultimoN = n;
      D.fila = D.fila.concat(novos);
      return novos;
    }

    /* "ops" pode ser uma função, chamada quando já é a vez desta mudança.
       liberou: o administrador que autorizou com a senha dele. como: quem assina, quando não é quem está usando o
       aparelho (a sangria sai no nome de quem digitou a senha) ou quando ainda não há sessão. */
    D.executar = (ops, liberou, como) => emFila(async () => {
      if (typeof ops === "function") ops = await ops();
      if (!ops.length) return ops;
      const quem = como || D.sessao, adm = liberou && liberou.k ? liberou : null;
      const lote = { kv: {}, por: { vendas: [], movimentos: [], alteracoes: [], fila: [] } }, envio = [];
      const vendas = new Map(), mudaram = new Set(), sessao = D.sessao;
      ops = ops.map((o) => Object.assign(JSON.parse(JSON.stringify(o)), { id: o.id || U.novoId("o"), em: momento() }, quem && { quem: quem.id })); // cópia: ninguém mexe no que já foi assinado
      /* a conta só tem o dia. A hora em que o dinheiro passou pela gaveta diz de que lado do fechamento ela está. */
      ops.forEach((o) => { if (o.op === "lancamento") o.lancamento.hora = o.lancamento.pago && o.lancamento.caixa ? o.lancamento.hora || o.em : ""; });
      ops.slice(1).forEach((o) => { o.com = ops[0].id; }); // o que vem junto só vale com o primeiro: venda recusada não deixa fiado para trás
      try {
        for (const o of ops) {
          const eu = quem ? D.est.usuarios.get(quem.id) || null : null, g = olhar(vendas);
          if (D.est.usuarios.size && !ACESSO.entra(eu) && !sozinha(o)) throw falha("entrar", "Entre com o seu usuário para continuar.");
          if ((o.op === "cancelar" || o.op === "devolver") && !vendas.has(o.venda)) vendas.set(o.venda, await bd.um("vendas", o.venda));
          completar(o, g);
          if (eu) nomear(o, eu, adm, g);
          const recusa = ACESSO.permitido(o, sozinha(o) ? null : eu, adm && D.est.usuarios.get(adm.id), g);
          if (recusa) throw falha("permissao", recusa);
          const notas = ACESSO.notar(o, g, !!adm), antes = o.op === "devolver" ? vendas.get(o.venda) : null;
          const d = R.aplicar(D.est, o);
          d.vendas.forEach((v) => { vendas.set(v.id, v); mudaram.add(v.id); });
          lote.por.movimentos.push.apply(lote.por.movimentos, d.movimentos);
          if (d.cancelar && vendas.get(d.cancelar.id)) {
            vendas.set(d.cancelar.id, Object.assign({}, vendas.get(d.cancelar.id), { situacao: "cancelada", cancelada: d.cancelar.dados }));
            mudaram.add(d.cancelar.id);
          }
          if (d.devolver) {
            const x = COMUM.devolver(vendas.get(o.venda), o);
            if (x.erro) throw new Error(x.erro);
            vendas.set(o.venda, x.venda);
            mudaram.add(o.venda);
          }
          if (o.op === "venda") lote.kv.aparelho = D.aparelho = Object.assign({}, D.aparelho, { contador: maiorNumero([o.venda], D.aparelho.letra, D.aparelho.contador) });
          if (o.op === "usuario.senha" && D.sessao && D.sessao.id === o.alvo && o.k) D.sessao = Object.assign({}, D.sessao, { k: o.k, prova: o.acesso.prova }); // o que vier depois já sai com a senha nova
          const autor = D.est.usuarios.get(o.quem);
          notas.forEach((x, k) => lote.por.alteracoes.push(Object.assign({ id: idNota(o.id, k), data: o.em, quem: autor ? autor.id : "", nome: autor ? autor.nome : "" }, x, { mudou: x.mudou.slice(0, 60), liberou: adm ? adm.nome : "", aparelho: D.aparelho.nome.slice(0, 40) })));
          envio.push({ op: o, quem: quem && { id: quem.id, k: quem.k }, adm, notas: notas.length, antes });
        }
      } catch (e) {
        montar();
        throw e;
      }
      lote.por.vendas = Array.from(mudaram, (id) => vendas.get(id));
      if (D.conexao) lote.por.fila = enfileirar(envio);
      else ops.forEach((o) => MEXE[o.op].forEach((k) => { lote.kv[k] = base[k] = tabela(k); }));
      if (!D.iniciado) { D.iniciado = true; lote.kv.iniciado = true; }
      try {
        await gravar(lote, { ops, vendas: lote.por.vendas, movimentos: lote.por.movimentos, alteracoes: lote.por.alteracoes, sessao: D.sessao !== sessao });
      } catch (e) {
        D.sessao = sessao;
        throw e;
      }
      conferirSessao();
      return ops;
    });
    /* A planilha só confere a assinatura de quem ela conhece. A chave de quem foi criado antes de este aparelho
       se ligar a ela vai na frente do que a pessoa fizer. */
    D.apresentar = async () => {
      const s = D.sessao, u = s && D.est.usuarios.get(s.id);
      if (!D.conexao || !u || u.temChave || s.apresentou) return;
      s.apresentou = true;
      await D.executar([{ op: "usuario.chave", alvo: s.id, k: s.k }]);
    };

    /* ---------------- consultas ---------------- */
    D.vendas = (de, ate) => bd.periodo("vendas", de, ate);
    D.venda = (id) => bd.um("vendas", id);
    D.ultimasVendas = (n) => bd.ultimos("vendas", n);
    D.movimentos = (de, ate) => bd.periodo("movimentos", de, ate);
    D.ultimosMovimentos = (n) => bd.ultimos("movimentos", n);
    D.movimentosDe = (p) => bd.doProduto(p);
    D.alteracoes = (de, ate) => bd.periodo("alteracoes", de, ate);
    D.alteracoesDe = (alvo) => bd.doAlvo(alvo);
    D.contar = (loja) => bd.contar(loja);
    D.primeiraVenda = () => bd.primeiraData("vendas");
    /* preferências deste aparelho: não vão para a planilha */
    D.pref = async (chave) => (await bd.ler(["pref." + chave]))["pref." + chave];
    D.guardarPref = (chave, valor) => bd.mudar({ kv: { ["pref." + chave]: valor } });

    /* ---------------- vender ---------------- */

    /* A gaveta de dinheiro em uso aqui é a deste aparelho ou, quando o balcão é um só, a de outro */
    D.gavetaDaqui = () => D.gaveta || D.aparelho.id;
    const destaGaveta = (c) => COMUM.gavetaDe(c) === D.gavetaDaqui();
    D.usarGaveta = (id) => emFila(() => { D.gaveta = id; return gravar({ kv: { "pref.gaveta": id } }, { tudo: true }); });
    D.caixasAbertos = () => tabela("caixas").filter((c) => !c.fechamento).sort((a, b) => (a.abertura < b.abertura ? -1 : 1));
    D.caixaAberto = () => { const l = D.caixasAbertos().filter(destaGaveta); return l.find((c) => c.aparelhoId === D.aparelho.id) || l[0] || null; };
    /* O último fechamento desta gaveta: diz quanto ficou nela */
    D.ultimoFechamento = () => tabela("caixas").filter((c) => c.fechamento && destaGaveta(c)).sort((a, b) => (a.fechamento < b.fechamento ? 1 : -1))[0] || null;
    D.quemRetira = () => tabela("usuarios").filter(ACESSO.retira);
    const maiorNumero = (vendas, letra, m) => vendas.reduce((x, v) => { const n = String(v.numero).split("-"); return n[0] === letra ? Math.max(x, +n[1] || 0) : x; }, m);
    const numero = () => D.aparelho.letra + "-" + String(D.aparelho.contador + 1).padStart(4, "0");

    /* "dona lucia" é a Dona Lúcia do cadastro: o registro leva o nome como está lá, e a planilha não fica com dois */
    const noCadastro = (nome) => { const k = COMUM.chaveNome(nome), c = k && tabela("clientes").find((x) => COMUM.chaveNome(x.nome) === k); return c ? c.nome : nome; };

    /* d: itens, desconto, pagamentos, recebido, troco, cliente, liberada, acimaDoLimite, encomenda */
    D.vender = async (d, liberou) => {
      const ops = await D.executar(() => {
        d = Object.assign({}, d, d.cliente && { cliente: noCadastro(d.cliente) }, d.pagamentos && { pagamentos: d.pagamentos.map((p) => (p.cliente ? Object.assign({}, p, { cliente: noCadastro(p.cliente) }) : p)) });
        const caixa = D.caixaAberto(), e = d.encomenda ? D.est.encomendas.get(d.encomenda) : null;
        if (d.encomenda && (!e || e.situacao !== "aberta")) throw new Error("Essa encomenda já foi " + (e && e.situacao === "cancelada" ? "cancelada" : "entregue") + ".");
        const v = R.montarVenda(Object.assign({}, d, { id: U.novoId("v"), numero: numero(), data: d.data || agora(), aparelho: D.aparelho.nome, caixa: caixa ? caixa.id : "", consumo: R.gastoDaVenda(d.itens, D.est.produtos) }));
        if (!v.itens.length) throw new Error("A venda está sem itens.");
        if (!R.pagoCerto(v)) throw new Error("O pagamento não fecha com o total da venda.");
        const lista = [{ op: "venda", venda: v }];
        v.pagamentos.filter((p) => p.tipo === "Fiado").forEach((p) => lista.push({ op: "lancamento", lancamento: {
          id: U.novoId("f"), tipo: "Entrada", categoria: "Fiado recebido", descricao: "Fiado de " + (p.cliente || v.cliente || "cliente") + ", venda " + v.numero,
          valor: p.valor, vencimento: p.recebe, pago: false, pagoEm: "", forma: "", obs: "", origem: "fiado:" + v.id, caixa: "",
        } }));
        return lista;
      }, liberou);
      return ops[0].venda;
    };

    /* O nome da forma pode mudar nos ajustes. Quem diz que é dinheiro vivo é o tipo. */
    const emDinheiro = (nome) => nome === "Dinheiro" || D.est.formas.some((f) => f.nome === nome && f.tipo === "Dinheiro");

    /* O dinheiro de uma venda está na gaveta em que ela foi feita. Devolver por outra, com
       aquela ainda aberta, faria as duas fecharem erradas. */
    D.caixaDeOutro = (v) => {
      const c = v.caixa ? D.est.caixas.get(v.caixa) : null;
      return c && !c.fechamento && c !== D.caixaAberto() && v.pagamentos.some((p) => p.tipo === "Dinheiro" && p.valor > 0) ? c : null;
    };

    /* Dinheiro devolvido de uma venda feita em outro caixa, que já fechou, sai da gaveta de agora */
    function daGaveta(lista, v, pagos, quando) {
      const caixa = D.caixaAberto(), valor = r2(U.soma(pagos.filter((p) => p.tipo === "Dinheiro"), (p) => p.valor));
      if (!caixa || v.caixa === caixa.id || !(valor > 0)) return;
      lista.push({ op: "caixa.mov", alvo: caixa.id, mov: { id: U.novoId("g"), tipo: "Sangria", valor, data: quando, motivo: "Devolução da venda " + v.numero } });
    }

    /* Cancelar devolve o estoque, tira o fiado em aberto e, quando o dinheiro saiu de um
       caixa que já fechou, registra a devolução na gaveta de agora. */
    D.cancelarVenda = (id, d, liberou) => D.executar(async () => {
      const v = await bd.um("vendas", id);
      if (!v) throw new Error("Não encontrei essa venda neste aparelho.");
      if (v.situacao === "cancelada") throw new Error("Essa venda já foi cancelada.");
      const outro = D.caixaDeOutro(v);
      if (outro) throw new Error("A venda foi paga em dinheiro no caixa de “" + outro.aparelho + "”, que está aberto. Cancele por lá, ou feche aquele caixa antes.");
      const quando = agora();
      const lista = [Object.assign({ op: "cancelar", venda: v.id, itens: v.itens.map((i) => ({ p: i.p, qtd: i.qtd })), data: quando, motivo: (d && d.motivo) || "", operador: (d && d.operador) || "" }, v.consumo && { consumo: v.consumo }, v.encomenda && { encomenda: v.encomenda })];
      const caixa = D.caixaAberto();
      daGaveta(lista, v, v.pagamentos, quando);
      /* o fiado em aberto acaba com o próprio cancelamento; o que a pessoa já pagou volta para ela, menos o que já tinha voltado */
      const contas = tabela("financeiro").filter((l) => l.origem === "fiado:" + v.id);
      let voltou = U.soma(contas.filter((l) => l.tipo !== "Entrada"), (l) => l.valor);
      contas.filter((l) => l.tipo === "Entrada" && l.pago).forEach((l) => {
        const valor = r2(Math.max(0, l.valor - voltou));
        voltou = r2(Math.max(0, voltou - l.valor));
        if (valor > 0) lista.push({ op: "lancamento", lancamento: { id: U.novoId("f"), tipo: "Saída", categoria: l.categoria, descricao: "Devolução do fiado da venda " + v.numero, valor,
          vencimento: U.dia(quando), pago: true, pagoEm: U.dia(quando), forma: l.forma, obs: "", origem: l.origem, caixa: caixa && (l.caixa || emDinheiro(l.forma)) ? caixa.id : "" } });
      });
      return lista;
    }, liberou);

    /* Só uma parte volta: a venda continua valendo pelo resto. "destino" diz se o produto volta para a prateleira
       ou vai para o descarte, que conta como perda. d: { itens: [{ k, p, qtd }], forma, destino, motivo } */
    D.devolver = (id, d, liberou) => D.executar(async () => {
      const v = await bd.um("vendas", id), quando = agora(), op = U.novoId("o");
      if (!v) throw new Error("Não encontrei essa venda neste aparelho.");
      const x = COMUM.devolver(v, { id: op, data: quando, itens: d.itens, forma: d.forma });
      if (x.erro) throw new Error(x.erro);
      const outro = x.tirou.some((p) => p.tipo === "Dinheiro") ? D.caixaDeOutro(v) : null;
      if (outro) throw new Error("A venda foi paga em dinheiro no caixa de “" + outro.aparelho + "”, que está aberto. Faça a devolução por lá, ou feche aquele caixa antes.");
      const lista = [{ id: op, op: "devolver", venda: v.id, itens: d.itens.map((i) => ({ k: i.k, p: i.p, qtd: r3(i.qtd) })), forma: d.forma || "", destino: d.destino === "perda" ? "perda" : "estoque", data: quando, motivo: d.motivo || "", operador: "", fiado: x.fiado }];
      daGaveta(lista, v, x.tirou, quando);
      /* a conta em aberto diminui com a própria devolução; o que a pessoa já tinha pago volta para ela */
      const contas = tabela("financeiro"), caixa = D.caixaAberto(), volta = COMUM.abater(contas, v.id, x.fiado).falta;
      const quitada = contas.find((l) => l.origem === "fiado:" + v.id && l.tipo === "Entrada" && l.pago);
      if (volta > 0 && quitada) lista.push({ op: "lancamento", lancamento: { id: U.novoId("f"), tipo: "Saída", categoria: quitada.categoria, descricao: "Devolução do fiado da venda " + v.numero, valor: volta,
        vencimento: U.dia(quando), pago: true, pagoEm: U.dia(quando), forma: quitada.forma, obs: "", origem: quitada.origem, caixa: caixa && (quitada.caixa || emDinheiro(quitada.forma)) ? caixa.id : "" } });
      if (d.destino === "perda") {
        const linhas = x.itens.filter((i) => D.est.produtos.has(i.p)).map((i) => ({ id: U.novoId("m"), p: i.p, qtd: i.qtd }));
        if (linhas.length) lista.push({ op: "estoque", tipo: "Perda", data: agora(), aparelho: D.aparelho.nome, operador: "", motivo: "Devolução do cliente", linhas });
      }
      return lista;
    }, liberou);

    /* ---------------- encomendas ---------------- */

    const numeroEncomenda = () => {
      let m = 0;
      D.est.encomendas.forEach((e) => { const n = String(e.numero).split("-"); if (n[0] === "E" + D.aparelho.letra) m = Math.max(m, +n[1] || 0); });
      return "E" + D.aparelho.letra + "-" + String(m + 1).padStart(3, "0");
    };
    const itemDeEncomenda = (i) => Object.assign({ p: i.p, codigo: i.codigo || "", nome: i.nome, un: i.un, cat: i.cat || "", qtd: r3(i.qtd), preco: r2(i.preco), custo: i.custo == null ? null : i.custo }, i.cheio > i.preco && { cheio: r2(i.cheio) });
    /* d: { cliente, telefone, itens, entrega, obs } e, só na criação, sinal: { valor, forma } */
    D.salvarEncomenda = async (id, d, liberou) => {
      const alvo = id || U.novoId("e");
      await D.executar(() => {
        const e = id ? D.est.encomendas.get(id) : null, itens = d.itens.map(itemDeEncomenda), quando = agora();
        if (id && !e) throw new Error("Essa encomenda não existe mais.");
        if (!itens.length) throw new Error("A encomenda está sem itens.");
        const novo = { cliente: noCadastro(String(d.cliente || "").trim()), telefone: String(d.telefone || "").trim(), itens, total: R.totalEncomenda(itens), entrega: d.entrega, obs: String(d.obs || "").trim() };
        if (e) {
          const muda = {};
          Object.keys(novo).forEach((k) => { if (JSON.stringify(novo[k]) !== JSON.stringify(e[k])) muda[k] = novo[k]; });
          if (e.sinal && novo.total < e.sinal.valor) throw new Error("O total ficou menor que o sinal já pago. Cancele a encomenda e faça outra.");
          return Object.keys(muda).length ? [{ op: "encomenda", alvo, campos: muda }] : [];
        }
        const s = d.sinal && d.sinal.valor > 0 ? { valor: r2(d.sinal.valor), forma: d.sinal.forma, conta: U.novoId("f") } : null, caixa = s && emDinheiro(s.forma) ? D.caixaAberto() : null;
        if (s && s.valor > novo.total) throw new Error("O sinal passa do total da encomenda.");
        const campos = Object.assign(novo, { numero: numeroEncomenda(), criada: quando, sinal: s, aparelho: D.aparelho.nome });
        return [{ op: "encomenda", alvo, campos }].concat(s ? { op: "lancamento", lancamento: { id: s.conta, tipo: "Entrada", categoria: "Sinal de encomenda", descricao: "Sinal da encomenda " + campos.numero + ", " + novo.cliente, valor: s.valor,
          vencimento: U.dia(quando), pago: true, pagoEm: U.dia(quando), forma: s.forma, obs: "", origem: "encomenda:" + alvo, caixa: caixa ? caixa.id : "" } } : []);
      }, liberou);
      return D.est.encomendas.get(alvo);
    };
    /* d: { motivo, sinal: "devolve" | "fica", forma }. O sinal que fica vira receita no dia do cancelamento. */
    D.cancelarEncomenda = (id, d, liberou) => D.executar(() => {
      const e = D.est.encomendas.get(id), quando = agora();
      if (!e) throw new Error("Essa encomenda não existe mais.");
      const lista = [{ op: "encomenda", alvo: id, campos: { situacao: "cancelada", fim: { data: quando, quem: "", motivo: d.motivo || "", sinal: e.sinal ? d.sinal : "" } } }];
      if (!e.sinal) return lista;
      const l = D.est.financeiro.get(e.sinal.conta), caixa = emDinheiro(d.forma) ? D.caixaAberto() : null;
      if (d.sinal === "fica") { if (l) lista.push({ op: "lancamento", lancamento: Object.assign({}, l, { categoria: "Outras receitas", origem: "", vencimento: U.dia(quando), obs: "Encomenda cancelada: o sinal ficou" }) }); }
      else lista.push({ op: "lancamento", lancamento: { id: U.novoId("f"), tipo: "Saída", categoria: "Sinal de encomenda", descricao: "Devolução do sinal da encomenda " + e.numero + ", " + e.cliente, valor: e.sinal.valor,
        vencimento: U.dia(quando), pago: true, pagoEm: U.dia(quando), forma: d.forma || "", obs: "", origem: "encomenda:" + id, caixa: caixa ? caixa.id : "" } });
      return lista;
    }, liberou);

    /* ---------------- clientes e limite de fiado ---------------- */

    D.salvarCliente = (id, campos) => D.executar(() => {
      const atual = id ? D.est.clientes.get(id) : null, muda = {}, nome = String(campos.nome == null ? (atual || {}).nome || "" : campos.nome).trim();
      if (!nome) throw new Error("Informe o nome.");
      if (tabela("clientes").some((c) => c.id !== id && COMUM.chaveNome(c.nome) === COMUM.chaveNome(nome))) throw new Error("Já existe um cliente com esse nome.");
      const novo = Object.assign({}, campos, { nome });
      Object.keys(novo).forEach((k) => { if (!atual || atual[k] !== novo[k]) muda[k] = novo[k]; });
      return Object.keys(muda).length ? [{ op: "cliente", alvo: id || U.novoId("k"), campos: muda }] : [];
    });
    D.excluirCliente = (id) => D.executar([{ op: "cliente.excluir", alvo: id }]);
    /* { deve, limite }: quanto a pessoa deve agora e até quanto pode dever (null: sem limite) */
    D.fiadoDe = (nome) => ({ deve: COMUM.devendo(tabela("financeiro"), nome), limite: COMUM.limiteDe(tabela("clientes"), D.est.config, nome) });

    /* ---------------- produtos e estoque ---------------- */

    D.proximoCodigo = () => {
      let m = 0;
      D.est.produtos.forEach((p) => { if (/^\d{1,5}$/.test(p.codigo)) m = Math.max(m, +p.codigo); });
      return String(m + 1);
    };
    const CAMPOS = ["codigo", "nome", "descricao", "categoria", "tipo", "unidade", "preco", "custo", "margemMinima", "controla", "minimo", "perguntar", "barras", "ativo", "promoPreco", "promoDe", "promoAte", "validade", "receita"];
    /* Só o que mudou vai para a planilha: quem está com a ficha aberta não desfaz o preço que outro acabou de mudar */
    D.salvarProduto = (id, campos, saldo) => D.executar(() => {
      const atual = id && D.est.produtos.has(id) ? Object.assign(R.produtoVazio(id), D.est.produtos.get(id)) : null; // produto antigo pode não ter os campos novos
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
    D.movimentar = (d, liberou) => D.executar(() => {
      const lote = U.novoId("o"), quando = agora(), produz = d.tipo === "Produção";
      const validade = (l) => { const p = D.est.produtos.get(l.p); return produz && p && p.validade != null ? { vence: U.somaDias(quando, p.validade) } : null; };
      const lista = [{ id: lote, op: "estoque", tipo: d.tipo, data: quando, aparelho: D.aparelho.nome, operador: d.operador || "", fornecedor: d.fornecedor || "", motivo: d.motivo || "",
        linhas: d.linhas.map((l) => Object.assign({}, l, validade(l), { id: U.novoId("m") })) }];
      const usa = produz ? R.gastoDaProducao(d.linhas, D.est.produtos) : [];
      if (usa.length) lista[0].consumo = usa.map((x) => Object.assign({ id: U.novoId("m") }, x));
      const c = d.conta;
      if (c && c.valor > 0) {
        const caixa = c.pago && c.doCaixa && emDinheiro(c.forma) ? D.caixaAberto() : null;
        lista.push({ op: "lancamento", lancamento: { id: U.novoId("f"), tipo: "Saída", categoria: "Fornecedores", descricao: "Compra" + (d.fornecedor ? " de " + d.fornecedor : ""), valor: r2(c.valor),
          vencimento: c.vencimento || U.dia(quando), pago: !!c.pago, pagoEm: c.pago ? U.dia(quando) : "", forma: c.pago ? c.forma || "" : "", obs: "", origem: "compra:" + lote, caixa: caixa ? caixa.id : "" } });
      }
      return lista;
    }, liberou);

    /* ---------------- caixa e financeiro ---------------- */

    /* "havia" é o que ficou na gaveta no último fechamento. Se a contagem de agora não bate com ele, o histórico mostra. */
    D.abrirCaixa = (fundo) => D.executar(() => {
      if (D.caixaAberto()) throw new Error("O caixa já está aberto.");
      const antes = D.ultimoFechamento();
      return [{ op: "caixa", caixa: Object.assign({ id: U.novoId("c"), aparelho: D.aparelho.nome, aparelhoId: D.aparelho.id, gaveta: D.gavetaDaqui(), operador: "", abertura: agora(), fundo: r2(fundo), movs: [], fechamento: "" }, antes && { havia: COMUM.naGaveta(antes) }) }];
    });
    const caixaVivo = (id) => { const c = D.est.caixas.get(id); if (!c || c.fechamento) throw new Error("Esse caixa já foi fechado."); return c; };
    /* como: quem digitou a senha da sangria. Quando não é quem está usando o aparelho, os dois nomes ficam registrados.
       Depois de fechado, ainda dá para levar o que ficou na gaveta, até alguém abrir o caixa seguinte. */
    D.mexerCaixa = (id, tipo, valor, motivo, como) => D.executar(() => {
      const c = D.est.caixas.get(id), s = D.sessao;
      if (!c || (c.fechamento && (c !== D.ultimoFechamento() || D.caixaAberto()))) throw new Error("Esse caixa já foi fechado.");
      if ((c.movs || []).length >= 200) throw new Error("Este caixa já tem 200 sangrias e suprimentos. Feche e abra outro.");
      return [{ op: "caixa.mov", alvo: id, mov: Object.assign({ id: U.novoId("g"), tipo, valor: r2(valor), data: agora(), motivo: String(motivo || "").slice(0, 100) }, como && s && s.id !== como.id && { acesso: s.nome }) }];
    }, null, como);
    D.resumoCaixa = async (c) => COMUM.resumoCaixa(c, await bd.periodo("vendas", c.abertura, hoje()), tabela("financeiro"));
    D.fecharCaixa = (id, contado, obs) => D.executar(async () => {
      const r = await D.resumoCaixa(caixaVivo(id));
      return [{ op: "caixa.fechar", alvo: id, fim: Object.assign({ fechamento: agora(), obs: obs || "" }, COMUM.fimDoCaixa(r, contado)) }];
    });

    /* "vezes" repete a conta nos meses seguintes: aluguel, salário, parcela */
    D.lancar = (l, vezes, como) => D.executar(() => Array.from({ length: Math.max(1, vezes || 1) }, (_, k) => ({ op: "lancamento", lancamento: Object.assign(
      { categoria: "", descricao: "", forma: "", obs: "", origem: "", caixa: "" }, l,
      { id: l.id && !k ? l.id : U.novoId("f"), valor: r2(l.valor), vencimento: k ? U.somaMeses(l.vencimento, k) : l.vencimento, pago: k ? false : !!l.pago, pagoEm: k || !l.pago ? "" : l.pagoEm || l.vencimento }) })), null, como);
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
    /* dias: { "aaaa-mm-dd": "Folga", um turno, ou "" para voltar ao horário de costume } */
    D.escalar = (pessoa, dias) => D.executar(() => {
      const u = D.est.usuarios.get(pessoa), muda = {};
      if (!u) throw new Error("Essa pessoa não está mais na lista.");
      Object.keys(dias).forEach((d) => { if ((dias[d] || "") !== ((u.dias || {})[d] || "")) muda[d] = dias[d] || ""; });
      return Object.keys(muda).length ? [{ op: "escala", alvo: pessoa, dias: muda }] : [];
    });
    D.excluirLancamento = (id) => D.executar([{ op: "lancamento.excluir", alvo: id }]);
    /* Aqui também só vai o que mudou. Registro que não muda nada não sai daqui: ele não apareceria no
       histórico, e é pelo histórico que a planilha sabe o que já foi feito. */
    D.configurar = (campos) => D.executar(() => {
      const muda = {};
      Object.keys(campos).forEach((k) => { if (campos[k] !== D.est.config[k]) muda[k] = campos[k]; });
      return Object.keys(muda).length ? [{ op: "config", campos: muda }] : [];
    });
    D.trocarLista = (qual, lista) => D.executar(() => (ACESSO.compararListas(ACESSO.fotoLista(qual, D.est[qual]), ACESSO.fotoLista(qual, lista)).length ? [{ op: qual, lista }] : []));

    /* ---------------- conversa com a planilha ---------------- */

    /* A planilha leu a hora entre a saída e a chegada do pedido. Se ela não cabe aí, o relógio daqui está errado, e passa a
       ser somado o mínimo que a faz caber. De 5 minutos para cima pode ser fuso ou data: não se corrige, e a tela avisa. */
    function acertarRelogio(hora) {
      const dela = Date.parse(hora + "Z") / 1000, chegou = parede(doAparelho());
      const x = Math.min(Math.max(D.conexao.acerto || 0, dela - chegou), dela - Math.min(partiu, chegou)), pouco = Math.abs(x) < 300;
      D.desvio = pouco ? 0 : Math.round(-x / 60);
      D.conexao = Object.assign({}, D.conexao, { acerto: pouco ? x : 0 });
    }
    /* O que este aparelho já viu aconteceu antes do que ele registrar a seguir, mesmo que tenha sido no mesmo segundo */
    function ver(horas) {
      const d = relogio(), aqui = parede(d);
      horas.forEach((x) => { const falta = x ? Date.parse(x + "Z") / 1000 - aqui : NaN; if (falta < 30) ultima = Math.max(ultima, Math.floor(d.getTime() / 1000) + falta); });
    }
    const horasDaVenda = (v) => [v.data, (v.cancelada || {}).data].concat((v.devolvidos || []).map((x) => x.data));
    const horasDoCaixa = (c) => [c.abertura, c.fechamento].concat((c.movs || []).map((x) => x.data));

    /* A tentativa é anotada antes de sair: se a resposta se perder, o reenvio avisa a
       planilha para conferir se já recebeu, e nada entra duas vezes. */
    D.prepararEnvio = (max) => emFila(async () => {
      const lote = [], ops = [];
      let tamanho = 0;
      for (const f of D.fila) {
        const texto = JSON.stringify(f.op);
        tamanho += texto.length;
        if (lote.length && (lote.length >= max || tamanho > 600000)) break;
        lote.push(f);
        /* sem usuário nenhum ainda, o registro vai sem assinatura */
        ops.push(Object.assign(f.s || f.a ? { id: f.op.id, t: texto, q: f.q, s: f.s, a: f.a } : Object.assign({}, f.op), f.t && { reenvio: true }));
      }
      if (lote.length) {
        lote.forEach((f) => { f.t += 1; });
        await bd.mudar({ por: { fila: lote }, kv: { versao: versao + 1 } }); // outra janela relê a fila antes de usar
        versao += 1;
      }
      partiu = parede(doAparelho());
      return ops;
    });

    D.receber = (r, con) => emFila(async () => {
      if (!D.conexao || D.conexao.url !== con.url || D.conexao.chave !== con.chave) return; // desligaram no meio
      const feitas = new Set(r.feitas), recusadas = new Map(r.recusadas.map((x) => [x.id, x.motivo]));
      const caiu = (f) => recusadas.has(f.op.id) || (!!f.op.com && !feitas.has(f.op.id) && (recusadas.has(f.op.com) || D.problemas.some((p) => p.op.id === f.op.com)));
      const saem = D.fila.filter((f) => feitas.has(f.op.id) || caiu(f));
      const lote = { kv: {}, por: { vendas: r.vendas, movimentos: r.movimentos, alteracoes: r.alteracoes || [] }, tirar: { fila: saem.map((f) => f.n), alteracoes: [] } };
      saem.filter(caiu).forEach((f) => {
        const chefe = f.op.com ? D.problemas.find((p) => p.op.id === f.op.com) : null; // quem acompanhava um registro recusado espera a mesma decisão
        if (chefe) D.problemas = D.problemas.map((p) => (p === chefe ? Object.assign({}, p, { junto: (p.junto || []).concat(f.op) }) : p));
        else if (f.op.op !== "usuario.chave") D.problemas = D.problemas.concat(Object.assign({ op: semChave(f.op), motivo: recusadas.get(f.op.id), data: U.agora(relogio()) }, f.antes && { antes: f.antes })).slice(-50);
        lote.kv.problemas = D.problemas;
        for (let k = 0; k < (f.notas || 0); k++) lote.tirar.alteracoes.push(idNota(f.op.id, k)); // não aconteceu, então não fica no histórico
      });
      D.fila = D.fila.filter((f) => saem.indexOf(f) < 0);
      /* cancelamento ou devolução que ainda está na fila não pode ser desfeito pela cópia antiga da venda */
      D.fila.forEach((f) => {
        if (f.op.op === "devolver") lote.por.vendas = lote.por.vendas.map((v) => (v.id === f.op.venda ? COMUM.devolver(v, f.op).venda || v : v));
        if (f.op.op !== "cancelar") return;
        lote.por.vendas = lote.por.vendas.map((v) => (v.id === f.op.venda && v.situacao !== "cancelada" ? Object.assign({}, v, { situacao: "cancelada", cancelada: Object.assign({ data: f.op.data, motivo: f.op.motivo, operador: f.op.operador }, f.op.liberadaPor && { liberou: f.op.liberadaPor }) }) : v));
      });
      Object.keys(r.tabelas).forEach((k) => {
        if (TABELAS.indexOf(k) < 0) return;
        base[k] = lote.kv[k] = r.tabelas[k].dados;
        D.marcas = Object.assign({}, D.marcas, { [k]: r.tabelas[k].marca });
        lote.kv.marcas = D.marcas;
      });
      if ((r.encomendas || []).length) { // chegam uma a uma, como as vendas, e se juntam às que já estão aqui
        const m = new Map((base.encomendas || []).map((e) => [e.id, e])), corte = U.somaDias(hoje(), -ENTREGUES);
        r.encomendas.forEach((e) => m.set(e.id, e));
        base.encomendas = lote.kv.encomendas = Array.from(m.values()).filter((e) => e.situacao === "aberta" || U.dia((e.fim || {}).data || e.entrega) >= corte);
      }
      if (r.cursor !== D.cursor) lote.kv.cursor = D.cursor = r.cursor;
      /* a letra vem da planilha; a contagem segue depois da maior venda já vista com ela */
      const eu = (r.aparelhos || []).find((a) => a.id === D.aparelho.id);
      const letra = eu ? eu.letra : D.aparelho.letra, nova = letra !== D.aparelho.letra;
      const contador = maiorNumero(nova ? (await bd.todos("vendas")).concat(r.vendas) : r.vendas, letra, nova ? 0 : D.aparelho.contador);
      if (nova || contador !== D.aparelho.contador) lote.kv.aparelho = D.aparelho = Object.assign({}, D.aparelho, { letra, contador });
      D.aparelhos = lote.kv.aparelhos = r.aparelhos || [];
      if (r.agora) acertarRelogio(r.agora);
      const vieram = (k) => (r.tabelas[k] || { dados: [] }).dados;
      ver([r.agora].concat(vieram("produtos").map((p) => p.contado), ...vieram("caixas").map(horasDoCaixa), ...r.vendas.map(horasDaVenda)));
      D.conexao = lote.kv.conexao = Object.assign({}, D.conexao, { planilha: r.planilha, ultima: U.agora(relogio()) });
      montar();
      await gravar(lote, { remoto: true, vendas: r.vendas, movimentos: r.movimentos, alteracoes: lote.por.alteracoes, tabelas: Object.keys(r.tabelas).concat((r.encomendas || []).length ? "encomendas" : []) });
      conferirSessao();
    });

    /* Recomeça do zero, mantendo a identidade do aparelho */
    function limpo(kv) {
      base = {};
      Object.assign(D, { conexao: null, fila: [], problemas: [], marcas: {}, cursor: 0, aparelhos: [], exemplo: false, desvio: 0, gaveta: "" });
      const lote = { limpar: ["vendas", "movimentos", "alteracoes", "fila"], kv: { conexao: undefined, problemas: undefined, marcas: undefined, cursor: undefined, aparelhos: undefined, exemplo: undefined, "pref.gaveta": undefined } };
      TABELAS.forEach((k) => { lote.kv[k] = undefined; });
      Object.assign(lote.kv, kv);
      return lote;
    }
    D.zerar = () => emFila(async () => {
      soAdministrador("Apagar os dados");
      D.aparelho = Object.assign({}, D.aparelho, { letra: "A", contador: 0 });
      D.iniciado = false;
      D.sessao = null;
      const lote = limpo({ aparelho: D.aparelho, iniciado: undefined });
      montar();
      await gravar(lote, { tudo: true, sessao: true });
    });
    D.comecar = () => emFila(() => { D.iniciado = true; return gravar({ kv: { iniciado: true } }, { tudo: true }); });
    D.nomear = (nome) => emFila(() => { D.aparelho = Object.assign({}, D.aparelho, { nome }); return gravar({ kv: { aparelho: D.aparelho } }, { tudo: true }); });

    const pedacos = (lista, n) => Array.from({ length: Math.ceil(lista.length / n) }, (_, k) => lista.slice(k * n, (k + 1) * n));
    D.vazio = () => !D.est.produtos.size && !D.est.financeiro.size && !D.est.caixas.size && !D.est.encomendas.size;

    /* Liga o aparelho à planilha.
       enviar: a planilha está vazia e recebe tudo que já existe aqui.
       senão: o que existe aqui dá lugar ao que está na planilha. A equipe só vai junto quando a
       planilha ainda não tem a dela ("semEquipe"), como na lista de produtos digitada antes do aplicativo. */
    D.ligar = (con, enviar, semEquipe) => emFila(async () => {
      soAdministrador("Ligar o aparelho a uma planilha");
      const conexao = Object.assign({ desde: U.somaDias(hoje(), -HISTORICO) }, con), s = D.sessao;
      /* a planilha conhece a chave de quem está ligando; a dos outros chega quando cada um entrar */
      const equipe = s && !D.exemplo && D.est.usuarios.size ? { usuarios: tabela("usuarios"), chaves: { [s.id]: s.k } } : null;
      const carga = (o) => ({ op: Object.assign({ id: U.novoId("o"), op: "importar", em: momento() }, s && { quem: s.id }, o), quem: equipe && s });
      if (!enviar || D.exemplo) {
        const leva = semEquipe && equipe, lote = limpo({ conexao, iniciado: true });
        D.conexao = conexao;
        D.iniciado = true;
        if (leva) { base.usuarios = lote.kv.usuarios = equipe.usuarios; lote.por = { fila: enfileirar([carga(equipe)]) }; }
        else D.sessao = null;
        montar();
        return gravar(lote, { tudo: true, sessao: true });
      }
      const ops = [carga(Object.assign({}, equipe, { produtos: tabela("produtos"), financeiro: tabela("financeiro"), caixas: tabela("caixas"), formas: D.est.formas, categorias: D.est.categorias, config: D.est.config, clientes: tabela("clientes"), encomendas: tabela("encomendas") }))];
      pedacos(await bd.todos("vendas"), 200).forEach((vendas) => ops.push(carga({ vendas })));
      pedacos(await bd.todos("movimentos"), 500).forEach((movimentos) => ops.push(carga({ movimentos })));
      pedacos(await bd.todos("alteracoes"), 300).forEach((alteracoes) => ops.push(carga({ alteracoes })));
      D.conexao = conexao;
      D.fila = [];
      D.marcas = {};
      D.cursor = 0;
      const fila = enfileirar(ops);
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
      soAdministrador("Desligar a planilha");
      const kv = { conexao: undefined, marcas: undefined, cursor: undefined, aparelhos: undefined };
      TABELAS.forEach((k) => { kv[k] = base[k] = tabela(k); });
      Object.assign(D, { conexao: null, fila: [], marcas: {}, cursor: 0, aparelhos: [], desvio: 0 });
      await gravar({ kv, limpar: ["fila"] }, { tudo: true });
    });
    /* Registro que a planilha recusou. Repetir: um administrador responde por ele, e vai com a assinatura
       desse administrador. Descartar: a venda ou o movimento sai também da cópia daqui. */
    D.resolverProblema = (k, repetir, liberou) => emFila(async () => {
      const x = D.problemas[k], adm = liberou && liberou.k ? liberou : D.sessao;
      if (!x) return;
      if (D.est.usuarios.size && !(adm && D.administradores().some((u) => u.id === adm.id))) throw falha("permissao", "Resolver registro recusado precisa de um administrador.");
      D.problemas = D.problemas.filter((_, i) => i !== k);
      const lote = { kv: { problemas: D.problemas }, por: { vendas: [] }, tirar: { vendas: [], movimentos: [] } }, todas = [x.op].concat(x.junto || []);
      if (repetir && D.conexao && x.op.op !== "usuario.senha") {
        lote.por.fila = enfileirar(todas.map((op, i) => ({ op, adm: D.est.usuarios.size ? adm : null, t: 1, antes: i ? null : x.antes })));
        montar();
      } else for (const o of todas) {
        if (o.op === "venda") lote.tirar.vendas.push(o.venda.id);
        else if (o.op === "estoque") o.linhas.concat(o.consumo || []).forEach((l) => lote.tirar.movimentos.push(l.id));
        else if (o.op === "devolver") {
          const v = await bd.um("vendas", o.venda);
          if (v && x.antes && (v.devolvidos || []).some((y) => y.id === o.id)) lote.por.vendas.push(x.antes);
        } else if (o.op === "cancelar") {
          const v = await bd.um("vendas", o.venda);
          if (v && v.cancelada && v.cancelada.data === o.data) { const volta = Object.assign({}, v, { situacao: "ok" }); delete volta.cancelada; lote.por.vendas.push(volta); }
        }
      }
      await gravar(lote, { tudo: true });
    });

    /* ---------------- cópia de segurança e exemplo ---------------- */

    D.copia = async () => ({
      programa: "padaria", versao: 2, data: agora(), nome: D.est.config.nome,
      tabelas: Object.fromEntries(TABELAS.map((k) => [k, tabela(k)])), vendas: await bd.todos("vendas"), movimentos: await bd.todos("movimentos"), alteracoes: await bd.todos("alteracoes"),
    });
    D.restaurar = (c, exemplo) => emFila(async () => {
      if (!c || c.programa !== "padaria" || !c.tabelas || !Array.isArray(c.vendas)) throw new Error("Esse arquivo não é uma cópia da Padaria.");
      if (D.conexao) throw new Error("Desligue a planilha antes de restaurar uma cópia.");
      soAdministrador("Restaurar uma cópia");
      D.aparelho = Object.assign({}, D.aparelho, { contador: maiorNumero(c.vendas, D.aparelho.letra, exemplo || D.exemplo ? 0 : D.aparelho.contador) });
      /* quem está restaurando continua entrando com a senha de agora, mesmo que a cópia seja de antes dela */
      const s = !exemplo && !D.exemplo ? D.sessao : null, eu = s && D.est.usuarios.get(s.id), daqui = D.exemplo ? [] : tabela("usuarios"), daCopia = c.tabelas.usuarios || [];
      const equipe = !daCopia.length && !exemplo ? daqui : daCopia.filter((u) => !eu || (u.id !== eu.id && u.login !== eu.login)).concat(eu || []);
      const lote = limpo({ aparelho: D.aparelho, iniciado: true, exemplo: exemplo ? true : undefined });
      TABELAS.forEach((k) => { lote.kv[k] = base[k] = k === "usuarios" ? equipe : c.tabelas[k]; });
      lote.por = { vendas: c.vendas, movimentos: c.movimentos || [], alteracoes: c.alteracoes || [] };
      if (!exemplo) {
        lote.por.alteracoes = lote.por.alteracoes.concat({ id: U.novoId("r"), data: momento(), quem: eu ? eu.id : "", nome: eu ? eu.nome : "", acao: "Restaurou", tipo: "Dados", alvo: "", sobre: "Cópia de segurança",
          mudou: [["Cópia feita em", "", c.data ? U.dataBR(c.data) : "data desconhecida"]], liberou: "", aparelho: D.aparelho.nome.slice(0, 40) });
      }
      D.iniciado = true;
      D.exemplo = !!exemplo;
      montar();
      await gravar(lote, { tudo: true });
      conferirSessao();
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
