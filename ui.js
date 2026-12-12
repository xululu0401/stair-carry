(function () {
  'use strict';

  var Core = window.AppCore;
  var STORAGE_KEY = 'stair_carry_v1_state';

  var state = Core.cloneInput(Core.DEFAULT_INPUT);
  var lastUndoSnapshot = null;
  var lastUndoLabel = '';
  var lastResult = null;

  var els = {
    presetRow: document.getElementById('presetRow'),
    errorBanner: document.getElementById('errorBanner'),
    errorList: document.getElementById('errorList'),
    gripTag: document.getElementById('gripTag'),
    verdictBar: document.getElementById('verdictBar'),
    verdictText: document.getElementById('verdictText'),
    angleChip: document.getElementById('angleChip'),
    stairSvg: document.getElementById('stairSvg'),
    lblLower: document.getElementById('lblLower'),
    lblUpper: document.getElementById('lblUpper'),
    segLower: document.getElementById('segLower'),
    segUpper: document.getElementById('segUpper'),
    kpiLower: document.getElementById('kpiLower'),
    kpiLowerSub: document.getElementById('kpiLowerSub'),
    kpiUpper: document.getElementById('kpiUpper'),
    kpiUpperSub: document.getElementById('kpiUpperSub'),
    kpiTip: document.getElementById('kpiTip'),
    kpiTipSub: document.getElementById('kpiTipSub'),
    inpGrip: document.getElementById('inpGrip'),
    customBox: document.getElementById('customBox'),
    inpAU: document.getElementById('inpAU'),
    inpAV: document.getElementById('inpAV'),
    inpBU: document.getElementById('inpBU'),
    inpBV: document.getElementById('inpBV'),
    inpMass: document.getElementById('inpMass'),
    inpSafe: document.getElementById('inpSafe'),
    inpLen: document.getElementById('inpLen'),
    inpHeight: document.getElementById('inpHeight'),
    inpCgU: document.getElementById('inpCgU'),
    inpCgV: document.getElementById('inpCgV'),
    inpRise: document.getElementById('inpRise'),
    inpRun: document.getElementById('inpRun'),
    inpLowerN: document.getElementById('inpLowerN'),
    inpUpperN: document.getElementById('inpUpperN'),
    gripCards: document.getElementById('gripCards'),
    undoBar: document.getElementById('undoBar'),
    undoText: document.getElementById('undoText'),
    btnUndo: document.getElementById('btnUndo'),
    sugList: document.getElementById('sugList'),
    btnReset: document.getElementById('btnReset'),
    btnImportJson: document.getElementById('btnImportJson'),
    fileImport: document.getElementById('fileImport'),
    btnCsv: document.getElementById('btnCsv'),
    btnMd: document.getElementById('btnMd'),
    btnJson: document.getElementById('btnJson'),
    btnPng: document.getElementById('btnPng'),
    statusMsg: document.getElementById('statusMsg'),
    scanBody: document.getElementById('scanBody')
  };

  function setStatus(msg) { els.statusMsg.textContent = msg; }
  function fmt(n, d) { return (typeof n === 'number' && Number.isFinite(n)) ? n.toFixed(d) : '—'; }
  function escHtml(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function saveLocal() {
    try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) {}
  }

  function loadLocal() {
    try {
      var raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return false;
      var parsed = JSON.parse(raw);
      var chk = Core.validateInput(parsed);
      if (chk.ok) { state = Core.cloneInput(chk.input); return true; }
    } catch (e) {}
    return false;
  }

  function syncInputs() {
    els.inpGrip.value = state.gripMode;
    els.customBox.classList.toggle('show', state.gripMode === 'custom');
    els.inpAU.value = String(state.gripAU);
    els.inpAV.value = String(state.gripAV);
    els.inpBU.value = String(state.gripBU);
    els.inpBV.value = String(state.gripBV);
    els.inpMass.value = String(state.massKg);
    els.inpSafe.value = String(state.safeLimitKg);
    els.inpLen.value = String(state.lengthCm);
    els.inpHeight.value = String(state.heightCm);
    els.inpCgU.value = String(state.cgAlongPct);
    els.inpCgV.value = String(state.cgHeightPct);
    els.inpRise.value = String(state.stepRiseCm);
    els.inpRun.value = String(state.stepRunCm);
    els.inpLowerN.value = String(state.lowerCount);
    els.inpUpperN.value = String(state.upperCount);
  }

  function readRawInputs() {
    function pNum(el) {
      var s = String(el.value).trim();
      return s === '' ? NaN : Number(s);
    }
    return {
      gripMode: els.inpGrip.value,
      gripAU: pNum(els.inpAU),
      gripAV: pNum(els.inpAV),
      gripBU: pNum(els.inpBU),
      gripBV: pNum(els.inpBV),
      massKg: pNum(els.inpMass),
      safeLimitKg: pNum(els.inpSafe),
      lengthCm: pNum(els.inpLen),
      heightCm: pNum(els.inpHeight),
      cgAlongPct: pNum(els.inpCgU),
      cgHeightPct: pNum(els.inpCgV),
      stepRiseCm: pNum(els.inpRise),
      stepRunCm: pNum(els.inpRun),
      lowerCount: pNum(els.inpLowerN),
      upperCount: pNum(els.inpUpperN)
    };
  }

  function setExportsEnabled(on) {
    els.btnCsv.disabled = !on;
    els.btnMd.disabled = !on;
    els.btnJson.disabled = !on;
    els.btnPng.disabled = !on;
  }

  function renderStairSvg(cur, inp) {
    var W = 600, H = 300;
    var parts = [];
    parts.push('<rect x="0" y="0" width="600" height="300" fill="#fbfaf6"/>');

    if (!cur) {
      parts.push('<text x="300" y="155" text-anchor="middle" fill="#b52626" font-size="14">输入参数无效，请修正后查看受力剖面图</text>');
      els.stairSvg.innerHTML = parts.join('');
      return;
    }

    var theta = cur.thetaRad;
    var L = cur.local.L;
    var boxH = cur.local.H;
    // Compute world corners of the box
    var c0 = Core.toWorld({ u: 0, v: 0 }, theta);
    var c1 = Core.toWorld({ u: L, v: 0 }, theta);
    var c2 = Core.toWorld({ u: L, v: boxH }, theta);
    var c3 = Core.toWorld({ u: 0, v: boxH }, theta);
    var wA = cur.world.a;
    var wB = cur.world.b;
    var wG = cur.world.g;

    var xs = [c0.x, c1.x, c2.x, c3.x, wA.x, wB.x, wG.x];
    var ys = [c0.y, c1.y, c2.y, c3.y, wA.y, wB.y, wG.y];
    var minX = Math.min.apply(null, xs) - 0.35;
    var maxX = Math.max.apply(null, xs) + 0.35;
    var minY = Math.min.apply(null, ys) - 0.45;
    var maxY = Math.max.apply(null, ys) + 0.45;

    var spanX = Math.max(0.5, maxX - minX);
    var spanY = Math.max(0.5, maxY - minY);
    var padL = 56, padR = 56, padT = 32, padB = 58;
    var scale = Math.min((W - padL - padR) / spanX, (H - padT - padB) / spanY);
    var cxWorld = (minX + maxX) / 2;
    var cyWorld = (minY + maxY) / 2;

    function sx(wx) { return padL + (W - padL - padR) / 2 + (wx - cxWorld) * scale; }
    function sy(wy) { return padT + (H - padT - padB) / 2 - (wy - cyWorld) * scale; }

    var halo = ' paint-order="stroke" stroke="#fbfaf6" stroke-width="3.5" stroke-linejoin="round"';

    // Draw staircase profile below the box bottom line
    var stepOffset = 0.14; // clearance below box bottom in meters
    var tanT = Math.tan(theta);
    var riseM = Math.max(0.02, inp.stepRiseCm / 100);
    var runM = Math.max(0.15, inp.stepRunCm / 100);
    if (inp.stepRiseCm <= 0.01) {
      var gy = sy(-stepOffset);
      parts.push('<line x1="18" y1="' + gy.toFixed(1) + '" x2="582" y2="' + gy.toFixed(1) + '" stroke="#a8a296" stroke-width="2"/>');
    } else {
      var stairPts = [];
      var startX = minX - 0.5;
      var curX = startX;
      var curY = startX * tanT - stepOffset;
      stairPts.push(sx(curX).toFixed(1) + ',' + sy(curY).toFixed(1));
      for (var st = 0; st < 28 && curX < maxX + 0.8; st++) {
        var nextX = curX + runM;
        stairPts.push(sx(nextX).toFixed(1) + ',' + sy(curY).toFixed(1));
        curY += riseM;
        stairPts.push(sx(nextX).toFixed(1) + ',' + sy(curY).toFixed(1));
        curX = nextX;
      }
      parts.push('<polyline points="' + stairPts.join(' ') + '" fill="none" stroke="#b6b0a3" stroke-width="2" stroke-linejoin="miter"/>');
    }

    // Horizontal baseline at bottom of canvas for lever arm visualization
    var baseY = H - 22;
    parts.push('<line x1="28" y1="' + baseY + '" x2="572" y2="' + baseY + '" stroke="#dcd7ca" stroke-width="1"/>');

    // Box polygon
    var poly = [c0, c1, c2, c3].map(function (p) { return sx(p.x).toFixed(1) + ',' + sy(p.y).toFixed(1); }).join(' ');
    parts.push('<polygon points="' + poly + '" fill="rgba(35, 92, 130, 0.10)" stroke="#2c3a47" stroke-width="2.2" stroke-linejoin="round"/>');

    // Plumb line from CG down to baseline
    var gx = sx(wG.x), gy2 = sy(wG.y);
    parts.push('<line x1="' + gx.toFixed(1) + '" y1="' + gy2.toFixed(1) + '" x2="' + gx.toFixed(1) + '" y2="' + baseY + '" stroke="#9a5d07" stroke-width="1.6" stroke-dasharray="5,4"/>');
    // CG marker
    parts.push('<circle cx="' + gx.toFixed(1) + '" cy="' + gy2.toFixed(1) + '" r="6" fill="#f5b942" stroke="#704200" stroke-width="1.8"/>');
    parts.push('<text x="' + (gx - 10).toFixed(1) + '" y="' + (gy2 - 9).toFixed(1) + '" fill="#704200" font-size="11.5" font-weight="700" text-anchor="end"' + halo + '>重心 G (' + fmt(inp.massKg, 0) + 'kg)</text>');

    // Vertical projection drops for A and B to baseline
    var ax = sx(wA.x), ay = sy(wA.y);
    var bx = sx(wB.x), by = sy(wB.y);
    parts.push('<line x1="' + ax.toFixed(1) + '" y1="' + ay.toFixed(1) + '" x2="' + ax.toFixed(1) + '" y2="' + baseY + '" stroke="rgba(192,78,42,0.35)" stroke-dasharray="3,3"/>');
    parts.push('<line x1="' + bx.toFixed(1) + '" y1="' + by.toFixed(1) + '" x2="' + bx.toFixed(1) + '" y2="' + baseY + '" stroke="rgba(35,92,130,0.35)" stroke-dasharray="3,3"/>');

    // Grip markers A and B
    parts.push('<circle cx="' + ax.toFixed(1) + '" cy="' + ay.toFixed(1) + '" r="5.5" fill="#c04e2a" stroke="#fff" stroke-width="1.5"/>');
    parts.push('<circle cx="' + bx.toFixed(1) + '" cy="' + by.toFixed(1) + '" r="5.5" fill="#235c82" stroke="#fff" stroke-width="1.5"/>');

    if (!cur.infeasible) {
      // Force arrows (pointing up if positive load, down if negative/pull-down)
      function drawForceArrow(px, py, mass, color, label, side) {
        var ratio = Math.min(1.3, Math.max(0.25, Math.abs(mass) / Math.max(1, inp.massKg)));
        var len = 26 + ratio * 38;
        var dir = mass >= 0 ? -1 : 1; // up = -y in SVG
        var yStart = Math.min(baseY - 6, Math.max(18, py - dir * len));
        var yEnd = py;
        parts.push('<line x1="' + px.toFixed(1) + '" y1="' + yStart.toFixed(1) + '" x2="' + px.toFixed(1) + '" y2="' + yEnd.toFixed(1) + '" stroke="' + color + '" stroke-width="3"/>');
        var headY = yEnd - dir * 8;
        parts.push('<polygon points="' + px.toFixed(1) + ',' + yEnd.toFixed(1) + ' ' + (px - 5).toFixed(1) + ',' + headY.toFixed(1) + ' ' + (px + 5).toFixed(1) + ',' + headY.toFixed(1) + '" fill="' + color + '"/>');
        var lblX = side === 'left' ? Math.max(12, px - 10) : Math.min(W - 12, px + 10);
        var anchor = side === 'left' ? 'end' : 'start';
        var lblY = Math.min(baseY - 8, Math.max(20, (yStart + yEnd) / 2 + 4));
        parts.push('<text x="' + lblX.toFixed(1) + '" y="' + lblY.toFixed(1) + '" fill="' + color + '" font-size="12" font-weight="700" text-anchor="' + anchor + '" font-family="monospace"' + halo + '>' + label + '</text>');
      }
      drawForceArrow(ax, ay, cur.lowerMassKg, '#c04e2a', '下位 ' + fmt(cur.lowerMassKg, 1) + 'kg', 'left');
      drawForceArrow(bx, by, cur.upperMassKg, '#235c82', '上位 ' + fmt(cur.upperMassKg, 1) + 'kg', 'right');

      // Lever arm ticks on baseline
      parts.push('<circle cx="' + ax.toFixed(1) + '" cy="' + baseY + '" r="3" fill="#c04e2a"/>');
      parts.push('<circle cx="' + gx.toFixed(1) + '" cy="' + baseY + '" r="3" fill="#9a5d07"/>');
      parts.push('<circle cx="' + bx.toFixed(1) + '" cy="' + baseY + '" r="3" fill="#235c82"/>');
      parts.push('<text x="300" y="' + (H - 5) + '" text-anchor="middle" fill="#5d6770" font-size="11" font-family="monospace">水平有效跨距 ' + fmt(cur.spanXCm, 1) + ' cm · 倾角 ' + fmt(cur.thetaDeg, 1) + '°（坡度 ' + fmt(cur.slopePct, 0) + '%）</text>');
    } else {
      parts.push('<text x="300" y="' + (H - 6) + '" text-anchor="middle" fill="#b52626" font-size="12" font-weight="700">水平跨距不足（spanX = ' + fmt(cur.spanXCm, 1) + ' cm），无法仅靠竖直托力平衡</text>');
    }

    els.stairSvg.innerHTML = parts.join('');
  }

  function renderError(errors) {
    lastResult = null;
    els.errorBanner.classList.add('show');
    els.errorList.innerHTML = errors.map(function (e) { return '<li>' + escHtml(e) + '</li>'; }).join('');
    els.verdictBar.className = 'verdict-bar danger';
    els.verdictText.textContent = '参数无效，已暂停计算';
    els.angleChip.textContent = '—';
    renderStairSvg(null, null);
    els.lblLower.textContent = '下位 —';
    els.lblUpper.textContent = '上位 —';
    els.segLower.style.width = '50%';
    els.segUpper.style.width = '50%';
    els.kpiLower.textContent = '—'; els.kpiLowerSub.textContent = '';
    els.kpiUpper.textContent = '—'; els.kpiUpperSub.textContent = '';
    els.kpiTip.textContent = '—'; els.kpiTipSub.textContent = '';
    els.gripCards.innerHTML = '<div class="grip-card"><div class="gt">请先修正输入参数</div></div>';
    els.sugList.innerHTML = '<div class="sug-item"><p>参数无效，无法生成配平改法。</p></div>';
    els.scanBody.innerHTML = '<tr><td colspan="5" style="text-align:center;color:var(--muted);">参数无效，扫描表已清空</td></tr>';
    setExportsEnabled(false);
  }

  function renderResult(res) {
    lastResult = res;
    var inp = res.input;
    var cur = res.current;

    els.gripTag.textContent = cur.gripLabel;
    els.angleChip.textContent = '坡角 ' + fmt(cur.thetaDeg, 1) + '°';

    if (cur.infeasible) {
      els.errorBanner.classList.add('show');
      els.errorList.innerHTML = '<li>' + escHtml(cur.reason) + '</li>';
      els.verdictBar.className = 'verdict-bar danger';
      els.verdictText.textContent = '当前抓法无法仅靠竖直托力平衡';
      renderStairSvg(cur, inp);
      els.lblLower.textContent = '下位 不可达';
      els.lblUpper.textContent = '上位 不可达';
      els.segLower.style.width = '50%';
      els.segUpper.style.width = '50%';
      els.kpiLower.textContent = '不可达'; els.kpiLowerSub.textContent = '水平跨距 ' + fmt(cur.spanXCm, 1) + ' cm';
      els.kpiUpper.textContent = '—'; els.kpiUpperSub.textContent = '';
      els.kpiTip.textContent = '—'; els.kpiTipSub.textContent = '';
      renderGripCards(res);
      renderSuggestions(res.suggestions, cur);
      renderSlopeScan(res);
      setExportsEnabled(false);
      return;
    }

    els.errorBanner.classList.remove('show');
    els.errorList.innerHTML = '';
    setExportsEnabled(true);

    els.verdictBar.className = 'verdict-bar ' + cur.tone;
    els.verdictText.textContent = cur.statusLabel;

    renderStairSvg(cur, inp);

    var lPctBar = Math.min(100, Math.max(0, cur.lowerSharePct));
    els.segLower.style.width = lPctBar.toFixed(1) + '%';
    els.segUpper.style.width = (100 - lPctBar).toFixed(1) + '%';
    els.lblLower.textContent = '下位 ' + fmt(cur.lowerMassKg, 2) + ' kg（' + fmt(cur.lowerSharePct, 1) + '%）';
    els.lblUpper.textContent = '上位 ' + fmt(cur.upperMassKg, 2) + ' kg（' + fmt(cur.upperSharePct, 1) + '%）';

    els.kpiLower.textContent = fmt(cur.lowerPerPersonKg, 2) + ' kg/人';
    var deltaSign = cur.deltaLowerKg >= 0 ? '+' : '';
    els.kpiLowerSub.textContent = inp.lowerCount + ' 人分担 · 比平地 ' + deltaSign + fmt(cur.deltaLowerKg, 2) + ' kg';

    els.kpiUpper.textContent = fmt(cur.upperPerPersonKg, 2) + ' kg/人';
    els.kpiUpperSub.textContent = inp.upperCount + ' 人分担 · 下/上比 ' + (cur.ratioLowerToUpper !== null ? fmt(cur.ratioLowerToUpper, 2) + ' 倍' : '负值（需下压）');

    if (cur.tipBackAngleDeg !== null) {
      els.kpiTip.textContent = fmt(cur.tipBackAngleDeg, 1) + '°';
      var margin = cur.tipBackAngleDeg - cur.thetaDeg;
      els.kpiTipSub.textContent = margin >= 0 ? '距后翻余量 ' + fmt(margin, 1) + '°' : '已超出 ' + fmt(-margin, 1) + '°';
    } else {
      els.kpiTip.textContent = '无后翻点';
      els.kpiTipSub.textContent = '重心不高于下位抓点';
    }

    renderGripCards(res);
    renderSuggestions(res.suggestions, cur);
    renderSlopeScan(res);
  }

  function renderGripCards(res) {
    var activeMode = res.input.gripMode;
    els.gripCards.innerHTML = res.gripComparison.map(function (item) {
      var isAct = item.gripMode === activeMode;
      if (item.infeasible) {
        return '<button type="button" class="grip-card' + (isAct ? ' active' : '') + '" data-grip-mode="' + item.gripMode + '">' +
          '<div class="gt">' + escHtml(item.gripLabel) + (isAct ? '（当前）' : '') + '</div>' +
          '<div class="gm" style="color:var(--danger)">跨距不足 · 无法平衡</div>' +
          '<div class="gs">当前坡度下水平跨距仅 ' + fmt(item.spanXCm, 1) + ' cm</div>' +
          '</button>';
      }
      return '<button type="button" class="grip-card' + (isAct ? ' active' : '') + '" data-grip-mode="' + item.gripMode + '">' +
        '<div class="gt">' + escHtml(item.gripLabel) + (isAct ? '（当前）' : '') + '</div>' +
        '<div class="gm">下 ' + fmt(item.lowerMassKg, 1) + ' kg / 上 ' + fmt(item.upperMassKg, 1) + ' kg</div>' +
        '<div class="gs">单人最高 ' + fmt(item.maxPerPersonKg, 1) + ' kg · ' + escHtml(item.statusLabel) + '</div>' +
        '</button>';
    }).join('');
  }

  function renderSuggestions(sugs, cur) {
    if (!sugs || sugs.length === 0) {
      if (cur && (cur.tipBack || cur.tipForward)) {
        els.sugList.innerHTML = '<div class="sug-item"><h4>极端坡度下存在翻倒风险</h4><p>常规抓法在此坡度与尺寸下无法直接拉平，建议降低坡度、改用机械辅助或改变物体放置姿态。</p></div>';
      } else if (cur && cur.status === 'overload') {
        els.sugList.innerHTML = '<div class="sug-item"><h4>单人负重超限且无法仅靠微调人数解决</h4><p>当前总重相对单人舒适上限过高（人数需超 10 人或受限），建议拆分减重或使用机械搬运工具。</p></div>';
      } else {
        els.sugList.innerHTML = '<div class="sug-item"><h4>当前配重与人数已较均衡</h4><p>上下两端均在单人舒适上限内且无翻倒风险；可点击右侧坡度扫描表测试更陡的楼梯。</p></div>';
      }
      return;
    }
    els.sugList.innerHTML = sugs.map(function (s, idx) {
      return '<div class="sug-item">' +
        '<h4>' + escHtml(s.title) + '</h4>' +
        '<p>' + escHtml(s.summary) + '</p>' +
        '<button type="button" class="btn primary" data-sug-idx="' + idx + '">采用此改法</button>' +
        '</div>';
    }).join('');
  }

  function renderSlopeScan(res) {
    var curDeg = res.current.thetaDeg;
    els.scanBody.innerHTML = res.slopeScan.map(function (row) {
      var isNear = Math.abs(row.deg - curDeg) < 1.2;
      var shortSt = row.status === 'balanced' ? '均衡达标'
        : (row.status === 'imbalanced' ? '偏斜未超限'
        : (row.status === 'overload' ? '超单人上限'
        : (row.status === 'tip_back' ? '向后翻倒'
        : (row.status === 'tip_forward' ? '向前翻倒' : '跨距不足'))));
      return '<tr class="click-row' + (isNear ? ' near-row' : '') + '" data-deg="' + row.deg + '">' +
        '<td>' + row.deg + '°</td>' +
        '<td>' + (row.infeasible ? '—' : fmt(row.lowerMassKg, 1) + ' kg') + '</td>' +
        '<td>' + (row.infeasible ? '—' : fmt(row.upperMassKg, 1) + ' kg') + '</td>' +
        '<td>' + (row.infeasible ? '—' : fmt(row.lowerSharePct, 1) + '%') + '</td>' +
        '<td><span class="badge ' + row.tone + '">' + shortSt + '</span></td>' +
        '</tr>';
    }).join('');
  }

  function recompute(persist) {
    els.customBox.classList.toggle('show', els.inpGrip.value === 'custom');
    var raw = readRawInputs();
    var res = Core.analyze(raw);
    if (!res.ok) { renderError(res.errors); return; }
    state = Core.cloneInput(res.input);
    if (persist !== false) saveLocal();
    renderResult(res);
  }

  // Exports
  function triggerDownload(blob, filename) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
  }

  function csvSafe(v) {
    var s = String(v == null ? '' : v);
    if (/^[=+@\t\r]/.test(s)) s = "'" + s;
    if (/[",\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  function exportCsv() {
    if (!lastResult || !lastResult.ok || lastResult.current.infeasible) return;
    var lines = [['坡度(°)', '下位总重(kg)', '上位总重(kg)', '下位占比(%)', '下位人均(kg)', '状态'].map(csvSafe).join(',')];
    lastResult.slopeScan.forEach(function (r) {
      lines.push([
        r.deg,
        r.infeasible ? '' : fmt(r.lowerMassKg, 2),
        r.infeasible ? '' : fmt(r.upperMassKg, 2),
        r.infeasible ? '' : fmt(r.lowerSharePct, 2),
        r.infeasible ? '' : fmt(r.lowerPerPersonKg, 2),
        r.statusLabel
      ].map(csvSafe).join(','));
    });
    triggerDownload(new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' }), 'stair-carry-scan.csv');
    setStatus('已导出 CSV（0°–45° 坡度扫描表）。');
  }

  function exportMd() {
    if (!lastResult || !lastResult.ok || lastResult.current.infeasible) return;
    var inp = lastResult.input;
    var cur = lastResult.current;
    var md = [
      '# 楼梯上下面那头 — 抬重物受力与配平报告',
      '',
      '> 提示：默认参数为虚构工程示例；仅作二维刚体静力平衡参考，不构成搬运作业安全承诺。',
      '',
      '## 当前设定与结论',
      '- 物品与重心：' + inp.massKg + ' kg · ' + inp.lengthCm + '×' + inp.heightCm + ' cm · 重心(' + inp.cgAlongPct + '%, ' + inp.cgHeightPct + '%)',
      '- 楼梯与抓法：踏步 ' + inp.stepRiseCm + '×' + inp.stepRunCm + ' cm（倾角 ' + fmt(cur.thetaDeg, 2) + '°） · ' + cur.gripLabel,
      '- 人数与上限：下位 ' + inp.lowerCount + ' 人 / 上位 ' + inp.upperCount + ' 人 · 单人舒适上限 ' + inp.safeLimitKg + ' kg',
      '- **结论**：' + cur.statusLabel,
      '- **下位总重**：' + fmt(cur.lowerMassKg, 2) + ' kg（' + fmt(cur.lowerSharePct, 2) + '%，人均 ' + fmt(cur.lowerPerPersonKg, 2) + ' kg，较平地 ' + (cur.deltaLowerKg >= 0 ? '+' : '') + fmt(cur.deltaLowerKg, 2) + ' kg）',
      '- **上位总重**：' + fmt(cur.upperMassKg, 2) + ' kg（' + fmt(cur.upperSharePct, 2) + '%，人均 ' + fmt(cur.upperPerPersonKg, 2) + ' kg）',
      '- **后翻临界坡角**：' + (cur.tipBackAngleDeg !== null ? fmt(cur.tipBackAngleDeg, 2) + '°' : '无后翻点'),
      '',
      '## 抓法对照',
      '| 抓法 | 下位总重 | 上位总重 | 单人最高 | 状态 |',
      '|---|---|---|---|---|'
    ];
    lastResult.gripComparison.forEach(function (g) {
      md.push('| ' + g.gripLabel + ' | ' + (g.infeasible ? '—' : fmt(g.lowerMassKg, 2) + ' kg') + ' | ' + (g.infeasible ? '—' : fmt(g.upperMassKg, 2) + ' kg') + ' | ' + (g.infeasible ? '—' : fmt(g.maxPerPersonKg, 2) + ' kg') + ' | ' + (g.infeasible ? '跨距不足' : g.statusLabel) + ' |');
    });
    triggerDownload(new Blob([md.join('\n')], { type: 'text/markdown;charset=utf-8' }), 'stair-carry-report.md');
    setStatus('已导出 Markdown 报告。');
  }

  function exportJson() {
    if (!lastResult || !lastResult.ok || lastResult.current.infeasible) return;
    var payload = {
      app: 'stair-carry',
      version: '1.0.0',
      exportedAt: new Date().toISOString(),
      input: lastResult.input,
      summary: {
        thetaDeg: Number(lastResult.current.thetaDeg.toFixed(4)),
        lowerMassKg: Number(lastResult.current.lowerMassKg.toFixed(4)),
        upperMassKg: Number(lastResult.current.upperMassKg.toFixed(4)),
        deltaLowerKg: Number(lastResult.current.deltaLowerKg.toFixed(4)),
        status: lastResult.current.status
      }
    };
    triggerDownload(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' }), 'stair-carry-backup.json');
    setStatus('已导出 JSON 备份。');
  }

  function wrapText(ctx, text, maxW) {
    var lines = [], cur = '';
    for (var i = 0; i < text.length; i++) {
      var t = cur + text[i];
      if (ctx.measureText(t).width > maxW && cur.length > 0) { lines.push(cur); cur = text[i]; } else { cur = t; }
    }
    if (cur) lines.push(cur);
    return lines;
  }

  function exportPng() {
    if (!lastResult || !lastResult.ok || lastResult.current.infeasible) return;
    var inp = lastResult.input;
    var cur = lastResult.current;
    var W = 1080, H = 1350;
    var canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    var ctx = canvas.getContext('2d');

    ctx.fillStyle = '#f8f7f3';
    ctx.fillRect(0, 0, W, H);

    // Top band (terracotta + steel architectural header)
    ctx.fillStyle = '#1e242b';
    ctx.fillRect(0, 0, W, 224);
    ctx.fillStyle = '#e58a6c';
    ctx.font = 'bold 24px -apple-system, "PingFang SC", sans-serif';
    ctx.fillText('楼梯抬重物静力受力与配平卡', 64, 72);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 52px -apple-system, "PingFang SC", sans-serif';
    ctx.fillText('楼梯上下面那头', 64, 140);
    ctx.fillStyle = '#b4c2ce';
    ctx.font = '23px monospace';
    ctx.fillText(inp.massKg + ' kg · ' + inp.lengthCm + '×' + inp.heightCm + ' cm  |  坡角 ' + fmt(cur.thetaDeg, 1) + '°  |  ' + cur.gripLabel, 64, 190);

    // Verdict banner
    var vBg = cur.tone === 'safe' ? '#e7f5ee' : (cur.tone === 'warn' ? '#fdf3df' : '#fdecec');
    var vInk = cur.tone === 'safe' ? '#1f6d4c' : (cur.tone === 'warn' ? '#9a5d07' : '#b52626');
    ctx.fillStyle = vBg;
    ctx.fillRect(64, 254, W - 128, 86);
    ctx.fillStyle = vInk;
    ctx.font = 'bold 32px -apple-system, "PingFang SC", sans-serif';
    ctx.fillText('结论：' + cur.statusLabel, 90, 309);

    // Split bar
    var barX = 64, barY = 372, barW = W - 128, barH = 36;
    var lPct = Math.min(100, Math.max(0, cur.lowerSharePct));
    var lW = barW * (lPct / 100);
    ctx.fillStyle = '#c04e2a';
    ctx.fillRect(barX, barY, lW, barH);
    ctx.fillStyle = '#235c82';
    ctx.fillRect(barX + lW, barY, barW - lW, barH);
    ctx.fillStyle = '#c04e2a';
    ctx.font = 'bold 24px monospace';
    ctx.fillText('下位 ' + fmt(cur.lowerMassKg, 2) + ' kg (' + fmt(cur.lowerSharePct, 1) + '%)', barX, barY + 68);
    ctx.fillStyle = '#235c82';
    ctx.textAlign = 'right';
    ctx.fillText('上位 ' + fmt(cur.upperMassKg, 2) + ' kg (' + fmt(cur.upperSharePct, 1) + '%)', barX + barW, barY + 68);
    ctx.textAlign = 'left';

    // 4 KPI boxes
    var kpis = [
      { l: '下位人均负重', v: fmt(cur.lowerPerPersonKg, 2) + ' kg', s: inp.lowerCount + ' 人分担 · 较平地 ' + (cur.deltaLowerKg >= 0 ? '+' : '') + fmt(cur.deltaLowerKg, 2) + ' kg' },
      { l: '上位人均负重', v: fmt(cur.upperPerPersonKg, 2) + ' kg', s: inp.upperCount + ' 人分担 · 单人上限 ' + inp.safeLimitKg + ' kg' },
      { l: '下/上承重比', v: cur.ratioLowerToUpper !== null ? fmt(cur.ratioLowerToUpper, 2) + ' 倍' : '负值', s: '水平有效跨距 ' + fmt(cur.spanXCm, 1) + ' cm' },
      { l: '后翻临界坡角', v: cur.tipBackAngleDeg !== null ? fmt(cur.tipBackAngleDeg, 1) + '°' : '无后翻点', s: cur.tipBackAngleDeg !== null ? '当前余量 ' + fmt(cur.tipBackAngleDeg - cur.thetaDeg, 1) + '°' : '重心低于下抓点' }
    ];
    for (var i = 0; i < 4; i++) {
      var bx = 64 + (i % 2) * 488;
      var by = 472 + Math.floor(i / 2) * 140;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(bx, by, 464, 122);
      ctx.strokeStyle = '#ddd8cc';
      ctx.lineWidth = 2;
      ctx.strokeRect(bx, by, 464, 122);
      ctx.fillStyle = '#5d6770';
      ctx.font = '22px -apple-system, "PingFang SC", sans-serif';
      ctx.fillText(kpis[i].l, bx + 24, by + 36);
      ctx.fillStyle = '#1e242b';
      ctx.font = 'bold 38px monospace';
      ctx.fillText(kpis[i].v, bx + 24, by + 84);
      ctx.fillStyle = '#6c7782';
      ctx.font = '19px -apple-system, "PingFang SC", sans-serif';
      ctx.fillText(kpis[i].s, bx + 24, by + 110);
    }

    // Grip comparison panel
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(64, 770, W - 128, 430);
    ctx.strokeStyle = '#ddd8cc';
    ctx.strokeRect(64, 770, W - 128, 430);
    ctx.fillStyle = '#1e242b';
    ctx.font = 'bold 26px -apple-system, "PingFang SC", sans-serif';
    ctx.fillText('三种抓法在同一楼梯坡度（' + fmt(cur.thetaDeg, 1) + '°）下对照', 90, 818);

    lastResult.gripComparison.slice(0, 3).forEach(function (g, idx) {
      var ry = 864 + idx * 106;
      ctx.fillStyle = g.gripMode === inp.gripMode ? '#e8f1f7' : '#f8f7f3';
      ctx.fillRect(90, ry, W - 180, 88);
      ctx.strokeStyle = g.gripMode === inp.gripMode ? '#235c82' : '#ddd8cc';
      ctx.strokeRect(90, ry, W - 180, 88);
      ctx.fillStyle = '#1e242b';
      ctx.font = 'bold 24px -apple-system, "PingFang SC", sans-serif';
      ctx.fillText(g.gripLabel + (g.gripMode === inp.gripMode ? '（当前）' : ''), 114, ry + 36);
      ctx.fillStyle = '#5d6770';
      ctx.font = '21px monospace';
      var line = g.infeasible
        ? '当前坡度下水平跨距不足，无法仅靠竖直托力平衡'
        : ('下位 ' + fmt(g.lowerMassKg, 2) + ' kg  |  上位 ' + fmt(g.upperMassKg, 2) + ' kg  |  单人最高 ' + fmt(g.maxPerPersonKg, 2) + ' kg');
      ctx.fillText(line, 114, ry + 70);
    });

    // Footer disclaimer
    ctx.fillStyle = '#5d6770';
    ctx.font = '19px -apple-system, "PingFang SC", sans-serif';
    var foot = '声明：默认数值为虚构工程示例；仅作二维刚体静力平衡参考，不含起步冲击、沿坡互推力或人体安全标准。';
    wrapText(ctx, foot, W - 128).slice(0, 2).forEach(function (ln, li) {
      ctx.fillText(ln, 64, 1254 + li * 28);
    });

    canvas.toBlob(function (blob) {
      if (!blob) return;
      triggerDownload(blob, 'stair-carry-card.png');
      setStatus('已导出 1080×1350 结果卡 PNG。');
    }, 'image/png');
  }

  // Presets
  Core.PRESETS.forEach(function (p) {
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'preset-btn';
    btn.textContent = p.label;
    btn.title = p.note;
    btn.addEventListener('click', function () {
      lastUndoSnapshot = null;
      els.undoBar.classList.remove('show');
      state = Core.cloneInput(p.input);
      syncInputs();
      recompute(true);
      setStatus('已切换示例：' + p.label);
    });
    els.presetRow.appendChild(btn);
  });

  // Listeners
  [els.inpGrip, els.inpAU, els.inpAV, els.inpBU, els.inpBV, els.inpMass, els.inpSafe, els.inpLen, els.inpHeight, els.inpCgU, els.inpCgV, els.inpRise, els.inpRun, els.inpLowerN, els.inpUpperN].forEach(function (el) {
    el.addEventListener('input', function () { recompute(true); });
    el.addEventListener('change', function () { recompute(true); });
  });

  els.gripCards.addEventListener('click', function (ev) {
    var card = ev.target.closest('button[data-grip-mode]');
    if (!card) return;
    var mode = card.getAttribute('data-grip-mode');
    if (!Core.GRIP_MODES[mode]) return;
    els.inpGrip.value = mode;
    recompute(true);
    setStatus('已切换抓法：' + Core.GRIP_MODES[mode]);
  });

  els.sugList.addEventListener('click', function (ev) {
    var btn = ev.target.closest('button[data-sug-idx]');
    if (!btn || !lastResult || !lastResult.ok) return;
    var sug = lastResult.suggestions[Number(btn.getAttribute('data-sug-idx'))];
    if (!sug || !sug.patch) return;
    lastUndoSnapshot = Core.cloneInput(state);
    lastUndoLabel = sug.title;
    Object.keys(sug.patch).forEach(function (k) { state[k] = sug.patch[k]; });
    syncInputs();
    recompute(true);
    els.undoText.textContent = '已采用：' + lastUndoLabel;
    els.undoBar.classList.add('show');
    setStatus('已采用改法并重新计算。');
  });

  els.btnUndo.addEventListener('click', function () {
    if (!lastUndoSnapshot) return;
    state = Core.cloneInput(lastUndoSnapshot);
    lastUndoSnapshot = null;
    els.undoBar.classList.remove('show');
    syncInputs();
    recompute(true);
    setStatus('已撤销上次采用，恢复修改前参数。');
  });

  els.scanBody.addEventListener('click', function (ev) {
    var tr = ev.target.closest('tr[data-deg]');
    if (!tr) return;
    var deg = Number(tr.getAttribute('data-deg'));
    if (!Number.isFinite(deg)) return;
    var run = Number(els.inpRun.value) || 25;
    var rise = Math.min(40, Math.round(run * Math.tan(deg * Math.PI / 180) * 10) / 10);
    els.inpRise.value = String(rise);
    recompute(true);
    setStatus('已将踏步高调至 ' + rise + ' cm（对应约 ' + deg + '°）。');
  });

  els.btnReset.addEventListener('click', function () {
    lastUndoSnapshot = null;
    els.undoBar.classList.remove('show');
    state = Core.cloneInput(Core.DEFAULT_INPUT);
    syncInputs();
    recompute(true);
    setStatus('已恢复默认虚构工程示例。');
  });

  els.btnImportJson.addEventListener('click', function () {
    els.fileImport.value = '';
    els.fileImport.click();
  });

  els.fileImport.addEventListener('change', function () {
    var f = els.fileImport.files && els.fileImport.files[0];
    if (!f) return;
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var parsed = JSON.parse(String(reader.result || ''));
        var cand = parsed && parsed.input ? parsed.input : parsed;
        var chk = Core.validateInput(cand);
        if (!chk.ok) {
          setStatus('导入失败：JSON 参数无效（' + chk.errors[0] + '），已保留当前输入。');
          return;
        }
        state = Core.cloneInput(chk.input);
        lastUndoSnapshot = null;
        els.undoBar.classList.remove('show');
        syncInputs();
        recompute(true);
        setStatus('已导入 JSON 备份并重算。');
      } catch (e) {
        setStatus('导入失败：文件不是合法的 JSON 格式，已保留当前输入。');
      }
    };
    reader.readAsText(f, 'utf-8');
  });

  els.btnCsv.addEventListener('click', exportCsv);
  els.btnMd.addEventListener('click', exportMd);
  els.btnJson.addEventListener('click', exportJson);
  els.btnPng.addEventListener('click', exportPng);

  var restored = loadLocal();
  syncInputs();
  recompute(false);
  setStatus(restored ? '已从本机浏览器恢复上次保存的搬运参数。' : '当前加载默认虚构工程示例（80 kg · 160×70 cm · 35° 楼梯）。');
})();
