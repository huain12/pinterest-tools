/* Pinterest Tools - all processing happens in the browser. */
(function(){
'use strict';
var $=function(id){return document.getElementById(id);};

/* ---------- shared helpers ---------- */
function loadImageFile(file){
  return new Promise(function(res,rej){
    if(!file||!/^image\//.test(file.type))return rej(new Error('Please choose an image file.'));
    var img=new Image(),url=URL.createObjectURL(file);
    img.onload=function(){res({img:img,url:url,name:file.name});};
    img.onerror=function(){rej(new Error('That image could not be read.'));};
    img.src=url;
  });
}
function wireDrop(dropId,inputId,onFiles){
  var drop=$(dropId),input=$(inputId);if(!drop||!input)return;
  drop.addEventListener('click',function(){input.click();});
  input.addEventListener('change',function(){if(input.files.length)onFiles([].slice.call(input.files));input.value='';});
  ['dragover','dragenter'].forEach(function(ev){drop.addEventListener(ev,function(e){e.preventDefault();drop.classList.add('over');});});
  ['dragleave','drop'].forEach(function(ev){drop.addEventListener(ev,function(e){e.preventDefault();drop.classList.remove('over');});});
  drop.addEventListener('drop',function(e){
    var files=[].slice.call(e.dataTransfer.files).filter(function(f){return /^image\//.test(f.type);});
    if(files.length)onFiles(files);
  });
}
function drawCover(ctx,img,x,y,w,h,zoom,ox,oy){
  zoom=zoom||1;ox=ox||0;oy=oy||0;
  var scale=Math.max(w/img.naturalWidth,h/img.naturalHeight)*zoom;
  var dw=img.naturalWidth*scale,dh=img.naturalHeight*scale;
  var dx=x+(w-dw)/2+ox,dy=y+(h-dh)/2+oy;
  ctx.save();ctx.beginPath();ctx.rect(x,y,w,h);ctx.clip();
  ctx.drawImage(img,dx,dy,dw,dh);ctx.restore();
}

/* ---------- 1. Image Downloader ---------- */
if($('dl-go')){
  var current=null;
  function showPreview(src,title){
    current=src;
    $('dl-preview').innerHTML='<img src="'+src+'" alt="Pin image preview" style="max-width:420px;border-radius:16px;border:1px solid var(--line)">';
    $('dl-out').classList.add('show');
    if(title)$('dl-title').textContent=title;
  }
  function pinIdFrom(url){
    var m=url.match(/pinterest\.[a-z.]+\/pin\/(\d+)/i)||url.match(/\/pin\/(\d+)/);
    return m?m[1]:null;
  }
  $('dl-go').addEventListener('click',function(){
    var url=$('dl-url').value.trim();
    $('dl-out').classList.remove('show');
    if(!url)return ptMsg('dl-msg','Paste a Pinterest pin URL or a direct image URL first.');
    if(/^https?:\/\/i\.pinimg\.com\//i.test(url)||/\.(jpe?g|png|webp|gif)(\?|$)/i.test(url)){
      showPreview(url,'Direct image');ptMsg('dl-msg','Image found. Use the download button below.',true);return;
    }
    var id=pinIdFrom(url);
    if(!id)return ptMsg('dl-msg','That does not look like a Pinterest pin URL. It should look like pinterest.com/pin/123456789/. Short links (pin.it) cannot be read here — open the pin first, then copy the full URL.');
    ptMsg('dl-msg','Looking up the pin…',true);
    var cb='ptCb'+Date.now();
    var timer=setTimeout(function(){cleanup();ptMsg('dl-msg','Pinterest did not respond. The pin may be private, deleted, or blocked. You can still open it on Pinterest and save your own image from there.');},12000);
    function cleanup(){clearTimeout(timer);delete window[cb];if(s.parentNode)s.remove();}
    window[cb]=function(data){
      cleanup();
      try{
        var pin=data&&data.data&&data.data[0];
        if(!pin||!pin.images)throw new Error('no image');
        var sizes=Object.keys(pin.images).sort(function(a,b){return parseInt(b)-parseInt(a);});
        var best=pin.images[sizes[0]];
        showPreview(best.url,pin.title||pin.description||'Pinterest pin');
        ptMsg('dl-msg','Preview loaded ('+(best.width||'?')+' × '+(best.height||'?')+'). Download only images you own or have permission to use.',true);
      }catch(e){
        ptMsg('dl-msg','No accessible image was returned for this pin. It may be private, a video pin, or removed. Nothing was downloaded.');
      }
    };
    var s=document.createElement('script');
    s.src='https://widgets.pinterest.com/v3/pidgets/pins/info/?pin_ids='+id+'&callback='+cb;
    s.onerror=function(){cleanup();ptMsg('dl-msg','Could not reach Pinterest. Check your connection and try again.');};
    document.body.appendChild(s);
  });
  $('dl-copy').addEventListener('click',function(){
    var url=$('dl-url').value.trim();
    if(url)ptCopy(url);else ptMsg('dl-msg','Nothing to copy yet — paste a URL first.');
  });
  $('dl-download').addEventListener('click',function(){
    if(!current)return;
    fetch(current).then(function(r){if(!r.ok)throw new Error(r.status);return r.blob();})
      .then(function(b){
        var ext=(b.type.split('/')[1]||'jpg').replace('jpeg','jpg');
        ptDownload(b,'pinterest-image.'+ext);ptToast('Download started');
      })
      .catch(function(){
        window.open(current,'_blank','noopener');
        ptMsg('dl-msg','Your browser blocked the direct download, so the full image opened in a new tab. Right-click (or long-press) it and choose Save image.',true);
      });
  });
  wireDrop('dl-drop','dl-file',function(files){
    loadImageFile(files[0]).then(function(r){
      showPreview(r.url,r.name);ptMsg('dl-msg','Your image is ready below.',true);
    }).catch(function(e){ptMsg('dl-msg',e.message);});
  });
}

/* ---------- 2. Collage Maker ---------- */
if($('col-canvas')){
  var imgs=[],layout='grid4';
  var LAYOUTS={
    side2:{cols:2,rows:1,label:'2 side by side'},
    grid4:{cols:2,rows:2,label:'4 grid'},
    grid6:{cols:2,rows:3,label:'6 grid'},
    strip3:{cols:1,rows:3,label:'3 vertical strip'},
    wide3:{cols:3,rows:1,label:'3 across'}
  };
  function renderThumbs(){
    var box=$('col-thumbs');box.innerHTML='';
    imgs.forEach(function(item,i){
      var d=document.createElement('div');d.className='th';d.draggable=true;d.dataset.i=i;
      d.innerHTML='<img alt="Collage image '+(i+1)+'" src="'+item.url+'"><button aria-label="Remove image">×</button>';
      d.querySelector('button').addEventListener('click',function(){imgs.splice(i,1);renderThumbs();draw();});
      d.addEventListener('dragstart',function(e){e.dataTransfer.setData('text/plain',i);d.classList.add('dragging');});
      d.addEventListener('dragend',function(){d.classList.remove('dragging');});
      d.addEventListener('dragover',function(e){e.preventDefault();});
      d.addEventListener('drop',function(e){
        e.preventDefault();var from=+e.dataTransfer.getData('text/plain');
        var moved=imgs.splice(from,1)[0];imgs.splice(i,0,moved);renderThumbs();draw();
      });
      box.appendChild(d);
    });
  }
  function draw(){
    var c=$('col-canvas'),L=LAYOUTS[layout];
    var W=1000,cellH=layout==='strip3'?500:(layout==='wide3'?620:500);
    var gap=+$('col-gap').value,H=L.rows*cellH+gap*(L.rows+1);
    c.width=W;c.height=H;
    var ctx=c.getContext('2d');
    ctx.fillStyle=$('col-bg').value;ctx.fillRect(0,0,W,H);
    var cw=(W-gap*(L.cols+1))/L.cols;
    for(var r=0;r<L.rows;r++)for(var col=0;col<L.cols;col++){
      var idx=r*L.cols+col,x=gap+col*(cw+gap),y=gap+r*(cellH+gap);
      if(imgs[idx])drawCover(ctx,imgs[idx].img,x,y,cw,cellH);
      else{ctx.fillStyle='rgba(127,127,127,.15)';ctx.fillRect(x,y,cw,cellH);}
    }
    $('col-out').classList.toggle('show',imgs.length>0);
  }
  wireDrop('col-drop','col-file',function(files){
    Promise.all(files.map(loadImageFile)).then(function(loaded){
      imgs=imgs.concat(loaded);renderThumbs();draw();
      ptMsg('col-msg',imgs.length+' image(s) in your collage. Drag thumbnails to reorder.',true);
    }).catch(function(e){ptMsg('col-msg',e.message);});
  });
  document.querySelectorAll('[data-layout]').forEach(function(b){
    b.addEventListener('click',function(){
      layout=b.dataset.layout;
      document.querySelectorAll('[data-layout]').forEach(function(x){x.classList.toggle('on',x===b);});
      draw();
    });
  });
  $('col-gap').addEventListener('input',draw);
  $('col-bg').addEventListener('input',draw);
  function exportAs(type){
    if(!imgs.length)return ptMsg('col-msg','Add at least one image first.');
    $('col-canvas').toBlob(function(b){ptDownload(b,'pinterest-collage.'+(type==='image/png'?'png':'jpg'));},type,.92);
  }
  $('col-png').addEventListener('click',function(){exportAs('image/png');});
  $('col-jpg').addEventListener('click',function(){exportAs('image/jpeg');});
  draw();
}

/* ---------- 3. Pin Resizer ---------- */
if($('rs-canvas')){
  var rs={img:null,w:1000,h:1500,zoom:1,ox:0,oy:0,mode:'fill'};
  function drawRs(){
    var c=$('rs-canvas');c.width=rs.w;c.height=rs.h;
    var ctx=c.getContext('2d');
    ctx.fillStyle=$('rs-bg').value;ctx.fillRect(0,0,rs.w,rs.h);
    if(rs.img){
      if(rs.mode==='fill')drawCover(ctx,rs.img,0,0,rs.w,rs.h,rs.zoom,rs.ox,rs.oy);
      else{
        var s=Math.min(rs.w/rs.img.naturalWidth,rs.h/rs.img.naturalHeight)*rs.zoom;
        var dw=rs.img.naturalWidth*s,dh=rs.img.naturalHeight*s;
        ctx.drawImage(rs.img,(rs.w-dw)/2+rs.ox,(rs.h-dh)/2+rs.oy,dw,dh);
      }
    }
    $('rs-size').textContent=rs.w+' × '+rs.h+' px';
  }
  wireDrop('rs-drop','rs-file',function(files){
    loadImageFile(files[0]).then(function(r){
      rs.img=r.img;rs.ox=rs.oy=0;rs.zoom=1;$('rs-zoom').value=100;
      $('rs-out').classList.add('show');drawRs();
      ptMsg('rs-msg','Image loaded ('+r.img.naturalWidth+' × '+r.img.naturalHeight+'). Drag the preview to position it.',true);
    }).catch(function(e){ptMsg('rs-msg',e.message);});
  });
  document.querySelectorAll('[data-preset]').forEach(function(b){
    b.addEventListener('click',function(){
      var p=b.dataset.preset.split('x');rs.w=+p[0];rs.h=+p[1];
      $('rs-w').value=rs.w;$('rs-h').value=rs.h;
      document.querySelectorAll('[data-preset]').forEach(function(x){x.classList.toggle('on',x===b);});
      drawRs();
    });
  });
  ['rs-w','rs-h'].forEach(function(id){$(id).addEventListener('input',function(){
    rs.w=Math.max(50,Math.min(4000,+$('rs-w').value||1000));
    rs.h=Math.max(50,Math.min(4000,+$('rs-h').value||1500));drawRs();
  });});
  $('rs-zoom').addEventListener('input',function(){rs.zoom=+$('rs-zoom').value/100;drawRs();});
  $('rs-bg').addEventListener('input',drawRs);
  $('rs-mode').addEventListener('change',function(){rs.mode=$('rs-mode').value;drawRs();});
  var drag=null,cv=$('rs-canvas');
  cv.style.touchAction='none';cv.style.cursor='grab';
  cv.addEventListener('pointerdown',function(e){drag={x:e.clientX,y:e.clientY,ox:rs.ox,oy:rs.oy};cv.setPointerCapture(e.pointerId);});
  cv.addEventListener('pointermove',function(e){
    if(!drag)return;var scale=rs.w/cv.getBoundingClientRect().width;
    rs.ox=drag.ox+(e.clientX-drag.x)*scale;rs.oy=drag.oy+(e.clientY-drag.y)*scale;drawRs();
  });
  cv.addEventListener('pointerup',function(){drag=null;});
  function exportRs(type){
    if(!rs.img)return ptMsg('rs-msg','Upload an image first.');
    cv.toBlob(function(b){ptDownload(b,'pinterest-pin-'+rs.w+'x'+rs.h+'.'+(type==='image/png'?'png':'jpg'));},type,.92);
  }
  $('rs-png').addEventListener('click',function(){exportRs('image/png');});
  $('rs-jpg').addEventListener('click',function(){exportRs('image/jpeg');});
  drawRs();
}

/* ---------- 4. Hashtag Generator ---------- */
var CATEGORIES={
  general:['pinterest','pinterestinspired','pinterestideas','pinterestfinds','savethis','pinworthy','ideas','inspiration','musttry','trendingnow'],
  home:['homedecor','homeideas','interiordesign','cozyhome','homestyling','smallspaceliving','budgetdecor','diyhome','homemakeover','roomideas'],
  food:['recipe','easyrecipes','foodie','homecooking','dinnerideas','healthyrecipes','baking','mealprep','comfortfood','foodblogger'],
  fashion:['outfitideas','fashioninspo','styleinspiration','ootd','wardrobeessentials','fashiontrends','capsulewardrobe','streetstyle','fashionblogger','lookbook'],
  beauty:['beautytips','skincare','makeuptutorial','hairideas','nailart','glowup','beautyhacks','selfcare','makeuplook','skincareroutine'],
  diy:['diyprojects','crafts','handmade','diyideas','crafting','upcycle','diydecor','craftideas','maker','weekendproject'],
  travel:['travelideas','wanderlust','travelguide','bucketlist','travelinspiration','vacationideas','hiddengems','travelblogger','exploremore','roadtrip'],
  wedding:['weddingideas','weddinginspiration','bridetobe','weddingdecor','weddingplanning','bridal','weddingday','engaged','weddingdetails','dreamwedding'],
  fitness:['fitnessmotivation','workout','healthyhabits','homeworkout','fitnessjourney','wellness','yoga','healthylifestyle','fitlife','morningroutine'],
  business:['smallbusiness','entrepreneur','marketingtips','businesstips','contentcreator','socialmediatips','bloggingtips','sidehustle','brandbuilding','digitalmarketing']
};
function slugWords(text){
  return text.toLowerCase().replace(/[^a-z0-9\s]/g,' ').split(/\s+/).filter(Boolean);
}
function hashtagsFor(keyword,category){
  var words=slugWords(keyword),tags=[],seen={};
  function add(t){t=t.replace(/[^a-z0-9]/g,'');if(t.length>2&&!seen[t]){seen[t]=1;tags.push('#'+t);}}
  if(words.length){
    add(words.join(''));
    words.forEach(add);
    ['ideas','inspiration','tips','guide','forbeginners','athome','easy','best','howto','tutorial','checklist','planner','printable','free','diy','2026'].forEach(function(s){add(words.join('')+s);});
    if(words.length>1)add(words[0]+words[words.length-1]);
  }
  (CATEGORIES[category]||CATEGORIES.general).forEach(add);
  return tags.slice(0,30);
}
if($('ht-go')){
  var lastTags=[];
  function gen(){
    var kw=$('ht-keyword').value.trim();
    if(!kw)return ptMsg('ht-msg','Enter a keyword or topic first, for example "small kitchen decor".');
    lastTags=hashtagsFor(kw,$('ht-category').value);
    var box=$('ht-tags');box.innerHTML='';
    lastTags.forEach(function(t){
      var b=document.createElement('button');b.className='tag';b.type='button';b.textContent=t;
      b.title='Copy '+t;b.addEventListener('click',function(){ptCopy(t);});
      box.appendChild(b);
    });
    $('ht-out').classList.add('show');
    ptMsg('ht-msg',lastTags.length+' hashtags generated. Pinterest works best with a few relevant tags in the description — pick your strongest 5–10.',true);
  }
  $('ht-go').addEventListener('click',gen);
  $('ht-keyword').addEventListener('keydown',function(e){if(e.key==='Enter')gen();});
  $('ht-copy').addEventListener('click',function(){if(lastTags.length)ptCopy(lastTags.join(' '));});
}

/* ---------- 5. Title & Description Generator ---------- */
function titleCase(s){return s.replace(/\w\S*/g,function(w){return w.charAt(0).toUpperCase()+w.slice(1);});}
function generateCopy(topic,keyword,style){
  var T=titleCase(topic.trim()),K=keyword.trim().toLowerCase();
  var titlesByStyle={
    howto:[
      'How to '+T+': A Simple Step-by-Step Guide',
      T+' for Beginners: Everything You Need to Know',
      'The Easy Way to '+T+' (No Experience Needed)',
      T+' Explained: Tips, Mistakes to Avoid & Ideas',
      'How to '+T+' on a Budget — Save This Guide'
    ],
    list:[
      '15 '+T+' Ideas You Will Want to Save',
      '10 Best '+T+' Tips That Actually Work',
      '21 '+T+' Ideas for Every Budget',
      '7 '+T+' Mistakes (and What to Do Instead)',
      '12 Clever '+T+' Ideas to Try This Weekend'
    ],
    inspirational:[
      T+': Beautiful Ideas to Inspire Your Next Project',
      'Dreamy '+T+' Inspiration You Will Love',
      T+' Ideas That Make Everyday Life Prettier',
      'Save This: '+T+' Inspiration Board',
      T+' — Small Changes, Big Difference'
    ]
  };
  var titles=(titlesByStyle[style]||titlesByStyle.howto).map(function(t){
    return t.length>100?t.slice(0,97).trim()+'…':t;
  });
  var kwLine=K?(' Looking for '+K+'? This pin covers the essentials in one place.'):'';
  var descriptions=[
    T+' — save this pin for later.'+kwLine+' Inside you will find practical ideas, a simple checklist, and tips you can use right away. Tap through for the full guide, then follow for more '+(K||topic.toLowerCase())+' inspiration.',
    'Planning '+topic.toLowerCase()+'? Start here.'+kwLine+' We rounded up the ideas worth copying, the mistakes to skip, and a beginner-friendly way to get started today. Save it to your board so you can find it again.',
    'Everything about '+topic.toLowerCase()+' in one save-worthy pin.'+kwLine+' Includes step-by-step guidance, budget-friendly options, and answers to the questions beginners ask most. Click to read the full post.'
  ].map(function(d){return d.length>500?d.slice(0,497).trim()+'…':d;});
  return{titles:titles,descriptions:descriptions};
}
if($('td-go')){
  function render(){
    var topic=$('td-topic').value.trim();
    if(!topic)return ptMsg('td-msg','Enter your pin topic first, for example "small balcony garden".');
    var out=generateCopy(topic,$('td-keyword').value,$('td-style').value);
    var box=$('td-results');box.innerHTML='';
    function block(meta,text){
      var d=document.createElement('div');d.className='result-item';
      d.innerHTML='<div class="meta"></div><p></p><button class="btn small ghost" type="button">Copy</button>';
      d.querySelector('.meta').textContent=meta+' · '+text.length+' characters';
      d.querySelector('p').textContent=text;
      d.querySelector('button').addEventListener('click',function(){ptCopy(text);});
      box.appendChild(d);
    }
    out.titles.forEach(function(t,i){block('Title '+(i+1),t);});
    out.descriptions.forEach(function(d,i){block('Description '+(i+1),d);});
    $('td-out').classList.add('show');
    ptMsg('td-msg','Generated. Edit the wording so it sounds like you, and keep your main keyword near the start of the title.',true);
  }
  $('td-go').addEventListener('click',render);
  $('td-again').addEventListener('click',render);
}

/* expose pure logic for tests */
window.__pt={hashtagsFor:hashtagsFor,generateCopy:generateCopy};
})();
