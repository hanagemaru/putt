import { encodeCard, shareUrl, xIntent } from './dynamic-ogp';
import { createResultImage } from './result-image';
import { resultShareData, type ShareResult } from './result-share';
import { bindResultShare } from './share-action';
import type { Language } from './i18n';
import type { HoleScore } from './round';

let dispose: (() => void) | null = null;

export function resetImageShare(): void {
  dispose?.();
  dispose = null;
  document.getElementById('score-share')!.hidden = true;
}

export function prepareImageShare(result: ShareResult, scores: readonly HoleScore[], lang: Language): void {
  resetImageShare();
  const button = document.getElementById('score-share') as HTMLButtonElement;
  button.hidden = false;
  const data = resultShareData(result, lang);
  if (import.meta.env.VITE_DYNAMIC_OGP_PREVIEW === 'true') {
    const token = encodeCard(result, scores);
    const url = token ? shareUrl(location.origin, import.meta.env.BASE_URL, token, lang) : data.url;
    button.textContent = lang === 'ja' ? 'Xでポスト' : 'POST ON X';
    button.disabled = false;
    button.onclick = () => window.open(xIntent(data.text, url), '_blank', 'noopener,noreferrer');
    dispose = () => { button.onclick = null; };
  } else {
    dispose = bindResultShare(button, data, createResultImage(result, scores, lang), lang);
  }
}
