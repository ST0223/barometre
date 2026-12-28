"""Moteur de la chaîne de production : génération, édition, validation, propagation, exports."""
import logging
import re
import shutil
import subprocess
from pathlib import Path

from . import apurement, budget, formulaires, formation, paiement, pretest, store, terrain
from .banque import avec_kobo, avec_questionpro, nom_court, profils_depuis_cible
from .charte import rendre_modele
from .etapes import cadrage, collecte, echantillonnage, methodologie, questionnaire, rapport, suivi
from .outils import propre
from .store import CLES, ETAPES

MODULES = {"cadrage": cadrage, "questionnaire": questionnaire, "echantillonnage": echantillonnage,
           "methodologie": methodologie, "collecte": collecte, "suivi": suivi, "rapport": rapport}
LIBELLES = dict(ETAPES)


class ErreurChaine(Exception):
    pass


# ------------------------------------------------------------------ état
def precedente(cle):
    i = CLES.index(cle)
    return CLES[i - 1] if i else None


def suivantes(cle):
    return CLES[CLES.index(cle) + 1:]


def statut(projet, cle):
    e = projet["etapes"][cle]
    if e["statut"] in ("valide", "brouillon", "obsolete"):
        return e["statut"]
    prev = precedente(cle)
    if prev and projet["etapes"][prev]["statut"] != "valide":
        return "verrouille"
    return "a_generer"


# documents qui ne sont plus produits : masqués dans les études existantes jusqu'à leur prochaine mise à jour
RETIRES = ("_QuestionnaireDigital_", "_AnnonceRecrutement_", "_BudgetCollecte_", "_Calendrier_Quotas_",
           "_Liste_Enqueteurs_A_Renseigner_", "_Note_Synthese_", "_Communique_Presse_")


RENOMMES = {"_QuestionnaireTerrain_": "_Questionnaire_"}


def vue(projet):
    """Projet enrichi pour l'interface."""
    v = dict(projet)
    v["etapes"] = {}
    for cle in CLES:
        e = dict(projet["etapes"][cle])
        e["statut"] = statut(projet, cle)
        e["libelle"] = LIBELLES[cle]
        e["fichiers"] = [x for x in e.get("fichiers") or [] if not any(r in x["fichier"] for r in RETIRES)]
        docs_etape = getattr(MODULES[cle], "DOCS", None)
        if docs_etape is not None and e.get("docs"):
            e["docs"] = {k: d for k, d in e["docs"].items() if k in docs_etape}
        v["etapes"][cle] = e
    if v.get("restitution"):
        v["restitution"] = dict(v["restitution"], fichiers=[x for x in v["restitution"].get("fichiers") or []
                                                           if not any(r in x["fichier"] for r in RETIRES)])
    # situation financière estimée à date (onglet Bilan financier), recalculée à chaque affichage
    if (_data(projet, "collecte") or {}).get("stats") and (_data(projet, "echantillonnage") or {}).get("budget"):
        try:
            v["etapes"]["suivi"]["situation"] = paiement.situation(projet)
            v["etapes"]["suivi"]["paiement"] = paiement.calculer(projet)  # collecteurs à cocher « sous contrat »
        except Exception:  # estimation indicative : son échec ne doit pas bloquer l'affichage de l'étude
            logging.exception("Situation financière")
    # note de suivi produite avant les textes tirés des données : anciens textes standard présentés comme automatiques
    s, stats = v["etapes"]["suivi"], (_data(projet, "collecte") or {}).get("stats")
    if s.get("data") and stats and not s["data"].get("auto"):
        d = dict(s["data"])
        for k in suivi.ANCIENS_DEFAUTS:
            if d.get(k) in suivi.ANCIENS_DEFAUTS[k]:
                d[k] = None
        obs, reco = suivi.analyser(projet, stats)
        d["auto"] = {"observations": obs, "recommandations": reco}
        s["data"] = d
    if (_data(projet, "collecte") or {}).get("stats"):
        v["etapes"]["collecte"]["apurement_synthese"] = apurement.synthese(projet)
    if _data(projet, "questionnaire"):
        v["etapes"]["questionnaire"]["pretest_synthese"] = {**pretest.synthese(projet), "conclusion_auto": pretest.conclusion_auto(projet)}
        v["etapes"]["questionnaire"]["final"] = pretest.est_final(projet)
        v["etapes"]["questionnaire"]["collecte_commencee"] = bool((_data(projet, "collecte") or {}).get("stats")) and collecte_commencee(projet)
    v["ordre"] = [{"cle": c, "libelle": l} for c, l in ETAPES]
    return v


def _data(projet, cle):
    return projet["etapes"][cle]["data"]


def _exiger_valide(projet, cle):
    prev = precedente(cle)
    if prev and projet["etapes"][prev]["statut"] != "valide":
        raise ErreurChaine(f"Validez d'abord l'étape « {LIBELLES[prev]} ».")


# ------------------------------------------------------------------ documents
def fusionner(nouveaux, anciens):
    """Conserve les sections rédigées à la main ; les sections calculées sont toujours régénérées."""
    res = {}
    for nom, modele in nouveaux.items():
        ancien = (anciens or {}).get(nom) or {}
        par_id = {s["id"]: s for s in ancien.get("sections", [])}
        sections = []
        for s in modele["sections"]:
            a = par_id.get(s["id"])
            if a and a.get("manuel") and s.get("source") != "auto":
                sections.append(a)
            else:
                sections.append(s)
        if ancien.get("entete_manuel"):
            for k in ("titre", "sous_titre", "surtitre", "meta"):
                modele[k] = ancien.get(k, modele.get(k))
            modele["entete_manuel"] = True
        modele["sections"] = sections
        res[nom] = modele
    return res


AUTEUR = "DATATYM"
# Documents destinés à l'extérieur : pas de mention « document interne »
EXTERNES = set()


def page_de_garde(projet, docs, cle):
    """Titre = thème du baromètre, sous-titre = type de document, auteur DATATYM."""
    types = {nom: affiche for nom, (_, affiche) in getattr(MODULES[cle], "DOCS", {}).items()}
    for nom, m in docs.items():
        if m.get("entete_manuel"):
            continue
        if not (cle == "rapport" and m.get("titre") and m["titre"] != projet["fiche"]["theme"]):
            m["titre"] = projet["fiche"]["theme"]
        if not (cle == "rapport" and m.get("sous_titre")):
            m["sous_titre"] = types.get(nom, m.get("sous_titre", ""))
        # la mention de confidentialité figure en note de bas de page, pas sur la couverture
        m["surtitre"] = ""
        m["pied"] = "Datatym" if nom in EXTERNES else "Document interne — Confidentiel"
        # pas de rappel d'échantillon ni de cible en page de garde : version, dates et auteur seulement
        meta = [x for x in m.get("meta", []) if x.startswith(("Version", "Collecte du", "Date limite", "Candidature"))]
        m["meta"] = meta + [f"Auteur : {AUTEUR}"]
        m["auteur"] = AUTEUR
        m["en_tete"] = f"{m['titre']} — {m['sous_titre']}"
    return docs


def construire_docs(projet, cle):
    return page_de_garde(projet, _construire_docs(projet, cle), cle)


def _construire_docs(projet, cle):
    d = _data(projet, cle)
    if cle == "cadrage":
        return cadrage.construire_docs(projet, d)
    if cle == "questionnaire":
        return questionnaire.construire_docs(projet, d, _data(projet, "cadrage"))
    if cle == "echantillonnage":
        return echantillonnage.construire_docs(projet, d, _data(projet, "questionnaire"))
    if cle == "methodologie":
        return methodologie.construire_docs(projet, d, _data(projet, "cadrage"), _data(projet, "questionnaire"), _data(projet, "echantillonnage"))
    if cle == "suivi":
        return suivi.construire_docs(projet, d, _data(projet, "collecte").get("stats"))
    if cle == "rapport":
        return rapport.construire_docs(projet, d, _data(projet, "echantillonnage"))
    return {}


def exporter(projet, cle):
    """Écrit les fichiers de l'étape dans livrables/ et renvoie leur liste."""
    e = projet["etapes"][cle]
    v = e["version"] or 1
    out = store.dossier(projet["slug"]) / "livrables"
    out.mkdir(parents=True, exist_ok=True)
    fichiers = []

    def ajout(nom_affiche, nom_fichier, doc=None):
        fichiers.append({"nom": nom_affiche, "fichier": nom_fichier, "type": Path(nom_fichier).suffix[1:], "doc": doc})

    kobo, qp = avec_kobo(projet["fiche"]), avec_questionpro(projet["fiche"])
    mod = MODULES[cle]
    for nom, (code, affiche) in getattr(mod, "DOCS", {}).items():
        if nom in e["docs"]:
            f = store.nom_fichier(projet, code, v, "docx")
            rendre_modele(e["docs"][nom], out / f, projet, v)
            ajout(affiche, f, nom)
    # étude lancée à partir de documents importés : ils restent disponibles tels quels, à côté des versions de la plateforme
    sources = (projet["etapes"]["cadrage"].get("data") or {}).get("sources") or {}
    origine = {"cadrage": ("note", "NoteCadrage_DocumentOrigine", "Note de cadrage — document d'origine"),
               "questionnaire": ("questionnaire", "Questionnaire_DocumentOrigine", "Questionnaire — document d'origine")}.get(cle)
    if origine and sources.get(origine[0]):
        src = store.dossier(projet["slug"]) / "sources" / sources[origine[0]]
        if src.exists():
            f = store.nom_fichier(projet, origine[1], 1, src.suffix[1:]).replace("_v1.", ".")
            shutil.copy(src, out / f)
            ajout(origine[2], f)
    if cle == "questionnaire":
        c = _data(projet, "cadrage")
        f = store.nom_fichier(projet, "Dictionnaire", v, "xlsx")
        formulaires.dictionnaire(out / f, e["data"], c)
        ajout("Dictionnaire des indicateurs et des variables", f)
        # seulement les fichiers de l'outil de collecte choisi dans la fiche
        if kobo:
            f = f"{nom_court(projet['fiche']['theme'])}.xlsx"  # nom court, identique au form_id du formulaire
            formulaires.xlsform(out / f, projet, e["data"], c)
            ajout("Formulaire XLSForm (KoboToolbox)", f)
        # pas de liste d'enquêteurs à cette étape : le recrutement passe par les RH, et la liste pour Kobo
        # (liste_enqueteurs.csv) est produite à l'étape Échantillonnage, une fois la liste des RH importée
        ech = _data(projet, "echantillonnage") or {}
        provisoire = out / formulaires.FICHIER_ENQUETEURS
        if provisoire.exists() and not ech.get("equipe_rh"):
            provisoire.unlink()  # ancienne liste provisoire (Enq1, Enq2…)
        if qp:
            f = store.nom_fichier(projet, "Import_QuestionPro", v, "txt")
            formulaires.questionpro(out / f, e["data"])
            ajout("Fichier d'import QuestionPro", f)
    if cle == "echantillonnage":
        q = _data(projet, "questionnaire")
        f = store.nom_fichier(projet, "Formation_Enqueteurs", v, "pptx")
        formation.generer_pptx(out / f, projet, _data(projet, "cadrage"), q, e["data"])
        ajout("Présentation de formation des enquêteurs", f)
        # seulement avec la vraie équipe (liste des RH) ; réserves incluses : un remplacement se fait sans redéployer
        if kobo and e["data"].get("equipe_rh"):
            formulaires.liste_enqueteurs(out / formulaires.FICHIER_ENQUETEURS, q, e["data"]["enqueteurs"]
                                         + [{**r, "categorie": "reserve"} for r in e["data"].get("reserves") or []])
            ajout("Liste des enquêteurs pour Kobo (équipe définitive)", formulaires.FICHIER_ENQUETEURS)
        # documents terrain : guide et lettre toujours ; ordres de mission seulement avec la vraie équipe (liste des RH)
        for code, affiche, fn in terrain.FICHIERS:
            if code == "Ordres_Mission" and not e["data"].get("equipe_rh"):
                continue
            f = store.nom_fichier(projet, code, v, "docx")
            try:
                fn(out / f, projet)
                ajout(affiche + (" (à compléter : liste des RH non importée)" if code == "Lettre_Introduction" and not e["data"].get("equipe_rh") else ""), f)
            except Exception:  # un document terrain manquant ne bloque pas l'étape
                logging.exception("Document terrain %s", code)
    if cle == "suivi" and collecte.chemin_donnees(projet).exists():
        f = store.nom_fichier(projet, "Etat_Paiement_Enqueteurs", v, "xlsx")
        if paiement.xlsx(out / f, projet):
            ajout("État de paiement des enquêteurs (interne)", f)
    if cle == "collecte" and collecte.chemin_donnees(projet).exists():
        f = store.nom_fichier(projet, "Donnees_Collecte", v, "csv")
        shutil.copy(collecte.chemin_donnees(projet), out / f)
        ajout("Base des soumissions (CSV)", f)
        f = store.nom_fichier(projet, "Base_Apuree", v, "xlsx")
        try:
            if apurement.xlsx(out / f, projet):
                ajout("Base apurée, journal des corrections et recodages (Excel)", f)
        except Exception:  # fichier de traçabilité : son échec ne bloque pas la collecte
            logging.exception("Base apurée")
    e["fichiers"] = fichiers
    nettoyer_livrables(projet)
    return fichiers


def redessiner_graphiques(projet):
    """Redessine les graphiques du rapport depuis l'analyse enregistrée (rien n'est modifié dans l'étude)."""
    if _data(projet, "rapport"):
        rapport.construire_docs(projet, _data(projet, "rapport"), _data(projet, "echantillonnage"))


def restaurer_fichier(projet, nom):
    """Reconstruit un livrable listé dans l'étude mais absent du disque (version en ligne alimentée par la seule fiche,
    fichier effacé) : mêmes données, même version, mêmes rédactions. Renvoie son chemin, ou lève ErreurChaine."""
    out = store.dossier(projet["slug"]) / "livrables"
    listes = [f["fichier"] for c in CLES for f in projet["etapes"][c].get("fichiers") or []]
    listes += [f["fichier"] for f in (projet.get("restitution") or {}).get("fichiers") or []]
    if nom not in listes:
        # lien d'une page restée ouverte, d'une version précédente : le même document dans sa version listée
        sans_version = lambda n: re.sub(r"_v\d+(?=\.\w+$)", "", n)  # noqa: E731
        nom = next((n for n in listes if sans_version(n) == sans_version(nom)), nom)
        if (out / nom).exists():
            return out / nom
    cle = next((c for c in CLES if any(f["fichier"] == nom for f in projet["etapes"][c].get("fichiers") or [])), None)
    res = projet.get("restitution") or {}
    liste = (projet["etapes"][cle].get("fichiers") if cle else res.get("fichiers")) or []
    libelle = next((f["nom"] for f in liste if f["fichier"] == nom), None)
    if cle == "rapport":
        redessiner_graphiques(projet)  # les graphiques se redessinent depuis l'analyse ; le texte reste celui de l'étude
    if cle:
        exporter(projet, cle)
    elif any(f["fichier"] == nom for f in res.get("fichiers") or []):
        from . import restitution
        date = res.get("date")
        restitution.generer(projet)
        projet["restitution"]["date"] = date  # même production : la date d'origine est gardée
    else:
        raise ErreurChaine(_motif_absent(projet, nom, "Ce fichier ne fait plus partie des documents de l'étude : rechargez la page."))
    store.sauver(projet)
    if not (out / nom).exists():
        # liste enregistrée en retard d'une version (étape rouverte) : le même document, dans sa version actuelle
        liste = (projet["etapes"][cle].get("fichiers") if cle else (projet.get("restitution") or {}).get("fichiers")) or []
        actuel = next((f["fichier"] for f in liste if f["nom"] == libelle), None)
        if actuel and (out / actuel).exists():
            return out / actuel
        # document renommé (questionnaire unique : l'ancienne « version terrain » est devenue « Questionnaire »)
        for ancien, nouveau in RENOMMES.items():
            if ancien in nom and (out / nom.replace(ancien, nouveau)).exists():
                return out / nom.replace(ancien, nouveau)
        raise ErreurChaine(_motif_absent(projet, nom, "Ce fichier n'a pas pu être reproduit : régénérez l'étape pour le refaire."))
    return out / nom


def _motif_absent(projet, nom, defaut):
    """Pourquoi un livrable ne peut pas être reproduit ici, en clair."""
    if "_DocumentOrigine" in nom:
        return ("C'est le document d'origine importé au lancement de l'étude : il est resté sur le PC et n'a pas été envoyé "
                "dans la version en ligne. Téléchargez-le depuis la plateforme sur le PC.")
    if any(code in nom for code in ("_Donnees_Collecte", "_Base_Apuree", "_Etat_Paiement")) \
            and not collecte.chemin_donnees(projet).exists():
        return ("Ce fichier est tiré des réponses de la collecte, qui ne sont pas encore présentes ici : "
                "synchronisez les sources dans Collecte › Données, puis réessayez.")
    return defaut


def nettoyer_livrables(projet):
    """Retire de livrables/ les fichiers générés qui ne sont plus d'actualité (ancien thème, ancienne version).
    Les versions validées restent archivées dans versions/ ; seuls les fichiers produits par la plateforme sont visés."""
    out = store.dossier(projet["slug"]) / "livrables"
    courants = {f["fichier"] for c in CLES for f in projet["etapes"][c].get("fichiers") or []}
    courants |= {f["fichier"] for f in (projet.get("restitution") or {}).get("fichiers") or []}
    for f in out.glob("*"):
        genere = f.name.startswith("Barometre_") or (f.name.startswith("baro_") and f.suffix == ".xlsx") or f.name == formulaires.FICHIER_ENQUETEURS
        actuel = f.name in courants or (f.suffix == ".pdf" and f.with_suffix(".docx").name in courants)
        if f.is_file() and genere and not actuel:
            try:
                f.unlink()
            except OSError:
                pass  # fichier ouvert dans Word : il partira au prochain export


def _apres_maj(projet, cle, nouveaux_docs=True):
    e = projet["etapes"][cle]
    if nouveaux_docs:
        e["docs"] = fusionner(construire_docs(projet, cle), e.get("docs"))
    e["data"] = propre(e["data"])
    e["maj"] = store.maintenant()
    exporter(projet, cle)
    store.sauver(projet)


# ------------------------------------------------------------------ actions
def generer(projet, cle):
    _exiger_valide(projet, cle)
    e = projet["etapes"][cle]
    if e["statut"] == "valide":
        raise ErreurChaine("Étape validée : rouvrez-la pour la régénérer.")
    prec = e.get("data") or {}
    if cle == "questionnaire":
        _archiver_testee(projet)
    if cle == "cadrage":
        if prec:
            # la cible a pu changer dans la fiche : on garde le niveau déjà choisi pour chaque profil
            # (et son poids dans l'échantillon)
            if not (prec.get("xlsform") and prec.get("profils")):  # formulaire fourni : les profils restent ceux du script
                niveaux = {pr["code"]: pr["niveau"] for pr in prec.get("profils", [])}
                poids = {pr["code"]: pr["poids"] for pr in prec.get("profils", []) if "poids" in pr}
                prec["profils"] = [{**pr, "niveau": niveaux.get(pr["code"], pr["niveau"]), **({"poids": poids[pr["code"]]} if pr["code"] in poids else {})}
                                   for pr in profils_depuis_cible(projet["fiche"]["cible"])]
            prec, nouveau_domaine = cadrage.actualiser(projet, prec)
            if nouveau_domaine:
                store.journaliser(projet, f"Nouveau thème : indicateurs du domaine « {prec['domaine']} » proposés à la place des précédents.")
            prec["points_a_valider"] = cadrage.generer_points(projet["fiche"])
            e["data"] = cadrage.normaliser(prec)
        else:
            e["data"] = cadrage.generer(projet)
        if _poids_de_la_note(projet, e["data"].get("profils")):
            e["data"] = cadrage.normaliser(e["data"])
        # fourchette figée à la génération : c'est la référence annoncée au dirigeant
        e["data"]["estimation"] = budget.estimer_projet(projet)
    elif cle == "questionnaire":
        e["data"] = questionnaire.generer(projet, _data(projet, "cadrage"), prec)
    elif cle == "echantillonnage":
        e["data"] = echantillonnage.generer(projet, _data(projet, "questionnaire"), prec)
    elif cle == "methodologie":
        e["data"] = methodologie.generer(projet, prec)
    elif cle == "collecte":
        e["data"] = collecte.generer(projet, prec)
        e["data"]["stats"] = collecte.tableau_de_bord(projet, _data(projet, "questionnaire"), _data(projet, "echantillonnage"))
    elif cle == "suivi":
        e["data"] = suivi.generer(projet, prec)
    elif cle == "rapport":
        e["data"] = rapport.generer(projet, _data(projet, "cadrage"), _data(projet, "questionnaire"), _data(projet, "echantillonnage"), prec)
    e["version"] = e["version"] or 1
    e["statut"] = "brouillon"
    store.journaliser(projet, f"« {LIBELLES[cle]} » : version {e['version']} générée.")
    _apres_maj(projet, cle)
    return projet


def regenerer_texte(projet, cle):
    """Repart de zéro pour l'étape (abandonne les rédactions manuelles)."""
    e = projet["etapes"][cle]
    if e["statut"] == "valide":
        raise ErreurChaine("Étape validée : rouvrez-la d'abord.")
    e["docs"] = {}
    if cle == "cadrage":
        e["data"] = {}
    return generer(projet, cle)


def _editable(projet, cle):
    s = statut(projet, cle)
    if s == "valide":
        raise ErreurChaine("Étape validée : rouvrez-la pour la modifier.")
    if s in ("verrouille", "a_generer"):
        raise ErreurChaine("Générez d'abord cette étape.")


def _archiver_testee(projet):
    if pretest.archiver_version_testee(projet):
        store.journaliser(projet, f"Pré-test : questionnaire testé archivé (version {projet['pretest']['version_testee']['version']}) avant correction.")


def collecte_commencee(projet):
    """Vraies réponses reçues ; des données de test se régénèrent et ne bloquent rien."""
    if str((_data(projet, "collecte") or {}).get("source") or "").startswith("Données de test"):
        return False
    df = collecte.lire(projet, apurer=False)
    return df is not None and not df.empty


def maj_data(projet, cle, maj):
    _editable(projet, cle)
    e = projet["etapes"][cle]
    d = e["data"]
    if cle == "cadrage":
        for k in ("indicateurs", "profils"):
            if k in maj:
                d[k] = maj[k]
        e["data"] = cadrage.normaliser(d)
    elif cle == "questionnaire":
        avant = list(d.get("questions_plates") or [])
        empreinte_avant = pretest.empreinte(avant)
        consentement_avant = d.get("consentement")
        var_avant = {q["id"]: q["var"] for q in avant}
        renommees, changements = {}, []
        if "sections" in maj:
            d["sections"] = maj["sections"]
            renommees, changements = questionnaire.synchroniser_cadrage(d, _data(projet, "cadrage"), avant)
        if "consentement" in maj:
            d["consentement_modifie"] = maj["consentement"]
        try:
            e["data"] = questionnaire.normaliser(projet, d)
        except ValueError as err:
            raise ErreurChaine(str(err))
        var_apres = {q["id"]: q["var"] for q in e["data"]["questions_plates"]}
        # les réponses reçues sont rangées par variable : une variable qui change les ferait glisser sous une autre question
        if collecte_commencee(projet):
            deplacees = [q["num"] for q in e["data"]["questions_plates"] if q["id"] in var_avant and var_avant[q["id"]] != q["var"]]
            if deplacees:
                raise ErreurChaine(f"La collecte a commencé : ces questions changeraient de variable et les réponses reçues seraient mal rangées ({', '.join(deplacees[:6])}"
                                   f"{'…' if len(deplacees) > 6 else ''}). Ajoutez plutôt les nouvelles questions en fin de section, sans déplacer ni retirer les autres.")
            collecte.accepter_ajouts(projet, avant, e["data"])
        # première correction après le pré-test : les fichiers en place sont ceux qui ont été testés
        if pretest.empreinte(e["data"]["questions_plates"]) != empreinte_avant or e["data"].get("consentement") != consentement_avant:
            _archiver_testee(projet)
        # le pré-test note ses problèmes par variable : ils restent rattachés à la bonne question
        correspondance = {var_avant[i]: var_apres.get(renommees.get(i, i), "") for i in var_avant}
        for pb in (projet.get("pretest") or {}).get("problemes") or []:
            if pb.get("var"):
                pb["var"] = correspondance.get(pb["var"], pb["var"])
        if changements:
            cadrage.normaliser(_data(projet, "cadrage"))
            store.journaliser(projet, "Questionnaire modifié, note de cadrage ajustée : " + " ; ".join(changements) + ".")
            _apres_maj(projet, "cadrage")
    elif cle == "echantillonnage":
        for k in ("params", "recrutement"):
            if k in maj:
                d[k] = maj[k]
        e["data"] = echantillonnage.normaliser(projet, _data(projet, "questionnaire"), d)
    elif cle == "methodologie":
        d.update({k: v for k, v in maj.items() if k in ("logiciel", "limites")})
    elif cle == "collecte":
        if "controle_qualite" in maj:
            d["controle_qualite"] = bool(maj["controle_qualite"])
            d["stats"] = collecte.tableau_de_bord(projet, _data(projet, "questionnaire"), _data(projet, "echantillonnage"))
    elif cle == "suivi":
        d.update({k: v for k, v in maj.items() if k in ("observations", "recommandations", "depenses", "contrats")})
    elif cle == "rapport":
        d.update({k: v for k, v in maj.items() if k in ("titre", "sous_titre")})
    _marquer_aval(projet, cle)
    _apres_maj(projet, cle)
    return projet


def maj_doc(projet, cle, nom, modele):
    _editable(projet, cle)
    e = projet["etapes"][cle]
    ancien = e["docs"].get(nom, {})
    anciens = {s["id"]: s for s in ancien.get("sections", [])}
    for s in modele.get("sections", []):
        a = anciens.get(s["id"])
        if a is not None and s.get("source") != "auto" and (s.get("blocs") != a.get("blocs") or s.get("titre") != a.get("titre")):
            s["manuel"] = True
    if any(modele.get(k) != ancien.get(k) for k in ("titre", "sous_titre", "surtitre")):
        modele["entete_manuel"] = True
    e["docs"][nom] = modele
    store.journaliser(projet, f"« {LIBELLES[cle]} » : document modifié.")
    _apres_maj(projet, cle, nouveaux_docs=False)
    return projet


def _exporter_et_archiver(projet, cle):
    e = projet["etapes"][cle]
    exporter(projet, cle)
    archive = store.dossier(projet["slug"]) / "versions" / f"{cle}_v{e['version']}"
    archive.mkdir(parents=True, exist_ok=True)
    for f in e["fichiers"]:
        src = store.dossier(projet["slug"]) / "livrables" / f["fichier"]
        if src.exists():
            shutil.copy(src, archive / f["fichier"])


def pretest_concluant(projet):
    """Rien à corriger : le questionnaire en place devient le final, déjà validé ou non, sans nouvelle version."""
    if projet["etapes"]["questionnaire"]["statut"] != "valide":
        return valider(projet, "questionnaire")
    pretest.marquer_final(projet, True)
    _exporter_et_archiver(projet, "questionnaire")
    store.journaliser(projet, f"Questionnaire version {projet['etapes']['questionnaire']['version']} confirmé comme final après le pré-test.")
    store.sauver(projet)
    return projet


def valider(projet, cle):
    s = statut(projet, cle)
    if s == "valide":
        return projet
    if s == "obsolete":
        raise ErreurChaine("Une étape en amont a changé : régénérez cette étape avant de la valider.")
    if s != "brouillon":
        raise ErreurChaine("Rien à valider pour l'instant.")
    _exiger_valide(projet, cle)
    e = projet["etapes"][cle]
    if cle == "questionnaire":
        pretest.marquer_final(projet, True)
    _exporter_et_archiver(projet, cle)
    e["statut"] = "valide"
    e["valide_le"] = store.maintenant()
    store.journaliser(projet, f"« {LIBELLES[cle]} » : version {e['version']} validée et archivée.")
    store.sauver(projet)
    return projet


def rouvrir(projet, cle):
    e = projet["etapes"][cle]
    if e["statut"] != "valide":
        return projet
    if cle == "questionnaire":
        _archiver_testee(projet)
        pretest.marquer_final(projet, False)
    e["statut"] = "brouillon"
    e["version"] += 1
    _marquer_aval(projet, cle)
    store.journaliser(projet, f"« {LIBELLES[cle]} » : rouverte pour correction (version {e['version']}). Les étapes suivantes sont à mettre à jour.")
    _apres_maj(projet, cle, nouveaux_docs=False)
    return projet


def marquer_rapport(projet):
    """Base finale figée ou défigée : le rapport déjà produit est à refaire sur la nouvelle base."""
    e = projet["etapes"]["rapport"]
    if e["statut"] in ("valide", "brouillon"):
        if e["statut"] == "valide":
            e["version"] += 1
        e["statut"] = "obsolete"


def _marquer_aval(projet, cle):
    for c in suivantes(cle):
        e = projet["etapes"][c]
        if e["statut"] in ("valide", "brouillon"):
            if e["statut"] == "valide":
                e["version"] += 1
            e["statut"] = "obsolete"


def _poids_de_la_note(projet, profils):
    """Profils encore à parts égales : poids repris des effectifs par profil de la note de cadrage fournie."""
    if not profils or any("poids" in pr for pr in profils):
        return 0
    from . import importation
    note = store.dossier(projet["slug"]) / "sources" / "note_origine.docx"
    eff = importation.effectifs_note(note) if note.exists() else []
    n = importation.poser_poids_profils(profils, eff) if eff else 0
    if n:
        store.journaliser(projet, "Répartition par profil reprise de la note : " + ", ".join(f"{lab} {v}" for lab, v in eff) + ".")
    return n


def importer_xlsform(projet, chemin, nom_fichier=""):
    """Formulaire XLSForm fourni (conçu dans Kobo) comme source du questionnaire : indicateurs et profils repris du
    script (codes d'origine), cadrage revalidé, questionnaire régénéré à partir du script."""
    from . import xlsform_source as X
    source = X.lire(chemin)
    if not X.questions(source):
        raise ErreurChaine("Aucune question reconnue dans ce formulaire XLSForm.")
    if statut(projet, "cadrage") == "valide":
        rouvrir(projet, "cadrage")
    elif statut(projet, "cadrage") in ("a_generer", "obsolete"):
        generer(projet, "cadrage")
    d = projet["etapes"]["cadrage"]["data"]
    d["indicateurs"] = X.indicateurs(source)
    profils_xls = X.profils(source, d.get("profils"))
    if profils_xls:
        d["profils"] = profils_xls
    _poids_de_la_note(projet, d.get("profils"))
    d.update(xlsform=source, domaine="Importé", redaction="importee", theme_ref=[projet["fiche"]["theme"], projet["fiche"]["objectif"]])
    sources = store.dossier(projet["slug"]) / "sources"
    sources.mkdir(parents=True, exist_ok=True)
    shutil.copy(chemin, sources / "questionnaire_xlsform_origine.xlsx")
    d.setdefault("sources", {})["questionnaire"] = "questionnaire_xlsform_origine.xlsx"  # « document d'origine » = le script
    projet["etapes"]["cadrage"]["data"] = cadrage.normaliser(d)
    titre = (source.get("settings") or {}).get("form_title") or nom_fichier or "formulaire XLSForm"
    store.journaliser(projet, f"Questionnaire repris du formulaire « {titre} » ({len(X.questions(source))} questions, {len(d['indicateurs'])} indicateurs).")
    _apres_maj(projet, "cadrage")
    valider(projet, "cadrage")
    q = projet["etapes"]["questionnaire"]
    if q["statut"] == "valide":
        rouvrir(projet, "questionnaire")
    projet["etapes"]["questionnaire"] = dict(store.etape_vide(), version=q.get("version") or 0)
    store.sauver(projet)
    projet = generer(projet, "questionnaire")
    if collecte.relire_sources_formulaire(projet):  # réponses déjà reçues relues avec les codes du formulaire
        store.journaliser(projet, "Réponses QuestionPro déjà reçues relues avec les codes du formulaire.")
        store.sauver(projet)
    return projet


def maj_fiche(projet, fiche):
    projet["fiche"] = store.nettoyer_fiche({**projet["fiche"], **fiche})
    for c in CLES:
        e = projet["etapes"][c]
        if e["statut"] in ("valide", "brouillon"):
            if e["statut"] == "valide":
                e["version"] += 1
            e["statut"] = "obsolete"
    store.journaliser(projet, "Fiche d'entrée modifiée : les documents existants sont à mettre à jour.")
    store.sauver(projet)
    return projet


def maj_prix_questionnaire(projet, prix):
    """Prix unitaire par questionnaire saisi dans les scénarios (étape Fiche). Il refait la fourchette de coût du
    cadrage et, si le plan de collecte existe, la rémunération par questionnaire de son budget (scénario probable)."""
    propres = {}
    for k in ("bas", "central", "haut", "dotation"):
        v = str((prix or {}).get(k, "")).replace(" ", "").replace("\u202f", "").replace(",", ".").strip()
        if v:
            try:
                propres[k] = max(0, round(float(v)))
            except ValueError:
                raise ValueError("Le prix par questionnaire doit être un nombre (en FCFA).")
    if propres == (projet.get("prix_questionnaire") or {}):
        return projet
    projet["prix_questionnaire"] = propres
    change = []
    if projet["etapes"]["cadrage"].get("data") and projet["etapes"]["cadrage"]["statut"] in ("valide", "brouillon"):
        e = projet["etapes"]["cadrage"]
        if e["statut"] == "valide":
            e["version"] += 1
        e["statut"] = "obsolete"
        change.append("note de cadrage")
    ech = projet["etapes"]["echantillonnage"]
    params = (ech.get("data") or {}).get("params")
    if params:
        for c in params.get("couts") or []:
            if c.get("cle") == "remu_questionnaire" and any(k in propres for k in ("bas", "central", "haut")):
                c["valeur"] = budget.prix_questionnaire(propres, "central")
            elif c.get("cle") == "dotation_questionnaire" and "dotation" in propres:
                c["valeur"] = propres["dotation"]
        if ech["statut"] in ("valide", "brouillon"):
            if ech["statut"] == "valide":
                ech["version"] += 1
            ech["statut"] = "obsolete"
        change.append("budget de collecte")
    fc = lambda x: f"{x:,.0f} FCFA".replace(",", " ")  # noqa: E731
    texte = " ; ".join([f"{n} {fc(propres[k])}" for k, n in (("bas", "favorable"), ("central", "probable"), ("haut", "difficile")) if k in propres]
                       + ([f"dotation {fc(propres['dotation'])}"] if "dotation" in propres else [])) or "montants de la grille"
    store.journaliser(projet, f"Montants par questionnaire des scénarios : {texte}." + (f" À mettre à jour : {', '.join(change)}." if change else ""))
    store.sauver(projet)
    return projet


def rafraichir_collecte(projet):
    e = projet["etapes"]["collecte"]
    avant = e["data"].get("stats")
    e["data"]["stats"] = propre(collecte.tableau_de_bord(projet, _data(projet, "questionnaire"), _data(projet, "echantillonnage")))
    e["maj"] = store.maintenant()
    # l'horodatage du calcul change à chaque passage : seuls les chiffres comptent
    sans_heure = lambda st: {k: v for k, v in (st or {}).items() if k != "maj"}
    change = sans_heure(e["data"]["stats"]) != sans_heure(avant)
    if e["statut"] == "valide" and change:
        _marquer_aval(projet, "collecte")
        # la note de suivi déjà produite suit la collecte d'elle-même (rédactions manuelles conservées) ;
        # une version validée reste archivée, la nouvelle repart en brouillon
        s = projet["etapes"]["suivi"]
        if s.get("data") and s["statut"] in ("brouillon", "obsolete"):
            s["statut"] = "brouillon"
            s["version"] = s["version"] or 1
            _apres_maj(projet, "suivi")
    exporter(projet, "collecte")
    store.sauver(projet)
    return e["data"]["stats"]


# ------------------------------------------------------------------ PDF
def vers_pdf(chemin_docx):
    """Convertit un .docx en PDF avec Microsoft Word (ou LibreOffice s'il est installé)."""
    src = Path(chemin_docx).resolve()
    pdf = src.with_suffix(".pdf")
    if pdf.exists() and pdf.stat().st_mtime >= src.stat().st_mtime:
        return pdf
    script = (
        "$ErrorActionPreference='Stop';"
        "$w=New-Object -ComObject Word.Application;$w.Visible=$false;$w.DisplayAlerts=0;"
        f"try{{$d=$w.Documents.Open('{src}',$false,$true);$d.Fields.Update()|Out-Null;"
        "foreach($t in $d.TablesOfContents){$t.Update()};"
        f"$d.SaveAs([ref]'{pdf}',[ref]17);$d.Close([ref]0)}}finally{{$w.Quit()}}"
    )
    try:
        subprocess.run(["powershell", "-NoProfile", "-NonInteractive", "-Command", script], check=True,
                       capture_output=True, timeout=180)
    except (subprocess.SubprocessError, FileNotFoundError):
        soffice = shutil.which("soffice") or shutil.which("libreoffice")
        if not soffice:
            raise ErreurChaine("Export PDF impossible : Microsoft Word ou LibreOffice est requis.")
        subprocess.run([soffice, "--headless", "--convert-to", "pdf", "--outdir", str(src.parent), str(src)], check=True, timeout=180)
    if not pdf.exists():
        raise ErreurChaine("La conversion PDF a échoué.")
    return pdf


def pdf_sans_word(projet, chemin_docx):
    """PDF produit en Python à partir du modèle du document (même contenu que le Word), là où Word est absent."""
    from . import pdf
    nom = Path(chemin_docx).name
    cle, doc = next(((c, f.get("doc")) for c in CLES for f in projet["etapes"][c].get("fichiers") or [] if f["fichier"] == nom), (None, None))
    modele = (projet["etapes"][cle].get("docs") or {}).get(doc) if cle and doc else None
    if not modele:  # document terrain ou document d'origine : repris depuis le fichier Word lui-même
        return pdf.docx_vers_pdf(chemin_docx, Path(chemin_docx).with_suffix(".pdf"), projet['fiche']['theme'])
    if cle == "rapport":
        redessiner_graphiques(projet)  # graphiques absents ici (version en ligne) : redessinés depuis l'analyse
    return pdf.modele_vers_pdf(modele, Path(chemin_docx).with_suffix(".pdf"))


# ------------------------------------------------------------------ clôture
def chemin_archive(projet):
    return store.dossier(projet["slug"]) / "archive" / store.nom_fichier(projet, "Dossier_complet", 1, "zip").replace("_v1.zip", ".zip")


def historique_texte(projet, archives=()):
    """Historique de l'archive : la liste des fichiers générés, étape par étape, puis les versions validées archivées."""
    f = projet["fiche"]
    lignes = [f"Historique des fichiers générés — {f['theme']}", f"Archive constituée le {store.maintenant().replace('T', ' à ')}", ""]
    for cle in CLES:
        e = projet["etapes"][cle]
        if not e.get("fichiers"):
            continue
        lignes.append(f"{LIBELLES[cle].upper()} (version {e.get('version') or 1}"
                      + (f", validée le {e['valide_le'].replace('T', ' à ')}" if e.get("valide_le") else "") + ")")
        lignes += [f"  - {x['fichier']}  ({x['nom']})" for x in e["fichiers"]]
        lignes.append("")
    res = projet.get("restitution")
    if res and res.get("fichiers"):
        lignes.append(f"RESTITUTION (d'après le rapport v{res.get('rapport_version')}, produite le {res['date'].replace('T', ' à ')})")
        lignes += [f"  - {x['fichier']}  ({x['nom']})" for x in res["fichiers"]]
        lignes.append("")
    lignes += ["PILOTAGE (dossier 4_Pilotage)", "  - Déroulement de l'étude présenté au dirigeant (Word, PowerPoint)"]
    if (projet.get("pretest") or {}).get("entretiens"):
        lignes.append("  - Rapport de pré-test du questionnaire (Word)")
    lignes.append("")
    if archives:
        lignes.append("VERSIONS VALIDÉES ARCHIVÉES")
        lignes += [f"  - {a}" for a in archives]
    return "\n".join(lignes) + "\n"


def plan_archive(projet):
    """Contenu de l'archive sans la fabriquer : chaque fichier avec son chemin dans le ZIP et l'adresse où le prendre.
    Sert à la version en ligne, où le navigateur assemble lui-même le ZIP (Vercel refuse toute réponse de plus de 4,5 Mo)."""
    racine = store.dossier(projet["slug"])
    base = f"/api/projets/{projet['slug']}"
    fichiers, vus = [], set()
    # livrables : ceux de l'étude, même absents du disque (ils sont alors reproduits au téléchargement)
    listes = [f["fichier"] for c in CLES for f in projet["etapes"][c].get("fichiers") or []]
    listes += [f["fichier"] for f in (projet.get("restitution") or {}).get("fichiers") or []]
    sur_disque = [f.name for f in sorted((racine / "livrables").glob("*")) if f.is_file() and f.suffix != ".pdf"] if (racine / "livrables").exists() else []
    for nom in listes + sur_disque:
        if nom not in vus and not any(r in nom for r in RETIRES):
            vus.add(nom)
            fichiers.append({"zip": f"1_Livrables/{nom}", "url": f"{base}/fichiers/{nom}"})
    for dossier_src, dossier_zip in (("versions", "2_Versions_validees"), ("donnees", "3_Donnees")):
        src = racine / dossier_src
        for f in sorted(src.rglob("*")) if src.exists() else []:
            if f.is_file() and not (dossier_src == "donnees" and f.suffix != ".csv"):
                rel = f.relative_to(racine).as_posix()
                fichiers.append({"zip": f"{dossier_zip}/{f.relative_to(src).as_posix()}", "url": f"{base}/archive/fichier/{rel}"})
    nom = lambda code, ext: store.nom_fichier(projet, code, 1, ext).replace("_v1.", ".")  # noqa: E731
    pilotage = [(nom("Deroulement_Etude", "docx"), "deroulement/docx"), (nom("Deroulement_Etude", "pptx"), "deroulement/pptx")]
    if (projet.get("pretest") or {}).get("entretiens"):
        pilotage.append((nom("Rapport_Pretest", "docx"), "pretest/docx"))
    fichiers += [{"zip": f"4_Pilotage/{n}", "url": f"{base}/{u}"} for n, u in pilotage]
    archives = sorted(x["zip"] for x in fichiers if x["zip"].startswith("2_Versions_validees/"))
    return {"nom": chemin_archive(projet).name, "fichiers": fichiers, "historique": historique_texte(projet, archives)}


def boucler(projet):
    """Clôt l'étude : tous les fichiers (livrables, versions validées, données) et l'historique dans une archive ZIP."""
    import zipfile
    from .config import EN_LIGNE
    if EN_LIGNE:
        # en ligne, le ZIP est assemblé par le navigateur au téléchargement (voir plan_archive) : rien à fabriquer ici
        nb = len(plan_archive(projet)["fichiers"]) + 1
        projet["cloture"] = {"date": store.maintenant(), "fichier": chemin_archive(projet).name, "taille": None, "nb": nb, "navigateur": True}
        store.journaliser(projet, f"Étude bouclée : archive {chemin_archive(projet).name} ({nb} fichiers), assemblée au téléchargement.")
        store.sauver(projet)
        return projet
    racine = store.dossier(projet["slug"])
    zf_chemin = chemin_archive(projet)
    zf_chemin.parent.mkdir(parents=True, exist_ok=True)
    rubriques = [("livrables", "1_Livrables"), ("versions", "2_Versions_validees"), ("donnees", "3_Donnees")]
    nb = 0
    with zipfile.ZipFile(zf_chemin, "w", zipfile.ZIP_DEFLATED) as z:
        for dossier_src, dossier_zip in rubriques:
            src = racine / dossier_src
            for f in sorted(src.rglob("*")) if src.exists() else []:
                # données : seule la base des soumissions ; les fichiers techniques (empreinte, réponses brutes) restent sur le poste
                if f.is_file() and not (dossier_src == "donnees" and f.suffix != ".csv"):
                    z.write(f, f"{dossier_zip}/{f.relative_to(src).as_posix()}")
                    nb += 1
        # pilotage : documents produits à la demande (déroulement présenté au dirigeant, pré-test)
        import tempfile
        from . import deroulement
        with tempfile.TemporaryDirectory() as tmp:
            nom = lambda code, ext: store.nom_fichier(projet, code, 1, ext).replace("_v1.", ".")  # noqa: E731
            pilotage = [(nom("Deroulement_Etude", ext), fn) for ext, fn in (("docx", deroulement.docx), ("pptx", deroulement.pptx))]
            if (projet.get("pretest") or {}).get("entretiens"):
                pilotage.append((nom("Rapport_Pretest", "docx"), pretest.docx))
            for nom_f, fn in pilotage:
                try:
                    fn(Path(tmp) / nom_f, projet)
                except Exception:  # un document de pilotage manquant ne doit pas empêcher l'archivage
                    logging.exception("Archive : %s", nom_f)
                    continue
                z.write(Path(tmp) / nom_f, f"4_Pilotage/{nom_f}")
                nb += 1
        archives = sorted(n for n in z.namelist() if n.startswith("2_Versions_validees/"))
        z.writestr("Historique.txt", historique_texte(projet, archives))
        nb += 1
    projet["cloture"] = {"date": store.maintenant(), "fichier": zf_chemin.name, "taille": zf_chemin.stat().st_size, "nb": nb}
    store.journaliser(projet, f"Étude bouclée : archive {zf_chemin.name} ({nb} fichiers).")
    store.sauver(projet)
    return projet


# ------------------------------------------------------------------ tableau de bord (page d'accueil)
def tableau_de_bord():
    """Vue d'ensemble des études pour la page d'accueil : chiffres clés, collectes en cours, points à traiter,
    activité récente. Calculée à partir des fiches, sans régénérer aucun document."""
    etudes, collectes, alertes, activite = [], [], [], []
    for resume in store.lister():
        try:
            p = store.charger(resume["slug"])
        except Exception:  # fiche illisible : l'étude est ignorée ici, elle reste visible dans Mes études
            continue
        slug, theme = p["slug"], p["fiche"]["theme"]
        statuts = {c: statut(p, c) for c in CLES}
        courante = next((c for c in CLES if statuts[c] != "valide"), None)
        # terminée : bouclée et toutes les étapes validées (une étude bouclée puis rouverte reste suivie)
        bouclee = bool(p.get("cloture")) and all(s == "valide" for s in statuts.values())
        etudes.append({"slug": slug, "theme": theme, "valides": sum(s == "valide" for s in statuts.values()), "total": len(CLES),
                       "courante": courante if not bouclee else None, "statut_courante": statuts.get(courante) if courante else None,
                       "bouclee": bouclee, "maj": p.get("maj")})
        a_maj = [LIBELLES[c] for c in CLES if statuts[c] == "obsolete"]
        if a_maj:
            alertes.append({"slug": slug, "theme": theme, "type": "maj", "etape": next(c for c in CLES if statuts[c] == "obsolete"),
                            "message": "À mettre à jour : " + ", ".join(a_maj) + "."})
        d = _data(p, "collecte") or {}
        st = d.get("stats") or {}
        if st and not bouclee:
            erreurs = [s for s in d.get("sources") or [] if s.get("erreur")]
            collectes.append({"slug": slug, "theme": theme, "realise": st.get("realise", 0), "valides": st.get("valides", 0),
                              "objectif": st.get("objectif", 0), "prevu": st.get("prevu_a_date", 0), "jour": st.get("jour_index"),
                              "nb_jours": st.get("nb_jours"), "maj": st.get("maj"), "test": bool(d.get("test")),
                              "a_verifier": st.get("a_verifier", 0), "erreurs": len(erreurs)})
            for s in erreurs:
                alertes.append({"slug": slug, "theme": theme, "type": "source", "etape": "collecte",
                                "message": f"Source « {s['libelle']} » : {s['erreur']['message']}"})
            if not d.get("test") and st.get("prevu_a_date") and st.get("realise", 0) < 0.8 * st["prevu_a_date"]:
                alertes.append({"slug": slug, "theme": theme, "type": "retard", "etape": "collecte",
                                "message": f"Collecte en retard : {st['realise']} questionnaires réalisés pour {st['prevu_a_date']} prévus à date."})
        activite += [{"slug": slug, "theme": theme, **j} for j in (p.get("journal") or [])[:5]]
    activite.sort(key=lambda j: j["date"], reverse=True)
    return {
        "chiffres": {"etudes": len(etudes), "en_cours": sum(not e["bouclee"] and e["valides"] < e["total"] for e in etudes),
                     "en_collecte": len(collectes), "bouclees": sum(e["bouclee"] for e in etudes),
                     "valides": sum(c["valides"] for c in collectes if not c["test"]), "alertes": len(alertes)},
        "etudes": etudes, "collectes": collectes, "alertes": alertes,
        "activite": activite[:60],  # la page en garde 5, au besoin pour l'étude filtrée
    }
