// Avisos da área do corretor e da gestão, sem serviço pago:
// 1) Web Push (padrão dos navegadores, chave VAPID própria). O aviso vai sem conteúdo: o celular
//    mostra "novidade nas propostas" e, ao tocar, abre a tela certa. Assim não precisa criptografar nada.
// 2) E-mail pela caixa da administração da YES (SMTP da Umbler: SMTP_USER + SMTP_PASS na Vercel).
//    Sem SMTP, tenta o Resend (RESEND_API_KEY). Sem nenhum dos dois, não envia e-mail.
// Falhas aqui nunca derrubam o CRM.
import crypto from 'node:crypto';
import net from 'node:net';
import tls from 'node:tls';
import { parse, redis } from './redis.js';

export const VAPID_PUBLIC = 'BPbtMwCO-t6CJK7dKZp6oV-xA_fS41Eo4rQdG_iXsRui_vCJzSTF9tmxP8hO_9hSbhovzmRoGE3h7wZ6l0MPn4c';
const VAPID_D = process.env.VAPID_PRIVATE_D || '';
const SUBJECT = 'mailto:' + (process.env.NOTIFY_FROM_EMAIL || 'adm@construtorayes.com.br');
const PUSH_KEY = 'yes:push';
const SITE = process.env.SITE_URL || 'https://yesconstrutora.vercel.app';

const b64u = (buf) => Buffer.from(buf).toString('base64url');

function vapidKey() {
  const raw = Buffer.from(VAPID_PUBLIC, 'base64url');
  return crypto.createPrivateKey({ key: { kty: 'EC', crv: 'P-256', x: b64u(raw.subarray(1, 33)), y: b64u(raw.subarray(33, 65)), d: VAPID_D }, format: 'jwk' });
}

function vapidJwt(audience) {
  const header = b64u(JSON.stringify({ typ: 'JWT', alg: 'ES256' }));
  const body = b64u(JSON.stringify({ aud: audience, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: SUBJECT }));
  const sig = crypto.sign('sha256', Buffer.from(`${header}.${body}`), { key: vapidKey(), dsaEncoding: 'ieee-p1363' });
  return `${header}.${body}.${b64u(sig)}`;
}

/** Guarda a inscrição do aparelho. who = e-mail do corretor ou 'gestao'. */
export async function saveSubscription(who, subscription) {
  if (!subscription || typeof subscription.endpoint !== 'string' || !/^https:\/\//.test(subscription.endpoint)) return false;
  await redis(['HSET', PUSH_KEY, subscription.endpoint, JSON.stringify({ who: String(who).toLowerCase(), endpoint: subscription.endpoint, at: new Date().toISOString() })]);
  return true;
}

async function subscriptionsOf(who) {
  const flat = (await redis(['HGETALL', PUSH_KEY])) || [];
  const out = [];
  for (let i = 1; i < flat.length; i += 2) {
    const s = parse(flat[i]);
    if (s && s.who === String(who).toLowerCase()) out.push(s);
  }
  return out;
}

async function pushTo(who) {
  if (!VAPID_D) return 0;
  let sent = 0;
  for (const sub of await subscriptionsOf(who)) {
    try {
      const aud = new URL(sub.endpoint).origin;
      const res = await fetch(sub.endpoint, {
        method: 'POST',
        headers: { TTL: '86400', Urgency: 'high', 'Content-Length': '0', Authorization: `vapid t=${vapidJwt(aud)}, k=${VAPID_PUBLIC}` },
      });
      if (res.status === 404 || res.status === 410) await redis(['HDEL', PUSH_KEY, sub.endpoint]); // aparelho saiu
      else if (res.ok) sent++;
    } catch {
      /* segue para o próximo aparelho */
    }
  }
  return sent;
}

/** Envio SMTP mínimo (STARTTLS na 587 ou TLS direto na 465), sem bibliotecas. */
function smtpSend({ host, port, user, pass, from, to, subject, text }) {
  return new Promise((resolve) => {
    let sock = port === 465 ? tls.connect({ host, port, servername: host }) : net.connect({ host, port });
    let buf = '';
    let waiter = null;
    const done = (ok) => {
      try {
        sock.end();
      } catch {
        /* já fechado */
      }
      resolve(ok);
    };
    const timer = setTimeout(() => done(false), 15000);
    const onData = (d) => {
      buf += d.toString('utf8');
      // resposta completa: última linha "NNN texto" (sem hífen)
      const lines = buf.split('\r\n').filter(Boolean);
      const last = lines[lines.length - 1] || '';
      if (/^\d{3} /.test(last) && buf.endsWith('\r\n') && waiter) {
        const code = Number(last.slice(0, 3));
        const w = waiter;
        waiter = null;
        buf = '';
        w(code);
      }
    };
    const read = () => new Promise((r) => (waiter = r));
    const cmd = async (line) => {
      const p = read();
      sock.write(line + '\r\n');
      return p;
    };
    sock.on('data', onData);
    sock.on('error', () => {
      clearTimeout(timer);
      resolve(false);
    });
    const b64 = (v) => Buffer.from(v, 'utf8').toString('base64');
    const name = from.match(/^(.*)<(.+)>$/);
    const fromAddr = name ? name[2].trim() : from;
    (async () => {
      if ((await read()) !== 220) return done(false);
      if ((await cmd('EHLO yesconstrutora.vercel.app')) !== 250) return done(false);
      if (port !== 465) {
        if ((await cmd('STARTTLS')) !== 220) return done(false);
        sock.removeListener('data', onData);
        sock = tls.connect({ socket: sock, servername: host });
        sock.on('data', onData);
        sock.on('error', () => resolve(false));
        await new Promise((r) => sock.once('secureConnect', r));
        if ((await cmd('EHLO yesconstrutora.vercel.app')) !== 250) return done(false);
      }
      if ((await cmd('AUTH LOGIN')) !== 334) return done(false);
      if ((await cmd(b64(user))) !== 334) return done(false);
      if ((await cmd(b64(pass))) !== 235) return done(false);
      if ((await cmd(`MAIL FROM:<${fromAddr}>`)) !== 250) return done(false);
      for (const rcpt of to) if (![250, 251].includes(await cmd(`RCPT TO:<${rcpt}>`))) return done(false);
      if ((await cmd('DATA')) !== 354) return done(false);
      const headerFrom = name ? `=?UTF-8?B?${b64(name[1].trim())}?= <${fromAddr}>` : fromAddr;
      const body = b64(text).replace(/.{76}/g, '$&\r\n');
      const msg = [
        `From: ${headerFrom}`,
        `To: ${to.join(', ')}`,
        `Subject: =?UTF-8?B?${b64(subject)}?=`,
        `Date: ${new Date().toUTCString()}`,
        `Message-ID: <${crypto.randomUUID()}@construtorayes.com.br>`,
        'MIME-Version: 1.0',
        'Content-Type: text/plain; charset=UTF-8',
        'Content-Transfer-Encoding: base64',
        '',
        body,
        '.',
      ].join('\r\n');
      const ok = (await cmd(msg)) === 250;
      clearTimeout(timer);
      await cmd('QUIT').catch(() => 0);
      done(ok);
    })().catch(() => done(false));
  });
}

async function emailTo(to, subject, text, path) {
  if (!to.length) return false;
  const full = `${text}\n\nAbrir: ${SITE}${path}\n\nYES Construtora · aviso automático do sistema de propostas`;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  if (user && pass) {
    return smtpSend({
      host: process.env.SMTP_HOST || 'smtp.umbler.com',
      port: Number(process.env.SMTP_PORT || 587),
      user,
      pass,
      from: process.env.NOTIFY_FROM || `YES Construtora <${user}>`,
      to,
      subject,
      text: full,
    });
  }
  const key = process.env.RESEND_API_KEY;
  if (!key) return false;
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: process.env.NOTIFY_FROM || 'YES Construtora <onboarding@resend.dev>',
        to,
        subject,
        text: `${text}\n\nAbrir: ${SITE}${path}\n\nYES Construtora · aviso automático do sistema de propostas`,
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/** E-mails da gestão: NOTIFY_EMAILS (separados por vírgula) ou as contas Google de gestão aprovadas. */
async function gestaoEmails() {
  const fixed = String(process.env.NOTIFY_EMAILS || '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  if (fixed.length) return fixed;
  const flat = (await redis(['HGETALL', 'yes:users'])) || [];
  const out = [];
  for (let i = 1; i < flat.length; i += 2) {
    const u = parse(flat[i]);
    if (u && u.role === 'gestao' && u.status === 'aprovado' && u.email) out.push(String(u.email).toLowerCase());
  }
  return out;
}

/** Avisa a gestão (todos os aparelhos e e-mails da gestão). */
export async function notifyGestao(subject, text) {
  try {
    const emails = await gestaoEmails();
    await Promise.all([pushTo('gestao'), emailTo(emails, subject, text, '/admin/propostas')]);
  } catch {
    /* aviso é extra */
  }
}

/** Avisa só o corretor dono da proposta. */
export async function notifyBroker(email, subject, text) {
  if (!email) return;
  try {
    await Promise.all([pushTo(email), emailTo([String(email).toLowerCase()], subject, text, '/membros/propostas')]);
  } catch {
    /* aviso é extra */
  }
}
