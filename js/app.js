(function(){
  'use strict';
  const root=document.documentElement;
  const get=(key,fallback)=>{try{return localStorage.getItem('log-eat-log:'+key)??fallback;}catch{return fallback;}};
  const save=(key,value)=>{try{localStorage.setItem('log-eat-log:'+key,String(value));}catch{}};
  let dark=get('theme','light')==='dark';
  function setTheme(){
    root.dataset.theme=dark?'dark':'light';
    const meta=document.querySelector('meta[name="theme-color"]');
    if(meta)meta.content=dark?'#111d28':'#173954';
  }
  setTheme();
  const board=document.getElementById('board');
  if(!board) return; // Privacy page shares the theme preference.
  const {Game,ROWS,MAX_LIVES,group,scientific}=window.LogEatLog;
  const $=id=>document.getElementById(id);
  const logs=$('logs'), effects=$('effects'), overlay=$('overlay'), play=$('play'),
    pause=$('pause'), sound=$('sound'), theme=$('theme'), lives=$('lives'),
    moveUp=$('move-up'), moveDown=$('move-down'),
    result=$('result'), dialogTitle=$('dialog-title'), description=$('dialog-description'),
    instructions=$('instructions'), announce=$('announcement');
  const svg=(body)=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+body+'</svg>';
  const icons={
    moon:svg('<path d="M20.9 13.35A9 9 0 0 1 10.65 3.1 9 9 0 1 0 20.9 13.35Z"/>'),
    sun:svg('<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"/>'),
    sound:svg('<path d="M11 5 6 9H3v6h3l5 4V5Z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.4 5.6a9 9 0 0 1 0 12.8"/>'),
    mute:svg('<path d="M11 5 6 9H3v6h3l5 4V5Z"/><path d="m16 9 6 6m0-6-6 6"/>'),
    pause:svg('<path d="M8 5v14M16 5v14" stroke-width="3.5"/>'),
    play:svg('<path d="m9 5 12 7-12 7V5Z" fill="currentColor" stroke="none"/>'),
    heart:'<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 21s-9.5-5.6-9.5-12A5.2 5.2 0 0 1 12 6a5.2 5.2 0 0 1 9.5 3c0 6.4-9.5 12-9.5 12Z"/></svg>'
  };
  function iconButton(button,icon,label,pressed){
    button.innerHTML=icons[icon];
    button.title=label;
    button.setAttribute('aria-label',label);
    if(pressed!==undefined)button.setAttribute('aria-pressed',String(pressed));
  }
  let soundEnabled=get('sound','on')!=='off';
  function refreshToggles(){
    iconButton(theme,dark?'sun':'moon',dark?'Switch to light mode':'Switch to dark mode',dark);
    iconButton(sound,soundEnabled?'sound':'mute',soundEnabled?'Turn sound off':'Turn sound on',soundEnabled);
  }
  refreshToggles();
  theme.addEventListener('click',()=>{dark=!dark;save('theme',dark?'dark':'light');setTheme();refreshToggles();});
  let audio;
  function unlockAudio(){
    if(!soundEnabled)return;
    try{
      const Audio=window.AudioContext||window.webkitAudioContext;
      if(!Audio)return;
      audio??=new Audio();
      if(audio.state==='suspended')audio.resume().catch(()=>{});
    }catch{}
  }
  function tone(freq, end, offset, duration, volume, type='sine'){
    if(!soundEnabled||!audio||audio.state!=='running')return;
    try{
      const o=audio.createOscillator(), g=audio.createGain(), t=audio.currentTime+offset;
      o.type=type;o.frequency.setValueAtTime(freq,t);o.frequency.exponentialRampToValueAtTime(end,t+duration);
      g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(volume,t+.012);g.gain.exponentialRampToValueAtTime(.0001,t+duration);
      o.connect(g);g.connect(audio.destination);o.start(t);o.stop(t+duration+.02);
    }catch{}
  }
  function sfx(type){
    if(type==='eat'){tone(440,590,0,.10,.09,'triangle');tone(660,880,.055,.14,.085,'triangle');}
    // A prominent descending alert in the midrange, audible on small speakers.
    if(type==='hit'){
      tone(590,420,0,.145,.19,'triangle');
      tone(585,415,0,.10,.052,'square');
      tone(410,270,.12,.22,.18,'triangle');
      tone(410,270,.12,.15,.045,'square');
    }
    if(type==='move')tone(240,325,0,.06,.025,'sine');
    if(type==='start'){tone(392,440,0,.11,.065,'triangle');tone(523,660,.095,.13,.07,'triangle');}
    if(type==='gameover'){tone(340,220,.36,.25,.09,'triangle');tone(220,150,.57,.27,.08,'triangle');}
  }
  sound.addEventListener('click',()=>{
    soundEnabled=!soundEnabled;save('sound',soundEnabled?'on':'off');refreshToggles();
    if(soundEnabled){unlockAudio();sfx('move');}
  });
  // Use the browser's actual rendered typography, including tabular digits and
  // any platform font differences. Canvas metrics alone can disagree with mobile layout.
  const probe=document.createElement('span');
  probe.className='log-measure';
  probe.setAttribute('aria-hidden','true');
  document.body.append(probe);
  function measure(text,size){
    probe.style.fontSize=size+'px';
    probe.textContent=text;
    const width=probe.getBoundingClientRect().width;
    return width || text.length*size*.72;
  }
  let state='idle', game, frame=0,last=0, playerElement, nodes=new Map(), previousLives=MAX_LIVES;
  let best=0n;
  try{best=BigInt(get('best','0'));if(best<0n)best=0n;}catch{}
  function short(value,max=15){
    return value.toString().length<=max?group(value):scientific(value,8);
  }
  function renderLives(){
    const count=game?game.lives:MAX_LIVES;
    lives.setAttribute('aria-label',count+' '+(count===1?'life':'lives')+' remaining');
    lives.innerHTML='';
    for(let i=0;i<MAX_LIVES;i++){
      const el=document.createElement('span');
      el.className='life'+(i>=count?' empty':'')+(i>=count&&i<previousLives?' lost':'');el.innerHTML=icons.heart;lives.append(el);
    }
    previousLives=count;
  }
  function logElement(player){
    const el=document.createElement('div');
    el.className='log'+(player?' player':'');
    const number=document.createElement('span');number.className='log-number';
    el.append(number);logs.append(el);
    return el;
  }
  function setLog(el,log){
    const rowHeight=board.clientHeight/ROWS, height=Math.floor(rowHeight-10);
    el.style.height=height+'px';
    el.style.transform='translate3d('+log.x+'px,'+(log.row*rowHeight+5)+'px,0)';
    const layoutKey=log.width+'|'+log.size+'|'+log.label;
    if(el.lastLayout!==layoutKey){
      el.lastLayout=layoutKey;
      el.style.width=log.width+'px';
      const number=el.firstChild;
      number.textContent=log.label;
      number.style.fontSize=log.size+'px';
      // Final DOM check: if mobile layout differs from our typography probe,
      // fit the visible label to the actual shell, not just a predicted width.
      const available=Math.max(1,el.clientWidth-14);
      let fontSize=log.size;
      let actual=number.getBoundingClientRect().width;
      while(actual>available && fontSize>1){
        fontSize=Math.max(1,Math.min(fontSize-1,Math.floor(fontSize*available/actual)));
        number.style.fontSize=fontSize+'px';
        actual=number.getBoundingClientRect().width;
      }
    }
    if(el.lastLogValue!==log.value){el.lastLogValue=log.value;el.title=group(log.value);}
  }
  function render(){
    if(!game)return;
    if(!playerElement)playerElement=logElement(true);
    setLog(playerElement,game.player);
    playerElement.classList.toggle('guard',game.guard>0);
    const present=new Set();
    for(const log of game.enemies){
      present.add(log.id);
      let el=nodes.get(log.id);
      if(!el){el=logElement(false);nodes.set(log.id,el);}
      setLog(el,log);
    }
    for(const [id,el] of nodes)if(!present.has(id)){el.remove();nodes.delete(id);}
  }
  function retrigger(el,klass){
    if(!el)return;
    el.classList.remove(klass);void el.offsetWidth;el.classList.add(klass);
  }
  function burst(event){
    const bad=event.type==='hit', el=document.createElement('div');
    el.className='burst'+(bad?' bad':'');
    el.style.left=Math.max(35,Math.min(board.clientWidth-35,event.enemy.x+Math.min(event.enemy.width,game.player.width)*.65))+'px';
    el.style.top=((event.enemy.row+.5)*board.clientHeight/ROWS)+'px';
    el.style.setProperty('--spark',bad?'#f07166':'#239c7c');
    const ring=document.createElement('div');ring.className='ring';el.append(ring);
    for(let i=0;i<9;i++){
      const p=document.createElement('i'), angle=i*Math.PI*2/9, dist=27+(i%3)*11;
      p.style.setProperty('--dx',Math.cos(angle)*dist+'px');p.style.setProperty('--dy',Math.sin(angle)*dist+'px');el.append(p);
    }
    const label=document.createElement('span');label.className='feedback';
    label.textContent=bad?'−1 ♥':'+'+short(event.enemy.value,6);
    el.append(label);effects.append(el);setTimeout(()=>el.remove(),760);
  }
  function onEvent(event){
    if(event.type==='move'){sfx('move');return;}
    if(event.type==='eat'){
      burst(event);retrigger(playerElement,'grow');sfx('eat');
      announce.textContent='Log value '+short(event.value);
    }
    if(event.type==='hit'){
      burst(event);retrigger(playerElement,'hit');sfx('hit');renderLives();
      announce.textContent=event.lives+' lives remaining';
    }
    if(event.type==='gameover')finish();
  }
  function setPauseButton(){
    pause.disabled=state==='idle'||state==='over';
    moveUp.disabled=moveDown.disabled=state!=='playing';
    iconButton(pause,state==='paused'?'play':'pause',state==='paused'?'Resume game':'Pause game');
  }
  function closeOverlay(){
    overlay.hidden=true;
    board.focus({preventScroll:true});
  }
  function showOverlay(title,copy,buttonLabel,showInstructions=true,focus=true){
    dialogTitle.textContent=title;
    description.textContent=copy;
    description.hidden=!copy;
    instructions.hidden=!showInstructions;
    play.textContent=buttonLabel;
    overlay.hidden=false;
    if(focus)play.focus({preventScroll:true});
  }
  function track(name){try{window.BuildifulAnalytics?.track(name);}catch{}}
  function start(){
    unlockAudio();
    cancelAnimationFrame(frame);
    logs.replaceChildren();effects.replaceChildren();nodes.clear();playerElement=null;
    game=new Game({width:Math.max(1,board.clientWidth),measure,onEvent});
    game.resize(board.clientWidth);
    previousLives=MAX_LIVES;renderLives();render();
    state='playing';setPauseButton();result.hidden=true;closeOverlay();
    announce.textContent='Game started. Log value 5, 3 lives remaining.';
    sfx('start');track('game_start');
    last=performance.now();frame=requestAnimationFrame(loop);
  }
  function loop(now){
    if(state!=='playing')return;
    const dt=Math.min(.05,Math.max(0,(now-last)/1000));last=now;
    game.tick(dt);render();
    if(state==='playing')frame=requestAnimationFrame(loop);
  }
  function togglePause(){
    if(state==='playing'){
      state='paused';cancelAnimationFrame(frame);setPauseButton();
      result.hidden=true;showOverlay('Paused','','Resume',true);
    }else if(state==='paused'){
      unlockAudio();state='playing';setPauseButton();closeOverlay();last=performance.now();frame=requestAnimationFrame(loop);
    }
  }
  function finish(){
    state='over';cancelAnimationFrame(frame);setPauseButton();sfx('gameover');track('game_over');
    const final=game.player.value;
    const record=final>best;
    if(record){best=final;save('best',best.toString());}
    result.replaceChildren();
    const label=document.createElement('span');label.className='score-label';label.textContent='Final log';
    const score=document.createElement('strong');score.className='score-value';score.textContent=short(final,35);score.title=group(final);
    const bestEl=document.createElement('span');bestEl.className='best';bestEl.textContent=(record?'New best: ':'Best: ')+short(best,28);bestEl.title=group(best);
    result.append(label,score,bestEl);result.hidden=false;
    announce.textContent='Game over. Final log '+short(final);
    // Leave the final collision effect visible before the results cover the playfield.
    setTimeout(()=>{if(state==='over')showOverlay('Game over','','Play again',false);},430);
  }
  function move(delta){
    if(state!=='playing')return;
    unlockAudio();game.move(delta);render();
  }
  play.addEventListener('click',()=>state==='paused'?togglePause():start());
  pause.addEventListener('click',togglePause);
  moveUp.addEventListener('click',()=>move(-1));
  moveDown.addEventListener('click',()=>move(1));
  board.addEventListener('pointerdown',e=>{
    if(state!=='playing'||!e.isPrimary||e.button!==0)return;
    e.preventDefault();
    const r=board.getBoundingClientRect(), y=e.clientY-r.top-board.clientTop;
    const center=(game.player.row+.5)*board.clientHeight/ROWS;
    if(y<center)move(-1);else if(y>center)move(1);
    board.focus({preventScroll:true});
  });
  document.addEventListener('keydown',e=>{
    if(document.getElementById('analyticsConsentRoot')?.childElementCount||e.altKey||e.ctrlKey||e.metaKey||e.target.matches?.('input,textarea,select'))return;
    if(state==='playing'&&(e.key==='ArrowUp'||e.key==='ArrowDown')){
      e.preventDefault();move(e.key==='ArrowUp'?-1:1);
    }else if((state==='playing'||state==='paused')&&(e.key==='Escape'||(e.code==='Space'&&e.target===board))){
      e.preventDefault();if(!e.repeat)togglePause();
    }
  });
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&state==='playing')togglePause();});
  // A delayed regional analytics prompt must not leave a round running behind it.
  const consentRoot=$('analyticsConsentRoot');
  if(consentRoot&&'MutationObserver' in window){
    new MutationObserver(()=>{
      if(consentRoot.childElementCount&&state==='playing'){
        state='paused';cancelAnimationFrame(frame);setPauseButton();
        result.hidden=true;showOverlay('Paused','','Resume',true,false);
      }
    }).observe(consentRoot,{childList:true});
  }
  const resize=()=>{if(game){game.resize(board.clientWidth);render();}};
  if('ResizeObserver' in window)new ResizeObserver(resize).observe(board);
  else window.addEventListener('resize',resize);
  renderLives();setPauseButton();
})();
