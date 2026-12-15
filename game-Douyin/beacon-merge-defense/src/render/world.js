/* 战场绘制：木框棋盘 / 汉字兵牌 / 敌兵 / 阿斗城墙 / 帧动画武器 */
;(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('../core/config.js'), require('./art.js'), require('./anim.js'), require('./heroes.js'));
  } else {
    root.BMD = root.BMD || {};
    root.BMD.World = factory(root.BMD.Config, root.BMD.Art, root.BMD.Anim, root.BMD.Heroes);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (C, A, Anim, Heroes) {
  'use strict';

  var B = C.LAYOUT.board;
  var P = A.P;

  function cellRect(lane, col) {
    return { x: B.x + col * B.cell, y: B.y + lane * B.cell, w: B.cell, h: B.cell };
  }

  function createWorld() {
    var ripples = [];   // 技能/合成涟漪（世界层）
    var swaps = [];     // 换位笔触
    var anim = Anim.create();

    function addRipple(x, y, color, maxR) {
      ripples.push({ x: x, y: y, r: 8, maxR: maxR || 180, life: 0.7, maxLife: 0.7, color: color || 'rgba(168,52,42,0.55)' });
    }

    // 换位：两格之间一道双向笔触，配合 app 层的两个涟漪，读起来就是「换了」
    function addSwap(a, b) {
      swaps.push({ a: a, b: b, life: 0.6, maxLife: 0.6 });
    }

    function update(dt) {
      anim.update(dt);
      var i;
      for (i = swaps.length - 1; i >= 0; i--) {
        swaps[i].life -= dt;
        if (swaps[i].life <= 0) swaps.splice(i, 1);
      }
      for (i = ripples.length - 1; i >= 0; i--) {
        var r = ripples[i];
        r.life -= dt;
        if (r.life <= 0) { ripples.splice(i, 1); continue; }
        var k = 1 - r.life / r.maxLife;
        r.r = 8 + r.maxR * k;
      }
    }

    // ---- 棋盘 ----
    function drawBoard(ctx, game, time) {
      var pad = 14;
      A.boardFrame(ctx, {
        x: B.x - pad, y: B.y - pad,
        w: B.cols * B.cell + pad * 2, h: B.lanes * B.cell + pad * 2
      });

      for (var lane = 0; lane < B.lanes; lane++) {
        for (var col = 0; col < B.cols; col++) {
          var r = cellRect(lane, col);
          var idx = lane * B.cols + col;
          if (!game.unlocked[idx]) {
            A.fogCell(ctx, r.x, r.y, r.w, r.h);
          } else {
            ctx.save();
            ctx.fillStyle = 'rgba(255,250,235,0.4)';
            ctx.fillRect(r.x + 1.5, r.y + 1.5, r.w - 3, r.h - 3);
            ctx.strokeStyle = 'rgba(43,33,24,0.15)';
            ctx.lineWidth = 1.3;
            ctx.strokeRect(r.x + 1.5, r.y + 1.5, r.w - 3, r.h - 3);
            var d = A.hash(idx * 3.7);
            if (d > 0.86) {
              ctx.fillStyle = 'rgba(43,33,24,0.04)';
              ctx.beginPath();
              ctx.arc(r.x + r.w * 0.5, r.y + r.h * 0.5, r.w * 0.3, 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.restore();
          }
        }
      }

      // 前线：已解锁区域的右缘画一条朱砂虚线
      ctx.save();
      ctx.setLineDash([7, 6]);
      ctx.lineWidth = 2.4;
      ctx.strokeStyle = 'rgba(168,52,42,0.34)';
      for (var ln = 0; ln < B.lanes; ln++) {
        var last = -1;
        for (var c2 = 0; c2 < B.cols; c2++) if (game.unlocked[ln * B.cols + c2]) last = c2;
        if (last < 0 || last >= B.cols - 1) continue;
        var rr = cellRect(ln, last);
        ctx.beginPath();
        ctx.moveTo(rr.x + rr.w - 1, rr.y + 4);
        ctx.lineTo(rr.x + rr.w - 1, rr.y + rr.h - 4);
        ctx.stroke();
      }
      ctx.restore();

      // 底部推进箭头（敌人来袭方向）
      ctx.save();
      ctx.globalAlpha = 0.35 + Math.sin(time * 2) * 0.08;
      ctx.strokeStyle = P.seal;
      ctx.lineWidth = 3;
      for (var l = 0; l < B.lanes; l++) {
        var yy = B.y + l * B.cell + B.cell / 2;
        ctx.beginPath();
        ctx.moveTo(C.VIEW.w - 26, yy);
        ctx.lineTo(C.VIEW.w - 14, yy);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 左侧阿斗城墙
    function drawWall(ctx, game, time) {
      A.palisade(ctx, C.LAYOUT.wall.x, B.y - 8, C.LAYOUT.wall.w, B.lanes * B.cell + 16);
      var midY = B.y + (B.lanes * B.cell) / 2;
      var danger = game.baseHp <= 2;
      var pulse = danger ? 0.5 + Math.abs(Math.sin(time * 4)) * 0.5 : 0.85;
      ctx.save();
      ctx.globalAlpha = pulse;
      A.seal(ctx, C.LAYOUT.wall.x + C.LAYOUT.wall.w / 2, midY - 26, 46, '阿斗', danger ? '#d0402f' : P.seal, 0);
      ctx.restore();

      // 命条小点
      var maxShow = game.baseMax;
      for (var i = 0; i < maxShow; i++) {
        var yy = midY + 24 + i * 13;
        if (yy > B.y + B.lanes * B.cell - 4) break;
        ctx.beginPath();
        ctx.fillStyle = i < game.baseHp ? (danger ? '#d0402f' : '#c0392b') : 'rgba(43,33,24,0.28)';
        ctx.arc(C.LAYOUT.wall.x + C.LAYOUT.wall.w / 2, yy, 4.2, 0, Math.PI * 2);
        ctx.fill();
      }

      // 右侧敌营旗
      ctx.save();
      ctx.globalAlpha = 0.9;
      var gx = C.VIEW.w - 16;
      ctx.fillStyle = P.woodDark;
      ctx.fillRect(gx - 3, B.y - 6, 5, B.lanes * B.cell + 12);
      A.seal(ctx, gx - 12, B.y + 26, 30, '敌', '#6d241c', 0);
      ctx.restore();
    }

    // ---- 兵牌 ----
    function drawUnit(ctx, u, lane, col, time) {
      if (!u) return;
      var r = cellRect(lane, col);
      var cx = r.x + r.w / 2;
      var cy = r.y + r.h / 2;

      if (u.isFrag) {
        // 字牌：破印样式，等待另一半
        ctx.save();
        ctx.translate(cx, cy);
        A.tile(ctx, -32, -32, 64, 64, 'rgba(250,240,216,0.97)', 'rgba(168,52,42,0.5)', 5);
        ctx.setLineDash([5, 4]);
        ctx.strokeStyle = 'rgba(168,52,42,0.38)';
        ctx.lineWidth = 1.6;
        A.roundRect(ctx, -26, -26, 52, 52, 3);
        ctx.stroke();
        ctx.setLineDash([]);
        var fg = C.FRAGMENTS[u.frag] ? C.FRAGMENTS[u.frag].glyph : '?';
        A.text(ctx, fg, 0, 0, 40, P.ink, { stroke: 'rgba(252,244,226,0.85)', strokeWidth: 4 });
        A.text(ctx, '字', 23, -23, 11, P.seal);
        ctx.restore();
        return;
      }

      var isHero = !!u.hero;
      var def = isHero ? C.HEROES[u.hero] : C.UNITS[u.type];
      var accent = isHero ? def.color : def.accent;
      var rar = (!isHero && u.rarity) ? C.RARITY[u.rarity] : null;
      var fighting = u.flash > 0;
      var w = isHero ? 78 : 70;
      var h = isHero ? 74 : 68;

      var pose = anim.pose(u);
      var tr = anim.transform(pose);
      A.inkWash(ctx, cx, cy + 16, isHero ? 36 : 28, 0.15);
      ctx.save();
      ctx.translate(cx, cy);
      var breathe = isHero ? 1 + Math.sin(time * 2.2) * 0.018 : 1;
      ctx.scale(breathe, breathe);
      // 攻击帧的轻微前冲 / 旋转：字仍然读得清，但能看出「这一下在动」
      if (tr.ox || tr.oy || tr.rot || tr.sx !== 1 || tr.sy !== 1) {
        ctx.translate(tr.ox, tr.oy);
        ctx.rotate(tr.rot);
        ctx.scale(tr.sx, tr.sy);
      }

      // 兵牌底：武将走各自的外形（菱形/印章/六边/铁牌/玉牌/旗牌），普通兵仍是兵牌
      ctx.save();
      ctx.shadowColor = 'rgba(40,25,10,0.32)';
      ctx.shadowBlur = 6;
      ctx.shadowOffsetY = 2;
      var heroTile = isHero && Heroes.drawTile(ctx, u, w, h, time);
      if (!heroTile) {
        A.tile(ctx, -w / 2, -h / 2, w, h,
          rar ? rar.tile : 'rgba(250,241,219,0.97)',
          rar ? rar.color : 'rgba(43,33,24,0.32)', 7);
      }
      ctx.restore();

      // 稀有度光环：只有蓝/橙才发光，白/绿靠底色与描边区分（避免整屏都在闪）
      if (rar && u.rarity >= 2) {
        ctx.save();
        ctx.globalAlpha = 0.5 + Math.abs(Math.sin(time * 2.6)) * 0.3;
        ctx.strokeStyle = rar.glow;
        ctx.lineWidth = u.rarity >= 3 ? 3 : 2;
        A.roundRect(ctx, -w / 2 - 3, -h / 2 - 3, w + 6, h + 6, 9);
        ctx.stroke();
        ctx.restore();
      }

      // 兵种色带
      ctx.fillStyle = accent;
      ctx.globalAlpha = 0.8;
      ctx.fillRect(-w / 2 + 7, h / 2 - 8, w - 14, 3.2);
      ctx.globalAlpha = 1;

      // 汉字本体：交战时变形（缩放 / 倾斜 / 抖动）
      ctx.save();
      if (fighting) {
        var k = u.flash / 0.22;
        ctx.rotate(-0.055 * k);
        ctx.translate(4.5 * k, -2 * k);
        ctx.scale(1 + 0.13 * k, 1 + 0.09 * k);
      }
      if (u.hurt > 0) {
        ctx.translate((A.hash(time * 60) - 0.5) * 2.4, 0);
      }
      if (isHero) {
        A.text(ctx, def.chars.join(''), 0, -3, 30, def.color, { stroke: 'rgba(252,244,226,0.92)', strokeWidth: 5 });
      } else {
        A.text(ctx, def.glyph, 0, -1, 42, P.ink, { stroke: 'rgba(252,244,226,0.85)', strokeWidth: 4 });
      }
      ctx.restore();

      // 武器笔触：武将用专属武器，普通兵交给帧动画
      if (!isHero || !Heroes.drawWeapon(ctx, u, pose)) anim.drawWeapon(ctx, u, accent, pose);

      // 阶数徽标（右上角，避免压住字）
      if (!isHero) {
        var bx = w / 2 - 5, by = -h / 2 + 5;
        ctx.beginPath();
        ctx.fillStyle = u.level >= 4 ? P.seal : 'rgba(43,33,24,0.84)';
        ctx.arc(bx, by, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(250,242,222,0.8)';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        A.text(ctx, String(u.level), bx, by + 0.5, 13, '#fdf3da');
      } else {
        var heroRole = C.ROLES[def.role];
        A.text(ctx, def.name + (heroRole ? '·' + heroRole.name : ''), 0, h / 2 - 17, 11, '#7a5a22');
      }
      // 召唤物标记：让玩家一眼看出这是曹操召来的临时兵
      if (u.summoned) A.text(ctx, '召', -w / 2 + 9, h / 2 - 15, 12, '#2f4f7a');

      // 血条：放在牌子上方，避免与字冲突
      if (u.hp < u.maxHp) {
        var bw = w - 12;
        ctx.fillStyle = 'rgba(43,33,24,0.28)';
        ctx.fillRect(-bw / 2, -h / 2 - 8, bw, 4.5);
        ctx.fillStyle = '#4f7a52';
        ctx.fillRect(-bw / 2, -h / 2 - 8, bw * Math.max(0, u.hp / u.maxHp), 4.5);
      }
      ctx.restore();
    }

    // ---- 敌人 ----
    // 蛮王践踏预警：定身蓄力期间在地面画红圈，玩家有 0.9 秒把兵拖出圈外
    function drawStompWarn(ctx, e, time) {
      var def = C.ENEMIES.boss.stomp;
      var r = def.radius * B.cell;
      var pulse = 0.5 + Math.abs(Math.sin(time * 9)) * 0.5;
      ctx.save();
      ctx.translate(e.x, B.y + e.lane * B.cell + B.cell / 2);
      var g = ctx.createRadialGradient(0, 0, r * 0.2, 0, 0, r);
      g.addColorStop(0, 'rgba(200,48,32,' + (0.05 + pulse * 0.06).toFixed(2) + ')');
      g.addColorStop(0.72, 'rgba(200,48,32,' + (0.18 + pulse * 0.12).toFixed(2) + ')');
      g.addColorStop(1, 'rgba(168,32,24,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(0, 0, r, r * 0.82, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(196,44,30,' + (0.55 + pulse * 0.4).toFixed(2) + ')';
      ctx.lineWidth = 3.5;
      ctx.setLineDash([12, 8]);
      ctx.beginPath();
      ctx.ellipse(0, 0, r, r * 0.82, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      A.text(ctx, '践踏', 0, -r * 0.82 - 6, 15, '#8a1f14', {
        stroke: 'rgba(250,240,220,0.9)', strokeWidth: 4
      });
      ctx.restore();
    }

    function drawEnemy(ctx, e, time) {
      if (e.boss && e.stompWarn) drawStompWarn(ctx, e, time);
      var r = cellRect(e.lane, 0);
      var y = r.y + r.h / 2;
      var x = e.x;
      var bob = Math.sin(time * 6 + e.step) * 2.2;
      var boss = !!e.boss;
      var elite = !!e.elite;
      var size = boss ? 80 : (elite ? 74 : 62);

      ctx.save();
      ctx.translate(x, y + bob);
      A.inkWash(ctx, 0, size * 0.42, size * 0.55, 0.22);

      ctx.save();
      ctx.shadowColor = 'rgba(40,20,10,0.4)';
      ctx.shadowBlur = 6;
      ctx.shadowOffsetY = 2;
      A.tile(ctx, -size / 2, -size / 2, size, size,
        boss ? 'rgba(52,24,18,0.97)' : (elite ? 'rgba(58,38,16,0.97)' : 'rgba(250,240,218,0.97)'),
        boss ? '#c0392b' : (elite ? '#b07a2a' : '#8d3a2b'), boss ? 8 : 7);
      ctx.restore();

      if (boss) {
        // 暴怒后描边加粗提亮（破绽状态要一眼看出来）
        var bw = e.enraged ? 4.5 : 3;
        ctx.strokeStyle = e.enraged
          ? 'rgba(232,58,40,' + (0.75 + Math.abs(Math.sin(time * 8)) * 0.25).toFixed(2) + ')'
          : 'rgba(208,64,47,' + (0.45 + Math.abs(Math.sin(time * 3)) * 0.4).toFixed(2) + ')';
        ctx.lineWidth = bw;
        A.roundRect(ctx, -size / 2 - 4, -size / 2 - 4, size + 8, size + 8, 10);
        ctx.stroke();
        if (e.enraged) {
          ctx.save();
          ctx.globalAlpha = 0.55 + Math.abs(Math.sin(time * 6)) * 0.3;
          ctx.strokeStyle = 'rgba(196,44,30,0.9)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(0, 0, size * 0.72, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
      } else if (elite) {
        // 精英：金色呼吸描边，和普通兵的朱砂描边区分开
        ctx.strokeStyle = 'rgba(214,166,80,' + (0.4 + Math.abs(Math.sin(time * 2.4)) * 0.4).toFixed(2) + ')';
        ctx.lineWidth = 2.6;
        A.roundRect(ctx, -size / 2 - 3, -size / 2 - 3, size + 6, size + 6, 9);
        ctx.stroke();
      }

      A.text(ctx, e.glyph, 0, 0, boss ? 48 : (elite ? 42 : 38),
        e.hurt > 0 ? '#fff3d8' : (boss ? '#f4dfb8' : (elite ? '#f6dfae' : '#7a2a1c')),
        { stroke: (boss || elite) ? 'rgba(28,10,6,0.9)' : 'rgba(252,244,226,0.85)', strokeWidth: 4 });

      if (e.burn) {
        ctx.save();
        ctx.globalAlpha = 0.75 + Math.sin(time * 12) * 0.2;
        A.text(ctx, '炎', size * 0.34, -size * 0.32, 13, '#d8662f');
        ctx.restore();
      }
      if (e.healer) {
        ctx.save();
        ctx.globalAlpha = 0.85;
        A.text(ctx, '医', size * 0.34, -size * 0.32, 12, '#3f6f4a');
        ctx.restore();
      }
      if (boss) {
        ctx.save();
        ctx.globalAlpha = 0.9;
        A.text(ctx, '王', 0, size / 2 - 12, 11, 'rgba(244,223,184,0.8)', { weight: '400' });
        ctx.restore();
      } else if (elite) {
        ctx.save();
        ctx.globalAlpha = 0.9;
        A.text(ctx, '重甲', 0, size / 2 - 12, 11, 'rgba(246,223,174,0.85)', { weight: '400' });
        ctx.restore();
      }
      ctx.restore();

      // 血条
      var hw = boss ? 132 : (elite ? 100 : 60);
      var hh = boss ? 8 : (elite ? 7 : 6);
      var hy = y - size / 2 - 13;
      ctx.fillStyle = 'rgba(43,33,24,0.5)';
      ctx.fillRect(x - hw / 2, hy, hw, hh);
      ctx.fillStyle = boss ? '#d0402f' : (elite ? '#c08a32' : '#b8402c');
      ctx.fillRect(x - hw / 2, hy, hw * Math.max(0, e.hp / e.maxHp), hh);
      ctx.strokeStyle = 'rgba(250,242,222,0.7)';
      ctx.lineWidth = 1;
      ctx.strokeRect(x - hw / 2, hy, hw, hh);
      if (boss) A.text(ctx, '蛮王', x, hy - 14, 15, '#7a1f16', { stroke: 'rgba(250,240,220,0.85)', strokeWidth: 3 });
      if (elite) A.text(ctx, '督军', x, hy - 14, 14, '#7a5218', { stroke: 'rgba(250,240,220,0.85)', strokeWidth: 3 });
    }

    // 换位笔触：两格之间一条双向弧线 + 两端箭头，0.6s 淡出
    function drawSwaps(ctx) {
      for (var i = 0; i < swaps.length; i++) {
        var s = swaps[i];
        var k = s.life / s.maxLife;
        var a = cellRect(s.a.lane, s.a.col);
        var b = cellRect(s.b.lane, s.b.col);
        var ax = a.x + a.w / 2, ay = a.y + a.h / 2;
        var bx = b.x + b.w / 2, by = b.y + b.h / 2;
        var mx = (ax + bx) / 2, my = (ay + by) / 2 - 26;
        ctx.save();
        ctx.globalAlpha = Math.min(1, k * 1.5);
        // 先铺一条浅色底线，保证在深色兵牌上也看得见
        ctx.strokeStyle = 'rgba(255,248,232,0.95)';
        ctx.lineWidth = 6.5;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.quadraticCurveTo(mx, my, bx, by);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(47,111,90,0.95)';
        ctx.lineWidth = 3.5;
        ctx.setLineDash([8, 6]);
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.quadraticCurveTo(mx, my, bx, by);
        ctx.stroke();
        ctx.setLineDash([]);
        var ang = Math.atan2(by - my, bx - mx);
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(bx - Math.cos(ang - 0.45) * 13, by - Math.sin(ang - 0.45) * 13);
        ctx.moveTo(bx, by);
        ctx.lineTo(bx - Math.cos(ang + 0.45) * 13, by - Math.sin(ang + 0.45) * 13);
        ctx.stroke();
        ctx.restore();
      }
    }

    // 选中单位：射程圈画在兵牌下面（under=true），选中框与职责文字画在兵牌上面
    function drawSelection(ctx, game, sel, time, under) {
      if (!sel) return;
      var idx = sel.lane * B.cols + sel.col;
      var u = game.board[idx];
      if (!u || u.isFrag) return;
      var r = cellRect(sel.lane, sel.col);
      var cx0 = r.x + r.w / 2, cy0 = r.y + r.h / 2;
      if (under) {
        var rad = (game.effRange ? game.effRange(u) : (u.range || 0)) * B.cell;
        ctx.save();
        ctx.globalAlpha = 0.34 + Math.abs(Math.sin(time * 3)) * 0.12;
        ctx.fillStyle = 'rgba(63,111,90,0.12)';
        ctx.beginPath();
        ctx.arc(cx0, cy0, rad, 0, Math.PI * 2);
        ctx.fill();
        ctx.setLineDash([6, 5]);
        ctx.strokeStyle = 'rgba(63,111,90,0.85)';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.restore();
        return;
      }
      ctx.save();
      ctx.strokeStyle = '#3f6f5a';
      ctx.lineWidth = 3.5;
      A.roundRect(ctx, r.x + 4, r.y + 4, r.w - 8, r.h - 8, 6);
      ctx.stroke();
      ctx.restore();
      var def = u.hero ? C.HEROES[u.hero] : C.UNITS[u.type];
      var role = C.ROLES[def.role];
      // 写在棋子内部左上角（而不是格子外面），避免盖住邻格的汉字
      var label = (role ? role.name : '') + ' ' + (game.effRange ? game.effRange(u) : (u.range || 0)).toFixed(1) + '格';
      A.text(ctx, label, r.x + 7, r.y + 34, 11.5, '#2b4a3c', {
        align: 'left', stroke: 'rgba(255,248,232,0.92)', strokeWidth: 3.5, weight: '700'
      });
    }

    function drawRipples(ctx) {
      for (var i = 0; i < ripples.length; i++) {
        var r = ripples[i];
        var k = r.life / r.maxLife;
        ctx.save();
        ctx.globalAlpha = k * 0.8;
        ctx.strokeStyle = r.color;
        ctx.lineWidth = 3 * k + 1;
        ctx.beginPath();
        ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    function drawDragGhost(ctx, drag, game, time) {
      if (!drag || !drag.active) return;
      // 目标格高亮
      if (drag.lane >= 0 && drag.col >= 0) {
        var r = cellRect(drag.lane, drag.col);
        var ok = drag.valid;
        ctx.save();
        ctx.globalAlpha = 0.5 + Math.sin(time * 8) * 0.14;
        ctx.strokeStyle = !ok ? '#a8342a' : (drag.mode === 'swap' ? '#c08a32' : '#3f6f5a');
        ctx.lineWidth = 4;
        A.roundRect(ctx, r.x + 3, r.y + 3, r.w - 6, r.h - 6, 6);
        ctx.stroke();
        if (drag.mode === 'swap') {
          ctx.globalAlpha = 0.85;
          A.text(ctx, '换', r.x + r.w / 2, r.y + r.h / 2 + 8, 26, '#8a5a18', {
            stroke: 'rgba(255,248,232,0.9)', strokeWidth: 5
          });
        }
        ctx.restore();
      }
      // 跟随手指的兵牌
      var p = drag.piece;
      if (!p) return;
      ctx.save();
      ctx.globalAlpha = 0.92;
      ctx.translate(drag.x, drag.y - 46);
      ctx.scale(1.06, 1.06);
      A.tile(ctx, -34, -34, 68, 68, 'rgba(250,240,216,0.98)', 'rgba(43,33,24,0.6)', 8);
      var glyph = '', sub = '';
      if (p.kind === 'unit') { glyph = C.UNITS[p.type].glyph; sub = 'Lv' + p.level; }
      else if (p.kind === 'shovel') { glyph = '铲'; sub = '开格'; }
      else if (p.kind === 'frag') { glyph = C.FRAGMENTS[p.frag].glyph; sub = '字牌'; }
      A.text(ctx, glyph, 0, -2, 44, P.ink);
      A.text(ctx, sub, 0, 28, 12, P.seal, { weight: '700' });
      ctx.restore();
    }

    return {
      cellRect: cellRect, update: update, addRipple: addRipple, addSwap: addSwap,
      drawBoard: drawBoard, drawWall: drawWall, drawUnit: drawUnit, drawEnemy: drawEnemy,
      drawRipples: drawRipples, drawSwaps: drawSwaps, drawSelection: drawSelection,
      drawDragGhost: drawDragGhost,
      info: function () { return { swaps: swaps.length, ripples: ripples.length }; },
      // 帧动画：攻击由 app 转发 unitAttack 事件，箭矢/命中由这里统一画
      anim: anim,
      playAttack: function (ev) { anim.attack(ev); },
      playSkill: function (ev) { anim.skill(ev); },
      drawProjectiles: function (ctx) { anim.drawArrows(ctx); },
      drawMarks: function (ctx) { anim.drawMarks(ctx); },
      drawSkills: function (ctx) { anim.drawSkills(ctx); }
    };
  }

  return { create: createWorld, cellRect: cellRect };
});
