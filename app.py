"""BAROMAKER (Datatym) — automatisation des baromètres.

Lancement : python app.py  puis ouvrir http://127.0.0.1:8765
"""
import hashlib
import hmac
import json
import logging
import os
import time
import re
import shutil
import tempfile
import urllib.error
import uuid
import webbrowser
from pathlib import Path
from threading import Timer

from flask import Flask, abort, jsonify, redirect, request, send_file, session

from datatym import agents, apurement, budget, deroulement, equipe, importation, llm, moteur, paiement, pretest, restitution, secteurs, store
from datatym.banque import TYPES
from datatym.config import DONNEES_DIR, EN_LIGNE, PROJETS_DIR, STATIC_DIR, charger_parametres, enregistrer_parametres
from datatym.etapes import collecte
from datatym.outils import propre

logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
app = Flask(__name__, static_folder=str(STATIC_DIR), static_url_path="/static")
app.config["MAX_CONTENT_LENGTH"] = 50 * 1024 * 1024
app.json.sort_keys = False  # garde l'ordre des documents (version terrain avant version digitale)

# ------------------------------------------------------------------ accès en ligne
# Mot de passe partagé de l'équipe (variable BAROMAKER_MOT_DE_PASSE sur Vercel). Vide en local : pas de connexion demandée.
MOT_DE_PASSE = os.environ.get("BAROMAKER_MOT_DE_PASSE", "")
_JETON = hashlib.sha256(f"baromaker:{MOT_DE_PASSE}".encode()).hexdigest()  # changer le mot de passe déconnecte tout le monde
app.secret_key = os.environ.get("BAROMAKER_SECRET") or hashlib.sha256(f"session:{MOT_DE_PASSE}".encode()).hexdigest()
app.config.update(SESSION_COOKIE_HTTPONLY=True, SESSION_COOKIE_SAMESITE="Lax", SESSION_COOKIE_SECURE=EN_LIGNE,
                  PERMANENT_SESSION_LIFETIME=30 * 24 * 3600)

PAGE_CONNEXION = """<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>BAROMAKER — connexion</title><style>
body{margin:0;min-height:100vh;display:grid;place-items:center;font-family:system-ui,-apple-system,"Segoe UI",sans-serif;
background:linear-gradient(160deg,#0b1a3a,#19243E 55%,#0b3d6b);color:#19243E}
form{background:#fff;border-radius:16px;padding:34px 34px 28px;width:min(360px,88vw);box-shadow:0 20px 60px rgba(0,0,0,.35)}
img{height:34px;display:block;margin:0 auto 22px}h1{font-size:17px;text-align:center;margin:0 0 18px}
input{width:100%;box-sizing:border-box;padding:11px 13px;border:1px solid #d5dbe5;border-radius:9px;font-size:15px}
input:focus{outline:2px solid #0087E0;border-color:#0087E0}
button{width:100%;margin-top:14px;padding:11px;border:0;border-radius:9px;background:#0087E0;color:#fff;font-size:15px;font-weight:600;cursor:pointer}
p{color:#c0392b;font-size:13px;text-align:center;margin:12px 0 0}</style></head><body>
<form method="post" action="/connexion"><img src="/static/logo_datatym.png" alt="Datatym"><h1>BAROMAKER</h1>
<input type="password" name="mot_de_passe" placeholder="Mot de passe de l'équipe" autofocus required>
<button>Se connecter</button>{erreur}</form></body></html>"""


@app.route("/connexion", methods=["GET", "POST"])
def connexion():
    if not MOT_DE_PASSE:
        return redirect("/")
    erreur = ""
    if request.method == "POST":
        if hmac.compare_digest(request.form.get("mot_de_passe", "").encode(), MOT_DE_PASSE.encode()):
            session.permanent = True
            session["acces"] = _JETON
            return redirect("/")
        time.sleep(1.5)  # freine les essais en série
        erreur = "<p>Mot de passe incorrect.</p>"
    return PAGE_CONNEXION.replace("{erreur}", erreur)


@app.get("/deconnexion")
def deconnexion():
    session.clear()
    return redirect("/connexion")


@app.before_request
def controle_acces():
    if not MOT_DE_PASSE or request.path in ("/connexion", "/static/logo_datatym.png"):
        return None
    if session.get("acces") == _JETON:
        return None
    if request.path.startswith(("/api/", "/media/")):
        return jsonify({"erreur": "Session expirée : reconnectez-vous."}), 401
    return redirect("/connexion")


if EN_LIGNE:
    from datatym import nuage
    nuage.brancher(app)  # après le contrôle d'accès : une requête refusée ne touche pas à la base


def _projet(slug):
    p = store.charger(slug)
    if not p:
        abort(404)
    d = p["etapes"]["collecte"].get("data") or {}
    if d and "sources" not in d:
        collecte.sources(p)  # étude d'avant les sources multiples : sa source unique devient la première de la liste
        store.sauver(p)
    return p


def ok(projet):
    return jsonify(moteur.vue(projet))


PAGE_ERREUR = """<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>BAROMAKER — téléchargement impossible</title><style>
body{margin:0;min-height:100vh;display:grid;place-items:center;font-family:system-ui,-apple-system,"Segoe UI",sans-serif;background:#f3f6fa;color:#19243E}
div{background:#fff;border-radius:14px;padding:28px 30px;width:min(520px,88vw);box-shadow:0 10px 40px rgba(25,36,62,.12)}
h1{font-size:17px;margin:0 0 10px}p{font-size:14.5px;line-height:1.55;margin:0 0 18px}
a{display:inline-block;padding:9px 16px;border-radius:9px;background:#0087E0;color:#fff;text-decoration:none;font-weight:600;font-size:14px}
</style></head><body><div><h1>Téléchargement impossible</h1><p>{message}</p><a href="javascript:history.back()">Revenir à la plateforme</a></div></body></html>"""
MESSAGES_HTTP = {404: "Fichier introuvable.", 413: "Fichier trop volumineux.", 405: "Action non autorisée."}


def _erreur(message, code):
    """Erreur en JSON pour l'interface ; en page lisible quand le navigateur l'ouvre directement (lien de téléchargement)."""
    navigation = request.headers.get("Sec-Fetch-Mode") == "navigate" or (
        "Sec-Fetch-Mode" not in request.headers and "text/html" in request.headers.get("Accept", ""))
    if navigation and request.path.startswith("/api/"):
        from html import escape
        return PAGE_ERREUR.replace("{message}", escape(message)), code, {"Content-Type": "text/html; charset=utf-8"}
    return jsonify({"erreur": message}), code


@app.errorhandler(moteur.ErreurChaine)
def erreur_chaine(e):
    return _erreur(str(e), 400)


@app.errorhandler(Exception)
def erreur(e):
    code = getattr(e, "code", 500)
    if code != 500:
        return _erreur(MESSAGES_HTTP.get(code) or getattr(e, "description", str(e)), code)
    logging.exception("Erreur serveur")
    return _erreur(f"Erreur interne : {e}", 500)


# Vercel refuse toute réponse de plus de 4,5 Mo : on le dit clairement plutôt que de laisser le téléchargement échouer
LIMITE_EN_LIGNE = int(4.5 * 1024 * 1024)


def _envoyer(chemin, **kw):
    if EN_LIGNE and chemin.stat().st_size > LIMITE_EN_LIGNE:
        raise moteur.ErreurChaine(f"« {chemin.name} » pèse {chemin.stat().st_size / 1e6:.1f} Mo : la version en ligne ne peut pas "
                                  "envoyer plus de 4,5 Mo. Téléchargez-le depuis la plateforme sur le PC.")
    kw.setdefault("download_name", chemin.name)
    kw.setdefault("as_attachment", True)
    return send_file(chemin, **kw)


@app.get("/")
def accueil():
    """Page unique ; chaque script et feuille de style porte sa date de modification, pour que le navigateur
    recharge un fichier mis à jour au lieu de garder l'ancien en cache."""
    html = (STATIC_DIR / "index.html").read_text(encoding="utf-8")

    def versionner(m):
        chemin = STATIC_DIR / m.group(2)
        return f'{m.group(1)}/static/{m.group(2)}?v={int(chemin.stat().st_mtime)}"' if chemin.exists() else m.group(0)
    html = re.sub(r'((?:src|href)=")/static/([^"?]+\.(?:js|css))"', versionner, html)
    reponse = app.response_class(html, mimetype="text/html")
    reponse.headers["Cache-Control"] = "no-cache"
    return reponse


# ------------------------------------------------------------------ tableau de bord (accueil)
@app.get("/api/tableau-de-bord")
def tableau_de_bord():
    return jsonify(moteur.tableau_de_bord())


# ------------------------------------------------------------------ projets
@app.get("/api/projets")
def lister():
    return jsonify(store.lister())


@app.post("/api/projets")
def creer():
    fiche = store.nettoyer_fiche(request.get_json(force=True))
    manquants = store.erreurs_fiche(fiche)
    if manquants:
        return jsonify({"erreur": "Champs obligatoires manquants : " + ", ".join(manquants)}), 400
    return ok(store.creer(fiche))


@app.get("/api/projets/<slug>")
def detail(slug):
    return ok(_projet(slug))


@app.put("/api/projets/<slug>/fiche")
def maj_fiche(slug):
    p = _projet(slug)
    fiche = store.nettoyer_fiche({**p["fiche"], **request.get_json(force=True)})
    manquants = store.erreurs_fiche(fiche)
    if manquants:
        return jsonify({"erreur": "Champs obligatoires manquants : " + ", ".join(manquants)}), 400
    return ok(moteur.maj_fiche(p, fiche))


@app.put("/api/projets/<slug>/prix_questionnaire")
def maj_prix_questionnaire(slug):
    """Prix unitaire par questionnaire des trois scénarios ; vide = prix des Paramètres."""
    try:
        return ok(moteur.maj_prix_questionnaire(_projet(slug), request.get_json(force=True)))
    except ValueError as exc:
        return jsonify({"erreur": str(exc)}), 400


@app.delete("/api/projets/<slug>")
def supprimer(slug):
    try:
        store.supprimer(slug)
    except OSError:
        return jsonify({"erreur": "Suppression impossible : un fichier de cette étude est ouvert (Word, Excel…) ou en cours de "
                                  "synchronisation OneDrive. Fermez-le, puis réessayez."}), 409
    return jsonify({"ok": True})


# ------------------------------------------------------------------ étapes
ACTIONS = {"generer": moteur.generer, "regenerer": moteur.regenerer_texte, "valider": moteur.valider, "rouvrir": moteur.rouvrir}


@app.post("/api/projets/<slug>/etapes/<cle>/<action>")
def action_etape(slug, cle, action):
    if cle not in store.CLES or action not in ACTIONS:
        abort(404)
    return ok(ACTIONS[action](_projet(slug), cle))


@app.put("/api/projets/<slug>/etapes/<cle>/data")
def maj_data(slug, cle):
    if cle not in store.CLES:
        abort(404)
    return ok(moteur.maj_data(_projet(slug), cle, request.get_json(force=True)))


@app.put("/api/projets/<slug>/etapes/<cle>/docs/<nom>")
def maj_doc(slug, cle, nom):
    if cle not in store.CLES:
        abort(404)
    return ok(moteur.maj_doc(_projet(slug), cle, nom, request.get_json(force=True)))


@app.post("/api/projets/<slug>/questionnaire/xlsform")
def importer_xlsform(slug):
    """Formulaire XLSForm (Kobo) comme source du questionnaire : noms, codes, listes par pays, conditions, calculs conservés."""
    p = _projet(slug)
    f = request.files.get("formulaire")
    if not f or not f.filename.lower().endswith((".xlsx", ".xls")):
        return jsonify({"erreur": "Choisissez un formulaire XLSForm (fichier Excel .xlsx)."}), 400
    d = IMPORTS / uuid.uuid4().hex
    d.mkdir(parents=True, exist_ok=True)
    try:
        f.save(d / "formulaire.xlsx")
        p = moteur.importer_xlsform(p, d / "formulaire.xlsx", f.filename)
    except moteur.ErreurChaine:
        raise
    except Exception as exc:
        return jsonify({"erreur": f"Lecture impossible du formulaire : {exc}"}), 400
    finally:
        shutil.rmtree(d, ignore_errors=True)
    return ok(p)


@app.post("/api/projets/<slug>/etapes/<cle>/sections")
def importer_sections(slug, cle):
    """Reprend les sections d'une note Word (cadrage ou méthodologie) : gouvernance, risques, pondération…"""
    if cle not in importation.CLES_SECTIONS:
        abort(404)
    p = _projet(slug)
    if p["etapes"][cle]["statut"] == "valide":
        return jsonify({"erreur": "Étape validée : rouvrez-la pour reprendre les sections d'une note."}), 400
    if not p["etapes"][cle].get("data"):
        return jsonify({"erreur": "Générez d'abord cette étape."}), 400
    f = request.files.get("document")
    if not f or not f.filename.lower().endswith(".docx"):
        return jsonify({"erreur": "Choisissez un document Word (.docx)."}), 400
    d = IMPORTS / uuid.uuid4().hex
    d.mkdir(parents=True, exist_ok=True)
    try:
        f.save(d / "note.docx")
        p, cles = importation.importer_sections(p, cle, d / "note.docx", f.filename)
    except Exception as exc:  # document illisible
        return jsonify({"erreur": f"Lecture impossible du document : {exc}"}), 400
    finally:
        shutil.rmtree(d, ignore_errors=True)
    if not cles:
        return jsonify({"erreur": "Aucune section reconnue dans ce document (intitulés de premier niveau attendus : « Gouvernance », « Pondération »…)."}), 400
    return ok(p)


# ------------------------------------------------------------------ import d'une note de cadrage (et de son questionnaire)
IMPORTS = PROJETS_DIR / ".imports"


@app.post("/api/import/analyser")
def import_analyser():
    """Lit la note (et le questionnaire s'il est joint) et renvoie une proposition d'étude à vérifier."""
    note, quest = request.files.get("note"), request.files.get("questionnaire")
    if not note or not note.filename.lower().endswith(".docx"):
        return jsonify({"erreur": "La note de cadrage doit être un document Word (.docx)."}), 400
    if quest and quest.filename and not quest.filename.lower().endswith((".docx", ".xlsx", ".xls")):
        return jsonify({"erreur": "Le questionnaire doit être un document Word (.docx) ou un formulaire XLSForm Kobo (.xlsx)."}), 400
    ident = uuid.uuid4().hex
    d = IMPORTS / ident
    d.mkdir(parents=True, exist_ok=True)
    note.save(d / "note.docx")
    avec_q = bool(quest and quest.filename)
    chemin_q = d / ("questionnaire" + Path(quest.filename).suffix.lower()) if avec_q else None
    if avec_q:
        quest.save(chemin_q)
    try:
        prop, notes = importation.proposer(d / "note.docx", chemin_q)
    except Exception as exc:  # document illisible ou d'un format inattendu
        shutil.rmtree(d, ignore_errors=True)
        return jsonify({"erreur": f"Lecture impossible du document : {exc}"}), 400
    agent_erreur = None
    if llm.disponible():
        # agent de cadrage : il complète et corrige la fiche lue par les règles ; tout reste modifiable à l'écran
        verrouilles = [k for k in ("zones", "secteur", "cible") if chemin_q and prop["fiche"].get(k)]
        try:
            texte_q = agents.texte_document(importation.lire(chemin_q), 30000) if chemin_q and chemin_q.suffix == ".docx" else ""
            resume = agents.cadrage(prop, agents.texte_document(importation.lire(d / "note.docx")), texte_q, verrouilles)
            remplis = {k for k, v in resume["champs"].items() if v.get("valeur") not in (None, "")}
            libs = {"theme": "le thème", "objectif": "l'objectif", "cible": "la cible", "zones": "les pays", "taille": "la taille", "duree": "la durée"}
            notes = [n for n in notes if not any(n == f"La note ne précise pas {libs[k]} de façon reconnaissable : à compléter." for k in remplis if k in libs)]
            prop["agent_cadrage"] = {"champs": sorted(remplis)}  # noté dans le journal à la création de l'étude
        except agents.AgentIndisponible as exc:
            agent_erreur = str(exc)
            prop["agent_cadrage"] = {"erreur": agent_erreur}
    else:
        prop["agent_cadrage"] = {"erreur": "IA inactive dans Paramètres"}
    (d / "proposition.json").write_text(json.dumps(prop, ensure_ascii=False), encoding="utf-8")
    return jsonify({"id": ident, "proposition": prop, "notes": notes, "agent_erreur": agent_erreur,
                    "fichiers": {"note": note.filename, "questionnaire": quest.filename if avec_q else None}})


@app.post("/api/import/creer")
def import_creer():
    """Crée l'étude à partir de la proposition vérifiée et de la fiche corrigée."""
    c = request.get_json(force=True)
    ident = str(c.get("id", ""))
    d = IMPORTS / ident
    if not re.fullmatch(r"[0-9a-f]{32}", ident) or not (d / "proposition.json").exists():
        return jsonify({"erreur": "Import introuvable : déposez à nouveau les documents."}), 404
    prop = json.loads((d / "proposition.json").read_text(encoding="utf-8"))
    fiche = store.nettoyer_fiche({**prop["fiche"], **(c.get("fiche") or {})})
    manquants = store.erreurs_fiche(fiche)
    if manquants:
        return jsonify({"erreur": "Champs obligatoires manquants : " + ", ".join(manquants)}), 400
    q = next((d / ("questionnaire" + s) for s in (".docx", ".xlsx", ".xls") if (d / ("questionnaire" + s)).exists()), None)
    p = importation.creer_etude(prop, fiche, d / "note.docx", q, valider=bool(c.get("valider", True)))
    shutil.rmtree(d, ignore_errors=True)
    return ok(p)


@app.post("/api/projets/<slug>/boucler")
def boucler(slug):
    return ok(moteur.boucler(_projet(slug)))


@app.put("/api/projets/<slug>/pretest")
def pretest_enregistrer(slug):
    """Entretiens tests et problèmes relevés ; rien ne change dans le questionnaire tant qu'on ne le corrige pas."""
    p = _projet(slug)
    pretest.enregistrer(p, request.get_json(force=True) or {})
    s = pretest.synthese(p)
    store.journaliser(p, f"Pré-test : {s['entretiens']} entretien(s), {s['problemes']} problème(s) relevé(s), {s['a_traiter']} à traiter.")
    store.sauver(p)
    return ok(p)


@app.post("/api/projets/<slug>/pretest/concluant")
def pretest_concluant(slug):
    """Pré-test sans correction à faire : le questionnaire en place est validé tel quel et devient le final."""
    p = _projet(slug)
    pretest.enregistrer(p, request.get_json(force=True) or {})
    s = pretest.synthese(p)
    if not s["entretiens"]:
        return jsonify({"erreur": "Saisissez au moins un entretien test avant de conclure le pré-test."}), 400
    if s["a_traiter"]:
        return jsonify({"erreur": f"{s['a_traiter']} problème(s) restent à traiter : corrigez-les ou classez-les sans suite."}), 400
    store.journaliser(p, f"Pré-test concluant : {s['entretiens']} entretien(s), {s['problemes']} problème(s) relevé(s), aucun à traiter.")
    return ok(moteur.pretest_concluant(p))


@app.get("/api/projets/<slug>/pretest/testee/<path:fichier>")
def pretest_version_testee(slug, fichier):
    chemin = pretest.chemin_version_testee(_projet(slug), fichier)
    if not chemin or not chemin.exists():
        abort(404)
    return _envoyer(chemin)


@app.get("/api/projets/<slug>/pretest/<fmt>")
def pretest_fichier(slug, fmt):
    if fmt not in ("docx", "xlsx"):
        abort(404)
    p = _projet(slug)
    code = "Rapport_Pretest" if fmt == "docx" else "Grille_Pretest"
    chemin = store.dossier(slug) / "donnees" / store.nom_fichier(p, code, 1, fmt).replace("_v1.", ".")
    chemin.parent.mkdir(parents=True, exist_ok=True)
    (pretest.docx if fmt == "docx" else pretest.grille_xlsx)(chemin, p)
    return _envoyer(chemin)


@app.get("/api/projets/<slug>/apurement")
def apurement_etat(slug):
    """Réponses « Autre » à recoder, doublons à vérifier, journal et état de la base finale."""
    p = _projet(slug)
    return jsonify(propre({"autres": apurement.autres(p), "doublons": apurement.doublons(p), "controles": apurement.controles(p),
                           "collecteurs": apurement.collecteurs(p),
                           "journal": apurement.donnees(p)["corrections"], "synthese": apurement.synthese(p)}))


@app.post("/api/projets/<slug>/apurement/<action>")
def apurement_agir(slug, action):
    """corriger · corriger_lot · confirmer · annuler · recoder · figer · defiger : chaque action est journalisée ; la base de collecte est recalculée."""
    p = _projet(slug)
    c = request.get_json(silent=True) or {}
    try:
        if action == "corriger":
            x = apurement.corriger(p, c.get("id"), c.get("var"), c.get("valeur"), c.get("motif"))
            store.journaliser(p, f"Apurement : réponse {x['id']} " + ("écartée" if x["type"] == "exclusion" else f"corrigée ({x['var']})") + f" — {x['motif']}.")
        elif action == "corriger_lot":
            x = apurement.corriger_lot(p, c.get("ids") or [], c.get("var"), c.get("valeur"), c.get("motif"))
            store.journaliser(p, f"Apurement : {len(x)} réponse(s) corrigée(s) ({c.get('var')}) — {c.get('motif')}.")
        elif action == "confirmer":
            x = apurement.confirmer(p, c.get("id"), c.get("var"), c.get("motif"))
            store.journaliser(p, f"Apurement : valeur de {x['var']} confirmée pour la réponse {x['id']}.")
        elif action == "annuler":
            x = apurement.annuler(p, c.get("n"))
            store.journaliser(p, f"Apurement : correction n° {x['n']} annulée.")
        elif action == "recoder":
            apurement.recoder(p, c.get("var"), c.get("cle"), c.get("code"))
        elif action == "regrouper":
            for nom, vers in (c.get("paires") or [[c.get("nom"), c.get("vers")]]):
                x = apurement.regrouper(p, nom, vers)
                store.journaliser(p, f"Apurement : collecteur « {nom} » " + (f"regroupé sous « {x['vers']} »." if x else "séparé à nouveau."))
        elif action == "figer":
            x = apurement.figer(p)
            store.journaliser(p, f"Base finale figée (version {x['version']}, {x['valides']} réponses valides).")
        elif action == "defiger":
            apurement.defiger(p)
            store.journaliser(p, "Base finale défigée : le rapport repart des données du moment.")
        else:
            abort(404)
    except ValueError as exc:
        return jsonify({"erreur": str(exc)}), 400
    if action in ("figer", "defiger"):
        moteur.marquer_rapport(p)
        store.sauver(p)
    else:
        moteur.rafraichir_collecte(p)
    return ok(p)


@app.get("/api/projets/<slug>/apurement.xlsx")
def apurement_fichier(slug):
    p = _projet(slug)
    chemin = store.dossier(slug) / "donnees" / store.nom_fichier(p, "Base_Apuree", 1, "xlsx").replace("_v1.", ".")
    chemin.parent.mkdir(parents=True, exist_ok=True)
    if not apurement.xlsx(chemin, p):
        raise moteur.ErreurChaine("Aucune réponse importée.")
    return _envoyer(chemin)


@app.post("/api/projets/<slug>/restitution")
def restitution_generer(slug):
    """Supports de restitution (PowerPoint, note de synthèse, infographie, communiqué) tirés du rapport d'analyse."""
    p = _projet(slug)
    try:
        r = restitution.generer(p)
    except ValueError as exc:
        return jsonify({"erreur": str(exc)}), 400
    store.journaliser(p, f"Supports de restitution produits ({len(r['fichiers'])} fichiers, d'après le rapport v{r['rapport_version']}).")
    store.sauver(p)
    return ok(p)


@app.get("/api/projets/<slug>/archive/plan")
def archive_plan(slug):
    """Liste des fichiers de l'archive : le navigateur les télécharge un à un et assemble le ZIP (version en ligne)."""
    return jsonify(moteur.plan_archive(_projet(slug)))


@app.get("/api/projets/<slug>/archive/fichier/<path:chemin>")
def archive_fichier(slug, chemin):
    """Un fichier de l'archive pris dans les versions validées ou les données (base des soumissions) de l'étude."""
    _projet(slug)
    racine = store.dossier(slug).resolve()
    cible = (racine / chemin).resolve()
    permis = cible.parent != racine and cible.relative_to(racine).parts[0] in ("versions", "donnees") if racine in cible.parents else False
    if not permis or (cible.relative_to(racine).parts[0] == "donnees" and cible.suffix != ".csv") or not cible.is_file():
        abort(404)
    return _envoyer(cible)


@app.get("/api/projets/<slug>/archive")
def archive(slug):
    chemin = moteur.chemin_archive(_projet(slug))
    if not chemin.exists():
        raise moteur.ErreurChaine("L'archive n'existe pas encore ici : cliquez sur « BOUCLER » (ou « Mettre à jour l'archive ») pour la constituer.")
    return _envoyer(chemin)


@app.get("/api/projets/<slug>/deroulement")
def deroulement_etude(slug):
    """Déroulement de l'étude présenté au dirigeant : calendrier, scénarios, options de taille, vigilance."""
    return jsonify(deroulement.presenter(_projet(slug)))


@app.get("/api/projets/<slug>/deroulement/<fmt>")
def deroulement_fichier(slug, fmt):
    if fmt not in ("docx", "pptx"):
        abort(404)
    p = _projet(slug)
    chemin = store.dossier(slug) / "donnees" / store.nom_fichier(p, "Deroulement_Etude", 1, fmt).replace("_v1.", ".")
    chemin.parent.mkdir(parents=True, exist_ok=True)
    (deroulement.docx if fmt == "docx" else deroulement.pptx)(chemin, p)
    return _envoyer(chemin)


@app.get("/api/projets/<slug>/paiements")
def etat_paiement(slug):
    """État de paiement des enquêteurs à partir des questionnaires validés à ce jour."""
    p = _projet(slug)
    chemin = store.dossier(slug) / "donnees" / store.nom_fichier(p, "Etat_Paiement_Enqueteurs", 1, "xlsx").replace("_v1.", ".")
    chemin.parent.mkdir(parents=True, exist_ok=True)
    if not paiement.xlsx(chemin, p):
        raise moteur.ErreurChaine("Générez d'abord le plan d'échantillonnage.")
    return _envoyer(chemin)


def _plan(p):
    d = (p["etapes"]["echantillonnage"].get("data") or {})
    if not d.get("zones"):
        raise moteur.ErreurChaine("Générez d'abord le plan d'échantillonnage.")
    besoin = d.get("besoin") or {z: sum(1 for m in d["enqueteurs"] if m["zone"] == z) for z in d["zones"]}
    return d["zones"], besoin, d.get("reserve") or {}


@app.get("/api/projets/<slug>/equipe/modele")
def modele_equipe(slug):
    """Fichier Excel que les RH renseignent avec les enquêteurs retenus."""
    p = _projet(slug)
    zones, besoin, reserve = _plan(p)
    chemin = store.dossier(slug) / "donnees" / store.nom_fichier(p, "Liste_Enqueteurs_A_Renseigner", 1, "xlsx").replace("_v1.", ".")
    chemin.parent.mkdir(parents=True, exist_ok=True)
    equipe.modele_xlsx(chemin, zones, besoin, reserve)
    return _envoyer(chemin)


@app.post("/api/projets/<slug>/equipe/lire")
def lire_equipe(slug):
    """Lit et contrôle la liste retournée par les RH ; elle n'est enregistrée qu'avec les paramètres de l'étape."""
    p = _projet(slug)
    zones, besoin, reserve = _plan(p)
    f = request.files.get("fichier")
    if not f or not f.filename.lower().endswith((".xlsx", ".csv")):
        return jsonify({"erreur": "Choisissez le fichier Excel (.xlsx) renseigné par les RH."}), 400
    chemin = store.dossier(slug) / "donnees" / ("equipe_rh" + Path(f.filename).suffix.lower())
    chemin.parent.mkdir(parents=True, exist_ok=True)
    f.save(chemin)
    try:
        liste, alertes, rejetes = equipe.lire(chemin, zones, besoin, reserve)
    except Exception as exc:  # fichier illisible ou sans les colonnes attendues
        return jsonify({"erreur": f"Lecture impossible : {exc}"}), 400
    return jsonify({"equipe": liste, "alertes": alertes, "rejetes": rejetes, "fichier": f.filename})


@app.get("/api/projets/<slug>/fichiers/<path:nom>")
def telecharger(slug, nom):
    p = _projet(slug)
    dossier = (store.dossier(slug) / "livrables").resolve()
    chemin = (dossier / nom).resolve()
    if dossier not in chemin.parents:
        abort(404)
    if not chemin.exists():
        # livrable de l'étude absent ici (version en ligne, fichier effacé) : reproduit à l'identique depuis l'étude
        chemin = moteur.restaurer_fichier(p, chemin.name)
    if request.args.get("format") == "pdf" and chemin.suffix == ".docx":
        if EN_LIGNE:  # ni Word ni LibreOffice en ligne : PDF mis en page en Python
            chemin = moteur.pdf_sans_word(p, chemin)
        else:
            try:
                chemin = moteur.vers_pdf(chemin)  # Word sur le PC : rendu le plus fidèle
            except moteur.ErreurChaine:
                chemin = moteur.pdf_sans_word(p, chemin)
    return _envoyer(chemin, as_attachment=request.args.get("voir") != "1")


@app.get("/media/<path:chemin>")
def media(chemin):
    """Images des graphiques (aperçu des documents)."""
    cible = (DONNEES_DIR / chemin).resolve()
    if PROJETS_DIR.resolve() not in cible.parents or cible.suffix.lower() not in (".png", ".jpg"):
        abort(404)
    rel = cible.relative_to(PROJETS_DIR.resolve()).parts
    if not cible.exists() and len(rel) >= 3 and rel[1] == "graphiques" and store.dossier(rel[0]).exists():
        moteur.redessiner_graphiques(store.charger(rel[0]))  # graphique absent ici (version en ligne) : redessiné depuis l'analyse
    if not cible.exists():
        abort(404)
    return send_file(cible)


# ------------------------------------------------------------------ collecte
def _etat_collecte(p):
    if moteur.statut(p, "collecte") in ("verrouille",):
        raise moteur.ErreurChaine("Validez d'abord la note méthodologique.")
    if moteur.statut(p, "collecte") == "a_generer":
        moteur.generer(p, "collecte")


@app.post("/api/projets/<slug>/collecte/import")
def importer(slug):
    p = _projet(slug)
    _etat_collecte(p)
    f = request.files.get("fichier")
    if not f or not f.filename:
        return jsonify({"erreur": "Aucun fichier reçu."}), 400
    suffixe = Path(f.filename).suffix.lower()
    if suffixe not in (".csv", ".xlsx", ".xls"):
        return jsonify({"erreur": "Format accepté : CSV ou Excel (export Kobo ou QuestionPro)."}), 400
    s = collecte.source_pour(p, "fichier", request.form.get("source") or None, request.form.get("libelle") or f.filename, f.filename)
    with tempfile.TemporaryDirectory() as d:
        chemin = Path(d) / f"import{suffixe}"
        f.save(chemin)
        n = collecte.importer_fichier(p, chemin, s, f.filename)
    store.journaliser(p, f"Collecte : {n} soumissions importées depuis {f.filename} (source « {s['libelle']} »).")
    moteur.rafraichir_collecte(p)
    return ok(p)


# ------------------------------------------------------------------ clés des sources (comptes individuels)
def _cle_autre_etude(cles, type_):
    """Clé d'une source du même type dans une autre étude : un seul compte Kobo (ou QuestionPro) pour toutes les études,
    seul le lien du formulaire change d'une étude à l'autre."""
    for k, v in cles.items():
        slug_, _, sid = k.partition("/")
        if not v:
            continue
        try:
            if any(x["id"] == sid and x["type"] == type_ for x in collecte.sources(store.charger(slug_))):
                return v
        except Exception:  # étude supprimée ou illisible
            continue
    return ""


def _cle_source(slug, s, saisie="", projet=None):
    """Clé de la source : celle saisie, sinon celle mémorisée pour cette source, sinon celle d'une autre source du même
    type de l'étude (même compte : la clé ne change pas quand seul le lien du formulaire change), sinon la clé générale,
    sinon celle d'une autre étude."""
    params = charger_parametres()
    cles = params.get("cles_sources") or {}
    globale = params.get("kobo_jeton" if s["type"] == "kobo" else "questionpro_cle", "")
    voisine = next((cles.get(f"{slug}/{x['id']}") for x in (collecte.sources(projet) if projet else [])
                    if x["type"] == s["type"] and x["id"] != s["id"] and cles.get(f"{slug}/{x['id']}")), "")
    return ((saisie or "").strip() or cles.get(f"{slug}/{s['id']}", "") or voisine or globale
            or _cle_autre_etude(cles, s["type"]))


def _memoriser_cle(slug, s, cle):
    params = charger_parametres()
    cles = dict(params.get("cles_sources") or {})
    cles[f"{slug}/{s['id']}"] = cle
    maj = {"cles_sources": cles}
    # la première clé de chaque plateforme sert aussi de clé générale (études à une seule source)
    generale = "kobo_jeton" if s["type"] == "kobo" else "questionpro_cle"
    if not params.get(generale):
        maj[generale] = cle
    enregistrer_parametres(maj)


def _sync_kobo(p, s, serveur, jeton, reference):
    """Télécharge les soumissions Kobo d'une source ; renvoie le message du journal, ou lève ErreurChaine."""
    try:
        n, serveur, asset = collecte.importer_kobo(p, serveur or "https://kf.kobotoolbox.org", jeton, reference, s)
    except urllib.error.HTTPError as exc:
        motif = {401: "jeton API refusé", 403: "ce jeton n'a pas accès au formulaire", 404: "formulaire introuvable sur ce serveur"}
        raise moteur.ErreurChaine(f"KoboToolbox ({s['libelle']}) : {motif.get(exc.code, f'erreur {exc.code}')}.")
    except ValueError as exc:
        raise moteur.ErreurChaine(f"{s['libelle']} : {exc}")
    except Exception as exc:
        raise moteur.ErreurChaine(f"Connexion à KoboToolbox impossible ({s['libelle']}) : {exc}")
    p["etapes"]["collecte"]["data"]["kobo"] = dict(s["config"])  # dernier formulaire utilisé : préremplit le formulaire d'ajout
    return f"Collecte : {n} soumissions synchronisées depuis KoboToolbox (source « {s['libelle']} »)."


def _sync_questionpro(p, s, env, cle, enquete):
    try:
        n, ecartees, ignorees = collecte.importer_questionpro(p, p["etapes"]["questionnaire"]["data"], env, cle, enquete, s)
    except urllib.error.HTTPError as exc:
        motif = {401: "clé API refusée", 403: "accès refusé à cette enquête", 404: "enquête introuvable (vérifiez l'identifiant et le centre de données)"}
        raise moteur.ErreurChaine(f"QuestionPro ({s['libelle']}) : {motif.get(exc.code, f'erreur {exc.code}')}.")
    except Exception as exc:
        raise moteur.ErreurChaine(f"Connexion à QuestionPro impossible ({s['libelle']}) : {exc}")
    p["etapes"]["collecte"]["data"]["questionpro"] = dict(s["config"])
    message = f"Collecte : {n} réponses complétées synchronisées depuis QuestionPro (source « {s['libelle']} »)"
    if ecartees:
        message += f", {ecartees} incomplètes écartées"
    if ignorees:
        message += f" ; {len(ignorees)} question(s) non reconnue(s) : {', '.join(ignorees[:5])}"
    return message + "."


@app.post("/api/projets/<slug>/collecte/kobo")
def kobo(slug):
    p = _projet(slug)
    _etat_collecte(p)
    c = request.get_json(force=True)
    s = collecte.source_pour(p, "kobo", c.get("source") or None, c.get("libelle"), (c.get("asset") or "").strip() or None)
    reference = (c.get("asset") or "").strip() or s["config"].get("lien") or s["config"].get("asset", "")
    jeton = _cle_source(slug, s, c.get("jeton"), p)
    if not (jeton and reference):
        if not s.get("n"):
            collecte.sources(p).remove(s)
        return jsonify({"erreur": "Le lien du formulaire (ou son identifiant) et le jeton API Kobo de ce compte sont requis."}), 400
    serveur = c.get("serveur") or s["config"].get("serveur")
    # nouveau lien : même formulaire Kobo (redéploiement) → même source, sans doublon ; autre formulaire → source à part,
    # pour garder les réponses déjà reçues sur l'ancien
    try:
        serveur, uid = collecte.resoudre_kobo(serveur or "https://kf.kobotoolbox.org", jeton, reference)
    except Exception:
        uid = None  # l'erreur est rapportée par la synchronisation
    if uid:
        meme = next((x for x in collecte.sources(p) if x["type"] == "kobo" and x["id"] != s["id"] and x["config"].get("asset") == uid), None)
        if meme and not s.get("n"):
            collecte.sources(p).remove(s)
            s = meme
        elif s.get("n") and s["config"].get("asset") and s["config"]["asset"] != uid:
            ancienne = s
            s = collecte.source_pour(p, "kobo", libelle=f"{ancienne['libelle'][:44]} (autre formulaire)")
            s["config"]["serveur"] = ancienne["config"].get("serveur", serveur)
        if str(reference).startswith("http"):
            s["config"]["lien"] = reference
    store.journaliser(p, _sync_kobo(p, s, serveur, jeton, reference))
    if c.get("memoriser", True):
        _memoriser_cle(slug, s, jeton)  # clé saisie ou reprise du même compte : resynchronisation automatique
    moteur.rafraichir_collecte(p)
    return ok(p)


@app.get("/api/projets/<slug>/collecte/indicateurs")
def indicateurs_collecte(slug):
    """Indicateurs de la note de cadrage calculés en direct sur les réponses (filtre facultatif)."""
    return jsonify(propre(collecte.indicateurs(_projet(slug), request.args.get("filtre", ""))))


@app.post("/api/projets/<slug>/collecte/questionpro")
def questionpro(slug):
    p = _projet(slug)
    _etat_collecte(p)
    c = request.get_json(force=True)
    env, enquete = (c.get("env") or "com").strip(), str(c.get("enquete") or "").strip()
    if enquete and not enquete.isdigit():
        # adresse de l'éditeur (…surveyID=13825453) : on en tire le numéro ; un lien de réponse (…/t/…) ne le contient pas
        trouve = re.search(r"(?:survey_?id=|/surveys/)(\d+)", enquete, re.I)
        if not trouve:
            return jsonify({"erreur": "Saisissez le numéro de l'enquête QuestionPro (ex. 13825453), pas le lien de réponse : "
                                      "il apparaît dans l'adresse de l'enquête ouverte en édition (surveyID=…)."}), 400
        enquete = trouve.group(1)
    s = collecte.source_pour(p, "questionpro", c.get("source") or None, c.get("libelle"), enquete or None)
    enquete = enquete or s["config"].get("enquete", "")
    env = (c.get("env") or s["config"].get("env") or "com").strip()
    cle = _cle_source(slug, s, c.get("cle"), p)
    if not (cle and enquete):
        if not s.get("n"):
            collecte.sources(p).remove(s)
        return jsonify({"erreur": "Clé API de ce compte et identifiant de l'enquête QuestionPro sont requis."}), 400
    store.journaliser(p, _sync_questionpro(p, s, env, cle, enquete))
    if c.get("memoriser", True) and (c.get("cle") or "").strip():
        _memoriser_cle(slug, s, cle)
    moteur.rafraichir_collecte(p)
    return ok(p)


@app.put("/api/projets/<slug>/collecte/sources/<sid>")
def renommer_source(slug, sid):
    p = _projet(slug)
    s = next((x for x in collecte.sources(p) if x["id"] == sid), None)
    if s is None:
        abort(404)
    libelle = str(request.get_json(force=True).get("libelle") or "").strip()
    if libelle:
        s["libelle"] = libelle[:60]
        collecte.fusionner(p)
        moteur.rafraichir_collecte(p)
    return ok(p)


@app.delete("/api/projets/<slug>/collecte/sources/<sid>")
def retirer_source(slug, sid):
    p = _projet(slug)
    try:
        s = collecte.retirer_source(p, sid)
    except ValueError as exc:
        return jsonify({"erreur": str(exc)}), 404
    params = charger_parametres()
    cles = dict(params.get("cles_sources") or {})
    if cles.pop(f"{slug}/{sid}", None) is not None:
        enregistrer_parametres({"cles_sources": cles})
    store.journaliser(p, f"Collecte : source « {s['libelle']} » retirée ({s.get('n', 0)} réponses).")
    moteur.rafraichir_collecte(p)
    return ok(p)


@app.post("/api/projets/<slug>/collecte/simuler")
def simuler(slug):
    p = _projet(slug)
    _etat_collecte(p)
    taux = float(request.get_json(force=True).get("taux", 1))
    n = collecte.simuler(p, p["etapes"]["questionnaire"]["data"], p["etapes"]["echantillonnage"]["data"], taux=taux)
    p["etapes"]["collecte"]["data"]["source"] = "Données de test simulées"
    p["etapes"]["collecte"]["data"]["test"] = True  # la prochaine synchronisation d'une source les remplace
    store.journaliser(p, f"Collecte : {n} soumissions de test générées ({int(taux * 100)} % du calendrier).")
    moteur.rafraichir_collecte(p)
    return ok(p)


@app.post("/api/projets/<slug>/collecte/actualiser")
def actualiser(slug):
    """Retélécharge les soumissions de chaque source (clé mémorisée), puis recalcule le tableau de bord ;
    une source en erreur n'empêche pas les autres d'être synchronisées."""
    p = _projet(slug)
    _etat_collecte(p)
    d = p["etapes"]["collecte"]["data"]
    erreurs, faites = [], 0
    for s in list(collecte.sources(p)) if not d.get("test") else []:
        if s["type"] == "fichier":
            continue
        cle = _cle_source(slug, s, projet=p)
        cfg = s["config"]
        try:
            if s["type"] == "kobo" and cle and (cfg.get("asset") or cfg.get("lien")):
                store.journaliser(p, _sync_kobo(p, s, cfg.get("serveur"), cle, cfg.get("asset") or cfg.get("lien")))
                faites += 1
            elif s["type"] == "questionpro" and cle and cfg.get("enquete"):
                store.journaliser(p, _sync_questionpro(p, s, cfg.get("env", "com"), cle, cfg["enquete"]))
                faites += 1
        except moteur.ErreurChaine as exc:
            erreurs.append(str(exc))
            # gardée sur la source : le tableau de bord signale que ses réponses ne sont plus à jour
            s["erreur"] = {"message": str(exc), "le": store.maintenant()}
    if erreurs and not faites:
        store.sauver(p)
        raise moteur.ErreurChaine(" ".join(erreurs))
    if erreurs:
        store.journaliser(p, "Synchronisation partielle : " + " ".join(erreurs))
    moteur.rafraichir_collecte(p)
    return ok(p)


# ------------------------------------------------------------------ agents (propositions à valider par le chargé d'études)
@app.post("/api/projets/<slug>/agents/<cle>")
def agent_proposer(slug, cle):
    """Proposition d'un agent pour l'étude : rien n'est enregistré, l'écran l'affiche et le chargé d'études décide."""
    p = _projet(slug)
    if cle not in NOMS_AGENTS:
        abort(404)
    try:
        if cle == "echantillonnage":
            data = p["etapes"]["echantillonnage"].get("data") or {}
            if not data.get("params"):
                return jsonify({"erreur": "Générez d'abord le plan d'échantillonnage."}), 400
            r = propre(agents.echantillonnage(p, p["etapes"]["questionnaire"]["data"], data))
            bilan = "plan proposé (poids des pays et des profils, rendement, réserves)"
        elif cle == "questionnaire":
            data = p["etapes"]["questionnaire"].get("data") or {}
            if not data.get("sections"):
                return jsonify({"erreur": "Générez d'abord le questionnaire."}), 400
            r = agents.questionnaire(p, p["etapes"]["cadrage"].get("data") or {}, data)
            bilan = f"{len(r.get('revisions') or [])} question(s) à revoir proposée(s)"
        else:
            r = agents.apurement(p)
            bilan = (f"{len(r.get('recodages') or [])} recodage(s), {len(r.get('regroupements') or [])} regroupement(s), "
                     f"{len(r.get('nettoyage') or [])} action(s) de nettoyage proposés")
    except agents.AgentIndisponible as exc:
        store.journaliser(p, f"{NOMS_AGENTS[cle]} : pas de proposition ({exc})")
        store.sauver(p)
        return jsonify({"erreur": str(exc)}), 503
    store.journaliser(p, f"{NOMS_AGENTS[cle]} : {bilan}.")
    store.sauver(p)
    return jsonify(r)


NOMS_AGENTS = {"echantillonnage": "Agent d'échantillonnage", "questionnaire": "Agent de questionnaire", "apurement": "Agent d'apurement"}


@app.post("/api/projets/<slug>/agents/<cle>/repris")
def agent_repris(slug, cle):
    """Ce que le chargé d'études a repris d'une proposition (échantillonnage, questionnaire), pour le journal."""
    if cle not in ("echantillonnage", "questionnaire"):
        abort(404)
    p = _projet(slug)
    detail = str((request.get_json(force=True) or {}).get("detail", ""))[:300].strip()
    store.journaliser(p, f"{NOMS_AGENTS[cle]} : proposition reprise" + (f" ({detail})" if detail else "") + ".")
    store.sauver(p)
    return jsonify({"ok": True})


@app.post("/api/projets/<slug>/agents/apurement/appliquer")
def agent_apurement_appliquer(slug):
    p = _projet(slug)
    c = request.get_json(force=True)
    try:
        agents.appliquer_apurement(p, c.get("recodages") or [], c.get("regroupements") or [], c.get("nettoyage") or [])
    except ValueError as exc:
        return jsonify({"erreur": str(exc)}), 400
    moteur.rafraichir_collecte(p)
    return ok(p)


# ------------------------------------------------------------------ paramètres
@app.get("/api/parametres")
def lire_parametres():
    p = charger_parametres()
    cle = p.get("anthropic_api_key", "")
    p["anthropic_api_key"] = (cle[:7] + "…" + cle[-4:]) if cle else ""
    p["cle_definie"] = bool(cle)
    # les jetons de collecte ne quittent jamais le serveur : seule leur présence est signalée
    cles_src = p.get("cles_sources") or {}
    p["kobo_jeton_defini"] = bool(p.pop("kobo_jeton", "")) or bool(_cle_autre_etude(cles_src, "kobo"))
    p["questionpro_cle_definie"] = bool(p.pop("questionpro_cle", "")) or bool(_cle_autre_etude(cles_src, "questionpro"))
    # clés propres aux sources (comptes individuels) : seulement leur présence, par « étude/source »
    p["cles_sources_definies"] = sorted(k for k, v in (p.pop("cles_sources", {}) or {}).items() if v)
    p["couts_unitaires"] = budget.couts_reference()
    p["en_ligne"] = EN_LIGNE  # version en ligne : pas d'export PDF (ni Word ni LibreOffice)
    p["agents"] = agents.LISTE
    return jsonify(p)


@app.put("/api/parametres")
def ecrire_parametres():
    maj = request.get_json(force=True)
    if "…" in str(maj.get("anthropic_api_key", "")):
        maj.pop("anthropic_api_key")
    for oublier in ("kobo_jeton", "questionpro_cle"):  # seule l'action « oublier » (valeur vide) est acceptée ici
        if maj.get(oublier):
            maj.pop(oublier)
    enregistrer_parametres(maj)
    return lire_parametres()


@app.post("/api/parametres/tester")
def tester_ia():
    reussi, message = llm.tester()
    return jsonify({"ok": reussi, "message": message})


def _contexte_assistant(page, slug):
    """Résumé de l'écran ouvert pour l'assistant : page, fiche de l'étude, statut des étapes, questionnaire."""
    lignes = [f"Page : {page or 'inconnue'}"]
    p = store.charger(slug) if slug else None
    if p:
        f = p.get("fiche", {})
        lignes.append("Étude : " + " ; ".join(f"{k} = {v}" for k, v in f.items() if v not in ("", None, [], {})))
        lignes.append("Étapes : " + ", ".join(f"{k} ({e.get('statut', '?')})" for k, e in p.get("etapes", {}).items()))
        quest = (p.get("etapes", {}).get("questionnaire") or {}).get("data") or {}
        for s in quest.get("sections", []):
            lignes.append(f"Section {s.get('titre', '')} :")
            for q in s.get("questions", []):
                opts = ", ".join(str(o.get("label", "")) for o in (q.get("modalites") or [])[:12])
                lignes.append(f"  {q.get('var') or q.get('id', '')} [{q.get('type', '')}] {q.get('texte', '')}" + (f" — {opts}" if opts else ""))
    return "\n".join(lignes)[:60000]


@app.post("/api/assistant")
def assistant():
    c = request.get_json(force=True)
    messages = [{"role": m["role"], "content": str(m["content"])[:8000]} for m in (c.get("messages") or [])[-20:]
                if m.get("role") in ("user", "assistant") and str(m.get("content", "")).strip()]
    if not messages or messages[-1]["role"] != "user":
        return jsonify({"erreur": "Message vide."}), 400
    if not llm.disponible():
        return jsonify({"actif": False})
    try:
        texte = llm.discuter(messages, _contexte_assistant(c.get("page"), c.get("slug")))
    except RuntimeError as exc:
        return jsonify({"actif": True, "erreur": str(exc)}), 502
    return jsonify({"actif": True, "texte": texte})


@app.post("/api/estimation")
def estimation():
    """Fourchette de coût calculée en direct pendant la saisie de la fiche."""
    return jsonify(budget.estimer_cadrage(store.nettoyer_fiche(request.get_json(force=True))))


@app.get("/api/secteurs")
def catalogue_secteurs():
    return jsonify({"catalogue": secteurs.CATALOGUE, "autre": secteurs.AUTRE})


@app.get("/api/types")
def types():
    return jsonify({k: {"libelle": v["libelle"], "calcul": v["calcul"]} for k, v in TYPES.items()})


if __name__ == "__main__":
    import os
    import socket
    port = int(os.environ.get("PORT", 8765))
    # Le rechargeur relance un processus enfant à chaque modification du code : seul le processus
    # principal vérifie le port et ouvre le navigateur.
    enfant = os.environ.get("WERKZEUG_RUN_MAIN") == "true"
    if not enfant:
        # Sous Windows, un second serveur peut écouter le même port : les requêtes se répartissent alors
        # au hasard entre l'ancien et le nouveau code. On réutilise la plateforme déjà ouverte.
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sonde:
            sonde.settimeout(0.5)
            if sonde.connect_ex(("127.0.0.1", port)) == 0:
                print(f"\n  La plateforme tourne déjà sur http://127.0.0.1:{port}\n"
                      "  Pour la redémarrer, fermez d'abord la fenêtre du serveur existant.\n")
                if not os.environ.get("SANS_NAVIGATEUR"):
                    webbrowser.open(f"http://127.0.0.1:{port}")
                raise SystemExit(0)
        PROJETS_DIR.mkdir(exist_ok=True)
        if not os.environ.get("SANS_NAVIGATEUR"):
            Timer(2.5, lambda: webbrowser.open(f"http://127.0.0.1:{port}")).start()
        print(f"\n  BAROMAKER : http://127.0.0.1:{port}"
              "\n  Le serveur se recharge tout seul quand le code est mis à jour.\n")
    # use_reloader : toute modification d'un fichier Python relance le serveur, plus besoin de relancer lancer.bat
    app.run(host="127.0.0.1", port=port, debug=False, threaded=True, use_reloader=True)
