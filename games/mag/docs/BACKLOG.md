# MAG — Backlog

**Dernier identifiant attribué : MAG9.**

Objectif : simuler une caisse de magasin tactile avec de vrais articles et de la monnaie fictive ou réelle utilisée pour jouer. Interface en français, en euros, sans paiement réel.

## Première version

- [ ] **MAG1 — Prototype du tableau de bord.** Créer une page statique HTML/CSS/JS conforme au modèle GMR. Priorité au plein écran paysage sur tablette ; portrait et ordinateur utilisables. Ticket et total à gauche, aperçu caméra et raccourcis au centre, pavé numérique et encaissement à droite. Gros boutons, défilement interne du ticket, SVG locaux uniquement. Conserver les conventions de rafraîchissement et de navigation.
- [ ] **MAG2 — Moteur de panier et d'encaissement.** Ajouter, supprimer et modifier les quantités ; conserver le prix unitaire de chaque ligne ; total, espèces reçues, reste à payer et monnaie à rendre. Calculs en centimes entiers ; pas de validation si somme insuffisante ; validation unique, nouveau client, annulation avec confirmation. Tests unitaires sans caméra ni réseau.
- [ ] **MAG3 — Catalogue local.** Associer un code-barres texte (zéros initiaux conservés) à un nom, une catégorie, un prix en centimes et une provenance. Prévoir la création/modification manuelle, la recherche et des produits sans code (pain, fruits). Sauvegarder catalogue et panier indépendamment, avec version de format et reprise après rechargement.
- [ ] **MAG4 — Prototype caméra.** Utiliser getUserMedia en HTTPS et privilégier la caméra arrière ; détecter EAN-13/EAN-8/UPC avec BarcodeDetector après vérification des formats. Évaluer ZXing JavaScript en secours (version épinglée, licence conservée, hébergement local). Aperçu, zone de lecture, limitation de cadence, un seul article par présentation, réarmement après retrait, bip après ajout et saisie manuelle de secours. Libérer la caméra en pause, masquage, navigation et fin de crédit ; tester sur les tablettes cibles.
- [ ] **MAG5 — Identification des articles.** Chercher d'abord dans le catalogue local puis dans Open Food Facts ; évaluer Open Products Facts pour les articles non alimentaires. Requête asynchrone avec champs limités, timeout, dédoublonnage et cache ; vérifier CORS, identification de l'application, conditions d'usage, attribution et limites de débit avant intégration. Ne jamais envoyer les images caméra. En cas d'échec, proposer une fiche locale. Prix fictif plausible par catégorie, modifiable et stable après enregistrement ; ne pas le présenter comme prix réel.
- [ ] **MAG6 — Intégration GMR et validation.** Réutiliser les services communs (GameState, GameUI, AppConfirm, GmrPlayTime) sans dépendance à GCV ni xfr1 spécifique. Respecter le crédit de jeu global ; mettre en pause hors écran actif. Ajouter l'icône SVG et le catalogue GMR uniquement lorsque la page est jouable. Aucun score de performance obligatoire pour ce mode libre. Exécuter les tests du dépôt et vérifier clavier, tactile, plein écran, orientation, permissions refusées, réseau indisponible, sauvegarde et reprise.

## Évolutions après la première version

- [ ] **MAG7 — Gestion du magasin.** Historique des tickets, chiffre d'affaires fictif de la journée, favoris, import/export JSON du catalogue et éventuellement stock. Pas de données personnelles des clients.
- [ ] **MAG8 — Rendu de monnaie pédagogique.** Affichage des pièces et billets en SVG ; mode assisté (monnaie calculée) ou exercice (composer la monnaie puis vérifier). Ne pas importer de code métier d'un autre jeu.
- [ ] **MAG9 — Enrichissements facultatifs.** Évaluer Open Prices pour des prix observés, affichés comme estimations distinctes des prix du magasin. Évaluer un cache hors ligne de la page, des codes imprimables pour les articles inventés, et un lecteur USB/Bluetooth de type clavier.

## Références techniques

- [BarcodeDetector](https://developer.mozilla.org/en-US/docs/Web/API/BarcodeDetector)
- [ZXing browser](https://github.com/zxing-js/browser)
- [Open Food Facts — lecture d'un produit](https://openfoodfacts.github.io/documentation/docs/Product-Opener/v2/products/get-product-by-code/)
- [Open Prices](https://prices.openfoodfacts.org/api/docs)

Ces choix sont des propositions de réalisation, pas des fonctionnalités déjà livrées.
