/* MoV-play — Supabase 연결층
   앱 본문은 claude.ai 아티팩트 때와 똑같이 claude.use('db' | 'user' | 'assets') 를 불러요.
   여기서 그 부름을 Supabase(로그인 · movplay_docs 표 · 저장소)로 바꿔 줘요.
   - config.js 에 주소·공개 키가 없으면 체험 모드: claude.use 가 null 을 돌려주고, 앱은 이 기기(localStorage)에만 저장해요.
   - AI(sample)는 없어요. 요강은 사용자가 캡처를 올리면 관리자가 읽어서 등록해요 (무료). */
(() => {
  if (window.claude && window.claude.use) return;   // claude.ai 안에서 열면 원래 것을 그대로 써요
  const CFG = window.MOVPLAY_CONFIG || {};
  const ON = !!(CFG.url && CFG.key);
  const BASE = ON ? String(CFG.url).replace(/\/+$/, '') : '';
  let sbP = null, userP = null, dbObj = null;

  const client = () => (sbP ||= import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm')
    .then(({ createClient }) => createClient(BASE, CFG.key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } }))
    .catch(() => { throw new Error('서버에 연결하지 못했어요. 인터넷 연결을 확인하고 다시 열어 주세요.'); }));

  const korean = (e) => {
    const m = String((e && (e.message || e.error_description)) || e || '');
    if (/Invalid login credentials/i.test(m)) return '이메일 또는 비밀번호가 맞지 않아요.';
    if (/Email not confirmed/i.test(m)) return '메일함에서 가입 확인 링크를 먼저 눌러 주세요.';
    if (/already registered|already been registered/i.test(m)) return '이미 가입한 이메일이에요. 로그인해 주세요.';
    if (/Password should be at least/i.test(m)) return '비밀번호는 6자 이상이어야 해요.';
    if (/rate limit|too many/i.test(m)) return '잠시 뒤에 다시 해 주세요.';
    if (/row-level security|permission denied|42501/i.test(m) || (e && e.code === '42501')) return '저장할 권한이 없어요.';
    if (/Failed to fetch|NetworkError|network/i.test(m)) return '인터넷 연결을 확인해 주세요.';
    return m || '잘 안 됐어요. 다시 해 주세요.';
  };
  const fail = (e) => { const x = new Error(korean(e)); x.code = e && e.code; throw x; };
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ── 로그인 화면 (이메일 + 비밀번호) ── */
  const recovering = /type=recovery/.test(location.hash);
  function authScreen(sb, mode) {
    return new Promise((resolve) => {
      const box = document.createElement('div');
      box.id = 'authBox';
      box.style.cssText = 'position:fixed;inset:0;z-index:60;background:var(--bg);overflow:auto;padding:28px 16px 40px';
      document.body.appendChild(box);
      const T = {
        in: ['로그인', '대회 기록과 출전 가능 급수를 어느 기기에서나 같이 봐요.'],
        up: ['가입하기', '이메일·비밀번호·생년월일을 적어 주세요. 이름·성별은 다음 화면에서 적어요.'],
        findid: ['아이디 찾기', 'MoV-play의 아이디는 가입할 때 쓴 이메일이에요.'],
        reset: ['비밀번호 찾기', '가입한 이메일로 새 비밀번호를 정하는 링크를 보내요.'],
        newpw: ['새 비밀번호', '앞으로 쓸 비밀번호를 정해 주세요.'],
      };
      const draw = (note = '') => {
        const [h, sub] = T[mode];
        box.innerHTML = `<div style="max-width:420px;margin:0 auto">
          <p style="font:800 italic 28px/1 Archivo;color:var(--ink);margin:0 0 18px">MoV<span style="color:var(--lime);-webkit-text-stroke:1px var(--ink)">-play</span></p>
          <h1>${h}</h1><p class="sub">${sub}</p>
          <form class="card" id="auF" novalidate>
            ${mode !== 'newpw' && mode !== 'findid' ? '<label class="f">이메일<input id="auE" type="email" autocomplete="email" inputmode="email" required></label>' : ''}
            ${mode === 'findid' ? `<div class="how" style="line-height:1.7">· 메일함에서 <b>MoV-play</b> 또는 <b>Supabase</b>를 검색해 보세요. 가입 확인 메일이 온 주소가 아이디예요.<br>· 자주 쓰는 이메일(네이버·지메일·다음)로 <b>비밀번호 찾기</b>를 해 보세요. 가입된 주소면 메일이 와요.<br>· 그래도 모르겠으면 인스타그램 <b>@mov__play</b> DM으로 이름과 생년월일을 보내 주세요. 관리자가 확인해 드려요.</div>` : ''}
            ${mode === 'up' ? `<label class="f" style="margin-top:8px">생년월일<input id="auB" type="date" min="1930-01-01" max="${new Date().toISOString().slice(0, 10)}" autocomplete="bday" required></label><p class="how" style="margin:4px 0 0">대회 연령대 확인용이에요. 나와 관리자만 볼 수 있어요.</p>` : ''}
            ${mode !== 'reset' && mode !== 'findid' ? `<label class="f" style="margin-top:8px">비밀번호${mode === 'in' ? '' : ' (6자 이상)'}<input id="auP" type="password" autocomplete="${mode === 'in' ? 'current-password' : 'new-password'}" minlength="6" required></label>` : ''}
            <div class="row" style="margin-top:12px" ${mode === 'findid' ? 'hidden' : ''}><button class="btn lime" type="submit" id="auGo">${{ in: '로그인', up: '가입하기', reset: '링크 보내기', newpw: '바꾸기', findid: '확인' }[mode]}</button></div>
            <p id="auMsg" class="muted" style="margin:8px 0 0">${esc(note)}</p>
          </form>
          <p class="row" style="gap:14px;margin-top:6px">${mode === 'in' ? '<a href="javascript:void 0" data-go="up">처음이에요 · 가입하기</a><a href="javascript:void 0" data-go="findid">아이디 찾기</a><a href="javascript:void 0" data-go="reset">비밀번호 찾기</a>' : mode !== 'newpw' ? '<a href="javascript:void 0" data-go="in">← 로그인으로</a>' : ''}</p>
          <p class="how" style="margin-top:18px">기록은 이 앱을 쓰는 파트너들과 같이 봐요. 참가비·회고·친구 목록은 나만 봐요.</p>
        </div>`;
        box.querySelectorAll('[data-go]').forEach((a) => (a.onclick = () => { mode = a.dataset.go; draw(); }));
        const f = box.querySelector('#auF'), msg = box.querySelector('#auMsg'), go = box.querySelector('#auGo');
        f.onsubmit = async (ev) => {
          ev.preventDefault();
          const email = (box.querySelector('#auE')?.value || '').trim(), pw = box.querySelector('#auP')?.value || '';
          if (mode !== 'newpw' && !/^\S+@\S+\.\S+$/.test(email)) { msg.textContent = '이메일을 확인해 주세요.'; return; }
          if (mode !== 'reset' && pw.length < 6) { msg.textContent = '비밀번호는 6자 이상이어야 해요.'; return; }
          const birth = box.querySelector('#auB')?.value || '';
          if (mode === 'up' && !/^\d{4}-\d{2}-\d{2}$/.test(birth)) { msg.textContent = '생년월일을 골라 주세요.'; return; }
          go.disabled = true; msg.textContent = '잠시만요…';
          try {
            const here = location.origin + location.pathname;
            if (mode === 'in') {
              const { data, error } = await sb.auth.signInWithPassword({ email, password: pw }); if (error) throw error;
              return done(data.user);
            }
            if (mode === 'up') {
              const { data, error } = await sb.auth.signUp({ email, password: pw, options: { emailRedirectTo: here, data: { birth } } }); if (error) throw error;
              if (data.session) return done(data.user);
              mode = 'in'; draw('메일함에서 가입 확인 링크를 누른 뒤 로그인해 주세요.'); return;
            }
            if (mode === 'reset') {
              const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: here }); if (error) throw error;
              msg.textContent = '메일을 보냈어요. 메일의 링크를 누르면 새 비밀번호를 정할 수 있어요.'; go.disabled = false; return;
            }
            if (mode === 'newpw') {
              const { data, error } = await sb.auth.updateUser({ password: pw }); if (error) throw error;
              history.replaceState(null, '', location.pathname + '#home');
              return done(data.user);
            }
          } catch (e) { msg.textContent = korean(e); go.disabled = false; }
        };
      };
      const done = (u) => { box.remove(); resolve(u); };
      draw();
    });
  }

  const needUser = () => (userP ||= (async () => {
    const sb = await client();
    const { data } = await sb.auth.getSession();
    if (data.session && recovering) return authScreen(sb, 'newpw');
    let u;
    if (data.session) { if (/access_token=/.test(location.hash)) history.replaceState(null, '', location.pathname + '#home'); u = data.session.user; }
    else u = await authScreen(sb, 'in');
    // 예비사용자 신청 이메일로 가입했으면 관리자 목록에서 자동으로 '가입함' (함수가 아직 없으면 조용히 넘어감)
    try { sb.rpc('movplay_mark_joined').then(() => {}, () => {}); } catch (e) {}
    return u;
  })());

  /* ── movplay_docs 표: 경로 하나 = 문서 하나 (예: tourneys/abc, data/users/<내 id>/me) ── */
  function makeDb(sb) {
    const listeners = new Map();
    const snap = (path, v) => ({ id: path.slice(path.lastIndexOf('/') + 1), exists: v !== undefined, data: () => v, metadata: { fromCache: false } });
    const split = (path) => { const i = path.lastIndexOf('/'); return [path.slice(0, i), path.slice(i + 1)]; };
    const poke = (col) => (listeners.get(col) || []).forEach((f) => f());
    const pokeAll = () => listeners.forEach((s) => s.forEach((f) => f()));
    const doc = (path) => ({
      async get() { const { data, error } = await sb.from('movplay_docs').select('data').eq('path', path).maybeSingle(); if (error) fail(error); return snap(path, data ? data.data : undefined); },
      async set(v) { const [col, id] = split(path); const { error } = await sb.from('movplay_docs').upsert({ path, col, id, data: v }, { onConflict: 'path' }); if (error) fail(error); poke(col); },
      async delete() { const [col] = split(path); const { error } = await sb.from('movplay_docs').delete().eq('path', path); if (error) fail(error); poke(col); },
    });
    const collection = (col) => ({
      doc: (id) => doc(col + '/' + id),
      onSnapshot(cb, onErr) {
        let alive = true, busy = false, again = false;
        const load = async () => {
          if (busy) { again = true; return; }
          busy = true;
          try {
            const rows = [];
            for (let from = 0; ; from += 1000) {
              const { data, error } = await sb.from('movplay_docs').select('path,data').eq('col', col).order('path').range(from, from + 999);
              if (error) throw error;
              rows.push(...data); if (data.length < 1000) break;
            }
            if (alive) cb({ docs: rows.map((r) => snap(r.path, r.data)), metadata: { fromCache: false } });
          } catch (e) { if (alive && onErr) { const x = new Error(korean(e) + (e && e.message && korean(e) !== e.message ? ' — ' + e.message : '')); x.code = e && e.code; onErr(x); } }
          busy = false;
          if (again) { again = false; load(); }
        };
        if (!listeners.has(col)) listeners.set(col, new Set());
        listeners.get(col).add(load);
        load();
        return () => { alive = false; listeners.get(col)?.delete(load); };
      },
    });
    // 다른 사람이 바꾸면 바로 반영 (Realtime). 끊겨도 화면에 돌아올 때 · 1분마다 다시 받아요
    const timers = {};
    const later = (col) => { clearTimeout(timers[col]); timers[col] = setTimeout(() => poke(col), 250); };
    try {
      sb.channel('movplay-docs').on('postgres_changes', { event: '*', schema: 'public', table: 'movplay_docs' }, (p) => {
        const c = (p.new && p.new.col) || (p.old && p.old.col);
        if (c) later(c); else pokeAll();
      }).subscribe();
    } catch (e) { /* 실시간이 안 돼도 아래 새로 받기로 충분해요 */ }
    document.addEventListener('visibilitychange', () => { if (!document.hidden) pokeAll(); });
    setInterval(() => { if (!document.hidden) pokeAll(); }, 60000);
    return { collection, doc };
  }

  /* ── 파일: 경기 영상(공개 링크) · 요강 캡처(관리자만 봄) ── */
  const extOf = (f, d) => ((String(f.name || '').match(/\.([a-z0-9]{1,5})$/i) || [])[1] || d).toLowerCase();
  const assets = (sb, uid) => ({
    async upload(f) {
      const path = `${uid}/${crypto.randomUUID()}.${extOf(f, 'mp4')}`;
      const { error } = await sb.storage.from('movplay-videos').upload(path, f, { contentType: f.type || 'video/mp4', upsert: false });
      if (error) fail(error);
      return { id: 'sb:' + path };
    },
    async delete(id) { if (String(id).startsWith('sb:')) await sb.storage.from('movplay-videos').remove([String(id).slice(3)]); },
  });

  window.MOVPLAY = {
    online: ON,
    assetUrl: (id) => (ON && String(id || '').startsWith('sb:') ? `${BASE}/storage/v1/object/public/movplay-videos/${String(id).slice(3).split('/').map(encodeURIComponent).join('/')}` : ''),
    async email() { if (!ON) return ''; const u = await needUser(); return u.email || ''; },
    // 생년월일: 로그인 정보(user_metadata)에 저장 — 나와 관리자만 봐요
    async birth() { if (!ON) return ''; const sb = await client(); const { data } = await sb.auth.getUser(); return (data.user && data.user.user_metadata && data.user.user_metadata.birth) || ''; },
    async setPassword(v) { const sb = await client(); const { error } = await sb.auth.updateUser({ password: v }); if (error) fail(error); },
    async setBirth(v) { const sb = await client(); const { error } = await sb.auth.updateUser({ data: { birth: v } }); if (error) fail(error); },
    // 회원 탈퇴: 내 문서·사진·영상을 지우고, 로그인 계정 삭제(함수가 있으면 바로, 없으면 관리자 요청으로 남김)
    async deleteMe() {
      const sb = await client(), u = await needUser(), id = u.id;
      const quiet = async (p) => { try { await p; } catch (e) {} };
      await quiet(sb.from('movplay_docs').delete().like('path', `data/users/${id}/%`));
      await quiet(sb.from('movplay_docs').delete().eq('path', `profiles/${id}`));
      await quiet(sb.from('movplay_docs').delete().eq('col', 'links').like('id', `%${id}%`));
      try { const { data } = await sb.storage.from('movplay-videos').list(id, { limit: 1000 }); if (data && data.length) await sb.storage.from('movplay-videos').remove(data.map((x) => `${id}/${x.name}`)); } catch (e) {}
      let gone = false; try { const { error } = await sb.rpc('movplay_delete_me'); gone = !error; } catch (e) {}
      await quiet(sb.auth.signOut());
      return gone;
    },
    async signOut() { if (!ON) return; const sb = await client(); await sb.auth.signOut(); location.hash = '#home'; location.reload(); },
    /* 요강 캡처: <내 id>/<요청 id>/<n>.jpg 로 올려요. 관리자와 올린 사람만 볼 수 있어요 */
    async uploadRead(reqId, blobs) {
      if (!ON) throw new Error('체험 모드에서는 요강 캡처를 보낼 수 없어요.');
      const sb = await client(), u = await needUser(), out = [];
      for (let i = 0; i < blobs.length; i++) {
        const path = `${u.id}/${reqId}/${String(i + 1).padStart(2, '0')}.jpg`;
        const { error } = await sb.storage.from('movplay-reads').upload(path, blobs[i], { contentType: 'image/jpeg', upsert: false });
        if (error) fail(error);
        out.push(path);
      }
      return out;
    },
    async readUrls(paths) {
      if (!ON || !paths || !paths.length) return [];
      const sb = await client();
      const { data, error } = await sb.storage.from('movplay-reads').createSignedUrls(paths, 3600);
      if (error) fail(error);
      return data.map((d) => d.signedUrl || '');
    },
    /* 예비 사용자 신청 목록 (관리자만 읽혀요) */
    async waitlist() { if (!ON) return []; const sb = await client(); await needUser(); const { data, error } = await sb.from('movplay_waitlist').select('*').order('created_at'); if (error) fail(error); return data; },
    async setWait(id, status) { const sb = await client(); const { error } = await sb.from('movplay_waitlist').update({ status }).eq('id', id); if (error) fail(error); },
    async removeRead(paths) { if (!ON || !paths || !paths.length) return; const sb = await client(); await sb.storage.from('movplay-reads').remove(paths); },
  };

  window.claude = {
    async use(name) {
      if (!ON) return null;
      if (name === 'user') { const u = await needUser(); return { id: async () => u.id, email: async () => u.email }; }
      if (name === 'db') { await needUser(); return (dbObj ||= makeDb(await client())); }
      if (name === 'assets') { const u = await needUser(); return assets(await client(), u.id); }
      return null;   // sample(AI) 는 없어요
    },
  };
})();
