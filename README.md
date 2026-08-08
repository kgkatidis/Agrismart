# Agrismart

Στατικό e-shop (χωρίς backend/βάση δεδομένων) για γεωργικά μηχανήματα ακριβείας — GPS καθοδήγησης τρακτέρ, Smart Agriculture, αυτοματισμοί, εγκατάσταση & εκπαίδευση. Έδρα στην Ξάνθη, πωλήσεις πανελλαδικά.

- **Frontend**: καθαρό HTML/CSS/JS, παράγεται από `build/build.mjs` (Node, χωρίς εξαρτήσεις).
- **Δεδομένα**: `data/products.json` και `data/site.json`.
- **Admin**: `/admin/` — γράφει απευθείας στο repo μέσω GitHub API (βλ. παρακάτω).
- **Hosting**: GitHub Pages, deploy αυτόματα με GitHub Actions (`.github/workflows/deploy.yml`) σε κάθε push στο `main` — άρα και σε κάθε αποθήκευση από το admin panel.
- **Παραγγελίες**: μέσω φόρμας "Ζητήστε προσφορά" → ανοίγει το email client του χρήστη (mailto) προς το `contactEmail` του `data/site.json`. Δεν απαιτεί server.

## Τοπική δοκιμή

```bash
node build/build.mjs
npx serve dist    # ή οποιοσδήποτε static server
```

## Πώς δουλεύει το admin panel (`/admin/`)

Το GitHub Pages είναι στατικό hosting — δεν έχει βάση δεδομένων. Το admin panel λύνει αυτό γράφοντας απευθείας στα αρχεία `data/products.json` / `data/site.json` του repo μέσω του GitHub API, από τον browser. Κάθε αποθήκευση = ένα commit → αυτόματα ξεκινά το GitHub Action → το site ανανεώνεται σε 1-2 λεπτά.

**Ρύθμιση πρόσβασης:**
1. GitHub → *Settings → Developer settings → Fine-grained tokens → Generate new token*.
2. Repository access: μόνο το repo `Agrismart`.
3. Permissions: **Contents → Read and write**.
4. Άνοιξε `https://<username>.github.io/Agrismart/admin/` (ή `https://agrismart.gr/admin/` μετά το domain), βάλε το token + το GitHub username σου.

Το token αποθηκεύεται **μόνο** στο localStorage του browser σου — δεν στέλνεται πουθενά αλλού εκτός από το `api.github.com`.

> ⚠️ Το `/admin/` δεν έχει δικό του login/password πέρα από το GitHub token — δεν είναι κρυφό URL. Αν θέλεις μελλοντικά πρόσθετη προστασία, πες το και βάζουμε π.χ. Cloudflare Access μπροστά από τη διαδρομή.

## Αλλαγή σε domain agrismart.gr

Όταν αγοράσεις το domain:

1. Στον DNS provider του `agrismart.gr`, πρόσθεσε:
   - `A` records για apex (`agrismart.gr`) → τα 4 IP του GitHub Pages: `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`
   - ή `CNAME` για `www.agrismart.gr` → `<username>.github.io`
2. Δημιούργησε αρχείο `public/CNAME` με περιεχόμενο `agrismart.gr` (χωρίς κενά/newline παραπάνω).
3. Στο `data/site.json` άλλαξε:
   ```json
   "siteUrl": "https://agrismart.gr",
   "basePath": ""
   ```
4. Κάνε commit/push (ή μέσω admin panel το `site.json`, το `CNAME` χειροκίνητα) — το Action θα ξαναχτίσει το site με τα σωστά absolute URLs για SEO.
5. Στο GitHub repo → *Settings → Pages*, βάλε custom domain `agrismart.gr` και ενεργοποίησε "Enforce HTTPS" (χρειάζεται λίγα λεπτά μέχρι να εκδοθεί το πιστοποιητικό).

## Δομή δεδομένων προϊόντος (`data/products.json`)

```json
{
  "id": "gps-01",
  "slug": "systima-autosteer-agrinav-x1",
  "name": "...",
  "category": "gps-tractor | smart-agriculture | automatismoi | egkatastasi-ekpaideusi",
  "sku": "...",
  "price": 2450,          // null = "Κατόπιν επικοινωνίας"
  "stock": 4,              // null = "Κατόπιν παραγγελίας", 0 = "Εξαντλήθηκε"
  "featured": true,        // εμφάνιση στην αρχική
  "images": ["/assets/products/..."],
  "shortDescription": "...",
  "description": ["παράγραφος 1", "παράγραφος 2"]
}
```

Ευκολότερα, χρησιμοποίησε το `/admin/` αντί να επεξεργάζεσαι το JSON με το χέρι.

## Επόμενα βήματα / προτάσεις

- Τα προϊόντα και οι φωτογραφίες είναι δείγματα (placeholders) — αντικατέστησέ τα με πραγματικά μέσω του admin panel.
- Το `contactEmail`/`contactPhone`/διεύθυνση στο `data/site.json` είναι placeholders — ενημέρωσέ τα από το tab "Ρυθμίσεις" στο admin.
- Η φόρμα "Ζητήστε προσφορά" ανοίγει mailto: αν προτιμάς να φτάνουν τα αιτήματα κατευθείαν σε inbox/CRM χωρίς να ανοίγει mail client του χρήστη, μπορούμε να τη συνδέσουμε με υπηρεσία όπως Formspree (δωρεάν tier).
- Το OG εικόνα (`public/assets/img/og-image.svg`) είναι SVG placeholder — για καλύτερη συμβατότητα με Facebook/LinkedIn preview, αντικατέστησέ το με PNG/JPG 1200×630.
