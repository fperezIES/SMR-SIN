/* Simulador RAID para los apuntes de la UD2 (4. Almacenamiento redundante y en red).
   Se monta en <div id="raid-sim"></div>. Sin dependencias externas. */
(function () {
  "use strict";

  const CSS = `
.rs { --rs-data-bg:#e1f5fe; --rs-data-fg:#01579b; --rs-data-bd:#0288d1;
      --rs-copy-bg:#e8f5e9; --rs-copy-fg:#1b5e20; --rs-copy-bd:#43a047;
      --rs-par-bg:#fff3e0;  --rs-par-fg:#e65100;  --rs-par-bd:#ef6c00;
      --rs-bad:#c62828; --rs-ok:#2e7d32; --rs-warn:#ef6c00;
      --rs-line: var(--md-default-fg-color--lightest, #e0e0e0);
      --rs-panel: var(--md-code-bg-color, #f5f5f5);
      border:1px solid var(--rs-line); border-radius:10px; padding:16px; margin:1.5em 0;
      font-size:.8rem; }
[data-md-color-scheme="slate"] .rs {
      --rs-data-bg:#0d3a52; --rs-data-fg:#b3e5fc;
      --rs-copy-bg:#163d1c; --rs-copy-fg:#c8e6c9;
      --rs-par-bg:#4a2a0a;  --rs-par-fg:#ffcc80;
      --rs-bad:#ef5350; --rs-ok:#66bb6a; --rs-warn:#ffa726; }
.rs * { box-sizing:border-box; }
.rs, .rs-body, .rs-array { max-width:100%; min-width:0; }
@media (max-width:600px) { .rs { padding:10px; } .rs-perf { gap:4px 6px; font-size:.7rem; } }
.rs-controls { display:flex; flex-wrap:wrap; gap:12px 24px; align-items:flex-end; margin-bottom:14px; }
.rs-controls label { display:flex; flex-direction:column; gap:4px; font-weight:600; }
.rs-controls select, .rs-controls input[type=range] { font:inherit; }
.rs-controls select { padding:4px 6px; border-radius:6px; border:1px solid var(--rs-line);
      background:var(--md-default-bg-color,#fff); color:var(--md-default-fg-color,#000); }
.rs-levels { display:flex; flex-wrap:wrap; gap:6px; }
.rs-levels button { font:inherit; padding:5px 10px; border-radius:6px; cursor:pointer;
      border:1px solid var(--rs-line); background:var(--md-default-bg-color,#fff); color:var(--md-default-fg-color,#000); }
.rs-levels button[aria-pressed=true] { background:var(--md-primary-fg-color,#0288d1); color:var(--md-primary-bg-color,#fff);
      border-color:var(--md-primary-fg-color,#0288d1); }
.rs-levels button:disabled { opacity:.4; cursor:not-allowed; }
.rs-msg { padding:10px 12px; border-radius:8px; background:var(--rs-panel); margin:8px 0; }
.rs-array { overflow-x:auto; padding-bottom:4px; }
.rs-groups { display:flex; gap:10px; align-items:stretch; width:max-content; margin:0 auto; }
.rs-group { border:1px dashed var(--rs-line); border-radius:8px; padding:6px; }
.rs-group-label { text-align:center; font-weight:600; margin-bottom:4px; opacity:.8; }
.rs-disks { display:flex; gap:6px; }
.rs-disk { width:58px; border:2px solid var(--md-default-fg-color--light,#888); border-radius:8px; padding:4px;
      background:var(--md-default-bg-color,#fff); cursor:pointer; position:relative; font:inherit; color:inherit; }
.rs-disk:hover { border-color:var(--md-accent-fg-color,#0288d1); }
.rs-disk-name { text-align:center; font-size:.7rem; margin-bottom:3px; }
.rs-block { height:24px; margin-top:3px; border-radius:4px; border:1.5px solid; display:flex;
      align-items:center; justify-content:center; font-weight:600; font-size:.7rem; }
.rs-data { background:var(--rs-data-bg); color:var(--rs-data-fg); border-color:var(--rs-data-bd); }
.rs-copy { background:var(--rs-copy-bg); color:var(--rs-copy-fg); border-color:var(--rs-copy-bd); }
.rs-par  { background:var(--rs-par-bg);  color:var(--rs-par-fg);  border-color:var(--rs-par-bd); }
.rs-disk.failed { border-color:var(--rs-bad); }
.rs-disk.failed .rs-block { opacity:.25; }
.rs-disk.failed::after { content:"✕"; position:absolute; inset:18px 0 0 0; display:flex; align-items:center;
      justify-content:center; font-size:2.2rem; color:var(--rs-bad); font-weight:700; }
.rs-caption { text-align:center; margin-top:6px; opacity:.8; }
.rs-status { margin:10px 0; padding:8px 12px; border-radius:8px; font-weight:600; border-left:5px solid; background:var(--rs-panel); }
.rs-status.ok { border-color:var(--rs-ok); } .rs-status.warn { border-color:var(--rs-warn); } .rs-status.bad { border-color:var(--rs-bad); }
.rs-status button { font:inherit; font-weight:400; margin-left:8px; cursor:pointer; padding:2px 8px; border-radius:6px;
      border:1px solid var(--rs-line); background:var(--md-default-bg-color,#fff); color:var(--md-default-fg-color,#000); }
.rs-bar { display:flex; height:28px; border-radius:6px; overflow:hidden; border:1px solid var(--rs-line); margin:6px 0; }
.rs-bar div { display:flex; align-items:center; justify-content:center; font-weight:600; font-size:.7rem; white-space:nowrap; overflow:hidden; }
.rs-legend { display:flex; flex-wrap:wrap; gap:6px 16px; }
.rs-legend span::before { content:""; display:inline-block; width:12px; height:12px; border-radius:3px; margin-right:5px;
      vertical-align:-2px; border:1.5px solid; }
.rs-legend .l-data::before { background:var(--rs-data-bg); border-color:var(--rs-data-bd); }
.rs-legend .l-copy::before { background:var(--rs-copy-bg); border-color:var(--rs-copy-bd); }
.rs-legend .l-par::before  { background:var(--rs-par-bg);  border-color:var(--rs-par-bd); }
.rs h4 { margin:16px 0 6px; font-size:.85rem; }
.rs-cards { display:grid; grid-template-columns:repeat(auto-fit,minmax(150px,1fr)); gap:8px; }
.rs-card { background:var(--rs-panel); border-radius:8px; padding:8px 10px; }
.rs-card b { display:block; font-size:1.05rem; }
.rs-card b.long { font-size:.85rem; }
.rs-perf { display:grid; grid-template-columns:max-content minmax(40px,1fr) max-content; gap:6px 10px; align-items:center; }
.rs-perf .track { background:var(--rs-panel); border-radius:4px; height:16px; overflow:hidden; }
.rs-perf .fill { background:var(--md-primary-fg-color,#0288d1); height:100%; }
.rs-perf .fill.low { background:var(--rs-warn); }
.rs-table { overflow-x:auto; max-width:100%; }
.rs table { font-size:.75rem; }
.rs tr.sel td { font-weight:700; background:var(--rs-panel); }
.rs tbody tr { cursor:pointer; }
.rs-note { opacity:.75; font-size:.7rem; margin-top:8px; }
`;

  const DISKS = {
    hdd: { name: "HDD 7200 rpm", seqR: 250, seqW: 250, rndR: 180, rndW: 180 },
    ssd: { name: "SSD SATA", seqR: 550, seqW: 500, rndR: 90000, rndW: 30000 },
  };

  const LEVELS = {
    "0":  { name: "RAID 0",   need: "mínimo 2 discos", ok: n => n >= 2 },
    "1":  { name: "RAID 1",   need: "mínimo 2 discos", ok: n => n >= 2 },
    "5":  { name: "RAID 5",   need: "mínimo 3 discos", ok: n => n >= 3 },
    "6":  { name: "RAID 6",   need: "mínimo 4 discos", ok: n => n >= 4 },
    "10": { name: "RAID 10",  need: "número par de discos, mínimo 4", ok: n => n >= 4 && n % 2 === 0 },
    "01": { name: "RAID 0+1", need: "número par de discos, mínimo 4", ok: n => n >= 4 && n % 2 === 0 },
    "50": { name: "RAID 50",  need: "número par de discos, mínimo 6 (dos grupos RAID 5)", ok: n => n >= 6 && n % 2 === 0 },
  };
  const ORDER = ["0", "1", "5", "6", "10", "01", "50"];
  const ROWS = "ABCDEFGHIJKL";

  // Capacidad útil en número de discos y tipo de redundancia
  function usableDisks(l, n) {
    return { "0": n, "1": 1, "5": n - 1, "6": n - 2, "10": n / 2, "01": n / 2, "50": n - 2 }[l];
  }
  function redundancyKind(l) {
    return { "0": null, "1": "copy", "5": "par", "6": "par", "10": "copy", "01": "copy", "50": "par" }[l];
  }
  // Fallos tolerados: [seguro, máximo si caen en el sitio "bueno"]
  function tolerance(l, n) {
    return { "0": [0, 0], "1": [n - 1, n - 1], "5": [1, 1], "6": [2, 2],
             "10": [1, n / 2], "01": [1, n / 2], "50": [1, 2] }[l];
  }
  // Rendimiento relativo a un disco (modelo teórico simplificado)
  function perf(l, n) {
    const t = {
      "0":  [n, n, n, n],
      "1":  [n, 1, n, 1],
      "5":  [n - 1, n - 1, n, n / 4],
      "6":  [n - 2, n - 2, n, n / 6],
      "10": [n, n / 2, n, n / 2],
      "01": [n, n / 2, n, n / 2],
      "50": [n - 2, n - 2, n, n / 4],
    }[l];
    return { seqR: t[0], seqW: t[1], rndR: t[2], rndW: t[3] };
  }
  // Discos que hay que leer enteros para reconstruir un disco
  function rebuildReads(l, n) {
    return { "0": 0, "1": 1, "5": n - 1, "6": n - 1, "10": 1, "01": n / 2, "50": n / 2 - 1 }[l];
  }

  // Qué supone un segundo fallo mientras se reconstruye el primero
  function secondFailure(l, n) {
    if (l === "0") return "No hay reconstrucción: con el primer fallo ya se pierde todo";
    if (l === "1") return n === 2 ? "Si falla el otro disco, se pierde todo" : "Aguanta " + (n - 2) + " fallo" + (n > 3 ? "s" : "") + " más";
    if (l === "5") return "Cualquier otro fallo, o un sector ilegible, hace perder los datos";
    if (l === "6") return "Aguanta un fallo más; un tercero sería grave";
    if (l === "10") return "Solo es grave si falla su compañero de espejo";
    if (l === "01") return "Es grave si falla cualquier disco del otro RAID 0 (" + n / 2 + " discos)";
    if (l === "50") return "Es grave si falla otro disco del mismo grupo";
  }

  function groups(l, n) {
    const idx = k => Array.from({ length: k }, (_, i) => i);
    if (l === "10") return { caption: "RAID 0 entre los espejos", list: idx(n / 2).map(k => ({ label: "Espejo " + (k + 1), disks: [2 * k, 2 * k + 1] })) };
    if (l === "01") return { caption: "RAID 1 entre los dos RAID 0", list: [0, 1].map(h => ({ label: "RAID 0 " + (h ? "(copia)" : "(original)"), disks: idx(n / 2).map(i => i + h * n / 2) })) };
    if (l === "50") return { caption: "RAID 0 entre los grupos", list: [0, 1].map(g => ({ label: "Grupo " + (g + 1) + " (RAID 5)", disks: idx(n / 2).map(i => i + g * n / 2) })) };
    return { caption: "", list: [{ label: "", disks: idx(n) }] };
  }

  // Bandas que se dibujan: 4, salvo en los niveles con paridad, donde hacen falta
  // tantas como discos (o como discos por grupo en RAID 50) para que la paridad
  // dé la vuelta completa y se vea repartida entre todos
  function stripes(l, n) {
    if (l === "5" || l === "6") return Math.max(4, n);
    if (l === "50") return Math.max(4, n / 2);
    return 4;
  }

  // Bloques de cada disco en las primeras bandas
  function layout(l, n) {
    const disks = Array.from({ length: n }, () => []);
    for (let s = 0; s < stripes(l, n); s++) {
      const L = ROWS[s];
      if (l === "0") for (let d = 0; d < n; d++) disks[d].push([L + (d + 1), "data"]);
      if (l === "1") for (let d = 0; d < n; d++) disks[d].push(["A" + (s + 1), d ? "copy" : "data"]);
      if (l === "5" || l === "6") {
        const q = ((n - 1 - s) % n + n) % n, p = (q - 1 + n) % n;
        let k = 1;
        for (let d = 0; d < n; d++) {
          if (d === q) disks[d].push([L + (l === "6" ? "q" : "p"), "par"]);
          else if (l === "6" && d === p) disks[d].push([L + "p", "par"]);
          else disks[d].push([L + k++, "data"]);
        }
      }
      if (l === "10") for (let d = 0; d < n; d++) disks[d].push([L + (Math.floor(d / 2) + 1), d % 2 ? "copy" : "data"]);
      if (l === "01") for (let d = 0; d < n; d++) disks[d].push([L + (d % (n / 2) + 1), d < n / 2 ? "data" : "copy"]);
      if (l === "50") {
        const m = n / 2, p = ((m - 1 - s) % m + m) % m;
        for (let g = 0; g < 2; g++) {
          let k = g * (m - 1) + 1;
          for (let i = 0; i < m; i++) disks[g * m + i].push(i === p ? [L + "p", "par"] : [L + k++, "data"]);
        }
      }
    }
    return disks;
  }

  function survives(l, n, failed) {
    const f = [...failed];
    if (l === "0") return f.length === 0;
    if (l === "1") return f.length < n;
    if (l === "5") return f.length <= 1;
    if (l === "6") return f.length <= 2;
    if (l === "10") return f.every(d => !failed.has(d ^ 1));
    if (l === "01") return !(f.some(d => d < n / 2) && f.some(d => d >= n / 2));
    if (l === "50") return [0, 1].every(g => f.filter(d => Math.floor(d / (n / 2)) === g).length <= 1);
    return true;
  }

  const fmt = (x, dec = 0) => x.toLocaleString("es-ES", { maximumFractionDigits: dec, minimumFractionDigits: 0 });
  const fmtTB = x => fmt(x, 1) + " TB";
  const fmtX = x => "×" + fmt(x, 2);
  function fmtTime(h) {
    if (h < 1) return fmt(h * 60) + " min";
    if (h < 48) return fmt(h, 1) + " h";
    return fmt(h / 24, 1) + " días";
  }
  function tolText(t) {
    if (t[1] === 0) return "Ninguno";
    if (t[0] === t[1]) return t[0] + (t[0] === 1 ? " disco" : " discos cualesquiera");
    return t[0] + " seguro; hasta " + t[1] + " si caen bien repartidos";
  }

  function init() {
    const root = document.getElementById("raid-sim");
    if (!root || root.dataset.ready) return;
    root.dataset.ready = "1";
    if (!document.getElementById("raid-sim-css")) {
      const st = document.createElement("style");
      st.id = "raid-sim-css";
      st.textContent = CSS;
      document.head.appendChild(st);
    }

    const state = { level: "5", n: 4, cap: 4, type: "hdd", failed: new Set() };

    root.className = "rs";
    root.innerHTML = `
      <div class="rs-controls">
        <label>Nivel RAID <span class="rs-levels" role="group" aria-label="Nivel RAID"></span></label>
        <label>Número de discos: <output class="rs-n-out"></output>
          <input type="range" class="rs-n" min="2" max="12" step="1" aria-label="Número de discos"></label>
        <label>Capacidad de cada disco
          <select class="rs-cap">${[1, 2, 4, 8, 12, 16, 20].map(c => `<option value="${c}">${c} TB</option>`).join("")}</select></label>
        <label>Tipo de disco
          <select class="rs-type">${Object.entries(DISKS).map(([k, d]) => `<option value="${k}">${d.name}</option>`).join("")}</select></label>
      </div>
      <div class="rs-body"></div>
      <h4>Comparativa con el mismo número de discos</h4>
      <div class="rs-table"></div>
      <p class="rs-note">Modelo teórico simplificado. Valores de un disco: HDD 250 MB/s y 180 IOPS; SSD SATA 550/500 MB/s
        y 90 000/30 000 IOPS (lectura/escritura). No tiene en cuenta la caché de la controladora, la CPU ni la red.
        La reconstrucción supone que el disco nuevo se escribe a su velocidad máxima y sin otra carga: en la realidad tarda más.</p>`;

    const $ = sel => root.querySelector(sel);
    const levelsBox = $(".rs-levels");
    ORDER.forEach(l => {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = LEVELS[l].name;
      b.dataset.level = l;
      b.addEventListener("click", () => { state.level = l; state.failed.clear(); render(); });
      levelsBox.appendChild(b);
    });
    $(".rs-n").value = state.n;
    $(".rs-n").addEventListener("input", e => { state.n = +e.target.value; state.failed.clear(); render(); });
    $(".rs-cap").value = state.cap;
    $(".rs-cap").addEventListener("change", e => { state.cap = +e.target.value; render(); });
    $(".rs-type").addEventListener("change", e => { state.type = e.target.value; render(); });

    function render() {
      const { level: l, n, cap } = state;
      const disk = DISKS[state.type];
      $(".rs-n-out").textContent = n;
      levelsBox.querySelectorAll("button").forEach(b => {
        b.setAttribute("aria-pressed", b.dataset.level === l ? "true" : "false");
        b.disabled = !LEVELS[b.dataset.level].ok(n);
        b.title = b.disabled ? LEVELS[b.dataset.level].name + ": " + LEVELS[b.dataset.level].need : "";
      });
      renderTable(n, cap, disk);

      const body = $(".rs-body");
      if (!LEVELS[l].ok(n)) {
        body.innerHTML = `<div class="rs-msg">${LEVELS[l].name} necesita ${LEVELS[l].need}. Cambia el número de discos o elige otro nivel.</div>`;
        return;
      }

      // Discos
      const lay = layout(l, n), gr = groups(l, n);
      const groupsHtml = gr.list.map(g => `
        <div class="rs-group">${g.label ? `<div class="rs-group-label">${g.label}</div>` : ""}
          <div class="rs-disks">${g.disks.map(d => `
            <button type="button" class="rs-disk${state.failed.has(d) ? " failed" : ""}" data-disk="${d}"
              aria-pressed="${state.failed.has(d)}" aria-label="Disco ${d}${state.failed.has(d) ? " averiado" : ""}">
              <div class="rs-disk-name">Disco ${d}</div>
              ${lay[d].map(([t, k]) => `<div class="rs-block rs-${k}">${t}</div>`).join("")}
            </button>`).join("")}</div></div>`).join("");

      // Estado
      const nf = state.failed.size, alive = survives(l, n, state.failed);
      let st;
      if (nf === 0) st = `<div class="rs-status ok">Todos los discos funcionan. Pulsa un disco para simular que se avería.</div>`;
      else if (alive) st = `<div class="rs-status warn">Degradado: ${nf} ${nf === 1 ? "disco averiado" : "discos averiados"}, pero los datos siguen accesibles. Hay que cambiar el disco y reconstruir.<button type="button" class="rs-reset">Reparar todos</button></div>`;
      else st = `<div class="rs-status bad">Datos perdidos: ya no se puede reconstruir la información. Solo queda recuperar la copia de seguridad.<button type="button" class="rs-reset">Reparar todos</button></div>`;

      // Capacidad
      const raw = n * cap, use = usableDisks(l, n) * cap, red = raw - use, kind = redundancyKind(l);
      const pctU = use / raw * 100, pctR = 100 - pctU;
      const bar = `
        <div class="rs-bar">
          <div class="rs-data" style="width:${pctU}%">${pctU >= 15 ? fmtTB(use) : ""}</div>
          ${red > 0 ? `<div class="rs-${kind}" style="width:${pctR}%">${pctR >= 15 ? fmtTB(red) : ""}</div>` : ""}
        </div>
        <div class="rs-legend"><span class="l-data">Datos: ${fmtTB(use)} (${fmt(pctU)} %)</span>
          ${red > 0 ? `<span class="l-${kind}">${kind === "par" ? "Paridad" : "Copias"}: ${fmtTB(red)} (${fmt(pctR)} %)</span>` : ""}
          <span>Total en bruto: ${fmtTB(raw)}</span></div>`;

      // Tarjetas
      const t = tolerance(l, n), reads = rebuildReads(l, n);
      const hours = cap * 1e6 / disk.seqW / 3600;
      const cards = `
        <div class="rs-cards">
          <div class="rs-card">Capacidad útil<b>${fmtTB(use)}</b></div>
          <div class="rs-card">Eficiencia<b>${fmt(pctU)} %</b></div>
          <div class="rs-card">Fallos tolerados<b class="${t[0] === t[1] ? "" : "long"}">${tolText(t)}</b></div>
          <div class="rs-card">Si falla otro disco al reconstruir<b class="long">${secondFailure(l, n)}</b></div>
          <div class="rs-card">Reconstrucción mínima<b>${l === "0" ? "No se puede" : fmtTime(hours)}</b>
            ${l === "0" ? "Hay que restaurar la copia" : "Hay que leer " + fmtTB(reads * cap)}</div>
        </div>`;

      // Rendimiento
      const p = perf(l, n);
      const rows = [
        ["Lectura secuencial", p.seqR, disk.seqR, "MB/s"],
        ["Escritura secuencial", p.seqW, disk.seqW, "MB/s"],
        ["Lectura aleatoria", p.rndR, disk.rndR, "IOPS"],
        ["Escritura aleatoria", p.rndW, disk.rndW, "IOPS"],
      ];
      const perfHtml = `<div class="rs-perf">${rows.map(([name, f, base, u]) => `
          <span>${name}</span>
          <div class="track" title="${fmtX(f)} un disco"><div class="fill${f < n / 2 ? " low" : ""}" style="width:${Math.max(2, f / n * 100)}%"></div></div>
          <span>${fmt(f * base)} ${u} (${fmtX(f)})</span>`).join("")}</div>`;

      body.innerHTML = `
        <div class="rs-array"><div class="rs-groups">${groupsHtml}</div></div>
        ${gr.caption ? `<div class="rs-caption">${gr.caption}</div>` : ""}
        <div class="rs-legend" style="justify-content:center;margin-top:6px">
          <span class="l-data">Datos</span><span class="l-copy">Copia (espejo)</span><span class="l-par">Paridad</span></div>
        ${st}
        <h4>Espacio</h4>${bar}
        <h4>Resumen</h4>${cards}
        <h4>Rendimiento estimado (la barra llena equivale a RAID 0 con ${n} discos)</h4>${perfHtml}`;

      body.querySelectorAll(".rs-disk").forEach(b => b.addEventListener("click", () => {
        const d = +b.dataset.disk;
        state.failed.has(d) ? state.failed.delete(d) : state.failed.add(d);
        render();
      }));
      const r = body.querySelector(".rs-reset");
      if (r) r.addEventListener("click", () => { state.failed.clear(); render(); });
    }

    function renderTable(n, cap, disk) {
      const valid = ORDER.filter(l => LEVELS[l].ok(n));
      $(".rs-table").innerHTML = `
        <table><thead><tr><th>Nivel</th><th>Capacidad útil</th><th>Eficiencia</th><th>Fallos tolerados</th>
          <th>Lectura sec.</th><th>Escritura aleatoria</th><th>A leer al reconstruir</th></tr></thead>
        <tbody>${valid.map(l => {
          const use = usableDisks(l, n) * cap, p = perf(l, n), t = tolerance(l, n);
          return `<tr data-level="${l}" class="${l === state.level ? "sel" : ""}">
            <td>${LEVELS[l].name}</td><td>${fmtTB(use)}</td><td>${fmt(use / (n * cap) * 100)} %</td>
            <td>${t[0] === t[1] ? t[0] : t[0] + " (hasta " + t[1] + ")"}</td>
            <td>${fmt(p.seqR * disk.seqR)} MB/s</td><td>${fmt(p.rndW * disk.rndW)} IOPS</td>
            <td>${l === "0" ? "—" : fmtTB(rebuildReads(l, n) * cap)}</td></tr>`;
        }).join("")}</tbody></table>`;
      $(".rs-table").querySelectorAll("tbody tr").forEach(tr => tr.addEventListener("click", () => {
        state.level = tr.dataset.level; state.failed.clear(); render();
      }));
    }

    render();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
  if (window.document$ && window.document$.subscribe) window.document$.subscribe(init);
})();
