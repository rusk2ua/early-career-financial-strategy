// Admin sign-in with Cognito (authorization code + PKCE, invitation only). Tokens last until the tab closes.
import { CONFIG } from './config.js';

const HOME = location.origin + '/stats/';
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const random = (n) => b64(crypto.getRandomValues(new Uint8Array(n)));
const load = (k) => JSON.parse(sessionStorage.getItem(k) || 'null');

export async function signIn() {
  const verifier = random(48), state = random(16);
  sessionStorage.setItem('pkce', JSON.stringify({ verifier, state }));
  const challenge = b64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  location.assign(`https://${CONFIG.domain}/oauth2/authorize?` + new URLSearchParams({ response_type: 'code', client_id: CONFIG.client, redirect_uri: HOME, scope: 'openid email', code_challenge_method: 'S256', code_challenge: challenge, state }));
}
export function signOut() {
  sessionStorage.clear();
  location.assign(`https://${CONFIG.domain}/logout?` + new URLSearchParams({ client_id: CONFIG.client, logout_uri: HOME }));
}
async function request(params) {
  const r = await fetch(`https://${CONFIG.domain}/oauth2/token`, { method: 'POST', body: new URLSearchParams({ client_id: CONFIG.client, ...params }) });
  if (!r.ok) throw new Error('sign-in failed');
  const t = await r.json();
  const tokens = { id: t.id_token, refresh: t.refresh_token || load('tokens')?.refresh, until: Date.now() + (t.expires_in - 60) * 1000 };
  sessionStorage.setItem('tokens', JSON.stringify(tokens));
  return tokens;
}
/** Finish a sign-in if we just came back from one. */
export async function finish() {
  const q = new URLSearchParams(location.search), saved = load('pkce');
  if (!q.has('code')) return;
  history.replaceState(null, '', '/stats/');
  sessionStorage.removeItem('pkce');
  if (saved && saved.state === q.get('state')) await request({ grant_type: 'authorization_code', code: q.get('code'), redirect_uri: HOME, code_verifier: saved.verifier });
}
/** The current sign-in token, or null. */
export async function token() {
  let t = load('tokens');
  if (t && Date.now() > t.until) {
    try { t = await request({ grant_type: 'refresh_token', refresh_token: t.refresh }); } catch { sessionStorage.removeItem('tokens'); t = null; }
  }
  return t && t.id;
}
export const emailOf = (id) => JSON.parse(atob(id.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).email || '';
