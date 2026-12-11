# PARADOX

Un jeu d'énigmes à la première personne dans le navigateur, fait avec Three.js.

**Chaque pièce obéit à ses propres lois physiques.** Dans l'une, la gravité tire de côté. Dans une autre, les objets tombent vers le ciel, ou n'existent que si on les regarde. Une porte mène à un endroit déjà visité… mais transformé. Ailleurs, la taille d'un objet ne dépend que de la distance à laquelle tu le poses, et des fragments épars deviennent réels quand on les regarde du bon endroit.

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
| 8 | **Échelle** | Un objet tenu grandit quand tu le poses loin et rapetisse quand tu le poses près. Vise le fond de l'autre salle à travers la fente : le cube sera assez grand pour peser sur la plaque lourde |
| 9 | **Gabarit** | Une plaque lourde (cube immense) et une plaque claire (cube minuscule). Un des cubes est derrière la fente : on peut le prendre à travers |
| 10 | **Point de vue** | Perspective forcée : des fragments éparpillés, vus depuis l'anneau lumineux, forment un pont puis un escalier. Alignés, ils deviennent solides |
| 11 | **Trompe-l'œil** | Deux ponts d'illusion, et un cube qu'on agrandit de l'autre côté du vide pour qu'il tombe sur une plaque lointaine |
| 12 | **Paradoxe** | Pont d'illusion, cube qui tombe vers le ciel agrandi jusqu'au plafond, puis une paroi qui devient ton sol |

### Les deux mécaniques « à la Superliminal »

**Taille par la distance** (`echelle: true` sur un cube). Quand tu tiens un tel cube, il est posé là où tu regardes, et sa taille est proportionnelle à sa distance : il paraît toujours de la même taille à l'écran. Si tu le lâches loin, il est immense ; près, il est minuscule. Il garde sa taille en tombant. Un noyau blanc le distingue des cubes ordinaires. Les plaques le mesurent :

- `lourde: 1.0` : ne réagit qu'à un cube de demi-taille ≥ 1,0 (ambre) ;
- `legere: 0.3` : ne réagit qu'à un cube de demi-taille ≤ 0,3 (cyan).

**Perspective forcée** (`illusions`). Les fragments d'un objet sont dispersés à des distances différentes, mais à des tailles proportionnelles : depuis le bon point, l'image est exactement celle de l'objet assemblé. Quand tu es à moins de 0,7 m du point (l'anneau lumineux au sol) et que tu regardes la cible, les fragments glissent à leur vraie place et deviennent solides, définitivement.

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
    ├── rooms.js         # définition des 13 dimensions (données)
    ├── ui.js            # interface
    ├── audio.js         # musique générative et bruitages
    ├── core/
    │   ├── physics.js   # AABB, gravité, collisions, rayons
    │   └── sim.js       # simulation d'une dimension
    └── view/
        ├── style.js     # palette, couleurs par face, ciel
        ├── deco.js      # mégastructure procédurale
        ├── roomview.js  # objets 3D d'une dimension (cubes, plaques, fragments d'illusion)
        ├── look.js      # caméra à gravité variable
        └── portals.js   # portails non-euclidiens
```

## Créer une dimension

Ajoute un objet dans `ROOMS` (`rooms.js`). Les boîtes sont des `[x1, y1, z1, x2, y2, z2]`, la gravité une direction (`'-y'` = normal, `'+x'` = vers les x positifs…). Les éléments disponibles :

- `blocs` : murs et sols ;
- `panneaux` : surfaces qui deviennent ton sol ;
- `plaques` et `portes` : chaque porte liste les plaques qu'elle `requiert` ; une plaque peut être `lourde` ou `legere` ;
- `cubes` : `fixe` ou `suiveur`, avec `echelle: true` pour que la taille suive la distance (`demi`, `min`, `max` règlent les tailles) ;
- `quantiques` : `vu` ou `pasvu` ;
- `enregistreur` ;
- `portails` : paires `a` / `b` ;
- `illusions` : `{ repere: [x, y, z] (pieds), cible: [x, y, z], boites: [...] }`, les boîtes qui deviendront réelles (`rayon`, `angle` en degrés et `echelles` règlent la tolérance et la dispersion) ;
- `sortie`.
