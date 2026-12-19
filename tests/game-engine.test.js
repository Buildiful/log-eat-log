const assert=require('node:assert/strict');
const {Game, group, scientific, fitValue}=require('../js/game-engine.js');
const events=[];
const g=new Game({width:360,random:()=>.4,onEvent:e=>events.push(e)});
g.resize(360);
const put=(value,row=g.player.row,x=g.player.x+4)=>{const e={id:g.nextId++,row,value,x,...g.fit(value,false)};g.enemies.push(e);return e;};
put(3n);g.collide();assert.equal(g.player.value,8n);assert.equal(g.enemies.length,0);
put(9n);g.collide();assert.equal(g.lives,2);assert.equal(g.player.value,8n);
put(8n);g.collide();assert.equal(g.lives,2);g.guard=0;g.collide();assert.equal(g.lives,1);
put(100n,1);g.guard=0;g.move(-1);assert.equal(g.lives,0);assert.equal(g.running,false);
assert(events.some(e=>e.type==='gameover'));assert.equal(g.move(1),false);
g.reset();g.move(-1);g.move(-1);assert.equal(g.player.row,0);assert.equal(g.move(-1),false);
for(let j=0;j<9;j++)g.move(1);assert.equal(g.player.row,4);
g.reset();put(3n,0,-300);g.tick(.01);assert.equal(g.enemies.length,0);
g.spawn();assert(g.enemies[0].x>g.width);assert(g.enemies[0].value<g.player.value);
g.resize(320);assert(g.player.x+g.player.width<=g.width);
assert.equal(group(123456789012345678901n),'123,456,789,012,345,678,901');
assert.equal(scientific(123456789012345678901n,4),'1.234…e20');
for(const width of [280,320,390,620])for(const v of [5n,999999999n,10n**35n+12345n,10n**200n+12345n]){
  g.resize(width);g.player.value=v;g.layoutPlayer();assert(g.player.width<=Math.floor(width*.54));assert(g.player.size>=16);
  const f=g.fit(v,false);assert(f.width<=Math.floor(width*.95));assert(f.size>=16);
  if(v>10n**34n)assert(g.player.abbreviated);
}
// Simulate 6,000 frames while moving randomly; restart on game over.
for(let i=0;i<6000;i++){if(!g.running)g.reset();if(i%25===0)g.move(i%50===0?-1:1);g.tick(1/60);assert(g.enemies.length<30);assert(g.player.value>=5n);assert(g.player.row>=0&&g.player.row<5);}
console.log('Gameplay model assertions passed.');
