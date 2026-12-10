// E294: Formeln in Markdown vorbereiten, damit remark-math sie sicher erkennt – Code bleibt unberührt.
//  - \( … \) → $…$, \[ … \] → eigener $$-Block
//  - eine Zeile, die nur aus $$ … $$ besteht → $$-Block (sonst setzt remark-math sie klein im Satz)
//  - Geldbeträge „5 $“ / „0,50 $“ → \$ (sonst würde der Text bis zum nächsten $ zur Formel)

/** Teilt Markdown in Code (``` / ~~~ Blöcke, `inline`) und übrigen Text. */
function zerlegen(text: string): { code: boolean; teil: string }[] {
  const teile: { code: boolean; teil: string }[] = [];
  const muster = /(^|\n)(```|~~~)[^\n]*\n[\s\S]*?(\n\2[^\n]*(?=\n|$)|$)|`+[^`\n]*`+/g;
  let letzt = 0;
  for (const m of text.matchAll(muster)) {
    const start = m.index! + (m[1] ? m[1].length : 0);
    if (start > letzt) teile.push({ code: false, teil: text.slice(letzt, start) });
    teile.push({ code: true, teil: text.slice(start, m.index! + m[0].length) });
    letzt = m.index! + m[0].length;
  }
  if (letzt < text.length) teile.push({ code: false, teil: text.slice(letzt) });
  return teile;
}

function block(inhalt: string, einzug = ''): string {
  return `\n${einzug}$$\n${einzug}${inhalt.trim()}\n${einzug}$$\n`;
}

function textTeil(t: string): string {
  return (
    t
      // \[ … \] (auch über mehrere Zeilen) → Block
      .replace(/\\\[([\s\S]+?)\\\]/g, (_m, f: string) => block(f))
      // \( … \) → inline
      .replace(/\\\(([\s\S]+?)\\\)/g, (_m, f: string) => `$${f.trim()}$`)
      // Zeile nur aus $$ … $$ → Block (Einzug bleibt, z. B. in Listen)
      .replace(/^([ \t>]*)\$\$([^\n$]+?)\$\$[ \t]*$/gm, (_m, einzug: string, f: string) => block(f, einzug).replace(/^\n/, '').replace(/\n$/, ''))
      // Geldbetrag: Ziffer, Leerzeichen, $ – und danach kein Formelanfang
      .replace(/(\d[  ])\$(?=[\s.,;:!?)\]]|$)/g, '$1\\$')
  );
}

export function matheVorbereiten(text: string): string {
  if (!text.includes('$') && !text.includes('\\(') && !text.includes('\\[')) return text;
  return zerlegen(text)
    .map((x) => (x.code ? x.teil : textTeil(x.teil)))
    .join('');
}
