/* Padaria: a escala. Quem trabalha em cada dia da semana, com troca de folga, férias e falta marcadas em cima do horário
   de costume, que fica no cadastro da pessoa (equipe.js). Mostra o horário combinado: não é registro de ponto. */
(function (P) {
  "use strict";
  const U = P.util, ui = P.ui, R = P.regras, { ACESSO, COMUM } = R;
  const { h, trocar, icone, botao, aviso, acao, dialogo, campo } = ui;

  const PRIVADO = ["Falta", "Afastamento"]; // o motivo é de quem administra e da própria pessoa
  let semana = "", visto = ""; // a segunda-feira que está na tela e, no celular, o dia escolhido

  const eu = () => (P.app.D.sessao ? P.app.D.sessao.id : "");
  const maiuscula = (t) => t.charAt(0).toUpperCase() + t.slice(1);
  /* "28 de dezembro a 3 de janeiro" */
  const extenso = (d) => +d.slice(8) + " de " + U.MESES[+d.slice(5, 7) - 1];
  const intervalo = (a, b) => (a.slice(0, 7) === b.slice(0, 7) ? String(+a.slice(8)) : extenso(a)) + " a " + extenso(b) + ([a, b].some((d) => d.slice(0, 4) === U.hoje().slice(0, 4)) ? "" : " de " + b.slice(0, 4));
  /* O dia por extenso para quem está olhando. "papel": vai para a parede, onde todos leem */
  function dizer(u, x, papel) {
    if (x.sem) return "";
    return x.t ? COMUM.textoTurno(x.v, true) : PRIVADO.indexOf(x.v) >= 0 && (papel || (!P.app.adm() && u.id !== eu())) ? "Ausente" : COMUM.textoDia(x.v);
  }
  const tom = (x) => (x.sem ? "sem" : x.t ? "turno" : !x.v || x.v === "Folga" ? "folga" : x.v === "Férias" ? "ferias" : "ausente");
  /* Quem aparece: a própria pessoa primeiro, depois por função */
  function pessoas() {
    const todos = Array.from(P.app.D.est.usuarios.values()).filter((u) => u.ativo), ordem = (a, b) => (b.id === eu()) - (a.id === eu()) || (a.funcao || "~").localeCompare(b.funcao || "~", "pt-BR") || a.nome.localeCompare(b.nome, "pt-BR");
    return { com: todos.filter(R.temEscala).sort(ordem), sem: todos.filter((u) => !R.temEscala(u) && !R.ehDono(u)).sort(ordem) };
  }

  /* ---------------- mudar um dia ---------------- */

  async function mudar(u, dia) {
    const D = P.app.D, costume = (d) => { const x = COMUM.horarioEm(u, d); return x ? x.dias[U.semana(d)] : ""; }, agora = (u.dias || {})[dia] || "", nome = u.nome.split(" ")[0];
    const com = pessoas().com.filter((x) => x.id !== u.id && (COMUM.noDia(x, dia) || "Folga") !== (COMUM.noDia(u, dia) || "Folga")), QUE = [["turno", "Outro horário"], com.length && ["troca", "Trocar com"], ["Folga", "Folga"], ["Férias", "Férias"], ["Falta", "Falta"], ["Afastamento", "Afastamento"]].filter(Boolean);
    /* em férias e afastamento já marcados, a janela abre com o período até o fim */
    let fimDele = dia;
    if (agora === "Férias" || agora === "Afastamento") while (u.dias[U.somaDias(fimDele, 1)] === agora) fimDele = U.somaDias(fimDele, 1);
    const turno = P.equipe.campoTurno(COMUM.turno(agora) ? agora : costume(dia)), ate = ui.data(fimDele, { min: dia, max: U.somaDias(dia, 365) }), cAte = campo("Até o dia", ate, { classe: "campo-6 campo-tudo", ajuda: "Para um dia só, deixe como está." });
    const quem = ui.escolha(com.map((x) => ({ v: x.id, t: x.nome + " (" + (dizer(x, R.diaDaPessoa(x, dia)) || "sem horário") + ")" })), ""), cQuem = campo("Trocar o dia com", quem, { ajuda: "Cada pessoa fica com o que era da outra neste dia." });
    const efeito = h("p", { class: "nota", "aria-live": "polite" }), que = ui.segmentos(QUE.map((x) => ({ v: x[0], t: x[1] })), COMUM.turno(agora) ? "turno" : agora || null, () => mostrar(), "O que acontece neste dia");
    ate.addEventListener("input", () => mostrar());
    /* Vários dias: férias e afastamento contam corridos. Folga, falta e outro horário só mudam os dias em que a pessoa trabalha. */
    function marcar(t, q) {
      const fim = q === "troca" || !(ate.ler() > dia) ? dia : ate.ler(), dias = {}, varios = fim > dia;
      for (let d = dia, n = 0; d <= fim && n < 366; d = U.somaDias(d, 1), n++) {
        const c = costume(d), sem = !COMUM.horarioEm(u, d);
        if (q === "") dias[d] = "";
        else if (q === "Férias" || q === "Afastamento") dias[d] = q;
        else if (q === "Folga") dias[d] = c || sem ? "Folga" : "";
        else if (!varios || c) dias[d] = q === "Falta" ? q : t === c ? "" : t;
      }
      return dias;
    }
    function mostrar() {
      const q = que.ler(), n = Object.keys(marcar("x", q)).length;
      turno.no.hidden = q !== "turno"; cQuem.hidden = q !== "troca"; cAte.hidden = q === "troca";
      efeito.textContent = q === "troca" ? "" : (q && ate.ler() > dia ? "Muda " + U.plural(n, "dia", "dias") + ". " : "") + "De costume, " + nome + (costume(dia) ? " trabalha das " + COMUM.textoTurno(costume(dia)) : COMUM.horarioEm(u, dia) ? " tem folga" : " não tem horário") + " neste dia.";
    }
    mostrar();
    const gravar = async (dias, texto) => {
      const antes = {};
      Object.keys(dias).forEach((d) => { antes[d] = (u.dias || {})[d] || ""; });
      await D.escalar(u.id, dias);
      return { antes: [[u.id, antes]], texto };
    };
    const feito = await dialogo({ titulo: u.nome, sub: maiuscula(U.diaExtenso(dia)) + ", " + extenso(dia), classe: "dialogo-pequeno", foco: ui.toque() ? ".botao-icone" : que.querySelector("input:checked") || que.querySelector("input"),
      corpo: h("div", { class: "prosa escala-mudar" }, que, turno.no, cQuem, efeito, h("div", { class: "campos" }, cAte)),
      acoes: [agora ? { texto: "Voltar ao de costume", icone: "undo-2", ao: () => gravar(marcar("", ""), nome + " voltou ao horário de costume.") } : { texto: "Voltar", valor: null }, { texto: "Salvar", principal: true, ao: async () => {
        const q = que.ler(), t = q === "turno" ? turno.ler() : "";
        if (!q) throw new Error("Escolha o que acontece neste dia.");
        if (t == null) return undefined;
        if (q === "troca") {
          const outra = D.est.usuarios.get(quem.ler()), daqui = COMUM.noDia(u, dia) || "Folga", de = COMUM.noDia(outra, dia) || "Folga", antes = [[u.id, agora], [outra.id, (outra.dias || {})[dia] || ""]];
          if (daqui === de) throw new Error("As duas pessoas têm o mesmo horário neste dia.");
          await D.escalar(u.id, { [dia]: de });
          await D.escalar(outra.id, { [dia]: daqui });
          return { antes: antes.map(([id, v]) => [id, { [dia]: v }]), texto: "Dia trocado entre " + nome + " e " + outra.nome.split(" ")[0] + "." };
        }
        const dias = marcar(t, q);
        if (!Object.keys(dias).length) throw new Error("Nesses dias " + nome + " não trabalha.");
        return gravar(dias, "Escala de " + nome + " salva.");
      } }] });
    if (feito) aviso(feito.texto, { acao: { texto: "Desfazer", ao: async () => { for (const [id, dias] of feito.antes) await D.escalar(id, dias); } } });
  }

  async function mudarLimite() {
    const D = P.app.D, lei = R.jornada(U.hoje()).horas, n = ui.numero({ casas: 0, casasMax: 2, valor: D.est.config.horasSemana || lei, sufixo: "horas" });
    const c = campo("Limite por semana", n, { ajuda: "A lei pede até " + lei + " horas hoje. Mude só se o acordo do sindicato disser outra coisa." });
    if (await dialogo({ titulo: "Horas por semana", classe: "dialogo-pequeno", foco: n.entrada, corpo: c, acoes: [{ texto: "Voltar", valor: false }, { texto: "Salvar", principal: true, ao: async () => {
      const v = n.ler();
      if (!(v >= 1 && v <= 60)) { c.dizer("Informe de 1 a 60 horas.", "erro"); n.entrada.focus(); return undefined; }
      await D.configurar({ horasSemana: v === lei ? "" : v });
      return true;
    } }] })) aviso("Limite salvo.");
  }

  /* ---------------- papel ---------------- */

  const funcao = (u) => u.funcao && h("small", null, u.funcao);
  function papelSemana(lista, segunda) {
    const linhas = lista.map((u) => ({ u, s: R.semanaDaPessoa(u, segunda, null) }));
    return h("div", { class: "escala-papel" }, ui.tabela({ legenda: "Escala da semana", linhas, colunas: [{ t: "Nome", v: (x) => [x.u.nome, funcao(x.u)] }]
      .concat([0, 1, 2, 3, 4, 5, 6].map((k) => ({ t: h("span", null, maiuscula(U.DIAS[(k + 1) % 7]), h("small", null, U.dataCurta(U.somaDias(segunda, k)))), v: (x) => { const d = x.s.dias[k]; return h("span", { class: "dia-" + tom(d) }, dizer(x.u, d, true) || "–", d.t && d.t.pausa > 0 && h("small", null, "intervalo " + (d.t.pausa < 60 ? d.t.pausa + " min" : COMUM.horas(d.t.pausa)))); } })))
      .concat({ t: "Horas", n: true, v: (x) => (x.s.minutos ? COMUM.horas(x.s.minutos) : "–") }) }));
  }
  /* Um mês cabe em uma folha com letras no lugar das horas, e a legenda embaixo */
  function papelMes(lista, mes) {
    const dias = [], letras = new Map(), LETRAS = "ABCDEGHIJKLMNOPQRSTUVWXYZ".split(""), CURTO = { "Folga": "F", "Férias": "Fé", "Ausente": "Au" };
    for (let d = U.inicioMes(mes); d <= U.fimMes(mes); d = U.somaDias(d, 1)) dias.push(d);
    const linhas = lista.map((u) => ({ u, dias: dias.map((d) => R.diaDaPessoa(u, d)) }));
    Array.from(new Set(linhas.flatMap((x) => x.dias.filter((d) => d.t).map((d) => d.v)))).sort().forEach((v, k) => letras.set(v, LETRAS[k] || String(k + 1)));
    const celula = (u, d) => { const texto = dizer(u, d, true); return h("td", { class: ["dia-" + tom(d), U.semana(d.dia) === 0 && "domingo"] }, d.t ? letras.get(d.v) : CURTO[texto] || ""); };
    const usa = (t) => linhas.some((x) => x.dias.some((d) => dizer(x.u, d, true) === t));
    return h("div", { class: "escala-papel" }, h("table", { class: "tabela escala-mes" }, h("caption", { class: "so-leitor" }, "Escala do mês"),
      h("thead", null, h("tr", null, h("th", { scope: "col" }, "Nome"), dias.map((d) => h("th", { scope: "col", class: U.semana(d) === 0 && "domingo" }, h("small", null, U.DIAS[U.semana(d)].charAt(0).toUpperCase()), String(+d.slice(8)))))),
      h("tbody", null, linhas.map((x) => h("tr", null, h("th", { scope: "row" }, x.u.nome, funcao(x.u)), x.dias.map((d) => celula(x.u, d)))))),
      h("ul", { class: "escala-legenda" }, Array.from(letras).map(([v, l]) => h("li", null, h("strong", null, l), COMUM.textoTurno(v))), ["Folga", "Férias", "Ausente"].filter(usa).map((t) => h("li", null, h("strong", null, CURTO[t]), t))));
  }
  async function imprimir() {
    const lista = pessoas().com, domingo = U.somaDias(semana, 6), meses = Array.from(new Set([semana, domingo, U.somaMeses(U.inicioMes(domingo), 1)].map((d) => U.inicioMes(d))));
    const opcao = (valor, titulo, texto) => ({ fechar }) => h("button", { type: "button", class: "opcao", onclick: () => fechar(valor) }, icone("printer"), h("strong", null, titulo), icone("chevron-right"), h("span", null, texto));
    const r = await dialogo({ titulo: "Imprimir a escala", classe: "dialogo-pequeno", corpo: (d) => h("div", { class: "prosa" }, h("div", { class: "opcoes" }, [opcao("semana", "Semana de " + intervalo(semana, domingo), "Com o horário de cada dia")].concat(meses.map((m) => opcao(m, maiuscula(U.mesExtenso(m)), "O mês em uma folha"))).map((f) => f(d))),
      h("p", { class: "nota" }, "Quem trabalha aos domingos precisa ter a escala do mês à vista da equipe. No papel, falta e afastamento saem só como “Ausente”.")) });
    if (!r) return;
    await P.impressao.relatorio(r === "semana" ? { titulo: "Escala da semana", periodo: maiuscula(intervalo(semana, domingo)), deitada: true, blocos: papelSemana(lista, semana) } : { titulo: "Escala de " + U.mesExtenso(r), periodo: U.dataBR(r) + " a " + U.dataBR(U.fimMes(r)), deitada: true, blocos: papelMes(lista, r) });
  }

  /* ---------------- tela ---------------- */

  function montar(el) {
    const A = P.app, D = A.D, lugar = h("div", { class: "prosa-larga" }), rumo = h("div", { class: "escala-rumo" });
    semana = R.segundaDe(U.hoje()); visto = U.hoje();
    el.append(h("div", { class: "pagina" }, h("header", { class: "topo" }, h("h1", null, "Escala"), h("div", { class: "topo-acoes" }, A.adm() && botao("Funcionários", { icone: "users", ao: () => A.ir("funcionarios") }), botao("Imprimir", { icone: "printer", ao: acao(imprimir) }))), rumo, lugar));
    const andar = (n) => { semana = n ? U.somaDias(semana, n * 7) : R.segundaDe(U.hoje()); visto = n ? U.somaDias(visto, n * 7) : U.hoje(); desenhar(); };

    function grade(linhas, adm) {
      const dias = linhas[0].s.dias.map((x) => x.dia), hoje = U.hoje(), no = (k) => linhas.filter((x) => x.s.dias[k].t).length;
      const celula = (x, k) => {
        const d = x.s.dias[k], texto = dizer(x.u, d), corpo = [h("span", null, texto || "–"), d.mudou && h("span", { class: "so-leitor" }, ", diferente do costume")], classe = ["escala-dia", "dia-" + tom(d), d.mudou && "trocado"];
        return h("td", { class: d.dia === hoje && "hoje" }, adm ? h("button", { type: "button", class: classe, "aria-label": x.u.nome + ", " + U.diaExtenso(d.dia) + ": " + (texto || "sem horário") + (d.mudou ? ", diferente do costume" : ""), onclick: () => mudar(x.u, d.dia).catch(ui.erro) }, corpo) : h("span", { class: classe }, corpo));
      };
      return h("div", { class: "tabela-caixa" }, h("table", { class: "tabela escala" }, h("caption", { class: "so-leitor" }, "Escala da semana"),
        h("thead", null, h("tr", null, h("th", { scope: "col" }, "Nome"), dias.map((d) => h("th", { scope: "col", class: d === hoje && "hoje" }, U.DIAS[U.semana(d)].slice(0, 3), " ", h("strong", null, String(+d.slice(8))))), h("th", { scope: "col", class: "n" }, "Horas"))),
        h("tbody", null, linhas.map((x) => h("tr", { class: x.u.id === eu() && "linha-minha" }, h("th", { scope: "row" }, adm ? h("button", { type: "button", class: "elo-nome", onclick: () => P.equipe.mudar(x.u.id).catch(ui.erro) }, x.u.nome) : x.u.nome, h("small", null, [x.u.funcao, x.u.id === eu() && "é você"].filter(Boolean).join(", "))), dias.map((d, k) => celula(x, k)),
          h("td", { class: "n" }, x.s.minutos ? COMUM.horas(x.s.minutos) : "–", adm && x.s.avisos.length > 0 && h("span", { class: "escala-alerta" }, P.icone("triangle-alert", { rotulo: "Para conferir" })))))),
        h("tfoot", null, h("tr", null, h("th", { scope: "row" }, "Pessoas no dia"), dias.map((d, k) => h("td", { class: d === hoje && "hoje" }, String(no(k)))), h("td", null)))));
    }
    /* No celular, um dia por vez: quem trabalha, na ordem em que chega, e quem não vem */
    function porDia(linhas, adm) {
      const curto = (d) => U.DIAS[U.semana(d)].slice(0, 3) + " " + +d.slice(8); // o que está escrito no botão vem primeiro no nome, para quem comanda por voz
      const k = Math.max(0, U.diasEntre(semana, visto)), hoje = U.hoje(), dia = U.somaDias(semana, k), doDia = linhas.map((x) => ({ u: x.u, d: x.s.dias[k] }));
      const faixa = h("div", { class: "escala-faixa", role: "group", "aria-label": "Dia" }, linhas[0].s.dias.map((x) => h("button", { type: "button", class: x.dia === hoje && "hoje", "aria-pressed": String(x.dia === dia), "aria-label": curto(x.dia) + ", " + U.diaExtenso(x.dia), onclick: () => { visto = x.dia; desenhar(); } }, h("small", null, U.DIAS[U.semana(x.dia)].slice(0, 3)), " ", String(+x.dia.slice(8)))));
      const linha = (x) => { const corpo = [h("strong", { class: "dia-" + tom(x.d) }, dizer(x.u, x.d)), h("span", null, x.u.nome, h("small", null, [x.u.funcao, x.u.id === eu() && "é você", x.d.mudou && "diferente do costume"].filter(Boolean).join(", ")))]; return h("li", null, adm ? h("button", { type: "button", onclick: () => mudar(x.u, dia).catch(ui.erro) }, corpo, icone("chevron-right")) : h("div", null, corpo)); };
      const vem = doDia.filter((x) => x.d.t).sort((a, b) => a.d.t.entra - b.d.t.entra), nao = doDia.filter((x) => !x.d.t && !x.d.sem);
      return h("div", null, faixa, h("h2", null, (dia === hoje ? "Hoje, " : "") + (dia === hoje ? U.diaExtenso(dia) : maiuscula(U.diaExtenso(dia))) + ", " + extenso(dia)), vem.length ? h("ul", { class: "escala-lista" }, vem.map(linha)) : ui.vazio("Ninguém escalado neste dia."), nao.length > 0 && [h("h3", null, "Não vêm"), h("ul", { class: "escala-lista" }, nao.map(linha))]);
    }
    const minha = (x) => ui.cartao("A sua semana", h("ul", { class: "escala-minha" }, x.s.dias.map((d) => h("li", { class: d.dia === U.hoje() && "hoje" }, h("span", null, maiuscula(U.DIAS[U.semana(d.dia)]) + " " + U.dataCurta(d.dia)), h("strong", { class: "dia-" + tom(d) }, dizer(x.u, d) || "–", d.t && d.t.pausa > 0 && h("small", null, "intervalo de " + (d.t.pausa < 60 ? d.t.pausa + " min" : COMUM.horas(d.t.pausa))))))), { sub: x.s.minutos ? COMUM.horas(x.s.minutos) + " de trabalho" : "", classe: "so-celular quebra" });

    function desenhar() {
      const adm = A.adm(), quem = pessoas(), domingo = U.somaDias(semana, 6), atual = semana === R.segundaDe(U.hoje());
      trocar(rumo, ui.botaoIcone("chevron-left", "Semana anterior", () => andar(-1)), h("p", { "aria-live": "polite" }, h("strong", null, maiuscula(intervalo(semana, domingo)))), ui.botaoIcone("chevron-right", "Semana seguinte", () => andar(1)), !atual && botao("Esta semana", { classe: "botao-pequeno", ao: () => andar(0) }));
      rumo.hidden = !quem.com.length;
      if (!quem.com.length) {
        trocar(lugar, ui.cartao(null, ui.vazio(h("div", null, h("p", null, h("strong", null, "A escala ainda está vazia.")), h("p", null, adm ? "Defina o horário de cada pessoa no cadastro. A escala de todas as semanas sai dele, e aqui você marca as trocas, as férias e as faltas." : "Quem administra ainda não definiu os horários.")), adm && botao("Abrir Funcionários", { tipo: "principal", icone: "users", ao: () => A.ir("funcionarios") }))));
        return;
      }
      const linhas = quem.com.map((u) => ({ u, s: R.semanaDaPessoa(u, semana, D.est.config) })), avisos = linhas.filter((x) => x.s.avisos.length), limite = R.jornada(domingo, D.est.config);
      const propria = linhas.find((x) => x.u.id === eu());
      trocar(lugar, propria && minha(propria), h("section", { class: "cartao escala-cartao" }, h("div", { class: "so-largo-escala" }, grade(linhas, adm)), h("div", { class: "so-celular-escala" }, porDia(linhas, adm)),
        h("p", { class: "nota escala-nota" }, adm ? "Toque em um dia para trocar, dar folga ou marcar férias e falta. " : "", h("span", { class: "so-largo-escala" }, h("span", { class: "escala-marca" }), "Dia diferente do horário de costume."), quem.sem.length > 0 && adm && [" Sem horário no cadastro: ", U.juntar(quem.sem.map((u) => u.nome)), "."])),
        adm && ui.cartao("Para conferir nesta semana", h("div", { class: "prosa" }, avisos.length ? h("ul", { class: "escala-avisos" }, avisos.map((x) => h("li", null, icone("triangle-alert"), h("span", null, h("strong", null, x.u.nome), ": " + x.s.avisos.map((a) => a.texto).join("; ") + ".")))) : h("p", null, "Nada fora do comum em horas, folgas, domingos e descanso."),
          h("p", { class: "nota" }, "Limite usado: " + U.num(limite.horas) + " horas e " + U.plural(limite.folgas, "folga", "folgas") + " por semana. ", h("button", { type: "button", class: "elo", onclick: acao(mudarLimite) }, "Mudar as horas"))), { sub: "São avisos, e não proibições. O acordo do sindicato pode mudar a regra: confirme com a contabilidade." }));
    }
    desenhar();
    return { atualizar: desenhar };
  }

  P.telas.escala = { montar };
})((globalThis.Padaria = globalThis.Padaria || {}));
