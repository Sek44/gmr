# MAG — Architecture actuelle

Application statique HTML/CSS/JS sans serveur, compilation ni dépendance externe exécutable. Le point d'entrée `index.html` charge les styles partagés et locaux puis les scripts différés avec le paramètre `gmr-refresh`. La page est inscrite au catalogue GMR avec le plein écran demandé par l'hôte.

## Modules

- `game.js` : orchestration de l'interface, état du ticket, dialogues, arrêt/reprise du scanner, bip Web Audio déclenché à la lecture acceptée avant toute recherche produit, et navigation. Réutilise GameState, GameUI, AppConfirm et GmrPlayTime.
- `checkout.js` : panier, calcul de la TVA fictive à 20 % incluse dans les prix TTC, génération du ticket et validation manuelle de la vente. Calculs en centimes entiers : total HT arrondi à partir du total TTC × 5 / 6 ; TVA = TTC − HT. Les lignes conservent une copie du nom et du prix. Les anciennes sauvegardes restent compatibles, leur champ espèces est ignoré.
- `catalog.js` : catalogue versionné v1 sous `gmr:v1:mag:catalog`, identification par code texte, articles locaux de pharmacie et catégories de parapharmacie, recherche, estimation déterministe du prix par catégorie. Les anciens raccourcis alimentaires non modifiés sont ignorés au chargement ; les articles personnalisés et les catégories historiques restent compatibles.
- `barcode.js` : validation de la somme de contrôle, décodage EAN/UPC-A sur lignes horizontales et filtre de présentations répétées.
- `scanner.js` : getUserMedia (caméra arrière préférée), recadrage central sans déformation selon le ratio de la zone visible (identique au CSS object-fit: cover), aperçu canvas local (vidéo en secours) et détection limitée au cadre de visée central (90 % × 65 %), vérification de la première image, messages d’erreur par cause, tentative de paramètres vidéo simplifiés et lien autonome hors iframe en cas d’échec, BarcodeDetector après vérification des formats, secours local sans dépendance, cadence limitée. Les pistes vidéo sont arrêtées lors d'une pause, d'un dialogue, d'une recherche réseau, d'une perte de visibilité ou de crédit. Le secours local demande un code horizontal lisible ; sa robustesse réelle reste à mesurer.
- `product-api.js` : recherches GET en lecture seule, champs limités, délais d'attente, limite combinée de 12 requêtes/minute, dédoublonnage et cache mémoire. Le catalogue persiste les produits identifiés. Les liens d'attribution sont visibles. Les requêtes tentent d'identifier MAG par User-Agent et paramètres d'application ; les navigateurs peuvent supprimer cet en-tête et les politiques CORS restent à valider en conditions réelles.
- `game.css` et `assets/home-shop.svg` : présentation tactile verte et blanche, croix verte et illustration locale de pharmacie.

La sauvegarde du panier utilise GameState (`gmr:v1:state:mag`, saveRevision 1). Les opérations asynchrones sont invalidées à la pause, à la navigation et à l'expiration du crédit. Le ticket encaissé n'est pas persistant. Le catalogue est indépendant du panier.

## Limites actuelles

Le décodeur local ne remplace pas la robustesse de ZXing ; aucun bundle ZXing n'est intégré. L'accès réel aux caméras et aux services externes doit être testé sur les appareils cibles. Les données Open Food Facts / Open Products Facts sont attribuées (ODbL) et ne sont pas redistribuées dans le dépôt.
