import { createGamepad } from '../gamepad.mjs';

function surface() {
  return document.querySelector('dialog[open]') || document;
}
function visible(scope,selector) {
  return [...scope.querySelectorAll(selector)].filter(el=>!el.disabled && el.getClientRects().length);
}
function move(direction) {
  const elements=visible(surface(),'button,a[href]');
  const active=document.activeElement;
  let next=elements.find(el=>el.classList.contains('primary')) || elements[0];
  if (elements.includes(active)) {
    const horizontal=direction==='right'||direction==='left';
    const sign=['down','right'].includes(direction)?1:-1;
    const center=el=>{
      const r=el.getBoundingClientRect();
      const x=r.left+r.width/2,y=r.top+r.height/2;
      return horizontal?[x,y]:[y,x];
    };
    const [x,y]=center(active);
    let best=Infinity;
    next=active;
    for(const el of elements) {
      const [u,v]=center(el);
      const delta=(u-x)*sign;
      if(delta<=3) continue;
      const score=delta+Math.abs(v-y)*2;
      if(score<best) { next=el; best=score; }
    }
  }
  next?.focus();
  next?.scrollIntoView({block:'nearest',inline:'nearest'});
}
export function bindControls(cancel) {
  document.addEventListener('keydown',event=>{
    if(event.defaultPrevented || !event.key.startsWith('Arrow')) return;
    event.preventDefault();
    move(event.key.slice(5).toLowerCase());
  });
  createGamepad({
    getMode:()=>document.hidden?'off':'nav',
    onDirection:move,
    onPress(key) {
      const scope=surface();
      if(key==='b') {
        if(scope!==document) scope.close();
        else cancel();
        return;
      }
      if(key==='a') {
        if (document.activeElement.matches('button,a[href]')) document.activeElement.click();
        else move('down');
        return;
      }
      if(scope!==document) return;
      const shortcut={start:'[data-act=help]',y:'.primary',x:'[data-act=undo],[data-act=play]',
        lb:'header a',rb:'[data-act=mode]',lt:'[data-act=back]',rt:'[data-act=next]'};
      if(shortcut[key]) visible(document,shortcut[key])[0]?.click();
    },
  });
}

// Replace a focused game control after the board redraws without scrolling the page.
export function focusSelector() {
  const el=document.activeElement;
  if(!el?.matches('#play button')) return null;
  for(const key of ['cell','act','buy','trap','lane']) {
    if(el.dataset[key]!==undefined) return '[data-'+key+'="'+el.dataset[key]+'"]';
  }
  return null;
}
