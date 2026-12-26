/* Gestion Sabil Salam – démarrage hors-ligne (Firebase)
   Fournit window.claude.use("db" | "user" | "downloads" | "sample") à l'application,
   gère la connexion (directeur, secrétaire, enseignants) et les comptes. */
(function () {
  "use strict";
  var CFG = {
    apiKey: "AIzaSyCjUjyigZArVRopdixpyFjHplYs1aZXA04",
    authDomain: "gestion-sabil-salam.firebaseapp.com",
    projectId: "gestion-sabil-salam",
    storageBucket: "gestion-sabil-salam.firebasestorage.app",
    messagingSenderId: "893995753418",
    appId: "1:893995753418:web:6b73313109d08cbc8cf933"
  };
  var OWNER_EMAILS = ["sabilsalam0012@gmail.com"];
  var STAFF_DOMAIN = "@sabil-salam.app";
  var LVL_NAMES = { owner: "Directeur", admin: "Secrétaire / gestion", interact: "Enseignant" };

  var fb = window.firebase;
  fb.initializeApp(CFG);
  var auth = fb.auth();
  var fs = fb.firestore();
  fs.settings({ ignoreUndefinedProperties: true, cacheSizeBytes: fb.firestore.CACHE_SIZE_UNLIMITED, merge: true });
  var persistP = fs.enablePersistence({ synchronizeTabs: true }).catch(function (e) {
    console.warn("persistance", e && e.code);
  });

  var ME = { uid: null, lvl: "none", nom: "", email: "" };
  window.SABIL_ME = ME;

  /* ---------- petites aides ---------- */
  function $(s) { return document.querySelector(s); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function isOwnerEmail(u) { return !!u && OWNER_EMAILS.indexOf(String(u.email || "").toLowerCase()) >= 0; }
  function mapErr(e) {
    var c = (e && e.code) || "";
    var m = { "permission-denied": "permission_denied", "unauthenticated": "unauthenticated", "resource-exhausted": "quota_exceeded", "unavailable": "unavailable", "deadline-exceeded": "timeout", "invalid-argument": "invalid_argument" };
    var o = new Error((e && e.message) || c);
    o.code = m[c] || c || "unavailable";
    return o;
  }
  function note(msg, bad) {
    try { if (typeof window.toast === "function") { window.toast(msg, bad ? "bad" : undefined); return; } } catch (x) {}
    console.log(msg);
  }

  /* ---------- base de données : même interface que celle de l'application ---------- */
  function enc(data) {
    var o = { j: JSON.stringify(data == null ? null : data), m: fb.firestore.FieldValue.serverTimestamp(), u: ME.uid || "" };
    if (data && data.t !== undefined) o.t = data.t;
    return o;
  }
  function dec(raw) {
    if (!raw) return raw;
    if (typeof raw.j === "string") { try { return JSON.parse(raw.j); } catch (e) { return null; } }
    return raw;
  }
  function wrapDoc(s) {
    return { id: s.id, exists: s.exists, data: function () { return s.exists ? dec(s.data()) : undefined; }, metadata: { fromCache: s.metadata.fromCache, hasPendingWrites: s.metadata.hasPendingWrites } };
  }
  function wrapQuery(q) {
    return { docs: q.docs.map(wrapDoc), size: q.size, empty: q.empty, metadata: { fromCache: q.metadata.fromCache, hasPendingWrites: q.metadata.hasPendingWrites } };
  }
  function localFirst(p) {
    // Firestore écrit d'abord sur l'appareil ; on n'attend le serveur que peu de temps.
    p.catch(function (e) {
      var me = mapErr(e);
      if (me.code === "permission_denied") note("Vous n'avez pas le droit de modifier ces données.", true);
      else if (me.code === "quota_exceeded") note("Limite gratuite du jour atteinte : réessayez demain.", true);
    });
    return Promise.race([p.catch(function (e) { throw mapErr(e); }), wait(700)]).then(function () { return true; });
  }
  function DocRef(ref) { this.ref = ref; this.id = ref.id; }
  DocRef.prototype.set = function (data) { return localFirst(this.ref.set(enc(data))); };
  DocRef.prototype.delete = function () { return localFirst(this.ref.delete()); };
  DocRef.prototype.get = function () {
    var r = this.ref;
    return r.get({ source: "cache" }).then(function (s) {
      if (s.exists || !navigator.onLine) return wrapDoc(s);
      return r.get().then(wrapDoc);
    }).catch(function () {
      return r.get().then(wrapDoc).catch(function (e) { throw mapErr(e); });
    });
  };
  DocRef.prototype.onSnapshot = function (cb, err) {
    return this.ref.onSnapshot({ includeMetadataChanges: true }, function (s) { cb(wrapDoc(s)); }, function (e) { if (err) { var me = mapErr(e); if (me.code === "permission_denied") me.code = "revoked"; err(me); } });
  };
  DocRef.prototype.collection = function (p) { return new ColRef(this.ref.collection(p)); };
  function ColRef(q) { this.q = q; }
  ColRef.prototype.doc = function (id) { return new DocRef(this.q.doc(id)); };
  ColRef.prototype.orderBy = function (f, d) { return new ColRef(this.q.orderBy(f, d)); };
  ColRef.prototype.limit = function (n) { return new ColRef(this.q.limit(n)); };
  ColRef.prototype.where = function (a, b, c) { return new ColRef(this.q.where(a, b, c)); };
  ColRef.prototype.get = function () { return this.q.get().then(wrapQuery).catch(function (e) { throw mapErr(e); }); };
  ColRef.prototype.onSnapshot = function (cb, err) {
    var last = null;
    return this.q.onSnapshot({ includeMetadataChanges: true }, function (s) {
      var k = s.metadata.fromCache + "|" + s.metadata.hasPendingWrites;
      if (s.docChanges().length === 0 && k === last) return;
      last = k; cb(wrapQuery(s));
    }, function (e) { if (err) { var me = mapErr(e); if (me.code === "permission_denied") me.code = "revoked"; err(me); } });
  };
  var DB = {
    collection: function (p) { return new ColRef(fs.collection(p)); },
    doc: function (p) { return new DocRef(fs.doc(p)); }
  };

  /* ---------- utilisateur ---------- */
  var NAMES = {};
  var USER = {
    isOwner: function () { return ME.lvl === "owner"; },
    canEdit: function () { return ME.lvl === "owner" || ME.lvl === "admin"; },
    id: function () { return Promise.resolve(ME.uid); },
    can: function (what) { return Promise.resolve(ME.lvl !== "none"); },
    profiles: function (ids) {
      var out = {};
      (ids || []).forEach(function (i) { out[i] = { name: NAMES[i] || (i === ME.uid ? ME.nom : "") }; });
      return Promise.resolve(out);
    }
  };

  /* ---------- téléchargements ---------- */
  var DOWN = {
    save: function (o) {
      var data = o.data, blob;
      if (data instanceof Blob) blob = data;
      else if (typeof data === "string") blob = new Blob([data], { type: /\.html?$/i.test(o.filename) ? "text/html" : "text/plain" });
      else blob = new Blob([data]);
      var a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = o.filename || "document";
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
      return Promise.resolve({ status: "delivered" });
    }
  };

  window.claude = {
    use: function (name) {
      if (name === "db") return Promise.resolve(ME.lvl === "none" ? null : DB);
      if (name === "user") return Promise.resolve(USER);
      if (name === "downloads") return Promise.resolve(DOWN);
      return Promise.resolve(null);
    }
  };

  /* ---------- écrans de connexion ---------- */
  var box = document.createElement("div");
  box.id = "fbGate";
  document.body.appendChild(box);
  var LOGO = (document.querySelector("header img") || {}).src || "";

  function screen(html) {
    box.innerHTML = '<div class="fbg-card"><img src="' + LOGO + '" alt="" class="fbg-logo"><div class="fbg-title">EPC SABIL SALAM</div>' + html + "</div>";
    box.hidden = false;
  }
  function msg(t) { var m = $("#fbg-msg"); if (m) m.textContent = t || ""; }
  function authErr(e) {
    var c = (e && e.code) || "";
    if (c === "auth/network-request-failed") return "Pas de connexion Internet. La toute première connexion demande Internet ; ensuite l'application marche sans.";
    if (c === "auth/invalid-credential" || c === "auth/wrong-password" || c === "auth/user-not-found" || c === "auth/invalid-login-credentials") return "Identifiant ou mot de passe incorrect.";
    if (c === "auth/too-many-requests") return "Trop d'essais. Patientez quelques minutes.";
    if (c === "auth/email-already-in-use") return "Ce compte existe déjà : utilisez « Se connecter ».";
    if (c === "auth/weak-password") return "Mot de passe trop court : au moins 6 caractères.";
    if (c === "auth/invalid-email") return "Identifiant non valable : lettres et chiffres seulement.";
    return "Erreur : " + (c || (e && e.message) || "inconnue");
  }
  function toEmail(ident) {
    ident = String(ident || "").trim().toLowerCase();
    if (ident.indexOf("@") >= 0) return ident;
    return ident.replace(/[^a-z0-9._-]/g, "") + STAFF_DOMAIN;
  }

  function loginScreen() {
    screen(
      '<p class="fbg-sub">Connectez-vous. La première fois, il faut Internet ; ensuite l\'application s\'ouvre même sans connexion.</p>' +
      '<label>Identifiant<input id="fbg-id" autocomplete="username" autocapitalize="none" placeholder="ex. secretaire ou votre e-mail"></label>' +
      '<label>Mot de passe<input id="fbg-pw" type="password" autocomplete="current-password"></label>' +
      '<button class="fbg-btn" id="fbg-go">Se connecter</button>' +
      '<p id="fbg-msg" class="fbg-msg"></p>' +
      '<details class="fbg-first"><summary>Directeur : première installation</summary>' +
      '<p class="fbg-sub">Créez le compte du directeur avec l\'adresse <b>' + esc(OWNER_EMAILS[0]) + '</b> et un mot de passe que vous gardez pour vous. Google enverra un lien de confirmation à cette adresse.</p>' +
      '<label>E-mail du directeur<input id="fbg-oe" value="' + esc(OWNER_EMAILS[0]) + '" autocapitalize="none"></label>' +
      '<label>Choisissez un mot de passe (6 caractères minimum)<input id="fbg-op" type="password" autocomplete="new-password"></label>' +
      '<button class="fbg-btn sec" id="fbg-create">Créer le compte du directeur</button></details>'
    );
    $("#fbg-go").onclick = function () {
      var b = this; b.disabled = true; msg("Connexion…");
      auth.signInWithEmailAndPassword(toEmail($("#fbg-id").value), $("#fbg-pw").value)
        .catch(function (e) { msg(authErr(e)); }).then(function () { b.disabled = false; });
    };
    $("#fbg-pw").onkeydown = function (e) { if (e.key === "Enter") $("#fbg-go").click(); };
    $("#fbg-create").onclick = function () {
      var em = String($("#fbg-oe").value || "").trim().toLowerCase();
      if (OWNER_EMAILS.indexOf(em) < 0) { msg("Seule l'adresse " + OWNER_EMAILS[0] + " peut créer le compte du directeur."); return; }
      var b = this; b.disabled = true; msg("Création du compte…");
      auth.createUserWithEmailAndPassword(em, $("#fbg-op").value)
        .then(function (c) { return c.user.sendEmailVerification(); })
        .catch(function (e) { msg(authErr(e)); }).then(function () { b.disabled = false; });
    };
  }

  function verifyScreen(u) {
    screen(
      '<p class="fbg-sub">Un e-mail de confirmation a été envoyé à <b>' + esc(u.email) + '</b>. Ouvrez Gmail, appuyez sur le lien, puis revenez ici.</p>' +
      '<button class="fbg-btn" id="fbg-done">J\'ai confirmé mon e-mail</button>' +
      '<button class="fbg-btn sec" id="fbg-again">Renvoyer l\'e-mail</button>' +
      '<button class="fbg-btn sec" id="fbg-out">Se déconnecter</button><p id="fbg-msg" class="fbg-msg"></p>'
    );
    $("#fbg-done").onclick = function () {
      u.reload().then(function () { return u.getIdToken(true); }).then(function () {
        if (auth.currentUser.emailVerified) start(auth.currentUser); else msg("Pas encore confirmé. Vérifiez aussi le dossier « Spam ».");
      }).catch(function (e) { msg(authErr(e)); });
    };
    $("#fbg-again").onclick = function () { u.sendEmailVerification().then(function () { msg("E-mail renvoyé."); }).catch(function (e) { msg(authErr(e)); }); };
    $("#fbg-out").onclick = function () { auth.signOut(); };
  }

  function noAccessScreen() {
    screen('<p class="fbg-sub">Votre compte existe, mais le directeur ne vous a pas encore donné d\'accès.</p><button class="fbg-btn sec" id="fbg-out">Se déconnecter</button>');
    $("#fbg-out").onclick = function () { auth.signOut().then(function () { location.reload(); }); };
  }

  /* ---------- démarrage de l'application ---------- */
  var appLoaded = false;
  function loadApp() {
    if (appLoaded) return;
    appLoaded = true;
    box.hidden = true;
    var s = document.createElement("script");
    s.src = "app.js?v=" + (window.SABIL_V || "1");
    s.onload = function () {
      try { ["presences", "rappels", "actes", "hifz", "edt", "cahier", "jclasse", "progression", "cepe", "messages"].forEach(function (c) { if (BK_COLS.indexOf(c) < 0) BK_COLS.push(c); }); } catch (x) {} try { var F = { "carte-recto-v2.jpg": "carte-recto", "carte-verso-v2.jpg": "carte-verso" }, bg0 = bgData, fond = function (f, n) { return function (e, print) { var h = f(e, print), d = S.photos && S.photos[F[n]]; return print || !d ? h : h.replace('src="' + n + '"', 'src="' + d + '"'); }; }; cardRecto = fond(cardRecto, "carte-recto-v2.jpg"); cardVerso = fond(cardVerso, "carte-verso-v2.jpg"); bgData = async function (n) { await ensurePhotos(); var d = S.photos && S.photos[F[n]]; return d ? (bgCache[n] = d) : bg0(n); }; restore = async function (btn) { if (!RS) return; if (!btn.dataset.ok) { btn.dataset.ok = "1"; btn.textContent = "Touchez encore pour confirmer"; return; } btn.disabled = true; btn.textContent = "Copie en cours…"; try { var l = []; Object.keys(RS.data).forEach(function (c) { RS.data[c].forEach(function (d) { if (!d.id) return; var r = Object.assign({}, d); delete r.id; l.push(db.collection(c).doc(d.id).set(r)); }); }); await Promise.all(l); logJ("config", "restauration", null, {}); btn.textContent = "✅ " + l.length + " fiches copiées, envoi à la base en cours"; toast(l.length + " fiches copiées"); } catch (e) { btn.disabled = false; toast("La copie s'est arrêtée. Réessayez.", "bad"); } }; } catch (x) {} var m = document.createElement("script");
      m.src = "bascule.js?v=" + (window.SABIL_V || "1");
      m.onload = addMenu; m.onerror = addMenu;
      document.body.appendChild(m);
    };
    document.body.appendChild(s);
  }

  function readRole(uid) {
    var ref = fs.collection("roles").doc(uid);
    return ref.get({ source: "cache" }).then(function (s) {
      if (s.exists) { ref.get().catch(function () {}); return s; }
      return ref.get();
    }).catch(function () { return ref.get(); });
  }

  function start(u) {
    ME.uid = u.uid; ME.email = u.email || "";
    if (isOwnerEmail(u)) {
      if (!u.emailVerified) { verifyScreen(u); return; }
      ME.lvl = "owner"; ME.nom = "Directeur";
      NAMES[u.uid] = "Directeur";
      loadNames();
      loadApp();
      return;
    }
    readRole(u.uid).then(function (s) {
      var d = s && s.exists ? s.data() : null;
      if (!d || !LVL_NAMES[d.lvl] || d.lvl === "owner" || d.actif === false) { noAccessScreen(); return; }
      ME.lvl = d.lvl; ME.nom = d.nom || ""; NAMES[u.uid] = ME.nom;
      loadNames();
      loadApp();
    }).catch(function (e) {
      screen('<p class="fbg-sub">Impossible de lire vos droits. ' + (navigator.onLine ? "" : "Connectez-vous une fois à Internet. ") + "</p><button class=\"fbg-btn\" onclick=\"location.reload()\">Réessayer</button>");
    });
  }

  function loadNames() {
    fs.collection("roles").onSnapshot(function (q) {
      q.docs.forEach(function (d) { NAMES[d.id] = (d.data() || {}).nom || ""; });
    }, function () {});
  }

  persistP.then(function () {
    auth.onAuthStateChanged(function (u) {
      if (!u) { if (appLoaded) { location.reload(); return; } loginScreen(); return; }
      if (!appLoaded) start(u);
    });
  });

  /* ---------- menu du compte et gestion des comptes (directeur) ---------- */
  function addMenu() {
    var b = document.createElement("button");
    b.id = "fbMe";
    b.type = "button";
    b.textContent = "👤 " + (ME.nom || LVL_NAMES[ME.lvl] || "Compte");
    b.onclick = openMenu;
    document.body.appendChild(b);
  }
  function panel(html) {
    var p = document.createElement("div");
    p.className = "fbg-over";
    p.innerHTML = '<div class="fbg-card wide">' + html + '<button class="fbg-btn sec fbg-close">Fermer</button></div>';
    p.onclick = function (e) { if (e.target === p || e.target.classList.contains("fbg-close")) p.remove(); };
    document.body.appendChild(p);
    return p;
  }
  function openMenu() {
    var p = panel(
      '<div class="fbg-title">' + esc(ME.nom || "Compte") + '</div><p class="fbg-sub">' + esc(LVL_NAMES[ME.lvl] || "") + " — " + esc(ME.email) + "</p>" +
      '<p class="fbg-sub" id="fbg-net"></p>' +
      (ME.lvl === "owner" ? '<button class="fbg-btn" id="fbg-acc">Gérer les comptes (secrétaire, enseignants)</button>' : "") +
      '<button class="fbg-btn sec" id="fbg-pw2">Changer mon mot de passe</button>' +
      '<button class="fbg-btn sec" id="fbg-out">Se déconnecter</button>'
    );
    fs.waitForPendingWrites && Promise.race([fs.waitForPendingWrites().then(function () { return "ok"; }), wait(1500).then(function () { return "wait"; })]).then(function (r) {
      var n = p.querySelector("#fbg-net");
      if (n) n.textContent = r === "ok" ? "✅ Toutes les saisies sont envoyées à la base." : "⏳ Des saisies attendent Internet : elles partiront toutes seules.";
    });
    var acc = p.querySelector("#fbg-acc");
    if (acc) acc.onclick = function () { p.remove(); accounts(); };
    p.querySelector("#fbg-out").onclick = function () {
      Promise.race([fs.waitForPendingWrites().then(function () { return true; }), wait(1500).then(function () { return false; })]).then(function (ok) {
        if (!ok && !confirm("Des saisies ne sont pas encore envoyées. Si vous vous déconnectez maintenant, elles seront perdues. Se déconnecter quand même ?")) return;
        fs.terminate().then(function () { return fs.clearPersistence(); }).catch(function () {}).then(function () { return auth.signOut(); }).then(function () { location.reload(); });
      });
    };
    p.querySelector("#fbg-pw2").onclick = function () {
      var np = prompt("Nouveau mot de passe (6 caractères minimum) :");
      if (!np) return;
      auth.currentUser.updatePassword(np).then(function () { alert("Mot de passe changé."); }).catch(function (e) {
        alert(e && e.code === "auth/requires-recent-login" ? "Par sécurité, déconnectez-vous puis reconnectez-vous, et recommencez." : authErr(e));
      });
    };
  }

  var app2 = null;
  function secondAuth() {
    if (!app2) app2 = fb.initializeApp(CFG, "creation-comptes");
    return app2.auth();
  }
  function accounts() {
    var p = panel('<div class="fbg-title">Comptes de l\'école</div><div id="fbg-list" class="fbg-sub">Chargement…</div>' +
      '<div class="fbg-sep"></div><div class="fbg-title" style="font-size:1rem">Nouveau compte</div>' +
      '<label>Nom affiché<input id="na-nom" placeholder="ex. DIARRA Zakaria"></label>' +
      '<label>Identifiant (sans espace)<input id="na-id" autocapitalize="none" placeholder="ex. diarra"></label>' +
      '<label>Mot de passe de départ (6 caractères minimum)<input id="na-pw" autocomplete="new-password"></label>' +
      '<label>Rôle<select id="na-lvl"><option value="interact">Enseignant (appel, notes, cahier…)</option><option value="admin">Secrétaire / gestion (inscriptions, scolarité, reçus…)</option></select></label>' +
      '<button class="fbg-btn" id="na-go">Créer le compte</button><p id="fbg-msg" class="fbg-msg"></p>' +
      '<p class="fbg-sub">Donnez l\'identifiant et le mot de passe à la personne. Elle pourra changer son mot de passe ensuite. La création d\'un compte demande Internet.</p>');
    var un = fs.collection("roles").onSnapshot(function (q) {
      var l = p.querySelector("#fbg-list");
      if (!l) { un(); return; }
      if (!q.size) { l.textContent = "Aucun compte pour le moment."; return; }
      l.innerHTML = '<table class="fbg-t"><tr><th>Nom</th><th>Identifiant</th><th>Rôle</th><th></th></tr>' + q.docs.map(function (d) {
        var x = d.data();
        return "<tr><td>" + esc(x.nom) + "</td><td>" + esc(x.ident) + "</td><td>" + (x.actif === false ? "<i>accès retiré</i>" : esc(LVL_NAMES[x.lvl] || x.lvl)) + '</td><td><button class="fbg-mini" data-u="' + esc(d.id) + '" data-a="' + (x.actif === false ? "on" : "off") + '">' + (x.actif === false ? "Rendre l'accès" : "Retirer l'accès") + "</button></td></tr>";
      }).join("") + "</table>";
      l.querySelectorAll(".fbg-mini").forEach(function (bt) {
        bt.onclick = function () {
          var on = bt.dataset.a === "on";
          if (!on && !confirm("Retirer l'accès à ce compte ? La personne ne pourra plus ouvrir l'application.")) return;
          fs.collection("roles").doc(bt.dataset.u).set({ actif: on }, { merge: true });
        };
      });
    }, function (e) { var l = p.querySelector("#fbg-list"); if (l) l.textContent = "Liste indisponible (" + (e && e.code) + ")."; });
    p.querySelector("#na-go").onclick = function () {
      var nom = p.querySelector("#na-nom").value.trim(), id = p.querySelector("#na-id").value.trim().toLowerCase().replace(/[^a-z0-9._-]/g, ""), pw = p.querySelector("#na-pw").value, lvl = p.querySelector("#na-lvl").value;
      var m = p.querySelector("#fbg-msg");
      if (!nom || !id) { m.textContent = "Remplissez le nom et l'identifiant."; return; }
      if (!navigator.onLine) { m.textContent = "Il faut Internet pour créer un compte."; return; }
      var bt = this; bt.disabled = true; m.textContent = "Création…";
      var a2 = secondAuth();
      a2.createUserWithEmailAndPassword(id + STAFF_DOMAIN, pw).then(function (c) {
        var uid = c.user.uid;
        return fs.collection("roles").doc(uid).set({ nom: nom, ident: id, lvl: lvl, actif: true, cree: new Date().toISOString() }).then(function () { return a2.signOut(); });
      }).then(function () {
        m.textContent = "Compte créé : identifiant « " + id + " ».";
        p.querySelector("#na-nom").value = ""; p.querySelector("#na-id").value = ""; p.querySelector("#na-pw").value = "";
      }).catch(function (e) { m.textContent = authErr(e); }).then(function () { bt.disabled = false; });
    };
  }

  /* ---------- application installable : mise en cache pour le hors-ligne ---------- */
  if ("serviceWorker" in navigator) {
    var sw = navigator.serviceWorker, had = !!sw.controller, t0 = Date.now();
    var dispo = function () {
      if (!had || document.getElementById("majBar")) return;
      var m = document.getElementById("modal");
      if (Date.now() - t0 < 20000 && (!m || m.hidden)) { location.reload(); return; }
      var b = document.createElement("button");
      b.id = "majBar";
      b.textContent = "Nouvelle version prête : touchez ici pour l'ouvrir";
      b.style.cssText = "position:fixed;left:12px;right:12px;top:12px;z-index:99999;padding:14px;border:0;border-radius:10px;background:#E0A21E;color:#1b2a22;font:700 16px sans-serif";
      b.onclick = function () { location.reload(); };
      document.body.appendChild(b);
    };
    sw.addEventListener("controllerchange", dispo);
    window.addEventListener("load", function () {
      sw.register("sw.js", { updateViaCache: "none" }).then(function (g) {
        document.addEventListener("visibilitychange", function () { if (!document.hidden) g.update().catch(function () {}); });
      }).catch(function () {});
    });
  }
})();
