/*
  recit.js · construit le texte du récit à partir de contenu.js et scenes.js.
  Aucune bibliothèque : si l'animation (app.js) échoue, tout le texte
  reste affiché, lisible, dans l'ordre.
*/
(function () {
  'use strict';

  var L = window.LIBELLES || {};
  var D = window.DONNEES || {};
  var S = window.SCENES || { etapes: [] };

  // ---------- 1. Lecture de l'annexe B ----------
  // Tout ce qui précède le premier identifiant (titre, consigne) est ignoré.
  var blocs = {};
  (function lire(brut) {
    var courant = null;
    brut.split(/\r?\n/).forEach(function (ligne) {
      var m = ligne.match(/^\[([a-z0-9][a-z0-9-]*)\]\s*$/);
      if (m) { courant = m[1]; blocs[courant] = []; return; }
      if (courant === null) return;
      if (/^\s*\/\//.test(ligne)) return;          // note interne : jamais affichée
      blocs[courant].push(ligne);
    });
    Object.keys(blocs).forEach(function (id) {   // lignes vides en bordure
      var b = blocs[id];
      while (b.length && b[b.length - 1].trim() === '') b.pop();
      while (b.length && b[0].trim() === '') b.shift();
    });
  })(window.ANNEXE_B || '');

  window.TEXTES = blocs;
  var MARQUE = '[À VENIR]';
  function lignes(id) { return blocs[id] || []; }
  function brut(id) { return lignes(id).join('\n'); }
  function aVenir(id) { return brut(id).indexOf(MARQUE) !== -1; }
  var nonVide = false;  // au moins un emplacement réservé ?

  // ---------- 2. Écriture du texte, au caractère près ----------
  function el(tag, cls, texte) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (texte !== undefined && texte !== null) n.textContent = texte;
    return n;
  }
  // Les espaces qui précèdent : ; ! ? » % et ceux des nombres (« 1 000 ») restent des
  // espaces ordinaires (le texte n'est pas modifié), mais la ligne ne peut plus s'y couper.
  function insecable(parent, texte) {
    var re = /\d{1,3}(?: \d{3})+|\S+ [:;!?»%]\S*|« \S+/g, dernier = 0, m;
    while ((m = re.exec(texte))) {
      if (m.index > dernier) parent.appendChild(document.createTextNode(texte.slice(dernier, m.index)));
      parent.appendChild(el('span', 'insec', m[0]));
      dernier = re.lastIndex;
    }
    if (dernier < texte.length) parent.appendChild(document.createTextNode(texte.slice(dernier)));
  }
  // Une ligne de l'annexe B :
  // · [texte](https://adresse) devient un lien, ouvert dans un nouvel onglet ;
  // · les passages entre guillemets “ ” s'affichent en italique (guillemets compris) ;
  // · un segment [À VENIR …] devient une petite mention en pointillés.
  function ecrire(parent, texte) {
    var re = /\[À VENIR([^\]]*)\]|\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)|[“”]/g;
    var cible = parent, dernier = 0, m;
    function plat(t) { if (t) insecable(cible, t); }
    while ((m = re.exec(texte))) {
      plat(texte.slice(dernier, m.index));
      dernier = re.lastIndex;
      if (m[0] === '“') {
        if (cible === parent) { var em = el('em', 'cite'); parent.appendChild(em); cible = em; }
        cible.appendChild(document.createTextNode('“'));
      } else if (m[0] === '”') {
        cible.appendChild(document.createTextNode('”'));
        cible = parent;
      } else if (m[3]) {
        var a = el('a', 'lien');
        a.href = m[3]; a.target = '_blank'; a.rel = 'noopener noreferrer';
        insecable(a, m[2]);
        cible.appendChild(a);
      } else {
        var puce = el('span', 'attente');
        puce.appendChild(el('span', 'attente-mention', L.texteAVenir));
        var desc = m[1].replace(/^\s*:\s*/, '').trim();
        if (desc) puce.appendChild(document.createTextNode(' ' + desc));
        cible.appendChild(puce);
        nonVide = true;
      }
    }
    plat(texte.slice(dernier));
    return parent;
  }
  function paragraphes(parent, ls, cls) {
    ls.forEach(function (l) { if (l.trim() !== '') parent.appendChild(ecrire(el('p', cls), l)); });
    return parent;
  }
  // Emplacement réservé : « Texte à venir » suivi de la description du bloc.
  function reserve(parent, description, mention) {
    parent.classList.add('reserve');
    parent.appendChild(el('p', 'reserve-mention', mention || L.texteAVenir));
    if (description) parent.appendChild(el('p', 'reserve-desc', description));
    nonVide = true;
    return parent;
  }
  function descriptionAVenir(id) {
    return lignes(id).map(function (l) { return l.replace(MARQUE, '').trim(); }).filter(Boolean).join(' ');
  }
  // Contenu d'un bloc de texte ordinaire (ou emplacement réservé).
  function contenu(parent, id, cls) {
    if (aVenir(id) && lignes(id).join(' ').trim().indexOf(MARQUE) === 0) {
      var r = el('div', 'reserve-interne');
      reserve(r, descriptionAVenir(id));
      parent.appendChild(r);
    } else paragraphes(parent, lignes(id), cls);
    return parent;
  }

  // ---------- 3. Ouverture : fond noir, titre surligné, mosaïque de drapeaux ----------
  var recit = document.getElementById('recit');
  var ouverture = el('header', 'ouverture');
  ouverture.id = 'ouverture';
  var collant = el('div', 'ouverture-collant');
  var nuage = construireDrapeaux();
  collant.appendChild(nuage);
  var textes = el('div', 'ouverture-textes');
  // Titre : une seule police ; « Voter sous les bombes » passé au surligneur rouge.
  // Le dernier mot surligné reste collé au « : » qui le suit. Les caractères ne changent pas.
  var titre = brut('titre'), h1 = el('h1', 'titre'), coupe = titre.indexOf(' : ');
  if (coupe > 0) {
    // « Voter sous les bombes : » tient sur une seule ligne, en plus grand que la suite.
    var avant = titre.slice(0, coupe), dernier = avant.lastIndexOf(' ');
    var ligne1 = h1.appendChild(el('span', 'titre-ligne1'));
    if (dernier > 0) ecrire(ligne1.appendChild(el('mark', 'surligne')), avant.slice(0, dernier + 1));
    var colle = ligne1.appendChild(el('span', 'insec'));
    ecrire(colle.appendChild(el('mark', 'surligne')), avant.slice(dernier + 1));
    colle.appendChild(document.createTextNode(' :'));
    ecrire(h1, titre.slice(coupe + 2));
  } else ecrire(h1, titre);
  textes.appendChild(h1);
  paragraphes(textes, lignes('chapo'), 'chapo');
  // Signature, juste sous le chapô
  if (blocs['auteurs']) paragraphes(textes, lignes('auteurs'), 'auteurs');
  collant.appendChild(textes);
  var defiler = el('p', 'faites-defiler');
  defiler.appendChild(el('span', '', L.faitesDefiler));
  defiler.insertAdjacentHTML('beforeend', '<svg width="12" height="28" viewBox="0 0 12 28" aria-hidden="true"><path d="M6 0v26M1 21l5 5 5-5" fill="none" stroke="currentColor" stroke-width="1"/></svg>');
  collant.appendChild(defiler);
  ouverture.appendChild(collant);
  recit.appendChild(ouverture);
  // Le nuage de drapeaux se cale sur le titre : on le place une fois le texte posé, puis
  // à nouveau quand les polices sont chargées et quand la fenêtre change de taille.
  nuage.__placer(collant, h1, textes);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { nuage.__placer(collant, h1, textes); });
  var minuterieNuage = null;
  window.addEventListener('resize', function () { clearTimeout(minuterieNuage); minuterieNuage = setTimeout(function () { nuage.__placer(collant, h1, textes); }, 150); });

  // ---------- Photo du bureau de vote dans le parking (calque fixe) ----------
  var abriCalque = document.getElementById('abri');
  if (abriCalque && L.photoParking) {
    var figP = el('figure', 'photo-parking');
    var imgP = el('img');
    imgP.src = L.photoParking; imgP.alt = (L.aria || {}).photoParking || ''; imgP.decoding = 'async';
    figP.appendChild(imgP);
    var capP = el('figcaption', 'cartouche photo-legende');
    // La légende et son crédit (après « © ») : le crédit passe à la ligne, les caractères ne changent pas.
    var lp = brut('photo-legende'), ic = lp.indexOf('©');
    if (aVenir('photo-legende') || ic < 0) contenu(capP, 'photo-legende');
    else { var pl = capP.appendChild(el('p')); ecrire(pl.appendChild(el('span', 'legende-texte')), lp.slice(0, ic)); ecrire(pl.appendChild(el('span', 'credit')), lp.slice(ic)); }
    figP.appendChild(capP);
    abriCalque.appendChild(figP);
  }

  // ---------- 4. Étapes ----------
  var A4 = {};
  (D.A4 || []).forEach(function (e) { A4[e.bloc] = e; });
  var blocCourant = null, secCourante = null;

  S.etapes.forEach(function (etape) {
    var id = etape.id;
    var type = etape.type || (/^inter-/.test(id) ? 'inter' : 'texte');
    var sec, bloc, morceau;

    // Paragraphe ajouté au bloc précédent : il garde son identifiant (et son effet sur la carte).
    if (etape.avecPrecedent && blocCourant) {
      morceau = el('div', 'morceau-etape');
      morceau.dataset.etape = id;
      remplir(morceau, id, type);
      blocCourant.appendChild(morceau);
      if (etape.hauteur !== undefined) secCourante.style.setProperty('--apres', etape.hauteur + 'vh');
      else secCourante.style.removeProperty('--apres');
      accessible(secCourante, id);
      return;
    }

    sec = el('section', 'etape etape--' + type);
    if (etape.hauteur !== undefined) sec.style.setProperty('--apres', etape.hauteur + 'vh');

    if (type === 'transition') {
      sec.dataset.etape = id;
      sec.setAttribute('aria-hidden', 'true');
      sec.style.setProperty('--h', (etape.hauteur || 100) + 'vh');
      blocCourant = null;
    } else if (type === 'grand') {
      // Grand format pleine largeur, collant.
      sec.dataset.etape = id;
      var col = el('div', 'collant');
      bloc = el('div', 'bloc-grand');
      contenu(bloc.appendChild(el('div', 'bloc-grand-texte')), id);
      col.appendChild(bloc);
      sec.appendChild(col);
      blocCourant = null;
    } else if (type === 'titre-frise') {
      // Titre de la frise : en très grand comme un intertitre ; le sous-titre le rejoint.
      bloc = el('div', 'bloc-inter bloc-inter--frise');
      morceau = el('div', 'morceau-etape');
      morceau.dataset.etape = id;
      remplir(morceau, id, type);
      bloc.appendChild(morceau);
      sec.appendChild(bloc);
      blocCourant = bloc;
    } else if (type === 'inter') {
      // Intertitre : en très grand, directement sur la carte.
      bloc = el('div', 'bloc-inter');
      morceau = el('div', 'morceau-etape');
      morceau.dataset.etape = id;
      remplir(morceau, id, type);
      bloc.appendChild(morceau);
      sec.appendChild(bloc);
      blocCourant = null;
    } else {
      bloc = el('div', 'bloc' + (type === 'encadre' ? ' bloc--encadre' : '') + (type === 'frise' ? ' bloc--frise' : ''));
      morceau = el('div', 'morceau-etape');
      morceau.dataset.etape = id;
      remplir(morceau, id, type);
      bloc.appendChild(morceau);
      sec.appendChild(bloc);
      blocCourant = bloc;
    }
    accessible(sec, id);
    recit.appendChild(sec);
    secCourante = sec;
  });

  function remplir(morceau, id, type) {
    if (/^inter-/.test(id)) {
      var h2 = el('h2', 'inter');
      lignes(id).forEach(function (l, i) { if (i) h2.appendChild(document.createTextNode(' ')); ecrire(h2, l); });
      morceau.appendChild(h2);
    } else if (type === 'frise') {
      lignes(id).forEach(function (l) {
        if (l.trim() === '') return;
        var parts = l.split(' · ');
        var ev = el('div', 'evenement');
        ev.appendChild(el('p', 'ev-date', parts[0]));
        var typeEv = parts[1] || '';
        var pt = el('p', 'ev-type');
        pt.insertAdjacentHTML('beforeend', forme(typeEv));
        pt.appendChild(document.createTextNode(typeEv));
        ev.appendChild(pt);
        ev.appendChild(ecrire(el('p', 'ev-titre'), parts.slice(2).join(' · ')));
        morceau.appendChild(ev);
      });
      var info = A4[id];
      if (info && /^Paris/.test(info.lieux)) morceau.appendChild(el('p', 'ev-lieu', L.paris));
    } else if (type === 'titre-frise') {
      var ht = el('h2', 'inter frise-titre');
      lignes(id).forEach(function (l, i) { if (i) ht.appendChild(document.createTextNode(' ')); ecrire(ht, l); });
      morceau.appendChild(ht);
    } else if (type === 'sous-titre-frise') {
      paragraphes(morceau, lignes(id), 'frise-sous-titre');
    } else {
      contenu(morceau, id);
    }
  }

  // ---------- 5. Méthode, crédits, mention de prototype ----------
  var pied = document.getElementById('pied');
  ['methode', 'credits'].forEach(function (id) {
    if (!blocs[id]) return;   // blocs absents du texte définitif : rien à afficher
    var b = el('div', 'pied-bloc');
    contenu(b, id);
    pied.appendChild(b);
  });
  if (nonVide) pied.appendChild(el('p', 'mention-prototype', L.prototype));

  // ---------- 6. Cartouches (zone visuelle) ----------
  var visuel = document.getElementById('visuel');
  ['carte1', 'carte2', 'graph-kyiv', 'graph-liban'].forEach(function (k) {
    var bx = el('div', 'cartouche' + (k === 'carte2' || k === 'graph-kyiv' || k === 'graph-liban' ? ' cartouche--large' : ''));
    bx.dataset.cle = k;
    bx.setAttribute('aria-hidden', 'true');
    paragraphes(bx, lignes(k + '-titre'), 'cartouche-titre');
    paragraphes(bx, lignes(k + '-sous-titre'), 'cartouche-sous-titre');
    bx.appendChild(el('div', 'cartouche-legende'));
    paragraphes(bx, lignes(k + '-source'), 'cartouche-source');
    visuel.appendChild(bx);
  });

  // ================= Fonctions =================

  function forme(type) {
    var t = type.toLowerCase();
    var svg = '<svg class="ev-forme" width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">';
    if (t.indexOf('guerre') === 0) svg += '<path d="M5 0.6 9.4 5 5 9.4 0.6 5Z" fill="currentColor"/>';
    else if (t.indexOf('décision') === 0) svg += '<rect x="1" y="1" width="8" height="8" fill="currentColor"/>';
    else if (t.indexOf('organisation') === 0) svg += '<circle cx="5" cy="5" r="4" fill="none" stroke="currentColor" stroke-width="1.2"/>';
    else svg += '<circle cx="5" cy="5" r="4.6" fill="currentColor"/>';
    return svg + '</svg>';
  }

  // Tableaux de données pour les lecteurs d'écran, à leur place dans le récit.
  function accessible(sec, id) {
    var fr = new Intl.NumberFormat('fr-FR');
    function nb(v) { return String(v).replace('.', ','); }
    function figure(cleTexte, entetes, rangees) {
      var f = el('figure', 'sr-only');
      var cap = el('figcaption');
      ['-titre', '-sous-titre', '-source'].forEach(function (s) { cap.appendChild(el('span', '', brut(cleTexte + s) + ' ')); });
      f.appendChild(cap);
      var t = el('table'), h = el('tr');
      entetes.forEach(function (e) { var th = el('th', '', e); th.scope = 'col'; h.appendChild(th); });
      var th0 = el('thead'); th0.appendChild(h); t.appendChild(th0);
      var tb = el('tbody');
      rangees.forEach(function (r) { var tr = el('tr'); r.forEach(function (v) { tr.appendChild(el('td', '', v)); }); tb.appendChild(tr); });
      t.appendChild(tb); f.appendChild(t);
      return f;
    }
    var f = null;
    if (id === 's2-1' && D.A1 && D.A1.length) {
      f = figure('carte1', ['Poste', 'Pays', 'Inscrits'], D.A1.map(function (p) { return [p[0], p[1], fr.format(p[2])]; }));
    } else if (id === 's3-3') {
      f = figure('carte2', ['Poste', 'Pays', 'Inscrits', 'Morts liés à la violence politique dans le pays en 2022', 'Palier'],
        D.A2.map(function (p) { return [p[0], p[1], fr.format(p[4]), fr.format(p[5]) + (p[7] ? ' (bilan incluant des violences criminelles)' : ''), String(p[6])]; }));
    } else if (id === 's4-4') {
      f = figure('graph-kyiv', ['Année', 'Participation (%)', 'Abstention (%)'],
        D.A3.map(function (a) { return [String(a.annee), nb(a.participation), nb(a.abstention)]; }));
    } else if (id === 's5-7' && D.A5 && D.A5.length) {
      f = figure('graph-liban', ['Famille', '2017', '2022', '2024'],
        D.A5.map(function (x) { return [x.detail || x.famille].concat([2017, 2022, 2024].map(function (a) { var v = x.valeurs[a]; return v === null || v === undefined ? '' : nb(v); })); }));
    }
    if (f) sec.appendChild(f);
  }

  // ---------- Drapeaux de l'ouverture ----------
  // Une mosaïque serrée de drapeaux des pays en guerre en 2022 (annexe A2, sans les pays dont
  // le bilan tient surtout aux violences criminelles : Brésil, Équateur, Haïti, Mexique) ;
  // au centre, plus grands, l'Ukraine, la France et le Liban, qui ne se chevauchent que légèrement.
  // Dessins simplifiés : emblèmes réduits à leurs formes principales.
  function etoile(cx, cy, r, couleur, trait) {
    var p = [];
    for (var i = 0; i < 10; i++) {
      var a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.382 : r;
      p.push((cx + rr * Math.cos(a)).toFixed(3) + ',' + (cy + rr * Math.sin(a)).toFixed(3));
    }
    return trait ? '<polygon points="' + p.join(' ') + '" fill="none" stroke="' + couleur + '" stroke-width="' + trait + '"/>'
      : '<polygon points="' + p.join(' ') + '" fill="' + couleur + '"/>';
  }
  function bandesH(w, h, cs) { var s = '', e = h / cs.length; cs.forEach(function (c, i) { s += '<rect y="' + i * e + '" width="' + w + '" height="' + (e + 0.01) + '" fill="' + c + '"/>'; }); return s; }
  function bandesV(w, h, cs) { var s = '', e = w / cs.length; cs.forEach(function (c, i) { s += '<rect x="' + i * e + '" width="' + (e + 0.01) + '" height="' + h + '" fill="' + c + '"/>'; }); return s; }
  function cedre() { return '<g fill="#00A651">' +
    '<path d="M180 64 L197 86 Q180 81 163 86 Z"/><path d="M180 76 L211 104 Q196 97 180 100 Q164 97 149 104 Z"/>' +
    '<path d="M180 90 L225 122 Q205 114 180 118 Q155 114 135 122 Z"/><path d="M180 105 L238 141 Q214 132 180 136 Q146 132 122 141 Z"/>' +
    '<path d="M180 121 L246 160 Q220 151 180 155 Q140 151 114 160 Z"/><rect x="175.5" y="150" width="9" height="26"/></g>'; }
  function donneesDrapeaux() { return {
    france: [360, 240, bandesV(360, 240, ['#002395', '#FFFFFF', '#ED2939'])],
    ukraine: [360, 240, bandesH(360, 240, ['#0057B7', '#FFD700'])],
    liban: [360, 240, '<rect width="360" height="60" fill="#EE161F"/><rect y="60" width="360" height="120" fill="#FFFFFF"/><rect y="180" width="360" height="60" fill="#EE161F"/>' + cedre()],
    nigeria: [6, 3, bandesV(6, 3, ['#008751', '#FFFFFF', '#008751'])],
    ethiopie: [12, 6, bandesH(12, 6, ['#078930', '#FCDD09', '#DA121A']) + '<circle cx="6" cy="3" r="1.9" fill="#0F47AF"/>' + etoile(6, 3.1, 1.45, '#FCDD09', 0.16)],
    mali: [3, 2, bandesV(3, 2, ['#14B53A', '#FCD116', '#CE1126'])],
    colombie: [3, 2, '<rect width="3" height="1" fill="#FCD116"/><rect y="1" width="3" height="0.5" fill="#003893"/><rect y="1.5" width="3" height="0.5" fill="#CE1126"/>'],
    bresil: [10, 7, '<rect width="10" height="7" fill="#009C3B"/><polygon points="0.85,3.5 5,0.6 9.15,3.5 5,6.4" fill="#FFDF00"/><circle cx="5" cy="3.5" r="1.75" fill="#002776"/>' +
      '<path d="M3.32 3.05 Q5 2.55 6.72 3.85" fill="none" stroke="#FFFFFF" stroke-width="0.26"/>'],
    venezuela: [3, 2, bandesH(3, 2, ['#FFCC00', '#00247D', '#CF142B']) + (function () { var s = ''; for (var i = 0; i < 8; i++) { var a = Math.PI * (1.12 + i * 0.76 / 7); s += etoile(1.5 + 0.42 * Math.cos(a), 1.3 + 0.42 * Math.sin(a), 0.07, '#FFFFFF'); } return s; })()],
    cameroun: [3, 2, bandesV(3, 2, ['#007A5E', '#CE1126', '#FCD116']) + etoile(1.5, 1, 0.3, '#FCD116')],
    pakistan: [3, 2, '<rect width="3" height="2" fill="#01411C"/><rect width="0.75" height="2" fill="#FFFFFF"/><circle cx="1.92" cy="1.04" r="0.56" fill="#FFFFFF"/><circle cx="2.06" cy="0.93" r="0.48" fill="#01411C"/>' + etoile(2.27, 0.73, 0.15, '#FFFFFF')],
    soudan: [6, 3, bandesH(6, 3, ['#D21034', '#FFFFFF', '#000000']) + '<polygon points="0,0 2,1.5 0,3" fill="#007229"/>'],
    rdcongo: [4, 3, '<rect width="4" height="3" fill="#007FFF"/><polygon points="0,2.4 3.2,0 4,0 4,0.6 0.8,3 0,3" fill="#F7D618"/><polygon points="0,2.7 3.6,0 4,0 4,0.3 0.4,3 0,3" fill="#CE1021"/>' + etoile(0.65, 0.6, 0.42, '#F7D618')],
    mexique: [7, 4, bandesV(7, 4, ['#006847', '#FFFFFF', '#CE1126']) + '<ellipse cx="3.5" cy="1.95" rx="0.5" ry="0.55" fill="#8C5A2B"/><path d="M3 2.5 Q3.5 2.85 4 2.5" fill="none" stroke="#006847" stroke-width="0.12"/>'],
    niger: [7, 6, bandesH(7, 6, ['#E05206', '#FFFFFF', '#0DB02B']) + '<circle cx="3.5" cy="3" r="0.6" fill="#E05206"/>'],
    burkina: [3, 2, bandesH(3, 2, ['#EF2B2D', '#009E49']) + etoile(1.5, 1, 0.33, '#FCD116')],
    haiti: [5, 3, bandesH(5, 3, ['#00209F', '#D21034']) + '<rect x="1.9" y="1.05" width="1.2" height="0.9" fill="#FFFFFF"/><path d="M2.5 1.25 V1.75 M2.25 1.75 H2.75" stroke="#016A16" stroke-width="0.12"/>'],
    equateur: [4, 2, '<rect width="4" height="1" fill="#FFDD00"/><rect y="1" width="4" height="0.5" fill="#034EA2"/><rect y="1.5" width="4" height="0.5" fill="#ED1C24"/><ellipse cx="2" cy="1" rx="0.28" ry="0.36" fill="#7FB4E0" stroke="#8C6F3E" stroke-width="0.06"/>'],
    birmanie: [3, 2, bandesH(3, 2, ['#FECB00', '#34B233', '#EA2839']) + etoile(1.5, 1.05, 0.75, '#FFFFFF')],
    yemen: [3, 2, bandesH(3, 2, ['#CE1126', '#FFFFFF', '#000000'])],
    syrie: [3, 2, bandesH(3, 2, ['#007A3D', '#FFFFFF', '#000000']) + etoile(0.94, 1.02, 0.25, '#CE1126') + etoile(1.5, 1.02, 0.25, '#CE1126') + etoile(2.06, 1.02, 0.25, '#CE1126')]
  }; }
  // Grain fin : une texture de bruit calculée une seule fois, posée sur chaque drapeau.
  // (Un filtre feTurbulence recalculé à chaque image de l'ondulation coûterait trop cher.)
  function texturegrain() {
    try {
      var c = document.createElement('canvas'); c.width = c.height = 128;
      var x = c.getContext('2d'), img = x.createImageData(128, 128);
      for (var i = 0; i < img.data.length; i += 4) {
        var v = 128 + (Math.random() - 0.5) * 150;
        img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255;
      }
      x.putImageData(img, 0, 0);
      return c.toDataURL('image/png');
    } catch (e) { return ''; }
  }

  // Nuage de drapeaux : il part du dessus de « les », dans le titre, et descend vers le bas à droite
  // en occupant l'espace à droite du titre. L'Ukraine, la France et le Liban, plus grands, au cœur du nuage.
  function mosaique() { return ['soudan', 'birmanie', 'yemen', 'nigeria', 'colombie', 'rdcongo', 'mali', 'syrie', 'ethiopie', 'burkina', 'pakistan', 'niger', 'cameroun', 'venezuela']; }

  function construireDrapeaux() {
    var boite = el('div', 'drapeaux');
    boite.setAttribute('role', 'img');
    boite.setAttribute('aria-label', (L.aria || {}).drapeaux || '');
    var DRAPEAUX = donneesDrapeaux(), LISTE = mosaique();
    var grain = texturegrain();
    if (grain) document.documentElement.style.setProperty('--grain-image', 'url(' + grain + ')');
    var fixe = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // Définitions communes : filtres, grain, ombre qui glisse, tranches de l'ondulation, motifs des trois grands.
    var N = 36, lt = 360 / N;
    var defs = '<defs>' +
      '<filter id="f-fond" color-interpolation-filters="sRGB"><feColorMatrix type="saturate" values="0.62"/><feComponentTransfer><feFuncR type="linear" slope="0.56"/><feFuncG type="linear" slope="0.56"/><feFuncB type="linear" slope="0.56"/></feComponentTransfer></filter>' +
      '<filter id="f-sous-texte" color-interpolation-filters="sRGB"><feColorMatrix type="saturate" values="0.5"/><feComponentTransfer><feFuncR type="linear" slope="0.3"/><feFuncG type="linear" slope="0.3"/><feFuncB type="linear" slope="0.3"/></feComponentTransfer></filter>' +
      '<filter id="f-avant" color-interpolation-filters="sRGB"><feColorMatrix type="saturate" values="0.86"/><feComponentTransfer><feFuncR type="linear" slope="0.95"/><feFuncG type="linear" slope="0.95"/><feFuncB type="linear" slope="0.95"/></feComponentTransfer></filter>' +
      (grain ? '<pattern id="grain-motif" width="128" height="128" patternUnits="userSpaceOnUse"><image href="' + grain + '" width="128" height="128"/></pattern>' : '') +
      '<linearGradient id="ombre-vague" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="360" y2="0" spreadMethod="repeat">' +
      '<stop offset="0" stop-color="#000" stop-opacity="0.14"/><stop offset="0.5" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.14"/>' +
      (fixe ? '' : '<animateTransform attributeName="gradientTransform" type="translate" from="0 0" to="-360 0" dur="8s" repeatCount="indefinite"/>') + '</linearGradient>';
    for (var i = 0; i < N; i++) defs += '<clipPath id="tr-' + i + '"><rect shape-rendering="crispEdges" x="' + (i * lt - 0.6) + '" y="-20" width="' + (lt + 1.2) + '" height="280"/></clipPath>';
    ['ukraine', 'france', 'liban'].forEach(function (k) { defs += '<g id="motif-' + k + '">' + DRAPEAUX[k][2] + '</g>'; });
    defs += '</defs>';

    function hasard(graine) { var x = graine; return function () { x = (x * 9301 + 49297) % 233280; return x / 233280; }; }
    function relatif(r, o) { return { l: r.left - o.left, t: r.top - o.top, r: r.right - o.left, b: r.bottom - o.top, w: r.width, h: r.height }; }
    // Position du mot « les » (dernier mot du premier surlignage) ; à défaut, le bout du surlignage.
    function motLes(h1) {
      var m = h1.querySelector('mark.surligne');
      if (!m) return null;
      var w = document.createTreeWalker(m, NodeFilter.SHOW_TEXT), n, dernier = null;
      while ((n = w.nextNode())) if (/\S/.test(n.nodeValue)) dernier = n;
      if (!dernier) return m.getBoundingClientRect();
      var v = dernier.nodeValue, fin = v.replace(/\s+$/, '').length, debut = v.lastIndexOf(' ', fin - 1) + 1;
      var rg = document.createRange(); rg.setStart(dernier, debut); rg.setEnd(dernier, fin);
      return rg.getBoundingClientRect();
    }

    var cleNuage = '';
    // Position des « : » qui terminent la première ligne du titre.
    function deuxPoints(h1) {
      var l = h1.querySelector('.titre-ligne1 .insec');
      if (!l) return null;
      var w = document.createTreeWalker(l, NodeFilter.SHOW_TEXT), n;
      while ((n = w.nextNode())) {
        var i = n.nodeValue.indexOf(':');
        if (i >= 0) { var rg = document.createRange(); rg.setStart(n, i); rg.setEnd(n, i + 1); return rg.getBoundingClientRect(); }
      }
      return null;
    }
    boite.__placer = function (collant, h1, textes) {
      var o = collant.getBoundingClientRect(), W = o.width, H = o.height;
      if (!W || !H) return;
      // Même mise en page qu'au dernier calcul : on ne touche à rien (pas de clignotement).
      // (la clé suit aussi la position des « : », qui bouge quand la police du titre arrive)
      var t0 = h1.getBoundingClientRect(), dp0 = deuxPoints(h1) || t0;
      var cle = [W, H, t0.left - o.left, t0.top - o.top, t0.width, t0.height, dp0.left - o.left, dp0.top - o.top].map(Math.round).join(',');
      if (cle === cleNuage) return;
      cleNuage = cle;
      var l1 = h1.querySelector('.titre-ligne1');
      var les = relatif(motLes(h1) || h1.getBoundingClientRect(), o), R = relatif(textes.getBoundingClientRect(), o);
      var L1 = relatif((l1 || h1).getBoundingClientRect(), o);
      var etroit = W < 768, k = etroit ? W / 390 : Math.min(1.25, W / 1440);
      var alea = hasard(23);
      // Trois grands drapeaux en évidence à droite, en cascade, juste sous la première ligne du titre.
      var wg = etroit ? 118 * k : 290 * k, dxg = wg * 0.58, dyg = wg * (etroit ? 0.42 : 0.39), C;
      if (!etroit) {
        // À droite, sans toucher le texte (le bord gauche de l'Ukraine reste à droite de la colonne).
        C = [W - Math.max(70, W * 0.06) - wg * 1.08, 0];
        C[0] = Math.max(C[0], Math.max(R.r, 0) + 28 + dxg + wg * 0.47);
        C[0] = Math.min(C[0], W - 16 - dxg - wg * 0.47);
        C[1] = Math.max(H * 0.5, L1.b + 8 + dyg + wg / 3);
        C[1] = Math.min(C[1], H - 40 - dyg - wg / 3);
      } else {
        C = [W * 0.56, Math.max(wg / 3 + dyg + 14, les.t * 0.5)];
      }
      var GRANDS = [['ukraine', C[0] - dxg, C[1] - dyg, wg * 0.94], ['liban', C[0] + dxg, C[1] + dyg, wg * 0.94], ['france', C[0], C[1], wg]];
      // Zone du nuage : du dessus de « les » jusqu'au bord droit, en passant sous le texte.
      var zone = etroit ? [[8, 8], [W - 8, 8], [W - 8, L1.b + 30], [8, L1.b + 30]]
        : [[les.l - 40, Math.max(12, les.t - H * 0.16)], [W - 14, 12], [W - 14, H - 14], [W * 0.34, H - 14], [les.l - 90, les.b + H * 0.12]];
      function dedans(x, y) {
        var c = false;
        for (var a = 0, b = zone.length - 1; a < zone.length; b = a++) {
          var xa = zone[a][0], ya = zone[a][1], xb = zone[b][0], yb = zone[b][1];
          if ((ya > y) !== (yb > y) && x < (xb - xa) * (y - ya) / (yb - ya) + xa) c = !c;
        }
        return c;
      }
      var bx = d3min(zone, 0), by = d3min(zone, 1), bX = d3max(zone, 0), bY = d3max(zone, 1);
      function d3min(z, i) { return Math.min.apply(null, z.map(function (p) { return p[i]; })); }
      function d3max(z, i) { return Math.max.apply(null, z.map(function (p) { return p[i]; })); }
      // Placement « meilleur candidat » : chaque drapeau va là où il y a le plus de place.
      var centres = GRANDS.map(function (g) { return [g[1], g[2], g[3] * 0.55]; });
      var depart = [les.l + les.w * 0.5, Math.max(16 + 30 * k, les.t - 52 * k)];
      var petits = LISTE.map(function (p, i) {
        var ratio = DRAPEAUX[p][0] / DRAPEAUX[p][1];
        var w = (etroit ? 76 + 24 * alea() : 160 + 45 * alea()) * k, h = w / ratio;
        var best = null, bestD = -1;
        if (i === 0 && !etroit) best = depart.slice();
        else {
          for (var c = 0; c < 60; c++) {
            var x = bx + alea() * (bX - bx), y = by + alea() * (bY - by);
            if (!dedans(x, y)) { c--; if (c < -400) break; continue; }
            var dmin = Infinity;
            centres.forEach(function (q) { dmin = Math.min(dmin, Math.hypot(x - q[0], y - q[1]) - q[2]); });
            if (dmin > bestD) { bestD = dmin; best = [x, y]; }
          }
        }
        if (!best) best = depart.slice();
        centres.push([best[0], best[1], w * 0.42]);
        return { p: p, x: best[0], y: best[1], w: w, h: h, a: (alea() * 2 - 1) * 6 };
      });
      // Pour boucher les vides : chaque drapeau grossit tant qu'il ne recouvre pas trop ses voisins.
      function boiteF(f, e) { return { l: f.x - f.w * e / 2, r: f.x + f.w * e / 2, t: f.y - f.h * e / 2, b: f.y + f.h * e / 2 }; }
      function recouv(a, b) { return Math.max(0, Math.min(a.r, b.r) - Math.max(a.l, b.l)) * Math.max(0, Math.min(a.b, b.b) - Math.max(a.t, b.t)); }
      var grandsB = GRANDS.map(function (g) { return { l: g[1] - g[3] / 2, r: g[1] + g[3] / 2, t: g[2] - g[3] / 3, b: g[2] + g[3] / 3 }; });
      for (var tour = 0; tour < 14; tour++) {
        petits.forEach(function (f, i) {
          if (f.w > (etroit ? 116 : 235) * k) return;
          var e = 1.05, b0 = boiteF(f, e), aire = f.w * f.h * e * e, total = 0;
          petits.forEach(function (g, j) { if (j !== i) total += recouv(b0, boiteF(g, 1)); });
          grandsB.forEach(function (g) { total += recouv(b0, g); });
          var horsZone = b0.l < 4 || b0.r > W - 4 || b0.t < 4 || b0.b > H - 4;
          if (!horsZone && total < aire * 0.16) { f.w *= e; f.h *= e; }
        });
      }
      petits.forEach(function (a) {
        a.x = Math.min(Math.max(a.x, a.w / 2 + 6), W - a.w / 2 - 6);
        a.y = Math.min(Math.max(a.y, a.h / 2 + 6), H - a.h / 2 - 6);
      });
      // Sous le texte, les drapeaux sont plus sombres pour que le texte reste lisible.
      var texte = { l: R.l - 10, t: R.t - 10, r: Math.max(R.r, L1.r) + 10, b: R.b + 10 };
      function sousTexte(f) { return !(f.x + f.w / 2 < texte.l || f.x - f.w / 2 > texte.r || f.y + f.h / 2 < texte.t || f.y - f.h / 2 > texte.b); }
      var s = '<svg class="pile" width="' + W.toFixed(0) + '" height="' + H.toFixed(0) + '" viewBox="0 0 ' + W.toFixed(0) + ' ' + H.toFixed(0) + '" aria-hidden="true">' + defs;
      petits.forEach(function (f) {
        var d = DRAPEAUX[f.p];
        s += '<g class="pile-fond" filter="url(#' + (sousTexte(f) ? 'f-sous-texte' : 'f-fond') + ')" transform="rotate(' + f.a.toFixed(1) + ' ' + f.x.toFixed(1) + ' ' + f.y.toFixed(1) + ') translate(' + (f.x - f.w / 2).toFixed(1) + ',' + (f.y - f.h / 2).toFixed(1) + ')">' +
          '<rect class="detoure" x="-3" y="-3" width="' + (f.w + 6).toFixed(1) + '" height="' + (f.h + 6).toFixed(1) + '"/>' +
          '<svg width="' + f.w.toFixed(1) + '" height="' + f.h.toFixed(1) + '" viewBox="0 0 ' + d[0] + ' ' + d[1] + '" preserveAspectRatio="none">' + d[2] + '</svg></g>';
      });
      GRANDS.forEach(function (c) {
        var e = c[3] / 360;
        s += '<g class="drapeau-centre" transform="translate(' + c[1].toFixed(1) + ',' + c[2].toFixed(1) + ') scale(' + e.toFixed(4) + ') translate(-180,-120)">' +
          '<rect class="detoure" x="' + (-7 / e).toFixed(1) + '" y="' + (-7 / e).toFixed(1) + '" width="' + (360 + 14 / e).toFixed(1) + '" height="' + (240 + 14 / e).toFixed(1) + '"/><g filter="url(#f-avant)">';
        for (var j = 0; j < N; j++) s += '<g class="tranche" style="animation-delay:' + (-(8 * j / N)).toFixed(3) + 's"><use href="#motif-' + c[0] + '" clip-path="url(#tr-' + j + ')"/></g>';
        s += '<rect width="360" height="240" fill="url(#ombre-vague)"/>' + (grain ? '<rect class="grain" width="360" height="240" fill="url(#grain-motif)"/>' : '') + '</g></g>';
      });
      // Noms des trois pays, en petites capitales, sur un cartouche noir
      var etiq = (L.drapeauxOuverture || {}), tz = etroit ? 10.5 : 16 * Math.max(0.85, k);
      GRANDS.forEach(function (c) {
        if (!etiq[c[0]]) return;
        var t = etiq[c[0]].replace(/[<&]/g, ''), lw = tz * 1.3 + t.length * tz * 0.72, hh = tz * 1.9;
        var demiL = c[3] / 2, demiH = c[3] / 3;
        // Sous chaque drapeau (l'Ukraine et la France à gauche, le Liban à droite), loin du texte.
        var x = c[0] === 'liban' ? c[1] + demiL - lw : c[1] - demiL, y = c[2] + demiH + hh * 0.5 + 9;
        s += '<g class="etiquette-drapeau" transform="translate(' + x.toFixed(1) + ',' + y.toFixed(1) + ')"><rect y="' + (-hh / 2).toFixed(1) + '" width="' + lw.toFixed(1) + '" height="' + hh.toFixed(1) + '"/>' +
          '<text x="' + (tz * 0.65).toFixed(1) + '" dy="0.36em" style="font-size:' + tz.toFixed(1) + 'px">' + t + '</text></g>';
      });
      boite.innerHTML = s + '</svg>';
    };
    return boite;
  }

  // Largeur utile de la page (sans la barre de défilement), pour la grille de 12 colonnes.
  function largeur() { document.documentElement.style.setProperty('--vw', document.documentElement.clientWidth + 'px'); }
  largeur();
  window.addEventListener('resize', largeur);

  document.documentElement.classList.add('recit-pret');
})();
