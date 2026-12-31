# Confirmations de présence et choix des menus

Les réponses des invités arrivent dans la feuille Google
**Mariage – Confirmations de présence** :
https://docs.google.com/spreadsheets/d/1tQ1rClNL1xG7f8rty1my779-DuorSv6_obKhO_Q4r_g/edit

Leurs menus arrivent dans la feuille **Mariage – Choix des menus** :
https://docs.google.com/spreadsheets/d/1ujlspTNBRvc0aCan1Km3UNbeiYVDK7D_Wx4h5OArXNU/edit

## Installation (une seule fois, environ 5 minutes)

1. Ouvrir la feuille ci-dessus, puis **Extensions → Apps Script**.
2. Effacer le contenu de `Code.gs` et coller celui de [Code.gs](Code.gs).
3. Cliquer sur **Enregistrer** (icône disquette).
4. **Déployer → Nouveau déploiement** → roue dentée → **Application Web**.
   - Exécuter en tant que : **Moi**
   - Qui a accès : **Tout le monde**
5. Cliquer sur **Déployer**, puis autoriser l'accès avec votre compte Google
   (Google affiche « application non validée » : *Paramètres avancés → Accéder au projet*).
6. Copier l'**URL de l'application Web** (elle finit par `/exec`) et la coller dans
   `RSVP.endpoint` de [src/config.js](../src/config.js).

## Fonctionnement

- Une ligne par personne : date, clé du lien, nom, « Présent » ou « Absent ».
- Invitation à plusieurs (couple…) : chaque personne répond pour elle-même et a sa
  propre ligne, avec une clé de la forme `couple-nouemou/emmanuel-nouemou`.
  Les personnes sont lues dans le nom de l'invitation (de part et d'autre de « et »),
  ou dans `people: ['…', '…']` si on l'indique dans `GUESTS` (src/config.js).
- Un couple peut inscrire ses enfants : une ligne par enfant, nom suivi de « (enfant) »,
  clé de la forme `couple-nouemou/enfant-lea-nouemou`. Un enfant retiré ensuite passe « Absent ».
- Si un invité nominatif change sa réponse, sa ligne est mise à jour (pas de doublon).
- Tous les invités reçoivent le même lien (lien général). Ils tapent leur nom : seuls
  les noms présents dans `GUESTS` ouvrent l'invitation (ordre des mots, accents et
  majuscules ignorés). La « clé du lien » de la feuille est la clé de l'invitation dans `GUESTS`.
- Pour compter les présents : filtrer la colonne **Réponse** sur « Présent »,
  ou écrire `=NB.SI(D:D;"Présent")` dans une cellule libre.

## Choix des menus

- Un couple répond ensemble sur un seul téléphone, ou chacun depuis le sien : seuls les menus remplis
  sont envoyés. Le site relit la feuille : un menu déjà choisi sur
  l'autre téléphone est verrouillé, seule la personne concernée peut le modifier.
- Une fois la présence confirmée, le site propose une entrée, un plat et un accompagnement
  à chaque personne présente, enfants compris (case « Bébé, pas de repas à prévoir »).
- Les plats affichés sur le site sont lus dans l'onglet **Menu** de la feuille.
  Un plat ajouté doit aussi l'être dans **Récapitulatif cuisine** et dans les listes déroulantes.
- Colonne **Réservé au plat** de l'onglet Menu : l'accompagnement ne va qu'avec ce plat, et
  inversement (Télibo et Sauce Légumes). Les duos (« Alloco + Frites ») sont des accompagnements comme les autres.
- Une personne « Présent » reçoit une ligne dans **Choix des invités** ; si elle passe
  « Absent », sa ligne est vidée. Ne pas modifier la colonne **Clé du lien**, ni déplacer les colonnes.

Si vous modifiez `Code.gs` plus tard : **Déployer → Gérer les déploiements → Modifier →
Nouvelle version**, pour garder la même URL.
