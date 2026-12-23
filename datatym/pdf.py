"""Export PDF sans Word : le document de la plateforme (même modèle que l'aperçu et le Word) mis en page en Python.

Sert là où Microsoft Word et LibreOffice sont absents, notamment la version en ligne (Vercel) : le fichier PDF est
produit directement et téléchargé, sans passer par la fenêtre d'impression. Charte Datatym : logos en tête, couverture,
sommaire, titres en bleu nuit, tableaux à en-tête bleu, pied de page et numéro de page.
"""
import logging
import re
from pathlib import Path

from fpdf import FPDF
from fpdf.fonts import FontFace

from .config import BLEU, BLEU_CLAIR, DONNEES_DIR, GRIS, LOGO, LOGO_AGILTYM, MARINE

# polices livrées avec matplotlib (déjà installé) : pas de fichier de police à ajouter au projet
_POLICES = Path(__import__("matplotlib").__file__).parent / "mpl-data" / "fonts" / "ttf"
GRAS_RE = re.compile(r"\*\*(.+?)\*\*")
logging.getLogger("fontTools").setLevel(logging.WARNING)  # le découpage des polices est très bavard


def _rvb(h):
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def _plat(texte):
    return GRAS_RE.sub(r"\1", str(texte or ""))


class _Doc(FPDF):
    def __init__(self, modele):
        super().__init__(orientation="L" if modele.get("paysage") else "P", format="A4")
        self.m = modele
        for style, fichier in (("", "DejaVuSerif.ttf"), ("B", "DejaVuSerif-Bold.ttf"), ("I", "DejaVuSerif-Italic.ttf"),
                               ("BI", "DejaVuSerif-BoldItalic.ttf")):
            self.add_font("serif", style, str(_POLICES / fichier))
        self.add_font("sans", "", str(_POLICES / "DejaVuSans.ttf"))
        self.add_font("sans", "B", str(_POLICES / "DejaVuSans-Bold.ttf"))
        self.set_fallback_fonts(["sans"])  # cases à cocher ☐ et symboles absents de la police à empattements
        self.set_margins(20, 26, 20)
        self.set_auto_page_break(True, 20)
        self.set_title(_plat(modele.get("titre")))
        self.set_author("DATATYM")
        self.alias_nb_pages()

    def header(self):
        y = 9
        if LOGO.exists():
            self.image(str(LOGO), x=self.l_margin, y=y, h=7)
        if LOGO_AGILTYM.exists():
            self.image(str(LOGO_AGILTYM), x=self.w - self.r_margin - 26, y=y, h=6.2)
        self.set_xy(self.l_margin, y + 8)
        self.set_font("sans", "", 7.5)
        self.set_text_color(107, 114, 128)
        self.cell(0, 4, _plat(self.m.get("en_tete")), align="R")
        self.set_draw_color(*_rvb(BLEU))
        self.set_line_width(0.4)
        self.line(self.l_margin, y + 13, self.w - self.r_margin, y + 13)
        self.set_y(self.t_margin)

    def footer(self):
        self.set_y(-13)
        self.set_draw_color(227, 232, 239)
        self.set_line_width(0.2)
        self.line(self.l_margin, self.get_y() - 1, self.w - self.r_margin, self.get_y() - 1)
        self.set_font("sans", "", 7.5)
        self.set_text_color(107, 114, 128)
        self.cell(0, 5, _plat(self.m.get("pied") or "Document interne — Confidentiel"), align="C")
        self.set_x(self.l_margin)
        self.cell(0, 5, f"{self.page_no()} / {{nb}}", align="R")

    # ---------------------------------------------------------------- blocs
    def texte(self, t, taille=11, style="", couleur=(17, 17, 17), align="J", hauteur=None):
        self.set_font("serif", style, taille)
        self.set_text_color(*couleur)
        self.multi_cell(0, hauteur or taille * 0.5, str(t or ""), align=align, markdown=True, new_x="LMARGIN", new_y="NEXT")

    def titre(self, t, niveau):
        tailles = {1: 15, 2: 12.5, 3: 11.5}
        couleur = _rvb(MARINE) if niveau == 1 else _rvb(BLEU)
        if self.will_page_break(22):  # pas de titre seul en bas de page
            self.add_page()
        self.ln(4 if niveau == 1 else 2)
        self.texte(_plat(t), tailles.get(niveau, 11.5), "B", couleur, "L")
        self.ln(1.5)

    def liste(self, b):
        self.set_font("serif", "", 11)
        self.set_text_color(17, 17, 17)
        for k, item in enumerate(b.get("items") or []):
            puce = f"{k + 1}." if b.get("numerotee") else "•"
            self.set_x(self.l_margin + 3)
            self.cell(6, 5.5, puce)
            self.multi_cell(0, 5.5, str(item), align="J", markdown=True, new_x="LMARGIN", new_y="NEXT")
        self.ln(1.5)

    def tableau(self, b, numero):
        if b.get("legende"):
            if self.will_page_break(20):
                self.add_page()
            self.texte(f"Tableau {numero}. {_plat(b['legende'])}", 9, "B", _rvb(MARINE), "L", 4.5)
            self.ln(0.5)
        taille = min(float(b.get("taille") or 10), 10) * 0.85
        larg = b.get("largeurs")
        cols = b.get("colonnes") or []
        if not cols:
            return
        largeurs = tuple(larg) if larg and len(larg) == len(cols) else None
        self.set_font("sans", "", taille)
        self.set_text_color(17, 17, 17)
        self.set_draw_color(208, 215, 226)
        self.set_line_width(0.15)
        entete = FontFace(emphasis="BOLD", color=(255, 255, 255), fill_color=_rvb(MARINE))
        with self.table(col_widths=largeurs, headings_style=entete, line_height=taille * 0.48 + 0.9, text_align="LEFT",
                        markdown=True, cell_fill_color=_rvb(GRIS), cell_fill_mode="ROWS", padding=1.2,
                        first_row_as_headings=True) as t:
            for ligne in [cols] + (b.get("lignes") or []):
                r = t.row()
                for k in range(len(cols)):
                    r.cell(str(ligne[k]) if k < len(ligne) else "")
        self.ln(3)

    def chiffres(self, b):
        items = b.get("items") or []
        if not items:
            return
        if self.will_page_break(24):
            self.add_page()
        ecart = 3
        larg = (self.epw - ecart * (len(items) - 1)) / len(items)
        y = self.get_y() + 1
        for k, i in enumerate(items):
            x = self.l_margin + k * (larg + ecart)
            self.set_fill_color(*_rvb(BLEU_CLAIR))
            self.rect(x, y, larg, 19, "F")
            self.set_xy(x + 2, y + 2.5)
            self.set_font("sans", "B", 13)
            self.set_text_color(*_rvb(BLEU))
            self.cell(larg - 4, 7, _plat(i.get("valeur")), align="C")
            self.set_xy(x + 2, y + 10)
            self.set_font("sans", "", 7.5)
            self.set_text_color(75, 85, 99)
            self.multi_cell(larg - 4, 3.4, _plat(i.get("libelle")), align="C")
        self.set_xy(self.l_margin, y + 22)

    def image_bloc(self, b, numero):
        chemin = Path(b.get("chemin") or "")
        if not chemin.is_absolute():
            chemin = DONNEES_DIR / chemin
        if not chemin.exists():
            return False
        largeur = min(float(b.get("largeur_cm") or 15) * 10, self.epw)
        from PIL import Image
        with Image.open(chemin) as im:
            hauteur = largeur * im.height / im.width
        if self.will_page_break(hauteur + 10):
            self.add_page()
        self.image(str(chemin), x=self.l_margin + (self.epw - largeur) / 2, w=largeur)
        if b.get("legende"):
            self.ln(1)
            self.texte(f"Graphique {numero}. {_plat(b['legende'])}", 9, "I", (75, 85, 99), "C", 4.5)
        self.ln(2)
        return True


def modele_vers_pdf(modele, chemin):
    """Écrit le PDF du document (même contenu que le Word) dans chemin et le renvoie."""
    d = _Doc(modele)
    d.add_page()
    # couverture
    d.ln(38)
    d.texte(_plat(modele.get("surtitre")).upper(), 10, "B", _rvb(BLEU), "L", 5)
    d.ln(2)
    d.texte(_plat(modele.get("titre")), 24, "B", _rvb(MARINE), "L", 11)
    d.ln(1)
    d.texte(_plat(modele.get("sous_titre")), 15, "", _rvb(MARINE), "L", 7.5)
    d.ln(5)
    for ligne in modele.get("meta") or []:
        d.texte(_plat(ligne), 10, "", (75, 85, 99), "L", 5)
    d.ln(4)
    d.set_draw_color(*_rvb(BLEU))
    d.set_line_width(1)
    d.line(d.l_margin, d.get_y(), d.w - d.r_margin, d.get_y())
    sections = modele.get("sections") or []
    if modele.get("sommaire"):
        d.ln(12)
        d.titre("Sommaire", 1)
        for s in sections:
            if s.get("titre") and (s.get("niveau") or 1) == 1:
                d.texte(_plat(s["titre"]), 11, "", (17, 17, 17), "L", 6)
    d.add_page()
    n_tab = n_img = 0
    for s in sections:
        if s.get("titre"):
            d.titre(s["titre"], s.get("niveau") or 1)
        for b in s.get("blocs") or []:
            t = b.get("type")
            if t == "p":
                style = b.get("style") or "normal"
                if style == "note":
                    d.texte(b.get("texte"), 9.5, "I", (75, 85, 99))
                elif style == "gras":
                    d.texte(b.get("texte"), 11, "B")
                else:
                    d.texte(b.get("texte"))
                d.ln(1.8)
            elif t == "liste":
                d.liste(b)
            elif t == "tableau":
                n_tab += 1 if b.get("legende") else 0
                d.tableau(b, n_tab)
            elif t == "chiffres":
                d.chiffres(b)
            elif t == "image":
                if d.image_bloc(b, n_img + 1):
                    n_img += 1 if b.get("legende") else 0
            elif t == "titre":
                d.titre(b.get("texte"), 3)
    chemin = Path(chemin)
    chemin.parent.mkdir(parents=True, exist_ok=True)
    d.output(str(chemin))
    return chemin


def docx_vers_pdf(chemin_docx, chemin, en_tete=""):
    """Document Word sans modèle (documents terrain, document d'origine importé) : paragraphes, titres, listes et
    tableaux repris dans l'ordre du fichier, avec la charte du PDF (les images et mises en page fines ne sont pas reprises)."""
    from docx import Document
    from docx.table import Table
    from docx.text.paragraph import Paragraph
    src = Document(str(chemin_docx))
    titre = next((p.text for p in src.paragraphs if p.text.strip()), Path(chemin_docx).stem)
    d = _Doc({"titre": titre, "en_tete": en_tete, "pied": "Datatym"})
    d.add_page()
    n_tab = 0

    def texte_md(par):
        morceaux = []
        for r in par.runs:
            x = r.text.replace("**", "")
            morceaux.append(f"**{x}**" if r.bold and x.strip() else x)
        return "".join(morceaux).replace("****", "")

    for el in src.element.body.iterchildren():
        tag = el.tag.rsplit("}", 1)[-1]
        if tag == "p":
            par = Paragraph(el, src)
            if not par.text.strip():
                d.ln(2)
                continue
            style = (par.style.name or "").lower() if par.style is not None else ""
            if style.startswith(("heading", "titre", "title")):
                niveau = int(re.sub(r"\D", "", style) or 1) if not style.startswith("title") else 1
                d.titre(par.text, min(niveau, 3))
            elif "list" in style or "liste" in style:
                d.liste({"items": [texte_md(par)]})
            else:
                d.texte(texte_md(par), 10.5)
                d.ln(1.2)
        elif tag == "tbl":
            tab = Table(el, src)
            lignes = [[c.text for c in r.cells] for r in tab.rows]
            if lignes and lignes[0]:
                larg = max(len(l) for l in lignes)
                lignes = [l + [""] * (larg - len(l)) for l in lignes]
                d.tableau({"colonnes": lignes[0], "lignes": lignes[1:], "taille": 9}, n_tab)
    chemin = Path(chemin)
    chemin.parent.mkdir(parents=True, exist_ok=True)
    d.output(str(chemin))
    return chemin
