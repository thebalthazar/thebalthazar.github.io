/* Padaria: conversa com a planilha do Google, no ritmo da internet que houver. */
(function (P) {
  "use strict";
  const LOTE = 40; // operações por pedido
  const PAGINA = 800; // vendas, movimentos e alterações por resposta
  const VERSAO = 3; // do script da planilha
  const ESPERAS = [5, 15, 60, 120, 300]; // segundos entre tentativas quando falha

  function falha(codigo, mensagem) { const e = new Error(mensagem); e.codigo = codigo; return e; }

  /* Confere o endereço colado e diz o que está errado com ele */
  function conferirEndereco(txt) {
    const s = String(txt || "").trim();
    if (/^https:\/\/docs\.google\.com\/spreadsheets/.test(s)) throw falha("endereco", "Esse é o endereço da planilha. O que preciso é o do App da Web, que termina em /exec.");
    const m = /^https:\/\/script\.google\.com\/(?:a\/macros\/[^/]+|a\/[^/]+\/macros|macros)\/s\/[\w-]+\/(exec|dev)/.exec(s);
    if (!m) throw falha("endereco", "O endereço deve começar com https://script.google.com/ e terminar com /exec.");
    if (m[1] === "dev") throw falha("endereco", "Esse é o endereço de teste, que só funciona para quem criou. Use o que termina em /exec.");
    return m[0];
  }

  P.criarSincronia = function (D, op) {
    op = op || {};
    const buscar = op.buscar || ((u, o) => fetch(u, o));
    const conferir = op.conferir || conferirEndereco;
    const ouvintes = new Set();
    let rodando = null, denovo = false, relogio = null, falhas = 0;
    const S = { situacao: "local", mensagem: "", restam: 0, codigo: "" }; // local | ok | enviando | offline | erro

    function mudar(situacao, mensagem, codigo) {
      S.situacao = situacao; S.mensagem = mensagem || ""; S.codigo = codigo || "";
      ouvintes.forEach((f) => f(S));
    }
    S.ouvir = (f) => { ouvintes.add(f); return () => ouvintes.delete(f); };

    async function chamar(con, corpo) {
      const ab = new AbortController();
      const t = setTimeout(() => ab.abort(), 90000);
      let txt;
      try {
        /* text/plain evita a consulta prévia do navegador (CORS), que o Google não responde */
        const r = await buscar(con.url, { method: "POST", body: JSON.stringify(Object.assign({ chave: con.chave }, corpo)), headers: { "Content-Type": "text/plain;charset=utf-8" }, redirect: "follow", credentials: "omit", cache: "no-store", signal: ab.signal });
        txt = await r.text();
      } catch (e) {
        throw falha("rede", globalThis.navigator && navigator.onLine === false ? "Sem internet." : "Não consegui falar com a planilha. Confira a internet e, se for a primeira conexão, se a implantação está como “Qualquer pessoa”.");
      } finally {
        clearTimeout(t);
      }
      let j;
      try { j = JSON.parse(txt); } catch (e) {
        throw falha("resposta", /accounts\.google|ServiceLogin/.test(txt) ? "O Google pediu login. Na implantação, “Quem pode acessar” precisa estar como “Qualquer pessoa”." : "O endereço respondeu, mas não é o da planilha da padaria. Confira se o código foi colado e publicado.");
      }
      if (!j.ok) throw falha(j.erro || "falha", j.erro === "chave" ? "A chave não confere com a da planilha. Veja a atual na planilha, em Padaria > Ver dados de conexão." : j.mensagem || "A planilha respondeu com erro.");
      if (j.versao > VERSAO) throw falha("versao", "A planilha tem um código mais novo que este aplicativo. Feche e abra o aplicativo para atualizar.");
      if (j.versao < VERSAO) throw falha("versao", "O código da planilha é de uma versão anterior. Copie o atual em Ajustes > Planilha, cole no lugar do antigo e publique uma nova versão.");
      return j;
    }

    async function ciclo() {
      let antes = -1;
      for (;;) {
        const ops = await D.prepararEnvio(LOTE);
        const con = D.conexao;
        if (!con) return;
        const r = await chamar(con, { aparelho: { id: D.aparelho.id, nome: D.aparelho.nome }, ops, cursor: D.cursor, desde: con.desde, marcas: D.marcas, limite: PAGINA, endereco: con.url });
        await D.receber(r, con);
        if (!D.conexao) return;
        await D.apresentar();
        falhas = 0;
        S.restam = r.restam || 0;
        if (r.mais) mudar("enviando");
        if (!r.mais && !D.fila.length) return;
        if (!r.mais && ops.length && D.fila.length === antes) throw falha("falha", "A planilha não confirmou o recebimento.");
        antes = D.fila.length;
      }
    }

    /* Uma sincronização por vez; se algo novo chegar no meio, roda de novo no fim */
    S.agora = () => {
      if (!D.conexao) { mudar("local"); return Promise.resolve(false); }
      if (rodando) { denovo = true; return rodando; }
      clearTimeout(relogio);
      mudar("enviando");
      const trava = op.trava || ((f) => f());
      rodando = trava(ciclo).then(() => {
        mudar(D.conexao ? "ok" : "local");
        return true;
      }, (e) => {
        falhas += 1;
        /* o Google às vezes falha uma vez e volta: só vira alarme se insistir, ou se depender de alguém */
        const passa = falhas < 3 && D.conexao && D.conexao.ultima && ["chave", "versao", "abas"].indexOf(e.codigo) < 0;
        mudar(e.codigo === "rede" || passa ? "offline" : "erro", e.codigo === "chave" && D.conexao && D.conexao.ultima ? "A chave da planilha foi trocada. Abra neste aparelho o QR code novo, que aparece em Ajustes > Planilha de um aparelho já atualizado." : e.message, e.codigo);
        return false;
      }).then((ok) => {
        rodando = null;
        const outra = denovo;
        denovo = false;
        if (ok && outra) S.agendar(300);
        else S.agendar(ok ? (D.aparelhos.length > 1 ? 60 : 150) * 1000 : ESPERAS[Math.min(falhas, ESPERAS.length) - 1] * 1000);
        return ok;
      });
      return rodando;
    };
    S.agendar = (ms) => {
      if (op.manual) return;
      clearTimeout(relogio);
      relogio = setTimeout(() => {
        /* tela apagada não gasta bateria à toa, mas entrega o que está na fila */
        if (globalThis.document && document.hidden && !D.fila.length) return;
        S.agora();
      }, ms);
    };
    S.parar = () => clearTimeout(relogio);
    S.iniciar = () => {
      D.ouvir((m) => { if (m.ops && D.conexao) { if (rodando) denovo = true; else S.agendar(falhas ? ESPERAS[0] * 1000 : 700); } });
      if (!op.manual && globalThis.addEventListener && globalThis.document) {
        addEventListener("online", () => { falhas = 0; S.agora(); });
        addEventListener("offline", () => { if (D.conexao) mudar("offline", "Sem internet.", "rede"); });
        document.addEventListener("visibilitychange", () => { if (!document.hidden) S.agendar(200); });
      }
      return S.agora();
    };

    /* Leva à planilha a chave de quem só veio autorizar uma coisa aqui. Fora da fila, e só na memória. */
    S.apresentar = async (id, k) => {
      const con = D.conexao, chave = { id: P.util.novoId("o"), op: "usuario.chave", alvo: id, k };
      const r = await chamar(con, { ops: [chave], cursor: D.cursor, desde: con.desde, marcas: D.marcas, limite: 1 });
      if (r.recusadas.length) throw falha("falha", r.recusadas[0].motivo);
    };
    /* Espia a planilha sem registrar este aparelho nela */
    S.sondar = async (url, chave) => {
      const con = { url: conferir(url), chave: String(chave || "").trim() };
      const r = await chamar(con, { ops: [], cursor: 0, limite: 50 });
      const p = r.tabelas.produtos.dados, us = r.tabelas.usuarios.dados, vendas = r.vendas.length + (r.restam || 0);
      return { con, nome: r.planilha.nome, url: r.planilha.url, produtos: p.length, vendas, usuarios: us.length, vazia: !p.length && !vendas && !us.length && !r.tabelas.financeiro.dados.length };
    };
    /* Chave trocada ou código publicado em outro endereço: atualiza a ligação sem mexer na fila.
       Devolve false, sem mudar nada, quando o endereço é de outra planilha. */
    const qual = (u) => (/\/d\/([\w-]+)/.exec(u || "") || [])[1];
    S.renovar = async (url, chave) => {
      const r = await S.sondar(url, chave);
      if (!D.conexao || !D.conexao.planilha || !qual(r.url) || qual(D.conexao.planilha.url) !== qual(r.url)) return false;
      await D.renovar(r.con);
      falhas = 0;
      await S.agora();
      return true;
    };
    /* semEquipe: a planilha ainda não tem usuários, e os daqui vão para lá */
    S.conectar = async (con, enviar, semEquipe) => {
      await D.ligar({ url: con.url, chave: con.chave }, enviar, semEquipe);
      falhas = 0;
      return S.agora();
    };
    S.desconectar = async () => { S.parar(); await D.desligar(); mudar("local"); };

    /* Convite para outro aparelho: a conexão vai depois do #, que o navegador não envia a servidor nenhum */
    S.convite = (pagina) => P.fazerConvite(pagina, D.conexao);
    return S;
  };
  P.fazerConvite = (pagina, con) => pagina.split("#")[0] + "#conectar=" + btoa(JSON.stringify([con.url, con.chave])).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  P.lerConvite = (hash) => {
    const m = /#conectar=([\w-]+)/.exec(hash || "");
    if (!m) return null;
    try { const x = JSON.parse(atob(m[1].replace(/-/g, "+").replace(/_/g, "/"))); return { url: conferirEndereco(x[0]), chave: String(x[1]) }; } catch (e) { return null; }
  };
  P.conferirEndereco = conferirEndereco;
})((globalThis.Padaria = globalThis.Padaria || {}));
