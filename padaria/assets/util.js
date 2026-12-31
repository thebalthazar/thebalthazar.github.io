/* Padaria: números, datas e textos no padrão brasileiro.
   Sem dependência de tela, para poder ser testado fora do navegador. */
(function (P) {
  "use strict";

  /* ---------------- números ---------------- */

  /* Arredonda meio para cima, sem herdar o ruído binário (1,005 vira 1,01) */
  function arred(x, casas) {
    const f = Math.pow(10, casas);
    const v = Number(x) || 0;
    const r = Math.round(Number((Math.abs(v) * f).toPrecision(14))) / f;
    return v < 0 && r ? -r : r;
  }
  const r2 = (x) => arred(x, 2); // dinheiro
  const r3 = (x) => arred(x, 3); // quantidade (gramas)
  const r4 = (x) => arred(x, 4); // custo unitário (o pão custa centavos quebrados)

  const soma = (lista, f) => lista.reduce((t, x) => t + (Number(f ? f(x) : x) || 0), 0);

  const FMT = {};
  function formato(casasMin, casasMax) {
    const k = casasMin + "/" + casasMax;
    FMT[k] = FMT[k] || new Intl.NumberFormat("pt-BR", { minimumFractionDigits: casasMin, maximumFractionDigits: casasMax });
    return FMT[k];
  }
  const num = (v, casas) => formato(casas || 0, casas || 0).format(arred(v, casas || 0));
  const valor = (v) => num(v, 2);
  const dinheiro = (v) => (r2(v) < 0 ? "−" : "") + "R$\u00a0" + num(Math.abs(r2(v)), 2);
  /* Custo de centavos aparece com até 4 casas; de R$ 1 para cima, as casas a mais só atrapalham */
  const custoTxt = (v) => (v == null ? "sem custo" : "R$\u00a0" + formato(2, v < 1 ? 4 : 2).format(r4(v)));
  const pct = (v, casas) => (v == null || !isFinite(v) ? "–" : num(v, casas == null ? 1 : casas).replace("-", "−") + "%");
  /* Valor curto para eixos e cartões: R$ 12,4 mil */
  function curto(v) {
    const a = Math.abs(v);
    const s = v < 0 ? "−" : "";
    if (a >= 1e6) return s + "R$\u00a0" + formato(0, 1).format(a / 1e6) + "\u00a0mi";
    if (a >= 1e4) return s + "R$\u00a0" + formato(0, 1).format(a / 1e3) + "\u00a0mil";
    return s + "R$\u00a0" + formato(0, 0).format(a);
  }

  const FRACIONADAS = ["kg", "g", "l", "ml", "m"];
  const fracionada = (un) => FRACIONADAS.indexOf(String(un || "").toLowerCase()) >= 0;
  const unidade = (v, un) => (/^\p{L}{4,}[aeiou]$/iu.test(un) && Math.abs(v) !== 1 ? un + "s" : un); // 1 fatia, 2 fatias
  /* Peso com as três casas da balança */
  function qtd(v, un) {
    const kg = /^(kg|l)$/i.test(un || "");
    return (kg ? formato(3, 3) : formato(0, 3)).format(r3(v)) + (un ? "\u00a0" + unidade(v, un) : "");
  }
  /* Para saldo e listas: 28 kg em vez de 28,000 kg */
  const saldo = (v, un) => formato(0, 3).format(r3(v)).replace("-", "−") + (un ? "\u00a0" + unidade(v, un) : "");

  /* Lê o que a pessoa digitou: "R$ 1.234,56", "12,5", "12.5".
     Com { peso: true }, um ponto sozinho é sempre decimal ("1.250" kg é 1,250). */
  function lerNumero(txt, op) {
    if (typeof txt === "number") return isFinite(txt) ? txt : null;
    let s = String(txt == null ? "" : txt).replace(/[^\d.,\-−]/g, "").replace("−", "-");
    if (!/\d/.test(s)) return null;
    if (s.indexOf(",") >= 0) s = s.replace(/\./g, "").replace(",", ".");
    else if (!(op && op.peso) && /^-?[1-9]\d{0,2}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
    const v = Number(s);
    return isFinite(v) ? v : null;
  }

  /* Peso digitado no teclado: "0,512" e "1.250" são quilos; "512" sem vírgula são gramas,
     porque é assim que se fala no balcão. Até 49 sem vírgula ainda são quilos. */
  function lerPeso(txt) {
    const v = lerNumero(txt, { peso: true });
    if (v == null) return null;
    return /[.,]/.test(String(txt)) || v < 50 ? v : v / 1000;
  }

  /* ---------------- datas (sempre texto local, sem fuso) ---------------- */
  const dois = (n) => String(n).padStart(2, "0");
  const diaDe = (d) => d.getFullYear() + "-" + dois(d.getMonth() + 1) + "-" + dois(d.getDate());
  let acerto = 0; // segundos somados ao relógio do aparelho para a tela andar com o da planilha (dados.js diz quantos)
  const relogio = () => new Date(Date.now() + acerto * 1000), acertar = (s) => { acerto = s || 0; };
  const agora = (d) => {
    d = d || relogio();
    return diaDe(d) + "T" + dois(d.getHours()) + ":" + dois(d.getMinutes()) + ":" + dois(d.getSeconds());
  };
  const hoje = () => diaDe(relogio());
  function objData(txt) {
    const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2}))?)?/.exec(String(txt || ""));
    return m ? new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0)) : null;
  }
  const dia = (txt) => String(txt || "").slice(0, 10);
  function somaDias(txt, n) {
    const d = objData(txt);
    d.setDate(d.getDate() + n);
    return diaDe(d);
  }
  function somaMeses(txt, n) {
    const d = objData(txt);
    const alvo = new Date(d.getFullYear(), d.getMonth() + n, 1);
    const ultimo = new Date(alvo.getFullYear(), alvo.getMonth() + 1, 0).getDate();
    alvo.setDate(Math.min(d.getDate(), ultimo));
    return diaDe(alvo);
  }
  function diasEntre(a, b) {
    const x = objData(dia(a)), y = objData(dia(b));
    return Math.round((Date.UTC(y.getFullYear(), y.getMonth(), y.getDate()) - Date.UTC(x.getFullYear(), x.getMonth(), x.getDate())) / 864e5);
  }
  const semana = (txt) => objData(txt).getDay(); // 0 = domingo
  const inicioMes = (txt) => dia(txt).slice(0, 8) + "01";
  const fimMes = (txt) => somaDias(somaMeses(inicioMes(txt), 1), -1);
  const dataBR = (txt) => { const d = dia(txt); return d ? d.slice(8, 10) + "/" + d.slice(5, 7) + "/" + d.slice(0, 4) : ""; };
  const dataCurta = (txt) => { const d = dia(txt); return d ? d.slice(8, 10) + "/" + d.slice(5, 7) : ""; };
  const hora = (txt) => String(txt || "").slice(11, 16);
  const dataHora = (txt) => (txt ? dataBR(txt) + " " + hora(txt) : "");
  const DIAS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
  const DIAS_PL = ["domingos", "segundas", "terças", "quartas", "quintas", "sextas", "sábados"];
  /* "segunda-feira", "sábado" */
  const diaExtenso = (txt) => { const s = semana(txt); return DIAS[s] + (s > 0 && s < 6 ? "-feira" : ""); };
  const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
  const mesExtenso = (txt) => MESES[+dia(txt).slice(5, 7) - 1] + " de " + dia(txt).slice(0, 4);

  /* ---------------- textos ---------------- */
  const normalizar = (s) => String(s == null ? "" : s).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim();
  /* Impressora térmica barata não garante acento: tira para não sair símbolo trocado */
  const semAcento = (s) => String(s == null ? "" : s).normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[–—−]/g, "-").replace(/\u00a0/g, " ").replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/[^\x20-\x7e\n]/g, "?");
  const plural = (n, um, varios) => num(n) + " " + (n === 1 ? um : varios);
  /* "a, b e mais 3": os primeiros por extenso, o resto contado */
  const resumir = (lista, n) => (lista.length > n ? lista.slice(0, n).join(", ") + " e mais\u00a0" + (lista.length - n) : juntar(lista));
  function juntar(lista) {
    if (lista.length <= 1) return lista.join("");
    return lista.slice(0, -1).join(", ") + " e " + lista[lista.length - 1];
  }

  function aleatorio(n) {
    const letras = "0123456789abcdefghijkmnpqrstuvwxyz";
    const bytes = new Uint8Array(n);
    globalThis.crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => letras[b % letras.length]).join("");
  }
  /* Identificador único mesmo com aparelhos offline: relógio + acaso */
  const novoId = (prefixo) => prefixo + "-" + Date.now().toString(36) + aleatorio(6);

  /* CSV que o Excel em português abre direto: ponto e vírgula, vírgula decimal e BOM */
  function csv(linhas) {
    const cel = (c) => {
      let s = c == null ? "" : typeof c === "number" ? String(c).replace(".", ",") : String(c).replace(/\u00a0/g, " ");
      if (typeof c === "string" && /^[=+\-@\t]/.test(s)) s = "'" + s; // texto digitado não vira fórmula
      return /[";\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    return "\ufeff" + linhas.map((l) => l.map(cel).join(";")).join("\r\n") + "\r\n";
  }

  /* O leitor de código de barras digita como um teclado muito rápido e termina com Enter ou Tab. Gente não mantém oito
     algarismos com menos de 80 milésimos entre um e outro. Devolve { comeco } no primeiro algarismo de uma leva e { codigo } no fim. */
  function ouvirLeitor() {
    let codigo = "", ultima = -Infinity;
    return (tecla, hora) => {
      const fim = tecla === "Enter" || tecla === "Tab";
      if (tecla.length > 1 && !fim) return {}; // Shift e outras que não escrevem
      const junto = hora - ultima <= 80;
      ultima = hora;
      if (/^\d$/.test(tecla)) { const comeco = !junto || !codigo; codigo = comeco ? tecla : codigo + tecla; return { comeco }; }
      const lido = junto && fim && codigo.length >= 8 && codigo.length <= 14 ? codigo : "";
      codigo = "";
      return lido ? { codigo: lido } : {};
    };
  }

  P.util = {
    arred, r2, r3, r4, soma, num, valor, dinheiro, custoTxt, pct, curto, unidade, qtd, saldo, fracionada, lerNumero, lerPeso,
    agora, hoje, acertar, dia, objData, somaDias, somaMeses, diasEntre, semana, inicioMes, fimMes, dataBR, dataCurta, hora, dataHora,
    DIAS, DIAS_PL, MESES, diaExtenso, mesExtenso, normalizar, semAcento, plural, juntar, resumir, aleatorio, novoId, csv, ouvirLeitor,
  };
})((globalThis.Padaria = globalThis.Padaria || {}));
