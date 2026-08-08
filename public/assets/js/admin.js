(function () {
  'use strict';

  var BRANCH = 'main';
  var PRODUCTS_PATH = 'data/products.json';
  var SITE_PATH = 'data/site.json';
  var LS_TOKEN = 'agrismart_admin_token';
  var LS_OWNER = 'agrismart_admin_owner';
  var LS_REPO = 'agrismart_admin_repo';

  var GREEK_MAP = {
    'α': 'a', 'ά': 'a', 'β': 'v', 'γ': 'g', 'δ': 'd', 'ε': 'e', 'έ': 'e', 'ζ': 'z',
    'η': 'i', 'ή': 'i', 'θ': 'th', 'ι': 'i', 'ί': 'i', 'ϊ': 'i', 'ΐ': 'i', 'κ': 'k',
    'λ': 'l', 'μ': 'm', 'ν': 'n', 'ξ': 'x', 'ο': 'o', 'ό': 'o', 'π': 'p', 'ρ': 'r',
    'σ': 's', 'ς': 's', 'τ': 't', 'υ': 'y', 'ύ': 'y', 'ϋ': 'y', 'ΰ': 'y', 'φ': 'f',
    'χ': 'ch', 'ψ': 'ps', 'ω': 'o', 'ώ': 'o',
  };

  function slugify(text) {
    var lower = String(text).toLowerCase();
    var translit = lower.split('').map(function (ch) { return GREEK_MAP[ch] || ch; }).join('');
    return translit
      .replace(/[^a-z0-9\s-]/g, '')
      .trim()
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-');
  }

  function utf8ToBase64(str) {
    var bytes = new TextEncoder().encode(str);
    var binary = '';
    bytes.forEach(function (b) { binary += String.fromCharCode(b); });
    return btoa(binary);
  }

  function base64ToUtf8(b64) {
    var binary = atob(b64.replace(/\n/g, ''));
    var bytes = Uint8Array.from(binary, function (c) { return c.charCodeAt(0); });
    return new TextDecoder('utf-8').decode(bytes);
  }

  // ---------- state ----------
  var state = {
    token: localStorage.getItem(LS_TOKEN) || '',
    owner: localStorage.getItem(LS_OWNER) || '',
    repo: localStorage.getItem(LS_REPO) || 'Agrismart',
    products: [],
    productsSha: null,
    site: null,
    siteSha: null,
  };

  // ---------- GitHub API ----------
  function apiUrl(path) {
    return 'https://api.github.com/repos/' + state.owner + '/' + state.repo + '/contents/' + path;
  }

  function ghGetFile(path) {
    return fetch(apiUrl(path) + '?ref=' + BRANCH, {
      headers: {
        Authorization: 'Bearer ' + state.token,
        Accept: 'application/vnd.github+json',
      },
    }).then(function (res) {
      if (!res.ok) throw new Error('Αποτυχία ανάγνωσης ' + path + ' (HTTP ' + res.status + ')');
      return res.json();
    }).then(function (data) {
      return { json: JSON.parse(base64ToUtf8(data.content)), sha: data.sha };
    });
  }

  function ghPutJson(path, obj, sha, message) {
    return fetch(apiUrl(path), {
      method: 'PUT',
      headers: {
        Authorization: 'Bearer ' + state.token,
        Accept: 'application/vnd.github+json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        message: message,
        content: utf8ToBase64(JSON.stringify(obj, null, 2)),
        sha: sha || undefined,
        branch: BRANCH,
      }),
    }).then(function (res) {
      if (!res.ok) {
        return res.json().catch(function () { return {}; }).then(function (err) {
          throw new Error((err && err.message) || ('Αποτυχία αποθήκευσης ' + path + ' (HTTP ' + res.status + ')'));
        });
      }
      return res.json();
    }).then(function (data) {
      return data.content.sha;
    });
  }

  function ghPutFileBase64(path, base64Content, message) {
    return fetch(apiUrl(path), {
      method: 'PUT',
      headers: {
        Authorization: 'Bearer ' + state.token,
        Accept: 'application/vnd.github+json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ message: message, content: base64Content, branch: BRANCH }),
    }).then(function (res) {
      if (!res.ok) {
        return res.json().catch(function () { return {}; }).then(function (err) {
          throw new Error((err && err.message) || ('Αποτυχία μεταφόρτωσης εικόνας (HTTP ' + res.status + ')'));
        });
      }
      return res.json();
    });
  }

  // ---------- DOM refs ----------
  var authGate = document.getElementById('authGate');
  var adminApp = document.getElementById('adminApp');
  var tokenInput = document.getElementById('tokenInput');
  var ownerInput = document.getElementById('ownerInput');
  var repoInput = document.getElementById('repoInput');
  var connectBtn = document.getElementById('connectBtn');
  var authError = document.getElementById('authError');
  var logoutBtn = document.getElementById('logoutBtn');
  var statusMsg = document.getElementById('statusMsg');
  var productsList = document.getElementById('productsList');
  var settingsForm = document.getElementById('settingsForm');
  var addProductBtn = document.getElementById('addProductBtn');
  var saveProductsBtn = document.getElementById('saveProductsBtn');
  var saveSettingsBtn = document.getElementById('saveSettingsBtn');
  var rowTemplate = document.getElementById('productRowTemplate');

  function showStatus(text, type) {
    statusMsg.hidden = false;
    statusMsg.textContent = text;
    statusMsg.className = 'admin-status' + (type ? ' is-' + type : '');
  }
  function hideStatus() { statusMsg.hidden = true; }

  // ---------- tabs ----------
  document.querySelectorAll('.admin-tabs .filter-chip').forEach(function (btn) {
    btn.addEventListener('click', function () {
      document.querySelectorAll('.admin-tabs .filter-chip').forEach(function (b) { b.classList.remove('active'); });
      btn.classList.add('active');
      var tab = btn.getAttribute('data-tab');
      document.getElementById('tabProducts').hidden = tab !== 'products';
      document.getElementById('tabSettings').hidden = tab !== 'settings';
    });
  });

  // ---------- auth ----------
  ownerInput.value = state.owner;
  repoInput.value = state.repo;

  connectBtn.addEventListener('click', function () {
    state.token = tokenInput.value.trim();
    state.owner = ownerInput.value.trim();
    state.repo = repoInput.value.trim() || 'Agrismart';
    if (!state.token || !state.owner) {
      authError.textContent = 'Συμπλήρωσε token και GitHub username.';
      return;
    }
    authError.textContent = '';
    connectBtn.disabled = true;
    connectBtn.textContent = 'Σύνδεση...';
    loadAll().then(function () {
      localStorage.setItem(LS_TOKEN, state.token);
      localStorage.setItem(LS_OWNER, state.owner);
      localStorage.setItem(LS_REPO, state.repo);
      authGate.hidden = true;
      adminApp.hidden = false;
    }).catch(function (err) {
      authError.textContent = 'Αποτυχία σύνδεσης: ' + err.message;
    }).finally(function () {
      connectBtn.disabled = false;
      connectBtn.textContent = 'Σύνδεση';
    });
  });

  logoutBtn.addEventListener('click', function () {
    localStorage.removeItem(LS_TOKEN);
    localStorage.removeItem(LS_OWNER);
    location.reload();
  });

  function loadAll() {
    return Promise.all([
      ghGetFile(PRODUCTS_PATH),
      ghGetFile(SITE_PATH),
    ]).then(function (results) {
      state.products = results[0].json;
      state.productsSha = results[0].sha;
      state.site = results[1].json;
      state.siteSha = results[1].sha;
      renderProducts();
      renderSettings();
    });
  }

  // ---------- products ----------
  function categoryOptions(selected) {
    return state.site.categories.map(function (c) {
      return '<option value="' + c.slug + '"' + (c.slug === selected ? ' selected' : '') + '>' + c.name + '</option>';
    }).join('');
  }

  function renderProducts() {
    productsList.innerHTML = '';
    state.products.forEach(function (product, index) {
      var node = rowTemplate.content.firstElementChild.cloneNode(true);
      node.dataset.index = String(index);

      var thumb = node.querySelector('.admin-product-thumb');
      thumb.src = product.images && product.images[0] ? resolvePreviewSrc(product.images[0]) : '';
      thumb.alt = product.name || '';

      node.querySelector('.field-name').value = product.name || '';
      node.querySelector('.field-sku').value = product.sku || '';
      node.querySelector('.field-price').value = product.price === null || product.price === undefined ? '' : product.price;
      node.querySelector('.field-stock').value = product.stock === null || product.stock === undefined ? '' : product.stock;
      node.querySelector('.field-featured').checked = !!product.featured;
      node.querySelector('.field-short-desc').value = product.shortDescription || '';
      node.querySelector('.field-desc').value = Array.isArray(product.description) ? product.description.join('\n') : (product.description || '');

      var catSelect = node.querySelector('.field-category');
      catSelect.innerHTML = categoryOptions(product.category);

      productsList.appendChild(node);
    });
  }

  function resolvePreviewSrc(imagePath) {
    if (/^https?:\/\//.test(imagePath) || /^data:/.test(imagePath)) return imagePath;
    return 'https://raw.githubusercontent.com/' + state.owner + '/' + state.repo + '/' + BRANCH + '/public' + imagePath;
  }

  function readProductFromRow(row) {
    var index = Number(row.dataset.index);
    var existing = state.products[index] || {};
    var priceVal = row.querySelector('.field-price').value;
    var stockVal = row.querySelector('.field-stock').value;
    var name = row.querySelector('.field-name').value.trim();
    return Object.assign({}, existing, {
      name: name,
      category: row.querySelector('.field-category').value,
      sku: row.querySelector('.field-sku').value.trim(),
      price: priceVal === '' ? null : Number(priceVal),
      stock: stockVal === '' ? null : Number(stockVal),
      featured: row.querySelector('.field-featured').checked,
      shortDescription: row.querySelector('.field-short-desc').value.trim(),
      description: row.querySelector('.field-desc').value.split('\n').map(function (s) { return s.trim(); }).filter(Boolean),
      slug: existing.slug || slugify(name) || ('proion-' + Date.now()),
      id: existing.id || ('p-' + Date.now()),
      images: existing.images || ['/assets/products/placeholder-gps.svg'],
    });
  }

  function syncProductsFromDom() {
    var rows = productsList.querySelectorAll('.admin-product-row');
    var updated = [];
    rows.forEach(function (row) { updated.push(readProductFromRow(row)); });
    state.products = updated;
  }

  addProductBtn.addEventListener('click', function () {
    state.products.push({
      id: 'p-' + Date.now(),
      slug: 'neo-proion-' + Date.now(),
      name: 'Νέο προϊόν',
      category: state.site.categories[0].slug,
      sku: '',
      price: null,
      stock: null,
      featured: false,
      images: ['/assets/products/placeholder-gps.svg'],
      shortDescription: '',
      description: [],
    });
    renderProducts();
    productsList.lastElementChild.scrollIntoView({ behavior: 'smooth', block: 'center' });
  });

  productsList.addEventListener('click', function (e) {
    var delBtn = e.target.closest('.admin-delete-btn');
    if (delBtn) {
      var row = delBtn.closest('.admin-product-row');
      var index = Number(row.dataset.index);
      if (confirm('Διαγραφή προϊόντος "' + (state.products[index].name || '') + '";')) {
        syncProductsFromDom();
        state.products.splice(index, 1);
        renderProducts();
      }
    }
  });

  productsList.addEventListener('change', function (e) {
    if (!e.target.classList.contains('field-image-file')) return;
    var file = e.target.files[0];
    if (!file) return;
    var row = e.target.closest('.admin-product-row');
    var thumb = row.querySelector('.admin-product-thumb');
    var index = Number(row.dataset.index);

    var reader = new FileReader();
    reader.onload = function () {
      var dataUrl = reader.result;
      thumb.src = dataUrl; // instant preview
      var base64 = dataUrl.split(',')[1];
      var safeName = Date.now() + '-' + file.name.toLowerCase().replace(/[^a-z0-9.]+/g, '-');
      var repoPath = 'public/assets/products/uploads/' + safeName;
      showStatus('Μεταφόρτωση εικόνας...', 'loading');
      ghPutFileBase64(repoPath, base64, 'admin: μεταφόρτωση εικόνας ' + safeName).then(function () {
        syncProductsFromDom();
        state.products[index].images = ['/assets/products/uploads/' + safeName];
        hideStatus();
      }).catch(function (err) {
        showStatus('Σφάλμα μεταφόρτωσης: ' + err.message, 'error');
      });
    };
    reader.readAsDataURL(file);
  });

  productsList.addEventListener('change', function (e) {
    if (!e.target.classList.contains('field-image-url')) return;
    var url = e.target.value.trim();
    if (!url) return;
    var row = e.target.closest('.admin-product-row');
    var index = Number(row.dataset.index);
    syncProductsFromDom();
    state.products[index].images = [url];
    row.querySelector('.admin-product-thumb').src = url;
  });

  saveProductsBtn.addEventListener('click', function () {
    syncProductsFromDom();
    showStatus('Αποθήκευση προϊόντων...', 'loading');
    ghPutJson(PRODUCTS_PATH, state.products, state.productsSha, 'admin: ενημέρωση προϊόντων μέσω admin panel')
      .then(function (newSha) {
        state.productsSha = newSha;
        showStatus('Αποθηκεύτηκε! Το site θα ανανεωθεί αυτόματα σε 1-2 λεπτά (GitHub Actions).', 'success');
      })
      .catch(function (err) {
        showStatus('Σφάλμα αποθήκευσης: ' + err.message, 'error');
      });
  });

  // ---------- settings ----------
  function renderSettings() {
    var s = state.site;
    settingsForm.innerHTML = `
      <div class="form-row"><label>Υπεύθυνος / Ιδιοκτήτης</label><input type="text" id="setOwner" value="${s.ownerName || ''}"></div>
      <div class="form-row"><label>Email επικοινωνίας</label><input type="email" id="setEmail" value="${s.contactEmail || ''}"></div>
      <div class="form-row"><label>Τηλέφωνο</label><input type="text" id="setPhone" value="${s.contactPhone || ''}"></div>
      <div class="form-row"><label>Οδός / Οικισμός</label><input type="text" id="setStreet" value="${s.address.street || ''}"></div>
      <div class="form-row"><label>Πόλη έδρας</label><input type="text" id="setCity" value="${s.address.city || ''}"></div>
      <div class="form-row"><label>Ταχ. Κώδικας</label><input type="text" id="setPostal" value="${s.address.postalCode || ''}"></div>
      <div class="form-row full"><label>Περιοχή εξυπηρέτησης</label><input type="text" id="setArea" value="${s.areaServed || ''}"></div>
      <div class="form-row"><label>Facebook URL</label><input type="text" id="setFb" value="${(s.social && s.social.facebook) || ''}"></div>
      <div class="form-row"><label>Instagram URL</label><input type="text" id="setIg" value="${(s.social && s.social.instagram) || ''}"></div>
    `;
  }

  saveSettingsBtn.addEventListener('click', function () {
    state.site.ownerName = document.getElementById('setOwner').value.trim();
    state.site.contactEmail = document.getElementById('setEmail').value.trim();
    state.site.contactPhone = document.getElementById('setPhone').value.trim();
    state.site.address.street = document.getElementById('setStreet').value.trim();
    state.site.address.city = document.getElementById('setCity').value.trim();
    state.site.address.postalCode = document.getElementById('setPostal').value.trim();
    state.site.areaServed = document.getElementById('setArea').value.trim();
    state.site.social = {
      facebook: document.getElementById('setFb').value.trim(),
      instagram: document.getElementById('setIg').value.trim(),
    };
    showStatus('Αποθήκευση ρυθμίσεων...', 'loading');
    ghPutJson(SITE_PATH, state.site, state.siteSha, 'admin: ενημέρωση ρυθμίσεων μέσω admin panel')
      .then(function (newSha) {
        state.siteSha = newSha;
        showStatus('Αποθηκεύτηκαν οι ρυθμίσεις! Το site θα ανανεωθεί αυτόματα σε 1-2 λεπτά.', 'success');
      })
      .catch(function (err) {
        showStatus('Σφάλμα αποθήκευσης: ' + err.message, 'error');
      });
  });

  // ---------- init ----------
  if (state.token && state.owner) {
    tokenInput.value = state.token;
    connectBtn.click();
  }
})();
