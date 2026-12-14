// Static-hosting shim (GitHub Pages has no server).
// Answers the game's /api/leaderboard requests:
//  - with Firebase (Firestore) when firebase-config.js has a config: shared ranking
//  - otherwise from localStorage: records stay in this browser only
// When served by server.js (same origin with a real API), set
// window.LW_USE_SERVER = true before this script to skip the shim.
(function () {
  if (window.LW_USE_SERVER) return;
  var KEY = 'lw_static_leaderboard';
  var PAGE_SIZE = 20;
  var need = function (l) { return 60 * (l - 1) + 15 * (l - 1) * (l - 2); };
  var levelOf = function (xp) { var l = 1; while (l < 100 && xp >= need(l + 1)) l++; return l; };
  var load = function () { try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch (e) { return null; } };
  var store = function (r) { localStorage.setItem(KEY, JSON.stringify(r)); };
  var reply = function (body, status) {
    return Promise.resolve(new Response(JSON.stringify(body), {
      status: status || 200, headers: { 'Content-Type': 'application/json' }
    }));
  };
  var me = function (r) {
    return r ? { rank: 1, nickname: r.nickname, xp: r.xp, level: levelOf(r.xp), phase: r.phase, playerKey: r.playerKey } : null;
  };
  var realFetch = window.fetch.bind(window);

  var fb = null;
  function firebase() {
    if (fb) return fb;
    fb = new Promise(function (resolve, reject) {
      var sc = document.createElement('script');
      sc.src = 'lib/firebase-ranking.js';
      sc.onload = function () { resolve(window.LWRanking); };
      sc.onerror = function () { fb = null; reject(new Error('랭킹 서버에 연결하지 못했어요.')); };
      document.head.appendChild(sc);
    });
    return fb;
  }
  function viaFirebase(url, method, init) {
    return firebase().then(function (api) {
      if (method === 'POST') {
        var d = {};
        try { d = JSON.parse((init && init.body) || '{}'); } catch (e) {}
        return api.post(d);
      }
      var m = /[?&]page=(\d+)/.exec(url);
      return api.get(m ? Number(m[1]) : 1);
    }).then(function (body) { return reply(body); }, function (err) {
      console.error(err);
      return reply({ error: (err && err.message) || '연결을 확인하고 다시 시도해 주세요.' }, 500);
    });
  }

  window.fetch = function (input, init) {
    var url = typeof input === 'string' ? input : (input && input.url) || '';
    if (!/\/api\/leaderboard(\?|$)/.test(url)) return realFetch(input, init);
    var method = ((init && init.method) || 'GET').toUpperCase();
    if (window.FIREBASE_CONFIG) return viaFirebase(url, method, init);
    var r = load();

    if (method === 'POST') {
      var d = {};
      try { d = JSON.parse((init && init.body) || '{}'); } catch (e) {}
      var nickname = String(d.nickname || '').trim().slice(0, 20);
      if (!nickname) return reply({ error: '닉네임을 입력해 주세요.' }, 400);
      if (!r) {
        if (!d.join) return reply({ error: '먼저 랭킹에 참가해 주세요.' }, 400);
        r = { nickname: nickname, xp: 0, phase: 0,
              playerKey: d.playerKey || Math.random().toString(16).slice(2, 18) };
      }
      r.nickname = nickname;
      r.xp = Math.max(r.xp, Math.max(0, Math.floor(Number(d.xp) || 0)));
      r.phase = Math.max(r.phase, Math.max(0, Math.floor(Number(d.phase) || 0)));
      store(r);
      return reply({ me: me(r), savedAt: Date.now() });
    }

    var rows = r ? [{ rank: 1, nickname: r.nickname, xp: r.xp, level: levelOf(r.xp), phase: r.phase, isMe: true }] : [];
    return reply({
      rows: rows, total: rows.length, page: 1, pages: 1, updatedAt: Date.now(),
      signedIn: true, signInUrl: './', signOutUrl: './', me: me(r)
    });
  };
})();
