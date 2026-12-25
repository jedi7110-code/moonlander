// Sample state for the three scenes; wording follows src/obs/main.js.
const NEEDS=['食料','水分','体力','清潔','娯楽','トイレ','運動','健康'];
const SCENES={
  n:{time:'09:23',milo:'ラウンジから立ち上がる',cat:'船内を散歩中',needs:[45,82,100,82,68,73,69,100],air:['21.5','101.4'],view:'all',where:{milo:[242,48],cat:[79,54],droid:[40,20]}},
  m:{time:'11:40',milo:'移動中',cat:'眠っている',needs:[24,61,88,74,52,66,58,100],air:['21.4','101.3'],view:'milo',where:{milo:[159,48],cat:[100,54],droid:[128,84]}},
  f:{time:'09:52',milo:'パッド端末を読んでいる',cat:'餌のところへ',needs:[43,80,98,81,74,71,68,100],air:['21.5','101.4'],view:'all',fault:'宇宙服室 漏気',where:{milo:[244,48],cat:[110,84],droid:[40,20]}},
};
const STOCK=[['食事',3],['水',4],['猫餌',3]];
const VIEWS=[['all','全景'],['milo','マイロ'],['cat','ルーシー'],['droid','3817']];
const each=(list,draw)=>list.map(draw).join('');
const img=(name,scene)=>`<img class="scene" src="img/${scene==='m'?'milo':scene+'-'+name}.webp" alt="">`;

// Solid silhouettes on a 28 x 32 field.
const PICT={
  all:'<path fill-rule="evenodd" d="M0 4h28v24H0zM3 7v5h9V7zM16 7v5h9V7zM3 14v5h9v-5zM16 14v5h9v-5zM3 21v4h9v-4zM16 21v4h9v-4z"/>',
  milo:'<circle cx="14" cy="5" r="4.5"/><path d="M6 11h16v11h-3v10h-4V22h-2v10H9V22H6z"/>',
  cat:'<path d="M2 3c-2 6 1 9 2 12v15h4v-7h9v7h4V17l1-2h4l2-4-3-4V3l-3 3h-3l-3 7H7C5 11 3 8 4 4z"/>',
  droid:'<path d="M8 0h12v8H8zM12 8h4v3h-4zM5 11h18v9H5zM1 12h3v11H1zM24 12h3v11h-3zM8 21h4v6l-3 5H5l3-6zM16 21h4v5l3 6h-4l-3-5z"/><path d="M10 3h8v2h-8z" fill="var(--hull)"/>',
  minus:'<path d="M4 14h20v5H4z"/>',plus:'<path d="M4 14h20v5H4z"/><path d="M11.500 6.500h5v20h-5z"/>',
  ship:'<path d="M9 2h10v6h8v16h-8v6H9v-6H1V8h8z"/><path d="M9 12h10v8H9z" fill="var(--hull)"/>',
  vr:'<path d="M1 8h26v16h-9l-2-4h-4l-2 4H1z"/><circle cx="8" cy="15" r="3" fill="var(--hull)"/><circle cx="20" cy="15" r="3" fill="var(--hull)"/>',
  full:'<path d="M1 5h9v4H5v5H1zM18 5h9v9h-4V9h-5zM1 18h4v5h5v4H1zM23 18h4v9h-9v-4h5z"/>',
  pause:'<path d="M5 5h7v22H5zM16 5h7v22h-7z"/>',
  sound:'<path d="M1 11h6l8-7v24l-8-7H1zM18 10h3v12h-3zM23.500 6h3v20h-3z"/>',
};
const pict=key=>`<svg viewBox="0 0 28 32" fill="currentColor" aria-hidden="true">${PICT[key]}</svg>`;

// Latched keys keep their lamp on; the others light only while they are held.
const latched={sound:true,pause:false};
const key=(name,label,on)=>`<button type="button" class="key" data-key="${name}"${on===undefined?'':` aria-pressed="${on}"`}><span>${label}</span></button>`;
function panel(s,id){
  const rooms=[14,58,102,176,220,264],lamp=(key,color,on)=>{const [x,y]=s.where[key];return `<circle cx="${x}" cy="${y}" r="${on?9:0}" fill="${color}" opacity=".3"/><circle cx="${x}" cy="${y}" r="5.500" fill="${color}"/>`;};
  const map=`<svg viewBox="0 0 318 98"><g stroke="#8d8b78" stroke-width="2" fill="none">${each([4,34,64,94],y=>`<path d="M10 ${y}h298"/>`)}<path d="M10 4v90M308 4v90"/><path d="M150 4v90M168 4v90" stroke="#d8c24a"/>${each([10,18,26,40,48,56,70,78,86],y=>`<path d="M150 ${y}h18" stroke="#d8c24a" stroke-width="1.500"/>`)}</g><g stroke="#55543f">${each(rooms.slice(1).filter(x=>x!==176),x=>`<path d="M${x} 6v86"/>`)}</g>${s.fault?'<path d="M265 5h42v28h-42z" fill="#f3803f"/>':''}${lamp('droid','#7fd0a0',0)}${lamp('cat','#f4efe0',s.view==='cat')}${lamp('milo','#ffb83d',true)}</svg>`;
  // The lettering stays put when a lamp comes on, so the plate reads the same in every state.
  const lights=[['気圧',s.fault],['健康',false],['通信',false]];
  return `${img('d',id)}<div class="panel">
  ${each([[7,7,20],[1580,7,70],[7,110,-30],[1580,110,5]],([x,y,r])=>`<span class="bolt" style="left:${x}px;top:${y}px;--r:${r}deg"></span>`)}
  <div class="views"><div class="well map">${map}</div><div class="keys pair">${each(VIEWS,([k,n])=>key(k,n,k===s.view))}</div></div>
  <div class="meters">${each(NEEDS,(n,i)=>`<div class="meter"><div class="well"><i style="--v:${s.needs[i]}"></i></div><span class="plate">${n}</span></div>`)}</div>
  <div class="well windows">${each(lights,([n,on])=>`<span class="${on?'lit':''}">${n}</span>`)}</div>
  <div class="keys calls">${key('games','ゲーム・本')}${key('hq','司令部')}</div>
  <div><div class="clock">${each([...s.time.replace(':','')],(d,i)=>`<div class="drum" style="${i===2?'margin-left:7px':''}">${d}</div>`)}</div><div class="air"><span class="plate">${s.air[0]} ℃</span><span class="plate">${s.air[1]} kPa</span></div></div>
  <div class="keys right"><div class="row">${key('pause','停止',latched.pause)}${key('sound','音',latched.sound)}${key('lang','EN')}${key('in','＋')}${key('out','－')}</div><div class="row">${key('ship','船の外')}${key('vr','立体視')}${key('full','全画面')}</div></div>
  </div>`;
}

function subtitles(s,id){
  const line={n:'マイロは、ラウンジで休んでいる。',m:'マイロは、腹が減っている。',f:'宇宙服室で、空気が漏れている。'}[id];
  const views=each([...VIEWS,['out','船の外']],([k,n])=>k===s.view?`<b>${n}</b>`:`<span>${n}</span>`);
  return `${img('b',id)}${id==='m'?'':'<img class="logo" src="img/logo.svg" alt="TARAIRON">'}
  <div class="t" style="right:38px;top:28px;font-size:34px">${s.time}</div>
  <div class="t line" style="bottom:${id==='m'?74:66}px">${line}</div>
  <div class="t menu" style="left:36px">${views}</div>
  <div class="t menu" style="right:36px">${each(STOCK,([n,c])=>`<span>${n} ${c}</span>`)}<span>ゲームと本</span><span>司令部</span><span>設定</span></div>`;
}

const ring=seed=>`<svg viewBox="0 0 100 36" preserveAspectRatio="none" aria-hidden="true"><path vector-effect="non-scaling-stroke" d="M${12+seed} 7C34 ${1+seed} 78 0 95 11c9 12-14 21-46 22C20 34-2 29 2 17 5 8 24 4 52 ${4+seed}"/></svg>`;
function printout(s,id){
  const row=(...cells)=>`<div class="r">${each(cells,c=>`<span>${c}</span>`)}</div>`,rule=row('-'.repeat(32));
  const log={n:[['08:11','ルーシーと眠っている'],['09:10','ルーシーと目を覚ます'],['09:17','トイレ 使用'],['09:23','ラウンジから立ち上がる']],
    m:[['10:58','チェス 1局'],['11:21','水 1つ使用 残り4'],['11:36','ルーシー 眠る'],['11:40','ハシゴを移動中']],
    f:[['09:23','ラウンジから立ち上がる'],['09:31','パッド端末を読む'],['09:50','ルーシー 餌のところへ'],['09:52',s.fault||'']]}[id];
  return `${img('c',id)}<div class="paper">
  <div class="head"><img src="img/logo.svg" alt="TARAIRON"><span class="big">${s.time}</span></div>
  ${row(`気温 ${s.air[0]}℃`,`気圧 ${s.air[1]}kPa`)}${rule}
  ${row('マイロ',s.milo)}${row('ルーシー',s.cat)}${row('3817','待機')}${rule}
  ${each(NEEDS,(n,i)=>{const v=s.needs[i];return `<div class="r"><span>${n}</span><span style="margin-left:auto;margin-right:12px" class="${v<30?'mark':''}">${v}${v<30?ring(2):''}</span><span class="bar">${'*'.repeat(Math.round(v/5))}</span></div>`;})}${rule}
  ${each(log,([t,e],i)=>`<div class="r ${i<3?'old':''}"><span class="${s.fault&&i===3?'strike':''}">${t} ${e}</span></div>`)}${rule}
  ${row(...STOCK.map(([n,c])=>`${n} 残${c}`))}${row('配送を頼む','ゲーム・本','司令部')}${rule}
  <div class="r">${each(VIEWS,([k,n],i)=>`<span class="${k===s.view?'mark':''}">${n}${k===s.view?ring(i):''}</span>`)}</div>
  ${row('拡大','縮小','船の外','全画面')}${row('停止','音を切る','立体視','EN')}</div>`;
}

function markings(s,id){
  const tools=[...VIEWS.map(v=>v[0]),'gap','minus','plus','ship','vr','full','gap','pause','sound'];
  return `${img('d',id)}${id==='m'?'':'<img class="logo" src="img/logo.svg" alt="TARAIRON">'}
  <div class="tools">${each(tools,k=>k==='gap'?'<span class="gap"></span>':`<span class="${k===s.view?'on':''}">${pict(k)}</span>`)}<span style="font-size:17px">EN</span></div>
  ${s.fault?`<div class="alarm"><b>${s.fault}　${s.air[1]} kPa</b></div>`:''}
  <div class="band"><div class="time num">${s.time}</div>
  <div class="crew"><p>${pict('milo')}<span>マイロ<br><small>${s.milo}</small></span></p><p>${pict('cat')}<span>ルーシー<br><small>${s.cat}</small></span></p></div>
  <div class="needs">${each(NEEDS,(n,i)=>`<div class="need ${s.needs[i]<30?'low':''}"><span class="num">${s.needs[i]}</span>${n}</div>`)}</div>
  <div class="stock">${each(STOCK,([n,c])=>`<button type="button" tabindex="-1"><span class="num">${c}</span>${n}</button>`)}<button type="button" tabindex="-1" class="off">配送</button></div>
  <div class="go"><button type="button" tabindex="-1">ゲーム<br>本</button><button type="button" tabindex="-1">司令部</button></div></div>`;
}

const OPTIONS=[
  {key:'now',name:'今のUI',lead:'黒に近い緑の地、黄緑の差し色、細い罫線、細長い英字、線だけのアイコン。どれも生成されたSF風UIの定番で、船内にある物とつながっていません。全景だけの掲載です。'},
  {key:'a',name:'A 操作盤',chosen:true,draw:panel,lead:'在庫と、マイロとルーシーの状態の文字を外し、盤の高さを180から130に縮めました。',notes:[['ボタン','古いキーボードのように側面を削ぎ、天面をわずかにくぼませました。色は盤になじむクリーム色で、押すと中のランプが点きます。選択中のものは点いたままです。'],['居場所','左の断面の表示板で、橙がマイロ、白がルーシー、緑が3817です。隣のボタンで、そこへ寄ります。'],['計器','赤い目盛りまで針が下がったら要注意です。押すと、食事や水などの行動を頼めます。'],['在庫の代わり','在庫がなくなったら、船内のコンソールを押して配送を頼みます。'],['警報','「気圧」の窓が点きます。船内の赤い灯りが主役のままです。']]},
  {key:'b',name:'B 字幕',draw:subtitles,lead:'枠も計器も置かず、映画の字幕のように言葉だけで伝えます。',notes:[['見せ場','船内が画面いっぱいに見えます。'],['状態','数値は出さず、気にするべきことだけを文にします。名前を押すと数値が開きます。'],['警報','同じ字幕で伝えます。'],['弱いところ','値をいつも見ていたい人には、ひと手間増えます。']]},
  {key:'c',name:'C 記録用紙',draw:printout,lead:'左に、船が打ち出し続ける連続用紙を垂らします。',notes:[['見せ場','船内の出来事が時刻つきで残り、見ていない間のことも読めます。'],['状態','棒グラフも印字。低い値と選択中のものには赤鉛筆の丸が付きます。'],['警報','最後の行に印字され、赤線が引かれます。'],['弱いところ','船内の表示幅が2割ほど狭くなります。スマホでは下から引き出す形になります。']]},
  {key:'d',name:'D 船体標記',draw:markings,lead:'船体に塗られた表示の描き方を、そのまま平らなUIにします。',notes:[['見せ場','太い数字と塗りつぶしの絵記号。遠目でも読めます。'],['状態','低い値だけ朱色に塗ります。黄色は選択中、薄緑は備蓄と、色の役目を固定します。'],['警報','ハッチと同じ朱と白の縞が出ます。縞は警報のときだけ使います。'],['弱いところ','4案の中では一番おとなしく、物語らしさは控えめです。']]},
];
const shown=OPTIONS.filter(o=>o.chosen||location.hash==='#all');
const list=document.getElementById('list');
list.innerHTML=each(shown,o=>`<section class="option" id="${o.key}"><h2>${o.name}</h2><p class="lead">${o.lead}</p><div class="view" tabindex="0" role="group" aria-label="${o.name}の画面"><div class="fit"><div class="board ${o.key}">${o.draw?'':'<img src="img/now.webp" alt="今のUIの全景" width="1600" height="900">'}</div></div></div>${o.notes?`<dl class="notes">${each(o.notes,([t,d])=>`<div><dt>${t}</dt><dd>${d}</dd></div>`)}</dl>`:''}</section>`);
function show(id){
  for(const o of shown)if(o.draw)list.querySelector('.board.'+o.key).innerHTML=o.draw(SCENES[id],id);
  document.querySelectorAll('[data-scene]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.scene===id)));
}
document.querySelector('.scenes').addEventListener('click',e=>{const b=e.target.closest('[data-scene]');if(b)show(b.dataset.scene);});
list.addEventListener('pointerdown',e=>{
  const k=e.target.closest('.key');if(!k)return;k.classList.add('down');
  // A quick tap still shows the lamp.
  const since=performance.now(),up=()=>{removeEventListener('pointerup',up);removeEventListener('pointercancel',up);setTimeout(()=>k.classList.remove('down'),Math.max(0,140-(performance.now()-since)));};
  addEventListener('pointerup',up);addEventListener('pointercancel',up);
});
list.addEventListener('click',e=>{
  const k=e.target.closest('.key');if(!k)return;const name=k.dataset.key;
  if(name in latched){latched[name]=!latched[name];k.setAttribute('aria-pressed',String(latched[name]));}
  else if(k.hasAttribute('aria-pressed')){
    k.parentElement.querySelectorAll('.key').forEach(other=>other.setAttribute('aria-pressed',String(other===k)));
    const scene={all:'n',milo:'m'}[name];if(scene)setTimeout(()=>show(scene),180);
  }
});
const sizes=new ResizeObserver(entries=>{for(const {target,contentRect} of entries){const k=contentRect.width/1600;target.style.height=900*k+'px';target.firstElementChild.style.transform=`scale(${k})`;}});
document.querySelectorAll('.fit').forEach(f=>sizes.observe(f));
show('n');
