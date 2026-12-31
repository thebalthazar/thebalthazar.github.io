/* Padaria: entrar, sair, senha e equipe.
   O que cada perfil pode está em regras.js, a conta da senha em senha.js, e a sessão em dados.js.
   Os erros dizem de que campo são ("campo"), para a tela mostrar no lugar certo. */
(function (P) {
  "use strict";
  const U = P.util, S = P.senha, { ACESSO, COMUM } = P.regras;
  const MINIMO = 6; // letras da senha
  const TENTATIVAS = 5, ESPERA = 30; // depois de errar tanto, espera tantos segundos
  const TRAVA = 15; // minutos parado até pedir a senha de novo, se a padaria não escolher outro tempo
  const CODIGO = 8, RECUPERA = 12; // letras do código de primeiro acesso e do de recuperação

  const erro = (campo, texto) => Object.assign(new Error(texto), { campo });
  /* igual à planilha: sem acento, sem espaço, minúsculas */
  const limparLogin = (v) => String(v || "").trim().toLowerCase().normalize("NFD").replace(/[^0-9a-z._-]/g, "").slice(0, 30);

  function fraca(senha, nome, login) {
    const s = String(senha || ""), m = s.toLowerCase();
    if (s.length < MINIMO) return "Use pelo menos " + MINIMO + " letras ou números.";
    if (/^(.)\1+$/.test(s) || "01234567890123456789".includes(s) || "98765432109876543210".includes(s)) return "Essa é fácil demais de adivinhar. Misture letras e números.";
    if (m === login || m === String(nome || "").trim().toLowerCase()) return "A senha não pode ser o próprio nome.";
    return "";
  }

  P.criarAcesso = function (D, op) {
    op = op || {};
    const relogio = op.relogio || (() => Date.now()), voltas = op.voltas; // os testes usam menos voltas
    const C = { MINIMO, TRAVA, limparLogin };
    const usuarios = () => Array.from(D.est.usuarios.values());
    let erros = 0, ate = 0, visto = 0, espelhando = false;

    /* ---------------- sessão deste aparelho ---------------- */

    /* Fica guardada com a hora do último toque. Se o celular fechar o aplicativo por conta própria,
       a pessoa volta sem digitar a senha de novo, desde que não tenha passado o tempo escolhido. */
    const guardar = () => D.guardarPref("sessao", D.sessao ? { id: D.sessao.id, k: D.sessao.k, visto: (visto = relogio()) } : undefined);
    D.ouvir((m) => { if (m.sessao && !espelhando) guardar().then(op.canal).catch((e) => console.error(e)); });
    C.trava = async () => { const m = await D.pref("trava"); return m == null ? TRAVA : m; };
    C.mudarTrava = (min) => D.guardarPref("trava", min);
    C.mexeu = () => { if (D.sessao && relogio() - visto > 30000) guardar().catch(() => {}); };
    C.retomar = async () => {
      const g = await D.pref("sessao"), min = await C.trava();
      if (!g) return false;
      if ((!min || relogio() - g.visto < min * 60000) && D.entrarComo(g.id, g.k)) { await D.apresentar(); return true; }
      await D.guardarPref("sessao", undefined);
      return false;
    };
    /* Passou do tempo sem ninguém tocar em nada? Vale o último toque em qualquer janela do aplicativo:
       a que ficou esquecida atrás não pode tirar quem está usando a da frente. */
    C.parado = async () => { const g = await D.pref("sessao"), min = await C.trava(); return !!(D.sessao && g && min && relogio() - g.visto >= min * 60000); };
    /* Outra janela trocou quem está usando: esta acompanha */
    C.espelhar = async () => {
      const g = await D.pref("sessao"), s = D.sessao;
      if (g ? s && s.id === g.id && s.k === g.k : !s) return;
      espelhando = true;
      try { if (!g) D.sair(); else if (!D.entrarComo(g.id, g.k)) { await D.recarregar(); D.entrarComo(g.id, g.k); } } finally { espelhando = false; }
    };
    /* Quem já entrou neste aparelho, do mais recente ao mais antigo: vira botão na tela de entrada */
    C.recentes = async () => ((await D.pref("entraram")) || []).map((id) => D.est.usuarios.get(id)).filter(ACESSO.entra);

    async function abrir(id, k) {
      if (!D.entrarComo(id, k)) throw erro("login", "Não consegui entrar. Tente de novo.");
      await D.guardarPref("entraram", [id].concat(((await D.pref("entraram")) || []).filter((x) => x !== id)).slice(0, 6));
      await D.apresentar();
    }

    /* ---------------- entrar ---------------- */

    C.achar = (login) => { const l = limparLogin(login); return (l && usuarios().find((u) => u.login === l)) || null; };
    C.espera = () => Math.max(0, Math.ceil((ate - relogio()) / 1000));
    function errou(campo, texto) {
      erros += 1;
      if (erros >= TENTATIVAS) { erros = 0; ate = relogio() + ESPERA * 1000; }
      return erro(campo, texto);
    }
    function podeTentar() { if (C.espera()) throw erro("senha", "Muitas tentativas. Espere " + U.plural(C.espera(), "segundo", "segundos") + "."); }
    /* Confere e devolve a pessoa e a chave dela */
    async function chave(login, senha) {
      podeTentar();
      if (!String(login || "").trim()) throw erro("login", "Escreva o usuário.");
      const u = C.achar(login);
      if (!u) throw erro("login", "Não existe esse usuário. Confira se está escrito como no cadastro.");
      if (!u.ativo) throw erro("login", "O acesso de " + u.nome + " está desligado. Um administrador pode ligar de novo.");
      if (!ACESSO.entra(u)) throw erro("login", u.nome + " está no cadastro, mas sem acesso ao aplicativo. Um administrador pode dar, no menu Funcionários.");
      if (!u.acesso) throw erro("login", u.nome + " ainda não tem senha. Um administrador gera o código do primeiro acesso no menu Funcionários.");
      if (!senha) throw erro("senha", "Escreva a senha.");
      const k = await S.conferir(u.acesso.trocar || !u.acesso.voltas ? S.limparCodigo(senha) : senha, u.acesso);
      if (!k) throw errou("senha", u.acesso.trocar ? "Não confere. " + u.nome + " recebeu um código novo de um administrador, e é ele que entra aqui." : "A senha não confere.");
      erros = 0;
      return { u, k };
    }
    /* Devolve { trocar } quando a pessoa entrou com um código e ainda precisa criar a senha */
    C.entrar = async (login, senha) => {
      const { u, k } = await chave(login, senha);
      if (u.acesso.trocar) return { trocar: true, id: u.id, nome: u.nome, k };
      await abrir(u.id, k);
      return { id: u.id, nome: u.nome };
    };
    C.sair = () => D.sair();
    /* Outra pessoa põe a senha dela para uma única coisa, sem trocar quem está usando */
    async function emprestar(login, senha, pode, recusa) {
      const { u, k } = await chave(login, senha);
      if (!pode(u)) throw erro("login", u.nome + recusa);
      if (u.acesso.trocar) throw erro("senha", u.nome + " precisa entrar uma vez e criar a senha antes de autorizar.");
      /* Cadastro feito antes de a planilha ser ligada: ela ainda não tem com que conferir esta assinatura. A chave
         vai direto para lá, sem passar pela fila, que fica gravada no aparelho de outra pessoa. */
      if (D.conexao && !u.temChave) {
        try { await op.apresentar(u.id, k); } catch (e) { throw erro("senha", e.codigo === "rede" ? "A planilha ainda não conhece a senha de " + u.nome + ". Nesta primeira vez, autorizar depende de internet." : e.message); }
      }
      return { id: u.id, nome: u.nome, k };
    }
    C.liberar = (login, senha) => emprestar(login, senha, (u) => u.perfil === ACESSO.ADMIN, " não é administrador.");
    /* Sangria: a retirada fica no nome de quem pôs a senha */
    C.paraRetirar = (login, senha) => emprestar(login, senha, ACESSO.retira, " não está entre quem pode fazer sangria. Um administrador autoriza no menu Funcionários.");

    /* ---------------- senha ---------------- */

    const novaSenha = async (u, senha) => {
      const motivo = fraca(senha, u.nome, u.login);
      if (motivo) throw erro("nova", motivo);
      return S.nova(senha, voltas);
    };
    /* { sal, prova } vai no cadastro; o código, só para o papel de quem administra */
    const novaRecuperacao = async () => { const codigo = S.codigo(RECUPERA), r = await S.nova(codigo, 0); return { codigo: S.mostrarCodigo(codigo), rec: { sal: r.acesso.sal, prova: r.acesso.prova } }; };

    /* Primeiro acesso com o código: quem é a pessoa vem de C.entrar. Para quem administra, devolve também o
       código de recuperação, porque o que havia deixou de valer. */
    C.criarSenha = async (quem, senha) => {
      const u = D.est.usuarios.get(quem.id), s = await novaSenha(u, senha), n = u.perfil === ACESSO.ADMIN ? await novaRecuperacao() : null;
      if (n) s.acesso.rec = n.rec;
      const ops = D.conexao && !u.temChave ? [{ op: "usuario.chave", alvo: u.id, k: quem.k }] : [];
      await D.executar(ops.concat({ op: "usuario.senha", alvo: u.id, acesso: s.acesso, k: s.k }), null, { id: quem.id, k: quem.k });
      await abrir(u.id, s.k);
      return n ? n.codigo : "";
    };
    C.trocarSenha = async (atual, senha) => {
      const u = D.est.usuarios.get(D.sessao.id);
      podeTentar();
      if (!(await S.conferir(atual, u.acesso))) throw errou("atual", "A senha atual não confere.");
      const s = await novaSenha(u, senha);
      await D.executar([{ op: "usuario.senha", alvo: u.id, acesso: s.acesso, k: s.k }]);
    };
    /* Devolve o próximo código de recuperação, porque cada um serve uma vez só */
    C.recuperar = async (login, codigo, senha) => {
      podeTentar();
      const u = C.achar(login), rec = u && u.acesso && u.acesso.rec;
      if (!u) throw erro("login", "Não existe esse usuário. Confira se está escrito como no cadastro.");
      if (!u.ativo || u.perfil !== ACESSO.ADMIN || !rec) throw erro("login", u.nome + " não tem código de recuperação. Um administrador gera uma senha nova no menu Funcionários.");
      const kr = await S.derivar(S.limparCodigo(codigo), { sal: rec.sal, voltas: 0 });
      if (S.prova(kr) !== rec.prova) throw errou("codigo", "O código não confere.");
      const s = await novaSenha(u, senha), proxima = await novaRecuperacao();
      s.acesso.rec = proxima.rec;
      await D.executar([{ op: "usuario.senha", alvo: u.id, acesso: s.acesso, k: s.k, kr }], null, { id: u.id, k: s.k });
      await abrir(u.id, s.k);
      return proxima.codigo;
    };
    C.novaRecuperacao = async () => {
      const u = D.est.usuarios.get(D.sessao.id), n = await novaRecuperacao();
      await D.executar([{ op: "usuario.senha", so: "rec", alvo: u.id, acesso: { sal: u.acesso.sal, voltas: u.acesso.voltas, prova: u.acesso.prova, rec: n.rec }, k: D.sessao.k }]);
      return n.codigo;
    };

    /* ---------------- equipe ---------------- */

    C.sugerirLogin = (nome) => {
      const partes = String(nome || "").trim().split(/\s+/), base = limparLogin(partes[0]);
      if (!base) return "";
      const livre = (l) => !C.achar(l), comInicial = partes.length > 1 ? limparLogin(partes[0] + partes[partes.length - 1][0]) : "";
      if (livre(base)) return base;
      if (comInicial && livre(comInicial)) return comInicial;
      for (let n = 2; ; n++) if (livre(base + n)) return base + n;
    };
    function conferirCadastro(campos, id) {
      const r = Object.assign({}, campos);
      if ("nome" in r) {
        r.nome = String(r.nome || "").replace(/\s+/g, " ").trim().slice(0, 60);
        if (r.nome.length < 2) throw erro("nome", "Escreva o nome.");
        /* o nome vai em cada venda: dois iguais, ninguém sabe quem foi */
        if (usuarios().some((u) => u.id !== id && u.nome.toLowerCase() === r.nome.toLowerCase())) throw erro("nome", "Já existe alguém com esse nome. Use também o sobrenome.");
      }
      ["funcao", "telefone"].forEach((k) => { if (k in r) r[k] = String(r[k] || "").replace(/\s+/g, " ").trim().slice(0, 40); });
      if ("admissao" in r && r.admissao && !COMUM.ehDia(r.admissao)) throw erro("admissao", "Confira a data.");
      if ("horarios" in r) r.horarios = COMUM.lerHorarios(r.horarios);
      if ("login" in r) {
        const l = limparLogin(r.login), outro = C.achar(l);
        if (l.length < 2) throw erro("login", "Use pelo menos 2 letras ou números, sem espaço.");
        if (outro && outro.id !== id) throw erro("login", "Esse usuário já é de " + outro.nome + ".");
        r.login = l;
      }
      return r;
    }
    /* O primeiro cadastro é o de quem administra. Devolve o código de recuperação. */
    C.criarPrimeiro = async (d) => {
      if (D.est.usuarios.size) throw erro("login", "Já existe um administrador. Entre com o usuário dele.");
      const campos = conferirCadastro({ nome: d.nome, login: d.login }), id = U.novoId("u");
      const s = await novaSenha(campos, d.senha), n = await novaRecuperacao();
      s.acesso.rec = n.rec;
      const ops = [{ op: "usuario", alvo: id, campos: Object.assign(campos, { perfil: ACESSO.ADMIN, ativo: true }), acesso: s.acesso, k: s.k }];
      if (d.padaria && d.padaria !== D.est.config.nome) ops.push({ op: "config", campos: { nome: d.padaria } });
      await D.executar(ops, null, { id, k: s.k });
      await abrir(id, s.k);
      return n.codigo;
    };
    const comCodigo = async () => { const codigo = S.codigo(CODIGO), s = await S.nova(codigo, voltas); s.acesso.trocar = true; return { codigo: S.mostrarCodigo(codigo), acesso: s.acesso, k: s.k }; };
    /* d: nome, perfil, login e, se houver, funcao, telefone, admissao, sangria e horarios. Quem entra no aplicativo recebe
       um código de primeiro acesso, que só aparece esta vez. Quem não entra não tem nem usuário nem código. */
    C.criarUsuario = async (d) => {
      const perfil = [ACESSO.ADMIN, ACESSO.SEM].indexOf(d.perfil) >= 0 ? d.perfil : ACESSO.USUARIO, entra = perfil !== ACESSO.SEM, campos = {};
      ["nome", "funcao", "telefone", "admissao", "horarios"].concat(entra ? "login" : []).forEach((k) => { if (k in d || k === "nome" || k === "login") campos[k] = d[k]; });
      const certo = conferirCadastro(campos), n = entra ? await comCodigo() : null;
      if (perfil === ACESSO.USUARIO && d.sangria) certo.sangria = true;
      await D.executar([Object.assign({ op: "usuario", alvo: U.novoId("u"), campos: Object.assign(certo, { perfil, ativo: true }) }, n && { acesso: n.acesso, k: n.k })]);
      return n ? n.codigo : "";
    };
    /* Devolve o código do primeiro acesso, quando a mudança foi dar acesso a quem nunca teve */
    C.mudarUsuario = async (id, campos) => {
      const u = D.est.usuarios.get(id), c = Object.assign({}, campos), muda = {};
      if (c.perfil === ACESSO.SEM) delete c.login; // sem acesso, o usuário que a pessoa tinha fica guardado
      const r = conferirCadastro(c, id);
      Object.keys(r).forEach((k) => { if (JSON.stringify(u[k]) !== JSON.stringify(r[k])) muda[k] = r[k]; });
      if (!Object.keys(muda).length) return "";
      const fica = Object.assign({}, u, muda), n = ACESSO.entra(fica) && !u.acesso ? await comCodigo() : null;
      if (ACESSO.entra(fica) && !fica.login) throw erro("login", "Escolha o usuário com que a pessoa vai entrar.");
      await D.executar([{ op: "usuario", alvo: id, campos: muda }].concat(n ? { op: "usuario.senha", alvo: id, acesso: n.acesso, k: n.k } : []));
      return n ? n.codigo : "";
    };
    C.codigoNovo = async (id) => {
      const n = await comCodigo();
      await D.executar([{ op: "usuario.senha", alvo: id, acesso: n.acesso, k: n.k }]);
      return n.codigo;
    };
    return C;
  };
})((globalThis.Padaria = globalThis.Padaria || {}));
