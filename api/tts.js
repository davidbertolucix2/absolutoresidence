// Ferramenta interna (gestão): gera locução pelo AI Gateway da Vercel. Usada para o vídeo tutorial.
import { ADMIN_KEY } from './_lib/redis.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!ADMIN_KEY || req.query.key !== ADMIN_KEY) {
    res.status(401).json({ error: 'sem permissão' });
    return;
  }
  const r = await fetch('https://ai-gateway.vercel.sh/v4/ai/speech-model', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.AI_GATEWAY_API_KEY}`,
      'ai-gateway-protocol-version': '0.0.1',
      'ai-speech-model-specification-version': '4',
      'ai-model-id': String(req.query.model || 'openai/gpt-4o-mini-tts'),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      text: String(req.query.text || ''),
      voice: String(req.query.voice || 'onyx'),
      outputFormat: 'mp3',
      language: 'pt',
      instructions: String(req.query.instructions || 'Fale em português do Brasil, com sotaque brasileiro natural, tom amigável, claro e confiante, ritmo tranquilo de vídeo tutorial.'),
      speed: Number(req.query.speed || 1),
    }),
  });
  const text = await r.text();
  res.status(r.status).setHeader('Content-Type', 'application/json').send(text);
}
