// Les dimensions de Paradox.
// Boîtes : [x1, y1, z1, x2, y2, z2]. La gravité est la direction du "bas" : '-y' = normal, '+x' = vers les x positifs…
// Cubes : 'fixe' garde toujours sa gravité, 'suiveur' adopte la tienne quand tu le lâches.

const PALETTES = {
  aube: {
    ciel: [0xf3cdb4, 0xfff1df, 0xb99ac0],
    faces: { py: 0xf4e7d8, ny: 0x5f4f6e, px: 0xd2a7bb, nx: 0x9d86b3, pz: 0xe6c6c7, nz: 0x8c9fbb },
    ligne: 0x2b2236,
  },
  lilas: {
    ciel: [0xc9b6ef, 0xf6eaf7, 0x8fa6d6],
    faces: { py: 0xece4f6, ny: 0x4c4670, px: 0xb7a3e0, nx: 0x8f8bc9, pz: 0xd7c3e8, nz: 0x7f95c7 },
    ligne: 0x231f3a,
  },
  menthe: {
    ciel: [0xa9e0d2, 0xf0fbf3, 0x8db7c9],
    faces: { py: 0xe8f5ee, ny: 0x3f5a63, px: 0x9fd1c3, nx: 0x7fb0b8, pz: 0xc4e6d7, nz: 0x6f98ad },
    ligne: 0x1d2f35,
  },
  corail: {
    ciel: [0xf7b3a0, 0xffeedd, 0xc78fb0],
    faces: { py: 0xfbe4d6, ny: 0x67465c, px: 0xeba79c, nx: 0xc0819a, pz: 0xf2c4b5, nz: 0x9a86a9 },
    ligne: 0x33212b,
  },
  nuit: {
    ciel: [0x6c6fb8, 0xe9d6ee, 0x3d4a85],
    faces: { py: 0xdcd6ee, ny: 0x2f2c4f, px: 0x9a93cf, nx: 0x6b6aa8, pz: 0xbab0dc, nz: 0x5c6aa3 },
    ligne: 0x15132b,
  },
  sable: {
    ciel: [0xe8c98f, 0xfff5dc, 0xb9a0a8],
    faces: { py: 0xf6ead2, ny: 0x5c5160, px: 0xdcbc96, nx: 0xa9909f, pz: 0xecd3b2, nz: 0x8e9aa8 },
    ligne: 0x2c2420,
  },
  ardoise: {
    ciel: [0x9cc3e6, 0xf2f1ec, 0xa49ac4],
    faces: { py: 0xe6ebef, ny: 0x404a63, px: 0xa9bcd6, nx: 0x8590b8, pz: 0xc8d4e2, nz: 0x7488aa },
    ligne: 0x1b2233,
  },
};

// Murs, sol et porte du Vestibule : réutilisés (et transformés) par la dimension « Retour »
function vestibuleBlocks(ox = 0, h = 3, doorWallTop = 5) {
  return [
    [ox - 6, -1, -6, ox + 6, 0, 2],
    [ox - 6, -1, 2, ox + 6, 1, 11],
    [ox - 7, -1, -7, ox - 6, h, 11],
    [ox + 6, -1, -7, ox + 7, h, 11],
    [ox - 7, -1, -7, ox + 7, h, -6],
    [ox - 6, 1, 10, ox - 1, doorWallTop, 11],
    [ox + 1, 1, 10, ox + 6, doorWallTop, 11],
    [ox - 1, 4, 10, ox + 1, doorWallTop, 11],
  ];
}

export const ROOMS = [
  // ===================================================================== 0
  {
    id: 'vestibule',
    numero: 0,
    nom: 'Vestibule',
    loi: 'Les lois ordinaires',
    indice: 'Saute sur la marche (Espace). Prends le cube (E) et pose-le sur la plaque pour ouvrir la porte.',
    palette: PALETTES.aube,
    gravite: '-y',
    depart: { pos: [0, 0, -3], yaw: 180 },
    centre: [0, 0, 4],
    blocs: vestibuleBlocks(0),
    plaques: [{ id: 'p1', box: [-4, 1, 6, -2, 1.1, 8], normale: '+y' }],
    portes: [{ box: [-1, 1, 10, 1, 4, 11], requiert: ['p1'] }],
    cubes: [{ pos: [3, 1.41, 6], gravite: '-y' }],
    extra: [[-3, 0, 11, 3, 1, 18]],
    sortie: [-1, 1, 15, 1, 4, 17],
  },

  // ===================================================================== 1
  {
    id: 'laterale',
    numero: 1,
    nom: 'Latérale',
    loi: 'La gravité tire de côté',
    indice: 'Ici, tu marches sur un mur. Le cube, lui, tombe toujours vers le sol du monde : lâche-le au-dessus de la plaque.',
    palette: PALETTES.lilas,
    gravite: '-x',
    depart: { pos: [0, 2, 0], yaw: 180 },
    centre: [2, 6, 10],
    blocs: [
      [-1, 0, -4, 0, 12, 24], // le mur sur lequel on marche
      [0, -1, -4, 8, 0, 24], // le sol du monde (un mur pour toi)
      [0, 0, 14, 4, 8, 15], // barrière
    ],
    plaques: [{ id: 'p1', box: [2.5, 0, 9, 4.5, 0.1, 11], normale: '+y' }],
    portes: [{ box: [0, 8, 14, 4, 12, 15], requiert: ['p1'], sens: '+x' }],
    cubes: [{ pos: [1.2, 0.41, 4], gravite: '-y' }],
    sortie: [0, 9, 18, 2, 11, 20],
  },

  // ===================================================================== 2
  {
    id: 'attraction',
    numero: 2,
    nom: 'Attraction',
    loi: 'Choisis ton sol',
    indice: 'Vise un panneau lumineux et clique : il devient ton sol. La sortie est au plafond, cachée derrière la dalle suspendue.',
    palette: PALETTES.menthe,
    gravite: '-y',
    depart: { pos: [0, 0, -4], yaw: 180 },
    centre: [0, 5, 0],
    blocs: [
      [-7, -1, -7, 7, 0, 7],
      [-8, -1, -8, -7, 10, 8],
      [7, -1, -8, 8, 10, 8],
      [-8, -1, 7, 8, 10, 8],
      [-8, -1, -8, 8, 10, -7],
      [-8, 10, -8, 8, 11, 8],
      [-4.5, 7, -4.5, 4.5, 7.5, 4.5], // dalle suspendue
    ],
    panneaux: [
      [6.9, 2, -2, 7, 6, 2], // mur est
      [-7, 2, -2, -6.9, 6, 2], // mur ouest
      [-2, 9.9, -2, 2, 10, 2], // plafond
      [-1.5, 0, 3.5, 1.5, 0.1, 5.5], // sol (pour revenir)
    ],
    sortie: [-1, 8, -1, 1, 9.9, 1],
  },

  // ===================================================================== 3
  {
    id: 'masse',
    numero: 3,
    nom: 'Masse inversée',
    loi: 'Certains objets tombent vers le ciel',
    indice: 'Le cube menthe tombe vers le haut. Le cube blanc adopte ta gravité quand tu le lâches : saute pour l\'attraper au plafond.',
    palette: PALETTES.corail,
    gravite: '-y',
    depart: { pos: [0, 0, -4], yaw: 180 },
    centre: [0, 3, 2],
    blocs: [
      [-6, -1, -6, 6, 0, 6],
      [-7, 6, -7, 7, 7, 7],
      [-7, -1, -7, -6, 6, 7],
      [6, -1, -7, 7, 6, 7],
      [-7, -1, -7, 7, 6, -6],
      [-7, -1, 6, -1, 6, 7],
      [1, -1, 6, 7, 6, 7],
      [-1, 3, 6, 1, 6, 7],
      [-6, 1.8, -4, -3, 2.2, -1], // avancée sous laquelle le cube est coincé
      [-2, -1, 6, 2, 0, 12],
    ],
    plaques: [
      { id: 'p1', box: [2, 5.9, 2, 4, 6, 4], normale: '-y' },
      { id: 'p2', box: [-5, 0, 3, -3, 0.1, 5], normale: '+y' },
    ],
    portes: [{ box: [-1, 0, 6, 1, 3, 7], requiert: ['p1', 'p2'] }],
    cubes: [
      { pos: [-4.5, 1.39, -2.5], gravite: '+y' },
      { pos: [3, 5.59, -3], gravite: '+y', mode: 'suiveur' },
    ],
    sortie: [-1, 0, 10, 1, 3, 12],
  },

  // ===================================================================== 4
  {
    id: 'quantique',
    numero: 4,
    nom: 'Quantique',
    loi: 'N\'existe que si on le regarde',
    indice: 'Le pont n\'existe que sous ton regard : regarde où tu marches. Le second pont n\'existe que si tu NE le regardes PAS. Et le mur…',
    palette: PALETTES.nuit,
    gravite: '-y',
    depart: { pos: [0, 0, -2], yaw: 180 },
    centre: [0, 0, 11],
    blocs: [
      [-4, -1, -4, 4, 0, 4],
      [-4, -1, 16, 4, 0, 18],
      [-4, -1, 20, 4, 0, 27],
      [-4, 0, 23, -1, 5, 24],
      [1, 0, 23, 4, 5, 24],
      [-1, 3.5, 23, 1, 5, 24],
    ],
    quantiques: [
      ...[4, 6, 8, 10, 12, 14].map((z) => ({ box: [-1, -1, z, 1, 0, z + 2], mode: 'vu' })),
      { box: [-1, -1, 18, 1, 0, 20], mode: 'pasvu' },
      { box: [-1, 0, 23, 1, 3.5, 24], mode: 'pasvu' },
    ],
    sortie: [-1, 0, 25, 1, 3, 27],
  },

  // ===================================================================== 5
  {
    id: 'echo',
    numero: 5,
    nom: 'Écho',
    loi: 'Le passé peut t\'aider',
    indice: 'Active l\'enregistreur (E) puis va sur la plaque. Quand l\'enregistrement se termine, ton écho refait tes gestes… et reste.',
    palette: PALETTES.sable,
    gravite: '-y',
    depart: { pos: [3, 0, -2], yaw: 180 },
    centre: [0, 0, 4],
    blocs: [
      [-6, -1, -6, 6, 0, 8],
      [-7, -1, -7, -6, 4, 9],
      [6, -1, -7, 7, 4, 9],
      [-7, -1, -7, 7, 4, -6],
      [-6, 0, 8, -1, 5, 9],
      [1, 0, 8, 6, 5, 9],
      [-1, 3, 8, 1, 5, 9],
      [-3, -1, 8, 3, 0, 16],
    ],
    plaques: [{ id: 'p1', box: [-5.5, 0, -5.5, -3.5, 0.1, -3.5], normale: '+y' }],
    portes: [{ box: [-1, 0, 8, 1, 3, 9], requiert: ['p1'] }],
    enregistreur: { pos: [3, 0, -4], duree: 9 },
    sortie: [-1, 0, 13, 1, 3, 15],
  },

  // ===================================================================== 6
  {
    id: 'retour',
    numero: 6,
    nom: 'Retour',
    loi: 'Les portes mènent ailleurs',
    indice: 'Cette porte mène à un endroit que tu connais… mais rien n\'y est à sa place. Et sa sortie te ramène ici, de l\'autre côté du mur.',
    palette: PALETTES.ardoise,
    paletteB: PALETTES.aube, // le Vestibule garde ses couleurs… presque
    gravite: '-y',
    depart: { pos: [0, 0, -2], yaw: 180 },
    centre: [50, 0, 0],
    limite: 120,
    blocs: [
      // Salle A
      [-4, -1, -4, 4, 0, 6],
      [-5, -1, -5, -4, 4, 7],
      [4, -1, -5, 5, 4, 7],
      [-5, -1, -5, 5, 4, -4],
      [-4, -1, 6, -1, 4, 7],
      [1, -1, 6, 4, 4, 7],
      [-1, 3, 6, 1, 4, 7],
      [-1, -1, 6, 1, 0, 7.5], // seuil
      // Zone E (derrière le mur du fond de A)
      [-4, -1, -14, 4, 0, -5],
      // Vestibule transformé, à 100 m : plafond, murs plus hauts, plaque au plafond
      [94, -1, -6, 106, 0, 2],
      [94, -1, 2, 106, 1, 11],
      [93, -1, -7, 94, 6, 11],
      [106, -1, -7, 107, 6, 11],
      [93, -1, -7, 107, 6, -6],
      [94, 1, 10, 99, 6, 11],
      [101, 1, 10, 106, 6, 11],
      [99, 4, 10, 101, 6, 11],
      [93, 6, -7, 107, 7, 11],
      [97, 0, 11, 103, 1, 13],
    ],
    plaques: [{ id: 'q1', box: [96, 5.9, 6, 98, 6, 8], normale: '-y' }],
    portes: [{ box: [99, 1, 10, 101, 4, 11], requiert: ['q1'] }],
    cubes: [{ pos: [103, 5.49, 6], gravite: '+y' }],
    portails: [
      { a: { pos: [0, 0, 6.5], yaw: 180 }, b: { pos: [100, 0, -5], yaw: 0 } },
      { a: { pos: [100, 1, 12], yaw: 180 }, b: { pos: [0, 0, -13], yaw: 0 } },
    ],
    sortie: [-1, 0, -9, 1, 3, -7],
  },

  // ===================================================================== 7
  {
    id: 'convergence',
    numero: 7,
    nom: 'Convergence',
    loi: 'Toutes les lois à la fois',
    indice: 'Deux plaques : une sur le mur est, une au sol. Ton écho peut tenir l\'une. Le cube est sur la corniche du mur ouest. Au-delà : le pont quantique.',
    palette: PALETTES.lilas,
    gravite: '-y',
    depart: { pos: [3, 0, -6], yaw: 180 },
    centre: [0, 5, 4],
    limite: 75,
    blocs: [
      [-8, -1, -8, 8, 0, 8],
      [-9, -1, -9, -8, 12, 9],
      [8, -1, -9, 9, 12, 9],
      [-9, -1, -9, 9, 12, -8],
      [-8, -1, 8, -1, 12, 9],
      [1, -1, 8, 8, 12, 9],
      [-1, 3, 8, 1, 12, 9],
      [-8, 5, -6, -6, 5.5, -3], // corniche
      [-2, -1, 8, 2, 0, 11],
      [-3, -1, 17, 3, 0, 22],
    ],
    panneaux: [
      [7.9, 1, -6.5, 8, 4, -3.5], // mur est
      [-8, 1, 1, -7.9, 4, 4], // mur ouest
      [-1.5, 0, -1.5, 1.5, 0.1, 1.5], // sol
    ],
    plaques: [
      { id: 'p1', box: [7.9, 4, 0, 8, 6, 2], normale: '-x' },
      { id: 'p2', box: [3, 0, 3, 5, 0.1, 5], normale: '+y' },
    ],
    portes: [{ box: [-1, 0, 8, 1, 3, 9], requiert: ['p1', 'p2'] }],
    cubes: [{ pos: [-7, 5.91, -4.5], gravite: '-y' }],
    enregistreur: { pos: [5, 0, -5], duree: 14 },
    quantiques: [11, 13, 15].map((z) => ({ box: [-1, -1, z, 1, 0, z + 2], mode: 'vu' })),
    sortie: [-1, 0, 19, 1, 3, 21],
  },
];

// Les blocs « extra » font partie du décor jouable (plateformes après les portes)
for (const r of ROOMS) {
  if (r.extra) r.blocs = [...r.blocs, ...r.extra];
  // les plaques sont aussi des solides (fines dalles)
}

export { PALETTES };
