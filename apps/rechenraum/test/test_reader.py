"""E259: dorfwerk.py – PDF ändern (PyMuPDF) und Word-Text ersetzen (python-docx).
Ohne PyMuPDF/python-docx lokal übersprungen – im Image laufen sie (rauchtest.py). Pakete aus einem Ordner: PYTHONPATH=…"""
import os
import shutil
import tempfile
import unittest

from test_dorfwerk import dw, hat_modul, pdf_mit_seiten


def im_ordner(f):
    def innen(self):
        alt = os.getcwd()
        d = tempfile.mkdtemp()
        os.chdir(d)
        try:
            return f(self)
        finally:
            os.chdir(alt)
            shutil.rmtree(d, ignore_errors=True)
    return innen


@unittest.skipUnless(hat_modul("pymupdf"), "PyMuPDF fehlt")
class PdfAendernTest(unittest.TestCase):
    def pdf(self, text_je_seite):
        import pymupdf
        doc = pymupdf.open()
        for t in text_je_seite:
            p = doc.new_page(width=595, height=842)
            p.insert_text((72, 120), t, fontsize=14, fontname="helv")
        doc.save("ein.pdf")
        return "ein.pdf"

    @im_ordner
    def test_markieren_notiz_freihand_sind_echte_anmerkungen(self):
        import pymupdf
        self.pdf(["Seite eins mit Text", "Seite zwei"])
        # PDF-Koordinaten (Ursprung unten links): Zeile bei y = 842-120
        ops = [
            {"art": "markieren", "seite": 1, "rechtecke": [[70, 842 - 125, 250, 842 - 105]], "farbe": "#ffd43b", "notiz": "wichtig"},
            {"art": "unterstreichen", "seite": 2, "rechtecke": [[70, 700, 200, 720]]},
            {"art": "notiz", "seite": 1, "punkt": [300, 700], "text": "Frage dazu"},
            {"art": "freihand", "seite": 2, "pfade": [[[100, 100], [150, 150], [200, 120]]], "breite": 2},
        ]
        r = dw.ausfuehren({"art": "pdf_aendern", "eingaben": ["ein.pdf"], "operationen": ops, "name": "aus.pdf"})
        self.assertTrue(r["ok"], r)
        doc = pymupdf.open(r["dateien"][0])
        # Seiten festhalten: Anmerkungen gehören zur Seite (sonst räumt Python sie zu früh weg)
        s1, s2 = doc[0], doc[1]
        a1 = list(s1.annots())
        a2 = list(s2.annots())
        self.assertEqual(sorted(a.type[1] for a in a1), ["Highlight", "Text"])
        self.assertEqual(sorted(a.type[1] for a in a2), ["Ink", "Underline"])
        h = next(a for a in a1 if a.type[1] == "Highlight")
        self.assertEqual(h.info["content"], "wichtig")
        # Markierung liegt auf der Textzeile (Seitenkoordinaten y ≈ 105–125)
        self.assertLess(abs(h.rect.y0 - 105), 3)

    @im_ordner
    def test_text_ersetzen_genau_einmal(self):
        import pymupdf
        self.pdf(["Der Termin ist am Montag.", "Anhang"])
        r = dw.ausfuehren({"art": "pdf_aendern", "eingaben": ["ein.pdf"], "operationen": [{"art": "text_ersetzen", "seite": 1, "alt": "Montag", "neu": "Dienstag"}]})
        self.assertTrue(r["ok"], r)
        t = pymupdf.open(r["dateien"][0])[0].get_text()
        self.assertIn("Dienstag", t)
        self.assertNotIn("Montag", t)
        # zweimal vorhanden → abgelehnt
        self.pdf(["Montag und Montag"])
        r = dw.ausfuehren({"art": "pdf_aendern", "eingaben": ["ein.pdf"], "operationen": [{"art": "text_ersetzen", "alt": "Montag", "neu": "x"}]})
        self.assertFalse(r["ok"])
        self.assertIn("2×", r["fehler"])
        # gibt es nicht
        r = dw.ausfuehren({"art": "pdf_aendern", "eingaben": ["ein.pdf"], "operationen": [{"art": "text_ersetzen", "alt": "Freitag", "neu": "x"}]})
        self.assertFalse(r["ok"])

    @im_ordner
    def test_seiten_drehen_loeschen_umsortieren(self):
        import pymupdf
        self.pdf(["A", "B", "C"])
        ops = [{"art": "drehen", "seite": 2, "grad": 90}, {"art": "loeschen", "seite": 1}, {"art": "reihenfolge", "seiten": [3, 2, 1]}]
        r = dw.ausfuehren({"art": "pdf_aendern", "eingaben": ["ein.pdf"], "operationen": ops})
        self.assertTrue(r["ok"], r)
        doc = pymupdf.open(r["dateien"][0])
        self.assertEqual([p.get_text().strip() for p in doc], ["C", "B"])
        self.assertEqual(doc[1].rotation, 90)
        r = dw.ausfuehren({"art": "pdf_aendern", "eingaben": ["ein.pdf"], "operationen": [{"art": "loeschen", "seite": 9}]})
        self.assertFalse(r["ok"])

    @im_ordner
    def test_ohne_textebene_ehrlich(self):
        with open("ein.pdf", "wb") as f:
            f.write(pdf_mit_seiten(1))
        r = dw.ausfuehren({"art": "pdf_aendern", "eingaben": ["ein.pdf"], "operationen": [{"art": "text_ersetzen", "alt": "Gibt es nicht", "neu": "x"}]})
        self.assertFalse(r["ok"])
        self.assertIn("steht so nicht", r["fehler"])


@unittest.skipUnless(hat_modul("docx"), "python-docx fehlt")
class DocxAendernTest(unittest.TestCase):
    @im_ordner
    def test_ersetzen_behaelt_formatierung(self):
        import docx
        d = docx.Document()
        p = d.add_paragraph()
        a = p.add_run("Abgabe am ")
        b = p.add_run("Freitag")
        b.bold = True
        p.add_run(" um 12 Uhr.")
        d.add_table(rows=1, cols=1).cell(0, 0).text = "In der Tabelle"
        d.save("ein.docx")
        r = dw.ausfuehren({"art": "docx_aendern", "eingaben": ["ein.docx"], "operationen": [{"art": "text_ersetzen", "alt": "Freitag", "neu": "Montag"}]})
        self.assertTrue(r["ok"], r)
        n = docx.Document(r["dateien"][0])
        self.assertEqual(n.paragraphs[0].text, "Abgabe am Montag um 12 Uhr.")
        self.assertTrue(n.paragraphs[0].runs[1].bold)
        # über Läufe hinweg
        r = dw.ausfuehren({"art": "docx_aendern", "eingaben": ["ein.docx"], "operationen": [{"art": "text_ersetzen", "alt": "am Freitag um", "neu": "bis"}]})
        self.assertTrue(r["ok"], r)
        self.assertEqual(docx.Document(r["dateien"][0]).paragraphs[0].text, "Abgabe bis 12 Uhr.")
        # Tabelle
        r = dw.ausfuehren({"art": "docx_aendern", "eingaben": ["ein.docx"], "operationen": [{"art": "text_ersetzen", "alt": "Tabelle", "neu": "Liste"}]})
        self.assertTrue(r["ok"], r)
        # gibt es nicht / nur Text ersetzen
        self.assertFalse(dw.ausfuehren({"art": "docx_aendern", "eingaben": ["ein.docx"], "operationen": [{"art": "text_ersetzen", "alt": "Sonntag", "neu": "x"}]})["ok"])
        self.assertFalse(dw.ausfuehren({"art": "docx_aendern", "eingaben": ["ein.docx"], "operationen": [{"art": "loeschen", "seite": 1}]})["ok"])


if __name__ == "__main__":
    unittest.main()
