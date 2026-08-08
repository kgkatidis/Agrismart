// Στατικός site generator για το Agrismart. Χωρίς εξωτερικές εξαρτήσεις (μόνο Node builtins).
import { readFileSync, writeFileSync, mkdirSync, cpSync, existsSync, rmSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');

const site = JSON.parse(readFileSync(path.join(ROOT, 'data/site.json'), 'utf8'));
const products = JSON.parse(readFileSync(path.join(ROOT, 'data/products.json'), 'utf8'));

const BASE = site.basePath.replace(/\/$/, '');
const SITE_URL = site.siteUrl.replace(/\/$/, '');
const YEAR = new Date().getFullYear();

const sitemapUrls = [];

// ---------- helpers ----------
function escapeHtml(str) {
  return String(str ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

function withBase(p) {
  if (/^https?:\/\//.test(p)) return p; // εξωτερικό URL (π.χ. εικόνα από τον admin) — άθικτο
  if (!p.startsWith('/')) p = '/' + p;
  return (BASE + p).replace(/\/{2,}/g, '/');
}

function absUrl(p) {
  if (/^https?:\/\//.test(p)) return p; // εξωτερικό URL — άθικτο
  return SITE_URL + withBase(p);
}

function formatPrice(price) {
  if (price === null || price === undefined) return 'Κατόπιν επικοινωνίας';
  return new Intl.NumberFormat('el-GR', { style: 'currency', currency: 'EUR' }).format(price);
}

function stockInfo(stock) {
  if (stock === null || stock === undefined) {
    return { label: 'Κατόπιν παραγγελίας', badgeClass: 'badge-order', schema: 'https://schema.org/PreOrder' };
  }
  if (stock === 0) {
    return { label: 'Εξαντλήθηκε', badgeClass: 'badge-out', schema: 'https://schema.org/OutOfStock' };
  }
  return { label: `Διαθέσιμο (${stock} τεμ.)`, badgeClass: 'badge-in', schema: 'https://schema.org/InStock' };
}

function categoryOf(slug) {
  return site.categories.find((c) => c.slug === slug);
}

function ensureDir(p) {
  mkdirSync(p, { recursive: true });
}

function writePage(urlPath, html) {
  // urlPath π.χ. "/", "/proionta/gps-tractor/"
  const filePath = urlPath.endsWith('/')
    ? path.join(DIST, urlPath, 'index.html')
    : path.join(DIST, urlPath);
  ensureDir(path.dirname(filePath));
  writeFileSync(filePath, html, 'utf8');
  if (urlPath.endsWith('/')) sitemapUrls.push(urlPath);
}

function copyDirRecursive(src, dest) {
  if (!existsSync(src)) return;
  cpSync(src, dest, { recursive: true });
}

// ---------- layout pieces ----------
function renderHead({ title, description, canonicalPath, ogImage, structuredData }) {
  const fullTitle = title ? `${title} | ${site.siteName}` : `${site.siteName} — ${site.tagline}`;
  const desc = escapeHtml(description || site.description);
  const canonical = absUrl(canonicalPath);
  const image = absUrl(ogImage || '/assets/img/og-image.svg');
  const ld = Array.isArray(structuredData) ? structuredData : [structuredData];
  return `<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(fullTitle)}</title>
<meta name="description" content="${desc}">
<link rel="canonical" href="${canonical}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${escapeHtml(site.siteName)}">
<meta property="og:title" content="${escapeHtml(fullTitle)}">
<meta property="og:description" content="${desc}">
<meta property="og:url" content="${canonical}">
<meta property="og:image" content="${image}">
<meta property="og:locale" content="${site.locale}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${escapeHtml(fullTitle)}">
<meta name="twitter:description" content="${desc}">
<meta name="twitter:image" content="${image}">
<link rel="icon" type="image/svg+xml" href="${withBase('/assets/img/favicon.svg')}">
<link rel="stylesheet" href="${withBase('/assets/css/style.css')}">
${ld.filter(Boolean).map((obj) => `<script type="application/ld+json">${JSON.stringify(obj)}</script>`).join('\n')}`;
}

function renderHeader(activePath) {
  const navItems = [
    { href: '/', label: 'Αρχική' },
    { href: '/proionta/', label: 'Προϊόντα' },
    ...site.categories.map((c) => ({ href: `/proionta/${c.slug}/`, label: c.shortName })),
    { href: '/epikoinonia/', label: 'Επικοινωνία' },
  ];
  return `<header class="site-header">
  <div class="container header-inner">
    <a class="brand" href="${withBase('/')}">
      <img src="${withBase('/assets/img/logo.svg')}" alt="${escapeHtml(site.siteName)}" width="36" height="36">
      <span>${escapeHtml(site.siteName)}</span>
    </a>
    <button class="nav-toggle" id="navToggle" aria-label="Άνοιγμα μενού" aria-expanded="false">
      <span></span><span></span><span></span>
    </button>
    <nav class="main-nav" id="mainNav">
      <ul>
        ${navItems.map((item) => `<li><a href="${withBase(item.href)}"${item.href === activePath ? ' class="active" aria-current="page"' : ''}>${escapeHtml(item.label)}</a></li>`).join('\n        ')}
      </ul>
    </nav>
  </div>
</header>`;
}

function renderFooter() {
  return `<footer class="site-footer">
  <div class="container footer-inner">
    <div class="footer-col">
      <div class="brand">
        <img src="${withBase('/assets/img/logo.svg')}" alt="${escapeHtml(site.siteName)}" width="28" height="28">
        <span>${escapeHtml(site.siteName)}</span>
      </div>
      <p>${escapeHtml(site.description)}</p>
    </div>
    <div class="footer-col">
      <h3>Κατηγορίες</h3>
      <ul>
        ${site.categories.map((c) => `<li><a href="${withBase(`/proionta/${c.slug}/`)}">${escapeHtml(c.shortName)}</a></li>`).join('\n        ')}
      </ul>
    </div>
    <div class="footer-col">
      <h3>Επικοινωνία</h3>
      <ul class="contact-list">
        <li><a href="tel:${escapeHtml(site.contactPhone.replace(/\s/g, ''))}">${escapeHtml(site.contactPhone)}</a></li>
        <li><a href="mailto:${escapeHtml(site.contactEmail)}">${escapeHtml(site.contactEmail)}</a></li>
        <li>${escapeHtml([site.address.street, site.address.city].filter(Boolean).join(', '))}, ${escapeHtml(site.address.region)}</li>
        <li>${escapeHtml(site.areaServed)}</li>
      </ul>
    </div>
  </div>
  <div class="container footer-bottom">
    <p>&copy; ${YEAR} ${escapeHtml(site.siteName)}${site.ownerName ? ' — ' + escapeHtml(site.ownerName) : ''}. Με επιφύλαξη παντός δικαιώματος.</p>
  </div>
</footer>`;
}

function renderPage({ title, description, canonicalPath, ogImage, structuredData, activePath, bodyClass = '', content }) {
  return `<!DOCTYPE html>
<html lang="el">
<head>
${renderHead({ title, description, canonicalPath, ogImage, structuredData })}
</head>
<body class="${bodyClass}" data-contact-email="${escapeHtml(site.contactEmail)}">
${renderHeader(activePath)}
<main>
${content}
</main>
${renderFooter()}
<script src="${withBase('/assets/js/main.js')}" defer></script>
</body>
</html>`;
}

// ---------- product card / detail ----------
function productCard(p) {
  const cat = categoryOf(p.category);
  const stock = stockInfo(p.stock);
  return `<article class="product-card" data-category="${escapeHtml(p.category)}">
  <a class="product-card-media" href="${withBase(`/proionta/${p.category}/${p.slug}/`)}">
    <img src="${withBase(p.images[0])}" alt="${escapeHtml(p.name)}" loading="lazy" width="400" height="300">
    <span class="badge ${stock.badgeClass}">${escapeHtml(stock.label)}</span>
  </a>
  <div class="product-card-body">
    <p class="product-card-category">${escapeHtml(cat ? cat.shortName : p.category)}</p>
    <h3><a href="${withBase(`/proionta/${p.category}/${p.slug}/`)}">${escapeHtml(p.name)}</a></h3>
    <p class="product-card-desc">${escapeHtml(p.shortDescription)}</p>
    <div class="product-card-footer">
      <span class="price">${escapeHtml(formatPrice(p.price))}</span>
      <a class="btn btn-small" href="${withBase(`/proionta/${p.category}/${p.slug}/`)}">Προβολή</a>
    </div>
  </div>
</article>`;
}

// ---------- pages ----------
function buildHome() {
  const featured = products.filter((p) => p.featured);
  const structuredData = {
    '@context': 'https://schema.org',
    '@type': 'LocalBusiness',
    name: site.siteName,
    description: site.description,
    url: SITE_URL + '/',
    telephone: site.contactPhone,
    email: site.contactEmail,
    address: {
      '@type': 'PostalAddress',
      streetAddress: site.address.street || undefined,
      addressLocality: site.address.city,
      postalCode: site.address.postalCode,
      addressRegion: site.address.region,
      addressCountry: site.address.country,
    },
    founder: site.ownerName ? { '@type': 'Person', name: site.ownerName } : undefined,
    areaServed: 'GR',
  };

  const content = `
<section class="hero">
  <div class="container hero-inner">
    <div class="hero-text">
      <h1>${escapeHtml(site.tagline)}</h1>
      <p>${escapeHtml(site.description)}</p>
      <div class="hero-actions">
        <a class="btn btn-primary" href="${withBase('/proionta/')}">Δείτε τα προϊόντα</a>
        <a class="btn btn-outline" href="${withBase('/epikoinonia/')}">Ζητήστε προσφορά</a>
      </div>
      <p class="hero-note">📍 Έδρα στην ${escapeHtml(site.address.city)} · ${escapeHtml(site.areaServed)}</p>
    </div>
  </div>
</section>

<section class="section">
  <div class="container">
    <h2 class="section-title">Κατηγορίες</h2>
    <div class="category-grid">
      ${site.categories.map((c) => `<a class="category-card" href="${withBase(`/proionta/${c.slug}/`)}">
        <h3>${escapeHtml(c.shortName)}</h3>
        <p>${escapeHtml(c.description)}</p>
        <span class="link-arrow">Δείτε προϊόντα →</span>
      </a>`).join('\n      ')}
    </div>
  </div>
</section>

${featured.length ? `<section class="section section-alt">
  <div class="container">
    <h2 class="section-title">Προτεινόμενα Προϊόντα</h2>
    <div class="product-grid">
      ${featured.map(productCard).join('\n      ')}
    </div>
  </div>
</section>` : ''}

<section class="section cta-section">
  <div class="container cta-inner">
    <div>
      <h2>Χρειάζεστε βοήθεια στην επιλογή;</h2>
      <p>Επικοινωνήστε μαζί μας και θα σας προτείνουμε τη λύση που ταιριάζει στην καλλιέργεια και τον εξοπλισμό σας — εξυπηρετούμε πανελλαδικά.</p>
    </div>
    <a class="btn btn-primary" href="${withBase('/epikoinonia/')}">Επικοινωνία</a>
  </div>
</section>`;

  writePage('/', renderPage({
    canonicalPath: '/',
    activePath: '/',
    structuredData,
    content,
  }));
}

function buildAllProducts() {
  const content = `
<section class="page-header">
  <div class="container">
    <h1>Προϊόντα</h1>
    <p>Εξοπλισμός γεωργίας ακριβείας, GPS καθοδήγησης και αυτοματισμών. Αποστολή και εγκατάσταση πανελλαδικά.</p>
  </div>
</section>
<section class="section">
  <div class="container">
    <div class="filter-bar" role="tablist" aria-label="Φίλτρο κατηγορίας">
      <button class="filter-chip active" data-filter="all">Όλα</button>
      ${site.categories.map((c) => `<button class="filter-chip" data-filter="${escapeHtml(c.slug)}">${escapeHtml(c.shortName)}</button>`).join('\n      ')}
    </div>
    <div class="product-grid" id="productGrid">
      ${products.map(productCard).join('\n      ')}
    </div>
  </div>
</section>`;

  writePage('/proionta/', renderPage({
    title: 'Προϊόντα',
    description: 'Όλα τα προϊόντα Agrismart: GPS καθοδήγησης τρακτέρ, Smart Agriculture, αυτοματισμοί, εγκατάσταση & εκπαίδευση.',
    canonicalPath: '/proionta/',
    activePath: '/proionta/',
    content,
  }));
}

function buildCategoryPages() {
  for (const cat of site.categories) {
    const items = products.filter((p) => p.category === cat.slug);
    const structuredData = {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: cat.name,
      description: cat.description,
      url: absUrl(`/proionta/${cat.slug}/`),
    };
    const content = `
<section class="page-header">
  <div class="container">
    <nav class="breadcrumbs" aria-label="Breadcrumb"><a href="${withBase('/proionta/')}">Προϊόντα</a> / <span>${escapeHtml(cat.shortName)}</span></nav>
    <h1>${escapeHtml(cat.name)}</h1>
    <p>${escapeHtml(cat.description)}</p>
  </div>
</section>
<section class="section">
  <div class="container">
    ${items.length ? `<div class="product-grid">
      ${items.map(productCard).join('\n      ')}
    </div>` : `<p>Σύντομα διαθέσιμα προϊόντα σε αυτή την κατηγορία. <a href="${withBase('/epikoinonia/')}">Επικοινωνήστε μαζί μας</a> για περισσότερες πληροφορίες.</p>`}
  </div>
</section>`;

    writePage(`/proionta/${cat.slug}/`, renderPage({
      title: cat.name,
      description: cat.description,
      canonicalPath: `/proionta/${cat.slug}/`,
      activePath: `/proionta/${cat.slug}/`,
      structuredData,
      content,
    }));
  }
}

function buildProductPages() {
  for (const p of products) {
    const cat = categoryOf(p.category);
    const stock = stockInfo(p.stock);
    const related = products.filter((o) => o.category === p.category && o.id !== p.id).slice(0, 3);

    const structuredData = {
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: p.name,
      sku: p.sku,
      description: p.shortDescription,
      image: absUrl(p.images[0]),
      url: absUrl(`/proionta/${p.category}/${p.slug}/`),
      brand: { '@type': 'Brand', name: site.siteName },
      offers: {
        '@type': 'Offer',
        priceCurrency: 'EUR',
        price: p.price ?? undefined,
        availability: stock.schema,
        url: absUrl(`/proionta/${p.category}/${p.slug}/`),
        seller: { '@type': 'Organization', name: site.siteName },
      },
    };

    const content = `
<section class="section product-detail">
  <div class="container">
    <nav class="breadcrumbs" aria-label="Breadcrumb">
      <a href="${withBase('/proionta/')}">Προϊόντα</a> /
      <a href="${withBase(`/proionta/${p.category}/`)}">${escapeHtml(cat ? cat.shortName : p.category)}</a> /
      <span>${escapeHtml(p.name)}</span>
    </nav>
    <div class="product-detail-grid">
      <div class="product-detail-media">
        <img src="${withBase(p.images[0])}" alt="${escapeHtml(p.name)}" width="600" height="450">
      </div>
      <div class="product-detail-info">
        <span class="badge ${stock.badgeClass}">${escapeHtml(stock.label)}</span>
        <h1>${escapeHtml(p.name)}</h1>
        <p class="sku">Κωδικός: ${escapeHtml(p.sku)}</p>
        <p class="price-large">${escapeHtml(formatPrice(p.price))}</p>
        <p class="product-card-desc">${escapeHtml(p.shortDescription)}</p>
        <a class="btn btn-primary btn-large" href="${withBase(`/epikoinonia/?proion=${encodeURIComponent(p.name)}`)}">Ζητήστε προσφορά</a>
        <a class="btn btn-outline btn-large" href="tel:${escapeHtml(site.contactPhone.replace(/\s/g, ''))}">Κλήση: ${escapeHtml(site.contactPhone)}</a>
      </div>
    </div>
    <div class="product-description">
      ${p.description.map((para) => `<p>${escapeHtml(para)}</p>`).join('\n      ')}
    </div>
    ${related.length ? `<div class="related-products">
      <h2 class="section-title">Σχετικά Προϊόντα</h2>
      <div class="product-grid">
        ${related.map(productCard).join('\n        ')}
      </div>
    </div>` : ''}
  </div>
</section>`;

    writePage(`/proionta/${p.category}/${p.slug}/`, renderPage({
      title: p.name,
      description: p.shortDescription,
      canonicalPath: `/proionta/${p.category}/${p.slug}/`,
      ogImage: p.images[0],
      activePath: `/proionta/${p.category}/`,
      structuredData,
      content,
    }));
  }
}

function buildContactPage() {
  const structuredData = {
    '@context': 'https://schema.org',
    '@type': 'ContactPage',
    url: absUrl('/epikoinonia/'),
  };
  const content = `
<section class="page-header">
  <div class="container">
    <h1>Επικοινωνία</h1>
    <p>Στείλτε μας αίτημα προσφοράς ή παραγγελίας και θα επικοινωνήσουμε μαζί σας το συντομότερο. Εξυπηρετούμε πανελλαδικά, με έδρα στην ${escapeHtml(site.address.city)}.</p>
  </div>
</section>
<section class="section">
  <div class="container contact-grid">
    <form id="quoteForm" class="quote-form">
      <div class="form-row">
        <label for="fName">Ονοματεπώνυμο *</label>
        <input type="text" id="fName" name="name" required>
      </div>
      <div class="form-row">
        <label for="fPhone">Τηλέφωνο *</label>
        <input type="tel" id="fPhone" name="phone" required>
      </div>
      <div class="form-row">
        <label for="fEmail">Email</label>
        <input type="email" id="fEmail" name="email">
      </div>
      <div class="form-row">
        <label for="fProduct">Προϊόν / Υπηρεσία ενδιαφέροντος</label>
        <input type="text" id="fProduct" name="product">
      </div>
      <div class="form-row">
        <label for="fMessage">Μήνυμα</label>
        <textarea id="fMessage" name="message" rows="5"></textarea>
      </div>
      <button type="submit" class="btn btn-primary btn-large">Αποστολή Αιτήματος</button>
      <p class="form-note">Η αποστολή γίνεται μέσω του email σας προς ${escapeHtml(site.contactEmail)}.</p>
    </form>
    <div class="contact-info">
      <h2>Στοιχεία Επικοινωνίας</h2>
      <ul class="contact-list">
        ${site.ownerName ? `<li><strong>Υπεύθυνος:</strong> ${escapeHtml(site.ownerName)}</li>` : ''}
        <li><strong>Τηλέφωνο:</strong> <a href="tel:${escapeHtml(site.contactPhone.replace(/\s/g, ''))}">${escapeHtml(site.contactPhone)}</a></li>
        <li><strong>Email:</strong> <a href="mailto:${escapeHtml(site.contactEmail)}">${escapeHtml(site.contactEmail)}</a></li>
        <li><strong>Έδρα:</strong> ${escapeHtml([site.address.street, site.address.city].filter(Boolean).join(', '))}, ${escapeHtml(site.address.region)}</li>
        <li><strong>Εξυπηρέτηση:</strong> ${escapeHtml(site.areaServed)}</li>
      </ul>
    </div>
  </div>
</section>`;

  writePage('/epikoinonia/', renderPage({
    title: 'Επικοινωνία',
    description: 'Ζητήστε προσφορά ή επικοινωνήστε με το Agrismart. Έδρα στην Ξάνθη, εξυπηρέτηση πανελλαδικά.',
    canonicalPath: '/epikoinonia/',
    activePath: '/epikoinonia/',
    structuredData,
    content,
  }));
}

function build404() {
  const content = `
<section class="section" style="text-align:center; padding: 6rem 0;">
  <div class="container">
    <h1>404 — Η σελίδα δεν βρέθηκε</h1>
    <p>Η σελίδα που ψάχνετε δεν υπάρχει ή μετακινήθηκε.</p>
    <a class="btn btn-primary" href="${withBase('/')}">Επιστροφή στην αρχική</a>
  </div>
</section>`;
  writePage('/404.html', renderPage({
    title: 'Η σελίδα δεν βρέθηκε',
    canonicalPath: '/404.html',
    activePath: '',
    content,
  }));
}

function buildSitemap() {
  const urls = sitemapUrls.map((u) => `  <url><loc>${absUrl(u)}</loc></url>`).join('\n');
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
  writeFileSync(path.join(DIST, 'sitemap.xml'), xml, 'utf8');
}

function buildRobots() {
  const txt = `User-agent: *\nAllow: /\nSitemap: ${SITE_URL}/sitemap.xml\n`;
  writeFileSync(path.join(DIST, 'robots.txt'), txt, 'utf8');
}

// ---------- run ----------
function run() {
  if (existsSync(DIST)) rmSync(DIST, { recursive: true, force: true });
  ensureDir(DIST);

  copyDirRecursive(path.join(ROOT, 'public'), DIST);
  // .nojekyll ώστε το GitHub Pages να μη φιλτράρει φακέλους/αρχεία που ξεκινούν με _ ή admin
  writeFileSync(path.join(DIST, '.nojekyll'), '');

  buildHome();
  buildAllProducts();
  buildCategoryPages();
  buildProductPages();
  buildContactPage();
  build404();
  buildSitemap();
  buildRobots();

  console.log(`✔ Build ολοκληρώθηκε: ${sitemapUrls.length} σελίδες στο ${path.relative(ROOT, DIST)}/`);
}

run();
