/* admin.js — prototype dashboard. All data access goes through HB (store.js). */
const $ = s => document.querySelector(s), esc = HB.esc;
let places = [], cats = [], counts = { subs: 0, msgs: 0 };
addEventListener('unhandledrejection', e => alert('Something went wrong: ' + (e.reason?.message || e.reason)));

/* ---------- Login (prototype gate, NOT real security) ---------- */
function showLogin() {
  $('#app').hidden = true; $('#login').hidden = false;
  if (HB.usingSupabase) {
    $('#emailWrap').hidden = false; $('#passLabel').textContent = 'Password';
    $('#loginWarn').textContent = 'Sign in with your Supabase admin account. Write access is enforced by the database, not by this page.';
    $('#loginHint').textContent = ''; $('#loginBtn').textContent = 'Sign in';
    return;
  }
  const first = !HB.hasPass();
  $('#loginWarn').innerHTML = '<b>Prototype only, not secure.</b> This passcode lives in your browser and can be bypassed. Connect Supabase (see SETUP-SUPABASE.md) for real authentication.';
  $('#loginHint').textContent = first ? 'First visit: choose a passcode (at least 6 characters).' : 'Enter your passcode.';
  $('#loginBtn').textContent = first ? 'Create passcode' : 'Sign in';
}
$('#loginForm').addEventListener('submit', async e => {
  e.preventDefault();
  const p = $('#pass').value, err = $('#loginErr');
  if (HB.usingSupabase) {
    const bad = await HB.signIn($('#email').value.trim(), p);
    if (bad) { err.textContent = bad; return; }
    if (!(await HB.isAdminSession())) { await HB.logout(); err.textContent = 'This account is signed up but is not an admin. See SETUP-SUPABASE.md, step 5.'; return; }
  } else if (!HB.hasPass()) {
    if (p.length < 6) { err.textContent = 'Use at least 6 characters.'; return; }
    await HB.setPass(p);
  } else if (!(await HB.login(p))) { err.textContent = 'Incorrect passcode.'; return; }
  err.textContent = ''; $('#pass').value = ''; start();
});
$('#logout').onclick = async () => { await HB.logout(); showLogin(); };

/* ---------- Dashboard ---------- */
async function start() {
  $('#login').hidden = true; $('#app').hidden = false;
  await loadAll();
  $('#modeNote').textContent = HB.usingSupabase ? 'Connected to Supabase: changes are live for all visitors.' : 'Prototype mode: data is stored in this browser only. Use Export JSON for backups.';
}
async function loadAll() {
  [places, cats] = await Promise.all([HB.listPlaces(), HB.listCategories()]);
  counts = { subs: (await HB.listSubscribers()).length, msgs: (await HB.listMessages()).length };
  render();
}
const catName = id => cats.find(c => c.id === id)?.name || id;

function render() {
  const stat = (n, l) => `<div class="stat"><b>${n}</b><span>${l}</span></div>`;
  $('#stats').innerHTML = stat(places.length, 'Total places') + stat(places.filter(p => p.featured).length, 'Featured') +
    stat(places.filter(p => p.sponsored).length, 'Sponsored') + stat(cats.length, 'Categories') +
    stat(counts.subs, 'Subscribers') + stat(counts.msgs, 'Messages');
  $('#rows').innerHTML = places.length ? places.map(p => `<tr>
    <td>${esc(p.name)}${p.demo ? ' <small>(demo)</small>' : ''}</td><td>${esc(catName(p.category))}</td><td>${esc(p.area)}</td>
    <td><input type="checkbox" data-tog="featured" data-id="${esc(p.id)}" ${p.featured ? 'checked' : ''} aria-label="Featured"></td>
    <td><input type="checkbox" data-tog="sponsored" data-id="${esc(p.id)}" ${p.sponsored ? 'checked' : ''} aria-label="Sponsored"></td>
    <td><button class="btn ghost sm" data-edit="${esc(p.id)}">Edit</button><button class="btn danger sm" data-del="${esc(p.id)}">Delete</button></td></tr>`).join('')
    : '<tr><td colspan="6">No places yet. Choose "Add new place" to create your first listing.</td></tr>';
  $('#cats').innerHTML = cats.map(c => `<div class="row"><span>${esc(c.name)} <small>(${places.filter(p => p.category === c.id).length} places)</small></span><button class="btn danger sm" data-delcat="${esc(c.id)}">Delete</button></div>`).join('');
  $('#pCat').innerHTML = cats.map(c => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('');
}

document.addEventListener('click', async e => {
  const t = e.target.closest('[data-edit],[data-del],[data-delcat]'); if (!t) return;
  if (t.dataset.edit) openForm(places.find(p => p.id === t.dataset.edit));
  if (t.dataset.del && confirm('Delete this place? This cannot be undone.')) { await HB.deletePlace(t.dataset.del); await reload(); }
  if (t.dataset.delcat) {
    const id = t.dataset.delcat;
    if (places.some(p => p.category === id)) { alert('Move or delete the places in this category first.'); return; }
    if (confirm('Delete this category?')) { await HB.saveCategories(cats.filter(c => c.id !== id)); await reload(); }
  }
});
document.addEventListener('change', async e => {
  const t = e.target.closest('[data-tog]'); if (!t) return;
  const p = places.find(x => x.id === t.dataset.id); p[t.dataset.tog] = t.checked;
  await HB.savePlace(p); await reload();
});
const reload = loadAll;

/* ---------- Place form ---------- */
function openForm(p) {
  $('#pForm').reset(); $('#pErr').textContent = '';
  $('#dTitle').textContent = p ? 'Edit place' : 'Add place';
  $('#pId').value = p?.id || '';
  const v = (id, val) => $(id).value = val ?? '';
  v('#pName', p?.name); v('#pCat', p?.category || cats[0]?.id); v('#pArea', p?.area); v('#pMin', p?.budgetMin ?? 0); v('#pMax', p?.budgetMax ?? 0);
  v('#pDesc', p?.description); v('#pAddr', p?.address); v('#pHours', p?.hours); v('#pImg', p?.image);
  $('#pFeat').checked = !!p?.featured; $('#pSpon').checked = !!p?.sponsored; $('#pDemo').checked = p ? !!p.demo : true;
  $('#dlg').showModal();
}
$('#add').onclick = () => openForm();
$('#pCancel').onclick = () => $('#dlg').close();
$('#pForm').addEventListener('submit', async e => {
  e.preventDefault();
  const g = id => $(id).value.trim(), err = $('#pErr');
  const min = +$('#pMin').value, max = +$('#pMax').value, img = g('#pImg');
  if (!g('#pName') || !g('#pArea') || !g('#pDesc')) { err.textContent = 'Name, area and description are required.'; return; }
  if (max < min) { err.textContent = 'Budget max must be at least the minimum.'; return; }
  if (img && !/^https?:\/\//.test(img)) { err.textContent = 'Image URL must start with http:// or https://'; return; }
  await HB.savePlace({ id: g('#pId') || undefined, name: g('#pName'), category: $('#pCat').value, area: g('#pArea'), budgetMin: min, budgetMax: max,
    description: g('#pDesc'), address: g('#pAddr'), hours: g('#pHours'), image: img, featured: $('#pFeat').checked, sponsored: $('#pSpon').checked, demo: $('#pDemo').checked });
  $('#dlg').close(); await reload();
});

/* ---------- Categories ---------- */
$('#catForm').addEventListener('submit', async e => {
  e.preventDefault();
  const name = $('#catName').value.trim(); if (!name) { $('#catName').focus(); return; }
  const id = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  if (cats.some(c => c.id === id)) { alert('That category already exists.'); return; }
  const image = $('#catImg').value.trim();
  await HB.saveCategories([...cats, { id, name, image: /^https?:\/\//.test(image) ? image : '' }]);
  e.target.reset(); await reload();
});

/* ---------- Export / import (handy when migrating to Supabase) ---------- */
$('#export').onclick = () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify({ places, categories: cats }, null, 2)], { type: 'application/json' }));
  a.download = 'hidden-bengaluru-data.json'; a.click();
};
$('#import').addEventListener('change', async e => {
  try {
    const d = JSON.parse(await e.target.files[0].text());
    if (!Array.isArray(d.places) || !Array.isArray(d.categories)) throw 0;
    if (!confirm('Replace all current places and categories with this file?')) return;
    await HB.replacePlaces([]); await HB.saveCategories(d.categories); await HB.replacePlaces(d.places); await reload();
  } catch (err) { alert('Import failed: ' + (err?.message || 'that file is not a valid Hidden Bengaluru export.')); }
  e.target.value = '';
});

(async () => (HB.usingSupabase ? await HB.isAdminSession() : HB.isLoggedIn()) ? start() : showLogin())();
