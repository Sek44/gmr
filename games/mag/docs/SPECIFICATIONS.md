# MAG — Spécifications fonctionnelles

Ma pharmacie est une simulation de caisse d’officine française, avec une identité visuelle blanche et verte et une croix verte, avec des prix fictifs en euros et aucun paiement réel. La page est disponible dans le catalogue GMR.

## Caisse

- Le tableau de bord présente de gauche à droite le scanner et catalogue, le panier, puis le ticket client. En portrait, le ticket client apparaît sous le scanner et le panier ; sur les écrans très étroits, les trois panneaux sont empilés.
- Ajouter des articles par code-barres ou depuis le catalogue local ; modifier les quantités par les boutons +/−. Le ticket présente les prix unitaires et les montants par ligne, ainsi que le total.
- Le prix TTC d'une ligne est conservé lors d'une modification du catalogue. Le ticket client se met à jour avec les articles, quantités, prix, date, total HT, TVA fictive à 20 % et total TTC. La TVA est incluse dans les prix existants et n'augmente pas le montant à payer.
- Le joueur gère lui-même les espèces et le rendu de monnaie, sans saisie de paiement ni calcul de change. Le bouton Encaisser confirme une vente non vide, sans vérifier l'argent reçu. Le panier sauvegardé est vidé mais son contenu et le ticket final restent affichés jusqu'au nouveau client. Une annulation demande confirmation.

## Catalogue et scanner

- Le catalogue propose des raccourcis de parapharmacie et de premiers soins (pansements, compresses, dentifrice, savon, etc.). Les produits personnalisés et scannés sont conservés ; seuls les anciens raccourcis alimentaires d’origine non modifiés sont retirés. On peut chercher, créer et modifier des articles ; les noms, catégories et prix sont conservés localement.
- Activer la caméra arrière avec le bouton Caméra. L’image remplit la fenêtre sans déformation et le cadre de visée délimite la zone analysée, en portrait comme en paysage. Le message d’état est placé sous l’image. Le scanner accepte les formats EAN-13, EAN-8 et UPC-A ; UPC-E dépend du détecteur natif. Les DataMatrix GS1 des médicaments français sont lus nativement si possible ou par ZXing 0.21.3 en secours ; seul le CIP13 est extrait du champ GTIN (AI 01). Un bip bref et audible, accompagné d’un cadre vert et d’une coche « Code lu », confirme immédiatement chaque lecture caméra acceptée, même si le produit est inconnu ou si la recherche réseau échoue. La sélection dans le catalogue ne déclenche pas ce bip. Un code maintenu devant la caméra n'est ajouté qu'une fois ; retirer le produit pour le présenter à nouveau. Une saisie manuelle reste disponible. Le scanner affiche la progression de l’ouverture et les erreurs de permission ou de flux ; en cas d’échec dans l’hôte plein écran, un lien permet de réessayer sur la page autonome.
- Les codes connus sont lus localement. Pour un CIP13 inconnu, MAG tente une identification via API Médicaments FR, fondée sur la BDPM ; le prix reste fictif. Pour les autres codes inconnus, MAG interroge Open Beauty Facts (cosmétiques et soins), puis Open Food Facts, puis Open Products Facts. La recherche continue si un service ne trouve pas le produit ou est indisponible, dans la limite de requêtes. Les produits de beauté peuvent inclure la marque et le conditionnement dans leur libellé. En cas d'absence ou d'erreur, une fiche manuelle est proposée. Les noms externes sont attribués aux sources ; les prix sont générés pour le jeu, modifiables et ne sont pas des prix réels.
- Aucune image de caméra n'est transmise. Les codes produits inconnus sont envoyés aux fournisseurs de données ; les numéros de lot, de série et dates de péremption des DataMatrix ne sont ni conservés ni transmis.

## Sauvegarde et temps

Le panier en cours et le catalogue sont enregistrés indépendamment. Le jeu utilise le crédit de jeu partagé GMR ; la pause ou le masquage de la page suspendent le scanner et le temps de jeu. Une session déjà encaissée ne peut pas être restaurée ou encaissée deux fois. Aucun score compétitif n'est enregistré.
