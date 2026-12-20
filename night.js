// The three planes share a single, responsive WebP texture. Only the small
// luminous details are redrawn. Pausing never affects navigation or downloads.
(() => {
  const root = document.documentElement;
  const hero = document.querySelector('.hero');
  const toggle = hero.querySelector('.motion-toggle');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const pointer = matchMedia('(hover: hover) and (pointer: fine)');
  const planes = [...hero.querySelectorAll('.layer')];
  const emblem = hero.querySelector('.emblem');
  let visible = true, running = false, started = false, loop = 0;
  let time = 0, last = 0, painted = -1;
  let width, height, sky, lake, air, compact, cabin, chimney, travel;
  let px = 0, py = 0, x = 0, y = 0, lastScroll = -1;
  const sin = Math.sin, cos = Math.cos, pi = Math.PI;
  const clamp = n => Math.min(1, Math.max(0, n));
  const randoms = count => Array.from({length:count}, () =>
    [Math.random(), Math.random(), Math.random(), Math.random()]);
  const stars = randoms(95);
  const embers = randoms(45);
  const ripples = randoms(85);
  const guides = [[.06,.36,2],[.165,.205,3.8],[.226,.46,3],[.08,.61,2.4],
    [.29,.31,1.8],[.344,.185,1.26],[.438,.107,1.9],[.605,.15,2],[.684,.27,2.9],
    [.76,.42,1.4],[.916,.203,2.5],[.964,.39,3.4],[.89,.515,2.1],[.935,.07,1.2]];

  // Small cached sprites keep gradients out of the inner drawing loops.
  function sprite(color, beam = false) {
    const tile = document.createElement('canvas');
    tile.width = beam ? 2 : 64;
    tile.height = beam ? 128 : 64;
    const c = tile.getContext('2d');
    const g = beam ? c.createLinearGradient(0,0,0,128) : c.createRadialGradient(32,32,0,32,32,32);
    if (beam) {
      g.addColorStop(0, color+'00');
      g.addColorStop(.63, color+'4c');
      g.addColorStop(.87, color+'d9');
    } else {
      g.addColorStop(0,'#ffffff');
      g.addColorStop(.12,color+'ee');
      g.addColorStop(.35,color+'6e');
    }
    g.addColorStop(1,color+'00');
    c.fillStyle = g;
    c.fillRect(0,0,tile.width,tile.height);
    return tile;
  }

  function surface(plane, top, bottom) {
    const el = document.createElement('canvas');
    el.style.top = top*100 + '%';
    el.style.height = (bottom-top)*100 + '%';
    plane.append(el);
    const ctx = el.getContext('2d');
    return {el,ctx,top,bottom};
  }

  function resize() {
    // Match the native artwork coordinates at every CSS breakpoint.
    [width,height,cabin,chimney] = {
      mobile:[270,405,[223,332],[215,314]],
      mid:[350,403,[289,330],[281,312]],
      tablet:[494,398,[408,309],[395,281]],
      wide:[840,456,[693,351],[680,323]]
    }[getComputedStyle(planes[0]).getPropertyValue('--layout').trim()];
    compact = width < 400;
    travel = Math.min(12,hero.clientWidth*.014);
    const scale = Math.min(2, Math.max(1, Math.round(planes[0].clientWidth / width)));
    for (const {el,ctx,top,bottom} of [sky,lake,air]) {
      el.width = width*scale;
      el.height = Math.ceil(height*(bottom-top)*scale);
      ctx.setTransform(scale,0,0,scale,0,-height*scale*top);
      ctx.globalCompositeOperation = 'lighter';
    }
    painted = -1;
    lastScroll = -1;
  }

  function clear({ctx,top,bottom}) {
    ctx.clearRect(0,height*top-1,width,height*(bottom-top)+2);
    return ctx;
  }
  let cold,warm,ribbons;
  function point(c,icon,u,v,r,alpha) {
    c.globalAlpha = clamp(alpha);
    c.drawImage(icon,u-r,v-r,r*2,r*2);
  }

  function aurora(c,t) {
    // Curtain folds travel at different speeds, with a quiet area behind the title.
    const stride = compact ? 2 : 3;
    for (let i=0; i<width; i+=stride) {
      const u = i/width, edge = clamp((Math.abs(u-.5)-.12)*3.1);
      if (edge < .02) continue;
      const swell = sin(u*14+t*.37) + .4*cos(u*34-t*.48);
      for (let j=0; j<2; j++) {
        const shift = u*21 + t*(j ? -.47 : .33) + 1.9*j;
        const crest = height*((j ? .48 : .39) + .066*swell + .043*cos(shift));
        const depth = height*(.24+.052*cos(shift*1.7)+.035*sin(shift*2.7));
        const shine = .65+.21*cos(shift*2)+.14*sin(i*.88+t*.5);
        c.globalAlpha = edge * (j ? .22 : .32) * shine;
        c.drawImage(ribbons[j],i,crest-depth,stride,depth);
      }
    }
  }

  function meteor(c,progress,u,v,length) {
    if (progress<=0 || progress>=1) return;
    const k = 1-(1-progress)**1.37;
    const headX = u*width-length*k, headY = v*height+length*k*.47;
    const strength = sin(progress*pi)**1.4;
    const trail = Math.min(k,.52)*length;
    const tail = c.createLinearGradient(headX,headY,headX+trail,headY-trail*.47);
    tail.addColorStop(0,'#f9ffff');
    tail.addColorStop(.23,'#94d9ffac');
    tail.addColorStop(1,'#9686ff00');
    c.globalAlpha = strength;
    c.fillStyle = tail;
    c.beginPath();
    c.moveTo(headX,headY-.65);
    c.lineTo(headX+trail,headY-trail*.47);
    c.lineTo(headX,headY+.65);
    c.fill();
    point(c,cold,headX,headY,7,strength);
    c.fillStyle='#feffff';
    for (let i=1;i<7;i++) {
      c.globalAlpha = strength*(1-i/7)**2;
      c.fillRect(headX+trail*i/12,headY-trail*i/25+sin(i*84+progress*6)*2,1,1);
    }
  }

  function heavens(t) {
    const c = clear(sky);
    aurora(c,t);
    c.fillStyle = '#e6deff';
    for (const [u,v,s,k] of stars) {
      const a = (.5+.5*sin(t*(1.1+k*1.9)+s*43))**4;
      if (a<.04 || (v>.45 && Math.abs(u-.5)<.29)) continue;
      c.globalAlpha = a*.8;
      c.fillRect(Math.floor(u*width),Math.floor(v*height*.62),.65+s,.65+s);
    }
    for (const [u,v,r] of guides) {
      if (compact && u>=.22 && u<=.74) continue;
      const intensity = (.5+.5*sin(t*1.8+u*52+v*9))**3;
      if (intensity<.04) continue;
      const cx=u*width, cy=v*height;
      point(c,cold,cx,cy,r*4,intensity*.63);
      c.fillStyle='#c9e5ff';
      c.globalAlpha=intensity*.72;
      c.fillRect(cx-r*1.4,cy-.29,r*2.8,.58);
      c.fillRect(cx-.29,cy-r*1.8,.58,r*3.6);
    }
    const cycle=t%13;
    meteor(c,(cycle-.45)/1.44,.375,.145,width*.265);
    meteor(c,(cycle-1.09)/1.12,.294,.168,width*.165);
    meteor(c,(cycle-6.15)/1.62,.978,.126,width*.286);
    meteor(c,(cycle-10.55)/1.07,.224,.348,width*.13);
  }

  function water(t) {
    const c=clear(lake), horizon=Math.floor(height*.813);
    for(const [u,v,s,k] of ripples) {
      const dist = (u-.5)*(.24+.5*v);
      const pulse = (.5+.5*sin(t*(1.3+s)+k*32+v*8))**3;
      const len = (1+pulse*10)*(1+v*.78);
      const y = horizon+1+Math.floor(v*height*.18);
      const x = width*(.5+dist) + sin(t*.9+k*9)*4;
      c.globalAlpha = pulse*(.31+k*.35);
      c.fillStyle = Math.abs(dist)<.052+.08*v ? '#ffc990' : '#9a92ff';
      c.fillRect(x-len*.5,y,len,.52+s*.4);
    }
  }

  function forest(t) {
    const c = clear(air);
    const glow=.18+.042*sin(t*3)+.02*sin(t*8);
    const s=compact ? .63 : 1;
    point(c,warm,cabin[0],cabin[1],s*29,glow);
    c.fillStyle='#9091cf';
    for (let i=0;i<8;i++) {
      const p = (t*.17+i/8)%1;
      const size = s*(3+4*p);
      c.globalAlpha=.31*(1-p)*clamp(p*12);
      c.fillRect(Math.round(chimney[0]-p*17+p*6*sin(t-6*p)-size/2),
        Math.round(chimney[1]-p*34),size,size*.65);
    }
    for (const [u,v,r,k] of embers) {
      if (compact && r>.68) continue;
      const age = (t*(.074+r*.038)+k)%1;
      const x = (u>.5 ? width : 0)+(u>.5?-1:1)*width*(.03+.23*v)
        + sin(t*.82+k*13)*4+age*7;
      const y = height*(.92-.29*age-.09*r)+2*sin(t*1.3+v*18);
      const a = sin(age*pi)**1.5*(.56+.37*cos(t*2+v*47));
      point(c,warm,x,y,3+r*5,a*.82);
      c.globalAlpha = a;
      c.fillStyle='#ffba76';
      c.fillRect(x-.65,y-.65,1.35,1.35);
    }
  }

  function frame(now) {
    if (!running) return;
    const dt = Math.min(.055, (now-last)/1000);
    last = now;
    time += dt;
    const scroll = Math.max(0,window.scrollY);
    const moving = Math.abs(x-px)+Math.abs(y-py) > .0005;
    if (moving || lastScroll!==scroll) {
      const follow = 1-Math.exp(-dt*5.7);
      x += (px-x)*follow;
      y += (py-y)*follow;
      lastScroll = scroll;
      // Do not move the hit areas of the navigation or download links.
      planes[0].style.transform = 'translate3d('+x*4+'px,'+(scroll*.18+y*2)+'px,0)';
      planes[1].style.transform = 'translate3d('+(-x*4)+'px,'+(scroll*.062-y*2)+'px,0)';
      planes[2].style.transform = 'translate3d('+(-x*travel)+'px,'+(-y*7)+'px,0)';
      emblem.style.transform = 'perspective(500px) rotateY('+x*16+'deg) rotateX('+(-y*15)+'deg)';
    }
    if (time-painted >= (compact ? .040 : .032)) {
      heavens(time);
      water(time);
      forest(time);
      painted=time;
    }
    loop = requestAnimationFrame(frame);
  }

  function setup() {
    cold=sprite('#95bcff');
    warm=sprite('#ff9541');
    ribbons=[sprite('#39eeda',true),sprite('#aa68ff',true)];
    sky=surface(planes[0],0,.69);
    lake=surface(planes[1],.81,1);
    air=surface(planes[2],.54,1);
    started=true;
    resize();
    window.addEventListener('resize',resize,{passive:true});
    hero.addEventListener('pointermove', e => {
      if (!pointer.matches || !running || e.pointerType!=='mouse') return;
      px = e.clientX/hero.clientWidth*2-1;
      py = (e.clientY+window.scrollY)/hero.clientHeight*2-1;
    },{passive:true});
    hero.addEventListener('pointerleave',()=>{ px=py=0; });
  }

  function sync() {
    const paused=root.hasAttribute('data-quiet');
    const disabled=paused || reduce.matches;
    const active=visible && !document.hidden && !disabled;
    toggle.hidden=reduce.matches;
    toggle.title=paused?'Включить анимацию':'Остановить анимацию';
    toggle.setAttribute('aria-label',toggle.title);
    hero.classList.toggle('asleep', !visible || document.hidden);
    if (running===active) return;
    running=active;
    if (active) {
      if(!started) setup();
      last=performance.now();
      lastScroll=painted=-1;
      loop=requestAnimationFrame(frame);
    } else {
      cancelAnimationFrame(loop);
      px=py=x=y=0;
      for(const node of [...planes,emblem]) node.style.removeProperty('transform');
    }
  }

  toggle.addEventListener('click',()=>{
    const paused=root.toggleAttribute('data-quiet');
    try { localStorage.setItem('low-still',paused?'1':'0'); } catch {}
    sync();
  });
  reduce.addEventListener('change',sync);
  document.addEventListener('visibilitychange',sync);
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;sync()}).observe(hero);
  }
  sync();
})();
