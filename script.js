const TAU = Math.PI * 2;
const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);


function makePalette(n, baseHue){
  const arr = [];
  for(let i=0;i<n;i++){
    const h = (baseHue + (i*360)/n) % 360;
    arr.push(`hsl(${h} 70% ${i%2?50:60}%)`);
  }
  return arr;
}

function drawWheel(ctx, labels, rotation, colors, disabledSet){
  const {width, height} = ctx.canvas;
  const r = Math.min(width, height)/2 - 8;
  ctx.clearRect(0,0,width,height);

  ctx.save();
  ctx.translate(width/2, height/2);
  ctx.rotate(rotation);

  const n = Math.max(1, labels.length);
  const angle = TAU / n;
  const pal = colors || new Array(n).fill('#6aa7ff');

  // Disco base
  const grd = ctx.createRadialGradient(0,0, r*0.15, 0,0, r);
  grd.addColorStop(0, 'rgba(255,255,255,0.08)');

  ctx.fillStyle = grd; ctx.beginPath(); ctx.arc(0,0,r,0,TAU); ctx.fill();

  for(let i=0;i<n;i++){
    ctx.beginPath();
    ctx.moveTo(0,0);
    ctx.arc(0,0, r-6, i*angle, (i+1)*angle);
    ctx.closePath();
    ctx.fillStyle = pal[i % pal.length];
    ctx.fill();

    ctx.strokeStyle = 'rgba(255,255,255,.25)';
    ctx.lineWidth = 1.25;
    ctx.stroke();

    // Deshabilitado: velo gris
    if(disabledSet && disabledSet.has(labels[i])){
      ctx.save();
      ctx.clip();
      ctx.fillStyle = 'rgba(0,0,0,.35)';
      ctx.fillRect(-r, -r, 2*r, 2*r);
      ctx.restore();
    }

    if(labels[i]){
      ctx.save();
      ctx.rotate(i*angle + angle/2);
      ctx.textAlign = 'right';
      ctx.fillStyle = disabledSet && disabledSet.has(labels[i]) ? 'rgba(7,16,25,.6)' : '#071019';
      // Texto a lo largo del triángulo (dirección radial)
      const innerPad = 34;
      const outerPad = 18;
      const availLen = Math.max(20, r - innerPad - outerPad);
      // Calcular tamaño de fuente que quepa en la longitud radial
      let fs = 23;
      const fam = "system-ui, -apple-system, Segoe UI, Roboto, Ubuntu, Cantarell, Noto Sans, sans-serif";
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      // Reducir fuente si no cabe
      ctx.font = `600 ${fs}px ${fam}`;
      let w = ctx.measureText(labels[i]).width;
      if (w > availLen){
        fs = Math.max(10, Math.floor(fs * (availLen / w)));
        ctx.font = `600 ${fs}px ${fam}`;
      }
      // Posicionar a mitad de la franja radial
      ctx.translate(innerPad + availLen/2, 0);
      ctx.fillText(labels[i], 0, 0);
      ctx.restore();
    }
  }

  // Centro
  ctx.beginPath(); ctx.arc(0,0, 24, 0, TAU); ctx.fillStyle = '#e6eefc'; ctx.fill();

  ctx.restore();

  // Aro exterior
  ctx.strokeStyle = 'rgba(102,224,255,.45)';
  ctx.lineWidth = 6; ctx.beginPath();
  ctx.arc(width/2, height/2, r, 0, TAU); ctx.stroke();
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight){
  const words = String(text).split(' ');
  let line = '';
  let yy = y;
  for(let n=0;n<words.length;n++){
    const testLine = line + words[n] + ' ';
    const metrics = ctx.measureText(testLine);
    if(metrics.width > maxWidth && n>0){
      ctx.fillText(line, x, yy);
      line = words[n] + ' ';
      yy += lineHeight;
    } else {
      line = testLine;
    }
  }
  ctx.fillText(line, x, yy);
}

function pickRandom(arr){ return arr[Math.floor(Math.random()*arr.length)]; }
function nowTime(){
  const d=new Date(); return d.toLocaleTimeString(undefined,{hour:'2-digit',minute:'2-digit',second:'2-digit'});
}

// Overlay helpers
const overlay = document.getElementById('winner-overlay');
const overlayText = document.getElementById('winner-text');
function showWinner(text, ms=2200){
  overlayText.textContent = text;
  overlay.classList.add('show');
  setTimeout(()=> overlay.classList.remove('show'), ms);
}

class Roulette{
  constructor({canvasId, logId, resultId, buttonId, resetId, items, maxRepeats=1, onResult=null}){
    this.canvas = document.getElementById(canvasId);
    this.ctx = this.canvas.getContext('2d');
    this.logEl = document.getElementById(logId);
    this.resultEl = document.getElementById(resultId);
    this.btn = document.getElementById(buttonId);
    this.resetBtn = document.getElementById(resetId);

    this.allItems = [...items];
    this.maxRepeats = maxRepeats;
    this.rotation = -Math.PI/2; 
    this.isSpinning = false;
    this.counts = new Map();

    // Paleta fija por instancia
    this.baseHue = Math.floor(Math.random()*360);
    this.palette = makePalette(this.allItems.length, this.baseHue);

    this.forcedLabel = null;
    this.onResult = onResult;

    this.draw();
    this.btn.addEventListener('click', ()=> this.spin());
    this.resetBtn.addEventListener('click', ()=> this.reset());
    window.addEventListener('resize', ()=> this.draw());

    this.tickAudio = this.tickAudio || new Audio('assets/roulette_tick.wav');
    this.tickAudio.volume = 0.25;
    this.dingAudio = this.dingAudio || new Audio('assets/roulette_ding.wav');
    this.dingAudio.volume = 0.40;
    this._tickTimer = this._tickTimer || null;

  }

  get disabledSet(){
    const s = new Set();
    for(const it of this.allItems){
      if((this.counts.get(it)||0) >= this.maxRepeats) s.add(it);
    }
    return s;
  }

  draw(){
    drawWheel(this.ctx, this.allItems, this.rotation, this.palette, this.disabledSet);
  }

  reset(){
    if (this._tickTimer){ clearInterval(this._tickTimer); this._tickTimer = null; }
    try { this.tickAudio.pause(); } catch(e){}
    try { this.dingAudio.pause(); } catch(e){}

    this.isSpinning = false;
    this.rotation = -Math.PI/2;
    this.counts.clear();
    this.forcedLabel = null;                
    this.btn.disabled = false;
    this.resultEl.textContent = '';
    this.logEl.innerHTML = '';
    this.draw();
  }


  forceNext(label){
    if (this.allItems.includes(label)){
      this.forcedLabel = label;
    }
  }

  pickNext(){
    const allowed = this.allItems.filter(it => (this.counts.get(it)||0) < this.maxRepeats);
    if(!allowed.length) return null;


    if (this.forcedLabel && allowed.includes(this.forcedLabel)){
      const c = this.forcedLabel;
      this.forcedLabel = null; 
      return c;
    }

    return pickRandom(allowed);
  }

  spin(){
    if(this.isSpinning) return;
    const choice = this.pickNext();
    if(!choice){
      this.btn.disabled = true;
      this.resultEl.textContent = 'No quedan opciones válidas';
      return;
    }
    this.isSpinning = true;
    if (this._tickTimer) clearInterval(this._tickTimer);
    this._tickTimer = setInterval(()=>{
      try {
        this.tickAudio.currentTime = 0;
        const p = this.tickAudio.play();
        if (p && typeof p.catch==='function') p.catch(()=>{});
      } catch(e){}
    }, 100);


    const idx = this.allItems.indexOf(choice);
    const n = this.allItems.length;
    const sliceAngle = TAU / n;

    // Colocar el centro del segmento 'idx' bajo el indicador (arriba).
    const baseTarget = -Math.PI/2 - (idx + 0.5) * sliceAngle;
    const extraTurns = 3 + Math.random()*2;
    const start = this.rotation;
    const end = baseTarget + extraTurns*TAU;

    const duration = 2300 + Math.random()*900;
    const t0 = performance.now();
    const animate = (now)=>{
      const t = Math.min(1, (now - t0)/duration);
      const e = easeOutCubic(t);
      this.rotation = start + (end - start)*e;
      this.draw();
      if(t < 1){ requestAnimationFrame(animate); }
      else {
        this.rotation = ((baseTarget % TAU) + TAU) % TAU;
        this.draw();
        this.finish(choice);
        if (this._tickTimer){ clearInterval(this._tickTimer); this._tickTimer = null; }
        try { this.dingAudio.currentTime = 0; this.dingAudio.play(); } catch(e){}
        this.isSpinning = false;
      }
    };
    requestAnimationFrame(animate);
  }

  finish(choice){
    const prev = this.counts.get(choice) || 0;
    this.counts.set(choice, prev + 1);

    // Deshabilitar si todos alcanzaron el máximo
    const allMaxed = this.allItems.every(it => (this.counts.get(it)||0) >= this.maxRepeats);
    if(allMaxed) this.btn.disabled = true;

    this.resultEl.textContent = `Resultado: ${choice}`;
    const p = document.createElement('p');
    p.textContent = `${choice}`;
    this.logEl.prepend(p);

    // Mostrar overlay grande
    showWinner(choice, 2400);

    this.draw();


    if (typeof this.onResult === 'function'){
      try { this.onResult(choice, this); } catch(e){}
    }
  }
}


const topics = [
  'Inteligencia Artificial',
  'Pensamiento crítico',
  'Autonomía',
  'Indagación',
  'Diversidad',
  'Sostenibilidad',
  'Creatividad',
  'Colaboración',
  'Ciudadanía global',
  'Ética digital',
  'Bienestar',
  'Innovación pedagógica',
  'Evaluación y competencias',
  'Nuevos modelos',
];

const names = ['Álvaro', 'Sandra', 'Javier', 'Ruth', 'Alan', 'Rosa María', 'Rebeca'];


const norm = (s) => String(s)
  .toLowerCase()
  .normalize('NFD').replace(/[\u0300-\u036f]/g,'')
  .replace(/\s+/g,' ').trim();

const topicToPerson = {
  [norm('Inteligencia Artificial')]: 'Rosa María',
  [norm('Pensamiento Crítico')]: 'Javier',
  [norm('Autonomía')]: 'Sandra',
  [norm('Indagación')]: 'Sandra',
  [norm('Diversidad')]: 'Rebeca',
  [norm('Sostenibilidad')]: 'Alan',
  [norm('Creatividad')]: 'Rosa María',
  [norm('Colaboración')]: 'Rebeca',
  [norm('Ciudadanía Global')]: 'Alan',
  [norm('Ética digital')]: 'Javier',
  [norm('Bienestar')]: 'Ruth',
  [norm('Innovación Pedagógica')]: 'Álvaro',
  [norm('Evaluación y competencias')]: 'Álvaro',
  [norm('Microcredenciales')]: 'Ruth',
};


const topicsWheel = new Roulette({
  canvasId:'topics-wheel', logId:'topics-log', resultId:'topics-result',
  buttonId:'spin-topics', resetId:'reset-topics',
  items: topics, maxRepeats: 1,
  onResult: (topic) => {
    
    const target = topicToPerson[norm(topic)];
    if (target){
      namesWheel.forceNext(target);
    }
  }
});

const namesWheel = new Roulette({
  canvasId:'names-wheel', logId:'names-log', resultId:'names-result',
  buttonId:'spin-names', resetId:'reset-names',
  items: names, maxRepeats: 2
});
