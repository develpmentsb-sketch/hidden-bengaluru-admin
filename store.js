/* store.js — shared data layer (localStorage prototype).
   Every method is async so you can later swap the bodies for Supabase calls
   (e.g. supabase.from('places').select()) without touching index/admin code. */
window.HB = (() => {
  const K = { places: 'hb_places', cats: 'hb_categories', favs: 'hb_favs', subs: 'hb_subscribers', msgs: 'hb_messages', pass: 'hb_admin_pass', sess: 'hb_admin_session' };
  const img = id => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=1200&q=70`;
  const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const write = (k, v) => localStorage.setItem(k, JSON.stringify(v));
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = () => 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

  const SEED_CATS = [
    { id: 'cafes', name: 'Cafés', image: img('photo-1495474472287-4d71bcdd2085') },
    { id: 'date-spots', name: 'Date Spots', image: img('photo-1529634806980-85c3dd6d34ac') },
    { id: 'nature', name: 'Nature', image: img('photo-1441974231531-c6227db76b6e') },
    { id: 'weekend-escapes', name: 'Weekend Escapes', image: img('photo-1506905925346-21bda4d32df4') },
    { id: 'photography', name: 'Photography Spots', image: img('photo-1470071459604-3b5ec3a7fe05') },
    { id: 'experiences', name: 'Unique Experiences', image: img('photo-1501785888041-af3ef285b470') }
  ];
  // DEMO CONTENT: names are fictional, areas are broad neighbourhoods only.
  // No addresses, hours or reviews are claimed. Replace with verified data in the admin.
  const d = (name, category, area, bMin, bMax, description, photo, extra = {}) =>
    ({ id: uid(), name, category, area, budgetMin: bMin, budgetMax: bMax, description, address: '', hours: '', image: img(photo), featured: false, sponsored: false, demo: true, ...extra });
  const SEED_PLACES = [
    d('The Quiet Courtyard (Demo)', 'cafes', 'Indiranagar', 300, 600, 'A sample listing for a tucked-away courtyard café with filter coffee and long afternoons.', 'photo-1495474472287-4d71bcdd2085', { featured: true }),
    d('Laptop & Latte Loft (Demo)', 'cafes', 'HSR Layout', 250, 500, 'A sample work-friendly café entry: imagine sockets, steady Wi-Fi and a patient owner.', 'photo-1559592413-7cec4d0cae2b'),
    d('Terrace After Dark (Demo)', 'date-spots', 'Malleshwaram', 800, 1800, 'A sample rooftop-style date spot with warm lights and an unhurried menu.', 'photo-1529634806980-85c3dd6d34ac', { featured: true }),
    d('Lakeside Sundowner Point (Demo)', 'date-spots', 'Jayanagar', 100, 400, 'A sample entry for a simple evening walk and sunset, no reservation needed.', 'photo-1501785888041-af3ef285b470'),
    d('Banyan Walk Trail (Demo)', 'nature', 'Kanakapura Road', 0, 300, 'A sample nature escape: early morning shade, birdsong and a short trail.', 'photo-1441974231531-c6227db76b6e', { featured: true }),
    d('Misty Hill Morning (Demo)', 'weekend-escapes', 'Nandi Hills', 500, 1500, 'A sample sunrise getaway for people who can wake up before the city does.', 'photo-1506905925346-21bda4d32df4', { sponsored: true }),
    d('Old Lane Colour Walk (Demo)', 'photography', 'Basavanagudi', 0, 200, 'A sample photography route of old doorways, flower stalls and shuttered shopfronts.', 'photo-1470071459604-3b5ec3a7fe05'),
    d('Pottery Evening Studio (Demo)', 'experiences', 'Koramangala', 900, 2000, 'A sample hands-on workshop listing: an evening of clay, no experience needed.', 'photo-1565193566173-7a0ee3dbe261', { featured: true }),
    d('Sunrise Cycle Loop (Demo)', 'experiences', 'Whitefield', 200, 700, 'A sample group-ride entry for cool early mornings on quieter roads.', 'photo-1541625602330-2277a4c46182')
  ];

  // ---- Supabase client (only when config.js has your URL + anon key) ----
  const cfg = window.HB_CONFIG || {};
  const sb = (cfg.supabaseUrl && cfg.supabaseAnonKey && window.supabase)
    ? window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey) : null;
  if (cfg.supabaseUrl && !sb) console.warn('Supabase keys set but supabase-js failed to load: running on localStorage.');
  const toRow = p => ({ ...(p.id ? { id: p.id } : {}), name: p.name, category: p.category, area: p.area, budget_min: p.budgetMin, budget_max: p.budgetMax,
    description: p.description, address: p.address || '', hours: p.hours || '', image: p.image || '', featured: !!p.featured, sponsored: !!p.sponsored, demo: !!p.demo });
  const fromRow = r => ({ id: r.id, name: r.name, category: r.category, area: r.area, budgetMin: r.budget_min, budgetMax: r.budget_max,
    description: r.description, address: r.address, hours: r.hours, image: r.image, featured: r.featured, sponsored: r.sponsored, demo: r.demo });
  const must = ({ data, error }) => { if (error) throw new Error(error.message); return data; };

  async function sha(text) {
    if (window.crypto?.subtle) {
      const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
      return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
    }
    return btoa(unescape(encodeURIComponent(text)));
  }

  return {
    esc, read, write, wait, uid, usingSupabase: !!sb,
    // ---- Places ----
    async listPlaces() {
      if (sb) return must(await sb.from('places').select('*').order('created_at', { ascending: false })).map(fromRow);
      await wait(450);
      let p = read(K.places, null);
      if (!p) { p = SEED_PLACES; write(K.places, p); }
      return p;
    },
    async savePlace(place) {
      if (sb) { must(place.id ? await sb.from('places').upsert(toRow(place)) : await sb.from('places').insert(toRow(place))); return; }
      const all = read(K.places, []);
      const i = all.findIndex(x => x.id === place.id);
      if (i >= 0) all[i] = place; else all.unshift({ ...place, id: uid() });
      write(K.places, all);
    },
    async deletePlace(id) {
      if (sb) { must(await sb.from('places').delete().eq('id', id)); return; }
      write(K.places, read(K.places, []).filter(p => p.id !== id));
    },
    async replacePlaces(list) {
      if (sb) { must(await sb.from('places').delete().neq('id', '')); if (list.length) must(await sb.from('places').insert(list.map(toRow))); return; }
      write(K.places, list);
    },
    // ---- Categories ----
    async listCategories() {
      if (sb) return must(await sb.from('categories').select('*').order('sort')).map(({ id, name, image }) => ({ id, name, image }));
      let c = read(K.cats, null);
      if (!c) { c = SEED_CATS; write(K.cats, c); }
      return c;
    },
    async saveCategories(list) {
      if (sb) {
        const keep = list.map(c => c.id);
        const old = must(await sb.from('categories').select('id')).map(r => r.id).filter(id => !keep.includes(id));
        if (list.length) must(await sb.from('categories').upsert(list.map((c, i) => ({ id: c.id, name: c.name, image: c.image || '', sort: i }))));
        if (old.length) must(await sb.from('categories').delete().in('id', old));
        return;
      }
      write(K.cats, list);
    },
    // ---- Favorites (always per browser) ----
    getFavs: () => read(K.favs, []),
    toggleFav(id) {
      const f = read(K.favs, []);
      const next = f.includes(id) ? f.filter(x => x !== id) : [...f, id];
      write(K.favs, next);
      return next.includes(id);
    },
    // ---- Newsletter / contact ----
    async addSubscriber(email) {
      if (sb) { const { error } = await sb.from('subscribers').insert({ email }); if (error?.code === '23505') return false; if (error) throw new Error(error.message); return true; }
      const s = read(K.subs, []);
      if (s.some(x => x.email === email)) return false;
      s.push({ email, date: new Date().toISOString() }); write(K.subs, s); return true;
    },
    async listSubscribers() { return sb ? must(await sb.from('subscribers').select('id')) : read(K.subs, []); },
    async addMessage(m) {
      if (sb) { must(await sb.from('messages').insert({ name: m.name, email: m.email, message: m.message })); return; }
      const a = read(K.msgs, []); a.push({ ...m, date: new Date().toISOString() }); write(K.msgs, a);
    },
    async listMessages() { return sb ? must(await sb.from('messages').select('id')) : read(K.msgs, []); },
    // ---- Supabase Auth (real login; access is enforced by row-level security in the database) ----
    async signIn(email, password) { const { error } = await sb.auth.signInWithPassword({ email, password }); return error ? error.message : null; },
    async isAdminSession() {
      const { data: { session } } = await sb.auth.getSession();
      if (!session) return false;
      const { data } = await sb.from('admins').select('user_id').eq('user_id', session.user.id).maybeSingle();
      return !!data;
    },
    // ---- Local prototype gate (NOT secure: anyone can clear localStorage) ----
    hasPass: () => !!localStorage.getItem(K.pass),
    async setPass(p) { localStorage.setItem(K.pass, await sha(p)); sessionStorage.setItem(K.sess, '1'); },
    async login(p) { if ((await sha(p)) === localStorage.getItem(K.pass)) { sessionStorage.setItem(K.sess, '1'); return true; } return false; },
    isLoggedIn: () => sessionStorage.getItem(K.sess) === '1',
    async logout() { if (sb) await sb.auth.signOut(); sessionStorage.removeItem(K.sess); },
    resetAdmin() { localStorage.removeItem(K.pass); sessionStorage.removeItem(K.sess); },
    budgetLabel: p => p.budgetMax === 0 ? 'Free' : `₹${p.budgetMin}–₹${p.budgetMax} (estimate)`,
    mapsLink: p => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(`${p.name} ${p.address || p.area} Bengaluru`)
  };
})();
