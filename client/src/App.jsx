import React, { useMemo, useState } from 'react';
import { createGenerationTask, fetchGenerationTask } from './api.js';

const HISTORY_KEY = 'ai-image-studio-history-v2';
const MAX_HISTORY = 12;

const styleOptions = [
  { value: 'cinematic', label: '电影感' },
  { value: 'anime', label: '动漫插画' },
  { value: 'product', label: '产品海报' },
  { value: 'watercolor', label: '水彩童话' },
  { value: 'cyberpunk', label: '赛博朋克' },
  { value: 'minimal', label: '极简高级' },
  { value: 'chinese', label: '国风诗意' }
];

const examples = [
  '一只戴着宇航头盔的橘猫，漂浮在月球基地窗边，窗外是蓝色地球',
  '未来城市里的咖啡馆招牌设计，温暖灯光，雨夜街景，电影感',
  '一款高端智能水杯的电商主图，纯净背景，科技感光影',
  '春天山谷里的治愈系小木屋，花海、溪流、柔和晨光'
];

function readHistory() {
  try {
    const value = JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]');
    return Array.isArray(value) ? value.slice(0, MAX_HISTORY) : [];
  } catch {
    return [];
  }
}

function saveHistory(items) {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(items.slice(0, MAX_HISTORY)));
  } catch {
    // Browsing still works if storage is unavailable.
  }
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForResult(taskId, onProgress) {
  const maxAttempts = 80;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    await delay(attempt === 1 ? 1200 : 3000);
    const task = await fetchGenerationTask(taskId);
    onProgress(task.status);

    if (task.status === 'SUCCEEDED') {
      if (!task.imageUrl) throw new Error('任务已完成，但没有返回图片地址。');
      return task;
    }

    if (['FAILED', 'CANCELED', 'UNKNOWN'].includes(task.status)) {
      throw new Error(task.message || '图片生成失败，请调整描述后重试。');
    }
  }

  throw new Error('生成等待时间过长。任务可能仍在处理，请稍后重新尝试。');
}

export default function App() {
  const [prompt, setPrompt] = useState(examples[0]);
  const [style, setStyle] = useState('cinematic');
  const [size, setSize] = useState('1024x1024');
  const [quality, setQuality] = useState('medium');
  const [isGenerating, setIsGenerating] = useState(false);
  const [generationStatus, setGenerationStatus] = useState('');
  const [result, setResult] = useState(null);
  const [items, setItems] = useState(readHistory);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const promptCount = useMemo(() => prompt.trim().length, [prompt]);

  function commitHistory(item) {
    const nextItems = [item, ...items.filter((entry) => entry.id !== item.id)].slice(0, MAX_HISTORY);
    setItems(nextItems);
    saveHistory(nextItems);
  }

  async function onSubmit(event) {
    event.preventDefault();
    setError('');
    setNotice('');
    setIsGenerating(true);
    setGenerationStatus('正在提交任务');
    setResult(null);

    const input = { prompt: prompt.trim(), style, size, quality };

    try {
      const created = await createGenerationTask(input);
      setGenerationStatus('AI 正在绘制你的画面');
      const completed = await waitForResult(created.taskId, (status) => {
        setGenerationStatus(status === 'RUNNING' ? 'AI 正在绘制你的画面' : '任务排队中');
      });

      const item = {
        id: created.taskId,
        ...input,
        model: completed.model || created.model,
        imageUrl: completed.imageUrl,
        status: 'succeeded',
        createdAt: new Date().toISOString()
      };

      setResult(item);
      commitHistory(item);
      setNotice('生成完成。图片服务返回的是临时链接，请及时打开原图保存。');
    } catch (err) {
      setError(err.message || '生成失败');
    } finally {
      setIsGenerating(false);
      setGenerationStatus('');
    }
  }

  async function copyImageUrl() {
    try {
      await navigator.clipboard.writeText(result.imageUrl);
      setNotice('图片链接已复制。');
    } catch {
      setNotice('当前浏览器无法自动复制，请点击“打开原图”后从地址栏复制。');
    }
  }

  function clearHistory() {
    setItems([]);
    saveHistory([]);
    setNotice('本机浏览历史已清空。');
  }

  return (
    <main className="page-shell">
      <section className="hero-card">
        <div className="hero-copy">
          <p className="eyebrow">AI Text to Image Mini App</p>
          <h1>AI生图</h1>
          <p className="subtitle">输入创意描述，选择风格、比例和质量。</p>
          <div className="hero-stats">
            <span>React 前端</span>
            <span>Vercel Functions</span>
            <span>手机端可访问</span>
          </div>
        </div>
        <div className="orb-wrap" aria-hidden="true">
          <div className="orb orb-a" />
          <div className="orb orb-b" />
          <div className="orb-card">Prompt → Image</div>
        </div>
      </section>

      <section className="workspace">
        <form className="creator-panel" onSubmit={onSubmit}>
          <div className="panel-title">
            <div>
              <p className="eyebrow">Create</p>
              <h2>描述你的画面</h2>
            </div>
            <span className="counter">{promptCount}/600</span>
          </div>

          <textarea
            value={prompt}
            onChange={(event) => setPrompt(event.target.value)}
            placeholder="例如：一只在霓虹城市屋顶弹钢琴的白色狐狸，雨夜，电影灯光"
            maxLength={600}
          />

          <div className="chips">
            {examples.map((example) => (
              <button type="button" key={example} onClick={() => setPrompt(example)}>
                {example.slice(0, 18)}...
              </button>
            ))}
          </div>

          <div className="control-grid">
            <label>
              风格
              <select value={style} onChange={(event) => setStyle(event.target.value)}>
                {styleOptions.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </label>
            <label>
              尺寸
              <select value={size} onChange={(event) => setSize(event.target.value)}>
                <option value="1024x1024">方图 1024×1024</option>
                <option value="1536x1024">横图 16:9</option>
                <option value="1024x1536">竖图 9:16</option>
              </select>
            </label>
            <label>
              质量
              <select value={quality} onChange={(event) => setQuality(event.target.value)}>
                <option value="low">快速 / Low</option>
                <option value="medium">均衡 / Medium</option>
                <option value="high">精细 / High</option>
                <option value="auto">自动 / Auto</option>
              </select>
            </label>
          </div>

          {error && <div className="error-box" role="alert">{error}</div>}
          {notice && <div className="notice-box" role="status">{notice}</div>}

          <button className="generate-button" type="submit" disabled={isGenerating || promptCount < 4}>
            {isGenerating ? generationStatus || '正在生成中...' : '生成图片'}
            <span className="button-glow" />
          </button>
        </form>

        <section className="preview-panel">
          <div className="panel-title">
            <div>
              <p className="eyebrow">Preview</p>
              <h2>生成结果</h2>
            </div>
          </div>

          <div className={`image-stage ${isGenerating ? 'loading' : ''}`}>
            {isGenerating && (
              <div className="loader">
                <span />
                <p>{generationStatus || 'AI 正在绘制你的画面'}</p>
                <small>生成通常需要几十秒，请保持页面开启</small>
              </div>
            )}
            {!isGenerating && result?.imageUrl && (
              <img src={result.imageUrl} alt={result.prompt} />
            )}
            {!isGenerating && !result?.imageUrl && (
              <div className="empty-state">
                <div className="empty-icon">✦</div>
                <p>生成后的图片会显示在这里</p>
              </div>
            )}
          </div>

          {result?.imageUrl && (
            <div className="result-actions">
              <a href={result.imageUrl} target="_blank" rel="noreferrer">打开原图</a>
              <button type="button" onClick={copyImageUrl}>复制图片链接</button>
            </div>
          )}
        </section>
      </section>

      <section className="history-section">
        <div className="section-head">
          <div>
            <p className="eyebrow">Gallery</p>
            <h2>本机最近生成</h2>
          </div>
          {items.length > 0 && <button type="button" className="ghost-button" onClick={clearHistory}>清空</button>}
        </div>

        <div className="gallery-grid">
          {items.length === 0 && <p className="muted">还没有生成记录。</p>}
          {items.map((item) => (
            <article className="gallery-card" key={item.id} onClick={() => setResult(item)}>
              <div className="thumb">
                {item.imageUrl ? <img src={item.imageUrl} alt={item.prompt} loading="lazy" /> : <span>{item.status}</span>}
              </div>
              <h3>{item.prompt}</h3>
              <p>{item.style} · {item.size} · {item.quality}</p>
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}
