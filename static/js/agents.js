/* Agents de BAROMAKER : chacun propose, la plateforme vérifie, le chargé d'études choisit ce qu'il reprend. */
"use strict";

const agentActif = () => !!(S.params && S.params.ia_active && S.params.cle_definie);

/** Bandeau d'appel d'un agent, en tête d'un onglet ; la proposition s'affiche dessous. */
function blocAgent(cle, titre, texte, bouton) {
  if (!agentActif()) return "";
  return `<div class="agent-bloc" id="agent-${cle}">
    <div class="agent-tete"><span class="agent-ico">${ico("sparkle")}</span><div><b>${esc(titre)}</b><span class="aide">${esc(texte)}</span></div>
      <button class="btn btn-petit btn-agent" data-agent="${cle}">${ico("sparkle")} ${esc(bouton)}</button></div>
    <div class="agent-corps"></div></div>`;
}

/** Appelle l'agent au clic et passe sa proposition à rendu(conteneur, proposition). */
function lierAgent(z, cle, rendu) {
  const b = z.querySelector(`[data-agent="${cle}"]`);
  const demande = S.lancerAgent === cle;  // bouton « Proposition » de l'en-tête de l'étape
  if (demande) S.lancerAgent = null;
  if (!b) {
    if (demande) toast("L'agent n'est pas disponible ici (étape validée ou base figée).", "erreur");
    return;
  }
  if (demande) setTimeout(() => { b.scrollIntoView({ behavior: "smooth", block: "center" }); b.click(); }, 50);
  b.onclick = (ev) => occupe(ev.currentTarget, async () => {
    const c = z.querySelector(`#agent-${cle} .agent-corps`);
    c.innerHTML = `<div class="agent-attente"><div class="chargement"></div><span class="aide">L'agent analyse l'étude : cela peut prendre une minute.</span></div>`;
    try { rendu(c, await api("POST", `/api/projets/${S.projet.slug}/agents/${cle}`)); }
    catch (err) { c.innerHTML = `<div class="bandeau alerte">${ico("alert")}<div>${esc(err.message)}</div></div>`; }
  });
}

// journal de l'étude : ce qui a été repris d'une proposition (sans bloquer l'écran si l'envoi échoue)
const noterRepris = (cle, detail) => api("POST", `/api/projets/${S.projet.slug}/agents/${cle}/repris`, { detail }).catch(() => {});

const listeAgent = (titre, l) => (l && l.length ? `<div class="agent-liste"><b>${esc(titre)}</b><ul>${l.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>` : "");
const ecart = (a, b) => (a === b ? `${esc(String(a))}` : `${esc(String(a))} → <b>${esc(String(b))}</b>`);

// ------------------------------------------------------------------ échantillonnage
function rendreAgentEchantillonnage(z, e) {
  return (c, r) => {
    const a = r.apercu;
    c.innerHTML = `
      ${listeAgent("Pourquoi", r.justification)}
      ${listeAgent("Points d'attention", r.alertes)}
      <div class="grille-2" style="margin:10px 0">
        <div class="grille-tab"><table><thead><tr><th>Pays ou zone</th><th>Poids</th><th>Quota</th></tr></thead><tbody>
          ${a.par_zone.map((x) => `<tr><td>${esc(x.zone)}</td><td>${ecart(S.travail.params.poids_zones[x.zone], r.params.poids_zones[x.zone])}</td><td>${ecart(x.avant, x.apres)}</td></tr>`).join("")}</tbody></table></div>
        <div class="grille-tab"><table><thead><tr><th>Profil</th><th>Poids</th><th>Quota</th></tr></thead><tbody>
          ${a.par_profil.map((x) => `<tr><td>${esc(x.profil)}</td><td>${ecart(S.travail.params.poids_profils[x.code], r.params.poids_profils[x.code])}</td><td>${ecart(x.avant, x.apres)}</td></tr>`).join("")}</tbody></table></div>
      </div>
      ${(a.par_secteur || []).length ? `<div class="grille-tab" style="margin:0 0 10px"><table><thead><tr><th>Secteur</th><th>Poids</th><th>Objectif de suivi</th></tr></thead><tbody>
        ${a.par_secteur.map((x) => `<tr><td>${esc(x.secteur)}</td><td>${ecart((S.travail.params.poids_secteurs || {})[x.code] ?? 1, r.params.poids_secteurs[x.code])}</td><td>${ecart(x.avant, x.apres)}</td></tr>`).join("")}</tbody></table></div>` : ""}
      <p class="aide" style="margin:0 0 10px">Rendement : ${ecart(a.rendement[0], a.rendement[1])} questionnaires par enquêteur et par jour · réserves : ${ecart(a.part_reserve[0] + " %", a.part_reserve[1] + " %")}
        · enquêteurs : ${ecart(a.enqueteurs[0], a.enqueteurs[1])} · budget : ${ecart(nf(a.budget[0]) + " FCFA", nf(a.budget[1]) + " FCFA")}</p>
      ${a.petites_cellules.length ? `<p class="aide" style="margin:0 0 10px">Cellules pays × profil sous 30 répondants (à lire comme des tendances) : ${esc(a.petites_cellules.join(" ; "))}.</p>` : ""}
      <div class="actions"><button class="btn btn-primaire btn-petit" data-agent-appliquer>${ico("check")} Reprendre ces paramètres</button>
        <button class="btn btn-petit" data-agent-fermer>Ignorer</button></div>`;
    c.querySelector("[data-agent-fermer]").onclick = () => (c.innerHTML = "");
    c.querySelector("[data-agent-appliquer]").onclick = () => {
      const P = S.travail.params;
      ["poids_zones", "poids_profils", "poids_secteurs", "rendement", "part_reserve"].forEach((k) => { if (r.params[k] !== undefined) P[k] = clone(r.params[k]); });
      S.sale = true;
      noterRepris("echantillonnage", "poids des pays et des profils, rendement et réserves, à enregistrer");
      editeurEchantillonnage(z, e);
      toast("Paramètres de l'agent repris : vérifiez-les, puis enregistrez pour recalculer les quotas et les documents.", "succes");
    };
  };
}

// ------------------------------------------------------------------ questionnaire
function rendreAgentQuestionnaire(z, e) {
  return (c, r) => {
    const parId = Object.fromEntries(S.travail.sections.flatMap((s) => s.ids).map((q) => [q.id, q]));
    const revs = r.revisions.filter((x) => parId[x.id]);
    const mods = (l) => (l || []).map((m) => esc(m.label)).join(" · ");
    c.innerHTML = `
      ${listeAgent("Remarques d'ensemble", r.remarques)}
      ${revs.length ? `<p class="aide" style="margin:8px 0">${revs.length} question${revs.length > 1 ? "s" : ""} à revoir. Cochez celles à reprendre : les codes et les variables ne changent pas.</p>
      <div class="grille-tab"><table><thead><tr><th style="width:34px"><input type="checkbox" data-agent-tout checked></th><th style="width:60px">N°</th><th>Avant</th><th>Proposé</th><th style="width:220px">Motif</th></tr></thead><tbody>
        ${revs.map((x, k) => `<tr><td><input type="checkbox" data-agent-rev="${k}" checked></td><td><b>${esc(x.num)}</b></td>
          <td>${esc(x.avant.texte)}${x.avant.modalites.length ? `<div class="aide" style="font-size:11.5px">${mods(x.avant.modalites)}</div>` : ""}${x.avant.consigne ? `<div class="aide" style="font-size:11.5px"><i>${esc(x.avant.consigne)}</i></div>` : ""}</td>
          <td><b>${esc(x.apres.texte)}</b>${x.apres.modalites.length ? `<div class="aide" style="font-size:11.5px">${mods(x.apres.modalites)}</div>` : ""}${x.apres.consigne ? `<div class="aide" style="font-size:11.5px"><i>${esc(x.apres.consigne)}</i></div>` : ""}</td>
          <td class="aide" style="font-size:12px">${esc(x.motif)}</td></tr>`).join("")}
      </tbody></table></div>
      <div class="actions" style="margin-top:10px"><button class="btn btn-primaire btn-petit" data-agent-appliquer>${ico("check")} Reprendre les questions cochées</button>
        <button class="btn btn-petit" data-agent-fermer>Ignorer</button></div>` : `<p class="aide" style="margin:8px 0">Aucune question à reformuler.</p><div class="actions"><button class="btn btn-petit" data-agent-fermer>Fermer</button></div>`}`;
    c.querySelector("[data-agent-fermer]").onclick = () => (c.innerHTML = "");
    const tout = c.querySelector("[data-agent-tout]");
    if (tout) tout.onchange = () => c.querySelectorAll("[data-agent-rev]").forEach((x) => (x.checked = tout.checked));
    const b = c.querySelector("[data-agent-appliquer]");
    if (b) b.onclick = () => {
      const choisies = [...c.querySelectorAll("[data-agent-rev]:checked")].map((x) => revs[+x.dataset.agentRev]);
      if (!choisies.length) return toast("Cochez au moins une question.", "erreur");
      choisies.forEach((x) => {
        const q = parId[x.id];
        q.texte = x.apres.texte;
        q.consigne = x.apres.consigne;
        if (x.apres.modalites.length) q.modalites = clone(x.apres.modalites);
        q.modifiee = true;
      });
      S.sale = true;
      noterRepris("questionnaire", `${choisies.length} question(s) : ${choisies.map((x) => x.num).join(", ")}`.slice(0, 280));
      rafraichirOnglet("questionnaire");
      toast(`${choisies.length} question(s) reprise(s) : relisez-les, puis enregistrez pour mettre à jour le questionnaire et le formulaire.`, "succes");
    };
  };
}

// ------------------------------------------------------------------ apurement
const ACTION_AGENT = { ecarter: "Écarter la réponse", vider: "Vider la valeur", corriger: "Corriger en", confirmer: "Garder (valeur vérifiée)" };

function rendreAgentApurement(majApres) {
  return (c, r) => {
    const net = r.nettoyage || [];
    const n = r.recodages.length + r.regroupements.length + net.length;
    const proposition = (x) => x.action === "corriger" ? `${ACTION_AGENT.corriger} <b>${esc(x.valeur_label || x.valeur)}</b>` : `<b>${ACTION_AGENT[x.action]}</b>`;
    c.innerHTML = `
      ${listeAgent("Constats", r.remarques)}
      ${r.recodages.length ? `<div class="lib" style="margin:10px 0 6px">« Autre (préciser) » à recoder</div>
      <div class="grille-tab"><table><thead><tr><th style="width:34px"></th><th>Question</th><th>Texte saisi</th><th style="width:60px">Nombre</th><th>Recoder en</th><th style="width:220px">Motif</th></tr></thead><tbody>
        ${r.recodages.map((x, k) => `<tr><td><input type="checkbox" data-agent-rec="${k}" checked></td><td>${esc(x.num)}</td><td>${esc(x.texte)}</td><td>${x.n}</td><td><b>${esc(x.label)}</b></td><td class="aide" style="font-size:12px">${esc(x.motif)}</td></tr>`).join("")}
      </tbody></table></div>` : ""}
      ${r.regroupements.length ? `<div class="lib" style="margin:12px 0 6px">Noms de collecteurs à regrouper</div>
      <div class="grille-tab"><table><thead><tr><th style="width:34px"></th><th>Nom enregistré</th><th style="width:80px">Réponses</th><th>Regrouper sous</th><th style="width:220px">Motif</th></tr></thead><tbody>
        ${r.regroupements.map((x, k) => `<tr><td><input type="checkbox" data-agent-reg="${k}" checked></td><td>${esc(x.nom)}</td><td>${x.n}</td><td><b>${esc(x.vers)}</b></td><td class="aide" style="font-size:12px">${esc(x.motif)}</td></tr>`).join("")}
      </tbody></table></div>` : ""}
      ${net.length ? `<div class="lib" style="margin:12px 0 6px">Nettoyage de la base : doublons, valeurs inhabituelles, incohérences, questionnaires incomplets</div>
      <div class="grille-tab"><table><thead><tr><th style="width:34px"></th><th style="width:150px">Constat</th><th style="width:110px">Réponse</th><th>Question</th><th style="width:110px">Valeur reçue</th><th style="width:170px">Proposition</th><th style="width:220px">Motif</th></tr></thead><tbody>
        ${net.map((x, k) => `<tr><td><input type="checkbox" data-agent-net="${k}" ${x.action === "ecarter" ? "" : "checked"}></td><td>${esc(x.categorie)}</td><td><code>${esc(x.id)}</code></td><td>${esc(x.question || "Toute la réponse")}</td><td>${esc(x.avant)}</td><td>${proposition(x)}</td><td class="aide" style="font-size:12px">${esc(x.motif)}</td></tr>`).join("")}
      </tbody></table></div>
      <p class="aide" style="margin:6px 0 0;font-size:12px">Les réponses à écarter ne sont pas cochées d'office : écarter une réponse réduit l'échantillon, vérifiez-la avant.</p>` : ""}
      ${n ? `<div class="actions" style="margin-top:10px"><button class="btn btn-primaire btn-petit" data-agent-appliquer>${ico("check")} Appliquer les propositions cochées</button>
        <button class="btn btn-petit" data-agent-fermer>Ignorer</button></div>` : `<p class="aide" style="margin:8px 0">Rien à proposer pour l'instant.</p><div class="actions"><button class="btn btn-petit" data-agent-fermer>Fermer</button></div>`}`;
    c.querySelector("[data-agent-fermer]").onclick = () => (c.innerHTML = "");
    const b = c.querySelector("[data-agent-appliquer]");
    if (b) b.onclick = (ev) => occupe(ev.currentTarget, async () => {
      const recodages = [...c.querySelectorAll("[data-agent-rec]:checked")].map((x) => r.recodages[+x.dataset.agentRec]);
      const regroupements = [...c.querySelectorAll("[data-agent-reg]:checked")].map((x) => r.regroupements[+x.dataset.agentReg]);
      const nettoyage = [...c.querySelectorAll("[data-agent-net]:checked")].map((x) => net[+x.dataset.agentNet]);
      if (!recodages.length && !regroupements.length && !nettoyage.length) return toast("Cochez au moins une proposition.", "erreur");
      try {
        majApres(await api("POST", `/api/projets/${S.projet.slug}/agents/apurement/appliquer`, { recodages, regroupements, nettoyage }),
          `${recodages.length + regroupements.length + nettoyage.length} proposition(s) appliquée(s), inscrites au journal.`);
      } catch (err) { toast(err.message, "erreur"); }
    });
  };
}

// ------------------------------------------------------------------ paramètres : liste des agents
function carteAgents(P) {
  const actif = P.ia_active && P.cle_definie;
  return `<div class="carte" style="margin-bottom:16px"><div class="carte-titre"><h3>${ico("sparkle")} Agents</h3><span class="badge-ia ${actif ? "on" : ""}">${actif ? "Actifs" : "Inactifs"}</span></div>
    <div class="carte-corps">
      <p class="aide" style="margin-top:0">Les agents adaptent les fichiers et les paramètres aux concepts de chaque étude, selon les règles du sondage par quotas (non probabiliste) : norme ISO 20252, code ICC/ESOMAR, recommandations AAPOR et ESOMAR/WAPOR.
        Ils utilisent la clé Anthropic ci-dessus. Chaque agent propose ; la plateforme vérifie sa proposition ; vous choisissez ce que vous reprenez, et tout reste modifiable.${actif ? "" : " <b>Activez la rédaction assistée pour les utiliser.</b>"}</p>
      <div class="agents-liste">${(P.agents || []).map((a) => `<div class="agent-fiche"><div class="agent-ico">${ico("sparkle")}</div><div><b>${esc(a.nom)}</b><small>${esc(a.ou)}</small><p>${esc(a.role)}</p></div></div>`).join("")}</div>
    </div></div>`;
}
