"""Chemins, palette et paramètres locaux de la plateforme."""
import json
import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
# Version en ligne (Vercel + Neon) : le code est en lecture seule, les données vivent dans la base Neon et sont
# recopiées dans /tmp le temps des requêtes (voir nuage.py). En local, rien ne change : tout reste dans le dossier.
EN_LIGNE = bool((os.environ.get("DATABASE_URL") or os.environ.get("POSTGRES_URL"))
                and (os.environ.get("VERCEL") or os.environ.get("BAROMAKER_NUAGE")))
DONNEES_DIR = Path(os.environ.get("BAROMAKER_DONNEES") or ("/tmp/baromaker" if EN_LIGNE else BASE_DIR))
PROJETS_DIR = DONNEES_DIR / "projets"
if EN_LIGNE:
    os.environ.setdefault("MPLCONFIGDIR", "/tmp/matplotlib")  # matplotlib a besoin d'un dossier inscriptible
STATIC_DIR = BASE_DIR / "static"
LOGO = STATIC_DIR / "logo_datatym.png"
LOGO_AGILTYM = STATIC_DIR / "logo_agiltym.png"
LOGO_AGILTYM_BLANC = STATIC_DIR / "logo_agiltym_blanc.png"
LOGO_DATATYM_BLANC = STATIC_DIR / "logo_datatym_blanc.png"
PARAMS_FILE = DONNEES_DIR / "parametres.json"

# Couleurs extraites du logo Datatym
MARINE = "19243E"
BLEU = "0087E0"
BLEU_CLAIR = "E6F3FC"
GRIS = "F2F4F7"

POLICE = "Times New Roman"

DATATYM_PRESENTATION = (
    "Datatym est un cabinet spécialisé dans la donnée, les études et l'intelligence "
    "artificielle appliquée à la décision. À travers ses baromètres, Datatym mesure "
    "régulièrement l'opinion, la conjoncture et les pratiques des acteurs économiques "
    "et sociaux, afin de fournir aux décideurs des indicateurs fiables, comparables "
    "dans le temps et directement exploitables."
)

PARAMS_DEFAUT = {
    "anthropic_api_key": "",
    "ia_active": False,
    "modele": "claude-opus-5-5",
    "presentation_datatym": DATATYM_PRESENTATION,
    "contact_recrutement": "https://www.intowork.co/offres",
    # adresse à laquelle les RH retournent la liste des enquêteurs retenus (demande de recrutement)
    "mail_rh": "",
    # contact donné aux répondants (lettre d'introduction, guide de l'enquêteur) pour vérifier l'identité d'un enquêteur
    "contact_enquete": "",
    # auteur inscrit dans les métadonnées des fichiers produits (Word, Excel, PowerPoint)
    "auteur_fichiers": "DATATYM",
    # jetons des plateformes de collecte, conservés sur ce poste uniquement (parametres.json est exclu de Git)
    "kobo_jeton": "",
    "questionpro_cle": "",
    # clé propre à chaque source de collecte (comptes individuels) : {"<étude>/<source>": clé} ; jamais renvoyée au navigateur
    "cles_sources": {},
    # coûts unitaires de référence de Datatym (FCFA) ; vide : valeurs par défaut de budget.py
    "couts_unitaires": [],
}


def charger_parametres():
    params = dict(PARAMS_DEFAUT)
    if PARAMS_FILE.exists():
        try:
            params.update(json.loads(PARAMS_FILE.read_text(encoding="utf-8")))
        except (OSError, ValueError):
            pass
    return params


def auteur_fichiers():
    """Auteur des métadonnées des fichiers (Fichier › Informations) ; la page de garde garde « Auteur : DATATYM »."""
    return (charger_parametres().get("auteur_fichiers") or "DATATYM").strip()


def enregistrer_parametres(maj):
    params = charger_parametres()
    params.update({k: v for k, v in maj.items() if k in PARAMS_DEFAUT})
    PARAMS_FILE.parent.mkdir(parents=True, exist_ok=True)
    PARAMS_FILE.write_text(json.dumps(params, ensure_ascii=False, indent=2), encoding="utf-8")
    return params
