"""État de paiement des enquêteurs en fin de collecte : questionnaires validés × tarif (rémunération et dotation), plus
les forfaits journaliers du budget (transport, communication) pour chaque jour travaillé, avec le moyen et le numéro de
paiement donnés par les RH. Seuls les collecteurs sous contrat sont payés : ceux du plan le sont par défaut, un collecteur
connu seulement par le nom saisi dans l'outil de collecte l'est quand il est coché « sous contrat » à la note de suivi.
"""
import math

import pandas as pd
from openpyxl import Workbook
from openpyxl.styles import Font

from .etapes import collecte
from .formulaires import _feuille
from .config import auteur_fichiers
from .outils import fcfa, nombre


def _n(texte):
    return " ".join(str(texte or "").lower().split())


def calculer(projet):
    ech = projet["etapes"]["echantillonnage"].get("data") or {}
    quest = projet["etapes"]["questionnaire"].get("data") or {}
    if not ech.get("enqueteurs") or not quest:
        return None
    b = ech.get("budget") or {}
    u = {c["cle"]: c["valeur"] for c in b.get("couts") or []}
    postes = {l["cle"] for l in b.get("lignes") or []}
    remu = u.get("remu_questionnaire", 0) if "remu_questionnaire" in postes else 0
    dotation = u.get("dotation_questionnaire", 0) if "dotation_questionnaire" in postes else 0
    tarif = remu + dotation
    forfait = sum(u.get(k, 0) for k in ("transport_jour", "communication_jour") if k in postes)
    contrats = (projet["etapes"]["suivi"].get("data") or {}).get("contrats") or {}

    df = collecte.lire(projet)
    par_code, jours_code = {}, {}
    if df is not None and not df.empty:
        v_enq, _, _ = collecte.variables_cles(quest)
        controle = projet["etapes"]["collecte"]["data"].get("controle_qualite", True)
        v = collecte.valides(df, quest) if controle else df
        col = "enqueteur" if "enqueteur" in v else v_enq
        if col in v:
            codes = v[col].fillna("").astype(str).str.strip().str.lower()
            par_code = codes.value_counts().to_dict()
            if "start" in v:
                dates = v["start"].map(collecte._date)
                jours_code = pd.DataFrame({"c": codes, "d": dates}).dropna().groupby("c")["d"].nunique().to_dict()
    def ligne(cle, nom, prenom, pays, role, nb, jours, contact, contrat_defaut):
        contrat = bool(contrats.get(cle, contrat_defaut))
        paye = (lambda x: x) if contrat else (lambda x: 0)
        return {"id": cle, "nom": nom, "prenom": prenom, "pays": pays, "role": role, "sous_contrat": contrat,
                "valides": nb, "tarif": tarif, "remu": paye(nb * remu), "dotation": paye(nb * dotation), "montant_q": paye(nb * tarif),
                "jours": jours, "forfait": forfait, "montant_j": paye(jours * forfait), "total": paye(nb * tarif + jours * forfait),
                "moyen": contact.get("paiement", ""), "numero": contact.get("num_paiement") or contact.get("telephone", "")}

    lignes = []
    plan = {m["code"].lower() for m in ech["enqueteurs"] + (ech.get("reserves") or [])}
    if any(k in plan for k in par_code):
        # collecteurs du plan (identifiants attribués à l'import de la liste des RH) : sous contrat par défaut
        for m, role in [(m, "Titulaire") for m in ech["enqueteurs"]] + [(r, "Réserve") for r in ech.get("reserves") or []]:
            c = m.get("contact") or {}
            nb = int(par_code.get(m["code"].lower(), 0))
            if role == "Réserve" and not nb:
                continue  # réserve jamais mobilisée : rien à payer
            lignes.append(ligne(m["code"].lower(), c.get("nom") or m["nom"], c.get("prenom", ""), m["zone"], role, nb,
                                int(jours_code.get(m["code"].lower(), 0)), c, True))
    else:
        # collecteurs connus par le nom saisi dans l'outil : à cocher « sous contrat » un par un
        # collecteurs connus par le nom saisi dans l'outil : ceux de la liste du formulaire sont sous contrat par défaut,
        # ceux écrits après « Autre enquêteur (à préciser) » ne le sont pas (à cocher un par un)
        noms, hors_liste = {}, set()
        q_enq = next((x for x in quest["questions_plates"] if x["id"] == "id_enqueteur"), {})
        noms.update({m["code"].lower(): m["label"] for m in q_enq.get("modalites") or []})
        if df is not None and not df.empty:
            col = "enqueteur" if "enqueteur" in df else collecte.variables_cles(quest)[0]
            if col in df:
                for x in df[col].fillna("").astype(str).str.strip():
                    noms.setdefault(x.lower(), x)
                if "enqueteur_hors_liste" in df:
                    hors_liste = set(df.loc[df["enqueteur_hors_liste"] == "oui", col].fillna("").astype(str).str.strip().str.lower())
        connus = {_n(m["label"]) for m in q_enq.get("modalites") or [] if m["code"] not in ("autre", "autre_hors")}
        for cle, nb in sorted(par_code.items(), key=lambda kv: (-kv[1], kv[0])):
            if not cle:
                continue  # questionnaires sans collecteur renseigné : personne à payer
            liste = cle not in hors_liste and (_n(noms.get(cle, cle)) in connus or cle in {m["code"].lower() for m in q_enq.get("modalites") or []})
            lignes.append(ligne(cle, noms.get(cle, cle), "", "", "Collecteur" if liste else "Hors liste", int(nb),
                                int(jours_code.get(cle, 0)), {}, liste))
    sans_collecteur = int(par_code.get("", 0))
    return {"lignes": lignes, "tarif": tarif, "remu": remu, "dotation": dotation, "forfait": forfait,
            "total": sum(l["total"] for l in lignes), "sans_collecteur": sans_collecteur,
            "a_completer": [l["id"] for l in lignes if l["total"] and not (l["moyen"] and l["numero"])]}


def situation(projet):
    """Montant engagé à date, poste par poste, et reste disponible : estimation tirée du budget et de l'avancement de la
    collecte. Les enquêteurs n'étant payés qu'en fin de collecte, sur les questionnaires validés, le montant reste à ajuster."""
    ech = projet["etapes"]["echantillonnage"].get("data") or {}
    b = ech.get("budget")
    s = (projet["etapes"]["collecte"].get("data") or {}).get("stats")
    if not b or not s:
        return None
    h = b["hypotheses"]
    jour = max(min(s["jour_index"], s["nb_jours"]), 0)          # jours de collecte écoulés
    valides = s.get("valides", s["realise"])  # validés au contrôle qualité (les retenus comprennent ceux à vérifier)
    commencee, finie = jour > 0, jour >= s["nb_jours"]
    rapport_fait = projet["etapes"]["rapport"]["statut"] == "valide"
    # jours réellement travaillés par enquêteur quand les réponses portent son identifiant, sinon équipe complète × jours écoulés
    etat = calculer(projet) if valides else None
    jours_trav = sum(l["jours"] for l in (etat or {}).get("lignes", []))
    if not jours_trav:
        jours_trav = b["nb_enqueteurs"] * jour
    jf = h.get("jours_formation", 1)
    lignes = []
    for l in b["lignes"]:
        cle, u, prevu = l["cle"], l["unitaire"], l["montant"]
        if cle in ("remu_questionnaire", "dotation_questionnaire"):
            # questionnaires validés des seuls collecteurs sous contrat, quand l'état de paiement est connu
            nb = sum(x["valides"] for x in etat["lignes"] if x["sous_contrat"]) if etat else valides
            engage = nb * u
            base = f"{nb} questionnaires validés{' de collecteurs sous contrat' if etat else ''} × {fcfa(u)} (payés en fin de collecte)"
        elif cle in ("transport_jour", "communication_jour"):
            engage, base = jours_trav * u, f"{jours_trav} jours d'enquêteur travaillés × {fcfa(u)}"
        elif cle in ("formation_enqueteur", "formation_zone"):
            engage, base = (prevu, "formation réalisée") if commencee else (0, "formation à venir")
        elif cle == "supervision_jour":
            part = (jour + jf) / (s["nb_jours"] + jf) if commencee else 0
            engage, base = prevu * part, f"{jour} jours de collecte écoulés sur {s['nb_jours']}"
        elif cle == "controle_rappel":
            n = math.ceil(valides * h.get("part_rappels", 10) / 100)
            engage, base = n * u, f"{n} rappels ({nombre(h.get('part_rappels', 10), 0)} % des questionnaires validés)"
        elif cle == "analyse_jour":
            engage, base = (prevu, "rapport validé") if rapport_fait else (0, "après la collecte")
        else:  # outils, conception et coordination, forfaits ajoutés : engagés avant le terrain
            engage, base = prevu, "engagé avant la collecte"
        lignes.append({"cle": cle, "poste": l["poste"], "prevu": prevu, "engage": round(engage), "reste": round(prevu - engage), "base": base})
    imp = b["imprevus"]
    lignes.append({"cle": "imprevus", "poste": "Imprévus", "prevu": imp, "engage": 0, "reste": imp, "base": "provision non utilisée"})
    engage = sum(l["engage"] for l in lignes)
    a_payer = sum(l["engage"] for l in lignes if l["cle"] in ("remu_questionnaire", "dotation_questionnaire", "transport_jour", "communication_jour"))
    # projection en fin de collecte au rythme actuel : les forfaits journaliers courent jusqu'au bout, la rémunération suit les validés
    tarif = sum(l["unitaire"] for l in b["lignes"] if l["cle"] in ("remu_questionnaire", "dotation_questionnaire"))
    proj_valides = min(s["objectif"], round(valides / jour * s["nb_jours"])) if jour and not finie else valides
    proj_total = b["total"] - (s["objectif"] - proj_valides) * tarif * (1 + b["taux_imprevus"] / 100)
    return {"lignes": lignes, "budget": b["total"], "engage": engage, "reste": b["total"] - engage,
            "proj_valides": proj_valides, "proj_total": round(proj_total),
            "proj_par_questionnaire": round(proj_total / proj_valides) if proj_valides else None,
            "prevu_par_questionnaire": round(b["par_questionnaire"]),
            "taux": round(100 * engage / b["total"], 1) if b["total"] else 0, "a_payer_enqueteurs": a_payer,
            "jour": jour, "nb_jours": s["nb_jours"], "valides": valides, "objectif": s["objectif"], "finie": finie,
            # à ce rythme, la rémunération finale suit le nombre de questionnaires validés atteint en fin de collecte
            "remu_si_objectif": next((l["prevu"] for l in lignes if l["cle"] == "remu_questionnaire"), 0)}


def xlsx(chemin, projet):
    etat = calculer(projet)
    if etat is None:
        return None
    wb = Workbook()
    ws = wb.active
    ws.title = "État de paiement"
    cols = ["ID", "Nom", "Prénom", "Pays", "Rôle", "Sous contrat", "Questionnaires validés", "Rémunération", "Dotation",
            "Montant questionnaires", "Jours travaillés", "Forfait par jour", "Montant forfaits", "Total à payer (FCFA)",
            "Moyen de paiement", "Numéro de paiement"]
    rangs = [[l["id"], l["nom"], l["prenom"], l["pays"], l["role"], "Oui" if l["sous_contrat"] else "Non", l["valides"], l["remu"], l["dotation"],
              l["montant_q"], l["jours"], l["forfait"], l["montant_j"], l["total"],
              (l["moyen"] or "À compléter") if l["sous_contrat"] else "", (l["numero"] or "À compléter") if l["sous_contrat"] else ""]
             for l in etat["lignes"]]
    L = etat["lignes"]
    tot = ["Total", "", "", "", "", sum(1 for l in L if l["sous_contrat"]), sum(l["valides"] for l in L), sum(l["remu"] for l in L),
           sum(l["dotation"] for l in L), sum(l["montant_q"] for l in L), sum(l["jours"] for l in L), "", sum(l["montant_j"] for l in L),
           etat["total"], "", ""]
    _feuille(ws, cols, rangs + [tot], {"Nom": 22, "Prénom": 16, "Pays": 16, "Moyen de paiement": 18, "Numéro de paiement": 20})
    for c in ws[ws.max_row]:
        c.font = Font(bold=True)
    for row in ws.iter_rows(min_row=2, min_col=7, max_col=14):
        for c in row:
            c.number_format = "# ##0"
    ws2 = wb.create_sheet("Règles")
    _feuille(ws2, ["Règle", "Détail"], [
        ["Questionnaires", f"Seuls les questionnaires validés au contrôle qualité sont payés : {fcfa(etat['remu'])} de rémunération"
                           + (f" et {fcfa(etat['dotation'])} de dotation" if etat["dotation"] else "") + " par questionnaire."],
        ["Contrat", "Seuls les collecteurs sous contrat sont payés ; les autres figurent pour information, à 0."],
        ["Forfaits", "Transport et communication : par jour avec au moins un questionnaire validé (si ces postes figurent au budget)."],
        ["Réserves", "Une réserve n'apparaît que si elle a été mobilisée (au moins un questionnaire validé)."],
        ["Paiement", "Mobile Money ou virement, sur le moyen et le numéro transmis par les RH."],
    ], {"Règle": 18, "Détail": 90})
    wb.properties.creator = wb.properties.lastModifiedBy = auteur_fichiers()
    wb.save(chemin)
    return chemin
