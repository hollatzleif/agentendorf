import dns from 'node:dns/promises';
import net from 'node:net';

/**
 * E275: Netzsperre des allgemeinen Renderers. Er darf beliebige ÖFFENTLICHE Seiten laden – aber nie etwas im
 * Docker-Netz (dorf, werkstatt …), auf dem Server selbst oder in privaten Netzen (SSRF). Geprüft wird NACH der
 * DNS-Auflösung und für jede einzelne Anfrage (Weiterleitungen, Unterressourcen, fetch).
 */

/** Ist diese IP-Adresse öffentlich erreichbar (nicht privat, Loopback, Link-local, CGNAT, Multicast …)? */
export function ipOeffentlich(ip: string): boolean {
  let a = ip.trim().toLowerCase();
  if (a.startsWith('[') && a.endsWith(']')) a = a.slice(1, -1);
  const v4 = net.isIPv4(a) ? a : /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(a)?.[1];
  if (v4) {
    const [b1, b2] = v4.split('.').map(Number) as [number, number, number, number];
    if (b1 === 0 || b1 === 10 || b1 === 127) return false;
    if (b1 === 100 && b2 >= 64 && b2 <= 127) return false; // CGNAT
    if (b1 === 169 && b2 === 254) return false; // Link-local (Cloud-Metadaten)
    if (b1 === 172 && b2 >= 16 && b2 <= 31) return false;
    if (b1 === 192 && b2 === 168) return false;
    if (b1 === 192 && b2 === 0) return false; // 192.0.0.0/24, 192.0.2.0/24
    if (b1 === 198 && (b2 === 18 || b2 === 19)) return false; // Benchmark
    if (b1 >= 224) return false; // Multicast, reserviert, Broadcast
    return true;
  }
  if (!net.isIPv6(a)) return false;
  if (a === '::' || a === '::1') return false;
  if (a.startsWith('::ffff:')) return false; // gemappte Formen, die oben nicht erkannt wurden (hex)
  if (/^::/.test(a)) return false; // IPv4-kompatibel, veraltet
  if (/^f[cd]/.test(a)) return false; // ULA fc00::/7
  if (/^fe[89ab]/.test(a)) return false; // Link-local fe80::/10
  if (/^ff/.test(a)) return false; // Multicast
  if (/^64:ff9b:/.test(a)) return false; // NAT64 könnte auf private v4 zeigen
  if (/^2001:db8:/.test(a)) return false;
  return true;
}

export interface SperrOptionen {
  /** NUR für Tests: lokale Adressen erlauben */
  lokalErlaubt?: boolean;
  aufloesen?: (host: string) => Promise<string[]>;
}

const standardAufloesen = async (host: string) => (await dns.lookup(host, { all: true, verbatim: true })).map((x) => x.address);

/** Prüft eine Adresse; liefert einen Grund, wenn sie gesperrt ist, sonst null */
export async function adresseSperren(url: string, o: SperrOptionen = {}): Promise<string | null> {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return 'keine gültige Adresse';
  }
  if (u.protocol === 'data:' || u.protocol === 'blob:' || u.protocol === 'about:') return null; // bleibt im Browser
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return `Protokoll ${u.protocol} nicht erlaubt`;
  if (u.username || u.password) return 'Zugangsdaten in der Adresse nicht erlaubt';
  const host = u.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (o.lokalErlaubt) return null;
  if (net.isIP(host)) return ipOeffentlich(host) ? null : `Adresse ${host} ist nicht öffentlich`;
  if (!host.includes('.') || host.endsWith('.local') || host.endsWith('.internal') || host.endsWith('.localhost')) return `Host ${host} ist nicht öffentlich`;
  let ips: string[];
  try {
    ips = await (o.aufloesen ?? standardAufloesen)(host);
  } catch {
    return `Host ${host} nicht gefunden`;
  }
  if (!ips.length) return `Host ${host} nicht gefunden`;
  const schlecht = ips.find((ip) => !ipOeffentlich(ip));
  return schlecht ? `${host} zeigt auf eine nicht öffentliche Adresse (${schlecht})` : null;
}
