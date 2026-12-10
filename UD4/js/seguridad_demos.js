/* Demos interactivas de las diapositivas de la UD4 (seguridad activa).
   Cada demo se monta en un <div class="demo" data-demo="..."></div> dentro de la diapositiva:
     chmod        permisos rwx de propietario, grupo y resto, con su número y su línea de ls -l
     acl          ¿quién entra en /srv/facturas? Permisos clásicos + la ACL de sara
     password     cuánto se tarda en romper una contraseña (estimación sencilla)
     totp         códigos TOTP reales calculados en el móvil y en el servidor, con el reloj desajustable
     biometria    umbral de un sistema biométrico: falsos aceptados (FAR) y falsos rechazados (FRR)
     phishing     un correo falso para encontrar las señales que lo delatan
     extensiones  el Explorador con las extensiones ocultas o visibles
     incidente    clasificar las acciones de una respuesta a incidente por fases
   Sin dependencias. El SHA-1 y el HMAC del TOTP se calculan aquí para que funcione sin HTTPS. */
(function () {
  "use strict";

  function releaseOnEsc(input) {
    input.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape") { input.blur(); ev.stopPropagation(); }
    });
  }

  function esc(s) {
    return String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  }

  // ---------- chmod ----------

  const WHO = [
    { k: "u", name: "Propietario", who: "elena" },
    { k: "g", name: "Grupo", who: "contabilidad" },
    { k: "o", name: "Resto", who: "los demás" }
  ];
  const PERM = [
    { k: "r", v: 4, verb: "leer" },
    { k: "w", v: 2, verb: "modificar" },
    { k: "x", v: 1, verb: "ejecutar" }
  ];

  function demoChmod(root) {
    let rows = "";
    WHO.forEach((w, i) => {
      rows += `<div class="pm-row"><span class="pm-who"><b>${w.name}</b><small>${w.who}</small></span>`;
      PERM.forEach((p) => {
        rows += `<button class="pm-bit" data-i="${i}" data-v="${p.v}" title="${p.verb}">${p.k}</button>`;
      });
      rows += `<span class="pm-num" data-n="${i}">0</span><span class="pm-txt" data-t="${i}"></span></div>`;
    });
    root.innerHTML = `
      <div class="pm-grid">${rows}</div>
      <div class="pm-out">
        <div><span class="muted">Orden</span> <code class="pm-cmd"></code></div>
        <div><span class="muted">ls -l</span> <code class="pm-ls"></code></div>
      </div>
      <div class="demo-presets"><span class="muted">Valores típicos:</span>
        <button data-p="644">644</button><button data-p="755">755</button><button data-p="770">770</button>
        <button data-p="640">640</button><button data-p="600">600</button><button data-p="777">777</button>
      </div>
      <p class="pm-warn"></p>`;
    const val = [6, 4, 0];
    function draw() {
      root.querySelectorAll(".pm-bit").forEach((b) => b.classList.toggle("on", (val[b.dataset.i] & b.dataset.v) !== 0));
      let ls = "-";
      val.forEach((n, i) => {
        root.querySelector(`[data-n="${i}"]`).textContent = n;
        const can = PERM.filter((p) => n & p.v).map((p) => p.verb);
        root.querySelector(`[data-t="${i}"]`).textContent = can.length ? can.join(", ") : "nada";
        ls += PERM.map((p) => (n & p.v ? p.k : "-")).join("");
      });
      const num = val.join("");
      root.querySelector(".pm-cmd").textContent = `chmod ${num} nominas.ods`;
      root.querySelector(".pm-ls").textContent = `${ls}. 1 elena contabilidad 4521 nominas.ods`;
      const warn = root.querySelector(".pm-warn");
      if (val[2] & 2) {
        warn.className = "pm-warn bad";
        warn.innerHTML = "<b>Peligro:</b> cualquier usuario del sistema puede modificar el fichero.";
      } else if (val[2] & 4) {
        warn.className = "pm-warn meh";
        warn.innerHTML = "Cualquier usuario del sistema puede <b>leer</b> las nóminas. ¿Seguro?";
      } else if (val[0] === 0) {
        warn.className = "pm-warn meh";
        warn.innerHTML = "Ni la propia elena puede usar su fichero.";
      } else {
        warn.className = "pm-warn ok";
        warn.innerHTML = "Correcto: el resto de usuarios no puede ni leerlo.";
      }
    }
    root.querySelectorAll(".pm-bit").forEach((b) => b.addEventListener("click", () => {
      val[b.dataset.i] ^= +b.dataset.v;
      draw();
    }));
    root.querySelectorAll("[data-p]").forEach((b) => b.addEventListener("click", () => {
      [...b.dataset.p].forEach((c, i) => (val[i] = +c));
      draw();
    }));
    draw();
  }

  // ---------- ACL de la gestoría ----------

  const PEOPLE = [
    { id: "elena", label: "elena", sub: "contabilidad" },
    { id: "pablo", label: "pablo", sub: "contabilidad" },
    { id: "sara", label: "sara", sub: "recepción" },
    { id: "marcos", label: "marcos", sub: "otro usuario" },
    { id: "root", label: "root", sub: "superusuario" }
  ];

  function demoAcl(root) {
    root.innerHTML = `
      <div class="acl-wrap">
        <div>
          <div class="acl-pick"><span class="muted">¿Quién?</span> ${PEOPLE.map((p) => `<button data-u="${p.id}"><b>${p.label}</b><small>${p.sub}</small></button>`).join("")}</div>
          <div class="acl-pick"><span class="muted">¿Qué intenta?</span>
            <button data-a="r"><span class="ms">visibility</span> Entrar y ver las facturas</button>
            <button data-a="w"><span class="ms">edit</span> Crear o modificar</button>
          </div>
          <label class="acl-toggle"><input type="checkbox" checked> La ACL de sara está puesta (<code>setfacl -m u:sara:rx</code>)</label>
          <div class="acl-res"></div>
        </div>
        <pre class="acl-facl"><code></code></pre>
      </div>`;
    let user = "sara", act = "r";
    const chk = root.querySelector("input");
    function draw() {
      const acl = chk.checked;
      root.querySelectorAll("[data-u]").forEach((b) => b.classList.toggle("on", b.dataset.u === user));
      root.querySelectorAll("[data-a]").forEach((b) => b.classList.toggle("on", b.dataset.a === act));
      const lines = [
        ["# file: srv/facturas", ""],
        ["# owner: root", ""],
        ["# group: contabilidad", ""],
        ["user::rwx", "owner"],
        ...(acl ? [["user:sara:r-x", "sara"]] : []),
        ["group::rwx", "group"],
        ["mask::rwx", ""],
        ["other::---", "other"]
      ];
      let hit, ok, why;
      if (user === "root") {
        hit = "owner"; ok = true;
        why = "<b>root</b> es el propietario y, además, el superusuario: se salta los permisos.";
      } else if (user === "elena" || user === "pablo") {
        hit = "group"; ok = true;
        why = `<b>${user}</b> está en el grupo <code>contabilidad</code>, que tiene <code>rwx</code>.`;
      } else if (user === "sara" && acl) {
        hit = "sara"; ok = act === "r";
        why = ok ? "La ACL da a <b>sara</b> <code>r-x</code> en la carpeta: puede entrar y ver los nombres. Para <b>leer</b> una factura necesita, además, <code>r</code> en ese fichero."
                 : "La ACL da a <b>sara</b> <code>r-x</code>: falta la <code>w</code>. Puede leer, pero no cambiar nada.";
      } else {
        hit = "other"; ok = false;
        why = `<b>${user}</b> no es el propietario ni está en el grupo${user === "sara" ? " y no tiene ACL" : ""}: le toca <code>other::---</code>. No entra.`;
      }
      root.querySelector(".acl-facl code").innerHTML = lines.map(([t, k]) =>
        `<span class="${k && k === hit ? (ok ? "hit-ok" : "hit-bad") : ""}">${t}</span>`).join("\n");
      root.querySelector(".acl-res").className = "acl-res " + (ok ? "ok" : "bad");
      root.querySelector(".acl-res").innerHTML =
        `<span class="ms">${ok ? "check_circle" : "block"}</span><div><b>${ok ? "Permitido" : "Permiso denegado"}</b><br>${why}</div>`;
    }
    root.querySelectorAll("[data-u]").forEach((b) => b.addEventListener("click", () => { user = b.dataset.u; draw(); }));
    root.querySelectorAll("[data-a]").forEach((b) => b.addEventListener("click", () => { act = b.dataset.a; draw(); }));
    chk.addEventListener("change", draw);
    draw();
  }

  // ---------- Contraseñas ----------

  const RATE = 1e10; // contraseñas por segundo contra un hash rápido (tarjeta gráfica)
  const COMMON = ["123456", "123456789", "12345678", "1234567", "12345", "1234", "111111", "000000", "123123",
    "password", "password1", "qwerty", "qwerty123", "abc123", "admin", "iloveyou", "contraseña", "contrasena",
    "hola", "hola123", "tequiero", "teamo", "princesa", "dragon", "monkey", "football", "futbol", "barcelona",
    "realmadrid", "letmein", "welcome", "000000", "654321", "1q2w3e4r", "asdfgh", "zxcvbn"];
  const WORDS = ["girasol", "verano", "otoño", "otono", "invierno", "primavera", "password", "admin", "hola", "amor",
    "futbol", "barcelona", "madrid", "valencia", "sevilla", "alicante", "sol", "luna", "dragon", "princesa", "tequiero",
    "gato", "perro", "casa", "españa", "espana", "familia", "mama", "papa", "contraseña", "contrasena", "secreto",
    "clave", "bienvenido", "welcome", "superman", "batman", "pokemon", "minecraft", "fortnite"];
  const UNIVERSE = 1.38e10 * 3.156e7; // segundos

  function fmtTime(s) {
    if (s < 1) return "menos de 1 segundo";
    const units = [[3.156e7, "año", "años"], [86400, "día", "días"], [3600, "hora", "horas"], [60, "minuto", "minutos"], [1, "segundo", "segundos"]];
    if (s > UNIVERSE) return "más que la edad del universo";
    for (const [u, one, many] of units) {
      if (s >= u) {
        const n = s / u;
        if (u === 3.156e7 && n >= 1e6) {
          if (n >= 1e12) return `${(n / 1e12).toLocaleString("es-ES", { maximumFractionDigits: 1 })} billones de años`;
          return `${(n / 1e6).toLocaleString("es-ES", { maximumFractionDigits: 1 })} millones de años`;
        }
        const r = Math.round(n);
        return `${r.toLocaleString("es-ES")} ${r === 1 ? one : many}`;
      }
    }
  }

  function fmtSci(n) {
    if (n < 1e6) return Math.round(n).toLocaleString("es-ES");
    const e = Math.floor(Math.log10(n));
    const m = (n / Math.pow(10, e)).toLocaleString("es-ES", { maximumFractionDigits: 1 });
    return `${m}·10<sup>${e}</sup>`;
  }

  function analyze(pw) {
    const low = pw.toLowerCase();
    if (!pw) return null;
    if (COMMON.includes(low)) {
      return { combos: 1e3, how: "Está en la lista de las contraseñas <b>más usadas</b>: es de las primeras que se prueban." };
    }
    // Frase de palabras separadas por guiones, espacios o puntos
    const parts = pw.split(/[-_ .]+/).filter(Boolean);
    if (parts.length >= 3 && parts.every((p) => /^[a-zA-ZñÑáéíóúÁÉÍÓÚ]{3,}\d?$/.test(p))) {
      return { combos: Math.pow(7776, parts.length),
        how: `Frase de <b>${parts.length} palabras</b>. Si son al azar de una lista de 7.776, hay 7.776<sup>${parts.length}</sup> combinaciones.` };
    }
    // Palabra conocida con las sustituciones típicas y un número o un año al final
    // Primero se quita lo que suele ir al final (año, cifras, símbolos) y luego se deshacen las sustituciones
    const stem = low.replace(/[\d!?.,#*_+-]+$/, "").replace(/^[\d!?.,#*_+-]+/, "");
    const core = stem.replace(/@|4/g, "a").replace(/3/g, "e").replace(/1|!/g, "i").replace(/0/g, "o").replace(/\$|5/g, "s").replace(/7/g, "t");
    if (WORDS.includes(core) || COMMON.includes(core)) {
      return { combos: 1e11, how: `Es <b>«${esc(core)}»</b> con mayúsculas, sustituciones (<code>a→@</code>, <code>o→0</code>...) y algo al final. Los diccionarios de ataque ya prueban esas variantes.` };
    }
    let pool = 0;
    if (/[a-zñ]/.test(pw)) pool += 26;
    if (/[A-ZÑ]/.test(pw)) pool += 26;
    if (/\d/.test(pw)) pool += 10;
    if (/[^a-zA-ZñÑ\d]/.test(pw)) pool += 33;
    const len = [...pw].length;
    const kinds = [pool >= 26 && /[a-zñ]/.test(pw) ? "minúsculas" : "", /[A-ZÑ]/.test(pw) ? "mayúsculas" : "", /\d/.test(pw) ? "cifras" : "", /[^a-zA-ZñÑ\d]/.test(pw) ? "símbolos" : ""].filter(Boolean);
    return { combos: Math.pow(pool, len),
      how: `Fuerza bruta: <b>${len}</b> caracteres de un grupo de <b>${pool}</b> (${kinds.join(", ")}): ${pool}<sup>${len}</sup> combinaciones.` };
  }

  function demoPassword(root) {
    root.innerHTML = `
      <label>Contraseña <input type="text" class="demo-in" value="Gir@sol2024!" maxlength="48" spellcheck="false" autocomplete="off"></label>
      <div class="demo-presets" style="margin-top: 10px;"><span class="muted">Prueba:</span>
        <button>123456</button><button>Gir@sol2024!</button><button>girasolazul</button><button>Xk#9mP!q</button>
        <button>Xk#9mP!qZ2$w</button><button>grapa-caballo-nube-tambor-lunes</button>
      </div>
      <div class="demo-bits-res">
        <div><span>Combinaciones que probar</span><b class="pw-combos"></b></div>
        <div><span>Tiempo con una tarjeta gráfica</span><b class="pw-time"></b><small>a 10.000 millones por segundo</small></div>
      </div>
      <div class="demo-meter"><div></div></div>
      <p class="demo-note pw-how"></p>
      <p class="demo-note"><span class="ms" style="font-size: 1.1em; vertical-align: -3px;">warning</span> No escribas aquí tus contraseñas reales. Se calcula en tu navegador, pero es una costumbre que conviene no tener.</p>`;
    const input = root.querySelector(".demo-in");
    releaseOnEsc(input);
    function draw() {
      const r = analyze(input.value);
      const meter = root.querySelector(".demo-meter div");
      if (!r) {
        root.querySelector(".pw-combos").textContent = "—";
        root.querySelector(".pw-time").textContent = "—";
        root.querySelector(".pw-how").innerHTML = "";
        meter.style.width = "0";
        return;
      }
      const secs = r.combos / RATE;
      root.querySelector(".pw-combos").innerHTML = fmtSci(r.combos);
      root.querySelector(".pw-time").textContent = fmtTime(secs);
      root.querySelector(".pw-how").innerHTML = r.how;
      const pct = Math.max(3, Math.min(100, (Math.log10(Math.max(secs, 1)) / Math.log10(3.156e7 * 1e6)) * 100));
      meter.style.width = pct + "%";
      meter.className = secs < 86400 ? "bad" : secs < 3.156e8 ? "meh" : "ok";
    }
    input.addEventListener("input", draw);
    root.querySelectorAll(".demo-presets button").forEach((b) => b.addEventListener("click", () => { input.value = b.textContent; draw(); }));
    draw();
  }

  // ---------- TOTP (RFC 6238) ----------

  function sha1(bytes) {
    const ml = bytes.length;
    const withPad = new Uint8Array(((ml + 9 + 63) >> 6) << 6);
    withPad.set(bytes);
    withPad[ml] = 0x80;
    const dv = new DataView(withPad.buffer);
    dv.setUint32(withPad.length - 4, ml * 8);
    dv.setUint32(withPad.length - 8, Math.floor((ml * 8) / 0x100000000));
    let h0 = 0x67452301, h1 = 0xefcdab89, h2 = 0x98badcfe, h3 = 0x10325476, h4 = 0xc3d2e1f0;
    const w = new Uint32Array(80);
    for (let off = 0; off < withPad.length; off += 64) {
      for (let i = 0; i < 16; i++) w[i] = dv.getUint32(off + i * 4);
      for (let i = 16; i < 80; i++) { const x = w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16]; w[i] = (x << 1) | (x >>> 31); }
      let a = h0, b = h1, c = h2, d = h3, e = h4;
      for (let i = 0; i < 80; i++) {
        let f, k;
        if (i < 20) { f = (b & c) | (~b & d); k = 0x5a827999; }
        else if (i < 40) { f = b ^ c ^ d; k = 0x6ed9eba1; }
        else if (i < 60) { f = (b & c) | (b & d) | (c & d); k = 0x8f1bbcdc; }
        else { f = b ^ c ^ d; k = 0xca62c1d6; }
        const t = (((a << 5) | (a >>> 27)) + f + e + k + w[i]) >>> 0;
        e = d; d = c; c = (b << 30) | (b >>> 2); b = a; a = t;
      }
      h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0; h4 = (h4 + e) >>> 0;
    }
    const out = new Uint8Array(20);
    const odv = new DataView(out.buffer);
    [h0, h1, h2, h3, h4].forEach((h, i) => odv.setUint32(i * 4, h));
    return out;
  }

  function hmacSha1(key, msg) {
    if (key.length > 64) key = sha1(key);
    const k = new Uint8Array(64);
    k.set(key);
    const ipad = new Uint8Array(64 + msg.length), opad = new Uint8Array(64 + 20);
    for (let i = 0; i < 64; i++) { ipad[i] = k[i] ^ 0x36; opad[i] = k[i] ^ 0x5c; }
    ipad.set(msg, 64);
    opad.set(sha1(ipad), 64);
    return sha1(opad);
  }

  function base32(s) {
    const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
    let bits = "";
    for (const c of s.replace(/=+$/, "").toUpperCase()) bits += A.indexOf(c).toString(2).padStart(5, "0");
    const out = [];
    for (let i = 0; i + 8 <= bits.length; i += 8) out.push(parseInt(bits.slice(i, i + 8), 2));
    return new Uint8Array(out);
  }

  function totp(key, unixSeconds, digits) {
    const counter = Math.floor(unixSeconds / 30);
    const msg = new Uint8Array(8);
    const dv = new DataView(msg.buffer);
    dv.setUint32(0, Math.floor(counter / 0x100000000));
    dv.setUint32(4, counter >>> 0);
    const h = hmacSha1(key, msg);
    const o = h[19] & 0xf;
    const bin = ((h[o] & 0x7f) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3];
    return String(bin % Math.pow(10, digits || 6)).padStart(digits || 6, "0");
  }

  function demoTotp(root) {
    const SECRET = "JBSWY3DPEHPK3PXP";
    const key = base32(SECRET);
    root.innerHTML = `
      <div class="totp-wrap">
        <div class="totp-side">
          <h5><span class="ms">smartphone</span> Móvil de elena</h5>
          <div class="totp-code t-phone"></div>
          <div class="totp-bar"><div></div></div>
          <small class="t-phone-clock"></small>
        </div>
        <div class="totp-mid">
          <div class="totp-secret"><span class="ms">qr_code_2</span><b>Secreto compartido</b><code>${SECRET}</code><small>el código QR que se escaneó al activar la MFA</small></div>
          <label>Reloj del móvil <b class="t-off">0 s</b></label>
          <input type="range" min="-120" max="120" step="5" value="0">
          <div class="demo-presets" style="justify-content: center;"><button data-o="0">En hora</button><button data-o="-45">45 s de retraso</button><button data-o="90">90 s de adelanto</button></div>
        </div>
        <div class="totp-side">
          <h5><span class="ms">dns</span> Servidor</h5>
          <div class="totp-code t-srv"></div>
          <div class="totp-bar"><div></div></div>
          <small class="t-srv-clock"></small>
        </div>
      </div>
      <div class="totp-res"></div>`;
    const range = root.querySelector("input[type=range]");
    const bars = root.querySelectorAll(".totp-bar div");
    function hhmmss(t) { return new Date(t * 1000).toLocaleTimeString("es-ES"); }
    function tick() {
      if (!root.isConnected) return;
      const now = Date.now() / 1000;
      const off = +range.value;
      const tp = now + off;
      const cp = totp(key, tp), cs = totp(key, now);
      const prev = totp(key, now - 30), next = totp(key, now + 30);
      root.querySelector(".t-phone").textContent = cp.slice(0, 3) + " " + cp.slice(3);
      root.querySelector(".t-srv").textContent = cs.slice(0, 3) + " " + cs.slice(3);
      root.querySelector(".t-phone-clock").textContent = "Hora del móvil: " + hhmmss(tp);
      root.querySelector(".t-srv-clock").textContent = "Hora del servidor: " + hhmmss(now);
      root.querySelector(".t-off").textContent = (off > 0 ? "+" : "") + off + " s";
      bars[0].style.width = (100 * (30 - (tp % 30))) / 30 + "%";
      bars[1].style.width = (100 * (30 - (now % 30))) / 30 + "%";
      const res = root.querySelector(".totp-res");
      if (cp === cs) {
        res.className = "totp-res ok";
        res.innerHTML = '<span class="ms">check_circle</span> Los dos calculan el <b>mismo código</b>: acceso permitido.';
      } else if (cp === prev || cp === next) {
        res.className = "totp-res meh";
        res.innerHTML = '<span class="ms">schedule</span> El código es del intervalo de 30 s <b>anterior o siguiente</b>. Muchos servidores lo aceptan para tolerar un pequeño desfase.';
      } else {
        res.className = "totp-res bad";
        res.innerHTML = '<span class="ms">block</span> Los códigos <b>no coinciden</b>: «el código no funciona». Hay que poner en hora el móvil.';
      }
    }
    range.addEventListener("input", tick);
    root.querySelectorAll("[data-o]").forEach((b) => b.addEventListener("click", () => { range.value = b.dataset.o; tick(); }));
    tick();
    setInterval(tick, 250);
  }

  // ---------- Biometría: FAR y FRR ----------

  function erf(x) {
    const s = Math.sign(x); x = Math.abs(x);
    const t = 1 / (1 + 0.3275911 * x);
    const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
    return s * y;
  }
  const cdf = (x, m, sd) => 0.5 * (1 + erf((x - m) / (sd * Math.SQRT2)));
  const pdf = (x, m, sd) => Math.exp(-0.5 * Math.pow((x - m) / sd, 2)) / (sd * Math.sqrt(2 * Math.PI));

  function demoBiometria(root) {
    const IM = 35, IS = 11, GM = 68, GS = 10; // impostores y usuario legítimo
    const W = 760, H = 210, X = (s) => 20 + (s / 100) * (W - 40), Y = (p) => H - 28 - (p / 0.042) * (H - 50);
    function curve(m, sd, from, to) {
      let d = `M ${X(from)} ${Y(0)}`;
      for (let s = from; s <= to + 0.001; s += 0.5) d += ` L ${X(s).toFixed(1)} ${Y(pdf(s, m, sd)).toFixed(1)}`;
      return d + ` L ${X(to)} ${Y(0)} Z`;
    }
    root.innerHTML = `
      <svg class="bio-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Distribución de parecido de impostores y del usuario legítimo con el umbral">
        <path class="bio-im" d="${curve(IM, IS, 0, 100)}"/>
        <path class="bio-gm" d="${curve(GM, GS, 0, 100)}"/>
        <path class="bio-far"/><path class="bio-frr"/>
        <line class="bio-axis" x1="${X(0)}" y1="${Y(0)}" x2="${X(100)}" y2="${Y(0)}"/>
        <text x="${X(IM)}" y="${Y(pdf(IM, IM, IS)) - 8}" text-anchor="middle" class="bio-lbl im">Otras personas</text>
        <text x="${X(GM)}" y="${Y(pdf(GM, GM, GS)) - 8}" text-anchor="middle" class="bio-lbl gm">La persona registrada</text>
        <text x="${X(0)}" y="${H - 6}" class="bio-lbl">← se parece poco</text>
        <text x="${X(100)}" y="${H - 6}" text-anchor="end" class="bio-lbl">se parece mucho →</text>
        <line class="bio-th" y1="14" y2="${Y(0)}"/>
        <text class="bio-th-lbl" y="12" text-anchor="middle">umbral</text>
      </svg>
      <div class="demo-row" style="margin-top: 6px;">
        <label>Parecido exigido <b class="bio-t"></b> <input type="range" min="20" max="90" value="52"></label>
        <div class="demo-presets"><button data-t="40">Puerta de un gimnasio</button><button data-t="52">Móvil</button><button data-t="78">Cámara acorazada</button></div>
      </div>
      <div class="demo-bits-res">
        <div class="bio-far-box"><span><b style="display:inline; font-size:1em;">FAR</b> · falsos aceptados (entra quien no es)</span><b class="bio-far-v"></b><small>fallo de seguridad</small></div>
        <div class="bio-frr-box"><span><b style="display:inline; font-size:1em;">FRR</b> · falsos rechazados (no entra quien sí es)</span><b class="bio-frr-v"></b><small>fallo de comodidad</small></div>
      </div>`;
    const range = root.querySelector("input[type=range]");
    const pct = (p) => (p * 100).toLocaleString("es-ES", { maximumFractionDigits: p < 0.001 ? 3 : 1 }) + " %";
    function draw() {
      const t = +range.value;
      root.querySelector(".bio-t").textContent = t;
      root.querySelector(".bio-far").setAttribute("d", curve(IM, IS, t, 100));
      root.querySelector(".bio-frr").setAttribute("d", curve(GM, GS, 0, t));
      root.querySelectorAll(".bio-th").forEach((l) => { l.setAttribute("x1", X(t)); l.setAttribute("x2", X(t)); });
      root.querySelector(".bio-th-lbl").setAttribute("x", X(t));
      root.querySelector(".bio-far-v").textContent = pct(1 - cdf(t, IM, IS));
      root.querySelector(".bio-frr-v").textContent = pct(cdf(t, GM, GS));
    }
    range.addEventListener("input", draw);
    root.querySelectorAll("[data-t]").forEach((b) => b.addEventListener("click", () => { range.value = b.dataset.t; draw(); }));
    draw();
  }

  // ---------- Phishing ----------

  const CLUES = [
    "<b>Remitente</b>: el nombre dice «Mensajería Rápida», pero el dominio es <code>mensajeria-rapida-envios.top</code>, no el de la empresa.",
    "<b>Urgencia</b>: «URGENTE», «hoy», «24 horas». Quieren que actúes sin pensar.",
    "<b>Saludo genérico</b>: «Estimado cliente». Tu empresa de verdad sabe cómo te llamas.",
    "<b>Faltas de ortografía</b>: «envio», «a sido». Una empresa seria revisa sus correos.",
    "<b>Te piden pagar</b> una cantidad pequeña con tarjeta: lo que quieren son los <b>datos de la tarjeta</b>.",
    "<b>El enlace engaña</b>: el botón dice una cosa y la dirección real (al pasar el ratón) es <code>pago-seguro.xyz</code>.",
    "<b>Adjunto comprimido</b> que no esperabas: dentro suele haber un programa disfrazado de PDF."
  ];

  function demoPhishing(root) {
    const c = (i, html) => `<span class="ph-clue" data-c="${i}">${html}</span>`;
    root.innerHTML = `
      <div class="ph-wrap">
        <div class="ph-mail">
          <div class="ph-head">
            <div><span class="muted">De:</span> ${c(0, "Mensajería Rápida &lt;avisos@mensajeria-rapida-envios.top&gt;")}</div>
            <div><span class="muted">Asunto:</span> ${c(1, "<b>URGENTE: su paquete será devuelto hoy</b>")}</div>
            <div><span class="muted">Adjunto:</span> ${c(6, '<span class="ms">folder_zip</span> Albaran_47812.zip')}</div>
          </div>
          <div class="ph-body">
            <p>${c(2, "Estimado cliente,")}</p>
            <p>${c(3, "Su envio a sido retenido")} en nuestro centro logístico por falta de pago de los gastos de aduana.</p>
            <p>${c(4, "Debe abonar <b>1,99 €</b> con su tarjeta")} en las próximas <b>24 horas</b> o el paquete será devuelto al remitente.</p>
            <p style="text-align:center; margin: 14px 0;">${c(5, '<span class="ph-btn">Pagar y reprogramar la entrega</span><span class="ph-url">https://mensajeria-rapida.pago-seguro.xyz/es/pago</span>')}</p>
            <p class="muted">Atentamente,<br>Departamento de Atención al Cliente</p>
          </div>
        </div>
        <div class="ph-side">
          <div class="ph-count"><b>0</b> / ${CLUES.length} señales encontradas</div>
          <ol class="ph-list"></ol>
          <button class="ph-all">Mostrar todas</button>
        </div>
      </div>`;
    const found = new Set();
    function draw() {
      root.querySelector(".ph-count b").textContent = found.size;
      root.querySelectorAll(".ph-clue").forEach((e) => e.classList.toggle("on", found.has(+e.dataset.c)));
      root.querySelector(".ph-list").innerHTML = [...found].sort((a, b) => a - b).map((i) => `<li value="${i + 1}">${CLUES[i]}</li>`).join("");
    }
    root.querySelectorAll(".ph-clue").forEach((e) => e.addEventListener("click", () => { found.add(+e.dataset.c); draw(); }));
    root.querySelector(".ph-all").addEventListener("click", () => { CLUES.forEach((_, i) => found.add(i)); draw(); });
    draw();
  }

  // ---------- Extensiones ocultas ----------

  const FILES = [
    { n: "Factura_marzo", e: ".pdf", icon: "picture_as_pdf", type: "Documento PDF", bad: false,
      why: "Es un PDF de verdad. Aun así, ábrelo solo si esperabas la factura." },
    { n: "Albaran_47812.pdf", e: ".js", icon: "javascript", type: "Archivo JavaScript", bad: true,
      why: "Es un <b>script</b>. «.pdf» es parte del nombre para engañar. Al abrirlo, Windows lo ejecuta." },
    { n: "Nominas_2026", e: ".xlsx", icon: "table_view", type: "Hoja de cálculo de Excel", bad: false,
      why: "Una hoja de Excel sin macros (<code>.xlsx</code>). Las que llevan macros son <code>.xlsm</code>: más cuidado." },
    { n: "foto_vacaciones.jpg", e: ".scr", icon: "settings_applications", type: "Protector de pantalla", bad: true,
      why: "<code>.scr</code> es un <b>programa</b> (protector de pantalla). No es una foto." },
    { n: "Presupuesto", e: ".docm", icon: "description", type: "Documento de Word con macros", bad: true,
      why: "Word <b>con macros</b> (<code>.docm</code>). Si pide «Habilitar contenido», no lo hagas." },
    { n: "Instalar_Office_GRATIS", e: ".exe", icon: "terminal", type: "Aplicación", bad: true,
      why: "Un <b>programa</b> de origen dudoso: troyano casi seguro." }
  ];

  function demoExtensiones(root) {
    root.innerHTML = `
      <div class="ex-win">
        <div class="ex-bar"><span class="ms">folder</span> Descargas
          <label class="ex-toggle"><input type="checkbox"> Extensiones de nombre de archivo</label>
        </div>
        <div class="ex-head"><span>Nombre</span><span>Tipo</span></div>
        <div class="ex-list">${FILES.map((f, i) => `<div class="ex-row" data-i="${i}"><span><span class="ms">${f.icon}</span> <span class="ex-name">${esc(f.n)}</span><span class="ex-ext">${f.e}</span></span><span class="ex-type">${f.type}</span></div>`).join("")}</div>
      </div>
      <p class="demo-note ex-why">Haz clic en un fichero para saber qué es en realidad.</p>`;
    const chk = root.querySelector("input");
    chk.addEventListener("change", () => root.querySelector(".ex-win").classList.toggle("show", chk.checked));
    root.querySelectorAll(".ex-row").forEach((r) => r.addEventListener("click", () => {
      const f = FILES[r.dataset.i];
      root.querySelectorAll(".ex-row").forEach((x) => x.classList.remove("sel"));
      r.classList.add("sel", f.bad ? "bad" : "ok");
      root.querySelector(".ex-why").innerHTML = `<span class="${f.bad ? "bad" : "ok"}"><b>${esc(f.n + f.e)}</b></span>: ${f.why}`;
    }));
  }

  // ---------- Fases de la respuesta a un incidente ----------

  const PHASES = ["?", "Contención", "Erradicación", "Recuperación", "Lecciones aprendidas", "No lo haría"];
  const ACTIONS = [
    ["Restaurar <code>Proyectos</code> desde la copia de la noche anterior", 3],
    ["Desconectar el servidor de la red", 1],
    ["Pagar el rescate para recuperar los ficheros cuanto antes", 5],
    ["Averiguar qué equipo de la red está cifrando los ficheros compartidos", 1],
    ["Formatear y reinstalar el equipo desde el que se lanzó el cifrado", 2],
    ["Escribir el informe y proponer mejoras", 4],
    ["Apagar todos los equipos de la oficina y esperar al lunes", 5],
    ["Comprobar que la copia de la noche anterior no está cifrada", 3]
  ];

  function demoIncidente(root) {
    root.innerHTML = `
      <div class="inc-list">${ACTIONS.map(([t], i) => `<div class="inc-row" data-i="${i}"><span class="inc-l">${String.fromCharCode(97 + i)})</span><span class="inc-t">${t}</span><button class="inc-p">?</button></div>`).join("")}</div>
      <div class="demo-presets" style="margin-top: 10px;"><button class="inc-check">Comprobar</button><button class="inc-sol">Ver la solución</button><button class="inc-reset">Empezar de nuevo</button><span class="inc-score muted"></span></div>`;
    const sel = ACTIONS.map(() => 0);
    const rows = root.querySelectorAll(".inc-row");
    function draw(check) {
      let good = 0;
      rows.forEach((r, i) => {
        r.querySelector(".inc-p").textContent = PHASES[sel[i]];
        r.querySelector(".inc-p").className = "inc-p p" + sel[i];
        r.classList.remove("inc-ok", "inc-bad");
        if (check) r.classList.add(sel[i] === ACTIONS[i][1] ? "inc-ok" : "inc-bad");
        if (sel[i] === ACTIONS[i][1]) good++;
      });
      root.querySelector(".inc-score").textContent = check ? `${good} de ${ACTIONS.length} bien` : "Haz clic en «?» para elegir la fase";
    }
    rows.forEach((r, i) => r.querySelector(".inc-p").addEventListener("click", () => { sel[i] = (sel[i] % 5) + 1; draw(false); }));
    root.querySelector(".inc-check").addEventListener("click", () => draw(true));
    root.querySelector(".inc-sol").addEventListener("click", () => { ACTIONS.forEach((a, i) => (sel[i] = a[1])); draw(true); });
    root.querySelector(".inc-reset").addEventListener("click", () => { sel.fill(0); draw(false); });
    draw(false);
  }

  // ---------- Montaje ----------

  const DEMOS = {
    chmod: demoChmod,
    acl: demoAcl,
    password: demoPassword,
    totp: demoTotp,
    biometria: demoBiometria,
    phishing: demoPhishing,
    extensiones: demoExtensiones,
    incidente: demoIncidente
  };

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

  // Exportado para poder probar el TOTP y el estimador con Node
  if (typeof module !== "undefined") module.exports = { sha1, hmacSha1, totp, base32, analyze, fmtTime };

  if (typeof Reveal !== "undefined") {
    if (Reveal.isReady()) init(); else Reveal.on("ready", init);
  }
})();
