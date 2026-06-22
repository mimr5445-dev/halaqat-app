(function () {
  'use strict';

  var DB = window.HalaqatDB;

  // ---------- helpers ----------
  function $(sel, root) { return (root || document).querySelector(sel); }
  function uid(p) { return (p || 'id') + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8); }
  function esc(s) {
    if (s === null || s === undefined) { return ''; }
    return String(s).replace(/[&<>"']/g, function (c) {
      if (c === '&') { return '&amp;'; }
      if (c === '<') { return '&lt;'; }
      if (c === '>') { return '&gt;'; }
      if (c === '"') { return '&quot;'; }
      return '&#39;';
    });
  }
  function attr(s) { return esc(s); }

  var state = { view: 'home', portalId: null, search: '', sort: 'number', portals: [], episodes: [] };

  // ---------- theme ----------
  function applyTheme(t) {
    document.documentElement.setAttribute('data-theme', t);
    try { localStorage.setItem('halaqat-theme', t); } catch (e) { /* ignore */ }
    var b = $('#btnTheme');
    if (b) { b.textContent = (t === 'dark') ? '\u2600\uFE0F' : '\uD83C\uDF19'; }
  }
  function toggleTheme() {
    var cur = document.documentElement.getAttribute('data-theme') || 'dark';
    applyTheme(cur === 'dark' ? 'light' : 'dark');
  }

  // ---------- toast ----------
  function toast(msg, type) {
    var root = $('#toastRoot');
    if (!root) { return; }
    var t = document.createElement('div');
    t.className = 'toast ' + (type || 'info');
    t.textContent = msg;
    root.appendChild(t);
    requestAnimationFrame(function () { t.classList.add('show'); });
    setTimeout(function () {
      t.classList.remove('show');
      setTimeout(function () { t.remove(); }, 300);
    }, 2600);
  }

  // ---------- modal ----------
  function openModal(html) {
    var root = $('#modalRoot');
    root.innerHTML = '<div class="overlay"><div class="modal" role="dialog" aria-modal="true">' + html + '</div></div>';
    var ov = root.querySelector('.overlay');
    ov.addEventListener('mousedown', function (e) { if (e.target === ov) { closeModal(); } });
    document.addEventListener('keydown', escClose);
    var first = root.querySelector('input, textarea, button');
    if (first && first.tagName !== 'BUTTON') { try { first.focus(); } catch (e) {} }
  }
  function closeModal() {
    var root = $('#modalRoot');
    if (root) { root.innerHTML = ''; }
    document.removeEventListener('keydown', escClose);
  }
  function escClose(e) { if (e.key === 'Escape') { closeModal(); } }
  function confirmDialog(message) {
    return new Promise(function (res) {
      openModal('<h3 class="modal-title">\u062a\u0623\u0643\u064a\u062f</h3><p class="modal-msg">' + esc(message) + '</p><div class="modal-actions"><button class="btn ghost" id="c-no">\u0625\u0644\u063a\u0627\u0621</button><button class="btn danger" id="c-yes">\u062d\u0630\u0641</button></div>');
      $('#c-no').addEventListener('click', function () { closeModal(); res(false); });
      $('#c-yes').addEventListener('click', function () { closeModal(); res(true); });
    });
  }

  // ---------- images ----------
  function readImage(file) {
    return new Promise(function (res, rej) {
      var r = new FileReader();
      r.onload = function () { res(r.result); };
      r.onerror = function () { rej(r.error); };
      r.readAsDataURL(file);
    });
  }
  function loadImg(src) {
    return new Promise(function (res, rej) {
      var i = new Image();
      i.onload = function () { res(i); };
      i.onerror = rej;
      i.src = src;
    });
  }
  function processImage(file) {
    return readImage(file).then(function (dataUrl) {
      return loadImg(dataUrl).then(function (img) {
        var max = 1600;
        var w = img.width, h = img.height;
        if (w <= max && h <= max && file.size < 700 * 1024) { return dataUrl; }
        var scale = Math.min(1, max / Math.max(w, h));
        var nw = Math.round(w * scale), nh = Math.round(h * scale);
        var c = document.createElement('canvas');
        c.width = nw; c.height = nh;
        c.getContext('2d').drawImage(img, 0, 0, nw, nh);
        return c.toDataURL('image/jpeg', 0.85);
      }).catch(function () { return dataUrl; });
    });
  }

  // ---------- data ----------
  function findPortal(id) { return state.portals.filter(function (p) { return p.id === id; })[0]; }
  function findEpisode(id) { return state.episodes.filter(function (e) { return e.id === id; })[0]; }
  function loadEpisodes(pid) {
    return DB.byIndex('episodes', 'portalId', pid).then(function (eps) { state.episodes = eps; return eps; });
  }

  // ---------- render: home ----------
  function renderHome() {
    state.view = 'home';
    state.portalId = null;
    updateFab();
    var app = $('#app');
    return DB.all('portals').then(function (portals) {
      state.portals = portals;
      var jobs = portals.map(function (p) {
        return DB.countIndex('episodes', 'portalId', p.id).then(function (n) { return { id: p.id, n: n }; });
      });
      return Promise.all(jobs);
    }).then(function (pairs) {
      var counts = {};
      pairs.forEach(function (pair) { counts[pair.id] = pair.n; });
      var q = state.search.trim().toLowerCase();
      var list = state.portals.slice().sort(function (a, b) { return (a.createdAt || 0) - (b.createdAt || 0); });
      if (q) {
        list = list.filter(function (p) {
          return (p.name || '').toLowerCase().indexOf(q) >= 0 || (p.note || '').toLowerCase().indexOf(q) >= 0;
        });
      }
      var html = '<div class="page-head"><h1>\u0627\u0644\u0628\u0648\u0627\u0628\u0627\u062a</h1><p class="muted">\u0633\u0644\u0627\u0633\u0644 \u0627\u0644\u062d\u0644\u0642\u0627\u062a \u0627\u0644\u062e\u0627\u0635\u0629 \u0628\u0643</p></div>';
      if (state.portals.length === 0) {
        html += emptyState('\uD83D\uDCED', '\u0644\u0627 \u062a\u0648\u062c\u062f \u0628\u0648\u0627\u0628\u0627\u062a \u0628\u0639\u062f', '\u0623\u0646\u0634\u0626 \u0623\u0648\u0644 \u0628\u0648\u0627\u0628\u0629 (\u0633\u0644\u0633\u0644\u0629) \u062b\u0645 \u0623\u0636\u0641 \u062d\u0644\u0642\u0627\u062a\u0647\u0627.', '\u0625\u0646\u0634\u0627\u0621 \u0628\u0648\u0627\u0628\u0629', 'new-portal');
      } else if (list.length === 0) {
        html += emptyState('\uD83D\uDD0D', '\u0644\u0627 \u0646\u062a\u0627\u0626\u062c', '\u0644\u0627 \u062a\u0648\u062c\u062f \u0628\u0648\u0627\u0628\u0629 \u062a\u0637\u0627\u0628\u0642 \u0628\u062d\u062b\u0643.', '', '');
      } else {
        html += '<div class="grid portals">' + list.map(function (p) { return portalCard(p, counts[p.id] || 0); }).join('') + '</div>';
      }
      app.innerHTML = html;
    });
  }

  function portalCard(p, count) {
    var color = p.color || '#6d5efc';
    return '' +
      '<div class="card portal-card" data-action="open-portal" data-id="' + esc(p.id) + '">' +
        '<div class="portal-top" style="background:' + esc(color) + '"><span class="portal-emoji">\uD83D\uDCC2</span></div>' +
        '<div class="card-tools">' +
          '<button class="icon-btn sm" data-action="edit-portal" data-id="' + esc(p.id) + '" title="\u062a\u0639\u062f\u064a\u0644">\u270F\uFE0F</button>' +
          '<button class="icon-btn sm" data-action="del-portal" data-id="' + esc(p.id) + '" title="\u062d\u0630\u0641">\uD83D\uDDD1\uFE0F</button>' +
        '</div>' +
        '<div class="card-body">' +
          '<h3 class="card-title">' + esc(p.name) + '</h3>' +
          (p.note ? '<p class="card-note">' + esc(p.note) + '</p>' : '') +
          '<div class="card-meta"><span class="pill">' + count + ' \u062d\u0644\u0642\u0629</span></div>' +
        '</div>' +
      '</div>';
  }

  // ---------- render: portal ----------
  function renderPortal() {
    state.view = 'portal';
    updateFab();
    var app = $('#app');
    var portal = findPortal(state.portalId);
    if (!portal) { goHome(); return; }
    var q = state.search.trim().toLowerCase();
    var eps = sortEpisodes(state.episodes.slice(), state.sort);
    if (q) {
      eps = eps.filter(function (e) {
        return (e.name || '').toLowerCase().indexOf(q) >= 0 ||
          String(e.number || '').toLowerCase().indexOf(q) >= 0 ||
          (e.note || '').toLowerCase().indexOf(q) >= 0;
      });
    }
    var html = '' +
      '<div class="portal-head">' +
        '<button class="btn ghost back" data-action="home">\u2192 \u0631\u062c\u0648\u0639</button>' +
        '<div class="portal-title"><h1>' + esc(portal.name) + '</h1>' +
          (portal.note ? '<p class="muted">' + esc(portal.note) + '</p>' : '') +
        '</div>' +
        '<div class="sort"><label>\u062a\u0631\u062a\u064a\u0628:</label>' + sortSelect(state.sort) + '</div>' +
      '</div>';
    if (state.episodes.length === 0) {
      html += emptyState('\uD83C\uDFAC', '\u0644\u0627 \u062a\u0648\u062c\u062f \u062d\u0644\u0642\u0627\u062a', '\u0623\u0636\u0641 \u0623\u0648\u0644 \u062d\u0644\u0642\u0629 \u0641\u064a \u0647\u0630\u0647 \u0627\u0644\u0628\u0648\u0627\u0628\u0629.', '\u0625\u0636\u0627\u0641\u0629 \u062d\u0644\u0642\u0629', 'new-ep');
    } else if (eps.length === 0) {
      html += emptyState('\uD83D\uDD0D', '\u0644\u0627 \u0646\u062a\u0627\u0626\u062c', '\u0644\u0627 \u062a\u0648\u062c\u062f \u062d\u0644\u0642\u0629 \u062a\u0637\u0627\u0628\u0642 \u0628\u062d\u062b\u0643.', '', '');
    } else {
      html += '<div class="grid episodes">' + eps.map(episodeCard).join('') + '</div>';
    }
    app.innerHTML = html;
    var sel = $('#sortSel');
    if (sel) { sel.addEventListener('change', function (e) { state.sort = e.target.value; renderPortal(); }); }
  }

  function sortSelect(cur) {
    var opts = [['number', '\u062d\u0633\u0628 \u0627\u0644\u0631\u0642\u0645'], ['number-desc', '\u0627\u0644\u0631\u0642\u0645 \u062a\u0646\u0627\u0632\u0644\u064a'], ['name', '\u0627\u0644\u0627\u0633\u0645'], ['new', '\u0627\u0644\u0623\u062d\u062f\u062b']];
    var inner = opts.map(function (o) {
      return '<option value="' + o[0] + '"' + (o[0] === cur ? ' selected' : '') + '>' + o[1] + '</option>';
    }).join('');
    return '<select id="sortSel">' + inner + '</select>';
  }

  function sortEpisodes(arr, mode) {
    var a = arr.slice();
    function numOf(e) {
      var n = parseFloat(String(e.number == null ? '' : e.number).replace(/[^0-9.\-]/g, ''));
      return isNaN(n) ? Number.POSITIVE_INFINITY : n;
    }
    if (mode === 'number') { a.sort(function (x, y) { return numOf(x) - numOf(y); }); }
    else if (mode === 'number-desc') { a.sort(function (x, y) { return numOf(y) - numOf(x); }); }
    else if (mode === 'name') { a.sort(function (x, y) { return String(x.name || '').localeCompare(String(y.name || ''), 'ar'); }); }
    else { a.sort(function (x, y) { return (y.createdAt || 0) - (x.createdAt || 0); }); }
    return a;
  }

  function episodeCard(ep) {
    var thumb = ep.image ?
      '<img class="ep-thumb" loading="lazy" src="' + ep.image + '" alt="" data-action="zoom" data-id="' + esc(ep.id) + '">' :
      '<div class="ep-thumb ph" data-action="edit-ep" data-id="' + esc(ep.id) + '"><span>\uFF0B \u0635\u0648\u0631\u0629</span></div>';
    var num = ep.number ? '<span class="num">' + esc(ep.number) + '</span>' : '';
    var link = ep.link ?
      '<a class="btn small link" href="' + attr(ep.link) + '" target="_blank" rel="noopener noreferrer">\uD83D\uDD17 \u0641\u062a\u062d \u0627\u0644\u0631\u0627\u0628\u0637</a>' :
      '<button class="btn small ghost" disabled>\u0644\u0627 \u064a\u0648\u062c\u062f \u0631\u0627\u0628\u0637</button>';
    var note = ep.note ? '<p class="ep-note">' + esc(ep.note) + '</p>' : '';
    return '' +
      '<div class="card ep-card">' +
        '<div class="ep-thumb-wrap">' + thumb + num + '</div>' +
        '<div class="card-body">' +
          '<h3 class="card-title">' + esc(ep.name) + '</h3>' +
          note +
          '<div class="ep-actions">' +
            link +
            '<button class="icon-btn sm" data-action="edit-ep" data-id="' + esc(ep.id) + '" title="\u062a\u0639\u062f\u064a\u0644">\u270F\uFE0F</button>' +
            '<button class="icon-btn sm" data-action="del-ep" data-id="' + esc(ep.id) + '" title="\u062d\u0630\u0641">\uD83D\uDDD1\uFE0F</button>' +
          '</div>' +
        '</div>' +
      '</div>';
  }

  function emptyState(emoji, title, sub, btnText, action) {
    var btn = btnText ? '<button class="btn primary" data-action="' + action + '">' + esc(btnText) + '</button>' : '';
    return '<div class="empty"><div class="empty-emoji">' + emoji + '</div><h2>' + esc(title) + '</h2><p class="muted">' + esc(sub) + '</p>' + btn + '</div>';
  }

  // ---------- forms ----------
  function portalForm(p) {
    var editing = !!p;
    var colors = ['#6d5efc', '#f0567a', '#1fb6a6', '#f2a33c', '#3aa0ff', '#9b59f6'];
    var curColor = editing ? (p.color || colors[0]) : colors[0];
    var swatches = colors.map(function (c) {
      return '<button type="button" class="swatch' + (c === curColor ? ' sel' : '') + '" data-color="' + c + '" style="background:' + c + '"></button>';
    }).join('');
    var html = '' +
      '<h3 class="modal-title">' + (editing ? '\u062a\u0639\u062f\u064a\u0644 \u0627\u0644\u0628\u0648\u0627\u0628\u0629' : '\u0628\u0648\u0627\u0628\u0629 \u062c\u062f\u064a\u062f\u0629') + '</h3>' +
      '<div class="form">' +
        '<label>\u0627\u0633\u0645 \u0627\u0644\u0628\u0648\u0627\u0628\u0629</label>' +
        '<input id="p-name" type="text" value="' + attr(editing ? p.name : '') + '" placeholder="\u0645\u062b\u0627\u0644: \u0633\u0644\u0633\u0644\u0629 \u0627\u0644\u062d\u0644\u0648\u064a\u0627\u062a">' +
        '<label>\u0645\u0644\u0627\u062d\u0638\u0629</label>' +
        '<textarea id="p-note" rows="2" placeholder="\u0648\u0635\u0641 \u0645\u062e\u062a\u0635\u0631...">' + esc(editing ? (p.note || '') : '') + '</textarea>' +
        '<label>\u0627\u0644\u0644\u0648\u0646</label>' +
        '<div class="swatches" id="p-swatches">' + swatches + '</div>' +
      '</div>' +
      '<div class="modal-actions"><button class="btn ghost" id="p-cancel">\u0625\u0644\u063a\u0627\u0621</button><button class="btn primary" id="p-save">\u062d\u0641\u0638</button></div>';
    openModal(html);
    var chosen = curColor;
    var sw = $('#p-swatches');
    sw.addEventListener('click', function (e) {
      var b = e.target.closest('[data-color]');
      if (!b) { return; }
      chosen = b.getAttribute('data-color');
      Array.prototype.forEach.call(sw.children, function (ch) { ch.classList.remove('sel'); });
      b.classList.add('sel');
    });
    $('#p-cancel').addEventListener('click', closeModal);
    $('#p-save').addEventListener('click', function () {
      var name = $('#p-name').value.trim();
      if (!name) { toast('\u0627\u0643\u062a\u0628 \u0627\u0633\u0645 \u0627\u0644\u0628\u0648\u0627\u0628\u0629', 'error'); return; }
      var note = $('#p-note').value.trim();
      var obj;
      if (editing) {
        obj = p;
        obj.name = name; obj.note = note; obj.color = chosen; obj.updatedAt = Date.now();
      } else {
        obj = { id: uid('p'), name: name, note: note, color: chosen, createdAt: Date.now(), updatedAt: Date.now() };
      }
      DB.put('portals', obj).then(function () {
        closeModal();
        toast(editing ? '\u062a\u0645 \u062a\u062d\u062f\u064a\u062b \u0627\u0644\u0628\u0648\u0627\u0628\u0629' : '\u062a\u0645\u062a \u0625\u0636\u0627\u0641\u0629 \u0627\u0644\u0628\u0648\u0627\u0628\u0629', 'success');
        renderHome();
      });
    });
  }

  function episodeForm(ep) {
    var editing = !!ep;
    var pid = editing ? ep.portalId : state.portalId;
    var current = editing ? (ep.image || '') : '';
    var html = '' +
      '<h3 class="modal-title">' + (editing ? '\u062a\u0639\u062f\u064a\u0644 \u0627\u0644\u062d\u0644\u0642\u0629' : '\u062d\u0644\u0642\u0629 \u062c\u062f\u064a\u062f\u0629') + '</h3>' +
      '<div class="form">' +
        '<label>\u0627\u0633\u0645 \u0627\u0644\u062d\u0644\u0642\u0629</label>' +
        '<input id="f-name" type="text" value="' + attr(editing ? ep.name : '') + '" placeholder="\u0645\u062b\u0627\u0644: \u062d\u0644\u0642\u0629 \u0627\u0644\u0645\u0642\u062f\u0645\u0629">' +
        '<label>\u0627\u0644\u0631\u0642\u0645</label>' +
        '<input id="f-number" type="text" inputmode="numeric" value="' + attr(editing ? (ep.number || '') : '') + '" placeholder="\u0645\u062b\u0627\u0644: 12">' +
        '<label>\u0627\u0644\u0631\u0627\u0628\u0637</label>' +
        '<input id="f-link" type="url" value="' + attr(editing ? (ep.link || '') : '') + '" placeholder="https://...">' +
        '<label>\u0627\u0644\u0635\u0648\u0631\u0629 \u0627\u0644\u062a\u0648\u0636\u064a\u062d\u064a\u0629</label>' +
        '<div class="img-field">' +
          '<div class="img-prev" id="f-prev">' + (current ? '<img src="' + current + '">' : '<span>\u0644\u0627 \u062a\u0648\u062c\u062f \u0635\u0648\u0631\u0629</span>') + '</div>' +
          '<div class="img-btns"><button type="button" class="btn small" id="f-pick">\u0627\u062e\u062a\u064a\u0627\u0631 \u0635\u0648\u0631\u0629</button><button type="button" class="btn small ghost" id="f-clear">\u0625\u0632\u0627\u0644\u0629</button></div>' +
          '<input id="f-file" type="file" accept="image/*" hidden>' +
        '</div>' +
        '<label>\u0645\u0644\u0627\u062d\u0638\u0629</label>' +
        '<textarea id="f-note" rows="3" placeholder="\u0645\u0644\u0627\u062d\u0638\u062a\u0643...">' + esc(editing ? (ep.note || '') : '') + '</textarea>' +
      '</div>' +
      '<div class="modal-actions"><button class="btn ghost" id="f-cancel">\u0625\u0644\u063a\u0627\u0621</button><button class="btn primary" id="f-save">\u062d\u0641\u0638</button></div>';
    openModal(html);
    function setPrev() {
      var prev = $('#f-prev');
      if (current) { prev.innerHTML = '<img src="' + current + '">'; }
      else { prev.innerHTML = '<span>\u0644\u0627 \u062a\u0648\u062c\u062f \u0635\u0648\u0631\u0629</span>'; }
    }
    $('#f-pick').addEventListener('click', function () { $('#f-file').click(); });
    $('#f-clear').addEventListener('click', function () { current = ''; setPrev(); });
    $('#f-file').addEventListener('change', function (e) {
      var file = e.target.files && e.target.files[0];
      if (!file) { return; }
      processImage(file).then(function (data) { current = data; setPrev(); })
        .catch(function () { toast('\u062a\u0639\u0630\u0651\u0631 \u0642\u0631\u0627\u0621\u0629 \u0627\u0644\u0635\u0648\u0631\u0629', 'error'); });
    });
    $('#f-cancel').addEventListener('click', closeModal);
    $('#f-save').addEventListener('click', function () {
      var name = $('#f-name').value.trim();
      if (!name) { toast('\u0627\u0643\u062a\u0628 \u0627\u0633\u0645 \u0627\u0644\u062d\u0644\u0642\u0629', 'error'); return; }
      var obj;
      if (editing) {
        obj = ep;
        obj.name = name;
        obj.number = $('#f-number').value.trim();
        obj.link = $('#f-link').value.trim();
        obj.note = $('#f-note').value.trim();
        obj.image = current || '';
        obj.updatedAt = Date.now();
      } else {
        obj = {
          id: uid('e'),
          portalId: pid,
          name: name,
          number: $('#f-number').value.trim(),
          link: $('#f-link').value.trim(),
          note: $('#f-note').value.trim(),
          image: current || '',
          createdAt: Date.now(),
          updatedAt: Date.now()
        };
      }
      DB.put('episodes', obj).then(function () {
        closeModal();
        toast(editing ? '\u062a\u0645 \u062a\u062d\u062f\u064a\u062b \u0627\u0644\u062d\u0644\u0642\u0629' : '\u062a\u0645\u062a \u0625\u0636\u0627\u0641\u0629 \u0627\u0644\u062d\u0644\u0642\u0629', 'success');
        return loadEpisodes(pid);
      }).then(function () { renderPortal(); });
    });
  }

  // ---------- actions ----------
  function openPortal(id) {
    state.portalId = id;
    state.search = '';
    var si = $('#globalSearch'); if (si) { si.value = ''; }
    loadEpisodes(id).then(function () { renderPortal(); window.scrollTo(0, 0); });
  }
  function goHome() {
    state.search = '';
    var si = $('#globalSearch'); if (si) { si.value = ''; }
    renderHome();
  }
  function removePortal(id) {
    var p = findPortal(id);
    confirmDialog('\u062d\u0630\u0641 \u0627\u0644\u0628\u0648\u0627\u0628\u0629 "' + (p ? p.name : '') + '" \u0648\u0643\u0644 \u062d\u0644\u0642\u0627\u062a\u0647\u0627\u061f').then(function (ok) {
      if (!ok) { return; }
      DB.byIndex('episodes', 'portalId', id).then(function (eps) {
        var chain = Promise.resolve();
        eps.forEach(function (e) { chain = chain.then(function () { return DB.del('episodes', e.id); }); });
        return chain;
      }).then(function () { return DB.del('portals', id); })
        .then(function () { toast('\u062a\u0645 \u062d\u0630\u0641 \u0627\u0644\u0628\u0648\u0627\u0628\u0629', 'success'); renderHome(); });
    });
  }
  function removeEpisode(id) {
    var ep = findEpisode(id);
    confirmDialog('\u062d\u0630\u0641 \u0627\u0644\u062d\u0644\u0642\u0629 "' + (ep ? ep.name : '') + '"\u061f').then(function (ok) {
      if (!ok) { return; }
      DB.del('episodes', id).then(function () {
        toast('\u062a\u0645 \u062d\u0630\u0641 \u0627\u0644\u062d\u0644\u0642\u0629', 'success');
        return loadEpisodes(state.portalId);
      }).then(function () { renderPortal(); });
    });
  }
  function openLightbox(src) {
    var lb = $('#lightbox');
    $('#lbImg').src = src;
    lb.classList.remove('hidden');
  }
  function closeLightbox() {
    var lb = $('#lightbox');
    lb.classList.add('hidden');
    $('#lbImg').src = '';
  }

  // ---------- backup ----------
  function backupMenu() {
    var html = '' +
      '<h3 class="modal-title">\u0627\u0644\u0646\u0633\u062e \u0627\u0644\u0627\u062d\u062a\u064a\u0627\u0637\u064a</h3>' +
      '<p class="modal-msg">\u0628\u064a\u0627\u0646\u0627\u062a\u0643 \u0645\u062d\u0641\u0648\u0638\u0629 \u062f\u0627\u062e\u0644 \u0647\u0630\u0627 \u0627\u0644\u0645\u062a\u0635\u0641\u062d. \u0635\u062f\u0651\u0631 \u0646\u0633\u062e\u0629 \u0644\u062d\u0641\u0638\u0647\u0627 \u0623\u0648 \u0646\u0642\u0644\u0647\u0627 \u0644\u062c\u0647\u0627\u0632 \u0622\u062e\u0631.</p>' +
      '<div class="form">' +
        '<button class="btn primary" id="b-export">\u2B07\uFE0F \u062a\u0635\u062f\u064a\u0631 \u0646\u0633\u062e\u0629 \u0627\u062d\u062a\u064a\u0627\u0637\u064a\u0629</button>' +
        '<button class="btn" id="b-import">\u2B06\uFE0F \u0627\u0633\u062a\u064a\u0631\u0627\u062f \u0646\u0633\u062e\u0629</button>' +
        '<input id="b-file" type="file" accept="application/json,.json" hidden>' +
      '</div>' +
      '<div class="modal-actions"><button class="btn ghost" id="b-close">\u0625\u063a\u0644\u0627\u0642</button></div>';
    openModal(html);
    $('#b-close').addEventListener('click', closeModal);
    $('#b-export').addEventListener('click', exportBackup);
    $('#b-import').addEventListener('click', function () { $('#b-file').click(); });
    $('#b-file').addEventListener('change', function (e) {
      var f = e.target.files && e.target.files[0];
      if (f) { importBackup(f); }
    });
  }
  function exportBackup() {
    Promise.all([DB.all('portals'), DB.all('episodes')]).then(function (resArr) {
      var data = { app: 'halaqat-catalog', version: 1, exportedAt: new Date().toISOString(), portals: resArr[0], episodes: resArr[1] };
      var blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = 'halaqat-backup-' + new Date().toISOString().slice(0, 10) + '.json';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
      toast('\u062a\u0645 \u062a\u0635\u062f\u064a\u0631 \u0627\u0644\u0646\u0633\u062e\u0629', 'success');
    });
  }
  function importBackup(file) {
    file.text().then(function (text) {
      var data = JSON.parse(text);
      if (!data || !Array.isArray(data.portals) || !Array.isArray(data.episodes)) { throw new Error('bad'); }
      var chain = Promise.resolve();
      data.portals.forEach(function (p) { chain = chain.then(function () { return DB.put('portals', p); }); });
      data.episodes.forEach(function (ep) { chain = chain.then(function () { return DB.put('episodes', ep); }); });
      return chain;
    }).then(function () {
      closeModal();
      toast('\u062a\u0645 \u0627\u0644\u0627\u0633\u062a\u064a\u0631\u0627\u062f \u0628\u0646\u062c\u0627\u062d', 'success');
      goHome();
    }).catch(function () { toast('\u0645\u0644\u0641 \u063a\u064a\u0631 \u0635\u0627\u0644\u062d', 'error'); });
  }

  // ---------- click delegation ----------
  function onAppClick(e) {
    var t = e.target.closest('[data-action]');
    if (!t) { return; }
    var action = t.getAttribute('data-action');
    var id = t.getAttribute('data-id');
    if (action === 'open-portal') { openPortal(id); }
    else if (action === 'edit-portal') { portalForm(findPortal(id)); }
    else if (action === 'del-portal') { removePortal(id); }
    else if (action === 'new-portal') { portalForm(null); }
    else if (action === 'home') { goHome(); }
    else if (action === 'new-ep') { episodeForm(null); }
    else if (action === 'edit-ep') { episodeForm(findEpisode(id)); }
    else if (action === 'del-ep') { removeEpisode(id); }
    else if (action === 'zoom') { var ep = findEpisode(id); if (ep && ep.image) { openLightbox(ep.image); } }
  }

  function onSearch(e) {
    state.search = e.target.value || '';
    if (state.view === 'home') { renderHome(); }
    else { renderPortal(); }
  }

  function updateFab() {
    var fab = $('#fab');
    if (fab) { fab.title = (state.view === 'home') ? '\u0625\u0636\u0627\u0641\u0629 \u0628\u0648\u0627\u0628\u0629' : '\u0625\u0636\u0627\u0641\u0629 \u062d\u0644\u0642\u0629'; }
  }

  // ---------- init ----------
  function init() {
    var initial = 'dark';
    try { initial = localStorage.getItem('halaqat-theme') || 'dark'; } catch (e) { initial = 'dark'; }
    applyTheme(initial);
    var app = $('#app');
    app.addEventListener('click', onAppClick);
    document.querySelector('.brand').addEventListener('click', goHome);
    $('#globalSearch').addEventListener('input', onSearch);
    $('#btnTheme').addEventListener('click', toggleTheme);
    $('#btnBackup').addEventListener('click', backupMenu);
    $('#fab').addEventListener('click', function () {
      if (state.view === 'home') { portalForm(null); }
      else { episodeForm(null); }
    });
    $('#lightbox').addEventListener('click', closeLightbox);
    if (!window.indexedDB) {
      app.innerHTML = '<div class="empty"><h2>\u0627\u0644\u0645\u062a\u0635\u0641\u062d \u063a\u064a\u0631 \u0645\u062f\u0639\u0648\u0645</h2><p class="muted">\u064a\u0631\u062c\u0649 \u0641\u062a\u062d \u0627\u0644\u062a\u0637\u0628\u064a\u0642 \u0641\u064a \u0645\u062a\u0635\u0641\u062d \u062d\u062f\u064a\u062b.</p></div>';
      return;
    }
    renderHome().catch(function (err) {
      app.innerHTML = '<div class="empty"><h2>\u062a\u0639\u0630\u0651\u0631 \u0641\u062a\u062d \u0642\u0627\u0639\u062f\u0629 \u0627\u0644\u0628\u064a\u0627\u0646\u0627\u062a</h2><p class="muted">' + esc(String((err && err.message) || err)) + '</p></div>';
    });
  }

  if (document.readyState !== 'loading') { init(); }
  else { document.addEventListener('DOMContentLoaded', init); }
})();
