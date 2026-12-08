import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { Chess } from 'chess.js';
import { MOTIV_TEXT, type FehlerMotiv } from '@dorf/shared/schach';
import { DorfFehler } from '../fehler.js';
import type { Schachhaus } from './dienst.js';

/** E279–E281 – /api/schach/* (nur mit Sitzung; Schreibendes mit Origin wie überall) */
const Fen = z.string().min(10).max(100).refine((f) => {
  try {
    new Chess(f);
    return true;
  } catch {
    return false;
  }
}, 'Ungültige Stellung (FEN).');
const Motiv = z.enum(Object.keys(MOTIV_TEXT) as [FehlerMotiv, ...FehlerMotiv[]]);

export function schachRouten(app: FastifyInstance, s: Schachhaus) {
  app.get('/api/schach/faehigkeiten', async () => s.faehigkeiten());
  app.get('/api/schach/einstellungen', async () => s.einstellungen());
  app.put('/api/schach/einstellungen', async (req) => s.einstellungenSetzen(req.body));

  app.post('/api/schach/analyse', async (req) => {
    const b = z.object({ fen: Fen, tiefe: z.number().int().min(1).max(20).optional(), multipv: z.number().int().min(1).max(5).optional() }).strict().parse(req.body);
    return s.engine.analysieren(b);
  });

  app.get('/api/schach/partien', async (req) => s.partien(z.object({ anzahl: z.coerce.number().int().min(1).max(500).optional() }).parse(req.query).anzahl));
  app.get('/api/schach/partien/:id', async (req) => s.partie(z.object({ id: z.string().max(64) }).parse(req.params).id));
  app.put('/api/schach/partien/:id', async (req) => {
    const { id } = z.object({ id: z.string().max(64) }).parse(req.params);
    const b = req.body as { id?: string };
    if (b?.id !== id) throw new DorfFehler(400, 'Kennung passt nicht.');
    return s.partieSpeichern(req.body);
  });
  app.delete('/api/schach/partien/:id', async (req) => {
    s.partieLoeschen(z.object({ id: z.string().max(64) }).parse(req.params).id);
    return { ok: true };
  });

  app.get('/api/schach/fehler', async () => s.fehlerStatistik());

  app.get('/api/schach/raetsel/stand', async () => s.raetselStand());
  app.get('/api/schach/raetsel/naechstes', async (req) => {
    const q = z.object({ quelle: z.enum(['auto', 'eigen', 'lichess']).optional(), motiv: Motiv.optional(), thema: z.string().regex(/^[a-zA-Z0-9]{2,30}$/).optional() }).parse(req.query);
    return { raetsel: s.raetselNaechstes(q) };
  });
  app.post('/api/schach/raetsel/import', async () => s.raetselImportStarten());
  app.post('/api/schach/raetsel/:id', async (req) => {
    const { id } = z.object({ id: z.string().regex(/^(eigen_\d{1,12}|[0-9A-Za-z]{1,20})$/) }).parse(req.params);
    return s.raetselErgebnis(id, z.object({ geloest: z.boolean(), tipps: z.number().int().min(0).max(4).optional() }).strict().parse(req.body));
  });

  app.get('/api/schach/eroeffnung', async (req) => s.eroeffnung(z.object({ fen: Fen }).parse(req.query).fen));
  app.get('/api/schach/endspiel', async (req) => s.endspiel(z.object({ fen: Fen }).parse(req.query).fen));
  app.post('/api/schach/maia', async (req) => {
    const b = z.object({ fen: Fen, elo: z.number().int() }).strict().parse(req.body);
    return { zug: await s.maiaZug(b.fen, b.elo) };
  });
  // E286: Anteil eines Zugs bei Spielern dieser Stärke (Maia-Policy)
  app.post('/api/schach/maia/anteil', async (req) => {
    const b = z.object({ fen: Fen, elo: z.number().int(), zug: z.string().regex(/^[a-h][1-8][a-h][1-8][qrbn]?$/) }).strict().parse(req.body);
    return s.maiaAnteil(b.fen, b.elo, b.zug);
  });

  app.get('/api/schach/repertoire', async () => s.repertoire());
  app.post('/api/schach/repertoire/:id', async (req) => {
    const { id } = z.object({ id: z.string() }).parse(req.params);
    return s.repertoireErgebnis(id, z.object({ richtig: z.boolean() }).strict().parse(req.body).richtig);
  });
}
