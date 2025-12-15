# Comment démarrer le serveur Angular

## Problème : ERR_CONNECTION_REFUSED sur localhost:3000

Si vous obtenez cette erreur, c'est que le serveur Angular n'est pas démarré ou tourne sur un autre port.

## Solution 1 : Démarrer le serveur sur le port 3000

Dans un terminal, exécutez :

```bash
cd frontend
ng serve --port 3000
```

Ou avec npm :

```bash
cd frontend
npm start -- --port 3000
```

## Solution 2 : Utiliser le port par défaut (4200)

Si vous préférez utiliser le port par défaut (4200), modifiez le fichier `.env` du backend :

```env
FRONTEND_URL=http://localhost:4200
```

Puis démarrez le serveur normalement :

```bash
cd frontend
npm start
```

## Vérifier que le serveur est démarré

Une fois le serveur démarré, vous devriez voir un message comme :

```
✔ Browser application bundle generation complete.
Initial Chunk Files | Names         |  Size
main.js             | main          | ...
...
** Angular Live Development Server is listening on localhost:4200 (ou 3000) **
```

## Important

- Le serveur doit être démarré pour que les liens dans les emails fonctionnent
- Assurez-vous que `FRONTEND_URL` dans le `.env` du backend correspond au port utilisé
- Après modification du `.env`, exécutez `php artisan config:clear` dans le backend

