/* Modèles de baromètres Datatym proposés au lancement d'une étude. */
const MODELES = [
  { cle: "affaires", sur: "Conjoncture", titre: "Climat des affaires", mot: "CONFIANCE",
    desc: "Mesurer la confiance des entreprises, l'activité, la trésorerie et les intentions d'investissement, profil par profil.",
    theme: "Climat des affaires dans le commerce formel", objectif: "Mesurer la confiance des entreprises et anticiper l'évolution de leur activité",
    cible: "DG, responsables, vendeurs", secteur: "Commerce formel", fond: ["#081F5C", "#0087E0", "#00B4D8"], indicateurs: ["Indice de confiance", "Solde d'activité", "Perspectives d'emploi", "Contraintes"] },
  { cle: "numerique", sur: "Transformation", titre: "Numérique et IA", mot: "MATURITÉ",
    desc: "Suivre l'adoption de l'IA, le niveau de digitalisation, les freins et les priorités d'investissement des organisations.",
    theme: "Adoption de l'IA et transformation numérique des entreprises", objectif: "Mesurer la maturité numérique et l'adoption de l'IA dans les organisations",
    cible: "Dirigeants, DSI, employés", secteur: "", fond: ["#000F22", "#334EAC", "#7096D1"], indicateurs: ["Indice de maturité", "Usage de l'IA", "Freins", "Intentions 2027"] },
  { cle: "emploi", sur: "Capital humain", titre: "Emploi et talents", mot: "ENGAGEMENT",
    desc: "Comprendre la satisfaction, la reconnaissance, le pouvoir d'achat et les intentions de mobilité des actifs.",
    theme: "Engagement et mobilité des talents", objectif: "Mesurer la satisfaction, l'engagement et les intentions de mobilité des actifs",
    cible: "Salariés, managers, DRH", secteur: "", fond: ["#03045E", "#0077B6", "#90E0EF"], indicateurs: ["Indice de confiance des actifs", "Satisfaction", "Intention de départ", "Attentes"] },
  { cle: "opinion", sur: "Société", titre: "Opinion et consommation", mot: "PERCEPTION",
    desc: "Suivre la perception des ménages sur le pouvoir d'achat, les prix et les services, édition après édition.",
    theme: "Pouvoir d'achat et perception des ménages", objectif: "Suivre la perception des ménages sur le pouvoir d'achat et les services",
    cible: "Chefs de ménage, jeunes actifs", secteur: "", fond: ["#081F5C", "#5B86B6", "#C0E6FD"], indicateurs: ["Indice synthétique", "Situation actuelle", "Perspectives", "Attentes"] },
];

/* Page « Lancer une étude » : les éléments essentiels, saisis une fois, avec aperçu vivant */
"use strict";

const DOMAINES_JS = [
  ["Transformation numérique", /\bia\b|intelligence artificielle|digital|num[ée]rique|technolog|automatis|transformation|cyber|donn[ée]es/i, ["Indice de maturité numérique", "Usage des outils d'IA", "Satisfaction vis-à-vis des outils", "Freins à l'adoption"]],
  ["Emploi et talents", /talent|emploi|rh\b|ressources humaines|jeune|gen ?z|salari|travail|recrutement|engagement/i, ["Indice de confiance des actifs", "Satisfaction au travail", "Reconnaissance", "Intention de mobilité"]],
  ["Climat des affaires", /affaires|entreprise|commerce|conjoncture|[ée]conom|march[ée]|secteur priv|pme|industri|investiss|exportat|activit/i, ["Indice de confiance", "Niveau d'activité", "Évolution du chiffre d'affaires", "Intention d'investir"]],
];
const DIRECTION_JS = /\b(dg|pdg|dga|directeur|directrice|direction|dirigeant|responsable|manager|chef|g[ée]rant|cadre|daf|dsi|drh|ceo|patron|propri[ée]taire)/i;
const SUGG_CIBLE = ["DG", "Responsables", "Vendeurs", "Employés", "Managers", "DSI", "DRH", "Chefs de ménage"];
const ESPACES_JS = {
  UEMOA: ["Bénin", "Burkina Faso", "Côte d'Ivoire", "Guinée-Bissau", "Mali", "Niger", "Sénégal", "Togo"],
  CEMAC: ["Cameroun", "Centrafrique", "Congo", "Gabon", "Guinée équatoriale", "Tchad"],
  "Guinée": ["Guinée"],
  "RD Congo": ["RD Congo"],
};
const ETAPES_ETUDE = [["Le sujet", "Thème et objectif"], ["La cible", "Profils et secteurs"], ["Le terrain", "Zones, taille, durée"], ["Le lancement", "Budget et récapitulatif"]];

const E = { etape: 0, f: null };

function domaineDe(t) {
  for (const [nom, re, inds] of DOMAINES_JS) if (re.test(t)) return { nom, inds };
  return { nom: "Baromètre d'opinion", inds: ["Indice synthétique", "Situation actuelle", "Perspectives", "Attentes prioritaires"] };
}
const marge = (n) => (n >= 30 ? (1.96 * Math.sqrt(0.25 / n) * 100) : null);
function joursCollecte(duree, debut) {
  const d0 = debut ? new Date(debut) : null;
  if (!d0) return Math.max(1, Math.round(duree * 6 / 7));
  let n = 0;
  for (let k = 0; k < duree; k++) { const d = new Date(d0); d.setDate(d.getDate() + k); if (d.getDay() !== 0) n++; }
  return Math.max(1, n);
}

function ficheVide() {
  return { theme: "", objectif: "", cible: [], zones: [], secteurs: [], taille: 400, duree: 15, cout: "", date_debut: "", outil: "kobo", outils: ["kobo"] };
}

/** Fiche telle que le serveur l'attend : listes jointes par des virgules. */
function ficheEnvoi() {
  const { secteurs, ...f } = E.f;
  return { ...f, cible: f.cible.join(", "), zones: f.zones.join(", "), secteur: secteurs.join(", "), cout: String(f.cout || "").replace(/\D/g, "") };
}

/** Catalogue des secteurs et activités : un onglet formel, un onglet informel, chaque puce s'ajoute ou se retire d'un clic. */
async function chargerCatalogueSecteurs() {
  const zone = $("#e-catalogue");
  try {
    const { catalogue, autre } = await api("GET", "/api/secteurs");
    if (!zone.isConnected) return;
    const puce = (s) => `<button type="button" class="pays" data-sect="${esc(s)}">${esc(s)}</button>`;
    zone.innerHTML = `<div class="cat-onglets">${catalogue.map((g, k) => `<button type="button" class="cat-onglet ${k ? "" : "actif"}" data-statut="${g.statut}">${esc(g.libelle)}</button>`).join("")}</div>
      ${catalogue.map((g, k) => `<div class="cat-liste" data-liste-statut="${g.statut}" ${k ? "hidden" : ""}>${g.domaines.map((d) => `<div class="cat-groupe"><span>${esc(d.nom)}</span>${d.secteurs.map(puce).join("")}</div>`).join("")}</div>`).join("")}
      <div class="cat-groupe cat-autre">${puce(autre)}</div>`;
    zone.onclick = (e) => {
      const o = e.target.closest("[data-statut]");
      if (o) {
        zone.querySelectorAll("[data-statut]").forEach((b) => b.classList.toggle("actif", b === o));
        zone.querySelectorAll("[data-liste-statut]").forEach((l) => { l.hidden = l.dataset.listeStatut !== o.dataset.statut; });
        return;
      }
      const b = e.target.closest("[data-sect]");
      if (!b) return;
      const s = b.dataset.sect;
      E.f.secteurs = E.f.secteurs.includes(s) ? E.f.secteurs.filter((x) => x !== s) : [...E.f.secteurs, s];
      rafraichirEtude();
    };
    rafraichirEtude();
  } catch (err) { zone.innerHTML = ""; }
}

function vueEtude(app, params) {
  document.body.dataset.page = "etude";
  E.etape = 0;
  E.f = ficheVide();
  const m = MODELES.find((x) => x.cle === params.get("modele"));
  if (m) appliquerModele(m, false);
  app.innerHTML = `
  <section class="etude">
    <div class="soie" aria-hidden="true"><i class="ruban r1"></i><i class="ruban r2"></i><i class="ruban r3"></i></div>
    <div class="etude-tete">
      <span class="sur" data-reveal="haut">Nouvelle étude</span>
      <h1 class="titre-section-l" data-reveal="haut" data-delai="80">Les éléments essentiels pour lancer le baromètre.</h1>
      <p class="aide-l" data-reveal="haut" data-delai="160">Partir d'un modèle Datatym, ou saisir librement. Tout reste modifiable ensuite.</p>
      <a class="btn btn-import" href="#/importer" data-reveal="haut" data-delai="200">${ico("upload")} Vous avez déjà une note de cadrage ? Importez-la</a>
      <div class="modeles">${MODELES.map((x, k) => `<button class="modele ${m && m.cle === x.cle ? "actif" : ""}" data-modele="${x.cle}" style="--f1:${x.fond[0]};--f2:${x.fond[1]}" data-reveal="haut" data-delai="${220 + k * 70}"><span>${esc(x.sur)}</span><b>${esc(x.titre)}</b></button>`).join("")}</div>
    </div>
    <div class="etude-corps">
      <div class="assistant carte-verre" data-reveal="haut" data-delai="200">
        <div class="ass-etapes">${ETAPES_ETUDE.map(([t, s], k) => `<button class="ass-etape" data-aller="${k}"><span class="ae-num">${k + 1}</span><span><b>${t}</b><small>${s}</small></span></button>`).join("")}
          <div class="ass-liquide"><i id="ass-liquide"></i></div></div>
        <div class="ass-fenetre"><div class="ass-rail" id="ass-rail">
          ${[panneauSujet(), panneauCible(), panneauTerrain(), panneauLancement()].map((h, k) => `<div class="ass-panneau" data-p="${k}">${h}</div>`).join("")}
        </div></div>
        <div class="ass-pied">
          <button class="btn" id="ass-prec">${ico("back")} Précédent</button>
          <span class="ass-compte" id="ass-compte">1 / 4</span>
          <button class="btn btn-primaire" id="ass-suiv">Suivant <span style="display:inline-flex;transform:scaleX(-1)">${ico("back")}</span></button>
        </div>
      </div>
      <aside class="apercu-vivant" data-reveal="droite" data-delai="300">
        <div class="av-papier" id="av-papier"></div>
        <div class="av-jauges" id="av-jauges"></div>
        <div class="av-cout" id="av-cout"></div>
        <div class="av-chaine" id="av-chaine"></div>
      </aside>
    </div>
  </section>`;
  lierEtude(app);
  A.reveler(app);
  A.incliner(".modele", 10, app);
  rafraichirEtude(true);
  chargerCatalogueSecteurs();
}

function champ(id, label, html, aide = "") {
  return `<div class="champ"><label for="${id}">${label}</label>${html}${aide ? `<span class="aide" style="font-size:12px">${aide}</span>` : ""}</div>`;
}

function panneauSujet() {
  return `<h2 class="ass-titre">De quoi parle ce baromètre&nbsp;?</h2>
    ${champ("e-theme", 'Thème du baromètre <span class="obl">*</span>', `<input class="saisie saisie-xl" id="e-theme" data-f="theme" placeholder="Climat des affaires dans le commerce formel">`)}
    ${champ("e-objectif", 'Objectif <span class="obl">*</span>', `<textarea class="saisie" id="e-objectif" data-f="objectif" rows="3" placeholder="Mesurer la confiance des entreprises"></textarea>`)}
    <div class="domaine" id="e-domaine"></div>`;
}

function panneauCible() {
  return `<h2 class="ass-titre">Qui interroge-t-on&nbsp;?</h2>
    ${champ("e-cible-in", 'Profils de la cible <span class="obl">*</span>', `<div class="puces-saisie" data-liste="cible"><input id="e-cible-in" placeholder="Saisir un profil puis Entrée"></div>`, "Les dirigeants et les profils opérationnels ne reçoivent pas les mêmes questions.")}
    <div class="suggestions" data-sugg="cible">${SUGG_CIBLE.map((s) => `<button data-ajout="${esc(s)}">+ ${esc(s)}</button>`).join("")}</div>
    <div class="profils-niveaux" id="e-niveaux"></div>
    <div class="lib" style="margin:16px 0 8px">Secteurs et activités</div>
    <div class="cat-secteurs" id="e-catalogue"></div>
    ${champ("e-secteurs-in", 'Retenus pour cette étude <span class="ex">ne gardez que les secteurs utiles ; à partir de deux, une question est ajoutée</span>', `<div class="puces-saisie" data-liste="secteurs"><input id="e-secteurs-in" placeholder="Autre secteur ou activité, puis Entrée"></div>`)}`;
}

function panneauTerrain() {
  return `<h2 class="ass-titre">Où et combien&nbsp;?</h2>
    <div class="lib">Champ d'étude : pays <span class="obl">*</span></div>
    <div class="espaces">${Object.entries(ESPACES_JS).map(([e, l]) => `<button class="espace" data-espace="${esc(e)}"><b>${esc(e)}</b><small>${l.length} pays</small><i class="esp-jauge"><i></i></i></button>`).join("")}</div>
    <div class="pays-grille">${Object.entries(ESPACES_JS).map(([e, l]) => `<div class="pays-groupe"><span>${esc(e)}</span>${l.map((p) => `<button class="pays" data-pays="${esc(p)}">${esc(p)}</button>`).join("")}</div>`).join("")}</div>
    ${champ("e-zones-in", 'Pays retenus <span class="ex">ajoutez librement tout autre pays ou zone</span>', `<div class="puces-saisie" data-liste="zones"><input id="e-zones-in" placeholder="Autre pays ou zone, puis Entrée"></div>`)}
    ${champ("e-date", "Début de la collecte", `<input class="saisie" type="date" id="e-date" data-f="date_debut">`, "Par défaut : le lundi dans trois semaines.")}
    <div class="curseurs">
      <div class="curseur"><div class="cu-tete"><label for="e-taille">Taille visée</label><b><span id="v-taille"></span> répondants</b></div>
        <input type="range" id="e-taille" data-f="taille" min="50" max="2000" step="10"></div>
      <div class="curseur"><div class="cu-tete"><label for="e-duree">Durée de l'enquête</label><b><span id="v-duree"></span> jours</b></div>
        <input type="range" id="e-duree" data-f="duree" min="3" max="60" step="1"></div>
    </div>
    <div class="lib" style="margin:16px 0 8px">Plateformes de collecte <span class="ex">cochez-en une ou plusieurs : leurs réponses s'additionnent dans une même base</span></div>
    <div class="choix-outil">
      <label class="outil"><input type="checkbox" data-outil="kobo"><span class="outil-txt"><b>KoboToolbox</b><span>XLSForm, KoboCollect hors ligne, API de suivi</span></span></label>
      <label class="outil"><input type="checkbox" data-outil="questionpro"><span class="outil-txt"><b>QuestionPro</b><span>Import du questionnaire, application hors ligne</span></span></label>
    </div>`;
}

function panneauLancement() {
  return `<h2 class="ass-titre">Prêt à lancer&nbsp;?</h2>
    ${champ("e-cout", 'Plafond budgétaire <span class="ex">facultatif</span>', `<div class="saisie-unite"><input class="saisie saisie-xl" id="e-cout" data-f="cout" inputmode="numeric" placeholder="12 000 000"><span>FCFA</span></div>`, "Le coût est estimé à partir de vos paramètres ; le plafond sert seulement à vérifier qu'il reste dans l'enveloppe.")}
    <div class="recap" id="e-recap"></div>
    <button class="btn btn-lumiere btn-lancer" id="e-lancer">${ico("play")} Lancer l'étude et générer la note de cadrage</button>`;
}

function appliquerModele(m, anime = true) {
  Object.assign(E.f, { theme: m.theme, objectif: m.objectif, cible: m.cible.split(",").map((x) => x.trim()), secteurs: m.secteur ? m.secteur.split(",").map((x) => x.trim()) : [] });
  if (anime) {
    document.querySelectorAll(".modele").forEach((b) => b.classList.toggle("actif", b.dataset.modele === m.cle));
    ["e-theme", "e-objectif"].forEach((id) => { const el = $("#" + id); if (el) { el.value = E.f[el.dataset.f]; el.classList.remove("flash", "erreur"); void el.offsetWidth; el.classList.add("flash"); } });
    rafraichirEtude(true);
  }
}

function lierEtude(app) {
  const f = E.f;
  app.querySelectorAll("[data-f]").forEach((el) => {
    el.value = f[el.dataset.f] ?? "";
    el.addEventListener("input", () => {
      let v = el.value;
      if (el.dataset.f === "cout") { v = v.replace(/\D/g, ""); el.value = v ? Number(v).toLocaleString("fr-FR") : ""; }
      f[el.dataset.f] = ["taille", "duree"].includes(el.dataset.f) ? +v : v;
      el.classList.remove("erreur");
      rafraichirEtude();
    });
  });
  app.querySelectorAll("[data-modele]").forEach((b) => (b.onclick = () => appliquerModele(MODELES.find((x) => x.cle === b.dataset.modele))));
  app.querySelectorAll(".puces-saisie").forEach((box) => {
    const cle = box.dataset.liste;
    const inp = box.querySelector("input");
    box.onclick = () => inp.focus();
    inp.addEventListener("keydown", (e) => {
      if ((e.key === "Enter" || e.key === ",") && inp.value.trim()) { e.preventDefault(); ajouterPuce(cle, inp.value); inp.value = ""; }
      else if (e.key === "Backspace" && !inp.value && f[cle].length) { f[cle].pop(); rafraichirEtude(); }
    });
    inp.addEventListener("blur", () => { if (inp.value.trim()) { ajouterPuce(cle, inp.value); inp.value = ""; } });
  });
  app.querySelectorAll("[data-sugg]").forEach((s) => s.addEventListener("click", (e) => {
    const b = e.target.closest("[data-ajout]");
    if (b) ajouterPuce(s.dataset.sugg, b.dataset.ajout);
  }));
  app.addEventListener("click", (e) => {
    const x = e.target.closest("[data-retirer]");
    if (!x) return;
    const [cle, k] = x.dataset.retirer.split(":");
    f[cle].splice(+k, 1);
    rafraichirEtude();
  });
  app.querySelectorAll("[data-outil]").forEach((c) => (c.onchange = () => {
    // plusieurs plateformes possibles ; au moins une reste cochée, la première est l'outil principal
    const choisis = new Set(f.outils || [f.outil || "kobo"]);
    c.checked ? choisis.add(c.dataset.outil) : choisis.delete(c.dataset.outil);
    if (!choisis.size) choisis.add(c.dataset.outil);
    f.outils = ["kobo", "questionpro"].filter((o) => choisis.has(o));
    f.outil = f.outils[0];
    rafraichirEtude();
  }));
  app.querySelectorAll("[data-espace]").forEach((b) => (b.onclick = () => {
    const liste = ESPACES_JS[b.dataset.espace];
    const tous = liste.every((p) => f.zones.includes(p));
    f.zones = tous ? f.zones.filter((z) => !liste.includes(z)) : [...f.zones, ...liste.filter((p) => !f.zones.includes(p))];
    $("[data-liste='zones']").classList.remove("erreur");
    rafraichirEtude();
  }));
  app.querySelectorAll("[data-pays]").forEach((b) => (b.onclick = () => {
    const p = b.dataset.pays;
    f.zones = f.zones.includes(p) ? f.zones.filter((z) => z !== p) : [...f.zones, p];
    $("[data-liste='zones']").classList.remove("erreur");
    rafraichirEtude();
  }));
  app.querySelectorAll("[data-aller]").forEach((b) => (b.onclick = () => allerEtape(+b.dataset.aller)));
  $("#ass-prec").onclick = () => allerEtape(E.etape - 1);
  $("#ass-suiv").onclick = () => allerEtape(E.etape + 1);
  $("#e-lancer").onclick = lancerEtude;
}

function ajouterPuce(cle, v) {
  v = v.replace(/,$/, "").trim();
  if (!v || E.f[cle].some((x) => x.toLowerCase() === v.toLowerCase())) return;
  E.f[cle].push(v);
  document.querySelector(`[data-liste="${cle}"]`).classList.remove("erreur");
  rafraichirEtude();
}

function manquants(etape) {
  const f = E.f, m = [];
  if (etape >= 0) { if (!f.theme.trim()) m.push("e-theme"); if (!f.objectif.trim()) m.push("e-objectif"); }
  if (etape >= 1 && !f.cible.length) m.push("e-cible-in");
  if (etape >= 2 && !f.zones.length) m.push("e-zones-in");
  return m;
}

function signalerManquants(m) {
  const panneaux = [...document.querySelectorAll(".ass-panneau")];
  const p0 = panneaux.findIndex((p) => p.contains($("#" + m[0])));
  if (p0 >= 0) E.etape = p0;
  rafraichirEtude();
  m.forEach((id) => {
    const el = $("#" + id);
    const cible = el.closest(".puces-saisie") || el;
    cible.classList.add("erreur", "secoue");
    setTimeout(() => cible.classList.remove("secoue"), 500);
  });
  toast("Complétez les éléments essentiels avant de continuer.", "erreur");
}

function allerEtape(k) {
  if (k < 0 || k > 3) return;
  if (k > E.etape) {
    const m = manquants(Math.min(k - 1, 2));
    if (m.length) return signalerManquants(m);
  }
  E.etape = k;
  rafraichirEtude();
}

function rafraichirEtude(complet) {
  const f = E.f;
  const n = f.taille || 0;
  const jours = joursCollecte(f.duree || 1, f.date_debut);
  const nEnq = Math.max(f.zones.length || 1, Math.ceil(n / (6 * jours * 0.9)));
  const dom = domaineDe(`${f.theme} ${f.objectif}`);
  const mg = marge(n);
  const mgProfil = f.cible.length ? marge(Math.floor(n / f.cible.length)) : null;

  // assistant
  $("#ass-rail").style.transform = `translateX(-${E.etape * 100}%)`;
  $(".ass-fenetre").scrollLeft = 0;
  document.querySelectorAll(".ass-panneau").forEach((p, k) => p.classList.toggle("actif", k === E.etape));
  document.querySelectorAll(".ass-etape").forEach((b, k) => { b.classList.toggle("actif", k === E.etape); b.classList.toggle("fait", k < E.etape); });
  $("#ass-liquide").style.width = `${((E.etape + 1) / 4) * 100}%`;
  $("#ass-compte").textContent = `${E.etape + 1} / 4`;
  $("#ass-prec").style.visibility = E.etape ? "visible" : "hidden";
  $("#ass-suiv").style.display = E.etape === 3 ? "none" : "";
  $("#v-taille").textContent = n.toLocaleString("fr-FR");
  $("#v-duree").textContent = f.duree;
  ["e-taille", "e-duree"].forEach((id) => { const el = $("#" + id); el.value = f[el.dataset.f]; el.style.setProperty("--p", `${((el.value - el.min) / (el.max - el.min)) * 100}%`); });
  document.querySelectorAll("[data-outil]").forEach((c) => {
    c.checked = (f.outils || [f.outil]).includes(c.dataset.outil);
    c.closest(".outil").classList.toggle("actif", c.checked);
  });
  document.querySelectorAll("[data-pays]").forEach((b) => b.classList.toggle("actif", f.zones.includes(b.dataset.pays)));
  document.querySelectorAll("[data-espace]").forEach((b) => {
    const l = ESPACES_JS[b.dataset.espace], n = l.filter((p) => f.zones.includes(p)).length;
    b.classList.toggle("complet", n === l.length);
    b.classList.toggle("partiel", n > 0 && n < l.length);
    b.querySelector(".esp-jauge i").style.width = `${(100 * n) / l.length}%`;
    b.querySelector("small").textContent = n && n < l.length ? `${n} / ${l.length} pays` : `${l.length} pays`;
  });
  document.querySelectorAll("[data-sect]").forEach((b) => b.classList.toggle("actif", f.secteurs.includes(b.dataset.sect)));
  document.querySelectorAll(".puces-saisie").forEach((box) => {
    const cle = box.dataset.liste;
    box.querySelectorAll(".puce-e").forEach((x) => x.remove());
    const inp = box.querySelector("input");
    f[cle].forEach((v, k) => inp.insertAdjacentHTML("beforebegin", `<span class="puce-e ${cle === "cible" ? (DIRECTION_JS.test(v) ? "dir" : "ope") : ""}">${esc(v)}<button data-retirer="${cle}:${k}" aria-label="Retirer">×</button></span>`));
  });
  $("#e-domaine").innerHTML = f.theme.trim() ? `<div class="dom-tete">${ico("sparkle")} Domaine détecté : <b>${esc(dom.nom)}</b></div>
    <div class="dom-inds">${dom.inds.map((x, k) => `<span style="animation-delay:${k * 70}ms">${esc(x)}</span>`).join("")}</div><small>Indicateurs proposés dans la note de cadrage, à ajuster ensuite.</small>` : "";
  $("#e-niveaux").innerHTML = f.cible.length ? `<div class="niv-col"><span class="niv dir">Direction</span>${f.cible.filter((c) => DIRECTION_JS.test(c)).map((c) => `<em>${esc(c)}</em>`).join("") || "<em class='vide-n'>—</em>"}</div>
    <div class="niv-col"><span class="niv ope">Opérationnel</span>${f.cible.filter((c) => !DIRECTION_JS.test(c)).map((c) => `<em>${esc(c)}</em>`).join("") || "<em class='vide-n'>—</em>"}</div>` : "";
  $("#e-recap").innerHTML = [["Thème", f.theme], ["Objectif", f.objectif], ["Cible", f.cible.join(", ")], ["Pays", f.zones.length ? `${f.zones.length} : ${f.zones.join(", ")}` : ""],
    ["Secteur", f.secteurs.join(", ") || "Secteur formel"], ["Taille", `${n} répondants`], ["Durée", `${f.duree} jours`], ["Collecte", (f.outils || [f.outil]).map((o) => (o === "kobo" ? "KoboToolbox" : "QuestionPro")).join(" et ")],
    ["Plafond", f.cout ? `${f.cout} FCFA` : "Non renseigné"]].map(([k, v]) => `<div><span>${k}</span><b class="${v ? "" : "manque"}">${esc(v || "à compléter")}</b></div>`).join("");

  // aperçu vivant
  $("#av-papier").innerHTML = `<div class="avp-entete"><img src="/static/logo_datatym.png" alt=""><img src="/static/logo_agiltym.png" alt=""></div>
    <div class="avp-titre ${f.theme ? "" : "fantome"}">${esc(f.theme || "Thème du baromètre")}</div>
    <div class="avp-obj">Note de cadrage</div>
    <div class="avp-trait"></div>
    <div class="avp-meta">Auteur : DATATYM</div>
    <div class="avp-lignes"><i></i><i></i><i></i><i class="court"></i></div>`;
  $("#av-jauges").innerHTML = [
    [mg ? `±${mg.toFixed(1).replace(".", ",")}` : "–", "pts de marge globale"],
    [mgProfil ? `±${mgProfil.toFixed(1).replace(".", ",")}` : "–", "pts par profil"],
    [nEnq, `enquêteurs estimés${f.zones.length > 1 ? ` · ${f.zones.length} pays` : ""}`],
    [Math.ceil(n / jours), "questionnaires par jour"],
  ].map(([v, l]) => `<div class="avj"><b>${v}</b><span>${l}</span></div>`).join("")
    + (f.zones.length > 1 && n / f.zones.length < 30 ? `<div class="avj-alerte">${ico("alert")}<span>Environ ${Math.floor(n / f.zones.length)} répondants par pays : sous le seuil de 30, les résultats par pays ne seront pas publiables. Visez au moins ${30 * f.zones.length} répondants.</span></div>` : "")
    + alerteSecteurs(n);
  estimerCout();
  const livr = ["Note de cadrage", "Questionnaire et formulaires", "Échantillonnage et formation", "Note méthodologique", "Tableau de bord", "Note de suivi", "Rapport d'analyse"];
  const remplis = [f.theme && f.objectif, f.cible.length, f.zones.length, true].filter(Boolean).length;
  $("#av-chaine").innerHTML = `<div class="avc-titre">Ce qui sera produit</div>` + livr.map((l, k) => `<div class="avc ${k < remplis + 2 ? "pret" : ""}" style="transition-delay:${k * 60}ms"><i></i>${l}</div>`).join("");
}

/** Une liste de secteurs trop longue disperse l'échantillon : à signaler dès le choix, sous le seuil de 30 répondants. */
function alerteSecteurs(n) {
  const f = E.f;
  const nb = f.secteurs.filter((s) => s !== "Autre secteur").length;
  if (nb < 2) return "";
  const parSecteur = Math.floor(n / nb), croise = Math.floor(n / (nb * Math.max(f.zones.length, 1)));
  const texte = parSecteur < 30
    ? `Environ ${parSecteur} répondants par secteur : sous le seuil de 30, les résultats par secteur ne seront pas publiables. Réduisez la liste ou visez au moins ${30 * nb} répondants. Avec les secteurs du catalogue, le rapport les regroupe aussi par grand domaine.`
    : f.zones.length > 1 && croise < 30
      ? `Environ ${croise} répondants par croisement pays × secteur : lisez les résultats par pays et par secteur séparément, pas en les croisant.`
      : "";
  return texte ? `<div class="avj-alerte">${ico("alert")}<span>${texte}</span></div>` : "";
}

/** Fourchette de coût de revient, recalculée par le serveur avec les coûts unitaires de Datatym. */
let minuterieCout;
function estimerCout() {
  clearTimeout(minuterieCout);
  minuterieCout = setTimeout(async () => {
    const f = E.f;
    const zone = $("#av-cout");
    if (!zone || !f.zones.length || !f.taille) { if (zone) zone.innerHTML = ""; return; }
    try {
      const e = await api("POST", "/api/estimation", ficheEnvoi());
      const m = (x) => `${(x / 1e6).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} M`;
      zone.innerHTML = `<div class="avj avj-cout"><b>${m(e.bas)} – ${m(e.haut)} FCFA</b><span>coût de revient estimé · central ${m(e.central)}, environ ${nf(e.par_questionnaire)} FCFA par questionnaire</span></div>`
        + (e.plafond && !e.dans_plafond ? `<div class="avj-alerte">${ico("alert")}<span>${e.plafond_court ? "Le plafond est inférieur à l'estimation basse : réduisez le nombre de pays, la taille ou allongez la durée." : "Le plafond ne couvre pas le scénario haut : le plan de collecte devra le confirmer."}</span></div>` : "");
    } catch (err) { zone.innerHTML = ""; }
  }, 350);
}

async function lancerEtude(ev) {
  const m = manquants(2);
  if (m.length) return signalerManquants(m);
  const fiche = ficheEnvoi();
  const r = rideauLancement();
  try {
    let p = await api("POST", "/api/projets", fiche);
    r.avancer(1);
    p = await api("POST", `/api/projets/${p.slug}/etapes/cadrage/generer`);
    r.avancer(2);
    await new Promise((ok) => setTimeout(ok, 900));
    S.projet = p;
    r.fermer(() => { location.hash = `#/p/${p.slug}/cadrage`; });
  } catch (e) {
    r.fermer();
    toast(e.message, "erreur");
  }
}

/** Séquence plein écran pendant la création de l'étude. */
function rideauLancement() {
  const R = $("#rideau");
  const lignes = ["Enregistrement de la fiche d'entrée", "Détection du domaine et choix des indicateurs", "Rédaction de la note de cadrage", "Mise en forme à la charte Datatym"];
  R.innerHTML = `<div class="liquide" aria-hidden="true"><i class="goutte g1"></i><i class="goutte g2"></i><i class="goutte g4"></i></div><div class="grain"></div>
    <div class="rid-contenu"><div class="rid-anneau"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="52"/><circle class="arc" cx="60" cy="60" r="52"/></svg><img src="/static/favicon.svg" alt=""></div>
    <h2>Lancement de l'étude</h2><ul id="rid-l">${lignes.map((l, k) => `<li class="${k ? "" : "encours"}">${l}</li>`).join("")}</ul></div>`;
  R.hidden = false;
  requestAnimationFrame(() => R.classList.add("ouvert"));
  let k = 0;
  const tic = setInterval(() => { if (k < 2) { k++; maj(); } }, 1100);
  function maj() { R.querySelectorAll("#rid-l li").forEach((li, i) => { li.className = i < k ? "fait" : i === k ? "encours" : ""; }); }
  return {
    avancer(n) { k = Math.max(k, n + 1); maj(); },
    fermer(apres) {
      clearInterval(tic);
      k = lignes.length; maj();
      setTimeout(() => { R.classList.remove("ouvert"); R.classList.add("sortie"); setTimeout(() => { R.hidden = true; R.className = "rideau"; if (apres) apres(); }, 650); }, apres ? 500 : 0);
    },
  };
}
