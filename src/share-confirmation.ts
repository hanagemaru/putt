/** Native modal, same interaction as Sweeper #64. No image request until opened. */
export function bindShareConfirmation(button: HTMLButtonElement, imageUrl: string, intent: string, ja: boolean): () => void {
  const dialog = document.createElement('dialog');
  dialog.className = 'share-confirm-dialog';
  dialog.setAttribute('aria-label', ja ? '投稿画像プレビュー' : 'Post image preview');
  const content = document.createElement('div');
  content.className = 'share-confirm-content';
  const caption = document.createElement('div');
  caption.className = 'share-card-caption';
  caption.textContent = ja ? '投稿画像プレビュー' : 'POST IMAGE PREVIEW';
  const imageBox = document.createElement('div');
  imageBox.className = 'share-card-image';
  const status = document.createElement('div');
  status.className = 'share-card-status';
  status.setAttribute('role','status');
  const note = document.createElement('p');
  note.className = 'share-card-note';
  note.textContent = ja ? 'Xの投稿前画面では画像が表示されない場合があります。' : 'X may not show the image before you post.';
  const post = document.createElement('button');
  post.className = 'score-action share-confirm-post';
  post.type = 'button';
  post.textContent = ja ? 'Xでポスト' : 'POST ON X';
  const back = document.createElement('button');
  back.className = 'score-action share-confirm-back';
  back.type = 'button';
  back.textContent = ja ? '戻る' : 'BACK';
  content.append(caption, imageBox, note, post, back);
  dialog.append(content);
  document.body.append(dialog);
  let image: HTMLImageElement | null = null;
  const close = () => {
    if (dialog.open) dialog.close();
    image = null;
    imageBox.replaceChildren();
    if (!button.hidden) button.focus({preventScroll:true});
  };
  button.onclick = () => {
    if (dialog.open) return;
    const current = document.createElement('img');
    image = current;
    current.width = 1200;
    current.height = 630;
    current.alt = ja ? '投稿される結果画像' : 'Result image for the post';
    status.hidden = false;
    status.textContent = ja ? '画像を読み込み中…' : 'LOADING IMAGE…';
    current.onload = () => { if (image === current) status.hidden = true; };
    current.onerror = () => {
      if (image !== current) return;
      current.remove();
      status.hidden = false;
      status.textContent = ja ? '画像を確認できませんでした。投稿は可能です。' : 'Image unavailable. You can still post.';
    };
    imageBox.replaceChildren(current, status);
    dialog.showModal();
    back.focus({preventScroll:true});
    current.src = imageUrl;
  };
  post.onclick = () => {
    window.open(intent, '_blank', 'noopener,noreferrer');
    close();
  };
  back.onclick = close;
  dialog.oncancel = event => { event.preventDefault(); close(); };
  dialog.onclick = event => { if (event.target === dialog) close(); };
  // Prevent gameplay keyboard handlers from processing modal controls.
  dialog.onkeydown = event => event.stopPropagation();
  return () => { button.onclick = null; close(); dialog.remove(); };
}
