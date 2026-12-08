import { describe, expect, it } from 'vitest';
import { adresseSperren, ipOeffentlich } from '../src/netzsperre.js';

describe('E275: Netzsperre des Renderers', () => {
  it('private, Loopback, Link-local, CGNAT, ULA, gemappte Adressen sind gesperrt', () => {
    for (const ip of ['10.1.2.3', '127.0.0.1', '169.254.169.254', '172.20.0.5', '192.168.1.1', '100.64.0.1', '0.0.0.0', '::1', 'fd00::1', 'fe80::1', '::ffff:10.0.0.1', '::ffff:a00:1', '224.0.0.1'])
      expect(ipOeffentlich(ip), ip).toBe(false);
    for (const ip of ['1.1.1.1', '104.21.3.4', '2606:4700::1111']) expect(ipOeffentlich(ip), ip).toBe(true);
  });

  it('Namen ohne Punkt (Docker-Dienste), .local, fremde Protokolle und Zugangsdaten werden abgelehnt', async () => {
    const auf = async () => ['1.1.1.1'];
    expect(await adresseSperren('http://dorf:3000/api', { aufloesen: auf })).toMatch(/nicht öffentlich/);
    expect(await adresseSperren('http://werkstatt.local/', { aufloesen: auf })).toMatch(/nicht öffentlich/);
    expect(await adresseSperren('file:///etc/passwd', { aufloesen: auf })).toMatch(/Protokoll/);
    expect(await adresseSperren('https://a:b@example.com/', { aufloesen: auf })).toMatch(/Zugangsdaten/);
    expect(await adresseSperren('http://[::1]:3000/', { aufloesen: auf })).toMatch(/nicht öffentlich/);
    expect(await adresseSperren('https://example.com/', { aufloesen: auf })).toBeNull();
  });

  it('nach der DNS-Auflösung: ein öffentlicher Name, der auf eine private Adresse zeigt, ist gesperrt', async () => {
    expect(await adresseSperren('https://boese.example/', { aufloesen: async () => ['93.184.216.34', '10.0.0.7'] })).toMatch(/10\.0\.0\.7/);
    expect(await adresseSperren('https://weg.example/', { aufloesen: async () => { throw new Error('ENOTFOUND'); } })).toMatch(/nicht gefunden/);
  });
});
