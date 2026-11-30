# MAG — Spécifications fonctionnelles

Mon magasin est une simulation de caisse, en français, avec des prix fictifs en euros et aucun paiement réel. La page est disponible dans le catalogue GMR.

## Caisse

- Le tableau de bord comporte le ticket, les articles et l'encaissement. Le paysage est privilégié ; en portrait la page peut défiler.
- Ajouter des articles par code-barres ou depuis le catalogue local ; modifier les quantités par les boutons +/−. Le ticket présente les prix unitaires et les montants par ligne, ainsi que le total.
- Le prix d'une ligne est conservé lors d'une modification du catalogue. Le pavé numérique, la saisie directe, les raccourcis de billets et le montant exact permettent d'indiquer les espèces reçues.
- La caisse affiche le reste à payer ou la monnaie à rendre. Un ticket vide ou insuffisamment payé ne peut pas être encaissé. Une validation vide le panier sauvegardé et affiche son récapitulatif jusqu'au nouveau client. Une annulation demande confirmation.

## Catalogue et scanner

- Le catalogue contient quelques articles sans code-barres (baguette, fruits, etc.). On peut chercher, créer et modifier des articles ; les noms, catégories et prix sont conservés localement.
- Activer la caméra arrière avec le bouton Caméra. L’image remplit la fenêtre sans déformation et le cadre de visée délimite la zone analysée, en portrait comme en paysage. Le message d’état est placé sous l’image. Le scanner accepte les formats EAN-13, EAN-8 et UPC-A ; UPC-E dépend du détecteur natif. Un code maintenu devant la caméra n'est ajouté qu'une fois ; retirer le produit pour le présenter à nouveau. Une saisie manuelle reste disponible. Le scanner affiche la progression de l’ouverture et les erreurs de permission ou de flux ; en cas d’échec dans l’hôte plein écran, un lien permet de réessayer sur la page autonome.
- Les codes connus sont lus localement. Pour un code inconnu, MAG tente une identification via Open Food Facts puis, si le produit est absent, Open Products Facts. En cas d'absence ou d'erreur, une fiche manuelle est proposée. Les noms externes sont attribués aux sources ; les prix sont générés pour le jeu, modifiables et ne sont pas des prix réels.
- Aucune image de caméra n'est transmise. Les codes inconnus sont envoyés aux fournisseurs de données.

## Sauvegarde et temps

Le panier en cours et le catalogue sont enregistrés indépendamment. Le jeu utilise le crédit de jeu partagé GMR ; la pause ou le masquage de la page suspendent le scanner et le temps de jeu. Une session déjà encaissée ne peut pas être restaurée ou encaissée deux fois. Aucun score compétitif n'est enregistré.
