/*
  ============================================================
  SÉQUENCIER · « Voter sous les bombes »
  ============================================================
  La liste des étapes du récit, dans l'ordre, avec pour chacune :
  · id            l'identifiant du bloc de texte (contenu.js), ou t-… pour une
                  transition sans texte ;
  · type          texte (par défaut), transition, grand (pleine largeur,
                  italique), frise, encadre (aparté sur fond clair), titre-frise,
                  sous-titre-frise. Les blocs [inter-…] deviennent d'eux-mêmes des
                  intertitres en très grand ;
  · avecPrecedent le paragraphe s'affiche dans le même bloc que l'étape
                  précédente ; il garde son propre effet sur la carte, déclenché
                  quand ce paragraphe arrive à la ligne de lecture ;
  · hauteur       le défilement qui suit le bloc, en % de hauteur d'écran
                  (45 par défaut ; pour une transition, sa hauteur totale) ;
  · camera        le cadrage (voir « cameras » plus bas) ;
  · etat          ce qui change sur la carte à cette étape. Tout ce qui n'est
                  pas écrit reste comme à l'étape précédente, sauf « lieux » :
                  c'est toujours la liste complète des lieux visibles ;
  · fondus        la part du défilement de l'étape consacrée à un changement
                  (0,25 par défaut, 1 = toute la durée de l'étape, [0.3, 0.7] = du
                  tiers aux deux tiers de l'étape) ;
  · fondusMobile  idem, sur téléphone seulement (remplace la valeur de « fondus ») ;
  · etatMobile    sur téléphone seulement, complète ou remplace « etat » ;
  · effets        les animations propres à l'étape (onde, construction d'un graphique…).

  États d'un lieu : rouge (cité), gris (déjà cité), vide (cercle vide gris),
  discret, trace (point gris de 4 px qui reste), etiquette (étiquette blanche
  seule), shanghai (point de l'aparté, avec sa légende), pointRouge (point rouge sans nom).
  radar : les lieux qui émettent un signal continu (rouge si le lieu est rouge, gris sinon).
  Autres clés : villes (noms de villes sur la carte 1), portraits (0 → 1 : ils arrivent
  un à un ; 1 → 2 : ils repartent un à un), drapeauxCarte (drapeaux plantés au Levant),
  invasion / invasionEtat (flèches de l'offensive russe), frappes (éclairs d'impact),
  chrono (aparté Shanghai), urnes (un point rouge par poste, en conclusion),
  descente / remontee (passage de la carte à la photo du parking).
  declenche : l'étape démarre quand le haut de son paragraphe atteint cette fraction
  de la hauteur de l'écran (1 = dès qu'il entre par le bas ; 0,62 par défaut).

  Pour ajouter une étape [s5-3b] : copiez la ligne de [s5-3] juste en dessous
  et changez l'id ; sans « etat », elle garde l'état de carte de [s5-3].
*/

window.SCENES = {

  // Cadrages. zone = rectangle de l'écran (fractions de largeur et de hauteur)
  // où la caméra cadre les lieux ; « mobile » remplace ces valeurs sous 768 px.
  cameras: {
    // Centre 44° N, 32° E ; de la Pologne (616) à l'Égypte (818) dans la zone visuelle.
    accroche: { centre: [32, 44], pays: ['616', '818'], zone: [0.44, 0.05, 0.96, 0.95],
      mobile: { zone: [0.04, 0.04, 0.96, 0.5] } },
    // Monde entier, centre 20° N, 15° E ; le bas de l'écran s'arrête à 58° S (Antarctique hors champ).
    monde: { centre: [15, 20], points: [[15, -58]], zone: [0, 0, 1, 1],
      mobile: { points: [[-163, 20], [193, 20]], zone: [0, 0.4, 1, 0.66] } },
    // Varsovie vers 52 % de la largeur, Kramatorsk vers 92 % (Kyiv tombe vers 75 %).
    ukraine: { lieux: ['Varsovie', 'Kramatorsk'], zone: [0.52, 0.25, 0.92, 0.75],
      mobile: { zone: [0.08, 0.14, 0.74, 0.4] } },
    // Frise : même région, élargie jusqu'à la Crimée pour que les flèches de l'invasion tiennent dans l'écran.
    frise: { lieux: ['Varsovie', 'Kramatorsk'], points: [[34.0, 44.6]], zone: [0.52, 0.22, 0.92, 0.8],
      mobile: { zone: [0.08, 0.12, 0.8, 0.42] } },
    // Le Liban (422) dans le tiers droit (colonnes 9 à 12), le plus haut possible.
    liban: { pays: ['422'], zone: [0.63, 0.07, 0.94, 0.93], aligner: 'haut',
      mobile: { zone: [0.12, 0.03, 0.88, 0.55] } },
    // Du Liban à Gaza, pour [s5-9].
    levant: { pays: ['422'], points: [[34.22, 31.22], [36.6, 33.5]], zone: [0.56, 0.1, 0.94, 0.92],
      mobile: { zone: [0.14, 0.5, 0.86, 0.96] } },
    shanghai: { centre: [121.4581, 31.2222], largeurKm: 1800, zone: [0.44, 0, 0.94, 1],
      mobile: { zone: [0, 0, 1, 0.5] } }
  },

  // Noms de pays affichés sur certains cadrages (texte dans contenu.js, LIBELLES.pays).
  // Positions purement typographiques, choisies pour ne gêner aucun lieu.
  etiquettesPays: {
    ukraine: [
      { cle: 'pologne', lon: 19.7, lat: 53.35 },
      { cle: 'bielorussie', lon: 27.6, lat: 53.25 },
      { cle: 'ukraine', lon: 32.6, lat: 49.15 },
      { cle: 'russie', lon: 37.3, lat: 52.7 }
    ],
    liban: [
      { cle: 'syrie', lon: 36.5, lat: 33.42 },
      { cle: 'israel', lon: 35.35, lat: 32.86 },
      { cle: 'mediterranee', lon: 34.62, lat: 33.62, mer: true }
    ],
    chine: [
      { cle: 'chine', lon: 114.6, lat: 29.6 }
    ]
  },

  // Drapeaux plantés sur la carte pendant [s5-9], du nord au sud. Positions de dessin, non des données.
  drapeauxCarte: [
    { drapeau: 'liban', lon: 36.05, lat: 33.95 },
    { drapeau: 'syrie', lon: 36.29, lat: 33.51 },
    { drapeau: 'israel', lon: 34.86, lat: 32.15 },
    { drapeau: 'palestine', lon: 35.25, lat: 31.95, etiquette: 'cisjordanie' },
    { drapeau: 'palestine', lon: 34.40, lat: 31.42, etiquette: 'gaza' }
  ],

  etapes: [
    // Scène 0 · l'ouverture (titre, chapô, collage de drapeaux) est construite à part, avant ces étapes.
    { id: 't-carte', type: 'transition', hauteur: 70, camera: 'accroche', etat: { carte: 1 }, fondus: { carte: 1 } },

    // Scène 1 · Accroche : Kyiv et Beyrouth émettent un signal radar continu
    { id: 's1-1', camera: 'accroche', hauteur: 40, etat: { lieux: { Kyiv: 'rouge' }, radar: ['Kyiv'] } },
    { id: 's1-2', avecPrecedent: true, hauteur: 45 },
    { id: 's1-3', etat: { lieux: { Kyiv: 'gris', Beyrouth: 'rouge' }, radar: ['Kyiv', 'Beyrouth'] } },
    { id: 's1-4', avecPrecedent: true, hauteur: 30, etat: { lieux: { Kyiv: 'rouge', Beyrouth: 'rouge' } } },
    { id: 't-monde-1', type: 'transition', hauteur: 100, camera: 'monde', etat: { lieux: {}, radar: [] }, fondus: { lieux: 0.4, radar: 0.4 } },

    // Scène 2 · Le « 102e département » (carte 1), avec quelques villes nommées hors d'Europe
    { id: 's2-1', hauteur: 70, camera: 'monde', etat: { cercles: 'carte1', cartouche: 'carte1', villes: 1 }, effets: ['apparition-cercles'] },
    { id: 's2-2', etat: { compteur: 1427918 } },

    // Scène 3 · Les zones de conflit (carte 2 : taille et couleur = bilan des morts)
    { id: 's3-1' },
    { id: 's3-2', avecPrecedent: true, hauteur: 60, etat: { cercles: 'conflits', compteur: 54840, villes: 0 }, fondus: { compteur: 1, cercles: 0.6, villes: 0.4 } },
    { id: 's3-3', hauteur: 30, etat: { cercles: 'paliers', cartouche: 'carte2' }, fondus: { cercles: 0.5 } },
    { id: 't-kyiv', type: 'transition', hauteur: 100, etat: { cercles: 'kyiv' }, fondus: { cercles: 0.35 } },
    { id: 't-ukraine', type: 'transition', hauteur: 110, camera: 'ukraine',
      etat: { cercles: 'kyiv-seul', compteur: null, cartouche: null, pays: 'ukraine' },
      fondus: { cercles: 0.5, pays: 1, compteur: 0.2, cartouche: 0.2 } },

    // Scène 4 · Ukraine
    { id: 'inter-ukraine', hauteur: 40, etat: { cercles: 'aucun', lieux: { Kyiv: 'rouge' } } },
    { id: 's4-1', type: 'grand', etat: { voile: 1, lieux: { Kyiv: 'gris' } } },
    { id: 's4-2', hauteur: 30, etat: { voile: 0, lieux: { Kyiv: 'rouge' } } },
    { id: 's4-3', avecPrecedent: true, hauteur: 45, etat: { lieux: { Kyiv: 'gris', Varsovie: 'rouge' },
      frise: { ambassade: null, urneKyiv: null, urneVarsovie: null, ligne: 1, ligneEtat: 'rouge' } }, fondus: { frise: 0.6 } },
    // Le graphique se construit dès l'arrivée du paragraphe : phrase et grilles côte à côte.
    { id: 's4-4', hauteur: 60, etat: { voile: 1, graphique: 'kyiv', cartouche: 'graph-kyiv', frise: null, lieux: { Kyiv: 'gris' } },
      effets: ['construire:kyiv'], fondus: { graphique: 0.12, cartouche: 0.12 } },

    // Le bureau de vote du parking : la carte remonte, la photo arrive par le bas
    { id: 's4-5', hauteur: 40, etat: { voile: 0, graphique: null, cartouche: null, descente: 1 }, fondus: { descente: 0.55, voile: 0.3 } },
    { id: 's4-6', avecPrecedent: true, hauteur: 40 },
    { id: 't-remontee', type: 'transition', hauteur: 80, etat: { remontee: 1 } },

    // Frise du printemps 2022 (V4) : un retour en arrière. La date de chaque bloc vient de l'annexe A4.
    // Entrée : titre en très grand sur la carte voilée ; la date du bloc lu s'affiche en grand en haut à droite.
    // Kyiv, puis Varsovie, émettent un signal radar pendant toute la frise.
    { id: 'frise-titre', type: 'titre-frise', camera: 'frise', etat: { voile: 1, lieux: { Kyiv: 'gris' }, radar: ['Kyiv'],
      frise: { ambassade: null, urneKyiv: null, urneVarsovie: null, ligne: 0, ligneEtat: 'rouge' } }, fondus: { voile: 0.3, camera: 1 } },
    { id: 'frise-sous-titre', type: 'sous-titre-frise', avecPrecedent: true, hauteur: 40 },
    // L'étiquette « Ambassade de France » n'arrive qu'après le titre, avec le premier événement.
    { id: 'frise-01', type: 'frise', hauteur: 22, etat: { voile: 0, lieux: { Kyiv: 'gris' }, frise: { ambassade: 'Kyiv', urneKyiv: 'rouge' } }, fondus: { voile: 0.35, frise: [0.15, 0.6] } },
    { id: 'frise-03', type: 'frise', hauteur: 22, etat: { lieux: { Kyiv: 'gris' }, frise: { urneKyiv: 'blanc' } } },
    { id: 'frise-04', type: 'frise', hauteur: 22, etat: { lieux: { Kyiv: 'gris' } } },
    // Invasion : flèches rouges tracées depuis la Biélorussie, la Russie et la Crimée ; Kyiv bombardée.
    { id: 'frise-05', type: 'frise', hauteur: 30, etat: { lieux: { Kyiv: 'rouge' }, invasion: 1, invasionEtat: 'rouge', frappes: ['Kyiv'] },
      fondus: { invasion: [0.05, 0.75], frappes: 0.15 } },
    { id: 'frise-06', type: 'frise', hauteur: 22, etat: { lieux: { Kyiv: 'gris', Lviv: 'gris' }, invasionEtat: 'gris', frappes: [], frise: { ambassade: 'Lviv' } }, fondus: { frise: 0.6 } },
    { id: 'frise-07', type: 'frise', hauteur: 22, etat: { lieux: { Kyiv: 'gris', Lviv: 'gris', Kharkiv: 'rouge' }, frappes: ['Kharkiv'], frise: { urneKyiv: 'barree' } } },
    { id: 'frise-08', type: 'frise', hauteur: 22, etat: { lieux: { Kyiv: 'gris', Lviv: 'gris', Kharkiv: 'trace' }, frappes: [] } },
    { id: 'frise-09', type: 'frise', hauteur: 22, etat: { lieux: { Kyiv: 'gris', Lviv: 'gris', Kharkiv: 'trace', Varsovie: 'gris' }, radar: ['Kyiv', 'Varsovie'],
      frise: { ligne: 1, ligneEtat: 'rouge', urneVarsovie: 'rouge' } }, fondus: { frise: 0.7 } },
    { id: 'frise-10', type: 'frise', hauteur: 22, etat: { lieux: { Kyiv: 'gris', Lviv: 'gris', Kharkiv: 'trace', Varsovie: 'gris', Boutcha: 'rouge' },
      frise: { ligneEtat: 'gris', urneVarsovie: 'blanc' } } },
    { id: 'frise-11', type: 'frise', hauteur: 22, etat: { lieux: { Kyiv: 'gris', Lviv: 'gris', Kharkiv: 'trace', Varsovie: 'gris', Boutcha: 'trace', Kramatorsk: 'rouge' }, frappes: ['Kramatorsk'] } },
    { id: 'frise-12', type: 'frise', hauteur: 22, etat: { lieux: { Kyiv: 'gris', Lviv: 'gris', Kharkiv: 'trace', Varsovie: 'gris', Boutcha: 'trace', Kramatorsk: 'trace' }, frappes: [],
      frise: { urneVarsovie: 'rouge' } } },
    { id: 'frise-13', type: 'frise', hauteur: 22, etat: { lieux: { Kyiv: 'gris', Lviv: 'gris', Kharkiv: 'trace', Varsovie: 'gris', Boutcha: 'trace', Kramatorsk: 'trace' },
      frise: { urneVarsovie: 'blanc', ambassade: 'Kyiv' } }, fondus: { frise: 0.6 } },
    { id: 'frise-14', type: 'frise', hauteur: 22, etat: { lieux: { Kyiv: 'gris', Lviv: 'rouge', Kharkiv: 'trace', Varsovie: 'gris', Boutcha: 'trace', Kramatorsk: 'trace', Donbass: 'rouge' }, frappes: ['Lviv'] } },
    { id: 'frise-15', type: 'frise', hauteur: 35, etat: { lieux: { Kyiv: 'gris', Lviv: 'trace', Kharkiv: 'trace', Varsovie: 'gris', Boutcha: 'trace', Kramatorsk: 'trace', Donbass: 'gris' }, frappes: [],
      frise: { urneVarsovie: 'rouge' } } },

    // Sortie de la frise : la date s'en va, les flèches et les urnes s'effacent, la carte passe au noir un instant.
    { id: 't-sortie-frise', type: 'transition', hauteur: 70, etat: { voile: 1, frise: null, radar: [], invasion: 0, frappes: [], lieux: { Kyiv: 'gris' } },
      fondus: { date: [0, 0.35], voile: [0.15, 0.55], frise: [0.3, 0.6], invasion: [0.3, 0.6], radar: [0.3, 0.6] } },
    // Après la frise : retour au présent
    { id: 's4-7', hauteur: 30, camera: 'ukraine', etat: { voile: 0, lieux: { Kyiv: 'rouge' } }, fondus: { voile: 0.4, camera: 0.2 } },
    { id: 's4-8', avecPrecedent: true },
    { id: 's4-9', etat: { lieux: { Kyiv: 'rouge', Odessa: 'vide', Lviv: 'vide' } } },
    // Les candidats : carte voilée, portraits autour de la phrase, de la gauche à l'extrême droite
    // Les têtes arrivent une à une dès que le paragraphe [s4-10] entre à l'écran, restent pendant [s4-11]
    // et s'en vont une à une quand ce paragraphe quitte l'écran.
    { id: 'inter-candidats', hauteur: 35, etat: { voile: 1, lieux: { Kyiv: 'gris' }, portraits: 1 }, fondus: { voile: 0.25, portraits: [0.3, 1] },
      fondusMobile: { portraits: [0.7, 1] } },
    { id: 's4-10' },
    { id: 's4-11', hauteur: 30 },

    // Scène 5 · Liban (vol direct depuis l'Ukraine)
    { id: 't-liban', type: 'transition', hauteur: 120, camera: 'liban', etat: { voile: 0, pays: null, lieux: {}, portraits: 2 },
      fondus: { voile: 0.3, pays: 0.3, lieux: 0.3, portraits: [0, 0.3] } },
    // Après le titre, Beyrouth passe en rouge et émet un signal radar.
    { id: 'inter-liban', hauteur: 40, etat: { pays: 'liban', lieux: { Beyrouth: 'rouge' }, radar: ['Beyrouth'] } },
    { id: 's5-1', etat: { lieux: { Beyrouth: 'rouge' } } },
    { id: 's5-2', avecPrecedent: true },
    { id: 's5-3' },
    { id: 's5-4' },
    { id: 's5-5', hauteur: 30, etat: { radar: [], lieux: { Beyrouth: 'gris', Sud: 'rouge', Bekaa: 'rouge' } } },
    { id: 's5-6', avecPrecedent: true, etat: { lieux: { Beyrouth: 'rouge', Sud: 'gris', Bekaa: 'gris' } } },
    { id: 'inter-gauche', hauteur: 40, etat: { voile: 1, lieux: { Beyrouth: 'gris' } } },
    // Le graphique est entier pendant la lecture de [s5-7].
    { id: 's5-7', hauteur: 60, etat: { graphique: 'liban', cartouche: 'graph-liban' },
      effets: ['construire:liban'], fondus: { graphique: 0.1, cartouche: 0.1 } },
    { id: 's5-8' },
    // Retour sur la carte, élargie jusqu'à Gaza : l'étape démarre dès que « Ce pic atypique » entre par le bas ;
    // le graphique s'efface aussitôt, les drapeaux se plantent du nord au sud et sont tous là
    // quand le paragraphe arrive au milieu de l'écran.
    { id: 's5-9', camera: 'levant', declenche: 1, etat: { voile: 0, graphique: null, cartouche: null, pays: 'liban', drapeauxCarte: 1, lieux: { Beyrouth: 'gris' } },
      fondus: { voile: 0.12, graphique: 0.08, cartouche: 0.08, camera: [0.02, 0.32], drapeauxCarte: [0.1, 0.55] },
      fondusMobile: { drapeauxCarte: [0.45, 0.75] } },

    // Scène 6 · Shanghai, l'aparté (encadré sur fond clair) : un point et son signal radar sur la ville,
    // le nom de la Chine sur la carte, et un trait qui relie le début et la levée du confinement.
    { id: 't-shanghai', type: 'transition', hauteur: 100, camera: 'shanghai', etat: { palette: 1, pays: null, lieux: {}, drapeauxCarte: 0 },
      fondus: { palette: [0.3, 0.7], pays: 0.3, lieux: 0.3, drapeauxCarte: 0.25 } },
    { id: 'inter-shanghai', type: 'encadre', etat: { pays: 'chine', lieux: { Shanghai: 'shanghai' }, radar: ['Shanghai'], chrono: 0.15 },
      fondus: { chrono: [0.45, 1] } },
    { id: 's6-1', avecPrecedent: true, hauteur: 45, etat: { chrono: 1 }, fondus: { chrono: [0, 0.75] } },
    { id: 't-monde-2', type: 'transition', hauteur: 110, camera: 'monde', etat: { palette: 0, pays: null, lieux: {}, radar: [], chrono: 0 },
      fondus: { palette: [0.3, 0.7], pays: 0.3, lieux: 0.3, radar: 0.3, chrono: 0.25 } },

    // Scène 7 · Conclusion
    // Un point rouge sur chacun des 210 postes consulaires, de l'ouest vers l'est, petit à petit
    // pendant [s7-1] et [s7-2].
    { id: 's7-1', hauteur: 30, etat: { urnes: 0.55 }, fondus: { urnes: [0, 1] } },
    { id: 's7-2', avecPrecedent: true, etat: { urnes: 1 }, fondus: { urnes: [0, 1] } },
    // Kyiv et Beyrouth : un point rouge plus marqué et un signal radar, sans leur nom.
    { id: 's7-3', hauteur: 30, etat: { lieux: { Kyiv: 'pointRouge', Beyrouth: 'pointRouge' }, radar: ['Kyiv', 'Beyrouth'] } },
    { id: 's7-4', avecPrecedent: true, hauteur: 70, etat: { carte: 0 }, fondus: { carte: 1 } }
    // Scène 8 · Méthode et crédits : hors séquence, défilement normal.
  ]
};
