# MAG — Backlog

**Dernier identifiant attribué : MAG11.**

Objectif : simuler une caisse de magasin tactile avec de vrais articles et de la monnaie fictive ou réelle utilisée pour jouer. Interface en français, en euros, sans paiement réel.

## Première version

- [ ] **MAG4 — Validation caméra et secours.** Le scanner natif et le décodeur local EAN/UPC-A sont implémentés. Tester sur appareils cibles (orientation, faible éclairage, répétitions, permissions). Évaluer si un bundle ZXing local, épinglé et accompagné de sa licence, améliore suffisamment la lecture pour remplacer le secours local.
- [ ] **MAG5 — Validation des services produits.** Le client Open Beauty Facts / Open Food Facts / Open Products Facts et la saisie manuelle de secours sont implémentés. Vérifier en navigateur les CORS, l'identification de l'application, les conditions d'usage et la couverture réelle. Adapter l'intégration si nécessaire.
- [ ] **MAG6 — Validation GMR.** L'icône, le catalogue, les services communs et le crédit sont intégrés. Vérifier sur appareil le plein écran, le tactile, les orientations, le blocage du crédit, la sauvegarde et la reprise ; exécuter la suite de tests complète.

- [ ] **MAG10 — Codes de médicaments français.** La lecture native GS1 DataMatrix, le secours ZXing versionné, l’extraction CIP13 et la recherche via API Médicaments FR (BDPM) sont intégrés. Valider sur boîtes réelles, sur Brave et sur anciens appareils ; remplacer le CDN par un bundle local et étudier un index BDPM statique hors ligne. Préserver les tarifs fictifs éditables et la TVA de simulation. Ne pas effectuer de vérification ou de dispensation réelle.

- [ ] **MAG11 — Couverture parapharmacie.** Évaluer les données ouvertes [Nudger GTIN](https://nudger.fr/opendata/gtin) (ODbL), notamment la couverture des produits français de soin, puis étudier un index statique par préfixe et une importation reproductible avec attribution/licence. Comparer les sources professionnelles EAN/ACL et leurs conditions d’accès avant intégration. Ne pas exposer de clé API dans la page publique.

## Évolutions après la première version

- [ ] **MAG7 — Gestion du magasin.** Historique des tickets, chiffre d'affaires fictif de la journée, favoris, import/export JSON du catalogue et éventuellement stock. Pas de données personnelles des clients.
- [ ] **MAG8 — Rendu de monnaie pédagogique.** Éventuel exercice facultatif et séparé du mode magasin : composer la monnaie puis vérifier. Le mode magasin laisse le rendu de monnaie entièrement au joueur et ne collecte aucun montant reçu. Ne pas importer de code métier d'un autre jeu.
- [ ] **MAG9 — Enrichissements facultatifs.** Évaluer Open Prices pour des prix observés, affichés comme estimations distinctes des prix du magasin. Évaluer un cache hors ligne de la page, des codes imprimables pour les articles inventés, et un lecteur USB/Bluetooth de type clavier.

## Références techniques

- [BarcodeDetector](https://developer.mozilla.org/en-US/docs/Web/API/BarcodeDetector)
- [ZXing browser](https://github.com/zxing-js/browser)
- [Open Beauty Facts — API et export](https://support.openfoodfacts.org/help/en-gb/11-open-beauty-facts/101-where-can-i-find-the-open-beauty-facts-api-and-data-exports)
- [Open Food Facts — lecture d'un produit](https://openfoodfacts.github.io/documentation/docs/Product-Opener/v2/products/get-product-by-code/)
- [Open Prices](https://prices.openfoodfacts.org/api/docs)


