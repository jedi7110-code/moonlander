// The key keeps its lettering; its lamp stays on while the page is fullscreen.
export function updateFullscreenUI(document,words){
  const button=document.getElementById('obs-fullscreen'),active=Boolean(document.fullscreenElement);
  button.hidden=!document.fullscreenEnabled;
  button.setAttribute('aria-label',active?words('全画面を解除','Exit fullscreen'):words('全画面','Fullscreen'));
  button.setAttribute('aria-pressed',String(active));
}
