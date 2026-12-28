"""Agents de BAROMAKER : ils adaptent les fichiers et les paramètres aux concepts de l'étude ouverte.

Chaque agent fait une proposition et la plateforme la vérifie avant de l'afficher. Rien n'est appliqué sans
le chargé d'études, qui garde la main sur chaque valeur. Les agents utilisent la clé Anthropic des Paramètres.
Sans elle, la plateforme fonctionne comme avant, avec ses règles.

Les quatre agents :
  - cadrage : lit la note de cadrage importée et remplit la fiche de l'étude (écran « Lancer une étude ») ;
  - echantillonnage : propose la répartition des quotas par pays et par profil, et le rendement ;
  - questionnaire : relit les questions et propose des formulations, des réponses et des consignes plus justes ;
  - apurement : propose le recodage des « Autre (préciser) », le regroupement des noms de collecteurs et le nettoyage
    de la base (doublons, valeurs inhabituelles, incohérences, questionnaires incomplets).
"""
import copy
import json
import re
from datetime import date

from . import llm
from .outils import en_nombre

# ------------------------------------------------------------------ règles de méthode communes
METHODE = """Tu es un agent de BAROMAKER, la plateforme de Datatym (cabinet d'études et de données en Afrique de l'Ouest et
centrale) qui produit des baromètres d'opinion et de conjoncture auprès d'entreprises et de professionnels.

Les baromètres de Datatym sont des enquêtes par sondage NON PROBABILISTE, par la méthode des quotas. Tu appliques
les règles reconnues de la profession pour ce type d'enquête : norme ISO 20252 (études de marché, sociales et
d'opinion), code international ICC/ESOMAR, recommandations de l'AAPOR et de l'ESOMAR/WAPOR sur les échantillons
non probabilistes. En particulier :
- Un échantillon par quotas ne permet pas de calculer une vraie marge d'erreur. Une marge calculée comme pour un
  tirage aléatoire n'est qu'un ordre de grandeur indicatif, et doit être présentée comme tel.
- Les quotas portent sur les variables qui structurent les réponses : pays (ou zone), secteur, fonction du
  répondant. Chaque niveau qu'on veut lire dans le rapport (un pays, un profil) doit compter au moins 30 répondants.
  En dessous, un résultat se lit comme une tendance. 50 à 100 répondants sont souhaitables pour comparer des groupes.
- Une allocation non proportionnelle (plus de répondants dans les petits pays) est légitime pour pouvoir lire
  chaque pays. Les résultats d'ensemble doivent alors être redressés (pondération sur la structure connue).
- Questionnaire : une seule idée par question ; une formulation neutre, sans orienter la réponse ; un vocabulaire
  adapté au répondant ; une période de référence explicite (« au cours des 6 derniers mois ») ; des réponses
  exclusives et exhaustives ; des échelles équilibrées (autant de positions favorables que défavorables) ; un
  « Ne sait pas » distinct, jamais au milieu de l'échelle ; une durée de 15 minutes au plus.
- Apurement : les réponses reçues ne sont jamais modifiées, chaque correction est tracée et annulable. On ne recode
  une réponse que si le sens est sans ambiguïté ; dans le doute, elle reste en « Autre ». On n'écarte une réponse
  que pour un motif établi (doublon avéré, questionnaire inexploitable) et on ne remplace jamais une valeur par une
  estimation : une valeur impossible devient une valeur manquante.
- Transparence : tu n'inventes aucun chiffre, aucun nom, aucune source. Ce que tu proposes sans l'avoir lu dans les
  documents est présenté comme une proposition, avec sa raison.
- Confidentialité : tu ne demandes ni ne reproduis de coordonnées de répondants.

Tu écris en français professionnel, simple et précis. Tu proposes, le chargé d'études décide. Tu réponds
uniquement avec le JSON demandé."""

LISTE = [
    {"cle": "cadrage", "nom": "Agent de cadrage", "ou": "Lancer une étude › Importer une note de cadrage",
     "role": "Lit la note de cadrage Word et remplit la fiche de l'étude : thème, objectif, "
             "cible, pays, secteurs, taille, durée, commanditaire. Il distingue ce qu'il a lu dans la note de ce qu'il "
             "propose lui-même, et complète le contexte et les objectifs quand la lecture automatique ne les trouve pas. "
             "Tous les champs restent modifiables avant de créer l'étude."},
    {"cle": "echantillonnage", "nom": "Agent d'échantillonnage", "ou": "Étape Échantillonnage › Paramètres",
     "role": "Propose la répartition des quotas (poids des pays et des profils), le rendement par enquêteur et la part "
             "de réserves, selon les règles du sondage par quotas : au moins 30 répondants par niveau de lecture, une "
             "allocation qui permet de lire chaque pays, un redressement des résultats d'ensemble. Il montre les quotas "
             "avant et après ; la proposition s'applique aux paramètres, que vous enregistrez ou corrigez."},
    {"cle": "questionnaire", "nom": "Agent du questionnaire", "ou": "Étape Questionnaire › Questions",
     "role": "Relit chaque question au regard des indicateurs et des profils de l'étude, et propose une formulation "
             "plus neutre et plus claire, des libellés de réponses équilibrés et des consignes d'enquêteur. Il signale "
             "les questions doubles, orientées ou trop longues, et la durée de l'entretien. Les codes et les variables "
             "ne changent pas ; vous choisissez les propositions à reprendre, puis vous enregistrez."},
    {"cle": "apurement", "nom": "Agent d'apurement", "ou": "Étape Collecte › Apurement",
     "role": "Nettoie la base : il propose de recoder les réponses « Autre (préciser) » dans une modalité existante quand "
             "le sens est sans ambiguïté, de regrouper les écritures d'un même collecteur, d'écarter les doublons et les "
             "questionnaires inexploitables, et de vider, corriger ou confirmer les valeurs inhabituelles et incohérentes "
             "signalées par les contrôles. Chaque proposition est motivée ; celles que vous appliquez sont inscrites au "
             "journal et restent annulables. Les réponses reçues ne changent pas."},
]


class AgentIndisponible(RuntimeError):
    pass


def _appeler(consigne, schema, max_tokens=16000):
    if not llm.disponible():
        raise AgentIndisponible("Agent indisponible : activez la rédaction assistée et renseignez la clé Anthropic dans Paramètres.")
    res = llm.generer_json(consigne, schema, max_tokens=max_tokens, systeme=METHODE)
    if not res:
        raise AgentIndisponible({
            "cle": "La clé Anthropic est refusée (révoquée ou erronée) : saisissez une clé valide dans Paramètres.",
            "credit": "Le compte Anthropic n'a plus de crédit : rechargez-le, puis relancez l'agent.",
            "charge": "Le service d'IA est momentanément saturé : réessayez dans une minute.",
        }.get(llm.derniere_erreur["motif"], "L'agent n'a pas pu répondre (connexion au service d'IA). Réessayez dans un instant."))
    return res


def _obj(proprietes):
    return {"type": "object", "properties": proprietes, "required": list(proprietes), "additionalProperties": False}


_S = {"type": "string"}
_N = {"type": "number"}
_LS = {"type": "array", "items": _S}


def _json(x):
    return json.dumps(x, ensure_ascii=False, indent=1)


# ------------------------------------------------------------------ 1. agent de cadrage
CHAMPS_CADRAGE = {"theme": "thème du baromètre (titre court)", "objectif": "objectif général, une phrase",
                  "cible": "profils de répondants, séparés par des virgules (ex. Directeurs généraux, Responsables RH)",
                  "zones": "pays (ou zones) d'enquête, séparés par des virgules, noms en français",
                  "secteur": "secteurs d'activité couverts, séparés par des virgules (vide si un seul champ général)",
                  "taille": "nombre total de questionnaires à réaliser (entier)",
                  "duree": "durée du terrain en jours (entier)",
                  "commanditaire": "organisme qui commande l'étude",
                  "date_debut": "date de début de la collecte au format AAAA-MM-JJ"}


def texte_document(blocs, maxi=60000):
    """Texte d'un document lu par importation.lire : paragraphes et tableaux (cellules séparées par « | »)."""
    lignes = []
    for b in blocs:
        if b["type"] == "p":
            lignes.append(("#" * b["titre"] + " " if b["titre"] else "- " if b["liste"] else "") + b["texte"])
        else:
            for l in b["lignes"]:
                lignes.append(" | ".join(" ".join(c) for c in l))
    return "\n".join(lignes)[:maxi]


def cadrage(prop, texte_note, texte_questionnaire="", verrouilles=()):
    """Complète la proposition d'import (fiche, contexte, objectifs) à partir de la note ; renvoie le résumé de l'agent.

    Les champs repris d'un questionnaire joint (verrouilles) ne sont pas remplacés."""
    schema = _obj({
        "champs": {"type": "array", "items": _obj({"champ": {"type": "string", "enum": list(CHAMPS_CADRAGE)}, "valeur": _S,
                                                   "origine": {"type": "string", "enum": ["note", "proposition"]},
                                                   "justification": _S})},
        "contexte": _LS, "objectifs": _LS, "remarques": _LS,
    })
    lus = {k: prop["fiche"].get(k) for k in CHAMPS_CADRAGE if prop["fiche"].get(k)}
    consigne = f"""Voici une note de cadrage d'étude (texte extrait du document Word){" et le questionnaire joint" if texte_questionnaire else ""}.
La lecture automatique de la plateforme en a tiré la fiche suivante, qui peut être incomplète ou fausse :
{_json(lus)}

Champs de la fiche à remplir :
{_json(CHAMPS_CADRAGE)}

Pour chaque champ, donne la valeur juste :
- origine « note » si la valeur figure dans le document (justification : le passage, cité brièvement) ;
- origine « proposition » si le document ne la donne pas et que tu peux la proposer de façon raisonnée pour un
  baromètre par quotas de ce type (justification : ta raison, en une phrase). Si la note ne donne ni la taille ni la
  durée du terrain, propose-les : une taille qui donne au moins 30 répondants par niveau de lecture (pays, profil),
  une durée compatible avec cette taille et un rendement réaliste pour la cible. Ne propose des pays que si le
  document permet de les déduire.
N'inclus pas un champ dont tu ne sais rien. Les noms de pays sont en français (Côte d'Ivoire, Sénégal…).
« contexte » : les paragraphes de contexte de la note, repris fidèlement (vide si la note n'en a pas).
« objectifs » : les objectifs spécifiques, une phrase chacun (vide si la note n'en a pas).
« remarques » : 0 à 5 points d'attention pour le chargé d'études (incohérence, information manquante, quota
difficile à tenir…).

<note_de_cadrage>
{texte_note}
</note_de_cadrage>
""" + (f"\n<questionnaire>\n{texte_questionnaire[:30000]}\n</questionnaire>\n" if texte_questionnaire else "")
    res = _appeler(consigne, schema)
    tout = (texte_note + " " + texte_questionnaire)
    champs = {}
    for c in res.get("champs") or []:
        k, v = c["champ"], str(c.get("valeur") or "").strip()
        if not v or k in verrouilles:
            continue
        if k in ("taille", "duree"):
            m = re.search(r"\d[\d\s]*", v)
            if not m:
                continue
            n = int(m.group(0).replace(" ", ""))
            if not (1 <= n <= (100000 if k == "taille" else 365)):
                continue
            v = n
            # un chiffre « lu dans la note » doit y figurer (« 1 200 » compris)
            if c["origine"] == "note" and not re.search(rf"(?<!\d){n}(?!\d)", re.sub(r"(?<=\d)[\s\u202f\xa0](?=\d{3})", "", tout)):
                c["origine"] = "proposition"
        if k == "date_debut":
            try:
                date.fromisoformat(v)
            except ValueError:
                continue
        avant = prop["fiche"].get(k)
        if avant not in (None, "") and str(avant).strip() == str(v):
            champs[k] = {"valeur": v, "origine": c["origine"], "justification": c["justification"], "confirme": True}
            continue
        champs[k] = {"valeur": v, "origine": c["origine"], "justification": c["justification"], "avant": avant}
        prop["fiche"][k] = v
    if res.get("contexte") and not prop.get("contexte"):
        prop["contexte"] = [x for x in res["contexte"] if x.strip()]
    if res.get("objectifs") and not prop.get("objectifs"):
        prop["objectifs"] = [x for x in res["objectifs"] if x.strip()]
    resume = {"champs": champs, "remarques": [r for r in res.get("remarques") or [] if r.strip()][:5]}
    prop["agent"] = resume
    return resume


# ------------------------------------------------------------------ 2. agent d'échantillonnage
def echantillonnage(projet, quest, data):
    """Proposition de paramètres (poids des pays et des profils, rendement, réserves) et aperçu des quotas qui en découlent."""
    from .etapes import echantillonnage as E
    fiche = projet["fiche"]
    P = data["params"]
    zones = list(P["poids_zones"])
    profils = data["profils"]
    q = {(z, c): v for z, c, v in data["quotas"]}
    secteurs = [s.strip() for s in str(fiche.get("secteur") or "").split(",") if s.strip()]
    secteurs_plan = data.get("secteurs") or E.secteurs_plan(quest)
    ps_act = P.get("poids_secteurs") or {s["code"]: 1 for s in secteurs_plan}
    schema = _obj({
        "poids_zones": {"type": "array", "items": _obj({"zone": {"type": "string", "enum": zones}, "poids": _N})},
        "poids_profils": {"type": "array", "items": _obj({"code": {"type": "string", "enum": [p["code"] for p in profils]}, "poids": _N})},
        "poids_secteurs": {"type": "array", "items": _obj({"code": {"type": "string", "enum": [s["code"] for s in secteurs_plan] or [""]}, "poids": _N})},
        "rendement": _N, "part_reserve": _N, "justification": _LS, "alertes": _LS,
    })
    consigne = f"""Étude : {fiche['theme']}. Objectif : {fiche['objectif']}.
Cible : {fiche['cible']}. Secteurs : {', '.join(secteurs) or 'champ unique'}. Mode de collecte : {', '.join(fiche.get('outils') or [fiche.get('outil') or ''])}.
Taille totale : {fiche['taille']} questionnaires, sur {len(data['jours'])} jours de collecte.

Profils (code, libellé, niveau, poids actuel) :
{_json([[p['code'], p['libelle'], p.get('niveau', ''), P['poids_profils'].get(p['code'], 1)] for p in profils])}
Pays ou zones et poids actuels : {_json(P['poids_zones'])}
Rendement actuel : {P.get('rendement')} questionnaires par enquêteur et par jour ; taux de réalisation {P.get('marge')} ;
réserves {P.get('part_reserve', 15)} % ; {data['nb_enqueteurs']} enquêteurs.
Quotas actuels (zone, profil, effectif) : {_json([[z, c, v] for (z, c), v in q.items()])}
Secteurs (code, libellé, poids actuel) : {_json([[s['code'], s['libelle'], ps_act.get(s['code'], 1)] for s in secteurs_plan]) if secteurs_plan else 'aucun (pas de question de secteur)'}

Propose les paramètres du plan de sondage par quotas :
- un poids par zone et par profil (nombres positifs, relatifs entre eux ; les effectifs sont ensuite répartis
  proportionnellement aux produits des poids) : chaque zone et chaque profil que le rapport lira séparément doit
  atteindre au moins 30 répondants si la taille le permet ; dis-le si elle ne le permet pas ;
- le rendement réaliste (questionnaires par enquêteur et par jour) pour cette cible et ce mode de collecte ;
- la part de réserves (% des enquêteurs) ;
- s'il y a des secteurs, un poids par secteur : il fixe l'objectif de suivi de chaque secteur dans chaque pays (pas de
  quota par enquêteur) ; un secteur rare dans la population peut recevoir moins, mais un secteur lu séparément dans le
  rapport doit viser au moins 30 répondants. Liste vide s'il n'y a pas de secteurs.
« justification » : 3 à 6 phrases courtes qui expliquent les choix (allocation, redressement à prévoir, précision
indicative). « alertes » : les risques (cellules trop petites, rendement intenable, profil rare), vide s'il n'y en a pas.
Garde les poids actuels quand ils sont déjà adaptés : une proposition identique est une bonne réponse."""
    res = _appeler(consigne, schema, max_tokens=8000)
    nouveaux = copy.deepcopy(P)
    pz = {x["zone"]: float(x["poids"]) for x in res["poids_zones"] if x["zone"] in P["poids_zones"] and 0 < float(x["poids"]) <= 100}
    pp = {x["code"]: float(x["poids"]) for x in res["poids_profils"] if x["code"] in P["poids_profils"] and 0 < float(x["poids"]) <= 100}
    nouveaux["poids_zones"] = {z: round(pz.get(z, v), 2) for z, v in P["poids_zones"].items()}
    nouveaux["poids_profils"] = {c: round(pp.get(c, v), 2) for c, v in P["poids_profils"].items()}
    if secteurs_plan:
        pss = {x["code"]: float(x["poids"]) for x in res.get("poids_secteurs") or [] if x["code"] in ps_act and 0 < float(x["poids"]) <= 100}
        nouveaux["poids_secteurs"] = {c: round(pss.get(c, v), 2) for c, v in ps_act.items()}
    if 1 <= float(res.get("rendement") or 0) <= 20:
        nouveaux["rendement"] = round(float(res["rendement"]) * 2) / 2
    if 0 <= float(res.get("part_reserve") or -1) <= 50:
        nouveaux["part_reserve"] = int(round(float(res["part_reserve"])))
    apres = E.calculer(copy.deepcopy(projet), quest, copy.deepcopy(nouveaux), copy.deepcopy(data.get("recrutement")))
    qa = {(z, c): v for z, c, v in apres["quotas"]}
    lib = {p["code"]: p["libelle"] for p in profils}
    petites = [f"{z} × {lib[c]} : {v}" for (z, c), v in qa.items() if v < 30]
    par_zone = [{"zone": z, "avant": data["tot_zone"][z], "apres": apres["tot_zone"][z]} for z in zones]
    ts_av, ts_ap = data.get("tot_secteur") or {}, apres.get("tot_secteur") or {}
    par_secteur = [{"code": s["code"], "secteur": s["libelle"], "avant": ts_av.get(s["code"], ""), "apres": ts_ap.get(s["code"], "")} for s in secteurs_plan]
    par_profil = [{"code": c, "profil": lib[c], "avant": sum(q[(z, c)] for z in zones), "apres": sum(qa[(z, c)] for z in zones)} for c in lib]
    return {"params": nouveaux, "justification": res.get("justification") or [], "alertes": res.get("alertes") or [],
            "apercu": {"par_zone": par_zone, "par_profil": par_profil, "par_secteur": par_secteur, "petites_cellules": petites,
                       "enqueteurs": [data["nb_enqueteurs"], apres["nb_enqueteurs"]],
                       "budget": [data["budget"]["total"], apres["budget"]["total"]],
                       "rendement": [P.get("rendement"), nouveaux.get("rendement")],
                       "part_reserve": [P.get("part_reserve", 15), nouveaux.get("part_reserve", 15)]}}


# ------------------------------------------------------------------ 3. agent du questionnaire
def questionnaire(projet, cadrage_data, quest):
    """Révisions proposées question par question (texte, libellés des réponses, consigne) ; codes et variables inchangés."""
    fiche = projet["fiche"]
    qs = [q for s in quest["sections"] for q in s["ids"]]
    revisables = {q["id"]: q for q in qs if not q.get("fixe") and q.get("type") != "note"}
    inds = {i["id"]: i for i in cadrage_data.get("indicateurs") or []}
    plates = {q["id"]: q for q in quest.get("questions_plates") or []}
    lignes = []
    for s in quest["sections"]:
        for q in s["ids"]:
            ind = inds.get(q.get("indicateur")) or {}
            lignes.append({"id": q["id"], "num": (plates.get(q["id"]) or {}).get("num", ""), "section": s["titre"],
                           "revisable": q["id"] in revisables, "type": q["type"], "texte": q["texte"],
                           "reponses": [[m["code"], m["label"]] for m in q.get("modalites") or []],
                           "consigne": q.get("consigne", ""), "profils": q.get("profils") or "tous",
                           "indicateur": ({"libelle": ind.get("libelle"), "definition": ind.get("definition"), "type": ind.get("type")} if ind else None)})
    schema = _obj({
        "revisions": {"type": "array", "items": _obj({
            "id": {"type": "string", "enum": list(revisables) or [""]}, "texte": _S, "consigne": _S,
            "reponses": {"type": "array", "items": _obj({"code": _S, "label": _S})}, "motif": _S})},
        "remarques": _LS,
    })
    profils = [[p["code"], p["libelle"]] for p in quest.get("profils") or []]
    consigne = f"""Étude : {fiche['theme']}. Objectif : {fiche['objectif']}.
Cible : {fiche['cible']} ; pays : {fiche['zones']} ; secteurs : {fiche.get('secteur') or 'champ unique'}.
Profils : {_json(profils)}. Durée estimée la plus longue : {quest.get('duree_max', '?')} minutes (plafond 15).

Voici le questionnaire, question par question (avec l'indicateur que chacune mesure) :
{_json(lignes)}

Relis les questions « revisable » : true au regard des règles de rédaction d'un questionnaire d'enquête par quotas
et des concepts de l'étude (thème, cible, secteurs). Pour chaque question qui gagnerait à être corrigée, propose :
- « texte » : la nouvelle formulation (ou la formulation actuelle si seule la consigne change) ;
- « reponses » : les mêmes codes, dans le même ordre, avec des libellés améliorés si besoin (liste vide si la
  question n'a pas de réponses ou si elles sont bonnes) ; ne crée ni ne supprime aucun code ;
- « consigne » : la consigne à l'enquêteur (ex. « Lire les modalités », « Une seule réponse »), ou l'actuelle ;
- « motif » : la règle appliquée, en une phrase (question double, formulation orientée, période non précisée,
  échelle déséquilibrée, vocabulaire inadapté au profil…).
Ne propose rien pour une question déjà bonne : 0 révision est une réponse acceptable.
« remarques » : 0 à 6 remarques d'ensemble (indicateur mal couvert, ordre des questions, durée, question
manquante pour un quota).
Garde le tutoiement ou le vouvoiement du questionnaire (vouvoiement par défaut)."""
    res = _appeler(consigne, schema)
    revisions = []
    for r in res.get("revisions") or []:
        q = revisables.get(r["id"])
        if not q:
            continue
        texte = " ".join(str(r.get("texte") or "").split()) or q["texte"]
        if len(texte) > 500:
            continue
        mods = q.get("modalites") or []
        nouvelles = r.get("reponses") or []
        if nouvelles:
            if [m["code"] for m in nouvelles] != [m["code"] for m in mods] or any(not str(m["label"]).strip() for m in nouvelles):
                nouvelles = []  # codes changés : on ne reprend que le texte et la consigne
            else:
                nouvelles = [{**m, "label": " ".join(str(n["label"]).split())} for m, n in zip(mods, nouvelles)]
        consigne_q = " ".join(str(r.get("consigne") or "").split())
        apres = {"texte": texte, "consigne": consigne_q, "modalites": nouvelles or mods}
        avant = {"texte": q["texte"], "consigne": q.get("consigne", ""), "modalites": mods}
        if apres == avant:
            continue
        revisions.append({"id": q["id"], "num": (plates.get(q["id"]) or {}).get("num", ""), "avant": avant, "apres": apres,
                          "motif": r.get("motif", "")})
    return {"revisions": revisions, "remarques": res.get("remarques") or []}


# ------------------------------------------------------------------ 4. agent d'apurement
ACTIONS = {"ecarter": "Écarter la réponse", "vider": "Vider la valeur", "corriger": "Corriger la valeur", "confirmer": "Confirmer la valeur"}


def _cas_nettoyage(projet, A):
    """Cas signalés par les contrôles de la plateforme, résumés pour l'agent (ni nom ni coordonnée de répondant)."""
    from .etapes import collecte
    df = collecte.lire(projet)
    quest = (projet["etapes"]["questionnaire"].get("data") or {})
    qs = [q for q in quest.get("questions_plates") or [] if q["type"] != "note" and q["id"] != "id_enqueteur"]
    remplissage = {}
    if df is not None and not df.empty:
        cols = [q["var"] for q in qs if q["var"] in df]
        if cols:
            remplis = (df[cols].astype(str).apply(lambda c: c.str.strip() != "")).sum(axis=1)
            remplissage = dict(zip(df["_id"].astype(str), (100 * remplis / len(cols)).round(0)))
    ct = A.controles(projet)
    doublons = [{"groupe": k, "motif": g["motif"],
                 "reponses": [{"id": r["id"], "collecteur": r["collecteur"], "date": r["date"], "duree_minutes": r["duree"],
                               "remplissage_pct": remplissage.get(r["id"])} for r in g["reponses"]]}
                for k, g in enumerate(A.doublons(projet)[:40])]
    par_var = {q["var"]: q for q in qs}
    aberrantes = [{"id": x["id"], "var": x["var"], "valeur": x["valeur"], "motif": x["motif"]} for x in ct["aberrantes"][:80]]
    # chaque question concernée une seule fois : libellé, type et modalités (code, libellé)
    questions = {v: {"question": f"{q['num']}. {q['texte'][:300]}", "type": q["type"],
                     "modalites": [[m["code"], m["label"]] for m in q.get("modalites") or []][:40]}
                 for v, q in par_var.items() if v in {x["var"] for x in aberrantes}}
    incoherences = [{"var": x["var"], "question": f"{x['num']}. {x['question']}", "motif": x["motif"],
                     "ids": [r["id"] for r in x["reponses"]][:40]} for x in ct["incoherences"][:30]]
    incomplets = [{"id": x["id"], "collecteur": x["collecteur"], "remplissage_pct": x["taux"], "vides": x["vides"],
                   "attendues": x["attendues"]} for x in ct["incomplets"][:60]]
    return {"doublons": doublons, "questions": questions, "aberrantes": aberrantes, "incoherences": incoherences, "incomplets": incomplets,
            "seuil": ct["seuil"], "structure": [f"{x['num']}. {x['question']} : {x['motif']}" for x in ct["structure"]]}


def _valider_nettoyage(propositions, cas, projet, A):
    """Ne garde que les actions portant sur un cas signalé, avec une valeur conforme à la question."""
    quest = (projet["etapes"]["questionnaire"].get("data") or {})
    par_var = {q["var"]: q for q in quest.get("questions_plates") or []}
    groupes = {g["groupe"]: {r["id"] for r in g["reponses"]} for g in cas["doublons"]}
    ids_doublons = {i: k for k, ids in groupes.items() for i in ids}
    ids_incomplets = {x["id"] for x in cas["incomplets"]}
    aber = {(x["id"], x["var"]): x for x in cas["aberrantes"]}
    incoh = {(i, x["var"]): x for x in cas["incoherences"] for i in x["ids"]}
    deja = {c["id"] for c in A.actives(projet) if c["var"] == A.EXCLURE}
    ecartes, retenues, vus = {}, [], set()
    for p in propositions:
        act, ident, var = p.get("action"), str(p.get("id") or ""), p.get("var") or ""
        if act not in ACTIONS or ident in deja:
            continue
        if act == "ecarter":
            if ident in ecartes.values() or (ident not in ids_doublons and ident not in ids_incomplets):
                continue
            k = ids_doublons.get(ident)
            if k is not None and len({i for i, g in ecartes.items() if g == k} | {ident}) >= len(groupes[k]):
                continue  # dans un groupe de doublons, au moins une réponse est gardée
            ecartes[ident] = k
            cat = "Doublon" if k is not None else "Questionnaire incomplet"
            retenues.append({"action": act, "id": ident, "var": "", "question": "", "categorie": cat, "avant": "", "valeur": "",
                             "motif": p.get("motif", "")})
            continue
        cas_v = aber.get((ident, var)) or (incoh.get((ident, var)) if act == "vider" else None)
        q = par_var.get(var)
        if not cas_v or not q or (ident, var) in vus:
            continue
        valeur = str(p.get("valeur") or "").strip() if act == "corriger" else ""
        if act == "corriger":
            if not valeur or valeur == str(cas_v.get("valeur", "")):
                continue
            if q["type"] in ("select_one", "select_multiple"):
                codes = {m["code"] for m in q.get("modalites") or []}
                if any(c not in codes for c in valeur.split()) or (q["type"] == "select_one" and len(valeur.split()) > 1):
                    continue
            if q["type"] == "integer" and en_nombre(valeur) is None:
                continue
        vus.add((ident, var))
        lib = {m["code"]: m["label"] for m in q.get("modalites") or []}
        retenues.append({"action": act, "id": ident, "var": var, "question": f"{q['num']}. {q['texte']}",
                         "categorie": "Valeur inhabituelle" if (ident, var) in aber else "Incohérence",
                         "avant": str(cas_v.get("valeur", "")), "valeur": valeur,
                         "valeur_label": ", ".join(lib.get(c, c) for c in valeur.split()), "motif": p.get("motif", "")})
    # une réponse écartée n'a plus besoin d'être corrigée
    return [r for r in retenues if r["action"] == "ecarter" or r["id"] not in ecartes]


def apurement(projet):
    """Propositions de nettoyage de la base, vérifiées contre les listes et les contrôles de l'étude : recodage des
    « Autre », regroupement des collecteurs, doublons, valeurs inhabituelles, incohérences, questionnaires incomplets."""
    from . import apurement as A
    autres = A.autres(projet)
    cols = A.collecteurs(projet)
    a_traiter = [{"var": q["var"], "question": q["question"], "modalites": [[m["code"], m["label"]] for m in q["modalites"]],
                  "textes": [{"cle": i["cle"], "texte": i["texte"], "n": i["n"]} for i in q["items"] if not i["code"]][:150]}
                 for q in autres]
    a_traiter = [q for q in a_traiter if q["textes"]]
    noms = [{"nom": c["nom"], "reponses": c["n"], "liste_officielle": not c["hors_liste"]} for c in cols if not c["vers"]]
    cas = _cas_nettoyage(projet, A)
    rien_a_nettoyer = not (cas["doublons"] or cas["aberrantes"] or cas["incoherences"] or cas["incomplets"])
    if not a_traiter and len(noms) < 2 and rien_a_nettoyer:
        return {"recodages": [], "regroupements": [], "nettoyage": [], "remarques": [
            "Rien à traiter : aucun « Autre » en attente, un seul nom de collecteur et aucun cas signalé par les contrôles."]}
    schema = _obj({
        "recodages": {"type": "array", "items": _obj({"var": _S, "cle": _S, "code": _S, "motif": _S})},
        "regroupements": {"type": "array", "items": _obj({"nom": _S, "vers": _S, "motif": _S})},
        "nettoyage": {"type": "array", "items": _obj({"action": {"type": "string", "enum": list(ACTIONS)},
                                                      "id": _S, "var": _S, "valeur": _S, "motif": _S})},
        "remarques": _LS,
    })
    fiche = projet["fiche"]
    consigne = f"""Étude : {fiche['theme']} ; cible : {fiche['cible']} ; pays : {fiche['zones']}.

1. Réponses « Autre (préciser) » à traiter, question par question, avec les modalités existantes (code, libellé) :
{_json(a_traiter)}
Pour chaque texte dont le sens correspond SANS AMBIGUÏTÉ à une modalité existante, propose un recodage
(« var », « cle » du texte, « code » de la modalité, « motif » en une phrase). Sont le même sens : un sigle et sa forme
développée dans les deux sens (« Directeur des Ressources Humaines » = « DRH », « Directeur Administratif et Financier »
= « DAF », « Directeur Général » = « DG », « Responsable RH » = « Responsable des ressources humaines »), le masculin et
le féminin (« Directrice » = « Directeur »), les fautes d'orthographe, les majuscules et les accents, et un intitulé
équivalent dans l'usage local (« Gérant » d'une petite entreprise = « Dirigeant » si la liste le prévoit). Une fonction
voisine mais distincte (« Assistant DRH » n'est pas « DRH ») ne se recode pas. Si le texte est vraiment autre chose,
propose le code « autre » (laisser en « Autre ») seulement si c'est certain ; sinon ne propose rien.

2. Noms de collecteurs enregistrés (nombre de réponses, nom de la liste officielle ou saisi à la main) :
{_json(noms)}
Propose de regrouper deux écritures d'une MÊME personne (faute de frappe, ordre prénom/nom, nom partiel) :
« nom » = l'écriture à regrouper, « vers » = le nom à garder (de préférence celui de la liste officielle).
Ne regroupe jamais deux personnes différentes qui partagent seulement un prénom ou un nom de famille.

3. Nettoyage : cas signalés par les contrôles automatiques de la plateforme.
{_json(cas)}
Pour chaque cas, propose au plus une action dans « nettoyage » (« id » de la réponse, « var » de la question, « motif »
en une phrase qui cite le constat), ou rien si le cas doit rester tel quel :
- « ecarter » (var vide) : une réponse en double — garde dans chaque groupe la plus complète, puis la plus ancienne,
  et n'écarte jamais toutes les réponses d'un groupe ; ou un questionnaire trop incomplet pour être exploité
  (remplissage nettement sous le seuil de {cas['seuil']} %). Un même téléphone ou une même entreprise peut aussi
  être deux répondants distincts : dans le doute, ne propose rien et signale-le dans les remarques.
- « vider » : réponse donnée à une question qui ne concernait pas le répondant (incohérence), ou valeur impossible
  qu'on ne peut pas rétablir (elle devient une valeur manquante).
- « corriger » avec « valeur » : seulement si la bonne valeur est CERTAINE (nombre écrit en lettres ou avec une unité,
  code de modalité évident) ; la valeur est un nombre, ou un code de modalité de la question. Tu n'inventes jamais une
  réponse et tu ne devines pas un ordre de grandeur.
- « confirmer » : valeur inhabituelle mais plausible pour ce répondant (une grande entreprise peut déclarer un effectif
  élevé) ; elle est gardée et ne sera plus signalée.
Laisse « valeur » vide sauf pour « corriger », et « var » vide pour « ecarter ».
Les écarts de « structure » (question absente ou condition différente dans le formulaire de collecte) ne se corrigent
pas réponse par réponse : signale-les dans les remarques.

« remarques » : 0 à 5 constats utiles pour l'apurement (par exemple un collecteur qui concentre les doublons)."""
    res = _appeler(consigne, schema)
    par_var = {q["var"]: q for q in autres}
    recodages = []
    for r in res.get("recodages") or []:
        q = par_var.get(r["var"])
        item = next((i for i in (q or {}).get("items", []) if i["cle"] == r["cle"] and not i["code"]), None)
        codes = {m["code"]: m["label"] for m in (q or {}).get("modalites", [])}
        if not item or (r["code"] not in codes and r["code"] != A.GARDER):
            continue
        recodages.append({"var": r["var"], "num": q["num"], "question": q["question"], "cle": r["cle"], "texte": item["texte"],
                          "n": item["n"], "code": r["code"], "label": codes.get(r["code"], "Laisser en « Autre »"), "motif": r["motif"]})
    connus = {A._norm(c["nom"]): c for c in cols if not c["vers"]}
    regroupements, vus = [], set()
    for r in res.get("regroupements") or []:
        a, b = connus.get(A._norm(r["nom"])), connus.get(A._norm(r["vers"]))
        if not a or not b or a["cle"] == b["cle"] or a["cle"] in vus:
            continue
        vus.add(a["cle"])
        regroupements.append({"nom": a["nom"], "vers": b["nom"], "n": a["n"], "motif": r["motif"]})
    nettoyage = _valider_nettoyage(res.get("nettoyage") or [], cas, projet, A)
    return {"recodages": recodages, "regroupements": regroupements, "nettoyage": nettoyage, "remarques": res.get("remarques") or []}


def appliquer_apurement(projet, recodages, regroupements, nettoyage=()):
    """Applique les propositions retenues par le chargé d'études ; renvoie le nombre de recodages, de regroupements
    et d'actions de nettoyage faits (une action devenue sans objet entre-temps est passée)."""
    from . import apurement as A
    from . import store
    n_r = n_g = 0
    for r in recodages or []:
        A.recoder(projet, r.get("var"), r.get("cle"), r.get("code"))
        n_r += 1
    for g in regroupements or []:
        A.regrouper(projet, g.get("nom"), g.get("vers"))
        n_g += 1
    faits = {k: 0 for k in ACTIONS}
    for x in nettoyage or []:
        act, ident = x.get("action"), str(x.get("id") or "")
        motif = "Agent d'apurement : " + (str(x.get("motif") or "").strip() or ACTIONS.get(act, ""))
        try:
            if act == "ecarter":
                A.corriger(projet, ident, A.EXCLURE, "", motif)
            elif act in ("vider", "corriger"):
                A.corriger(projet, ident, x.get("var"), x.get("valeur", "") if act == "corriger" else "", motif)
            elif act == "confirmer":
                A.confirmer(projet, ident, x.get("var"), motif)
            else:
                continue
            faits[act] += 1
        except ValueError:
            continue
    n_n = sum(faits.values())
    if n_r or n_g or n_n:
        detail = ", ".join(f"{n} {l.lower()}" for l, n in [("réponse(s) écartée(s)", faits["ecarter"]), ("valeur(s) vidée(s)", faits["vider"]),
                                                          ("valeur(s) corrigée(s)", faits["corriger"]), ("valeur(s) confirmée(s)", faits["confirmer"])] if n)
        store.journaliser(projet, f"Agent d'apurement : {n_r} « Autre » recodé(s), {n_g} nom(s) de collecteur regroupé(s)"
                                  + (f", {detail}" if detail else "") + ", propositions retenues par le chargé d'études.")
    return n_r, n_g, n_n
