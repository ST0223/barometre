"""Stockage en ligne : les fichiers des études vivent dans la base Neon (PostgreSQL).

Sur Vercel, le disque est en lecture seule sauf /tmp, et chaque instance peut disparaître à tout moment. Le code de la
plateforme continue de lire et d'écrire des fichiers (projet.json, données, livrables) dans DONNEES_DIR (/tmp/baromaker) ;
ce module fait le pont avec la base :
- avant chaque requête, `hydrater()` recopie depuis Neon les fichiers nouveaux ou modifiés par une autre instance ;
- après chaque requête, `persister()` renvoie dans Neon les fichiers créés, modifiés ou supprimés pendant la requête.

Envoi initial des études locales (depuis le PC) :
    python -m datatym.nuage envoyer [étude …]   (slugs des études ; toutes si aucun)
L'adresse de la base est lue dans la variable DATABASE_URL ou dans le fichier .env.neon (exclu de Git).
Seule la fiche de chaque étude (projet.json : réglages, décisions, sources liées) part, avec les paramètres : les
réponses reviennent par la synchronisation Kobo / QuestionPro et les documents se régénèrent en ligne.
"""
import hashlib
import os
import re
import sys
import threading
from pathlib import Path

from .config import DONNEES_DIR

_IGNORES = (".tmp", ".lock")
# table des fichiers (une autre table sert aux essais sans toucher aux vraies données)
TABLE = os.environ.get("BAROMAKER_TABLE") or "fichiers"
if not re.fullmatch(r"[a-z_][a-z0-9_]*", TABLE):
    raise ValueError("BAROMAKER_TABLE : nom de table invalide")

_verrou = threading.RLock()
_connu = {}  # chemin relatif -> (empreinte, taille, mtime_ns) tels que présents dans /tmp et dans Neon
_cnx = None


def adresse():
    url = os.environ.get("DATABASE_URL") or os.environ.get("POSTGRES_URL") or ""
    if not url:
        env = Path(__file__).resolve().parent.parent / ".env.neon"
        if env.exists():
            for ligne in env.read_text(encoding="utf-8").splitlines():
                cle, _, val = ligne.partition("=")
                if cle.strip() in ("DATABASE_URL", "POSTGRES_URL") and val.strip():
                    url = val.strip().strip('"').strip("'")
                    break
    return url


def _connexion():
    global _cnx
    import psycopg
    if _cnx is None or _cnx.closed:
        _cnx = psycopg.connect(adresse(), autocommit=True, connect_timeout=15)
        _cnx.execute(f"""create table if not exists {TABLE} (
            chemin text primary key, contenu bytea not null, empreinte text not null,
            taille integer not null, maj timestamptz not null default now())""")
    return _cnx


def _executer(fn):
    """Exécute fn(connexion) ; une connexion coupée (instance endormie) est rouverte une fois."""
    global _cnx
    try:
        return fn(_connexion())
    except Exception as e:  # noqa: BLE001
        import psycopg
        if not isinstance(e, psycopg.OperationalError):
            raise
        _cnx = None
        return fn(_connexion())


def _empreinte(data):
    return hashlib.md5(data).hexdigest()


def _rel(p, racine):
    return p.relative_to(racine).as_posix()


def _locaux(racine):
    for p in racine.rglob("*"):
        if p.is_file() and not p.name.endswith(_IGNORES):
            yield p


def hydrater():
    """Met /tmp à jour depuis Neon : fichiers absents ou modifiés ailleurs, fichiers supprimés ailleurs."""
    def lire(c):
        distants = dict(c.execute(f"select chemin, empreinte from {TABLE}").fetchall())
        a_lire = [ch for ch, e in distants.items()
                  if (_connu.get(ch) or (None,))[0] != e or not (DONNEES_DIR / ch).exists()]
        for i in range(0, len(a_lire), 50):
            for ch, contenu in c.execute(f"select chemin, contenu from {TABLE} where chemin = any(%s)", (a_lire[i:i + 50],)):
                cible = DONNEES_DIR / ch
                cible.parent.mkdir(parents=True, exist_ok=True)
                cible.write_bytes(contenu)
                st = cible.stat()
                _connu[ch] = (distants[ch], st.st_size, st.st_mtime_ns)
        for ch in [ch for ch in _connu if ch not in distants]:
            (DONNEES_DIR / ch).unlink(missing_ok=True)
            _connu.pop(ch, None)
    DONNEES_DIR.mkdir(parents=True, exist_ok=True)
    _executer(lire)


def persister():
    """Renvoie dans Neon ce que la requête a créé, modifié ou supprimé dans /tmp."""
    envois, vus = [], set()
    for p in _locaux(DONNEES_DIR):
        ch = _rel(p, DONNEES_DIR)
        vus.add(ch)
        st = p.stat()
        avant = _connu.get(ch)
        if avant and avant[1:] == (st.st_size, st.st_mtime_ns):
            continue
        data = p.read_bytes()
        e = _empreinte(data)
        if avant and avant[0] == e:
            _connu[ch] = (e, st.st_size, st.st_mtime_ns)
            continue
        envois.append((ch, data, e, st.st_size, st.st_mtime_ns))
    supprimes = [ch for ch in _connu if ch not in vus]
    if not envois and not supprimes:
        return

    def ecrire(c):
        with c.transaction():
            for ch, data, e, taille, _ in envois:
                c.execute(f"""insert into {TABLE} (chemin, contenu, empreinte, taille, maj) values (%s, %s, %s, %s, now())
                    on conflict (chemin) do update set contenu = excluded.contenu, empreinte = excluded.empreinte,
                    taille = excluded.taille, maj = now()""", (ch, data, e, taille))
            if supprimes:
                c.execute(f"delete from {TABLE} where chemin = any(%s)", (supprimes,))
    _executer(ecrire)
    for ch, _, e, taille, mtime in envois:
        _connu[ch] = (e, taille, mtime)
    for ch in supprimes:
        _connu.pop(ch, None)


def brancher(app):
    """Hydrate avant chaque appel d'API et persiste après ; une requête à la fois par instance."""
    from flask import request

    def concerne():
        return request.path.startswith(("/api/", "/media/"))

    @app.before_request
    def _avant():
        if concerne():
            _verrou.acquire()
            request.environ["baromaker.verrou"] = True
            hydrater()

    @app.after_request
    def _apres(reponse):
        if request.environ.get("baromaker.verrou"):  # une lecture peut aussi écrire (migration, conversion PDF)
            persister()
        return reponse

    @app.teardown_request
    def _fin(_exc):
        if request.environ.pop("baromaker.verrou", None):
            _verrou.release()


def envoyer(racine, etudes=None):
    """Envoi depuis le PC : la fiche (projet.json) de chaque étude choisie (toutes si aucune) et, des paramètres,
    seulement les clés Kobo / QuestionPro de ces études, fusionnées avec les paramètres déjà en ligne.
    La clé Anthropic et les autres réglages restent sur le PC."""
    import json
    racine = Path(racine)
    slugs = [e.name for e in sorted((racine / "projets").iterdir())
             if e.is_dir() and not e.name.startswith(".") and (e / "projet.json").exists()]
    if etudes:
        inconnues = set(etudes) - set(slugs)
        if inconnues:
            raise SystemExit(f"Études introuvables : {', '.join(sorted(inconnues))}")
        slugs = [s for s in slugs if s in etudes]
    envois = [(f"projets/{s}/projet.json", (racine / "projets" / s / "projet.json").read_bytes()) for s in slugs]
    params_locaux = racine / "parametres.json"

    def ecrire(c):
        with c.transaction():
            if params_locaux.exists():
                loc = json.loads(params_locaux.read_text(encoding="utf-8"))
                ligne = c.execute(f"select contenu from {TABLE} where chemin = 'parametres.json'").fetchone()
                en_ligne = json.loads(bytes(ligne[0]).decode("utf-8")) if ligne else {}
                cles = dict(en_ligne.get("cles_sources") or {})
                cles.update({k: v for k, v in (loc.get("cles_sources") or {}).items() if k.split("/")[0] in slugs})
                en_ligne["cles_sources"] = cles
                for k in ("kobo_jeton", "questionpro_cle"):
                    if loc.get(k) and not en_ligne.get(k):
                        en_ligne[k] = loc[k]
                envois.append(("parametres.json", json.dumps(en_ligne, ensure_ascii=False, indent=2).encode("utf-8")))
            for ch, data in envois:
                c.execute(f"""insert into {TABLE} (chemin, contenu, empreinte, taille) values (%s, %s, %s, %s)
                    on conflict (chemin) do update set contenu = excluded.contenu, empreinte = excluded.empreinte,
                    taille = excluded.taille, maj = now()""", (ch, data, _empreinte(data), len(data)))
    _executer(ecrire)
    print(f"{len(slugs)} étude(s) envoyée(s) ({sum(len(d) for _, d in envois) / 1e6:.1f} Mo) : {', '.join(slugs)}")


if __name__ == "__main__":
    if len(sys.argv) > 1 and sys.argv[1] == "envoyer":
        if not adresse():
            sys.exit("Adresse de la base introuvable : renseignez DATABASE_URL dans .env.neon.")
        envoyer(Path(__file__).resolve().parent.parent, sys.argv[2:])
    else:
        print(__doc__)
