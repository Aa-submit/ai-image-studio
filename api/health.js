import { methodNotAllowed, sendJson } from '../shared/http.js';

export default function handler(req, res) {
  if (req.method !== 'GET') return methodNotAllowed(res, 'GET');

  return sendJson(res, 200, {
    ok: true,
    provider: 'DashScope Wanx',
    configured: Boolean(process.env.DASHSCOPE_API_KEY?.trim())
  });
}
