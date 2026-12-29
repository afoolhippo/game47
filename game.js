"use strict";

const titleScreen = document.getElementById("titleScreen");
const gameScreen = document.getElementById("gameScreen");
const resultScreen = document.getElementById("resultScreen");
const titleImage = document.getElementById("titleImage");
const startButton = document.getElementById("startButton");
const retryButton = document.getElementById("retryButton");
const homeButton = document.getElementById("homeButton");
const gameTitleButton = document.getElementById("gameTitleButton");
const scoreElement = document.getElementById("score");
const heatFill = document.getElementById("heatFill");
const heatBar = document.getElementById("heatBar");
const heatwaveNotice = document.getElementById("heatwaveNotice");
const resultScore = document.getElementById("resultScore");
const rankName = document.getElementById("rankName");
const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");
const resultButtons = document.getElementById("resultButtons");
const resultStars = document.getElementById("resultStars");
const shareButton = document.getElementById("shareButton");
const registerButton = document.getElementById("registerButton");
const buttons = [shareButton,registerButton,retryButton,homeButton];
const GAME_ID = "game47", GAME_TITLE = "アスファルトあつあつ";
const GAME_URL = "https://afoolhippo.github.io/game47/";
const SUPABASE_URL="https://gmncxnybsovlallxgnkd.supabase.co";
const SUPABASE_ANON_KEY="sb_publishable_ly3h5OhL8HDSHhYdmJq_Fw_9pG3mhla";
let db=null;
try{if(window.supabase)db=window.supabase.createClient(SUPABASE_URL,SUPABASE_ANON_KEY);}catch(e){console.warn("記録登録の初期化に失敗",e);}

let result = null, registration = "idle", buttonsReady = false;
let revealTimer = null, enableTimer = null;
const bgm = document.getElementById("bgm");
const jumpSound = document.getElementById("jumpSound");
const waterSound = document.getElementById("waterSound");
const damageSound = document.getElementById("damageSound");
bgm.volume = .18;
jumpSound.volume = .65;
waterSound.volume = .7;
damageSound.volume = .65;
function playAudio(audio, rate=1){
    try {
        audio.currentTime=0;
        audio.playbackRate=rate;
        audio.preservesPitch=false;
        const playback=audio.play();
        if(playback)playback.catch(()=>{});
    }catch(e){}
}
function stopAudio(audio){try{audio.pause();audio.currentTime=0;}catch(e){}}
function imageFallback(el,webp){
    const fallback=()=>{if(!el.dataset.fallback){el.dataset.fallback="1";el.src=webp;}};
    el.addEventListener("error",fallback);
    if(el.complete&&!el.naturalWidth)fallback();
}
imageFallback(titleImage,"title.webp");
imageFallback(document.getElementById("resultImage"),"result.webp");


const hippoRunImage = new Image();
hippoRunImage.src = "hippo_run.png";

const MAX_HEAT = 100;
const BASE_HEAT_PER_SECOND = 2.4;
const HEATWAVE_HEAT_PER_SECOND = 5.2;
const MANHOLE_HEAT = 24;
const LARGE_MANHOLE_HEAT = 34;
const WATER_COOLING = 32;
const WATER_SCORE_BONUS = 60;

const BASE_WORLD_SPEED = 255;
const MAX_WORLD_SPEED = 480;
const RUN_FRAME_COLS = 3;
const RUN_FRAME_ROWS = 3;
const RUN_FRAME_COUNT = 9;
const RUN_FRAME_INTERVAL = 90;
const FRAME_Y_ADJUSTMENTS = [0,0,0,0,0,0,0,0,0];

let gameState = "title";
let animationId = null;
let lastTime = 0;
let elapsedTime = 0;
let score = 0;
let heat = 0;
let scrollOffset = 0;
let spawnTimer = 0;
let nextSpawnTime = 1200;
let timeSinceLastWater = 0;
let obstacles = [];
let items = [];
let particles = [];

let heatwaveActive = false;
let heatwaveTimer = 0;
let heatwaveCooldown = 18;

const frameBaselines = new Array(RUN_FRAME_COUNT).fill(null);
let spriteBaselinesReady = false;
hippoRunImage.addEventListener("load", calculateFrameBaselines);

const hippo = {
    x:0,y:0,width:96,height:96,
    velocityY:0,gravity:1750,jumpPower:-710,
    isGrounded:true,jumpsUsed:0,frame:0,frameTimer:0
};

// CSS表示サイズと描画解像度を分離。非表示時はサイズを更新しない。
let viewWidth = 0, viewHeight = 0, viewDpr = 0;
function resizeCanvas(){
    const rect = gameScreen.getBoundingClientRect();
    const width = rect.width, height = rect.height;
    if(width <= 0 || height <= 0) return;
    const dpr = Math.min(window.devicePixelRatio || 1,2);
    if(width === viewWidth && height === viewHeight && dpr === viewDpr) return;

    const oldGround = viewHeight * .76;
    const oldHippoX = hippo.x;
    const rise = oldGround - (hippo.y + hippo.height);
    const newGround = height * .76;
    const groundDelta = newGround - oldGround;
    viewWidth = width; viewHeight = height; viewDpr = dpr;

    canvas.width = Math.max(1,Math.round(width*dpr));
    canvas.height = Math.max(1,Math.round(height*dpr));
    ctx.setTransform(canvas.width/width,0,0,canvas.height/height,0,0);
    ctx.imageSmoothingEnabled = false;
    hippo.width = Math.min(112,width*0.25);
    hippo.height = hippo.width;
    hippo.x = width*0.14;

    if(gameState === "playing" && oldGround > 0){
        // 地面からのジャンプ高さとプレイヤーまでの水平距離を保つ。
        hippo.y = newGround - hippo.height - (hippo.isGrounded ? 0 : Math.max(0,rise));
        const dx = hippo.x - oldHippoX;
        for(const o of obstacles){
            o.x += dx;
            o.width = Math.min(68,width*.15)*(o.large?1.38:1);
            o.height = o.width*.28;
            o.y = newGround-o.width*.26;
        }
        for(const item of items){
            const oldSize = item.height;
            item.x += dx;
            item.width = item.height = Math.min(58,width*.13);
            item.y = Math.min(newGround-item.height-10,item.y+groundDelta+oldSize-item.height);
        }
        for(const p of particles){p.x+=dx;p.y+=groundDelta;}
    }else{
        hippo.y = newGround-hippo.height;
    }
}
function getCanvasWidth(){return viewWidth;}
function getCanvasHeight(){return viewHeight;}
function getGroundY(){return viewHeight*.76;}
window.addEventListener("resize",resizeCanvas);
if(typeof ResizeObserver === "function"){
    new ResizeObserver(resizeCanvas).observe(gameScreen);
}

function showScreen(name){
    titleScreen.classList.add("hidden");
    gameScreen.classList.add("hidden");
    resultScreen.classList.add("hidden");
    if(name === "title") titleScreen.classList.remove("hidden");
    if(name === "game") gameScreen.classList.remove("hidden");
    if(name === "result") resultScreen.classList.remove("hidden");
    const active = name === "title" ? titleScreen : name === "game" ? gameScreen : resultScreen;
    active.scrollTop = 0;
}

function startGame(){
    stopRunningTasks();
    resetResultState();
    gameState = "playing";
    showScreen("game");
    resizeCanvas();
    elapsedTime = 0;
    score = 0;
    heat = 0;
    scrollOffset = 0;
    spawnTimer = 0;
    nextSpawnTime = 1150;
    timeSinceLastWater = 0;
    obstacles = [];
    items = [];
    particles = [];
    heatwaveActive = false;
    heatwaveTimer = 0;
    heatwaveCooldown = randomRange(16,22);
    heatwaveNotice.classList.remove("show");
    hippo.velocityY = 0;
    hippo.isGrounded = true;
    hippo.jumpsUsed = 0;
    hippo.frame = 0;
    hippo.frameTimer = 0;
    hippo.y = getGroundY()-hippo.height;
    updateHud();
    playAudio(bgm);
    lastTime = performance.now();
    animationId = requestAnimationFrame(gameLoop);
}

function gameLoop(timestamp){
    if(gameState !== "playing") return;
    let dt = (timestamp-lastTime)/1000;
    lastTime = timestamp;
    dt = Math.min(dt,0.033);
    update(dt);
    if(gameState === "playing") draw();
    if(gameState === "playing") animationId = requestAnimationFrame(gameLoop);
}

function getDifficulty(){
    return Math.min(score/3000,1);
}
function getWorldSpeed(){
    return BASE_WORLD_SPEED+(MAX_WORLD_SPEED-BASE_WORLD_SPEED)*getDifficulty();
}

function update(dt){
    elapsedTime += dt;
    timeSinceLastWater += dt;
    const worldSpeed = getWorldSpeed();
    scrollOffset += worldSpeed*dt;
    score += worldSpeed*dt*0.22;
    heat += (heatwaveActive ? HEATWAVE_HEAT_PER_SECOND : BASE_HEAT_PER_SECOND)*dt;

    updateHeatwave(dt);
    updateHippo(dt);
    updateSpawning(dt);
    updateObstacles(dt,worldSpeed);
    updateItems(dt,worldSpeed);
    updateParticles(dt);
    checkCollisions();
    updateHud();

    if(heat >= MAX_HEAT){
        heat = MAX_HEAT;
        updateHud();
        endGame();
    }
}

function updateHeatwave(dt){
    if(score < 1000) return;
    if(heatwaveActive){
        heatwaveTimer -= dt;
        if(heatwaveTimer <= 0){
            heatwaveActive = false;
            heatwaveCooldown = randomRange(14,22);
            heatwaveNotice.classList.remove("show");
        }
        return;
    }
    heatwaveCooldown -= dt;
    if(heatwaveCooldown <= 0){
        heatwaveActive = true;
        heatwaveTimer = randomRange(4.5,6.5);
        heatwaveNotice.classList.add("show");
    }
}

function updateHippo(dt){
    hippo.velocityY += hippo.gravity*dt;
    hippo.y += hippo.velocityY*dt;
    const groundedY = getGroundY()-hippo.height;
    if(hippo.y >= groundedY){
        hippo.y = groundedY;
        hippo.velocityY = 0;
        hippo.isGrounded = true;
        hippo.jumpsUsed = 0;
    }else hippo.isGrounded = false;

    if(hippo.isGrounded){
        hippo.frameTimer += dt*1000;
        while(hippo.frameTimer >= RUN_FRAME_INTERVAL){
            hippo.frameTimer -= RUN_FRAME_INTERVAL;
            hippo.frame = (hippo.frame+1)%RUN_FRAME_COUNT;
        }
    }else hippo.frame = 2;
}

function jump(){
    if(gameState !== "playing" || hippo.jumpsUsed >= 2) return;
    const second = hippo.jumpsUsed === 1;
    hippo.jumpsUsed++;
    hippo.velocityY = second ? hippo.jumpPower * .87 : hippo.jumpPower;
    hippo.isGrounded = false;
    createDust(hippo.x+hippo.width*.4,second ? hippo.y+hippo.height : getGroundY()-7);
    playAudio(jumpSound,second ? 1.2 : 1);
}

function updateSpawning(dt){
    spawnTimer += dt*1000;
    if(spawnTimer < nextSpawnTime) return;
    spawnTimer = 0;

    const d = getDifficulty();
    const waterChance = Math.max(0.18,0.36-d*0.17);
    const forceWater = timeSinceLastWater >= 8.5;

    if(forceWater || Math.random() < waterChance){
        spawnWater();
    }else{
        spawnObstaclePattern();
    }

    const minGap = 560-d*170;
    const maxGap = 1250-d*360;
    nextSpawnTime = randomRange(minGap,maxGap);
}

function spawnObstaclePattern(){
    const canDouble = score >= 900;
    const doubleChance = Math.min(0.34,(score-900)/4500);
    const largeChance = score >= 500 ? Math.min(0.30,(score-500)/5000) : 0;

    if(canDouble && Math.random() < doubleChance){
        const firstLarge = Math.random() < largeChance*0.55;
        const secondLarge = Math.random() < largeChance*0.35;
        spawnManhole(0,firstLarge);
        const safeGap = Math.max(118,getCanvasWidth()*0.28);
        spawnManhole(safeGap,secondLarge);
        return;
    }
    spawnManhole(0,Math.random()<largeChance);
}

function spawnManhole(extraX=0,isLarge=false){
    const base = Math.min(68,getCanvasWidth()*0.15);
    const size = base*(isLarge ? 1.38 : 1);
    obstacles.push({
        type:"manhole",
        x:getCanvasWidth()+size+extraX,
        y:getGroundY()-size*0.26,
        width:size,
        height:size*0.28,
        hit:false,
        large:isLarge
    });
}

function spawnWater(){
    const size = Math.min(58,getCanvasWidth()*.13);
    // High bottles reward the second jump. Keep pickups clear of the HUD.
    const singleRise = hippo.jumpPower**2/(2*hippo.gravity);
    const ground = getGroundY();
    const hudBottom = document.getElementById("heatArea").getBoundingClientRect().bottom
        - gameScreen.getBoundingClientRect().top;
    const high = Math.min(ground-size-10,Math.max(Number.isFinite(hudBottom) ? hudBottom+8 : 142,
        ground-size-singleRise-hippo.height*.8-18));
    const heights = [ground-size-10,ground-size-70,high];
    items.push({
        type:"water",x:getCanvasWidth()+size,
        y:heights[Math.floor(Math.random()*heights.length)],
        width:size,height:size,collected:false,bobOffset:Math.random()*Math.PI*2
    });
    timeSinceLastWater = 0;
}

function updateObstacles(dt,speed){
    for(const o of obstacles) o.x -= speed*dt;
    obstacles = obstacles.filter(o=>o.x+o.width>-40);
}
function updateItems(dt,speed){
    for(const item of items){
        item.x -= speed*dt;
        item.bobOffset += dt*5;
    }
    items = items.filter(item=>item.x+item.width>-40 && !item.collected);
}

function getHippoHitbox(){
    return {x:hippo.x+hippo.width*0.24,y:hippo.y+hippo.height*0.2,width:hippo.width*0.58,height:hippo.height*0.69};
}
function isColliding(a,b){
    return a.x<b.x+b.width && a.x+a.width>b.x && a.y<b.y+b.height && a.y+a.height>b.y;
}
function checkCollisions(){
    const h = getHippoHitbox();
    for(const o of obstacles){
        if(o.hit) continue;
        const b={x:o.x+o.width*0.1,y:o.y,width:o.width*0.8,height:o.height};
        if(isColliding(h,b)){
            o.hit = true;
            heat = Math.min(MAX_HEAT,heat+(o.large?LARGE_MANHOLE_HEAT:MANHOLE_HEAT));
            createHeatBurst(o.x+o.width/2,o.y,o.large);
            playAudio(damageSound);
            flashCanvas();
        }
    }
    for(const item of items){
        if(item.collected) continue;
        const b={x:item.x+item.width*.26,y:item.y+Math.sin(item.bobOffset)*5+item.height*.05,width:item.width*.48,height:item.height*.93};
        if(isColliding(h,b)){
            item.collected = true;
            heat = Math.max(0,heat-WATER_COOLING);
            score += WATER_SCORE_BONUS;
            playAudio(waterSound);
            createCoolBurst(item.x+item.width/2,item.y+item.height/2);
        }
    }
}

function createDust(x,y){
    for(let i=0;i<6;i++) particles.push({type:"dust",x,y,vx:randomRange(-90,15),vy:randomRange(-85,-20),life:randomRange(.25,.5),maxLife:.5,size:randomRange(3,7)});
}
function createHeatBurst(x,y,large=false){
    const count = large?16:10;
    for(let i=0;i<count;i++) particles.push({type:"heat",x,y,vx:randomRange(-110,110),vy:randomRange(-170,-45),life:randomRange(.35,.75),maxLife:.75,size:randomRange(4,large?11:9)});
}
function createCoolBurst(x,y){
    for(let i=0;i<12;i++) particles.push({type:"cool",x,y,vx:randomRange(-110,110),vy:randomRange(-145,55),life:randomRange(.35,.75),maxLife:.75,size:randomRange(3,8)});
}
function updateParticles(dt){
    for(const p of particles){p.life-=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=140*dt;}
    particles=particles.filter(p=>p.life>0);
}

function draw(){
    const w=getCanvasWidth(),h=getCanvasHeight();
    ctx.clearRect(0,0,w,h);
    drawSky(w,h);drawSun(w,h);drawClouds(w,h);drawDistantCity(w,h);drawTrees(w);drawRoad(w,h);drawRoadLines(w,h);
    drawObstacles();drawItems();drawHippo();drawParticles();
    if(heat>=72 || heatwaveActive) drawHeatOverlay(w,h);
}

function drawSky(w,h){
    const g=ctx.createLinearGradient(0,0,0,h);
    g.addColorStop(0,"#35b9ff");g.addColorStop(.62,"#8adeff");g.addColorStop(1,"#d8f6ff");
    ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
}
function drawSun(w,h){
    const x=w*.8,y=h*.18,r=Math.min(w,h)*.095;
    ctx.save();ctx.globalAlpha=.2;ctx.fillStyle="#fff36d";ctx.beginPath();ctx.arc(x,y,r*1.65,0,Math.PI*2);ctx.fill();
    ctx.globalAlpha=1;ctx.fillStyle="#ffe13a";ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();ctx.restore();
}
function drawClouds(w,h){
    const off=(scrollOffset*.035)%(w+190);drawCloud(w-off,h*.23,.8);drawCloud(w*1.35-off,h*.34,.55);
}
function drawCloud(x,y,s){
    ctx.save();ctx.fillStyle="rgba(255,255,255,.88)";ctx.beginPath();ctx.arc(x,y,28*s,0,Math.PI*2);ctx.arc(x+31*s,y-12*s,36*s,0,Math.PI*2);ctx.arc(x+68*s,y,27*s,0,Math.PI*2);ctx.fillRect(x,y,68*s,28*s);ctx.fill();ctx.restore();
}
function drawDistantCity(w,h){
    const baseY=getGroundY()-h*.16,off=(scrollOffset*.12)%210;
    for(let x=-220-off;x<w+220;x+=105){
        const bh=45+(Math.abs(Math.floor(x/105))%3)*20;ctx.fillStyle="#6995a8";ctx.fillRect(x,baseY-bh,80,bh);ctx.fillStyle="#c7e9f1";
        for(let wy=baseY-bh+12;wy<baseY-8;wy+=15){ctx.fillRect(x+12,wy,8,7);ctx.fillRect(x+34,wy,8,7);ctx.fillRect(x+56,wy,8,7);}
    }
}
function drawTrees(w){
    const gy=getGroundY(),off=(scrollOffset*.35)%250;
    for(let x=-250-off;x<w+250;x+=250){
        ctx.fillStyle="#76542d";ctx.fillRect(x+48,gy-130,18,130);ctx.fillStyle="#168b4b";ctx.beginPath();ctx.arc(x+58,gy-145,48,0,Math.PI*2);ctx.arc(x+28,gy-125,35,0,Math.PI*2);ctx.arc(x+90,gy-125,36,0,Math.PI*2);ctx.fill();
    }
}
function drawRoad(w,h){
    const gy=getGroundY();ctx.fillStyle="#4b4b52";ctx.fillRect(0,gy,w,h-gy);ctx.fillStyle="#5b5b61";ctx.fillRect(0,gy,w,6);
    ctx.fillStyle="rgba(255,255,255,.06)";const off=scrollOffset%80;for(let x=-80-off;x<w+80;x+=80){ctx.fillRect(x,gy+45,18,3);ctx.fillRect(x+35,gy+95,12,3);ctx.fillRect(x+58,gy+145,20,3);}
}
function drawRoadLines(w,h){
    const gy=getGroundY(),y=gy+(h-gy)*.63,lw=95,gap=70,cycle=lw+gap,off=scrollOffset%cycle;ctx.fillStyle="#f5f2d7";for(let x=-cycle-off;x<w+cycle;x+=cycle)ctx.fillRect(x,y,lw,10);
}

function drawObstacles(){for(const o of obstacles) drawManhole(o);}
function drawManhole(o){
    const cx=o.x+o.width/2,cy=o.y+o.height/2;ctx.save();ctx.fillStyle=o.hit?"#c94e32":(o.large?"#3a2525":"#25262b");ctx.strokeStyle="#101014";ctx.lineWidth=o.large?5:4;ctx.beginPath();ctx.ellipse(cx,cy,o.width/2,o.height/2,0,0,Math.PI*2);ctx.fill();ctx.stroke();ctx.strokeStyle=o.hit?"#ff9b45":"#686a72";ctx.lineWidth=3;ctx.beginPath();ctx.ellipse(cx,cy,o.width*.32,o.height*.28,0,0,Math.PI*2);ctx.stroke();ctx.restore();
}
function drawItems(){for(const item of items) drawWater(item);}
function drawWater(item){
    const bob=Math.sin(item.bobOffset)*5;
    const w=item.width,h=item.height,unit=Math.max(2,Math.floor(w/16));
    const x=Math.round(item.x+w/2-8*unit),y=Math.round(item.y+bob+h/2-8*unit);
    ctx.save();
    // Pixel-art clear plastic bottle, blue cap and label.
    const rect=(px,py,pw,ph,color)=>{
        ctx.fillStyle=color;ctx.fillRect(x+px*unit,y+py*unit,pw*unit,ph*unit);
    };
    rect(6,0,4,2,"#194e86");rect(5,1,6,2,"#287ac5");
    rect(6,3,4,2,"#24658c");rect(5,4,6,2,"#286b94");
    rect(4,5,8,10,"#245a83");rect(5,15,6,1,"#245a83");
    rect(5,5,6,10,"#d6f7ff");rect(6,4,4,1,"#e4fbff");
    rect(5,7,6,7,"#8bd8f7");rect(5,5,1,9,"#f7ffff");
    rect(5,8,6,4,"#338bd7");rect(6,9,4,1,"#e8fcff");
    rect(7,10,2,1,"#e8fcff");rect(6,13,4,1,"#d0f5ff");
    rect(2,3,1,3,"#fff");rect(1,4,3,1,"#fff");
    ctx.restore();
}

function calculateFrameBaselines(){
    const iw=hippoRunImage.naturalWidth,ih=hippoRunImage.naturalHeight;if(!iw||!ih)return;
    const fw=Math.floor(iw/RUN_FRAME_COLS),fh=Math.floor(ih/RUN_FRAME_ROWS);
    const c=document.createElement("canvas"),a=c.getContext("2d",{willReadFrequently:true});if(!a)return;c.width=fw;c.height=fh;
    for(let frame=0;frame<RUN_FRAME_COUNT;frame++){
        const col=frame%RUN_FRAME_COLS,row=Math.floor(frame/RUN_FRAME_COLS);a.clearRect(0,0,fw,fh);a.drawImage(hippoRunImage,col*fw,row*fh,fw,fh,0,0,fw,fh);
        const data=a.getImageData(0,0,fw,fh).data;const sx=Math.floor(fw*.18),ex=Math.ceil(fw*.82);let low=fh-1,found=false;
        for(let y=fh-1;y>=0&&!found;y--)for(let x=sx;x<ex;x++){
            const i=(y*fw+x)*4,r=data[i],g=data[i+1],b=data[i+2],alpha=data[i+3],white=r>225&&g>225&&b>225;
            if(alpha>35&&!white){low=y;found=true;break;}
        }
        frameBaselines[frame]=low;
    }
    spriteBaselinesReady=true;
}
function drawHippo(){
    if(!hippoRunImage.complete||hippoRunImage.naturalWidth===0){drawHippoPlaceholder();return;}
    const fw=hippoRunImage.naturalWidth/RUN_FRAME_COLS,fh=hippoRunImage.naturalHeight/RUN_FRAME_ROWS,col=hippo.frame%RUN_FRAME_COLS,row=Math.floor(hippo.frame/RUN_FRAME_COLS);
    const groundedLogicalY=getGroundY()-hippo.height,jumpOffset=hippo.y-groundedLogicalY;let drawY=hippo.y;
    if(spriteBaselinesReady&&frameBaselines[hippo.frame]!==null){drawY=getGroundY()-hippo.height*(frameBaselines[hippo.frame]/fh)+jumpOffset+FRAME_Y_ADJUSTMENTS[hippo.frame];}
    ctx.save();ctx.imageSmoothingEnabled=false;ctx.drawImage(hippoRunImage,col*fw,row*fh,fw,fh,Math.round(hippo.x),Math.round(drawY),Math.round(hippo.width),Math.round(hippo.height));ctx.restore();
}
function drawHippoPlaceholder(){ctx.save();ctx.fillStyle="#788da4";ctx.beginPath();ctx.ellipse(hippo.x+hippo.width/2,hippo.y+hippo.height/2,hippo.width*.42,hippo.height*.34,0,0,Math.PI*2);ctx.fill();ctx.restore();}
function drawParticles(){
    for(const p of particles){const opacity=Math.max(0,p.life/p.maxLife);ctx.save();ctx.globalAlpha=opacity;ctx.fillStyle=p.type==="dust"?"#d6d2ca":p.type==="heat"?"#ff7138":"#d8f7ff";ctx.fillRect(Math.round(p.x),Math.round(p.y),Math.round(p.size),Math.round(p.size));ctx.restore();}
}
function drawHeatOverlay(w,h){
    const intensity=heatwaveActive?.18:Math.min(Math.max((heat-72)/28,0)*.14,.14);ctx.save();ctx.globalAlpha=intensity;ctx.fillStyle="#ff4b20";ctx.fillRect(0,0,w,h);ctx.restore();
    if(heat>=88||heatwaveActive){const shift=Math.sin(performance.now()*.025)*2;ctx.save();ctx.globalAlpha=heatwaveActive?.28:.18;ctx.fillStyle="#ffdf4d";for(let y=getGroundY()-45;y<getGroundY();y+=10)ctx.fillRect(shift,y,w,2);ctx.restore();}
}
function flashCanvas(){if(typeof gameScreen.animate!=="function")return;gameScreen.animate([{filter:"brightness(1)"},{filter:"brightness(1.8)"},{filter:"brightness(1)"}],{duration:180,easing:"ease-out"});}

function updateHud(){
    const heatPercent=Math.max(0,Math.min(100,heat));scoreElement.textContent=`${Math.floor(score)}m`;heatFill.style.width=`${heatPercent}%`;heatBar.setAttribute("aria-valuenow",String(Math.round(heatPercent)));
    heatFill.style.filter=heatPercent<60?"none":heatPercent<85?"saturate(1.3)":"saturate(1.6) brightness(1.15)";
}
function endGame(){
    if(gameState!=="playing")return;
    stopAudio(bgm);
    cancelAnimationFrame(animationId);
    animationId=null;
    heatwaveNotice.classList.remove("show");
    showResult();
}
function cancelResultButtons(){
    clearTimeout(revealTimer);clearTimeout(enableTimer);
    revealTimer=enableTimer=null;buttonsReady=false;
    resultButtons.classList.remove("revealing","ready");
    resultButtons.setAttribute("aria-hidden","true");
    resultButtons.setAttribute("inert","");
    buttons.forEach(btn=>btn.disabled=true);
}
function resetResultState(){
    cancelResultButtons();
    result=null;registration="idle";
    registerButton.textContent="記録を登録";
}
function showResult(){
    resetResultState();
    gameState="result";
    const finalScore=Math.floor(score),rank=getRank(finalScore);
    result=Object.freeze({score:finalScore,title:rank.name,stars:rank.stars});
    registration="idle";registerButton.textContent="記録を登録";
    resultScore.textContent=finalScore.toLocaleString("ja-JP")+"m";
    rankName.textContent=rank.name;
    resultStars.replaceChildren();
    resultStars.setAttribute("aria-label","星"+rank.stars+"つ");
    for(let i=0;i<3;i++){
        const span=document.createElement("span");
        span.className=i<rank.stars?"earned":"unearned";
        span.textContent=i<rank.stars?"★":"☆";resultStars.append(span);
    }
    showScreen("result");
    showResultButtons(result);
}
function getRank(s){
    if(s>=2000)return {name:"あつあつキング",stars:3};
    if(s>=1000)return {name:"あつあつマスター",stars:2};
    return {name:"あつあつビギナー",stars:1};
}
function showResultButtons(snapshot){
    cancelResultButtons();
    revealTimer=setTimeout(()=>{
        if(gameState!=="result"||result!==snapshot)return;
        resultButtons.classList.add("revealing");
        enableTimer=setTimeout(()=>{
            if(gameState!=="result"||result!==snapshot)return;
            buttonsReady=true;resultButtons.classList.add("ready");
            resultButtons.setAttribute("aria-hidden","false");
            resultButtons.removeAttribute("inert");
            buttons.forEach(btn=>btn.disabled=false);
            registerButton.disabled=registration!=="idle";
        },350);
    },1500);
}
function shareResult(){
    if(!buttonsReady||!result)return;
    const message=`真夏のアスファルト、あつすぎる！☀️🔥
${result.score}m
無料ブラウザゲーム「${GAME_TITLE}」
${GAME_URL}
#アスファルトあつあつ
#カバゲーセン`;
    window.open("https://twitter.com/intent/tweet?text="+encodeURIComponent(message),"_blank","noopener,noreferrer");
}
async function registerResult(){
    if(!buttonsReady||!result||registration!=="idle")return;
    if(!db){console.error("記録登録サービスを読み込めませんでした");alert("登録に失敗しました");return;}
    const input=prompt("ニックネームを入力してね","匿名カバ");
    if(input===null||!input.trim())return;
    const snapshot=result;
    registration="pending";registerButton.disabled=true;registerButton.textContent="登録中...";
    try{
        const {error}=await db.from("kaba_scores").insert({
            game_id:GAME_ID,game_title:GAME_TITLE,nickname:input.trim(),
            rank_title:snapshot.title,score:snapshot.score
        });
        if(error)throw error;
        if(result!==snapshot||gameState!=="result")return;
        registration="done";registerButton.textContent="登録済み";alert("記録を登録しました！");
    }catch(e){
        console.error("記録登録に失敗",e);
        if(result!==snapshot||gameState!=="result")return;
        registration="idle";registerButton.textContent="記録を登録";
        registerButton.disabled=!buttonsReady;alert("登録に失敗しました");
    }
}
function returnToTitle(){
    stopRunningTasks();resetResultState();
    gameState="title";heatwaveNotice.classList.remove("show");showScreen("title");
}
function handleGameInput(e){if(gameState!=="playing")return;e.preventDefault();jump();}
canvas.addEventListener("pointerdown",handleGameInput);
window.addEventListener("keydown",e=>{if(gameState==="playing"&&(e.code==="Space"||e.code==="ArrowUp")){e.preventDefault();if(!e.repeat)jump();}});
startButton.addEventListener("click",startGame);
titleImage.addEventListener("click",startGame);
retryButton.addEventListener("click",()=>{if(buttonsReady)returnToTitle();});
homeButton.addEventListener("click",()=>{if(buttonsReady)location.href="https://afoolhippo.github.io/home/?skipTitle=1";});
shareButton.addEventListener("click",shareResult);
registerButton.addEventListener("click",registerResult);
gameTitleButton.addEventListener("click",e=>{e.preventDefault();e.stopPropagation();returnToTitle();});
function stopRunningTasks(){stopAudio(bgm);stopAudio(jumpSound);stopAudio(waterSound);stopAudio(damageSound);if(animationId!==null){cancelAnimationFrame(animationId);animationId=null;}}
function randomRange(min,max){return Math.random()*(max-min)+min;}
function initialize(){gameState="title";showScreen("title");resizeCanvas();if(hippoRunImage.complete&&hippoRunImage.naturalWidth>0)calculateFrameBaselines();}
initialize();
