# Double Série (version web)

Version web du jeu de société Double Série (de Rustik), pour jouer en famille à distance, au tour par tour. Plateau 10 × 10, 2 à 10 joueurs en deux équipes, règles appliquées automatiquement (valets, cartes mortes, séries, victoire à 2 séries).

Deux façons de jouer :

- **Contre l’ordinateur** : tout se passe dans le navigateur, sans serveur. La partie en cours est gardée sur l’appareil.
- **À distance** : les parties sont gardées dans une base Firebase (gratuite), ou sur le serveur Node.js fourni (sans dépendance). Avec le serveur, les salles sont sauvegardées dans un fichier JSON, donc on peut reprendre une partie plus tard. Aucun compte : on partage le lien de la salle.

## Jouer depuis GitHub Pages

Dans le dépôt : **Settings → Pages → Deploy from a branch → `main` / `(root)`**. Le jeu est alors à l’adresse `https://<compte>.github.io/double-serie/`. Avec un compte gratuit, le dépôt doit être public.

## Parties à distance avec Firebase

1. Sur https://console.firebase.google.com, créez un projet (forfait gratuit Spark, sans carte de crédit).
2. Ouvrez **Realtime Database**, puis **Créer une base de données**, en mode verrouillé.
3. Dans l’onglet **Règles**, collez le contenu de `firebase-rules.json`, puis **Publier**.
4. Copiez l’adresse de la base (onglet **Données**, `https://…firebaseio.com` ou `https://…firebasedatabase.app`) dans `FIREBASE`, au début du script de `index.html`.

Tant que `FIREBASE` est vide, la page GitHub propose seulement la partie contre l’ordinateur.

Si `firebase-rules.json` change, il faut coller de nouveau son contenu dans l’onglet **Règles** et publier.

- **Partie privée** : accessible seulement avec son lien, jamais affichée.
- **Partie publique** : affichée sur l’accueil avec le prénom du créateur tant qu’elle attend des joueurs (24 h au plus). Elle démarre dès qu’elle est complète.

Il n’y a pas de compte. Comme aucun serveur n’arbitre, une personne qui a accès à une partie et s’y connaît peut voir les cartes des autres ou modifier la partie.

## Publier une nouvelle version

Augmentez le numéro dans `game.js?v=…`, à la fin de `index.html`. Les pages déjà ouvertes le remarquent et se rechargent seules, et personne ne garde un ancien `game.js` en mémoire.

## Installation avec Docker (ex. Unraid)

```bash
docker build -t double-serie .
docker run -d --name double-serie -p 3000:3000 \
  -v /chemin/vers/donnees:/data --restart unless-stopped double-serie
```

Puis ouvrir `http://IP-DU-SERVEUR:3000`.

## Sans Docker

```bash
DATA_DIR=./data node server.js
```

## Accès à distance

Le jeu n’a pas de mot de passe. Si vous l’exposez sur internet (Tailscale Funnel, tunnel, etc.), toute personne qui connaît l’adresse peut voir et rejoindre les salles.

## Fichiers

- `game.js` : règles du jeu et joueur ordinateur, partagés par le serveur et le navigateur
- `server.js` : serveur et sauvegarde des salles
- `index.html` : interface (plateau, main, accueil)
- `fonts/` : polices du jeu (licence libre OFL)
- `firebase-rules.json` : règles de sécurité de la base Firebase
- `Dockerfile` : image Docker
