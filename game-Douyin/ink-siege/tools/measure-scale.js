/**
 * 尺寸实测：用真实渲染像素（而不是配置里的比例常数）量「兵 / 城」的实际比值。
 *
 * 两种模式，都是像素级：
 *   A. 精灵探针：在页面里用离屏 canvas 单独画一个兵 / 一座城，getImageData 求不透明像素包围盒。
 *      含描边、脚下墨影、层级环、人口弧、城池文字，和战场上是同一套绘制代码。
 *      再按每张图、每个视口、每套皮肤算 lay.scale → cityRx，套用与 field.js 完全一致的公式求比值。
 *   B. GIF 抽检：ffmpeg 抽一帧 → 解 PNG → 连通域找墨块，用采集时写下的城池屏幕坐标/直径
 *      （screenshots/gif/*.json 旁车文件）排除城盘，剩下的墨块就是兵，量其包围盒高度比城直径。
 *
 * 用法：
 *   node tools/measure-scale.js            # A + B（B 需先跑 npm run gif）
 *   node tools/measure-scale.js --no-gif   # 只跑探针
 *   node tools/measure-scale.js --json     # 只输出 JSON
 * 产物：screenshots/scale-report.json
 */
'use strict';

var fs = require('fs');
var path = require('path');
var http = require('http');
var zlib = require('zlib');
var childProcess = require('child_process');

var ROOT = path.join(__dirname, '..');
var OUT = path.join(ROOT, 'screenshots', 'scale-report.json');
var GIF_DIR = path.join(ROOT, 'screenshots', 'gif');
var TMP = path.join('/tmp', 'ink-scale-' + process.pid);
var PORT = Number(process.env.PORT || 8161);
var CDP_PORT = Number(process.env.CDP_PORT || 9451);
var CHROME = process.env.CHROME_BIN || '/opt/google/chrome/chrome';

var server = null, chrome = null, ws = null, msgId = 0, pending = {};

function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

function mimeFor(file) {
  if (/\.html$/.test(file)) return 'text/html; charset=utf-8';
  if (/\.js$/.test(file)) return 'application/javascript; charset=utf-8';
  if (/\.json$/.test(file)) return 'application/json; charset=utf-8';
  if (/\.wav$/.test(file)) return 'audio/wav';
  if (/\.png$/.test(file)) return 'image/png';
  return 'application/octet-stream';
}

function startServer() {
  return new Promise(function (resolve, reject) {
    server = http.createServer(function (req, res) {
      var urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      if (urlPath === '/') urlPath = '/index.html';
      var file = path.join(ROOT, urlPath);
      if (file.indexOf(ROOT) !== 0 || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
        res.writeHead(404); res.end('not found'); return;
      }
      res.writeHead(200, { 'Content-Type': mimeFor(file), 'Cache-Control': 'no-store' });
      res.end(fs.readFileSync(file));
    });
    server.on('error', reject);
    server.listen(PORT, '127.0.0.1', function () { resolve(); });
  });
}

function launchChrome() {
  var args = [
    '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    '--disable-extensions', '--hide-scrollbars', '--mute-audio',
    '--user-data-dir=' + path.join(TMP, 'chrome'),
    '--remote-debugging-port=' + CDP_PORT,
    '--window-size=390,844', 'about:blank'
  ];
  chrome = childProcess.spawn(CHROME, args, { stdio: 'ignore' });
}

function cdp(method, params) {
  return new Promise(function (resolve, reject) {
    var id = ++msgId;
    pending[id] = { resolve: resolve, reject: reject };
    ws.send(JSON.stringify({ id: id, method: method, params: params || {} }));
    setTimeout(function () {
      if (pending[id]) { delete pending[id]; reject(new Error('CDP 超时: ' + method)); }
    }, 30000);
  });
}

function connect() {
  return fetch('http://127.0.0.1:' + CDP_PORT + '/json/list').then(function (r) { return r.json(); }).then(function (list) {
    var page = list.filter(function (t) { return t.type === 'page'; })[0];
    var url = page.webSocketDebuggerUrl;
    return new Promise(function (resolve, reject) {
      ws = new WebSocket(url);
      ws.onopen = function () { resolve(); };
      ws.onerror = function (e) { reject(e); };
      ws.onmessage = function (evt) {
        var msg = JSON.parse(evt.data);
        if (msg.id && pending[msg.id]) {
          var p = pending[msg.id]; delete pending[msg.id];
          if (msg.error) p.reject(new Error(msg.error.message)); else p.resolve(msg.result);
        }
      };
    });
  });
}

function evaluate(expr) {
  return cdp('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }).then(function (r) {
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.text + ' ' + JSON.stringify(r.exceptionDetails.exception && r.exceptionDetails.exception.description || ''));
    return r.result.value;
  });
}

/* ------------------------------------------------------------------ *
 * 模式 A：精灵探针（像素包围盒）
 * ------------------------------------------------------------------ */

/**
 * 在页面里执行：测 size=1 的兵/塔包围盒高度、各 r 的城包围盒直径，
 * 再按 field.js 的公式对 115 张图 × 4 视口 × 3 皮肤求「兵自身像素高 / 城绘制直径」。
 */
function probe(expr) { return evaluate(expr); }

function probeExpr() {
  return '(' + function () {
    var IS = window.InkSiege;
    var U = IS.Units, C = IS.Config, F = IS.Field;
    var SIZES = [[360, 640], [390, 844], [412, 915], [430, 932]];

    function bbox(draw) {
      var size = 420;
      var cv = document.createElement('canvas');
      cv.width = size; cv.height = size;
      var ctx = cv.getContext('2d');
      ctx.clearRect(0, 0, size, size);
      ctx.save();
      draw(ctx);
      ctx.restore();
      var d = ctx.getImageData(0, 0, size, size).data;
      var minX = 1e9, minY = 1e9, maxX = -1, maxY = -1;
      for (var y = 0; y < size; y++) {
        for (var x = 0; x < size; x++) {
          if (d[(y * size + x) * 4 + 3] > 8) {
            if (x < minX) minX = x; if (x > maxX) maxX = x;
            if (y < minY) minY = y; if (y > maxY) maxY = y;
          }
        }
      }
      if (maxX < 0) return { w: 0, h: 0 };
      return { w: maxX - minX + 1, h: maxY - minY + 1 };
    }

    var CLASSES = ['spear', 'cav', 'shield', 'bow', 'sword', 'boar', 'ghost', 'beast'];
    var skins = C.ART_STYLES.map(function (s) { return s.id; });
    var result = { skins: {}, rows: [], viewports: SIZES };

    for (var si = 0; si < skins.length; si++) {
      var skin = skins[si];
      var app = window.__IS_APP__;
      if (app && app.applyArtStyle) app.applyArtStyle(skin, true);

      // 兵：size=1 时的真实绘制高度（含描边/墨影/武器，取各兵种最大值）
      var unitH = 0, unitW = 0, perCls = {};
      for (var ci = 0; ci < CLASSES.length; ci++) {
        var cls = CLASSES[ci];
        var bb = bbox(function (ctx) {
          U.soldier(ctx, {
            cls: cls, x: 210, y: 330, size: 1, color: '#1b1815',
            t: 0.35, ratio: 1, engaged: true, moving: true
          });
        });
        perCls[cls] = bb.h;
        if (bb.h > unitH) unitH = bb.h;
        if (bb.w > unitW) unitW = bb.w;
      }

      // 塔：size=1 时的真实绘制高度
      var towerBB = bbox(function (ctx) {
        U.tower(ctx, { x: 210, y: 330, size: 1, color: '#1b1815', t: 0.35, ratio: 1, side: 0 });
      });

      // 城：按每个实际 r 量真实绘制直径（含层级环/人口弧/文字）
      var cityCache = {};
      function cityD(r, dense) {
        var key = r.toFixed(2) + (dense ? 'd' : '');
        if (cityCache[key]) return cityCache[key];
        var bb2 = bbox(function (ctx) {
          U.city(ctx, {
            r: r, dense: dense, t: 0.4, scale: 1,
            city: {
              id: 1, name: '平羌', x: 210, y: 210, owner: 0, type: 'attack',
              tier: 2, maxLevel: 3, pop: 2, need: 6, cap: 8, hp: 400, maxHp: 620
            }
          });
        });
        cityCache[key] = bb2;
        return bb2;
      }

      var rows = [];
      var maps = Object.keys(C.MAPS).map(function (k) { return C.MAPS[k]; });
      var platform = { createCanvas: function (w, h) { var cv = document.createElement('canvas'); cv.width = w; cv.height = h; return cv; } };
      for (var mi = 0; mi < maps.length; mi++) {
        var map = maps[mi];
        for (var vi = 0; vi < SIZES.length; vi++) {
          var w = SIZES[vi][0], h = SIZES[vi][1];
          var lay = F.layout(w, h, 44, 96, IS.Map.create(map.id), { x: 0, y: 0, scale: 1 });
          // 与 Battle 一致：cityR = clamp(minGap * cityGapRatio, 5.5, 26)
          var gap = map.minGap || 40;
          var cr = Math.min(26, Math.max(5.5, gap * C.RULE.cityGapRatio));
          var cityRx = Math.max(4.5, cr * lay.scale);
          var dense = cityRx < 13;
          // 改前：名义 34px 高 + 上下限夹取，sprite 溢出（枪/马头/墨影）没算进去
          var oldNominal = Math.min(34, Math.max(14, cityRx * 2 * 0.72));
          var oldDrawn = oldNominal * unitH / 34;
          // 改后：直接读渲染层的实测尺寸
          var sz = F.sizesFor(platform, cityRx, dense, skin);
          rows.push({
            map: map.id, viewport: w + 'x' + h, skin: skin,
            cityRx: Math.round(cityRx * 10) / 10,
            cityDrawnD: Math.round(sz.cityD * 10) / 10,
            unitH1: unitH,
            oldUnitPx: Math.round(oldDrawn * 10) / 10,
            newUnitPx: Math.round(sz.unitPx * 10) / 10,
            oldRatio: Math.round((oldDrawn / sz.cityD) * 1000) / 1000,
            newRatio: Math.round((sz.unitPx / sz.cityD) * 1000) / 1000
          });
        }
      }
      var cityProbe = {};
      [8, 13, 20, 30].forEach(function (rr) {
        cityProbe[rr] = cityD(rr, true);
      });
      result.cityProbe = cityProbe;
      result.skins[skin] = {
        unitH1: unitH, unitW1: unitW, perCls: perCls,
        towerH1: towerBB.h, towerW1: towerBB.w
      };
      result.rows = result.rows.concat(rows);
    }
    return result;
  } + ')()';
}

function summarize(rows) {
  var worst = { old: null, new: null };
  rows.forEach(function (r) {
    if (!worst.old || r.oldRatio > worst.old.oldRatio) worst.old = r;
    if (!worst.new || r.newRatio > worst.new.newRatio) worst.new = r;
  });
  var over = rows.filter(function (r) { return r.oldRatio > 0.5; }).length;
  var overNew = rows.filter(function (r) { return r.newRatio > 0.5; }).length;
  return {
    total: rows.length,
    oldMax: worst.old ? { ratio: worst.old.oldRatio, map: worst.old.map, skin: worst.old.skin, viewport: worst.old.viewport, cityDrawnD: worst.old.cityDrawnD, unitPx: worst.old.oldUnitPx } : null,
    newMax: worst.new ? { ratio: worst.new.newRatio, map: worst.new.map, skin: worst.new.skin, viewport: worst.new.viewport, cityDrawnD: worst.new.cityDrawnD, unitPx: worst.new.newUnitPx } : null,
    over50Old: over,
    over50New: overNew
  };
}

/* ------------------------------------------------------------------ *
 * 模式 C：整屏像素差分（真正的战场像素）
 * 同一帧渲染两次：一次带兵、一次把 sim.units 清空，逐像素相减，
 * 差额就是「兵这一层的全部实际绘制像素」——含描边、脚下墨影、血条、选中圈、叠兵。
 * 再和城池外圈直径（sim.cityR×1.52×2，换算到设备像素）比。
 * ------------------------------------------------------------------ */

function fieldDiffExpr(mapId) {
  return '(function(){' +
    'var U_soldier=window.InkSiege.Units.soldier;var F=window.InkSiege.Field;' +
    'var a=window.__IS_APP__;a.levelId=6;a.mapId="' + mapId + '";a.beginBattle();' +
    'var sim=a.battle,lay=a.hudLay(),ctx=a.ctx,cv=ctx.canvas;' +
    'a.field.time=0.3;' +
    'function grab(){a.field.render(ctx,sim,lay.field,{platform:a.platform,dark:false,selectedIds:[],selection:null,preview:null});' +
    'return ctx.getImageData(0,0,cv.width,cv.height).data;}' +
    'function grabOne(id){a.field.render(ctx,sim,lay.field,{platform:a.platform,dark:false,selectedIds:[],selection:null,preview:null,onlyUnit:id});' +
    'return ctx.getImageData(0,0,cv.width,cv.height).data;}' +
    'function grabNo(){a.field.render(ctx,sim,lay.field,{platform:a.platform,dark:false,selectedIds:[],selection:null,preview:null,hideUnits:true});' +
    'return ctx.getImageData(0,0,cv.width,cv.height).data;}' +
    'var noU=grabNo();' +
    'var sample=sim.units.slice(0,6);' +
    'var withU=grabOne(sample.length?sample[0].id:-1);' +
    'var W=cv.width,H=cv.height,cell=W/(a.w||390);' +
    'var mark=new Uint8Array(W*H);' +
    'function diffTo(withU){for(var i=0;i<W*H;i++){mark[i]=0;var o=i*4;' +
    'var d=Math.abs(withU[o]-noU[o])+Math.abs(withU[o+1]-noU[o+1])+Math.abs(withU[o+2]-noU[o+2]);' +
    'if(d>36)mark[i]=1;}}' +
    'diffTo(withU);' +
    // 城池盘涂掉（城本身不在这两层差分里，但脉动/层级环会影响边缘）
    'var rr0=[];for(var c=0;c<sim.cities.length;c++){var ci=sim.cities[c];' +
    'var sx=(ci.x*lay.field.scale+lay.field.ox)*cell,sy=(ci.y*lay.field.scale+lay.field.oy)*cell;' +
    'var rd=Math.max(4.5,sim.cityR*lay.field.scale)*1.6*cell;rr0.push([sx,sy,rd]);}' +
    'for(var k=0;k<rr0.length;k++){var p=rr0[k];' +
    'for(var y=Math.max(0,Math.floor(p[1]-p[2]));y<=Math.min(H-1,Math.ceil(p[1]+p[2]));y++){' +
    'for(var x=Math.max(0,Math.floor(p[0]-p[2]));x<=Math.min(W-1,Math.ceil(p[0]+p[2]));x++){' +
    'var dx=x-p[0],dy=y-p[1];if(dx*dx+dy*dy<=p[2]*p[2])mark[y*W+x]=0;}}}' +
    // 连通域
    'var seen=new Uint8Array(W*H),maxH=0,maxW=0,best=null,blobs=0;' +
    'for(var i2=0;i2<W*H;i2++){if(!mark[i2]||seen[i2])continue;' +
    'var st=[i2];seen[i2]=1;var mnX=1e9,mxX=-1,mnY=1e9,mxY=-1,area=0;' +
    'while(st.length){var cur=st.pop();var cy=(cur/W)|0,cx=cur-cy*W;area++;' +
    'if(cx<mnX)mnX=cx;if(cx>mxX)mxX=cx;if(cy<mnY)mnY=cy;if(cy>mxY)mxY=cy;' +
    'var nb=[[1,0],[-1,0],[0,1],[0,-1]];' +
    'for(var n=0;n<4;n++){var nx=cx+nb[n][0],ny=cy+nb[n][1];if(nx<0||ny<0||nx>=W||ny>=H)continue;' +
    'var ni=ny*W+nx;if(seen[ni]||!mark[ni])continue;seen[ni]=1;st.push(ni);}}' +
    'if(area<12)continue;blobs++;var bh=mxY-mnY+1,bw=mxX-mnX+1;' +
    'if(bh>maxH){maxH=bh;maxW=bw;best={x:mnX,y:mnY,w:bw,h:bh,area:area};}}' +
    'var szf=F.sizesFor({createCanvas:function(w,h){var c=document.createElement("canvas");c.width=w;c.height=h;return c;}},' +
    'Math.max(4.5,sim.cityR*lay.field.scale),Math.max(4.5,sim.cityR*lay.field.scale)<13,window.__IS_APP__.artStyleId);' +
    'var ringD=szf.cityD*cell;' +
    'var per=[];' +
    'for(var si=0;si<sample.length;si++){' +
    'var f2=grabOne(sample[si].id);diffTo(f2);' +
    'var seen2=new Uint8Array(W*H),mh=0,mw=0,mb=0;' +
    'for(var q=0;q<W*H;q++){if(!mark[q]||seen2[q])continue;var st2=[q];seen2[q]=1;' +
    'var mnX=1e9,mxX=-1,mnY=1e9,mxY=-1;' +
    'while(st2.length){var cu=st2.pop();var cy2=(cu/W)|0,cx2=cu-cy2*W;' +
    'if(cx2<mnX)mnX=cx2;if(cx2>mxX)mxX=cx2;if(cy2<mnY)mnY=cy2;if(cy2>mxY)mxY=cy2;' +
    'var nb2=[[1,0],[-1,0],[0,1],[0,-1]];' +
    'for(var n2=0;n2<4;n2++){var nx2=cx2+nb2[n2][0],ny2=cy2+nb2[n2][1];' +
    'if(nx2<0||ny2<0||nx2>=W||ny2>=H)continue;var ni2=ny2*W+nx2;' +
    'if(seen2[ni2]||!mark[ni2])continue;seen2[ni2]=1;st2.push(ni2);}}' +
    'var bh2=mxY-mnY+1,bw2=mxX-mnX+1;if(bh2>mh){mh=bh2;mw=bw2;}mb++;}' +
    'per.push({id:sample[si].id,cls:sample[si].cls,h:mh,w:mw,ratio:+(mh/ringD).toFixed(3),blobs:mb});}' +
    'per.sort(function(p,q){return q.h-p.h;});' +
    'var diag={};' +
    'if(per.length){var uu=sample.filter(function(z){return z.id===per[0].id;})[0];' +
    'var sc=F.sizesFor({createCanvas:function(w,h){var c=document.createElement("canvas");c.width=w;c.height=h;return c;}},' +
    'Math.max(4.5,sim.cityR*lay.field.scale),Math.max(4.5,sim.cityR*lay.field.scale)<13,window.__IS_APP__.artStyleId);' +
    'var cv2=document.createElement("canvas");cv2.width=200;cv2.height=200;var c2=cv2.getContext("2d");' +
    'c2.clearRect(0,0,200,200);c2.save();U_soldier(c2,uu,sc.unitSize);c2.restore();' +
    'var dd=c2.getImageData(0,0,200,200).data;var mn=1e9,mx=-1;' +
    'for(var yy=0;yy<200;yy++)for(var xx=0;xx<200;xx++){if(dd[(yy*200+xx)*4+3]>8){if(yy<mn)mn=yy;if(yy>mx)mx=yy;}}' +
    'diag={cls:uu.cls,unitSize:+sc.unitSize.toFixed(3),unitPx:+sc.unitPx.toFixed(2),' +
    'cityDcalc:+sc.cityD.toFixed(2),spriteIsoH:mx-mn+1,cell:cell,' +
    'unitScreenY:+(uu.y*lay.field.scale+lay.field.oy).toFixed(1)};}' +
    'var top=per.length?per[0]:{h:0,w:0,ratio:0,cls:"-",id:-1,blobs:0};' +
    'return {cityD:+ringD.toFixed(1),blobs:blobs,maxH:top.h,maxW:top.w,' +
    'ratio:top.ratio,best:top,per:per,diag:diag,units:sim.units.length,map:"' + mapId + '"};' +
    '})()';
}

/* ------------------------------------------------------------------ *
 * 模式 B：GIF 抽帧（像素连通域）
 * ------------------------------------------------------------------ */
function pngDecode(buf) {
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error('不是 PNG');
  var pos = 8, width = 0, height = 0, bitDepth = 0, colorType = 0, idat = [];
  while (pos < buf.length) {
    var len = buf.readUInt32BE(pos);
    var type = buf.toString('ascii', pos + 4, pos + 8);
    var data = buf.slice(pos + 8, pos + 8 + len);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0); height = data.readUInt32BE(4);
      bitDepth = data[8]; colorType = data[9];
      if (data[12] !== 0) throw new Error('不支持隔行 PNG');
    } else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
    pos += 12 + len;
  }
  if (bitDepth !== 8) throw new Error('只支持 8bit PNG: ' + bitDepth);
  var ch = colorType === 6 ? 4 : (colorType === 2 ? 3 : (colorType === 0 ? 1 : 0));
  if (!ch) throw new Error('不支持 colorType ' + colorType);
  var raw = zlib.inflateSync(Buffer.concat(idat));
  var stride = width * ch;
  var out = Buffer.alloc(width * height * 4);
  var prev = Buffer.alloc(stride);
  var cur = Buffer.alloc(stride);
  var p = 0;
  for (var y = 0; y < height; y++) {
    var ft = raw[p++];
    raw.copy(cur, 0, p, p + stride); p += stride;
    for (var i = 0; i < stride; i++) {
      var a = i >= ch ? cur[i - ch] : 0;
      var b = prev[i];
      var c = i >= ch ? prev[i - ch] : 0;
      var v = cur[i];
      if (ft === 1) v = (v + a) & 255;
      else if (ft === 2) v = (v + b) & 255;
      else if (ft === 3) v = (v + ((a + b) >> 1)) & 255;
      else if (ft === 4) {
        var pp = a + b - c;
        var pa = Math.abs(pp - a), pb = Math.abs(pp - b), pc = Math.abs(pp - c);
        v = (v + (pa <= pb && pa <= pc ? a : (pb <= pc ? b : c))) & 255;
      }
      cur[i] = v;
    }
    for (var x = 0; x < width; x++) {
      var o = (y * width + x) * 4;
      if (ch === 4) { out[o] = cur[x * 4]; out[o + 1] = cur[x * 4 + 1]; out[o + 2] = cur[x * 4 + 2]; out[o + 3] = cur[x * 4 + 3]; }
      else if (ch === 3) { out[o] = cur[x * 3]; out[o + 1] = cur[x * 3 + 1]; out[o + 2] = cur[x * 3 + 2]; out[o + 3] = 255; }
      else { out[o] = out[o + 1] = out[o + 2] = cur[x]; out[o + 3] = 255; }
    }
    var tmp = prev; prev = cur; cur = tmp;
  }
  return { w: width, h: height, data: out };
}

/** 墨块连通域：亮度低于阈值的像素聚团，返回包围盒。 */
function components(img, opts) {
  var w = img.w, h = img.h, d = img.data;
  var th = opts.threshold;
  var seen = new Uint8Array(w * h);
  var comps = [];
  var stack = [];
  for (var y0 = 0; y0 < h; y0++) {
    for (var x0 = 0; x0 < w; x0++) {
      var idx = y0 * w + x0;
      if (seen[idx]) continue;
      var o = idx * 4;
      var lum = (d[o] * 299 + d[o + 1] * 587 + d[o + 2] * 114) / 1000;
      if (lum > th) { seen[idx] = 1; continue; }
      var minX = x0, maxX = x0, minY = y0, maxY = y0, area = 0;
      stack.length = 0; stack.push(idx);
      seen[idx] = 1;
      while (stack.length) {
        var cur = stack.pop();
        var cy = (cur / w) | 0, cx = cur - cy * w;
        area++;
        if (cx < minX) minX = cx; if (cx > maxX) maxX = cx;
        if (cy < minY) minY = cy; if (cy > maxY) maxY = cy;
        for (var k = 0; k < 4; k++) {
          var nx = cx + (k === 0 ? 1 : k === 1 ? -1 : 0);
          var ny = cy + (k === 2 ? 1 : k === 3 ? -1 : 0);
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          var ni = ny * w + nx;
          if (seen[ni]) continue;
          var no = ni * 4;
          var nl = (d[no] * 299 + d[no + 1] * 587 + d[no + 2] * 114) / 1000;
          if (nl > th) { seen[ni] = 1; continue; }
          seen[ni] = 1; stack.push(ni);
        }
      }
      comps.push({ x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1, area: area });
    }
  }
  return comps;
}

/**
 * GIF 抽帧：抽相邻两帧做差，变化的墨迹就是「会动的兵」（城池是静的，不会进差分），
 * 再用这些墨块的包围盒高度比城池外圈直径。相邻帧位移只有 1~2px，
 * 差值块高度 ≈ 单兵实际绘制高度，不会把「走了一段路」算进兵高。
 */
function gifFrameCheck(name, meta) {
  var gifFile = path.join(GIF_DIR, name + '.gif');
  if (!fs.existsSync(gifFile)) return { name: name, skipped: '缺 GIF' };
  var prefix = path.join(TMP, name + '-f');
  childProcess.execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', gifFile,
    '-vf', 'select=eq(n\\,8)+eq(n\\,9)', '-vsync', '0', prefix + '%d.png']);
  var f1 = prefix + '1.png', f2 = prefix + '2.png';
  if (!fs.existsSync(f1)) return { name: name, skipped: '抽帧失败' };
  var a = pngDecode(fs.readFileSync(f1));
  var vw = (meta && meta.vw) || null;
  var b = fs.existsSync(f2) ? pngDecode(fs.readFileSync(f2)) : a;
  // 合成一张「变化掩膜」：动过的像素涂黑，其余留白
  var w = a.w, h = a.h;
  var mask = { w: w, h: h, data: Buffer.alloc(w * h * 4, 255) };
  for (var i = 0; i < w * h; i++) {
    var o = i * 4;
    var d = Math.abs(a.data[o] - b.data[o]) + Math.abs(a.data[o + 1] - b.data[o + 1]) + Math.abs(a.data[o + 2] - b.data[o + 2]);
    if (d > 60) { mask.data[o] = 0; mask.data[o + 1] = 0; mask.data[o + 2] = 0; }
  }
  var cities = (meta && meta.cities) || [];
  // GIF 帧可能是 CSS 尺寸也可能是 DPR2，用「帧宽 / 视口宽」反推缩放，别写死 2
  var cell = vw ? a.w / vw : 1;
  var field = (meta && meta.field) || null;
  var cityD = cities.length ? cities[0].d * cell : 0;
  // 先把城盘（含投降后整城变色这种大面积变化）涂白，避免把「城」自己当成兵
  for (var ci = 0; ci < cities.length; ci++) {
    var ccx = cities[ci].x * cell, ccy = cities[ci].y * cell;
    var cr2 = cities[ci].d * cell * 0.55;
    var x0 = Math.max(0, Math.floor(ccx - cr2)), x1 = Math.min(w - 1, Math.ceil(ccx + cr2));
    var y0 = Math.max(0, Math.floor(ccy - cr2)), y1 = Math.min(h - 1, Math.ceil(ccy + cr2));
    for (var yy = y0; yy <= y1; yy++) {
      for (var xx = x0; xx <= x1; xx++) {
        var dx2 = xx - ccx, dy2 = yy - ccy;
        if (dx2 * dx2 + dy2 * dy2 > cr2 * cr2) continue;
        var oo = (yy * w + xx) * 4;
        mask.data[oo] = 255; mask.data[oo + 1] = 255; mask.data[oo + 2] = 255;
      }
    }
  }
  var comps = components(mask, { threshold: 120 });
  function inCity(c) {
    var mx = (c.x + c.w / 2) * cell, my = (c.y + c.h / 2) * cell;
    for (var k = 0; k < cities.length; k++) {
      var cx = cities[k].x * cell, cy = cities[k].y * cell;
      var rr = cities[k].d * cell * 0.6;
      var dx = mx - cx, dy = my - cy;
      if (dx * dx + dy * dy < rr * rr) return true;
    }
    return false;
  }
  function inField(c) {
    if (!field || !field.w) return true;
    var x0 = field.x * cell, x1 = (field.x + field.w) * cell;
    var y0 = field.y * cell, y1 = (field.y + field.h) * cell;
    return c.x >= x0 && c.x + c.w <= x1 && c.y >= y0 && c.y + c.h <= y1;
  }
  var moving = comps.filter(function (c) {
    if (c.area < 18) return false;
    if (!inField(c)) return false;
    if (inCity(c)) return false;
    if (cityD && c.h > cityD * 0.9) return false;             // 比城还高的块是横幅/阵型，不是单兵
    if (c.area / (c.w * c.h) < 0.3) return false;             // 文字墨迹密度低，兵是实心剪影
    return c.h >= 4;
  });
  var maxH = 0, worst = null;
  moving.forEach(function (c) { if (c.h > maxH) { maxH = c.h; worst = c; } });
  if (process.env.DEBUG_GIF) {
    console.log('  [debug ' + name + '] ' + w + 'x' + h + ' 城直径=' + cityD.toFixed(1) +
      ' 变化块=' + comps.length + ' 候选=' + moving.length + ' maxH=' + maxH);
    moving.sort(function (p, q) { return q.h - p.h; }).slice(0, 5).forEach(function (c) {
      console.log('    x=' + c.x + ' y=' + c.y + ' w=' + c.w + ' h=' + c.h + ' area=' + c.area +
        ' 密度=' + (c.area / (c.w * c.h)).toFixed(2));
    });
  }
  return {
    name: name, frame: w + 'x' + h, cityD: Math.round(cityD * 10) / 10,
    soldierMaxH: maxH, ratio: cityD ? Math.round((maxH / cityD) * 1000) / 1000 : null,
    worst: worst, blobs: moving.length
  };
}

/* ------------------------------------------------------------------ */

(async function main() {
  var args = process.argv.slice(2);
  var withGif = args.indexOf('--no-gif') < 0;
  var jsonOnly = args.indexOf('--json') >= 0;
  fs.mkdirSync(TMP, { recursive: true });
  await startServer();
  launchChrome();
  for (var t = 0; t < 60; t++) {
    try { await connect(); break; } catch (e) { await sleep(250); }
  }
  await cdp('Page.enable');
  await cdp('Runtime.enable');
  await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await cdp('Page.navigate', { url: 'http://127.0.0.1:' + PORT + '/index.html' });
  await sleep(900);
  for (var k = 0; k < 40; k++) {
    var ok = await evaluate('!!window.__IS_APP__ && !!window.InkSiege && !!window.InkSiege.Field');
    if (ok) break;
    await sleep(200);
  }
  var probeRes = await probe(probeExpr());
  var sum = summarize(probeRes.rows);

  /* 模式 C：整屏像素差分（3 皮肤 × 4 视口 × 2 张图） */
  var FIELD_SIZES = [[360, 640], [390, 844], [412, 915], [430, 932]];
  var FIELD_MAPS = ['m305', 'm1304'];
  var fieldRes = [];
  var skins = Object.keys(probeRes.skins);
  for (var sk = 0; sk < skins.length; sk++) {
    await evaluate('window.__IS_APP__.applyArtStyle("' + skins[sk] + '",true)');
    for (var fv = 0; fv < FIELD_SIZES.length; fv++) {
      await cdp('Emulation.setDeviceMetricsOverride', { width: FIELD_SIZES[fv][0], height: FIELD_SIZES[fv][1], deviceScaleFactor: 2, mobile: true });
      await evaluate('(function(){var a=window.__IS_APP__;a.platform.resize();a.buildLayouts();return true;})()');
      for (var fm = 0; fm < FIELD_MAPS.length; fm++) {
        var fr = await evaluate(fieldDiffExpr(FIELD_MAPS[fm]));
        fr.skin = skins[sk];
        fr.viewport = FIELD_SIZES[fv][0] + 'x' + FIELD_SIZES[fv][1];
        fieldRes.push(fr);
      }
    }
  }
  await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await evaluate('window.__IS_APP__.applyArtStyle("mo",true)');
  var fieldWorst = fieldRes.reduce(function (m, r) { return (!m || r.ratio > m.ratio) ? r : m; }, null);

  var gifRes = [];
  if (withGif) {
    var names = ['01-tutorial', '02-city-upgrade', '03-surrender-npc', '04-spectate-end'];
    for (var gi = 0; gi < names.length; gi++) {
      var metaFile = path.join(GIF_DIR, names[gi] + '.json');
      var meta = fs.existsSync(metaFile) ? JSON.parse(fs.readFileSync(metaFile, 'utf8')) : null;
      try { gifRes.push(gifFrameCheck(names[gi], meta)); }
      catch (e) { gifRes.push({ name: names[gi], error: String(e.message || e) }); }
    }
  }

  var report = {
    generatedAt: new Date().toISOString(),
    sprite: probeRes.skins,
    cityProbe: probeRes.cityProbe,
    summary: sum,
    field: fieldRes,
    fieldWorst: fieldWorst,
    gif: gifRes
  };
  fs.writeFileSync(OUT, JSON.stringify(report, null, 2));

  if (!jsonOnly) {
    console.log('\n== 精灵探针（真实绘制像素） ==');
    Object.keys(probeRes.skins).forEach(function (s) {
      var v = probeRes.skins[s];
      console.log('  皮肤 ' + s + '：兵 size=1 绘制高 ' + v.unitH1 + 'px / 宽 ' + v.unitW1 + 'px，塔高 ' + v.towerH1 + 'px');
    });
    console.log('\n== 兵/城 比值（' + sum.total + ' 组：图 × 视口 × 皮肤） ==');
    console.log('  改前最大 ' + sum.oldMax.ratio + '（' + sum.oldMax.map + ' / ' + sum.oldMax.viewport + ' / ' + sum.oldMax.skin + '，城直径 ' + sum.oldMax.cityDrawnD + 'px，兵 ' + sum.oldMax.unitPx + 'px）');
    console.log('  改后最大 ' + sum.newMax.ratio + '（' + sum.newMax.map + ' / ' + sum.newMax.viewport + ' / ' + sum.newMax.skin + '，城直径 ' + sum.newMax.cityDrawnD + 'px，兵 ' + sum.newMax.unitPx + 'px）');
    console.log('  超过 0.5 的组：改前 ' + sum.over50Old + ' / ' + sum.total + '，改后 ' + sum.over50New + ' / ' + sum.total);
    console.log('\n== 整屏像素差分（同一帧带兵 / 不带兵，' + fieldRes.length + ' 组） ==');
    console.log('  最大 ' + fieldWorst.ratio + '（' + fieldWorst.map + ' / ' + fieldWorst.viewport + ' / ' + fieldWorst.skin +
      '，城直径 ' + fieldWorst.cityD + 'px，兵实际像素高 ' + fieldWorst.maxH + 'px，墨块 ' + fieldWorst.blobs + ' 个）');
    var overField = fieldRes.filter(function (r) { return r.ratio > 0.5; }).length;
    console.log('  超过 0.5 的组：' + overField + ' / ' + fieldRes.length);
    if (gifRes.length) {
      console.log('\n== GIF 抽帧（第 9 帧像素连通域） ==');
      gifRes.forEach(function (g) {
        if (g.error || g.skipped) { console.log('  ' + g.name + '：' + (g.error || g.skipped)); return; }
        console.log('  ' + g.name + '：城直径 ' + g.cityD + 'px，兵墨块最大高 ' + g.soldierMaxH + 'px，比值 ' + g.ratio + '（墨块 ' + g.blobs + ' 个）');
      });
    }
    console.log('\n报告：' + OUT);
  }
  try { ws.close(); } catch (e) { /* ignore */ }
  if (chrome) chrome.kill('SIGKILL');
  if (server) server.close();
  process.exit(0);
})().catch(function (e) {
  console.error('测量失败：', e && e.stack || e);
  try { ws.close(); } catch (err) { /* ignore */ }
  if (chrome) chrome.kill('SIGKILL');
  if (server) server.close();
  process.exit(1);
});
