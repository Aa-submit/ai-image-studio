const configuredBaseUrl = String(import.meta.env.VITE_API_BASE_URL || '').trim();
const API_BASE_URL = configuredBaseUrl.replace(/\/$/, '');

async function request(path, options = {}) {
  let response;

  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
      ...options
    });
  } catch {
    throw new Error('无法连接生图服务，请检查网络或部署配置。');
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.message || `请求失败（${response.status}）`);
  }
  return data;
}

export function createGenerationTask(payload) {
  return request('/api/generate', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

export function fetchGenerationTask(taskId) {
  return request(`/api/task?id=${encodeURIComponent(taskId)}`);
}
