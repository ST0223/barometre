"""Formulaire XLSForm fourni (KoboToolbox) comme source du questionnaire.

Le script conçu dans Kobo reste la référence : noms des questions, codes des réponses, listes filtrées par pays
(colonnes supplémentaires de « choices » et choice_filter), conditions, contraintes, indices, apparences, champs
calculés et champs transmis par le lien sont conservés tels quels. La plateforme en tire ses indicateurs et ses
documents, et rend le formulaire en y appliquant les modifications faites dans l'éditeur.
"""
import re
from datetime import datetime

import openpyxl

TYPES_QUESTION = {"select_one", "select_multiple", "integer", "decimal", "text", "date", "range"}
NUM_RE = re.compile(r"^\s*\**\s*([A-Z]{1,2}\d{1,2}[a-z]?(?:_\w+)?)\s*[.)]\s*\**\s*")


def _cellule(v):
    return "" if v is None else str(v).strip() if not isinstance(v, (int, float)) else (str(int(v)) if float(v).is_integer() else str(v))


def lire(chemin):
    """Feuilles survey, choices et settings, colonnes comprises, valeurs en texte."""
    wb = openpyxl.load_workbook(chemin, data_only=True)
    noms = {ws.title.strip().lower(): ws for ws in wb.worksheets}
    if "survey" not in noms:
        raise ValueError("Ce classeur n'est pas un formulaire XLSForm : la feuille « survey » est absente.")

    def feuille(nom):
        ws = noms.get(nom)
        if ws is None:
            return [], []
        lignes = list(ws.iter_rows(values_only=True))
        if not lignes:
            return [], []
        tete = [_cellule(c) for c in lignes[0]]
        rangs = []
        for l in lignes[1:]:
            if not any(c not in (None, "") for c in l):
                continue
            rangs.append({tete[k]: _cellule(l[k]) if k < len(l) else "" for k in range(len(tete)) if tete[k]})
        return [t for t in tete if t], rangs

    col_s, survey = feuille("survey")
    col_c, choices = feuille("choices")
    _, settings = feuille("settings")
    return {"colonnes_survey": col_s, "survey": survey, "colonnes_choices": col_c, "choices": choices,
            "settings": settings[0] if settings else {}, "importe_le": datetime.now().isoformat(timespec="seconds")}


def type_et_liste(ligne):
    t = (ligne.get("type") or "").split()
    return (t[0] if t else ""), (t[1] if len(t) > 1 else "")


def libelle(texte):
    """Libellé sans numéro ni gras : « **C1.** Quelle banque… » → (« C1 », « Quelle banque… »)."""
    t = re.sub(r"\*\*", "", texte or "").strip()
    m = NUM_RE.match(t)
    return (m.group(1), t[m.end():].strip()) if m else ("", t)


def listes(source):
    """Réponses de chaque liste, avec leurs attributs (pays, svc, filtre…)."""
    res = {}
    for c in source["choices"]:
        res.setdefault(c.get("list_name", ""), []).append(
            {"code": c.get("name", ""), "label": c.get("label", "") or c.get("name", ""),
             **{k: v for k, v in c.items() if k not in ("list_name", "name", "label") and v}})
    return res


def questions(source):
    """Questions du formulaire, dans l'ordre, rattachées à leur section (groupe de premier niveau) et, pour les lignes
    d'une grille, à leur sous-groupe. Les champs techniques (calculs, champs cachés, notes) ne sont pas des questions."""
    toutes, pile = [], []
    vu_section = False  # une question placée avant toute section (consentement…) relève de l'introduction
    listes_ = listes(source)
    for k, l in enumerate(source["survey"]):
        t, liste = type_et_liste(l)
        if t == "begin_group" or t == "begin_repeat":
            pile.append(l)
            vu_section = True
            continue
        if t in ("end_group", "end_repeat"):
            pile and pile.pop()
            continue
        if t not in TYPES_QUESTION or not l.get("name"):
            continue
        section = pile[0] if pile else None
        sous = pile[-1] if len(pile) > 1 else None
        num, texte = libelle(l.get("label", ""))
        if sous is not None and not num:
            n_sous, t_sous = libelle(sous.get("label", ""))
            num = l["name"].upper() if re.match(r"^[A-Z]\d", l["name"], re.I) else n_sous
            tete = re.sub(r"\s*\([^)]*\)\s*$", "", t_sous).rstrip(" ?:").strip()
            texte = f"{tete} — {texte}" if tete else texte  # sous-groupe sans titre (simple mise en page)
        _, t_section = libelle(section.get("label", "")) if section else ("", "")
        toutes.append({
            "rang": k, "name": l["name"], "type": t, "liste": liste, "num": num or l["name"].upper(), "texte": texte or l["name"],
            "section": section.get("name", "") if section else "", "section_titre": re.sub(r"^section\s+\w+\s*:\s*", "", t_section, flags=re.I) or (section or {}).get("name", "") or ("Questions" if vu_section else "Introduction"),
            "sous_groupe": sous.get("name", "") if sous is not None else "",
            "modalites": [dict(m) for m in listes_.get(liste, [])],
            "xls": {c: l.get(c, "") for c in ("relevant", "constraint", "constraint_message", "choice_filter", "appearance", "hint",
                                              "guidance_hint", "required", "required_message", "default", "read_only", "calculation")
                    if l.get(c)},
        })
    return toutes


def nom_calcule(source, *noms):
    """Premier champ calculé (ou caché) qui porte l'un de ces noms, s'il existe : pays final, profil final…"""
    presents = {l.get("name") for l in source["survey"] if type_et_liste(l)[0] in ("calculate", "hidden")}
    return next((n for n in noms if n in presents), None)


def lisible(source, texte):
    """Libellé dynamique rendu lisible pour les documents : ${lib_B3} → sa première formulation, ${op_label} → [op label]."""
    calculs = {l.get("name"): l.get("calculation", "") for l in source["survey"] if type_et_liste(l)[0] == "calculate"}

    def remplacer(m):
        nom = m.group(1)
        litteraux = re.findall(r"[\"“]([^\"”]{8,})[\"”]", calculs.get(nom, ""))
        if litteraux:
            return libelle(litteraux[0])[1]
        return "[" + nom.replace("_", " ").replace("label", "").replace("lib", "").strip() + "]"
    return re.sub(r"\$\{(\w+)\}", remplacer, texte or "")


def _question_de(qs, motif_nom=None, motif_texte=None, listes_=()):
    for q in qs:
        if (motif_nom and re.search(motif_nom, q["name"], re.I)) or (listes_ and q["liste"] in listes_) or \
                (motif_texte and re.search(motif_texte, q["texte"], re.I)):
            return q
    return None


def cles(source):
    """Variables clés pour le suivi : pays, secteur, profil (fonction), enquêteur, consentement, éligibilité (champ
    calculé de préférence). Le consentement n'est jamais pris pour la question du pays, même s'il parle « des pays »."""
    qs = questions(source)
    q_cons = _question_de(qs, motif_nom=r"^consent", motif_texte=r"accept\w* de participer")
    autres = [q for q in qs if q is not q_cons and q["type"] in ("select_one", "select_multiple")]
    q_pays = (_question_de(autres, listes_=("pays", "country")) or _question_de(autres, motif_texte=r"quel(le)?s? (pays|zone)")
              or _question_de(autres, motif_texte=r"\bpays\b"))
    q_secteur = _question_de(autres, listes_=("secteur", "sector")) or _question_de(autres, motif_texte=r"quel(le)?s? secteur|\bsecteur\b")
    q_profil = _question_de(autres, listes_=("profil", "profile", "cible"),
                            motif_texte=r"en tant que|à titre|titre personnel|vous répondez|quelle fonction|fonction occupez|votre fonction")
    q_enq = _question_de(qs, motif_nom=r"enqu", motif_texte=r"enquêteur|enqueteur")
    return {"id_zone": nom_calcule(source, "pays", "pays_final", "country") or (q_pays or {}).get("name"),
            "id_profil": nom_calcule(source, "profil_final", "profil") or (q_profil or {}).get("name"),
            "id_secteur": nom_calcule(source, "secteur_final", "secteur") or (q_secteur or {}).get("name"),
            "id_enqueteur": (q_enq or {}).get("name") or nom_calcule(source, "enqueteur"),
            "consentement": (q_cons or {}).get("name"), "eligible": nom_calcule(source, "eligible", "eligibilite"),
            "question_profil": (q_profil or {}).get("name"), "question_pays": (q_pays or {}).get("name"),
            "question_secteur": (q_secteur or {}).get("name")}


TYPE_IND = {"select_one": "unique", "select_multiple": "multiple", "integer": "numerique", "decimal": "numerique", "range": "numerique"}


def indicateurs(source):
    """Une question à choix ou numérique = un indicateur (code d'origine conservé) ; les questions d'éligibilité, de
    profil et de collecte (mode, enquêteur, consentement) servent à l'identification et au suivi."""
    c = cles(source)
    techniques = {c["consentement"], c["id_enqueteur"]}
    inds, k = [], 0
    for q in questions(source):
        if q["type"] not in TYPE_IND or q["name"] in techniques or re.match(r"^(contact|resultats|tirage)", q["name"], re.I):
            continue
        k += 1
        ind = {"id": f"I{k:02d}", "code_origine": q["name"], "libelle": lisible(source, q["texte"])[:90], "type": TYPE_IND[q["type"]],
               "bloc": q["section_titre"], "niveau": "tous", "actif": True, "sens": "", "objet": "", "question": lisible(source, q["texte"]),
               "options": [{"code": m["code"], "label": m["label"]} for m in q["modalites"]], "definition": ""}
        if q["type"] == "select_multiple":
            ind["max_choix"] = 0
        if re.search(r"[ée]ligibilit|profil|identification|donn[ée]es de collecte", q["section_titre"], re.I) or not q["section"]:
            ind["identification"] = True
        inds.append(ind)
    return inds


def profils(source, anciens=None):
    """Profils de la cible tirés de la question de profil (codes du formulaire) ; les poids déjà fixés suivent l'ordre."""
    c = cles(source)
    q = next((x for x in questions(source) if x["name"] == c["question_profil"]), None)
    if not q or not q["modalites"]:
        return None
    anciens = anciens or []
    res = []
    cibles = [m for m in q["modalites"] if not re.match(r"\s*autre\b", m["label"], re.I)]  # « Autre … » : hors cible
    for k, m in enumerate(cibles):
        p = {"code": m["code"], "libelle": m["label"], "niveau": "operationnel" if re.search(r"particulier|personnel", m["label"], re.I) else "direction"}
        if k < len(anciens) and "poids" in anciens[k]:
            p["poids"] = anciens[k]["poids"]
        res.append(p)
    return res


def references(source):
    """Pour chaque champ du script, les champs qui s'en servent (calculs, conditions, filtres, contraintes, libellés)."""
    res = {}
    for l in source["survey"]:
        nom = l.get("name", "")
        texte = " ".join(l.get(c, "") for c in ("relevant", "calculation", "choice_filter", "constraint", "label", "hint"))
        for ref in set(re.findall(r"\$\{(\w+)\}", texte)):
            if ref != nom:
                res.setdefault(ref, []).append(nom)
    return res


# ------------------------------------------------------------------ rendu du formulaire
def _ligne_question(q, colonnes, liste):
    """Ligne XLSForm d'une question ajoutée ou réécrite dans l'éditeur de la plateforme."""
    t = q["type"] if q["type"] not in ("select_one", "select_multiple") else f"{q['type']} {liste}"
    l = {c: "" for c in colonnes}
    l.update({"type": t, "name": q["var"], "label": f"{q['num']}. {q['texte']}", "relevant": q.get("relevant", ""),
              "required": "yes" if q.get("obligatoire") else ""})
    for c, v in (q.get("xls") or {}).items():
        if c in l and c not in ("relevant",) and v:
            l[c] = v
    if q.get("consigne") and "hint" in l and not l["hint"]:
        l["hint"] = q["consigne"]
    return l


def rendre(source, quest):
    """Formulaire à déployer : le script d'origine, avec les modifications faites dans la plateforme (libellés, réponses,
    caractère obligatoire, conditions modifiées, questions ajoutées ou retirées) et un nouveau numéro de version."""
    plates = quest.get("questions_plates") or []
    par_var = {q.get("var_source") or q["var"]: q for q in plates}
    colonnes = list(source["colonnes_survey"])
    for c in ("required", "required_message", "hint", "relevant", "appearance", "calculation"):
        if c not in colonnes:
            colonnes.append(c)
    listes_src = {}
    for ch in source["choices"]:
        listes_src.setdefault(ch.get("list_name", ""), []).append(ch)
    nouvelles_listes = {}

    def liste_pour(q, liste):
        """Liste d'origine si les réponses n'ont pas changé ; sinon une liste propre à la question."""
        origine = [(c.get("name"), c.get("label")) for c in listes_src.get(liste, [])]
        actuelles = [(m["code"], m["label"]) for m in q.get("modalites") or []]
        if liste and origine == actuelles:
            return liste
        nom = f"{liste or 'liste'}_{q['var']}".lower()
        # attributs d'origine (pays, svc, filtre…) gardés pour les réponses déjà présentes : le filtrage reste juste ;
        # une réponse nouvelle d'une liste filtrée par pays prend le pays de son préfixe (sn_…), sinon « tous »
        attrs = {c.get("name"): {k: v for k, v in c.items() if k not in ("list_name", "name", "label")} for c in listes_src.get(liste, [])}
        pays_connus = {a.get("pays") for a in attrs.values() if a.get("pays")}
        mods = []
        for m in q.get("modalites") or []:
            a = dict(attrs.get(m["code"], {}))
            if not a and pays_connus:
                prefixe = m["code"].split("_", 1)[0]
                a["pays"] = prefixe if prefixe in pays_connus else "tous"
            mods.append({**a, **m})
        nouvelles_listes[nom] = mods
        return nom

    sortie = []
    retirees = {n for n in (quest.get("xlsform_questions") or []) if n not in par_var}  # questions du script retirées dans l'éditeur
    # une question retirée dont le script se sert ailleurs (calcul, condition, filtre) est gardée : la retirer casserait le formulaire
    maintenues = sorted(n for n in retirees if references(source).get(n))
    retirees -= set(maintenues)
    quest["questions_maintenues"] = maintenues
    deja = set()
    ordre = [q.get("var_source") or q["var"] for q in plates]
    ajoutees = [q for q in plates if not q.get("var_source")]
    for l in source["survey"]:
        t, liste = type_et_liste(l)
        nom = l.get("name", "")
        if nom in retirees or (nom.endswith(("_autre", "_other")) and nom.rsplit("_", 1)[0] in retirees):
            continue
        ligne = {c: l.get(c, "") for c in colonnes}
        q = par_var.get(nom)
        if q is not None and t in TYPES_QUESTION:
            deja.add(nom)
            if q.get("modifiee"):
                num = q.get("num_source") or q["num"]
                gras = "**" in (l.get("label") or "")
                origine_lib = libelle(l.get("label", ""))[1]
                if q["texte"] != origine_lib and "${" not in (l.get("label") or "") and not q.get("sous_groupe"):
                    ligne["label"] = (f"**{num}.** " if gras else f"{num}. ") + q["texte"] if num and libelle(l.get("label", ""))[0] else q["texte"]
                if t in ("select_one", "select_multiple"):
                    ligne["type"] = f"{t} {liste_pour(q, liste)}"
                ligne["required"] = "yes" if q.get("obligatoire") else ""
                if q.get("conditions_modifiees"):
                    ligne["relevant"] = q.get("relevant", "")
                if q.get("consigne") and q.get("consigne") != (q.get("xls") or {}).get("hint", ""):
                    ligne["hint"] = q["consigne"]
        sortie.append(ligne)
        # questions ajoutées dans l'éditeur : juste après la question qui les précède
        if q is not None:
            k = ordre.index(nom)
            j = k + 1
            while j < len(plates) and not plates[j].get("var_source"):
                a = plates[j]
                if a["var"] not in deja:
                    liste_a = liste_pour(a, "") if a["type"] in ("select_one", "select_multiple") else ""
                    sortie.append(_ligne_question(a, colonnes, liste_a))
                    deja.add(a["var"])
                j += 1
    for a in ajoutees:  # sans question précédente reconnue : avant la fin du formulaire
        if a["var"] not in deja:
            sortie.append(_ligne_question(a, colonnes, liste_pour(a, "") if a["type"] in ("select_one", "select_multiple") else ""))
    if not any(l.get("name") == "duree_minutes" for l in sortie):
        d = {c: "" for c in colonnes}
        d.update(type="calculate", name="duree_minutes", calculation="round((decimal-date-time(${end}) - decimal-date-time(${start})) * 1440, 1)")
        if any(l.get("name") == "start" for l in sortie) and any(l.get("name") == "end" for l in sortie):
            sortie.append(d)
    col_c = list(source["colonnes_choices"]) or ["list_name", "name", "label"]
    choix = [{c: ch.get(c, "") for c in col_c} for ch in source["choices"]]
    for nom, mods in nouvelles_listes.items():
        for m in mods:
            choix.append({**{c: m.get(c, "") for c in col_c}, "list_name": nom, "name": m["code"], "label": m["label"]})
    reglages = dict(source.get("settings") or {})
    reglages["version"] = datetime.now().strftime("%Y%m%d%H%M")
    return colonnes, sortie, col_c, choix, reglages
