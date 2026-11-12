/* Demos interactivas de las diapositivas de la UD3 (criptografía).
   Cada demo se monta en un <div class="demo" data-demo="..."></div> dentro de la diapositiva:
     cesar        cifrado César con desplazamiento elegible
     cesar-romper fuerza bruta: las 25 posibilidades de un texto cifrado (data-texto)
     bits         cuánto se tarda en probar todas las claves de n bits
     hash         SHA-256 de dos textos, con los caracteres que cambian resaltados
     dh           Diffie-Hellman con el reloj de p = 23 y g = 5
   Sin dependencias. El SHA-256 se calcula aquí para que funcione también sin HTTPS. */
(function () {
  "use strict";

  const ABC = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

  function el(tag, attrs, html) {
    const e = document.createElement(tag);
    if (attrs) for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (html !== undefined) e.innerHTML = html;
    return e;
  }

  // Al pulsar Esc dentro de una caja de texto, se suelta el foco para que vuelvan a ir las flechas
  function releaseOnEsc(input) {
    input.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape") { input.blur(); ev.stopPropagation(); }
    });
  }

  // ---------- César ----------

  function shiftText(text, k) {
    return text.toUpperCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
      .replace(/[A-Z]/g, (c) => ABC[(ABC.indexOf(c) + k + 26) % 26]);
  }

  function demoCesar(root) {
    root.innerHTML = `
      <div class="demo-row">
        <label>Texto en claro <input type="text" class="demo-in" value="HOLA" maxlength="28" spellcheck="false"></label>
        <label>Desplazamiento <b class="demo-k">3</b> <input type="range" min="0" max="25" value="3"></label>
      </div>
      <div class="demo-abc"><div class="demo-abc-row top"></div><div class="demo-abc-row bottom"></div></div>
      <div class="demo-out"><span class="muted">Texto cifrado</span> <code class="demo-res"></code></div>`;
    const input = root.querySelector(".demo-in");
    const range = root.querySelector("input[type=range]");
    const top = root.querySelector(".top");
    const bottom = root.querySelector(".bottom");
    releaseOnEsc(input);
    function draw() {
      const k = +range.value;
      const used = new Set(shiftText(input.value, 0).replace(/[^A-Z]/g, ""));
      top.innerHTML = [...ABC].map((c) => `<span class="${used.has(c) ? "on" : ""}">${c}</span>`).join("");
      bottom.innerHTML = [...ABC].map((c) => `<span class="${used.has(c) ? "on" : ""}">${shiftText(c, k)}</span>`).join("");
      root.querySelector(".demo-k").textContent = k;
      root.querySelector(".demo-res").textContent = shiftText(input.value, k) || " ";
    }
    input.addEventListener("input", draw);
    range.addEventListener("input", draw);
    draw();
  }

  function demoCesarRomper(root) {
    const texto = root.dataset.texto || "HO DWDTXH HV D ODV FLQFR";
    let html = `<div class="demo-brute">`;
    for (let k = 1; k <= 25; k++) {
      html += `<div><b>${k}</b> ${shiftText(texto, -k)}</div>`;
    }
    root.innerHTML = html + `</div>`;
    root.querySelectorAll(".demo-brute > div").forEach((d) =>
      d.addEventListener("click", () => d.classList.toggle("on")));
  }

  // ---------- Fuerza bruta según los bits de la clave ----------

  const RATE = 1e12; // claves por segundo: un billón
  const UNIVERSE_YEARS = 1.38e10;

  function fmtBig(n) {
    // n es BigInt
    if (n < 1000000000000n) return Number(n).toLocaleString("es-ES");
    const s = n.toString();
    const exp = s.length - 1;
    const mant = (s[0] + "," + s.slice(1, 3)).replace(/,?0+$/, "");
    return `${mant} × 10<sup>${exp}</sup>`;
  }

  function fmtTime(seconds) {
    const units = [
      [1, "segundos"], [60, "minutos"], [3600, "horas"], [86400, "días"], [31557600, "años"]
    ];
    if (seconds < 1) return "menos de un segundo";
    let [div, name] = units[0];
    for (const u of units) if (seconds >= u[0]) [div, name] = u;
    const v = seconds / div;
    if (name === "años" && v >= 1e6) {
      const exp = Math.floor(Math.log10(v));
      const mant = (v / 10 ** exp).toFixed(1).replace(".", ",").replace(/,0$/, "");
      return `${mant} × 10<sup>${exp}</sup> años`;
    }
    return `${v.toLocaleString("es-ES", { maximumFractionDigits: v < 10 ? 1 : 0 })} ${name}`;
  }

  function demoBits(root) {
    root.innerHTML = `
      <div class="demo-row">
        <label>Longitud de la clave <b class="demo-k"></b> <input type="range" min="1" max="256" value="56"></label>
        <div class="demo-presets">
          <button data-b="4">PIN de 4 cifras (≈ 13 bits)</button><button data-b="56">DES 56</button>
          <button data-b="128">AES 128</button><button data-b="256">AES 256</button>
        </div>
      </div>
      <div class="demo-bits-res">
        <div><span class="muted">Claves posibles</span><b class="demo-n"></b></div>
        <div><span class="muted">Tiempo para probarlas todas*</span><b class="demo-t"></b></div>
      </div>
      <div class="demo-meter"><div></div></div>
      <p class="demo-note">* Con un equipo que prueba <b>un billón</b> (10<sup>12</sup>) de claves por segundo. La edad del universo es de unos 1,4 × 10<sup>10</sup> años.</p>`;
    const range = root.querySelector("input[type=range]");
    root.querySelectorAll("button").forEach((b) =>
      b.addEventListener("click", () => {
        range.value = b.dataset.b === "4" ? 13 : b.dataset.b;
        draw();
      }));
    function draw() {
      const bits = +range.value;
      const n = 2n ** BigInt(bits);
      const secs = Math.pow(2, bits) / RATE;
      root.querySelector(".demo-k").textContent = bits + " bits";
      root.querySelector(".demo-n").innerHTML = fmtBig(n);
      let t = fmtTime(secs);
      const years = secs / 31557600;
      if (years > UNIVERSE_YEARS) {
        const times = years / UNIVERSE_YEARS;
        const exp = Math.floor(Math.log10(times));
        const txt = exp < 3 ? Math.round(times).toLocaleString("es-ES") : `10<sup>${exp}</sup>`;
        t += `<small>≈ ${txt} veces la edad del universo</small>`;
      }
      root.querySelector(".demo-t").innerHTML = t;
      // Barra: 0 = instantáneo, 100 % = una vez la edad del universo (escala logarítmica)
      const pct = Math.max(2, Math.min(100, (Math.log10(Math.max(secs, 1)) / Math.log10(UNIVERSE_YEARS * 31557600)) * 100));
      const bar = root.querySelector(".demo-meter div");
      bar.style.width = pct + "%";
      bar.className = years < 1 ? "bad" : years < 1e6 ? "meh" : "ok";
    }
    range.addEventListener("input", draw);
    draw();
  }

  // ---------- SHA-256 ----------

  const K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ]);

  function sha256(text) {
    const msg = new TextEncoder().encode(text);
    const len = msg.length;
    const total = Math.ceil((len + 9) / 64) * 64;
    const buf = new Uint8Array(total);
    buf.set(msg);
    buf[len] = 0x80;
    const view = new DataView(buf.buffer);
    view.setUint32(total - 8, Math.floor((len * 8) / 0x100000000));
    view.setUint32(total - 4, (len * 8) >>> 0);
    const H = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
                               0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
    const W = new Uint32Array(64);
    const rotr = (x, n) => (x >>> n) | (x << (32 - n));
    for (let off = 0; off < total; off += 64) {
      for (let i = 0; i < 16; i++) W[i] = view.getUint32(off + i * 4);
      for (let i = 16; i < 64; i++) {
        const s0 = rotr(W[i - 15], 7) ^ rotr(W[i - 15], 18) ^ (W[i - 15] >>> 3);
        const s1 = rotr(W[i - 2], 17) ^ rotr(W[i - 2], 19) ^ (W[i - 2] >>> 10);
        W[i] = (W[i - 16] + s0 + W[i - 7] + s1) >>> 0;
      }
      let [a, b, c, d, e, f, g, h] = H;
      for (let i = 0; i < 64; i++) {
        const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
        const ch = (e & f) ^ (~e & g);
        const t1 = (h + S1 + ch + K[i] + W[i]) >>> 0;
        const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const t2 = (S0 + maj) >>> 0;
        h = g; g = f; f = e; e = (d + t1) >>> 0;
        d = c; c = b; b = a; a = (t1 + t2) >>> 0;
      }
      H[0] += a; H[1] += b; H[2] += c; H[3] += d; H[4] += e; H[5] += f; H[6] += g; H[7] += h;
    }
    return Array.from(H, (x) => x.toString(16).padStart(8, "0")).join("");
  }

  function demoHash(root) {
    const a = root.dataset.a || "Hola mundo";
    const b = root.dataset.b || "hola mundo";
    root.innerHTML = `
      <div class="demo-hash">
        <label>Texto 1 <input type="text" class="h1" spellcheck="false"></label>
        <code class="o1"></code>
        <label>Texto 2 <input type="text" class="h2" spellcheck="false"></label>
        <code class="o2"></code>
      </div>
      <div class="demo-out"><span class="demo-same"></span></div>`;
    const i1 = root.querySelector(".h1");
    const i2 = root.querySelector(".h2");
    i1.value = a; i2.value = b;
    releaseOnEsc(i1); releaseOnEsc(i2);
    function draw() {
      const x = sha256(i1.value);
      const y = sha256(i2.value);
      let same = 0;
      let hx = "", hy = "";
      for (let i = 0; i < 64; i++) {
        if (x[i] === y[i]) { same++; hx += x[i]; hy += y[i]; }
        else { hx += `<span class="diff">${x[i]}</span>`; hy += `<span class="diff">${y[i]}</span>`; }
      }
      root.querySelector(".o1").innerHTML = hx;
      root.querySelector(".o2").innerHTML = hy;
      root.querySelector(".demo-same").innerHTML = x === y
        ? `<span class="ok">Los dos hashes son idénticos</span>: los textos son exactamente iguales.`
        : `Coinciden <b>${same} de 64</b> caracteres, y solo por casualidad (de media coinciden 4). En <span class="diff">naranja</span>, los que cambian.`;
    }
    i1.addEventListener("input", draw);
    i2.addEventListener("input", draw);
    draw();
  }

  // ---------- Diffie-Hellman con p = 23 y g = 5 ----------

  function modpow(base, exp, mod) {
    let r = 1;
    base %= mod;
    for (let i = 0; i < exp; i++) r = (r * base) % mod;
    return r;
  }

  function demoDH(root) {
    const p = 23, g = 5;
    root.innerHTML = `
      <div class="demo-dh">
        <div class="side ana">
          <h5><span class="ms">person</span> Ana</h5>
          <label>Secreto <b class="sa"></b> <input type="range" class="ra" min="2" max="21" value="6"></label>
          <p>Envía 5<sup class="ea"></sup> mod 23 = <b class="A"></b></p>
          <p class="calc">Calcula <span class="Bb"></span><sup class="ea2"></sup> mod 23 = <b class="ka"></b></p>
        </div>
        <div class="side spy">
          <h5><span class="ms">visibility</span> El espía ve</h5>
          <p>p = 23 · g = 5</p>
          <p>Ana → <b class="A2"></b> · Bea → <b class="B2"></b></p>
          <p class="muted">No ve los secretos: para sacarlos tiene que probar posiciones del reloj</p>
        </div>
        <div class="side bea">
          <h5><span class="ms">person</span> Bea</h5>
          <label>Secreto <b class="sb"></b> <input type="range" class="rb" min="2" max="21" value="15"></label>
          <p>Envía 5<sup class="eb"></sup> mod 23 = <b class="B"></b></p>
          <p class="calc">Calcula <span class="Aa"></span><sup class="eb2"></sup> mod 23 = <b class="kb"></b></p>
        </div>
      </div>
      <div class="demo-out center"><span class="ms">key</span> Secreto compartido: <b class="k"></b> <span class="muted">(nunca ha viajado por la red)</span></div>`;
    const ra = root.querySelector(".ra");
    const rb = root.querySelector(".rb");
    const $ = (s) => root.querySelector(s);
    function draw() {
      const a = +ra.value, b = +rb.value;
      const A = modpow(g, a, p), B = modpow(g, b, p);
      const ka = modpow(B, a, p), kb = modpow(A, b, p);
      $(".sa").textContent = a; $(".sb").textContent = b;
      $(".ea").textContent = a; $(".eb").textContent = b;
      $(".ea2").textContent = a; $(".eb2").textContent = b;
      $(".A").textContent = A; $(".B").textContent = B;
      $(".A2").textContent = A; $(".B2").textContent = B;
      $(".Bb").textContent = B; $(".Aa").textContent = A;
      $(".ka").textContent = ka; $(".kb").textContent = kb;
      $(".k").textContent = ka;
    }
    ra.addEventListener("input", draw);
    rb.addEventListener("input", draw);
    draw();
  }

  const DEMOS = { cesar: demoCesar, "cesar-romper": demoCesarRomper, bits: demoBits, hash: demoHash, dh: demoDH };

  function init() {
    document.querySelectorAll(".demo[data-demo]").forEach((root) => {
      const fn = DEMOS[root.dataset.demo];
      if (fn && !root.dataset.ready) {
        fn(root);
        root.insertAdjacentHTML("afterbegin", '<div class="demo-title"><span class="ms">touch_app</span> Pruébalo</div>');
        root.dataset.ready = "1";
      }
    });
  }

  // Exportado para poder probar el SHA-256 desde la consola o con Node
  if (typeof module !== "undefined") module.exports = { sha256, shiftText, modpow };

  if (typeof Reveal !== "undefined") {
    if (Reveal.isReady()) init(); else Reveal.on("ready", init);
  }
})();
