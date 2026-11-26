// The whole neural network lives in this one function so that its source text
// can be handed to a Web Worker (via a Blob) unchanged. It must not reference
// anything outside itself.
export function engineFactory() {
  'use strict';

  var now = function () {
    return typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
  };

  // ---------- random numbers (seeded, so runs are repeatable) ----------
  function rngFactory(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ---------- text ----------
  function normalizeText(raw) {
    var s = String(raw == null ? '' : raw).toLowerCase();
    s = s
      .replace(/[‘’`´]/g, "'")
      .replace(/[–—]/g, '-')
      .replace(/\r\n?/g, '\n')
      .replace(/\t/g, ' ');
    s = s.replace(/[^a-z0-9 \n.,;:'!?-]/g, '');
    s = s.replace(/ +/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n');
    return s.replace(/^\s+|\s+$/g, '');
  }

  function buildData(text, T) {
    var set = { ' ': 1, '\n': 1 };
    for (var i = 0; i < text.length; i++) set[text[i]] = 1;
    var chars = Object.keys(set).sort();
    var stoi = {};
    for (var c = 0; c < chars.length; c++) stoi[chars[c]] = c;
    var N = text.length;
    var ids = new Int32Array(N);
    for (var k = 0; k < N; k++) ids[k] = stoi[text[k]];
    var nVal = N >= 600 ? Math.floor(N * 0.1) : 0;
    return { chars: chars, stoi: stoi, ids: ids, N: N, nTrain: N - nVal, nVal: nVal, pad: stoi['\n'], T: T };
  }

  // Context for predicting character i = the T characters before it.
  function fillContext(data, i, X, off) {
    var T = data.T;
    for (var t = 0; t < T; t++) {
      var j = i - T + t;
      X[off + t] = j >= 0 ? data.ids[j] : data.pad;
    }
  }

  // ---------- model: embedding -> tanh hidden layer -> softmax ----------
  // All parameters sit in ONE Float64Array (theta) at these offsets:
  //   emb [V x E] | W1 [H x T*E] | b1 [H] | W2 [V x H] | b2 [V]
  function createModel(V, cfg, seed) {
    var T = cfg.T, E = cfg.E, H = cfg.H, D = T * E;
    var oEmb = 0, oW1 = oEmb + V * E, oB1 = oW1 + H * D, oW2 = oB1 + H, oB2 = oW2 + V * H, P = oB2 + V;
    var theta = new Float64Array(P);
    var rand = rngFactory(seed);
    var gauss = function () {
      var u = 0;
      while (u === 0) u = rand();
      return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rand());
    };
    var i;
    for (i = oEmb; i < oW1; i++) theta[i] = gauss() * 0.5;
    var s1 = 1 / Math.sqrt(D);
    for (i = oW1; i < oB1; i++) theta[i] = gauss() * s1;
    var s2 = 0.5 / Math.sqrt(H);
    for (i = oW2; i < oB2; i++) theta[i] = gauss() * s2;
    return {
      V: V, T: T, E: E, H: H, D: D, P: P,
      oEmb: oEmb, oW1: oW1, oB1: oB1, oW2: oW2, oB2: oB2,
      theta: theta, grad: new Float64Array(P), m: new Float64Array(P), v: new Float64Array(P), t: 0,
      bx: new Float64Array(D), ba: new Float64Array(H), bl: new Float64Array(V),
      bda: new Float64Array(H), bdx: new Float64Array(D),
      tensors: [
        { name: 'embedding', shape: V + ' x ' + E, start: oEmb, size: V * E },
        { name: 'hidden weights', shape: H + ' x ' + D, start: oW1, size: H * D },
        { name: 'hidden biases', shape: '' + H, start: oB1, size: H },
        { name: 'output weights', shape: V + ' x ' + H, start: oW2, size: V * H },
        { name: 'output biases', shape: '' + V, start: oB2, size: V }
      ]
    };
  }

  // Forward pass for ONE example. Leaves inputs in bx, hidden activations in
  // ba and raw scores (logits) in bl. Training, sampling and the gradient
  // check all call this same function.
  function forwardOne(M, X, off) {
    var T = M.T, E = M.E, H = M.H, D = M.D, V = M.V, th = M.theta;
    var x = M.bx, a = M.ba, l = M.bl;
    var t, e, h, j, k, r, s;
    for (t = 0; t < T; t++) {
      r = M.oEmb + X[off + t] * E;
      var c = t * E;
      for (e = 0; e < E; e++) x[c + e] = th[r + e];
    }
    for (h = 0; h < H; h++) {
      s = th[M.oB1 + h];
      r = M.oW1 + h * D;
      for (j = 0; j < D; j++) s += th[r + j] * x[j];
      a[h] = Math.tanh(s);
    }
    for (k = 0; k < V; k++) {
      s = th[M.oB2 + k];
      r = M.oW2 + k * H;
      for (h = 0; h < H; h++) s += th[r + h] * a[h];
      l[k] = s;
    }
  }

  // Mean cross-entropy loss over a batch; with wantGrad, also backpropagates
  // and leaves dLoss/dTheta in M.grad.
  function lossAndGrad(M, X, Y, B, wantGrad) {
    var T = M.T, E = M.E, H = M.H, D = M.D, V = M.V, th = M.theta, g = M.grad;
    var x = M.bx, a = M.ba, l = M.bl, da = M.bda, dx = M.bdx;
    if (wantGrad) g.fill(0);
    var total = 0, inv = 1 / B;
    var n, t, e, h, j, k, r, d;
    for (n = 0; n < B; n++) {
      forwardOne(M, X, n * T);
      var mx = -Infinity;
      for (k = 0; k < V; k++) if (l[k] > mx) mx = l[k];
      var sum = 0;
      for (k = 0; k < V; k++) sum += Math.exp(l[k] - mx);
      var y = Y[n];
      total += Math.log(sum) - (l[y] - mx);
      if (!wantGrad) continue;
      // softmax + cross-entropy: dLoss/dlogit_k = p_k - [k == y]
      for (h = 0; h < H; h++) da[h] = 0;
      for (k = 0; k < V; k++) {
        d = (Math.exp(l[k] - mx) / sum - (k === y ? 1 : 0)) * inv;
        g[M.oB2 + k] += d;
        r = M.oW2 + k * H;
        for (h = 0; h < H; h++) {
          g[r + h] += d * a[h];
          da[h] += th[r + h] * d;
        }
      }
      // through tanh: d/dz tanh(z) = 1 - tanh(z)^2
      for (j = 0; j < D; j++) dx[j] = 0;
      for (h = 0; h < H; h++) {
        d = da[h] * (1 - a[h] * a[h]);
        g[M.oB1 + h] += d;
        r = M.oW1 + h * D;
        for (j = 0; j < D; j++) {
          g[r + j] += d * x[j];
          dx[j] += th[r + j] * d;
        }
      }
      // into the embedding rows that were looked up
      for (t = 0; t < T; t++) {
        r = M.oEmb + X[n * T + t] * E;
        var c = t * E;
        for (e = 0; e < E; e++) g[r + e] += dx[c + e];
      }
    }
    return total * inv;
  }

  // Adam (Kingma & Ba, 2015) with bias correction.
  function adamStep(M, lr) {
    M.t++;
    var b1 = 0.9, b2 = 0.999, eps = 1e-8;
    var c1 = 1 - Math.pow(b1, M.t), c2 = 1 - Math.pow(b2, M.t);
    var th = M.theta, g = M.grad, m = M.m, v = M.v, P = M.P;
    for (var i = 0; i < P; i++) {
      var gi = g[i];
      var mi = (m[i] = b1 * m[i] + (1 - b1) * gi);
      var vi = (v[i] = b2 * v[i] + (1 - b2) * gi * gi);
      th[i] -= (lr * (mi / c1)) / (Math.sqrt(vi / c2) + eps);
    }
  }

  function allFinite(arr) {
    for (var i = 0; i < arr.length; i++) if (!isFinite(arr[i])) return false;
    return true;
  }

  // Like normalizeText, but keeps one trailing space.
  function cleanPrompt(s) {
    return normalizeText(String(s == null ? '' : s) + 'x').slice(0, -1);
  }

  function promptContext(M, data, prompt) {
    var T = M.T, ctx = new Int32Array(T), i;
    var p = cleanPrompt(prompt);
    for (i = 0; i < T; i++) ctx[i] = data.pad;
    var from = Math.max(0, p.length - T);
    for (i = from; i < p.length; i++) {
      var id = data.stoi[p[i]];
      ctx[T - (p.length - i)] = id === undefined ? data.stoi[' '] : id;
    }
    return ctx;
  }

  // Probabilities (temperature 1) for the letter after ctx: top 5 plus the rest.
  function topGuesses(M, data, ctx, truthId) {
    var V = M.V, l = M.bl, k;
    forwardOne(M, ctx, 0);
    var mx = -Infinity;
    for (k = 0; k < V; k++) if (l[k] > mx) mx = l[k];
    var sum = 0, p = new Float64Array(V);
    for (k = 0; k < V; k++) { p[k] = Math.exp(l[k] - mx); sum += p[k]; }
    var order = [];
    for (k = 0; k < V; k++) { p[k] /= sum; order.push(k); }
    order.sort(function (a, b) { return p[b] - p[a]; });
    var top = [], used = 0;
    for (k = 0; k < Math.min(5, V); k++) { top.push({ ch: data.chars[order[k]], p: p[order[k]] }); used += p[order[k]]; }
    var out = { top: top, rest: Math.max(0, 1 - used) };
    if (truthId !== undefined) { out.truth = data.chars[truthId]; out.pTruth = p[truthId]; out.lossHere = -Math.log(p[truthId]); }
    return out;
  }

  // A fixed fill-in-the-blank from the training text: the middle of a word,
  // so the right answer is guessable from the letters before it.
  function pickProbe(data) {
    var isL = function (id) { var c = data.chars[id]; return c >= 'a' && c <= 'z'; };
    var start = Math.max(data.T, Math.floor(data.nTrain * 0.37));
    for (var i = start; i < data.nTrain; i++) {
      if (isL(data.ids[i]) && isL(data.ids[i - 1]) && isL(data.ids[i - 2])) return i;
    }
    return Math.min(Math.max(1, data.T), data.nTrain - 1);
  }

  function probeAt(M, data, i) {
    var ctx = new Int32Array(M.T);
    fillContext(data, i, ctx, 0);
    var g = topGuesses(M, data, ctx, data.ids[i]);
    var before = '';
    for (var j = Math.max(0, i - 16); j < i; j++) before += data.chars[data.ids[j]];
    g.before = before;
    return g;
  }

  // Sample text one character at a time.
  function generate(M, data, prompt, n, temp, rand) {
    var T = M.T, V = M.V, l = M.bl, i, k;
    var ctx = promptContext(M, data, prompt);
    var out = '';
    var tt = Math.max(0.05, temp);
    for (var s = 0; s < n; s++) {
      forwardOne(M, ctx, 0);
      var mx = -Infinity;
      for (k = 0; k < V; k++) if (l[k] > mx) mx = l[k];
      var sum = 0;
      for (k = 0; k < V; k++) sum += Math.exp((l[k] - mx) / tt);
      var u = rand() * sum, pick = V - 1, acc = 0;
      for (k = 0; k < V; k++) {
        acc += Math.exp((l[k] - mx) / tt);
        if (u < acc) { pick = k; break; }
      }
      out += data.chars[pick];
      for (i = 0; i < T - 1; i++) ctx[i] = ctx[i + 1];
      ctx[T - 1] = pick;
    }
    return out;
  }

  // Compare backprop's gradients against finite differences on the live model.
  function gradCheck(M, data, perTensor, EPS) {
    EPS = EPS || 1e-4;
    var t0 = now();
    var B = 16, T = M.T, eps = EPS, floor = 1e-6;
    var rand = rngFactory(424242);
    var X = new Int32Array(B * T), Y = new Int32Array(B), n, i;
    for (n = 0; n < B; n++) {
      i = Math.floor(rand() * data.nTrain);
      fillContext(data, i, X, n * T);
      Y[n] = data.ids[i];
    }
    lossAndGrad(M, X, Y, B, true);
    var analytic = Float64Array.from(M.grad);
    var used = {};
    for (i = 0; i < X.length; i++) used[X[i]] = 1;
    var usedRows = Object.keys(used).map(Number);
    var maxRel = 0, sumRel = 0, checked = 0, skipped = 0, rows = [];
    for (var ti = 0; ti < M.tensors.length; ti++) {
      var tn = M.tensors[ti], tMax = 0, tChecked = 0;
      var want = Math.min(perTensor, tn.size);
      for (var q = 0; q < want; q++) {
        var idx;
        if (ti === 0) {
          // only embedding rows that appear in this batch receive gradient
          idx = M.oEmb + usedRows[Math.floor(rand() * usedRows.length)] * M.E + Math.floor(rand() * M.E);
        } else if (tn.size <= perTensor) {
          idx = tn.start + q;
        } else {
          idx = tn.start + Math.floor(rand() * tn.size);
        }
        var old = M.theta[idx];
        M.theta[idx] = old + eps;
        var lp = lossAndGrad(M, X, Y, B, false);
        M.theta[idx] = old - eps;
        var lm = lossAndGrad(M, X, Y, B, false);
        M.theta[idx] = old;
        var num = (lp - lm) / (2 * eps);
        var an = analytic[idx];
        var denom = Math.abs(an) + Math.abs(num);
        if (denom < floor) { skipped++; continue; }
        var rel = Math.abs(an - num) / denom;
        if (rel > tMax) tMax = rel;
        if (rel > maxRel) maxRel = rel;
        sumRel += rel;
        checked++;
        tChecked++;
      }
      rows.push({ name: tn.name, shape: tn.shape, checked: tChecked, maxRel: tMax });
    }
    var ok = checked > 0 && isFinite(maxRel) && maxRel < 1e-5;
    return {
      pass: ok, maxRel: maxRel, meanRel: checked ? sumRel / checked : NaN,
      checked: checked, skipped: skipped, rows: rows, eps: eps, floor: floor, batch: B,
      threshold: 1e-5, ms: now() - t0, atStep: M.t
    };
  }

  // ---------- the engine: owns one model and a training loop ----------
  // post(msg) sends a message to the page. mode is 'worker' or 'main'.
  function create(postRaw, mode) {
    var runId = 0;
    var post = function (m) { m.run = runId; postRaw(m); };
    var probeIdx = 0;
    var M = null, data = null, cfg = null, rand = null, initMsg = null;
    var running = false, speed = 'fast', lr = 0.003, B = 32;
    var step = 0, emaRaw = 0, emaLoss = NaN;
    var limitMs = 0, trainedMs = 0, lastTick = 0;
    var sampleEvery = 0, sampleLen = 90, temp = 0.8;
    var points = [], valPoints = [], samples = [];
    var guardTrips = 0, lastGuard = null;
    var evalTrain = NaN, evalVal = NaN, initLoss = NaN;
    var evX = null, evY = null, evN = 0, vaX = null, vaY = null, vaN = 0;
    var X = null, Y = null;
    var lastPost = 0, lastPostStep = 0, sps = 0, timer = null, epoch = 0, seedBase = 1;

    function schedule(delay) {
      if (timer !== null) return;
      var my = epoch;
      var fn = function () { timer = null; if (my === epoch) tick(); };
      if (mode === 'main' && typeof requestAnimationFrame === 'function' && delay < 30) {
        timer = requestAnimationFrame(fn);
      } else {
        timer = setTimeout(fn, delay);
      }
    }

    function buildEvalSets() {
      var T = cfg.T, r = rngFactory(777), n, i;
      evN = Math.min(200, data.nTrain);
      evX = new Int32Array(evN * T); evY = new Int32Array(evN);
      for (n = 0; n < evN; n++) {
        i = Math.floor(r() * data.nTrain);
        fillContext(data, i, evX, n * T); evY[n] = data.ids[i];
      }
      vaN = Math.min(200, data.nVal);
      vaX = new Int32Array(Math.max(1, vaN) * T); vaY = new Int32Array(Math.max(1, vaN));
      for (n = 0; n < vaN; n++) {
        i = data.nTrain + Math.floor(r() * data.nVal);
        fillContext(data, i, vaX, n * T); vaY[n] = data.ids[i];
      }
    }

    function evaluate() {
      evalTrain = lossAndGrad(M, evX, evY, evN, false);
      evalVal = vaN > 0 ? lossAndGrad(M, vaX, vaY, vaN, false) : NaN;
      valPoints.push(step, evalTrain, evalVal);
    }

    function takeSample() {
      samples.push({ step: step, text: generate(M, data, '\n', sampleLen, temp, rand), probe: probeAt(M, data, probeIdx) });
    }

    function freshModel() {
      M = createModel(data.chars.length, cfg, seedBase * 7919 + 13);
      step = 0; emaRaw = 0; emaLoss = NaN; trainedMs = 0;
      points = []; valPoints = []; samples = [];
      lastPostStep = 0; sps = 0;
      evaluate();
      initLoss = evalTrain;
      if (sampleEvery > 0) takeSample();
    }

    function init(msg) {
      initMsg = msg;
      runId = msg.run || 0;
      epoch++;
      if (timer !== null) { timer = null; }
      running = false;
      cfg = { T: msg.cfg.T, E: msg.cfg.E, H: msg.cfg.H };
      seedBase = msg.seed || 1;
      rand = rngFactory(seedBase * 104729 + 7);
      lr = msg.lr || 0.003; B = msg.batch || 32;
      speed = msg.speed || 'fast';
      sampleEvery = msg.sampleEvery || 0; sampleLen = msg.sampleLen || 90; temp = msg.temp || 0.8;
      limitMs = msg.limitMs || 0;
      guardTrips = 0; lastGuard = null;
      data = buildData(normalizeText(msg.text), cfg.T);
      probeIdx = pickProbe(data);
      X = new Int32Array(B * cfg.T); Y = new Int32Array(B);
      buildEvalSets();
      freshModel();
      post({
        type: 'ready', mode: mode, cfg: cfg, vocab: data.chars.join(''), V: data.chars.length,
        params: M.P, tensors: M.tensors.map(function (t) { return { name: t.name, shape: t.shape, size: t.size }; }),
        nChars: data.N, nTrain: data.nTrain, nVal: data.nVal, uniform: Math.log(data.chars.length),
        initLoss: initLoss, batch: B
      });
      postStats(true);
      if (msg.autostart) start(limitMs);
    }

    function start(ms) {
      if (!M) return;
      if (ms) limitMs = trainedMs + ms;
      running = true;
      lastTick = now();
      lastPost = now(); lastPostStep = step;
      schedule(0);
    }

    function guardTrip(reason) {
      guardTrips++;
      lastGuard = { atStep: step, reason: reason };
      seedBase += 1;
      var keepLimit = limitMs > 0 ? Math.max(0, limitMs - trainedMs) : 0;
      freshModel();
      limitMs = keepLimit;
      post({ type: 'guard', atStep: lastGuard.atStep, reason: reason, trips: guardTrips });
    }

    function trainStep() {
      var T = cfg.T, n, i;
      for (n = 0; n < B; n++) {
        i = Math.floor(rand() * data.nTrain);
        fillContext(data, i, X, n * T);
        Y[n] = data.ids[i];
      }
      var L = lossAndGrad(M, X, Y, B, true);
      if (!isFinite(L)) { guardTrip('the loss became ' + (L !== L ? 'NaN' : 'Infinity')); return; }
      adamStep(M, lr);
      step++;
      if (step % 20 === 0 && !allFinite(M.theta)) { guardTrip('a weight became NaN or Infinity'); return; }
      emaRaw = 0.96 * emaRaw + 0.04 * L;
      emaLoss = emaRaw / (1 - Math.pow(0.96, step));
      if (step % 10 === 0) points.push(step, emaLoss);
      if (step % 100 === 0) evaluate();
      if (sampleEvery > 0 && step % sampleEvery === 0) takeSample();
    }

    function tick() {
      if (!running || !M) return;
      var t0 = now();
      var gap = t0 - lastTick;
      var budget = mode === 'main' ? (speed === 'fast' ? 7 : 4) : (speed === 'fast' ? 28 : 9);
      if (speed === 'slow') {
        trainStep();
      } else if (speed === 'normal') {
        // about 100 steps a second: slow enough to watch the curve fall
        var k = 0;
        do { trainStep(); k++; } while (k < 3 && now() - t0 < budget);
      } else {
        do { trainStep(); } while (now() - t0 < budget);
      }
      var t1 = now();
      // count wall-clock time while training, ignoring long sleeps (hidden tab)
      trainedMs += Math.min(gap, 250);
      lastTick = t0;
      var finished = limitMs > 0 && trainedMs >= limitMs;
      if (finished) {
        running = false;
        evaluate();
        postStats(true, true);
        return;
      }
      if (t1 - lastPost > (mode === 'main' ? 180 : 120)) postStats(false);
      schedule(speed === 'slow' ? 70 : speed === 'fast' ? 0 : 24);
    }

    function postStats(force, done) {
      var t = now();
      var dt = t - lastPost;
      if (running && dt > 0 && step > lastPostStep) {
        var inst = ((step - lastPostStep) * 1000) / dt;
        sps = sps > 0 ? sps * 0.6 + inst * 0.4 : inst;
      }
      lastPost = t; lastPostStep = step;
      post({
        type: 'stats', step: step, loss: emaLoss, evalTrain: evalTrain, evalVal: evalVal, initLoss: initLoss,
        sps: sps, running: running, trainedMs: trainedMs, limitMs: limitMs, done: !!done,
        points: points, valPoints: valPoints, samples: samples, guardTrips: guardTrips, lr: lr, speed: speed
      });
      points = []; valPoints = []; samples = [];
    }

    function handle(msg) {
      if (!msg || !msg.type) return;
      if (msg.type === 'init') return init(msg);
      if (!M) return;
      if (msg.type === 'start') { start(msg.ms || 0); postStats(true); }
      else if (msg.type === 'pause') { running = false; evaluate(); postStats(true); }
      else if (msg.type === 'set') {
        if (typeof msg.lr === 'number') lr = msg.lr;
        if (msg.speed) speed = msg.speed;
        if (typeof msg.temp === 'number') temp = msg.temp;
      }
      else if (msg.type === 'generate') {
        post({ type: 'generated', id: msg.id, text: generate(M, data, msg.prompt, msg.n || 80, msg.temp || temp, rand) });
      }
      else if (msg.type === 'probs') {
        post({ type: 'probs', id: msg.id, prompt: cleanPrompt(msg.prompt), result: topGuesses(M, data, promptContext(M, data, msg.prompt)) });
      }
      else if (msg.type === 'gradcheck') {
        post({ type: 'gradcheck', id: msg.id, result: gradCheck(M, data, msg.perTensor || 40, 1e-4) });
      }
      else if (msg.type === 'poison') {
        // Deliberately break one weight so the guard can be seen working.
        M.theta[M.oW2 + 3] = NaN;
        if (!running) { trainStep(); postStats(true); }
      }
    }

    return { handle: handle };
  }

  return {
    create: create, normalizeText: normalizeText, cleanPrompt: cleanPrompt, rngFactory: rngFactory,
    // exposed for tests
    _createModel: createModel, _buildData: buildData, _lossAndGrad: lossAndGrad, _adamStep: adamStep,
    _gradCheck: gradCheck, _generate: generate, _fillContext: fillContext
  };
}
