(function(){
"use strict";

/* ---------------- DATA ---------------- */
const AVATARS = [
  {e:'👩‍🌾',bg:'#DDE8D4'},{e:'👨‍🌾',bg:'#F4C95D'},{e:'🧑‍🍳',bg:'#E8604C'},{e:'👩‍🍳',bg:'#F4B8B0'},
  {e:'🦊',bg:'#A9C9CE'},{e:'🐻',bg:'#C9B6D9'},{e:'🐱',bg:'#F0D9A8'},{e:'🐰',bg:'#D8E9E0'},
  {e:'🐼',bg:'#E4E4E4'},{e:'🦁',bg:'#F6D9A0'}
];
const COMPANION_NAMES = ['Sage','Basil','Clover','Pepper','Rosemary','Robin'];

const SEEDS = {
  carrot:{e:'🥕',name:'Carrot',grow:5000},
  tomato:{e:'🍅',name:'Tomato',grow:7000},
  wheat:{e:'🌾',name:'Wheat',grow:4000},
  pumpkin:{e:'🎃',name:'Pumpkin',grow:9000},
  corn:{e:'🌽',name:'Corn',grow:6000},
  lettuce:{e:'🥬',name:'Lettuce',grow:3500}
};
const MART = {
  egg:{e:'🥚',name:'Egg',price:3},
  cheese:{e:'🧀',name:'Cheese',price:4},
  milk:{e:'🥛',name:'Milk',price:3},
  flour:{e:'🌾',name:'Flour',price:2},
  mushroom:{e:'🍄',name:'Mushroom',price:5},
  fish:{e:'🐟',name:'Fish',price:6},
  butter:{e:'🧈',name:'Butter',price:3}
};
const ITEMS = Object.assign({}, SEEDS, MART);
const MART_KEYS = Object.keys(MART);

/* ---------------- INFINITE LEVEL GENERATOR ----------------
   Levels are generated procedurally and deterministically from their
   id, so the trail never runs out but stays consistent if you revisit.
   Each dish only ever draws from its OWN matching ingredient pool, so
   you'll never see something like carrot and lettuce in a pancake order. */
const DISH_BASE = [
  {name:'Pancakes',        emoji:'🥞', pool:['flour','egg','milk','butter']},
  {name:'Garden Salad',    emoji:'🥗', pool:['lettuce','tomato','carrot','cheese']},
  {name:'Veggie Soup',     emoji:'🍲', pool:['carrot','tomato','wheat','cheese','corn','mushroom']},
  {name:'Pumpkin Pie',     emoji:'🥧', pool:['pumpkin','wheat','egg','milk','butter']},
  {name:'Mushroom Risotto',emoji:'🍚', pool:['mushroom','wheat','cheese','butter','milk']},
  {name:'Fish Stew',       emoji:'🐟', pool:['fish','tomato','corn','carrot','wheat','cheese']},
  {name:'Corn Chowder',    emoji:'🌽', pool:['corn','milk','cheese','butter','egg']},
  {name:'Cheesy Bake',     emoji:'🧀', pool:['cheese','wheat','egg','butter','milk']},
  {name:'Garden Stir-fry', emoji:'🥘', pool:['carrot','corn','mushroom','lettuce','wheat']},
  {name:'Harvest Bowl',    emoji:'🥣', pool:['pumpkin','carrot','corn','lettuce','cheese','wheat']},
  {name:'Omelette',        emoji:'🍳', pool:['egg','cheese','milk','mushroom','butter']},
  {name:'Dumplings',       emoji:'🥟', pool:['wheat','mushroom','carrot','cheese','egg']}
];
const DISH_PREFIX = ['Cozy','Sunday','Garden-Fresh','Rustic','Golden','Midnight','Firelight','Homestyle','Sunlit','Cottage','Candlelit'];

function mulberry32(seed){
  let a=seed;
  return function(){
    a|=0; a=a+0x6D2B79F5|0;
    let t=Math.imul(a ^ a>>>15, 1|a);
    t=t+Math.imul(t ^ t>>>7, 61|t) ^ t;
    return ((t ^ t>>>14)>>>0)/4294967296;
  };
}
const LEVEL_CACHE={};
function getLevel(id){
  if(LEVEL_CACHE[id]) return LEVEL_CACHE[id];
  const rand=mulberry32(id*97+13);
  const dish=DISH_BASE[(id-1)%DISH_BASE.length];
  const desiredCount=Math.min(3+Math.floor((id-1)/4), 7);
  const needCount=Math.min(desiredCount, dish.pool.length);
  const shuffled=dish.pool.map(k=>({k,r:rand()})).sort((a,b)=>a.r-b.r).map(x=>x.k);
  const chosen=shuffled.slice(0,needCount);
  const needs=chosen.map(k=>({k, n: 1+((rand()<0.22 && needCount<dish.pool.length)?1:0)}));
  const prefix=DISH_PREFIX[(id-1)%DISH_PREFIX.length];
  const round=Math.floor((id-1)/(DISH_BASE.length*DISH_PREFIX.length));
  const name=prefix+' '+dish.name+(round>0?' '+(round+1):'');
  const targetSec=Math.max(45, 58+needCount*13-Math.min(18,Math.floor(id/6)));
  const reward=10+id*3;
  const def={id,name,emoji:dish.emoji,needs,targetSec,reward};
  LEVEL_CACHE[id]=def;
  return def;
}

/* ---------------- STATE (in-memory only, no storage APIs) ---------------- */
let S = {
  player:{name:'',avatarIdx:0},
  partner:{name:'',avatarIdx:1,isBot:true},
  mode:null,
  coins:14,
  connection:0,
  inventory:{},
  progress:{},
  currentLevel:null,
  levelStartTime:null,
  plots:Array.from({length:9},()=>null),
  activeTab:'garden',
  note:'',
  pendingPlotIdx:null,
  potSlots:[],
  cooking:false,
  turn:'player',
  mapWindow:10
};
Object.keys(ITEMS).forEach(k=>S.inventory[k]=0);

/* ---------------- helpers ---------------- */
function $(sel){return document.querySelector(sel);}
function $all(sel){return Array.from(document.querySelectorAll(sel));}
function show(id){$('#'+id).classList.remove('hidden');}
function hide(id){$('#'+id).classList.add('hidden');}
function toast(msg){
  const t=document.createElement('div');
  t.className='toast';
  t.textContent=msg;
  $('#toast-wrap').appendChild(t);
  setTimeout(()=>t.remove(),3100);
}
function avatarBadgeHTML(idx){
  const a=AVATARS[idx];
  return `<div class="avatar-badge" style="background:${a.bg}">${a.e}</div>`;
}
function renderAvatarGrid(container,selectedIdx,onPick){
  container.innerHTML='';
  AVATARS.forEach((a,i)=>{
    const d=document.createElement('button');
    d.className='avatar-opt'+(i===selectedIdx?' selected':'');
    d.style.background=a.bg;
    d.textContent=a.e;
    d.setAttribute('aria-label','Choose avatar '+a.e);
    d.onclick=()=>{
      Array.from(container.children).forEach(c=>c.classList.remove('selected'));
      d.classList.add('selected');
      onPick(i);
    };
    container.appendChild(d);
  });
}
function addConnection(amount){
  S.connection=Math.min(100,S.connection+amount);
  updateHeartline(true);
}
function updateHeartline(pop){
  const pct=S.connection/100;
  const totalLen=300;
  const offset=totalLen-(totalLen*pct);
  ['heartline-fill','heartline-fill2'].forEach(id=>{
    const el=document.getElementById(id);
    if(el) el.style.strokeDashoffset=offset;
  });
  const cc=$('#connection-pct'); if(cc) cc.textContent=Math.round(S.connection);
  if(pop){
    ['heart-pop','heart-pop2'].forEach(id=>{
      const el=document.getElementById(id);
      if(!el) return;
      el.classList.remove('burst'); void el.offsetWidth; el.classList.add('burst');
    });
  }
}
function updateCoinsUI(){
  $('#coin-count').textContent=S.coins;
  const c2=$('#coin-count2'); if(c2)c2.textContent=S.coins;
}
function currentLevelDef(){return getLevel(S.currentLevel);}
function nameFor(side){ return side==='partner' ? S.partner.name : S.player.name; }
function actingSide(){ return S.mode==='together' ? S.turn : 'player'; }
function flipTurn(){
  if(S.mode!=='together') return;
  S.turn = S.turn==='player' ? 'partner' : 'player';
  updateTurnUI();
}
function updateTurnUI(){
  const bar=$('#turn-bar');
  if(S.mode!=='together'){ bar.classList.add('hidden'); return; }
  bar.classList.remove('hidden');
  $('#turn-name').textContent = nameFor(S.turn);
  const p1=$('#hero-p1'), p2=$('#hero-p2');
  if(p1) p1.classList.toggle('active-turn', S.turn==='player');
  if(p2) p2.classList.toggle('active-turn', S.turn==='partner');
}

/* ---------------- STANDING CHARACTERS ----------------
   Both of you are always visible, standing in whichever scene is open —
   not just appearing to do a task and vanishing. They idle-breathe when
   still, wander a little on their own, walk over to fetch things together,
   and stand shoulder-to-shoulder at the pot while cooking. */
function tokenHomeXY(panel, side){
  const w=panel.clientWidth||300, h=panel.clientHeight||300;
  return { x: side==='player' ? 34 : Math.max(90, w-64), y: Math.max(50, h-42) };
}
function ensureTokens(sceneId){
  const panel=document.getElementById(sceneId);
  if(!panel) return;
  ['player','partner'].forEach(side=>{
    const id=sceneId+'-tok-'+side;
    if(!document.getElementById(id)){
      const av = side==='player'?AVATARS[S.player.avatarIdx]:AVATARS[S.partner.avatarIdx];
      const outer=document.createElement('div');
      outer.id=id;
      outer.className='character';
      outer.dataset.placed='false';
      outer.innerHTML=`<div class="char-inner">
        <div class="head" style="background:${av.bg}">${av.e}</div>
        <div class="body" style="background:${av.bg}"></div>
        <div class="shadow"></div>
      </div>`;
      panel.appendChild(outer);
    }
  });
}
/* place (or re-place) a character at their resting spot in a scene, instantly if it's their first appearance there */
function placeTokenHome(sceneId, side, animate){
  ensureTokens(sceneId);
  const panel=document.getElementById(sceneId);
  const tok=document.getElementById(sceneId+'-tok-'+side);
  if(!panel||!tok) return;
  const home=tokenHomeXY(panel, side);
  if(animate===false){ tok.style.transition='none'; }
  tok.style.transform=`translate(${home.x}px, ${home.y}px)`;
  if(animate===false){ void tok.offsetWidth; tok.style.transition=''; }
  tok.dataset.placed='true';
}
function walkToken(sceneId, side, targetEl){
  if(!targetEl) return;
  ensureTokens(sceneId);
  const panel=document.getElementById(sceneId);
  const tok=document.getElementById(sceneId+'-tok-'+side);
  if(tok.dataset.placed!=='true') placeTokenHome(sceneId, side, false);
  const pRect=panel.getBoundingClientRect();
  const tRect=targetEl.getBoundingClientRect();
  const x = tRect.left - pRect.left + tRect.width/2 - 20;
  const y = tRect.top - pRect.top + tRect.height/2 - 30;
  tok.classList.add('walking');
  tok.style.transform=`translate(${x}px, ${y}px)`;
  setTimeout(()=>tok.classList.remove('walking'), 600);
}
function walkTokenHome(sceneId, side){
  ensureTokens(sceneId);
  const panel=document.getElementById(sceneId);
  const tok=document.getElementById(sceneId+'-tok-'+side);
  const home=tokenHomeXY(panel, side);
  tok.classList.add('walking');
  tok.style.transform=`translate(${home.x}px, ${home.y}px)`;
  tok.dataset.placed='true';
  setTimeout(()=>tok.classList.remove('walking'), 600);
}
function flyEmoji(sceneId, fromEl, toEl, emojiChar){
  const panel=document.getElementById(sceneId);
  if(!panel||!fromEl||!toEl) return;
  const pRect=panel.getBoundingClientRect();
  const fRect=fromEl.getBoundingClientRect();
  const tRect=toEl.getBoundingClientRect();
  const span=document.createElement('div');
  span.className='flying-item';
  span.textContent=emojiChar;
  span.style.left=(fRect.left-pRect.left+fRect.width/2-10)+'px';
  span.style.top=(fRect.top-pRect.top+fRect.height/2-10)+'px';
  span.style.opacity='1';
  panel.appendChild(span);
  requestAnimationFrame(()=>{
    span.style.left=(tRect.left-pRect.left+tRect.width/2-10)+'px';
    span.style.top=(tRect.top-pRect.top+tRect.height/2-10)+'px';
    span.style.transform='scale(.35)';
    span.style.opacity='.15';
  });
  setTimeout(()=>span.remove(),620);
}
function bumpBasket(sceneId){
  const b=document.getElementById(sceneId+'-basket')||document.getElementById(sceneId+'-pantry');
  if(!b) return;
  b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump');
  const badge=b.querySelector('.basket-badge');
  if(badge){ badge.textContent=(parseInt(badge.textContent||'0',10)+1); }
}
/* full sequence: character walks over, "picks" the item together with a little basket delivery, then wanders back to rest beside their partner */
function collectSequence(sceneId, side, itemEl, emojiChar){
  walkToken(sceneId, side, itemEl);
  setTimeout(()=>{
    const basketEl=document.getElementById(sceneId+'-basket');
    flyEmoji(sceneId, itemEl, basketEl, emojiChar);
    bumpBasket(sceneId);
    walkToken(sceneId, side, basketEl);
    setTimeout(()=>{ walkTokenHome(sceneId, side); }, 750);
  }, 560);
}
/* kitchen: character walks to the pantry, carries the ingredient to the pot, then steps back */
function pantryToPotSequence(side, emojiChar){
  const pantryEl=document.getElementById('scene-kitchen-pantry');
  const potEl=document.getElementById('pot-el');
  walkToken('scene-kitchen', side, pantryEl);
  setTimeout(()=>{
    flyEmoji('scene-kitchen', pantryEl, potEl, emojiChar);
    walkToken('scene-kitchen', side, potEl);
    setTimeout(()=>{ walkTokenHome('scene-kitchen', side); }, 750);
  }, 420);
}
/* small idle life: every few seconds, whoever is standing still shuffles a little on their own */
setInterval(()=>{
  if($('#screen-play').classList.contains('hidden')) return;
  const sceneId='scene-'+S.activeTab;
  const panel=document.getElementById(sceneId);
  if(!panel) return;
  ['player','partner'].forEach(side=>{
    const tok=document.getElementById(sceneId+'-tok-'+side);
    if(!tok || tok.classList.contains('walking') || Math.random()>0.5) return;
    const home=tokenHomeXY(panel, side);
    const jitterX = Math.max(10, Math.min(panel.clientWidth-40, home.x + (Math.random()*36-18)));
    tok.classList.add('walking');
    tok.style.transform=`translate(${jitterX}px, ${home.y}px)`;
    setTimeout(()=>tok.classList.remove('walking'), 600);
  });
}, 5000);

/* ---------------- LOADER ---------------- */
function runLoader(){
  const msgs=['Warming up the kitchen…','Watering the tomatoes 🍅','Packing fresh baskets 🧺','Setting two plates 🍽️','Lighting the porch lights 💡','Tuning the kitchen radio 📻','Whisking something sweet 🥧'];
  let mi=0, pct=0;
  const fillEl=$('#loader-fill'), msgEl=$('#loader-msg'), pctEl=$('#loader-pct');
  msgEl.textContent=msgs[0];
  const msgTimer=setInterval(()=>{ mi=(mi+1)%msgs.length; msgEl.textContent=msgs[mi]; }, 550);
  const tick=setInterval(()=>{
    pct=Math.min(100, pct+Math.random()*16+7);
    fillEl.style.width=pct+'%';
    pctEl.textContent=Math.round(pct)+'%';
    if(pct>=100){
      clearInterval(tick); clearInterval(msgTimer);
      setTimeout(()=>{
        const loader=$('#screen-loader');
        loader.style.transition='opacity .45s ease';
        loader.style.opacity='0';
        setTimeout(()=>{ hide('screen-loader'); show('screen-auth'); }, 450);
      }, 350);
    }
  }, 230);
}
runLoader();

/* ---------------- AUTH FLOW ---------------- */
renderAvatarGrid($('#avatar-grid-player'), S.player.avatarIdx, i=>S.player.avatarIdx=i);

$('#btn-goto-signup').onclick=()=>{ hide('step-welcome'); show('step-profile'); };
$('#btn-goto-login').onclick=()=>{ hide('step-welcome'); show('step-login'); };
$('#btn-back-welcome').onclick=()=>{ hide('step-login'); show('step-welcome'); };

$('#btn-do-login').onclick=()=>{
  const raw=$('#in-savecode').value.trim();
  if(!raw){ toast('Paste your save code first 💾'); return; }
  const data=decodeSaveCode(raw);
  if(!data){ toast("That save code doesn't look right — check you copied the whole thing."); return; }
  Object.assign(S.player, data.player);
  S.coins=data.coins; S.connection=data.connection; S.progress=data.progress||{};
  S.note=data.note||''; S.mapWindow=Math.max(10, maxUnlockedId()+4);
  renderAvatarGrid($('#avatar-grid-player'), S.player.avatarIdx, i=>S.player.avatarIdx=i);
  $('#in-name').value=S.player.name;
  hide('step-login'); show('step-mode');
  toast(`Welcome back, ${S.player.name}! 🌿`);
};

$('#btn-to-mode').onclick=()=>{
  const name=$('#in-name').value.trim();
  if(!name){ toast('Tell us your name first 🌿'); return; }
  S.player.name=name;
  hide('step-profile'); show('step-mode');
};

$all('.mode-opt[data-mode]').forEach(b=>{
  b.onclick=()=>{
    S.mode=b.dataset.mode;
    hide('step-mode');
    if(S.mode==='host'){
      show('step-host');
      hostRoom();
    } else if(S.mode==='join'){
      show('step-join');
    } else if(S.mode==='solo'){
      const cname=COMPANION_NAMES[Math.floor(Math.random()*COMPANION_NAMES.length)];
      let aidx; do{ aidx=Math.floor(Math.random()*AVATARS.length);}while(aidx===S.player.avatarIdx);
      S.partner={name:cname,avatarIdx:aidx,isBot:true};
      $('#solo-companion-preview').innerHTML = `${avatarBadgeHTML(aidx)}<div style="font-weight:700;margin-top:8px;">${cname}</div><div style="font-size:12.5px;color:var(--plum-soft);">will cook alongside you and help out in the garden and kitchen.</div>`;
      show('step-solo');
    } else {
      renderAvatarGrid($('#avatar-grid-partner'), S.partner.avatarIdx, i=>S.partner.avatarIdx=i);
      show('step-together');
    }
  };
});

$('#btn-start-together').onclick=()=>{
  const pname=$('#in-partner-name').value.trim();
  if(!pname){ toast("What's your partner's name?"); return; }
  S.partner.name=pname;
  S.partner.isBot=false;
  beginGame();
};
$('#btn-start-solo').onclick=()=>beginGame();

/* ---------------- REAL ONLINE PLAY (PeerJS — direct browser-to-browser) ---------------- */
let NET = { peer:null, conn:null, connected:false };
function isOnline(){ return S.mode==='host' || S.mode==='join'; }

function genRoomCode(){
  const chars='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s='';
  for(let i=0;i<6;i++)s+=chars[Math.floor(Math.random()*chars.length)];
  return 'WECOOK-'+s;
}
function setNetStatus(elId, state, text){
  const el=$('#'+elId);
  if(!el) return;
  el.classList.remove('hidden','online','offline','waiting');
  el.classList.add(state);
  const span=el.querySelector('span:last-child');
  if(span) span.textContent=text;
}
function hostRoom(){
  const code=genRoomCode();
  $('#room-code').textContent=code;
  setNetStatus('host-status','waiting','Waiting for your partner to join…');
  try{
    NET.peer=new Peer(code);
  }catch(e){ toast('Could not start networking — check your internet connection.'); return; }
  NET.peer.on('open', ()=>{});
  NET.peer.on('connection', conn=>{
    NET.conn=conn;
    wireConnection(conn, ()=>{
      conn.send(JSON.stringify({type:'profile', name:S.player.name, avatarIdx:S.player.avatarIdx}));
    });
  });
  NET.peer.on('error', err=>{
    if(err && err.type==='unavailable-id'){ hostRoom(); }
    else{ toast('Connection error — check your internet and try again.'); }
  });
}
function joinRoom(code){
  setNetStatus('join-status','waiting','Connecting…');
  try{
    NET.peer=new Peer();
  }catch(e){ toast('Could not start networking — check your internet connection.'); return; }
  NET.peer.on('open', ()=>{
    const conn=NET.peer.connect(code.trim().toUpperCase());
    NET.conn=conn;
    wireConnection(conn, ()=>{
      conn.send(JSON.stringify({type:'profile', name:S.player.name, avatarIdx:S.player.avatarIdx}));
    });
  });
  NET.peer.on('error', ()=>{
    setNetStatus('join-status','offline','Could not connect');
    toast('Could not find that room — check the code and try again.');
  });
}
function wireConnection(conn, onOpenExtra){
  conn.on('open', ()=>{
    NET.connected=true;
    onOpenExtra && onOpenExtra();
  });
  conn.on('data', raw=>{
    let msg; try{ msg=JSON.parse(raw); }catch(e){ return; }
    handleNetMessage(msg);
  });
  conn.on('close', ()=>{
    NET.connected=false;
    setNetStatus('play-net-status','offline','Connection lost');
    toast('Connection to your partner was lost 💔');
  });
}
function handleNetMessage(msg){
  if(msg.type==='profile'){
    S.partner.name=msg.name; S.partner.avatarIdx=msg.avatarIdx; S.partner.isBot=false;
    if(S.mode==='host'){
      setNetStatus('host-status','online', `Connected with ${S.partner.name}! Starting…`);
      toast(`${S.partner.name} joined your kitchen! 🎉`);
      setTimeout(()=>{ if($('#screen-play').classList.contains('hidden') && $('#screen-map').classList.contains('hidden')) beginGame(); }, 900);
    } else if(S.mode==='join'){
      setNetStatus('join-status','online', `Connected with ${S.partner.name}! Starting…`);
      toast(`Connected with ${S.partner.name}! 🎉`);
      setTimeout(()=>{ if($('#screen-play').classList.contains('hidden') && $('#screen-map').classList.contains('hidden')) beginGame(); }, 900);
    }
  } else if(msg.type==='mirror'){
    handleMirror(msg);
  }
}
function sendMirror(obj){
  if(NET.conn && NET.conn.open){ NET.conn.send(JSON.stringify(Object.assign({type:'mirror'}, obj))); }
}
function handleMirror(msg){
  switch(msg.action){
    case 'harvest': doHarvest(msg.idx, 'partner', true); break;
    case 'plant': doPlant(msg.idx, msg.seed, 'partner', true); break;
    case 'buy': doBuy(msg.key, 'partner', true); break;
    case 'addToPot': doAddToPot(msg.key, 'partner', true); break;
    case 'cookStart': startCookVisuals(true); break;
    case 'cookResult': applyCookResult(msg); break;
    case 'note': S.note=msg.text; if(!$('#screen-map').classList.contains('hidden')) renderMap(); break;
  }
}
$('#btn-do-join').onclick=()=>{
  const code=$('#in-join-code').value.trim();
  if(!code){ toast('Enter the room code your partner sent you'); return; }
  joinRoom(code);
};

/* ---------------- SAVE CODE (sign up / log in without any server) ---------------- */
function encodeSaveCode(){
  const data={ player:S.player, coins:S.coins, connection:S.connection, progress:S.progress, note:S.note };
  return btoa(encodeURIComponent(JSON.stringify(data)));
}
function decodeSaveCode(raw){
  try{
    const data=JSON.parse(decodeURIComponent(atob(raw.trim())));
    if(!data || !data.player || !data.player.name) return null;
    return data;
  }catch(e){ return null; }
}
$('#btn-savecode').onclick=()=>{
  $('#savecode-text').value=encodeSaveCode();
  show('modal-savecode');
};
$('#btn-copy-savecode').onclick=()=>{
  const ta=$('#savecode-text');
  ta.select();
  if(navigator.clipboard){
    navigator.clipboard.writeText(ta.value).then(()=>toast('Copied! Keep it somewhere safe 💛')).catch(()=>toast('Select the text above and copy it manually.'));
  } else {
    document.execCommand('copy');
    toast('Copied! Keep it somewhere safe 💛');
  }
};

function beginGame(){
  hide('screen-auth');
  show('screen-map');
  $('#hdr-p1-name').textContent=S.player.name;
  $('#hdr-p2-name').textContent=S.partner.name;
  $('#hdr-p1-av').outerHTML=`<div class="avatar-badge" id="hdr-p1-av" style="background:${AVATARS[S.player.avatarIdx].bg}">${AVATARS[S.player.avatarIdx].e}</div>`;
  $('#hdr-p2-av').outerHTML=`<div class="avatar-badge" id="hdr-p2-av" style="background:${AVATARS[S.partner.avatarIdx].bg}">${AVATARS[S.partner.avatarIdx].e}</div>`;
  updateCoinsUI();
  updateHeartline(false);
  renderMap();
  toast(`Welcome, ${S.player.name} & ${S.partner.name} 💛`);
};

/* ---------------- LEVEL MAP (infinite scroll) ---------------- */
$('#btn-reveal-more').onclick=()=>{ S.mapWindow+=8; renderMap(); };


function renderMap(){
  const maxUnlocked = maxUnlockedId();
  if(S.mapWindow < maxUnlocked+4) S.mapWindow = maxUnlocked+4;

  const wrap=$('#map-wrap');
  const spacing=100, topPad=70;
  const H=topPad + S.mapWindow*spacing;
  const positions=[];
  for(let i=0;i<S.mapWindow;i++){
    const x=180+130*Math.sin(i*0.85);
    const y=topPad+i*spacing;
    positions.push({x,y});
  }
  let pathD='M'+positions.map(p=>p.x.toFixed(1)+','+p.y.toFixed(1)).join(' L');
  wrap.innerHTML=`<svg class="trail-svg" viewBox="0 0 400 ${H}" style="height:${H}px">
    <path class="trail-path" d="${pathD}"/>
    <path class="trail-path dash" d="${pathD}"/>
  </svg>`;
  wrap.style.height=H+'px';

  const doodlePool=['☀️','☁️','🌸','🦋','🌿','✨'];
  for(let i=0;i<Math.ceil(S.mapWindow/2);i++){
    const el=document.createElement('div');
    const rx=mulberry32(i*7+1)();
    el.className='doodle';
    el.style.left=(20+rx*340)+'px';
    el.style.top=(30+i*190)+'px';
    el.style.transform=`rotate(${(rx*20-10).toFixed(1)}deg)`;
    el.textContent=doodlePool[i%doodlePool.length];
    wrap.appendChild(el);
  }

  for(let i=0;i<S.mapWindow;i++){
    const lvl=getLevel(i+1);
    const locked = i>0 && !(S.progress[i] && S.progress[i].done);
    const prog=S.progress[lvl.id];
    const node=document.createElement('div');
    node.className='level-node'+(locked?' locked':'');
    node.style.left=positions[i].x+'px';
    node.style.top=positions[i].y+'px';
    node.innerHTML=`
      <div class="node-btn">${lvl.emoji}<div class="lnum">${lvl.id}</div></div>
      <div class="stars">${prog?('★'.repeat(prog.stars)+'☆'.repeat(3-prog.stars)):(locked?'🔒':'—')}</div>
      <div class="lname">${lvl.name}</div>
    `;
    if(!locked){
      node.querySelector('.node-btn').onclick=()=>openLevelIntro(lvl.id);
      node.style.cursor='pointer';
    }
    wrap.appendChild(node);
  }

  const sn=$('#sticky-note-display');
  if(S.note){ sn.textContent=`${S.partner.name} says: "${S.note}"`; sn.classList.remove('hidden'); }
  else{ sn.classList.add('hidden'); }
}
function maxUnlockedId(){
  let id=1;
  while(S.progress[id] && S.progress[id].done) id++;
  return id;
}

function openLevelIntro(id){
  const lvl=getLevel(id);
  S.currentLevel=id;
  $('#li-eyebrow').textContent='LEVEL '+lvl.id;
  $('#li-title').textContent=lvl.name;
  $('#li-emoji').textContent=lvl.emoji;
  $('#li-needs').innerHTML=lvl.needs.map(n=>`<div class="ne"><span class="e">${ITEMS[n.k].e}</span>×${n.n}<span>${ITEMS[n.k].name}</span></div>`).join('');
  show('modal-level-intro');
}
$('#btn-enter-level').onclick=()=>{
  hide('modal-level-intro');
  enterPlayScreen();
};

/* ---------------- PLAY SCREEN ---------------- */
function enterPlayScreen(){
  hide('screen-map'); show('screen-play');
  S.levelStartTime=Date.now();
  S.potSlots=[];
  S.turn='player';
  $('#hdr2-p1-name').textContent=S.player.name;
  $('#hdr2-p2-name').textContent=S.partner.name;
  $('#hdr2-p1-av').outerHTML=`<div class="avatar-badge" id="hdr2-p1-av" style="background:${AVATARS[S.player.avatarIdx].bg}">${AVATARS[S.player.avatarIdx].e}</div>`;
  $('#hdr2-p2-av').outerHTML=`<div class="avatar-badge" id="hdr2-p2-av" style="background:${AVATARS[S.partner.avatarIdx].bg}">${AVATARS[S.partner.avatarIdx].e}</div>`;
  updateHeartline(false);
  updateCoinsUI();
  updateTurnUI();
  resetBasketBadges();
  setTab('garden');
  renderShoppingList();
  renderGarden();
  renderMart();
  renderKitchen();
  if(S.mode==='solo'){ startPartnerBot(); } else { stopPartnerBot(); }
  if(isOnline()){
    setNetStatus('play-net-status', NET.connected?'online':'offline', NET.connected?`Connected with ${S.partner.name}`:'Reconnecting…');
  } else {
    $('#play-net-status').classList.add('hidden');
  }
}
function resetBasketBadges(){
  $all('.basket-badge').forEach(b=>b.textContent='0');
}
$('#btn-back-map').onclick=()=>{
  stopPartnerBot();
  hide('screen-play'); show('screen-map');
  renderMap();
};
$('#btn-pass-turn').onclick=()=>{
  flipTurn();
  toast(`Passed the device to ${nameFor(S.turn)} 👋`);
};

$all('.tab-btn').forEach(b=>b.onclick=()=>setTab(b.dataset.tab));
function setTab(tab){
  S.activeTab=tab;
  $all('.tab-btn').forEach(b=>b.classList.toggle('active', b.dataset.tab===tab));
  ['garden','mart','kitchen'].forEach(t=>{
    document.getElementById('scene-'+t).classList.toggle('hidden', t!==tab);
  });
  const sceneId='scene-'+tab;
  ensureTokens(sceneId);
  ['player','partner'].forEach(side=>{
    const tok=document.getElementById(sceneId+'-tok-'+side);
    if(tok && tok.dataset.placed!=='true') placeTokenHome(sceneId, side, false);
  });
}

function neededList(){ return currentLevelDef() ? currentLevelDef().needs : []; }
function haveEnough(k,n){ return S.inventory[k]>=n; }
function allCollected(){ return neededList().every(n=>haveEnough(n.k,n.n)); }

function renderShoppingList(){
  const lvl=currentLevelDef();
  const wrap=$('#shopping-list');
  wrap.innerHTML='';
  lvl.needs.forEach(n=>{
    const done=haveEnough(n.k,n.n);
    const d=document.createElement('div');
    d.className='slitem'+(done?' done':'');
    d.innerHTML=`<span class="chk">${done?'✅':'⬜'}</span> ${ITEMS[n.k].e} ${ITEMS[n.k].name} ×${n.n}`;
    wrap.appendChild(d);
  });
  const kb=$('.tab-btn[data-tab="kitchen"]');
  kb.classList.toggle('glow', allCollected());
}

/* ---- Garden ---- */
function doHarvest(idx, side, isMirror){
  const plot=S.plots[idx];
  if(!plot) return false;
  if(!isMirror){
    const def=SEEDS[plot.type];
    const elapsed=Date.now()-plot.startedAt;
    if(elapsed < def.grow) return false;
  }
  const def=SEEDS[plot.type];
  S.inventory[plot.type]++;
  S.plots[idx]=null;
  renderGarden();
  if(S.activeTab==='garden') collectSequence('scene-garden', side, $('#plot-grid').children[idx], def.e);
  toast(`${nameFor(side)} harvested ${def.name} ${def.e}`);
  addConnection(1);
  renderShoppingList(); renderKitchen();
  return true;
}
function doPlant(idx, seedKey, side, isMirror){
  if(S.plots[idx]) return false;
  S.plots[idx]={type:seedKey,startedAt:Date.now()};
  renderGarden();
  if(S.activeTab==='garden') walkToken('scene-garden', side, $('#plot-grid').children[idx]);
  toast(`${nameFor(side)} planted ${SEEDS[seedKey].name} ${SEEDS[seedKey].e}`);
  return true;
}
function renderGarden(){
  const grid=$('#plot-grid');
  grid.innerHTML='';
  S.plots.forEach((plot,idx)=>{
    const d=document.createElement('div');
    d.className='plot';
    if(plot){
      const def=SEEDS[plot.type];
      const elapsed=Date.now()-plot.startedAt;
      const pct=Math.min(100,(elapsed/def.grow)*100);
      const ready=pct>=100;
      if(ready) d.classList.add('ready');
      d.innerHTML=`<div class="seed-emoji" style="transform:scale(${ready?1.15:(0.5+pct/200)})">${def.e}</div>
        <div class="growbar"><div class="fill" style="width:${pct}%"></div></div>
        <div class="plabel">${ready?'Ready! tap to harvest':def.name+' growing…'}</div>`;
      d.onclick=()=>{
        if(ready){
          const side=actingSide();
          if(doHarvest(idx, side, false)){
            flipTurn();
            if(isOnline()) sendMirror({action:'harvest', idx});
          }
        }
      };
    } else {
      d.innerHTML=`<div class="seed-emoji" style="transform:scale(.5);opacity:.35;">➕</div><div class="plabel">empty plot</div>`;
      d.onclick=()=>openSeedPicker(idx);
    }
    grid.appendChild(d);
  });
}
setInterval(()=>{ if(S.activeTab==='garden' && !$('#screen-play').classList.contains('hidden')) renderGarden(); },400);

function openSeedPicker(idx){
  S.pendingPlotIdx=idx;
  const back=document.createElement('div');
  back.className='modal-back';
  back.id='seed-picker-modal';
  back.innerHTML=`<div class="modal-panel">
    <button class="modal-close" data-close="seed-picker-modal">✕</button>
    <h2 style="margin-top:0;">Plant a seed</h2>
    <div class="seed-picker">${Object.entries(SEEDS).map(([k,v])=>`<button class="seed-opt" data-seed="${k}"><span class="e">${v.e}</span>${v.name}<span style="font-size:10px;color:var(--plum-soft)">${Math.round(v.grow/1000)}s</span></button>`).join('')}</div>
  </div>`;
  document.body.appendChild(back);
  back.querySelectorAll('.seed-opt').forEach(btn=>{
    btn.onclick=()=>{
      const side=actingSide();
      const idx2=S.pendingPlotIdx;
      const seed=btn.dataset.seed;
      back.remove();
      if(doPlant(idx2, seed, side, false)){
        flipTurn();
        if(isOnline()) sendMirror({action:'plant', idx:idx2, seed});
      }
    };
  });
  back.querySelector('[data-close]').onclick=()=>back.remove();
  back.onclick=(e)=>{ if(e.target===back) back.remove(); };
}

/* ---- Mart ---- */
function doBuy(key, side, isMirror){
  const v=MART[key];
  if(!v) return false;
  if(!isMirror && S.coins<v.price){ toast('Not enough coins yet 🪙'); return false; }
  S.coins-=v.price; S.inventory[key]++;
  updateCoinsUI();
  renderMart();
  if(S.activeTab==='mart') collectSequence('scene-mart', side, $('#mart-grid').children[MART_KEYS.indexOf(key)], v.e);
  toast(`${nameFor(side)} bought ${v.name} ${v.e}`);
  addConnection(1);
  renderShoppingList(); renderKitchen();
  return true;
}
function renderMart(){
  const grid=$('#mart-grid');
  grid.innerHTML='';
  MART_KEYS.forEach((k)=>{
    const v=MART[k];
    const needed=neededList().find(n=>n.k===k);
    const d=document.createElement('div');
    d.className='mart-item';
    d.innerHTML=`${needed?`<div class="need-flag">needed</div>`:''}<div class="e">${v.e}</div><div class="n">${v.name}</div><div class="p">🪙 ${v.price} · own ${S.inventory[k]}</div><button class="btn ghost" style="padding:6px 14px;font-size:12.5px;">Buy</button>`;
    d.querySelector('button').onclick=()=>{
      const side=actingSide();
      if(doBuy(k, side, false)){
        flipTurn();
        if(isOnline()) sendMirror({action:'buy', key:k});
      }
    };
    grid.appendChild(d);
  });
}

/* ---- Kitchen ---- */
function doAddToPot(key, side, isMirror){
  if(!isMirror && S.inventory[key]<=0) return false;
  if(S.inventory[key]>0) S.inventory[key]--;
  S.potSlots.push(key);
  renderKitchen(); renderShoppingList();
  if(S.activeTab==='kitchen') pantryToPotSequence(side, ITEMS[key].e);
  toast(`${nameFor(side)} added ${ITEMS[key].name} ${ITEMS[key].e} to the pot`);
  return true;
}
function renderKitchen(){
  const lvl=currentLevelDef();
  const slotRow=$('#slot-row');
  slotRow.innerHTML='';
  let flatNeeds=[];
  lvl.needs.forEach(n=>{ for(let i=0;i<n.n;i++) flatNeeds.push(n.k); });
  flatNeeds.forEach(()=>{ slotRow.innerHTML+=`<div class="slot"></div>`; });

  const slotEls=Array.from(slotRow.children);
  let potCopy=[...S.potSlots];
  slotEls.forEach((el,i)=>{
    const key=flatNeeds[i];
    const idxInPot = potCopy.indexOf(key);
    if(idxInPot>-1){
      el.classList.add('filled');
      el.textContent=ITEMS[key].e;
      potCopy.splice(idxInPot,1);
    } else {
      el.textContent='';
    }
  });

  const inv=$('#kitchen-inv');
  inv.innerHTML='';
  neededList().forEach(n=>{
    const already=S.potSlots.filter(x=>x===n.k).length;
    const remainingNeed=n.n-already;
    const have=S.inventory[n.k];
    if(remainingNeed<=0) return;
    const chip=document.createElement('button');
    chip.className='inv-chip';
    chip.innerHTML=`${ITEMS[n.k].e} ${ITEMS[n.k].name} <span class="cnt">${have}</span>`;
    chip.disabled = have<=0;
    if(have<=0) chip.style.opacity=.4;
    chip.onclick=()=>{
      const side=actingSide();
      if(doAddToPot(n.k, side, false)){
        flipTurn();
        if(isOnline()) sendMirror({action:'addToPot', key:n.k});
      }
    };
    inv.appendChild(chip);
  });

  const complete = flatNeeds.length===S.potSlots.length && flatNeeds.every(k=>{
    const needCount=flatNeeds.filter(x=>x===k).length;
    const potCount=S.potSlots.filter(x=>x===k).length;
    return needCount===potCount;
  });
  $('#btn-cook').disabled = !complete || S.cooking;
  $('#kitchen-sub').textContent = complete ? 'Everything is in the pot — cook it together!' : `${S.potSlots.length}/${flatNeeds.length} ingredients added`;
}

function startCookVisuals(isMirror){
  if(S.cooking) return;
  S.cooking=true;
  $('#pot-el').classList.add('cooking');
  const potEl=$('#pot-el');
  walkToken('scene-kitchen','player', potEl);
  walkToken('scene-kitchen','partner', potEl);
  setTimeout(()=>{
    ['player','partner'].forEach(side=>{
      const tok=document.getElementById('scene-kitchen-tok-'+side);
      if(tok) tok.classList.add('stirring');
    });
    $('#stir-spoon').classList.add('active');
  }, 650);
  const fill=$('#cookbar-fill');
  const dur=3000;
  fill.style.transition=`width ${dur}ms linear`;
  requestAnimationFrame(()=>{ fill.style.width='100%'; });
  toast('Cooking together… 🍳');
}
function stopCookVisuals(){
  $('#pot-el').classList.remove('cooking');
  $('#stir-spoon').classList.remove('active');
  ['player','partner'].forEach(side=>{
    const tok=document.getElementById('scene-kitchen-tok-'+side);
    if(tok) tok.classList.remove('stirring');
    walkTokenHome('scene-kitchen', side);
  });
  $('#cookbar-fill').style.transition='none';
  $('#cookbar-fill').style.width='0%';
}
$('#btn-cook').onclick=()=>{
  if(S.cooking) return;
  startCookVisuals(false);
  if(isOnline()) sendMirror({action:'cookStart'});
  setTimeout(()=>{ finishCooking(); }, 3000);
};

function showLevelComplete(lvl, stars, elapsedSec, rewardOverride){
  const reward = rewardOverride!==undefined ? rewardOverride : lvl.reward;
  $('#lc-title').textContent=`${lvl.name} served!`;
  $('#lc-stars').innerHTML = '★'.repeat(stars)+'<span class="dim">'+'★'.repeat(3-stars)+'</span>';
  $('#lc-sub').textContent = `+${reward} coins · ${Math.round(elapsedSec)}s together`;
  $('#lc-note').value='';
  show('modal-level-complete');
}
function finishCooking(){
  S.cooking=false;
  stopCookVisuals();
  const lvl=currentLevelDef();
  const elapsedSec=(Date.now()-S.levelStartTime)/1000;
  let stars=1;
  if(elapsedSec<=lvl.targetSec) stars=3;
  else if(elapsedSec<=lvl.targetSec*1.6) stars=2;
  S.coins+=lvl.reward;
  const prev=S.progress[lvl.id];
  const progressEntry={done:true, stars: prev? Math.max(prev.stars,stars):stars};
  S.progress[lvl.id]=progressEntry;
  addConnection(18);
  S.potSlots=[];
  updateCoinsUI();
  showLevelComplete(lvl, stars, elapsedSec);
  if(isOnline()){
    sendMirror({action:'cookResult', levelId:lvl.id, coins:S.coins, connection:S.connection, progressEntry, reward:lvl.reward, elapsedSec, stars});
  }
}
function applyCookResult(msg){
  S.cooking=false;
  stopCookVisuals();
  S.coins=msg.coins;
  S.connection=msg.connection;
  S.progress[msg.levelId]=msg.progressEntry;
  S.potSlots=[];
  updateCoinsUI();
  updateHeartline(true);
  showLevelComplete(currentLevelDef(), msg.stars, msg.elapsedSec, msg.reward);
}

$('#btn-lc-continue').onclick=()=>{
  hide('modal-level-complete');
  const note=$('#lc-note').value.trim();
  if(note){ S.note=note; if(isOnline()) sendMirror({action:'note', text:note}); }
  stopPartnerBot();
  hide('screen-play'); show('screen-map');
  updateHeartline(false);
  renderMap();
};

/* ---------------- PARTNER SIMULATION ----------------
   Only ever runs for 'solo' (AI companion) and 'invite' (simulating your
   remote partner's own actions in this local preview) — NEVER for
   'together' pass-and-play, where every action must come from a real
   human passing the device. */
let partnerTimer=null;
function startPartnerBot(){
  stopPartnerBot();
  if(S.mode==='together') return;
  partnerTimer=setInterval(()=>{
    if($('#screen-play').classList.contains('hidden')) return;
    const roll=Math.random();
    if(roll<0.32){
      const emptyIdx=S.plots.map((p,i)=>p===null?i:-1).filter(i=>i>-1);
      if(emptyIdx.length){
        const i=emptyIdx[Math.floor(Math.random()*emptyIdx.length)];
        const keys=Object.keys(SEEDS);
        const type=keys[Math.floor(Math.random()*keys.length)];
        S.plots[i]={type,startedAt:Date.now()};
        renderGarden();
        if(S.activeTab==='garden') walkToken('scene-garden','partner', $('#plot-grid').children[i]);
        toast(`${S.partner.name} planted ${SEEDS[type].name} ${SEEDS[type].e}`);
      }
    } else if(roll<0.58){
      const readyIdx=S.plots.map((p,i)=> p && (Date.now()-p.startedAt>=SEEDS[p.type].grow) ? i : -1).filter(i=>i>-1);
      if(readyIdx.length){
        const i=readyIdx[0];
        const type=S.plots[i].type;
        S.inventory[type]++;
        S.plots[i]=null;
        renderGarden();
        if(S.activeTab==='garden') collectSequence('scene-garden','partner', $('#plot-grid').children[i], SEEDS[type].e);
        toast(`${S.partner.name} harvested ${SEEDS[type].name} ${SEEDS[type].e}`);
        renderShoppingList(); renderKitchen();
      }
    } else if(roll<0.8){
      const needed=neededList().find(n=>{
        const already=S.potSlots.filter(x=>x===n.k).length;
        return already<n.n && S.inventory[n.k]>0 && !S.cooking;
      });
      if(needed){
        S.inventory[needed.k]--; S.potSlots.push(needed.k);
        renderKitchen(); renderShoppingList();
        if(S.activeTab==='kitchen') pantryToPotSequence('partner', ITEMS[needed.k].e);
        toast(`${S.partner.name} dropped ${ITEMS[needed.k].name} ${ITEMS[needed.k].e} in the pot`);
      }
    } else {
      const needed=neededList().find(n=>{
        return n.k in MART && S.inventory[n.k]<n.n && S.coins>=MART[n.k].price;
      });
      if(needed){
        S.coins-=MART[needed.k].price; S.inventory[needed.k]++;
        updateCoinsUI(); renderMart();
        if(S.activeTab==='mart') collectSequence('scene-mart','partner', $('#mart-grid').children[MART_KEYS.indexOf(needed.k)], MART[needed.k].e);
        toast(`${S.partner.name} bought ${MART[needed.k].name} ${MART[needed.k].e} at the mart`);
        renderShoppingList(); renderKitchen();
      }
    }
  },4200);
}
function stopPartnerBot(){ if(partnerTimer){ clearInterval(partnerTimer); partnerTimer=null; } }

/* ---------------- SETTINGS ---------------- */
$('#btn-settings').onclick=()=>{
  $('#set-name').value=S.player.name;
  renderAvatarGrid($('#avatar-grid-settings'), S.player.avatarIdx, i=>S.player.avatarIdx=i);
  show('modal-settings');
};
$('#btn-save-settings').onclick=()=>{
  const n=$('#set-name').value.trim();
  if(n) S.player.name=n;
  $('#hdr-p1-name').textContent=S.player.name;
  const av=$('#hdr-p1-av'); if(av){ av.style.background=AVATARS[S.player.avatarIdx].bg; av.textContent=AVATARS[S.player.avatarIdx].e; }
  ['scene-garden','scene-mart','scene-kitchen'].forEach(sceneId=>{
    const tok=document.getElementById(sceneId+'-tok-player');
    if(tok){
      const head=tok.querySelector('.head'), body=tok.querySelector('.body');
      if(head){ head.style.background=AVATARS[S.player.avatarIdx].bg; head.textContent=AVATARS[S.player.avatarIdx].e; }
      if(body){ body.style.background=AVATARS[S.player.avatarIdx].bg; }
    }
  });
  hide('modal-settings');
  toast('Saved ✅');
};
$('#btn-reset-game').onclick=()=>{
  if(confirm('Reset all progress, coins, and connection?')){
    location.reload();
  }
};

/* generic modal close handling */
document.addEventListener('click',(e)=>{
  const closeId=e.target.getAttribute && e.target.getAttribute('data-close');
  if(closeId) hide(closeId);
});

})();