export function setApiHeaders(res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  res.setHeader('X-Content-Type-Options', 'nosniff');
}

export function sendJson(res, statusCode, data) {
  setApiHeaders(res);
  return res.status(statusCode).json(data);
}

export function methodNotAllowed(res, allowed) {
  res.setHeader('Allow', allowed);
  return sendJson(res, 405, { message: `仅支持 ${allowed} 请求。` });
}

export function parseRequestBody(req) {
  if (!req.body) return {};
  if (typeof req.body === 'object') return req.body;

  try {
    return JSON.parse(req.body);
  } catch {
    return {};
  }
}
