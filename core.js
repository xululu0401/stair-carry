(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.AppCore = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var G = 9.80665;

  var GRIP_MODES = {
    both_bottom: '两人都托底角',
    diagonal_balance: '下托底角 + 上提顶角',
    both_top: '两人都提顶角',
    custom: '自定义上下抓点'
  };

  var DEFAULT_INPUT = {
    massKg: 80,
    lengthCm: 160,
    heightCm: 70,
    cgAlongPct: 50,
    cgHeightPct: 50,
    stepRiseCm: 17.5,
    stepRunCm: 25,
    gripMode: 'both_bottom',
    gripAU: 0,
    gripAV: 0,
    gripBU: 100,
    gripBV: 0,
    lowerCount: 1,
    upperCount: 1,
    safeLimitKg: 45
  };

  var PRESETS = [
    {
      id: 'default_fridge',
      label: '默认虚构示例（80kg长箱 · 35°楼梯）',
      note: '虚构工程示例：80kg 160×70cm 均匀长箱，常规住宅步梯 17.5×25cm',
      input: {
        massKg: 80, lengthCm: 160, heightCm: 70, cgAlongPct: 50, cgHeightPct: 50,
        stepRiseCm: 17.5, stepRunCm: 25, gripMode: 'both_bottom',
        gripAU: 0, gripAV: 0, gripBU: 100, gripBV: 0,
        lowerCount: 1, upperCount: 1, safeLimitKg: 45
      }
    },
    {
      id: 'steep_stone',
      label: '陡峭石阶重柜（180kg · 40°陡坡 · 4人）',
      note: '虚构工程示例：陡峭石阶上抬重型设备箱，观察前后分配与翻倒余量',
      input: {
        massKg: 180, lengthCm: 140, heightCm: 90, cgAlongPct: 45, cgHeightPct: 60,
        stepRiseCm: 21, stepRunCm: 25, gripMode: 'both_bottom',
        gripAU: 0, gripAV: 0, gripBU: 100, gripBV: 0,
        lowerCount: 2, upperCount: 2, safeLimitKg: 50
      }
    },
    {
      id: 'top_heavy_tip',
      label: '高重心短柜（60kg · 易后翻对照）',
      note: '虚构工程示例：短高且偏头重的立柜，高坡度下观察后翻临界角',
      input: {
        massKg: 60, lengthCm: 75, heightCm: 120, cgAlongPct: 45, cgHeightPct: 70,
        stepRiseCm: 20, stepRunCm: 24, gripMode: 'both_bottom',
        gripAU: 0, gripAV: 0, gripBU: 100, gripBV: 0,
        lowerCount: 1, upperCount: 1, safeLimitKg: 40
      }
    },
    {
      id: 'diagonal_demo',
      label: '对角抓法示例（下托底 + 上提顶）',
      note: '虚构工程示例：重心居中的长箱用对角抓法，坡度再变两端也对半分',
      input: {
        massKg: 80, lengthCm: 160, heightCm: 70, cgAlongPct: 50, cgHeightPct: 50,
        stepRiseCm: 17.5, stepRunCm: 25, gripMode: 'diagonal_balance',
        gripAU: 0, gripAV: 0, gripBU: 100, gripBV: 100,
        lowerCount: 1, upperCount: 1, safeLimitKg: 45
      }
    }
  ];

  function cloneInput(inp) {
    return {
      massKg: inp.massKg,
      lengthCm: inp.lengthCm,
      heightCm: inp.heightCm,
      cgAlongPct: inp.cgAlongPct,
      cgHeightPct: inp.cgHeightPct,
      stepRiseCm: inp.stepRiseCm,
      stepRunCm: inp.stepRunCm,
      gripMode: inp.gripMode,
      gripAU: inp.gripAU,
      gripAV: inp.gripAV,
      gripBU: inp.gripBU,
      gripBV: inp.gripBV,
      lowerCount: inp.lowerCount,
      upperCount: inp.upperCount,
      safeLimitKg: inp.safeLimitKg
    };
  }

  function isFiniteNum(v) {
    return typeof v === 'number' && Number.isFinite(v);
  }

  function validateInput(raw) {
    if (!raw || typeof raw !== 'object') {
      return { ok: false, errors: ['输入对象为空或格式不正确'] };
    }
    var errors = [];
    if (!GRIP_MODES[raw.gripMode]) {
      errors.push('抓法模式必须是 both_bottom、diagonal_balance、both_top 或 custom');
    }
    var massKg = Number(raw.massKg);
    if (!isFiniteNum(massKg) || massKg < 1 || massKg > 5000) {
      errors.push('物品总重需在 1 到 5,000 kg 之间');
    }
    var lengthCm = Number(raw.lengthCm);
    if (!isFiniteNum(lengthCm) || lengthCm < 20 || lengthCm > 600) {
      errors.push('物品沿坡长度需在 20 到 600 cm 之间');
    }
    var heightCm = Number(raw.heightCm);
    if (!isFiniteNum(heightCm) || heightCm < 10 || heightCm > 300) {
      errors.push('物品垂直高度/厚度需在 10 到 300 cm 之间');
    }
    var cgAlongPct = Number(raw.cgAlongPct);
    if (!isFiniteNum(cgAlongPct) || cgAlongPct < 10 || cgAlongPct > 90) {
      errors.push('重心沿长度占比需在 10% 到 90% 之间');
    }
    var cgHeightPct = Number(raw.cgHeightPct);
    if (!isFiniteNum(cgHeightPct) || cgHeightPct < 10 || cgHeightPct > 90) {
      errors.push('重心距底面占比需在 10% 到 90% 之间');
    }
    var stepRiseCm = Number(raw.stepRiseCm);
    if (!isFiniteNum(stepRiseCm) || stepRiseCm < 0 || stepRiseCm > 40) {
      errors.push('踏步踢面高度需在 0 到 40 cm 之间（0 表示平地）');
    }
    var stepRunCm = Number(raw.stepRunCm);
    if (!isFiniteNum(stepRunCm) || stepRunCm < 15 || stepRunCm > 60) {
      errors.push('踏步踏面深度需在 15 到 60 cm 之间');
    }
    var gripAU = Number(raw.gripAU);
    var gripAV = Number(raw.gripAV);
    var gripBU = Number(raw.gripBU);
    var gripBV = Number(raw.gripBV);
    if (!isFiniteNum(gripAU) || gripAU < 0 || gripAU > 100 ||
        !isFiniteNum(gripAV) || gripAV < 0 || gripAV > 100 ||
        !isFiniteNum(gripBU) || gripBU < 0 || gripBU > 100 ||
        !isFiniteNum(gripBV) || gripBV < 0 || gripBV > 100) {
      errors.push('自定义抓点比例需在 0% 到 100% 之间');
    }
    var lowerCount = Number(raw.lowerCount);
    if (!isFiniteNum(lowerCount) || !Number.isInteger(lowerCount) || lowerCount < 1 || lowerCount > 10) {
      errors.push('下位人数需为 1 到 10 的整数');
    }
    var upperCount = Number(raw.upperCount);
    if (!isFiniteNum(upperCount) || !Number.isInteger(upperCount) || upperCount < 1 || upperCount > 10) {
      errors.push('上位人数需为 1 到 10 的整数');
    }
    var safeLimitKg = Number(raw.safeLimitKg);
    if (!isFiniteNum(safeLimitKg) || safeLimitKg < 5 || safeLimitKg > 200) {
      errors.push('单人舒适上限需在 5 到 200 kg 之间');
    }

    if (errors.length > 0) {
      return { ok: false, errors: errors };
    }
    return {
      ok: true,
      errors: [],
      input: {
        massKg: massKg,
        lengthCm: lengthCm,
        heightCm: heightCm,
        cgAlongPct: cgAlongPct,
        cgHeightPct: cgHeightPct,
        stepRiseCm: stepRiseCm,
        stepRunCm: stepRunCm,
        gripMode: raw.gripMode,
        gripAU: gripAU,
        gripAV: gripAV,
        gripBU: gripBU,
        gripBV: gripBV,
        lowerCount: lowerCount,
        upperCount: upperCount,
        safeLimitKg: safeLimitKg
      }
    };
  }

  function resolveGripPoints(inp, modeOverride) {
    var mode = modeOverride || inp.gripMode;
    var L = inp.lengthCm / 100;
    var H = inp.heightCm / 100;
    if (mode === 'both_bottom') {
      return { a: { u: 0, v: 0 }, b: { u: L, v: 0 } };
    }
    if (mode === 'diagonal_balance') {
      return { a: { u: 0, v: 0 }, b: { u: L, v: H } };
    }
    if (mode === 'both_top') {
      return { a: { u: 0, v: H }, b: { u: L, v: H } };
    }
    return {
      a: { u: (inp.gripAU / 100) * L, v: (inp.gripAV / 100) * H },
      b: { u: (inp.gripBU / 100) * L, v: (inp.gripBV / 100) * H }
    };
  }

  function toWorld(pt, theta) {
    var c = Math.cos(theta);
    var s = Math.sin(theta);
    return {
      x: pt.u * c - pt.v * s,
      y: pt.u * s + pt.v * c
    };
  }

  function computeForConfig(inp, opts) {
    var mode = (opts && opts.gripMode) || inp.gripMode;
    var theta = (opts && typeof opts.thetaRad === 'number')
      ? opts.thetaRad
      : Math.atan2(inp.stepRiseCm, inp.stepRunCm);
    var thetaDeg = theta * 180 / Math.PI;
    var tanTheta = Math.tan(theta);

    var L = inp.lengthCm / 100;
    var H = inp.heightCm / 100;
    var cgLocal = {
      u: (inp.cgAlongPct / 100) * L,
      v: (inp.cgHeightPct / 100) * H
    };
    var grips = resolveGripPoints(inp, mode);

    var wA = toWorld(grips.a, theta);
    var wB = toWorld(grips.b, theta);
    var wG = toWorld(cgLocal, theta);

    var spanX = wB.x - wA.x;
    if (spanX <= 0.01) {
      return {
        infeasible: true,
        gripMode: mode,
        gripLabel: GRIP_MODES[mode],
        thetaRad: theta,
        thetaDeg: thetaDeg,
        slopePct: tanTheta * 100,
        spanXCm: spanX * 100,
        local: { L: L, H: H, a: grips.a, b: grips.b, g: cgLocal },
        world: { a: wA, b: wB, g: wG },
        reason: '当前坡度与抓点下，上位抓点水平投影未领先下位超过 1 cm（spanX = ' + (spanX * 100).toFixed(1) + ' cm），无法仅靠竖直托力保持平衡。'
      };
    }

    var mB = inp.massKg * (wG.x - wA.x) / spanX;
    var mA = inp.massKg * (wB.x - wG.x) / spanX;
    var lowerSharePct = (mA / inp.massKg) * 100;
    var upperSharePct = (mB / inp.massKg) * 100;

    var spanFlat = grips.b.u - grips.a.u;
    var mAFlat = spanFlat > 0.01 ? inp.massKg * (grips.b.u - cgLocal.u) / spanFlat : inp.massKg / 2;
    var mBFlat = inp.massKg - mAFlat;
    var deltaLowerKg = mA - mAFlat;

    var lowerPerPersonKg = mA / inp.lowerCount;
    var upperPerPersonKg = mB / inp.upperCount;
    var maxPerPersonKg = Math.max(lowerPerPersonKg, upperPerPersonKg);

    var tipBack = mB < -1e-9;
    var tipForward = mA < -1e-9;

    var tipBackAngleDeg = null;
    if (cgLocal.v > grips.a.v + 1e-9) {
      if (cgLocal.u > grips.a.u) {
        tipBackAngleDeg = Math.atan((cgLocal.u - grips.a.u) / (cgLocal.v - grips.a.v)) * 180 / Math.PI;
      } else {
        tipBackAngleDeg = 0;
      }
    }
    var tipForwardAngleDeg = null;
    if (grips.b.v > cgLocal.v + 1e-9) {
      if (grips.b.u > cgLocal.u) {
        tipForwardAngleDeg = Math.atan((grips.b.u - cgLocal.u) / (grips.b.v - cgLocal.v)) * 180 / Math.PI;
      } else {
        tipForwardAngleDeg = 0;
      }
    }

    var ratioLowerToUpper = mB > 1e-6 ? mA / mB : null;

    var status;
    var statusLabel;
    var tone;
    if (tipBack) {
      status = 'tip_back';
      statusLabel = '重心落到下位后方：有向后翻倒风险';
      tone = 'danger';
    } else if (tipForward) {
      status = 'tip_forward';
      statusLabel = '重心越过上位前方：有向前翻倒风险';
      tone = 'danger';
    } else if (lowerPerPersonKg > inp.safeLimitKg + 1e-9 || upperPerPersonKg > inp.safeLimitKg + 1e-9) {
      status = 'overload';
      statusLabel = lowerPerPersonKg >= upperPerPersonKg
        ? '下位超单人上限（多扛 ' + (lowerPerPersonKg - inp.safeLimitKg).toFixed(1) + ' kg）'
        : '上位超单人上限（多扛 ' + (upperPerPersonKg - inp.safeLimitKg).toFixed(1) + ' kg）';
      tone = 'danger';
    } else if (ratioLowerToUpper !== null && (ratioLowerToUpper >= 1.5 || ratioLowerToUpper <= 1 / 1.5)) {
      status = 'imbalanced';
      statusLabel = '荷载明显偏斜（仍在单人上限内）';
      tone = 'warn';
    } else {
      status = 'balanced';
      statusLabel = '受力均衡且在单人上限内';
      tone = 'safe';
    }

    return {
      infeasible: false,
      gripMode: mode,
      gripLabel: GRIP_MODES[mode],
      thetaRad: theta,
      thetaDeg: thetaDeg,
      slopePct: tanTheta * 100,
      spanXCm: spanX * 100,
      lowerMassKg: mA,
      upperMassKg: mB,
      lowerForceN: mA * G,
      upperForceN: mB * G,
      lowerSharePct: lowerSharePct,
      upperSharePct: upperSharePct,
      flatLowerMassKg: mAFlat,
      flatUpperMassKg: mBFlat,
      deltaLowerKg: deltaLowerKg,
      lowerPerPersonKg: lowerPerPersonKg,
      upperPerPersonKg: upperPerPersonKg,
      maxPerPersonKg: maxPerPersonKg,
      ratioLowerToUpper: ratioLowerToUpper,
      tipBack: tipBack,
      tipForward: tipForward,
      tipBackAngleDeg: tipBackAngleDeg,
      tipForwardAngleDeg: tipForwardAngleDeg,
      status: status,
      statusLabel: statusLabel,
      tone: tone,
      local: { L: L, H: H, a: grips.a, b: grips.b, g: cgLocal },
      world: { a: wA, b: wB, g: wG }
    };
  }

  function buildSuggestions(inp, cur) {
    var list = [];
    if (cur.infeasible) {
      list.push({
        id: 'switch_both_bottom',
        title: '切回「两人都托底角」恢复有效水平力臂',
        summary: '当前抓法与坡度导致上位抓点水平投影退到下位抓点附近，切回底角抓法可重新拉大水平跨距。',
        patch: { gripMode: 'both_bottom' }
      });
      return list;
    }

    if (inp.gripMode !== 'diagonal_balance') {
      var diag = computeForConfig(inp, { gripMode: 'diagonal_balance' });
      if (!diag.infeasible && !diag.tipBack && !diag.tipForward) {
        var improvesPeak = diag.maxPerPersonKg < cur.maxPerPersonKg - 0.5;
        var fixesTip = cur.tipBack || cur.tipForward;
        if (improvesPeak || fixesTip) {
          list.push({
            id: 'adopt_diagonal',
            title: '改用「下托底角 + 上提顶角」对角抓法',
            summary: '下位承重将从 ' + cur.lowerMassKg.toFixed(1) + ' kg 降至 ' + diag.lowerMassKg.toFixed(1) + ' kg（单人最高 ' + diag.maxPerPersonKg.toFixed(1) + ' kg），显著抵消楼梯坡度引起的重心后移。',
            patch: { gripMode: 'diagonal_balance' }
          });
        }
      }
    }

    if (!cur.tipBack && !cur.tipForward && cur.lowerPerPersonKg > inp.safeLimitKg + 1e-9) {
      var reqLower = Math.ceil(cur.lowerMassKg / inp.safeLimitKg);
      if (reqLower > inp.lowerCount && reqLower <= 10) {
        list.push({
          id: 'add_lower_person',
          title: '下位增至 ' + reqLower + ' 人分担（人均降至 ' + (cur.lowerMassKg / reqLower).toFixed(1) + ' kg）',
          summary: '保持当前抓法与坡度不变，把下位从 ' + inp.lowerCount + ' 人增至 ' + reqLower + ' 人即可把下位人均负重压回 ' + inp.safeLimitKg + ' kg 上限以内。',
          patch: { lowerCount: reqLower }
        });
      }
    }

    if (!cur.tipBack && !cur.tipForward && cur.upperPerPersonKg > inp.safeLimitKg + 1e-9) {
      var reqUpper = Math.ceil(cur.upperMassKg / inp.safeLimitKg);
      if (reqUpper > inp.upperCount && reqUpper <= 10) {
        list.push({
          id: 'add_upper_person',
          title: '上位增至 ' + reqUpper + ' 人分担（人均降至 ' + (cur.upperMassKg / reqUpper).toFixed(1) + ' kg）',
          summary: '把上位从 ' + inp.upperCount + ' 人增至 ' + reqUpper + ' 人，可将上位人均负重压回 ' + inp.safeLimitKg + ' kg 以内。',
          patch: { upperCount: reqUpper }
        });
      }
    }

    if (inp.cgAlongPct < 49.5) {
      var flippedAlong = 100 - inp.cgAlongPct;
      var testEnd = computeForConfig(Object.assign(cloneInput(inp), { cgAlongPct: flippedAlong }));
      if (!testEnd.infeasible && !testEnd.tipBack && !testEnd.tipForward && testEnd.maxPerPersonKg < cur.maxPerPersonKg - 0.5) {
        list.push({
          id: 'flip_heavy_uphill',
          title: '调头把重的那头朝上坡（重心沿长改为 ' + flippedAlong.toFixed(0) + '%）',
          summary: '将较重一端放到上位一侧，可让下位承重从 ' + cur.lowerMassKg.toFixed(1) + ' kg 降至 ' + testEnd.lowerMassKg.toFixed(1) + ' kg，利用偏心抵消坡度。',
          patch: { cgAlongPct: flippedAlong }
        });
      }
    }

    if (inp.cgHeightPct > 50.5) {
      var flippedH = 100 - inp.cgHeightPct;
      var testFlip = computeForConfig(Object.assign(cloneInput(inp), { cgHeightPct: flippedH }));
      if (!testFlip.infeasible && !testFlip.tipBack && !testFlip.tipForward && testFlip.maxPerPersonKg < cur.maxPerPersonKg - 0.5) {
        list.push({
          id: 'flip_upside_down',
          title: '放倒或倒置让重端贴底面（重心距底改为 ' + flippedH.toFixed(0) + '%）',
          summary: '降低重心距底面高度可缩小坡度力臂，下位总重将从 ' + cur.lowerMassKg.toFixed(1) + ' kg 降至 ' + testFlip.lowerMassKg.toFixed(1) + ' kg。',
          patch: { cgHeightPct: flippedH }
        });
      }
    }

    return list;
  }

  function analyze(rawInput) {
    var val = validateInput(rawInput);
    if (!val.ok) {
      return { ok: false, errors: val.errors };
    }
    var inp = val.input;
    var cur = computeForConfig(inp);

    var modesToCompare = ['both_bottom', 'diagonal_balance', 'both_top'];
    if (inp.gripMode === 'custom') modesToCompare.push('custom');
    var gripComparison = modesToCompare.map(function (m) {
      return computeForConfig(inp, { gripMode: m });
    });

    var scanAngles = [0, 15, 25, 30, 35, 40, 45];
    var slopeScan = scanAngles.map(function (deg) {
      var rad = deg * Math.PI / 180;
      var r = computeForConfig(inp, { thetaRad: rad });
      return {
        deg: deg,
        infeasible: r.infeasible,
        lowerMassKg: r.infeasible ? null : r.lowerMassKg,
        upperMassKg: r.infeasible ? null : r.upperMassKg,
        lowerSharePct: r.infeasible ? null : r.lowerSharePct,
        lowerPerPersonKg: r.infeasible ? null : r.lowerPerPersonKg,
        status: r.infeasible ? 'infeasible' : r.status,
        statusLabel: r.infeasible ? '水平跨距不足' : r.statusLabel,
        tone: r.infeasible ? 'danger' : r.tone
      };
    });

    var suggestions = buildSuggestions(inp, cur);

    return {
      ok: true,
      input: inp,
      current: cur,
      gripComparison: gripComparison,
      slopeScan: slopeScan,
      suggestions: suggestions
    };
  }

  return {
    G: G,
    GRIP_MODES: GRIP_MODES,
    DEFAULT_INPUT: DEFAULT_INPUT,
    PRESETS: PRESETS,
    cloneInput: cloneInput,
    validateInput: validateInput,
    resolveGripPoints: resolveGripPoints,
    toWorld: toWorld,
    computeForConfig: computeForConfig,
    analyze: analyze
  };
}));
