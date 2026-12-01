# 1v1 Maths

Jeu de calcul mental en duel, pensé pour le mobile (application web installable, PWA).
Deux joueurs résolvent la même série d'opérations : le plus juste et le plus rapide gagne.

- **Entraînement** : opérations au choix (mode mixte), niveaux 1 à 4, 10 ou 20 questions, ou 60 s chrono. Correction immédiate et récapitulatif des erreurs.
- **Duel contre un bot** : Pip → Nova → Atlas → Vega → Zero (battre un bot débloque le suivant), plus le bot adaptatif **Miroir**. Les bots tournent sur l'appareil, même hors ligne.
- **Duel entre amis en temps réel** : invitation d'un ami de la liste, ou salon par code à 6 caractères / lien. Formats course (5, 10, 20), contre la montre, mort subite. Barres de progression en direct, revanche en un tap, forfait après 10 s de déconnexion, match classé (Elo) si les deux le souhaitent et s'il dure au moins 15 s.
- **Défi asynchrone** : on joue une série, on envoie le lien ; l'ami a 24 h pour affronter le « fantôme » sur la même série.
- **Comptes** : création de compte (pseudo unique, e-mail facultatif, mot de passe), connexion depuis n'importe quel appareil, progression synchronisée.
- **Social** : amis (par pseudo, code ami ou lien), demandes à accepter, retrait et blocage, statut en ligne, classements Elo, hebdomadaire (remis à zéro le lundi) et du défi du jour.
- **Progression** : XP et niveaux, streak, badges, test de niveau de 30 s au premier lancement, statistiques par opération (précision, vitesse sur 30 jours, points faibles), mode « Réviser mes erreurs ».
- **Moins de 15 ans** : fonctions entre amis seulement avec l'accord d'un parent, profil jamais trouvable par pseudo, pas de messagerie.
- **Accessibilité** : grands chiffres, contraste élevé, mode daltonien, sons et vibrations désactivables, clavier physique pris en charge.

## Architecture

```
public/                  Front statique (HTML/CSS/JS sans étape de build)
  js/questions.js        Moteur de questions (graine commune = même série pour les deux joueurs)
  js/game.js             Moteur de partie + écran de jeu
  js/decide.js           Règle de victoire (premier à N, précision, nul…)
  js/bots.js             Bots, Miroir, fantôme des défis asynchrones
  js/net.js              Duel temps réel en pair-à-pair (WebRTC via PeerJS)
  js/api.js              Appels à l'API : compte, synchro, amis, invitations
  js/store.js            Données locales (cache hors ligne de la progression)
  js/vendor/peerjs.min.js  PeerJS 1.5.4 (licence MIT)
  sw.js                  Service worker : jeu hors ligne
netlify/functions/api.mjs  API (Netlify Functions v2) sur /api/*
netlify.toml             Configuration Netlify
```

**Données (Netlify Blobs, store `1v1maths`, cohérence forte)** : comptes (`user/…`), index d'unicité (`idx/pseudo/…`, `idx/email/…`, `idx/code/…`, réservés de façon atomique), sessions, progression (`data/…`), profil public et dernière activité (`pub/…`), amis et blocages (`social/…`), demandes d'ami (`req/…`) et invitations (`inv/…`, 60 s). Les mots de passe sont hachés avec scrypt.

**Temps réel** : les Netlify Functions ne gardent pas de connexion ouverte (pas de WebSocket). Les invitations passent donc par l'API (l'app interroge le serveur toutes les 15 s, toutes les 4 s sur l'écran Amis), puis la partie elle-même se joue en direct entre les deux téléphones (WebRTC). La mise en relation utilise le serveur de signalisation public et gratuit de PeerJS. Pour utiliser votre propre serveur, définissez `window.PEER_SERVER = { host, port, path, secure }` avant le chargement de `js/app.js`.

## Déployer sur Netlify

> ⚠️ **Glisser-déposer et back-end.** Un déploiement par glisser-déposer publie les fichiers tels quels, sans étape de build. À notre connaissance, les **Functions ne sont alors pas déployées**, et sans elles il n'y a ni compte ni sauvegarde (l'app affiche « Le serveur (Netlify Functions) n'est pas déployé »). Utilisez plutôt l'option 1 ou 2 ci-dessous.

### Option 1 : depuis GitHub (recommandée, sans ligne de commande)

1. Sur Netlify : **Add new project → Import an existing project → GitHub**, puis choisissez ce dépôt et sa branche.
2. Gardez les réglages lus dans `netlify.toml` (dossier publié : `public`, Functions : `netlify/functions`), puis cliquez sur **Deploy**.
3. Netlify installe `@netlify/blobs`, compile la Function et active Blobs automatiquement. Aucune variable d'environnement n'est nécessaire.

Chaque `git push` redéploie le site.

### Option 2 : avec le zip et Netlify CLI

```bash
unzip 1v1maths-netlify.zip -d 1v1maths && cd 1v1maths
```

```bash
npm install
```

```bash
npx netlify-cli deploy --prod
```

La première fois, la CLI demande de se connecter et de créer (ou choisir) le site.

### Option 3 : glisser-déposer (front seul)

Glissez le **dossier `public/`** dans la zone de dépôt de l'onglet *Deploys*. Le site s'affiche, mais la connexion ne fonctionnera pas sans les Functions (voir l'avertissement plus haut).

## Développement local

```bash
npm install
```

```bash
node scripts/dev-server.mjs
```

Ce serveur sert `public/`, exécute la Function et émule Netlify Blobs dans `.netlify/blobs-local`, sans compte Netlify. Ouvrez http://localhost:8888. (`netlify dev` fonctionne aussi si vous avez la CLI.)

Tests (moteur de questions, règle de victoire, parcours API complet sur Blobs émulé) :

```bash
npm test
```

Créer le zip du projet (`dist/1v1maths-netlify.zip`) :

```bash
npm run zip
```

## Limites connues de cette V1

- **Connexion Apple / Google** : non incluse (pseudo ou e-mail + mot de passe). Elle demanderait d'enregistrer l'app auprès d'Apple et de Google.
- **Notifications push** : les invitations s'affichent dans l'app quand elle est ouverte (expiration 60 s), pas en notification système.
- **Réseaux très filtrants** : sans serveur relais TURN, une petite partie des connexions pair-à-pair (certains réseaux d'entreprise ou d'école) peut échouer. Ajouter un TURN dans `peerOptions` (`js/net.js`) règle le problème.
- **Anti-triche** : réponses de moins de 300 ms rejetées et scores anormaux signalés. Comme la partie se joue entre les deux appareils, la validation n'est pas faite par le serveur. Un joueur très motivé pourrait donc tricher sur l'Elo entre amis, d'où l'absence de classement mondial.
- **Récupération de mot de passe par e-mail** : non incluse (il faudrait un service d'envoi d'e-mails).
