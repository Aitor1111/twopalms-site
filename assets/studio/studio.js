(()=>{
'use strict';
const $=(selector,root=document)=>root.querySelector(selector);
const $$=(selector,root=document)=>Array.from(root.querySelectorAll(selector));
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const mouse=matchMedia('(hover:hover) and (pointer:fine)');
const svg=id=>'<svg aria-hidden="true"><use href="#'+id+'"/></svg>';
const media='/assets/studio/media/';
const staticPath='/creative/assets/work/';
const src=file=>file.startsWith('s-')?staticPath+file:media+file;
const pic=(file,alt='')=>'<img src="'+src(file)+'" alt="'+alt+'" draggable="false">';
const call=$('.hero .cta').outerHTML;
const clamp=(n,min=0,max=1)=>Math.min(max,Math.max(min,n));
const time=n=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(Math.floor(n%60)).padStart(2,'0');
const menu=$('.menu');
const seal=$('.front .foil');
if(seal){
 const front=$('.front');
 front.onpointermove=e=>{
  if(reduced.matches||!mouse.matches)return;
  const b=front.getBoundingClientRect();
  seal.style.setProperty('--shine',((e.clientX-b.left)/b.width*68-34)+'%');
 };
 front.onpointerleave=()=>seal.style.removeProperty('--shine');
}
function menuState(on){menu.setAttribute('aria-expanded',on)}
menu.onclick=()=>menuState(menu.getAttribute('aria-expanded')!=='true');
document.addEventListener('click',e=>{if(!menu.contains(e.target))menuState(false)});
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&menu.getAttribute('aria-expanded')==='true'){menuState(false);menu.focus()}
});
$$('[data-call]').forEach(el=>el.innerHTML=call);
$$('.close').forEach(el=>{el.innerHTML=svg('plus');el.onclick=()=>el.closest('dialog').close()});
$$('dialog').forEach(el=>{
 el.onclick=e=>{
  const r=el.getBoundingClientRect();
  if(e.target===el&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))el.close();
 };
 el.addEventListener('close',()=>{$$('video',el).forEach(v=>v.pause());sync()});
});
function reveal(el,trigger){
 const r=trigger.getBoundingClientRect();
 el.showModal();el.scrollTop=0;sync();
 const b=el.getBoundingClientRect();
 if(!reduced.matches)el.animate([
   {opacity:.28,transform:'translate('+((r.x+r.width/2-b.x-b.width/2)*.32)+'px,'+((r.y+r.height/2-b.y-b.height/2)*.32)+'px) scale(.84)'},
   {opacity:1,transform:'none'}],{duration:360,easing:'cubic-bezier(.16,1,.3,1)'});
}
// The strip samples the finished edit in 36 evenly spaced frames.
const duration=81.75;
const film=$('#film'), movie=$('video',film),seek=$('.seek'),preview=$('.preview');
const story=matchMedia('(max-width: 740px) and (orientation: portrait)');
const teaser=$('.still'),motion=$('.motion');
function motionUI(){
 const paused=teaser.hasAttribute('data-stopped');
 motion.hidden=reduced.matches;
 motion.setAttribute('aria-label',paused?'Play preview':'Pause preview');
 motion.innerHTML=svg(paused?'play':'pause');
}
motion.onclick=()=>{teaser.toggleAttribute('data-stopped');motionUI();sync()};
reduced.addEventListener('change',motionUI);motionUI();
$('.legend time').textContent=time(Math.round(duration));
function setFilm(){
 const key=story.matches?'story':'wide';
 if(movie.dataset.format===key)return;
 movie.dataset.format=key;
 film.classList.toggle('portrait',story.matches);
 movie.src='/assets/studio/media/twopalms-'+key+'.mp4';
 movie.load();
}
story.addEventListener('change',()=>{
 clearPreview();
 if(!film.open||document.fullscreenElement||movie.webkitDisplayingFullscreen)return;
 const t=movie.currentTime,playing=!movie.paused;
 setFilm();
 movie.currentTime=t;
 if(playing)movie.play().catch(()=>{});
});
let position=0;
function capture(pos){
 position=clamp(pos,0,.998);
 const i=Math.floor(position*36);
 preview.hidden=false;
 const pad=preview.offsetWidth/2;
 preview.style.left=clamp(position*seek.clientWidth,pad,seek.clientWidth-pad)+'px';
 preview.style.backgroundPosition=(i%6*20)+'% '+(Math.floor(i/6)*20)+'%';
 $('time',preview).textContent=time(position*duration);
 seek.style.setProperty('--t',position);
}
function clearPreview(){preview.hidden=true;seek.style.removeProperty('--t')}
function play(pos){
 clearPreview();
 setFilm();
 reveal(film,$('.cover'));
 movie.currentTime=pos*duration;
 movie.play().catch(()=>{});
}
seek.onpointermove=e=>{const b=seek.getBoundingClientRect();capture((e.clientX-b.left)/b.width)};
seek.onpointerleave=seek.onblur=clearPreview;
seek.onkeydown=e=>{
 if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();capture(position+(e.key==='ArrowLeft'?-1:1)/36)}
};
seek.onclick=e=>{const b=seek.getBoundingClientRect();play(e.detail?clamp((e.clientX-b.left)/b.width,0,.99):position)};
$('#play-film').onclick=()=>play(0);
film.addEventListener('close',()=>movie.pause());

// Each model powers both the tile and the expanded demonstration.
const steps=[
 {name:'Research',class:'research',headline:'Why do people hesitate?',intro:'We map your products, brand voice, customer feedback and the ads competitors keep running. Here’s what that looks like for eyewear.',
 options:[
 ['Reviews','Will these fit me?','If fit keeps coming up in reviews, our first idea is a try-on with the same frame on different faces.','emery-frame.webp'],
 ['Competitors','What makes these different?','If every brand shows the frame from the front, we can show how the hinges and temples feel in use.','emery-air.webp'],
 ['Meta data','What happens after the click?','If an ad attracts clicks but few orders, we check whether the shopper lands on the exact frames they saw.','emery-glasses.webp']
 ]},
 {name:'Concept Ledger',class:'strategy',headline:'Who needs to see what?',intro:'We built the Concept Ledger to connect each ad to an audience and a result. See how one silent alarm can speak to three different shopping decisions.',
 options:[
 ['Discovery','Show the problem.','Open on an alarm waking both partners. Test whether that scene catches more new shoppers than an opening product shot.','histrips-film.jpg'],
 ['Comparison','Show how it works.','Put the vibrating wristband beside a phone alarm. Compare the two openings by how many viewers go on to visit the product page.','histrips.jpg'],
 ['Decision','Answer the last question.','Can I set the time myself? Show the setup in one take and check whether more shoppers complete their order.','s-histrips-onyx-dont-try-xp.webp']
 ]},
 {name:'Production',class:'production',headline:'How do we bring it to life?',intro:'Our editors and designers build each ad around one idea. We compare results with your media buyer and log what to keep or change for the next round.',
 options:[
 ['Creator','Glowdrop · Creator video','Show the product in a real routine so a new customer can picture using it.','glow.mp4'],
 ['Animation','ZZEN · Animation','Show the highs and lows of a caffeine habit as a roller coaster in a laboratory.','lab.mp4'],
 ['Static','HiStrips · Static ad','Show what the product does in one frame so shoppers can understand it at a glance.','s-histrips-onyx-dont-try-xp.webp']
 ]}
];
function desk(){
 return '<span class="art desk"><span class="print rear">'+pic('emery-glasses.webp')+'</span><span class="print main">'+pic('emery-frame.webp')+'</span><span class="lens"><i class="handle"></i><i><span>'+pic('emery-frame.webp')+'</span></i></span><span class="bubble">Will these fit me?</span></span>';
}
// Position the enlarged photo from the inverse transform of the tilted print.
function glass(root,expanded){
 const lens=$('.lens',root),photo=$('.main img',root),magnified=$('.lens img',root);
 const reset=()=>move(.58,.4);
 function move(x,y){
  const a=clamp(x,.315,.652),b=clamp(y,.31,.68);
  lens.style.left=a*100+'%';lens.style.top=b*100+'%';
  const zoom=1.76/(.9*(expanded?.47:.42));
  magnified.style.width=(.581*zoom*100)+'%';
  magnified.style.height=(.731*zoom*100)+'%';
  magnified.style.left=(.5+(.475-a)*zoom)*100+'%';
  magnified.style.top=(.5+(.51-b)*zoom)*100+'%';
 }
 function aim(e){
  if(!expanded&&(!mouse.matches||reduced.matches))return;
  const b=root.getBoundingClientRect();
  move((e.clientX-b.left)/b.width,(e.clientY-b.top)/b.height);
 }
 root.onpointerdown=e=>{if(expanded){root.setPointerCapture(e.pointerId);aim(e)}};
 root.onpointermove=aim;
 root.onpointerleave=e=>{if(e.pointerType==='mouse')reset()};
 reset();
 return (file,label)=>{photo.src=magnified.src=src(file);$('.bubble',root).textContent=label;reset()};
}
const points=[[50,15,18,'histrips-film.jpg'],[80,30,20,'histrips.jpg'],[82,65,15,'s-histrips-onyx-dont-try-xp.webp'],[51,81,19,'s-histrips-onyx-shock-step-4-ladder.webp'],[18,69,16,'s-histrips-onyx-bargain-bin.webp'],[17,33,21,'s-histrips-onyx-loading-screen.webp']];
const pins=[[5,53],[29,13],[74,9],[96,50],[68,81],[35,87]];
function map(big){
 let lines='',dots='';
 [...points,...pins].forEach(([x,y,d,file],i)=>{
  const style='--x:'+x+'%;--y:'+y+'%;';
  const curve='M50 49 Q'+(50+(x-50)*.28)+' '+(y+(i%2?5:-5))+' '+x+' '+y;
  lines+='<path d="'+curve+'"/><path class="signal" style="animation-delay:-'+(i*.31)+'s" d="'+curve+'"/>';
  if(!file)dots+='<i class="pin" style="'+style+'"></i>';
  else{
   const tag=big?'button':'span';
   dots+='<'+tag+' class="node" style="'+style+'--d:'+d+'%">'+pic(file)+'</'+tag+'>';
  }
 });
 return '<span class="art map"><i class="orbit"></i><i class="orbit far"></i><svg aria-hidden="true" class="links" viewBox="0 0 100 100">'+lines+'</svg>'+dots+'<span class="hub">'+(big?pic('histrips-film.jpg'):'<img src="/assets/studio/brand/mark.svg" alt="">')+'</span></span>';
}
const frames=['zzen.jpg','lab.jpg','zzen-bottles.jpg','glow-show.jpg','glow.jpg','emery-detail.jpg','emery.jpg','emery-look.jpg','db-creator.jpg'];
function edit(big){
 return '<span class="art edit"><span class="deck"><span class="clip">'+pic('lab.jpg')+'</span><span class="clip">'+pic('emery-detail.jpg')+'</span><span class="clip">'+pic('glow.jpg')+'</span></span>'+
 (big?'<button class="player-toggle" aria-label="Play clip"></button>':'<span class="edit-tool">'+svg('play')+'</span>')+
 '<span class="strip">'+frames.map(file=>pic(file)).join('')+'<span class="needle"></span></span></span>';
}
const arts=[desk,map,edit],tiles=$$('.tile'),tour=$('#tour'),stage=$('.stage',tour);
tiles.forEach((tile,i)=>{
 const visual=$('.visual',tile);visual.setAttribute('aria-hidden','true');visual.innerHTML=arts[i](false);
 if(i===0)glass($('.desk',visual),false);
 tile.onclick=()=>{openStep(i);reveal(tour,tile)};
});
function player(){
 const main=$('.clip:last-child',stage),toggle=$('.player-toggle',stage),strip=$('.strip',stage),needle=$('.needle',strip);
 let video;
 function state(){
  if(!video)return;
  toggle.innerHTML=svg(video.paused?'play':'pause');
  toggle.setAttribute('aria-label',video.paused?'Play clip':'Pause clip');
 }
 function select(file){
  if(video){video.onpause=video.onplay=video.ontimeupdate=null;video.pause()}
  const still=!file.endsWith('.mp4');
  toggle.hidden=strip.hidden=still;
  main.innerHTML=still?pic(file,'HiStrips static ad'):'<video muted playsinline loop preload="metadata" poster="'+src(file.replace('mp4','jpg'))+'" src="'+src(file)+'"></video>';
  video=$('video',main);
  if(!video){main.classList.add('flat');return}
  main.classList.remove('flat');
  video.muted=true;video.onplay=video.onpause=state;state();
  $$('img',strip).forEach((el,i)=>{el.src='/assets/studio/media/'+file.split('.')[0]+'-'+i+'.jpg'});
  function update(){
   if(video&&isFinite(video.duration)){
    needle.style.left=(2.4+94.7*video.currentTime/video.duration)+'%';
    strip.setAttribute('aria-valuenow',Math.round(video.currentTime*100/video.duration));
   }
  }
  needle.style.left='2.4%';
  video.ontimeupdate=update;
  if(!reduced.matches)video.play().catch(()=>{});
 }
 toggle.onclick=()=>video.paused?video.play().catch(()=>{}):video.pause();
 strip.setAttribute('role','slider');strip.setAttribute('aria-label','Clip position');strip.tabIndex=0;
 strip.setAttribute('aria-valuemin','0');strip.setAttribute('aria-valuemax','100');strip.setAttribute('aria-valuenow','0');
 let resume=false;
 function scrub(e){
  if(!video||!isFinite(video.duration))return;
  const b=strip.getBoundingClientRect();
  video.currentTime=clamp(((e.clientX-b.left)/b.width-.024)/.947)*video.duration;
 }
 strip.onkeydown=e=>{
  if(!video||!isFinite(video.duration))return;
  if(['ArrowRight','ArrowLeft','Home','End'].includes(e.key)){
   e.preventDefault();
   video.currentTime=e.key==='Home'?0:e.key==='End'?video.duration-.04:clamp(video.currentTime+(e.key==='ArrowRight'?.25:-.25),0,video.duration);
  }
 };
 strip.onpointerdown=e=>{if(!video)return;strip.setPointerCapture(e.pointerId);resume=!video.paused;video.pause();scrub(e)};
 strip.onpointermove=e=>{if(strip.hasPointerCapture(e.pointerId))scrub(e)};
 strip.onlostpointercapture=()=>{if(resume&&video&&tour.open)video.play().catch(()=>{})};
 return select;
}
function openStep(i){
 const step=steps[i],options=$('.choices',tour);
 $('video',stage)?.pause();
 stage.className='stage '+step.class;
 stage.innerHTML=arts[i](true);
 $('.tag',tour).textContent='0'+(i+1)+' / '+step.name;
 $('#step-title').textContent=step.headline;
 $('.explain',tour).textContent=step.intro;
 options.setAttribute('aria-label',step.name+' examples');
 options.innerHTML=step.options.map(([name])=>'<button>'+name+'</button>').join('');
 const update=[()=>glass($('.desk',stage),true),()=>file=>{$('.hub img',stage).src=src(file)},player][i]();
 const alternatives=[
  [1,'Which setting will work for me?','Compare a close-up of the four settings with a demonstration on the wrist. Check which version gets more shoppers to add it to their cart.'],
  [2,'Is it worth the price?','Test an offer against a product demonstration. Compare cost per purchase and margin after the discount.'],
  [0,'What if I sleep through my alarm?','Try an illustrated morning scene alongside a live-action version. See which opening keeps more people watching.']
 ];
 const nodes=$$('.node',stage);
 const choose=j=>{
  const [group,name,copy]=j<3?[j,...step.options[j].slice(1)]:alternatives[j-3];
  const file=i===1?points[j][3]:step.options[j][3];
  $('.example b',tour).textContent=name;$('.example p',tour).textContent=copy;
  $$('button',options).forEach((btn,n)=>btn.setAttribute('aria-pressed',group===n));
  nodes.forEach((node,n)=>{node.classList.toggle('chosen',j===n);node.setAttribute('aria-pressed',j===n)});
  $$('.links .signal',stage).forEach((p,n)=>p.classList.toggle('selected',j===n));
  update(file,name);
  if(!reduced.matches&&tour.open){
   const target=$(['.main','.hub','.clip:last-child'][i],stage);
   target.animate([{opacity:.55,scale:'.96'},{opacity:1,scale:'1'}],{duration:300,easing:'ease-out'});
  }
 };
 nodes.forEach((node,j)=>{
  node.setAttribute('aria-label',j<3?step.options[j][1]:alternatives[j-3][1]);
  node.onclick=()=>choose(j);
 });
 $$('button',options).forEach((b,j)=>b.onclick=()=>choose(j));choose(0);
 const next=$('.next',tour);
 next.innerHTML=i===2?call:'<button>Next · '+steps[i+1].name+svg('right')+'</button>';
 if(i!==2)$('button',next).onclick=()=>{openStep(i+1);tour.scrollTop=0;$('.choices button',tour).focus({preventScroll:true})};
}
tour.addEventListener('close',()=>{stage.replaceChildren()});
// The source reels are intentionally silent excerpts. Open any piece for controls.
const projects={
 emery:['Emery Optics','Product films & stills',['emery.mp4','emery-look.mp4','emery-detail.mp4','emery-blue.webp']],
 zzen:['ZZEN','Lab animation & creator videos',['lab.mp4','zzen.mp4','zzen-bottles.mp4','s-zzen-duo-de-munecos.webp']],
 histrips:['HiStrips','Character animation & static ads',['histrips.mp4','histrips-film.mp4','s-histrips-onyx-shock-step-4-ladder.webp','s-histrips-onyx-dont-try-xp.webp']],
 glow:['Glowdrop','Creator videos',['glow.mp4','glow-show.mp4']],
 monk:['Monk','Product animation & static ads',['monk-product.webp','time.mp4','s-monk-conoce-el-monk.webp','s-monk-instagram-bloqueado.webp']],
 edel:['EDEL','Campaign photography',['edel-gold.webp','edel-group.webp','edel-flash.webp']],
 daily:['Daily Bio Labs','Product demos & creator videos',['db-creator.mp4','db.mp4','s-daily-bio-labs-lost-cherry-checklist.webp']]
};
const rail=$('.rail'),viewer=$('#viewer'),frame=$('.frame');
let current,slide;
const poster=file=>src(file.replace('.mp4','.jpg'));
function showPiece(n){
 const [name,scope,items]=projects[current];
 slide=(n+items.length)%items.length;
 const file=items[slide],clip=file.endsWith('.mp4');
 const description=name+' · '+scope+' '+(slide+1);
 $('video',frame)?.pause();
 frame.innerHTML=clip?'<video muted playsinline loop controls poster="'+poster(file)+'" src="'+src(file)+'" aria-label="'+description+'"></video>':pic(file,description);
 if(clip&&!reduced.matches)$('video',frame).play().catch(()=>{});
 $('.pager output').textContent=(slide+1)+' / '+items.length;
 $$('.thumbs button').forEach((b,i)=>b.setAttribute('aria-pressed',i===slide));
 if(!reduced.matches)frame.firstChild.animate([{opacity:.6,transform:'scale(.98)'},{opacity:1,transform:'scale(1)'}],{duration:225,easing:'ease-out'});
}
function openWork(key,trigger){
 const [name,scope,items]=projects[key];
 current=key;
 $('#project-title').textContent=name;
 $('.project .tag').textContent='Client work';
 $('.scope').textContent=scope;
 $('.thumbs').innerHTML=items.map((f,i)=>'<button aria-label="View '+name+' piece '+(i+1)+'"><img alt="" src="'+poster(f)+'"></button>').join('');
 $$('.thumbs button').forEach((b,i)=>b.onclick=()=>showPiece(i));
 showPiece(0);
 reveal(viewer,trigger);
}
$('.pager .back').onclick=()=>showPiece(slide-1);
$('.pager .forward').onclick=()=>showPiece(slide+1);
viewer.onkeydown=e=>{
 if(e.target.tagName==='VIDEO')return;
 if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();showPiece(slide+(e.key==='ArrowRight'?1:-1))}
};
let start;
frame.addEventListener('touchstart',e=>{start=e.touches.length===1?e.touches[0]:null},{passive:true});
frame.addEventListener('touchend',e=>{
 if(!start)return;
 const dx=e.changedTouches[0].clientX-start.clientX;
 if(Math.abs(dx)>45&&Math.abs(dx)>Math.abs(e.changedTouches[0].clientY-start.clientY)&&start.clientY<frame.getBoundingClientRect().bottom-50)showPiece(slide+(dx>0?-1:1));
 start=null;
},{passive:true});
viewer.addEventListener('close',()=>frame.replaceChildren());
function sync(){
 const play=!document.hidden&&!$('dialog[open]')&&!reduced.matches;
 tiles.forEach(el=>el.classList.toggle('active',play&&el.dataset.visible==='true'));
 $$('video[data-src]').forEach(el=>{
  if(play&&!el.hasAttribute('data-stopped')&&el.dataset.visible==='true'){
   if(!el.hasAttribute('src'))el.src=el.dataset.src;
   el.play().catch(()=>{});
  }else el.pause();
 });
}
const observer=new IntersectionObserver(entries=>{
 for(const {target,isIntersecting,intersectionRatio} of entries)target.dataset.visible=isIntersecting&&intersectionRatio>.15;
 sync();
},{threshold:[0,.16,.65]});
tiles.forEach(t=>observer.observe(t));
reduced.addEventListener('change',sync);
document.addEventListener('visibilitychange',sync);
function controls(){
 const total=rail.scrollWidth-rail.clientWidth;
 $('.arrows').hidden=total<3;
 $('.arrows .back').disabled=rail.scrollLeft<4;
 $('.arrows .forward').disabled=rail.scrollLeft>total-4;
}
function render(){
 rail.innerHTML=Object.keys(projects).map(key=>{
   const [name,scope,items]=projects[key],file=items[0];
   const video=file.endsWith('.mp4')?'<video tabindex="-1" data-src="'+src(file)+'" muted playsinline loop preload="none" aria-hidden="true"></video>':'';
   return '<button class="workitem" data-key="'+key+'" aria-label="View '+name+' project, '+items.length+' pieces"><span class="photo"><img loading="lazy" src="'+poster(file)+'" alt="">'+video+
    '<span class="count">'+items.length+' pieces</span><span class="project-info"><b>'+name+'</b><small>'+scope+'</small><span class="view-label">View project '+svg('out')+'</span></span></span></button>';
 }).join('');
 $$('.workitem').forEach((b,i)=>{
   b.onclick=()=>openWork(b.dataset.key,b);
   if(!reduced.matches)b.animate([{opacity:.3,transform:'translateY(12px)'},{opacity:1,transform:'none'}],{duration:290,delay:i*30,easing:'ease-out',fill:'backwards'});
 });
 $$('video[data-src]').forEach(v=>{v.muted=true;v.onplaying=()=>v.classList.add('running');observer.observe(v)});
 rail.scrollLeft=0;controls();
}
function advance(dir){
 const distance=rail.children[1].offsetLeft-rail.children[0].offsetLeft;
 rail.scrollBy({left:dir*distance,behavior:reduced.matches?'instant':'smooth'});
}
$('.arrows .back').onclick=()=>advance(-1);
$('.arrows .forward').onclick=()=>advance(1);
rail.onscroll=controls;window.addEventListener('resize',controls);
render();
// Each service has a physical sample. Keep the active sample in view on touch screens.
const list=$$('.service-list details'),surface=$('.service-art');
const samples=[
 () => '<span class="contact-sheet">'+pic('glow.jpg')+'<video muted playsinline loop data-src="/assets/studio/media/lab.mp4" poster="/assets/studio/media/lab.jpg"></video>'+pic('emery-look.jpg')+'</span>',
 () => '<span class="prints">'+pic('s-histrips-onyx-loading-screen.webp')+pic('s-zzen-duo-de-munecos.webp')+pic('s-histrips-onyx-dont-try-xp.webp')+'</span>',
 () => '<span class="book"><span class="binding"></span><img class="book-logo" src="/assets/studio/brand/word-white.svg" alt=""><strong>Concept<br><em>Ledger.</em></strong><i></i><span>Creative strategy</span><span class="foil"><img src="/assets/studio/brand/seal.svg" alt=""></span></span>',
 () => '<span class="report"><i></i><span>Monk &nbsp; / &nbsp; Meta account</span><b>−38.7%</b><strong>Cost per purchase</strong><span class="bars"><u></u><u></u></span><span>August &nbsp; vs. &nbsp; October 2026</span></span>',
 () => '<span class="product-page"><span>•••</span>'+pic('emery-glasses.webp')+'<b>Emery Optics</b><span class="mini-buy">Add to bag '+svg('right')+'</span></span>',
 () => '<span class="brand-set">'+pic('edel-flash.webp')+pic('edel-gold.webp')+'<i><img src="/creative/assets/logos/edel.svg" alt=""></i></span>'
];
const openBook=$('.read-book'),bookStage=$('.service-stage'),spread=$('#spread');
const entries=[
 ['Eyewear','Will they suit me?', 'emery-frame.webp','Film three people trying on the same frame.','Compare purchases with a close-up of the frame alone.'],
 ['Silent alarm','Will it wake my partner?', 'histrips-film.jpg','Show one person getting up while their partner sleeps.','Test it against a demo of the vibrating band.'],
 ['Phone blocker','Can’t I just turn it off?', 'monk-product.webp','Show someone leaving the device in the kitchen before sitting down to work.','Compare it with a screen recording of the app.']
];
let leaf=0;
function turnPage(n){
 leaf=(n+entries.length)%entries.length;
 const [item,objection,file,idea,test]=entries[leaf];
 const pages=$('.paper-leaves');
 pages.innerHTML='<div><small>'+item+'</small><b>'+objection+'</b>'+pic(file)+'</div><div><small>What to film</small><p>'+idea+'</p><small>What to test</small><p>'+test+'</p></div>';
 $('.book-nav span').textContent='Example '+(leaf+1)+' / '+entries.length;
 if(!reduced.matches)pages.lastElementChild.animate([{transform:'rotateY(-80deg)',opacity:.35},{transform:'none',opacity:1}],{duration:390,easing:'cubic-bezier(.16,1,.3,1)'});
}
function bookState(open){
 openBook.setAttribute('aria-expanded',open);
 openBook.innerHTML=open?'<span>Close '+svg('plus')+'</span>':'<span>Open the Ledger '+svg('out')+'</span>';
 spread.hidden=!open;
 bookStage.classList.toggle('reading',open);
 if(open)turnPage(leaf);
}
openBook.onclick=()=>bookState(spread.hidden);
$('.book-nav button:first-child').onclick=()=>turnPage(leaf-1);
$('.book-nav button:last-child').onclick=()=>turnPage(leaf+1);
bookStage.onkeydown=e=>{
 if(spread.hidden)return;
 if(e.key==='Escape'){bookState(false);openBook.focus({preventScroll:true})}
 if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();turnPage(leaf+(e.key==='ArrowRight'?1:-1))}
};
function sample(i){
 bookState(false);
 openBook.hidden=i!==2;
 const v=$('video',surface);
 if(v){observer.unobserve(v);v.pause()}
 surface.innerHTML=samples[i]();
 $('.sheet-index').textContent='0'+(i+1)+' / 06';
 const clip=$('video',surface);
 if(clip){clip.muted=true;observer.observe(clip)}
 if(!reduced.matches)surface.animate([{transform:'translateY(8%) scale(.89) rotate(-5deg)',opacity:.25},{transform:'none',opacity:1}],{duration:440,easing:'cubic-bezier(.16,1,.3,1)'});
}
list.forEach((el,i)=>{
 const button=$('summary',el);
 button.onclick=e=>{
   e.preventDefault();
   if(el.open)return;
   list.forEach(row=>row.open=row===el);
   sample(i);
   if(innerWidth<=740){
     const section=$('.service-layout'),box=section.getBoundingClientRect();
     const edge=el.getBoundingClientRect().bottom;
     if(box.top<0||edge>innerHeight)window.scrollBy({top:Math.max(box.top-8,edge-innerHeight+18),behavior:reduced.matches?'instant':'smooth'});
   }
 };
});
function ledgerPage(){
 list.forEach((row,i)=>row.open=i===2);
 sample(2);
}
$('.peek').onclick=()=>{
 bookState(true);
 openBook.focus({preventScroll:true});
 bookStage.scrollIntoView({block:'center',behavior:reduced.matches?'instant':'smooth'});
};
if(location.hash==='#ledger')ledgerPage();else sample(0);
window.addEventListener('hashchange',()=>{if(location.hash==='#ledger')ledgerPage()});
})();
