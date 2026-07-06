const MODEL_OPTIONS = [
  {
    value: 'wanx-v1',
    label: 'WanX V1（默认 / 免费额度优先）',
    description: '适合稳定体验，命中账号免费额度时自动抵扣。'
  },
  {
    value: 'wanx2.1-t2i-turbo',
    label: 'WanX 2.1 Turbo（更快）',
    description: '适合更快生成；具体免费额度和价格以百炼控制台为准。'
  }
];

export default function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ message: 'Method Not Allowed' });
  }

  return res.status(200).json({
    defaultModel: process.env.WANX_MODEL || 'wanx-v1',
    models: MODEL_OPTIONS
  });
}
