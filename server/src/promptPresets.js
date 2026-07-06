export const STYLE_PRESETS = {
  cinematic: 'cinematic lighting, rich details, dramatic composition, high-end concept art',
  anime: 'anime key visual, clean line art, vivid colors, expressive character design',
  product: 'premium product photography, clean background, realistic lighting, commercial poster quality',
  watercolor: 'soft watercolor illustration, paper texture, gentle colors, dreamy atmosphere',
  cyberpunk: 'cyberpunk city glow, neon lights, futuristic mood, high contrast',
  minimal: 'minimalist design, elegant composition, lots of negative space, clean modern aesthetic',
  chinese: 'modern Chinese illustration style, elegant oriental details, refined colors, poetic atmosphere'
};

export function buildImagePrompt({ prompt, style }) {
  const selectedStyle = STYLE_PRESETS[style] || STYLE_PRESETS.cinematic;
  return [
    prompt.trim(),
    selectedStyle,
    'clear subject, beautiful composition, polished final artwork, no watermark, no extra text unless requested'
  ].join(', ');
}
