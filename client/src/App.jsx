import React, { useEffect, useMemo, useState } from 'react';
import { fetchGenerations, fetchModelOptions, generateImage } from './api.js';

const styleOptions = [
  { value: 'cinematic', label: '电影感' },
  { value: 'anime', label: '动漫插画' },
  { value: 'product', label: '产品海报' },
  { value: 'watercolor', label: '水彩童话' },
  { value: 'cyberpunk', label: '赛博朋克' },
  { value: 'minimal', label: '极简高级' },
  { value: 'chinese', label: '国风诗意' }
];

const fallbackModelOptions = [
  {
    value: 'wanx-v1',
    label: 'WanX V1（默认 / 免费额度优先）',
    description: '稳定文生图模型，账号有免费额度时会自动优先抵扣。'
  },
  {
    value: 'wanx2.1-t2i-turbo',
    label: 'WanX 2.1 Turbo（更快）',
    description: '更快的万相文生图模型，额度与价格以百炼控制台为准。'
  }
];

const examples = [
  '一只戴着宇航头盔的橘猫，漂浮在月球基地窗边，窗外是蓝色地球',
  '未来城市里的咖啡馆招牌设计，温暖灯光，雨夜街景，电影感',
  '一款高端智能水杯的电商主图，纯净背景，科技感光影',
  '春天山谷里的治愈系小木屋，花海、溪流、柔和晨光'
];

const loadingTips = [
  '正在理解你的创意描述',
  '正在组织画面构图与风格',
  '正在调用万相模型生成图片',
  '正在等待高清结果返回'
];

export default function App() {
  const [prompt, setPrompt] = useState(examples[0]);
  const [style, setStyle] = useState('cinematic');
  const [size, setSize] = useState('1024x1024');
  const [quality, setQuality] = useState('medium');
  const [model, setModel] = useState('wanx-v1');
  const [modelOptions, setModelOptions] = useState(fallbackModelOptions);
  const [isGenerating, setIsGenerating] = useState(false);
  const [result, setResult] = useState(null);
  const [items, setItems] = useState([]);
  const [error, setError] = useState('');
  const [loadingIndex, setLoadingIndex] = useState(0);

  const promptCount = useMemo(() => prompt.trim().length, [prompt]);
  const loadingTip = loadingTips[loadingIndex % loadingTips.length];

  async function loadHistory() {
    try {
      const data = await fetchGenerations();
      setItems(data.items || []);
    } catch (err) {
      console.warn(err.message);
    }
  }

  useEffect(() => {
    loadHistory();

    fetchModelOptions().then((data) => {
      const nextModels = Array.isArray(data.models) && data.models.length > 0 ? data.models : fallbackModelOptions;
      setModelOptions(nextModels);
      setModel(data.defaultModel || nextModels[0]?.value || 'wanx-v1');
    }).catch(() => {
      setModelOptions(fallbackModelOptions);
      setModel('wanx-v1');
    });
  }, []);


  useEffect(() => {
    if (!isGenerating) {
      setLoadingIndex(0);
      return undefined;
    }

    const timer = window.setInterval(() => {
      setLoadingIndex((current) => current + 1);
    }, 3000);

    return () => window.clearInterval(timer);
  }, [isGenerating]);

  async function onSubmit(event) {
    event.preventDefault();
    setError('');
    setIsGenerating(true);
    setResult(null);

    try {
      const data = await generateImage({ prompt, style, size, quality, model });
      setResult(data.item);
      setItems((current) => [data.item, ...current.filter((item) => item.id !== data.item.id)].slice(0, 12));
    } catch (err) {
      setError(err.message || '生成失败');
    } finally {
      setIsGenerating(false);
    }
  }

  return (
    <main className="page-shell">
      <section className="hero-card">
        <div className="hero-copy">
          <p className="eyebrow">AI Image Portfolio Project</p>
          <h1>AI生图工作室</h1>
          <p className="subtitle">手机打开网址即可体验：输入创意描述，选择风格、尺寸、质量和模型，默认使用 WanX V1 免费额度优先模型。</p>
          <div className="hero-stats">
            <span>Vercel 全栈部署</span>
            <span>Serverless API</span>
            <span>WanX V1 默认</span>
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
            <span className="counter">{promptCount}/1200</span>
          </div>

          <textarea
            value={prompt}
            onChange={(event) => setPrompt(event.target.value)}
            placeholder="例如：一只在霓虹城市屋顶弹钢琴的白色狐狸，雨夜，电影灯光"
            maxLength={1200}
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
              模型
              <select value={model} onChange={(event) => setModel(event.target.value)}>
                {modelOptions.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </label>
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

          <div className="model-hint">
            默认模型：<strong>wanx-v1</strong>。免费额度由阿里云百炼账号自动抵扣，建议在百炼控制台开启“免费额度用完即停”。
          </div>

          {error && <div className="error-box">{error}</div>}

          <button className="generate-button" type="submit" disabled={isGenerating || promptCount < 4}>
            {isGenerating ? '正在生成中...' : '生成图片'}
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
                <p>{loadingTip}</p>
                <small>首次生成可能需要 20～90 秒，请保持页面打开</small>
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
              <button type="button" onClick={() => navigator.clipboard.writeText(result.imageUrl)}>复制图片链接</button>
            </div>
          )}
        </section>
      </section>

      <section className="history-section">
        <div className="section-head">
          <div>
            <p className="eyebrow">Gallery</p>
            <h2>最近生成</h2>
          </div>
          <button type="button" className="ghost-button" onClick={loadHistory}>刷新</button>
        </div>

        <div className="gallery-grid">
          {items.length === 0 && <p className="muted">还没有生成记录。</p>}
          {items.map((item) => (
            <article className="gallery-card" key={item.id}>
              <div className="thumb">
                {item.imageUrl ? <img src={item.imageUrl} alt={item.prompt} /> : <span>{item.status}</span>}
              </div>
              <h3>{item.prompt}</h3>
              <p>{item.model || 'wanx-v1'} · {item.style} · {item.size} · {item.quality}</p>
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}
