import matter from 'gray-matter';
import { z } from 'zod';
import type { TelegramEinstellungen } from '@dorf/shared';
import type { VaultDienst } from '../vault/dienst.js';

export const TELEGRAM_PFAD = '00_Stadtordnung/telegram.md';
export const STANDARD: TelegramEinstellungen = { freigaben: true, entwuerfe: true, fehler: true, beendet: true, mails: false, moodle: true, erinnerungen: true, morgenzeitung: true, bank: true, abend: true, luecken: true, edgar: true };

const JaNein = z.preprocess((w) => (w === 'ja' ? true : w === 'nein' ? false : w), z.boolean());
const Schema = z.object({
  freigaben: JaNein.default(true),
  entwuerfe: JaNein.default(true), // seit E211 ohne Wirkung (bleibt, damit ältere Dateien gültig sind)
  fehler: JaNein.default(true),
  beendet: JaNein.default(true),
  mails: JaNein.default(false),
  moodle: JaNein.default(true),
  erinnerungen: JaNein.default(true),
  morgenzeitung: JaNein.default(true),
  bank: JaNein.default(true),
  abend: JaNein.default(true),
  luecken: JaNein.default(true),
  edgar: JaNein.default(true), // E310: Edgar per Telegram (Weg-Modus, Antworten, Anträge für den PC)
});

export async function einstellungenLaden(vault: VaultDienst): Promise<TelegramEinstellungen> {
  try {
    return Schema.parse(matter((await vault.lesen(TELEGRAM_PFAD)).inhalt).data);
  } catch {
    return { ...STANDARD };
  }
}

export async function einstellungenSetzen(vault: VaultDienst, e: TelegramEinstellungen) {
  const g = Schema.parse(e);
  const d = await vault.lesen(TELEGRAM_PFAD).catch(() => null);
  const m = d ? matter(d.inhalt) : { data: { titel: 'Telegram-Meldungen' }, content: '\n# Telegram-Meldungen\n' };
  const neu = matter.stringify(m.content, { ...m.data, ...g });
  await vault.schreiben(TELEGRAM_PFAD, neu, { basisVersion: d?.version });
  return g;
}
