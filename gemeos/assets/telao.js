/* Gêmeos: telão e área do apresentador */
(function () {
  "use strict";

  var CFG = window.GEMEOS_CONFIG || {};
  var G = window.GEMEOS || { capitulos: [] };
  var API = (CFG.api || "").replace(/\/+$/, "");
  var SITE = CFG.site || location.href.replace(/telao\.html.*$/, "");
  var SITE_CURTO = SITE.replace(/^https?:\/\//, "").replace(/\/$/, "");
  var porId = {};
  (G.capitulos || []).forEach(function (c) { porId[c.id] = c; });
  var LOGO = '<img src="assets/logo-gemeos.svg" width="2924" height="896" alt="gêmeos">';
  var CREDITOS = (G.projeto && G.projeto.creditosCurtos) || "";

  var tela = document.getElementById("tela");
  var telaCaso = document.getElementById("tela-caso");
  var frame = document.getElementById("frame-caso");
  var controle = document.getElementById("controle");
  var acesso = document.getElementById("acesso");
  var fChave = document.getElementById("form-chave");
  var seletor = document.getElementById("seletor-etapa");
  var agoraEl = document.getElementById("roteiro-agora");
  var detalheEl = document.getElementById("roteiro-detalhe");
  var proximoEl = document.getElementById("roteiro-proximo");
  var avisoEl = document.getElementById("roteiro-aviso");
  var bAvancar = controle.querySelector('[data-acao="avancar"]');
  var bVoltar = controle.querySelector('[data-acao="voltar"]');
  var dConfirmar = document.getElementById("dialogo-confirmar");
  var dCego = document.getElementById("dialogo-cego");
  var fCego = document.getElementById("form-cego");
  var relogioEl = document.getElementById("roteiro-relogio");
  var buscador = document.getElementById("buscador");
  var frameBuscador = document.getElementById("frame-buscador");

  var chave = lerLocal("gemeos.chave");
  var emailAdmin = lerLocal("gemeos.email");
  var painel = null;
  var estado = null;
  var conectado = true;
  var prazo = 0;
  var assinaturaTela = "";
  var abaCego = "cego1";
  var timerPainel = null;
  var modoControle = false;
  var controlesOcultos = false;
  var ocupado = false;
  var ultimoPasso = -1;
  var seletorTocado = false;
  var capituloFrame = "";
  var emCaso = false;
  var aviso = "";
  var timerAviso = null;
  var inicioApresentacao = 0;
  var chaveBuscador = "";
  var ultimoRelogio = "";

  /* ---------------- roteiro da apresentação ---------------- */
  function pesquisa(id) {
    return { tela: "caso", capitulo: id, rotulo: "Pesquisa: " + (porId[id] ? porId[id].consulta : id) };
  }
  function abrir(id, nome) { return { tela: "aberta", pergunta: id, rotulo: "Abrir " + nome }; }
  function certa(id, n) { return { tela: "resultado", pergunta: id, rotulo: "Resposta certa da pergunta-relâmpago " + n }; }

  // Os 25 minutos seguem a divisão do professor: 10 de apresentação, 5 de resposta da turma e 10 de discussão.
  var ROTEIRO = [
    { tela: "abertura", rotulo: "Abertura: o caso e o roteiro dos 25 minutos" },
    { tela: "espera", rotulo: "Entrada no jogo: QR code e código da sala" },
    { tela: "leitura", rotulo: "Leitura do caso no buscador: 4 minutos, com o cronômetro" },
    { tela: "regras", rotulo: "Regras do jogo" },
    abrir("aquecimento", "a pergunta teste (não vale pontos)"),
    { tela: "resultado", pergunta: "aquecimento", rotulo: "Resultado da pergunta teste: exemplo da tela de resposta" },
    abrir("q1", "a pergunta-relâmpago 1"), certa("q1", 1),
    abrir("q2", "a pergunta-relâmpago 2"), certa("q2", 2),
    abrir("q3", "a pergunta-relâmpago 3"), certa("q3", 3),
    abrir("q4", "a pergunta-relâmpago 4"), certa("q4", 4),
    abrir("q5", "a pergunta-relâmpago 5"), certa("q5", 5),
    abrir("cego1", "o teste cego"),
    { tela: "resultado", pergunta: "cego1", revelar: true, rotulo: "Resultado do teste cego, com os autores" },
    { tela: "podio", rotulo: "Pódio do jogo" },
    { tela: "caso", capitulo: "dilema", rotulo: "Pesquisa: qual é o dilema do Google? (fecha a apresentação)" },
    { tela: "aberta", pergunta: "decisao", bloco: "resposta", rotulo: "Votação do dilema: cada pessoa vota no celular (5 minutos)" },
    { tela: "resultado", pergunta: "decisao", bloco: "discussao", rotulo: "Resultado da votação: começa a discussão" },
    { tela: "caso", capitulo: "recomendacao", liberar: true, bloco: "discussao", rotulo: "Liberar a recomendação do Grupo 7 e mostrar no telão" },
    { tela: "conclusao", bloco: "discussao", rotulo: "Conclusão e agradecimento: discussão com a turma" },
  ];
  ROTEIRO.forEach(function (et) { if (!et.bloco) et.bloco = "apresentacao"; });
  var BLOCOS = {
    apresentacao: { nome: "Apresentação", ate: 600 },
    resposta: { nome: "Resposta da turma", ate: 900 },
    discussao: { nome: "Discussão", ate: 1500 },
  };

  function chaveEtapa(et) {
    return et.tela + ":" + (et.pergunta || et.capitulo || "") + (et.revelar ? ":rev" : "");
  }
  function chaveEstado(e) {
    if (!e) return "";
    var id = "";
    if ((e.tela === "aberta" || e.tela === "resultado") && e.pergunta) id = e.pergunta.id;
    if (e.tela === "caso") id = e.capitulo || "";
    var rev = e.tela === "resultado" && e.pergunta && e.pergunta.tipo === "cego" && e.resultado && e.resultado.autores ? ":rev" : "";
    return e.tela + ":" + id + rev;
  }
  function passoAtual() {
    var k = chaveEstado(estado);
    for (var i = 0; i < ROTEIRO.length; i++) {
      if (chaveEtapa(ROTEIRO[i]) === k) { ultimoPasso = i; return i; }
    }
    return ultimoPasso;
  }

  /* ---------------- utilidades ---------------- */
  function lerLocal(k) { try { return localStorage.getItem(k) || ""; } catch (e) { return ""; } }
  function gravarLocal(k, v) { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch (e) { /* sem armazenamento */ } }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }
  function fmt(n) { return Number(n || 0).toLocaleString("pt-BR"); }
  function letra(i) { return String.fromCharCode(65 + i); }
  function segundosRestantes() { return prazo ? Math.ceil(Math.max(0, (prazo - Date.now()) / 1000)) : 0; }

  function qrSvg(texto) {
    if (typeof window.qrcode !== "function") return "";
    var q = window.qrcode(0, "M");
    q.addData(texto);
    q.make();
    return q.createSvgTag({ cellSize: 8, margin: 0, scalable: true, title: "QR code para entrar no jogo" });
  }
  function linkEntrada() {
    return SITE + "#/entrar" + (painel && painel.sala ? "?sala=" + encodeURIComponent(painel.sala) : "");
  }

  /* ---------------- modo, acesso e visibilidade ---------------- */
  function aplicarModo() {
    modoControle = location.hash === "#controle";
    document.body.classList.toggle("modo-controle", modoControle);
    var link = document.getElementById("link-modo");
    link.textContent = modoControle ? "Ver como telão" : "Controle pelo celular";
    link.setAttribute("href", modoControle ? "#" : "#controle");
    assinaturaTela = "";
    emCaso = false;
    atualizarVisibilidade();
    renderTela();
  }
  window.addEventListener("hashchange", aplicarModo);

  function atualizarVisibilidade() {
    var dentro = !!chave && acesso.hidden;
    controle.hidden = !dentro || (controlesOcultos && !modoControle);
    medirControle();
  }

  function medirControle() {
    var h = controle.hidden || modoControle ? 0 : controle.offsetHeight;
    document.documentElement.style.setProperty("--altura-controle", h + "px");
  }
  window.addEventListener("resize", medirControle);

  function alternarControles() {
    if (modoControle || !acesso.hidden || !chave) return;
    controlesOcultos = !controlesOcultos;
    atualizarVisibilidade();
  }

  function mostrarAcesso(msg) {
    acesso.hidden = false;
    var p = fChave.querySelector(".mensagem-erro");
    p.textContent = msg || "";
    p.hidden = !msg;
    atualizarVisibilidade();
    if (!fChave.email.value) fChave.email.value = lerLocal("gemeos.ultimo-email");
    setTimeout(function () {
      try { (fChave.email.value ? fChave.chave : fChave.email).focus(); } catch (e) { /* sem foco */ }
    }, 60);
  }
  function esconderAcesso() {
    acesso.hidden = true;
    atualizarVisibilidade();
  }

  /* ---------------- servidor ---------------- */
  function admin(metodo, caminho, corpo) {
    return fetch(API + caminho, {
      method: metodo,
      cache: "no-store",
      headers: { "content-type": "application/json", "x-admin-key": chave, "x-admin-email": emailAdmin || "" },
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
    }).then(function (r) {
      return r.json().then(function (d) {
        if (!r.ok) { var e = new Error(d.erro || "Erro no servidor do jogo."); e.status = r.status; throw e; }
        return d;
      });
    });
  }

  fChave.addEventListener("submit", function (ev) {
    ev.preventDefault();
    var tentativa = fChave.chave.value.trim();
    var emailTentativa = fChave.email.value.trim().toLowerCase();
    if (!tentativa) return;
    var botao = fChave.querySelector("[type=submit]");
    botao.disabled = true;
    chave = tentativa;
    emailAdmin = emailTentativa;
    admin("GET", "/api/admin/painel").then(function (d) {
      gravarLocal("gemeos.chave", chave);
      gravarLocal("gemeos.email", emailAdmin);
      gravarLocal("gemeos.ultimo-email", emailAdmin);
      painel = d;
      fChave.reset();
      esconderAcesso();
      renderControle();
      cicloPainel();
    }).catch(function (e) {
      chave = "";
      emailAdmin = "";
      mostrarAcesso(e.status === 401 ? "E-mail ou senha não conferem. Use o seu e-mail do Insper e a senha pessoal que chegou por e-mail." : "Sem conexão com o servidor do jogo. Tente de novo em instantes.");
    }).then(function () { botao.disabled = false; });
  });

  function buscarEstado() {
    return fetch(API + "/api/estado", { cache: "no-store" }).then(function (r) { return r.json(); }).then(function (d) {
      estado = d;
      conectado = true;
      if ((d.tela === "aberta" || d.tela === "leitura") && typeof d.restante === "number") {
        var novo = Date.now() + d.restante * 1000;
        if (!prazo || Math.abs(novo - prazo) > 1500) prazo = novo;
      } else {
        prazo = 0;
      }
      if (typeof d.apresentacao === "number") {
        var ini = Date.now() - d.apresentacao * 1000;
        if (!inicioApresentacao || Math.abs(ini - inicioApresentacao) > 1500) inicioApresentacao = ini;
      } else {
        inicioApresentacao = 0;
      }
      if (!buscador.hidden && chaveEstado(d) !== chaveBuscador) fecharBuscador();
      renderTela();
      renderControle();
    }).catch(function () {
      conectado = false;
      renderControle();
    });
  }

  function cicloEstado() {
    buscarEstado().then(function () { setTimeout(cicloEstado, 1000); });
  }

  function recarregarPainel() {
    return admin("GET", "/api/admin/painel").then(function (p) { painel = p; });
  }

  function cicloPainel() {
    clearTimeout(timerPainel);
    if (!chave) return;
    recarregarPainel().then(function () {
      renderControle();
    }).catch(function (e) {
      if (e.status === 401) {
        chave = "";
        painel = null;
        gravarLocal("gemeos.chave", "");
        mostrarAcesso("O acesso mudou ou não confere. Entre de novo com o seu e-mail e a senha pessoal.");
      }
    }).then(function () { if (chave) timerPainel = setTimeout(cicloPainel, 3000); });
  }

  /* ---------------- telas do telão ---------------- */
  function topoTela(titulo, comTempo) {
    return '<div class="tela-topo"><span class="logo-tela">' + LOGO + '</span><span class="tela-titulo">' + esc(titulo) + "</span>" +
      (comTempo ? '<span class="tela-tempo" data-tempo></span>' : "") + '</div><div class="fio-duplo" aria-hidden="true"></div>';
  }

  function rodapeTela(texto) {
    return '<div class="tela-rodape"><span data-rodape>' + esc(texto) + '</span><span class="qr-pequeno">' + qrSvg(linkEntrada()) + "</span></div>";
  }

  function telaEspera() {
    var sala = painel ? painel.sala : "";
    var recentes = (estado && estado.recentes) || [];
    return '<div class="tela-espera"><div class="espera-texto"><h1 class="logo-espera">' + LOGO + "</h1><dl>" +
      "<dt>Entre no jogo pelo celular</dt><dd>" + esc(SITE_CURTO) + "</dd>" +
      (sala ? "<dt>Código da sala</dt><dd>" + esc(sala) + "</dd>" : "") +
      "<dt>Participantes</dt><dd>" + fmt(estado.jogadores) + "</dd></dl>" +
      (recentes.length ? '<div class="recentes"><p>Acabaram de entrar</p><ul>' +
        recentes.map(function (n) { return "<li>" + esc(n) + "</li>"; }).join("") + "</ul></div>" : "") +
      (CREDITOS ? '<p class="espera-creditos">' + esc(CREDITOS) + "</p>" : "") +
      "</div>" + '<div class="qr">' + qrSvg(linkEntrada()) + "</div></div>";
  }

  function relogio(seg) {
    var s = Math.max(0, Math.ceil(seg));
    return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
  }

  // Abertura: o caso e o roteiro dos 25 minutos, antes do QR code
  function telaAbertura() {
    var pauta = (G.projeto && G.projeto.pauta) || [];
    return '<div class="tela-corpo tela-abertura"><h1 class="abertura-logo">' + LOGO + "</h1>" +
      '<p class="abertura-titulo">Um caso de gestão de pessoas sobre os dois Googles</p>' +
      '<p class="abertura-sub">O da busca e da publicidade, que paga as contas, e o da inteligência artificial, que decide o futuro.</p>' +
      '<ol class="abertura-pauta">' + pauta.map(function (x) {
        return '<li><span class="pauta-min">' + esc(x.tempo) + '</span><span class="pauta-nome">' + esc(x.titulo) + "</span>" +
          '<span class="pauta-desc">' + esc(x.curto || x.texto) + "</span></li>";
      }).join("") + "</ol>" +
      '<p class="abertura-grupo">' + esc(G.grupo || "") + "<br>" + esc(G.disciplina || "") + "</p></div>";
  }

  // Conclusão: a mensagem do grupo, o agradecimento e as perguntas para a discussão, com o buscador à mão
  function telaConclusao() {
    var dilema = porId.dilema || {};
    var perguntas = (dilema.perguntas || []).filter(function (t, i) { return i === 0 || i === 2 || i === 4; });
    return '<div class="tela-corpo tela-conclusao"><div class="conclusao-texto">' +
      '<p class="conclusao-logo">' + LOGO + "</p>" +
      '<h1 class="conclusao-tese">O problema do Google não é dinheiro nem tecnologia: é o desenho do sistema de gestão de pessoas.</h1>' +
      '<p class="conclusao-ideia">Por mais que a IA seja uma máquina, ela depende das pessoas que a fizeram e que a mantêm.</p>' +
      '<p class="conclusao-obrigado">Obrigado. Agora, a discussão.</p>' +
      (perguntas.length ? '<ol class="conclusao-perguntas">' + perguntas.map(function (t) { return "<li>" + esc(t) + "</li>"; }).join("") + "</ol>" : "") +
      '<p class="conclusao-grupo">' + esc(G.grupo || "") + "</p></div>" +
      '<div class="conclusao-lado"><div class="qr">' + qrSvg(SITE) + '</div><p>As pesquisas continuam abertas:<br><b>' + esc(SITE_CURTO) + "</b></p>" +
      '<button class="botao" type="button" data-abrir-buscador>Abrir o buscador no telão</button></div></div>';
  }

  var LUPA = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" stroke-width="2"/>' +
    '<path d="M15.5 15.5 21 21" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
  var TEXTO_LEITURA = "Leia as pesquisas no celular. Em cada uma, comece pela resposta em destaque e pela nota de pessoas.";
  var FIM_LEITURA = "Tempo de leitura encerrado. O jogo vai começar.";

  // Leitura do caso: o telão vira a página inicial do buscador, com o cronômetro e o QR code para entrar no jogo.
  function telaLeitura() {
    var sala = painel ? painel.sala : "";
    var resta = segundosRestantes();
    return '<div class="tela-leitura"><div class="leitura-logo">' + LOGO + "</div>" +
      '<div class="leitura-caixa" aria-hidden="true">' + LUPA + "<span>O Google, a corrida da IA e as pessoas que fazem a IA</span></div>" +
      '<p class="leitura-tempo' + (resta ? "" : " esgotado") + '" data-tempo-leitura>' + relogio(resta) + "</p>" +
      '<p class="leitura-texto" data-leitura-texto>' + (resta ? TEXTO_LEITURA : FIM_LEITURA) + "</p>" +
      '<div class="leitura-entrar"><div class="qr">' + qrSvg(linkEntrada()) + "</div><p>Entre no jogo: <b>" + esc(SITE_CURTO) + "</b>" +
      (sala ? "<br>Código da sala: <b>" + esc(sala) + "</b>" : "") + "<br>" + fmt(estado.jogadores) +
      (estado.jogadores === 1 ? " participante" : " participantes") + "</p></div></div>";
  }

  function telaRegras() {
    var R = G.regras || { titulo: "Como funciona o jogo", telao: [] };
    var sala = painel ? painel.sala : "";
    return topoTela(R.titulo, false) + '<div class="tela-corpo tela-regras"><div class="regras-texto">' +
      '<h1 class="tela-enunciado">O jogo vai começar</h1><ol class="regras-lista">' +
      R.telao.map(function (t) { return "<li>" + esc(t) + "</li>"; }).join("") + "</ol></div>" +
      '<div class="regras-entrar"><div class="qr">' + qrSvg(linkEntrada()) + "</div><p>Ainda não entrou? " + esc(SITE_CURTO) +
      (sala ? "<br>Código da sala: <b>" + esc(sala) + "</b>" : "") + "</p></div></div>";
  }

  function respostasTexto() {
    return fmt(estado.respostas || 0) + " de " + fmt(estado.jogadores) + " responderam";
  }

  function telaAberta(p) {
    var html = topoTela(p.titulo, true) + '<div class="tela-corpo">';
    if (p.tipo === "cego") {
      html += '<h1 class="tela-enunciado menor">' + esc(p.enunciado) + '</h1><div class="tela-cego">' +
        (p.textos || []).map(function (t, i) {
          return "<section><h3>Resposta " + letra(i) + "</h3><p>" + esc(t || "Resposta ainda não carregada.") + "</p></section>";
        }).join("") + "</div>";
    } else {
      html += '<h1 class="tela-enunciado">' + esc(p.enunciado) + '</h1><ol class="tela-opcoes">' + p.opcoes.map(function (o, i) {
        return '<li><span class="letra">' + letra(i) + "</span><span>" + esc(o.replace(/^[A-D]\.\s*/, "")) + "</span></li>";
      }).join("") + "</ol>";
      if (p.tipo === "voto") html += '<p class="tela-nota-teste">Pergunta teste: não vale pontos. Serve para testar o celular antes das perguntas-relâmpago.</p>';
    }
    return html + "</div>" + rodapeTela(respostasTexto());
  }

  function telaResultado(p, r) {
    var total = r.total || 0;
    var dividida = p.tipo === "decisao" && r.notas && r.notas.length;
    var html = topoTela(p.titulo + ": resultado", false) + '<div class="tela-corpo' + (dividida ? " tela-dividida" : "") + '"><div>' +
      '<h1 class="tela-enunciado menor">' + esc(p.enunciado) + '</h1><ul class="tela-barras">' +
      r.contagem.map(function (n, i) {
        var pct = total ? Math.round((n / total) * 100) : 0;
        var nome = p.tipo === "cego" ? "Resposta " + letra(i) + (r.autores && r.autores[i] ? ": " + r.autores[i] : "") : p.opcoes[i];
        var certa = p.tipo === "quiz" && r.correta === i;
        return '<li class="' + (certa ? "certa" : "") + '"><div class="barra-rotulo"><span>' + esc(nome) + "</span><b>" + n + " (" + pct + "%)</b></div>" +
          '<div class="barra"><span style="width:' + pct + '%"></span></div></li>';
      }).join("") + "</ul></div>";
    if (p.tipo === "quiz") {
      html += '<p class="tela-explicacao">A resposta certa era ' + esc(p.opcoes[r.correta]) + ". " + esc(r.explicacao || "") + "</p>";
    }
    if (p.tipo === "voto") {
      html += '<p class="tela-explicacao">Pergunta teste, sem resposta certa e sem pontos. É assim que aparece o resultado de cada pergunta: ' +
        "nas perguntas-relâmpago, a resposta certa vem em verde, com a explicação.</p>";
    }
    if (dividida) {
      var grupos = p.opcoes.map(function (o, i) {
        var notas = r.notas.filter(function (n) { return n.escolha === i; }).slice(0, 2);
        if (!notas.length) return "";
        return "<section><h3>" + esc(o) + "</h3>" + notas.map(function (n) {
          return "<p>" + esc(n.nota) + " <span>(" + esc(n.nome) + ")</span></p>";
        }).join("") + "</section>";
      }).join("");
      html += '<div class="tela-notas">' + grupos + "</div>";
    }
    return html + "</div>" + rodapeTela(fmt(total) + " respostas");
  }

  function telaPlacar(lista) {
    return topoTela("Placar", false) + '<div class="tela-corpo"><ol class="tela-placar">' +
      (lista.length ? lista.map(function (l) {
        return '<li><span class="pos">' + l.posicao + "º</span><span>" + esc(l.nome) + "</span><b>" + fmt(l.pontos) + "</b></li>";
      }).join("") : "<li><span></span><span>Ainda não há pontos.</span><b></b></li>") +
      "</ol></div>" + rodapeTela(fmt(estado.jogadores) + " participantes");
  }

  function telaPodio(lista) {
    var tres = lista.slice(0, 3);
    return topoTela("Pódio", false) + '<div class="tela-corpo"><div class="tela-podio">' +
      (tres.length ? tres.map(function (l, i) {
        return '<section class="' + (i === 0 ? "primeiro" : "") + '"><div class="pos">' + l.posicao + 'º</div><div class="nome">' + esc(l.nome) +
          '</div><div class="pts">' + fmt(l.pontos) + " pontos</div></section>";
      }).join("") : "<p>Ainda não há pontos.</p>") + "</div></div>";
  }

  /* O caso no telão: a mesma página do buscador, ampliada para o projetor */
  function mostrarCaso(id) {
    tela.hidden = true;
    telaCaso.hidden = false;
    var entrando = !emCaso;
    emCaso = true;
    if (!entrando && capituloFrame === id) return;
    capituloFrame = id;
    var alvo = "#/caso/" + encodeURIComponent(id);
    var w = null;
    var carregado = false;
    try {
      w = frame.contentWindow;
      carregado = !!(w && w.location && /modo=telao/.test(w.location.search));
    } catch (e) { carregado = false; }
    if (carregado) {
      if (w.location.hash !== alvo) w.location.hash = alvo;
    } else {
      frame.src = "index.html?modo=telao" + alvo;
    }
  }

  function renderTela() {
    if (!estado || modoControle) return;
    var e = estado;
    if (e.tela === "caso" && e.capitulo) { mostrarCaso(e.capitulo); return; }
    emCaso = false;
    telaCaso.hidden = true;
    tela.hidden = false;
    var assinatura = [e.tela, e.pergunta ? e.pergunta.id : "", e.pergunta && e.pergunta.textos ? e.pergunta.textos.join("¦").length : "",
      e.resultado ? JSON.stringify(e.resultado) : "", e.placar ? JSON.stringify(e.placar) : "",
      e.tela === "espera" || e.tela === "leitura" ? e.jogadores + ":" + (e.recentes || []).join(",") : "", painel ? painel.sala : ""].join("|");
    if (assinatura !== assinaturaTela) {
      assinaturaTela = assinatura;
      if (e.tela === "aberta" && e.pergunta) tela.innerHTML = telaAberta(e.pergunta);
      else if (e.tela === "resultado" && e.pergunta && e.resultado) tela.innerHTML = telaResultado(e.pergunta, e.resultado);
      else if (e.tela === "placar") tela.innerHTML = telaPlacar(e.placar || []);
      else if (e.tela === "podio") tela.innerHTML = telaPodio(e.placar || []);
      else if (e.tela === "regras") tela.innerHTML = telaRegras();
      else if (e.tela === "leitura") tela.innerHTML = telaLeitura();
      else if (e.tela === "abertura") tela.innerHTML = telaAbertura();
      else if (e.tela === "conclusao") tela.innerHTML = telaConclusao();
      else tela.innerHTML = telaEspera();
      ajustarTela();
    }
    var rod = tela.querySelector("[data-rodape]");
    if (rod && e.tela === "aberta") rod.textContent = respostasTexto();
    marcarTempo();
  }

  // Em projetores de resolução menor, encolhe o conteúdo até caber na tela. No resultado da decisão,
  // antes de encolher demais, mostra menos justificativas por alternativa.
  function ajustarTela() {
    var corpo = tela.querySelector(".tela-corpo");
    if (!corpo || tela.hidden) return;
    var ajuste = 1;
    corpo.style.setProperty("--ajuste", "1");
    function sobra() { return corpo.scrollHeight > corpo.clientHeight + 1; }
    function encolher(ate) {
      while (sobra() && ajuste > ate) {
        ajuste = Math.round((ajuste - 0.05) * 100) / 100;
        corpo.style.setProperty("--ajuste", String(ajuste));
      }
    }
    function tirarNotas(minimo) {
      while (sobra()) {
        var maior = null, maiorN = minimo;
        [].slice.call(corpo.querySelectorAll(".tela-notas section")).forEach(function (sec) {
          var n = sec.querySelectorAll("p").length;
          if (n > maiorN) { maior = sec; maiorN = n; }
        });
        if (!maior) break;
        var ps = maior.querySelectorAll("p");
        if (ps.length > 1) ps[ps.length - 1].remove();
        else maior.remove();
      }
    }
    encolher(0.8);
    tirarNotas(1);
    encolher(0.6);
    tirarNotas(0);
  }
  window.addEventListener("resize", function () { if (!modoControle && !emCaso) ajustarTela(); });

  setInterval(marcarTempo, 250);
  function marcarTempo() {
    var t = tela.querySelector("[data-tempo]");
    if (t) t.textContent = prazo ? segundosRestantes() + " s" : "";
    var tl = tela.querySelector("[data-tempo-leitura]");
    if (tl && estado && estado.tela === "leitura") {
      var r = segundosRestantes();
      tl.textContent = relogio(r);
      tl.classList.toggle("final", r > 0 && r <= 30);
      tl.classList.toggle("esgotado", r === 0);
      var tx = tela.querySelector("[data-leitura-texto]");
      if (tx) tx.textContent = r ? TEXTO_LEITURA : FIM_LEITURA;
      detalheEl.textContent = descricaoEstado();
    }
    if (estado && estado.tela === "aberta") detalheEl.textContent = descricaoEstado();
    marcarRelogio();
  }

  /* Cronômetro da apresentação: o tempo corrido e o bloco atual (10 de apresentação, 5 de resposta e 10 de discussão) */
  function segundosApresentacao() { return inicioApresentacao ? Math.max(0, (Date.now() - inicioApresentacao) / 1000) : null; }
  function corrido(seg) {
    var s = Math.max(0, Math.floor(seg));
    return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
  }
  function relogioParado() { return !estado || typeof estado.apresentacao !== "number"; }
  function precisaComecar(i) { return i === 0 && relogioParado(); }
  function marcarRelogio() {
    if (!relogioEl) return;
    var seg = segundosApresentacao();
    var et = ROTEIRO[passoAtual()];
    var bloco = BLOCOS[(et && et.bloco) || "apresentacao"];
    var html, atrasado = false;
    if (seg === null) {
      html = "Cronômetro da apresentação parado. <span>O primeiro Avançar começa a contar.</span>";
    } else {
      atrasado = seg > bloco.ate;
      html = "<b>" + corrido(seg) + "</b> de 25:00 <span>" + bloco.nome + (atrasado ? ": passou de " : " até ") + corrido(bloco.ate) + "</span>";
    }
    if (html !== ultimoRelogio) { relogioEl.innerHTML = html; ultimoRelogio = html; }
    relogioEl.classList.toggle("atrasado", atrasado);
  }

  /* ---------------- controles ---------------- */
  function montarSeletor() {
    seletor.innerHTML = ROTEIRO.map(function (et, i) {
      return '<option value="' + i + '">' + (i + 1) + ". " + esc(et.rotulo) + "</option>";
    }).join("");
  }
  seletor.addEventListener("change", function () { seletorTocado = true; });

  function descricaoEstado() {
    if (!estado) return conectado ? "Conectando ao servidor do jogo…" : "Sem conexão com o servidor do jogo. Tentando de novo.";
    if (!conectado) return "Sem conexão com o servidor do jogo. Tentando de novo.";
    var e = estado, p = e.pergunta;
    if (e.tela === "espera") {
      return fmt(e.jogadores) + (e.jogadores === 1 ? " participante" : " participantes") + " na sala" + (painel ? " " + painel.sala : "") +
        (painel && painel.equipe ? ", sem contar " + fmt(painel.equipe) + " do Grupo 7" : "") + ".";
    }
    if (e.tela === "aberta" && p) {
      var s = segundosRestantes();
      return respostasTexto() + ". " + (s > 0 ? "Faltam " + s + " s." : "Tempo esgotado.");
    }
    if (e.tela === "resultado" && p) {
      var autores = p.tipo === "cego" ? (e.resultado && e.resultado.autores ? " Autores revelados." : " Autores ainda ocultos.") : "";
      return fmt((e.resultado && e.resultado.total) || 0) + " respostas." + autores;
    }
    if (e.tela === "placar" || e.tela === "podio") return fmt(e.jogadores) + " participantes.";
    if (e.tela === "regras") return "O telão mostra as regras do jogo. " + fmt(e.jogadores) + " participantes.";
    if (e.tela === "leitura") {
      var rl = segundosRestantes();
      return (rl ? "Leitura do caso: faltam " + relogio(rl) + ". " : "Leitura do caso encerrada. Avance para as regras do jogo. ") +
        fmt(e.jogadores) + (e.jogadores === 1 ? " participante" : " participantes") +
        (painel && painel.equipe ? ", sem contar " + fmt(painel.equipe) + " do Grupo 7" : "") + ".";
    }
    if (e.tela === "caso") return "O telão mostra a pesquisa do caso. Role a página com o mouse, se precisar.";
    if (e.tela === "abertura") return "O telão mostra a abertura, com o roteiro dos 25 minutos.";
    if (e.tela === "conclusao") return "O telão mostra a conclusão. Para retomar um ponto, a tecla B abre o buscador.";
    return "";
  }

  function avisoAtual(prox) {
    if (aviso) return aviso;
    if (prox && prox.tela === "aberta" && (prox.pergunta === "cego1" || prox.pergunta === "cego2") && painel) {
      var c = painel.conteudo && painel.conteudo[prox.pergunta];
      var completo = c && ["A", "B", "C"].every(function (k) { return c[k] && c[k].texto; });
      if (!completo) return "Antes de avançar, carregue as três respostas deste teste cego em Editar teste cego.";
    }
    return "";
  }

  function mostrarAviso(msg) {
    aviso = msg;
    clearTimeout(timerAviso);
    timerAviso = setTimeout(function () { aviso = ""; renderControle(); }, 7000);
    renderControle();
  }

  function renderControle() {
    if (!seletor.options.length) montarSeletor();
    var i = passoAtual();
    var atual = ROTEIRO[i];
    var prox = ROTEIRO[i + 1];
    var comecar = precisaComecar(i);
    agoraEl.textContent = atual ? atual.rotulo : "Fora do roteiro";
    detalheEl.textContent = descricaoEstado();
    proximoEl.textContent = comecar ? "Começar a apresentação: o cronômetro começa a contar" : (prox ? prox.rotulo : "Fim do roteiro");
    bAvancar.disabled = ocupado || (!prox && !comecar) || !painel;
    bVoltar.disabled = ocupado || i <= 0 || !painel;
    Array.prototype.forEach.call(seletor.options, function (o, k) {
      var texto = (k + 1) + ". " + ROTEIRO[k].rotulo + (k === i ? " (agora)" : "");
      if (o.textContent !== texto) o.textContent = texto;
    });
    if (document.activeElement !== seletor && !seletorTocado) seletor.value = String(Math.min(Math.max(i + 1, 0), ROTEIRO.length - 1));
    var msg = avisoAtual(prox);
    avisoEl.textContent = msg;
    avisoEl.hidden = !msg;
    var rec = document.getElementById("botao-recomendacao");
    if (estado) rec.textContent = estado.recomendacao ? "Bloquear recomendação" : "Liberar recomendação";
    marcarRelogio();
    medirControle();
  }

  function executar(promessa) {
    ocupado = true;
    renderControle();
    return promessa.then(function () {
      return Promise.all([recarregarPainel(), buscarEstado()]);
    }).catch(function (e) {
      mostrarAviso(e && e.message ? e.message : "Não foi possível concluir. Tente de novo.");
    }).then(function () {
      ocupado = false;
      renderControle();
    });
  }

  function executarEtapa(i) {
    var et = ROTEIRO[i];
    if (!et || ocupado || !painel) return;
    var cadeia = Promise.resolve();
    if (et.liberar) cadeia = cadeia.then(function () { return admin("POST", "/api/admin/recomendacao", { liberar: true }); });
    if (typeof et.revelar === "boolean") {
      cadeia = cadeia.then(function () { return admin("POST", "/api/admin/revelar", { pergunta: et.pergunta, revelar: et.revelar }); });
    }
    cadeia = cadeia.then(function () {
      var corpo = { tela: et.tela };
      if (et.pergunta) corpo.pergunta = et.pergunta;
      if (et.capitulo) corpo.capitulo = et.capitulo;
      return admin("POST", "/api/admin/tela", corpo);
    }).then(function () { ultimoPasso = i; });
    executar(cadeia);
  }

  function avancar() {
    if (ocupado || !painel) return;
    var i = passoAtual();
    // na abertura, o primeiro Avançar só começa o cronômetro: a tela continua a mesma durante a introdução
    if (precisaComecar(i)) { executar(admin("POST", "/api/admin/relogio", { acao: "iniciar" })); return; }
    if (i + 1 < ROTEIRO.length) executarEtapa(i + 1);
  }
  function voltar() {
    if (ocupado || !painel) return;
    var i = passoAtual();
    if (i > 0) executarEtapa(i - 1);
  }

  function confirmar(texto) {
    return new Promise(function (resolve) {
      document.getElementById("texto-confirmar").textContent = texto;
      var sim = document.getElementById("confirmar-sim");
      var nao = document.getElementById("confirmar-nao");
      function fim(v) { sim.onclick = null; nao.onclick = null; dConfirmar.close(); resolve(v); }
      sim.onclick = function () { fim(true); };
      nao.onclick = function () { fim(false); };
      dConfirmar.showModal();
    });
  }

  controle.addEventListener("click", function (ev) {
    var b = ev.target.closest("[data-acao]");
    if (!b) return;
    var acao = b.getAttribute("data-acao");
    if (acao === "avancar") avancar();
    else if (acao === "voltar") voltar();
    else if (acao === "ir") { seletorTocado = false; executarEtapa(Number(seletor.value)); }
    else if (acao === "recomendacao") executar(admin("POST", "/api/admin/recomendacao", { liberar: !(estado && estado.recomendacao) }));
    else if (acao === "editar-cego") abrirEditorCego();
    else if (acao === "buscador") alternarBuscador();
    else if (acao === "relogio") {
      confirmar("Reiniciar o cronômetro da apresentação a partir de 0:00?").then(function (ok) {
        if (ok) executar(admin("POST", "/api/admin/relogio", { acao: "iniciar" }));
      });
    }
    else if (acao === "zerar") {
      confirmar("Zerar todas as respostas, os pontos e o cronômetro e voltar à abertura? Os participantes continuam cadastrados. Use depois do ensaio, antes da apresentação.").then(function (ok) {
        if (ok) { ultimoPasso = -1; executar(admin("POST", "/api/admin/zerar", { tudo: false })); }
      });
    }
    else if (acao === "apagar") {
      confirmar("Apagar todos os participantes, respostas e pontos? Não dá para desfazer. Use depois da aula para apagar os dados da turma.").then(function (ok) {
        if (ok) { ultimoPasso = -1; executar(admin("POST", "/api/admin/zerar", { tudo: true })); }
      });
    }
    else if (acao === "sair") {
      chave = "";
      emailAdmin = "";
      gravarLocal("gemeos.email", "");
      painel = null;
      gravarLocal("gemeos.chave", "");
      clearTimeout(timerPainel);
      mostrarAcesso("");
    }
  });
  document.getElementById("esconder").addEventListener("click", alternarControles);
  tela.addEventListener("click", function (ev) {
    if (ev.target.closest("[data-abrir-buscador]")) { abrirBuscador(); return; }
    if (ev.target.closest(".logo-tela, .logo-espera")) alternarControles();
  });

  /* Buscador sobre o telão: para mostrar qualquer pesquisa na discussão e voltar ao ponto em que o telão estava */
  function abrirBuscador() {
    if (modoControle || !buscador.hidden) return;
    buscador.hidden = false;
    chaveBuscador = chaveEstado(estado);
    if (!frameBuscador.getAttribute("src")) frameBuscador.src = "index.html?modo=telao&buscador=1#/";
    setTimeout(function () { try { frameBuscador.contentWindow.focus(); } catch (e) { /* sem foco */ } }, 80);
  }
  function fecharBuscador() {
    if (buscador.hidden) return;
    buscador.hidden = true;
    try { window.focus(); } catch (e) { /* sem foco */ }
  }
  function alternarBuscador() { if (buscador.hidden) abrirBuscador(); else fecharBuscador(); }
  buscador.addEventListener("click", function (ev) {
    if (ev.target.closest("[data-fechar-buscador]")) fecharBuscador();
  });

  /* Teclado e passador de slides: setas e Page Up/Down avançam e voltam */
  function podeUsarAtalho() {
    return !!chave && acesso.hidden && !document.querySelector("dialog[open]");
  }
  document.addEventListener("keydown", function (ev) {
    if (ev.target.matches && ev.target.matches("input, textarea, select")) return;
    if (!podeUsarAtalho()) return;
    if (ev.key === "c" || ev.key === "C") alternarControles();
    else if (ev.key === "b" || ev.key === "B") alternarBuscador();
    else if (ev.key === "Escape" && !buscador.hidden) fecharBuscador();
    else if (ev.key === "ArrowRight" || ev.key === "PageDown") { ev.preventDefault(); avancar(); }
    else if (ev.key === "ArrowLeft" || ev.key === "PageUp") { ev.preventDefault(); voltar(); }
  });
  window.addEventListener("message", function (ev) {
    if (ev.origin !== location.origin || !ev.data || !ev.data.gemeos || !podeUsarAtalho()) return;
    if (ev.data.gemeos === "alternar-controles") alternarControles();
    else if (ev.data.gemeos === "fechar-buscador") fecharBuscador();
    else if (ev.data.gemeos === "avancar") avancar();
    else if (ev.data.gemeos === "voltar") voltar();
  });

  /* ---------------- editor do teste cego ---------------- */
  function perguntaInfo(id) {
    if (!painel) return null;
    return painel.perguntas.filter(function (p) { return p.id === id; })[0] || null;
  }

  function abrirEditorCego() {
    if (!painel) return;
    abaCego = "cego1";
    montarEditor();
    document.getElementById("msg-cego").textContent = "";
    dCego.showModal();
  }

  function montarEditor() {
    Array.prototype.forEach.call(dCego.querySelectorAll("[data-aba]"), function (b) {
      b.setAttribute("aria-selected", b.getAttribute("data-aba") === abaCego ? "true" : "false");
    });
    var info = perguntaInfo(abaCego);
    document.getElementById("enunciado-cego").textContent = info ? info.enunciado : "";
    var valor = (painel.conteudo && painel.conteudo[abaCego]) || {};
    document.getElementById("campos-cego").innerHTML = ["A", "B", "C"].map(function (k) {
      var item = valor[k] || {};
      return '<div class="linha-ia"><label class="campo"><span>Resposta ' + k + '</span><textarea name="texto' + k + '" maxlength="2500">' + esc(item.texto || "") + "</textarea></label>" +
        '<label class="campo"><span>Quem escreveu</span><input name="ia' + k + '" maxlength="40" placeholder="Gemini, ChatGPT ou Claude" value="' + esc(item.ia || "") + '"></label></div>';
    }).join("");
  }

  dCego.addEventListener("click", function (ev) {
    var aba = ev.target.closest("[data-aba]");
    if (aba) { abaCego = aba.getAttribute("data-aba"); montarEditor(); document.getElementById("msg-cego").textContent = ""; return; }
    if (ev.target.closest("[data-fechar-cego]")) dCego.close();
  });

  fCego.addEventListener("submit", function (ev) {
    ev.preventDefault();
    var valor = {};
    ["A", "B", "C"].forEach(function (k) {
      valor[k] = { texto: fCego["texto" + k].value, ia: fCego["ia" + k].value };
    });
    var msg = document.getElementById("msg-cego");
    msg.textContent = "Salvando…";
    admin("POST", "/api/admin/conteudo", { chave: abaCego, valor: valor }).then(function () {
      return recarregarPainel();
    }).then(function () {
      msg.textContent = "Respostas salvas.";
      renderControle();
    }).catch(function (e) { msg.textContent = e.message || "Não foi possível salvar."; });
  });

  /* ---------------- início ---------------- */
  montarSeletor();
  aplicarModo();
  if (!API) {
    tela.innerHTML = '<p style="padding:3rem">Configure o endereço da API em assets/config.js.</p>';
    return;
  }
  cicloEstado();
  if (chave) { esconderAcesso(); cicloPainel(); } else { mostrarAcesso(""); }
})();
