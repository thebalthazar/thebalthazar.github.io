/* Gêmeos: resultados da aula.
   Abre pelo link do professor (acesso só de leitura, com o código depois de #acesso=) ou pelos controles do telão,
   no navegador em que o apresentador entrou. Mostra o resumo da aula, a votação do dilema com as justificativas,
   as perguntas-relâmpago com acertos e tempos de resposta, o teste cego, o aquecimento, a participação de cada pessoa
   e a linha do tempo, com os blocos de 10, 5 e 10 minutos. Atualiza sozinha a cada 15 segundos e tem botões para
   imprimir ou salvar em PDF e baixar a planilha (CSV). As respostas dos integrantes do Grupo 7 ficam fora. */
(function () {
  "use strict";

  var API = ((window.GEMEOS_CONFIG || {}).api || "").replace(/\/+$/, "");
  var G = window.GEMEOS || { capitulos: [] };
  var porCapitulo = {};
  (G.capitulos || []).forEach(function (c) { porCapitulo[c.id] = c; });
  var alvo = document.getElementById("relatorio");
  var INTERVALO = 15000;
  var FUSO = "America/Sao_Paulo";
  var BLOCOS = [
    { nome: "Apresentação", previsto: "0:00 a 10:00" },
    { nome: "Resposta da turma", previsto: "10:00 a 15:00" },
    { nome: "Discussão", previsto: "15:00 a 25:00" },
  ];

  function lerLocal(k) { try { return localStorage.getItem(k) || ""; } catch (e) { return ""; } }
  function gravarLocal(k, v) { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch (e) { /* sem armazenamento */ } }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  }
  function fmt(n) { return Number(n || 0).toLocaleString("pt-BR"); }
  function pct(n, total) { return total ? Math.round((n / total) * 100) + "%" : "0%"; }
  function mmss(seg) {
    var s = Math.max(0, Math.round(seg));
    return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
  }
  function seg(v) { return (Math.round(v * 10) / 10).toLocaleString("pt-BR") + " s"; }
  function hora(iso) { return new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: FUSO }); }
  function minusculaInicial(t) { return t ? t.charAt(0).toLowerCase() + t.slice(1) : t; }

  // Link do professor: o código fica guardado neste navegador e sai da barra de endereço.
  var achado = /(?:^#|&)acesso=([^&]+)/.exec(location.hash);
  if (achado) {
    gravarLocal("gemeos.leitura", decodeURIComponent(achado[1]));
    try { history.replaceState(null, "", location.pathname + location.search); } catch (e) { /* mantém o endereço */ }
  }
  var leitura = lerLocal("gemeos.leitura");
  var chave = lerLocal("gemeos.chave");
  var email = lerLocal("gemeos.email");

  function aviso(texto) {
    alvo.innerHTML = "<h1>Resultados da aula</h1><p>" + texto + "</p>";
  }

  function buscar() {
    var tentativas = [];
    if (chave) tentativas.push({ cab: { "x-admin-key": chave, "x-admin-email": email }, leitura: false });
    if (leitura) tentativas.push({ cab: { "x-leitura": leitura }, leitura: true });
    function tentar(i) {
      return fetch(API + "/api/resultados", { cache: "no-store", headers: tentativas[i].cab }).then(function (r) {
        if (r.status === 401 && i + 1 < tentativas.length) return tentar(i + 1);
        if (!r.ok) { var e = new Error("HTTP " + r.status); e.status = r.status; e.leitura = tentativas[i].leitura; throw e; }
        return r.json();
      });
    }
    return tentar(0);
  }

  // Sem acesso neste aparelho: o professor digita uma vez o código que está no fim do link do e-mail.
  function pedirCodigo(msg) {
    alvo.innerHTML = '<header class="rel-topo"><img class="rel-logo" src="assets/logo-gemeos.svg" width="2924" height="896" alt="gêmeos">' +
      "<h1>Resultados da aula</h1>" +
      '<p class="rel-sub">Abra pelo link de acesso que o Grupo 7 enviou por e-mail ou digite o código que aparece no fim do link, depois de acesso=. ' +
      "O código fica guardado neste aparelho.</p></header>" +
      '<form class="conta-form rel-form" data-acesso novalidate><label class="campo"><span>Código de acesso</span>' +
      '<input name="codigo" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="40" required></label>' +
      '<button class="botao botao-principal" type="submit">Abrir os resultados</button>' +
      '<p class="mensagem mensagem-erro" role="alert"' + (msg ? "" : " hidden") + ">" + esc(msg || "") + "</p></form>" +
      '<p class="rel-nota">Integrantes do Grupo 7: entrem antes na <a href="telao.html">área do apresentador</a> neste navegador.</p>';
    var f = alvo.querySelector("[data-acesso]");
    f.addEventListener("submit", function (ev) {
      ev.preventDefault();
      var codigo = f.codigo.value.trim();
      if (!codigo) { f.codigo.focus(); return; }
      leitura = codigo;
      gravarLocal("gemeos.leitura", codigo);
      parar = false;
      dados = null;
      assinatura = "";
      alvo.innerHTML = "<p>Carregando os resultados…</p>";
      ciclo();
    });
  }

  var dados = null;
  var assinatura = "";
  var timer = null;
  var falhou = false;
  var parar = false;

  function ciclo() {
    clearTimeout(timer);
    buscar().then(function (d) {
      falhou = false;
      dados = d;
      var copia = JSON.stringify([d.estado.tela, d.estado.pergunta, d.estado.capitulo, d.estado.inicio, d.estado.recomendacao,
        d.jogadores, d.perguntas, d.respostas, d.placar, d.eventos]);
      if (copia !== assinatura) { assinatura = copia; montar(d); }
      marcarAtualizacao(d);
    }).catch(function (e) {
      if (e.status === 401) {
        parar = true;
        if (e.leitura) {
          gravarLocal("gemeos.leitura", "");
          leitura = "";
          pedirCodigo("Este código de acesso não confere. Confira o link no e-mail do Grupo 7.");
        } else {
          pedirCodigo("O acesso do apresentador não confere. Entre de novo na área do apresentador, ou use o código de acesso.");
        }
        return;
      }
      falhou = true;
      if (!dados) aviso("Sem conexão com o servidor do jogo. Tentando de novo em instantes.");
      else marcarAtualizacao(dados);
    }).then(function () {
      if (!parar) timer = setTimeout(ciclo, document.hidden ? INTERVALO * 4 : INTERVALO);
    });
  }
  document.addEventListener("visibilitychange", function () { if (!document.hidden && dados && !parar) ciclo(); });

  function marcarAtualizacao(d) {
    var cr = alvo.querySelector("[data-cronometro]");
    if (cr && typeof d.estado.apresentacao === "number") cr.textContent = mmss(d.estado.apresentacao) + " de 25:00";
    var el = alvo.querySelector("[data-atualizado]");
    if (!el) return;
    el.textContent = falhou
      ? "Sem conexão agora. Os números são de " + hora(d.agora) + " e a página tenta de novo sozinha."
      : "Atualizado às " + hora(d.agora) + ". Durante a aula, a página se atualiza sozinha a cada 15 segundos.";
  }

  /* ---------------- rótulos ---------------- */
  function rotuloEtapa(v, porId) {
    if (v.tipo === "relogio") return v.tela === "iniciar" ? "Início do cronômetro da apresentação" : "Cronômetro zerado";
    var p = v.pergunta ? porId[v.pergunta] : null;
    switch (v.tela) {
      case "abertura": return "Abertura";
      case "espera": return "Entrada no jogo, com o QR code";
      case "leitura": return "Leitura do caso no buscador";
      case "regras": return "Regras do jogo";
      case "aberta": return p ? (p.tipo === "decisao" ? "Votação do dilema" : p.titulo) : "Pergunta";
      case "resultado":
        if (!p) return "Resultado";
        if (p.tipo === "quiz") return "Resposta certa da " + minusculaInicial(p.titulo);
        if (p.tipo === "cego") return "Resultado do teste cego";
        if (p.tipo === "decisao") return "Resultado da votação";
        return "Resultado da " + minusculaInicial(p.titulo);
      case "placar": return "Placar";
      case "podio": return "Pódio";
      case "caso": return "Pesquisa no telão: " + (porCapitulo[v.capitulo] ? porCapitulo[v.capitulo].consulta : v.capitulo);
      case "conclusao": return "Conclusão e agradecimento";
      default: return v.tela || "";
    }
  }

  /* ---------------- página ---------------- */
  function montar(d) {
    var porId = {};
    d.perguntas.forEach(function (p) { porId[p.id] = p; });
    var perguntas = d.perguntas.filter(function (p) {
      return p.id !== "cego2" || d.respostas.some(function (r) { return r.pergunta === "cego2"; });
    });
    var porPergunta = {};
    var porJogador = {};
    d.respostas.forEach(function (r) {
      (porPergunta[r.pergunta] = porPergunta[r.pergunta] || []).push(r);
      (porJogador[r.jogador] = porJogador[r.jogador] || []).push(r);
    });
    function lista(id) { return porPergunta[id] || []; }
    function contagem(p) {
      var c = p.opcoes.map(function () { return 0; });
      lista(p.id).forEach(function (r) { if (r.escolha >= 0 && r.escolha < c.length) c[r.escolha] += 1; });
      return c;
    }
    var quizzes = perguntas.filter(function (p) { return p.tipo === "quiz"; });
    var respostasQuiz = d.respostas.filter(function (r) { return porId[r.pergunta] && porId[r.pergunta].tipo === "quiz" && r.correta !== null; });
    var acertosQuiz = respostasQuiz.filter(function (r) { return r.correta; }).length;
    var tempos = respostasQuiz.map(function (r) { return r.tempo; }).filter(function (t) { return typeof t === "number"; });
    var votos = lista("decisao");
    var comNota = votos.filter(function (r) { return String(r.nota || "").trim(); });
    var quando = new Date(d.agora).toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: "numeric", timeZone: FUSO }) + ", " + hora(d.agora);

    var html = '<header class="rel-topo"><img class="rel-logo" src="assets/logo-gemeos.svg" width="2924" height="896" alt="gêmeos">' +
      "<h1>Resultados da aula</h1>" +
      '<p class="rel-sub">Caso do Grupo 7 em Gestão Estratégica de Pessoas, MBA Executivo Insper, Prof. Aloisio B. Buoro. Dados de ' + esc(quando) + ".</p>" +
      '<p class="rel-vivo no-print" data-atualizado></p>' +
      '<p class="rel-acoes no-print"><button class="botao botao-principal" type="button" data-imprimir>Imprimir ou salvar em PDF</button>' +
      '<button class="botao" type="button" data-csv>Baixar planilha (CSV)</button></p></header>';

    // resumo (o segundo item de cada linha já vem pronto para a página)
    var resumo = [
      ["Participantes", esc(fmt(d.jogadores) + (d.equipe ? ", sem contar " + fmt(d.equipe) + " do Grupo 7" : ""))],
      ["Respostas registradas", esc(fmt(d.respostas.length))],
      ["Acertos nas perguntas-relâmpago", esc(respostasQuiz.length ? fmt(acertosQuiz) + " de " + fmt(respostasQuiz.length) + " (" + pct(acertosQuiz, respostasQuiz.length) + ")" : "ainda sem respostas")],
      ["Tempo médio de resposta nas perguntas-relâmpago", esc(tempos.length ? seg(tempos.reduce(function (a, b) { return a + b; }, 0) / tempos.length) : "ainda sem respostas")],
      ["Votos no dilema", esc(fmt(votos.length) + (votos.length ? ", " + fmt(comNota.length) + " com justificativa" : ""))],
    ];
    if (typeof d.estado.apresentacao === "number") resumo.push(["Cronômetro da apresentação", "<span data-cronometro>" + esc(mmss(d.estado.apresentacao) + " de 25:00") + "</span>"]);
    resumo.push(["No telão agora", esc(rotuloEtapa({ tipo: "tela", tela: d.estado.tela, pergunta: d.estado.pergunta, capitulo: d.estado.capitulo }, porId))]);
    html += '<section><h2>Resumo da aula</h2><dl class="rel-resumo">' + resumo.map(function (x) {
      return "<div><dt>" + esc(x[0]) + "</dt><dd>" + x[1] + "</dd></div>";
    }).join("") + "</dl></section>";

    // votação do dilema, com todas as justificativas
    var dp = porId.decisao;
    if (dp) {
      var cd = contagem(dp);
      html += '<section><h2>Votação do dilema</h2><p class="rel-enunciado">' + esc(dp.enunciado) + "</p>" +
        tabela(["Alternativa", "Votos", "%"], dp.opcoes.map(function (o, i) { return [esc(o), num(fmt(cd[i])), num(pct(cd[i], votos.length))]; })) +
        '<p class="rel-total">' + fmt(votos.length) + (votos.length === 1 ? " voto." : " votos.") + " A votação é individual, pelo celular, e não vale pontos.</p>";
      if (comNota.length) {
        html += "<h3>Justificativas</h3>";
        dp.opcoes.forEach(function (o, i) {
          var notas = comNota.filter(function (r) { return r.escolha === i; });
          if (!notas.length) return;
          html += '<p class="rel-alt">' + esc(o) + '</p><ul class="rel-notas">' + notas.map(function (r) {
            return "<li>" + esc(r.nota) + ' <span class="rel-autor">(' + esc(r.participante) + ")</span></li>";
          }).join("") + "</ul>";
        });
      } else {
        html += '<p class="rel-autor">Nenhuma justificativa registrada ainda.</p>';
      }
      html += "</section>";
    }

    // perguntas-relâmpago, com acertos e tempos
    if (quizzes.length) {
      html += "<section><h2>Perguntas-relâmpago</h2>";
      quizzes.forEach(function (p) {
        var rs = lista(p.id);
        var c = contagem(p);
        var temCerta = typeof p.correta === "number";
        html += "<h3>" + esc(p.titulo) + '</h3><p class="rel-enunciado">' + esc(p.enunciado) + "</p>" +
          tabela(["Alternativa", "Respostas", "%"], p.opcoes.map(function (o, i) {
            return [temCerta && i === p.correta ? '<span class="rel-certa">' + esc(o) + " (certa)</span>" : esc(o), num(fmt(c[i])), num(pct(c[i], rs.length))];
          }));
        if (!rs.length) {
          html += '<p class="rel-total">' + (temCerta ? "Sem respostas." : "A pergunta ainda não foi feita.") + "</p>";
          return;
        }
        var certas = rs.filter(function (r) { return r.correta === true; });
        var ts = rs.map(function (r) { return r.tempo; }).filter(function (t) { return typeof t === "number"; });
        var primeiro = certas.filter(function (r) { return typeof r.tempo === "number"; }).sort(function (a, b) { return a.tempo - b.tempo; })[0];
        html += '<p class="rel-total">' +
          (temCerta ? "Acertos: " + fmt(certas.length) + " de " + fmt(rs.length) + " (" + pct(certas.length, rs.length) + "). " : "") +
          (ts.length ? "Tempo médio de resposta: " + seg(ts.reduce(function (a, b) { return a + b; }, 0) / ts.length) + ". " : "") +
          (primeiro ? "Acerto mais rápido: " + esc(primeiro.participante) + ", em " + seg(primeiro.tempo) + ". " : "") +
          (p.explicacao ? esc(p.explicacao) : "") + "</p>";
      });
      html += "</section>";
    }

    // teste cego
    perguntas.filter(function (p) { return p.tipo === "cego"; }).forEach(function (p) {
      var c = contagem(p);
      var tp = lista(p.id).length;
      var autores = p.autores || [];
      html += "<section><h2>" + esc(p.titulo) + '</h2><p class="rel-enunciado">' + esc(p.enunciado) + "</p>" +
        tabela(["Resposta", "Escrita por", "Votos", "%"], p.opcoes.map(function (o, i) {
          return [esc(o), esc(autores[i] || "revelado no telão, no fim do jogo"), num(fmt(c[i])), num(pct(c[i], tp))];
        })) + '<p class="rel-total">' + fmt(tp) + (tp === 1 ? " voto." : " votos.") + "</p></section>";
    });

    // aquecimento
    var aq = porId.aquecimento;
    if (aq) {
      var ca = contagem(aq);
      var ta = lista("aquecimento").length;
      html += "<section><h2>" + esc(aq.titulo) + '</h2><p class="rel-enunciado">' + esc(aq.enunciado) + " Não vale pontos: serve para testar o celular.</p>" +
        tabela(["Resposta", "Votos", "%"], aq.opcoes.map(function (o, i) { return [esc(o), num(fmt(ca[i])), num(pct(ca[i], ta))]; })) + "</section>";
    }

    // participação de cada pessoa e placar
    html += "<section><h2>Participação e placar</h2>" + (d.placar.length
      ? tabela(["Posição", "Participante", "Respostas", "Acertos", "Voto no dilema", "Pontos"], d.placar.map(function (l) {
          var rs = porJogador[l.jogador] || [];
          var voto = rs.filter(function (r) { return r.pergunta === "decisao"; })[0];
          var acertos = rs.filter(function (r) { return r.correta === true; }).length;
          return [esc(l.posicao) + "º", esc(l.nome), num(fmt(rs.length)), num(fmt(acertos)), voto ? esc(voto.resposta) : '<span class="rel-autor">não votou</span>', num(fmt(l.pontos))];
        }))
      : "<p>Ainda não há participantes.</p>") + "</section>";

    html += linhaDoTempo(d, porId);

    html += '<p class="rel-nota">Os nomes aparecem como primeiro nome e inicial do sobrenome, como no placar da aula. ' +
      "As respostas dos integrantes do Grupo 7 não entram nos números. O tempo de resposta conta da abertura da pergunta até o envio. " +
      "A planilha traz uma linha por resposta, com o tempo, o horário e a justificativa da votação.</p>";

    alvo.innerHTML = html;
    document.title = "Resultados da aula: Gêmeos";
    alvo.querySelector("[data-imprimir]").addEventListener("click", function () { window.print(); });
    alvo.querySelector("[data-csv]").addEventListener("click", function () { baixarCsv(d, perguntas); });
  }

  /* Linha do tempo: cada etapa com o horário, o tempo no cronômetro e a duração, mais os três blocos do professor */
  function linhaDoTempo(d, porId) {
    var ev = d.eventos.slice();
    if (!ev.length) return "<section><h2>Linha do tempo da aula</h2><p>A apresentação ainda não começou.</p></section>";
    var inicio = d.estado.inicio ? Date.parse(d.estado.inicio) : null;
    var agora = Date.parse(d.agora);
    function noCronometro(t) {
      if (inicio === null) return "";
      return t < inicio - 500 ? "antes do início" : mmss((t - inicio) / 1000);
    }
    var telas = ev.filter(function (v) { return v.tipo === "tela"; });
    var linhas = ev.map(function (v, k) {
      var t = Date.parse(v.em);
      var proximo = ev[k + 1] ? Date.parse(ev[k + 1].em) : null;
      var ultimoTela = v.tipo === "tela" && v === telas[telas.length - 1];
      var duracao = proximo !== null ? mmss((proximo - t) / 1000)
        : (ultimoTela && agora - t < 3 * 3600 * 1000 ? "em andamento" : "");
      return [esc(hora(v.em)), num(esc(noCronometro(t))), esc(rotuloEtapa(v, porId)), num(esc(duracao))];
    });

    // blocos: a apresentação vai até a abertura da votação, a resposta até a etapa seguinte, e a discussão segue daí
    var iVoto = -1;
    for (var k = 0; k < telas.length; k++) {
      if (telas[k].tela === "aberta" && telas[k].pergunta === "decisao") { iVoto = k; break; }
    }
    var base = inicio !== null ? inicio : Date.parse(telas.length ? telas[0].em : ev[0].em);
    function rel(t) { return mmss((t - base) / 1000); }
    var real = ["em andamento", "ainda não começou", "ainda não começou"];
    if (iVoto >= 0) {
      var tVoto = Date.parse(telas[iVoto].em);
      real[0] = "0:00 a " + rel(tVoto) + " (" + mmss((tVoto - base) / 1000) + ")";
      var depois = telas[iVoto + 1];
      if (depois) {
        var tFim = Date.parse(depois.em);
        real[1] = rel(tVoto) + " a " + rel(tFim) + " (" + mmss((tFim - tVoto) / 1000) + ")";
        real[2] = "a partir de " + rel(tFim);
      } else {
        real[1] = "a partir de " + rel(tVoto) + ", em andamento";
      }
    }
    return "<section><h2>Linha do tempo da aula</h2>" +
      '<p class="rel-enunciado">Os 25 minutos seguem a divisão proposta pelo professor. O tempo real conta a partir do cronômetro da apresentação.</p>' +
      tabela(["Bloco", "Previsto", "Real"], BLOCOS.map(function (b, i) { return [esc(b.nome), esc(b.previsto), esc(real[i])]; })) +
      "<h3>Etapas</h3>" + tabela(["Horário", "Cronômetro", "Etapa", "Duração"], linhas) + "</section>";
  }

  function baixarCsv(d, perguntas) {
    var ordem = {};
    perguntas.forEach(function (p, i) { ordem[p.id] = i; });
    var porId = {};
    d.perguntas.forEach(function (p) { porId[p.id] = p; });
    var linhas = d.respostas.filter(function (r) { return ordem[r.pergunta] !== undefined; }).sort(function (a, b) {
      return ordem[a.pergunta] - ordem[b.pergunta] || Date.parse(a.em) - Date.parse(b.em);
    });
    var cab = ["Participante", "Pergunta", "Enunciado", "Resposta", "Certa", "Tempo de resposta (s)", "Horário", "Pontos", "Justificativa"];
    var corpo = linhas.map(function (r) {
      var p = porId[r.pergunta];
      return [r.participante, p.titulo, p.enunciado, r.resposta, r.correta === null ? "" : (r.correta ? "sim" : "não"),
        typeof r.tempo === "number" ? String(Math.round(r.tempo * 10) / 10).replace(".", ",") : "", hora(r.em), r.pontos, r.nota || ""];
    });
    var csv = "﻿" + [cab].concat(corpo).map(function (linha) {
      return linha.map(function (c) { return '"' + String(c == null ? "" : c).replace(/"/g, '""') + '"'; }).join(";");
    }).join("\r\n");
    var url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    var link = document.createElement("a");
    var dia = new Date(d.agora).toLocaleDateString("en-CA", { timeZone: FUSO });
    link.href = url;
    link.download = "gemeos-resultados-" + dia + ".csv";
    document.body.appendChild(link);
    link.click();
    setTimeout(function () { URL.revokeObjectURL(url); link.remove(); }, 1500);
  }

  function num(v) { return { num: true, html: v }; }

  function tabela(cabecalho, linhas) {
    return '<table class="rel-tabela"><thead><tr>' + cabecalho.map(function (c, i) {
      return "<th" + (i > 0 && /^(Votos|Respostas|Pontos|Acertos|%|Cronômetro|Duração)$/.test(c) ? ' class="num"' : "") + ">" + esc(c) + "</th>";
    }).join("") + "</tr></thead><tbody>" + linhas.map(function (l) {
      return "<tr>" + l.map(function (c) {
        return c && c.num ? '<td class="num">' + c.html + "</td>" : "<td>" + c + "</td>";
      }).join("") + "</tr>";
    }).join("") + "</tbody></table>";
  }

  if (!API) aviso("O endereço do servidor do jogo não está configurado.");
  else if (!chave && !leitura) pedirCodigo("");
  else ciclo();
})();
