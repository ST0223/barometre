"""Étape 5 — Collecte : import des soumissions et tableau de bord de suivi."""
import hashlib
import json
import random
import re
import shutil
import urllib.request
from datetime import date, datetime, timedelta, timezone

import pandas as pd

from ..banque import NSP_CODE, code_zone, slug
from ..outils import repartir
from ..secteurs import objectifs_egaux
from ..store import dossier

COLONNES_SYSTEME = {"start", "end", "today", "_submission_time", "duree_minutes", "enqueteur", "consentement", "_id", "_uuid"}


def chemin_donnees(projet):
    return dossier(projet["slug"]) / "donnees" / "collecte.csv"


def signature(quest):
    """Empreinte du questionnaire : variables, libellés et modalités. Les variables étant numérotées (c1, c2…),
    leur nom seul ne suffit pas à reconnaître des données collectées avec une version antérieure."""
    contenu = [[q["var"], q.get("texte", ""), [m.get("code") for m in q.get("modalites") or []]] for q in (quest or {}).get("questions_plates", [])]
    return hashlib.sha1(json.dumps(contenu, ensure_ascii=False).encode("utf-8")).hexdigest()[:16]


def enregistrer(projet, df):
    """Écrit la base des soumissions et l'empreinte du questionnaire avec lequel elle a été collectée."""
    f = chemin_donnees(projet)
    f.parent.mkdir(parents=True, exist_ok=True)
    df.to_csv(f, index=False)
    f.with_suffix(".signature").write_text(signature(projet["etapes"]["questionnaire"]["data"]), encoding="utf-8")


def donnees_perimees(projet, quest):
    """Vrai si les données ont été collectées avec un autre questionnaire ; None si on ne le sait pas (import ancien)."""
    f = chemin_donnees(projet).with_suffix(".signature")
    return f.read_text(encoding="utf-8").strip() != signature(quest) if f.exists() else None


def accepter_ajouts(projet, avant, quest):
    """Des questions ajoutées sans toucher aux autres : les réponses reçues restent valables, elles ne sont pas périmées."""
    if donnees_perimees(projet, {"questions_plates": avant}) is not False:
        return
    actuelles = {q["id"]: q for q in quest["questions_plates"]}
    trace = lambda q: (q["var"], q.get("texte", ""), [m.get("code") for m in q.get("modalites") or []])
    if all(q["id"] in actuelles and trace(q) == trace(actuelles[q["id"]]) for q in avant):
        chemin_donnees(projet).with_suffix(".signature").write_text(signature(quest), encoding="utf-8")


def variables_cles(quest):
    v = {q["id"]: q["var"] for q in quest["questions_plates"]}
    c = quest.get("cles") or {}  # formulaire fourni : pays et profil finaux (champs calculés du script), enquêteur
    return c.get("id_enqueteur") or v.get("id_enqueteur"), c.get("id_zone") or v.get("id_zone"), c.get("id_profil") or v.get("id_profil")


def code_de_zone(quest, zone):
    """Code enregistré pour une zone : celui de la modalité de même libellé dans la question du pays (formulaire fourni :
    codes du script, ex. « 12 » = RD Congo), sinon le code ISO de la plateforme."""
    q = next((x for x in quest.get("questions_plates") or [] if x["id"] == "id_zone"), None)
    return (correspondance(zone, q["modalites"]) if q and q.get("var_source") else None) or code_zone(zone)


def variable_consentement(quest):
    return (quest.get("cles") or {}).get("consentement") or "consentement"


def _avec_consentement_et_duree(df, quest):
    """Colonnes communes à toutes les sources : « consentement » (nom de la question du script) et « duree_minutes »
    (calculée à partir du début et de la fin de l'entretien quand le formulaire ne la fournit pas)."""
    v = variable_consentement(quest)
    if v != "consentement" and v in df and "consentement" not in df:
        df["consentement"] = df[v]
    _enqueteur_autre(df, quest)
    if "duree_minutes" not in df and "start" in df and "end" in df:
        debut = pd.to_datetime(df["start"], errors="coerce", utc=True)
        fin = pd.to_datetime(df["end"], errors="coerce", utc=True)
        df["duree_minutes"] = ((fin - debut).dt.total_seconds() / 60).round(1).astype(str).replace("nan", "")
    return df


def _enqueteur_autre(df, quest):
    """« Autre enquêteur (à préciser) » : le nom écrit dans le champ texte devient le collecteur de la réponse,
    marqué hors liste (colonne « enqueteur_hors_liste ») : il n'est pas sous contrat par défaut au paiement."""
    v_enq = variables_cles(quest)[0]
    if not v_enq or v_enq not in df or f"{v_enq}_autre" not in df:
        return df
    nom = df[f"{v_enq}_autre"].fillna("").astype(str).map(lambda x: " ".join(x.split()))
    autre = df[v_enq].astype(str).str.strip().str.lower().isin(["autre", "autre_hors"]) & (nom != "")
    if autre.any():
        df.loc[autre, v_enq] = nom[autre]
        if "enqueteur" in df:
            df.loc[autre, "enqueteur"] = nom[autre]
        df["enqueteur_hors_liste"] = df.get("enqueteur_hors_liste", pd.Series([""] * len(df), index=df.index)).where(~autre, "oui")
    return df


def _nettoyer_colonnes(df):
    df.columns = [str(c).split("/")[-1].strip() for c in df.columns]
    return df.loc[:, ~df.columns.duplicated()]


def avec_identifiants(df):
    """Chaque soumission a un identifiant (rappels, corrections) ; un fichier importé sans colonne _id reçoit L1, L2…"""
    if "_id" not in df:
        df.insert(0, "_id", "")
    vides = df["_id"].astype(str).str.strip() == ""
    if vides.any():
        df.loc[vides, "_id"] = [f"L{i + 1}" for i in range(len(df)) if vides.iloc[i]]
    return df


def lire(projet, finale=False, apurer=True):
    """Base des réponses. finale : la base figée à l'apurement si elle existe (rapport, restitution) ;
    apurer : corrections, réponses écartées et recodages du journal d'apurement appliqués."""
    from .. import apurement
    if finale and apurement.figee(projet) and apurement.chemin_finale(projet).exists():
        return pd.read_csv(apurement.chemin_finale(projet), dtype=str, keep_default_na=False)
    f = chemin_donnees(projet)
    if not f.exists():
        return None
    df = avec_identifiants(pd.read_csv(f, dtype=str, keep_default_na=False))
    # entretiens déclarés non réalisés au rappel de contrôle : retirés de la base (résultats, suivi, paie)
    faux = {r["id"] for r in (projet["etapes"]["collecte"].get("data") or {}).get("rappels") or [] if r.get("statut") == "non_realise"}
    if faux:
        df = df[~df["_id"].astype(str).isin(faux)]
    return apurement.appliquer(projet, df) if apurer else df


# ------------------------------------------------------------------ sources de collecte
# Une même enquête peut être collectée sur plusieurs plateformes ou comptes (Kobo, QuestionPro, fichiers) : chaque source
# garde ses réponses dans donnees/sources/<id>.csv, et la base de l'étude (collecte.csv) est leur somme.
TYPES_SOURCE = {"kobo": "KoboToolbox", "questionpro": "QuestionPro", "fichier": "Fichier"}
_LETTRE = {"kobo": "K", "questionpro": "Q", "fichier": "F"}


def dossier_sources(projet):
    return dossier(projet["slug"]) / "donnees" / "sources"


def chemin_source(projet, sid):
    return dossier_sources(projet) / f"{sid}.csv"


def sources(projet):
    """Sources de la collecte ; une étude d'avant les sources multiples est reprise telle quelle (sa source unique devient
    la première, ses réponses gardent leur identifiant : corrections d'apurement et rappels restent valables)."""
    d = projet["etapes"]["collecte"].setdefault("data", {})
    if "sources" not in d:
        d["sources"] = []
        ancienne = str(d.get("source") or "")
        type_ = {"API KoboToolbox": "kobo", "API QuestionPro": "questionpro"}.get(ancienne) or ("fichier" if ancienne.startswith("Fichier") else None)
        if type_ and chemin_donnees(projet).exists():
            s = _nouvelle(d["sources"], type_, TYPES_SOURCE[type_] if type_ != "fichier" else ancienne[8:] or "Fichier importé")
            s["config"] = dict(d.get(type_) or {}) if type_ != "fichier" else {"nom": ancienne[8:]}
            dossier_sources(projet).mkdir(parents=True, exist_ok=True)
            shutil.copy(chemin_donnees(projet), chemin_source(projet, s["id"]))
            s["n"] = len(pd.read_csv(chemin_donnees(projet), dtype=str, keep_default_na=False))
            from .. import indice_hc
            if type_ == "questionpro" and indice_hc.chemin_reponses(projet).exists():
                shutil.copy(indice_hc.chemin_reponses(projet), dossier_sources(projet) / f"{s['id']}_questionpro.json")
    return d["sources"]


def _nouvelle(liste, type_, libelle):
    """Nouvelle source : identifiant s1, s2… ; la première garde les identifiants de réponse d'origine, les suivantes
    reçoivent un préfixe (K2-, Q3-…) pour que deux réponses de sources différentes ne portent jamais le même identifiant."""
    k = 1 + max([int(s["id"][1:]) for s in liste if str(s.get("id", "")).startswith("s") and s["id"][1:].isdigit()] or [0])
    s = {"id": f"s{k}", "type": type_, "libelle": (libelle or TYPES_SOURCE[type_]).strip()[:60], "config": {},
         "prefixe": "" if not liste else f"{_LETTRE[type_]}{k}-", "n": 0, "maj": None}
    liste.append(s)
    return s


def source_pour(projet, type_, sid=None, libelle=None, identifiant=None):
    """Source désignée (sid), sinon celle du même type et du même formulaire (identifiant), sinon une nouvelle source."""
    liste = sources(projet)
    s = next((x for x in liste if x["id"] == sid), None) if sid else None
    if s is None and identifiant:
        s = next((x for x in liste if x["type"] == type_ and identifiant in (x["config"].get("asset"), x["config"].get("enquete"),
                                                                          x["config"].get("lien"), x["config"].get("nom"))), None)
    if s is None:
        s = _nouvelle(liste, type_, libelle or TYPES_SOURCE[type_])
    elif libelle and libelle.strip():
        s["libelle"] = libelle.strip()[:60]
    return s


def retirer_source(projet, sid):
    liste = sources(projet)
    s = next((x for x in liste if x["id"] == sid), None)
    if s is None:
        raise ValueError("Source introuvable.")
    liste.remove(s)
    for f in (chemin_source(projet, sid), dossier_sources(projet) / f"{sid}_questionpro.json"):
        if f.exists():
            f.unlink()
    fusionner(projet)
    return s


def enregistrer_source(projet, s, df):
    """Réponses d'une source, puis base de l'étude recalculée comme la somme des sources."""
    f = chemin_source(projet, s["id"])
    f.parent.mkdir(parents=True, exist_ok=True)
    df.to_csv(f, index=False)
    s["n"] = len(df)
    s["maj"] = datetime.now().isoformat(timespec="seconds")
    s.pop("erreur", None)  # synchronisation réussie : l'échec précédent est levé
    projet["etapes"]["collecte"]["data"].pop("test", None)  # de vraies réponses remplacent les données de test
    fusionner(projet)


META = ("_id", "start", "end", "_submission_time", "duree_minutes", "consentement", "enqueteur", "enqueteur_hors_liste")


def relire_sources_formulaire(projet):
    """Questionnaire remplacé par le formulaire fourni (XLSForm) : les réponses déjà reçues sont relues avec ses codes,
    sans attendre une nouvelle synchronisation. QuestionPro : à partir des rangs des choix gardés pour chaque réponse
    (mêmes numéros que le formulaire Kobo) ; les textes libres et les champs de suivi sont repris tels quels.
    Les sources Kobo se relisent à la synchronisation suivante (codes du formulaire). Renvoie le nombre de sources relues."""
    quest = projet["etapes"]["questionnaire"].get("data") or {}
    if not quest.get("xlsform"):
        return 0
    plates = {q["var"]: q for q in quest["questions_plates"]}
    q_enq = next((q for q in quest["questions_plates"] if q["id"] == "id_enqueteur"), None)
    relues = 0
    for s in sources(projet):
        brut, f = dossier_sources(projet) / f"{s['id']}_questionpro.json", chemin_source(projet, s["id"])
        if s["type"] != "questionpro" or not (brut.exists() and f.exists()):
            continue
        ancien = pd.read_csv(f, dtype=str, keep_default_na=False)
        rangs = {str(r["id"]): r["codes"] for r in json.loads(brut.read_text(encoding="utf-8")).get("reponses", [])}
        lignes = []
        for _, a in ancien.iterrows():
            l = {k: a[k] for k in META if k in a}
            for code, ords in rangs.get(str(a["_id"]), {}).items():
                q = plates.get(code)
                ords = [o for o in ords if o]  # rang 0 : titre de section ou texte, sans choix
                if q and ords and q["type"] in ("select_one", "select_multiple"):
                    l[code] = " ".join(str(o) for o in ords) if q["type"] == "select_multiple" else str(ords[0])
            for k in a.index:  # précisions « Autre » et textes libres de même nom dans le formulaire
                if k not in l and a[k] and (k.endswith("_autre") or (k in plates and plates[k]["type"] == "text")):
                    l[k] = a[k]
            if q_enq:  # collecteur : son numéro dans la liste du formulaire, sinon son nom tel qu'enregistré
                nom = a.get("enqueteur") or a.get(q_enq["var"], "")
                l[q_enq["var"]] = correspondance(nom, q_enq["modalites"]) or nom if nom else ""
            lignes.append(l)
        pd.DataFrame(lignes).fillna("").to_csv(f, index=False)
        s.pop("ignorees", None)
        s["config"]["conversion"] = "formulaire"
        relues += 1
    if relues:
        fusionner(projet)
    return relues


def _codes_plateforme(df, quest):
    """Formulaire fourni : dans la base de l'étude (les sources gardent leurs codes), le consentement s'écrit oui / non
    et une fonction « Autre … » autre_hors, comme dans un questionnaire de la plateforme ; le suivi, l'apurement,
    les rappels et le rapport s'y retrouvent sans traitement particulier."""
    if not quest.get("xlsform"):
        return df
    par_id = {q["id"]: q for q in quest.get("questions_plates") or []}
    q_cons = next((q for q in quest["questions_plates"] if q["var"] == variable_consentement(quest)), None)
    if q_cons and "consentement" in df:
        oui_non = {m["code"]: ("oui" if re.match(r"\s*oui\b", m["label"], re.I) else "non" if re.match(r"\s*non\b", m["label"], re.I) else m["code"])
                   for m in q_cons.get("modalites") or []}
        df["consentement"] = df["consentement"].map(lambda x: oui_non.get(str(x), x))
    q_prof = par_id.get("id_profil")
    if q_prof and q_prof["var"] in df:
        autres = {m["code"] for m in q_prof.get("modalites") or [] if re.match(r"\s*autre\b", m["label"], re.I)}
        df[q_prof["var"]] = df[q_prof["var"]].map(lambda x: "autre_hors" if str(x) in autres else x)
    return df


def fusionner(projet):
    """Base de l'étude = toutes les sources réunies, avec leur nom (colonne « _source ») et des identifiants préfixés
    pour les sources ajoutées ; l'Indice H&C réunit de même les réponses brutes des sources QuestionPro."""
    from .. import indice_hc
    d = projet["etapes"]["collecte"]["data"]
    morceaux, bruts, options = [], [], []
    for s in sources(projet):
        f = chemin_source(projet, s["id"])
        if not f.exists():
            # réponses absentes de ce poste (ex. version en ligne alimentée par la seule fiche) : la source n'est pas
            # comptée ; on le signale plutôt que d'afficher son ancien nombre de réponses comme s'il était dans la base
            if s["type"] != "fichier" and s.get("n") and not s.get("erreur"):
                s["erreur"] = {"message": "Ses réponses ne sont pas présentes ici et ne sont pas comptées : synchronisez-la.",
                               "le": datetime.now().isoformat(timespec="seconds")}
            continue
        df = avec_identifiants(pd.read_csv(f, dtype=str, keep_default_na=False))
        if s.get("prefixe"):
            df["_id"] = s["prefixe"] + df["_id"].astype(str)
        df["_source"] = s["libelle"]
        morceaux.append(_collecteur_en_nom(df, projet["etapes"]["questionnaire"].get("data") or {}, s.get("noms_collecteurs")))
        brut = dossier_sources(projet) / f"{s['id']}_questionpro.json"
        if brut.exists():
            b = json.loads(brut.read_text(encoding="utf-8"))
            options = options or b.get("options_d1", [])
            bruts += [dict(r, id=s.get("prefixe", "") + str(r["id"])) for r in b.get("reponses", [])]
    if morceaux:
        enregistrer(projet, _codes_plateforme(pd.concat(morceaux, ignore_index=True, sort=False).fillna(""),
                                              projet["etapes"]["questionnaire"].get("data") or {}))
    elif sources(projet) == [] and chemin_donnees(projet).exists() and not d.get("test"):
        chemin_donnees(projet).unlink()  # dernière source retirée : plus de réponses
    if bruts:
        indice_hc.chemin_reponses(projet).write_text(json.dumps({"options_d1": options, "reponses": bruts}, ensure_ascii=False), encoding="utf-8")
    elif not any(s["type"] == "questionpro" for s in sources(projet)) and indice_hc.chemin_reponses(projet).exists():
        indice_hc.chemin_reponses(projet).unlink()
    noms = [f"{s['libelle']} ({s.get('n', 0)})" for s in sources(projet)]
    d["source"] = " + ".join(noms) if noms else ("Données de test simulées" if d.get("test") else "")


def importer_fichier(projet, chemin, source=None, nom=""):
    chemin = str(chemin)
    if chemin.lower().endswith((".xlsx", ".xls")):
        df = pd.read_excel(chemin, dtype=str).fillna("")
    else:
        df = pd.read_csv(chemin, dtype=str, sep=None, engine="python", keep_default_na=False)
    df = _avec_consentement_et_duree(_nettoyer_colonnes(df), projet["etapes"]["questionnaire"].get("data") or {})
    s = source or source_pour(projet, "fichier", libelle=nom, identifiant=nom)
    s["config"]["nom"] = nom or s["config"].get("nom", "")
    enregistrer_source(projet, s, df)
    return len(df)


ASSET_RE = re.compile(r"\ba[A-Za-z0-9]{21}\b")
# Serveur de l'API selon le domaine du lien de saisie Enketo
SERVEUR_DU_LIEN = {"ee.kobotoolbox.org": "https://kf.kobotoolbox.org", "ee-eu.kobotoolbox.org": "https://eu.kobotoolbox.org"}


def _kobo_json(url, jeton):
    req = urllib.request.Request(url, headers={"Authorization": f"Token {jeton}", "Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.loads(r.read().decode("utf-8"))


def resoudre_kobo(serveur, jeton, reference):
    """Serveur API et identifiant du projet (asset UID) à partir d'un UID, d'une adresse du projet
    (kf.kobotoolbox.org/#/forms/aXXXX…) ou du lien de saisie Enketo (ee.kobotoolbox.org/x/XXXX)."""
    reference = (reference or "").strip()
    trouve = ASSET_RE.search(reference)
    if trouve:
        return serveur, trouve.group(0)
    lien = re.search(r"https?://([^/]+)/(?:x|single|preview)/([A-Za-z0-9]+)", reference)
    if not lien:
        raise ValueError("Identifiant du formulaire non reconnu : donnez le lien de saisie (ee.kobotoolbox.org/x/…) "
                         "ou l'identifiant du projet (asset UID, commençant par « a »).")
    serveur = SERVEUR_DU_LIEN.get(lien.group(1), serveur)
    code = lien.group(2)
    url = f"{serveur.rstrip('/')}/api/v2/assets/?asset_type=survey&limit=200"
    while url:
        page = _kobo_json(url, jeton)
        for asset in page.get("results", []):
            liens = asset.get("deployment__links")
            if liens is None and asset.get("deployment__active") is not False and asset.get("url"):
                # la liste n'expose pas toujours les liens de déploiement : on lit la fiche du projet
                liens = _kobo_json(asset["url"], jeton).get("deployment__links")
            if any(isinstance(v, str) and v.rstrip("/").endswith("/" + code) for v in (liens or {}).values()):
                return serveur, asset["uid"]
        url = page.get("next")
    raise ValueError(f"Aucun projet de ce compte Kobo ne correspond au lien …/{code}. Vérifiez le jeton API "
                     "(il doit appartenir au compte propriétaire du formulaire).")


def _codes_etrangers(df, quest):
    """Vrai si le formulaire Kobo n'emploie pas les codes de réponse de la plateforme (formulaire construit à la main,
    réponses numérotées 1, 2, 3…) : plus d'une question à choix sur cinq a des valeurs hors des codes attendus."""
    a_choix = [q for q in quest.get("questions_plates", []) if q["type"].startswith("select") and q["var"] in df and q["id"] != "id_enqueteur"]
    etrangeres = 0
    for q in a_choix:
        codes = {m["code"] for m in q.get("modalites") or []}
        vals = {v for x in df[q["var"]] for v in str(x).split() if v}
        etrangeres += bool(vals) and not vals <= codes
    return bool(a_choix) and etrangeres * 5 > len(a_choix)


def _lib(x):
    l = x.get("label")
    return (l[0] if l else "") if isinstance(l, list) else str(l or "")


def kobo_en_reponses(resultats, contenu):
    """Soumissions Kobo mises au format des réponses QuestionPro (code de question, libellé et rang de chaque réponse),
    pour leur appliquer la même correspondance par libellé et le même calcul de l'Indice H&C."""
    survey, choices = contenu.get("survey", []), contenu.get("choices", [])
    listes = {}
    for c in choices:
        listes.setdefault(c.get("list_name"), []).append((str(c.get("name")), _lib(c)))
    questions, items = [], []
    for it in survey:
        nom, type_ = it.get("name") or it.get("$autoname"), str(it.get("type", ""))
        if not nom or type_ in ("begin_group", "end_group", "begin_repeat", "end_repeat", "note", "calculate", "start", "end", "today", "deviceid"):
            continue
        liste = it.get("select_from_list_name") or (type_.split()[1] if type_.startswith("select_") and len(type_.split()) > 1 else None)
        items.append((nom, type_, _lib(it), dict(listes.get(liste, []))))
        if liste:
            questions.append({"code": nom, "answers": [{"text": lab} for _, lab in listes.get(liste, [])]})
    reponses = []
    for r in resultats:
        plat = {str(k).split("/")[-1]: v for k, v in r.items()}
        jeu = []
        for nom, type_, libelle, choix in items:
            v = plat.get(nom)
            if v in (None, ""):
                continue
            if type_.startswith("select"):
                autre = plat.get(f"{nom}_autre") or plat.get(f"{nom}_other") or ""
                valeurs = [{"answerText": choix.get(x, x), "value": {"ord": int(x) if x.isdigit() else None, "other": autre}}
                           for x in (str(v).split() if type_.startswith("select_multiple") else [str(v)])]
            else:
                valeurs = [{"answerText": str(v), "value": {"text": str(v)}}]
            jeu.append({"questionCode": nom, "questionText": libelle, "answerValues": valeurs})
        debut = pd.to_datetime(plat.get("start"), errors="coerce", utc=True)
        fin = pd.to_datetime(plat.get("end") or plat.get("_submission_time"), errors="coerce", utc=True)
        reponses.append({"responseID": str(plat.get("_id", "")), "responseStatus": "completed",
                         "utctimestamp": int(fin.timestamp() * 1000) if not pd.isna(fin) else None,
                         "timeTaken": int((fin - debut).total_seconds()) if not (pd.isna(fin) or pd.isna(debut)) else 0, "responseSet": jeu})
    return reponses, questions


def importer_kobo(projet, serveur, jeton, asset, source=None):
    """Récupère les soumissions via l'API v2 de KoboToolbox dans une source ; renvoie (nombre, serveur, asset UID).
    Un formulaire qui n'emploie pas les codes de la plateforme est converti par les libellés, comme QuestionPro."""
    from .. import indice_hc
    lien = asset if str(asset).startswith("http") else ""
    serveur, asset = resoudre_kobo(serveur, jeton, asset)
    res = _kobo_json(f"{serveur.rstrip('/')}/api/v2/assets/{asset}/data.json?limit=30000", jeton)
    resultats = res.get("results", [])
    df = pd.DataFrame(resultats).fillna("").astype(str)  # sans fillna, les champs absents deviendraient « nan »
    df = _nettoyer_colonnes(df)
    s = source or source_pour(projet, "kobo", identifiant=asset)
    s["config"].update({"serveur": serveur, "asset": asset, "lien": lien or s["config"].get("lien", "")})
    quest = projet["etapes"]["questionnaire"].get("data") or {}
    brut = dossier_sources(projet) / f"{s['id']}_questionpro.json"
    if resultats and _codes_etrangers(df, quest):
        contenu = _choix_retires(_kobo_json(f"{serveur.rstrip('/')}/api/v2/assets/{asset}/", jeton).get("content", {}),
                                 resultats, serveur, asset, jeton)
        reponses, questions = kobo_en_reponses(resultats, contenu)
        df, _, ignorees = convertir_questionpro(reponses, quest)
        s["config"]["conversion"] = "libellés"
        s["ignorees"] = sorted(ignorees)[:20]
        try:  # rangs des réponses : l'Indice H&C se calcule aussi sur ce formulaire
            indice_hc.enregistrer_reponses(projet, reponses, questions, brut)
        except Exception:
            pass
    else:
        s["config"].pop("conversion", None)
        s.pop("ignorees", None)  # codes du formulaire lus directement : plus de question écartée
        _noms_collecteurs_kobo(s, df, quest, serveur, asset, jeton)
        if brut.exists():
            brut.unlink()
    enregistrer_source(projet, s, _avec_consentement_et_duree(df, quest))
    return len(df), serveur, asset


def _choix_retires(contenu, resultats, serveur, asset, jeton):
    """Formulaire Kobo dont un choix a été retiré depuis (ex. un collecteur enlevé de la liste) : les réponses qui le
    portent gardent son numéro ; son libellé est repris des versions précédentes du formulaire, lues seulement dans ce cas."""
    liste_de = {}
    for it in contenu.get("survey", []):
        type_ = str(it.get("type") or "")
        if type_.startswith("select") and (it.get("select_from_list_name") or " " in type_):
            liste_de[it.get("name") or it.get("$autoname")] = it.get("select_from_list_name") or type_.split()[-1]
    connus = {(c.get("list_name"), str(c.get("name"))) for c in contenu.get("choices", [])}
    manque = False
    for r in resultats:
        for k, v in r.items():
            liste = liste_de.get(str(k).split("/")[-1])
            if liste and v not in (None, "") and any((liste, x) not in connus for x in str(v).split()):
                manque = True
                break
        if manque:
            break
    if not manque:
        return contenu
    ajouts = []
    try:
        for ver in _kobo_json(f"{serveur.rstrip('/')}/api/v2/assets/{asset}/versions/?limit=200", jeton).get("results", []):
            for c in (ver.get("content") or _kobo_json(ver["url"], jeton).get("content") or {}).get("choices", []):
                cle = (c.get("list_name"), str(c.get("name")))
                if cle not in connus:
                    connus.add(cle)
                    ajouts.append(c)
    except Exception:
        return contenu  # versions illisibles : le numéro reste affiché, la synchronisation se poursuit
    return {**contenu, "choices": list(contenu.get("choices", [])) + ajouts}


def _noms_collecteurs_kobo(s, df, quest, serveur, asset, jeton):
    """Noms des collecteurs par numéro, pour un formulaire fourni : la liste du formulaire déployé, complétée par ses
    versions précédentes quand une réponse porte le numéro d'un collecteur retiré depuis de la liste (lues une seule fois)."""
    q = next((x for x in quest.get("questions_plates") or [] if x["id"] == "id_enqueteur"), None)
    if not (quest.get("xlsform") and q and q["var"] in df):
        return
    noms = dict(s.get("noms_collecteurs") or {})
    noms.update({m["code"]: m["label"] for m in q.get("modalites") or []})
    manquants = {c for c in df[q["var"]].astype(str) if c and c not in noms}
    if manquants:
        lab = lambda c: (c.get("label") or [""])[0] if isinstance(c.get("label"), list) else c.get("label") or ""
        try:
            versions = _kobo_json(f"{serveur.rstrip('/')}/api/v2/assets/{asset}/versions/?limit=200", jeton).get("results", [])
            for v in versions:
                contenu = v.get("content") or _kobo_json(v["url"], jeton).get("content") or {}
                for c in contenu.get("choices", []):
                    if c.get("list_name") == q.get("liste") and str(c.get("name")) not in noms:
                        noms[str(c["name"])] = lab(c)
        except Exception:
            pass  # noms inconnus : le numéro reste affiché, la synchronisation n'échoue pas pour autant
    s["noms_collecteurs"] = noms


def _collecteur_en_nom(df, quest, noms):
    """Formulaire fourni : le numéro du collecteur devient son nom ; « Autre enquêteur » prend le nom précisé, hors liste."""
    q = next((x for x in quest.get("questions_plates") or [] if x["id"] == "id_enqueteur"), None)
    if not (quest.get("xlsform") and q and q["var"] in df):
        return df
    noms = {**{m["code"]: m["label"] for m in q.get("modalites") or []}, **(noms or {})}
    autres = {c for c, l in noms.items() if re.match(r"\s*autre\b", l, re.I)}
    precise = df.get(f"{q['var']}_autre", pd.Series([""] * len(df), index=df.index)).fillna("").astype(str).map(lambda x: " ".join(x.split()))
    code = df[q["var"]].astype(str)
    hors = code.isin(autres) & (precise != "")
    df[q["var"]] = code.map(lambda c: c if c in autres else noms.get(c, c)).where(~hors, precise)
    if hors.any():
        df["enqueteur_hors_liste"] = df.get("enqueteur_hors_liste", pd.Series([""] * len(df), index=df.index)).where(~hors, "oui")
    return df


# ------------------------------------------------------------------ QuestionPro
NUM_RE = re.compile(r"^\s*([A-Z]\d+)\s*[.)]\s*")


def _norm(texte):
    """Texte comparable : minuscules, sans accents ni ponctuation."""
    return re.sub(r"[^a-z0-9]+", " ", slug(str(texte or ""), " ", 400)).strip()


MOTS_VIDES = {"et", "de", "des", "du", "la", "le", "les", "l", "d", "a", "au", "aux", "en", "ou", "pour", "par", "sur", "preciser"}


def _mots(texte):
    return [w for w in _norm(texte).split() if w not in MOTS_VIDES]


def correspondance(texte, modalites):
    """Code de la modalité qui correspond à un libellé reçu, malgré les écarts de rédaction :
    ponctuation (« Côte dIvoire »), séparateurs (« Banque et microfinance » / « Banque – microfinance »),
    précision ajoutée (« Directeur général / DGA »), sigle (« Directeur des ressources humaines » / « DRH »)."""
    compact = _norm(texte).replace(" ", "")
    if not compact:
        return None
    mots = set(_mots(texte))
    for m in modalites:
        if _norm(m["label"]).replace(" ", "") == compact:
            return m["code"]
    egaux = [m for m in modalites if set(_mots(m["label"])) == mots]
    if len(egaux) == 1:
        return egaux[0]["code"]
    inclus = [m for m in modalites if _mots(m["label"]) and (set(_mots(m["label"])) <= mots or (mots and mots <= set(_mots(m["label"]))))]
    if len(inclus) == 1:
        return inclus[0]["code"]
    sigle = "".join(w[0] for w in _mots(texte))
    sigles = [m for m in modalites if _norm(m["label"]).replace(" ", "") == sigle or "".join(w[0] for w in _mots(m["label"])) == compact]
    return sigles[0]["code"] if len(sigles) == 1 else None


def _lire_questionpro(env, cle_api, enquete):
    """Toutes les réponses d'une enquête QuestionPro (API v2, pagination comprise)."""
    reponses, page = [], 1
    while True:
        url = f"https://api.questionpro.{env.strip('. ') or 'com'}/a/api/v2/surveys/{enquete}/responses?page={page}&perPage=100"
        req = urllib.request.Request(url, headers={"api-key": cle_api, "Accept": "application/json"})
        with urllib.request.urlopen(req, timeout=60) as r:
            res = json.loads(r.read().decode("utf-8"))
        reponses += res.get("response") or []
        pag = res.get("pagination") or {}
        if page >= int(pag.get("totalPages") or 1):
            return reponses
        page += 1


def convertir_questionpro(reponses, quest):
    """Transforme les réponses QuestionPro en lignes aux noms de variables du questionnaire Datatym.

    Correspondance des questions : code de question (a2) → numéro en tête du texte (« A2. … », tel
    qu'écrit par notre fichier d'import) → texte de la question. Les libellés deviennent des codes.
    """
    plates = quest["questions_plates"]
    par_var = {q["var"]: q for q in plates}
    par_num = {q["num"].upper(): q for q in plates}
    par_texte = {_norm(q["texte"]): q for q in plates}
    v_enq = next((q["var"] for q in plates if q["id"] == "id_enqueteur"), None)
    ignorees = set()

    def question_de(item):
        code = str(item.get("questionCode") or "").strip().lower()
        if code in par_var:
            return par_var[code]
        texte = item.get("questionText") or item.get("questionDescription") or ""
        m = NUM_RE.match(texte)
        if m and m.group(1).upper() in par_num:
            return par_num[m.group(1).upper()]
        sans_num = NUM_RE.sub("", texte)
        return par_texte.get(_norm(sans_num)) or ("consentement" if "accept" in _norm(sans_num) and "particip" in _norm(sans_num) else None)

    lignes, ecartees = [], 0
    reconnues = {}  # variable → [réponses reçues, réponses reconnues parmi les modalités]
    for rep in reponses:
        statut = str(rep.get("responseStatus") or "").lower()
        if statut and statut not in ("completed", "complete", "terminé", "complété"):
            ecartees += 1
            continue
        ligne = {"_id": str(rep.get("responseID", "")), "_source": "questionpro"}
        fin = None
        if rep.get("utctimestamp"):
            t = int(rep["utctimestamp"])
            fin = datetime.fromtimestamp(t / 1000 if t > 10 ** 11 else t, timezone.utc).replace(tzinfo=None)
        elif rep.get("timestamp"):
            fin = pd.to_datetime(rep["timestamp"], errors="coerce")
            fin = None if pd.isna(fin) else fin.to_pydatetime().replace(tzinfo=None)
        duree = int(rep.get("timeTaken") or 0)
        if fin is not None:
            ligne["end"] = ligne["_submission_time"] = fin.isoformat(timespec="seconds")
            ligne["start"] = (fin - timedelta(seconds=duree)).isoformat(timespec="seconds")
        ligne["duree_minutes"] = f"{duree / 60:.1f}" if duree else ""
        for item in rep.get("responseSet") or []:
            q = question_de(item)
            valeurs = item.get("answerValues") or []
            if q == "consentement":
                texte = _norm(valeurs[0].get("answerText")) if valeurs else ""
                ligne["consentement"] = "oui" if texte.startswith("oui") or texte.startswith("j accepte") else "non"
                continue
            if q is None:
                ignorees.add(item.get("questionText") or item.get("questionCode") or str(item.get("questionID")))
                continue
            codes, autre = [], ""
            mods = q.get("modalites", [])
            for v in valeurs:
                val = v.get("value") or {}
                if q["id"] == "id_enqueteur" and q["type"] == "select_one":
                    # collecteur : son code s'il figure au plan, sinon son nom tel que saisi dans l'outil ;
                    # « Autre enquêteur (à préciser) » : le nom écrit dans le champ texte, marqué hors liste
                    nom = " ".join(re.sub(r"\s*\(.*?\)\s*", " ", str(v.get("answerText") or "")).split())
                    precise = " ".join(str(val.get("other") or "").split())
                    if _norm(nom).startswith("autre") and precise:
                        codes.append(precise)
                        ligne["enqueteur_hors_liste"] = "oui"
                    else:
                        codes.append(correspondance(nom, mods) or nom)
                    continue
                if q["type"] in ("select_one", "select_multiple"):
                    code = correspondance(v.get("answerText"), mods)
                    compte = reconnues.setdefault(q["var"], [0, 0])
                    compte[0] += 1
                    compte[1] += code is not None
                    if code is None and _norm(v.get("answerText")).startswith("autre"):
                        codes_q = {m["code"] for m in mods}
                        code = "autre_hors" if "autre_hors" in codes_q and "autre" not in codes_q else "autre"
                    if code:
                        codes.append(code)
                    if val.get("other"):
                        autre = val["other"]
                else:
                    codes.append(str(val.get("text") or val.get("result") or v.get("answerText") or ""))
            ligne[q["var"]] = " ".join(codes) if q["type"] == "select_multiple" else (codes[0] if codes else "")
            if autre:
                ligne[f"{q['var']}_autre"] = autre
        # enquêteur : question d'identification si présente, sinon variable personnalisée du lien (?custom1=enq3)
        perso = rep.get("customVariables") or {}
        code_enq = ligne.get(v_enq) or str(perso.get("custom1") or rep.get("externalReference") or "").strip().lower()
        if code_enq:
            ligne["enqueteur"] = code_enq
            if v_enq:
                ligne[v_enq] = code_enq
        ligne.setdefault("consentement", "oui")  # une réponse complétée vaut consentement
        lignes.append(ligne)
    df = pd.DataFrame(lignes).fillna("")
    # même code, autre question : si la plupart des réponses ne correspondent à aucune modalité, la question est écartée
    for var, (recues, ok) in reconnues.items():
        if recues >= 5 and ok < 0.6 * recues and var in df:
            df[var] = ""
            ignorees.add(f"{par_var[var]['num']} (réponses ne correspondant pas aux modalités)")
    return df, ecartees, sorted(ignorees)


def _questions_questionpro(env, cle_api, enquete):
    """Structure de l'enquête (codes, réponses dans l'ordre, lignes des grilles)."""
    url = f"https://api.questionpro.{env.strip('. ') or 'com'}/a/api/v2/surveys/{enquete}/questions?page=1&perPage=500"
    req = urllib.request.Request(url, headers={"api-key": cle_api, "Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.loads(r.read().decode("utf-8")).get("response") or []


def partiels_questionpro(reponses, quest):
    """Questionnaires commencés et non terminés (statut « Started » de QuestionPro) qui ont dépassé l'identification
    (pays renseigné) : à reprendre avec le répondant ; ils ne comptent pas dans la base tant qu'ils ne sont pas finis."""
    commences = [dict(r, responseStatus="completed") for r in reponses
                 if str(r.get("responseStatus") or "").lower() in ("started", "partial", "in progress", "incomplete")]
    if not commences:
        return 0
    df, _, _ = convertir_questionpro(commences, quest)
    _, v_zone, _ = variables_cles(quest)
    if v_zone and v_zone in df:
        return int((df[v_zone].astype(str).str.strip() != "").sum())
    return len(df)


def importer_questionpro(projet, quest, env, cle_api, enquete, source=None):
    from .. import indice_hc
    reponses = _lire_questionpro(env, cle_api, enquete)
    df, ecartees, ignorees = convertir_questionpro(reponses, quest)
    s = source or source_pour(projet, "questionpro", identifiant=str(enquete))
    s["config"].update({"env": env, "enquete": str(enquete)})
    s["partiels"] = partiels_questionpro(reponses, quest)
    try:
        # réponses brutes (positions) pour l'Indice H&C, calculé sur la structure réelle de l'enquête en ligne
        indice_hc.enregistrer_reponses(projet, reponses, _questions_questionpro(env, cle_api, enquete),
                                       dossier_sources(projet) / f"{s['id']}_questionpro.json")
    except Exception:  # l'indice reste sur la synchronisation précédente ; le suivi n'en dépend pas
        pass
    enregistrer_source(projet, s, df)
    return len(df), ecartees, ignorees


def condition_remplie(q, ligne, par_id):
    """Conditions d'affichage entre questions (clauses reliées par « ou »), évaluées sur les réponses déjà simulées."""
    for cible_id, valeurs, sauf in q.get("conditions") or []:
        cible = par_id.get(cible_id)
        if not cible:
            return True
        reponse = str(ligne.get(cible["var"], ""))
        choisi = any(c in reponse.split() for c in valeurs) if cible["type"] == "select_multiple" else reponse in valeurs
        if reponse and choisi != bool(sauf):
            return True
    return False


def simuler(projet, quest, ech, taux=1.0, graine=7):
    """Génère des soumissions de test cohérentes avec les quotas et le questionnaire."""
    rnd = random.Random(graine)
    v_enq, v_zone, v_prof = variables_cles(quest)
    jours = [date.fromisoformat(j) for j in ech["jours"]]
    n_jours = max(1, round(len(jours) * taux))
    # biais propres à chaque question pour produire des résultats contrastés
    biais = {q["var"]: [(0.04 if m["code"] == NSP_CODE else rnd.random() ** 1.6 + 0.05) for m in q.get("modalites", [])] for q in quest["questions_plates"]}
    par_id = {q["id"]: q for q in quest["questions_plates"]}
    ecart_profil = {pr["code"]: rnd.uniform(-0.25, 0.25) for pr in quest["profils"]}
    lignes = []
    for m in ech["enqueteurs"]:
        vitesse = rnd.uniform(0.75, 1.1)
        for j, jour in enumerate(jours[:n_jours]):
            for code_prof, nb in m["par_jour"][j].items():
                nb_reel = sum(1 for _ in range(nb) if rnd.random() < vitesse)
                for _ in range(nb_reel):
                    debut = datetime.combine(jour, datetime.min.time()) + timedelta(hours=rnd.uniform(8, 17))
                    duree = max(2.0, rnd.gauss(13, 3)) if rnd.random() > 0.04 else rnd.uniform(2, 4)
                    l = {"start": debut.isoformat(timespec="seconds"), "end": (debut + timedelta(minutes=duree)).isoformat(timespec="seconds"),
                         "_submission_time": (debut + timedelta(minutes=duree + rnd.uniform(5, 300))).isoformat(timespec="seconds"),
                         "duree_minutes": f"{duree:.1f}", "consentement": "oui"}
                    for q in quest["questions_plates"]:
                        var = q["var"]
                        if q["id"] == "id_enqueteur":
                            l[var] = m["code"]
                        elif q["id"] == "id_zone":
                            l[var] = code_de_zone(quest, m["zone"])
                        elif q["id"] == "id_secteur" and ech.get("quotas_secteur"):
                            # secteur tiré selon les objectifs du plan dans le pays de l'enquêteur
                            obj = [(c, v) for z_, c, v in ech["quotas_secteur"] if z_ == m["zone"] and v > 0]
                            if obj:
                                l[var] = rnd.choices([c for c, _ in obj], [v for _, v in obj])[0]
                        elif q["id"] == "id_profil":
                            l[var] = code_prof
                        elif q.get("profils") and code_prof not in q["profils"]:
                            l[var] = ""
                        elif q.get("conditions") and not condition_remplie(q, l, par_id):
                            l[var] = ""
                        elif q.get("condition_sur"):
                            ok = l.get(next((x["var"] for x in quest["questions_plates"] if x["id"] == q["condition_sur"][0]), ""), "") == q["condition_sur"][1]
                            fictif = {"cl_entreprise": f"Entreprise {rnd.randint(100, 999)}", "cl_telephone": f"+221 77{rnd.randint(1000000, 9999999)}"}
                            l[var] = (fictif.get(q["id"]) or "contact@exemple.com") if ok else ""
                        elif q["type"] in ("select_one", "select_multiple"):
                            mods = [mm for mm in q["modalites"] if mm["code"] != "autre_hors" and mm["code"] not in (q.get("exclut") or [])]
                            poids = biais[var][:len(mods)]
                            # décalage de la distribution selon le profil
                            dec = ecart_profil[code_prof]
                            poids = [max(0.01, w * (1 + dec * (len(mods) / 2 - k) / max(len(mods), 1))) for k, w in enumerate(poids)]
                            if q["type"] == "select_one":
                                l[var] = rnd.choices([mm["code"] for mm in mods], poids)[0]
                            else:
                                choix = set(rnd.choices([mm["code"] for mm in mods if mm["code"] != NSP_CODE], poids[:len(mods) - 1] if mods[-1]["code"] == NSP_CODE else poids, k=rnd.randint(1, 3)))
                                l[var] = " ".join(sorted(choix))
                                if "autre" in choix:
                                    l[f"{var}_autre"] = "Autre réponse"
                        elif q["type"] == "integer":
                            # distribution étalée vers le haut (effectifs, montants) et 1 % de saisies extrêmes à repérer à l'apurement
                            l[var] = str(int(rnd.lognormvariate(4, 0.8) * (100 if rnd.random() < 0.01 else 1)))
                        elif q["type"] == "text":
                            l[var] = "" if rnd.random() < 0.7 else "Remarque libre du répondant."
                        elif q["type"] == "email":
                            l[var] = "contact@exemple.com" if rnd.random() < 0.4 else ""
                        else:
                            l[var] = ""
                    l["enqueteur"] = m["code"]
                    lignes.append(l)
    # quelques refus de consentement
    for _ in range(max(1, len(lignes) // 40)):
        m = rnd.choice(ech["enqueteurs"])
        jour = rnd.choice(jours[:n_jours])
        t = datetime.combine(jour, datetime.min.time()) + timedelta(hours=rnd.uniform(8, 17))
        lignes.append({"start": t.isoformat(timespec="seconds"), "end": (t + timedelta(minutes=1)).isoformat(timespec="seconds"),
                       "_submission_time": t.isoformat(timespec="seconds"), "duree_minutes": "1.0", "consentement": "non",
                       v_enq: m["code"], "enqueteur": m["code"]})
    df = pd.DataFrame(lignes).fillna("")
    enregistrer(projet, df)
    return len(df)


def _date(x):
    try:
        return datetime.fromisoformat(str(x)[:19]).date()
    except ValueError:
        return None


def retenus(df, quest):
    """Questionnaires complets retenus pour le suivi : consentement oui, pays (ou zone), secteur et fonction renseignés,
    comme dans la plateforme de pilotage Atmos ; sinon le questionnaire est rejeté. Les réponses hors cible ou trop
    rapides y restent, « à vérifier » : elles ne sont écartées que par une décision d'apurement."""
    _, v_zone, v_prof = variables_cles(quest)
    v_sect = next((q["var"] for q in quest["questions_plates"] if q["id"] == "id_secteur"), None)
    d = df
    if "consentement" in d:
        d = d[d["consentement"].astype(str).str.lower().isin(["oui", "1", "yes"])]
    for var in dict.fromkeys((v_zone, v_sect, v_prof)):
        if var and var in d:
            d = d[d[var].astype(str).str.strip() != ""]
    return d


def valides(df, quest):
    """Questionnaires exploitables : consentement oui, profil dans la cible, durée non suspecte."""
    _, _, v_prof = variables_cles(quest)
    d = df.copy()
    if "consentement" in d:
        d = d[d["consentement"].str.lower().isin(["oui", "1", "yes"])]
    eligible = (quest.get("cles") or {}).get("eligible")
    if eligible and eligible in d:  # formulaire fourni : son propre calcul d'éligibilité
        d = d[d[eligible].astype(str).isin(["1", "1.0", "true", "oui"])]
    if v_prof in d:
        d = d[d[v_prof] != "autre_hors"]
    for x in quest["questions_plates"]:
        if x.get("exclut") and x["var"] in d:
            d = d[~d[x["var"]].isin(x["exclut"])]
    duree = pd.to_numeric(d.get("duree_minutes", pd.Series(dtype=float)), errors="coerce")
    if duree.notna().any():
        seuil = 0.4 * duree.median()
        d = d[~(duree < seuil)]
    return d


def collecteurs(df, v, quest, ech):
    """Activité de chaque collecteur tel qu'enregistré dans les réponses (code du plan ou nom saisi dans l'outil)."""
    v_enq, v_zone, _ = variables_cles(quest)
    col = v_enq if quest.get("xlsform") and v_enq in df else "enqueteur" if "enqueteur" in df else v_enq
    if col not in df:
        return []
    noms = {m["code"].lower(): m["nom"] for m in ech["enqueteurs"]}  # QuestionPro remonte custom1 en minuscules
    noms.update({m["code"].lower(): m["label"] for x in quest["questions_plates"] if x["id"] == "id_enqueteur"
                 for m in x.get("modalites") or [] if m["code"] not in ("autre", "autre_hors") and m["code"].lower() not in noms})
    q_zone = next((x for x in quest["questions_plates"] if x["id"] == "id_zone"), {})
    lib_zone = {m["code"]: m["label"] for m in q_zone.get("modalites", [])}
    res = []
    for cle, recus in df.groupby(df[col].fillna("").astype(str).str.strip()):
        bons = v[v[col].fillna("").astype(str).str.strip() == cle] if col in v else v.iloc[0:0]
        pays = bons[v_zone].map(lambda c: lib_zone.get(c, c)).value_counts() if v_zone in bons else pd.Series(dtype=int)
        dates = [d for d in (bons["end"] if "end" in bons else pd.Series(dtype=str)).map(_date) if d]
        res.append({"nom": noms.get(cle.lower(), cle) or "Non renseigné", "recus": len(recus), "valides": len(bons),
                    "ecartes": len(recus) - len(bons), "pays": [f"{p} ({n})" for p, n in pays.head(3).items() if p],
                    "dernier": max(dates).isoformat() if dates else None})
    return sorted(res, key=lambda x: (-x["valides"], x["nom"]))


def tableau_de_bord(projet, quest, ech):
    df = lire(projet)
    if df is None or df.empty:
        return None
    v_enq, v_zone, v_prof = variables_cles(quest)
    lib = {pr["code"]: pr["libelle"] for pr in quest["profils"]}
    jours = [date.fromisoformat(j) for j in ech["jours"]]
    total_brut = len(df)
    refus = int((df.get("consentement", pd.Series(dtype=str)).str.lower() == "non").sum())
    hors_masque = df.get(v_prof, pd.Series([""] * len(df), index=df.index)) == "autre_hors"
    for x in quest["questions_plates"]:
        if x.get("exclut") and x["var"] in df:
            hors_masque |= df[x["var"]].isin(x["exclut"])
    eligible = (quest.get("cles") or {}).get("eligible")
    if eligible and eligible in df:  # formulaire fourni : non éligibles selon son propre calcul (hors refus)
        refus_masque = df.get("consentement", pd.Series([""] * len(df), index=df.index)).str.lower() == "non"
        hors_masque |= ~df[eligible].astype(str).isin(["1", "1.0", "true", "oui"]) & ~refus_masque
    hors = int(hors_masque.sum())
    duree = pd.to_numeric(df.get("duree_minutes", pd.Series(dtype=float)), errors="coerce")
    ok_cons = df.get("consentement", pd.Series(["oui"] * len(df))).str.lower().isin(["oui", "1", "yes"])
    med = float(duree[ok_cons].median()) if duree[ok_cons].notna().any() else None
    rapides = int(((duree < 0.4 * med) & ok_cons).sum()) if med else 0
    # suivi seul : toute réponse renseignée compte ; contrôle qualité : hors cible et entretiens trop rapides écartés
    controle = projet["etapes"]["collecte"]["data"].get("controle_qualite", True)
    # suivi : questionnaires complets retenus (pays renseigné) ; parmi eux, validés sans anomalie et à vérifier
    # (hors cible, trop rapides) ; rejetés = complets sans pays, secteur ou fonction ; partiels = commencés, à finir, hors base
    v = retenus(df, quest) if controle else df[ok_cons]
    n = len(v)
    sans_anomalie = valides(df, quest)
    n_valides = int(v.index.isin(sans_anomalie.index).sum()) if controle else n
    partiels = sum(int(s.get("partiels") or 0) for s in sources(projet))
    dates = v["start"].map(_date) if "start" in v else pd.Series([None] * n)
    dates_toutes = [d for d in dates if d]
    ref = min(max(dates_toutes) if dates_toutes else date.today(), jours[-1])
    idx_ref = max([i for i, j in enumerate(jours) if j <= ref], default=-1)

    par_enq = []
    for i, m in enumerate(ech["enqueteurs"]):
        sel = v[v.get(v_enq, v.get("enqueteur", pd.Series(dtype=str))).fillna("").astype(str).str.lower() == m["code"].lower()] if (v_enq in v or "enqueteur" in v) else v.iloc[0:0]
        prevu = sum(sum(j.values()) for j in m["par_jour"][:idx_ref + 1])
        par_enq.append({"code": m["code"], "nom": m["nom"], "zone": m["zone"], "objectif": m["objectif"], "prevu": prevu,
                        "realise": len(sel), "ecart": len(sel) - prevu,
                        "taux": round(100 * len(sel) / m["objectif"], 1) if m["objectif"] else 0})
    quotas = []
    for z, c, obj in ech["quotas"]:
        r = int(((v.get(v_zone, "") == code_de_zone(quest, z)) & (v.get(v_prof, "") == c)).sum()) if v_zone in v and v_prof in v else 0
        quotas.append({"zone": z, "profil": lib.get(c, c), "code": c, "objectif": obj, "realise": r, "taux": round(100 * r / obj, 1) if obj else 0})
    # par pays : toutes les réponses comptées du pays, quelle que soit la fonction
    par_zone = [{"zone": z, "code": code_zone(z), "objectif": ech["tot_zone"][z],
                 "realise": int((v.get(v_zone, pd.Series(dtype=str)) == code_de_zone(quest, z)).sum()) if v_zone in v else 0} for z in ech["zones"]]
    par_profil = [{"profil": lib[c], "code": c, "objectif": sum(q["objectif"] for q in quotas if q["code"] == c),
                   "realise": sum(q["realise"] for q in quotas if q["code"] == c)} for c in lib]
    # secteurs : objectifs du plan d'échantillonnage ; plan d'avant ces objectifs, parts égales
    q_sect = next((x for x in quest["questions_plates"] if x["id"] == "id_secteur"), None)
    par_secteur = []
    plan_sect = {(z, c): v for z, c, v in ech.get("quotas_secteur") or []}
    if q_sect:
        objectifs = ([ech["tot_secteur"].get(m["code"], 0) for m in q_sect["modalites"]] if plan_sect
                     else objectifs_egaux(projet["fiche"]["taille"], q_sect["modalites"]))
        for m, obj in zip(q_sect["modalites"], objectifs):
            par_secteur.append({"secteur": m["label"], "code": m["code"], "objectif": obj,
                                "realise": int((v.get(q_sect["var"], pd.Series(dtype=str)) == m["code"]).sum())})
    # répondants d'une autre fonction : comptés dans les retenus, montrés à part
    if v_prof in v:
        autres = int((v.get(v_prof, pd.Series(dtype=str)) == "autre_hors").sum())
        if autres:
            par_profil.append({"profil": "Autre fonction", "code": "autre_hors", "objectif": 0, "realise": autres})
    # croisement pays × secteur : objectif du pays réparti à parts égales entre secteurs
    croisement = []
    if q_sect and v_zone:
        for z in ech["zones"]:
            objs = ([plan_sect.get((z, m["code"]), 0) for m in q_sect["modalites"]] if plan_sect
                    else objectifs_egaux(ech["tot_zone"][z], q_sect["modalites"]))
            for m, obj in zip(q_sect["modalites"], objs):
                r = int(((v.get(v_zone, "") == code_de_zone(quest, z)) & (v.get(q_sect["var"], "") == m["code"])).sum()) if q_sect["var"] in v and v_zone in v else 0
                croisement.append({"zone": z, "secteur": m["label"], "code": m["code"], "objectif": obj, "realise": r,
                                   "taux": round(100 * r / obj, 1) if obj else 0})
    for x in par_zone + par_profil + par_secteur:
        x["taux"] = round(100 * x["realise"] / x["objectif"], 1) if x["objectif"] else 0
    par_collecteur = collecteurs(df, v, quest, ech)
    par_jour, cr, cp = [], 0, 0
    for i, j in enumerate(jours):
        r = int(sum(1 for d in dates if d == j))
        prev = ech["calendrier"][i]["total"]
        cr += r
        cp += prev
        par_jour.append({"date": j.isoformat(), "realise": r, "prevu": prev, "cumul_realise": cr, "cumul_prevu": cp, "passe": i <= idx_ref})

    incidents = []
    # le plan ne sert de référence que si les collecteurs saisis sont ceux du plan (Enq1, Enq2… ou noms définitifs)
    plan_suivi = any(e["realise"] for e in par_enq)
    for e in (par_enq if plan_suivi else []):
        if e["prevu"] and e["realise"] < 0.8 * e["prevu"]:
            incidents.append(f"{e['nom']} ({e['zone']}) : {e['realise']} réalisés pour {e['prevu']} prévus à date ({e['ecart']:+d}).")
    for q in quotas:
        if q["realise"] > q["objectif"] * 1.1 and q["objectif"]:
            incidents.append(f"Quota dépassé : {q['profil']}, {q['zone']} ({q['realise']} pour {q['objectif']}).")
    if rapides:
        incidents.append(f"{rapides} questionnaire(s) d'une durée inférieure à 40 % de la médiane, à vérifier.")
    if refus:
        incidents.append(f"{refus} refus de participation enregistré(s).")
    objectif = projet["fiche"]["taille"]
    # sources de collecte (plateformes ou comptes) : réponses reçues et valides de chacune
    par_source = []
    if "_source" in df:
        for nom in dict.fromkeys(df["_source"].astype(str)):
            par_source.append({"source": nom, "recus": int((df["_source"] == nom).sum()),
                               "valides": int((v["_source"] == nom).sum()) if "_source" in v else 0})
    if len(par_source) > 1:
        for x in par_source:
            x["part"] = round(100 * x["valides"] / n, 1) if n else 0
    return {
        "par_source": par_source if len(par_source) > 1 else [],
        "maj": datetime.now().isoformat(timespec="seconds"), "reference": ref.isoformat(), "jour_index": idx_ref + 1, "nb_jours": len(jours),
        "objectif": objectif, "realise": n, "taux": round(100 * n / objectif, 1) if objectif else 0,
        "prevu_a_date": par_jour[idx_ref]["cumul_prevu"] if idx_ref >= 0 else 0,
        "brut": total_brut, "refus": refus, "hors_cible": hors, "rapides": rapides,
        "valides": n_valides, "a_verifier": n - n_valides, "rejetes": max(total_brut - refus - n, 0) if controle else 0,
        "partiels": partiels,
        "invalides_rappel": sum(1 for r in projet["etapes"]["collecte"]["data"].get("rappels") or [] if r.get("statut") == "non_realise"),
        "taux_completion": round(100 * n / total_brut, 1) if total_brut else 0,
        "duree_mediane": round(med, 1) if med else None,
        "par_enqueteur": par_enq if plan_suivi else [], "par_zone": par_zone, "par_profil": par_profil, "par_secteur": par_secteur,
        "par_collecteur": par_collecteur, "quotas": quotas, "croisement": croisement, "par_jour": par_jour, "controle_qualite": controle,
        "incidents": incidents,
        # questions du questionnaire actuel sans colonne dans les données (données importées avant une modification)
        "variables_absentes": [q["var"] for q in quest["questions_plates"] if q["var"] not in df.columns],
        "donnees_perimees": donnees_perimees(projet, quest),
        "nb_variables": len(quest["questions_plates"]),
    }


def generer(projet, precedent=None):
    prec = precedent or {}
    data = {"source": prec.get("source", ""), "kobo": prec.get("kobo", {"serveur": "https://kf.kobotoolbox.org", "asset": ""}),
            "stats": prec.get("stats")}
    if prec.get("questionpro"):
        data["questionpro"] = prec["questionpro"]
    if "controle_qualite" in prec:
        data["controle_qualite"] = prec["controle_qualite"]  # enquête et centre de données : la resynchronisation en dépend
    if prec.get("rappels"):
        data["rappels"] = prec["rappels"]  # rappels de contrôle déjà tirés et leurs résultats
    if prec.get("apurement"):
        data["apurement"] = prec["apurement"]  # journal des corrections, recodages, base finale figée
    for k in ("sources", "test"):
        if k in prec:
            data[k] = prec[k]  # sources de collecte (plateformes, comptes, fichiers) et données de test
    return data


def indicateurs(projet, filtre=""):
    """Indicateurs de la note de cadrage calculés sur les réponses du moment, sans rien enregistrer.

    Base : réponses renseignées (consentement oui), ou valides si le contrôle qualité est activé.
    filtre : « zone:ne », « profil:dsi » ou « secteur:assurance » pour restreindre la base."""
    from .rapport import calculer  # import tardif : rapport dépend déjà de ce module
    quest = projet["etapes"]["questionnaire"]["data"]
    cadrage = projet["etapes"]["cadrage"]["data"]
    df = lire(projet, finale=True)
    q_de = {q["indicateur"]: q for q in quest["questions_plates"] if q.get("indicateur")}
    par_id = {q["id"]: q for q in quest["questions_plates"]}
    options = {}
    for cle, qid in (("zone", "id_zone"), ("profil", "id_profil"), ("secteur", "id_secteur")):
        if qid in par_id:
            options[cle] = [{"code": m["code"], "label": m["label"]} for m in par_id[qid]["modalites"]]
    if df is None or df.empty:
        return {"n": 0, "options": options, "filtre": filtre, "indicateurs": []}
    controle = projet["etapes"]["collecte"]["data"].get("controle_qualite", True)
    cons = df.get("consentement", pd.Series(["oui"] * len(df), index=df.index)).str.lower().isin(["oui", "1", "yes"])
    base = valides(df, quest) if controle else df[cons]
    if ":" in filtre:
        cle, code = filtre.split(":", 1)
        qid = {"zone": "id_zone", "profil": "id_profil", "secteur": "id_secteur"}.get(cle)
        if qid in par_id and par_id[qid]["var"] in base:
            base = base[base[par_id[qid]["var"]] == code]
    res = []
    for ind in cadrage.get("indicateurs", []):
        if not ind.get("actif", True):
            continue
        if ind["type"] == "indice":
            res.append({"id": ind["id"], "libelle": ind["libelle"], "type": "indice", "bloc": ind.get("bloc", "Synthèse"),
                        "definition": ind.get("definition", ""), "composantes": ind.get("composantes", [])})
            continue
        q = q_de.get(ind["id"])
        if not q:
            continue
        g = calculer(base, ind, q, {})["global"]
        pct = g.get("citations") or g.get("dist") or {}
        res.append({"id": ind["id"], "libelle": ind["libelle"], "type": ind["type"], "bloc": ind.get("bloc", ""),
                    "num": q["num"], "question": q["texte"], "condition": q.get("condition", ""), "n": g.get("n", 0),
                    "solde": g.get("solde"), "moyenne": g.get("moyenne"),
                    **({k: g.get(k) for k in ("mediane", "q1", "q3", "min", "max")} if ind["type"] == "numerique" else {}),
                    "modalites": [{"code": m["code"], "label": m["label"], "pct": pct.get(m["code"], 0)} for m in q["modalites"]
                                  if m["code"] != "autre_hors"]})
    # indice composite : moyenne des soldes de ses composantes ramenée sur 0–100 (comme le rapport)
    soldes = {r["id"]: r.get("solde") for r in res}
    for r in res:
        if r["type"] == "indice" and r["composantes"]:
            vals = [soldes[c] for c in r["composantes"] if soldes.get(c) is not None]
            r["valeur"] = (sum(vals) / len(vals) + 100) / 2 if vals else None
    from .. import apurement
    return {"n": len(base), "options": options, "filtre": filtre, "controle_qualite": controle, "indicateurs": res,
            "base_figee": (projet["etapes"]["collecte"]["data"].get("apurement") or {}).get("figee") if apurement.figee(projet) else None,
            "indice": indice_entreprises(projet, base, quest)}


def indice_entreprises(projet, base, quest):
    """Indice H&C de chaque entreprise de la base (une réponse = une entreprise), et moyennes par groupe."""
    from .. import indice_hc
    brut = indice_hc.lire_reponses(projet)
    if not brut or base.empty or "_id" not in base:
        return None
    codes_de = {r["id"]: r["codes"] for r in brut["reponses"]}
    par_id = {q["id"]: q for q in quest["questions_plates"]}
    libs = {k: {m["code"]: m["label"] for m in par_id[qid]["modalites"]} for k, qid in
            (("pays", "id_zone"), ("secteur", "id_secteur"), ("fonction", "id_profil")) if qid in par_id}
    libs.setdefault("fonction", {})["autre_hors"] = "Autre fonction"
    var = {k: par_id[qid]["var"] for k, qid in (("pays", "id_zone"), ("secteur", "id_secteur"), ("fonction", "id_profil")) if qid in par_id}
    entreprises = []
    for _, ligne in base.iterrows():
        codes = codes_de.get(str(ligne["_id"]))
        if codes is None:
            continue
        sc = indice_hc.score(codes, brut.get("options_d1", []))
        if sc["indice"] is None:
            continue
        e = {"id": str(ligne["_id"]), "collecteur": str(ligne.get("enqueteur", "")), **sc}
        for k, v in var.items():
            code = str(ligne.get(v, ""))
            e[k] = libs.get(k, {}).get(code, code)
        entreprises.append(e)
    if not entreprises:
        return None
    moyenne = lambda xs: sum(xs) / len(xs) if xs else None

    def groupes(cle):
        res = {}
        for e in entreprises:
            res.setdefault(e.get(cle) or "Non renseigné", []).append(e["indice"])
        return sorted(({"nom": k, "n": len(v), "moyenne": moyenne(v)} for k, v in res.items()), key=lambda x: -x["moyenne"])
    scores = sorted(e["indice"] for e in entreprises)
    return {
        "n": len(entreprises), "moyenne": moyenne(scores), "mediane": scores[len(scores) // 2] if len(scores) % 2 else (scores[len(scores) // 2 - 1] + scores[len(scores) // 2]) / 2,
        "niveau_moyen": indice_hc.niveau(moyenne(scores)),
        "niveaux": [{"niveau": k + 1, "nom": indice_hc.NIVEAUX[k], "description": indice_hc.NIV_DESC[k],
                     "n": sum(1 for e in entreprises if e["niveau"] == k + 1)} for k in range(5)],
        "piliers": [{"k": p["k"], "nom": p["nom"], "poids": p["w"], "description": p["d"],
                     "moyenne": moyenne([e["piliers"][p["k"]] for e in entreprises if e["piliers"][p["k"]] is not None])} for p in indice_hc.PILIERS],
        "par_pays": groupes("pays"), "par_secteur": groupes("secteur"), "par_fonction": groupes("fonction"),
        "entreprises": sorted(entreprises, key=lambda e: -e["indice"]),
    }
