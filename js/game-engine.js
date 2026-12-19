/* Deterministic game model. Rendering, input, sound, and persistence live in app.js. */
(function(root){
  'use strict';
  const ROWS = 5, MAX_LIVES = 3, START_VALUE = 5n;
  const clamp = (n,a,b) => Math.min(b,Math.max(a,n));

  function group(value) {
    const s = value.toString();
    let out = s.slice(0, s.length % 3 || 3);
    for (let i = out.length; i < s.length; i += 3) out += ',' + s.slice(i, i + 3);
    return out;
  }
  function scientific(value, digits=6) {
    const s = value.toString();
    if (s.length <= digits) return group(value);
    const head = s.slice(0, digits);
    return head[0] + (digits>1 ? '.'+head.slice(1) : '') + '…e' + (s.length-1);
  }
  function fitValue(value, maxWidth, minWidth, baseFont, minFont, measure) {
    // Reserve space for both borders and comfortable breathing room.
    const full = group(value), pad = 28;
    const available = Math.max(1,maxWidth-pad);
    const fits = (label,size) => measure(label,size) <= available;
    const largestSize = (label,low,high) => {
      // Do not assume browser font measurement scales perfectly linearly.
      for (let size=high;size>=low;size--) if (fits(label,size)) return size;
      return null;
    };
    let label=full, size=largestSize(full,minFont,baseFont);
    let abbreviated=false;
    if (size===null) {
      abbreviated=true;
      const n=value.toString().length;
      // Keep the maximum visible significant digits at a readable size.
      let found=false;
      for (let digits=Math.min(Math.max(1,n-1),18);digits>=1;digits--) {
        label=scientific(value,digits);
        if (fits(label,minFont)) {found=true;break;}
      }
      // Very narrow nonstandard viewports: shrink the shortest label only as a last resort.
      size=found ? largestSize(label,minFont,baseFont) : largestSize(label,1,minFont-1);
      if (size===null) size=1;
    }
    const width=abbreviated ? maxWidth :
      clamp(Math.ceil(measure(label,size)+pad),Math.min(minWidth,maxWidth),maxWidth);
    return {label,size,width,abbreviated};
  }

  class Game {
    constructor({width=400, measure=(text,size)=>text.length*size*.62, random=Math.random, onEvent=()=>{}}={}) {
      this.width=width;
      this.measure=measure;
      this.random=random;
      this.onEvent=onEvent;
      this.reset();
    }
    reset(){
      this.player={value:START_VALUE,row:2,x:10};
      this.lives=MAX_LIVES;
      this.enemies=[];
      this.elapsed=0;
      this.untilSpawn=.25;
      this.guard=0;
      this.nextId=1;
      this.wave=0;
      this.running=true;
      this.layoutPlayer();
    }
    fit(value,player){
      // Keep the left column playable while reserving space for approaching logs.
      const max=this.width*(player ? .54 : .95);
      return fitValue(value,Math.max(48,Math.floor(max)),66,26,16,this.measure);
    }
    layoutPlayer(){
      Object.assign(this.player,this.fit(this.player.value,true));
    }
    resize(width){
      if (!Number.isFinite(width) || width<=0) return;
      const ratio=width/this.width;
      this.width=width;
      this.player.x=Math.max(8,Math.min(12,width*.025));
      this.layoutPlayer();
      for (const enemy of this.enemies) {
        enemy.x*=ratio;
        Object.assign(enemy,this.fit(enemy.value,false));
      }
    }
    move(delta){
      if (!this.running || !delta) return false;
      const row=clamp(this.player.row+Math.sign(delta),0,ROWS-1);
      if (row===this.player.row) return false;
      this.player.row=row;
      this.onEvent({type:'move'});
      this.collide();
      return true;
    }
    valueFor(small){
      const v=this.player.value, random=this.random();
      if (small) {
        // Mix easy meals with close calls; never produce zero or an equal log.
        const fraction=180+Math.floor(random*780);
        return clampBig(v*BigInt(fraction)/1000n,1n,v-1n);
      }
      // Occasional high-value logs require reading a longer number before deciding.
      const multiplier=random<.12 ? 3200+Math.floor(this.random()*6800) : 1080+Math.floor(this.random()*1720);
      return maxBig(v+1n,v*BigInt(multiplier)/1000n);
    }
    spawn(){
      const gap=Math.max(16,this.width*.06);
      const available=Array.from({length:ROWS},(_,i)=>i).filter(row=>
        !this.enemies.some(e=>e.row===row && e.x+e.width>this.width-gap));
      if (!available.length) return;
      // Grow from single logs to occasional pairs/triples; never fill all five lanes in a wave.
      const difficulty=Math.min(1,this.elapsed/125);
      const count=Math.min(available.length,1+(this.wave>1&&this.random()<.26+difficulty*.38?1:0)+(difficulty>.55&&this.random()<.18?1:0));
      const firstSmall=this.wave===0 || this.random()<.65;
      const chosen=[];
      for(let i=0;i<count;i++){
        const index=this.wave===0&&available.includes(this.player.row)?available.indexOf(this.player.row):Math.floor(this.random()*available.length);
        const row=available.splice(index,1)[0];
        const small = i===0 ? firstSmall : this.random()<.62;
        const value=this.valueFor(small);
        chosen.push({id:this.nextId++, row, value, x:this.width+8 + i*(this.width*.045), ...this.fit(value,false)});
      }
      this.enemies.push(...chosen);
      this.wave++;
    }
    collide(){
      if (!this.running) return;
      const p=this.player;
      // Leftmost contacts resolve first; growth is immediately reflected in the hitbox.
      const ordered=[...this.enemies].sort((a,b)=>a.x-b.x);
      for (const e of ordered){
        if (e.row!==p.row || e.x>=p.x+p.width || e.x+e.width<=p.x) continue;
        if (e.value<p.value) {
          this.enemies=this.enemies.filter(other=>other.id!==e.id);
          p.value+=e.value;
          this.layoutPlayer();
          this.onEvent({type:'eat',enemy:e,value:p.value});
        } else if(this.guard<=0) {
          this.enemies=this.enemies.filter(other=>other.id!==e.id);
          this.lives--;
          this.guard=.7;
          this.onEvent({type:'hit',enemy:e,lives:this.lives});
          if(this.lives<=0){
            this.running=false;
            this.onEvent({type:'gameover',value:p.value});
            break;
          }
        }
      }
    }
    tick(dt) {
      if (!this.running || dt<=0 || !Number.isFinite(dt)) return;
      // Small substeps prevent tunneling even in a low-frame-rate browser.
      let remains=Math.min(dt,.1);
      while(remains>1e-7 && this.running){
        const step=Math.min(remains,1/60);
        remains-=step;
        this.elapsed+=step;
        this.guard=Math.max(0,this.guard-step);
        this.untilSpawn-=step;
        if(this.untilSpawn<=0){
          this.spawn();
          const difficulty=Math.min(1,this.elapsed/125);
          this.untilSpawn=(1.30-difficulty*.45)*(.83+this.random()*.34);
        }
        const speed=this.width*(.235+Math.min(.18,this.elapsed*.00145));
        for(const e of this.enemies) e.x-=speed*step;
        this.collide();
        this.enemies=this.enemies.filter(e=>e.x+e.width>0);
      }
    }
  }
  function clampBig(x,a,b){return x<a?a:x>b?b:x;}
  function maxBig(a,b){return a>b?a:b;}
  const api={Game,ROWS,MAX_LIVES,START_VALUE,group,scientific,fitValue};
  if(typeof module!=='undefined'&&module.exports) module.exports=api;
  root.LogEatLog=api;
})(typeof window!=='undefined'?window:globalThis);
