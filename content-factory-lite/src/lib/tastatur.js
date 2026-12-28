// Tastatur am Handy: daneben tippen, wischen oder abschicken klappt sie ein. Von allein bleibt sie auf dem iPhone sonst offen
export function listenKeyboard() {const FELD='textarea,select,[contenteditable=true],input:not([type=checkbox],[type=radio],[type=range],[type=file],[type=color],[type=button],[type=submit])',feld=()=>{const a=document.activeElement;return a?.matches?.(FELD)?a:null};let y=0,fest=true;
 const weg=a=>setTimeout(()=>{if(feld()===a)a.blur()},60),hoer=(n,f)=>document.addEventListener(n,f,{passive:true,capture:true}),finger=()=>matchMedia('(pointer:coarse)').matches;
 hoer('touchstart',e=>{const a=feld(),t=e.target;y=e.touches[0].clientY;fest=!a||e.touches.length>1||a.contains(t)||!!t.closest?.('input,textarea,select,label,[contenteditable=true]')||!!(a.form?.contains(t)&&t.closest('button'))});
 hoer('touchmove',e=>{const a=feld();if(!fest&&a&&Math.abs(e.touches[0].clientY-y)>24){fest=true;a.blur()}});
 hoer('touchend',()=>{const a=feld();if(!fest&&a)weg(a);fest=true});
 hoer('submit',()=>{const a=feld();if(a&&finger())weg(a)});
 hoer('keydown',e=>{const a=feld();if(e.key==='Enter'&&!e.isComposing&&a?.tagName==='INPUT'&&!a.form&&finger())weg(a)})}
