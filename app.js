/*
  app.js · moteur du récit au défilement.

  Principe : tout l'état visuel (caméra, cercles, lieux, graphiques, voiles)
  est une fonction de la position de défilement, lissée par GSAP ScrollTrigger
  (scrub). Rien ne dépend de l'historique : en remontant, chaque état se défait.
  Seules exceptions, prévues par la maquette : l'allumage du rouge (250 ms) et
  son extinction vers le gris (400 ms), en transitions CSS déclenchées par le
  changement de bloc actif, et l'ondulation lente des drapeaux d'ouverture.

  Rien ici n'est éditorial : le texte vient de contenu.js, les données de
  donnees.js, l'enchaînement des étapes de scenes.js.
*/
(function () {
  'use strict';
  var racine = document.documentElement;
  function echec(e) {
    racine.classList.remove('anim');
    if (e) console.error('[récit] animation désactivée, texte seul :', e);
  }
  if (!window.d3 || !window.topojson || !window.gsap || !window.ScrollTrigger || !window.MONDE_110 || !window.MONDE_50) {
    echec('bibliothèque ou fond de carte manquant');
    return;
  }
  try { demarrer(); } catch (e) { echec(e); }

  function demarrer() {
    var d3 = window.d3, gsap = window.gsap, ScrollTrigger = window.ScrollTrigger, topojson = window.topojson;
    gsap.registerPlugin(ScrollTrigger);
    var D = window.DONNEES, S = window.SCENES, T = window.TEXTES, L = window.LIBELLES;
    var reduit = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var fr = new Intl.NumberFormat('fr-FR');
    var NS = 'http://www.w3.org/2000/svg';

    var C = { fond: '#0B0B0C', terres: '#18181B', frontieres: '#34343A', texte: '#ECE9E4', texte2: '#A8A5A0',
      texte3: '#8C8984', rouge: '#FF3B2F', gris: '#68686F', p: [null, '#A8372D', '#E3402F', '#FF8070'] };
    var CL = { fond: '#F2F0EB', terres: '#DEDAD2', frontieres: '#F2F0EB', encre: '#111112', rouge: '#C8231A' };

    // ---------- Outils ----------
    function clamp(x, a, b) { a = a === undefined ? 0 : a; b = b === undefined ? 1 : b; return x < a ? a : x > b ? b : x; }
    function lerp(a, b, t) { return a + (b - a) * t; }
    function lisse(t) { return d3.easeCubicInOut(clamp(t)); }
    function sortie(t) { return d3.easeCubicOut(clamp(t)); }
    function svg(tag, attrs, parent) {
      var n = document.createElementNS(NS, tag);
      if (attrs) Object.keys(attrs).forEach(function (k) { n.setAttribute(k, attrs[k]); });
      if (parent) parent.appendChild(n);
      return n;
    }
    function el(tag, cls, parent, texte) {
      var n = document.createElement(tag);
      if (cls) n.className = cls;
      if (texte !== undefined) n.textContent = texte;
      if (parent) parent.appendChild(n);
      return n;
    }
    // Écrit un style ou un attribut seulement s'il change (60 images par seconde).
    function poser(n, cle, val) {
      var c = n.__c || (n.__c = {});
      if (c[cle] === val) return;
      c[cle] = val;
      if (cle.charAt(0) === '@') n.setAttribute(cle.slice(1), val);
      else if (cle === 'transform') n.style.transform = val;
      else if (cle === 'etat') n.setAttribute('data-etat', val);
      else n.style[cle] = val;
    }
    function opacite(n, o) { poser(n, 'opacity', o <= 0.001 ? '0' : o >= 0.999 ? '1' : o.toFixed(3)); poser(n, 'visibility', o <= 0.001 ? 'hidden' : 'visible'); }
    function monte(n, o) { poser(n, 'transform', reduit ? 'none' : 'translateY(' + ((1 - o) * 12).toFixed(1) + 'px)'); }
    function texteDe(id) { return (T[id] || []).join('\n'); }
    function docTop(n) { var y = 0; while (n) { y += n.offsetTop; n = n.offsetParent; } return y; }
    function norm(s) { return String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); }

    // ---------- Dimensions ----------
    var W = 0, H = 0, mobile = false, dpr = 1, actFrac = 0.5;
    function dimensions() {
      W = racine.clientWidth; H = window.innerHeight;
      mobile = W < 768; actFrac = mobile ? 0.78 : 0.62;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
    }
    dimensions();

    // ---------- Fond de carte (world-atlas) ----------
    // Frontières internationalement reconnues : la Crimée, rattachée à la Russie
    // dans le fichier, est replacée dans la géométrie de l'Ukraine.
    function corrigerCrimee(topo) {
      var geoms = topo.objects.countries.geometries;
      var ru = geoms.filter(function (g) { return g.properties && g.properties.name === 'Russia'; })[0];
      var ua = geoms.filter(function (g) { return g.properties && g.properties.name === 'Ukraine'; })[0];
      if (!ru || !ua || ru.type !== 'MultiPolygon') return;
      var simferopol = [34.1, 44.95];
      var i = ru.arcs.findIndex(function (poly) { return d3.geoContains(topojson.feature(topo, { type: 'Polygon', arcs: poly }), simferopol); });
      if (i < 0) return;
      var crimee = ru.arcs.splice(i, 1)[0];
      if (ua.type === 'Polygon') { ua.type = 'MultiPolygon'; ua.arcs = [ua.arcs]; }
      ua.arcs.push(crimee);
    }
    function preparer(topo) {
      corrigerCrimee(topo);
      var obj = topo.objects.countries;
      var pays = topojson.feature(topo, obj).features;
      pays.forEach(function (f) { f.bornes = d3.geoBounds(f); });
      var mesh = topojson.mesh(topo, obj, function (a, b) { return a !== b; });
      var lignes = mesh.coordinates.map(function (c) {
        var x0 = 999, y0 = 999, x1 = -999, y1 = -999;
        c.forEach(function (p) { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; });
        return { type: 'LineString', coordinates: c, bornes: [[x0, y0], [x1, y1]] };
      });
      return { pays: pays, lignes: lignes };
    }
    var A110 = preparer(window.MONDE_110), A50 = preparer(window.MONDE_50);

    // ---------- Lieux (annexe A6) ----------
    var lieux = {};
    D.A6.forEach(function (l) { lieux[l.lieu] = l; });

    // ---------- Caméra ----------
    // Une caméra = un point (lon, lat) posé en (ax, ay) de l'écran, à l'échelle k.
    // La projection Equal Earth pivote pour que sa longitude centrale soit celle de la vue.
    var proj0 = d3.geoEqualEarth().rotate([0, 0]).scale(1).translate([0, 0]);
    function resoudre(def) {
      var d = Object.assign({}, def, (mobile && def.mobile) || {});
      var z = d.zone, zw = (z[2] - z[0]) * W, zh = (z[3] - z[1]) * H;
      var pts = (d.points || []).slice();
      (d.lieux || []).forEach(function (n) { pts.push([lieux[n].lon, lieux[n].lat]); });
      (d.pays || []).forEach(function (id) {
        var f = A50.pays.filter(function (p) { return String(p.id) === String(id); })[0];
        if (!f) return;
        var b = f.bornes;
        pts.push([b[0][0], b[0][1]], [b[1][0], b[1][1]], [b[0][0], b[1][1]], [b[1][0], b[0][1]]);
      });
      var ax = (z[0] + z[2]) / 2, ay = (z[1] + z[3]) / 2, lon0, lat0, k, pr;
      if (d.centre) {
        lon0 = d.centre[0]; lat0 = d.centre[1];
        pr = d3.geoEqualEarth().rotate([-lon0, 0]).scale(1).translate([0, 0]);
        if (d.largeurKm) {
          var dl = d.largeurKm / 2 / (111.32 * Math.cos(lat0 * Math.PI / 180));
          k = zw / (pr([lon0 + dl, lat0])[0] - pr([lon0 - dl, lat0])[0]);
        } else {
          var c = pr([lon0, lat0]); k = Infinity;
          pts.forEach(function (p) {
            var q = pr(p), dx = Math.abs(q[0] - c[0]), dy = Math.abs(q[1] - c[1]);
            if (dx > 1e-9) k = Math.min(k, zw / 2 / dx);
            if (dy > 1e-9) k = Math.min(k, zh / 2 / dy);
          });
        }
      } else {
        lon0 = d3.mean(pts, function (p) { return p[0]; });
        var bb;
        for (var it = 0; it < 4; it++) {
          pr = d3.geoEqualEarth().rotate([-lon0, 0]).scale(1).translate([0, 0]);
          var qs = pts.map(function (p) { return pr(p); });
          bb = [d3.min(qs, function (q) { return q[0]; }), d3.min(qs, function (q) { return q[1]; }),
                d3.max(qs, function (q) { return q[0]; }), d3.max(qs, function (q) { return q[1]; })];
          var cen = pr.invert([(bb[0] + bb[2]) / 2, (bb[1] + bb[3]) / 2]);
          lon0 = cen[0]; lat0 = cen[1];
        }
        k = Math.min(zw / (bb[2] - bb[0]), zh / (bb[3] - bb[1]));
        if (d.aligner === 'haut') ay = z[1] + ((bb[3] - bb[1]) * k / 2) / H;
      }
      return { lon: lon0, lat: lat0, k: k, ax: ax, ay: ay };
    }
    var CAM = {}, kMonde = 1;
    function cameras() {
      Object.keys(S.cameras).forEach(function (n) { CAM[n] = resoudre(S.cameras[n]); });
      kMonde = CAM.monde ? CAM.monde.k : 300;
      interpCache = {};
    }
    var interpCache = {};
    function versVue(c) { var p = proj0([c.lon, c.lat]); return [p[0], p[1], W / c.k]; }
    function interpCamera(na, nb, t) {
      var a = CAM[na], b = CAM[nb];
      if (na === nb || t >= 1) return b;
      if (t <= 0) return a;
      var cle = na + '>' + nb;
      var iz = interpCache[cle] || (interpCache[cle] = d3.interpolateZoom(versVue(a), versVue(b)));
      var v = iz(t), ll = proj0.invert([v[0], v[1]]);
      return { lon: ll[0], lat: ll[1], k: W / v[2], ax: lerp(a.ax, b.ax, t), ay: lerp(a.ay, b.ay, t) };
    }
    var proj = d3.geoEqualEarth();
    function poserCamera(c) {
      proj.rotate([-c.lon, 0]).scale(c.k).translate([0, 0]);
      var p = proj([c.lon, c.lat]);
      proj.translate([c.ax * W - p[0], c.ay * H - p[1]]);
    }

    // ---------- Calques ----------
    var scene = document.getElementById('scene');
    var monde = document.getElementById('monde');
    var canvas = document.getElementById('carte-canvas');
    var ctx = canvas.getContext('2d');
    var chemin = d3.geoPath(proj, ctx);
    var carteSvg = document.getElementById('carte-svg');
    var voile = document.getElementById('voile');
    var abri = document.getElementById('abri');
    var visuel = document.getElementById('visuel');
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', L.aria.carte);

    function dimensionnerCanvas() {
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
    }
    function bornesVue() {
      var lo = [], la = [];
      for (var i = 0; i <= 4; i++) for (var j = 0; j <= 4; j++) {
        var s = [W * i / 4, H * j / 4], q = proj.invert(s);
        if (!q || !isFinite(q[0]) || !isFinite(q[1]) || Math.abs(q[1]) > 89) return null;
        var r = proj(q);
        if (!r || Math.abs(r[0] - s[0]) > 2 || Math.abs(r[1] - s[1]) > 2) return null;
        lo.push(q[0]); la.push(q[1]);
      }
      var m = 3;
      return [[d3.min(lo) - m, d3.min(la) - m], [d3.max(lo) + m, d3.max(la) + m]];
    }
    function coupe(b, v) {
      if (b[0][0] > b[1][0]) return true;           // traverse l'antiméridien
      return !(b[1][0] < v[0][0] || b[0][0] > v[1][0] || b[1][1] < v[0][1] || b[0][1] > v[1][1]);
    }
    function dessinerTerres(couleurs) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      var fin = proj.scale() > kMonde * 1.8;            // 50m pour les vues rapprochées, 110m pour le monde
      var atlas = fin ? A50 : A110;
      var vue = fin ? bornesVue() : null;
      ctx.beginPath();
      atlas.pays.forEach(function (f) { if (!vue || coupe(f.bornes, vue)) chemin(f); });
      ctx.fillStyle = couleurs.terres; ctx.fill();
      ctx.beginPath();
      atlas.lignes.forEach(function (l) { if (!vue || coupe(l.bornes, vue)) chemin(l); });
      ctx.strokeStyle = couleurs.frontieres; ctx.lineWidth = 0.5; ctx.stroke();
    }

    // Groupes SVG de la carte
    var gPays = svg('g', { 'class': 'g-pays' }, carteSvg);
    var gPostes = svg('g', { 'class': 'g-postes' }, carteSvg);
    var gKyiv2 = svg('g', { 'class': 'g-kyiv2' }, carteSvg);
    var gUrnes = svg('g', { 'class': 'g-urnes' }, carteSvg);
    var gInvasion = svg('g', { 'class': 'g-invasion' }, carteSvg);
    var gFrise = svg('g', { 'class': 'g-frise' }, carteSvg);
    var gFrappes = svg('g', { 'class': 'g-frappes' }, carteSvg);
    var gLieux = svg('g', { 'class': 'g-lieux' }, carteSvg);
    var gOnde = svg('g', { 'class': 'g-onde' }, carteSvg);
    var gVilles = svg('g', { 'class': 'g-villes' }, carteSvg);
    var gDrapeaux = svg('g', { 'class': 'g-drapeaux' }, carteSvg);

    // ---------- Postes consulaires (cartes 1 et 2) ----------
    // Carte 1 : surface proportionnelle aux inscrits (42 px pour Genève).
    // Carte 2 : surface proportionnelle au bilan national des morts (42 px pour Kyiv).
    // Sur téléphone, le monde fait 390 px de large : tous les rayons sont divisés par deux
    // (les surfaces restent proportionnelles entre elles, les légendes suivent).
    var REF = D.reference, REFM = D.referenceMorts;
    function echelle() { return mobile ? 0.5 : 1; }
    function rayon(n) { return Math.max(D.rayonMinimal, REF.rayon * echelle() * Math.sqrt(n / REF.inscrits)); }
    function rayonMorts(n) { return Math.max(D.rayonMinimal, REFM.rayon * echelle() * Math.sqrt(n / REFM.morts)); }
    var conflits = {};
    D.A2.forEach(function (r) { conflits[norm(r[0])] = r; });
    var postes = [], pris = {};
    function infoConflit(r) { return { morts: r[5], palier: r[6], criminelles: r[7] }; }
    (D.A1 || []).forEach(function (r) {
      var c = conflits[norm(r[0])];
      if (c) pris[norm(r[0])] = true;
      postes.push({ nom: r[0], pays: r[1], inscrits: r[2], lon: r[3], lat: r[4], a1: true, conflit: c ? infoConflit(c) : null });
    });
    D.A2.forEach(function (r) {
      if (pris[norm(r[0])]) return;
      if (D.A1 && D.A1.length) console.warn('[récit] poste de l’annexe A2 absent de l’onglet A1 :', r[0]);
      postes.push({ nom: r[0], pays: r[1], inscrits: r[4], lon: r[2], lat: r[3], a1: false, conflit: infoConflit(r) });
    });
    if (D.A1 && D.A1.length) {
      var somme = d3.sum(D.A1, function (r) { return r[2]; });
      if (somme !== D.totalInscrits2022 || D.A1.length !== 210) console.warn('[récit] contrôle A1 :', D.A1.length, 'postes,', somme, 'inscrits');
    }
    postes.sort(function (a, b) { return b.inscrits - a.inscrits; });   // grands dessous, petits dessus
    var rangA1 = 0, nA1 = postes.filter(function (p) { return p.a1; }).length;
    postes.forEach(function (p) {
      p.rang = p.a1 ? rangA1++ : -1;
      p.g = svg('g', null, gPostes);
      p.c = svg('circle', { 'class': 'poste', r: 0 }, p.g);
      if (p.conflit && p.conflit.palier === 3) p.anneau = svg('circle', { 'class': 'anneau' }, p.g);
      p.estKyiv = norm(p.nom) === 'kyiv';
    });
    var kyivPoste = postes.filter(function (p) { return p.estKyiv; })[0];
    var kyivBlanc = svg('circle', { 'class': 'anneau-blanc' }, gKyiv2);
    var kyivEtiq = svg('g', null, gKyiv2);
    svg('text', { 'class': 'kyiv-nom', y: -4 }, kyivEtiq).textContent = 'Kyiv';
    svg('text', { 'class': 'kyiv-bilan', y: 15 }, kyivEtiq).textContent = texteDe('carte2-etiquette-kyiv');
    function rayons() {
      postes.forEach(function (p) { p.r = rayon(p.inscrits); p.rm = p.conflit ? rayonMorts(p.conflit.morts) : p.r; });
      postes.forEach(function (p) { var l = lieux[p.nom] || lieux[Object.keys(lieux).filter(function (n) { return norm(n) === norm(p.nom); })[0]]; if (l) l.rPoste = p.r; });
      var b1 = cartouches.carte1.querySelector('.cartouche-legende'), b2 = cartouches.carte2.querySelector('.cartouche-legende');
      b1.innerHTML = ''; b2.innerHTML = '';
      legendeTailles(b1, [1000, 10000, 100000], rayon, L.legendeTailles, L.legendeTaillesTitre, C.rouge);
      legendeTailles(b2, [1000, 10000, 40000], rayonMorts, L.legendeMorts, L.legendeMortsTitre, C.p[2]);
      legendePaliers(b2);
    }

    // Sur téléphone, la carte est petite : on garde une ville sur deux pour ne pas surcharger.
    var VILLES_MOBILE = ['Los-Angeles', 'Buenos-Aires', 'Dakar', 'Tananarive', 'Dubai', 'Tokyo'];
    Object.keys(L.villesCarte1 || {}).filter(function (k) { return !mobile || VILLES_MOBILE.indexOf(k) !== -1; }).forEach(function (nomPoste) {
      var p = postes.filter(function (x) { return norm(x.nom) === norm(nomPoste); })[0];
      if (!p) { console.warn('[récit] ville absente de l’annexe A1 :', nomPoste); return; }
      p.ville = svg('text', { 'class': 'ville', dy: '0.35em' }, gVilles);
      p.ville.setAttribute('class', 'ville');
      p.ville.textContent = L.villesCarte1[nomPoste];
    });
    var BASE = { o: 0, s: 0, r: 0, coul: C.rouge, tirets: 0, anneau: 0, blanc: 0, etiq: 0 };
    function cible(mode, p) {
      var x = Object.assign({}, BASE);
      var cf = p.conflit;
      x.r = p.r;
      if (mode === 'carte1') { if (p.a1) { x.o = 1; x.s = 1; } }
      else if (mode === 'conflits') { if (cf) { x.o = 1; x.s = 1; } }
      else if (mode === 'paliers' || mode === 'kyiv' || mode === 'kyiv-seul') {
        if (cf && (mode !== 'kyiv-seul' || p.estKyiv)) {
          x.o = mode === 'kyiv' && !p.estKyiv ? 0.25 : 1; x.s = 1; x.r = p.rm;
          x.coul = C.p[cf.palier]; x.tirets = cf.criminelles ? 1 : 0; x.anneau = cf.palier === 3 ? 1 : 0;
          if (p.estKyiv && mode !== 'paliers') { x.blanc = 1; x.etiq = mode === 'kyiv' ? 1 : 0; }
        }
      }
      return x;
    }

    // ---------- Lieux, régions, noms de pays ----------
    var GEOM = {   // rayon du point, opacité de l'étiquette, selon l'état
      rouge: { r: 3, lab: 1 }, gris: { r: 3, lab: 1 }, vide: { r: 5, lab: 1 }, discret: { r: 3, lab: 0 },
      trace: { r: 2, lab: 0 }, etiquette: { r: 0, lab: 1 }, shanghai: { r: 4, lab: 1 }, pointRouge: { r: 4.5, lab: 0 }
    };
    Object.keys(lieux).forEach(function (nom) {
      var l = lieux[nom];
      l.g = svg('g', { 'class': l.type === 'région' ? 'region' : 'lieu' }, gLieux);
      if (l.type === 'région') {
        l.t = svg('text', { 'text-anchor': 'middle', dy: '0.35em' }, l.g); l.t.textContent = nom;
      } else {
        l.radar = svg('g', { 'class': 'radar-g' }, l.g);
        svg('circle', { 'class': 'radar-onde', r: 22 }, l.radar);
        svg('circle', { 'class': 'radar-onde b', r: 22 }, l.radar);
        l.pt = svg('circle', { 'class': 'point', r: 3 }, l.g);
        l.lab = svg('g', null, l.g);
        var gauche = nom === 'Boutcha';   // à droite du point, sauf Boutcha, collée à Kyiv
        l.t = svg('text', { x: gauche ? -8 : 8, dy: '0.35em', 'text-anchor': gauche ? 'end' : 'start' }, l.lab);
        l.t.textContent = nom;
        if (nom === 'Shanghai') {
          l.sous = svg('text', { 'class': 'sous', x: 18, y: 20 }, l.lab);
          l.sous.textContent = texteDe('s6-etiquette');
        }
      }
    });
    var paysG = {};
    Object.keys(S.etiquettesPays).forEach(function (cle) {
      var g = svg('g', { 'class': 'pays-' + cle }, gPays);
      paysG[cle] = { g: g, items: S.etiquettesPays[cle].map(function (e) {
        var t = svg('text', { 'class': 'pays-etiquette' + (e.mer ? ' mer' : ''), 'text-anchor': 'middle', dy: '0.35em' }, g);
        t.textContent = L.pays[e.cle];
        return { e: e, t: t };
      }) };
    });
    var onde = svg('circle', { 'class': 'onde', r: 0 }, gOnde);

    // ---------- Drapeaux plantés sur la carte ([s5-9]) ----------
    var DESSINS_DRAPEAUX = {
      palestine: '<rect width="36" height="8" fill="#000"/><rect y="8" width="36" height="8" fill="#fff"/><rect y="16" width="36" height="8" fill="#149954"/><polygon points="0,0 13,12 0,24" fill="#E4312B"/>',
      israel: '<rect width="36" height="24" fill="#fff"/><rect y="3" width="36" height="3.2" fill="#0038B8"/><rect y="17.8" width="36" height="3.2" fill="#0038B8"/>' +
        '<polygon points="18,7.4 21.6,13.6 14.4,13.6" fill="none" stroke="#0038B8" stroke-width="1"/><polygon points="18,16.6 21.6,10.4 14.4,10.4" fill="none" stroke="#0038B8" stroke-width="1"/>',
      liban: '<rect width="36" height="6" fill="#EE161F"/><rect y="6" width="36" height="12" fill="#fff"/><rect y="18" width="36" height="6" fill="#EE161F"/>' +
        '<path d="M18 7.2 L21.6 11.2 H20 L23 14.6 H20.2 L22.4 16.8 H13.6 L15.8 14.6 H13 L16 11.2 H14.4 Z" fill="#00A651"/><rect x="17.4" y="16.6" width="1.2" height="1.4" fill="#00A651"/>',
      syrie: '<rect width="36" height="8" fill="#007A3D"/><rect y="8" width="36" height="8" fill="#fff"/><rect y="16" width="36" height="8" fill="#000"/>' +
        [11.4, 18, 24.6].map(function (x) { return '<polygon points="' + etoilePts(x, 12.2, 2.6) + '" fill="#CE1126"/>'; }).join('')
    };
    function etoilePts(cx, cy, r) {
      var p = [];
      for (var i = 0; i < 10; i++) { var a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.382 : r; p.push((cx + rr * Math.cos(a)).toFixed(2) + ',' + (cy + rr * Math.sin(a)).toFixed(2)); }
      return p.join(' ');
    }
    // Ils se plantent l'un après l'autre, du nord au sud.
    var listeDrapeaux = (S.drapeauxCarte || []).slice().sort(function (a, b) { return b.lat - a.lat; });
    var drapeauxCarte = listeDrapeaux.map(function (d) {
      var g = svg('g', { 'class': 'drapeau-carte' }, gDrapeaux);
      var corps = svg('g', null, g);
      var mat = mobile ? 50 : 76, ech = mobile ? 0.95 : 1.45;
      svg('line', { 'class': 'hampe', x1: 0, y1: 0, x2: 0, y2: -mat }, corps);
      var fl = svg('g', { transform: 'translate(0,-' + mat + ') scale(' + ech + ')', filter: 'url(#f-carte-drapeau)' }, corps);
      fl.innerHTML = '<rect x="-1.5" y="-1.5" width="39" height="27" fill="#F4F0E5"/>' + DESSINS_DRAPEAUX[d.drapeau];
      svg('circle', { 'class': 'pied', r: 2.5 }, g);
      if (d.etiquette) { var t = svg('text', { 'class': 'drapeau-etiq', x: -8, y: 4, 'text-anchor': 'end' }, g); t.textContent = L.pays[d.etiquette]; }
      return { d: d, g: g, corps: corps };
    });
    var defsCarte = svg('defs', null, carteSvg);
    defsCarte.innerHTML = '<filter id="f-carte-drapeau" color-interpolation-filters="sRGB"><feColorMatrix type="saturate" values="0.7"/><feComponentTransfer><feFuncR type="linear" slope="0.9"/><feFuncG type="linear" slope="0.9"/><feFuncB type="linear" slope="0.9"/></feComponentTransfer></filter>';
    function majDrapeauxCarte(A, B, fd, camBouge) {
      var v = lerp(A.drapeauxCarte || 0, B.drapeauxCarte || 0, fd);
      poser(gDrapeaux, 'display', v > 0.001 ? '' : 'none');
      if (v <= 0.001) return;
      drapeauxCarte.forEach(function (x, k) {
        // L'un après l'autre : chaque drapeau tombe et se plante dans la carte.
        var n = drapeauxCarte.length, pas = 0.2;
        var p = reduit ? (v > 0.5 ? 1 : 0) : clamp(v * (1 + pas * (n - 1)) - k * pas);
        var q = proj([x.d.lon, x.d.lat]);
        poser(x.g, '@transform', 'translate(' + q[0].toFixed(1) + ',' + q[1].toFixed(1) + ')');
        poser(x.g, '@opacity', clamp(p * 3).toFixed(3));
        poser(x.corps, '@transform', 'translate(0,' + (-(1 - d3.easeCubicIn(p)) * 120).toFixed(1) + ')');
      });
    }

    // ---------- Shanghai : du début du confinement à sa levée, un trait qui relie deux dates ----------
    var chrono = el('div', 'chrono-shanghai', visuel);
    chrono.setAttribute('aria-hidden', 'true');
    var chronoTrait = el('div', 'chrono-trait', chrono);
    var chronoPlein = el('div', 'chrono-plein', chronoTrait);
    var chronoDates = ['shanghai-debut', 'shanghai-fin'].map(function (id, k) {
      var b = el('div', 'chrono-date chrono-date--' + (k ? 'fin' : 'debut'), chrono);
      var ls = (window.TEXTES || {})[id] || [];
      el('i', 'chrono-point', b);
      el('p', 'chrono-jour', b, ls[0] || '');
      el('p', 'chrono-texte', b, ls.slice(1).join(' '));
      return b;
    });
    function majChrono(A, B, fc) {
      var v = lerp(A.chrono || 0, B.chrono || 0, fc);
      opacite(chrono, Math.min(1, v * 8));
      if (v <= 0.001) return;
      var trace = reduit ? (v > 0 ? 1 : 0) : clamp((v - 0.12) / 0.8);
      poser(chronoPlein, 'transform', 'scaleX(' + trace.toFixed(4) + ')');
      opacite(chronoDates[0], reduit ? 1 : clamp(v / 0.12));
      opacite(chronoDates[1], reduit ? (v > 0 ? 1 : 0) : clamp((trace - 0.92) / 0.08));
    }

    // ---------- Conclusion : un point rouge sur chaque poste consulaire ----------
    var urnesMonde = null;
    function construireUrnes() {
      if (urnesMonde) return;
      var ordre = postes.filter(function (p) { return p.a1; }).slice().sort(function (a, b) { return a.lon - b.lon; });
      urnesMonde = ordre.map(function (p, i) {
        var u = svg('circle', { 'class': 'point-poste', r: 0 }, gUrnes);
        return { p: p, u: u, rang: i / Math.max(1, ordre.length - 1) };
      });
    }
    function majUrnes(A, B, fu, camBouge) {
      var v = lerp(A.urnes || 0, B.urnes || 0, fu);
      poser(gUrnes, 'display', v > 0.001 ? '' : 'none');
      if (v <= 0.001) { if (urnesMonde) urnesMonde.forEach(function (x) { x.__ok = false; }); return; }
      construireUrnes();
      var r = mobile ? 1.8 : 3;
      urnesMonde.forEach(function (x) {
        // De l'ouest vers l'est
        var o = reduit ? v : clamp((v - x.rang * 0.88) / 0.1);
        if (camBouge || !x.__ok) { var q = proj([x.p.lon, x.p.lat]); x.__ok = true; poser(x.u, '@cx', q[0].toFixed(1)); poser(x.u, '@cy', q[1].toFixed(1)); }
        poser(x.u, '@r', (r * Math.min(1, o * 1.6)).toFixed(2));
        poser(x.u, '@opacity', (0.72 * o).toFixed(3));
        poser(x.u, 'display', o > 0.001 ? '' : 'none');
      });
    }

    // ---------- Frise (V4) : ambassade, urnes, ligne Kyiv-Varsovie ----------
    // Pictogramme d'urne : une boîte carrée avec sa fente, et une petite enveloppe penchée vers la fente.
    var DESSIN_URNE = '<rect class="caisse" x="-7" y="-2.5" width="14" height="12"/>' +
      '<rect class="fente" x="-3.6" y="-3.6" width="7.2" height="2.2"/>' +
      '<g class="enveloppe" transform="translate(-1.6,-8.6) rotate(-26)"><rect x="-4.8" y="-3.3" width="9.6" height="6.6"/><path d="M-4.8 -3.3 L0 0.4 L4.8 -3.3"/></g>';
    function urne(parent, cls) {
      var g = svg('g', { 'class': 'urne ' + (cls || '') }, parent);
      g.innerHTML = DESSIN_URNE + '<path class="croix" d="M-10 -14 L10 11 M10 -14 L-10 11"/>';
      return g;
    }

    // ---------- Invasion russe du 24 février 2022 : flèches rouges ([frise-05]) ----------
    // Axes dessinés d'après les cartes de l'offensive (positions de dessin, pas des données).
    var AXES_INVASION = [
      [[28.4, 51.95], [30.15, 50.72]],     // depuis la Biélorussie, vers Kyiv
      [[33.6, 52.25], [31.75, 51.0]],      // depuis la Russie, vers Tchernihiv et l'est de Kyiv
      [[36.9, 50.75], [36.3, 50.08]],      // vers Kharkiv
      [[39.3, 48.35], [37.75, 48.05]],     // depuis le Donbass
      [[33.75, 45.75], [33.0, 46.6]],      // depuis la Crimée, vers Kherson
      [[35.0, 45.7], [35.45, 46.82]]       // depuis la Crimée, vers Melitopol
    ];
    var invasion = AXES_INVASION.map(function (a) {
      var g = svg('g', { 'class': 'invasion' }, gInvasion);
      var forme = svg('path', { 'class': 'invasion-fleche' }, g);
      return { a: a, g: g, forme: forme };
    });
    // Une flèche de carte d'état-major : un corps qui s'élargit de la queue vers la pointe,
    // et une pointe nette, posée dans l'axe de la courbe, qui avance avec le tracé.
    function dessinFleche(P0, P1, P2, p) {
      var n = 28, pts = [];
      for (var i = 0; i <= n; i++) {
        var t = p * i / n, u = 1 - t;
        pts.push([u * u * P0[0] + 2 * u * t * P1[0] + t * t * P2[0], u * u * P0[1] + 2 * u * t * P1[1] + t * t * P2[1]]);
      }
      var cum = [0];
      for (var j = 1; j < pts.length; j++) cum.push(cum[j - 1] + Math.hypot(pts[j][0] - pts[j - 1][0], pts[j][1] - pts[j - 1][1]));
      var L = cum[cum.length - 1];
      if (L < 4) return '';
      var hl = Math.min(17, L * 0.45), hw = 10, wq = 1.2, wc = 4.6;
      var bout = pts[pts.length - 1], k = pts.length - 1;
      while (k > 0 && L - cum[k] < hl) k--;
      var cou = pts[k], dx = bout[0] - cou[0], dy = bout[1] - cou[1], dl = Math.hypot(dx, dy) || 1, nx = -dy / dl, ny = dx / dl;
      var gauche = [], droite = [];
      for (var m = 0; m <= k; m++) {
        var a = pts[Math.max(0, m - 1)], c = pts[Math.min(k, m + 1)], tx = c[0] - a[0], ty = c[1] - a[1], tl = Math.hypot(tx, ty) || 1;
        var w = wq + (wc - wq) * (cum[m] / Math.max(1, cum[k]));
        gauche.push([pts[m][0] - ty / tl * w, pts[m][1] + tx / tl * w]);
        droite.push([pts[m][0] + ty / tl * w, pts[m][1] - tx / tl * w]);
      }
      var f = function (q) { return q[0].toFixed(1) + ' ' + q[1].toFixed(1); };
      var d = 'M' + f(gauche[0]);
      gauche.forEach(function (q, i2) { if (i2) d += ' L' + f(q); });
      d += ' L' + f([cou[0] + nx * hw, cou[1] + ny * hw]) + ' L' + f(bout) + ' L' + f([cou[0] - nx * hw, cou[1] - ny * hw]);
      for (var r = droite.length - 1; r >= 0; r--) d += ' L' + f(droite[r]);
      return d + ' Z';
    }
    function majInvasion(A, B, fi) {
      var v = lerp(A.invasion || 0, B.invasion || 0, fi);
      poser(gInvasion, 'display', v > 0.001 ? '' : 'none');
      if (v <= 0.001) return;
      var etat = (B.invasion ? B.invasionEtat : A.invasionEtat) || 'rouge';
      invasion.forEach(function (x, k) {
        var p = reduit ? (v > 0.5 ? 1 : 0) : clamp(v * 1.5 - k * 0.1);
        var d = proj(x.a[0]), f = proj(x.a[1]);
        var mx = (d[0] + f[0]) / 2, my = (d[1] + f[1]) / 2, dx = f[0] - d[0], dy = f[1] - d[1], l = Math.hypot(dx, dy) || 1;
        var c = [mx - dy / l * l * 0.14, my + dx / l * l * 0.14];
        poser(x.forme, '@d', p > 0.02 ? dessinFleche(d, c, f, p) : '');
        poser(x.g, 'etat', etat);
      });
    }

    // ---------- Bombardements : éclairs d'impact autour d'une ville ----------
    // Un rond hérissé de pics (une explosion stylisée), et un second, plus petit, décalé.
    function eclat(r1, r2, n) {
      var p = [];
      for (var i = 0; i < 2 * n; i++) { var a = -Math.PI / 2 + i * Math.PI / n, r = i % 2 ? r2 : r1; p.push((r * Math.cos(a)).toFixed(2) + ',' + (r * Math.sin(a)).toFixed(2)); }
      return p.join(' ');
    }
    var frappes = {};
    function frappesDe(nom) {
      if (frappes[nom]) return frappes[nom];
      var g = svg('g', { 'class': 'frappes' }, gFrappes);
      [[0, 0, 1, 0], [15, -11, 0.55, 0.7]].forEach(function (e) {
        var b = svg('g', { 'class': 'eclat', transform: 'translate(' + e[0] + ',' + e[1] + ') scale(' + e[2] + ')' }, g);
        var a = svg('g', { 'class': 'eclat-anim' }, b);
        a.style.animationDelay = e[3] + 's';
        svg('polygon', { 'class': 'eclat-pics', points: eclat(17, 9.5, 12) }, a);
        svg('circle', { 'class': 'eclat-coeur', r: 7 }, a);
      });
      return (frappes[nom] = g);
    }
    function majFrappes(A, B, ff) {
      var noms = {};
      (A.frappes || []).forEach(function (n) { noms[n] = 1; });
      (B.frappes || []).forEach(function (n) { noms[n] = 1; });
      Object.keys(frappes).forEach(function (n) { if (!noms[n]) poser(frappes[n], 'display', 'none'); });
      if (reduit) return;
      Object.keys(noms).forEach(function (n) {
        var o = lerp((A.frappes || []).indexOf(n) !== -1 ? 1 : 0, (B.frappes || []).indexOf(n) !== -1 ? 1 : 0, ff);
        var g = frappesDe(n), q = proj([lieux[n].lon, lieux[n].lat]);
        poser(g, 'display', o > 0.01 ? '' : 'none');
        poser(g, '@opacity', o.toFixed(3));
        poser(g, '@transform', 'translate(' + q[0].toFixed(1) + ',' + q[1].toFixed(1) + ')');
      });
    }

    var ambassade = svg('g', { 'class': 'ambassade' }, gFrise);
    svg('rect', { x: -4, y: -4, width: 8, height: 8 }, ambassade);
    svg('text', { x: 10, dy: '0.35em' }, ambassade).textContent = L.ambassadeDeFrance;
    var ligneKV = svg('path', { 'class': 'ligne-kv', pathLength: 1, 'stroke-dasharray': '1 1' }, gFrise);
    var urneKyiv = urne(gFrise), urneVars = urne(gFrise);

    // ---------- Zone visuelle : compteur, date, cartouches, graphiques ----------
    var compteur = el('div', 'compteur', visuel);
    var compteurVal = el('p', 'compteur-valeur', compteur, '');
    el('p', 'compteur-legende', compteur, L.inscritsEn2022);
    var dateFrise = el('p', 'date-frise', visuel, '');
    var cartouches = {};
    visuel.querySelectorAll('.cartouche').forEach(function (c) { cartouches[c.dataset.cle] = c; });
    var attenteCarte1 = null;
    if (!nA1) {
      attenteCarte1 = el('div', 'attente-visuel attente-carte1', visuel);
      el('p', '', attenteCarte1, L.donneesEnAttente);
      el("p", "", attenteCarte1, L.attenteCarte1 || "");
    }
    function ms(iso) { var p = iso.split('-'); return Date.UTC(+p[0], +p[1] - 1, +p[2]); }

    var graphiques = {
      kyiv: el('div', 'graphique', visuel),
      liban: el('div', 'graphique', visuel)
    };
    // Portraits des candidats (photos à fournir, voir LIBELLES.candidats dans contenu.js)
    var portraits = el('ul', 'portraits', visuel);
    portraits.setAttribute('aria-label', L.aria.portraits);
    // Patchwork de tuiles de tailles différentes, lues de gauche à droite puis ligne suivante.
    var tetes = (L.candidats || []).map(function (c, k) {
      var li = el('li', 'tete-col tete-col-' + (k + 1), portraits);
      var tete = el('div', 'tete', li);
      if (c.photo) { var img = el('img', '', tete); img.src = c.photo; img.alt = c.nom; img.decoding = 'async'; }
      else { tete.classList.add('reserve'); el('p', 'reserve-mention', tete, L.photoEnAttente); }
      el('p', 'nom', li, c.nom);
      return li;
    });
    graphiques.kyiv.setAttribute('role', 'img'); graphiques.kyiv.setAttribute('aria-label', L.aria.graphKyiv);
    graphiques.liban.setAttribute('role', 'img'); graphiques.liban.setAttribute('aria-label', L.aria.graphLiban);

    // Légende des tailles : trois cercles imbriqués, étiquettes écartées d'au moins 14 px.
    function legendeTailles(boite, valeurs, fnRayon, libelles, titre, couleur) {
      var r = valeurs.map(fnRayon), base = 2 * r[2] + 6;
      var ly = [], prec = -Infinity;
      [2, 1, 0].forEach(function (i) { ly[i] = Math.max(base - 2 * r[i], prec + 14); prec = ly[i]; });
      var xl = Math.max(2 * r[2] + 18, 48);
      var s = svg('svg', { width: xl + 70, height: Math.max(base, ly[0] + 8) + 22, 'aria-hidden': 'true' }, boite);
      svg('text', { 'class': 'legende', x: 0, y: 11 }, s).textContent = titre;
      var g = svg('g', { transform: 'translate(0,18)' }, s);
      [2, 1, 0].forEach(function (i) {
        var cy = base - r[i], haut = cy - r[i];
        svg('circle', { cx: r[2] + 1, cy: cy, r: r[i], fill: couleur, 'fill-opacity': 0.45, stroke: couleur }, g);
        svg('path', { d: 'M' + (r[2] + 1) + ' ' + haut + ' H' + (xl - 8) + ' L' + xl + ' ' + ly[i], fill: 'none', stroke: C.texte3, 'stroke-width': 0.6 }, g);
        svg('text', { 'class': 'legende', x: xl + 6, y: ly[i], dy: '0.35em' }, g).textContent = libelles[i];
      });
    }
    function legendePaliers(boite) {
      var s = svg('svg', { width: 280, height: 4 * 24, 'aria-hidden': 'true', style: 'max-width:100%;overflow:visible' }, boite);
      L.legendePaliers.forEach(function (lib, i) {
        var y = 12 + i * 24;
        if (i < 3) {
          svg('circle', { cx: 12, cy: y, r: 6, fill: C.p[i + 1], 'fill-opacity': 0.45, stroke: C.p[i + 1] }, s);
          if (i === 2) svg('circle', { cx: 12, cy: y, r: 9, fill: 'none', stroke: C.p[3] }, s);
        } else {
          svg('circle', { cx: 12, cy: y, r: 6, fill: 'none', stroke: C.texte2, 'stroke-dasharray': '2 2' }, s);
        }
        svg('text', { 'class': 'legende', x: 30, y: y, dy: '0.35em' }, s).textContent = lib;
      });
    }

    // V3 · Participation à Kyiv : deux grilles de 10 × 10 silhouettes.
    var V3 = null;
    var PICTO = 'M9 1.4a4.4 4.4 0 1 1 0 8.8a4.4 4.4 0 1 1 0-8.8Z M1.6 23.4C1.6 16.9 4.7 12.6 9 12.6s7.4 4.3 7.4 10.8Z';
    function placerGraphique(boite, cart) {
      boite.style.top = ''; boite.style.height = '';
      if (mobile) {
        var haut = cart.offsetTop + cart.offsetHeight + 16;
        boite.style.top = haut + 'px';
        boite.style.height = Math.max(200, H * (boite === graphiques.liban ? 0.92 : 0.74) - haut) + 'px';
      } else {
        var top = boite.offsetTop;
        boite.style.height = Math.max(200, Math.min(H * (boite === graphiques.kyiv ? 0.8 : 0.62), cart.offsetTop - top - 28)) + 'px';
      }
    }
    function construireKyiv() {
      var boite = graphiques.kyiv; boite.innerHTML = '';
      placerGraphique(boite, cartouches['graph-kyiv']);
      var cw = boite.clientWidth, ch = boite.clientHeight;
      var pw = 18, ph = 24, ec = 6, gw = 10 * pw + 9 * ec, gh = 10 * ph + 9 * ec, sep = 48, bas = 104;
      var empile = false;   // côte à côte, même sur téléphone : les silhouettes restent plus grandes
      var totW = empile ? gw : 2 * gw + sep, totH = empile ? 2 * (gh + bas) - 30 : gh + bas;
      var s = Math.min(1.7, cw / totW, ch / totH);
      var root = svg('svg', { 'aria-hidden': 'true' }, boite);
      var g = svg('g', { transform: 'translate(' + ((cw - totW * s) / 2) + ',' + Math.max(0, (ch - totH * s) / 2) + ') scale(' + s + ')' }, root);
      V3 = D.A3.map(function (a, gi) {
        var ox = empile ? 0 : gi * (gw + sep), oy = empile ? gi * (gh + bas - 30) : 0;
        var gg = svg('g', { transform: 'translate(' + ox + ',' + oy + ')' }, g);
        var pictos = [];
        for (var i = 0; i < 100; i++) {
          var x = (i % 10) * (pw + ec), y = Math.floor(i / 10) * (ph + ec);
          pictos.push(svg('path', { d: PICTO, transform: 'translate(' + x + ',' + y + ')', fill: 'none', stroke: C.gris, 'stroke-width': 1 }, gg));
        }
        svg('text', { 'class': 'graph-annee', x: 0, y: gh + 32 }, gg).textContent = String(a.annee);
        var n = Math.round(a.participation);
        var taux = svg('text', { 'class': 'graph-taux', x: 0, y: gh + 56 }, gg);
        taux.textContent = L.tauxParticipation.replace('{n}', n);
        return { pictos: pictos, n: n, taux: taux, plein: -1 };
      });
      // Petite légende
      var lg = svg('g', { transform: 'translate(0,' + (empile ? 2 * (gh + bas - 30) - 22 : gh + 80) + ')' }, g);
      svg('path', { d: PICTO, transform: 'scale(0.6)', fill: C.rouge }, lg);
      svg('text', { 'class': 'legende', x: 18, y: 8, dy: '0.35em' }, lg).textContent = L.participation;
      svg('path', { d: PICTO, transform: 'translate(120,0) scale(0.6)', fill: 'none', stroke: C.gris }, lg);
      svg('text', { 'class': 'legende', x: 138, y: 8, dy: '0.35em' }, lg).textContent = L.abstention;
    }
    function majKyiv(prog) {
      if (!V3) return;
      var plages = [[0.3, 0.65], [0.65, 1]];
      V3.forEach(function (gr, gi) {
        var u = reduit ? 1 : clamp((prog - plages[gi][0]) / (plages[gi][1] - plages[gi][0]));
        var plein = Math.round(gr.n * u);
        if (plein !== gr.plein) {
          gr.plein = plein;
          gr.pictos.forEach(function (p, i) {
            p.setAttribute('fill', i < plein ? C.rouge : 'none');
            p.setAttribute('stroke', i < plein ? 'none' : C.gris);
          });
        }
        opacite(gr.taux, reduit ? 1 : clamp((u - 0.85) / 0.15));
      });
    }

    // V6 · Législatives au Liban.
    var V6 = null;
    // Texte SVG sur plusieurs lignes ; les espaces d'origine sont gardés en fin de ligne,
    // si bien que le texte reste identique au caractère près.
    function texteLignes(parent, texte, x, y, largeur, cls, ancre) {
      var t = svg('text', { 'class': cls, x: x, y: y, 'text-anchor': ancre || 'start' }, parent);
      // Les nombres à espace (« 1 402 ») ne sont jamais coupés.
      var mots = [];
      texte.split(' ').forEach(function (m) {
        if (mots.length && /\d$/.test(mots[mots.length - 1]) && /^\d{3}(\D|$)/.test(m)) mots[mots.length - 1] += ' ' + m;
        else mots.push(m);
      });
      var ligne = [], tsp = svg('tspan', { x: x, dy: 0 }, t), lignes = 1;
      mots.forEach(function (m, i) {
        ligne.push(m);
        tsp.textContent = ligne.join(' ');
        if (tsp.getComputedTextLength() > largeur && ligne.length > 1) {
          ligne.pop(); tsp.textContent = ligne.join(' ') + ' ';
          ligne = [m]; tsp = svg('tspan', { x: x, dy: '1.35em' }, t); tsp.textContent = m; lignes++;
        }
      });
      t.__lignes = lignes;
      return t;
    }
    // V6 · Législatives au Liban : barres groupées par année, une couleur par famille
    // (d'après le graphique de la rédaction ; la gauche garde le rouge du récit).
    var COULEURS_FAMILLES = { gauche: C.rouge, centre: '#E2AF4F', droite: '#7FA7DD', 'extreme-droite': '#6575AC', independants: '#A8A5A0' };
    function nbFr(v) { return String(v).replace('.', ',') + '\u202f%'; }
    function fleche(parent, x1, y1, x2, y2) {
      svg('line', { x1: x1, y1: y1, x2: x2, y2: y2, stroke: C.texte2, 'stroke-width': 1 }, parent);
      var a = Math.atan2(y2 - y1, x2 - x1), l = 6;
      svg('path', { d: 'M' + x2 + ' ' + y2 + ' L' + (x2 - l * Math.cos(a - 0.45)) + ' ' + (y2 - l * Math.sin(a - 0.45)) + ' L' + (x2 - l * Math.cos(a + 0.45)) + ' ' + (y2 - l * Math.sin(a + 0.45)) + ' Z', fill: C.texte2 }, parent);
    }
    function construireLiban() {
      var boite = graphiques.liban; boite.innerHTML = '';
      placerGraphique(boite, cartouches['graph-liban']);
      V6 = null;
      if (!D.A5 || !D.A5.length) {
        var at = el('div', 'attente-visuel', boite);
        el('p', '', at, L.donneesEnAttente); el('p', '', at, L.attenteLiban);
        at.style.left = '15%'; at.style.width = '70%'; at.style.top = '30%'; at.style.opacity = 1;
        return;
      }
      // Légende en haut, comme le graphique de la rédaction
      var leg = el('ul', 'graph-legende', boite);
      D.A5.forEach(function (f) {
        var li = el('li', '', leg); var i = el('i', '', li); i.style.background = COULEURS_FAMILLES[f.cle] || C.gris;
        li.appendChild(document.createTextNode(mobile ? f.famille : (f.detail || f.famille)));
      });
      var hautLeg = leg.offsetHeight + 18;
      var cw = boite.clientWidth, ch = boite.clientHeight;
      var ml = 44, mr = 8, mt = hautLeg + 14, mb = mobile ? 120 : 34;
      var pw = Math.max(120, cw - ml - mr), ph = Math.max(100, ch - mt - mb);
      var y = function (v) { return mt + ph * (1 - v / 50); };
      var root = svg('svg', { 'aria-hidden': 'true' }, boite);
      [0, 10, 20, 30, 40, 50].forEach(function (v) {
        svg('line', { x1: ml, x2: ml + pw, y1: y(v), y2: y(v), stroke: C.frontieres, 'stroke-width': 1 }, root);
        svg('text', { 'class': 'graph-axe', x: ml - 10, y: y(v), dy: '0.35em', 'text-anchor': 'end' }, root).textContent = v === 0 ? '0' : v + ' %';
      });
      var ans = [2017, 2022, 2024], n = D.A5.length;
      var largGroupe = pw / ans.length, interieur = largGroupe * (mobile ? 0.86 : 0.78), pas = interieur / n, lb = pas * 0.84;
      V6 = { groupes: [], vals: [], annots: [], ans: [] };
      var pos = {};
      ans.forEach(function (an, gi) {
        var x0 = ml + gi * largGroupe + (largGroupe - interieur) / 2;
        var ta = svg('text', { 'class': 'graph-axe', x: ml + gi * largGroupe + largGroupe / 2, y: y(0) + 22, 'text-anchor': 'middle' }, root);
        ta.textContent = String(an);
        var barres = [], vals = [];
        D.A5.forEach(function (f, k) {
          var v = f.valeurs[an];
          if (v === null || v === undefined) return;
          var x = x0 + k * pas + (pas - lb) / 2;
          var r = svg('rect', { x: x.toFixed(1), y: y(0), width: lb.toFixed(1), height: 0, fill: COULEURS_FAMILLES[f.cle] || C.gris }, root);
          barres.push({ r: r, y0: y(0), h: y(0) - y(v) });
          var tv = svg('text', { 'class': 'graph-val', x: (x + lb / 2).toFixed(1), y: y(v) - 6, 'text-anchor': 'middle' }, root);
          tv.textContent = nbFr(v);
          if (mobile) tv.setAttribute('font-size', '8.5');
          vals.push(tv);
          pos[f.cle + '-' + an] = [x + lb / 2, y(v) - (mobile ? 13 : 18)];
        });
        V6.groupes.push(barres); V6.vals.push(vals); V6.ans.push(ta);
      });
      // Annotations, avec une flèche vers leurs barres. Sur téléphone : un numéro et une note sous le graphique.
      var notes = 0;
      (D.annotationsLiban || []).forEach(function (a, ai) {
        var txt = texteDe(a.bloc), cibles = a.points.map(function (p) { return pos[p[0] + '-' + p[1]]; }).filter(Boolean);
        if (!txt || !cibles.length) return;
        var g = svg('g', null, root);
        var cx = d3.mean(cibles, function (c) { return c[0]; }), haut = d3.min(cibles, function (c) { return c[1]; });
        if (mobile) {
          notes++;
          svg('circle', { cx: cx, cy: haut - 10, r: 7, fill: C.texte }, g);
          svg('text', { 'class': 'graph-num', x: cx, y: haut - 10, dy: '0.35em', 'text-anchor': 'middle' }, g).textContent = String(notes);
          var yN = y(0) + 46 + (V6.hNotes || 0);
          svg('circle', { cx: ml - 30, cy: yN - 4, r: 7, fill: C.texte }, g);
          svg('text', { 'class': 'graph-num', x: ml - 30, y: yN - 4, dy: '0.35em', 'text-anchor': 'middle' }, g).textContent = String(notes);
          var tn = texteLignes(g, txt, ml - 16, yN, cw - ml + 4, 'graph-note');
          V6.hNotes = (V6.hNotes || 0) + tn.__lignes * 16 + 8;
        } else {
          // Année la plus récente : texte en haut à droite, au-dessus de son groupe, qui est bas.
          // Autres : texte étroit, centré au-dessus de la barre visée.
          var dernier = a.points.every(function (p) { return p[1] === ans[ans.length - 1]; });
          var largeur = dernier ? Math.min(230, largGroupe * 0.95) : Math.min(140, largGroupe * 0.62);
          var xT = dernier ? ml + pw : cx, ancre = dernier ? 'end' : 'middle';
          var t = texteLignes(g, txt, xT, 0, largeur, 'graph-annot', ancre);
          var hT = (t.__lignes - 1) * 17.5;
          var base = dernier ? y(48) + 4 : haut - 40 - hT;
          t.setAttribute('y', base); t.querySelectorAll('tspan').forEach(function (sp) { sp.setAttribute('x', xT); });
          var xDep = dernier ? ml + pw - largeur / 2 : cx;
          cibles.forEach(function (c) { fleche(g, xDep + (c[0] - xDep) * 0.3, base + hT + 9, c[0], c[1] - 2); });
        }
        V6.annots.push(g);
      });
    }
    function majLiban(prog) {
      if (!V6) return;
      V6.groupes.forEach(function (barres, gi) {
        var u = reduit ? 1 : d3.easeCubicOut(clamp((prog - gi * 0.22) / 0.4));
        barres.forEach(function (b) {
          var hauteur = b.h * u;
          poser(b.r, '@height', hauteur.toFixed(1)); poser(b.r, '@y', (b.y0 - hauteur).toFixed(1));
        });
        V6.vals[gi].forEach(function (tv) { opacite(tv, reduit ? 1 : clamp((u - 0.75) / 0.25)); });
      });
      V6.annots.forEach(function (g) { opacite(g, reduit ? 1 : clamp((prog - 0.85) / 0.15)); });
    }

    // ---------- Étapes : états résolus, positions ----------
    var DEFAUT = { camera: 'accroche', carte: 0, voile: 0, descente: 0, remontee: 0, palette: 0, pays: null,
      lieux: {}, cercles: 'aucun', compteur: null, cartouche: null, graphique: null, frise: null, portraits: 0,
      radar: [], villes: 0, drapeauxCarte: 0, chrono: 0, urnes: 0, invasion: 0, invasionEtat: 'rouge', frappes: [] };
    var FRISE0 = { ambassade: null, urneKyiv: null, urneVarsovie: null, ligne: 0, ligneEtat: 'gris' };
    var A4 = {};
    D.A4.forEach(function (e) { A4[e.bloc] = e; });
    var etapes = [], prec = DEFAUT;
    S.etapes.forEach(function (def) {
      var s = Object.assign({}, prec);
      if (def.camera) s.camera = def.camera;
      // « etatMobile » complète ou remplace « etat » sur téléphone.
      var et = Object.assign({}, def.etat || {}, (mobile && def.etatMobile) || {});
      Object.keys(et).forEach(function (k) {
        if (k === 'frise') s.frise = et.frise === null ? null : Object.assign({}, prec.frise || FRISE0, et.frise);
        else s[k] = et[k];
      });
      s.date = A4[def.id] ? A4[def.id].date : null;
      var n = document.querySelector('[data-etape="' + def.id + '"]');
      etapes.push({ def: def, type: def.type || 'texte', etat: s, el: n, sec: n && n.closest('section'), effets: def.effets || [] });
      prec = s;
    });
    // Contrôle : jamais plus de deux éléments rouges actifs (hors cartes 1 et 2).
    etapes.forEach(function (e) {
      var s = e.etat, n = 0;
      Object.keys(s.lieux).forEach(function (k) { if (s.lieux[k] === 'rouge' || s.lieux[k] === 'pointRouge') n++; });
      if (s.frise) { if (s.frise.urneKyiv === 'rouge') n++; if (s.frise.urneVarsovie === 'rouge') n++; if (s.frise.ligne && s.frise.ligneEtat === 'rouge') n++; }
      if (s.invasion && s.invasionEtat === 'rouge') n++;
      e.rouges = n;
      if (n > 2) console.warn('[récit] plus de deux rouges à l’étape', e.def.id);
    });

    // Étapes collantes : grand format pleine largeur, bloc posé dans l'abri.
    etapes.forEach(function (e) {
      if (!e.el) return;
      if (e.type === 'grand') { e.contenu = e.el.querySelector('.bloc-grand'); e.el.style.setProperty('--h', '150vh'); }
    });
    var COLLANTS = { transition: 1, grand: 1 };
    // Blocs qui arrivent en fondu avec une montée de 12 px.
    var blocsAnim = Array.prototype.slice.call(document.querySelectorAll('#recit .bloc, #recit .bloc-inter'));

    // Un paragraphe devient actif quand son haut atteint la ligne de lecture
    // (62 % de la hauteur de l'écran ; 78 % sur téléphone, sous la carte).
    function mesurer() {
      etapes.forEach(function (e) {
        if (!e.el) return;
        e.top = docTop(e.el); e.haut = e.el.offsetHeight;
        // Une étape peut se déclencher plus tôt, dès que son paragraphe entre par le bas (« declenche »).
        var dec = mobile ? e.def.declencheMobile : e.def.declenche;
        e.ancre = e.top - H * (dec !== undefined ? dec : actFrac);
      });
      etapes.forEach(function (e, i) {
        var suiv = etapes[i + 1];
        e.fin = suiv ? suiv.ancre : (e.sec ? docTop(e.sec) + e.sec.offsetHeight : e.top + e.haut) - H * actFrac;
        if (e.fin <= e.ancre) e.fin = e.ancre + 1;
      });
      blocsAnim.forEach(function (b) { b.__top = docTop(b); b.__h = b.offsetHeight; });
    }

    // ---------- Rendu ----------
    var derniereCam = '', dernierActif = -2;
    function fondu(e, cle) {
      if (mobile && e.def.fondusMobile && e.def.fondusMobile[cle] !== undefined) return e.def.fondusMobile[cle];
      if (e.def.fondus && e.def.fondus[cle] !== undefined) return e.def.fondus[cle];
      if (cle === 'camera') return e.type === 'transition' ? 1 : 0.7;
      return e.type === 'transition' ? 1 : 0.25;
    }
    function prog(e, t, cle) {
      var d = fondu(e, cle);
      if (Array.isArray(d)) return lisse((t - d[0]) / (d[1] - d[0]));
      return lisse(d <= 0 ? 1 : t / d);
    }
    function etatLieu(s, nom) { return s.lieux[nom] || null; }

    function rendre() {
      var pos = proxy.y;
      var i = -1;
      for (var j = 0; j < etapes.length; j++) if (etapes[j].ancre !== undefined && pos >= etapes[j].ancre) i = j;
      var E = i >= 0 ? etapes[i] : null;
      var A = i > 0 ? etapes[i - 1].etat : DEFAUT, B = E ? E.etat : DEFAUT;
      var t = E ? clamp((pos - E.ancre) / (E.fin - E.ancre)) : 1;
      if (!E) { A = DEFAUT; }
      var f = function (cle) { return E ? prog(E, t, cle) : 1; };

      // Caméra
      var fc = f('camera'), cam, fonduCam = 1;
      if (reduit && A.camera !== B.camera) {      // fondu enchaîné, sans vol
        cam = CAM[fc < 0.5 ? A.camera : B.camera];
        fonduCam = Math.abs(1 - 2 * fc);
      } else cam = interpCamera(A.camera, B.camera, fc);
      poserCamera(cam);

      // Palette (aparté Shanghai)
      var mix = lerp(A.palette, B.palette, f('palette'));
      var couleurs = {
        fond: d3.interpolateRgb(C.fond, CL.fond)(mix),
        terres: d3.interpolateRgb(C.terres, CL.terres)(mix),
        frontieres: d3.interpolateRgb(C.frontieres, CL.frontieres)(mix)
      };
      if (racine.__page !== couleurs.fond) {
        racine.__page = couleurs.fond;
        racine.style.setProperty('--page', couleurs.fond);
        racine.style.setProperty('--halo', couleurs.fond);
      }

      var sig = [cam.lon.toFixed(5), cam.lat.toFixed(5), cam.k.toFixed(3), cam.ax.toFixed(4), cam.ay.toFixed(4), mix.toFixed(3), W, H].join('|');
      var camBouge = sig !== derniereCam;
      if (camBouge) { dessinerTerres(couleurs); derniereCam = sig; }

      // Carte, voile, descente dans l'abri.
      // La carte (la surface) est posée au-dessus de la coupe de l'abri : on descend,
      // la carte sort par le haut et la coupe monte jusqu'à placer la rue au tiers supérieur ;
      // on remonte, la carte redescend et la coupe repart par le bas.
      var desc = lerp(A.descente, B.descente, f('descente'));
      var rem = lerp(A.remontee, B.remontee, f('remontee'));
      var dr = clamp(desc - rem), mulCarte = 1;
      if (reduit) {                       // fondu enchaîné, sans glissement
        poser(monde, 'transform', 'none'); poser(abri, 'transform', 'none');
        opacite(abri, dr); mulCarte = 1 - dr;
      } else {
        // À l'aller, la carte part vers le bas et la photo arrive par le haut ;
        // au retour, la photo repart par le haut et la carte remonte du bas, comme le reste du récit.
        var prof = lisse(dr), yM = prof * H, yA = -(1 - prof) * H;
        poser(monde, 'transform', Math.abs(yM) > 0.05 ? 'translate3d(0,' + yM.toFixed(1) + 'px,0)' : 'none');
        poser(abri, 'transform', Math.abs(yA) > 0.05 ? 'translate3d(0,' + yA.toFixed(1) + 'px,0)' : 'none');
        opacite(abri, prof > 0.001 ? 1 : 0);
      }
      var carte = lerp(A.carte, B.carte, f('carte')) * fonduCam * mulCarte;
      opacite(monde, carte);
      var vv = lerp(A.voile, B.voile, f('voile'));
      opacite(voile, 0.7 * vv);
      [gLieux, gPays, gFrise, gKyiv2, gVilles, gDrapeaux, gInvasion, gFrappes, gUrnes].forEach(function (g) { poser(g, '@opacity', (1 - vv).toFixed(3)); });

      // Changement de bloc actif : les rouges s'allument ou s'éteignent (CSS, 250 / 400 ms).
      var actifChange = i !== dernierActif;
      dernierActif = i;

      majPostes(A, B, E, t, camBouge);
      majLieux(A, B, f('lieux'), camBouge, A.cercles === 'carte1' || B.cercles === 'carte1', f('radar'));
      majDrapeauxCarte(A, B, f('drapeauxCarte'), camBouge);
      majChrono(A, B, f('chrono'));
      majUrnes(A, B, f('urnes'), camBouge);
      majPays(A, B, f('pays'), camBouge);
      majFrise(A, B, f('frise'), camBouge);
      majInvasion(A, B, f('invasion'));
      majFrappes(A, B, f('frappes'));
      majOnde(E, t);

      // Compteur
      var vA = A.compteur, vB = B.compteur, fk = f('compteur');
      var oc = lerp(vA !== null ? 1 : 0, vB !== null ? 1 : 0, fk);
      opacite(compteur, oc); monte(compteur, oc);
      if (mobile && oc > 0) {          // sur téléphone, le compteur se pose sous le cartouche
        var cart = cartouches[B.cartouche || A.cartouche];
        poser(compteur, 'top', cart ? (cart.offsetTop + cart.offsetHeight + 10) + 'px' : '');
      }
      if (oc > 0) {
        var v = vA === null ? vB : vB === null ? vA : lerp(vA, vB, fk);
        var txt = fr.format(Math.round(v));
        if (compteurVal.textContent !== txt) compteurVal.textContent = txt;
      }
      // Date de la frise : en grand, en haut à droite ; le curseur de l'axe glisse d'une date à l'autre.
      var fd = f('date');
      var od = lerp(A.date ? 1 : 0, B.date ? 1 : 0, fd);
      opacite(dateFrise, od); monte(dateFrise, od);
      var dt = B.date || A.date;
      if (dt) { var txtD = formaterDate(dt); if (dateFrise.textContent !== txtD) dateFrise.textContent = txtD; }

      // Cartouches
      Object.keys(cartouches).forEach(function (k) {
        var o = lerp(A.cartouche === k ? 1 : 0, B.cartouche === k ? 1 : 0, f('cartouche'));
        opacite(cartouches[k], o); monte(cartouches[k], o);
      });
      if (attenteCarte1) {
        var oa = lerp(A.cercles === 'carte1' ? 1 : 0, B.cercles === 'carte1' ? 1 : 0, f('cercles'));
        opacite(attenteCarte1, oa * carte); monte(attenteCarte1, oa);
      }
      // Graphiques
      ['kyiv', 'liban'].forEach(function (k) {
        var o = lerp(A.graphique === k ? 1 : 0, B.graphique === k ? 1 : 0, f('graphique'));
        opacite(graphiques[k], o); monte(graphiques[k], o);
        if (o <= 0) return;
        // Construits dès l'arrivée du paragraphe : phrase et graphique sont lus ensemble.
        var construit = E && E.effets.indexOf('construire:' + k) !== -1 ? clamp(t / (k === 'kyiv' ? 0.35 : 0.4)) : 1;
        if (k === 'kyiv') majKyiv(construit); else majLiban(construit);
      });

      // Portraits des candidats, l'un après l'autre
      var op = lerp(A.portraits, B.portraits, f('portraits'));
      poser(portraits, 'visibility', op > 0.001 ? 'visible' : 'hidden');
      // 0 → 1 : les têtes arrivent une à une ; 1 → 2 : elles s'en vont une à une, dans le même ordre.
      tetes.forEach(function (li, k) {
        var o = op <= 1 ? clamp(op * 1.6 - k * 0.15) : 1 - clamp((op - 1) * 1.6 - k * 0.15);
        opacite(li, o);
        poser(li, 'transform', reduit ? 'none' : 'translateY(' + ((1 - o) * 16).toFixed(1) + 'px) scale(' + (0.94 + 0.06 * o).toFixed(3) + ')');
      });

      // Blocs de texte et étapes collantes
      majBlocs(pos);
      majCollants(pos);

      if (actifChange) racine.dataset.etape = E ? E.def.id : '';
      window.__recit.actif = E ? E.def.id : null;
    }

    function formaterDate(iso) {
      var p = iso.split('-');
      return parseInt(p[2], 10) + ' ' + L.mois[parseInt(p[1], 10) - 1] + ' ' + p[0];
    }

    function majPostes(A, B, E, t, camBouge) {
      var actif = A.cercles !== 'aucun' || B.cercles !== 'aucun';
      poser(gPostes, 'display', actif ? '' : 'none');
      poser(gKyiv2, 'display', actif ? '' : 'none');
      poser(gVilles, 'display', actif ? '' : 'none');
      if (!actif) { postes.forEach(function (p) { p.__ok = false; }); return; }
      var fcer = E ? prog(E, t, 'cercles') : 1;
      var vil = lerp(A.villes || 0, B.villes || 0, E ? prog(E, t, 'villes') : 1);
      var apparition = E && E.effets.indexOf('apparition-cercles') !== -1 && !reduit;
      postes.forEach(function (p) {
        var a = cible(A.cercles, p), b = cible(B.cercles, p);
        if (a.o === 0) a.r = b.r; if (b.o === 0) b.r = a.r;
        var o = lerp(a.o, b.o, fcer), s = lerp(a.s, b.s, fcer), rr = lerp(a.r, b.r, fcer);
        if (apparition && p.a1 && b.o > 0 && a.o === 0) {
          // du plus grand au plus petit, sur toute la durée du bloc
          var debut = 0.04 + 0.78 * (p.rang / Math.max(1, nA1 - 1));
          var u = sortie((t - debut) / 0.12);
          o = u; s = u;
        }
        var coul = a.coul === b.coul ? b.coul : d3.interpolateRgb(a.coul, b.coul)(fcer);
        var bouge = camBouge || !p.__ok;
        if (bouge) { var q = proj([p.lon, p.lat]); p.x = q[0]; p.y = q[1]; p.__ok = true; poser(p.g, '@transform', 'translate(' + q[0].toFixed(1) + ',' + q[1].toFixed(1) + ')'); }
        poser(p.g, 'display', o > 0.001 && s > 0.001 ? '' : 'none');
        poser(p.g, '@opacity', o.toFixed(3));
        poser(p.c, '@r', (rr * s).toFixed(2));
        if (p.ville) {
          var ov = vil * o * s;
          poser(p.ville, 'display', ov > 0.01 ? '' : 'none');
          if (ov > 0.01) { poser(p.ville, '@opacity', ov.toFixed(3)); poser(p.ville, '@x', (p.x + rr * s + 4).toFixed(1)); poser(p.ville, '@y', p.y.toFixed(1)); }
        }
        poser(p.c, '@fill', coul); poser(p.c, '@stroke', coul);
        poser(p.c, '@stroke-dasharray', lerp(a.tirets, b.tirets, fcer) > 0.5 ? '2 2' : 'none');
        if (p.anneau) {
          var an = lerp(a.anneau, b.anneau, fcer) * s;
          poser(p.anneau, '@stroke', coul); poser(p.anneau, '@opacity', an.toFixed(3)); poser(p.anneau, '@r', (rr * s + 3).toFixed(2));
        }
        if (p.estKyiv) {
          var bl = lerp(a.blanc, b.blanc, fcer), et = lerp(a.etiq, b.etiq, fcer);
          if (bouge) { poser(kyivBlanc, '@transform', 'translate(' + p.x.toFixed(1) + ',' + p.y.toFixed(1) + ')'); poser(kyivEtiq, '@transform', 'translate(' + p.x.toFixed(1) + ',' + p.y.toFixed(1) + ')'); }
          poser(kyivBlanc, '@opacity', bl.toFixed(3));
          poser(kyivBlanc, '@r', (rr * s + 7).toFixed(2));
          if (kyivEtiq.__x !== Math.round(rr + 14)) { kyivEtiq.__x = Math.round(rr + 14); kyivEtiq.querySelectorAll('text').forEach(function (tx) { tx.setAttribute('x', kyivEtiq.__x); }); }
          poser(kyivEtiq, '@opacity', et.toFixed(3));
        }
      });
    }

    function majLieux(A, B, fl, camBouge, surCercles, fr) {
      Object.keys(lieux).forEach(function (nom) {
        var l = lieux[nom];
        var ea = etatLieu(A, nom), eb = etatLieu(B, nom);
        var o = lerp(ea ? 1 : 0, eb ? 1 : 0, fl);
        poser(l.g, 'display', o > 0.001 ? '' : 'none');
        if (o <= 0.001) { l.__pos = null; return; }
        var etat = eb || ea;
        poser(l.g, 'etat', etat);
        poser(l.g, '@opacity', o.toFixed(3));
        if (camBouge || !l.__pos) { var q = proj([l.lon, l.lat]); l.__pos = q; poser(l.g, '@transform', 'translate(' + q[0].toFixed(1) + ',' + q[1].toFixed(1) + ')'); }
        if (l.pt) {
          var ga = GEOM[ea || eb], gb = GEOM[eb || ea];
          poser(l.pt, '@r', lerp(ga.r, gb.r, fl).toFixed(2));
          poser(l.lab, '@opacity', lerp(ga.lab, gb.lab, fl).toFixed(3));
          // Étiquette seule (conclusion) : posée au bord du cercle du poste, s'il existe.
          // Signal radar continu (rouge si le lieu est rouge, gris sinon)
          var ra = (A.radar || []).indexOf(nom) !== -1 ? 1 : 0, rb = (B.radar || []).indexOf(nom) !== -1 ? 1 : 0;
          var orad = reduit ? 0 : lerp(ra, rb, fr);
          poser(l.radar, 'display', orad > 0.001 ? '' : 'none');
          poser(l.radar, '@opacity', orad.toFixed(3));
          // Sur la carte 1, l'étiquette se pose au bord du cercle du poste.
          var bord = (etat === 'etiquette' || (surCercles && etat === 'rouge')) ? Math.max(8, (l.rPoste || 0) + 6) : 8;
          poser(l.t, '@x', etat === 'shanghai' ? 12 : nom === 'Boutcha' ? -8 : bord);
          if (l.sous) poser(l.sous, '@opacity', etat === 'shanghai' ? '1' : '0');
        }
      });
    }

    function majPays(A, B, fp, camBouge) {
      Object.keys(paysG).forEach(function (cle) {
        var o = lerp(A.pays === cle ? 1 : 0, B.pays === cle ? 1 : 0, fp);
        var g = paysG[cle];
        poser(g.g, 'display', o > 0.001 ? '' : 'none');
        if (o <= 0.001) { g.__ok = false; return; }
        poser(g.g, '@opacity', o.toFixed(3));
        if (camBouge || !g.__ok) { g.__ok = true; g.items.forEach(function (it) { var q = proj([it.e.lon, it.e.lat]); poser(it.t, '@x', q[0].toFixed(1)); poser(it.t, '@y', q[1].toFixed(1)); }); }
      });
    }

    function majFrise(A, B, ff, camBouge) {
      var fa = A.frise, fb = B.frise;
      var og = lerp(fa ? 1 : 0, fb ? 1 : 0, ff);
      poser(gFrise, 'display', og > 0.001 ? '' : 'none');
      if (og <= 0.001) return;
      poser(gFrise, '@opacity', og.toFixed(3));
      fa = fa || fb; fb = fb || fa;
      function pt(nom) { return proj([lieux[nom].lon, lieux[nom].lat]); }
      // Ambassade : glisse d'un lieu à l'autre
      var oA = lerp(fa.ambassade ? 1 : 0, fb.ambassade ? 1 : 0, ff);
      opacite(ambassade, oA);
      if (oA > 0) {
        var la = lieux[fa.ambassade || fb.ambassade], lb = lieux[fb.ambassade || fa.ambassade];
        var q = proj([lerp(la.lon, lb.lon, ff), lerp(la.lat, lb.lat, ff)]);
        poser(ambassade, '@transform', 'translate(' + q[0].toFixed(1) + ',' + (q[1] + 17).toFixed(1) + ')');
      }
      // Urnes
      [[urneKyiv, 'urneKyiv', 'Kyiv'], [urneVars, 'urneVarsovie', 'Varsovie']].forEach(function (u) {
        var ea = fa[u[1]], eb = fb[u[1]];
        var o = lerp(ea ? 1 : 0, eb ? 1 : 0, ff);
        opacite(u[0], o);
        if (o <= 0) return;
        poser(u[0], 'etat', eb || ea);
        var q = pt(u[2]);
        poser(u[0], '@transform', 'translate(' + q[0].toFixed(1) + ',' + (q[1] - 21).toFixed(1) + ') scale(1.22)');
      });
      // Ligne Kyiv-Varsovie, tracée progressivement, en arc léger
      var tr = lerp(fa.ligne || 0, fb.ligne || 0, ff);
      opacite(ligneKV, tr > 0.001 ? 1 : 0);
      if (tr > 0.001) {
        var k = pt('Kyiv'), v = pt('Varsovie');
        var mx = (k[0] + v[0]) / 2, my = (k[1] + v[1]) / 2, dx = v[0] - k[0], dy = v[1] - k[1], len = Math.hypot(dx, dy);
        var nx = dy / len, ny = -dx / len;
        if (ny > 0) { nx = -nx; ny = -ny; }                     // l'arc bombe vers le nord
        var cx = mx + nx * len * 0.16, cy = my + ny * len * 0.16;
        poser(ligneKV, '@d', 'M' + k[0].toFixed(1) + ' ' + k[1].toFixed(1) + ' Q' + cx.toFixed(1) + ' ' + cy.toFixed(1) + ' ' + v[0].toFixed(1) + ' ' + v[1].toFixed(1));
        poser(ligneKV, '@stroke-dashoffset', (1 - tr).toFixed(4));
        poser(ligneKV, 'etat', fb.ligneEtat || 'gris');
      }
    }

    function majOnde(E, t) {
      var cle = E && E.effets.filter(function (x) { return x.indexOf('onde:') === 0; })[0];
      if (!cle || reduit || t <= 0 || t >= 0.6) { poser(onde, 'display', 'none'); return; }
      var l = lieux[cle.slice(5)], q = proj([l.lon, l.lat]), u = t / 0.6;
      poser(onde, 'display', '');
      poser(onde, '@cx', q[0].toFixed(1)); poser(onde, '@cy', q[1].toFixed(1));
      poser(onde, '@r', (3 + 17 * sortie(u)).toFixed(2));          // jusqu'à 40 px de diamètre
      poser(onde, '@opacity', (1 - u).toFixed(3));
    }

    function majBlocs(pos) {
      blocsAnim.forEach(function (b) {
        var y = b.__top - pos;
        var o = reduit ? 1 : clamp((H - y) / (0.2 * H));
        opacite(b, o); monte(b, o);
      });
    }

    function majCollants(pos) {
      etapes.forEach(function (e) {
        if (!e.contenu || e.top === undefined) return;
        var dp = pos - e.top;
        if (dp < -1.2 * H || dp > e.haut + H) return;
        // Grand format : arrive en fondu en entrant ; abri : une fois la coupe en place.
        var o = e.type === 'grand' ? clamp((dp + 0.5 * H) / (0.3 * H)) : clamp(dp / (0.12 * H));
        opacite(e.contenu, reduit ? (o > 0 ? 1 : 0) : o); monte(e.contenu, o);
      });
    }

    // ---------- Ouverture : drapeaux et fondu vers la carte ----------
    var ouv = document.getElementById('ouverture');
    var ouvTextes = ouv.querySelector('.ouverture-textes');
    var drapeaux = ouv.querySelector('.drapeaux');
    var collantOuv = ouv.querySelector('.ouverture-collant');
    var defiler = ouv.querySelector('.faites-defiler');
    // Plus de coupure de courant : l'ouverture s'efface d'un fondu continu vers le noir de la carte.
    var ouvP = { p: 0 };
    function majOuverture() {
      var p = ouvP.p;
      var l = 1 - d3.easeCubicInOut(clamp((p - 0.45) / 0.4));
      collantOuv.style.opacity = l.toFixed(3);
      var e = clamp((p - 0.8) / 0.2);
      poser(ouvTextes, 'transform', e > 0 ? 'translateY(' + (-e * 45).toFixed(2) + 'vh)' : 'none');
      opacite(ouvTextes, 1 - e);
      opacite(defiler, 1 - clamp(p / 0.08));
      drapeaux.classList.toggle('a-larret', p >= 0.8 || reduit);
    }

    // ---------- Défilement : GSAP ScrollTrigger (scrub) ----------
    var proxy = { y: 0 };
    window.__recit = { etapes: etapes, CAM: CAM, proxy: proxy, rendre: function () { rendre(); }, actif: null };

    function miseEnPage() {
      dimensions();
      dimensionnerCanvas();
      cameras();
      rayons();
      construireKyiv();
      construireLiban();
      derniereCam = '';
      lieuxPosInvalides();
    }
    function lieuxPosInvalides() {
      Object.keys(lieux).forEach(function (n) { lieux[n].__pos = null; });
      Object.keys(paysG).forEach(function (k) { paysG[k].__ok = false; });
      postes.forEach(function (p) { p.__ok = false; });
      if (urnesMonde) urnesMonde.forEach(function (x) { x.__ok = false; });
    }
    miseEnPage();
    mesurer();

    gsap.fromTo(proxy, { y: 0 }, {
      y: function () { return ScrollTrigger.maxScroll(window); },
      ease: 'none',
      scrollTrigger: { start: 0, end: 'max', scrub: reduit ? true : 0.6, invalidateOnRefresh: true },
      onUpdate: rendre
    });
    gsap.fromTo(ouvP, { p: 0 }, {
      p: 1, ease: 'none',
      scrollTrigger: { trigger: ouv, start: 'top top', end: 'bottom bottom', scrub: reduit ? true : 1 },
      onUpdate: majOuverture
    });

    var largeurPrec = W, mobilePrec = mobile;
    ScrollTrigger.addEventListener('refreshInit', function () {
      var w = racine.clientWidth;
      if (w !== largeurPrec || window.innerHeight !== H) { largeurPrec = w; miseEnPage(); }
    });
    ScrollTrigger.addEventListener('refresh', function () { mesurer(); rendre(); });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { miseEnPage(); ScrollTrigger.refresh(); });
    if (window.ResizeObserver) {
      var hPrec = 0;
      new ResizeObserver(function () {
        var h = document.body.scrollHeight;
        if (Math.abs(h - hPrec) > 2) { hPrec = h; ScrollTrigger.refresh(); }
      }).observe(document.getElementById('recit'));
    }
    proxy.y = window.scrollY;
    rendre();
    majOuverture();
  }
})();
