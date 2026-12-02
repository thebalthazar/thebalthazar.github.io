/* Gêmeos: resultados da aula para o professor.
   Abre pelos controles do telão, no mesmo navegador em que o apresentador entrou.
   Mostra participação, votação do dilema com as justificativas, teste cego, perguntas-relâmpago,
   aquecimento e placar, com botões para imprimir ou salvar em PDF e baixar a planilha (CSV).
   Respostas dos integrantes do Grupo 7 ficam fora dos números. */
(function () {
  "use strict";

  var API = ((window.GEMEOS_CONFIG || {}).api || "").replace(/\/+$/, "");
  var alvo = document.getElementById("relatorio");

  function lerLocal(k) { try { return localStorage.getItem(k) || ""; } catch (e) { return ""; } }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  }
  function fmt(n) { return Number(n || 0).toLocaleString("pt-BR"); }
  function pct(n, total) { return total ? Math.round((n / total) * 100) + "%" : "0%"; }

  var chave = lerLocal("gemeos.chave");
  var email = lerLocal("gemeos.email");

  function admin(caminho) {
    return fetch(API + caminho, { cache: "no-store", headers: { "x-admin-key": chave, "x-admin-email": email } }).then(function (r) {
      if (!r.ok) { var e = new Error("HTTP " + r.status); e.status = r.status; throw e; }
      return r.json();
    });
  }

  function aviso(texto) {
    alvo.innerHTML = '<h1>Resultados da aula</h1><p>' + texto + "</p>";
  }

  if (!API) { aviso("O endereço do servidor do jogo não está configurado."); return; }
  if (!chave) {
    aviso('Entre primeiro na <a href="telao.html">área do apresentador</a> neste navegador e abra esta página pelos controles do telão.');
    return;
  }

  Promise.all([admin("/api/admin/painel"), admin("/api/admin/exportar")]).then(function (res) {
    montar(res[0], res[1]);
  }).catch(function (e) {
    aviso(e.status === 401
      ? 'O acesso não confere. Entre de novo na <a href="telao.html">área do apresentador</a> e abra esta página outra vez.'
      : "Sem conexão com o servidor do jogo. Tente de novo em instantes.");
  });

  function montar(painel, linhas) {
    var perguntas = (painel.perguntas || []).filter(function (p) { return p.id !== "cego2" || linhas.some(function (l) { return l.pergunta === "cego2"; }); });
    var porId = {};
    perguntas.forEach(function (p) { porId[p.id] = p; });
    var turma = (linhas || []).filter(function (l) { return !l.grupo7; });
    var porPergunta = {};
    turma.forEach(function (l) { (porPergunta[l.pergunta] = porPergunta[l.pergunta] || []).push(l); });

    function contagem(p) {
      var lista = p.opcoes.map(function (o) { return { opcao: o, n: 0 }; });
      (porPergunta[p.id] || []).forEach(function (l) {
        var i = p.opcoes.indexOf(l.resposta);
        if (i >= 0) lista[i].n += 1;
      });
      return lista;
    }
    function total(p) { return (porPergunta[p.id] || []).length; }

    var agora = new Date();
    var quando = agora.toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: "numeric" }) + ", " +
      agora.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

    var html = '<header class="rel-topo"><img class="rel-logo" src="assets/logo-gemeos.svg" width="2924" height="896" alt="gêmeos">' +
      "<h1>Resultados da aula</h1>" +
      '<p class="rel-sub">Caso do Grupo 7 em Gestão Estratégica de Pessoas, MBA Executivo Insper, Prof. Aloisio B. Buoro. Gerado em ' + esc(quando) + ".</p>" +
      '<p class="rel-acoes no-print"><button class="botao botao-principal" type="button" data-imprimir>Imprimir ou salvar em PDF</button>' +
      '<button class="botao" type="button" data-csv>Baixar planilha (CSV)</button></p></header>';

    html += '<section><h2>Participação</h2><p>' + fmt(painel.jogadores) + (painel.jogadores === 1 ? " participante" : " participantes") +
      ", sem contar os integrantes do Grupo 7, e " + fmt(turma.length) + (turma.length === 1 ? " resposta registrada." : " respostas registradas.") + "</p></section>";

    // votação do dilema, com as justificativas
    var d = porId.decisao;
    if (d) {
      var td = total(d);
      html += "<section><h2>Votação do dilema</h2><p class=\"rel-enunciado\">" + esc(d.enunciado) + "</p>" +
        tabela(["Alternativa", "Votos", "%"], contagem(d).map(function (c) {
          return [esc(c.opcao), num(fmt(c.n)), num(pct(c.n, td))];
        })) + '<p class="rel-total">' + fmt(td) + (td === 1 ? " voto." : " votos.") + "</p>";
      var comNota = (porPergunta.decisao || []).filter(function (l) { return String(l.nota || "").trim(); });
      if (comNota.length) {
        html += "<h3>Justificativas</h3>";
        d.opcoes.forEach(function (o) {
          var notas = comNota.filter(function (l) { return l.resposta === o; });
          if (!notas.length) return;
          html += '<p class="rel-alt">' + esc(o) + '</p><ul class="rel-notas">' + notas.map(function (l) {
            return "<li>" + esc(l.nota) + ' <span class="rel-autor">(' + esc(l.participante) + ")</span></li>";
          }).join("") + "</ul>";
        });
      } else {
        html += '<p class="rel-autor">Nenhuma justificativa registrada.</p>';
      }
      html += "</section>";
    }

    // teste cego
    ["cego1", "cego2"].forEach(function (id) {
      var p = porId[id];
      if (!p) return;
      var c = (painel.conteudo || {})[id] || {};
      var autores = { "Resposta A": (c.A || {}).ia, "Resposta B": (c.B || {}).ia, "Resposta C": (c.C || {}).ia };
      var tp = total(p);
      html += "<section><h2>" + esc(p.titulo) + '</h2><p class="rel-enunciado">' + esc(p.enunciado) + "</p>" +
        tabela(["Resposta", "Escrita por", "Votos", "%"], contagem(p).map(function (x) {
          return [esc(x.opcao), esc(autores[x.opcao] || "não informado"), num(fmt(x.n)), num(pct(x.n, tp))];
        })) + '<p class="rel-total">' + fmt(tp) + (tp === 1 ? " voto." : " votos.") + "</p></section>";
    });

    // perguntas-relâmpago
    var quizzes = perguntas.filter(function (p) { return p.tipo === "quiz"; });
    if (quizzes.length) {
      html += "<section><h2>Perguntas-relâmpago</h2>";
      quizzes.forEach(function (p) {
        var tq = total(p);
        var certas = contagem(p)[p.correta] ? contagem(p)[p.correta].n : 0;
        html += "<h3>" + esc(p.titulo) + '</h3><p class="rel-enunciado">' + esc(p.enunciado) + "</p>" +
          tabela(["Alternativa", "Respostas", "%"], contagem(p).map(function (x, i) {
            return [i === p.correta ? '<span class="rel-certa">' + esc(x.opcao) + " (certa)</span>" : esc(x.opcao), num(fmt(x.n)), num(pct(x.n, tq))];
          })) +
          '<p class="rel-total">Acertos: ' + fmt(certas) + " de " + fmt(tq) + " (" + pct(certas, tq) + ")." +
          (p.explicacao ? " " + esc(p.explicacao) : "") + "</p>";
      });
      html += "</section>";
    }

    // aquecimento
    var a = porId.aquecimento;
    if (a) {
      var ta = total(a);
      html += "<section><h2>" + esc(a.titulo) + '</h2><p class="rel-enunciado">' + esc(a.enunciado) + "</p>" +
        tabela(["Resposta", "Votos", "%"], contagem(a).map(function (x) { return [esc(x.opcao), num(fmt(x.n)), num(pct(x.n, ta))]; })) +
        "</section>";
    }

    // placar
    var placar = (painel.placar || []).filter(function (l) { return !l.equipe; });
    html += "<section><h2>Placar final</h2>" + (placar.length
      ? tabela(["Posição", "Participante", "Pontos"], placar.map(function (l) { return [esc(l.posicao) + "º", esc(l.nome), num(fmt(l.pontos))]; }))
      : "<p>Ainda não há pontos.</p>") + "</section>";

    html += '<p class="rel-nota">Os nomes aparecem como primeiro nome e inicial do sobrenome, como no placar da aula. ' +
      "As respostas dos integrantes do Grupo 7 não entram nos números. A planilha traz uma linha por resposta, com a justificativa da votação.</p>";

    alvo.innerHTML = html;
    document.title = "Resultados da aula: Gêmeos";

    alvo.querySelector("[data-imprimir]").addEventListener("click", function () { window.print(); });
    alvo.querySelector("[data-csv]").addEventListener("click", function () {
      var ordem = perguntas.map(function (p) { return p.id; });
      var cab = ["Pergunta", "Enunciado", "Resposta", "Certa", "Justificativa", "Participante", "Pontos"];
      var corpo = [];
      ordem.forEach(function (id) {
        var p = porId[id];
        (porPergunta[id] || []).forEach(function (l) {
          corpo.push([p.titulo, p.enunciado, l.resposta, p.tipo === "quiz" ? (l.resposta === p.opcoes[p.correta] ? "sim" : "não") : "",
            l.nota || "", l.participante, l.pontos]);
        });
      });
      var csv = "﻿" + [cab].concat(corpo).map(function (linha) {
        return linha.map(function (c) { return '"' + String(c == null ? "" : c).replace(/"/g, '""') + '"'; }).join(";");
      }).join("\r\n");
      var url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
      var link = document.createElement("a");
      var dia = agora.getFullYear() + "-" + String(agora.getMonth() + 1).padStart(2, "0") + "-" + String(agora.getDate()).padStart(2, "0");
      link.href = url;
      link.download = "gemeos-resultados-" + dia + ".csv";
      document.body.appendChild(link);
      link.click();
      setTimeout(function () { URL.revokeObjectURL(url); link.remove(); }, 1500);
    });
  }

  function num(v) { return { num: true, html: v }; }

  function tabela(cabecalho, linhas) {
    return '<table class="rel-tabela"><thead><tr>' + cabecalho.map(function (c, i) {
      return "<th" + (i > 0 && /Votos|Respostas|Pontos|%/.test(c) ? ' class="num"' : "") + ">" + esc(c) + "</th>";
    }).join("") + "</tr></thead><tbody>" + linhas.map(function (l) {
      return "<tr>" + l.map(function (c) {
        return c && c.num ? '<td class="num">' + c.html + "</td>" : "<td>" + c + "</td>";
      }).join("") + "</tr>";
    }).join("") + "</tbody></table>";
  }
})();
