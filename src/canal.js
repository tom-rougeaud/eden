// canal.js — canal de communication en direct entre la télécommande (téléphone) et la scène (écran AR).
// Conçu par Tom Rougeaud ; code écrit avec Claude (Sonnet 5.5).
// Utilise le « Realtime Broadcast » de Supabase : les messages passent en direct et ne sont JAMAIS enregistrés.
// La clé ci-dessous est la clé PUBLIQUE du projet (faite pour être visible dans une page web).
import { createClient } from '@supabase/supabase-js';

const URL_PROJET = 'https://idctzlupjkczmstdlyfn.supabase.co';
const CLE_PUBLIQUE = 'sb_publishable_AHqem_kIg_licGfKd8Y9Og__MNduLs3';
// Alphabet des codes : majuscules sans O, 0, I, 1, L (norme de Tom).
export const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export function codeAuHasard() {
  const o = crypto.getRandomValues(new Uint8Array(5));
  return Array.from(o, (n) => ALPHABET[n % ALPHABET.length]).join('');
}
export function codeValide(c) { return new RegExp('^[' + ALPHABET + ']{5}$').test(c); }

// Ouvre le canal « ar-CODE ». surMessage(evenement, contenu) est appelé à chaque message reçu.
export function ouvrirCanal(code, surMessage, surEtat) {
  const client = createClient(URL_PROJET, CLE_PUBLIQUE, { auth: { persistSession: false, autoRefreshToken: false } });
  const canal = client.channel('ar-' + code, { config: { broadcast: { self: false } } });
  ['cmd', 'etat'].forEach((ev) => canal.on('broadcast', { event: ev }, (m) => surMessage(ev, m.payload || {})));
  canal.subscribe((statut) => { if (surEtat) surEtat(statut); });
  return {
    envoyer(ev, contenu) { return canal.send({ type: 'broadcast', event: ev, payload: contenu }); },
    fermer() { client.removeChannel(canal); },
  };
}
