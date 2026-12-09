# PARADOX

Un jeu d'énigmes à la première personne dans le navigateur, fait avec Three.js.

**Chaque pièce obéit à ses propres lois physiques.** Dans l'une, la gravité tire de côté. Dans une autre, les objets tombent vers le ciel, ou n'existent que si on les regarde. Une porte mène à un endroit déjà visité… mais transformé.

- Découvre les règles propres à chaque dimension.
- Combine différentes lois physiques.
- Résous des énigmes environnementales de plus en plus complexes.

## Jouer

C'est un site statique sans build : il suffit de le servir en local (les modules ES ne marchent pas en `file://`).

```bash
npx serve .
# ou
python -m http.server 8000
```

Ou avec GitHub Pages : *Settings → Pages → Deploy from branch → main / root*.

## Les dimensions

| # | Dimension | Loi |
|---|---|---|
| 0 | **Vestibule** | Les lois ordinaires (tutoriel : sauter, porter un cube, plaques et portes) |
| 1 | **Latérale** | La gravité tire de côté : tu marches sur un mur, mais le cube tombe vers le sol du monde |
| 2 | **Attraction** | Vise un panneau et clique : il devient ton sol |
| 3 | **Masse inversée** | Des cubes qui tombent vers le haut, et des cubes « suiveurs » qui adoptent ta gravité |
| 4 | **Quantique** | Un pont qui n'existe que si tu le regardes, un autre seulement si tu ne le regardes pas |
| 5 | **Écho** | Enregistre tes gestes : ton écho les refait et tient une plaque à ta place |
| 6 | **Retour** | Une porte non-euclidienne mène au Vestibule… transformé. Sa sortie te ramène de l'autre côté du mur |
| 7 | **Convergence** | Gravité murale + écho + cube + pont quantique, tout à la fois |

Code couleur : la couleur d'un cube ou d'un panneau indique **la direction de sa gravité** (corail = bas, menthe = haut, violet / ambre / bleu / rose = les quatre côtés). L'indicateur en bas à droite montre ta propre gravité.

## Contrôles

| Action | Touche |
|---|---|
| Se déplacer | ZQSD (AZERTY) / WASD (QWERTY) / flèches |
| Sauter | Espace |
| Regarder | Souris (clic pour capturer) |
| S'attirer vers un panneau | Clic gauche |
| Prendre / poser / activer | E (ou clic droit) |
| Recommencer la dimension | R |
| Indice | H |
| Son | M |
| Pause | Échap |

## Comment ça marche

Le jeu est séparé en deux couches :

- **`js/core/`** : la logique pure, sans Three.js. Physique AABB avec une gravité le long de n'importe quel axe (déplacement axe par axe, marches, sortie des murs après un changement de gravité), cubes, plaques, portes, panneaux, blocs quantiques, enregistreur d'écho, portails et sortie. Elle tourne aussi dans Node : **chaque dimension a été résolue automatiquement par un bot** sur cette simulation, pour vérifier qu'elle est faisable.
- **`js/view/`** : le rendu.
  - **Style** : pas d'éclairage, les couleurs dépendent de l'orientation des faces, avec des contours fins et une brume pastel.
  - **Décor** : une mégastructure générée procéduralement (tours, escaliers impossibles, dalles flottantes, arches, vortex de blocs).
  - **Portails** : la scène est rendue depuis une caméra virtuelle dans une texture, avec un plan de coupe, pour voir à travers la porte en temps réel.
  - **Caméra** : son « haut » suit la gravité et pivote en douceur.

Pour relancer la vérification : `node tests/solve.mjs` (Node 18+).

Le son (nappes génératives et bruitages) est entièrement synthétisé avec la Web Audio API.

## Structure

```
Paradox/
├── index.html
├── css/style.css
└── js/
    ├── main.js          # boucle, états, entrées, événements
    ├── rooms.js         # définition des 8 dimensions (données)
    ├── ui.js            # interface
    ├── audio.js         # musique générative et bruitages
    ├── core/
    │   ├── physics.js   # AABB, gravité, collisions, rayons
    │   └── sim.js       # simulation d'une dimension
    └── view/
        ├── style.js     # palette, couleurs par face, ciel
        ├── deco.js      # mégastructure procédurale
        ├── roomview.js  # objets 3D d'une dimension
        ├── look.js      # caméra à gravité variable
        └── portals.js   # portails non-euclidiens
```

## Créer une dimension

Ajoute un objet dans `ROOMS` (`rooms.js`). Les boîtes sont des `[x1, y1, z1, x2, y2, z2]`, la gravité une direction (`'-y'` = normal, `'+x'` = vers les x positifs…). Les éléments disponibles :

- `blocs` : murs et sols ;
- `panneaux` : surfaces qui deviennent ton sol ;
- `plaques` et `portes` : chaque porte liste les plaques qu'elle `requiert` ;
- `cubes` : `fixe` ou `suiveur` ;
- `quantiques` : `vu` ou `pasvu` ;
- `enregistreur` ;
- `portails` : paires `a` / `b` ;
- `sortie`.
