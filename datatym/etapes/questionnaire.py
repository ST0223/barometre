"""Étape 2 — Questionnaire terrain et digital, construit à partir des indicateurs validés du cadrage."""
import math
import re

from ..banque import (NSP_CODE, code_zone, libelle_hors_cible, noms_outils, profils_fonctions, public_organisations, decouper, du_barometre, modalites, profils_concernes, profils_depuis_cible, slug, sont_des_pays, texte_question)
from ..charte import p, section, tableau, liste
from ..outils import aujourdhui
from ..secteurs import contient_informel, decouper_secteurs
from .cadrage import indicateurs_actifs

DOCS = {
    # un seul document Word ; les détails techniques (variables, codes) sont dans le dictionnaire et le formulaire
    "questionnaire_terrain": ("Questionnaire", "Questionnaire"),
}

TYPE_LIB = {"select_one": "Choix unique", "select_multiple": "Choix multiple", "text": "Texte libre",
            "integer": "Nombre", "note": "Message affiché", "email": "E-mail"}
SECONDES = {"select_one": 13, "select_multiple": 25, "text": 40, "integer": 15, "note": 6, "email": 20}
DUREE_MAX = 15


def _q(id_, texte, type_, mods=None, **kw):
    q = {"id": id_, "texte": texte, "type": type_, "modalites": mods or [], "profils": None, "obligatoire": True,
         "consigne": "", "indicateur": None, "fixe": False, "modifiee": False}
    q.update(kw)
    return q


# seule réponse fixe de la question enquêteur : la liste nominative vient des RH (fichier liste_enqueteurs.csv)
AUTRE_ENQUETEUR = {"code": "autre", "label": "Autre enquêteur (à préciser)"}
CONSIGNE_ENQUETEUR = ("Rempli par l'enquêteur, ne pas lire. Liste des enquêteurs produite à l'étape Échantillonnage, après import "
                      "de la liste des RH ; « Autre enquêteur » ouvre un champ pour écrire son nom.")


def questions_identification(fiche, profils, secteurs, domaine):
    libs = [pr["libelle"] for pr in profils]
    orga = public_organisations(fiche, libs)
    pays = sont_des_pays(fiche["zones"])
    if orga:
        objet = "votre activité" if contient_informel(secteurs) else "votre structure"
        texte_zone = f"Dans quel pays se situe {objet} ?" if pays else f"Dans quelle zone se situe {objet} ?"
    else:
        texte_zone = "Dans quel pays résidez-vous ?" if pays else "Dans quelle zone résidez-vous ?"
    qs = [
        _q("id_enqueteur", "Enquêteur Datatym", "select_one", [dict(AUTRE_ENQUETEUR)],
           fixe=True, terrain_seul=True, consigne=CONSIGNE_ENQUETEUR),
        _q("id_zone", texte_zone,
           "select_one", [{"code": code_zone(z), "label": z} for z in decouper(fiche["zones"])], fixe=True,
           consigne="Ne pas lire : cocher le pays d'enquête." if sont_des_pays(fiche["zones"]) else "Ne pas lire : cocher la zone d'enquête."),
    ]
    if len(secteurs) > 1:
        texte = "Dans quel secteur ou quelle activité exercez-vous principalement ?" if contient_informel(secteurs) else "Dans quel secteur exerce principalement votre structure ?"
        codes = {}
        mods = []
        for s in secteurs:
            base = slug(s, maxi=18)  # deux libellés peuvent commencer pareil : le code reste unique
            codes[base] = codes.get(base, 0) + 1
            mods.append({"code": base if codes[base] == 1 else f"{base[:16]}_{codes[base]}", "label": s})
        qs.append(_q("id_secteur", texte, "select_one", mods, fixe=True))
    # profils qui sont des fonctions : « Quelle fonction… » ; sinon (usagers, jeunes diplômés…), le profil qui correspond
    fonctions = profils_fonctions(libs)
    qs.append(_q("id_profil", "Quelle fonction occupez-vous ?" if fonctions else "Parmi les profils suivants, lequel vous correspond le mieux ?",
                 "select_one", [{"code": pr["code"], "label": pr["libelle"]} for pr in profils]
                 + [{"code": "autre_hors", "label": "Autre fonction" if fonctions else "Autre profil"}], fixe=True))
    # pas de question d'ancienneté : aucun indicateur ni aucune lecture du rapport ne s'en sert
    if domaine == "Climat des affaires" and orga:
        tranches = ([{"code": "1", "label": "Vous seul"}, {"code": "2", "label": "2 à 5"}, {"code": "3", "label": "6 à 10"},
                     {"code": "4", "label": "Plus de 10"}] if contient_informel(secteurs) else
                    [{"code": "1", "label": "Moins de 10"}, {"code": "2", "label": "10 à 49"},
                     {"code": "3", "label": "50 à 249"}, {"code": "4", "label": "250 et plus"}])
        qs.append(_q("id_effectif", "Combien de personnes travaillent dans votre structure ?" if not contient_informel(secteurs)
                     else "Combien de personnes travaillent dans votre activité, vous compris ?", "select_one", tranches, fixe=True))
    return qs


def question_indicateur(ind, profils):
    t = ind["type"]
    type_q = "select_multiple" if t == "multiple" else ("integer" if t == "numerique" else "select_one")
    concernes = profils_concernes(ind, profils)
    q = _q(f"q_{ind['id']}", texte_question(ind), type_q, modalites(ind), indicateur=ind["id"],
           profils=None if len(concernes) == len(profils) else concernes)
    if ind.get("condition"):
        # [{"si": "I03", "valeurs": [codes], "sauf": False}, …] : clauses reliées par « ou »
        q["conditions"] = [(f"q_{c['si']}", list(c["valeurs"]), bool(c.get("sauf"))) for c in ind["condition"]]
    if ind.get("exclut"):
        q["exclut"] = list(ind["exclut"])  # réponses qui mettent fin au questionnaire (hors cible)
    if t == "multiple":
        if ind.get("max_choix", 3):
            q["max_choix"] = ind.get("max_choix", 3)
        q["consigne"] = "Lire les modalités."
    elif t in ("jugement", "satisfaction", "intention", "evolution", "perspective"):
        q["consigne"] = "Lire les modalités sauf « Ne sait pas »."
    if ind.get("consigne"):  # consigne du questionnaire d'origine (import)
        q["consigne"] = (ind["consigne"] + " " + q["consigne"]).strip()
    if q.get("exclut"):
        libs = {m["code"]: m["label"] for m in q["modalites"]}
        q["consigne"] = (q["consigne"] + " " if q["consigne"] else "") + "Fin du questionnaire si : " + " ou ".join(libs.get(c, c) for c in q["exclut"]) + " (hors cible)."
    return q


def _relettrer(sections):
    """Lettre de chaque section selon sa position : A pour l'identification, puis B, C…"""
    if len(sections) > 26:
        raise ValueError("Le questionnaire ne peut pas dépasser 26 sections.")
    for k, s in enumerate(sections):
        s["lettre"] = chr(ord("A") + k)


def _ordre_precedent(sections, structure):
    """Conserve l'ordre des sections et des questions choisi à l'édition ; ce qui est nouveau vient après.
    L'identification et la clôture ne bougent pas."""
    if not structure or len(sections) < 3:
        return sections
    rang_s = {s["titre"]: k for k, s in enumerate(structure)}
    rang_q = {q["id"]: k for s in structure for k, q in enumerate(s.get("ids") or [])}
    milieu = sorted(sections[1:-1], key=lambda s: rang_s.get(s["titre"], len(rang_s)))
    for s in milieu:
        s["ids"] = sorted(s["ids"], key=lambda q: rang_q.get(q["id"], len(rang_q)))
    return [sections[0], *milieu, sections[-1]]


def construire_questions(projet, cadrage, precedentes=None, structure=None):
    fiche = projet["fiche"]
    profils = cadrage.get("profils") or profils_depuis_cible(fiche["cible"])
    secteurs = decouper_secteurs(fiche.get("secteur", ""))
    anciennes = {q["id"]: q for q in (precedentes or [])}
    inds = [i for i in indicateurs_actifs(cadrage) if i["type"] != "indice"]

    def garder(q):
        a = anciennes.get(q["id"])
        if a and a.get("modifiee"):
            a = dict(a)
            if q.get("indicateur"):
                a["indicateur"] = q["indicateur"]
            return a
        return q

    sections = [{"lettre": "A", "titre": "Identification du répondant", "ids": []}]
    for q in questions_identification(fiche, profils, secteurs, cadrage.get("domaine", "")):
        sections[0]["ids"].append(garder(q))
    # indicateurs de profil (taille, statut, chiffre d'affaires…) : posés avec l'identification, avant le filtre d'éligibilité
    informel = contient_informel(secteurs)

    def q_ind(i):
        q = question_indicateur(i, profils)
        if informel and not i.get("question"):  # petits métiers : « votre activité » plutôt que « votre entreprise »
            t = q["texte"]
            for a, b in (("le niveau d'activité de votre entreprise", "votre niveau d'activité"), ("l'activité de votre entreprise", "votre activité"),
                         ("de votre entreprise", "de votre activité"), ("votre entreprise", "votre activité")):
                t = t.replace(a, b)
            q["texte"] = t
        return q
    sections[0]["ids"] += [garder(q_ind(i)) for i in inds if i.get("identification")]
    inds = [i for i in inds if not i.get("identification")]
    blocs = []
    # une section peut ne contenir que des questions ajoutées à la main
    for b in [i["bloc"] for i in inds] + [a.get("bloc") for a in anciennes.values() if a.get("ajoutee")]:
        if b and b not in blocs:
            blocs.append(b)
    for bloc in blocs:
        qs = [garder(q_ind(i)) for i in inds if i["bloc"] == bloc]
        qs += [a for a in anciennes.values() if a.get("ajoutee") and a.get("bloc") == bloc]
        sections.append({"lettre": "", "titre": bloc, "ids": qs})
    sections.append({"lettre": "", "titre": "Clôture", "ids": [
        # contrôle qualité : un échantillon de répondants est rappelé pour vérifier que l'entretien a bien eu lieu
        garder(_q("cl_rappel", "Datatym rappelle quelques répondants pour vérifier la bonne réalisation de l'enquête. "
                  "Acceptez-vous d'être recontacté brièvement à ce sujet ?", "select_one",
                  [{"code": "oui", "label": "Oui"}, {"code": "non", "label": "Non"}], fixe=True,
                  consigne="Lire la question. Le rappel dure moins de deux minutes.")),
        *([garder(_q("cl_entreprise", "Quel est le nom de votre entreprise ou de votre structure ?", "text", fixe=True,
                     condition_sur=("cl_rappel", "oui"), consigne="Utilisé uniquement pour le rappel de contrôle, jamais publié."))]
          if public_organisations(fiche, [pr["libelle"] for pr in profils]) else []),
        garder(_q("cl_telephone", "À quel numéro de téléphone pouvons-nous vous joindre pour ce rappel ?", "text", fixe=True,
                  condition_sur=("cl_rappel", "oui"), consigne="Noter le numéro avec l'indicatif du pays (+221…).")),
        # une seule question pour la restitution : l'adresse laissée vaut accord pour recevoir les résultats
        garder(_q("cl_email", "Pour recevoir les principaux résultats du baromètre, indiquez votre adresse e-mail (facultatif).",
                  "email", fixe=True, obligatoire=False)),
        garder(_q("cl_commentaire", "Avez-vous une remarque ou une suggestion à formuler ?", "text", fixe=True, obligatoire=False)),
    ]})
    sections = _ordre_precedent(sections, structure)
    _relettrer(sections)
    return profils, sections


def numeroter(sections, profils):
    """Attribue N°, variables, conditions lisibles et expressions XLSForm."""
    toutes = []
    var_de = {}
    for s in sections:
        n = 0
        for q in s["ids"]:
            n += 1
            if q["id"] == "id_enqueteur" and not q.get("var_source"):
                # plus de codes provisoires Enq1, Enq2… : liste des RH (échantillonnage) + « Autre enquêteur (à préciser) »
                mods = [m for m in q.get("modalites") or [] if not re.fullmatch(r"enq\d+", str(m.get("code", "")))]
                q["modalites"] = mods if any(m["code"] == "autre" for m in mods) else mods + [dict(AUTRE_ENQUETEUR)]
                if "Liste mise à jour à l'étape échantillonnage" in (q.get("consigne") or ""):
                    q["consigne"] = CONSIGNE_ENQUETEUR
            if q.get("var_source"):  # formulaire fourni : nom et numéro du script conservés
                q["num"], q["var"] = q.get("num_source") or q["var_source"].upper(), q["var_source"]
            else:
                q["num"] = f"{s['lettre']}{n}"
                q["var"] = f"{s['lettre'].lower()}{n}"
            q["section"] = s["lettre"]
            var_de[q["id"]] = q["var"]
            toutes.append(q)
    var_profil = var_de.get("id_profil", "a3")
    lib_profil = {pr["code"]: pr["libelle"] for pr in profils}
    num_de = {q["id"]: q["num"] for q in toutes}
    par_id = {q["id"]: q for q in toutes}
    for q in toutes:
        conds, rel = [], []
        if q.get("profils"):
            conds.append("Si fonction = " + " ou ".join(lib_profil.get(c, c) for c in q["profils"]))
            rel.append("(" + " or ".join(f"${{{var_profil}}} = '{c}'" for c in q["profils"]) + ")")
        if q.get("condition_sur"):
            cible_id, valeur = q["condition_sur"]
            if cible_id in var_de:
                conds.append(f"Si {num_de[cible_id]} = {valeur}")
                rel.append(f"${{{var_de[cible_id]}}} = '{valeur}'")
        clauses = [c for c in q.get("conditions") or [] if c[0] in par_id]
        if clauses:
            textes, exprs = [], []
            for cible_id, valeurs, sauf in clauses:
                cible = par_id[cible_id]
                libs = {m["code"]: m["label"] for m in cible.get("modalites") or []}
                v = var_de[cible_id]
                if cible["type"] == "select_multiple":
                    e = " or ".join(f"selected(${{{v}}}, '{c}')" for c in valeurs)
                    textes.append(f"{num_de[cible_id]} {'ne contient pas' if sauf else 'contient'} " + " ou ".join(libs.get(c, c) for c in valeurs))
                else:
                    e = " or ".join(f"${{{v}}} = '{c}'" for c in valeurs)
                    textes.append(f"{num_de[cible_id]} {'≠' if sauf else '='} " + " ou ".join(libs.get(c, c) for c in valeurs))
                exprs.append(f"not({e})" if sauf else f"({e})")
            conds.append("Si " + " ou ".join(textes))
            rel.append("(" + " or ".join(exprs) + ")" if len(exprs) > 1 else exprs[0])
        q["condition"] = " et ".join(conds)
        q["relevant"] = " and ".join(rel)
        # formulaire fourni : sa condition d'origine, tant qu'elle n'a pas été remplacée dans l'éditeur
        brut = (q.get("xls") or {}).get("relevant")
        if brut and not q.get("conditions_modifiees"):
            q["relevant"] = brut
            q["condition"] = "Posée si " + _lisible_xpath(brut, {x.get("var"): x for x in toutes})
    return toutes


def _lisible_xpath(expr, par_var):
    """Condition XLSForm en clair : ${A4} = 'oui' → A4 = Oui ; selected(${D1}, 'agence') → D1 contient Visites en agence."""
    def lib(var, code):
        q = par_var.get(var) or {}
        return next((m["label"] for m in q.get("modalites") or [] if m["code"] == code), code)

    def num(var):
        return (par_var.get(var) or {}).get("num", var)
    t = re.sub(r"selected\(\$\{(\w+)\},\s*'([^']*)'\)", lambda m: f"{num(m.group(1))} contient « {lib(m.group(1), m.group(2))} »", expr)
    t = re.sub(r"count-selected\(\$\{(\w+)\}\)", lambda m: f"nombre de réponses à {num(m.group(1))}", t)
    t = re.sub(r"\$\{(\w+)\}\s*(!=|=)\s*'([^']*)'", lambda m: f"{num(m.group(1))} {'≠' if m.group(2) == '!=' else '='} « {lib(m.group(1), m.group(3))} »", t)
    t = re.sub(r"\$\{(\w+)\}", lambda m: num(m.group(1)), t)
    return t.replace(" and ", " et ").replace(" or ", " ou ").replace("not(", "non (")


def duree_estimee(toutes, profils, mode):
    """Durée en minutes par profil (mode terrain : lecture des modalités, +30 %)."""
    res = {}
    for pr in profils:
        s = 45  # accueil et consentement
        for q in toutes:
            if q.get("terrain_seul") and mode == "digital":
                continue
            if q.get("profils") and pr["code"] not in q["profils"]:
                continue
            # ligne de grille (« Question — critère ») : même échelle que la ligne précédente, réponse plus rapide
            sec = 8 if " — " in (q.get("texte") or "") and q["type"] == "select_one" else SECONDES.get(q["type"], 15)
            if q["type"] == "select_multiple":
                sec += 20  # précision « Autre »
            # question filtrée : seule une partie des répondants la voit (estimation : la moitié)
            filtree = q.get("conditions") or q.get("condition_sur") or (q.get("xls") or {}).get("relevant")
            s += sec * (0.5 if filtree else 1)
        res[pr["code"]] = round(s * (1.3 if mode == "terrain" else 1.0) / 60, 1)
    return res


def consentement(fiche, minutes):
    return (f"Bonjour. Datatym, cabinet d'études et de données, réalise {du_barometre(fiche['theme'], 'le')}. "
            f"Ce questionnaire dure environ {math.ceil(minutes)} minutes. Vos réponses sont strictement confidentielles et "
            "seront uniquement exploitées de façon statistique : aucun résultat nominatif ne sera publié. Votre participation "
            "est volontaire et vous pouvez l'interrompre à tout moment. Datatym est responsable de cette étude.")


def construire_depuis_xlsform(projet, cadrage, precedentes=None, structure=None):
    """Questionnaire tiré d'un formulaire XLSForm fourni : une section par groupe de premier niveau, noms et codes du
    script conservés, chaque question rattachée à son indicateur par son code d'origine. Les retouches faites dans
    l'éditeur sont gardées d'une génération à l'autre ; le formulaire rendu reste celui du script, modifications comprises."""
    from .. import xlsform_source as X
    source = cadrage["xlsform"]
    profils = cadrage.get("profils") or profils_depuis_cible(projet["fiche"]["cible"])
    par_code = {i.get("code_origine"): i for i in indicateurs_actifs(cadrage) if i.get("code_origine")}
    inactifs = {i.get("code_origine") for i in cadrage.get("indicateurs", []) if i.get("actif") is False}
    anciennes = {q["id"]: q for q in (precedentes or [])}
    c = X.cles(source)
    # questions clés du script : mêmes rôles que dans un questionnaire de la plateforme (suivi, quotas, rapport, rappels)
    roles = {n: r for r, n in (("id_zone", c.get("question_pays")), ("id_secteur", c.get("question_secteur")),
                                ("id_profil", c.get("question_profil")), ("id_enqueteur", c.get("id_enqueteur"))) if n}
    sections, ordre = [], {}
    for x in X.questions(source):
        if x["name"] in inactifs:
            continue  # indicateur désactivé au cadrage : la question sort du formulaire
        ind = par_code.get(x["name"])
        type_ = x["type"] if x["type"] in ("select_one", "select_multiple", "text", "integer") else ("integer" if x["type"] in ("decimal", "range") else "text")
        q = _q(roles.get(x["name"]) or (f"q_{ind['id']}" if ind else f"x_{x['name']}"), X.lisible(source, x["texte"]), type_, [dict(m) for m in x["modalites"]],
               indicateur=ind["id"] if ind else None, var_source=x["name"], num_source=x["num"], xls=x["xls"], liste=x["liste"],
               sous_groupe=x["sous_groupe"], bloc=x["section_titre"], obligatoire=str(x["xls"].get("required", "")).lower() in ("yes", "true", "1"),
               consigne=X.lisible(source, x["xls"].get("hint") or x["xls"].get("guidance_hint") or ""))
        a = anciennes.get(q["id"])
        if a and a.get("modifiee"):
            q = dict(a, indicateur=q["indicateur"], var_source=q["var_source"], num_source=q["num_source"], xls=q["xls"], liste=q["liste"])
        cle = x["section"] or "_sans_section"
        if cle not in ordre:
            ordre[cle] = len(sections)
            sections.append({"lettre": "", "titre": x["section_titre"], "ids": [], "groupe": x["section"]})
        sections[ordre[cle]]["ids"].append(q)
    # questions placées avant la première section du script (consentement…) : en tête de la première section, comme
    # dans le formulaire ; sans cela elles prendraient la lettre A et décaleraient toutes les sections du script
    if len(sections) > 1 and not sections[0]["groupe"]:
        intro = sections.pop(0)
        for q in intro["ids"]:
            q["bloc"] = sections[0]["titre"]
        sections[0]["ids"] = intro["ids"] + sections[0]["ids"]
    # questions ajoutées dans l'éditeur : à leur place précédente
    for a in anciennes.values():
        if a.get("ajoutee"):
            s = next((s for s in sections if s["titre"] == a.get("bloc")), sections[-1] if sections else None)
            if s is not None:
                s["ids"].append(a)
    sections = _ordre_precedent(sections, structure) if structure and len(sections) >= 3 else sections
    _relettrer(sections)
    return profils, sections


def generer(projet, cadrage, precedent=None):
    prec = (precedent or {}).get("questions_plates")
    if cadrage.get("xlsform"):
        from .. import xlsform_source as X
        profils, sections = construire_depuis_xlsform(projet, cadrage, prec, (precedent or {}).get("sections"))
        data = {"profils": profils, "sections": sections, "xlsform": cadrage["xlsform"], "cles": X.cles(cadrage["xlsform"]),
                "xlsform_questions": [x["name"] for x in X.questions(cadrage["xlsform"])],
                "xlsform_refs": X.references(cadrage["xlsform"])}
        for k in ("consentement_modifie",):
            if (precedent or {}).get(k):
                data[k] = precedent[k]
        return finaliser(projet, data)
    profils, sections = construire_questions(projet, cadrage, prec, (precedent or {}).get("sections"))
    return finaliser(projet, {"profils": profils, "sections": sections})


def finaliser(projet, data):
    profils, sections = data["profils"], data["sections"]
    toutes = numeroter(sections, profils)
    data["questions_plates"] = toutes
    data["duree_terrain"] = duree_estimee(toutes, profils, "terrain")
    data["duree_digital"] = duree_estimee(toutes, profils, "digital")
    maxi = max(list(data["duree_terrain"].values()) + [1])
    data["duree_max"] = maxi
    data["alerte_duree"] = maxi > DUREE_MAX
    data["consentement"] = data.get("consentement_modifie") or consentement(projet["fiche"], min(maxi, DUREE_MAX))
    return data


TYPE_INDICATEUR = {"select_one": "unique", "select_multiple": "multiple", "integer": "numerique"}


def synchroniser_cadrage(data, cadrage, avant):
    """Répercute dans le cadrage ce qui a été décidé dans le questionnaire, pour que note de cadrage, dictionnaire
    et rapport restent cohérents : question retirée, section renommée ou question déplacée, question à inclure au rapport.
    Renvoie les identifiants de questions renommés et les changements à inscrire au journal."""
    inds = {i["id"]: i for i in cadrage.get("indicateurs", [])}
    renommees, changements = {}, []
    sections = data["sections"]

    def suivant():
        nums = [int(k[1:]) for k in inds if k[1:].isdigit()]
        return f"I{(max(nums) + 1 if nums else 1):02d}"

    for k, s in enumerate(sections):
        milieu = 0 < k < len(sections) - 1
        for q in s["ids"]:
            if milieu:
                q["bloc"] = s["titre"]
            calculable = q["type"] in TYPE_INDICATEUR
            ind = inds.get(q.get("indicateur"))
            if q.get("ajoutee") and q.get("dans_rapport") and calculable:
                ident = suivant()
                ind = {"id": ident, "actif": True, "objet": "", "sens": "", "definition": "", "ajoute_questionnaire": True, "niveau": "tous"}
                inds[ident] = ind
                cadrage["indicateurs"].append(ind)
                renommees[q["id"]] = f"q_{ident}"
                q.update(id=f"q_{ident}", indicateur=ident, ajoutee=False, modifiee=True)
                changements.append(f"indicateur {ident} créé")
            elif ind and ind.get("ajoute_questionnaire") and not (q.get("dans_rapport") is not False and calculable):
                cadrage["indicateurs"].remove(ind)
                del inds[ind["id"]]
                changements.append(f"indicateur {ind['id']} retiré du rapport")
                q.update(indicateur=None, ajoutee=True, dans_rapport=False, modifiee=True)
                continue
            if ind and ind.get("ajoute_questionnaire"):
                # formulation, type et modalités suivent la question
                valeurs = {"libelle": q["texte"], "question": q["texte"], "type": TYPE_INDICATEUR[q["type"]], "bloc": s["titre"],
                           "options": [m["label"] for m in q.get("modalites") or []], "niveau": q.get("profils") or "tous"}
                if any(ind.get(c) != v for c, v in valeurs.items()):
                    if ind.get("libelle"):  # déjà créé : sa formulation change
                        changements.append(f"indicateur {ind['id']} actualisé")
                    ind.update(valeurs, definition="")
            elif ind and milieu and ind.get("bloc") != s["titre"]:
                changements.append(f"indicateur {ind['id']} placé dans « {s['titre']} »")
                ind["bloc"] = s["titre"]
    restantes = {q.get("indicateur") for s in sections for q in s["ids"]}
    for q in avant:
        ind = inds.get(q.get("indicateur"))
        if ind and q["indicateur"] not in restantes and ind.get("actif", True):
            if ind.get("ajoute_questionnaire"):
                cadrage["indicateurs"].remove(ind)
                del inds[ind["id"]]
            else:
                ind["actif"] = False
            changements.append(f"indicateur {q['indicateur']} désactivé")
    return renommees, changements


def normaliser(projet, data):
    """Après édition : sections vides retirées, lettres et variables recalculées selon l'ordre choisi, filtres vérifiés."""
    sections = data["sections"]
    if len(sections) < 2:
        raise ValueError("L'identification et la clôture du questionnaire ne peuvent pas être supprimées.")
    garde = [sections[0]] + [s for s in sections[1:-1] if s.get("ids")] + [sections[-1]]
    titres = [str(s.get("titre") or "").strip() for s in garde]
    if not all(titres):
        raise ValueError("Donnez un nom à chaque section.")
    doubles = {t for t in titres if titres.count(t) > 1}
    if doubles:
        raise ValueError(f"Deux sections portent le même nom : « {sorted(doubles)[0]} ».")
    for s, t in zip(garde, titres):
        s["titre"] = t
    data["sections"] = garde
    _relettrer(garde)
    # une question retirée ne laisse pas de filtre orphelin derrière elle
    ids = {q["id"] for s in garde for q in s["ids"]}
    for s in garde:
        for q in s["ids"]:
            if q.get("conditions"):
                q["conditions"] = [c for c in q["conditions"] if c[0] in ids]
            if q.get("condition_sur") and q["condition_sur"][0] not in ids:
                q.pop("condition_sur")
    data = finaliser(projet, data)
    rang = {q["id"]: k for k, q in enumerate(data["questions_plates"])}
    num = {q["id"]: q["num"] for q in data["questions_plates"]}
    for q in data["questions_plates"]:
        sources = [c[0] for c in q.get("conditions") or []] + ([q["condition_sur"][0]] if q.get("condition_sur") else [])
        for src in sources:
            if rang[src] > rang[q["id"]]:
                raise ValueError(f"La question {q['num']} dépend de la réponse à {num[src]} : elle doit rester après elle.")
    return data


def _mods_txt(q):
    if q["type"] in ("select_one", "select_multiple"):
        return "\n".join(f"{m['code']} = {m['label']}" for m in q["modalites"])
    return ""


def _controle(q, mode):
    c = ["Obligatoire" if q.get("obligatoire", True) else "Facultatif"]
    if q.get("terrain_seul") and mode == "digital":
        c = ["Facultatif", "Présélectionné par le lien de l'enquêteur"]
    if q.get("max_choix"):
        c.append(f"{q['max_choix']} réponses au maximum")
    if q["type"] == "select_multiple" and any(m["code"] == NSP_CODE for m in q.get("modalites", [])):
        c.append("« Ne sait pas » exclut les autres réponses")
    if q["type"] == "email":
        c.append("Format e-mail valide")
    return "\n".join(c)


def _version(projet, data, cadrage, mode):
    """Questionnaire au format de l'exemplaire Datatym : un tableau par section, avec sauts et contrôles."""
    fiche = projet["fiche"]
    terrain = mode == "terrain"
    noms_ind = {i["id"]: i["libelle"] for i in cadrage.get("indicateurs", [])}
    durees = data["duree_terrain"] if terrain else data["duree_digital"]
    lib = {pr["code"]: pr["libelle"] for pr in data["profils"]}
    outil = noms_outils(fiche)
    q_profil = next((q for q in data["questions_plates"] if q["id"] == "id_profil"), None)
    colonnes = ["N°", "Variable", "Question", "Modalités (code = libellé)", "Type", "Condition d'affichage", "Contrôle"]
    largeurs = [0.55, 0.65, 2.6, 2.2, 0.85, 1.6, 1.1]
    if terrain:
        colonnes.append("Consigne enquêteur")
        largeurs = [0.55, 0.6, 2.3, 2.0, 0.8, 1.45, 1.0, 1.5]

    def ligne(num, var, texte, mods, type_, condition, controle, consigne=""):
        l = [num, var, texte, mods, type_, condition, controle]
        return l + [consigne] if terrain else l

    intro = (f"Questionnaire aligné sur le formulaire {outil} (XLSForm), version du {aujourdhui()}. "
             + ("L'enquêteur lit chaque question et ses modalités telles qu'elles sont écrites, puis saisit la réponse. " if terrain else
                "Le répondant remplit lui-même le questionnaire, section par section, à partir du lien ou du code QR de son enquêteur. ")
             + f"Durée estimée : environ {math.ceil(max(durees.values()))} minutes ("
             + " ; ".join(f"{lib[c]} {str(v).replace('.', ',')} min" for c, v in durees.items()) + f"), plafonnée à {DUREE_MAX} minutes.")
    sections = [
        section("intro", "", [p(intro)], source="auto"),
        section("conventions", "Conventions", [liste([
            "**N°** : numéro affiché au répondant. Les sections vont de A à " + data["sections"][-1]["lettre"]
            + " ; la page d'accueil (message et consentement) n'est pas numérotée.",
            "**Variable** : nom de la colonne dans la base. Les noms suivent la numérotation affichée : lettre de la section en minuscule et "
            "numéro de la question (A2 est enregistrée dans a2).",
            "**Modalités** : code enregistré = libellé affiché. Les échelles ordinales sont codées en chiffres, de la modalité la plus "
            f"défavorable à la plus favorable ; « Ne sait pas » est codé {NSP_CODE}.",
            "**Condition d'affichage** : la question n'apparaît que si la condition est remplie ; la condition de la section s'ajoute "
            "à celle de la question.",
            "Toutes les questions sont obligatoires sauf mention **Facultatif**.",
            "Champs automatiques, non affichés : start, end, today, enqueteur, duree_minutes (annexe A).",
        ])], source="auto"),
        section("accueil", "Accueil et consentement", [tableau(colonnes, [
            ligne("", "message", data["consentement"], "", "Message affiché", "", "", "Lire le message en entier" if terrain else ""),
            ligne("Consentement", "consentement", "Acceptez-vous de participer à cette étude ?", "oui = Oui\nnon = Non", "Choix unique", "",
                  "Obligatoire", "Sans « Oui », l'entretien s'arrête" if terrain else ""),
            ligne("", "consentement_fin", "Merci de votre attention.", "", "Message affiché", "Si Consentement = Non", ""),
        ], largeurs=largeurs, taille=8.5)], source="auto"),
    ]
    for k, sec in enumerate(data["sections"]):
        cond_sec = "Si Consentement = Oui" + (f" et {q_profil['num']} ≠ {libelle_hors_cible(q_profil)}" if k and q_profil else "")
        lignes = []
        for q in sec["ids"]:
            lignes.append(ligne(q["num"], q["var"], q["texte"], _mods_txt(q), TYPE_LIB.get(q["type"], q["type"]),
                                q.get("condition", ""), _controle(q, mode), q.get("consigne", "")))
            if q["type"] == "select_multiple" and any(m["code"] == "autre" for m in q["modalites"]):
                lignes.append(ligne(f"{q['num']} (préciser)", f"{q['var']}_autre", "Préciser Autre", "", "Texte libre",
                                    f"Si Autre coché en {q['num']}", "Obligatoire", "Noter les mots du répondant"))
            if q["id"] == "id_profil":
                hors = libelle_hors_cible(q)
                lignes.append(ligne("", "hors_cible", f"Ce baromètre ne concerne pas votre {'fonction' if hors == 'Autre fonction' else 'profil'}. Merci de votre attention.", "",
                                    "Message affiché", f"Si {q['num']} = {hors}", "", "Remercier et arrêter l'entretien"))
        if k == len(data["sections"]) - 1:
            lignes.append(ligne("", "merci", "Merci pour votre participation.", "", "Message affiché", "", ""))
        sections.append(section(f"sec_{sec['lettre']}", f"Section {sec['lettre']} : {sec['titre']}", [
            p(f"Condition de la section : {cond_sec}"),
            tableau(colonnes, lignes, largeurs=largeurs, taille=8.5)], source="auto"))
    champs = [["start", "Début de l'entretien (horodatage)"], ["end", "Fin de l'entretien (horodatage)"],
              ["today", "Date de l'entretien"], ["enqueteur", "Code de l'enquêteur (copie de la question d'identification)"],
              ["duree_minutes", "Durée de l'entretien en minutes, calculée à partir de start et end"]]
    sections.append(section("annexe_a", "Annexe A : champs calculés", [
        p("Calculés automatiquement par le formulaire, invisibles pour le répondant, enregistrés dans la base."),
        tableau(["Variable", "Signification"], champs, largeurs=[1, 4], taille=9)], source="auto"))
    sections.append(section("annexe_b", "Annexe B : indicateurs de la note de cadrage et questions correspondantes", [
        tableau(["Indicateur", "Questions", "Variables"], [
            [f"{iid} — {noms_ind.get(iid, '')}", ", ".join(q["num"] for q in data["questions_plates"] if q.get("indicateur") == iid),
             ", ".join(q["var"] for q in data["questions_plates"] if q.get("indicateur") == iid)]
            for iid in dict.fromkeys(q["indicateur"] for q in data["questions_plates"] if q.get("indicateur"))],
            largeurs=[3, 1, 1], taille=9)], source="auto"))
    return {"titre": fiche["theme"], "sous_titre": "", "surtitre": "", "meta": [f"Version du {aujourdhui()}"],
            "en_tete": "", "paysage": True, "sections": sections}


CONSIGNE_TYPE = {"select_one": "Choix unique", "select_multiple": "Choix multiple", "text": "Texte libre",
                 "integer": "Nombre", "email": "Texte court (e-mail)", "note": "Message affiché"}


def consignes_terrain(data):
    """Consignes de l'enquêteur par question (type, sauts, limites), communes au questionnaire terrain et à la formation."""
    toutes = data["questions_plates"]
    par_id = {q["id"]: q for q in toutes}
    lib_profil = {pr["code"]: pr["libelle"] for pr in data["profils"]}
    q_profil = par_id.get("id_profil")

    def libelle(q, code):
        return next((m["label"] for m in q.get("modalites", []) if m["code"] == code), code)

    # sauts déclenchés par chaque question (lecture côté question parente)
    declenche = {}
    for q in toutes:
        if q.get("condition_sur"):
            parent = par_id.get(q["condition_sur"][0])
            if parent:
                declenche.setdefault(parent["id"], []).append(
                    f"Si « {libelle(parent, q['condition_sur'][1])} » : poser {q['var']}.")

    def consigne(q):
        lignes = [CONSIGNE_TYPE.get(q["type"], q["type"])]
        if q.get("terrain_seul"):
            lignes.append("Facultatif. Rempli par l'enquêteur, ne pas lire.")
        elif not q.get("obligatoire", True):
            lignes.append("Facultatif.")
        if q.get("max_choix"):
            lignes.append(f"{q['max_choix']} réponses au maximum.")
        if q["type"] == "select_multiple" and any(m["code"] == NSP_CODE for m in q.get("modalites", [])):
            lignes.append("« Ne sait pas » ne se coche pas avec une autre réponse.")
        if q.get("profils") and q_profil:
            lignes.append(f"Poser seulement si {q_profil['var']} est "
                          + " ou ".join(f"« {lib_profil.get(c, c)} »" for c in q["profils"]) + ".")
        if q.get("condition_sur") and q["condition_sur"][0] in par_id:
            parent = par_id[q["condition_sur"][0]]
            lignes.append(f"Poser seulement si {parent['var']} est « {libelle(parent, q['condition_sur'][1])} ».")
        if q["id"] == "id_profil":
            lignes.append(f"Si « {libelle_hors_cible(q)} » : remercier et terminer.")
        lignes += declenche.get(q["id"], [])
        if q["type"] == "text":
            lignes.append("Noter la réponse mot pour mot.")
        if q.get("consigne") and not q.get("terrain_seul"):
            lignes.append(q["consigne"])
        return lignes

    return {q["id"]: consigne(q) for q in toutes}


def _version_terrain(projet, data, cadrage):
    """Version enquêteur au format « version longue » : Code | Question | Consigne | Réponses, sauts en clair."""
    fiche = projet["fiche"]
    outil = noms_outils(fiche)
    toutes = data["questions_plates"]
    consignes = consignes_terrain(data)

    def consigne(q):
        return "\n".join(consignes[q["id"]])

    def reponses(q):
        return "\n".join(f"• {m['label']}" for m in q.get("modalites", [])) if q["type"] in ("select_one", "select_multiple") else ""

    colonnes, largeurs = ["Code", "Question", "Consigne", "Réponses"], [3, 9.2, 5.2, 8.7]
    n_questions = len(toutes)
    derniere = data["sections"][-1]["lettre"]
    sections = [
        section("intro", "", [p(
            f"Version longue du questionnaire, à administrer par l'enquêteur. Elle reprend toutes les questions du formulaire {outil} "
            f"du {aujourdhui()}, dans le même ordre, avec les mêmes codes, libellés et réponses.")], source="auto"),
        section("mode_emploi", "Mode d'emploi", [liste([
            f"Le questionnaire compte {n_questions} questions, réparties en {len(data['sections'])} sections de A à {derniere}, après l'accueil.",
            "L'enquêteur lit la question en gras, puis les réponses.",
            "La colonne Consigne indique le type de question, les sauts et les limites de réponses. Elle ne se lit pas au répondant.",
            "Sauf mention « Facultatif », toutes les questions sont obligatoires.",
        ])], source="auto"),
        section("accueil", "Accueil et consentement", [tableau(colonnes, [[
            "consentement", f"{data['consentement']}\n**Acceptez-vous de participer à cette étude ?**",
            "Choix unique\nSi « Non » : remercier et terminer.", "• Oui\n• Non"]], largeurs=largeurs, taille=10.5)], source="auto"),
    ]
    for sec in data["sections"]:
        lignes = []
        for q in sec["ids"]:
            lignes.append([q["var"], f"**{q['texte']}**", consigne(q), reponses(q)])
            if q["type"] == "select_multiple" and any(m["code"] == "autre" for m in q["modalites"]):
                lignes.append([f"{q['var']}_autre", "**Préciser « Autre »**",
                               f"Texte libre\nPoser seulement si « Autre » est coché en {q['var']}. Noter la réponse mot pour mot.", ""])
        sections.append(section(f"sec_{sec['lettre']}", f"Section {sec['lettre']} : {sec['titre']}", [
            tableau(colonnes, lignes, largeurs=largeurs, taille=10.5)], source="auto"))
    return {"titre": fiche["theme"], "sous_titre": "", "surtitre": "", "meta": [f"Version du {aujourdhui()}"],
            "en_tete": "", "paysage": True, "sections": sections}


def construire_docs(projet, data, cadrage):
    return {"questionnaire_terrain": _version_terrain(projet, data, cadrage)}
