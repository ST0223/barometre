/* BAROMAKER (Datatym) — interface de production des baromètres */
"use strict";

// ------------------------------------------------------------------ utilitaires
const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const md = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>");
const clone = (o) => JSON.parse(JSON.stringify(o ?? null));
const nf = (x, d = 0) => (x == null ? "–" : Number(x).toLocaleString("fr-FR", { minimumFractionDigits: d, maximumFractionDigits: d }));
const dateFr = (iso) => (iso ? new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }) : "");
const heureFr = (iso) => (iso ? new Date(iso).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "");
const jourCourt = (iso) => new Date(iso).toLocaleDateString("fr-FR", { weekday: "short", day: "2-digit", month: "2-digit" });

const I = {
  check: '<path d="M20 6 9 17l-5-5"/>', lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  play: '<path d="m6 4 14 8-14 8z"/>', refresh: '<path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>', download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>',
  eye: '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>', alert: '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>',
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>', plus: '<path d="M12 5v14M5 12h14"/>', trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m17 8-5-5-5 5"/><path d="M12 3v12"/>', users: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/>',
  map: '<path d="M21 10c0 7-9 13-9 13S3 17 3 10a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/>', target: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
  clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>', coin: '<circle cx="12" cy="12" r="9"/><path d="M14.5 9a2.5 2.5 0 0 0-2.5-1.5c-1.4 0-2.5.8-2.5 2s1 1.7 2.5 2 2.5.9 2.5 2-1.1 2-2.5 2A2.6 2.6 0 0 1 9.5 15M12 6v1.5M12 16.5V18"/>',
  file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/>', chart: '<path d="M3 3v18h18"/><path d="m19 9-5 5-4-4-3 3"/>',
  sparkle: '<path d="M12 3l1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2z"/>', back: '<path d="m15 18-6-6 6-6"/>', unlock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.9-1"/>',
  base: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5"/><path d="M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>', signal: '<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>',
  soleil: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  lune: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>', ecran: '<rect x="2" y="4" width="20" height="13" rx="2"/><path d="M8 21h8M12 17v4"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M12 1v3M12 20v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M1 12h3M20 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>',
};
const ico = (n) => `<svg viewBox="0 0 24 24">${I[n] || ""}</svg>`;

const STATUTS = { verrouille: "Verrouillée", a_generer: "À générer", brouillon: "Brouillon", valide: "Validée", obsolete: "À mettre à jour" };
const ETAPES_INFO = {
  fiche: { court: "Fiche", desc: "Les sept paramètres du baromètre, saisis une seule fois." },
  cadrage: { court: "Cadrage", desc: "Contexte, objectifs, cible, champ, taille visée, durée et surtout la liste des indicateurs recherchés : la base de tout le reste.", produit: ["Note de cadrage (Word, PDF)"] },
  questionnaire: { court: "Questionnaire", desc: "Questions construites à partir des indicateurs validés, adaptées à chaque profil, avec message de consentement et durée estimée.", produit: ["Questionnaire (Word)", "Dictionnaire des variables", "Formulaire de l'outil choisi : XLSForm Kobo ou import QuestionPro"] },
  echantillonnage: { court: "Échantillonnage", desc: "Quotas zone × profil, répartition par enquêteur, calendrier jour par jour, budget de collecte, demande aux RH et formation.", produit: ["Note d'échantillonnage et budget de collecte (interne)", "Demande aux RH", "PowerPoint de formation", "Documents terrain : guide, lettre d'introduction, ordres de mission"] },
  methodologie: { court: "Méthodologie", desc: "Assemblage automatique des étapes précédentes : méthode, échantillonnage, questionnaire, indicateurs et modes de calcul, outils, traitement.", produit: ["Note méthodologique"] },
  collecte: { court: "Collecte", desc: "Import des soumissions (fichier Kobo/QuestionPro ou API Kobo) et tableau de bord : avancement par enquêteur, zone et quota, écarts au calendrier.", produit: ["Tableau de bord", "Base des soumissions"] },
  suivi: { court: "Note de suivi", desc: "Bilan de la collecte à partir du tableau de bord : réalisé contre prévu, questionnaires reçus et valides, incidents, qualité des données, bilan financier.", produit: ["Note de suivi des enquêtes"] },
  rapport: { court: "Rapport", desc: "Calcul des indicateurs, graphiques, lecture par profil et par zone, messages clés et enseignements.", produit: ["Rapport d'analyse (Word, PDF)"] },
  cloture: { court: "Clôture", desc: "Historique de l'étude et archive complète de tous ses fichiers.", produit: ["Dossier complet (ZIP)"] },
};
const ORDRE = ["fiche", "cadrage", "questionnaire", "echantillonnage", "methodologie", "collecte", "suivi", "rapport", "cloture"];
const ONGLETS = {
  cadrage: [["apercu", "Aperçu", "eye"], ["parametres", "Indicateurs", "target"], ["redaction", "Rédaction", "edit"]],
  questionnaire: [["apercu", "Aperçu", "eye"], ["parametres", "Questions", "edit"], ["pretest", "Pré-test", "check"], ["redaction", "Rédaction", "file"]],
  echantillonnage: [["apercu", "Aperçu", "eye"], ["parametres", "Paramètres", "settings"], ["recrutement", "Recrutement", "users"], ["redaction", "Rédaction", "edit"]],
  methodologie: [["apercu", "Aperçu", "eye"], ["parametres", "Paramètres", "settings"], ["redaction", "Rédaction", "edit"]],
  collecte: [["tableau", "Tableau de bord", "chart"], ["indicateurs", "Indicateurs", "target"], ["rappels", "Rappels", "check"], ["apurement", "Apurement", "base"], ["import", "Données", "upload"]],
  suivi: [["apercu", "Aperçu", "eye"], ["parametres", "Observations", "edit"], ["bilan", "Bilan financier", "coin"], ["redaction", "Rédaction", "file"]],
  rapport: [["apercu", "Aperçu", "eye"], ["redaction", "Rédaction", "edit"], ["parametres", "Paramètres", "settings"]],
};

const S = { projets: [], projet: null, etape: "fiche", onglet: null, doc: null, types: {}, params: {}, travail: null, docTravail: null, sale: false };

async function api(methode, url, corps, form) {
  const opts = { method: methode, headers: {} };
  if (form) opts.body = form;
  else if (corps !== undefined) { opts.body = JSON.stringify(corps); opts.headers["Content-Type"] = "application/json"; }
  const r = await fetch(url, opts);
  if (r.status === 401) { location.href = "/connexion"; throw new Error("Session expirée : reconnectez-vous."); }
  let data = null;
  try { data = await r.json(); } catch { /* réponse vide */ }
  if (!r.ok) throw new Error((data && data.erreur) || `Erreur ${r.status}`);
  return data;
}

function toast(msg, type = "") {
  const t = document.createElement("div");
  t.className = `toast ${type}`;
  t.innerHTML = md(msg);
  $("#toasts").appendChild(t);
  setTimeout(() => t.remove(), type === "erreur" ? 7000 : 3800);
}

function confirmer(titre, texte, bouton = "Confirmer", style = "btn-primaire", annuler = "Annuler") {
  return new Promise((ok) => {
    const m = $("#modale");
    m.innerHTML = `<div class="modale-boite"><h3>${esc(titre)}</h3><p>${md(texte)}</p>
      <div class="actions"><button class="btn" data-r="0">${esc(annuler)}</button><button class="btn ${style}" data-r="1">${esc(bouton)}</button></div></div>`;
    m.hidden = false;
    m.querySelector('[data-r="0"]').focus();
    const fermer = (oui) => { m.hidden = true; document.removeEventListener("keydown", echap); ok(oui); };
    const echap = (e) => { if (e.key === "Escape") fermer(false); };
    document.addEventListener("keydown", echap);
    m.onclick = (e) => {
      const r = e.target.closest("[data-r]");
      if (r || e.target === m) fermer(!!r && r.dataset.r === "1");
    };
  });
}

async function occupe(btn, fn) {
  if (btn) btn.classList.add("charge");
  try { return await fn(); }
  catch (e) { toast(e.message, "erreur"); }
  finally { if (btn) btn.classList.remove("charge"); }
}

// ------------------------------------------------------------------ navigation
const ACCENTS = { fiche: "#7096D1", cadrage: "#0087E0", questionnaire: "#334EAC", echantillonnage: "#00A3C4", methodologie: "#5B86B6", collecte: "#0077B6", suivi: "#03045E", rapport: "#081F5C", cloture: "#0E9F6E" };
const MESSAGES_GEN = {
  cadrage: ["Lecture de la fiche d'entrée", "Choix des indicateurs", "Rédaction du contexte et des objectifs", "Calcul de la précision statistique"],
  questionnaire: ["Traduction des indicateurs en questions", "Adaptation aux profils", "Estimation de la durée", "Écriture du XLSForm et du dictionnaire"],
  echantillonnage: ["Calcul des quotas zone × profil", "Répartition entre enquêteurs", "Construction du calendrier", "Génération du PowerPoint de formation"],
  methodologie: ["Consolidation des étapes validées", "Mode de calcul des indicateurs", "Mise en forme de la note"],
  collecte: ["Lecture des soumissions", "Contrôle de la qualité", "Mise à jour du tableau de bord"],
  suivi: ["Bilan réalisé contre prévu", "Relevé des incidents", "Rédaction de la note"],
  rapport: ["Nettoyage de la base", "Calcul des indicateurs", "Tracé des graphiques", "Rédaction des messages clés"],
};

async function chargerListe() {
  S.projets = await api("GET", "/api/projets");
  const c = $("#nav-compte");
  if (c) c.textContent = S.projets.length || "";
}

// Rédaction assistée par Claude (clé API Anthropic) : visible dans l'interface ; reste inactive tant qu'aucune clé n'est saisie
const IA_VISIBLE = true;

// Thème : Auto (suit Windows), Clair ou Sombre ; le choix reste sur ce poste
const THEMES = [["auto", "ecran", "Thème automatique (suit le système)"], ["clair", "soleil", "Thème clair"], ["sombre", "lune", "Thème sombre"]];
function themeActuel() { try { return localStorage.getItem("theme") || "auto"; } catch (e) { return "auto"; } }
function appliquerTheme(t) {  // changement silencieux : pas de note
  if (t === "auto") delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = t;
  try { if (t === "auto") localStorage.removeItem("theme"); else localStorage.setItem("theme", t); } catch (e) { /* stockage indisponible */ }
  const b = $("#theme");
  if (b) { const [, i, l] = THEMES.find((x) => x[0] === t); b.innerHTML = ico(i); b.title = `${l} — cliquer pour changer`; b.setAttribute("aria-label", l); }
  // choix de la page Paramètres, s'il est affiché
  document.querySelectorAll("[data-theme-choix]").forEach((x) => x.classList.toggle("actif", x.dataset.themeChoix === t));
}
document.addEventListener("DOMContentLoaded", () => {
  appliquerTheme(themeActuel());
  // le premier clic depuis Auto donne toujours le thème opposé à celui affiché, pour un changement visible
  $("#theme").onclick = () => {
    const sombreSysteme = window.matchMedia("(prefers-color-scheme: dark)").matches;
    const ordre = sombreSysteme ? ["auto", "clair", "sombre"] : ["auto", "sombre", "clair"];
    appliquerTheme(ordre[(ordre.indexOf(themeActuel()) + 1) % ordre.length]);
  };
});

async function chargerParams() {
  S.params = await api("GET", "/api/parametres");
  // état de l'IA : affiché par le bouton de l'assistant, en bas à droite (static/js/assistant.js)
  const fab = $("#ia-fab");
  if (fab) fab.classList.toggle("actif", !!(S.params.ia_active && S.params.cle_definie));
}

function lireRoute() {
  const brut = location.hash.replace(/^#\/?/, "");
  const [chemin, requete] = brut.split("?");
  return { h: chemin.split("/"), params: new URLSearchParams(requete || "") };
}

async function router() {
  if (S.ignorer) { S.ignorer = false; return; }
  if (S.sale && !(await confirmer("Modifications non enregistrées", "Quitter cette vue sans enregistrer vos modifications ?", "Quitter", "btn-danger"))) {
    S.ignorer = true;
    history.back();
    return;
  }
  S.sale = false;
  A.nettoyer();
  const { h, params } = lireRoute();
  const app = $("#app");
  const page = h[0] === "p" ? "projet" : h[0] || "accueil";  // accueil = tableau de bord
  document.querySelectorAll("[data-nav]").forEach((a) => a.classList.toggle("actif", a.dataset.nav === (page === "projet" ? "etudes" : page === "importer" ? "nouveau" : page)));
  const memePage = page === "projet" && S.projet && S.projet.slug === h[1];
  if (!memePage) window.scrollTo(0, 0);
  if (page === "nouveau") { S.projet = null; await chargerListe(); return vueEtude(app, params); }
  if (page === "importer") { S.projet = null; await chargerListe(); return vueImport(app); }
  if (page === "etudes") { S.projet = null; await chargerListe(); return vueEtudes(app); }
  if (page === "parametres") { S.projet = null; await chargerListe(); return vueParametres(app); }
  if (page === "projet" && h[1]) {
    const avant = S.etape;
    if (!memePage) {
      app.innerHTML = `<div class="chargement"></div>`;
      try { S.projet = await api("GET", `/api/projets/${h[1]}`); }
      catch (e) { toast(e.message, "erreur"); location.hash = "#/etudes"; return; }
    }
    S.etape = h[2] || etapeCourante(S.projet);
    if (!ORDRE.includes(S.etape)) S.etape = "fiche";
    S.sens = memePage ? Math.sign(ORDRE.indexOf(S.etape) - ORDRE.indexOf(avant)) : 0;
    S.onglet = h[3] || null; S.doc = null; S.travail = null; S.condEd = null; S.docTravail = null;
    chargerListe();
    return vueProjet(!memePage);
  }
  if (page !== "accueil") return location.replace("#/");  // adresse inconnue : retour au tableau de bord
  S.projet = null;
  chargerListe();
  vueAccueil(app, params);
}

// ------------------------------------------------------------------ accueil : tableau de bord de toutes les études
const ICO_ALERTE = { source: "alert", retard: "clock", maj: "refresh" };
async function vueAccueil(app, params) {
  S.tdbFiltre = (params && params.get("etude")) || "";  // filtre dans l'adresse : lien direct et bouton Retour
  document.body.dataset.page = "accueil";
  app.innerHTML = `<div class="chargement"></div>`;
  let d;
  try { d = await api("GET", "/api/tableau-de-bord"); }
  catch (e) { app.innerHTML = `<div class="carte vide">${ico("alert")}<div>${esc(e.message)}</div></div>`; return; }
  if (document.body.dataset.page !== "accueil") return;  // page quittée pendant le chargement
  if (S.tdbFiltre && !d.etudes.some((x) => x.slug === S.tdbFiltre)) S.tdbFiltre = "";  // étude supprimée entre-temps
  rendreAccueil(app, d);
}

/** Tableau de bord, filtré sur une étude (S.tdbFiltre) ou sur toutes ; chaque ligne ouvre l'étude concernée. */
function rendreAccueil(app, d) {
  const f = S.tdbFiltre || "";
  const garde = (x) => !f || x.slug === f;
  const etudes = d.etudes.filter(garde), collectes = d.collectes.filter(garde), alertes = d.alertes.filter(garde);
  const activite = d.activite.filter(garde).slice(0, 5);  // les 5 dernières actions seulement
  const choisie = etudes[0] && f ? etudes[0] : null;
  const c = {
    etudes: etudes.length, en_cours: etudes.filter((x) => !x.bouclee && x.valides < x.total).length, bouclees: etudes.filter((x) => x.bouclee).length,
    en_collecte: collectes.length, valides: collectes.filter((x) => !x.test).reduce((s, x) => s + (x.valides || 0), 0), alertes: alertes.length,
  };
  const lien = (x, etape) => `#/p/${x.slug}${etape ? `/${etape}` : ""}`;
  const versEtudes = choisie ? lien(choisie) : "#/etudes";
  const kpi = (t, v, s, cls = "", href = versEtudes) => `<a class="carte kpi tdb-kpi" href="${href}"><div class="t">${t}</div><div class="v ${cls}">${v}</div><div class="s">${s}</div></a>`;
  const collecte = (x) => {
    const t = x.objectif ? Math.min(100, (100 * x.realise) / x.objectif) : 0;
    const retard = !x.test && x.prevu && x.realise < 0.8 * x.prevu;
    return `<a class="tdb-ligne" href="${lien(x, "collecte")}">
      <div class="tdb-nom"><b>${esc(x.theme)}</b><small>${x.test ? "données de test" : `jour ${x.jour ?? "–"} sur ${x.nb_jours ?? "–"} · synchronisé le ${heureFr(x.maj)}`}${x.erreurs ? ` · <span class="neg">${x.erreurs} source(s) en échec</span>` : ""}</small></div>
      <div class="barre-l tdb-barre"><span class="piste"><i class="${retard ? "retard" : t >= 100 ? "ok" : ""}" style="width:${t}%"></i>${x.prevu && x.objectif ? `<span class="repere" style="left:${Math.min(100, (100 * x.prevu) / x.objectif)}%" title="Prévu à date : ${x.prevu}"></span>` : ""}</span>
        <span class="chf">${nf(x.realise)} / ${nf(x.objectif)}</span></div>
      <div class="tdb-chf"><b>${nf(x.valides)}</b><small>validés${x.a_verifier ? ` · ${nf(x.a_verifier)} à vérifier` : ""}</small></div></a>`;
  };
  const etude = (x) => `<a class="tdb-ligne" href="${lien(x)}">
      <div class="tdb-nom"><b>${esc(x.theme)}</b><small>${x.bouclee ? "Terminée" : x.courante ? `En cours : ${esc(ETAPES_INFO[x.courante].court)} (${esc((STATUTS[x.statut_courante] || "").toLowerCase())})` : "Toutes les étapes validées : à boucler"}</small></div>
      <div class="tdb-etapes">${ORDRE.slice(1, -1).map((k, i) => `<i class="${i < x.valides ? "fait" : k === x.courante ? "encours" : ""}" title="${esc(ETAPES_INFO[k].court)}"></i>`).join("")}</div>
      <div class="tdb-chf"><b>${x.valides}/${x.total}</b><small>étapes validées</small></div></a>`;
  app.innerHTML = `<section class="tdb">
    <div class="tdb-tete"><div><span class="sur">Tableau de bord</span><h1 class="titre-section-l ${choisie ? "tdb-titre-etude" : ""}">${choisie ? esc(choisie.theme) : "Vue d'ensemble"}</h1></div>
      <div class="tdb-outils">
        <label class="tdb-filtre">${ico("target")}<select id="tdb-filtre" aria-label="Filtrer par étude">
          <option value="">Toutes les études (${d.etudes.length})</option>
          ${d.etudes.map((x) => `<option value="${esc(x.slug)}" ${x.slug === f ? "selected" : ""}>${esc(x.theme)}</option>`).join("")}</select></label>
        ${choisie ? `<a class="btn btn-primaire" href="${lien(choisie)}">Ouvrir l'étude</a>` : `<a class="btn btn-primaire" href="#/nouveau">${ico("plus")} Nouvelle étude</a>`}
      </div></div>
    <div class="kpis-tb">
      ${choisie ? kpi("Étapes validées", `${choisie.valides}/${choisie.total}`, choisie.bouclee ? "étude terminée" : choisie.courante ? `en cours : ${esc(ETAPES_INFO[choisie.courante].court)}` : "à boucler", "", lien(choisie, choisie.courante))
        : kpi("Études en cours", nf(c.en_cours), `${nf(c.etudes)} au total · ${nf(c.bouclees)} terminée(s)`)}
      ${kpi("En collecte", nf(c.en_collecte), choisie ? (c.en_collecte ? "réponses reçues" : "pas encore de réponses") : "études avec des réponses reçues", "", choisie ? lien(choisie, "collecte") : versEtudes)}
      ${kpi("Questionnaires validés", nf(c.valides), choisie ? "dans cette étude" : "toutes collectes en cours confondues", "pos", choisie ? lien(choisie, "collecte") : versEtudes)}
      ${kpi("Points à traiter", nf(c.alertes), c.alertes ? "voir ci-dessous" : "rien à signaler", c.alertes ? "att" : "", alertes[0] ? lien(alertes[0], alertes[0].etape) : versEtudes)}
    </div>
    <div class="tdb-grille">
      <div class="tdb-col">
        <div class="carte"><div class="carte-titre"><h3>Collectes en cours</h3><span class="aide" style="font-size:12px">réalisés / objectif · trait : prévu à date</span></div>
          ${collectes.length ? `<div class="tdb-liste">${collectes.map(collecte).join("")}</div>` : `<div class="carte-corps aide">Aucune collecte en cours.</div>`}</div>
        <div class="carte"><div class="carte-titre"><h3>Avancement ${choisie ? "de l'étude" : "des études"}</h3><a class="btn btn-fantome btn-petit" href="#/etudes">Voir Mes études</a></div>
          ${etudes.length ? `<div class="tdb-liste">${etudes.map(etude).join("")}</div>` : `<div class="carte-corps vide">${ico("chart")}<div>Aucune étude pour l'instant.</div><br><a class="btn btn-primaire" href="#/nouveau">${ico("plus")} Lancer une étude</a></div>`}</div>
      </div>
      <div class="tdb-col">
        <div class="carte"><div class="carte-titre"><h3>Points à traiter</h3></div>
          ${alertes.length ? `<div class="tdb-liste">${alertes.map((a) => `<a class="tdb-alerte ${a.type}" href="${lien(a, a.etape)}">${ico(ICO_ALERTE[a.type] || "alert")}<div>${choisie ? "" : `<b>${esc(a.theme)}</b>`}<span>${esc(a.message)}</span></div></a>`).join("")}</div>`
            : `<div class="carte-corps aide">${ico("check")} Rien à signaler.</div>`}</div>
        <div class="carte"><div class="carte-titre"><h3>Activité récente</h3><span class="aide" style="font-size:12px">5 dernières actions</span></div>
          ${activite.length ? `<div class="tdb-liste">${activite.map((j) => `<a class="tdb-activite" href="${lien(j)}"><small>${heureFr(j.date)}${choisie ? "" : ` · ${esc(j.theme)}`}</small><span class="tdb-msg" title="${esc(j.message)}">${esc(j.message)}</span></a>`).join("")}</div>`
            : `<div class="carte-corps aide">Aucune activité.</div>`}</div>
      </div>
    </div></section>`;
  $("#tdb-filtre").onchange = (ev) => {
    S.tdbFiltre = ev.target.value;
    history.replaceState(null, "", S.tdbFiltre ? `#/?etude=${encodeURIComponent(S.tdbFiltre)}` : "#/");
    rendreAccueil(app, d);
  };
}

function etapeCourante(p) {
  for (const o of p.ordre) if (p.etapes[o.cle].statut !== "valide") return o.cle;
  return "rapport";
}

function aller(etape) { location.hash = `#/p/${S.projet.slug}/${etape}`; }

function majProjet(p, msg) {
  S.projet = p;
  S.travail = null; S.condEd = null; S.docTravail = null; S.sale = false; S.sens = 0;
  if (msg) toast(msg, "succes");
  chargerListe();
  vueProjet(false);
}

function cartePro(p, k = 0) {
  const fini = p.valides === p.total;
  return `<a class="carte carte-projet" href="#/p/${p.slug}" data-reveal="haut" data-delai="${k * 90}">
    <span class="cp-reflet"></span>
    <div class="cpj-tete"><span class="sur">${fini ? "Terminé" : `Étape ${Math.min(p.valides + 1, p.total)} sur ${p.total}`}</span>
      <span class="mini-anneau" style="--v:${(100 * p.valides) / p.total}">${p.valides}/${p.total}</span></div>
    <h4>${esc(p.theme)}</h4>
    <div class="meta">${esc(p.cible)} · ${esc(p.zones)} · ${p.taille} répondants</div>
    <div class="pastilles">${Array.from({ length: p.total }, (_, i) => `<i class="${i < p.valides ? "valide" : ""}" style="transition-delay:${i * 60}ms"></i>`).join("")}</div>
    <div class="meta" style="margin-top:8px">Mis à jour le ${heureFr(p.maj)}</div></a>`;
}

// ------------------------------------------------------------------ mes études
function vueEtudes(app) {
  document.body.dataset.page = "etudes";
  const parEtape = ORDRE.slice(1, -1).map((c, k) => [c, S.projets.filter((p) => p.valides < p.total && p.valides === k).length]);
  app.innerHTML = `
    <section class="etudes">
      <div class="etudes-tete">
        <div><span class="sur" data-reveal="haut">Portefeuille</span>
          <h1 class="titre-section-l" data-reveal="haut" data-delai="60">Mes études</h1>
          <p class="aide-l" data-reveal="haut" data-delai="120">${S.projets.length} baromètre(s) · ${S.projets.filter((p) => p.valides === p.total).length} terminé(s)</p></div>
        <div class="etudes-outils" data-reveal="haut" data-delai="160">
          <div class="recherche">${ico("eye")}<input id="filtre" placeholder="Rechercher une étude, une zone, une cible…"></div>
          <a class="btn btn-primaire" href="#/nouveau">${ico("plus")} Nouvelle étude</a>
        </div>
      </div>
      <div class="bande-etapes" data-reveal="haut" data-delai="200">${parEtape.map(([c, n]) => `<div style="--acc:${ACCENTS[c]}"><b data-compte="${n}">0</b><span>${ETAPES_INFO[c].court}</span></div>`).join("")}</div>
      <div class="grille-projets" id="grille-etudes">${S.projets.length ? S.projets.map((p, k) => cartePro(p, k)).join("")
        : `<div class="carte vide" style="grid-column:1/-1">${ico("chart")}<div>Aucune étude pour l'instant.</div><br><a class="btn btn-primaire" href="#/nouveau">${ico("plus")} Lancer une étude</a></div>`}</div>
    </section>`;
  A.reveler(app);
  A.compter(app);
  A.incliner(".carte-projet", 9, app);
  $("#filtre").oninput = (e) => {
    const q = e.target.value.toLowerCase();
    app.querySelectorAll(".carte-projet").forEach((c) => c.classList.toggle("masque", !c.textContent.toLowerCase().includes(q)));
  };
}

// ------------------------------------------------------------------ fiche d'entrée (édition dans le projet)
const CHAMPS = [
  ["theme", "Thème du baromètre", "Climat des affaires dans le commerce formel", true, "Tous les documents"],
  ["objectif", "Objectif", "Mesurer la confiance des entreprises", true, "Cadrage, méthodologie, rapport"],
  ["cible", "Cible", "DG, responsables, vendeurs", true, "Questionnaire, échantillonnage — un profil par virgule"],
  ["zones", "Champ d'étude : pays", "Sénégal, Côte d'Ivoire, Cameroun", true, "Échantillonnage, calendrier — un pays (ou une zone) par virgule"],
  ["secteur", "Champ d'enquête : secteur", "Commerce formel", false, "Plusieurs secteurs séparés par des virgules ajoutent une question"],
  ["taille", "Taille de population souhaitée", "400", true, "Quotas, nombre d'enquêteurs"],
  ["duree", "Durée de l'enquête (jours)", "15", true, "Calendrier de collecte"],
  ["cout", "Plafond budgétaire (FCFA)", "Facultatif", false, "Sert seulement à vérifier que le coût estimé reste dans l'enveloppe"],
];

function formFiche(f = {}) {
  return `<div class="grille-2">
    ${CHAMPS.map(([k, l, ex, obl, aide], i) => `
      <div class="champ ${k === "objectif" || k === "theme" ? "plein" : ""}" data-reveal="haut" data-delai="${i * 40}">
        <label for="f-${k}"><span class="fiche-num">${i + 1}</span>${esc(l)} ${obl ? '<span class="obl">*</span>' : '<span class="ex">facultatif</span>'}</label>
        ${k === "objectif" ? `<textarea class="saisie" id="f-${k}" rows="2" placeholder="${esc(ex)}">${esc(f[k])}</textarea>`
          : `<input class="saisie" id="f-${k}" ${["taille", "duree", "cout"].includes(k) ? 'type="number" min="1"' : ""} placeholder="${esc(ex)}" value="${esc(f[k] ?? "")}">`}
        <span class="aide" style="font-size:12px">${esc(aide)}</span>
      </div>`).join("")}
    <div class="champ"><label for="f-date_debut">Début de la collecte <span class="ex">facultatif</span></label>
      <input class="saisie" type="date" id="f-date_debut" value="${esc(f.date_debut || "")}"></div>
    <div class="champ"><label>Plateformes de collecte <span class="ex">une ou plusieurs ; leurs réponses s'additionnent</span></label>
      <div class="choix-outils">${[["kobo", "KoboToolbox"], ["questionpro", "QuestionPro"]].map(([v, l]) => `<label class="bascule"><input type="checkbox" data-f-outil="${v}" ${(f.outils || [f.outil || "kobo"]).includes(v) ? "checked" : ""}> ${l}</label>`).join("")}</div></div>
  </div>`;
}

const lireFiche = () => {
  const f = Object.fromEntries([...CHAMPS.map((c) => c[0]), "date_debut"].map((k) => [k, $(`#f-${k}`).value]));
  // plateformes cochées, dans l'ordre affiché ; la première est l'outil principal
  f.outils = [...document.querySelectorAll("[data-f-outil]")].filter((c) => c.checked).map((c) => c.dataset.fOutil);
  if (!f.outils.length) f.outils = ["kobo"];
  f.outil = f.outils[0];
  return f;
};

// ------------------------------------------------------------------ projet
function vueProjet(entree = true) {
  document.body.dataset.page = "projet";
  A.nettoyer();
  const p = S.projet;
  const f = p.fiche;
  const nbVal = p.ordre.filter((o) => p.etapes[o.cle].statut === "valide").length;
  const tot = p.ordre.length;
  const circ = 2 * Math.PI * 30;
  const faits = ORDRE.filter((c, i) => i > 0 && (c === "cloture" ? !!p.cloture : p.etapes[c].statut === "valide")).length;
  $("#app").innerHTML = `
    <section class="projet-bandeau ${entree ? "entree" : ""}" style="--acc:${ACCENTS[S.etape]}">
      <div class="liquide calme" aria-hidden="true"><i class="goutte g1"></i><i class="goutte g3"></i></div>
      <div class="grain" aria-hidden="true"></div>
      <div class="pb-contenu">
        <div>
          <a class="fil" href="#/etudes">${ico("back")} Mes études</a>
          <h1>${esc(f.theme)}</h1>
          <div class="puces">
            <span class="puce verre">${ico("target")}${f.taille} répondants</span>
            <span class="puce verre">${ico("clock")}${f.duree} jours</span>
          </div>
        </div>
        <div class="anneau clair"><svg viewBox="0 0 74 74"><circle cx="37" cy="37" r="30" stroke="rgba(255,255,255,.15)" stroke-width="7" fill="none"/>
          <circle class="anneau-arc" cx="37" cy="37" r="30" stroke="${nbVal === tot ? "#34D399" : "#5AC8FA"}" stroke-width="7" fill="none" stroke-linecap="round"
          stroke-dasharray="${(circ * nbVal) / tot} ${circ}"/></svg><div class="val"><div>${nbVal}/${tot}<small>validées</small></div></div></div>
      </div>
      <div class="chaine2" style="--fait:${(faits / (ORDRE.length - 1)) * 100}%">
        <div class="chaine2-rail"><i></i></div>
        ${ORDRE.map((c, i) => maillon(c, i)).join("")}
      </div>
    </section>
    <div id="zone-etape" class="zone-etape ${S.sens > 0 ? "de-droite" : S.sens < 0 ? "de-gauche" : "fondu"}" style="--acc:${ACCENTS[S.etape]}"></div>`;
  document.querySelectorAll(".maillon").forEach((m) => (m.onclick = () => aller(m.dataset.e)));
  S.etape === "fiche" ? panneauFiche() : S.etape === "cloture" ? panneauCloture() : panneauEtape(S.etape);
}

function maillon(cle, i) {
  const p = S.projet;
  const st = cle === "fiche" ? "valide" : cle === "cloture" ? (p.cloture ? "valide" : "a_generer") : p.etapes[cle].statut;
  const contenu = st === "valide" ? ico("check") : st === "verrouille" ? ico("lock") : st === "obsolete" ? "!" : i;
  return `<button class="maillon ${st} ${S.etape === cle ? "choisi" : ""}" data-e="${cle}" style="--acc:${ACCENTS[cle]};--i:${i}">
    <span class="rond">${contenu}</span><span class="nom">${esc(ETAPES_INFO[cle].court)}</span>
    <span class="etat">${cle === "fiche" ? "Saisie" : cle === "cloture" ? (p.cloture ? "Bouclée" : "À boucler") : STATUTS[st]}</span></button>`;
}

function enteteEtape(num, titre, droite = "") {
  return `<div class="entete-etape"><span class="num-geant" aria-hidden="true">${String(num).padStart(2, "0")}</span>
    <div style="position:relative"><span class="sur">Étape ${num}</span>${titre}</div><div class="actions">${droite}</div></div>`;
}

function panneauFiche() {
  const p = S.projet;
  const engage = p.ordre.some((o) => ["valide", "brouillon"].includes(p.etapes[o.cle].statut));
  $("#zone-etape").innerHTML = `
    <div class="panneau"><div class="carte carte-etape">
      ${enteteEtape(0, "<h2>Fiche d'entrée</h2>")}
      <div class="carte-corps">
        ${engage ? `<div class="bandeau alerte">${ico("alert")}<div>Modifier la fiche marque les documents déjà produits comme <b>à mettre à jour</b>. Les rédactions manuelles sont conservées lors de la régénération.</div></div>` : ""}
        ${formFiche(p.fiche)}
        <div class="pied-form"><button class="btn btn-primaire" id="enr-fiche">${ico("check")} Enregistrer la fiche</button></div>
        <div id="deroulement" style="margin-top:28px"></div>
      </div></div>${colonneDroite()}</div>`;
  blocDeroulement();
  const zones = $("#f-zones");
  zones.insertAdjacentHTML("afterend", `<div class="suggestions" style="margin-top:2px">${Object.entries(ESPACES_JS).map(([e, l]) =>
    `<button type="button" data-ajout-espace="${esc(e)}">+ ${esc(e)}${l.length > 1 ? ` (${l.length} pays)` : ""}</button>`).join("")}</div>`);
  document.querySelectorAll("[data-ajout-espace]").forEach((b) => (b.onclick = () => {
    const actuels = zones.value.split(",").map((x) => x.trim()).filter(Boolean);
    ESPACES_JS[b.dataset.ajoutEspace].forEach((pays) => { if (!actuels.includes(pays)) actuels.push(pays); });
    zones.value = actuels.join(", ");
    zones.classList.remove("flash"); void zones.offsetWidth; zones.classList.add("flash");
  }));
  $("#enr-fiche").onclick = (e) => occupe(e.currentTarget, async () => {
    const r = await api("PUT", `/api/projets/${p.slug}/fiche`, lireFiche());
    majProjet(r, "Fiche enregistrée.");
  });
  lierColonne();
  A.reveler($("#zone-etape"));
}

/** Déroulement de l'étude présenté au dirigeant : calendrier, scénarios, taille de l'échantillon, vigilance, décisions. */
async function blocDeroulement() {
  const z = $("#deroulement");
  if (!z) return;
  const slug = S.projet.slug;
  let d;
  try { d = await api("GET", `/api/projets/${slug}/deroulement`); } catch { return; }
  if (!$("#deroulement") || S.projet.slug !== slug) return;
  const dt = (x) => new Date(x + "T00:00:00").toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
  const fc = (x) => `${nf(x)} FCFA`;
  const prob = d.scenarios.find((s) => s.cle === "central");
  // --pal5 : bleu profond en clair, bleu pâle en sombre (les barres restent visibles dans les deux thèmes)
  const couleurs = ["var(--bleu)", "var(--pal5)", "var(--bleu)", "var(--ambre)", "var(--pal5)", "var(--bleu)", "var(--pal5)"];
  const zone = d.Z === "pays" ? "pays" : "zone";
  z.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:12px">
      <div><div class="lib">Comment va se dérouler l'étude</div><span class="aide">Calculé à partir de la fiche, à présenter au dirigeant avant la note de cadrage</span></div>
      <div class="actions"><a class="btn" href="/api/projets/${slug}/deroulement/docx">${ico("download")} Word</a>
        <a class="btn btn-primaire" href="/api/projets/${slug}/deroulement/pptx">${ico("download")} PowerPoint</a></div>
    </div>
    <div class="kpis-tb" style="grid-template-columns:repeat(4,1fr)">
      ${[["Début de la collecte", dt(d.debut)], ["Remise du rapport", dt(prob.rapport)], ["Coût probable", fc(prob.total)], ["Équipe", `${prob.enqueteurs} + ${prob.reserves} réserves`]]
        .map(([t, v]) => `<div class="carte kpi"><div class="t">${t}</div><div class="v" style="font-size:18px">${v}</div></div>`).join("")}
    </div>
    <div class="lib" style="margin:18px 0 8px">Calendrier <span class="ex">une colonne par ${d.unite === "semaine" ? "semaine (date du lundi)" : "mois"}${d.periodes.some((x) => x.courante) ? ", en jaune la période en cours" : ""}</span></div>
    <div style="overflow-x:auto"><div style="display:grid;grid-template-columns:minmax(170px,220px) repeat(${d.periodes.length},minmax(46px,1fr));row-gap:4px;align-items:center;min-width:${220 + 46 * d.periodes.length}px">
      <div></div>
      ${d.periodes.map((x) => `<div style="text-align:center;font-size:11.5px;font-weight:700;padding:6px 2px;border-radius:6px;margin:0 1px;${x.courante ? "background:var(--ambre);color:#1b1b1b" : "background:var(--marine);color:#fff"}">${esc(x.libelle)}</div>`).join("")}
      ${d.phases.map((p, i) => `
        <div style="grid-column:1;grid-row:${i + 2};padding-right:10px"><b style="font-size:13px">${esc(p.nom)}</b><div class="aide" style="font-size:11.5px">${p.debut === p.fin ? dt(p.debut) : `${dt(p.debut)} → ${dt(p.fin)}`}</div></div>
        ${d.periodes.map((_, j) => `<div style="grid-column:${j + 2};grid-row:${i + 2};align-self:stretch;${j % 2 ? "" : "background:var(--bleu-50);"}"></div>`).join("")}
        <div title="${esc(p.detail)}" style="grid-column:${p.cols[0] + 2} / ${p.cols[1] + 3};grid-row:${i + 2};height:20px;margin:0 3px;border-radius:10px;background:${couleurs[i % couleurs.length]};z-index:1"></div>`).join("")}
    </div></div>
    <div class="lib" style="margin:22px 0 8px">Trois scénarios de déroulement <span class="ex">la fin de collecte reste fixe : l'équipe s'adapte au rythme du terrain</span></div>
    <div class="grille-3">${d.scenarios.map((s) => `
      <div class="carte" style="padding:16px;${s.cle === "central" ? "border:2px solid var(--bleu)" : ""}">
        <b style="font-size:17px;color:var(--bleu)">${esc(s.nom)}</b>
        <p class="aide" style="font-size:12.5px;min-height:38px">${esc(s.contexte)}</p>
        <div style="font-size:20px;font-weight:700;margin:6px 0">${fc(s.total)}</div>
        <div style="font-size:13px;line-height:1.7">${s.rendement} questionnaires / enquêteur / jour<br>${s.enqueteurs} enquêteurs + ${s.reserves} réserves<br>${fc(s.par_questionnaire)} par questionnaire<br>Rapport le ${dt(s.rapport)}</div>
      </div>`).join("")}</div>
    <div class="lib" style="margin:22px 0 8px">Et si l'on changeait la taille de l'échantillon ?</div>
    <div class="grille-tab"><table><thead><tr><th>Répondants</th><th>Coût probable</th><th>Enquêteurs</th><th title="Calculée comme pour un tirage aléatoire : ordre de grandeur, l'échantillon par quotas n'a pas de marge d'erreur au sens strict">Marge indicative globale</th><th>Marge indicative par ${zone}</th></tr></thead><tbody>
      ${d.options.map((o) => `<tr style="${o.retenue ? "font-weight:700" : ""}"><td>${o.taille}${o.retenue ? " (retenu)" : ""}</td><td>${fc(o.total)}</td><td>${o.enqueteurs}</td><td>${esc(o.marge)}</td><td>${esc(o.marge_zone)} <span class="aide">(${o.par_zone} rép.)</span></td></tr>`).join("")}
    </tbody></table></div>
    <div class="grille-2" style="margin-top:22px;align-items:start">
      <div><div class="lib" style="margin-bottom:8px">Points de vigilance</div>
        <div class="bandeau alerte">${ico("alert")}<ul style="margin:0;padding-left:18px">${d.vigilance.map((v) => `<li style="margin-bottom:4px">${esc(v)}</li>`).join("")}</ul></div></div>
      <div><div class="lib" style="margin-bottom:8px">Rendez-vous de décision du dirigeant</div>
        ${d.decisions.map((x) => `<div style="display:flex;gap:12px;align-items:center;margin-bottom:10px">
          <div style="min-width:64px;text-align:center;background:var(--marine);color:#fff;border-radius:10px;padding:6px 4px;font-weight:700;line-height:1.2">${new Date(x.date).getDate()}<br><small>${new Date(x.date + "T00:00:00").toLocaleDateString("fr-FR", { month: "short" })}</small></div>
          <div><b>${esc(x.titre)}</b><div class="aide" style="font-size:12.5px">${esc(x.detail)}</div></div></div>`).join("")}</div>
    </div>`;
  A.reveler(z);
}

function colonneDroite(e) {
  const p = S.projet;
  const fichiers = e ? e.fichiers || [] : [];
  return `<div class="col-droite">
    ${e ? `<div class="carte"><div class="carte-titre"><h3>Livrables</h3><span style="display:inline-flex;gap:6px">${e.final ? `<span class="tag" style="color:var(--vert)" title="Version validée après le pré-test">Questionnaire final</span>` : ""}<span class="tag">v${e.version || 1}</span></span></div>
      ${fichiers.length ? fichiers.map((f) => `
        <div class="livrable"><div class="ico-fichier ${f.type}">${f.type.toUpperCase()}</div>
          <div style="min-width:0"><div class="nom">${esc(f.nom)}</div><div class="fic">${esc(f.fichier)}</div></div>
          <div class="acts">
            <a class="btn btn-fantome btn-petit" title="Télécharger" href="/api/projets/${p.slug}/fichiers/${encodeURIComponent(f.fichier)}">${ico("download")}</a>
            ${f.type === "docx" ? `<a class="btn btn-petit btn-pdf" title="Exporter en PDF" href="/api/projets/${p.slug}/fichiers/${encodeURIComponent(f.fichier)}?format=pdf">PDF</a>` : ""}
          </div></div>`).join("") : `<div class="carte-corps aide">Les fichiers apparaîtront ici après génération.</div>`}
    </div>` : ""}
    <div class="carte"><div class="carte-titre"><h3>Journal</h3></div>
      <div class="journal">${(p.journal || []).slice(0, 30).map((j) => `<div>${esc(j.message)}<time>${heureFr(j.date)}</time></div>`).join("")}</div></div>
    <button class="btn btn-fantome btn-petit btn-danger" id="suppr-projet">${ico("trash")} Supprimer ce baromètre</button>
  </div>`;
}

function lierColonne() {
  document.querySelectorAll(".btn-pdf").forEach((a) => (a.onclick = (ev) => {
    a.classList.add("charge");
    toast((S.params || {}).en_ligne ? "Préparation du PDF… (quelques secondes)" : "Conversion PDF par Word en cours… (quelques secondes)");
    setTimeout(() => a.classList.remove("charge"), 9000);
  }));
  const s = $("#suppr-projet");
  if (s) s.onclick = async () => {
    if (!(await confirmer("Êtes-vous sûr de vouloir supprimer ce projet ?",
      `**${S.projet.fiche.theme}** : tous ses documents, versions et données seront définitivement supprimés. Cette action est irréversible.`,
      "OUI", "btn-danger", "NON"))) return;
    try {
      await api("DELETE", `/api/projets/${S.projet.slug}`);
    } catch (err) {
      return toast(err.message, "erreur");  // ex. fichier ouvert dans Word : rien n'a été supprimé
    }
    S.projet = null;
    toast("Baromètre supprimé.", "succes");
    location.hash = "#/etudes";
  };
}

// ------------------------------------------------------------------ clôture : historique et archive complète
function panneauCloture() {
  const p = S.projet;
  const c = p.cloture;
  const etapes = p.ordre.map((o) => ({ ...o, e: p.etapes[o.cle] }));
  const enCours = etapes.filter((x) => x.e.statut !== "valide");
  const mo = (o) => (o >= 1048576 ? `${nf(o / 1048576, 1)} Mo` : `${nf(o / 1024)} Ko`);
  const produits = etapes.filter((x) => (x.e.fichiers || []).length);
  const nbFichiers = produits.reduce((a, x) => a + x.e.fichiers.length, 0);
  const onglet = S.ongletCloture === "restitution" ? "restitution" : "archive";
  $("#zone-etape").innerHTML = `
    <div class="panneau large"><div class="carte carte-etape">
      ${enteteEtape(8, "<h2>Clôture de l'étude</h2>", c ? `<span class="tag ok">Bouclée le ${dateFr(c.date)}</span>` : "")}
      <div class="onglets">${[["archive", "Archive et bilan", "check"], ["restitution", "Restitution", "sparkle"]].map(([k, l, ic]) =>
        `<button class="onglet ${onglet === k ? "actif" : ""}" data-oc="${k}">${ico(ic)}${l}</button>`).join("")}<span class="onglet-curseur" id="onglet-curseur"></span></div>
      <div class="carte-corps">${onglet === "restitution" ? ongletRestitution(p) : `
        <div class="cl-boucle">
          <div><h3 style="margin:0 0 6px">${c ? "Archive de l'étude" : "Boucler l'étude"}</h3>
            <p class="aide" style="margin:0">Une seule archive ZIP rassemble tous les fichiers de l'étude : les livrables en cours (supports de restitution compris),
              toutes les versions validées, la base des soumissions, les documents de pilotage (déroulement, rappels) et l'historique complet.</p>
            ${!c && enCours.length ? `<p class="aide" style="margin:8px 0 0;color:var(--ambre)">${ico("alert")} Étape(s) non validée(s) : ${enCours.map((x) => esc(x.libelle)).join(", ")}. Elles seront archivées dans leur état actuel.</p>` : ""}
            ${c ? `<p style="margin:10px 0 0"><b>${esc(c.fichier)}</b> · ${c.nb} fichiers · ${c.taille ? mo(c.taille) : "assemblée au téléchargement"} · constituée le ${heureFr(c.date)}</p>` : ""}</div>
          <div class="cl-actions">
            ${c ? `<button class="btn btn-succes" id="dl-archive">${ico("download")} Télécharger le dossier (ZIP)</button>` : ""}
            <button class="btn ${c ? "" : "btn-primaire btn-boucle"}" id="boucler">${ico(c ? "refresh" : "check")} ${c ? "Mettre à jour l'archive" : "BOUCLER"}</button>
            ${c ? `<a class="btn btn-primaire" href="#/nouveau">${ico("play")} Lancer une nouvelle étude</a>` : ""}
          </div>
        </div>
        <h3 class="cl-titre">Bilan des étapes</h3>
        <div class="grille-tab"><table><thead><tr><th>Étape</th><th>Statut</th><th>Version</th><th>Validée le</th><th>Fichiers</th></tr></thead><tbody>
          ${etapes.map((x) => `<tr><td><b>${esc(x.libelle)}</b></td><td><span class="tag ${x.e.statut === "valide" ? "ok" : ""}">${STATUTS[x.e.statut]}</span></td>
            <td>${x.e.version ? `v${x.e.version}` : "–"}</td><td>${x.e.valide_le ? heureFr(x.e.valide_le) : "–"}</td><td>${(x.e.fichiers || []).length || "–"}</td></tr>`).join("")}
        </tbody></table></div>
        <h3 class="cl-titre">Historique des fichiers générés <span class="aide" style="font-weight:400">${nbFichiers} fichier(s)</span></h3>
        <div class="cl-historique">${produits.map((x) => `<div class="cl-jour"><h4>${esc(x.libelle)} <span class="aide">· v${x.e.version || 1}${x.e.maj ? ` · ${heureFr(x.e.maj)}` : ""}</span></h4>
          ${x.e.fichiers.map((f) => `<div class="livrable"><div class="ico-fichier ${f.type}">${esc(f.type.toUpperCase())}</div>
            <div style="min-width:0"><div class="nom">${esc(f.nom)}</div><div class="fic">${esc(f.fichier)}</div></div>
            <div class="acts"><a class="btn btn-fantome btn-petit" title="Télécharger" href="/api/projets/${p.slug}/fichiers/${encodeURIComponent(f.fichier)}">${ico("download")}</a></div></div>`).join("")}</div>`).join("")
          || `<span class="aide">Aucun fichier généré pour l'instant.</span>`}</div>`}
      </div></div></div>`;
  document.querySelectorAll("[data-oc]").forEach((b) => (b.onclick = () => { S.ongletCloture = b.dataset.oc; panneauCloture(); }));
  placerCurseurOnglet();
  const prod = $("#produire-restitution");
  if (prod) prod.onclick = (ev) => occupe(ev.currentTarget, async () => {
    toast("Préparation des supports : présentation et infographie… (quelques secondes)");
    const r = await api("POST", `/api/projets/${p.slug}/restitution`);
    majProjet(r, "Supports de restitution prêts.");
  });
  const versRapport = $("#vers-rapport");
  if (versRapport) versRapport.onclick = () => aller("rapport");
  if ($("#boucler")) $("#boucler").onclick = async (ev) => {
    const btn = ev.currentTarget;
    if (!(await confirmer(c ? "Mettre à jour l'archive ?" : "Boucler l'étude ?",
      c ? `L'archive de **${p.fiche.theme}** sera refaite avec les fichiers actuels ; le bilan et l'historique seront actualisés. Elle reste à télécharger avec le bouton « Télécharger le dossier ».`
        : `Tous les fichiers de **${p.fiche.theme}** (livrables, versions validées, données) et son historique seront rassemblés dans une archive ZIP téléchargeable.`
          + (enCours.length ? ` ${enCours.length} étape(s) ne sont pas validées : elles seront archivées dans leur état actuel.` : ""),
      "OUI", "btn-primaire", "NON"))) return;
    await occupe(btn, async () => {
      const r = await api("POST", `/api/projets/${p.slug}/boucler`);
      majProjet(r, c ? "Archive mise à jour : bilan et historique actualisés." : "Étude bouclée : l'archive est prête à télécharger.");
      // seul le premier bouclage télécharge l'archive ; ensuite, le bouton « Télécharger le dossier » est à côté
      if (!c) telechargerArchive(p.slug);
    });
  };
  if ($("#dl-archive")) $("#dl-archive").onclick = (ev) => occupe(ev.currentTarget, () => telechargerArchive(p.slug));
  A.reveler($("#zone-etape"));
}

/** Charge une bibliothèque une seule fois (JSZip pour l'archive assemblée dans le navigateur). */
function chargerScript(url) {
  S.scripts = S.scripts || {};
  return (S.scripts[url] = S.scripts[url] || new Promise((ok, ko) => {
    const s = document.createElement("script");
    s.src = url; s.onload = ok; s.onerror = () => { delete S.scripts[url]; ko(new Error("Module de compression indisponible : vérifiez la connexion internet.")); };
    document.head.appendChild(s);
  }));
}

function enregistrerBlob(blob, nom) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = nom;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}

/** Archive de l'étude. Sur le PC, le serveur l'envoie telle quelle. En ligne, Vercel refuse les réponses de plus de 4,5 Mo :
 *  le navigateur télécharge alors les fichiers un par un et assemble lui-même le ZIP. */
async function telechargerArchive(slug) {
  if (!(S.params || {}).en_ligne) { window.location.href = `/api/projets/${slug}/archive`; return; }
  await chargerScript("https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js");
  const plan = await api("GET", `/api/projets/${slug}/archive/plan`);
  const zip = new window.JSZip(), manquants = [];
  let n = 0;
  for (const f of plan.fichiers) {
    toast(`Archive : ${++n} / ${plan.fichiers.length} fichiers…`);
    try {
      const r = await fetch(f.url, { credentials: "same-origin" });
      if (!r.ok) { let m = `erreur ${r.status}`; try { m = (await r.json()).erreur || m; } catch { /* réponse non JSON */ } throw new Error(m); }
      zip.file(f.zip, await r.blob());
    } catch (err) { manquants.push(`${f.zip} : ${err.message}`); }
  }
  zip.file("Historique.txt", plan.historique);
  if (manquants.length) zip.file("Fichiers_manquants.txt", "Fichiers non inclus dans cette archive :\n\n" + manquants.join("\n") + "\n");
  enregistrerBlob(await zip.generateAsync({ type: "blob", compression: "DEFLATE" }), plan.nom);
  toast(manquants.length ? `Archive téléchargée, sans ${manquants.length} fichier(s) : voir Fichiers_manquants.txt dans le ZIP.` : "Archive téléchargée.", manquants.length ? "erreur" : "succes");
}

/** Onglet Restitution : supports tirés du rapport d'analyse pour présenter les résultats. */
const SUPPORTS_RESTITUTION = [
  ["pptx", "Présentation des résultats", "Support de la réunion de restitution : messages clés, chiffres, résultats commentés, méthode et limites."],
  ["png", "Infographie", "Format portrait 1080 × 1350 pour LinkedIn, WhatsApp ou une newsletter."],
];
function ongletRestitution(p) {
  const rap = p.etapes.rapport;
  if (!(rap.data && rap.data.analyse)) {
    return `<div class="vide">${ico("sparkle")}<div>La restitution reprend les résultats du rapport d'analyse : générez-le d'abord.</div><br>
      <button class="btn btn-primaire" id="vers-rapport">${ico("play")} Aller au rapport d'analyse</button></div>`;
  }
  const r = p.restitution;
  const perime = r && r.rapport_maj !== rap.maj;
  const fichiers = (r && r.fichiers) || [];
  const lien = (f, voir) => `/api/projets/${p.slug}/fichiers/${encodeURIComponent(f.fichier)}${voir ? "?voir=1" : ""}`;
  const rapportDoc = (rap.fichiers || []).find((f) => f.type === "docx");
  const info = (k, nom, desc) => {
    const f = fichiers[k];
    return `<div class="livrable" style="align-items:center">
      <div class="ico-fichier ${SUPPORTS_RESTITUTION[k][0]}">${SUPPORTS_RESTITUTION[k][0].toUpperCase()}</div>
      <div style="min-width:0;flex:1"><div class="nom">${esc(nom)}</div><div class="aide" style="font-size:12.5px">${esc(desc)}</div>${f ? `<div class="fic">${esc(f.fichier)}</div>` : ""}</div>
      <div class="acts">${f ? `<a class="btn btn-petit" href="${lien(f)}">${ico("download")} Télécharger</a>` : `<span class="aide" style="font-size:12px">à produire</span>`}</div></div>`;
  };
  const infog = fichiers.find((f) => f.type === "png");
  return `
    <div class="cl-boucle">
      <div><h3 style="margin:0 0 6px">Restitution des résultats</h3>
        <p class="aide" style="margin:0">Des supports prêts à présenter et à diffuser, tirés du rapport d'analyse (messages clés, chiffres à retenir,
          résultats commentés${rap.data.analyse.indice_hc ? ", Indice H&C" : ""}) et aux couleurs de Datatym.</p>
        ${r ? `<p style="margin:10px 0 0">Produits le <b>${heureFr(r.date)}</b> d'après le rapport v${r.rapport_version}.</p>` : ""}
        ${perime ? `<p class="aide" style="margin:6px 0 0;color:var(--ambre)">${ico("alert")} Le rapport a changé depuis : mettez les supports à jour.</p>` : ""}
        ${rap.statut !== "valide" ? `<p class="aide" style="margin:6px 0 0">Le rapport n'est pas encore validé : les supports reprennent sa version actuelle.</p>` : ""}</div>
      <div class="cl-actions"><button class="btn btn-primaire" id="produire-restitution">${ico(r ? "refresh" : "sparkle")} ${r ? "Mettre à jour les supports" : "Produire les supports"}</button></div>
    </div>
    <div class="grille-2" style="align-items:start;gap:22px">
      <div><h3 class="cl-titre" style="margin-top:0">Supports</h3>
        ${SUPPORTS_RESTITUTION.map(([, nom, desc], k) => info(k, nom, desc)).join("")}
        ${rapportDoc ? `<div class="livrable" style="align-items:center"><div class="ico-fichier docx">DOCX</div>
          <div style="min-width:0;flex:1"><div class="nom">Rapport d'analyse complet</div><div class="aide" style="font-size:12.5px">À remettre avec la présentation.</div></div>
          <div class="acts"><a class="btn btn-petit" href="${lien(rapportDoc)}">${ico("download")} Télécharger</a></div></div>` : ""}</div>
      <div><h3 class="cl-titre" style="margin-top:0">Aperçu de l'infographie</h3>
        ${infog ? `<a href="${lien(infog, true)}" target="_blank" rel="noopener"><img src="${lien(infog, true)}&t=${encodeURIComponent(r.date)}" alt="Infographie"
          style="width:100%;max-width:360px;border-radius:12px;box-shadow:var(--ombre)"></a>` : `<div class="aide">L'aperçu apparaît une fois les supports produits.</div>`}</div>
    </div>`;
}

// ------------------------------------------------------------------ panneau d'étape
// étape → [onglet de l'agent, agent, ce qu'il fait]
const AGENT_ETAPE = {
  questionnaire: ["parametres", "questionnaire", "L'agent relit les questions et propose formulations, réponses et consignes"],
  echantillonnage: ["parametres", "echantillonnage", "L'agent propose les poids des pays, des profils et des secteurs, le rendement et les réserves"],
  collecte: ["apurement", "apurement", "L'agent nettoie la base : « Autre », collecteurs, doublons, valeurs inhabituelles, incohérences"],
};

function panneauEtape(cle) {
  const p = S.projet;
  const e = p.etapes[cle];
  const num = ORDRE.indexOf(cle);
  const st = e.statut;
  const onglets = ONGLETS[cle];
  if (!S.onglet || !onglets.some((o) => o[0] === S.onglet)) S.onglet = onglets[0][0];
  const genere = ["brouillon", "valide", "obsolete"].includes(st);
  let actions = "";
  if (st === "a_generer") actions = `<button class="btn btn-primaire" data-act="generer">${ico("play")} Générer</button>`;
  if (st === "obsolete") actions = `<button class="btn btn-primaire" data-act="generer">${ico("refresh")} Mettre à jour</button>`;
  if (st === "brouillon") actions = `<button class="btn btn-succes" data-act="valider">${ico("check")} Valider</button>`;
  // agent de l'étape : « Proposition » ouvre l'onglet de l'agent et le lance
  const ag = AGENT_ETAPE[cle];
  if (ag && agentActif() && (cle === "collecte" ? genere : st === "brouillon"))
    actions = `<button class="btn btn-agent" data-proposer="${ag[1]}" data-onglet-agent="${ag[0]}" title="${esc(ag[2])}">${ico("sparkle")} Proposition</button>` + actions;
  // repartir de zéro : rarement utile (« Mettre à jour » suit l'amont en gardant les retouches), placé en retrait
  if (st === "brouillon") actions = `<div class="actions-pile"><div class="actions">${actions}</div>
    <button class="lien-zero" data-act="regenerer" title="Reconstruire l'étape à partir de l'amont ; les retouches manuelles sont abandonnées">${ico("refresh")} Repartir de zéro</button></div>`;
  if (st === "valide") {
    // étape validée : on peut toujours passer à la suivante (la clôture après le rapport)
    const suiv = ORDRE[ORDRE.indexOf(cle) + 1];
    actions = `<button class="btn" data-act="rouvrir">${ico("unlock")} Rouvrir pour corriger</button>`
      + (suiv ? `<button class="btn btn-primaire" data-suivant="${suiv}">${suiv === "cloture" ? "Passer à la clôture" : `Étape suivante : ${esc(ETAPES_INFO[suiv].court)}`} ${ico("back").replace("<svg", '<svg style="transform:scaleX(-1)"')}</button>` : "");
  }
  const prec = ORDRE[num - 1];
  const redac = e.data && e.data.redaction;
  const large = genere && ["parametres", "redaction", "recrutement", "tableau", "rappels", "apurement", "pretest"].includes(S.onglet);
  const titre = `<div style="display:flex;align-items:center;gap:10px;margin-top:3px;flex-wrap:wrap"><h2>${esc(e.libelle)}</h2><span class="statut ${st}">${STATUTS[st]}</span>
    ${redac && IA_VISIBLE ? `<span class="tag ${redac === "ia" ? "ia" : ""}">${redac === "ia" ? "Rédigé avec Claude" : "Rédaction par règles"}</span>` : ""}</div>
    ${e.valide_le && st === "valide" ? `<div class="aide" style="font-size:12px;margin-top:2px">Validée le ${heureFr(e.valide_le)}</div>` : ""}`;
  $("#zone-etape").innerHTML = `
    <div class="panneau ${large ? "large" : ""}"><div class="carte carte-etape" id="carte-etape">
      ${enteteEtape(num, titre, actions)}
      ${genere ? `<div class="onglets">${onglets.map(([k, l, ic]) => `<button class="onglet ${S.onglet === k ? "actif" : ""}" data-o="${k}">${ico(ic)}${l}</button>`).join("")}<span class="onglet-curseur" id="onglet-curseur"></span></div>` : ""}
      <div id="contenu-etape" class="contenu-etape">${genere ? "" : introEtape(cle, st, prec)}</div>
    </div>${colonneDroite(genere ? e : null)}</div>`;
  document.querySelectorAll("[data-act]").forEach((b) => (b.onclick = () => agir(b, cle, b.dataset.act)));
  document.querySelectorAll("[data-suivant]").forEach((b) => (b.onclick = () => aller(b.dataset.suivant)));
  document.querySelectorAll("[data-proposer]").forEach((b) => (b.onclick = async () => {
    if (S.sale && !(await confirmer("Modifications non enregistrées", "Ouvrir la proposition de l'agent sans enregistrer ?", "Continuer", "btn-danger"))) return;
    S.sale = false; S.travail = null; S.condEd = null; S.docTravail = null;
    S.onglet = b.dataset.ongletAgent;
    S.lancerAgent = b.dataset.proposer;
    history.replaceState(null, "", `#/p/${p.slug}/${cle}/${S.onglet}`);
    panneauEtape(cle);
  }));
  document.querySelectorAll("[data-o]").forEach((b) => (b.onclick = async () => {
    if (S.sale && !(await confirmer("Modifications non enregistrées", "Changer d'onglet sans enregistrer ?", "Continuer", "btn-danger"))) return;
    S.sale = false; S.travail = null; S.condEd = null; S.docTravail = null;
    S.onglet = b.dataset.o;
    history.replaceState(null, "", `#/p/${p.slug}/${cle}/${S.onglet}`);
    panneauEtape(cle);
  }));
  placerCurseurOnglet();
  lierColonne();
  if (genere) contenuOnglet(cle);
  A.reveler($("#zone-etape"));
  suiviAuto(cle);
}

// sources de collecte d'une étude : plusieurs plateformes ou comptes, additionnés dans une même base
const TYPES_SOURCE = { kobo: ["KoboToolbox", "K", "kobo"], questionpro: ["QuestionPro", "QP", "qp"], fichier: ["Fichier", "", "fic"] };
const sourcesCollecte = (d) => (d && d.sources) || [];
function cleSourceConnue(s) {
  const p = S.params || {};
  return (p.cles_sources_definies || []).includes(`${S.projet.slug}/${s.id}`)
    || (s.type === "kobo" ? !!p.kobo_jeton_defini : s.type === "questionpro" ? !!p.questionpro_cle_definie : false);
}
const sourcesApi = (d) => sourcesCollecte(d).filter((s) => s.type !== "fichier");
const synchroAuto = (d) => !(d || {}).test && sourcesApi(d).some(cleSourceConnue);

/** Note de suivi : reprend les nouvelles soumissions toutes les 5 minutes, comme le tableau de bord de la collecte. */
function suiviAuto(cle) {
  clearInterval(S.minuterieSuivi);
  const c = S.projet.etapes.collecte;
  const d = c.data || {};
  const auto = synchroAuto(d);
  if (cle !== "suivi" || !auto || c.statut !== "valide" || !S.projet.etapes.suivi.data) return;
  const slug = S.projet.slug;
  const tirer = async () => {
    if (S.etape !== "suivi" || !S.projet || S.projet.slug !== slug) return clearInterval(S.minuterieSuivi);
    if (document.hidden || S.sale) return;
    try {
      const avant = S.projet.etapes.suivi.maj;
      const r = await api("POST", `/api/projets/${slug}/collecte/actualiser`);
      if (S.etape !== "suivi" || S.projet.slug !== slug) return;
      // le serveur ne refait la note que si les chiffres de la collecte ont changé
      if (r.etapes.suivi.maj !== avant) majProjet(r, "Nouvelles données de collecte : note de suivi mise à jour.");
      else S.projet = r;
    } catch (err) { /* nouvel essai au prochain passage */ }
  };
  if (Date.now() - Date.parse(c.maj || 0) > 5 * 60 * 1000) tirer();
  S.minuterieSuivi = setInterval(tirer, 5 * 60 * 1000);
}

function placerCurseurOnglet() {
  const c = $("#onglet-curseur"), a = document.querySelector(".onglet.actif");
  if (!c || !a) return;
  c.style.width = `${a.offsetWidth}px`;
  c.style.transform = `translateX(${a.offsetLeft}px)`;
}

function introEtape(cle, st, prec) {
  const info = ETAPES_INFO[cle];
  const p = S.projet;
  const bloque = st === "verrouille";
  return `<div class="carte-corps intro-etape">
    ${bloque ? `<div class="bandeau alerte">${ico("lock")}<div>Cette étape démarre après validation de l'étape « <b>${esc(p.etapes[prec] ? p.etapes[prec].libelle : "")}</b> ». <a href="#/p/${p.slug}/${prec}">Y aller</a></div></div>` : ""}
    <p class="intro-desc">${esc(info.desc)}</p>
    <div class="lib" style="margin:14px 0 10px">Ce qui sera produit</div>
    <div class="produits">${(info.produit || []).map((x, k) => `<div class="produit" data-reveal="haut" data-delai="${k * 80}">${ico("file")}<span>${esc(x)}</span></div>`).join("")}</div>
    ${!bloque ? `<div style="margin-top:24px"><button class="btn btn-primaire btn-l" data-act2="generer">${ico("play")} Générer maintenant</button></div>` : ""}
  </div>`;
}

/** Voile animé sur la carte de l'étape pendant une génération. */
function voileGeneration(cle) {
  const carte = $("#carte-etape");
  if (!carte) return { fin() {} };
  const msgs = MESSAGES_GEN[cle] || ["Génération en cours"];
  const v = document.createElement("div");
  v.className = "voile-gen";
  v.innerHTML = `<div class="vg-scan"></div><div class="vg-boite"><div class="vg-feuille"><i></i><i></i><i></i><i></i><i class="c"></i></div>
    <ul>${msgs.map((m, k) => `<li class="${k ? "" : "encours"}">${esc(m)}</li>`).join("")}</ul></div>`;
  carte.appendChild(v);
  let k = 0;
  const tic = setInterval(() => {
    if (k >= msgs.length - 1) return;
    k++;
    v.querySelectorAll("li").forEach((li, i) => { li.className = i < k ? "fait" : i === k ? "encours" : ""; });
  }, 900);
  return { fin() { clearInterval(tic); v.classList.add("sort"); setTimeout(() => v.remove(), 400); } };
}

function tamponValide(btn) {
  const r = btn.getBoundingClientRect();
  A.eclat(r.left + r.width / 2, r.top + r.height / 2);
  const carte = $("#carte-etape");
  if (!carte) return;
  const t = document.createElement("div");
  t.className = "tampon";
  t.innerHTML = `<span>Validé</span><small>Version archivée</small>`;
  carte.appendChild(t);
}

async function agir(btn, cle, act) {
  const p = S.projet;
  if (S.sale && !(await confirmer("Modifications non enregistrées", "Vos modifications en cours seront perdues. Continuer ?", "Continuer", "btn-danger"))) return;
  if (act === "regenerer" && !(await confirmer("Repartir de zéro ?", "L'étape est reconstruite à partir des étapes validées en amont : les retouches manuelles de cette étape sont remplacées. Pour améliorer ce qui existe sans rien perdre, utilisez plutôt « Proposition ».", "Repartir de zéro"))) return;
  if (act === "rouvrir") {
    const aval = ORDRE.slice(ORDRE.indexOf(cle) + 1).filter((c) => p.etapes[c] && ["valide", "brouillon"].includes(p.etapes[c].statut));
    if (!(await confirmer("Rouvrir l'étape ?", `L'étape repasse en brouillon (nouvelle version).${aval.length ? ` Les étapes suivantes déjà produites (${aval.length}) devront être mises à jour : vos rédactions manuelles y seront conservées.` : ""}`, "Rouvrir"))) return;
  }
  if (act === "valider" && cle === "questionnaire" && p.etapes.questionnaire.data.alerte_duree) {
    if (!(await confirmer("Durée supérieure à 15 minutes", "Le questionnaire dépasse la durée plafond. Valider quand même ?", "Valider"))) return;
  }
  const resteAFaire = cle === "questionnaire" ? (p.etapes.questionnaire.pretest_synthese || {}).a_traiter : 0;
  if (act === "valider" && resteAFaire && !(await confirmer("Pré-test : corrections en attente", `${resteAFaire > 1 ? `${resteAFaire} problèmes relevés au pré-test restent` : "Un problème relevé au pré-test reste"} à traiter. Valider ce questionnaire quand même ?`, "Valider quand même"))) return;
  const voile = ["generer", "regenerer"].includes(act) ? voileGeneration(cle) : null;
  await occupe(btn, async () => {
    try {
      const r = await api("POST", `/api/projets/${p.slug}/etapes/${cle}/${act}`);
      const msg = { generer: "Étape générée.", regenerer: "Étape régénérée.", valider: "Étape validée. Version archivée.", rouvrir: "Étape rouverte." }[act];
      S.projet = r;
      if (voile) voile.fin();
      if (act === "valider") {
        tamponValide(btn);
        toast(msg, "succes");
        chargerListe();
        const suiv = ORDRE[ORDRE.indexOf(cle) + 1];
        await new Promise((ok) => setTimeout(ok, 1100));
        if (suiv) return aller(suiv);
      }
      majProjet(r, msg);
    } catch (err) { if (voile) voile.fin(); throw err; }
  });
}

document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-act2]");
  if (b) agir(b, S.etape, b.dataset.act2);
});

function contenuOnglet(cle) {
  const z = $("#contenu-etape");
  const e = S.projet.etapes[cle];
  if (e.statut === "obsolete") z.insertAdjacentHTML("beforeend", `<div class="carte-corps" style="padding-bottom:0"><div class="bandeau alerte">${ico("alert")}<div>Une étape en amont a changé. Cliquez sur <b>Mettre à jour</b> pour reconstruire cette étape ; vos rédactions manuelles seront conservées.</div></div></div>`);
  const o = S.onglet;
  if (o === "apercu") return ongletApercu(z, e);
  if (o === "redaction") return ongletRedaction(z, cle, e);
  const f = {
    cadrage: editeurIndicateurs, questionnaire: o === "pretest" ? editeurPretest : editeurQuestions, echantillonnage: o === "recrutement" ? editeurRecrutement : editeurEchantillonnage,
    methodologie: editeurMethodo, suivi: o === "bilan" ? editeurBilan : editeurSuivi, rapport: editeurRapport, collecte: o === "import" ? ongletImport : o === "indicateurs" ? ongletIndicateurs : o === "rappels" ? ongletRappels : o === "apurement" ? ongletApurement : ongletTableau,
  }[cle];
  const div = document.createElement("div");
  z.appendChild(div);
  f(div, e, cle);
}

// ------------------------------------------------------------------ aperçu des documents
function ongletApercu(z, e) {
  const noms = Object.keys(e.docs || {});
  if (!noms.length) { z.innerHTML += `<div class="vide">Aucun document.</div>`; return; }
  if (!S.doc || !noms.includes(S.doc)) S.doc = noms[0];
  const libs = Object.fromEntries((e.fichiers || []).filter((f) => f.doc).map((f) => [f.doc, f.nom]));
  z.insertAdjacentHTML("beforeend", `${noms.length > 1 ? `<div class="choix-doc">${noms.map((n) => `<button class="btn btn-petit ${n === S.doc ? "actif" : ""}" data-doc="${n}">${esc(libs[n] || n)}</button>`).join("")}</div>` : ""}
    <div class="zone-apercu">${rendreModele(e.docs[S.doc], e.maj)}</div>`);
  z.querySelectorAll("[data-doc]").forEach((b) => (b.onclick = () => { S.doc = b.dataset.doc; panneauEtape(S.etape); }));
}

function rendreModele(m, maj) {
  const t = Date.parse(maj || "") || 0;
  let n = 0, g = 0;
  const blocs = (b) => {
    if (b.type === "p") return `<p class="${b.style || ""}">${b.style === "gras" ? "<b>" : ""}${md(b.texte)}${b.style === "gras" ? "</b>" : ""}</p>`;
    if (b.type === "liste") { const tag = b.numerotee ? "ol" : "ul"; return `<${tag}>${(b.items || []).map((i) => `<li>${md(i)}</li>`).join("")}</${tag}>`; }
    if (b.type === "tableau") return `${b.legende ? `<div class="leg">Tableau ${++n}. ${esc(b.legende)}</div>` : ""}<table><thead><tr>${b.colonnes.map((c) => `<th>${esc(c)}</th>`).join("")}</tr></thead><tbody>${b.lignes.map((l) => `<tr>${l.map((c) => `<td>${md(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
    if (b.type === "chiffres") return `<div class="kpis">${b.items.map((i) => `<div><b>${esc(i.valeur)}</b><span>${esc(i.libelle)}</span></div>`).join("")}</div>`;
    if (b.type === "image") return `<figure><img src="/media/${esc(b.chemin.replace(/\\/g, "/"))}?t=${t}" alt="">${b.legende ? `<figcaption>Graphique ${++g}. ${esc(b.legende)}</figcaption>` : ""}</figure>`;
    if (b.type === "titre") return `<h3 class="sous-titre">${esc(b.texte)}</h3>`;
    return "";
  };
  return `<div class="page ${m.paysage ? "paysage" : ""}">
    <div class="pg-entete"><div class="pg-logos"><img src="/static/logo_datatym.png" alt="Datatym"><img src="/static/logo_agiltym.png" alt="Agiltym"></div><span>${esc(m.en_tete)}</span></div>
    <div class="couv"><div class="st">${esc(m.surtitre)}</div><h1>${esc(m.titre)}</h1><div class="sous">${esc(m.sous_titre)}</div>
      <div class="meta">${(m.meta || []).map(esc).join("<br>")}</div></div>
    ${m.sommaire ? `<h2>Sommaire</h2><ul>${m.sections.filter((s) => s.titre && (s.niveau || 1) === 1).map((s) => `<li>${esc(s.titre)}</li>`).join("")}</ul>` : ""}
    ${m.sections.map((s) => `<div class="${s.source === "auto" ? "sec-auto" : ""}">${s.titre ? `<h${(s.niveau || 1) + 1}>${esc(s.titre)}</h${(s.niveau || 1) + 1}>` : ""}${s.blocs.map(blocs).join("")}</div>`).join("")}
  <div class="pg-pied">${esc(m.pied || "Document interne — Confidentiel")}</div>
  </div>`;
}

// ------------------------------------------------------------------ rédaction (édition libre du document)
function ongletRedaction(z, cle, e) {
  const noms = Object.keys(e.docs || {});
  if (!S.doc || !noms.includes(S.doc)) S.doc = noms[0];
  if (!S.docTravail) S.docTravail = clone(e.docs[S.doc]);
  const m = S.docTravail;
  const libs = Object.fromEntries((e.fichiers || []).filter((f) => f.doc).map((f) => [f.doc, f.nom]));
  const lectureSeule = e.statut === "valide";
  const blocEd = (b, si, bi) => {
    if (b.type === "p") return `<textarea class="saisie" data-s="${si}" data-b="${bi}" data-k="texte" rows="${Math.min(10, Math.max(2, Math.ceil((b.texte || "").length / 110)))}">${esc(b.texte)}</textarea>`;
    if (b.type === "liste") return `<div><div class="aide" style="font-size:11.5px;margin-bottom:3px">Liste à puces — un élément par ligne</div><textarea class="saisie" data-s="${si}" data-b="${bi}" data-k="items" rows="${Math.max(3, (b.items || []).length + 1)}">${esc((b.items || []).join("\n"))}</textarea></div>`;
    if (b.type === "tableau") return `<div class="grille-tab"><table><thead><tr>${b.colonnes.map((c, ci) => `<th><input class="saisie petite" data-s="${si}" data-b="${bi}" data-col="${ci}" value="${esc(c)}"></th>`).join("")}</tr></thead>
      <tbody>${b.lignes.map((l, li) => `<tr>${l.map((c, ci) => `<td><textarea class="saisie petite" rows="1" data-s="${si}" data-b="${bi}" data-l="${li}" data-c="${ci}">${esc(c)}</textarea></td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
    if (b.type === "image") return `<div class="aide">${ico("chart")} Graphique : ${esc(b.legende)}</div>`;
    if (b.type === "chiffres") return `<div class="aide">Chiffres clés : ${b.items.map((i) => esc(i.valeur + " " + i.libelle)).join(" · ")}</div>`;
    if (b.type === "titre") return `<input class="saisie petite" style="font-weight:700" data-s="${si}" data-b="${bi}" data-k="texte" value="${esc(b.texte)}" title="Sous-titre">`;
    return "";
  };
  z.insertAdjacentHTML("beforeend", `
    ${noms.length > 1 ? `<div class="choix-doc">${noms.map((n) => `<button class="btn btn-petit ${n === S.doc ? "actif" : ""}" data-doc="${n}">${esc(libs[n] || n)}</button>`).join("")}</div>` : ""}
    <div class="carte-corps">
      <div class="bandeau info">${ico("info")}<div>Les sections <b>rédigées</b> sont librement modifiables et conservées lors des mises à jour. Les sections <b>calculées</b> sont reconstruites à partir des paramètres : modifiez-les dans l'onglet de paramétrage ou, pour une retouche finale, dans le fichier Word.</div></div>
      ${lectureSeule ? `<div class="bandeau alerte">${ico("lock")}<div>Étape validée : rouvrez-la pour modifier le document.</div></div>` : ""}
      ${!lectureSeule && ["cadrage", "methodologie"].includes(cle) ? `<div class="reprise-note">
        <div><b>Reprendre les sections d'une note Word</b><span class="aide">Les parties de même intitulé (${cle === "cadrage" ? "principes, livrables, gouvernance, planning, budget, cadre éthique, risques, décisions" : "population, échantillonnage, collecte, précision, pondération, indicateurs, contrôle qualité, protection des données, limites"}) remplacent le texte par défaut ; les tableaux calculés restent joints.</span></div>
        <label class="btn btn-petit">${ico("file")} Choisir un document<input type="file" id="reprise-doc" accept=".docx" hidden></label></div>` : ""}
      <div class="grille-2" style="margin-bottom:16px">
        <div class="champ"><label>Titre</label><input class="saisie" data-ent="titre" value="${esc(m.titre)}"></div>
        <div class="champ"><label>Sous-titre</label><input class="saisie" data-ent="sous_titre" value="${esc(m.sous_titre)}"></div>
      </div>
      ${m.sections.map((s, si) => s.source === "auto" ? `
        <div class="editeur-sec auto"><header><span style="flex:1;font-weight:700;color:var(--encre)">${esc(s.titre || "(sans titre)")}</span><span class="tag auto">Calculée</span></header></div>` : `
        <div class="editeur-sec"><header><input class="saisie petite" data-s="${si}" data-titre="1" value="${esc(s.titre)}" placeholder="(sans titre)">
          ${s.manuel ? '<span class="tag manuel">Modifiée</span>' : '<span class="tag">Rédigée</span>'}
          <button class="btn btn-fantome btn-petit" data-ajout-p="${si}" title="Ajouter un paragraphe">${ico("plus")}</button></header>
          <div class="corps">${s.blocs.map((b, bi) => blocEd(b, si, bi)).join("")}</div></div>`).join("")}
      ${lectureSeule ? "" : `<div class="pied-form"><button class="btn" id="annuler-doc">Annuler</button><button class="btn btn-primaire" id="enr-doc">${ico("check")} Enregistrer le document</button></div>`}
    </div>`);
  if (lectureSeule) z.querySelectorAll("input,textarea").forEach((i) => (i.disabled = true));
  z.querySelectorAll("[data-doc]").forEach((b) => (b.onclick = () => { S.doc = b.dataset.doc; S.docTravail = null; panneauEtape(cle); }));
  z.oninput = (ev) => {
    const t = ev.target;
    S.sale = true;
    if (t.dataset.ent) { m[t.dataset.ent] = t.value; return; }
    const s = m.sections[+t.dataset.s];
    if (!s) return;
    if (t.dataset.titre) { s.titre = t.value; return; }
    const b = s.blocs[+t.dataset.b];
    if (t.dataset.col !== undefined) b.colonnes[+t.dataset.col] = t.value;
    else if (t.dataset.l !== undefined) b.lignes[+t.dataset.l][+t.dataset.c] = t.value;
    else if (t.dataset.k === "items") b.items = t.value.split("\n");
    else b[t.dataset.k] = t.value;
  };
  const reprise = z.querySelector("#reprise-doc");
  if (reprise) reprise.onchange = async () => {
    const f = reprise.files[0];
    if (!f) return;
    const form = new FormData();
    form.append("document", f);
    try {
      const r = await api("POST", `/api/projets/${S.projet.slug}/etapes/${cle}/sections`, undefined, form);
      S.docTravail = null; S.sale = false;
      majProjet(r, `Sections reprises de « ${f.name} ».`);
    } catch (err) { toast(err.message, "erreur"); }
  };
  z.querySelectorAll("[data-ajout-p]").forEach((b) => (b.onclick = () => {
    m.sections[+b.dataset.ajoutP].blocs.push({ type: "p", texte: "", style: "normal" });
    S.sale = true;
    rafraichirOnglet(cle);
  }));
  const a = $("#annuler-doc");
  if (a) a.onclick = () => { S.docTravail = null; S.sale = false; panneauEtape(cle); };
  const enr = $("#enr-doc");
  if (enr) enr.onclick = () => occupe(enr, async () => {
    m.sections.forEach((s) => s.blocs.forEach((b) => { if (b.type === "liste") b.items = (b.items || []).filter((x) => x.trim()); }));
    const r = await api("PUT", `/api/projets/${S.projet.slug}/etapes/${cle}/docs/${S.doc}`, m);
    S.onglet = "apercu";
    majProjet(r, "Document enregistré, fichiers Word régénérés.");
  });
}

function rafraichirOnglet(cle) {
  const z = $("#contenu-etape");
  z.innerHTML = "";
  contenuOnglet(cle);
}

function piedEnregistrer(z, cle, construire, libelle = "Enregistrer et mettre à jour les documents") {
  const e = S.projet.etapes[cle];
  if (e.statut === "valide") {
    z.querySelectorAll("input,textarea,select,button.btn-ed").forEach((i) => (i.disabled = true));
    z.insertAdjacentHTML("afterbegin", `<div class="bandeau alerte">${ico("lock")}<div>Étape validée : rouvrez-la pour modifier ces paramètres.</div></div>`);
    return;
  }
  z.insertAdjacentHTML("beforeend", `<div class="pied-form"><button class="btn" data-annuler>Annuler</button><button class="btn btn-primaire" data-enr>${ico("check")} ${esc(libelle)}</button></div>`);
  z.querySelector("[data-annuler]").onclick = () => { S.travail = null; S.condEd = null; S.sale = false; rafraichirOnglet(cle); };
  z.querySelector("[data-enr]").onclick = (ev) => occupe(ev.currentTarget, async () => {
    const r = await api("PUT", `/api/projets/${S.projet.slug}/etapes/${cle}/data`, construire());
    majProjet(r, "Paramètres enregistrés, documents mis à jour.");
  });
}

// ------------------------------------------------------------------ éditeur : indicateurs (cadrage)
const TYPES_IND = { jugement: "Jugement", evolution: "Évolution passée", perspective: "Perspective", satisfaction: "Satisfaction 1–5", intention: "Intention", multiple: "Choix multiple", unique: "Choix unique", numerique: "Numérique" };
const NIVEAUX = { tous: "Tous les profils", direction: "Direction", operationnel: "Opérationnel" };

// effectif de chaque profil selon son poids (plus fort reste, comme le serveur) : somme = taille de l'échantillon
function effectifsProfils(z, profils) {
  const n = Number((S.projet && S.projet.fiche && S.projet.fiche.taille) || 0);
  const poids = profils.map((p) => (Number(p.poids) > 0 ? Number(p.poids) : 1));
  const s = poids.reduce((a, b) => a + b, 0);
  const bruts = poids.map((w) => (n * w) / s);
  const eff = bruts.map(Math.floor);
  let reste = n - eff.reduce((a, b) => a + b, 0);
  bruts.map((b, k) => [b - Math.floor(b), k]).sort((a, b) => b[0] - a[0]).forEach(([, k]) => { if (reste > 0) { eff[k]++; reste--; } });
  profils.forEach((p, k) => {
    const c = z.querySelector(`[data-pr-eff="${k}"]`);
    if (c) c.textContent = `${eff[k].toLocaleString("fr-FR")} (${Math.round((100 * poids[k]) / s)} %)`;
  });
}

function editeurIndicateurs(z, e) {
  if (!S.travail) S.travail = clone({ indicateurs: e.data.indicateurs, profils: e.data.profils });
  const W = S.travail;
  const blocs = [...new Set(W.indicateurs.filter((i) => i.type !== "indice").map((i) => i.bloc))];
  const soldes = W.indicateurs.filter((i) => ["jugement", "evolution", "perspective", "satisfaction"].includes(i.type));
  const indice = W.indicateurs.find((i) => i.type === "indice");
  z.className = "carte-corps";
  z.innerHTML = `
    <div class="bandeau info">${ico("info")}<div>Les indicateurs sont la base de tous les livrables. <b>Désactiver un indicateur le retire du questionnaire et du dictionnaire</b> à la prochaine mise à jour de ces étapes.</div></div>
    <div class="lib" style="margin-bottom:8px">Profils de la cible</div>
    <div class="grille-tab" style="margin-bottom:6px"><table><thead><tr><th>Profil</th><th>Code</th><th>Niveau (détermine les questions reçues)</th><th>Poids dans l'échantillon</th><th>Effectif</th></tr></thead><tbody>
      ${W.profils.map((p, k) => `<tr><td><input class="saisie petite" data-pr="${k}" data-k="libelle" value="${esc(p.libelle)}"></td><td><code>${esc(p.code)}</code></td>
        <td><select class="saisie petite" data-pr="${k}" data-k="niveau"><option value="direction" ${p.niveau === "direction" ? "selected" : ""}>Direction</option><option value="operationnel" ${p.niveau === "operationnel" ? "selected" : ""}>Opérationnel</option></select></td>
        <td><input class="saisie petite" style="width:90px" type="number" min="0" step="any" data-pr="${k}" data-k="poids" value="${esc(p.poids ?? 1)}"></td>
        <td class="eff-profil" data-pr-eff="${k}"></td></tr>`).join("")}
    </tbody></table></div>
    <p class="aide" style="margin:0 0 20px">Le poids fixe la part de chaque profil : 70, 20 et 10 donnent 70 %, 20 % et 10 % de l'échantillon. Repris par l'étape Échantillonnage pour les quotas.</p>
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px"><div class="lib">Indicateurs recherchés</div>
      <button class="btn btn-petit btn-ed" id="aj-ind">${ico("plus")} Ajouter un indicateur</button></div>
    <datalist id="dl-blocs">${blocs.map((b) => `<option value="${esc(b)}">`).join("")}</datalist>
    <div class="grille-tab"><table><thead><tr><th></th><th>Code</th><th>Indicateur</th><th>Type</th><th>Bloc</th><th>Profils</th><th>Formulation de la question / options</th></tr></thead><tbody>
    ${W.indicateurs.map((ind, k) => ind.type === "indice" ? `
      <tr class="${ind.actif === false ? "inactif" : ""}"><td><input type="checkbox" data-i="${k}" data-k="actif" ${ind.actif !== false ? "checked" : ""}></td><td><b>${esc(ind.id)}</b></td>
        <td><input class="saisie petite" data-i="${k}" data-k="libelle" value="${esc(ind.libelle)}" style="min-width:180px"></td><td><span class="tag">Indice 0–100</span></td><td>Synthèse</td><td>Tous</td>
        <td><div class="aide" style="font-size:11.5px;margin-bottom:4px">Composantes de l'indice :</div>${soldes.filter((s) => s.actif !== false).map((s) => `<label class="bascule" style="display:flex;font-size:12px"><input type="checkbox" data-comp="${esc(s.id)}" ${(ind.composantes || []).includes(s.id) ? "checked" : ""}> ${esc(s.id)} ${esc(s.libelle)}</label>`).join("")}</td></tr>` : `
      <tr class="${ind.actif === false ? "inactif" : ""}"><td><input type="checkbox" title="Actif" data-i="${k}" data-k="actif" ${ind.actif !== false ? "checked" : ""}></td><td><b>${esc(ind.id)}</b></td>
        <td><textarea class="saisie petite" rows="2" data-i="${k}" data-k="libelle" style="min-width:190px">${esc(ind.libelle)}</textarea></td>
        <td><select class="saisie petite" data-i="${k}" data-k="type">${Object.entries(TYPES_IND).map(([v, l]) => `<option value="${v}" ${ind.type === v ? "selected" : ""}>${l}</option>`).join("")}</select></td>
        <td><input class="saisie petite" list="dl-blocs" data-i="${k}" data-k="bloc" value="${esc(ind.bloc)}" style="min-width:130px"></td>
        <td><select class="saisie petite" data-i="${k}" data-k="niveau">${Object.entries(NIVEAUX).map(([v, l]) => `<option value="${v}" ${(ind.niveau || "tous") === v ? "selected" : ""}>${l}</option>`).join("")}</select></td>
        <td style="min-width:300px">${["multiple", "unique"].includes(ind.type) ? `
          <input class="saisie petite" data-i="${k}" data-k="question" value="${esc(ind.question || "")}" placeholder="Question posée">
          <textarea class="saisie petite" style="margin-top:4px" rows="3" data-i="${k}" data-k="options" placeholder="Une option par ligne">${esc((ind.options || []).map((o) => (typeof o === "string" ? o : o.label)).join("\n"))}</textarea>` : `
          <input class="saisie petite" data-i="${k}" data-k="objet" value="${esc(ind.objet || "")}" placeholder="Objet mesuré, ex. le niveau d'activité de votre entreprise">
          <input class="saisie petite" style="margin-top:4px" data-i="${k}" data-k="question" value="${esc(ind.question || "")}" placeholder="Formulation libre (facultatif)">`}</td></tr>`).join("")}
    </tbody></table></div>`;
  effectifsProfils(z, W.profils);
  z.oninput = z.onchange = (ev) => {
    const t = ev.target;
    S.sale = true;
    if (t.dataset.pr !== undefined) {
      W.profils[+t.dataset.pr][t.dataset.k] = t.dataset.k === "poids" ? Number(t.value) : t.value;
      if (t.dataset.k === "poids") effectifsProfils(z, W.profils);
      return;
    }
    if (t.dataset.comp && indice) {
      const set = new Set(indice.composantes || []);
      t.checked ? set.add(t.dataset.comp) : set.delete(t.dataset.comp);
      indice.composantes = [...set];
      return;
    }
    if (t.dataset.i === undefined) return;
    const ind = W.indicateurs[+t.dataset.i];
    const k = t.dataset.k;
    if (k === "actif") { ind.actif = t.checked; t.closest("tr").classList.toggle("inactif", !t.checked); return; }
    if (k === "options") ind.options = t.value.split("\n").map((x) => x.trim()).filter(Boolean);
    else ind[k] = t.value;
    if (k === "type" && ev.type === "change") {
      if (["multiple", "unique"].includes(ind.type) && !ind.options) ind.options = ["Option 1", "Option 2"];
      ind.definition = "";
      rafraichirOnglet("cadrage");
    }
  };
  $("#aj-ind").onclick = () => {
    const max = Math.max(...W.indicateurs.map((i) => parseInt(i.id.slice(1)) || 0));
    W.indicateurs.push({ id: `I${String(max + 1).padStart(2, "0")}`, libelle: "Nouvel indicateur", type: "jugement", objet: "", bloc: blocs[0] || "Résultats", niveau: "tous", actif: true, sens: "amelioration" });
    S.sale = true;
    rafraichirOnglet("cadrage");
  };
  piedEnregistrer(z, "cadrage", () => ({ indicateurs: W.indicateurs.map((i) => (i.type === "indice" ? i : { ...i, definition: i.definition || "" })), profils: W.profils }));
}

// ------------------------------------------------------------------ éditeur : questions
const TYPES_Q = { select_one: "Choix unique", select_multiple: "Choix multiple", text: "Texte libre", integer: "Nombre", email: "E-mail" };

function editeurQuestions(z, e) {
  const d = e.data;
  if (!S.travail) S.travail = clone({ sections: d.sections, consentement: d.consentement });
  const W = S.travail;
  const profils = d.profils;
  const libP = Object.fromEntries(profils.map((p) => [p.code, p.libelle]));
  const jauge = (titre, mins) => Object.entries(mins).map(([c, v]) => `<div class="jauge"><div class="t">${esc(titre)} · ${esc(libP[c] || c)}</div><div class="v">${nf(v, 1)} min</div>
    <div class="b"><i class="${v > 15 ? "trop" : ""}" style="width:${Math.min(100, (v / 15) * 100)}%"></i></div></div>`).join("");
  // sections modifiables : ni l'identification (première) ni la clôture (dernière)
  const libre = (si) => si > 0 && si < W.sections.length - 1;
  const calculable = (q) => ["select_one", "select_multiple", "integer"].includes(q.type);
  const problemesPretest = (S.projet.pretest || {}).problemes || [];
  // conditions d'affichage « Posée si » : clauses reliées par « ou », chacune [id de la question, codes retenus, sauf]
  const toutes = W.sections.flatMap((s) => s.ids);
  const parId = Object.fromEntries(toutes.map((x) => [x.id, x]));
  const aChoix = (x) => ["select_one", "select_multiple"].includes(x.type) && (x.modalites || []).length;
  const nomQ = (x) => (x.num && x.num !== "…" ? x.num : "question ajoutée");
  const texteClause = ([id, vals, sauf]) => {
    const src = parId[id];
    if (!src) return "";
    const libs = Object.fromEntries((src.modalites || []).map((m) => [m.code, m.label]));
    const op = src.type === "select_multiple" ? (sauf ? "ne contient pas" : "contient") : (sauf ? "≠" : "=");
    return `${nomQ(src)} ${op} ${vals.map((v) => libs[v] || v).join(" ou ")}`;
  };
  const texteConditions = (conds) => (conds || []).map(texteClause).filter(Boolean).join(" ou ");
  const blocCondition = (si, qi, q) => {
    const cle = `${si}:${qi}`;
    const conds = q.conditions || [];
    if (!(S.condEd && S.condEd.cle === cle)) {
      // condition d'origine d'un formulaire fourni, tant qu'elle n'a pas été remplacée
      const resume = conds.length ? `Posée si ${esc(texteConditions(conds))}` : (q.xls || {}).relevant && !q.conditions_modifiees ? esc(q.condition || "Condition du formulaire") : "Posée sans condition";
      return `<div class="meta-q cond-q">${ico("info")}<span>${resume}</span>
        <button class="btn btn-petit btn-fantome btn-ed" data-cond="${cle}">${conds.length ? "Modifier la condition" : "Ajouter une condition"}</button></div>`;
    }
    const avant = toutes.slice(0, toutes.indexOf(q)).filter(aChoix);
    const B = S.condEd.brouillon;
    return `<div class="cond-ed">
      <div class="lib">Posée si… <span class="aide">(plusieurs règles : il suffit qu'une seule soit remplie)</span></div>
      ${B.map(([id, vals, sauf], k) => {
        const src = parId[id];
        const multi = src && src.type === "select_multiple";
        return `<div class="cond-ligne">
          <select class="saisie petite" data-ce-q="${k}">${avant.map((x) => `<option value="${esc(x.id)}" ${x.id === id ? "selected" : ""}>${esc(nomQ(x))} · ${esc(x.texte.slice(0, 70))}</option>`).join("")}</select>
          <select class="saisie petite" data-ce-op="${k}" style="width:auto"><option value="0" ${!sauf ? "selected" : ""}>${multi ? "contient" : "est"}</option><option value="1" ${sauf ? "selected" : ""}>${multi ? "ne contient pas" : "n'est pas"}</option></select>
          <div class="cond-vals">${(src ? src.modalites : []).map((m) => `<label class="bascule"><input type="checkbox" data-ce-v="${k}" value="${esc(m.code)}" ${vals.includes(m.code) ? "checked" : ""}> ${esc(m.label)}</label>`).join("")}</div>
          <button class="btn btn-petit btn-fantome btn-danger btn-ed" data-ce-suppr="${k}" title="Retirer cette règle">${ico("trash")}</button></div>`;
      }).join("")}
      ${avant.length ? `<button class="btn btn-petit btn-fantome btn-ed" data-ce-ajout>${ico("plus")} ${B.length ? "Ou une autre règle" : "Ajouter une règle"}</button>`
        : `<p class="aide">Aucune question à choix ne précède celle-ci : elle ne peut pas dépendre d'une réponse.</p>`}
      <div class="cond-pied"><button class="btn btn-petit btn-ed" data-ce-annuler>Annuler</button>
        <button class="btn btn-petit btn-primaire btn-ed" data-ce-ok>${ico("check")} Appliquer</button></div></div>`;
  };
  const xls = d.xlsform;
  const refs = d.xlsform_refs || {};
  // particularités d'une question tirée d'un formulaire XLSForm fourni (lecture seule : elles viennent du script)
  const marquesXls = (q) => {
    if (!q.var_source) return "";
    const x = q.xls || {};
    const parPays = (q.modalites || []).some((m) => m.pays);
    const tags = [
      parPays ? `<span class="tag" title="Les réponses proposées dépendent du pays du répondant">${ico("map")} liste par pays · ${(q.modalites || []).length} réponses</span>` : "",
      x.choice_filter ? `<span class="tag" title="${esc(x.choice_filter)}">réponses filtrées</span>` : "",
      x.constraint ? `<span class="tag" title="${esc(x.constraint)}">contrôle : ${esc(x.constraint_message || "contrainte")}</span>` : "",
      x.appearance ? `<span class="tag" title="Affichage dans Kobo">${esc(x.appearance)}</span>` : "",
      (refs[q.var] || []).length ? `<span class="tag manuel" title="Le script s'en sert dans : ${esc(refs[q.var].join(", "))}">utilisée par ${refs[q.var].length} calcul(s) ou condition(s)</span>` : "",
    ].filter(Boolean).join("");
    return tags ? `<div class="meta-q">${tags}</div>` : "";
  };
  z.className = "carte-corps";
  z.innerHTML = `
    ${xls ? `<div class="bandeau info">${ico("file")}<div><b>Questionnaire tiré du formulaire « ${esc((xls.settings || {}).form_title || "XLSForm")} »</b> : noms, codes, listes par pays, conditions, calculs et indices du script sont conservés.
      Le formulaire Kobo rendu reprend ce script avec vos modifications, et un nouveau numéro de version à chaque export.
      ${(d.questions_maintenues || []).length ? `<br><b>Gardées dans le formulaire Kobo</b> malgré leur retrait, car le script s'en sert : ${esc(d.questions_maintenues.join(", "))}.` : ""}</div></div>` : ""}
    ${e.statut !== "valide" ? `<div class="reprise-note"><div><b>${xls ? "Remplacer par un autre formulaire XLSForm" : "Importer un formulaire XLSForm (Kobo)"}</b><span class="aide">Le script conçu dans Kobo devient la source du questionnaire : indicateurs et profils sont repris de ses questions, la note de cadrage est mise à jour.</span></div>
      <label class="btn btn-petit">${ico("upload")} Choisir le fichier<input type="file" id="imp-xlsform" accept=".xlsx,.xls" hidden></label></div>` : ""}
    ${e.statut !== "valide" ? blocAgent("questionnaire", "Agent du questionnaire", "Relit les questions au regard des indicateurs, des profils et des règles de rédaction ; propose formulations, réponses et consignes.", "Faire relire") : ""}
    ${e.collecte_commencee ? `<div class="bandeau alerte">${ico("lock")}<div><b>La collecte a commencé.</b> Les réponses reçues sont rangées par variable : vous pouvez ajouter des questions en fin de section, mais pas déplacer ni retirer celles qui existent.</div></div>` : ""}
    ${d.alerte_duree ? `<div class="bandeau alerte">${ico("alert")}<div>Le questionnaire dépasse le plafond de 15 minutes pour au moins un profil. Retirez des questions ou rendez-les facultatives.</div></div>` : ""}
    ${(() => {
      const qs = W.sections.flatMap((s) => s.ids);
      const ind = qs.filter((q) => q.indicateur).length;
      return `<p class="aide" style="margin:0 0 12px">${qs.length} questions : <b>${ind} alimentent un indicateur</b>, ${qs.length - ind} servent à l'identification (quotas, lecture par profil) et à la clôture. Une question qui ne nourrit ni un indicateur ni un quota allonge l'entretien sans rien apporter au rapport.</p>`;
    })()}
    <div class="lib" style="margin-bottom:8px">Durée de remplissage estimée (plafond : 15 minutes)</div>
    <div class="jauges" style="margin-bottom:18px">${jauge("Terrain", d.duree_terrain)}${jauge("Digital", d.duree_digital)}</div>
    <div class="champ" style="margin-bottom:8px"><label>Message de consentement</label><textarea class="saisie" id="consent" rows="4">${esc(W.consentement)}</textarea></div>
    ${W.sections.map((s, si) => `
      <div class="sec-q"><h4><span>${esc(s.lettre)}</span>${libre(si) ? `<input class="saisie petite sec-titre" data-titre="${si}" value="${esc(s.titre)}" aria-label="Nom de la section">
          <button class="btn btn-fantome btn-petit btn-ed" data-sec-monte="${si}" title="Monter la section" ${libre(si - 1) ? "" : "disabled"}>↑</button>
          <button class="btn btn-fantome btn-petit btn-ed" data-sec-descend="${si}" title="Descendre la section" ${libre(si + 1) ? "" : "disabled"}>↓</button>
          ${s.ids.some((q) => q.fixe) ? "" : `<button class="btn btn-fantome btn-petit btn-danger btn-ed" data-sec-suppr="${si}" title="Supprimer la section">${ico("trash")}</button>`}` : esc(s.titre)}</h4>
        <div class="liste-q">${s.ids.map((q, qi) => `
          <div class="carte-q" data-var="${esc(q.var)}"><div class="num">${esc(q.num)}${libre(si) ? `<div class="q-fleches">
              <button class="btn-ed" data-q-monte="${si}:${qi}" title="Monter la question" ${qi > 0 || libre(si - 1) ? "" : "disabled"}>↑</button>
              <button class="btn-ed" data-q-descend="${si}:${qi}" title="Descendre la question" ${qi < s.ids.length - 1 || libre(si + 1) ? "" : "disabled"}>↓</button></div>` : ""}</div><div class="lignes">
            ${problemesPretest.map((pb, k) => (pb.var === q.var && pb.statut === "a_traiter" ? `<div class="q-pretest">${ico("alert")}<span><b>Pré-test : ${esc(PT_ACTIONS[pb.action] || "à revoir")}.</b> ${esc(pb.description)}</span>
              <button class="btn btn-petit btn-ed" data-pb-fait="${k}">${ico("check")} Marquer corrigé</button></div>` : "")).join("")}
            <input class="saisie" data-s="${si}" data-q="${qi}" data-k="texte" value="${esc(q.texte)}" style="font-weight:600">
            <div class="meta-q"><code>${esc(q.var)}</code>
              ${q.indicateur ? `<span class="tag">Indicateur ${esc(q.indicateur)}</span>` : q.ajoutee ? '<span class="tag manuel">Ajoutée</span>' : '<span class="tag">Identification</span>'}
              ${q.modifiee ? '<span class="tag manuel">Modifiée</span>' : ""}
              <select class="saisie petite" style="width:auto" data-s="${si}" data-q="${qi}" data-k="type">${Object.entries(TYPES_Q).map(([v, l]) => `<option value="${v}" ${q.type === v ? "selected" : ""}>${l}</option>`).join("")}</select>
              <label class="bascule"><input type="checkbox" data-s="${si}" data-q="${qi}" data-k="obligatoire" ${q.obligatoire !== false ? "checked" : ""}> Obligatoire</label>
              ${q.ajoutee || (q.indicateur && /^q_I/.test(q.id) && S.projet.etapes.cadrage.data.indicateurs.some((i) => i.id === q.indicateur && i.ajoute_questionnaire))
                ? (calculable(q) ? `<label class="bascule" title="Crée un indicateur : la question est calculée et commentée dans le rapport"><input type="checkbox" data-rapport="${si}:${qi}" ${q.indicateur ? (q.dans_rapport === false ? "" : "checked") : q.dans_rapport ? "checked" : ""}> Inclure dans le rapport</label>`
                  : `<span class="aide" style="font-size:11.5px">Texte collecté, non calculé dans le rapport</span>`) : ""}
              ${q.fixe ? "" : `<button class="btn btn-fantome btn-petit btn-danger btn-ed" data-suppr="${si}:${qi}" title="Supprimer la question">${ico("trash")}</button>`}
            </div>
            ${["select_one", "select_multiple"].includes(q.type) ? `<textarea class="saisie petite" rows="${Math.min(9, (q.modalites || []).length + 1)}" data-s="${si}" data-q="${qi}" data-k="modalites" title="code = libellé, une modalité par ligne">${esc((q.modalites || []).map((m) => `${m.code} = ${m.label}`).join("\n"))}</textarea>` : ""}
            <input class="saisie petite" data-s="${si}" data-q="${qi}" data-k="consigne" value="${esc(q.consigne || "")}" placeholder="Consigne pour l'enquêteur (facultatif)">
            ${!q.fixe ? `<div class="meta-q">Posée à : ${profils.map((p) => `<label class="bascule"><input type="checkbox" data-s="${si}" data-q="${qi}" data-prof="${p.code}" ${!q.profils || q.profils.includes(p.code) ? "checked" : ""}> ${esc(p.libelle)}</label>`).join("")}</div>` : ""}
            ${marquesXls(q)}
            ${q.fixe ? (q.condition ? `<div class="meta-q"><span>${ico("info")} ${esc(q.condition)}</span></div>` : "") : blocCondition(si, qi, q)}
            ${libre(si) && !e.collecte_commencee ? `<div class="q-actions">
              <button class="btn btn-petit btn-fantome btn-ed" data-ajq-sous="${si}:${qi}">${ico("plus")} Insérer une question en dessous</button>
              <button class="btn btn-petit btn-fantome btn-ed" data-dup="${si}:${qi}" title="Copie modifiable, placée juste en dessous">${ico("file")} Dupliquer</button></div>` : ""}
          </div></div>`).join("")}
        </div>
        ${libre(si) ? `<button class="btn btn-petit btn-fantome btn-ed" style="margin-top:8px" data-ajq="${si}">${ico("plus")} Ajouter une question dans « ${esc(s.titre)} »</button>` : ""}
      </div>
      ${si === W.sections.length - 2 ? `<button class="btn btn-petit btn-ed" style="margin-top:16px" id="aj-section">${ico("plus")} Ajouter une section</button>` : ""}`).join("")}`;
  z.oninput = z.onchange = (ev) => {
    const t = ev.target;
    S.sale = true;
    if (t.id === "consent") { W.consentement = t.value; W.consentModifie = true; return; }
    if (t.dataset.titre !== undefined) { W.sections[+t.dataset.titre].titre = t.value; return; }
    if (t.dataset.rapport) {
      const [si, qi] = t.dataset.rapport.split(":").map(Number);
      W.sections[si].ids[qi].dans_rapport = t.checked;
      return;
    }
    if (t.dataset.s === undefined) return;
    const q = W.sections[+t.dataset.s].ids[+t.dataset.q];
    q.modifiee = true;
    if (t.dataset.prof) {
      let set = new Set(q.profils || profils.map((p) => p.code));
      t.checked ? set.add(t.dataset.prof) : set.delete(t.dataset.prof);
      q.profils = set.size === profils.length ? null : [...set];
      return;
    }
    const k = t.dataset.k;
    if (k === "obligatoire") q.obligatoire = t.checked;
    else if (k === "modalites") q.modalites = t.value.split("\n").filter((l) => l.trim()).map((l) => {
      const [code, ...lab] = l.split("=");
      return lab.length ? { code: code.trim().toLowerCase().replace(/[^a-z0-9_]/g, "_"), label: lab.join("=").trim() } : { code: l.trim().toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "_").slice(0, 18), label: l.trim() };
    });
    else q[k] = t.value;
    if (k === "type" && ev.type === "change" && ["select_one", "select_multiple"].includes(q.type) && !(q.modalites || []).length) q.modalites = [{ code: "oui", label: "Oui" }, { code: "non", label: "Non" }];
    if (k === "type" && ev.type === "change") rafraichirOnglet("questionnaire");
  };
  // après chaque changement de structure : la page reste à la même hauteur
  const revoir = () => {
    const y = window.scrollY;
    rafraichirOnglet("questionnaire");
    window.scrollTo(0, y);
  };
  const redessiner = () => {
    S.sale = true;
    S.condEd = null;  // la structure change : l'éditeur de condition ouvert se referme
    revoir();
  };
  const nouvelleQuestion = (titre) => ({ id: `aj_${Date.now()}_${Math.floor(Math.random() * 1000)}`, texte: "Nouvelle question", type: "select_one",
    modalites: [{ code: "oui", label: "Oui" }, { code: "non", label: "Non" }], ajoutee: true, modifiee: true, dans_rapport: true,
    bloc: titre, obligatoire: true, profils: null, consigne: "", num: "…", var: "…" });
  // questions dont l'affichage dépend d'une de celles qu'on retire
  const dependantes = (ids) => W.sections.flatMap((s) => s.ids).filter((q) => !ids.includes(q.id)
    && ((q.conditions || []).some((c) => ids.includes(c[0])) || (q.condition_sur && ids.includes(q.condition_sur[0]))));
  const avertissement = (qs) => {
    const inds = qs.filter((q) => q.indicateur).map((q) => q.indicateur);
    const dep = dependantes(qs.map((q) => q.id));
    const utilisees = qs.filter((q) => (refs[q.var] || []).length);
    return [inds.length ? `L'indicateur ${inds.join(", ")} sera désactivé dans la note de cadrage et disparaîtra du rapport.` : "",
      dep.length ? `Le filtre de ${dep.map((q) => q.num).join(", ")} sera retiré : ces questions seront posées à tous les répondants.` : "",
      utilisees.length ? `Le script se sert de ${utilisees.map((q) => q.num).join(", ")} (${utilisees.flatMap((q) => refs[q.var]).slice(0, 6).join(", ")}) : elles restent dans le formulaire Kobo pour ne pas le casser.` : ""].filter(Boolean).join(" ");
  };
  const impXls = z.querySelector("#imp-xlsform");
  if (impXls) impXls.onchange = async () => {
    const f = impXls.files[0];
    if (!f) return;
    if (!(await confirmer("Reprendre le questionnaire de ce formulaire ?", `« ${f.name} » devient la source du questionnaire : indicateurs et profils de la note de cadrage sont remplacés par ceux du script, et les étapes suivantes passent « à mettre à jour ».`, "Importer"))) return;
    const form = new FormData();
    form.append("formulaire", f);
    try {
      const r = await api("POST", `/api/projets/${S.projet.slug}/questionnaire/xlsform`, undefined, form);
      S.travail = null; S.condEd = null; S.sale = false;
      majProjet(r, `Questionnaire repris de « ${f.name} ».`);
    } catch (err) { toast(err.message, "erreur"); }
  };
  z.querySelectorAll("[data-ajq]").forEach((b) => (b.onclick = () => {
    const s = W.sections[+b.dataset.ajq];
    s.ids.push(nouvelleQuestion(s.titre));
    redessiner();
  }));
  // nouvelle question placée juste sous une autre
  z.querySelectorAll("[data-ajq-sous]").forEach((b) => (b.onclick = () => {
    const [si, qi] = b.dataset.ajqSous.split(":").map(Number);
    W.sections[si].ids.splice(qi + 1, 0, nouvelleQuestion(W.sections[si].titre));
    redessiner();
  }));
  // copie modifiable d'une question (formulation, réponses, condition, profils), placée juste en dessous
  z.querySelectorAll("[data-dup]").forEach((b) => (b.onclick = () => {
    const [si, qi] = b.dataset.dup.split(":").map(Number);
    const src = W.sections[si].ids[qi];
    const copie = { ...clone(src), id: `aj_${Date.now()}_${Math.floor(Math.random() * 1000)}`, ajoutee: true, modifiee: true, fixe: false,
      indicateur: null, dans_rapport: calculable(src), bloc: W.sections[si].titre, texte: `${src.texte} (copie)`, num: "…", var: "…" };
    W.sections[si].ids.splice(qi + 1, 0, copie);
    redessiner();
  }));
  // éditeur de condition
  const brouillon = () => S.condEd.brouillon;
  const carteDe = (cle) => { const [si, qi] = cle.split(":").map(Number); return W.sections[si].ids[qi]; };
  z.querySelectorAll("[data-cond]").forEach((b) => (b.onclick = () => {
    S.condEd = { cle: b.dataset.cond, brouillon: clone(carteDe(b.dataset.cond).conditions || []) };
    if (!S.condEd.brouillon.length) {
      const q = carteDe(b.dataset.cond);
      const avant = toutes.slice(0, toutes.indexOf(q)).filter(aChoix);
      if (avant.length) S.condEd.brouillon.push([avant[avant.length - 1].id, [], false]);
    }
    revoir();
  }));
  z.querySelectorAll("[data-ce-q]").forEach((s) => (s.onchange = () => { brouillon()[+s.dataset.ceQ] = [s.value, [], false]; revoir(); }));
  z.querySelectorAll("[data-ce-op]").forEach((s) => (s.onchange = () => { brouillon()[+s.dataset.ceOp][2] = s.value === "1"; }));
  z.querySelectorAll("[data-ce-v]").forEach((c) => (c.onchange = () => {
    const cl = brouillon()[+c.dataset.ceV];
    cl[1] = c.checked ? [...new Set([...cl[1], c.value])] : cl[1].filter((v) => v !== c.value);
  }));
  z.querySelectorAll("[data-ce-suppr]").forEach((b) => (b.onclick = () => { brouillon().splice(+b.dataset.ceSuppr, 1); revoir(); }));
  const ceAjout = z.querySelector("[data-ce-ajout]");
  if (ceAjout) ceAjout.onclick = () => {
    const q = carteDe(S.condEd.cle);
    const avant = toutes.slice(0, toutes.indexOf(q)).filter(aChoix);
    brouillon().push([avant[avant.length - 1].id, [], false]);
    revoir();
  };
  const ceAnnuler = z.querySelector("[data-ce-annuler]");
  if (ceAnnuler) ceAnnuler.onclick = () => { S.condEd = null; revoir(); };
  const ceOk = z.querySelector("[data-ce-ok]");
  if (ceOk) ceOk.onclick = () => {
    const q = carteDe(S.condEd.cle);
    const regles = brouillon().filter((c) => c[1].length);
    if (brouillon().length && !regles.length) return toast("Cochez au moins une réponse, ou retirez la règle.", "erreur");
    q.conditions = regles;
    q.modifiee = true;
    q.conditions_modifiees = true;  // formulaire fourni : la condition d'origine est remplacée
    redessiner();
  };
  const ajS = z.querySelector("#aj-section");
  if (ajS) ajS.onclick = () => {
    const noms = new Set(W.sections.map((s) => s.titre));
    let titre = "Nouvelle section", k = 1;
    while (noms.has(titre)) titre = `Nouvelle section ${++k}`;
    W.sections.splice(W.sections.length - 1, 0, { lettre: "…", titre, ids: [nouvelleQuestion(titre)] });
    redessiner();
  };
  z.querySelectorAll("[data-suppr]").forEach((b) => (b.onclick = async () => {
    const [si, qi] = b.dataset.suppr.split(":").map(Number);
    const q = W.sections[si].ids[qi];
    const msg = avertissement([q]);
    if (msg && !(await confirmer("Supprimer cette question ?", `${msg} L'opération s'annule tant que vous n'avez pas enregistré.`, "Supprimer", "btn-danger"))) return;
    W.sections[si].ids.splice(qi, 1);
    redessiner();
  }));
  z.querySelectorAll("[data-sec-suppr]").forEach((b) => (b.onclick = async () => {
    const si = +b.dataset.secSuppr;
    const s = W.sections[si];
    if (s.ids.length && !(await confirmer(`Supprimer la section « ${s.titre} » ?`, `Ses ${s.ids.length} question(s) seront retirées. ${avertissement(s.ids)} L'opération s'annule tant que vous n'avez pas enregistré.`, "Supprimer", "btn-danger"))) return;
    W.sections.splice(si, 1);
    redessiner();
  }));
  const deplacerSection = (si, sens) => {
    const [s] = W.sections.splice(si, 1);
    W.sections.splice(si + sens, 0, s);
    redessiner();
  };
  z.querySelectorAll("[data-sec-monte]").forEach((b) => (b.onclick = () => deplacerSection(+b.dataset.secMonte, -1)));
  z.querySelectorAll("[data-sec-descend]").forEach((b) => (b.onclick = () => deplacerSection(+b.dataset.secDescend, 1)));
  // une question en bout de section passe dans la section voisine
  const deplacerQuestion = (si, qi, sens) => {
    const ids = W.sections[si].ids;
    const [q] = ids.splice(qi, 1);
    if (qi + sens >= 0 && qi + sens <= ids.length) ids.splice(qi + sens, 0, q);
    else if (sens < 0) W.sections[si - 1].ids.push(q);
    else W.sections[si + 1].ids.unshift(q);
    redessiner();
  };
  z.querySelectorAll("[data-q-monte]").forEach((b) => (b.onclick = () => { const [si, qi] = b.dataset.qMonte.split(":").map(Number); deplacerQuestion(si, qi, -1); }));
  z.querySelectorAll("[data-q-descend]").forEach((b) => (b.onclick = () => { const [si, qi] = b.dataset.qDescend.split(":").map(Number); deplacerQuestion(si, qi, 1); }));
  // problème du pré-test réglé : enregistré tout de suite, les modifications en cours restent à l'écran
  z.querySelectorAll("[data-pb-fait]").forEach((b) => (b.onclick = async () => {
    const pt = clone(S.projet.pretest);
    pt.problemes[+b.dataset.pbFait].statut = "corrige";
    try {
      S.projet = await api("PUT", `/api/projets/${S.projet.slug}/pretest`, pt);
      const y = window.scrollY;
      rafraichirOnglet("questionnaire");
      window.scrollTo(0, y);
      toast("Problème marqué comme corrigé.", "succes");
    } catch (err) { toast(err.message, "erreur"); }
  }));
  lierAgent(z, "questionnaire", rendreAgentQuestionnaire(z, e));
  piedEnregistrer(z, "questionnaire", () => {
    const corps = { sections: W.sections };
    if (W.consentModifie) corps.consentement = W.consentement;
    return corps;
  });
  // arrivée depuis un problème du pré-test : la question concernée est mise en avant
  if (S.focusVar) {
    const carte = [...z.querySelectorAll(".carte-q")].find((c) => c.dataset.var === S.focusVar);
    S.focusVar = null;
    if (carte) {
      carte.classList.add("q-focus");
      carte.scrollIntoView({ block: "center" });
    }
  }
}

// ------------------------------------------------------------------ éditeur : échantillonnage
function editeurEchantillonnage(z, e) {
  const d = e.data;
  if (!S.travail) S.travail = clone({ params: d.params, recrutement: d.recrutement });
  const P = S.travail.params;
  const libP = Object.fromEntries(d.profils.map((p) => [p.code, p.libelle]));
  const q = Object.fromEntries(d.quotas.map(([z_, c, v]) => [`${z_}|${c}`, v]));
  z.className = "carte-corps";
  z.innerHTML = `
    ${e.statut !== "valide" ? blocAgent("echantillonnage", "Agent d'échantillonnage", "Propose les poids des pays et des profils, le rendement et les réserves selon les règles du sondage par quotas.", "Proposer un plan") : ""}
    <div class="kpis-tb" style="grid-template-columns:repeat(4,1fr)">
      ${[["Questionnaires", S.projet.fiche.taille], ["Enquêteurs", d.nb_enqueteurs], ["Jours de collecte", d.jours.length], ["Par jour (total)", nf(S.projet.fiche.taille / d.jours.length, 0)]]
        .map(([t, v]) => `<div class="carte kpi"><div class="t">${t}</div><div class="v">${v}</div></div>`).join("")}
    </div>
    <div class="grille-3" style="margin-bottom:18px">
      <div class="champ"><label>Questionnaires par enquêteur et par jour</label><input class="saisie" type="number" step="0.5" min="1" data-p="rendement" value="${P.rendement}"></div>
      <div class="champ"><label>Taux de réalisation attendu</label><input class="saisie" type="number" step="0.05" min="0.3" max="1" data-p="marge" value="${P.marge}"><span class="aide" style="font-size:12px">0,9 = marge de 10 % pour les refus</span></div>
      <div class="champ"><label>Début de la collecte</label><input class="saisie" type="date" data-p="date_debut" value="${P.date_debut}"></div>
      <div class="champ"><label class="bascule" style="margin-top:26px"><input type="checkbox" data-p="sans_dimanche" ${P.sans_dimanche ? "checked" : ""}> Pas de collecte le dimanche</label></div>
      <div class="champ"><label>Formation des enquêteurs</label><select class="saisie" data-hyp-opt="formation">
        ${[["en_ligne", "En ligne (Microsoft Teams)"], ["presentiel", "En présentiel dans les pays"]].map(([v, l]) => `<option value="${v}" ${(P.hypotheses || {}).formation === v ? "selected" : ""}>${l}</option>`).join("")}</select>
        <span class="aide" style="font-size:12px">En ligne : ni salle ni per diem dans le budget</span></div>
      <div class="champ"><label>Supervision</label><select class="saisie" data-hyp-opt="supervision">
        ${[["distance", "À distance par Datatym"], ["terrain", "Superviseurs sur le terrain"]].map(([v, l]) => `<option value="${v}" ${(P.hypotheses || {}).supervision === v ? "selected" : ""}>${l}</option>`).join("")}</select>
        <span class="aide" style="font-size:12px">À distance : suivi par le tableau de bord, sans superviseur payé</span></div>
      <div class="champ"><label>Réserves à recruter (% des enquêteurs)</label><input class="saisie" type="number" min="0" max="100" step="5" data-p="part_reserve" value="${P.part_reserve ?? 15}">
        <span class="aide" style="font-size:12px">${(d.reserves || []).length || Object.values(d.reserve || {}).reduce((a, b) => a + b, 0)} réserve(s), formées avec l'équipe, payées seulement si elles remplacent un abandon</span></div>
    </div>
    ${blocEquipe(d, P)}
    <div class="${(d.secteurs || []).length ? "grille-3" : "grille-2"}" style="margin-bottom:18px">
      <div><div class="lib" style="margin-bottom:6px">Poids des zones</div>${Object.entries(P.poids_zones).map(([k, v]) => `<div style="display:flex;gap:8px;align-items:center;margin-bottom:6px"><span style="flex:1">${esc(k)}</span><input class="saisie petite" style="width:90px" type="number" min="0" step="0.5" data-pz="${esc(k)}" value="${v}"></div>`).join("")}</div>
      <div><div class="lib" style="margin-bottom:6px">Poids des profils</div>${Object.entries(P.poids_profils).map(([k, v]) => `<div style="display:flex;gap:8px;align-items:center;margin-bottom:6px"><span style="flex:1">${esc(libP[k] || k)}</span><input class="saisie petite" style="width:90px" type="number" min="0" step="0.5" data-pp="${esc(k)}" value="${v}"></div>`).join("")}</div>
      ${(d.secteurs || []).length ? `<div><div class="lib" style="margin-bottom:6px">Poids des secteurs <span class="ex">objectifs de suivi, sans quota par enquêteur</span></div>${d.secteurs.map((s_) => `<div style="display:flex;gap:8px;align-items:center;margin-bottom:6px"><span style="flex:1">${esc(s_.libelle)} <span class="aide" style="font-size:11.5px">${(d.tot_secteur || {})[s_.code] ?? ""}</span></span><input class="saisie petite" style="width:90px" type="number" min="0" step="0.5" data-ps="${esc(s_.code)}" value="${(P.poids_secteurs || {})[s_.code] ?? 1}"></div>`).join("")}</div>` : ""}
    </div>
    <div class="lib" style="margin-bottom:6px">Quotas calculés</div>
    <div class="grille-tab" style="margin-bottom:18px"><table><thead><tr><th>Zone</th>${d.profils.map((p) => `<th>${esc(p.libelle)}</th>`).join("")}<th>Total</th><th>Enquêteurs</th></tr></thead><tbody>
      ${d.zones.map((z_) => `<tr><td><b>${esc(z_)}</b></td>${d.profils.map((p) => `<td>${q[`${z_}|${p.code}`]}</td>`).join("")}<td><b>${d.tot_zone[z_]}</b></td><td>${d.enqueteurs.filter((m) => m.zone === z_).map((m) => esc(m.nom)).join(", ")}</td></tr>`).join("")}
    </tbody></table></div>
    ${blocBudget(d, P)}`;
  z.oninput = z.onchange = (ev) => {
    const t = ev.target;
    S.sale = true;
    if (t.dataset.p) {
      const k = t.dataset.p;
      P[k] = k === "sans_dimanche" ? t.checked : k === "noms_enqueteurs" ? t.value.split("\n").map((x) => x.trim()).filter(Boolean) : ["rendement", "marge", "part_reserve"].includes(k) ? Number(t.value) : t.value;
    } else if (t.dataset.hypOpt) P.hypotheses = { ...P.hypotheses, [t.dataset.hypOpt]: t.value };
    else if (t.dataset.pz) P.poids_zones[t.dataset.pz] = Number(t.value);
    else if (t.dataset.pp) P.poids_profils[t.dataset.pp] = Number(t.value);
    else if (t.dataset.ps) P.poids_secteurs = { ...(P.poids_secteurs || {}), [t.dataset.ps]: Number(t.value) };
    else if (t.dataset.cu !== undefined) P.couts[+t.dataset.cu].valeur = Number(t.value);
    else if (t.dataset.cuLib !== undefined) P.couts[+t.dataset.cuLib].libelle = t.value;
    else if (t.dataset.cuActif !== undefined && ev.type === "change") {
      P.couts[+t.dataset.cuActif].actif = t.checked;
      t.closest("tr").style.opacity = t.checked ? "" : ".45";
    } else if (t.dataset.hyp) P.hypotheses[t.dataset.hyp] = Number(t.value);
  };
  const fic = z.querySelector("#equipe-fic");
  if (fic) fic.onchange = (ev) => {
    const f = ev.target.files[0];
    if (!f) return;
    const form = new FormData();
    form.append("fichier", f);
    api("POST", `/api/projets/${S.projet.slug}/equipe/lire`, undefined, form).then((r) => {
      P.equipe = r.equipe;
      P.noms_enqueteurs = [];
      S.travail.lectureEquipe = r;
      S.sale = true;
      editeurEchantillonnage(z, e);
      z.querySelector("#bloc-equipe").scrollIntoView({ block: "start", behavior: "smooth" });
      toast(`${r.equipe.length} enquêteurs lus : enregistrez pour attribuer les identifiants et mettre à jour les documents.`, "succes");
    }).catch((err) => toast(err.message, "erreur"));
  };
  z.onclick = (ev) => {
    if (ev.target.closest("[data-equipe-retirer]")) {
      P.equipe = [];
      P.noms_enqueteurs = [];
      S.travail.lectureEquipe = null;
      S.sale = true;
      return editeurEchantillonnage(z, e);
    }
    const b = ev.target.closest("[data-cu-ajout],[data-cu-suppr]");
    if (!b) return;
    S.sale = true;
    if (b.dataset.cuSuppr !== undefined) P.couts.splice(+b.dataset.cuSuppr, 1);
    else P.couts.push({ cle: `perso_${Date.now().toString(36)}`, libelle: "", unite: "forfait", valeur: 0, actif: true, perso: true });
    editeurEchantillonnage(z, e);
    if (b.dataset.cuAjout !== undefined) [...z.querySelectorAll("[data-cu-lib]")].pop()?.focus();
  };
  lierAgent(z, "echantillonnage", rendreAgentEchantillonnage(z, e));
  piedEnregistrer(z, "echantillonnage", () => ({ params: P }), "Recalculer et mettre à jour les documents");
}

/** Équipe recrutée par les RH : modèle Excel à leur envoyer, import de la liste retournée, contrôle par pays. */
function blocEquipe(d, P) {
  const eq = P.equipe || [];
  const lu = S.travail.lectureEquipe;
  const besoin = d.besoin || {};
  // identifiants attribués au dernier enregistrement (ENQML01, ENQCI01… pays par pays)
  const ids = {};
  d.enqueteurs.forEach((m) => m.contact && (ids[`${m.contact.telephone}|${m.contact.mail}`] = m.code));
  const reserve = d.reserve || {};
  const titulaires = eq.filter((m) => m.role !== "reserve");
  (d.reserves || []).forEach((r) => (ids[`${r.contact.telephone}|${r.contact.mail}`] = r.code));
  const parPays = d.zones.map((z) => [z, titulaires.filter((m) => m.pays === z).length, besoin[z] || 0, eq.filter((m) => m.pays === z && m.role === "reserve").length, reserve[z] || 0]);
  const telecharger = `<a class="btn" href="/api/projets/${S.projet.slug}/equipe/modele">${ico("download")} Fichier à envoyer aux RH</a>`;
  const importer = `<label class="btn btn-ed btn-primaire" style="cursor:pointer">${ico("upload")} ${eq.length ? "Importer une nouvelle liste" : "Importer la liste des RH"}<input type="file" id="equipe-fic" accept=".xlsx,.csv" hidden></label>`;
  return `<div id="bloc-equipe" style="margin-bottom:18px">
    <div class="lib" style="margin-bottom:6px">Équipe d'enquêteurs <span class="ex">${eq.length ? `liste des RH : ${titulaires.length} titulaires, ${eq.length - titulaires.length} réserves` : `${d.nb_enqueteurs} titulaires et ${Object.values(reserve).reduce((a, b) => a + b, 0)} réserves à recruter ; Enq1, Enq2… en attendant la liste des RH`}</span></div>
    <div class="actions" style="margin-bottom:10px;flex-wrap:wrap">${telecharger}${importer}${eq.length || (P.noms_enqueteurs || []).length ? `<button class="btn btn-ed" data-equipe-retirer>Revenir à Enq1, Enq2…</button>` : ""}</div>
    ${eq.length ? "" : `<p class="aide" style="margin-top:0">Envoyez aux RH la demande de recrutement (profil recherché compris) et le fichier Excel du bouton ci-dessous : ils le renvoient avec une ligne par enquêteur retenu (nom, prénom, pays de résidence, ville, téléphone avec indicatif, mail, rôle titulaire ou réserve, moyen et numéro de paiement). Les identifiants sont attribués ici, à l'import.</p>`}
    ${lu && (lu.alertes.length || lu.rejetes.length) ? `<div class="bandeau alerte" style="margin-bottom:10px">${ico("alert")}<div><b>À vérifier dans « ${esc(lu.fichier)} » :</b><ul style="margin:6px 0 0;padding-left:18px">
      ${lu.rejetes.map((x) => `<li><b>Non retenu</b> — ${esc(x)}</li>`).join("")}${lu.alertes.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div></div>` : ""}
    ${eq.length ? `<div class="puces" style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px">${parPays.map(([z, n, b, nr, br]) =>
      `<span class="tag" style="${n < b || nr < br ? "color:var(--rouge)" : ""}" title="titulaires / prévus · réserves / prévues">${esc(z)} : ${n}${b ? ` / ${b}` : ""}${br || nr ? ` · R ${nr}/${br}` : ""}</span>`).join("")}</div>
      <div class="grille-tab" style="max-height:340px;overflow:auto"><table><thead><tr><th>ID</th><th>Nom</th><th>Prénom</th><th>Pays</th><th>Ville</th><th>Téléphone</th><th>Mail</th><th>Rôle</th><th>Paiement</th></tr></thead><tbody>
      ${eq.map((m) => `<tr><td>${ids[`${m.telephone}|${m.mail}`] ? `<b>${esc(ids[`${m.telephone}|${m.mail}`])}</b>` : '<span class="aide">à l\'enregistrement</span>'}</td>
        <td>${esc(m.nom)}</td><td>${esc(m.prenom)}</td><td>${esc(m.pays)}</td><td>${esc(m.ville)}</td><td style="white-space:nowrap">${esc(m.telephone)}</td><td>${esc(m.mail)}</td><td>${m.role === "reserve" ? "Réserve" : "Titulaire"}</td>
        <td style="white-space:nowrap">${m.paiement ? `${esc(m.paiement)}${m.num_paiement && m.num_paiement !== m.telephone ? `<div class="aide" style="font-size:11.5px">${esc(m.num_paiement)}</div>` : ""}` : '<span style="color:var(--rouge)">à compléter</span>'}</td></tr>`).join("")}
      </tbody></table></div>` : ""}
  </div>`;
}

const HYPOTHESES_BUDGET = [["jours_formation", "Jours de formation"], ["enq_par_superviseur", "Enquêteurs par superviseur"], ["part_rappels", "Rappels de contrôle (%)"],
  ["jours_preparation", "Jours de conception et coordination"], ["jours_analyse", "Jours de traitement et d'analyse"], ["imprevus", "Imprévus (% du sous-total)"]];

/** Coûts unitaires, hypothèses et budget calculé (document interne « Budget de collecte »). */
function blocBudget(d, P) {
  const b = d.budget;
  const est = S.projet.etapes.cadrage.data.estimation;
  const plafond = S.projet.fiche.cout;
  // étude créée avant le budget de collecte : il apparaît à la prochaine mise à jour de l'étape
  const h = P.hypotheses || {};
  // postes sans objet avec la formation en ligne ou la supervision à distance
  const horsMode = (cle) => (h.formation !== "presentiel" && ["formation_enqueteur", "formation_zone"].includes(cle) ? "Sans objet : formation en ligne"
    : h.supervision !== "terrain" && cle === "supervision_jour" ? "Sans objet : supervision à distance" : "");
  if (!P.couts) return `<div class="bandeau info">${ico("info")}<div>Le budget de collecte sera calculé à la prochaine mise à jour de cette étape (bouton <b>Mettre à jour</b>, ou rouvrir puis régénérer).</div></div>`;
  return `<div class="lib" style="margin-bottom:6px">Budget de collecte <span class="ex">document interne, recalculé à partir du plan</span></div>
    ${b ? `<div class="kpis-tb" style="grid-template-columns:repeat(4,1fr)">
      ${[["Coût de revient", `${nf(b.total)} FCFA`], ["Par questionnaire validé", `${nf(b.par_questionnaire)} FCFA`], ["Part du terrain", `${nf(b.part_terrain)} %`], ["100 questionnaires de plus", `${nf(b.marginal_100)} FCFA`]]
        .map(([t, v]) => `<div class="carte kpi"><div class="t">${t}</div><div class="v" style="font-size:20px">${v}</div></div>`).join("")}
    </div>
    ${est ? `<p class="aide">Estimation du cadrage : ${nf(est.bas)} à ${nf(est.haut)} FCFA${plafond ? ` · plafond : ${nf(plafond)} FCFA${b.total > plafond ? ` <b style="color:var(--rouge)">dépassé de ${nf(b.total - plafond)} FCFA</b>` : ""}` : ""}</p>` : ""}` : ""}
    <div class="grille-2" style="margin-bottom:18px;align-items:start">
      <div class="grille-tab"><table><thead><tr><th>Coût unitaire</th><th>Unité</th><th>FCFA</th></tr></thead><tbody>
        ${P.couts.map((c, k) => `<tr style="${c.actif === false || horsMode(c.cle) ? "opacity:.45" : ""}" title="${horsMode(c.cle) ? esc(horsMode(c.cle)) : ""}">
          <td><label class="bascule" title="Inclure ce poste dans le budget"><input type="checkbox" data-cu-actif="${k}" ${c.actif === false ? "" : "checked"}>
            ${c.perso ? `<input class="saisie petite" style="width:170px" data-cu-lib="${k}" value="${esc(c.libelle)}" placeholder="Intitulé du poste">` : esc(c.libelle)}</label></td>
          <td class="aide">${esc(c.unite)}</td>
          <td style="white-space:nowrap"><input class="saisie petite" style="width:110px" type="number" min="0" step="500" data-cu="${k}" value="${c.valeur}">
            ${c.perso ? `<button class="btn btn-ed petit" data-cu-suppr="${k}" title="Supprimer ce poste">×</button>` : ""}</td></tr>`).join("")}
      </tbody></table>
      <button class="btn btn-ed" data-cu-ajout style="margin-top:8px">+ Ajouter un poste</button>
      <p class="aide" style="font-size:12px">Décochez un poste pour l'exclure du budget. Un poste ajouté est un forfait. Les postes estompés sont sans objet avec l'organisation choisie (formation en ligne, supervision à distance).</p></div>
      <div>${HYPOTHESES_BUDGET.filter(([k]) => k !== "enq_par_superviseur" || h.supervision === "terrain").map(([k, l]) => `<div style="display:flex;gap:8px;align-items:center;margin-bottom:6px"><span style="flex:1">${esc(l)}</span><input class="saisie petite" style="width:90px" type="number" min="0" step="1" data-hyp="${k}" value="${P.hypotheses[k]}"></div>`).join("")}</div>
    </div>
    ${b ? `<div class="grille-tab"><table><thead><tr><th>Poste</th><th>Base de calcul</th><th>Montant</th></tr></thead><tbody>
      ${b.lignes.map((l) => `<tr><td>${esc(l.poste)}</td><td class="aide">${esc(l.base)}</td><td>${nf(l.montant)} FCFA</td></tr>`).join("")}
      <tr><td>Imprévus</td><td class="aide">${nf(b.taux_imprevus)} % du sous-total</td><td>${nf(b.imprevus)} FCFA</td></tr>
      <tr><td><b>Total</b></td><td></td><td><b>${nf(b.total)} FCFA</b></td></tr>
    </tbody></table></div>` : ""}`;
}

/** Dépenses réelles par poste, comparées au budget de collecte. */
function editeurBilan(z) {
  const b = S.projet.etapes.echantillonnage.data.budget;
  z.className = "carte-corps";
  if (!b) {
    z.innerHTML = `<div class="bandeau info">${ico("info")}<div>Aucun budget de collecte : mettez à jour l'étape Échantillonnage pour le calculer.</div></div>`;
    return;
  }
  if (!S.travail) S.travail = clone({ depenses: S.projet.etapes.suivi.data.depenses || {}, contrats: S.projet.etapes.suivi.data.contrats || {} });
  const D = S.travail.depenses;
  const C = S.travail.contrats || (S.travail.contrats = {});
  const paie = S.projet.etapes.suivi.paiement;
  const sousContrat = (l) => (C[l.id] !== undefined ? !!C[l.id] : l.sous_contrat);
  const du = (l) => (sousContrat(l) ? l.valides * paie.tarif + l.jours * paie.forfait : 0);
  const blocPaie = paie && paie.lignes.length ? `
    <div class="lib" style="margin:4px 0 6px">Collecteurs à payer <span class="ex">seuls les collecteurs sous contrat sont payés : ${nf(paie.remu)} FCFA${paie.dotation ? ` + ${nf(paie.dotation)} FCFA de dotation` : ""} par questionnaire validé${paie.forfait ? `, ${nf(paie.forfait)} FCFA par jour travaillé` : ""}</span></div>
    <div class="grille-tab" style="margin-bottom:8px"><table><thead><tr><th>Collecteur</th><th style="text-align:center">Sous contrat</th><th style="text-align:right">Validés</th><th style="text-align:right">À payer (FCFA)</th></tr></thead><tbody>
      ${paie.lignes.map((l) => `<tr><td><b>${esc(l.nom)}</b>${l.pays ? ` <span class="aide">${esc(l.pays)}</span>` : ""}</td>
        <td style="text-align:center"><input type="checkbox" data-contrat="${esc(l.id)}" ${sousContrat(l) ? "checked" : ""}></td>
        <td style="text-align:right">${l.valides}</td><td style="text-align:right" data-du="${esc(l.id)}"></td></tr>`).join("")}
      <tr><td><b>Total</b> <span class="aide" id="paie-nb"></span></td><td></td><td style="text-align:right"><b>${paie.lignes.reduce((a, l) => a + l.valides, 0)}</b></td><td style="text-align:right"><b id="paie-total"></b></td></tr>
    </tbody></table></div>
    ${paie.sans_collecteur ? `<p class="aide" style="margin:0 0 14px">${paie.sans_collecteur} questionnaire(s) validé(s) sans collecteur renseigné : personne à payer.</p>` : ""}` : "";
  const postes = [...b.lignes, { cle: "imprevus", poste: "Imprévus", montant: b.imprevus }];
  const saisi = (c) => D[c] !== undefined && D[c] !== "";
  const sit = S.projet.etapes.suivi.situation;
  const estimation = sit ? `
    <div class="lib" style="margin-bottom:6px">Situation estimée ${sit.finie ? "en fin de collecte" : `au jour ${sit.jour} sur ${sit.nb_jours}`} <span class="ex">calculée à partir du budget et de l'avancement de la collecte</span></div>
    <div class="kpis-tb" style="grid-template-columns:repeat(4,1fr)">
      ${[["Budget de collecte", `${nf(sit.budget)} FCFA`, ""], ["Engagé estimé", `${nf(sit.engage)} FCFA`, `${nf(sit.taux, 1)} % du budget`],
         ["Reste disponible", `${nf(sit.reste)} FCFA`, "pour la suite de la collecte et l'analyse"],
         ["Dû aux enquêteurs", `${nf(sit.a_payer_enqueteurs)} FCFA`, "à payer en fin de collecte"]]
        .map(([t, v, s_]) => `<div class="carte kpi"><div class="t">${t}</div><div class="v" style="font-size:19px">${v}</div>${s_ ? `<div class="s">${s_}</div>` : ""}</div>`).join("")}
    </div>
    <div class="grille-tab" style="margin-bottom:10px"><table><thead><tr><th>Poste</th><th>Budget</th><th>Engagé estimé</th><th>Reste</th><th>Base de l'estimation</th></tr></thead><tbody>
      ${sit.lignes.map((l) => `<tr><td>${esc(l.poste)}</td><td>${nf(l.prevu)}</td><td>${nf(l.engage)}</td><td style="${l.reste < 0 ? "color:var(--rouge)" : ""}">${nf(l.reste)}</td><td class="aide">${esc(l.base)}</td></tr>`).join("")}
      <tr><td><b>Total</b></td><td><b>${nf(sit.budget)}</b></td><td><b>${nf(sit.engage)}</b></td><td><b>${nf(sit.reste)}</b></td><td></td></tr>
    </tbody></table></div>
    ${!sit.finie && sit.jour ? `<p class="aide" style="margin:0 0 6px">Au rythme actuel, la collecte finirait avec environ <b>${sit.proj_valides}</b> questionnaires validés sur ${sit.objectif},
      pour un coût d'environ <b>${nf(sit.proj_total)} FCFA</b>, soit ${sit.proj_par_questionnaire ? `<b>${nf(sit.proj_par_questionnaire)} FCFA</b> par questionnaire (prévu : ${nf(sit.prevu_par_questionnaire)} FCFA)` : "un coût par questionnaire non calculable"}.</p>` : ""}
    <div class="bandeau alerte" style="margin-bottom:22px">${ico("alert")}<div>Estimation à ajuster : les enquêteurs sont payés à la fin de la collecte, sur les seuls questionnaires validés au contrôle qualité. Les dépenses réelles se saisissent ci-dessous.</div></div>` : "";
  z.innerHTML = `${estimation}
    <div class="bandeau info">${ico("info")}<div>Saisissez les dépenses réellement engagées, poste par poste. Le bilan financier de la note de suivi compare le réalisé au budget de collecte ; un poste laissé vide n'entre pas dans le calcul.</div></div>
    <div class="actions" style="margin:0 0 12px;align-items:center;gap:12px;flex-wrap:wrap">
      <a class="btn" href="/api/projets/${S.projet.slug}/paiements">${ico("download")} État de paiement des enquêteurs (Excel)</a>
      <span class="aide" style="font-size:12.5px">Questionnaires validés × tarif, forfaits par jour travaillé, moyen et numéro de paiement de chaque enquêteur sous contrat (enregistrez avant de télécharger)</span></div>
    ${blocPaie}
    <div class="grille-tab"><table><thead><tr><th>Poste</th><th>Prévu</th><th>Réalisé (FCFA)</th><th>Écart</th></tr></thead><tbody>
      ${postes.map((p) => `<tr><td>${esc(p.poste)}</td><td>${nf(p.montant)} FCFA</td>
        <td><input class="saisie petite" style="width:130px" type="number" min="0" step="1000" data-dep="${p.cle}" value="${D[p.cle] ?? ""}" placeholder="non saisi"></td>
        <td data-ecart="${p.cle}"></td></tr>`).join("")}
      <tr><td><b>Total</b></td><td><b>${nf(b.total)} FCFA</b></td><td><b id="dep-total"></b></td><td></td></tr>
    </tbody></table></div>`;
  const peindre = () => {
    postes.forEach((p) => {
      const c = z.querySelector(`[data-ecart="${p.cle}"]`);
      if (!saisi(p.cle)) { c.textContent = "–"; c.style.color = ""; return; }
      const e = Number(D[p.cle]) - p.montant;
      c.textContent = `${e > 0 ? "+" : ""}${nf(e)} FCFA`;
      c.style.color = e > 0 ? "var(--rouge)" : "var(--vert)";
    });
    $("#dep-total").textContent = `${nf(postes.reduce((a, p) => a + (saisi(p.cle) ? Number(D[p.cle]) : 0), 0))} FCFA`;
    if (paie && paie.lignes.length) {
      paie.lignes.forEach((l) => { z.querySelector(`[data-du="${CSS.escape(l.id)}"]`).textContent = sousContrat(l) ? nf(du(l)) : "non payé"; });
      $("#paie-total").textContent = nf(paie.lignes.reduce((a, l) => a + du(l), 0));
      $("#paie-nb").textContent = `${paie.lignes.filter(sousContrat).length} sous contrat sur ${paie.lignes.length}`;
    }
  };
  z.onchange = (ev) => {
    const t = ev.target;
    if (!t.dataset.contrat) return;
    S.sale = true;
    C[t.dataset.contrat] = t.checked;
    peindre();
  };
  z.oninput = (ev) => {
    const t = ev.target;
    if (!t.dataset.dep) return;
    S.sale = true;
    if (t.value === "") delete D[t.dataset.dep]; else D[t.dataset.dep] = Number(t.value);
    peindre();
  };
  peindre();
  piedEnregistrer(z, "suivi", () => ({ depenses: D, contrats: C }), "Enregistrer et mettre à jour la note de suivi");
}


function editeurRecrutement(z, e) {
  if (!S.travail) S.travail = clone({ params: e.data.params, recrutement: e.data.recrutement });
  const R = S.travail.recrutement;
  const champ = (k, l, type = "input", plein = false) => `<div class="champ ${plein ? "plein" : ""}"><label>${esc(l)}</label>${type === "area" ? `<textarea class="saisie" rows="4" data-r="${k}">${esc(Array.isArray(R[k]) ? R[k].join("\n") : R[k])}</textarea>` : `<input class="saisie" ${type === "date" ? 'type="date"' : ""} data-r="${k}" value="${esc(R[k])}">`}</div>`;
  z.className = "carte-corps";
  z.innerHTML = `<div class="grille-2">
    <p class="aide plein" style="margin-top:0">Profil recherché, repris dans la demande de recrutement aux RH, qui publient l'annonce sur le site d'emploi.</p>
    ${champ("intitule", "Intitulé de l'annonce", "input", true)}
    ${champ("experience", "Expérience d'enquête minimale")}${champ("diplome", "Diplôme minimum")}
    ${champ("contact", "Site de dépôt des candidatures")}${champ("objet", "Objet de la candidature")}
    ${champ("date_candidature", "Date limite de candidature", "date")}${champ("date_limite", "Retour de la liste par les RH", "date")}
    ${champ("retour", "Adresse de retour de la liste (RH)")}${champ("remuneration", "Rémunération annoncée")}
    ${champ("presentation", "Présentation de Datatym", "area", true)}
    ${champ("mission", "La mission", "area", true)}
    ${champ("taches", "Tâches principales (une par ligne)", "area", true)}
    ${champ("competences", "Profil et compétences (une par ligne)", "area", true)}
    ${champ("atouts", "Atouts (un par ligne)", "area", true)}
    ${champ("dossier", "Pièces à joindre (une par ligne)", "area", true)}
  </div>`;
  z.oninput = (ev) => {
    const t = ev.target;
    if (!t.dataset.r) return;
    S.sale = true;
    R[t.dataset.r] = Array.isArray(R[t.dataset.r]) ? t.value.split("\n").filter((x) => x.trim()) : t.value;
  };
  piedEnregistrer(z, "echantillonnage", () => ({ recrutement: R }));
}

function editeurListes(z, cle, champs, construire = (W) => W) {
  const d = S.projet.etapes[cle].data;
  if (!S.travail) S.travail = clone(Object.fromEntries(champs.map(([k]) => [k, d[k]])));
  const W = S.travail;
  z.className = "carte-corps";
  z.innerHTML = champs.map(([k, l, type, opts]) => `<div class="champ" style="margin-bottom:16px"><label>${esc(l)}</label>${
    type === "select" ? `<select class="saisie" data-w="${k}">${opts.map((o) => `<option ${W[k] === o ? "selected" : ""}>${esc(o)}</option>`).join("")}</select>`
      : type === "input" ? `<input class="saisie" data-w="${k}" value="${esc(W[k])}">`
        : `<textarea class="saisie" rows="5" data-w="${k}" data-liste="1">${esc((W[k] || []).join("\n"))}</textarea><span class="aide" style="font-size:12px">Un élément par ligne</span>`}</div>`).join("");
  z.oninput = z.onchange = (ev) => {
    const t = ev.target;
    if (!t.dataset.w) return;
    S.sale = true;
    W[t.dataset.w] = t.dataset.liste ? t.value.split("\n").filter((x) => x.trim()) : t.value;
  };
  piedEnregistrer(z, cle, () => construire(W));
}

const editeurMethodo = (z) => editeurListes(z, "methodologie", [["logiciel", "Logiciel de traitement et d'analyse", "select", ["Python (VS Code)", "R (RStudio ou VS Code)", "Stata"]], ["limites", "Limites de l'étude", "liste"]]);
/** Observations et recommandations : rédigées à partir des données tant qu'on ne les modifie pas à la main. */
function editeurSuivi(z) {
  const d = S.projet.etapes.suivi.data;
  const auto = d.auto || {};
  const manuel = !!(d.observations || d.recommandations);
  if (!S.travail) S.travail = { observations: d.observations || auto.observations || [], recommandations: d.recommandations || auto.recommandations || [] };
  const pareil = (a, b) => JSON.stringify(a || []) === JSON.stringify(b || []);
  // un texte identique au texte automatique reste automatique : il continuera de suivre les données
  editeurListes(z, "suivi", [["observations", "Observations de terrain", "liste"], ["recommandations", "Recommandations", "liste"]],
    (W) => ({ observations: pareil(W.observations, auto.observations) ? null : W.observations,
              recommandations: pareil(W.recommandations, auto.recommandations) ? null : W.recommandations }));
  z.insertAdjacentHTML("afterbegin", manuel
    ? `<div class="bandeau alerte">${ico("edit")}<div>Textes modifiés à la main : ils ne suivent plus les données de collecte.
        <button class="btn btn-ed btn-petit" id="suivi-auto" style="margin-left:8px">${ico("refresh")} Revenir aux textes automatiques</button></div></div>`
    : `<div class="bandeau info">${ico("info")}<div>Rédigés automatiquement à partir des données de collecte (rythme, pays, profils, hors cible, durée, collecteurs) et mis à jour à chaque synchronisation. Modifiez-les si besoin : ils ne suivront alors plus les données.</div></div>`);
  const b = $("#suivi-auto");
  if (b) b.onclick = (ev) => occupe(ev.currentTarget, async () => {
    const r = await api("PUT", `/api/projets/${S.projet.slug}/etapes/suivi/data`, { observations: null, recommandations: null });
    S.travail = null; S.condEd = null; S.sale = false;
    majProjet(r, "Observations et recommandations de nouveau rédigées à partir des données.");
  });
}
function editeurRapport(z, e) {
  editeurListes(z, "rapport", [["titre", "Titre du rapport", "input"], ["sous_titre", "Sous-titre", "input"]]);
  z.insertAdjacentHTML("afterbegin", `<div class="bandeau info">${ico("info")}<div>Pour recalculer les indicateurs après un nouvel import de données, utilisez <b>Mettre à jour</b> (ou <b>Repartir de zéro</b> pour réécrire aussi les textes).</div></div>`);
}

// ------------------------------------------------------------------ collecte
function ongletImport(z, e) {
  const d = e.data;
  const liste = sourcesCollecte(d);
  const slug = S.projet.slug;
  const outils = S.projet.fiche.outils || [S.projet.fiche.outil || "kobo"];
  const ident = (s) => (s.type === "kobo" ? s.config.lien || s.config.asset : s.type === "questionpro" ? `enquête ${s.config.enquete} (${s.config.env || "com"})` : s.config.nom) || "";
  // formulaire d'ajout prérempli avec un formulaire déjà connu de l'étude mais pas encore branché comme source
  const deja = (type, id) => liste.some((s) => s.type === type && id && [s.config.asset, s.config.lien, s.config.enquete].includes(id));
  const kobo0 = d.kobo && !deja("kobo", d.kobo.asset) && !deja("kobo", d.kobo.lien) ? d.kobo : {};
  const qp0 = d.questionpro && !deja("questionpro", d.questionpro.enquete) ? d.questionpro : {};
  z.className = "carte-corps";
  z.innerHTML = `
    ${d.test ? `<div class="bandeau alerte">${ico("alert")}<div><b>Données de test simulées</b> : la prochaine synchronisation d'une source les remplace par les vraies réponses.</div></div>` : ""}
    <div class="lib" style="margin-bottom:6px">Sources de la collecte ${liste.length ? `<span class="ex">${liste.length} source${liste.length > 1 ? "s" : ""}, additionnées dans une même base</span>` : ""}</div>
    ${liste.length ? `<div class="liste-sources">${liste.map((s) => {
      const [nom, logo, cls] = TYPES_SOURCE[s.type] || ["Source", "", "fic"];
      const cle = s.type === "fichier" ? "" : cleSourceConnue(s) || (s.type === "kobo" && liste.some((x) => x.type === "kobo" && cleSourceConnue(x))) ? `<span class="tag">${ico("lock")} clé mémorisée</span>` : `<span class="tag manuel">clé à saisir</span>`;
      return `<div class="src-ligne" data-src="${esc(s.id)}">
        <span class="source-logo ${cls}">${logo || ico("upload")}</span>
        <div class="src-info"><input class="saisie petite src-nom" data-src-nom="${esc(s.id)}" value="${esc(s.libelle)}" aria-label="Nom de la source">
          <small>${esc(nom)} · ${esc(ident(s))}${s.prefixe ? ` · identifiants préfixés « ${esc(s.prefixe)} »` : ""}</small>
          ${s.type === "kobo" ? `<input class="saisie petite src-lien" data-src-lien="${esc(s.id)}" value="${esc(s.config.lien || s.config.asset || "")}" placeholder="Lien du formulaire (ee.kobotoolbox.org/x/…)" title="Nouveau lien du formulaire : la clé du compte est conservée ; s'il s'agit d'un autre formulaire, ses réponses s'ajoutent dans une source à part">` : ""}</div>
        <div class="src-chiffres"><b>${nf(s.n || 0, 0)}</b><small>réponses${s.maj ? ` · ${heureFr(s.maj)}` : ""}</small>${s.erreur ? `<small class="src-erreur" title="${esc(s.erreur.message)}">${ico("alert")} non synchronisée depuis le ${heureFr(s.maj)}</small>` : ""}</div>
        <div class="src-actions">${cle}
          ${s.type === "fichier" ? "" : `<input class="saisie petite" type="password" data-src-cle="${esc(s.id)}" placeholder="${cleSourceConnue(s) ? "Nouvelle clé (facultatif)" : s.type === "kobo" ? "Jeton API de ce compte" : "Clé API de ce compte"}">
          <button class="btn btn-petit" data-src-sync="${esc(s.id)}">${ico("refresh")} Synchroniser</button>`}
          <button class="btn btn-fantome btn-petit btn-danger" data-src-suppr="${esc(s.id)}" title="Retirer cette source et ses réponses de la base">${ico("trash")}</button></div>
      </div>`;
    }).join("")}</div>` : `<p class="aide" style="margin:0 0 12px">Aucune source pour l'instant. Ajoutez la ou les plateformes de collecte de l'enquête : leurs réponses sont additionnées.</p>`}
    <div class="lib" style="margin:18px 0 6px">${liste.length ? "Ajouter une source" : "Brancher une source"} <span class="ex">un formulaire, une enquête ou un fichier par source ; chaque compte garde sa propre clé</span></div>
    <div class="sources">
      ${(() => {
        const kobo = `<div class="source" data-outil-source="kobo"><div class="source-tete"><span class="source-logo kobo">K</span><div><b>KoboToolbox</b><small>Synchronisation par l'API v2</small></div></div>
          <input class="saisie petite" id="k-nom" placeholder="Nom de la source, ex. Kobo — compte d'Awa">
          <input class="saisie petite" id="k-serveur" value="${esc(kobo0.serveur || "https://kf.kobotoolbox.org")}" placeholder="Serveur">
          <input class="saisie petite" id="k-asset" value="${esc(kobo0.lien || kobo0.asset || "")}" placeholder="Lien du formulaire (ee.kobotoolbox.org/x/…) ou asset UID">
          <input class="saisie petite" id="k-jeton" type="password" placeholder="${liste.some((x) => x.type === "kobo" && cleSourceConnue(x)) || (S.params || {}).kobo_jeton_defini ? "Jeton API (facultatif : celui du compte Kobo déjà enregistré est repris)" : "Jeton API du compte qui possède le formulaire"}">
          <label class="bascule" style="font-size:12.5px"><input type="checkbox" id="k-memo" checked> Mémoriser le jeton de cette source sur ce poste</label>
          <small class="aide">Jeton : sur Kobo, menu du compte › <b>Paramètres du compte › Sécurité › Clé API</b>.</small>
          <button class="btn btn-petit" id="k-sync">${ico("plus")} Ajouter et synchroniser</button></div>`;
        const qp = `<div class="source" data-outil-source="questionpro"><div class="source-tete"><span class="source-logo qp">QP</span><div><b>QuestionPro</b><small>Synchronisation par l'API v2</small></div></div>
          <input class="saisie petite" id="q-nom" placeholder="Nom de la source, ex. QuestionPro — compte de Sounkalo">
          <div style="display:flex;gap:8px"><input class="saisie petite" id="q-enquete" value="${esc(qp0.enquete || "")}" placeholder="Identifiant de l'enquête, ex. 13825453">
            <input class="saisie petite" id="q-env" list="dl-env" style="width:76px" value="${esc(qp0.env || "com")}" title="Centre de données : com, eu, ca…"></div>
          <small class="aide">Le numéro de l'enquête, pas le lien de réponse (…/t/…) : il apparaît dans QuestionPro, dans l'adresse de l'enquête ouverte en édition (<code>surveyID=…</code>).</small>
          <datalist id="dl-env"><option value="com"><option value="eu"><option value="ca"></datalist>
          <input class="saisie petite" id="q-cle" type="password" placeholder="${liste.some((x) => x.type === "questionpro" && cleSourceConnue(x)) || (S.params || {}).questionpro_cle_definie ? "Clé API (facultatif : celle du compte QuestionPro déjà enregistrée est reprise)" : "Clé API du compte qui possède l'enquête"}">
          <label class="bascule" style="font-size:12.5px"><input type="checkbox" id="q-memo" checked> Mémoriser la clé de cette source sur ce poste</label>
          <button class="btn btn-petit" id="q-sync">${ico("plus")} Ajouter et synchroniser</button>
          <small class="aide">Enquêteur : partagez le lien avec <code>?custom1=</code> suivi de son identifiant (<code>ENQML01</code>…) pour le suivi par enquêteur.</small></div>`;
        const fichier = `<div class="source"><div class="source-tete"><span class="source-logo fic">${ico("upload")}</span><div><b>Fichier d'export</b><small>CSV ou Excel, Kobo ou QuestionPro</small></div></div>
          <input class="saisie petite" id="f-nom" placeholder="Nom de la source (par défaut, le nom du fichier)">
          <label class="depot" id="depot"><div style="font-weight:600">Déposer un fichier</div><div class="aide" style="font-size:12px">ou cliquer pour choisir ; un fichier du même nom remplace la source existante</div>
          <input type="file" id="fic" accept=".csv,.xlsx,.xls" hidden></label></div>`;
        const blocs = { kobo, questionpro: qp };
        return [...outils.map((o) => blocs[o]), ...Object.keys(blocs).filter((o) => !outils.includes(o)).map((o) => blocs[o]), fichier].join("");
      })()}
    </div>
    <div style="margin-top:22px;padding-top:18px;border-top:1px solid var(--bord)">
      <div class="lib" style="margin-bottom:4px">Tester la chaîne avec des données simulées</div>
      <p class="aide" style="margin:0 0 10px">Génère des soumissions cohérentes avec les quotas et le questionnaire, pour vérifier le tableau de bord, la note de suivi et le rapport avant le terrain. Les sources restent branchées : leur prochaine synchronisation remplace ces données.</p>
      <div class="actions"><button class="btn btn-petit" data-sim="0.3">Collecte à 30 %</button><button class="btn btn-petit" data-sim="0.6">Collecte à 60 %</button><button class="btn btn-petit" data-sim="1">Collecte terminée</button></div>
    </div>`;
  const fini = (r, msg) => { chargerParams(); S.onglet = "tableau"; majProjet(r, msg); };
  const envoyer = (fichier) => occupe($("#depot"), async () => {
    const f = new FormData();
    f.append("fichier", fichier);
    if ($("#f-nom").value.trim()) f.append("libelle", $("#f-nom").value.trim());
    fini(await api("POST", `/api/projets/${slug}/collecte/import`, undefined, f), "Soumissions importées et ajoutées à la base.");
  });
  $("#fic").onchange = (ev) => ev.target.files[0] && envoyer(ev.target.files[0]);
  const dep = $("#depot");
  dep.ondragover = (ev) => { ev.preventDefault(); dep.classList.add("survol"); };
  dep.ondragleave = () => dep.classList.remove("survol");
  dep.ondrop = (ev) => { ev.preventDefault(); dep.classList.remove("survol"); ev.dataTransfer.files[0] && envoyer(ev.dataTransfer.files[0]); };
  $("#q-sync").onclick = (ev) => occupe(ev.currentTarget, async () => {
    fini(await api("POST", `/api/projets/${slug}/collecte/questionpro`, { libelle: $("#q-nom").value, enquete: $("#q-enquete").value, env: $("#q-env").value,
      cle: $("#q-cle").value, memoriser: $("#q-memo").checked }), "Source QuestionPro ajoutée et synchronisée.");
  });
  $("#k-sync").onclick = (ev) => occupe(ev.currentTarget, async () => {
    fini(await api("POST", `/api/projets/${slug}/collecte/kobo`, { libelle: $("#k-nom").value, serveur: $("#k-serveur").value, asset: $("#k-asset").value,
      jeton: $("#k-jeton").value, memoriser: $("#k-memo").checked }), "Source KoboToolbox ajoutée et synchronisée.");
  });
  // sources existantes : synchroniser (avec une nouvelle clé si besoin), renommer, retirer
  z.querySelectorAll("[data-src-sync]").forEach((b) => (b.onclick = () => occupe(b, async () => {
    const s = liste.find((x) => x.id === b.dataset.srcSync);
    const cle = (z.querySelector(`[data-src-cle="${s.id}"]`) || {}).value || "";
    const lien = ((z.querySelector(`[data-src-lien="${s.id}"]`) || {}).value || "").trim();
    const corps = s.type === "kobo" ? { source: s.id, jeton: cle, memoriser: true, ...(lien && lien !== (s.config.lien || s.config.asset || "") ? { asset: lien } : {}) }
      : { source: s.id, cle, memoriser: true };
    fini(await api("POST", `/api/projets/${slug}/collecte/${s.type}`, corps), `Source « ${s.libelle} » synchronisée.`);
  })));
  z.querySelectorAll("[data-src-nom]").forEach((i) => (i.onchange = async () => {
    try { majProjet(await api("PUT", `/api/projets/${slug}/collecte/sources/${i.dataset.srcNom}`, { libelle: i.value }), "Source renommée."); }
    catch (err) { toast(err.message, "erreur"); }
  }));
  z.querySelectorAll("[data-src-suppr]").forEach((b) => (b.onclick = async () => {
    const s = liste.find((x) => x.id === b.dataset.srcSuppr);
    if (!(await confirmer(`Retirer la source « ${s.libelle} » ?`, `Ses ${s.n || 0} réponses sortent de la base de l'étude. Les autres sources ne changent pas ; la source pourra être rebranchée plus tard.`, "Retirer", "btn-danger"))) return;
    try { majProjet(await api("DELETE", `/api/projets/${slug}/collecte/sources/${s.id}`), "Source retirée de la base."); }
    catch (err) { toast(err.message, "erreur"); }
  }));
  z.querySelectorAll("[data-sim]").forEach((b) => (b.onclick = () => occupe(b, async () => {
    const r = await api("POST", `/api/projets/${slug}/collecte/simuler`, { taux: Number(b.dataset.sim) });
    S.onglet = "tableau";
    majProjet(r, "Données de test générées.");
  })));
}

function ongletTableau(z, e) {
  const s = e.data.stats;
  z.className = "carte-corps";
  if (!s) {
    z.innerHTML = `<div class="vide">${ico("chart")}<div>Aucune soumission importée.</div><br><button class="btn btn-primaire" id="vers-import">${ico("upload")} Importer des données</button></div>`;
    $("#vers-import").onclick = () => { S.onglet = "import"; panneauEtape("collecte"); };
    return;
  }
  const api_ = sourcesApi(e.data).length > 0 && !e.data.test;
  const auto = synchroAuto(e.data);
  const nbSources = sourcesCollecte(e.data).length;
  const ecart = s.realise - s.prevu_a_date;
  const coul = (t) => (t >= 100 ? "#0E9F6E" : t >= 75 ? "#5AAEE8" : t >= 40 ? "#F5C26B" : "#F2A07B");
  const barre = (lbl, r, obj, prevu) => {
    const t = obj ? (100 * r) / obj : 0;
    const cls = prevu != null ? (r >= prevu ? "ok" : r < 0.8 * prevu ? "retard" : "") : t >= 100 ? "ok" : "";
    return `<div class="barre-l"><span class="lbl" title="${esc(lbl)}">${esc(lbl)}</span><span class="piste"><i class="${cls}" style="width:${Math.min(100, t)}%"></i>${prevu != null && obj ? `<span class="repere" style="left:${Math.min(100, (100 * prevu) / obj)}%" title="Prévu à date : ${prevu}"></span>` : ""}</span><span class="chf">${obj ? `${r} / ${obj}` : r}</span></div>`;
  };
  const qc = s.controle_qualite !== false;
  const croix = s.croisement || [];
  const zones = [...new Set(croix.map((q) => q.zone))];
  const sects = [...new Set(croix.map((q) => q.secteur))];
  const court = (l) => l.split(/ – | \(/)[0];
  const zoneMot = (s.par_zone || []).some((x) => typeof CARTE_AFRIQUE !== "undefined" && CARTE_AFRIQUE.pays[x.code]) ? "Pays" : "Zone";
  const absentes = s.variables_absentes || [];
  // blocs repliables : fermés par défaut, l'état ouvert est gardé pendant la session (resynchronisation comprise)
  S.tbPlis = S.tbPlis || {};
  const pli = (id, titre, aide, corps, cls = "carte-corps") => `<details class="carte pli" data-pli="${id}" ${S.tbPlis[id] ? "open" : ""}>
    <summary class="carte-titre"><h3>${titre}</h3>${aide ? `<span class="aide" style="font-size:11.5px">${aide}</span>` : ""}</summary><div class="${cls}">${corps}</div></details>`;
  const enErreur = sourcesApi(e.data).filter((x) => x.erreur);
  z.innerHTML = `
    ${enErreur.length && !e.data.test ? `<div class="bandeau alerte">${ico("alert")}<div><b>Synchronisation en échec : les chiffres ci-dessous ne comprennent pas les dernières réponses de ${enErreur.length > 1 ? "ces sources" : "cette source"}.</b><ul style="margin:6px 0 0;padding-left:18px">${enErreur.map((x) => `<li><b>${esc(x.libelle)}</b> : ${esc(x.erreur.message)} Dernière synchronisation réussie le ${heureFr(x.maj)} (${nf(x.n || 0, 0)} réponses).</li>`).join("")}</ul>Saisissez une nouvelle clé dans <b>Collecte › Données</b>, sur la ligne de la source, puis « Synchroniser ».</div></div>` : ""}
    ${s.donnees_perimees ||(s.donnees_perimees == null && absentes.length >= Math.max(3, 0.1 * (s.nb_variables || 0))) ? `<div class="bandeau alerte">${ico("alert")}<div><b>Ces données ont été collectées avec une version antérieure du questionnaire</b> (avant un changement de thème ou d'indicateurs) : les réponses ne correspondent plus aux questions actuelles. Réimportez les données du formulaire à jour, ou régénérez les données de test, avant la note de suivi et le rapport.</div></div>` : ""}
    <div class="aide" style="margin-bottom:12px;font-size:12.5px">Situation au ${dateFr(s.reference)} · jour ${s.jour_index} sur ${s.nb_jours} · dernière synchronisation ${heureFr(s.maj)}
      ${nbSources ? `· <b>${nbSources > 1 ? `${nbSources} sources additionnées` : esc(sourcesCollecte(e.data)[0].libelle)}</b>` : e.data.test ? "· <b>données de test</b>" : ""}
      ${api_ ? (auto ? " · resynchronisation automatique toutes les 5 minutes" : " · mémorisez la clé de chaque source pour la resynchronisation automatique") : ""}
      <button class="btn btn-fantome btn-petit" id="maj-tb">${ico("refresh")} ${api_ ? "Synchroniser maintenant" : "Recalculer"}</button>
      <label class="bascule" style="display:inline-flex;margin-left:6px" title="Activé : questionnaires sans pays, secteur ou fonction rejetés, réponses hors cible et entretiens trop rapides à vérifier"><input type="checkbox" id="tb-qc" ${qc ? "checked" : ""} ${e.statut === "valide" ? "disabled" : ""}> Contrôle qualité</label></div>
    ${qc && s.valides != null ? `<div class="kpis-tb kpis-5">
      <div class="carte kpi kpi-principal"><div class="t">Questionnaires retenus</div><div class="v"><span data-compte="${s.realise}">0</span><span style="font-size:15px;color:var(--texte-3)"> / ${s.objectif}</span></div>
        <div class="piste-kpi"><i style="width:${Math.min(100, s.taux)}%"></i></div><div class="s">${nf(s.taux, 0)} % de l'objectif · ${((l) => l.length ? l.reduce((t, z) => t + Math.max(z.objectif - z.realise, 0), 0) : Math.max(s.objectif - s.realise, 0))((s.croisement || []).length ? s.croisement : s.par_zone || [])} places à remplir</div></div>
      <div class="carte kpi"><div class="t">Validés</div><div class="v pos" data-compte="${s.valides}">0</div><div class="s">sans anomalie ou validés</div></div>
      <div class="carte kpi"><div class="t">À vérifier</div><div class="v att" data-compte="${s.a_verifier}">0</div><div class="s">comptés, en attente de décision${[s.hors_cible && `${s.hors_cible} autre fonction ou hors seuil`, s.rapides && `${s.rapides} trop rapides`].filter(Boolean).map((x) => ` · ${x}`).join("")}</div></div>
      <div class="carte kpi"><div class="t">Rejetés</div><div class="v neg" data-compte="${s.rejetes}">0</div><div class="s">non comptés (pays, secteur ou fonction manquant)${s.refus ? ` · ${s.refus} refus` : ""}</div></div>
      <div class="carte kpi"><div class="t">Partiels à finir</div><div class="v" data-compte="${s.partiels || 0}">0</div><div class="s">à reprendre avec le répondant</div></div>
    </div>
    <div class="aide" style="margin:-4px 0 14px;font-size:12.5px">${s.brut} questionnaires complets reçus · écart au calendrier ${ecart > 0 ? "+" : ""}${ecart} (${s.prevu_a_date} prévus à date)${s.duree_mediane != null ? ` · durée médiane ${nf(s.duree_mediane, 1)} min` : ""}</div>` : `<div class="kpis-tb kpis-5">
      <div class="carte kpi"><div class="t">Questionnaires reçus</div><div class="v" data-compte="${s.brut}">0</div><div class="s">${[qc && s.hors_cible && `${s.hors_cible} hors cible`, s.refus && `${s.refus} refus`, qc && s.rapides && `${s.rapides} trop rapides`].filter(Boolean).join(" · ") || "tous exploitables"}</div></div>
      <div class="carte kpi"><div class="t">${qc ? "Questionnaires valides" : "Questionnaires renseignés"}</div><div class="v"><span data-compte="${s.realise}">0</span><span style="font-size:15px;color:var(--texte-3)"> / ${s.objectif}</span></div><div class="s">${nf(s.taux, 1)} % de l'objectif</div></div>
      <div class="carte kpi"><div class="t">Écart au calendrier</div><div class="v" data-compte="${ecart}" data-prefixe="${ecart > 0 ? "+" : ""}">0</div><div class="s ${ecart >= 0 ? "pos" : "neg"}">${s.prevu_a_date} prévus à date</div></div>
      <div class="carte kpi"><div class="t">Taux de validité</div><div class="v" data-compte="${s.taux_completion}" data-dec="1" data-suffixe=" %">0</div><div class="s">${s.realise} valides sur ${s.brut} reçus</div></div>
      <div class="carte kpi"><div class="t">Durée médiane</div><div class="v" ${s.duree_mediane != null ? `data-compte="${s.duree_mediane}" data-dec="1" data-suffixe=" min"` : ""}>–</div><div class="s">plafond 15 min</div></div>
    </div>`}
    ${(s.par_zone || []).some((x) => typeof CARTE_AFRIQUE !== "undefined" && CARTE_AFRIQUE.pays[x.code]) ? `
    <div class="grille-tb grille-carte">
      <div class="carte"><div class="carte-titre"><h3>Carte des pays</h3><span class="aide" style="font-size:11.5px">part de l'objectif atteinte</span></div>
        <div class="carte-corps">${carteSuivi(s.par_zone)}</div></div>
      <div class="carte"><div class="carte-titre"><h3>Par pays</h3></div>
        <div class="carte-corps barres">${[...s.par_zone].sort((a, b) => b.taux - a.taux).map((x) => barre(x.zone, x.realise, x.objectif)).join("")}</div></div>
    </div>` : ""}
    ${croix.length ? (() => {
      // une cellule = réalisé, couleur selon l'état ; Reste = places à remplir (un dépassement ne compense pas une case vide)
      const etat = (r, o) => (r === 0 ? "vide" : r < o ? "cours" : r === o ? "atteint" : "depasse");
      const reste = (l) => l.reduce((a, x) => a + Math.max(x.objectif - x.realise, 0), 0);
      const somme = (l, k) => l.reduce((a, x) => a + x[k], 0);
      const parSect = sects.map((p) => croix.filter((x) => x.secteur === p));
      return `<div class="carte" style="margin-bottom:16px"><div class="carte-titre"><h3>Croisement ${zoneMot.toLowerCase()} × secteur</h3><span class="aide" style="font-size:11.5px">réalisé par case · total réalisé / objectif · reste à faire</span></div>
      <div class="carte-corps"><div class="grille-tab"><table class="croix"><thead><tr><th>${zoneMot}</th>${sects.map((p) => `<th title="${esc(p)}">${esc(court(p))}</th>`).join("")}<th>Total</th><th>Reste</th></tr></thead><tbody>
        ${zones.map((zn) => { const l = croix.filter((x) => x.zone === zn);
          return `<tr><th>${esc(zn)}</th>${sects.map((p) => { const q = l.find((x) => x.secteur === p);
            return q ? `<td><span class="cx ${etat(q.realise, q.objectif)}" title="${esc(zn)} · ${esc(p)} : ${q.realise} / ${q.objectif}">${q.realise}</span></td>` : "<td></td>"; }).join("")}
            <td class="cx-tot"><b>${somme(l, "realise")}</b>/${somme(l, "objectif")}</td><td class="cx-reste">${reste(l)}</td></tr>`; }).join("")}
      </tbody><tfoot><tr><th>Total</th>${parSect.map((l) => `<td><b>${somme(l, "realise")}</b><span class="cx-obj">/${somme(l, "objectif")}</span></td>`).join("")}
        <td class="cx-tot"><b>${somme(croix, "realise")}</b></td><td class="cx-reste"><b>${reste(croix)}</b></td></tr></tfoot></table></div></div></div>`; })() : ""}
    ${pli("cumul", "Avancement cumulé", `<span class="legende-graph"><span><i style="background:var(--encre)"></i>Prévu</span><span><i style="background:var(--bleu)"></i>Réalisé</span></span>`, graphCumul(s))}
    ${(s.par_source || []).length ? pli("sources", "Par source de collecte", qc && s.valides != null ? "retenus / reçus ; part des retenus" : "valides / reçus ; part des valides",
      s.par_source.map((x) => `<div class="barre-l"><span class="lbl" title="${esc(x.source)}">${esc(x.source)}</span><span class="piste"><i class="ok" style="width:${Math.min(100, x.part || 0)}%"></i></span><span class="chf">${x.valides} / ${x.recus} · ${nf(x.part || 0, 0)} %</span></div>`).join(""), "carte-corps barres") : ""}
    <div class="grille-tb grille-plis">
      ${(s.par_secteur || []).length ? pli("secteurs", "Par secteur", "objectif réparti à parts égales",
        [...s.par_secteur].sort((a, b) => b.realise - a.realise).map((x) => barre(x.secteur, x.realise, x.objectif)).join(""), "carte-corps barres") : ""}
      ${pli("profils", "Par profil de dirigeant", "", `${s.par_profil.map((x) => barre(x.profil, x.realise, x.objectif)).join("")}
          ${qc && s.hors_cible && s.valides == null ? `<p class="aide" style="margin:6px 0 0;font-size:12px">${s.hors_cible} réponse(s) hors cible (autre fonction ou entreprise sous le seuil), non comptées.</p>` : ""}`, "carte-corps barres")}
    </div>
    ${(s.par_collecteur || []).length ? pli("collecteurs", "Collecteurs", "tels qu'enregistrés dans les réponses",
      `<div class="grille-tab"><table><thead><tr><th>Collecteur</th><th style="text-align:right">${qc ? (s.valides != null ? "Retenus" : "Valides") : "Renseignés"}</th><th style="text-align:right">Reçus</th>${qc ? '<th style="text-align:right">Écartés</th>' : ""}<th>Pays principaux</th><th>Dernier envoi</th></tr></thead><tbody>
        ${s.par_collecteur.map((c) => `<tr><td><b>${esc(c.nom)}</b></td><td style="text-align:right">${c.valides}</td><td style="text-align:right">${c.recus}</td>${qc ? `<td style="text-align:right">${c.ecartes || "–"}</td>` : ""}<td>${esc(c.pays.join(", ")) || "–"}</td><td>${c.dernier ? dateFr(c.dernier) : "–"}</td></tr>`).join("")}
      </tbody></table></div>`) : ""}
    ${s.par_enqueteur.length ? pli("enqueteurs", "Par enquêteur du plan", "trait = prévu à date",
      s.par_enqueteur.map((x) => barre(`${x.nom} · ${x.zone}`, x.realise, x.objectif, x.prevu)).join(""), "carte-corps barres") : ""}
    ${qc ? pli("incidents", "Incidents et qualité des données", s.incidents.length ? `${s.incidents.length} point${s.incidents.length > 1 ? "s" : ""}` : "",
      s.incidents.length ? `<ul class="incidents" style="margin:0;padding-left:18px">${s.incidents.map((i) => `<li>${esc(i)}</li>`).join("")}</ul>` : `<span class="aide">Aucun incident relevé.</span>`) : ""}`;
  z.classList.add("tb-anime");
  z.querySelectorAll("details.pli").forEach((d) => d.addEventListener("toggle", () => (S.tbPlis[d.dataset.pli] = d.open)));
  A.compter(z);
  z.querySelectorAll(".barre-l .piste i").forEach((b, k) => (b.style.animationDelay = `${200 + k * 50}ms`));
  const synchroniser = async () => {
    const avant = s.brut;
    const r = await api("POST", `/api/projets/${S.projet.slug}/collecte/actualiser`);
    const apres = (r.etapes.collecte.data.stats || {}).brut || 0;
    return { r, nouveaux: apres - avant };
  };
  $("#tb-qc").onchange = (ev) => occupe(ev.currentTarget, async () => {
    const r = await api("PUT", `/api/projets/${S.projet.slug}/etapes/collecte/data`, { controle_qualite: ev.currentTarget.checked });
    majProjet(r, ev.currentTarget.checked ? "Contrôle qualité activé : hors cible et entretiens trop rapides écartés." : "Suivi seul : toutes les réponses renseignées sont comptées.");
  });
  $("#maj-tb").onclick = (ev) => occupe(ev.currentTarget, async () => {
    const { r, nouveaux } = await synchroniser();
    majProjet(r, api_ ? (nouveaux > 0 ? `${nouveaux} nouvelle(s) soumission(s) reçue(s).` : "Aucune nouvelle soumission.") : "Tableau de bord recalculé.");
  });
  // resynchronisation automatique tant que le tableau de bord reste affiché (onglet visible, rien en cours d'édition)
  if (auto) A.intervalle(async () => {
    if (document.hidden || S.sale || S.etape !== "collecte" || S.onglet !== "tableau") return;
    try {
      const { r, nouveaux } = await synchroniser();
      if (nouveaux > 0) majProjet(r, `${nouveaux} nouvelle(s) soumission(s) reçue(s).`);
    } catch (err) { /* nouvel essai au prochain passage */ }
  }, 5 * 60 * 1000);
}

/** Rappels de contrôle : tirage par enquêteur, résultats, enquêteurs à surveiller. */
const STATUTS_RAPPEL = { a_faire: "À faire", confirme: "Confirmé", ecart: "Confirmé avec écarts", injoignable: "Injoignable", refus: "Refuse le rappel", non_realise: "Entretien non réalisé" };
function ongletRappels(z, e) {
  const p = S.projet;
  const sy = e.rappels_synthese || { lignes: [], total: {}, part: 10, contact: true, alertes: [] };
  const rs = (e.data && e.data.rappels) || [];
  const t = sy.total || {};
  const filtre = S.filtreRappels || "a_faire";
  const vus = rs.filter((r) => filtre === "tous" || (filtre === "a_faire" ? r.statut === "a_faire" : r.statut !== "a_faire"));
  const court = (q) => (q.length > 60 ? q.slice(0, 58) + "…" : q);
  z.className = "carte-corps";
  z.innerHTML = `
    ${sy.contact ? "" : `<div class="bandeau alerte">${ico("alert")}<div><b>Le questionnaire de cette étude ne recueille pas de contact pour le rappel.</b>
      Rouvrez l'étape Questionnaire et mettez-la à jour : trois questions sont ajoutées en fin de questionnaire (accord pour être rappelé, entreprise, téléphone).
      En attendant, demandez les coordonnées du répondant à l'enquêteur concerné, à partir de l'identifiant de la réponse.</div></div>`}
    <div class="bandeau info">${ico("info")}<div>Datatym rappelle <b>${nf(sy.part)} %</b> des répondants (part prévue au budget), au moins un par enquêteur, pour vérifier que l'entretien a bien eu lieu.
      Un entretien déclaré <b>non réalisé</b> est retiré de la base : il ne compte plus dans les résultats ni dans la paie.</div></div>
    <div class="kpis-tb" style="grid-template-columns:repeat(4,1fr)">
      ${[["Rappels tirés", t.tires || 0, ""], ["Rappels réalisés", t.faits || 0, `${(t.tires || 0) - (t.faits || 0)} à faire`],
         ["Taux de confirmation", t.taux_confirmation == null ? "–" : `${nf(t.taux_confirmation, 1)} %`, "parmi les répondants joints"],
         ["Entretiens non réalisés", t.non_realise || 0, "retirés de la base"]]
        .map(([l, v, s_]) => `<div class="carte kpi"><div class="t">${l}</div><div class="v" style="font-size:22px">${v}</div>${s_ ? `<div class="s">${s_}</div>` : ""}</div>`).join("")}
    </div>
    <div class="actions" style="margin:0 0 16px;flex-wrap:wrap;align-items:center;gap:10px">
      <button class="btn btn-primaire" id="tirer-rappels">${ico("refresh")} ${rs.length ? "Tirer les rappels des nouvelles réponses" : "Tirer les rappels"}</button>
      ${rs.length ? `<a class="btn" href="/api/projets/${p.slug}/rappels.xlsx">${ico("download")} Fiche de rappel (Excel)</a>` : ""}
    </div>
    ${sy.lignes.length ? `<div class="lib" style="margin-bottom:6px">Par enquêteur ${sy.alertes.length ? `<span class="tag" style="color:var(--rouge)">${sy.alertes.length} à surveiller</span>` : ""}</div>
    <div class="grille-tab" style="margin-bottom:18px"><table><thead><tr><th>Enquêteur</th><th>Tirés</th><th>Faits</th><th>Confirmés</th><th>Écarts</th><th>Non réalisés</th><th>Injoignables / refus</th><th>Confirmation</th></tr></thead><tbody>
      ${sy.lignes.map((l) => `<tr${l.alerte ? ' style="background:var(--rouge-50)"' : ""}><td><b>${esc(l.collecteur)}</b>${l.alerte ? ` <span class="tag" style="color:var(--rouge)">À surveiller</span>` : ""}</td>
        <td>${l.tires}</td><td>${l.faits}</td><td>${l.confirme}</td><td>${l.ecart}</td><td>${l.non_realise ? `<b style="color:var(--rouge)">${l.non_realise}</b>` : 0}</td>
        <td>${l.injoignable + l.refus}</td><td>${l.taux_confirmation == null ? "–" : `${nf(l.taux_confirmation, 0)} %`}</td></tr>`).join("")}
    </tbody></table></div>` : ""}
    ${rs.length ? `<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;gap:10px;flex-wrap:wrap">
      <div class="lib">Rappels</div>
      <select class="saisie petite" id="filtre-rappels" style="width:auto">${[["a_faire", "À faire"], ["faits", "Réalisés"], ["tous", "Tous"]].map(([k, l]) => `<option value="${k}" ${filtre === k ? "selected" : ""}>${l}</option>`).join("")}</select></div>
    <div class="grille-tab"><table><thead><tr><th>Réponse</th><th>Enquêteur</th><th>Contact</th><th>À revérifier</th><th>Résultat</th><th>Commentaire</th></tr></thead><tbody>
      ${vus.map((r) => `<tr>
        <td><b>${esc(r.id)}</b><div class="aide" style="font-size:11.5px">${r.date ? esc(r.date) : ""}${r.duree ? ` · ${esc(r.duree)} min` : ""}</div></td>
        <td>${esc(r.collecteur)}<div class="aide" style="font-size:11.5px">${esc(r.zone)} · ${esc(r.profil)}</div></td>
        <td>${r.contact.telephone ? `<a href="tel:${esc(r.contact.telephone.split(" ").join(""))}">${esc(r.contact.telephone)}</a>` : `<span class="aide">${r.contact.accord === "non" ? "a refusé le rappel" : "à demander à l'enquêteur"}</span>`}
          ${r.contact.entreprise ? `<div class="aide" style="font-size:11.5px">${esc(r.contact.entreprise)}</div>` : ""}</td>
        <td style="font-size:12px;max-width:320px">${r.verifs.map((v) => `<div><span class="aide">${esc(court(v.question))}</span> <b>${esc(v.reponse)}</b></div>`).join("")}</td>
        <td><select class="saisie petite" data-rap="${esc(r.id)}" style="width:auto">${Object.entries(STATUTS_RAPPEL).map(([k, l]) => `<option value="${k}" ${r.statut === k ? "selected" : ""}>${l}</option>`).join("")}</select></td>
        <td><input class="saisie petite" data-com="${esc(r.id)}" value="${esc(r.commentaire || "")}" placeholder="Remarque…"></td></tr>`).join("")
        || `<tr><td colspan="6" class="aide">Aucun rappel dans cette liste.</td></tr>`}
    </tbody></table></div>` : `<div class="vide">${ico("check")}<div>Aucun rappel tiré pour l'instant.</div></div>`}`;
  $("#tirer-rappels").onclick = (ev) => occupe(ev.currentTarget, async () => {
    const n = rs.length;
    const r = await api("POST", `/api/projets/${p.slug}/rappels/tirer`);
    const ajout = ((r.etapes.collecte.data || {}).rappels || []).length - n;
    majProjet(r, ajout ? `${ajout} entretien(s) à rappeler.` : "Aucun nouvel entretien à tirer : la part prévue est déjà atteinte pour chaque enquêteur.");
  });
  const f = $("#filtre-rappels");
  if (f) f.onchange = () => { S.filtreRappels = f.value; ongletRappels(z, S.projet.etapes.collecte); };
  const enregistrer = async (id, statut, commentaire) => {
    try {
      const r = await api("PUT", `/api/projets/${p.slug}/rappels/${encodeURIComponent(id)}`, { statut, commentaire });
      majProjet(r, statut === "non_realise" ? "Entretien non réalisé : il est retiré de la base, le tableau de bord est recalculé." : "Rappel enregistré.");
    } catch (err) { toast(err.message, "erreur"); }
  };
  const champ = (attr, id) => [...z.querySelectorAll(`[${attr}]`)].find((x) => x.getAttribute(attr) === id);
  z.querySelectorAll("[data-rap]").forEach((sel) => (sel.onchange = () => enregistrer(sel.dataset.rap, sel.value, champ("data-com", sel.dataset.rap).value)));
  z.querySelectorAll("[data-com]").forEach((inp) => (inp.onchange = () => enregistrer(inp.dataset.com, champ("data-rap", inp.dataset.com).value, inp.value)));
}

/** Pré-test du questionnaire : entretiens tests, durée observée, problèmes relevés et suite donnée. */
const PT_TYPES = { comprehension: "Question mal comprise", formulation: "Formulation à revoir", modalite: "Modalité manquante ou inutile", longueur: "Trop long, fatigue", filtre: "Filtre ou enchaînement incorrect", sensible: "Question sensible, refus", technique: "Problème dans l'outil" };
const PT_ACTIONS = { reformuler: "Reformuler la question", ajouter_modalite: "Ajouter ou retirer une modalité", supprimer: "Supprimer la question", deplacer: "Revoir l'ordre", filtre: "Corriger le filtre", outil: "Corriger le formulaire", aucune: "Aucune modification" };
const PT_STATUTS = { a_traiter: "À traiter", corrige: "Corrigé", sans_suite: "Sans suite" };
const PT_MODES = { terrain: "Face à face", telephone: "Téléphone", digital: "En ligne" };
function editeurPretest(z, e) {
  const p = S.projet;
  if (!S.travail) S.travail = clone(p.pretest || { entretiens: [], problemes: [], conclusion: "" });
  const W = S.travail;
  const sy = e.pretest_synthese || {};
  const qs = (e.data || {}).questions_plates || [];
  const profils = (e.data || {}).profils || [];
  const opts = (o, v) => Object.entries(o).map(([k, l]) => `<option value="${k}" ${v === k ? "selected" : ""}>${esc(l)}</option>`).join("");
  const court = (t) => (t.length > 60 ? t.slice(0, 58) + "…" : t);
  z.className = "carte-corps";
  z.innerHTML = `
    <div class="bandeau info">${ico("info")}<div>Avant de valider le questionnaire, faites-le passer à <b>5 à 10 répondants de la cible</b>, dans les conditions réelles (même outil, même mode),
      en couvrant chaque profil. Notez la durée et chaque difficulté, puis corrigez les questions dans l'onglet <b>Questions</b>. <b>Le questionnaire que vous validez ensuite devient le questionnaire final</b> ; s'il n'y a rien à corriger, le fichier reste le même.</div></div>
    ${e.final ? `<div class="bandeau info">${ico("check")}<div><b>Questionnaire final : version ${e.version}</b>, validée le ${heureFr(e.valide_le)} après le pré-test. Ses fichiers sont dans les livrables ; déployez cette version sur l'outil de collecte.</div></div>` : ""}
    ${(p.pretest || {}).version_testee ? `<div class="aide" style="margin:0 0 14px;font-size:12.5px"><b>Version testée conservée</b> (v${p.pretest.version_testee.version}, archivée le ${esc(p.pretest.version_testee.date)}) :
      ${p.pretest.version_testee.fichiers.map((f) => `<a href="/api/projets/${p.slug}/pretest/testee/${encodeURIComponent(f.fichier)}">${esc(f.nom)}</a>`).join(" · ")}</div>` : ""}
    ${sy.a_traiter && e.statut !== "valide" ? `<div class="bandeau alerte">${ico("alert")}<div><b>${sy.a_traiter > 1 ? `${sy.a_traiter} ajustements à apporter` : "Un ajustement à apporter"}</b> avant de valider le questionnaire.</div></div>` : ""}
    ${sy.a_traiter && e.statut === "valide" ? `<div class="bandeau alerte">${ico("alert")}<div>Le questionnaire est validé mais <b>${sy.a_traiter > 1 ? `${sy.a_traiter} ajustements relevés` : "un ajustement relevé"}</b> au pré-test ${sy.a_traiter > 1 ? "restent" : "reste"} à traiter : rouvrez l'étape pour corriger les questions.</div></div>` : ""}
    <div class="kpis-tb" style="grid-template-columns:repeat(4,1fr)">
      ${[["Entretiens tests", sy.entretiens || 0, "5 à 10 recommandés"], ["Durée moyenne", sy.duree_moyenne ? `${nf(sy.duree_moyenne, 1)} min` : "–", sy.duree_estimee ? `estimée : ${sy.duree_estimee} min` : ""],
         ["Problèmes relevés", sy.problemes || 0, sy.questions > 1 ? `${sy.questions} questions concernées` : `${sy.questions || 0} question concernée`], ["À traiter", sy.a_traiter || 0, sy.corriges > 1 ? `${sy.corriges} corrigés` : `${sy.corriges || 0} corrigé`]]
        .map(([l, v, s_]) => `<div class="carte kpi"><div class="t">${l}</div><div class="v" style="font-size:22px">${v}</div><div class="s">${s_}</div></div>`).join("")}
    </div>
    <div class="actions" style="margin:0 0 18px;gap:10px;flex-wrap:wrap">
      <a class="btn" href="/api/projets/${p.slug}/pretest/xlsx">${ico("download")} Grille d'observation (Excel)</a>
      ${sy.entretiens ? `<a class="btn" href="/api/projets/${p.slug}/pretest/docx">${ico("file")} Rapport de pré-test (Word)</a>` : ""}
    </div>

    <div class="lib" style="margin-bottom:6px">Entretiens réalisés</div>
    <div class="grille-tab" style="margin-bottom:8px"><table><thead><tr><th>Date</th><th>Profil</th><th>Mode</th><th style="width:90px">Durée (min)</th><th>Enquêteur</th><th>Remarque générale</th><th></th></tr></thead><tbody>
      ${W.entretiens.map((x, i) => `<tr>
        <td><input class="saisie petite" type="date" data-e="${i}|date" value="${esc(x.date)}"></td>
        <td><select class="saisie petite" data-e="${i}|profil"><option value="">—</option>${profils.map((pr) => `<option value="${esc(pr.code)}" ${x.profil === pr.code ? "selected" : ""}>${esc(pr.libelle)}</option>`).join("")}</select></td>
        <td><select class="saisie petite" data-e="${i}|mode">${opts(PT_MODES, x.mode)}</select></td>
        <td><input class="saisie petite" type="number" min="0" step="0.5" data-e="${i}|duree" value="${x.duree ?? ""}"></td>
        <td><input class="saisie petite" data-e="${i}|enqueteur" value="${esc(x.enqueteur)}"></td>
        <td><input class="saisie petite" data-e="${i}|remarque" value="${esc(x.remarque)}" placeholder="Accueil, difficultés, ressenti…"></td>
        <td><button class="btn btn-petit" data-suppr-e="${i}" title="Retirer">${ico("trash")}</button></td></tr>`).join("") || `<tr><td colspan="7" class="aide">Aucun entretien saisi.</td></tr>`}
    </tbody></table></div>
    <button class="btn btn-petit" id="pt-aj-e" style="margin-bottom:20px">${ico("plus")} Ajouter un entretien</button>

    <div class="lib" style="margin-bottom:6px">Problèmes relevés</div>
    <div class="grille-tab" style="margin-bottom:8px"><table><thead><tr><th>Question</th><th>Problème</th><th>Observation</th><th>Action</th><th>Statut</th><th></th></tr></thead><tbody>
      ${W.problemes.map((x, i) => `<tr${x.statut === "a_traiter" ? ' style="background:var(--ambre-50)"' : ""}>
        <td><select class="saisie petite" data-pb="${i}|var" style="max-width:240px"><option value="">Questionnaire entier</option>${qs.map((q) => `<option value="${esc(q.var)}" ${x.var === q.var ? "selected" : ""}>${esc(q.num)}. ${esc(court(q.texte))}</option>`).join("")}</select></td>
        <td><select class="saisie petite" data-pb="${i}|type">${opts(PT_TYPES, x.type)}</select></td>
        <td><input class="saisie petite" data-pb="${i}|description" value="${esc(x.description)}" placeholder="Ce qui s'est passé"></td>
        <td><select class="saisie petite" data-pb="${i}|action">${opts(PT_ACTIONS, x.action)}</select></td>
        <td><select class="saisie petite" data-pb="${i}|statut">${opts(PT_STATUTS, x.statut)}</select></td>
        <td style="white-space:nowrap"><button class="btn btn-petit" data-corriger-pb="${i}" title="Ouvrir la question dans l'onglet Questions">${ico("edit")} Corriger</button>
          <button class="btn btn-petit" data-suppr-pb="${i}" title="Retirer">${ico("trash")}</button></td></tr>`).join("") || `<tr><td colspan="6" class="aide">Aucun problème relevé.</td></tr>`}
    </tbody></table></div>
    <button class="btn btn-petit" id="pt-aj-pb" style="margin-bottom:20px">${ico("plus")} Ajouter un problème</button>

    <div class="champ"><label>Conclusion du pré-test</label>
      <textarea class="saisie" id="pt-conclusion" rows="3" placeholder="${esc(sy.conclusion_auto || "")}">${esc(W.conclusion || "")}</textarea>
      <span class="aide" style="font-size:12px">Laissée vide, la conclusion est rédigée automatiquement à partir des entretiens et des problèmes (texte grisé).</span></div>`;
  const champ = (attr, liste) => z.querySelectorAll(`[${attr}]`).forEach((el) => {
    el.oninput = el.onchange = () => {
      const [i, k] = el.getAttribute(attr).split("|");
      liste[Number(i)][k] = el.value;
      S.sale = true;
    };
  });
  champ("data-e", W.entretiens);
  champ("data-pb", W.problemes);
  $("#pt-conclusion").oninput = (ev) => { W.conclusion = ev.target.value; S.sale = true; };
  const redessiner = () => { S.sale = true; editeurPretest(z, e); };
  $("#pt-aj-e").onclick = () => { W.entretiens.push({ date: new Date().toISOString().slice(0, 10), profil: "", mode: "terrain", duree: "", enqueteur: "", remarque: "" }); redessiner(); };
  $("#pt-aj-pb").onclick = () => { W.problemes.push({ var: "", type: "comprehension", description: "", action: "reformuler", statut: "a_traiter" }); redessiner(); };
  z.querySelectorAll("[data-suppr-e]").forEach((b) => (b.onclick = () => { W.entretiens.splice(Number(b.dataset.supprE), 1); redessiner(); }));
  z.querySelectorAll("[data-suppr-pb]").forEach((b) => (b.onclick = () => { W.problemes.splice(Number(b.dataset.supprPb), 1); redessiner(); }));
  // aller corriger : ce qui vient d'être noté est enregistré d'abord, pour ne rien perdre en changeant d'onglet
  z.querySelectorAll("[data-corriger-pb]").forEach((b) => (b.onclick = () => occupe(b, async () => {
    const pb = W.problemes[Number(b.dataset.corrigerPb)];
    try {
      if (S.sale) S.projet = await api("PUT", `/api/projets/${p.slug}/pretest`, W);
      S.sale = false; S.travail = null; S.condEd = null; S.focusVar = pb.var;
      S.onglet = "parametres";
      history.replaceState(null, "", `#/p/${p.slug}/questionnaire/parametres`);
      panneauEtape("questionnaire");
    } catch (err) { toast(err.message, "erreur"); }
  })));
  const pied = document.createElement("div");
  pied.className = "actions";
  pied.style.cssText = "margin-top:18px;gap:10px;flex-wrap:wrap";
  pied.innerHTML = `<button class="btn btn-primaire" id="pt-enreg">${ico("check")} Enregistrer le pré-test</button>
    ${e.statut === "brouillon" || (e.statut === "valide" && !e.final) ? `<button class="btn btn-succes" id="pt-concluant" title="Le questionnaire actuel devient le questionnaire final">${ico("check")} Pré-test concluant : ${e.statut === "valide" ? "ce questionnaire est le final" : "valider ce questionnaire"}</button>` : ""}`;
  z.appendChild(pied);
  const concl = z.querySelector("#pt-concluant");
  if (concl) concl.onclick = async () => {
    if (!W.entretiens.length) return toast("Saisissez au moins un entretien test avant de conclure le pré-test.", "erreur");
    const reste = W.problemes.filter((x) => x.statut === "a_traiter").length;
    if (reste) return toast(`${reste} problème(s) restent à traiter : corrigez-les ou classez-les sans suite.`, "erreur");
    const texte = W.problemes.length ? "Les problèmes relevés ont été traités." : "Aucun problème n'a été relevé : le fichier reste le même.";
    if (!(await confirmer("Pré-test concluant ?", `${texte} Le questionnaire actuel (version ${e.version})${e.statut === "valide" ? "" : " sera validé et"} deviendra le **questionnaire final**.`, "Confirmer"))) return;
    occupe(concl, async () => {
      try { majProjet(await api("POST", `/api/projets/${p.slug}/pretest/concluant`, W), "Pré-test concluant : questionnaire final validé."); }
      catch (err) { toast(err.message, "erreur"); }
    });
  };
  $("#pt-enreg").onclick = (ev) => occupe(ev.currentTarget, async () => {
    try { majProjet(await api("PUT", `/api/projets/${p.slug}/pretest`, W), "Pré-test enregistré."); }
    catch (err) { toast(err.message, "erreur"); }
  });
}

/** Contrôles de l'apurement : chaque constat renvoie vers une action tracée au journal, aucune valeur n'est inventée. */
function blocControles(c, parVar) {
  if (!c || !c.n) return "";
  const ids = (l) => l.map((r) => `<span class="tag" title="${esc(r.collecteur)}">${esc(r.id)}</span>`).join(" ");
  const replie = (l, n = 8) => (l.length <= n ? ids(l) : `${ids(l.slice(0, n))} <details style="display:inline"><summary class="aide" style="display:inline;cursor:pointer">et ${l.length - n} autre(s)</summary>${ids(l.slice(n))}</details>`);
  const total = c.aberrantes.length + c.incoherences.reduce((s, x) => s + x.reponses.length, 0) + c.manquants.reduce((s, x) => s + x.vides, 0) + c.incomplets.length;
  return `
    <div class="lib" style="margin:8px 0 6px">Contrôles des réponses ${total ? `<span class="tag" style="color:var(--ambre)">${total} constat(s)</span>` : `<span class="tag" style="color:var(--vert)">aucun constat</span>`}</div>
    <div class="aide" style="margin-bottom:10px;font-size:12.5px">Sur les ${c.n} réponses comptées dans les résultats. Aucune valeur n'est inventée : une valeur manquante reste manquante (l'indicateur se calcule sur les répondants renseignés) ; relancez l'enquêteur si la réponse peut être retrouvée.</div>
    ${c.structure.length ? `<div class="bandeau alerte">${ico("alert")}<div><b>${c.structure.length} question(s) ne correspondent pas au formulaire de collecte</b> : ce n'est pas une erreur de saisie mais un écart entre le questionnaire de la plateforme et l'outil (question absente ou filtre différent). Réalignez le questionnaire ; ces questions ne sont pas comptées dans les contrôles ci-dessous.
      <details style="margin-top:6px"><summary style="cursor:pointer">Voir les questions</summary>${c.structure.map((x) => `<div style="margin-top:3px"><b>${esc(x.num)}</b> ${esc(x.question.length > 70 ? x.question.slice(0, 68) + "…" : x.question)} — <span class="aide">${esc(x.motif)}</span></div>`).join("")}</details></div></div>` : ""}

    <div style="font-weight:600;font-size:13px;margin:10px 0 6px">Valeurs inhabituelles (${c.aberrantes.length})</div>
    ${c.aberrantes.length ? `<div class="grille-tab" style="margin-bottom:14px"><table><thead><tr><th>Réponse</th><th>Question</th><th>Valeur</th><th>Constat</th><th></th></tr></thead><tbody>
      ${c.aberrantes.map((x) => `<tr><td><b>${esc(x.id)}</b><div class="aide" style="font-size:11.5px">${esc(x.collecteur)}</div></td><td>${esc(x.num)}</td><td><b>${esc(x.valeur)}</b></td><td>${esc(x.motif)}</td>
        <td style="white-space:nowrap"><button class="btn btn-petit" data-ab-corr="${esc(x.var)}" data-id="${esc(x.id)}">Corriger</button>
        <button class="btn btn-petit" data-ab-vide="${esc(x.var)}" data-id="${esc(x.id)}">Mettre en manquant</button>
        <button class="btn btn-petit" data-ab-ok="${esc(x.var)}" data-id="${esc(x.id)}">Confirmer</button></td></tr>`).join("")}
    </tbody></table></div>` : `<div class="aide" style="margin-bottom:14px">Aucune : nombres dans la norme, codes conformes aux modalités.</div>`}

    <div style="font-weight:600;font-size:13px;margin:10px 0 6px">Incohérences entre questions (${c.incoherences.reduce((s, x) => s + x.reponses.length, 0)})</div>
    ${c.incoherences.length ? `<div class="grille-tab" style="margin-bottom:14px"><table><thead><tr><th>Question</th><th>Constat</th><th>Réponses</th><th></th></tr></thead><tbody>
      ${c.incoherences.map((x) => `<tr><td><b>${esc(x.num)}</b></td><td>${esc(x.motif)}</td><td>${replie(x.reponses)}</td>
        <td><button class="btn btn-petit" data-inc-vider="${esc(x.var)}" data-num="${esc(x.num)}" data-ids="${esc(x.reponses.map((r) => r.id).join(","))}">Retirer ces réponses</button></td></tr>`).join("")}
    </tbody></table></div>` : `<div class="aide" style="margin-bottom:14px">Aucune : chaque réponse respecte les filtres de profil et les conditions d'affichage.</div>`}

    <div style="font-weight:600;font-size:13px;margin:10px 0 6px">Valeurs manquantes (${c.manquants.reduce((s, x) => s + x.vides, 0)})</div>
    ${c.manquants.length ? `<div class="grille-tab" style="margin-bottom:14px"><table><thead><tr><th>Question obligatoire</th><th>Vides</th><th>Remplissage</th><th>Réponses concernées</th><th></th></tr></thead><tbody>
      ${c.manquants.map((x) => `<tr><td><b>${esc(x.num)}</b> ${esc(x.question.length > 60 ? x.question.slice(0, 58) + "…" : x.question)}</td><td>${x.vides} / ${x.attendues}</td><td>${nf(x.taux, 0)} %</td><td>${replie(x.reponses, 6)}</td>
        <td>${x.vides === 1 ? `<button class="btn btn-petit" data-ab-corr="${esc(x.var)}" data-id="${esc(x.reponses[0].id)}">Renseigner</button>` : ""}</td></tr>`).join("")}
    </tbody></table></div>` : `<div class="aide" style="margin-bottom:14px">Aucune : toutes les questions obligatoires sont renseignées.</div>`}

    <div style="font-weight:600;font-size:13px;margin:10px 0 6px">Questionnaires incomplets (${c.incomplets.length})</div>
    ${c.incomplets.length ? `<div class="grille-tab" style="margin-bottom:18px"><table><thead><tr><th>Réponse</th><th>Enquêteur</th><th>Questions renseignées</th><th></th></tr></thead><tbody>
      ${c.incomplets.map((x) => `<tr><td><b>${esc(x.id)}</b></td><td>${esc(x.collecteur)}</td><td>${nf(x.taux, 0)} % <span class="aide" style="font-size:11.5px">(${x.vides} vide(s) sur ${x.attendues})</span></td>
        <td><button class="btn btn-petit" data-ecarter-inc="${esc(x.id)}" data-taux="${nf(x.taux, 0)}">${ico("trash")} Écarter</button></td></tr>`).join("")}
    </tbody></table></div>` : `<div class="aide" style="margin-bottom:18px">Aucun : chaque questionnaire compté renseigne au moins ${c.seuil} % des questions qui le concernent.</div>`}`;
}

/** Apurement : recodage des « Autre », doublons, corrections tracées, base finale figée pour le rapport. */
async function ongletApurement(z, e) {
  const p = S.projet;
  z.className = "carte-corps";
  z.innerHTML = `<div class="chargement"></div>`;
  let d;
  const jeton = (z.dataset.rendu = String(Date.now() + Math.random()));
  try { d = await api("GET", `/api/projets/${p.slug}/apurement`); }
  catch (err) { z.innerHTML = `<div class="bandeau alerte">${ico("alert")}<div>${esc(err.message)}</div></div>`; return; }
  // un affichage plus récent de l'onglet (après une action) a pris la place : celui-ci s'arrête
  if (!z.isConnected || z.dataset.rendu !== jeton) return;
  if (!(e.data && e.data.stats)) {
    z.innerHTML = `<div class="vide">${ico("base")}<div>Aucune réponse importée : l'apurement commence dès la première synchronisation.</div></div>`;
    return;
  }
  const qs = (p.etapes.questionnaire.data || {}).questions_plates || [];
  const parVar = Object.fromEntries(qs.map((q) => [q.var, q]));
  const libVal = (v, val) => {
    const q = parVar[v];
    if (!val) return "(vide)";
    if (!q || !(q.modalites || []).length) return val;
    return String(val).split(" ").map((c) => (q.modalites.find((m) => m.code === c) || { label: c }).label).join(", ");
  };
  const sy = d.synthese;
  const fig = sy.figee;
  const aTraiter = d.autres.reduce((s, q) => s + q.items.filter((i) => !i.code).length, 0);
  const totalAutres = d.autres.reduce((s, q) => s + q.items.length, 0);
  const choixQ = qs.filter((q) => !["id_enqueteur"].includes(q.id));
  const action = async (act, corps, msg) => {
    try { majProjet(await api("POST", `/api/projets/${p.slug}/apurement/${act}`, corps), msg); }
    catch (err) { toast(err.message, "erreur"); }
  };
  z.innerHTML = `
    <div class="bandeau info">${ico("info")}<div>Les corrections ne modifient jamais les réponses reçues : elles sont rejouées à chaque lecture et tracées dans un journal.
      Une fois l'apurement terminé, <b>figez la base finale</b> : le rapport et la restitution s'appuient sur elle, même si de nouvelles réponses arrivent ensuite.</div></div>
    ${fig && sy.nouvelles ? `<div class="bandeau alerte">${ico("alert")}<div><b>${sy.nouvelles} nouvelle(s) réponse(s)</b> reçue(s) depuis le gel du ${heureFr(fig.date)} : elles ne figurent pas dans la base finale. Mettez la base figée à jour si elles doivent compter.</div></div>` : ""}
    ${fig ? "" : blocAgent("apurement", "Agent d'apurement", "Nettoie la base : recodage des « Autre (préciser) », noms d'un même collecteur, doublons, valeurs inhabituelles, incohérences et questionnaires incomplets ; vous cochez ce que vous appliquez.", "Proposer")}
    <div class="kpis-tb" style="grid-template-columns:repeat(4,1fr)">
      ${[["Corrections", sy.corrections, "valeurs modifiées"], ["Réponses écartées", sy.exclusions, "doublons, incohérences"],
         ["« Autre » recodés", sy.recodages, aTraiter ? `${aTraiter} ${aTraiter > 1 ? "textes" : "texte"} à traiter` : totalAutres ? "tous traités" : "aucun texte saisi"],
         ["Base finale", fig ? `v${fig.version}` : "Non figée", fig ? `${fig.valides} valides · ${heureFr(fig.date)}` : "le rapport suit les données du moment"]]
        .map(([l, v, s_]) => `<div class="carte kpi"><div class="t">${l}</div><div class="v" style="font-size:22px">${v}</div><div class="s">${s_}</div></div>`).join("")}
    </div>
    <div class="actions" style="margin:0 0 20px;flex-wrap:wrap;gap:10px">
      <button class="btn btn-primaire" id="apu-figer">${ico("lock")} ${fig ? "Mettre à jour la base figée" : "Figer la base finale"}</button>
      ${fig ? `<button class="btn" id="apu-defiger">${ico("unlock")} Défiger</button>` : ""}
      <a class="btn" href="/api/projets/${p.slug}/apurement.xlsx">${ico("download")} Base apurée et journal (Excel)</a>
    </div>

    <div class="lib" style="margin-bottom:6px">Réponses « Autre (préciser) » à recoder</div>
    ${d.autres.length ? d.autres.map((q) => `<div class="grille-tab" style="margin-bottom:14px"><table><thead><tr><th colspan="3">${esc(q.num)}. ${esc(q.question)}</th></tr>
      <tr><th>Texte saisi</th><th style="width:70px">Nombre</th><th style="width:300px">Recoder en</th></tr></thead><tbody>
      ${q.items.map((i) => `<tr${i.code ? "" : ' style="background:var(--ambre-50)"'}><td>${esc(i.texte)}</td><td>${i.n}</td><td>
        <select class="saisie petite" data-recode="${esc(q.var)}" data-cle="${esc(i.cle)}">
          <option value="" ${!i.code ? "selected" : ""}>— À traiter —</option>
          ${q.modalites.map((m) => `<option value="${esc(m.code)}" ${i.code === m.code ? "selected" : ""}>${esc(m.label)}</option>`).join("")}
          <option value="autre" ${i.code === "autre" ? "selected" : ""}>Laisser en « Autre »</option></select></td></tr>`).join("")}
      </tbody></table></div>`).join("") : `<div class="aide" style="margin-bottom:18px">Aucune réponse « Autre » précisée pour l'instant.</div>`}

    <div class="lib" style="margin:8px 0 6px">Doublons possibles ${d.doublons.length ? `<span class="tag" style="color:var(--ambre)">${d.doublons.length} à vérifier</span>` : ""}</div>
    ${d.doublons.length ? `<div class="grille-tab" style="margin-bottom:18px"><table><thead><tr><th>Motif</th><th>Réponses</th></tr></thead><tbody>
      ${d.doublons.map((g) => `<tr><td style="width:240px">${esc(g.motif)}</td><td>${g.reponses.map((r) => `<div style="display:flex;gap:10px;align-items:center;margin:2px 0">
        <b>${esc(r.id)}</b><span class="aide" style="font-size:12px">${esc(r.collecteur)} · ${esc(r.date)}${r.duree ? ` · ${esc(r.duree)} min` : ""}</span>
        <button class="btn btn-petit" data-ecarter="${esc(r.id)}" data-motif="${esc(`Doublon (${g.motif.toLowerCase()})`)}">${ico("trash")} Écarter</button></div>`).join("")}</td></tr>`).join("")}
    </tbody></table></div>` : `<div class="aide" style="margin-bottom:18px">Aucun doublon détecté (même téléphone, même entreprise et même fonction, ou réponses identiques).</div>`}

    ${(() => {
      const cs = d.collecteurs || [];
      if (cs.length < 2) return "";
      const props = cs.filter((c) => c.proposition && !c.vers);
      return `<div class="lib" style="margin:8px 0 6px">Noms des collecteurs ${props.length ? `<span class="tag" style="color:var(--ambre)">${props.length} regroupement${props.length > 1 ? "s" : ""} proposé${props.length > 1 ? "s" : ""}</span>` : ""}</div>
      <p class="aide" style="margin:0 0 8px">Un même enquêteur écrit de plusieurs façons après « Autre enquêteur » : regroupez ses noms sous un seul. Le tableau de bord, le suivi par collecteur et la paie suivent le nom retenu ; un nom regroupé sous un enquêteur de la liste passe sous contrat comme lui.</p>
      ${props.length ? `<div class="actions" style="margin:0 0 10px"><button class="btn btn-petit" id="apu-regr-tout">${ico("check")} Appliquer les ${props.length} proposition${props.length > 1 ? "s" : ""}</button></div>` : ""}
      <div class="grille-tab" style="margin-bottom:18px"><table><thead><tr><th>Nom enregistré</th><th style="width:80px">Réponses</th><th style="width:110px">Statut</th><th style="width:320px">Regrouper sous</th></tr></thead><tbody>
        ${cs.map((c) => `<tr${c.proposition && !c.vers ? ' style="background:var(--ambre-50)"' : ""}><td><b>${esc(c.nom)}</b>${c.proposition && !c.vers ? `<div class="aide" style="font-size:11.5px">proposition : ${esc(c.proposition)}</div>` : ""}</td><td>${c.n}</td>
          <td>${c.hors_liste ? '<span class="tag manuel">hors liste</span>' : '<span class="tag">liste</span>'}</td>
          <td><select class="saisie petite" data-regr="${esc(c.nom)}"><option value="">— Nom distinct —</option>
            ${cs.filter((x) => x.cle !== c.cle && !x.vers).map((x) => `<option value="${esc(x.nom)}" ${c.vers === x.nom ? "selected" : ""}>${esc(x.nom)}</option>`).join("")}</select></td></tr>`).join("")}
      </tbody></table></div>`;
    })()}

    ${blocControles(d.controles, parVar)}

    <div class="lib" style="margin:8px 0 6px" id="apu-form">Corriger ou écarter une réponse</div>
    <div class="grille-3" style="margin-bottom:8px;align-items:end">
      <div class="champ"><label>Identifiant de la réponse</label><input class="saisie" id="apu-id" placeholder="Ex. 889299834"></div>
      <div class="champ"><label>Action</label><select class="saisie" id="apu-type"><option value="corriger">Corriger une valeur</option><option value="_exclure">Écarter la réponse</option></select></div>
      <div class="champ" id="apu-q-champ"><label>Question</label><select class="saisie" id="apu-var">${choixQ.map((q) => `<option value="${esc(q.var)}">${esc(q.num)}. ${esc(q.texte.length > 70 ? q.texte.slice(0, 68) + "…" : q.texte)}</option>`).join("")}</select></div>
      <div class="champ" id="apu-val-champ"><label>Nouvelle valeur</label><span id="apu-val"></span></div>
      <div class="champ" style="grid-column:span 2"><label>Motif (inscrit au journal)</label><input class="saisie" id="apu-motif" placeholder="Ex. erreur de saisie confirmée par l'enquêteur"></div>
    </div>
    <div class="actions" style="margin:0 0 20px"><button class="btn btn-primaire" id="apu-enreg">${ico("check")} Enregistrer</button></div>

    <div class="lib" style="margin-bottom:6px">Journal des corrections</div>
    ${d.journal.length ? `<div class="grille-tab"><table><thead><tr><th>N°</th><th>Date</th><th>Réponse</th><th>Modification</th><th>Motif</th><th></th></tr></thead><tbody>
      ${[...d.journal].reverse().map((c) => `<tr${c.annulee ? ' style="opacity:.55;text-decoration:line-through"' : ""}><td>${c.n}</td><td style="white-space:nowrap">${heureFr(c.date)}</td><td><b>${esc(c.id)}</b></td>
        <td>${c.type === "exclusion" ? "Réponse écartée" : c.type === "confirmation" ? `${esc((parVar[c.var] || {}).num || c.var)} : ${esc(libVal(c.var, c.apres))} confirmée` : `${esc((parVar[c.var] || {}).num || c.var)} : ${esc(libVal(c.var, c.avant))} → <b>${esc(libVal(c.var, c.apres))}</b>`}</td>
        <td>${esc(c.motif)}</td><td>${c.annulee ? `<span class="aide" style="font-size:11.5px">annulée</span>` : `<button class="btn btn-petit" data-annuler="${c.n}">Annuler</button>`}</td></tr>`).join("")}
    </tbody></table></div>` : `<div class="aide">Aucune correction pour l'instant.</div>`}`;

  // valeur : liste des modalités pour une question fermée, saisie libre sinon
  const champValeur = () => {
    const q = parVar[$("#apu-var").value] || {};
    const mods = q.modalites || [];
    $("#apu-val").innerHTML = !mods.length ? `<input class="saisie" id="apu-v">`
      : q.type === "select_multiple" ? `<select class="saisie" id="apu-v" multiple size="${Math.min(mods.length, 5)}">${mods.map((m) => `<option value="${esc(m.code)}">${esc(m.label)}</option>`).join("")}</select>`
      : `<select class="saisie" id="apu-v">${mods.map((m) => `<option value="${esc(m.code)}">${esc(m.label)}</option>`).join("")}</select>`;
  };
  champValeur();
  $("#apu-var").onchange = champValeur;
  $("#apu-type").onchange = () => {
    const ex = $("#apu-type").value === "_exclure";
    $("#apu-q-champ").style.display = $("#apu-val-champ").style.display = ex ? "none" : "";
  };
  $("#apu-enreg").onclick = (ev) => occupe(ev.currentTarget, async () => {
    const ex = $("#apu-type").value === "_exclure";
    const v = $("#apu-v");
    const valeur = v.multiple ? [...v.selectedOptions].map((o) => o.value).join(" ") : v.value;
    await action("corriger", { id: $("#apu-id").value.trim(), var: ex ? "_exclure" : $("#apu-var").value, valeur, motif: $("#apu-motif").value },
      ex ? "Réponse écartée : le tableau de bord est recalculé." : "Correction enregistrée au journal.");
  });
  lierAgent(z, "apurement", rendreAgentApurement(majProjet));
  z.querySelectorAll("[data-recode]").forEach((s) => (s.onchange = () => action("recoder", { var: s.dataset.recode, cle: s.dataset.cle, code: s.value }, "Recodage enregistré.")));
  z.querySelectorAll("[data-regr]").forEach((s) => (s.onchange = () => action("regrouper", { nom: s.dataset.regr, vers: s.value },
    s.value ? `« ${s.dataset.regr} » regroupé sous « ${s.value} ».` : "Regroupement annulé.")));
  if ($("#apu-regr-tout")) $("#apu-regr-tout").onclick = (ev) => occupe(ev.currentTarget, () => action("regrouper",
    { paires: (d.collecteurs || []).filter((c) => c.proposition && !c.vers).map((c) => [c.nom, c.proposition]) }, "Noms de collecteurs regroupés."));
  z.querySelectorAll("[data-ecarter]").forEach((b) => (b.onclick = async () => {
    if (!(await confirmer("Écarter cette réponse ?", `La réponse ${b.dataset.ecarter} sera retirée de la base (résultats et paie). L'opération reste annulable depuis le journal.`, "Écarter", "btn-danger"))) return;
    action("corriger", { id: b.dataset.ecarter, var: "_exclure", motif: b.dataset.motif }, "Réponse écartée.");
  }));
  // contrôles : préremplir le formulaire, vider, confirmer, écarter
  const preremplir = (id, v) => {
    $("#apu-type").value = "corriger"; $("#apu-type").onchange();
    $("#apu-id").value = id; $("#apu-var").value = v; champValeur();
    $("#apu-form").scrollIntoView({ behavior: "smooth", block: "center" });
    $("#apu-motif").focus();
  };
  z.querySelectorAll("[data-ab-corr]").forEach((b) => (b.onclick = () => preremplir(b.dataset.id, b.dataset.abCorr)));
  z.querySelectorAll("[data-ab-vide]").forEach((b) => (b.onclick = () => action("corriger", { id: b.dataset.id, var: b.dataset.abVide, valeur: "", motif: "Valeur aberrante mise en manquant" }, "Valeur mise en manquant.")));
  z.querySelectorAll("[data-ab-ok]").forEach((b) => (b.onclick = () => action("confirmer", { id: b.dataset.id, var: b.dataset.abOk, motif: "Valeur inhabituelle vérifiée et confirmée" }, "Valeur confirmée : elle n'est plus signalée.")));
  z.querySelectorAll("[data-inc-vider]").forEach((b) => (b.onclick = async () => {
    const ids = b.dataset.ids.split(",");
    if (!(await confirmer("Retirer ces réponses hors filtre ?", `${ids.length} réponse(s) à la question ${b.dataset.num} seront vidées : la question ne concernait pas ces répondants. L'opération reste annulable depuis le journal.`, "Retirer", "btn-primaire"))) return;
    action("corriger_lot", { ids, var: b.dataset.incVider, valeur: "", motif: "Réponse donnée hors du filtre de la question" }, "Réponses hors filtre retirées.");
  }));
  z.querySelectorAll("[data-ecarter-inc]").forEach((b) => (b.onclick = async () => {
    if (!(await confirmer("Écarter ce questionnaire incomplet ?", `La réponse ${b.dataset.ecarterInc} sera retirée de la base (résultats et paie). L'opération reste annulable depuis le journal.`, "Écarter", "btn-danger"))) return;
    action("corriger", { id: b.dataset.ecarterInc, var: "_exclure", motif: `Questionnaire incomplet (${b.dataset.taux} % des questions renseignées)` }, "Questionnaire écarté.");
  }));
  z.querySelectorAll("[data-annuler]").forEach((b) => (b.onclick = () => action("annuler", { n: Number(b.dataset.annuler) }, "Correction annulée.")));
  $("#apu-figer").onclick = async (ev) => {
    if (aTraiter && !(await confirmer("Des « Autre » restent à traiter", `${aTraiter} texte(s) n'ont pas encore été recodés. Figer quand même ?`, "Figer", "btn-primaire"))) return;
    occupe(ev.currentTarget, () => action("figer", {}, "Base finale figée : le rapport s'appuiera sur elle."));
  };
  const df_ = $("#apu-defiger");
  if (df_) df_.onclick = (ev) => occupe(ev.currentTarget, () => action("defiger", {}, "Base défigée : le rapport suit de nouveau les données du moment."));
}

// Carte de suivi : part de l'objectif atteinte par pays, une seule teinte du clair au foncé
const PALIERS_CARTE = [[25, "var(--pal1)"], [50, "var(--pal2)"], [75, "var(--pal3)"], [100, "var(--pal4)"], [Infinity, "var(--pal5)"]];
function carteSuivi(parZone) {
  const C = CARTE_AFRIQUE;
  const etude = Object.fromEntries(parZone.filter((x) => C.pays[x.code]).map((x) => [x.code, x]));
  const teinte = (t) => PALIERS_CARTE.find(([max]) => t < max)[1];
  // cadrage sur les pays de l'étude, avec une marge
  const boites = Object.keys(etude).map((c) => C.pays[c].match(/-?\d+(\.\d+)?,-?\d+(\.\d+)?/g).map((p) => p.split(",").map(Number)));
  const xs = boites.flat().map((p) => p[0]), ys = boites.flat().map((p) => p[1]);
  const m = 30, x0 = Math.max(0, Math.min(...xs) - m), y0 = Math.max(0, Math.min(...ys) - m);
  const w = Math.min(C.largeur, Math.max(...xs) + m) - x0, h = Math.min(C.hauteur, Math.max(...ys) + m) - y0;
  const fond = Object.entries(C.pays).filter(([c]) => !etude[c]).map(([c, d]) => `<path d="${d}" class="cs-fond"><title>${esc(C.noms[c])}</title></path>`).join("");
  const pays = Object.entries(etude).map(([c, x]) => `<path d="${C.pays[c]}" class="cs-pays" style="fill:${teinte(x.taux)}"><title>${esc(x.zone)} : ${x.realise} / ${x.objectif} (${nf(x.taux)} %)</title></path>`).join("");
  const etiq = Object.entries(etude).map(([c, x]) => { const [cx, cy] = C.centres[c]; return `<text x="${cx}" y="${cy}" class="cs-etiq${x.taux >= 75 ? " clair" : ""}">${nf(x.taux)} %</text>`; }).join("");
  const legende = PALIERS_CARTE.map(([max, coul], k) => `<span><i style="background:${coul}"></i>${k === 0 ? "< 25 %" : max === Infinity ? "≥ 100 %" : `${PALIERS_CARTE[k - 1][0]}–${max} %`}</span>`).join("");
  return `<svg class="carte-suivi" viewBox="${x0} ${y0} ${w} ${h}" role="img" aria-label="Carte de l'avancement par pays">${fond}${pays}${etiq}</svg>
    <div class="legende-carte">${legende}</div>`;
}

// Indicateurs de la note de cadrage calculés en direct sur les réponses renseignées
async function ongletIndicateurs(z, e, cle, filtre = S.filtreInd || "") {
  z.className = "carte-corps";
  z.innerHTML = `<div class="chargement"></div>`;
  let d;
  try { d = await api("GET", `/api/projets/${S.projet.slug}/collecte/indicateurs?filtre=${encodeURIComponent(filtre)}`); }
  catch (err) { z.innerHTML = `<div class="bandeau alerte">${ico("alert")}<div>${esc(err.message)}</div></div>`; return; }
  if (!d.n && !filtre) {
    z.innerHTML = `<div class="vide">${ico("target")}<div>Aucune réponse importée : les indicateurs se calculeront dès la première synchronisation.</div></div>`;
    return;
  }
  const noms = { zone: "Pays", profil: "Fonction", secteur: "Secteur" };
  const select = `<select class="saisie petite" id="ind-filtre" style="width:auto;min-width:220px"><option value="">Ensemble des répondants</option>
    ${Object.entries(d.options).map(([k, l]) => `<optgroup label="${noms[k]}">${l.map((m) => `<option value="${k}:${esc(m.code)}" ${filtre === `${k}:${m.code}` ? "selected" : ""}>${esc(m.label)}</option>`).join("")}</optgroup>`).join("")}</select>`;
  const inds = d.indicateurs.filter((i) => i.type !== "indice");
  const avec = inds.filter((i) => i.n);
  const blocs = [...new Set(avec.map((i) => i.bloc))];
  const carte = (i) => {
    if (i.type === "numerique") {
      const v = (x) => nf(x, Math.abs(x) >= 100 || Number.isInteger(x) ? 0 : 1);
      return `<div class="ind-carte">
      <div class="ind-tete"><span class="ind-num">${esc(i.num)}</span><div><b>${esc(i.libelle)}</b><small>${esc(i.question)}</small></div>
        <span class="ind-n ${i.n < 30 ? "faible" : ""}">n = ${i.n}</span></div>
      ${i.mediane != null ? `<div class="ind-solde">Médiane <b>${v(i.mediane)}</b> · moyenne ${v(i.moyenne)}</div>
      <div class="ind-barres">${[["Moitié centrale", `${v(i.q1)} à ${v(i.q3)}`], ["Étendue", `${v(i.min)} à ${v(i.max)}`]].map(([l, t]) => `<div class="ind-l"><span class="lbl">${l}</span><span class="v" style="grid-column:span 2;text-align:left">${t}</span></div>`).join("")}</div>
      <small class="aide">Valeurs après apurement : la médiane est peu sensible aux valeurs extrêmes.</small>` : ""}
    </div>`;
    }
    const mods = i.type === "multiple" ? [...i.modalites].sort((a, b) => b.pct - a.pct) : i.modalites;
    const max = Math.max(...mods.map((m) => m.pct), 1);
    return `<div class="ind-carte">
      <div class="ind-tete"><span class="ind-num">${esc(i.num)}</span><div><b>${esc(i.libelle)}</b><small>${esc(i.question)}</small></div>
        <span class="ind-n ${i.n < 30 ? "faible" : ""}" title="${i.n < 30 ? "Moins de 30 réponses : à lire comme une tendance" : ""}">n = ${i.n}</span></div>
      ${i.solde != null ? `<div class="ind-solde">Solde d'opinion <b>${i.solde > 0 ? "+" : ""}${nf(i.solde)}</b></div>` : ""}
      <div class="ind-barres">${mods.map((m) => `<div class="ind-l" title="${esc(m.label)} : ${nf(m.pct, 1)} %"><span class="lbl">${esc(m.label)}</span>
        <span class="piste"><i style="width:${(100 * m.pct) / max}%"></i></span><span class="v">${nf(m.pct)} %</span></div>`).join("")}</div>
      ${i.type === "multiple" ? `<small class="aide">Plusieurs réponses possibles : le total dépasse 100 %.</small>` : ""}
    </div>`;
  };
  const indice = d.indicateurs.find((i) => i.type === "indice");
  z.innerHTML = `
    <div class="ind-entete">${select}
      <span class="aide">${d.n} répondant(s) ${d.controle_qualite ? "valides" : "renseignés"} · <b>${avec.length} indicateurs calculés</b> · calcul à la date de la dernière synchronisation</span></div>
    ${d.indice ? blocIndice(d.indice) : indice ? `<div class="bandeau info">${ico("info")}<div><b>${esc(indice.libelle)}</b> : pas encore calculé ; il se calcule dès la synchronisation des réponses QuestionPro.</div></div>` : ""}
    ${blocs.map((b) => `<h3 class="ind-bloc">${esc(b)}</h3><div class="ind-grille">${avec.filter((i) => i.bloc === b).map(carte).join("")}</div>`).join("")}`;
  $("#ind-filtre").onchange = (ev) => { S.filtreInd = ev.target.value; ongletIndicateurs(z, e, cle, ev.target.value); };
  if (d.indice) lierIndice(z, d.indice);
}

// Indice H&C de Maturité IA : score de chaque entreprise, niveaux, piliers, moyennes par groupe
const NIV_COUL = ["#DCEBFA", "#A6CFF3", "#5FA9E8", "#1F7FD1", "#0B4F8A"];
function blocIndice(x) {
  const barre = (nom, v, n, sous = "") => `<div class="ix-l" title="${esc(nom)} : ${nf(v, 1)} / 100${n != null ? ` (${n} entreprise(s))` : ""}"><span class="lbl">${esc(nom)}${sous}</span>
    <span class="piste"><i style="width:${Math.max(0, Math.min(100, v))}%"></i></span><span class="v">${nf(v)}</span>${n != null ? `<span class="n ${n < 30 ? "faible" : ""}">${n}</span>` : ""}</div>`;
  const groupe = (titre, l) => `<div class="ix-carte"><h4>${titre}</h4>${l.map((g) => barre(g.nom, g.moyenne, g.n)).join("")}<small class="aide">score moyen / 100 · nombre d'entreprises</small></div>`;
  const maxNiv = Math.max(...x.niveaux.map((v) => v.n), 1);
  return `<section class="ix">
    <div class="ix-tete">
      <div class="ix-score"><span>Indice H&amp;C de Maturité IA &amp; Automatisation</span><b>${nf(x.moyenne, 1)}<small> / 100</small></b>
        <em>niveau ${x.niveau_moyen} · ${esc(x.niveaux[x.niveau_moyen - 1].nom)}</em><small>moyenne de ${x.n} entreprise(s) · médiane ${nf(x.mediane, 1)}</small></div>
      <div class="ix-carte"><h4>Répartition par niveau</h4>
        ${x.niveaux.map((v, k) => `<div class="ix-niv" title="${esc(v.description)}"><span class="pastille" style="background:${NIV_COUL[k]}"></span><span class="lbl">${v.niveau}. ${esc(v.nom)}</span>
          <span class="piste"><i style="width:${(100 * v.n) / maxNiv}%;background:${NIV_COUL[k]}"></i></span><span class="v">${v.n}</span><span class="n">${nf((100 * v.n) / x.n)} %</span></div>`).join("")}
        <small class="aide">Niveaux de 20 points (0–20, 20–40…). Les noms des niveaux 2 à 4 sont une proposition, à valider.</small></div>
      <div class="ix-carte"><h4>Piliers</h4>${x.piliers.map((p) => barre(p.nom, p.moyenne, null, ` <small>${nf(100 * p.poids)} %</small>`)).join("")}<small class="aide">score moyen / 100 · poids dans l'indice</small></div>
    </div>
    <div class="ix-groupes">${groupe("Par pays", x.par_pays)}${groupe("Par secteur", x.par_secteur)}${groupe("Par fonction", x.par_fonction)}</div>
    <div class="ix-carte"><div class="ix-titre"><h4>Score des entreprises</h4><span class="aide">une réponse = une entreprise, de la plus mature à la moins mature</span>
      <button class="btn btn-petit" id="ix-csv">${ico("download")} Exporter (CSV)</button></div>
      <div class="grille-tab"><table class="ix-table"><thead><tr><th>#</th><th>Pays</th><th>Secteur</th><th>Fonction</th><th>Collecteur</th><th style="text-align:right">Indice</th><th>Niveau</th>
        ${x.piliers.map((p) => `<th style="text-align:right" title="${esc(p.description)}">${esc(p.nom.split(" ")[0])}</th>`).join("")}</tr></thead>
        <tbody id="ix-lignes"></tbody></table></div>
      ${x.entreprises.length > 20 ? `<button class="btn btn-fantome btn-petit" id="ix-tout" style="margin-top:8px">Afficher les ${x.entreprises.length} entreprises</button>` : ""}</div>
  </section>`;
}

function lierIndice(z, x) {
  const ligne = (e, k) => `<tr><td>${k + 1}</td><td>${esc(e.pays || "")}</td><td>${esc(e.secteur || "")}</td><td>${esc(e.fonction || "")}</td><td>${esc(e.collecteur || "")}</td>
    <td style="text-align:right"><b>${nf(e.indice, 1)}</b></td><td><span class="pastille" style="background:${NIV_COUL[e.niveau - 1]}"></span>${e.niveau} · ${esc(x.niveaux[e.niveau - 1].nom)}</td>
    ${x.piliers.map((p) => `<td style="text-align:right">${e.piliers[p.k] == null ? "–" : nf(e.piliers[p.k])}</td>`).join("")}</tr>`;
  const peindre = (tout) => { z.querySelector("#ix-lignes").innerHTML = (tout ? x.entreprises : x.entreprises.slice(0, 20)).map(ligne).join(""); };
  peindre(false);
  const t = z.querySelector("#ix-tout");
  if (t) t.onclick = () => { peindre(true); t.remove(); };
  z.querySelector("#ix-csv").onclick = () => {
    const cel = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const nb = (v) => (v == null ? "" : String(Math.round(v * 10) / 10).replace(".", ","));
    const lignes = [["Réponse", "Pays", "Secteur", "Fonction", "Collecteur", "Indice", "Niveau", ...x.piliers.map((p) => p.nom)].map(cel).join(";"),
      ...x.entreprises.map((e) => [e.id, e.pays, e.secteur, e.fonction, e.collecteur, nb(e.indice), `${e.niveau} ${x.niveaux[e.niveau - 1].nom}`, ...x.piliers.map((p) => nb(e.piliers[p.k]))].map(cel).join(";"))];
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["﻿" + lignes.join("\r\n")], { type: "text/csv;charset=utf-8" }));
    a.download = `Indice_HC_${S.projet.slug}.csv`;
    a.click();
  };
}

function graphCumul(s) {
  const W = 760, H = 230, g = 38, b = 26;
  const j = s.par_jour;
  const max = Math.max(s.objectif, ...j.map((x) => x.cumul_realise)) * 1.05;
  const x = (i) => g + (i * (W - g - 10)) / Math.max(1, j.length - 1);
  const y = (v) => H - b - (v * (H - b - 10)) / max;
  const ligne = (pts) => pts.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join("");
  const prev = j.map((d, i) => [x(i), y(d.cumul_prevu)]);
  const reel = j.filter((d) => d.passe).map((d, i) => [x(i), y(d.cumul_realise)]);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(s.objectif * t));
  return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;stroke-width:1">
    ${ticks.map((t) => `<line x1="${g}" x2="${W - 10}" y1="${y(t)}" y2="${y(t)}" style="stroke:var(--bord)"/><text x="${g - 6}" y="${y(t) + 4}" text-anchor="end" font-size="10" fill="#8A93A5" stroke="none">${t}</text>`).join("")}
    ${j.map((d, i) => (i % Math.ceil(j.length / 8) === 0 || i === j.length - 1 ? `<text x="${x(i)}" y="${H - 8}" text-anchor="middle" font-size="10" fill="#8A93A5" stroke="none">${jourCourt(d.date)}</text>` : "")).join("")}
    ${reel.length ? `<path d="${ligne(reel)}L${reel[reel.length - 1][0]},${y(0)}L${reel[0][0]},${y(0)}Z" fill="rgba(0,135,224,.10)" stroke="none"/>` : ""}
    <path class="trace-prevu" d="${ligne(prev)}" fill="none" style="stroke:var(--encre)" stroke-width="2" stroke-dasharray="5 4"/>
    ${reel.length ? `<path class="trace" pathLength="1" d="${ligne(reel)}" fill="none" stroke="#0087E0" stroke-width="2.5"/>${reel.map((p, k) => `<circle class="point" style="animation-delay:${600 + k * 60}ms" cx="${p[0]}" cy="${p[1]}" r="3" fill="#0087E0" stroke="#fff" stroke-width="1.5"/>`).join("")}` : ""}
  </svg>`;
}

// ------------------------------------------------------------------ paramètres
function vueParametres(app) {
  document.body.dataset.page = "parametres";
  const P = S.params;
  app.innerHTML = `
    <div class="parametres">
      <div class="engrenages" aria-hidden="true"><i></i><i></i><i></i></div>
      <span class="sur" data-reveal="haut">Configuration</span><h1 class="titre-section-l" data-reveal="haut" data-delai="60">Paramètres</h1>
      <p class="aide-l" data-reveal="haut" data-delai="120" style="margin-bottom:22px">${IA_VISIBLE ? "Rédaction assistée, textes de présentation du cabinet et coûts unitaires de référence." : "Textes de présentation du cabinet et coûts unitaires de référence."}</p>
      <div class="carte" style="margin-bottom:16px"><div class="carte-titre"><h3>${ico("lune")} Apparence</h3></div><div class="carte-corps">
        <p class="aide" style="margin-top:0">Thème de la plateforme sur ce poste. Les aperçus des documents restent sur fond blanc.</p>
        <div class="choix-theme">${[["auto", "ecran", "Automatique", "suit le réglage de Windows"], ["clair", "soleil", "Clair", "fond blanc"], ["sombre", "lune", "Sombre", "fond bleu nuit"]]
          .map(([t, i, l, d]) => `<button type="button" class="${themeActuel() === t ? "actif" : ""}" data-theme-choix="${t}">${ico(i)}<b>${l}</b><small>${d}</small></button>`).join("")}</div>
      </div></div>
      <div class="carte neon" style="margin-bottom:16px" ${IA_VISIBLE ? "": "hidden"}><div class="carte-titre"><h3>${ico("sparkle")} Rédaction assistée par Claude</h3><span class="badge-ia ${P.ia_active && P.cle_definie ? "on" : ""}">${P.ia_active && P.cle_definie ? "Active" : "Inactive"}</span></div>
        <div class="carte-corps">
          <p class="aide" style="margin-top:0">Sans IA, la plateforme rédige à partir de règles et d'une banque d'indicateurs Datatym. Avec une clé API Anthropic, Claude propose des indicateurs et des textes adaptés au thème, puis rédige les messages clés du rapport. Tout reste relu et validé par le cabinet.</p>
          <div class="grille-2">
            <div class="champ plein"><label class="bascule"><input type="checkbox" id="p-ia" ${P.ia_active ? "checked" : ""}> Activer la rédaction assistée par l'IA</label></div>
            <div class="champ"><label>Clé API Anthropic</label><input class="saisie" id="p-cle" type="password" value="${esc(P.anthropic_api_key)}" placeholder="sk-ant-…"></div>
            <div class="champ"><label>Modèle</label><select class="saisie" id="p-modele">${[["claude-opus-5-5", "Claude Opus 5.5 (recommandé)"], ["claude-sonnet-5-5", "Claude Sonnet 5.5 (plus rapide)"]].map(([v, l]) => `<option value="${v}" ${P.modele === v ? "selected" : ""}>${l}</option>`).join("")}</select></div>
          </div>
          <div class="actions" style="margin-top:12px"><button class="btn btn-petit" id="p-test">${ico("sparkle")} Tester la connexion</button><span id="p-res" class="aide" style="align-self:center"></span></div>
        </div></div>
      ${IA_VISIBLE ? carteAgents(P) : ""}
      <div class="carte"><div class="carte-titre"><h3>Textes Datatym</h3></div><div class="carte-corps">
        <div class="champ" style="margin-bottom:14px"><label>Présentation de Datatym (annonces de recrutement, formation)</label><textarea class="saisie" id="p-pres" rows="5">${esc(P.presentation_datatym)}</textarea></div>
        <div class="champ" style="margin-bottom:14px"><label>Auteur des fichiers <span class="ex">métadonnées Word, Excel et PowerPoint (Fichier › Informations) ; les pages de garde restent signées DATATYM</span></label><input class="saisie" id="p-auteur" value="${esc(P.auteur_fichiers || "DATATYM")}"></div>
        <div class="champ" style="margin-bottom:14px"><label>Site de dépôt des candidatures <span class="ex">site d'emploi (avec ATS) cité dans les annonces de recrutement</span></label><input class="saisie" id="p-contact" value="${esc(P.contact_recrutement || "")}"></div>
        <div class="champ"><label>Adresse de retour de la liste des enquêteurs <span class="ex">mail de l'équipe projet, repris dans la demande de recrutement aux RH</span></label><input class="saisie" id="p-mail-rh" type="email" value="${esc(P.mail_rh || "")}" placeholder="projets@datatym.com"></div>
        <div class="champ" style="margin-top:14px"><label>Contact de l'équipe d'enquête <span class="ex">téléphone ou mail donné aux répondants dans la lettre d'introduction et aux enquêteurs dans leur guide</span></label><input class="saisie" id="p-contact-enq" value="${esc(P.contact_enquete || "")}" placeholder="enquetes@datatym.com · +223 …"></div>
        <div class="pied-form"><button class="btn btn-primaire" data-enr-params>${ico("check")} Enregistrer</button></div>
      </div></div>
      <div class="carte" style="margin-top:16px"><div class="carte-titre"><h3>${ico("coin")} Coûts unitaires de référence</h3></div><div class="carte-corps">
        <p class="aide" style="margin-top:0">Ils servent à l'estimation du coût dans la note de cadrage et au budget de collecte de chaque nouvelle étude, où ils restent modifiables. Valeurs indicatives à remplacer par les tarifs de Datatym.</p>
        <div class="grille-tab"><table><thead><tr><th>Poste</th><th>Unité</th><th>FCFA</th></tr></thead><tbody>
          ${P.couts_unitaires.map((c, k) => `<tr><td>${esc(c.libelle)}</td><td class="aide">${esc(c.unite)}</td><td><input class="saisie petite" style="width:120px" type="number" min="0" step="500" data-cu-ref="${k}" value="${c.valeur}"></td></tr>`).join("")}
        </tbody></table></div>
        <div class="pied-form"><button class="btn btn-primaire" data-enr-params>${ico("check")} Enregistrer</button></div>
      </div></div>
    </div>`;
  A.reveler(app);
  app.querySelectorAll("[data-theme-choix]").forEach((x) => (x.onclick = () => appliquerTheme(x.dataset.themeChoix)));
  const lire = () => ({ ia_active: $("#p-ia").checked, anthropic_api_key: $("#p-cle").value, modele: $("#p-modele").value, presentation_datatym: $("#p-pres").value, contact_recrutement: $("#p-contact").value.trim(), auteur_fichiers: $("#p-auteur").value.trim() || "DATATYM", mail_rh: $("#p-mail-rh").value.trim(), contact_enquete: $("#p-contact-enq").value.trim(),
    couts_unitaires: P.couts_unitaires.map((c, k) => ({ cle: c.cle, valeur: Number(app.querySelector(`[data-cu-ref="${k}"]`).value) || 0 })) });
  app.querySelectorAll("[data-enr-params]").forEach((b) => (b.onclick = (e) => occupe(e.currentTarget, async () => {
    await api("PUT", "/api/parametres", lire());
    await chargerParams();
    toast("Paramètres enregistrés.", "succes");
    vueParametres(app);
  })));
  $("#p-test").onclick = (e) => occupe(e.currentTarget, async () => {
    await api("PUT", "/api/parametres", lire());
    await chargerParams();
    const r = await api("POST", "/api/parametres/tester");
    $("#p-res").textContent = r.message;
    $("#p-res").style.color = r.ok ? "var(--vert)" : "var(--rouge)";
  });
}

