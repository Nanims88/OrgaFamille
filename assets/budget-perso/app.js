import * as DB from './db.js';
import * as C from './calc.js';

const CLE_PIN = 'budgetperso_pin_hash';
const CLE_SESSION = 'budgetperso_ok';
const CLE_THEME = 'budgetperso_theme';

function eur(n) {
  return (n || 0).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' });
}
function dateFR(iso) {
  if (!iso) return '';
  return C.parseISODate(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
}
function auj() { return C.toISODate(new Date()); }

async function sha256(txt) {
  const buffer = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(txt));
  return [...new Uint8Array(buffer)].map(b => b.toString(16).padStart(2, '0')).join('');
}

// Le code est cree localement au premier lancement : rien n'est ecrit dans le depot.
async function demarrerPortail() {
  if (sessionStorage.getItem(CLE_SESSION) === '1') { entrerDansApp(); return; }
  const hashExistant = localStorage.getItem(CLE_PIN);
  const titre = document.getElementById('gate-titre');
  const sousTitre = document.getElementById('gate-soustitre');
  if (!hashExistant) {
    titre.textContent = 'Creer un code';
    sousTitre.textContent = 'Choisis un code a 4 chiffres ou plus, garde-le pour toi.';
  }
  document.getElementById('gate-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const saisie = document.getElementById('gate-input').value.trim();
    if (!saisie) return;
    if (!localStorage.getItem(CLE_PIN)) {
      localStorage.setItem(CLE_PIN, await sha256(saisie));
      sessionStorage.setItem(CLE_SESSION, '1');
      entrerDansApp();
      return;
    }
    const hash = await sha256(saisie);
    if (hash === localStorage.getItem(CLE_PIN)) {
      sessionStorage.setItem(CLE_SESSION, '1');
      entrerDansApp();
    } else {
      document.getElementById('gate-erreur').textContent = 'Code incorrect.';
    }
  });
}

function entrerDansApp() {
  document.getElementById('gate').style.display = 'none';
  document.getElementById('app').classList.add('pret');
  if (localStorage.getItem(CLE_THEME) === 'sombre') document.body.classList.add('theme-sombre');
  DB.initialiserSiVide().then(() => {
    window.addEventListener('hashchange', route);
    route();
  });
}

const ONGLETS = [
  { id: 'accueil', label: '🏠 Accueil' },
  { id: 'saisie', label: '⚡ Saisie' },
  { id: 'semaine', label: '📆 Semaine' },
  { id: 'habitudes', label: '🌸 Habitudes' },
  { id: 'projets', label: '🎯 Projets' },
  { id: 'cycle', label: '🔄 Cycle' },
  { id: 'dettes', label: '💳 Dettes' },
  { id: 'bonus', label: '🎁 Bonus' },
  { id: 'parametres', label: '⚙️ Parametres' },
  { id: 'donnees', label: '📁 Import / Export' }
];

const RENDUS = {
  accueil: renderAccueil,
  saisie: renderSaisie,
  semaine: renderSemaine,
  habitudes: renderHabitudes,
  projets: renderProjets,
  cycle: renderCycle,
  dettes: renderDettes,
  bonus: renderBonus,
  parametres: renderParametres,
  donnees: renderDonnees
};

// Navigation a deux niveaux : les ecrans regroupes par frequence d'usage reelle
// (quotidien / vie perso / mensuel / occasionnel), pour eviter de tout mettre au meme niveau.
const GROUPES = [
  { id: 'quotidien', label: '🏠 Au quotidien', onglets: ['accueil', 'saisie', 'semaine', 'habitudes'] },
  { id: 'vie', label: '✨ Ma vie', onglets: ['projets'] },
  { id: 'mois', label: '📊 Le mois', onglets: ['cycle'] },
  { id: 'ponctuel', label: '⚙️ De temps en temps', onglets: ['dettes', 'bonus', 'parametres', 'donnees'] }
];

function groupeDe(ongletId) {
  return GROUPES.find(g => g.onglets.includes(ongletId)) || GROUPES[0];
}

// Affiche le sous-menu du groupe demande (et lui seul), sans toucher au reste du DOM.
function afficherGroupe(groupeId) {
  const nav = document.getElementById('nav-onglets');
  nav.querySelectorAll('.nav-groupe').forEach(b => b.classList.toggle('actif', b.dataset.groupe === groupeId));
  nav.querySelectorAll('.nav-sous-groupe').forEach(sg => {
    sg.classList.toggle('ouvert', sg.dataset.sousGroupe === groupeId);
  });
}

function ouvrirMenuMobile() {
  document.getElementById('barre-laterale').classList.add('ouverte');
  document.getElementById('voile-mobile').classList.add('visible');
}
function fermerMenuMobile() {
  document.getElementById('barre-laterale').classList.remove('ouverte');
  document.getElementById('voile-mobile').classList.remove('visible');
}

async function route() {
  fermerMenuMobile();
  const id = (location.hash.slice(1) || 'accueil');
  afficherGroupe(groupeDe(id).id);
  document.querySelectorAll('nav.modules a').forEach(a => a.classList.toggle('actif', a.dataset.onglet === id));
  const zone = document.getElementById('vue');
  zone.innerHTML = '<p class="vide">Chargement…</p>';
  const rendu = RENDUS[id] || renderAccueil;
  await rendu(zone);
}

// Barre laterale verticale en accordeon : un groupe ouvert a la fois (celui de l'onglet
// courant au chargement), chevron qui pivote pour montrer l'etat ouvert/ferme.
function construireNav() {
  const nav = document.getElementById('nav-onglets');
  nav.innerHTML = GROUPES.map(g => `
    <div class="nav-section">
      <button type="button" class="nav-groupe" data-groupe="${g.id}">
        <span>${g.label}</span>
        <span class="nav-chevron">▸</span>
      </button>
      <div class="nav-sous-groupe" data-sous-groupe="${g.id}">
        ${g.onglets.map(id => {
          const o = ONGLETS.find(x => x.id === id);
          return `<a href="#${o.id}" data-onglet="${o.id}">${o.label}</a>`;
        }).join('')}
      </div>
    </div>
  `).join('');
  nav.querySelectorAll('.nav-groupe').forEach(btn => {
    btn.addEventListener('click', () => {
      const groupe = GROUPES.find(g => g.id === btn.dataset.groupe);
      const ongletCourant = location.hash.slice(1) || 'accueil';
      if (groupe.onglets.includes(ongletCourant)) {
        afficherGroupe(groupe.id);
      } else {
        location.hash = groupe.onglets[0];
      }
    });
  });
}

async function infosCycle(refDate = new Date()) {
  const config = await DB.getConfig();
  const { debut, fin } = C.cycleContenant(refDate, config.jourCycle);
  const nbLundis = C.compterLundis(debut, fin);
  const carburantHebdo = C.carburantHebdo(config.enveloppe.carburant);
  const budgetCycleEnveloppe = C.enveloppeCycleTotal({
    carburantHebdoMontant: carburantHebdo,
    nbLundis,
    courses: config.enveloppe.coursesMensuel,
    tabac: config.enveloppe.tabacMensuel,
    variable: config.enveloppe.variableMensuel
  });
  const enveloppeHebdo = C.enveloppeHebdomadaire(budgetCycleEnveloppe, nbLundis);
  return { config, debut, fin, nbLundis, carburantHebdo, budgetCycleEnveloppe, enveloppeHebdo };
}

async function transactionsEntre(debutISO, finISO) {
  const toutes = await DB.getAll('transactions');
  return toutes.filter(t => t.date >= debutISO && t.date <= finISO);
}

// Solde reel du compte principal : dernier solde connu + mouvements reels depuis (jamais les
// saisies a une date future, qui ne sont encore qu'une anticipation).
async function soldePrincipalActuel(config) {
  if (!config.dernierSolde.date) return { montant: config.dernierSolde.montant, connu: false, mouvements: [] };
  const mouvements = (await DB.getAll('transactions')).filter(t => t.compte === 'principal' && t.date > config.dernierSolde.date && t.date <= auj());
  const montant = C.soldeTheorique({ soldeInitial: config.dernierSolde.montant, transactions: mouvements });
  return { montant, connu: true, mouvements };
}

// Ne jamais suggerer de virer plus que ce que le decouvert autorise permet reellement.
function plafonnerParDecouvert(montantSuggere, soldeReel, seuilDecouvertAutorise) {
  const margeDisponible = Math.max(0, C.round2(soldeReel - seuilDecouvertAutorise));
  return C.round2(Math.min(montantSuggere, margeDisponible));
}

function totalDepenses(transactions, filtreCategorie) {
  return transactions
    .filter(t => t.montant < 0 && (!filtreCategorie || filtreCategorie(t.categorie)))
    .reduce((s, t) => s + Math.abs(t.montant), 0);
}

function totalChargesFixes(config) {
  return config.chargesFixes.reduce((s, c) => s + c.montant, 0);
}

// Lundi de la semaine ou commence le suivi : tout ce qui est avant est neutralise
// (le cycle garde ses vraies dates, mais rien avant le demarrage n'est a rattraper).
function seuilLundiSuivi(config) {
  return C.toISODate(C.lundiDeLaSemaine(C.parseISODate(config.dateDemarrage)));
}

// Calcule chaque semaine du cycle une seule fois (disponible, depense, virement fait ou
// suggere...) : base commune reutilisee par l'accueil, l'onglet Semaine et les projections,
// pour ne jamais avoir deux endroits qui refont le meme calcul avec un risque de diverger.
// Le montant suggere pour une semaine pas encore faite est plafonne par le decouvert autorise
// reellement disponible aujourd'hui : jamais de suggestion qu'on ne pourrait pas se permettre.
async function calculerSemainesCycle() {
  const { config, debut, fin, budgetCycleEnveloppe } = await infosCycle();
  const seuil = seuilLundiSuivi(config);
  const lundis = C.listerLundis(debut, fin);
  const virements = await DB.getAll('virementsHebdo');
  const idsEnveloppe = new Set(config.categories.filter(c => c.enveloppe).map(c => c.id));
  const { montant: soldeReel } = await soldePrincipalActuel(config);

  // Ce qui reste du budget du cycle (une fois deduits les virements deja faits) est reparti a
  // parts egales sur les semaines encore a faire : si 150€ restent pour 3 semaines, chacune
  // suggere 50€, pas 50 puis 100 puis 150 (ca s'accumulait au lieu de se reequilibrer).
  const lundisActifsISO = lundis.map(l => C.toISODate(l)).filter(d => d >= seuil);
  const virementParLundi = Object.fromEntries(virements.map(v => [v.dateLundi, v.montantVirement]));
  const dejaVire = lundisActifsISO.reduce((s, d) => s + (virementParLundi[d] !== undefined ? virementParLundi[d] : 0), 0);
  const nbSemainesRestantes = lundisActifsISO.filter(d => virementParLundi[d] === undefined).length;
  const montantRestantCycle = Math.max(0, C.round2(budgetCycleEnveloppe - dejaVire));
  const montantParSemaineRestante = nbSemainesRestantes > 0 ? C.round2(montantRestantCycle / nbSemainesRestantes) : 0;

  // Diminue au fil des semaines pas encore faites, pour ne jamais plafonner deux virements
  // sur la meme marge : sinon chaque semaine se croit seule a disposer du solde d'aujourd'hui.
  let soldeProjete = soldeReel;
  // Jusqu'ou les echeances de dettes (Izicarte, PayPal 4X...) ont deja ete deduites de soldeProjete.
  let curseurEcheances = auj();
  // Les saisies a date future (hors enveloppe, ex: charge fixe anticipee) ne sont pas dans
  // soldeReel (reserve aux mouvements passes) : aujourd'hui lui-meme est deja compte dedans,
  // donc on ne reprend qu'a partir de demain pour ne rien compter deux fois.
  let curseurSaisiesFutures = C.toISODate(C.addDays(C.parseISODate(auj()), 1));
  const semaines = [];
  for (const lundi of lundis) {
    const dateLundi = C.toISODate(lundi);
    if (dateLundi < seuil) {
      semaines.push({ dateLundi, neutralisee: true });
      continue;
    }
    const dimanche = C.addDays(lundi, 6);
    const dateFinSemaine = C.toISODate(dimanche <= fin ? dimanche : fin);
    const transactionsSemaine = await transactionsEntre(dateLundi, dateFinSemaine);
    const depense = totalDepenses(transactionsSemaine, id => idsEnveloppe.has(id));
    const virement = virements.find(v => v.dateLundi === dateLundi);
    const montantVirement = virement ? virement.montantVirement : null;
    const budgetEffectif = montantVirement !== null ? montantVirement : montantParSemaineRestante;
    // Une fois le virement fait, l'argent est considere comme depense pour son usage (ex. Boursorama
    // non suivi au jour le jour) meme si rien n'est saisi ensuite : on ne le compte pas deux fois
    // en le reportant sur la semaine suivante.
    const depenseEffective = virement ? Math.max(depense, montantVirement) : depense;
    const { disponible, reste } = C.soldeSemaine({ budgetSemaine: budgetEffectif, depense: depenseEffective });
    // Pas encore vire : le montant suggere tient compte des saisies deja faites cette semaine
    // (se reajuste tout seul) et ne depasse jamais ce que le decouvert autorise permet.
    const suggestionTheorique = virement ? montantVirement : Math.max(0, reste);
    // Les echeances de dettes connues avant cette semaine vont reellement sortir du compte d'ici
    // la, que le virement enveloppe de cette semaine-la soit fait ou non : on les deduit toujours.
    const echeances = await echeancesDettesEntre(curseurEcheances, dateLundi);
    // echeances[].montant est deja negatif (sortie d'argent) : on l'ajoute tel quel au solde projete.
    soldeProjete = C.round2(soldeProjete + echeances.reduce((s, e) => s + e.montant, 0));
    curseurEcheances = C.toISODate(C.addDays(lundi, 1));
    // Idem pour les saisies deja faites a une date future (hors categories enveloppe, qui elles
    // sont deja couvertes par le virement lui-meme) : une charge anticipee doit reduire la marge
    // avant qu'on suggere le virement suivant, pas rester invisible jusqu'a ce qu'elle tombe.
    const saisiesFutures = await transactionsHorsEnveloppeEntre(curseurSaisiesFutures, dateLundi, idsEnveloppe);
    soldeProjete = C.round2(soldeProjete + saisiesFutures.reduce((s, t) => s + t.montant, 0));
    curseurSaisiesFutures = C.toISODate(C.addDays(lundi, 1));
    const virementSuggere = virement ? montantVirement : plafonnerParDecouvert(suggestionTheorique, soldeProjete, config.seuilDecouvertAutorise);
    const reduitPourDecouvert = !virement && virementSuggere < suggestionTheorique;
    const aujourdhui = dateLundi <= auj() && auj() <= dateFinSemaine;
    semaines.push({
      dateLundi, dateFinSemaine, disponible, reste, depense, montantVirement, virementSuggere,
      suggestionTheorique, reduitPourDecouvert, fait: !!virement, idVirement: virement ? virement.id : null,
      aujourdhui, neutralisee: false, budgetEffectif
    });
    // Les virements deja faits sont deja deduits de soldeReel (transaction reelle) : ne pas les
    // soustraire une 2e fois. Seuls les virements pas-encore-faits grignotent la marge projetee.
    if (!virement) soldeProjete = C.round2(soldeProjete - virementSuggere);
  }
  return semaines;
}

// La semaine en cours prime sur les autres ; a defaut (cycle a peine demarre), on retombe sur
// la derniere connue plutot que de planter l'affichage.
function semaineCouranteParmi(semaines) {
  const actives = semaines.filter(s => !s.neutralisee);
  if (!actives.length) return null;
  return actives.find(s => s.aujourdhui) || actives[actives.length - 1];
}

// Ce qu'il reste reellement a virer vers l'enveloppe pour financer tout le reste du cycle.
// Calcule directement (budget total du cycle moins ce qui a deja ete reellement vire, jamais
// negatif) plutot qu'en additionnant les "virement suggere" de chaque semaine : ces derniers sont
// plafonnes par le decouvert autorise (calculerSemainesCycle), donc leur somme peut etre inferieure
// au vrai montant encore du si le decouvert ne permet pas de tout suggerer d'un coup. Utilise a la
// fois par le "reste a vivre reel" de l'accueil et par la projection de tresorerie, pour ne jamais
// diverger.
// Accepte des semaines deja calculees (calculerSemainesCycle) pour eviter de refaire toute la
// boucle hebdo quand l'appelant les a deja sous la main (ex: renderAccueil).
async function virementsEnveloppeRestants(semainesPrecalculees) {
  const { budgetCycleEnveloppe } = await infosCycle();
  const semaines = semainesPrecalculees || await calculerSemainesCycle();
  const dejaVire = C.round2(semaines.filter(s => !s.neutralisee && s.fait).reduce((s, sem) => s + sem.montantVirement, 0));
  // Montant theorique restant, SANS tenir compte du decouvert : utile pour l'echeancier et la
  // projection de tresorerie, qui doivent justement alerter AVANT qu'on atteigne le mur.
  const virementsRestants = Math.max(0, C.round2(budgetCycleEnveloppe - dejaVire));
  // Montant qui va REELLEMENT sortir du compte : somme des suggestions hebdo deja plafonnees par
  // le decouvert (calculerSemainesCycle). Si le decouvert est deja epuise, les semaines pas
  // encore faites suggerent 0€ -- ca ne doit pas pour autant plomber le "reste a vivre reel" avec
  // un montant qu'on sait deja irrealisable : le decouvert serait sinon compte deux fois (une
  // fois pour bloquer le virement, une fois en trop dans le reste a vivre).
  const virementsRestantsRealistes = C.round2(semaines.filter(s => !s.neutralisee && !s.fait).reduce((s, sem) => s + sem.virementSuggere, 0));
  const prochainLundiPasFait = semaines.find(s => !s.neutralisee && !s.fait) || null;
  return { virementsRestants, virementsRestantsRealistes, prochainLundiPasFait, semaines };
}

// ---------- Habitudes ----------
async function habitudesActives() {
  return (await DB.getAll('habitudes')).filter(h => !h.archive);
}

// Id compose (habitude + jour) : une coche = une ligne, pas de compteur a maintenir a part.
function idCoche(habitudeId, dateISO) {
  return `${habitudeId}__${dateISO}`;
}

async function basculerHabitude(habitudeId, dateISO) {
  const id = idCoche(habitudeId, dateISO);
  const existe = await DB.get('habitudesCoches', id);
  if (existe) await DB.remove('habitudesCoches', id);
  else await DB.put('habitudesCoches', { id, habitudeId, date: dateISO });
}

// Reutilisee par l'accueil (aujourd'hui seulement) et l'onglet Habitudes (idem, au-dessus de la
// grille) : onApresBascule permet a l'onglet Habitudes de rafraichir aussi la grille juste en
// dessous quand on coche/decoche depuis la checklist du jour (et inversement), sans quoi les deux
// vues divergent tant qu'on ne change pas d'onglet.
async function rendreHabitudesDuJour(containerEl, onApresBascule) {
  const habitudes = await habitudesActives();
  const dateISO = auj();
  const toutesCoches = await DB.getAll('habitudesCoches');
  const cochesAuj = new Set(toutesCoches.filter(c => c.date === dateISO).map(c => c.habitudeId));
  containerEl.innerHTML = habitudes.length ? `<div class="habitudes-liste">${habitudes.map(h => `
    <div class="habitude-item${cochesAuj.has(h.id) ? ' coche' : ''}" data-id="${h.id}">
      <span class="habitude-rond">${cochesAuj.has(h.id) ? '✓' : ''}</span>
      <span class="habitude-libelle">${h.icone || '🌸'} ${h.libelle}</span>
    </div>
  `).join('')}</div>` : '<p class="vide" style="padding:16px">Aucune habitude pour l\'instant — ajoute-en depuis l\'onglet Habitudes.</p>';
  containerEl.querySelectorAll('.habitude-item').forEach(el => {
    el.addEventListener('click', async () => {
      await basculerHabitude(el.dataset.id, dateISO);
      await rendreHabitudesDuJour(containerEl, onApresBascule);
      if (onApresBascule) await onApresBascule();
    });
  });
}

async function rendreGrilleHabitudes(containerEl, onApresBascule) {
  const habitudes = await habitudesActives();
  if (!habitudes.length) {
    containerEl.innerHTML = '<p class="vide" style="padding:16px">Aucune habitude a suivre pour l\'instant.</p>';
    return;
  }
  const jours = C.derniersJoursISO(21);
  const cocheSet = new Set((await DB.getAll('habitudesCoches')).map(c => c.id));
  containerEl.innerHTML = `
    <table class="tableau-habitudes">
      <thead><tr>
        <th></th>
        ${jours.map(j => `<th>${C.parseISODate(j).toLocaleDateString('fr-FR', { day: 'numeric', month: 'numeric' })}</th>`).join('')}
      </tr></thead>
      <tbody>
        ${habitudes.map(h => `
          <tr>
            <td class="habitude-nom">${h.icone || '🌸'} ${h.libelle} <a href="#" class="habitude-supprimer" data-id="${h.id}" title="Supprimer">🗑</a></td>
            ${jours.map(j => `<td class="cellule-habitude${cocheSet.has(idCoche(h.id, j)) ? ' coche' : ''}" data-id="${h.id}" data-date="${j}"></td>`).join('')}
          </tr>
        `).join('')}
      </tbody>
    </table>
  `;
  containerEl.querySelectorAll('.cellule-habitude').forEach(td => {
    td.addEventListener('click', async () => {
      await basculerHabitude(td.dataset.id, td.dataset.date);
      await rendreGrilleHabitudes(containerEl, onApresBascule);
      if (onApresBascule) await onApresBascule();
    });
  });
  containerEl.querySelectorAll('.habitude-supprimer').forEach(a => {
    a.addEventListener('click', async (e) => {
      e.preventDefault();
      if (!confirm('Supprimer cette habitude et tout son historique ?')) return;
      await DB.remove('habitudes', a.dataset.id);
      const coches = (await DB.getAll('habitudesCoches')).filter(c => c.habitudeId === a.dataset.id);
      for (const c of coches) await DB.remove('habitudesCoches', c.id);
      await rendreGrilleHabitudes(containerEl, onApresBascule);
      if (onApresBascule) await onApresBascule();
    });
  });
}

// ---------- Humeur du jour (calendrier colore) ----------
function dateFRCourt(iso) {
  return C.parseISODate(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
}

async function rendreHumeurs(containerEl) {
  // Preserve l'etat ouvert/ferme du panneau de gestion a travers le re-rendu (sinon il se
  // referme tout seul des qu'on ajoute/supprime une humeur, puisque tout le HTML est remplace).
  const detailsOuvert = containerEl.querySelector('details')?.open;
  const humeurs = await DB.getAll('humeurs');
  const mois = moisAfficheHumeur || auj().slice(0, 7);
  const jourActif = jourSelectionneHumeur || auj();
  const toutes = await DB.getAll('humeursJour');
  const humeurParJour = Object.fromEntries(toutes.map(h => [h.date, h.humeurId]));
  const humeurParId = Object.fromEntries(humeurs.map(h => [h.id, h]));
  const semaines = C.calendrierMois(mois);
  const nomMois = C.parseISODate(mois + '-01').toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
  const pasAujourdhui = mois !== auj().slice(0, 7) || jourActif !== auj();

  containerEl.innerHTML = `
    <div class="champ-groupe" style="margin-bottom:14px;">
      <label>Humeur du ${jourActif === auj() ? "jour" : dateFRCourt(jourActif)}</label>
      <div class="chips" id="humeurs-swatches">
        ${humeurs.map(h => `
          <button type="button" class="chip chip-humeur${humeurParJour[jourActif] === h.id ? ' actif' : ''}" data-id="${h.id}" style="--couleur-humeur:${h.couleur}">${h.emoji || ''} ${h.libelle}</button>
        `).join('')}
        ${humeurParJour[jourActif] ? `<button type="button" class="chip" id="humeur-effacer">✕ Effacer</button>` : ''}
      </div>
      ${pasAujourdhui ? `<p style="margin:6px 0 0"><a href="#" id="humeur-aujourdhui" style="font-size:.8rem;">↩ Revenir à aujourd'hui</a></p>` : ''}
    </div>

    <div class="calendrier-humeurs">
      <div class="calendrier-entete">
        <a href="#" id="humeur-mois-prec">‹</a>
        <strong style="text-transform:capitalize">${nomMois}</strong>
        <a href="#" id="humeur-mois-suiv">›</a>
      </div>
      <div class="calendrier-grille">
        ${['L', 'M', 'M', 'J', 'V', 'S', 'D'].map(j => `<div class="calendrier-jour-nom">${j}</div>`).join('')}
        ${semaines.flat().map(j => {
          if (!j) return '<div class="calendrier-case vide"></div>';
          const h = humeurParId[humeurParJour[j]];
          const numero = Number(j.slice(8));
          return `<div class="calendrier-case${j === jourActif ? ' selectionnee' : ''}${j === auj() ? ' aujourdhui' : ''}" data-date="${j}" style="${h ? `background:${h.couleur}33;border-color:${h.couleur}` : ''}">
            <span>${numero}</span>${h ? `<span class="calendrier-emoji">${h.emoji || ''}</span>` : ''}
          </div>`;
        }).join('')}
      </div>
    </div>

    <details style="margin-top:14px;"${detailsOuvert ? ' open' : ''}>
      <summary style="cursor:pointer;font-weight:700;">Gerer les humeurs</summary>
      <div class="carte" style="margin-top:10px;">
        ${humeurs.map(h => `
          <div class="item-ligne">
            <span style="display:inline-block;width:14px;height:14px;border-radius:50%;background:${h.couleur};margin-right:8px;"></span>
            ${h.emoji || ''} ${h.libelle}
            <a href="#" class="humeur-supprimer" data-id="${h.id}" style="margin-left:auto">🗑</a>
          </div>
        `).join('')}
        <form class="mini" id="form-humeur" style="margin-top:10px;">
          <input type="text" name="emoji" placeholder="🙂" maxlength="4" style="width:56px;text-align:center;">
          <input type="text" name="libelle" placeholder="Nom" required style="flex:1;min-width:120px;">
          <input type="color" name="couleur" value="#C87C93" style="width:48px;padding:2px;">
          <button type="submit" class="btn btn-clair">Ajouter</button>
        </form>
      </div>
    </details>
  `;

  containerEl.querySelectorAll('.chip-humeur').forEach(btn => {
    btn.addEventListener('click', async () => {
      await DB.put('humeursJour', { id: jourActif, date: jourActif, humeurId: btn.dataset.id });
      await rendreHumeurs(containerEl);
    });
  });
  const effacer = containerEl.querySelector('#humeur-effacer');
  if (effacer) effacer.addEventListener('click', async (e) => {
    e.preventDefault();
    await DB.remove('humeursJour', jourActif);
    await rendreHumeurs(containerEl);
  });
  containerEl.querySelectorAll('.calendrier-case[data-date]').forEach(el => {
    el.addEventListener('click', () => {
      jourSelectionneHumeur = el.dataset.date;
      rendreHumeurs(containerEl);
    });
  });
  const lienAujourdhui = containerEl.querySelector('#humeur-aujourdhui');
  if (lienAujourdhui) lienAujourdhui.addEventListener('click', (e) => {
    e.preventDefault();
    moisAfficheHumeur = null;
    jourSelectionneHumeur = null;
    rendreHumeurs(containerEl);
  });
  containerEl.querySelector('#humeur-mois-prec').addEventListener('click', (e) => {
    e.preventDefault();
    moisAfficheHumeur = C.moisDecale(mois, -1);
    rendreHumeurs(containerEl);
  });
  containerEl.querySelector('#humeur-mois-suiv').addEventListener('click', (e) => {
    e.preventDefault();
    moisAfficheHumeur = C.moisDecale(mois, 1);
    rendreHumeurs(containerEl);
  });
  containerEl.querySelector('#form-humeur').addEventListener('submit', async (e) => {
    e.preventDefault();
    const libelle = e.target.libelle.value.trim();
    if (!libelle) return;
    const emoji = e.target.emoji.value.trim();
    const couleur = e.target.couleur.value;
    await DB.put('humeurs', { id: DB.nouvelId(), libelle, emoji, couleur });
    await rendreHumeurs(containerEl);
  });
  containerEl.querySelectorAll('.humeur-supprimer').forEach(a => a.addEventListener('click', async (e) => {
    e.preventDefault();
    if (!confirm('Supprimer cette humeur ? Les jours deja colories avec elle redeviendront neutres.')) return;
    await DB.remove('humeurs', a.dataset.id);
    await rendreHumeurs(containerEl);
  }));
}

async function renderHabitudes(zone) {
  moisAfficheHumeur = null;
  jourSelectionneHumeur = null;
  zone.innerHTML = `
    <h2 class="section-titre">✨ Aujourd'hui</h2>
    <div class="carte" id="habitudes-du-jour"></div>

    <h2 class="section-titre">🎨 Humeur</h2>
    <div class="carte" id="humeurs-zone"></div>

    <h2 class="section-titre">Ajouter une habitude</h2>
    <div class="carte">
      <form class="mini" id="form-habitude">
        <input type="text" name="icone" placeholder="🌸" maxlength="4" style="width:56px;text-align:center;">
        <input type="text" name="libelle" placeholder="Nom de l'habitude" required style="flex:1;min-width:160px;">
        <button type="submit" class="btn">Ajouter</button>
      </form>
    </div>

    <h2 class="section-titre">Vue d'ensemble (21 derniers jours)</h2>
    <div class="carte" id="habitudes-grille" style="overflow-x:auto;"></div>
  `;
  // La checklist du jour et la grille se rafraichissent l'une l'autre : un clic ne fait que
  // re-rendre puis appeler l'autre rafraichissement une seule fois (jamais pendant le rendu
  // lui-meme), donc pas de boucle malgre la reference mutuelle.
  const rafraichirJour = () => rendreHabitudesDuJour(zone.querySelector('#habitudes-du-jour'), rafraichirGrille);
  const rafraichirGrille = () => rendreGrilleHabitudes(zone.querySelector('#habitudes-grille'), rafraichirJour);
  await rafraichirJour();
  await rafraichirGrille();
  await rendreHumeurs(zone.querySelector('#humeurs-zone'));

  zone.querySelector('#form-habitude').addEventListener('submit', async (e) => {
    e.preventDefault();
    const libelle = e.target.libelle.value.trim();
    if (!libelle) return;
    const icone = e.target.icone.value.trim() || '🌸';
    await DB.put('habitudes', { id: DB.nouvelId(), libelle, icone, archive: false });
    await renderHabitudes(zone);
  });
}

// ---------- Projets perso ----------
async function renderProjets(zone) {
  const projets = await DB.getAll('projets');
  const actifs = projets.filter(p => p.statut !== 'termine');
  const termines = projets.filter(p => p.statut === 'termine');

  const carteProjet = (p) => {
    const etapes = p.etapes || [];
    const faites = etapes.filter(e => e.fait).length;
    const pct = etapes.length ? Math.round((faites / etapes.length) * 100) : 0;
    return `
    <div class="carte projet-carte" style="border-left:4px solid ${p.couleur || 'var(--maman)'}">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
        <strong>${p.titre}</strong>
        <span style="white-space:nowrap;">
          <a href="#" class="projet-toggle-statut" data-id="${p.id}" title="${p.statut === 'termine' ? 'Reprendre' : 'Marquer termine'}">${p.statut === 'termine' ? '↺' : '✓'}</a>
          <a href="#" class="projet-supprimer" data-id="${p.id}" title="Supprimer" style="margin-left:8px;">🗑</a>
        </span>
      </div>
      ${p.dateCible ? `<p style="font-size:.78rem;color:var(--ink-soft);margin:4px 0;">🎯 ${dateFR(p.dateCible)}</p>` : ''}
      ${etapes.length ? `
        <div class="jauge-fond" style="margin:8px 0 2px;"><div class="jauge-barre" style="width:${pct}%"></div></div>
        <p style="font-size:.74rem;color:var(--ink-soft);margin:0 0 8px;">${faites}/${etapes.length} etapes</p>
      ` : ''}
      <div class="projet-etapes">
        ${etapes.map(e => `
          <div class="item-ligne ${e.fait ? 'fait' : ''}">
            <input type="checkbox" ${e.fait ? 'checked' : ''} class="etape-case" data-projet="${p.id}" data-etape="${e.id}">
            <span>${e.texte}</span>
            <a href="#" class="etape-supprimer" data-projet="${p.id}" data-etape="${e.id}" style="margin-left:auto">✕</a>
          </div>
        `).join('')}
      </div>
      <form class="mini ajout-etape" data-projet="${p.id}">
        <input type="text" name="texte" placeholder="Nouvelle etape" required style="flex:1;">
        <button type="submit" class="btn btn-clair">+</button>
      </form>
    </div>`;
  };

  zone.innerHTML = `
    <h2 class="section-titre">Nouveau projet</h2>
    <div class="carte">
      <form class="mini" id="form-projet">
        <input type="text" name="titre" placeholder="Titre du projet" required style="flex:1;min-width:160px;">
        <input type="date" name="dateCible" title="Date cible (optionnel)">
        <button type="submit" class="btn">Creer</button>
      </form>
    </div>

    <h2 class="section-titre">En cours</h2>
    <div class="grille-cartes">
      ${actifs.length ? actifs.map(carteProjet).join('') : '<p class="vide">Aucun projet en cours. Lance-toi !</p>'}
    </div>

    ${termines.length ? `
      <details class="carte" style="margin-top:18px;">
        <summary style="cursor:pointer;font-weight:700;">Projets termines (${termines.length})</summary>
        <div class="grille-cartes" style="margin-top:12px;">${termines.map(carteProjet).join('')}</div>
      </details>
    ` : ''}
  `;

  zone.querySelector('#form-projet').addEventListener('submit', async (e) => {
    e.preventDefault();
    const titre = e.target.titre.value.trim();
    if (!titre) return;
    const dateCible = e.target.dateCible.value || null;
    const couleurs = ['#C98A9E', '#B69A6B', '#8C6F74', '#A3B899', '#9C8AA5'];
    const couleur = couleurs[Math.floor(Math.random() * couleurs.length)];
    await DB.put('projets', { id: DB.nouvelId(), titre, dateCible, couleur, statut: 'en_cours', etapes: [] });
    await renderProjets(zone);
  });

  zone.querySelectorAll('.projet-supprimer').forEach(a => a.addEventListener('click', async (e) => {
    e.preventDefault();
    if (!confirm('Supprimer ce projet ?')) return;
    await DB.remove('projets', a.dataset.id);
    await renderProjets(zone);
  }));

  zone.querySelectorAll('.projet-toggle-statut').forEach(a => a.addEventListener('click', async (e) => {
    e.preventDefault();
    const p = await DB.get('projets', a.dataset.id);
    p.statut = p.statut === 'termine' ? 'en_cours' : 'termine';
    await DB.put('projets', p);
    await renderProjets(zone);
  }));

  zone.querySelectorAll('.etape-case').forEach(cb => cb.addEventListener('change', async () => {
    const p = await DB.get('projets', cb.dataset.projet);
    const etape = p.etapes.find(e => e.id === cb.dataset.etape);
    etape.fait = cb.checked;
    if (etape.fait && p.etapes.length && p.etapes.every(e => e.fait)) p.statut = 'termine';
    await DB.put('projets', p);
    await renderProjets(zone);
  }));

  zone.querySelectorAll('.etape-supprimer').forEach(a => a.addEventListener('click', async (e) => {
    e.preventDefault();
    const p = await DB.get('projets', a.dataset.projet);
    p.etapes = p.etapes.filter(et => et.id !== a.dataset.etape);
    await DB.put('projets', p);
    await renderProjets(zone);
  }));

  zone.querySelectorAll('.ajout-etape').forEach(form => form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const texte = e.target.texte.value.trim();
    if (!texte) return;
    const p = await DB.get('projets', form.dataset.projet);
    p.etapes = p.etapes || [];
    p.etapes.push({ id: DB.nouvelId(), texte, fait: false });
    await DB.put('projets', p);
    await renderProjets(zone);
  }));
}


async function renderAccueil(zone) {
  const { config, debut, fin, enveloppeHebdo, budgetCycleEnveloppe } = await infosCycle();
  // Calculee une seule fois puis transmise : virementsEnveloppeRestants, echeancesProchaines et
  // calculerProjectionAuto en ont chacun besoin, et chacune refaisait la meme boucle hebdo sinon.
  const semaines = await calculerSemainesCycle();
  const virementsInfo = await virementsEnveloppeRestants(semaines);
  const { virementsRestants, virementsRestantsRealistes } = virementsInfo;
  const semaine = semaineCouranteParmi(semaines)
    || { dateLundi: config.dateDemarrage, reste: budgetCycleEnveloppe, disponible: 0, depense: 0, virementSuggere: enveloppeHebdo, fait: false };
  const transactionsCycle = (await transactionsEntre(C.toISODate(debut), C.toISODate(fin))).filter(t => t.date >= config.dateDemarrage);
  const idsEnveloppe = new Set(config.categories.filter(c => c.enveloppe).map(c => c.id));
  const depenseCycle = totalDepenses(transactionsCycle, id => idsEnveloppe.has(id));
  const resteCycle = C.round2(budgetCycleEnveloppe - depenseCycle);

  const echeances14j = await echeancesProchaines(14, virementsInfo);
  const projection = await calculerProjectionAuto(semaines);

  const pourcentSemaine = semaine.disponible > 0 ? Math.min(100, Math.max(0, (semaine.reste / semaine.disponible) * 100)) : 0;
  const classeJaugeSemaine = semaine.reste < 0 ? 'danger' : (pourcentSemaine < 25 ? 'attention' : '');

  const { montant: soldePrincipal, connu: soldeConnu, mouvements: mouvementsDepuisSolde } = await soldePrincipalActuel(config);
  const soldeDetailHTML = !soldeConnu
    ? '<div style="font-size:.75rem;color:var(--ink-soft)">aucun solde saisi</div>'
    : mouvementsDepuisSolde.length
      ? `<div style="font-size:.75rem;color:var(--ink-soft)">solde saisi ${eur(config.dernierSolde.montant)} le ${dateFR(config.dernierSolde.date)}</div>`
      : `<div style="font-size:.75rem;color:var(--ink-soft)">saisi le ${dateFR(config.dernierSolde.date)}</div>`;

  // Solde Boursorama (enveloppe) : purement declaratif, mis a jour manuellement de temps en temps
  // (contrairement au solde principal, les depenses la-bas ne sont generalement pas saisies au jour
  // le jour, donc aucune projection fiable n'est possible entre deux saisies).
  const soldeEnveloppeConnu = !!config.dernierSoldeEnveloppe.date;
  const soldeEnveloppe = soldeEnveloppeConnu ? config.dernierSoldeEnveloppe.montant : 0;

  // Reste a vivre reel : le solde du compte principal + ce qui reste reellement sur l'enveloppe
  // (Boursorama) a date, moins ce qui va REELLEMENT encore sortir du compte pour financer le
  // reste du cycle (les charges fixes, elles, sont deja reputees passees en debut de cycle et donc
  // deja dans ce solde). On utilise virementsRestantsRealistes (deja plafonne par le decouvert),
  // pas le montant theorique brut : sinon, une fois le decouvert epuise, on soustrairait en plus
  // de l'argent qu'on sait deja ne jamais pouvoir transferer -- le decouvert compterait deux fois.
  // Sans solde Boursorama saisi, l'argent deja viré mais pas encore depense la-bas reste invisible :
  // le resultat sous-estime alors la realite (jamais l'inverse).
  const resteAVivreReel = C.round2(soldePrincipal + soldeEnveloppe - virementsRestantsRealistes);

  zone.innerHTML = `
    <div class="stat-grid">
      <div class="stat-carte ${soldePrincipal < 0 ? 'negatif' : 'positif'}">
        <div class="label">Solde compte principal</div>
        <div class="valeur">${eur(soldePrincipal)}</div>
        ${soldeDetailHTML}
      </div>
      <div class="stat-carte ${resteAVivreReel < 0 ? 'negatif' : 'positif'}">
        <div class="label">Reste a vivre reel</div>
        <div class="valeur">${eur(resteAVivreReel)}</div>
        <div style="font-size:.75rem;color:var(--ink-soft)">solde principal${soldeEnveloppeConnu ? ' + ' + eur(soldeEnveloppe) + ' Boursorama' : ''} − ${eur(virementsRestantsRealistes)} de virements enveloppe encore a faire (deja plafonnes par le decouvert)</div>
        ${virementsRestantsRealistes < virementsRestants ? `<div style="font-size:.72rem;color:var(--danger);font-style:italic;margin-top:2px">⚠️ ${eur(C.round2(virementsRestants - virementsRestantsRealistes))} du budget enveloppe ne pourront pas etre virés ce cycle, faute de decouvert suffisant.</div>` : ''}
        ${!soldeEnveloppeConnu ? '<div style="font-size:.72rem;color:var(--ink-soft);font-style:italic;margin-top:2px">Aucun solde Boursorama saisi — sous-estime l\'argent deja viré mais pas encore depense la-bas. Saisie dans l\'onglet Echeancier.</div>' : ''}
      </div>
    </div>

    <details class="carte" style="margin-bottom:18px">
      <summary style="cursor:pointer;font-weight:700;">Details du cycle</summary>
      <div class="stat-grid" style="margin-top:12px;margin-bottom:0">
        <div class="stat-carte ${resteCycle < 0 ? 'negatif' : 'positif'}">
          <div class="label">Reste du cycle (enveloppe)</div>
          <div class="valeur">${eur(resteCycle)}</div>
        </div>
        <div class="stat-carte">
          <div class="label">Coussin</div>
          <div class="valeur">${eur(config.coussinActuel)} / ${eur(config.coussinCible)}</div>
        </div>
      </div>
    </details>

    ${config.dateDemarrage > C.toISODate(debut) ? `<p style="font-size:.78rem;color:var(--ink-soft);margin:-6px 0 14px">Suivi actif depuis le ${dateFR(config.dateDemarrage)} — rien avant n'est compté.</p>` : ''}

    <div class="carte jauge-ligne">
      <div class="jauge-entete"><span>Semaine du ${dateFR(semaine.dateLundi)}</span><span>${eur(semaine.reste)} restant</span></div>
      <div class="jauge-fond"><div class="jauge-barre ${classeJaugeSemaine}" style="width:${pourcentSemaine}%"></div></div>
      <p style="font-size:.82rem;color:var(--ink-soft);margin:8px 0 0">Virement ${semaine.fait ? '' : '(suggere) '}: ${eur(semaine.virementSuggere)} — depense : ${eur(semaine.depense)}</p>
      <p style="font-size:.72rem;color:var(--ink-soft);margin:4px 0 0">Enveloppe theorique : ${eur(enveloppeHebdo)}/semaine</p>
      ${semaine.reduitPourDecouvert ? `<p style="font-size:.72rem;color:var(--danger);margin:4px 0 0">⚠️ Reduit pour respecter le decouvert autorise (theorique : ${eur(semaine.suggestionTheorique)})</p>` : ''}
    </div>

    ${projection.premierFranchissementDecouvert ? `
      <div class="alerte danger">
        <strong>⚠️ Risque de depassement du decouvert autorise</strong>
        Le ${dateFR(projection.premierFranchissementDecouvert.date)}, il manquerait ${eur(projection.premierFranchissementDecouvert.montantACouvrir)} pour rester dans les ${eur(-config.seuilDecouvertAutorise)} autorises.
      </div>` : (projection.premierFranchissementZero ? `
      <div class="alerte">
        <strong>À surveiller : passage sous 0</strong>
        Le ${dateFR(projection.premierFranchissementZero.date)}, le solde passerait sous 0 (${eur(projection.premierFranchissementZero.montantACouvrir)} a couvrir).
      </div>` : '')}

    <h2 class="section-titre">✨ Habitudes du jour</h2>
    <div class="carte" id="accueil-habitudes"></div>

    <h2 class="section-titre">Prochaines echeances (14 jours)</h2>
    <div class="carte liste-echeances">
      ${echeances14j.length ? echeances14j.map(e => `
        <div class="item-ligne">
          <span>${dateFR(e.date)} — ${e.libelle}</span>
          <span class="montant">${eur(e.montant)}</span>
        </div>`).join('') : '<div class="vide" style="padding:16px">Rien de prevu</div>'}
    </div>
  `;
  await rendreHabitudesDuJour(zone.querySelector('#accueil-habitudes'));
}

// Echeances de dettes (type 'echeancier', ex: Izicarte, PayPal 4X) a date precise entre deux
// bornes incluses (ISO) : un meme point de verite pour l'echeancier et le plafonnement hebdo,
// comparaison en chaines ISO pour eviter les pieges de "aujourd'hui" sur des Date avec heure.
async function echeancesDettesEntre(debutISO, finISO) {
  const dettes = await DB.getAll('dettes');
  const liste = [];
  for (const d of dettes) {
    if (d.type !== 'echeancier') continue;
    for (const e of (d.echeances || [])) {
      if (e.date >= debutISO && e.date <= finISO) liste.push({ date: e.date, libelle: d.nom, montant: -e.montant });
    }
  }
  return liste;
}

// Saisies deja faites a une date future sur le compte principal, hors categories enveloppe
// (celles-ci sont deja couvertes par le virement enveloppe qui les finance, pas par le compte
// principal directement) : une charge fixe ou autre depense anticipee par l'utilisateur.
async function transactionsHorsEnveloppeEntre(debutISO, finISO, idsEnveloppe) {
  const toutes = await DB.getAll('transactions');
  return toutes.filter(t => t.compte === 'principal' && t.date >= debutISO && t.date <= finISO && !idsEnveloppe.has(t.categorie));
}

// virementsInfoPrecalcule : resultat deja obtenu de virementsEnveloppeRestants(), pour eviter de
// relancer toute la boucle hebdo quand l'appelant l'a deja (ex: renderAccueil, calculerProjectionAuto).
async function echeancesProchaines(nbJours, virementsInfoPrecalcule) {
  const config = await DB.getConfig();
  const debut = new Date();
  const fin = C.addDays(debut, nbJours);
  const liste = [];

  const { debut: debutCycle, fin: finCycle } = C.cycleContenant(debut, config.jourCycle);
  const prochainDebutCycle = debutCycle <= debut ? C.addDays(finCycle, 1) : debutCycle;
  if (prochainDebutCycle <= fin) {
    liste.push({ date: C.toISODate(prochainDebutCycle), libelle: 'Paie', montant: config.revenuNetMensuel });
    for (const c of config.chargesFixes) {
      liste.push({ date: C.toISODate(prochainDebutCycle), libelle: c.libelle, montant: -c.montant });
    }
  }

  liste.push(...await echeancesDettesEntre(auj(), C.toISODate(fin)));

  // Ce qui reste a virer vers l'enveloppe pour le reste du cycle est aussi de l'argent qui va
  // sortir du compte principal : sans lui, l'echeancier et la projection de tresorerie ignorent
  // une bonne partie de ce qui va reellement etre depense. Ajoute en une seule fois sur le
  // prochain lundi pas encore vire plutot que d'additionner les suggestions hebdomadaires :
  // plus prudent pour une projection (tout peut sortir d'un coup si rien n'est vire avant).
  const { virementsRestants, prochainLundiPasFait } = virementsInfoPrecalcule || await virementsEnveloppeRestants();
  if (virementsRestants > 0 && prochainLundiPasFait && prochainLundiPasFait.dateLundi >= auj() && prochainLundiPasFait.dateLundi <= C.toISODate(fin)) {
    liste.push({ date: prochainLundiPasFait.dateLundi, libelle: 'Virements enveloppe restants du cycle', montant: -virementsRestants });
  }

  return liste.sort((a, b) => a.date.localeCompare(b.date));
}

// semainesPrecalculees : resultat deja obtenu de calculerSemainesCycle(), pour eviter de la
// relancer quand l'appelant l'a deja (ex: renderAccueil).
async function calculerProjectionAuto(semainesPrecalculees) {
  const config = await DB.getConfig();
  const { montant: soldeInitial } = await soldePrincipalActuel(config);
  const virementsInfo = await virementsEnveloppeRestants(semainesPrecalculees);
  const mouvements = (await echeancesProchaines(31, virementsInfo)).map(e => ({ date: e.date, libelle: e.libelle, montant: e.montant }));
  return C.projectionTresorerie({
    soldeInitial,
    dateDebut: auj(),
    mouvements,
    seuilDecouvert: config.seuilDecouvertAutorise
  });
}

const CATEGORIES_REVENU = [
  { id: 'salaire', libelle: 'Salaire' },
  { id: 'remboursement', libelle: 'Remboursement' },
  { id: 'cadeau', libelle: 'Cadeau / don' },
  { id: 'rachat_av', libelle: 'Rachat assurance-vie' },
  { id: 'autre_revenu', libelle: 'Autre revenu' }
];

let categorieChoisie = null;
let typeSaisie = 'depense';
let idEnEdition = null;
let moisAfficheHumeur = null;
let jourSelectionneHumeur = null;

async function renderSaisie(zone) {
  const config = await DB.getConfig();
  categorieChoisie = null;
  typeSaisie = 'depense';
  idEnEdition = null;
  zone.innerHTML = `
    <div class="carte">
      <h2 class="section-titre" style="margin-top:0">Saisie rapide</h2>
      <p id="saisie-edition-info" style="display:none;font-size:.85rem;color:var(--ink-soft);margin:-6px 0 10px">
        Modification d'une saisie existante — <a href="#" id="saisie-annuler-edition">annuler</a>
      </p>
      <div class="champ-groupe">
        <label>Type</label>
        <div class="chips" id="saisie-type">
          <button type="button" class="chip actif" data-type="depense"><svg width="14" height="14" viewBox="0 0 14 14" fill="none"><path d="M3 7h8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg> Depense</button>
          <button type="button" class="chip" data-type="revenu"><svg width="14" height="14" viewBox="0 0 14 14" fill="none"><path d="M7 3v8M3 7h8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg> Revenu</button>
        </div>
      </div>
      <div class="champ-groupe">
        <label>Montant (EUR)</label>
        <input id="saisie-montant" type="number" step="0.01" inputmode="decimal" placeholder="0.00" style="font-size:1.4rem;padding:12px;border-radius:10px;border:2px solid var(--border);">
      </div>
      <div class="champ-groupe">
        <label>Date (aujourd'hui par defaut, une date future est acceptee)</label>
        <input id="saisie-date" type="date" value="${auj()}">
      </div>
      <div class="champ-groupe">
        <label>Categorie</label>
        <div class="chips" id="saisie-categories"></div>
      </div>
      <div class="champ-groupe">
        <label>Compte</label>
        <div class="chips" id="saisie-comptes">
          <button type="button" class="chip" data-compte="principal">Compte principal</button>
          <button type="button" class="chip" data-compte="enveloppe">Enveloppe (Boursorama)</button>
        </div>
      </div>
      <p id="saisie-message" style="font-weight:700;color:var(--ok);min-height:1.2em;"></p>
    </div>
    <h2 class="section-titre">Saisies</h2>
    <details class="carte" id="saisie-historique-volet">
      <summary style="cursor:pointer;font-weight:700;" id="saisie-historique-resume">Voir toutes les saisies</summary>
      <input id="saisie-recherche" type="text" placeholder="Rechercher (categorie, libelle...)" style="margin-top:10px;width:100%;padding:8px;border-radius:8px;border:2px solid var(--border)">
      <p id="saisie-historique-total" style="margin-top:8px;font-weight:700;"></p>
      <div id="saisie-historique" style="margin-top:10px;"></div>
    </details>
  `;

  const rafraichirCategories = (categorieAChoisir) => {
    const liste = typeSaisie === 'revenu' ? CATEGORIES_REVENU : config.categories;
    categorieChoisie = categorieAChoisir || null;
    zone.querySelector('#saisie-categories').innerHTML = liste.map(c => `<button type="button" class="chip${c.id === categorieAChoisir ? ' actif' : ''}" data-cat="${c.id}">${c.libelle}</button>`).join('');
    zone.querySelectorAll('#saisie-categories .chip').forEach(btn => {
      btn.addEventListener('click', () => {
        zone.querySelectorAll('#saisie-categories .chip').forEach(b => b.classList.remove('actif'));
        btn.classList.add('actif');
        categorieChoisie = btn.dataset.cat;
      });
    });
  };
  rafraichirCategories();

  zone.querySelectorAll('#saisie-type .chip').forEach(btn => {
    btn.addEventListener('click', () => {
      zone.querySelectorAll('#saisie-type .chip').forEach(b => b.classList.remove('actif'));
      btn.classList.add('actif');
      typeSaisie = btn.dataset.type;
      rafraichirCategories();
    });
  });
  zone.querySelectorAll('#saisie-comptes .chip').forEach(btn => {
    btn.addEventListener('click', () => enregistrerSaisie(zone, btn.dataset.compte));
  });
  document.getElementById('saisie-annuler-edition').addEventListener('click', (e) => {
    e.preventDefault();
    annulerEditionSaisie(zone);
  });
  await rafraichirHistoriqueSaisie(zone);

  async function chargerPourEdition(t) {
    idEnEdition = t.id;
    document.getElementById('saisie-date').value = t.date;
    document.getElementById('saisie-montant').value = Math.abs(t.montant);
    typeSaisie = t.montant >= 0 ? 'revenu' : 'depense';
    zone.querySelectorAll('#saisie-type .chip').forEach(b => b.classList.toggle('actif', b.dataset.type === typeSaisie));
    rafraichirCategories(t.categorie);
    document.getElementById('saisie-edition-info').style.display = 'block';
    document.getElementById('saisie-montant').scrollIntoView({ behavior: 'smooth', block: 'center' });
    document.getElementById('saisie-montant').focus();
  }
  zone._chargerPourEdition = chargerPourEdition;
}

function annulerEditionSaisie(zone) {
  idEnEdition = null;
  document.getElementById('saisie-edition-info').style.display = 'none';
  document.getElementById('saisie-montant').value = '';
  document.getElementById('saisie-date').value = auj();
  zone.querySelectorAll('#saisie-categories .chip').forEach(b => b.classList.remove('actif'));
  categorieChoisie = null;
}

async function enregistrerSaisie(zone, compte) {
  const montant = parseFloat(document.getElementById('saisie-montant').value);
  const date = document.getElementById('saisie-date').value || auj();
  const message = document.getElementById('saisie-message');
  if (!montant || montant <= 0) { message.style.color = 'var(--danger)'; message.textContent = 'Indique un montant.'; return; }
  if (!categorieChoisie) { message.style.color = 'var(--danger)'; message.textContent = 'Choisis une categorie.'; return; }
  const montantSigne = typeSaisie === 'revenu' ? Math.abs(montant) : -Math.abs(montant);
  const enEdition = !!idEnEdition;
  await DB.put('transactions', {
    id: idEnEdition || DB.nouvelId(),
    date, categorie: categorieChoisie, compte, montant: montantSigne, libelle: 'Saisie rapide'
  });
  document.getElementById('saisie-montant').value = '';
  document.getElementById('saisie-date').value = auj();
  categorieChoisie = null;
  zone.querySelectorAll('#saisie-categories .chip').forEach(b => b.classList.remove('actif'));
  message.style.color = 'var(--ok)';
  message.textContent = enEdition ? 'Modifie ✅' : (date > auj() ? 'Ajoute ✅ (date future)' : 'Ajoute ✅');
  idEnEdition = null;
  document.getElementById('saisie-edition-info').style.display = 'none';
  await rafraichirHistoriqueSaisie(zone);
}

async function supprimerSaisie(zone, id) {
  if (!confirm('Supprimer cette saisie ?')) return;
  await DB.remove('transactions', id);
  await rafraichirHistoriqueSaisie(zone);
}

async function rafraichirHistoriqueSaisie(zone) {
  const config = await DB.getConfig();
  const libelleCategorie = Object.fromEntries(config.categories.map(c => [c.id, c.libelle]));
  const toutes = (await DB.getAll('transactions')).sort((a, b) => b.date.localeCompare(a.date));
  zone.querySelector('#saisie-historique-resume').textContent = `Voir toutes les saisies (${toutes.length})`;
  const historique = zone.querySelector('#saisie-historique');
  const champRecherche = zone.querySelector('#saisie-recherche');
  const totalZone = zone.querySelector('#saisie-historique-total');

  const dessinerListe = (filtre) => {
    const f = (filtre || '').trim().toLowerCase();
    const filtrees = !f ? toutes : toutes.filter(t =>
      (t.libelle || '').toLowerCase().includes(f) ||
      (libelleCategorie[t.categorie] || t.categorie || '').toLowerCase().includes(f)
    );
    const total = C.round2(filtrees.reduce((s, t) => s + t.montant, 0));
    totalZone.textContent = filtrees.length
      ? `Total (${filtrees.length} saisie${filtrees.length > 1 ? 's' : ''}) : ${eur(total)}`
      : '';
    historique.innerHTML = filtrees.length ? filtrees.map(t => `
      <div class="item-ligne" data-id="${t.id}">
        <span>${dateFR(t.date)} — ${t.libelle} <span class="pastille-categorie">${libelleCategorie[t.categorie] || t.categorie}</span></span>
        <span class="montant">${eur(t.montant)}
          <a href="#" class="saisie-modifier" data-id="${t.id}" title="Modifier" style="margin-left:8px">✏️</a>
          <a href="#" class="saisie-supprimer" data-id="${t.id}" title="Supprimer" style="margin-left:4px">🗑️</a>
        </span>
      </div>`).join('') : `<p class="vide" style="padding:12px">${f ? 'Aucune saisie ne correspond a la recherche.' : 'Aucune saisie.'}</p>`;

    historique.querySelectorAll('.saisie-modifier').forEach(a => a.addEventListener('click', (e) => {
      e.preventDefault();
      const t = toutes.find(x => x.id === a.dataset.id);
      if (t && zone._chargerPourEdition) zone._chargerPourEdition(t);
    }));
    historique.querySelectorAll('.saisie-supprimer').forEach(a => a.addEventListener('click', (e) => {
      e.preventDefault();
      supprimerSaisie(zone, a.dataset.id);
    }));
  };

  dessinerListe(champRecherche.value);
  // oninput (pas addEventListener) : rafraichirHistoriqueSaisie est rappelee a chaque
  // ajout/modif/suppression sans reposer le HTML du champ, sinon les gestionnaires s'empileraient.
  champRecherche.oninput = () => dessinerListe(champRecherche.value);
}

async function renderSemaine(zone) {
  const { config, debut, fin, enveloppeHebdo } = await infosCycle();
  const lignes = await calculerSemainesCycle();
  const virements = await DB.getAll('virementsHebdo');

  zone.innerHTML = `
    <p style="color:var(--ink-soft)">Cycle du ${dateFR(C.toISODate(debut))} au ${dateFR(C.toISODate(fin))} — enveloppe ${eur(enveloppeHebdo)}/semaine. Suivi depuis le ${dateFR(config.dateDemarrage)}.</p>
    ${lignes.map(l => l.neutralisee ? `
      <div class="carte jauge-ligne" style="opacity:.55">
        <div class="jauge-entete"><span>Semaine du ${dateFR(l.dateLundi)}</span><span>avant le demarrage</span></div>
        <p style="font-size:.8rem;color:var(--ink-soft);margin:6px 0 0">Non suivie, rien a valider.</p>
      </div>
    ` : `
      <div class="carte jauge-ligne">
        <div class="jauge-entete">
          <span>Semaine du ${dateFR(l.dateLundi)} au ${dateFR(l.dateFinSemaine)}</span>
          <span>${eur(l.reste)} restant</span>
        </div>
        <div class="jauge-fond"><div class="jauge-barre ${l.reste < 0 ? 'danger' : ''}" style="width:${l.disponible > 0 ? Math.min(100, Math.max(0, l.reste / l.disponible * 100)) : 0}%"></div></div>
        <p style="font-size:.82rem;color:var(--ink-soft);margin:8px 0 0">
          Disponible : ${eur(l.disponible)} (virement ${l.fait ? eur(l.montantVirement) : 'a faire, ' + eur(l.virementSuggere)}) — Depense : ${eur(l.depense)}
          ${l.fait ? `<a href="#" class="virement-modifier" data-id="${l.idVirement}" data-montant="${l.montantVirement}" style="margin-left:8px">✏️ Modifier</a> <a href="#" class="virement-annuler" data-id="${l.idVirement}" style="margin-left:4px">🗑️ Annuler</a>` : ''}
        </p>
        ${l.reduitPourDecouvert ? `<p style="font-size:.75rem;color:var(--danger);margin:4px 0 0">⚠️ Reduit pour respecter le decouvert autorise (theorique : ${eur(l.suggestionTheorique)})</p>` : ''}
        ${!l.fait ? `<button class="btn" data-lundi="${l.dateLundi}" data-montant="${l.virementSuggere}" style="margin-top:8px">Faire le virement (${eur(l.virementSuggere)})</button>` : ''}
      </div>
    `).join('')}
  `;
  zone.querySelectorAll('button[data-lundi]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const montant = parseFloat(prompt('Montant du virement', btn.dataset.montant));
      if (!montant && montant !== 0) return;
      // Le virement finance la semaine (hors enveloppe) : une seule saisie, sur le compte principal,
      // qui reduit son solde theorique sans jamais compter comme une depense de l'enveloppe.
      const transactionId = DB.nouvelId();
      await DB.put('transactions', {
        id: transactionId, date: auj(), categorie: 'virement_enveloppe', compte: 'principal',
        montant: -Math.abs(montant), libelle: `Virement enveloppe (semaine du ${dateFR(btn.dataset.lundi)})`
      });
      await DB.put('virementsHebdo', { id: DB.nouvelId(), dateLundi: btn.dataset.lundi, montantVirement: montant, transactionId });
      renderSemaine(zone);
    });
  });
  zone.querySelectorAll('.virement-modifier').forEach(a => a.addEventListener('click', async (e) => {
    e.preventDefault();
    const montant = parseFloat(prompt('Nouveau montant du virement', a.dataset.montant));
    if (!montant && montant !== 0) return;
    const virement = virements.find(v => v.id === a.dataset.id);
    await DB.put('virementsHebdo', { ...virement, montantVirement: montant });
    if (virement.transactionId) {
      const t = await DB.get('transactions', virement.transactionId);
      if (t) { t.montant = -Math.abs(montant); await DB.put('transactions', t); }
    }
    renderSemaine(zone);
  }));
  zone.querySelectorAll('.virement-annuler').forEach(a => a.addEventListener('click', async (e) => {
    e.preventDefault();
    if (!confirm('Annuler ce virement ? La semaine redeviendra "a faire", et la sortie correspondante sur le compte principal sera supprimee.')) return;
    const virement = virements.find(v => v.id === a.dataset.id);
    await DB.remove('virementsHebdo', a.dataset.id);
    if (virement && virement.transactionId) await DB.remove('transactions', virement.transactionId);
    renderSemaine(zone);
  }));
}

// Moyenne mensuelle reelle (toutes categories, tous comptes confondus) sur les N derniers mois
// complets : donne une estimation du cout de vie reel (fixe + variable), a comparer au revenu
// pour voir la marge / epargne potentielle. Les charges fixes, elles, viennent de la config
// (deja un montant mensuel fiable, inutile de le re-deriver de l'historique des saisies).
async function calculerMoyennesReelles(nbMois) {
  const config = await DB.getConfig();
  const toutes = await DB.getAll('transactions');
  const { moyennes: moyennesParCat, nbMoisInclus } = C.moyennesMensuellesParCategorie(toutes, nbMois, new Date(), config.dateDemarrage);
  const libelleCategorie = Object.fromEntries(config.categories.map(c => [c.id, c.libelle]));
  // La categorie "charge_fixe" (saisie manuellement) represente les memes charges que
  // totalChargesFixes(config) (compte joint, pret...) : l'additionner en plus doublerait les
  // charges fixes si elles sont aussi saisies individuellement en plus d'etre configurees.
  const chargeFixeSaisie = moyennesParCat['charge_fixe'] || 0;
  const lignes = Object.entries(moyennesParCat)
    .filter(([id]) => id !== 'charge_fixe')
    .map(([id, moyenne]) => ({ id, libelle: libelleCategorie[id] || id, moyenne }))
    .sort((a, b) => b.moyenne - a.moyenne);
  const totalDepensesMoyen = C.round2(lignes.reduce((s, l) => s + l.moyenne, 0));
  const chargesFixes = totalChargesFixes(config);
  const totalMensuelEstime = C.round2(chargesFixes + totalDepensesMoyen);
  const margeMoyenne = C.round2(config.revenuNetMensuel - totalMensuelEstime);
  return { lignes, chargeFixeSaisie, nbMoisInclus, nbMoisDemandes: nbMois, totalDepensesMoyen, chargesFixes, totalMensuelEstime, margeMoyenne, revenu: config.revenuNetMensuel };
}

function rendreMoyennesReelles(r) {
  return `
    ${r.nbMoisInclus < r.nbMoisDemandes ? `<p style="font-size:.78rem;color:var(--ink-soft);margin:-2px 0 10px">Suivi actif depuis moins de ${r.nbMoisDemandes} mois : moyenne calculee sur ${r.nbMoisInclus} mois reellement suivi(s), pas diluee sur des mois sans suivi.</p>` : ''}
    <table class="tableau-simple">
      <thead><tr><th>Categorie</th><th>Moyenne/mois</th></tr></thead>
      <tbody>
        ${r.lignes.length ? r.lignes.map(l => `<tr><td>${l.libelle}</td><td>${eur(l.moyenne)}</td></tr>`).join('') : '<tr><td colspan="2" class="vide">Pas assez d\'historique sur cette periode.</td></tr>'}
        <tr><td><strong>Total depenses variables (moyenne)</strong></td><td><strong>${eur(r.totalDepensesMoyen)}</strong></td></tr>
      </tbody>
    </table>
    ${r.chargeFixeSaisie > 0 ? `<p style="font-size:.78rem;color:var(--ink-soft);margin-top:4px">${eur(r.chargeFixeSaisie)}/mois saisi(s) sous la categorie "Charge fixe" ne sont pas comptes ici : deja inclus dans les charges fixes configurees ci-dessous, pour ne pas les compter deux fois.</p>` : ''}
    <div class="stat-grid" style="margin-top:12px">
      <div class="stat-carte"><div class="label">Charges fixes (configurees)</div><div class="valeur">${eur(r.chargesFixes)}</div></div>
      <div class="stat-carte"><div class="label">Cout de vie mensuel estime</div><div class="valeur">${eur(r.totalMensuelEstime)}</div></div>
      <div class="stat-carte ${r.margeMoyenne < 0 ? 'negatif' : 'positif'}"><div class="label">Marge moyenne (epargne potentielle)</div><div class="valeur">${eur(r.margeMoyenne)}</div></div>
    </div>
    <p style="font-size:.78rem;color:var(--ink-soft);margin-top:8px">${eur(r.revenu)} de revenu net − ${eur(r.totalMensuelEstime)} de cout de vie estime (fixe + variable moyen) = ${eur(r.margeMoyenne)}.</p>
  `;
}

async function renderCycle(zone) {
  const { config, debut, fin, budgetCycleEnveloppe, nbLundis } = await infosCycle();
  const transactions = (await transactionsEntre(C.toISODate(debut), C.toISODate(fin))).filter(t => t.date >= config.dateDemarrage);
  const echeances30j = await echeancesProchaines(30);
  // Seules ces 4 categories ont un vrai budget enveloppe configure (voir Parametres) : les autres
  // (cafe, restaurant, vetements...) n'en ont pas et s'afficheraient toujours comme "depassees"
  // avec un budget a 0€, ce qui est trompeur plutot qu'utile.
  const budgetsCategorie = {
    carburant: C.round2(C.carburantHebdo(config.enveloppe.carburant) * nbLundis),
    courses: config.enveloppe.coursesMensuel,
    tabac: config.enveloppe.tabacMensuel,
    variable: config.enveloppe.variableMensuel
  };
  const libelleCategorie = Object.fromEntries(config.categories.map(c => [c.id, c.libelle]));
  const idsEnveloppeCycle = new Set(config.categories.filter(c => c.enveloppe).map(c => c.id));
  const parCategorie = {};
  for (const t of transactions) {
    if (t.montant >= 0 || !idsEnveloppeCycle.has(t.categorie)) continue;
    parCategorie[t.categorie] = (parCategorie[t.categorie] || 0) + Math.abs(t.montant);
  }
  const totalDepense = Object.values(parCategorie).reduce((s, v) => s + v, 0);
  const chargesFixesTotal = totalChargesFixes(config);
  const ecart = C.round2(config.revenuNetMensuel - chargesFixesTotal - budgetCycleEnveloppe);

  zone.innerHTML = `
    <p style="color:var(--ink-soft)">Cycle du ${dateFR(C.toISODate(debut))} au ${dateFR(C.toISODate(fin))} — reel compte depuis le ${dateFR(config.dateDemarrage)}</p>
    <div class="stat-grid">
      <div class="stat-carte"><div class="label">Revenu</div><div class="valeur">${eur(config.revenuNetMensuel)}</div></div>
      <div class="stat-carte"><div class="label">Charges fixes</div><div class="valeur">${eur(chargesFixesTotal)}</div></div>
      <div class="stat-carte"><div class="label">Enveloppe budget</div><div class="valeur">${eur(budgetCycleEnveloppe)}</div></div>
      <div class="stat-carte ${ecart < 0 ? 'negatif' : 'positif'}"><div class="label">Ecart budget / revenu</div><div class="valeur">${eur(ecart)}</div></div>
    </div>
    ${ecart < 0 ? `<div class="alerte danger"><strong>Ce cycle est deficitaire de ${eur(-ecart)}.</strong> C'est affiche volontairement, sans le masquer.</div>` : ''}

    <h2 class="section-titre">Reel vs budget (enveloppe)</h2>
    <table class="tableau-simple">
      <thead><tr><th>Categorie</th><th>Budget</th><th>Reel</th><th>Ecart</th></tr></thead>
      <tbody>
        ${Object.entries(budgetsCategorie).map(([cat, budget]) => {
          const reel = parCategorie[cat] || 0;
          const e = C.round2(budget - reel);
          return `<tr><td>${libelleCategorie[cat] || cat}</td><td>${eur(budget)}</td><td>${eur(reel)}</td><td style="color:${e < 0 ? 'var(--danger)' : 'var(--ok)'}">${eur(e)}</td></tr>`;
        }).join('')}
        <tr><td>Total</td><td>${eur(budgetCycleEnveloppe)}</td><td>${eur(totalDepense)}</td><td>${eur(C.round2(budgetCycleEnveloppe - totalDepense))}</td></tr>
      </tbody>
    </table>

    <h2 class="section-titre" style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
      <span>Moyenne mensuelle reelle</span>
      <select id="moyennes-nb-mois" style="padding:6px 10px;border-radius:8px;border:2px solid var(--border)">
        <option value="3">3 derniers mois</option>
        <option value="6">6 derniers mois</option>
        <option value="12">12 derniers mois</option>
      </select>
    </h2>
    <p style="font-size:.8rem;color:var(--ink-soft);margin-top:-6px">Calculee sur les mois complets ecoules (hors mois en cours), toutes categories confondues — pour voir ce que tu depenses vraiment en moyenne, pas juste ce qui est budgete.</p>
    <div id="moyennes-contenu"></div>

    <h2 class="section-titre">Cloture du cycle</h2>
    <div class="carte">
      <p style="font-size:.85rem;color:var(--ink-soft)">Le reste de l'enveloppe va au coussin (jusqu'a ${eur(config.coussinCible)}) puis au pret auto.</p>
      <button class="btn" id="btn-cloturer">Calculer la repartition du reste</button>
      <div id="resultat-cloture"></div>
    </div>

    <details class="carte" style="margin-top:16px">
      <summary style="cursor:pointer;font-weight:700;">Echeancier et projection de tresorerie</summary>
      <h3 style="margin:14px 0 8px">Echeancier (30 jours)</h3>
      <div class="carte liste-echeances">
        ${echeances30j.length ? echeances30j.map(e => `
          <div class="item-ligne"><span>${dateFR(e.date)} — ${e.libelle}</span><span class="montant">${eur(e.montant)}</span></div>
        `).join('') : '<div class="vide" style="padding:16px">Rien de prevu</div>'}
      </div>

      <h3 style="margin:18px 0 8px">Projection de tresorerie</h3>
      <div class="champ-groupe"><label>Solde saisi</label><input id="proj-solde" type="number" step="0.01" value="${config.dernierSolde.montant || ''}"></div>
      <div class="champ-groupe"><label>Date du solde</label><input id="proj-date" type="date" value="${config.dernierSolde.date || auj()}"></div>
      <button class="btn" id="proj-enregistrer-solde">Enregistrer ce solde</button>

      <h4 style="margin:18px 0 8px">Solde Boursorama (enveloppe)</h4>
      <p style="font-size:.78rem;color:var(--ink-soft);margin:-4px 0 10px">A remettre a jour de temps en temps pour que "Reste a vivre reel" compte aussi l'argent deja viré mais pas encore depense la-bas.</p>
      <div class="champ-groupe"><label>Solde saisi</label><input id="proj-solde-env" type="number" step="0.01" value="${config.dernierSoldeEnveloppe.montant || ''}"></div>
      <div class="champ-groupe"><label>Date du solde</label><input id="proj-date-env" type="date" value="${config.dernierSoldeEnveloppe.date || auj()}"></div>
      <button class="btn" id="proj-enregistrer-solde-env">Enregistrer ce solde</button>

      <h4 style="margin:18px 0 8px">Mouvements prevus</h4>
      <div id="proj-mouvements"></div>
      <div class="action-flottante">
        <input id="proj-mvt-date" type="date" value="${auj()}" style="padding:8px;border-radius:8px;border:2px solid var(--border)">
        <input id="proj-mvt-libelle" type="text" placeholder="Libelle" style="flex:1;padding:8px;border-radius:8px;border:2px solid var(--border)">
        <input id="proj-mvt-montant" type="number" step="0.01" placeholder="Montant (+ ou -)" style="width:130px;padding:8px;border-radius:8px;border:2px solid var(--border)">
        <button class="btn" id="proj-ajouter-mvt">Ajouter</button>
      </div>
      <button class="btn" id="proj-auto" style="margin-top:10px">+ Ajouter les echeances a venir</button>
      <button class="btn" id="proj-calculer" style="margin-top:10px">Calculer la projection</button>
      <div id="proj-resultat"></div>
    </details>
  `;

  const rafraichirMoyennes = async () => {
    const nbMois = parseInt(document.getElementById('moyennes-nb-mois').value, 10);
    const r = await calculerMoyennesReelles(nbMois);
    document.getElementById('moyennes-contenu').innerHTML = rendreMoyennesReelles(r);
  };
  await rafraichirMoyennes();
  document.getElementById('moyennes-nb-mois').addEventListener('change', rafraichirMoyennes);

  document.getElementById('btn-cloturer').addEventListener('click', async () => {
    const resteCycle = C.round2(budgetCycleEnveloppe - totalDepense);
    const r = C.affectationFinDeCycle({ resteCycle, coussinActuel: config.coussinActuel, coussinCible: config.coussinCible });
    document.getElementById('resultat-cloture').innerHTML = `
      <p style="margin-top:10px">Reste du cycle : <strong>${eur(resteCycle)}</strong></p>
      <p>→ Coussin : ${eur(r.versementCoussin)} · → Pret auto : ${eur(r.versementPretAuto)}</p>
      <button class="btn" id="btn-appliquer-cloture">Appliquer</button>
    `;
    document.getElementById('btn-appliquer-cloture').addEventListener('click', async () => {
      config.coussinActuel = C.round2(config.coussinActuel + r.versementCoussin);
      await DB.sauverConfig(config);
      const dettes = await DB.getAll('dettes');
      const pretAuto = dettes.find(d => d.id === 'dette-pret-auto');
      if (pretAuto && r.versementPretAuto > 0) {
        pretAuto.capitalRestant = Math.max(0, C.round2(pretAuto.capitalRestant - r.versementPretAuto));
        await DB.put('dettes', pretAuto);
      }
      renderCycle(zone);
    });
  });

  let mouvements = [];
  const rafraichirMouvements = () => {
    document.getElementById('proj-mouvements').innerHTML = mouvements.length ? mouvements.map((m, i) => `
      <div class="item-ligne"><span>${dateFR(m.date)} — ${m.libelle}</span><span class="montant">${eur(m.montant)} <a href="#" data-i="${i}" class="supprimer-mvt" style="margin-left:8px">✕</a></span></div>
    `).join('') : '<p class="vide" style="padding:10px">Aucun mouvement.</p>';
    zone.querySelectorAll('.supprimer-mvt').forEach(a => a.addEventListener('click', (e) => {
      e.preventDefault();
      mouvements.splice(parseInt(a.dataset.i, 10), 1);
      rafraichirMouvements();
    }));
  };
  rafraichirMouvements();

  document.getElementById('proj-enregistrer-solde').addEventListener('click', async () => {
    config.dernierSolde = { montant: parseFloat(document.getElementById('proj-solde').value) || 0, date: document.getElementById('proj-date').value };
    await DB.sauverConfig(config);
    alert('Solde enregistre.');
  });

  document.getElementById('proj-enregistrer-solde-env').addEventListener('click', async () => {
    config.dernierSoldeEnveloppe = { montant: parseFloat(document.getElementById('proj-solde-env').value) || 0, date: document.getElementById('proj-date-env').value };
    await DB.sauverConfig(config);
    alert('Solde Boursorama enregistre.');
  });

  document.getElementById('proj-ajouter-mvt').addEventListener('click', () => {
    const date = document.getElementById('proj-mvt-date').value;
    const libelle = document.getElementById('proj-mvt-libelle').value || 'Mouvement';
    const montant = parseFloat(document.getElementById('proj-mvt-montant').value);
    if (!date || isNaN(montant)) return;
    mouvements.push({ date, libelle, montant });
    document.getElementById('proj-mvt-libelle').value = '';
    document.getElementById('proj-mvt-montant').value = '';
    rafraichirMouvements();
  });

  document.getElementById('proj-auto').addEventListener('click', async () => {
    const dateDebut = document.getElementById('proj-date').value || auj();
    const debut = C.parseISODate(dateDebut);
    const auto = await echeancesProchaines(45);
    for (const e of auto) {
      if (C.parseISODate(e.date) >= debut) mouvements.push(e);
    }
    rafraichirMouvements();
  });

  document.getElementById('proj-calculer').addEventListener('click', () => {
    const soldeInitial = parseFloat(document.getElementById('proj-solde').value) || 0;
    const dateDebut = document.getElementById('proj-date').value || auj();
    const res = C.projectionTresorerie({ soldeInitial, dateDebut, mouvements, seuilDecouvert: config.seuilDecouvertAutorise });
    document.getElementById('proj-resultat').innerHTML = `
      ${res.premierFranchissementDecouvert ? `<div class="alerte danger"><strong>⚠️ Sous le decouvert autorise le ${dateFR(res.premierFranchissementDecouvert.date)}</strong>Il manquerait ${eur(res.premierFranchissementDecouvert.montantACouvrir)}.</div>` : ''}
      ${!res.premierFranchissementDecouvert && res.premierFranchissementZero ? `<div class="alerte"><strong>Passage sous 0 le ${dateFR(res.premierFranchissementZero.date)}</strong>${eur(res.premierFranchissementZero.montantACouvrir)} a couvrir.</div>` : ''}
      ${!res.premierFranchissementZero ? `<div class="alerte" style="border-left-color:var(--ok);background:#F1F8EC"><strong>Pas de passage sous 0 detecte.</strong></div>` : ''}
      <table class="tableau-simple">
        <thead><tr><th>Date</th><th>Libelle</th><th>Mouvement</th><th>Solde</th></tr></thead>
        <tbody>
          ${res.chronologie.map(c => `<tr><td>${dateFR(c.date)}</td><td>${c.libelle}</td><td>${c.montant ? eur(c.montant) : ''}</td><td style="color:${c.solde < 0 ? 'var(--danger)' : 'inherit'}">${eur(c.solde)}</td></tr>`).join('')}
        </tbody>
      </table>
    `;
  });
}


async function renderDettes(zone) {
  const dettes = await DB.getAll('dettes');
  zone.innerHTML = dettes.map(d => `
    <div class="carte" style="margin-bottom:14px" data-id="${d.id}">
      <h3 style="margin-bottom:8px">${d.nom}</h3>
      ${d.type === 'echeancier' ? `
        <p>Reste du : <strong>${eur(d.capitalRestant)}</strong></p>
        <table class="tableau-simple">
          <thead><tr><th>Echeance</th><th>Montant</th></tr></thead>
          <tbody>${(d.echeances || []).map(e => `<tr><td>${dateFR(e.date)}</td><td>${eur(e.montant)}</td></tr>`).join('')}</tbody>
        </table>
      ` : `
        <div class="stat-grid">
          <div class="stat-carte"><div class="label">Capital restant</div><div class="valeur">${eur(d.capitalRestant)}</div></div>
          <div class="stat-carte"><div class="label">Taux annuel</div><div class="valeur">${d.tauxAnnuel}%</div></div>
          <div class="stat-carte"><div class="label">Mensualite</div><div class="valeur">${eur(d.mensualite)}</div></div>
        </div>
      `}
    </div>
  `).join('');
}

async function renderBonus(zone) {
  const config = await DB.getConfig();
  const dettes = await DB.getAll('dettes');
  const izicarte = dettes.find(d => d.id === 'dette-izicarte');

  zone.innerHTML = `
    <h2 class="section-titre" style="margin-top:0">Revenu exceptionnel</h2>
    <div class="carte">
      <div class="champ-groupe"><label>Montant total (13e mois + interessement, etc.)</label><input id="bonus-total" type="number" step="0.01" value="2800"></div>
      <div class="champ-groupe"><label>Part Noel</label><input id="bonus-noel" type="number" step="0.01" value="${config.affectationBonus.montantNoel}"></div>
      <div class="champ-groupe"><label>Solde Izicarte a couvrir</label><input id="bonus-izicarte" type="number" step="0.01" value="${izicarte ? izicarte.capitalRestant : 0}"></div>
      <div class="champ-groupe"><label>Part pret auto sur le reste (%)</label><input id="bonus-part-pret" type="number" value="${config.affectationBonus.partPretAuto * 100}"></div>
      <button class="btn" id="bonus-calculer">Calculer la repartition</button>
      <div id="bonus-resultat"></div>
    </div>
  `;

  document.getElementById('bonus-calculer').addEventListener('click', () => {
    const bonusTotal = parseFloat(document.getElementById('bonus-total').value) || 0;
    const noel = parseFloat(document.getElementById('bonus-noel').value) || 0;
    const izicarteRestant = parseFloat(document.getElementById('bonus-izicarte').value) || 0;
    const partPretAuto = (parseFloat(document.getElementById('bonus-part-pret').value) || 0) / 100;
    const r = C.affectationBonus({ bonusTotal, noel, izicarteRestant, partPretAuto, partLivret: 1 - partPretAuto });
    document.getElementById('bonus-resultat').innerHTML = `
      <div class="stat-grid" style="margin-top:14px">
        <div class="stat-carte"><div class="label">Noel</div><div class="valeur">${eur(r.versementNoel)}</div></div>
        <div class="stat-carte"><div class="label">Izicarte</div><div class="valeur">${eur(r.versementIzicarte)}</div></div>
        <div class="stat-carte"><div class="label">Pret auto</div><div class="valeur">${eur(r.versementPretAuto)}</div></div>
        <div class="stat-carte"><div class="label">Livret</div><div class="valeur">${eur(r.versementLivret)}</div></div>
      </div>
      <button class="btn" id="bonus-appliquer" style="margin-top:10px">Appliquer</button>
    `;
    document.getElementById('bonus-appliquer').addEventListener('click', async () => {
      const dettesActuelles = await DB.getAll('dettes');
      const izi = dettesActuelles.find(d => d.id === 'dette-izicarte');
      const pret = dettesActuelles.find(d => d.id === 'dette-pret-auto');
      if (izi) { izi.capitalRestant = Math.max(0, C.round2(izi.capitalRestant - r.versementIzicarte)); await DB.put('dettes', izi); }
      if (pret) { pret.capitalRestant = Math.max(0, C.round2(pret.capitalRestant - r.versementPretAuto)); await DB.put('dettes', pret); }
      const cfg = await DB.getConfig();
      cfg.epargneActuelle = C.round2(cfg.epargneActuelle + r.versementLivret);
      await DB.sauverConfig(cfg);
      alert('Applique : Izicarte, pret auto et epargne mis a jour.');
    });
  });
}

async function renderParametres(zone) {
  const config = await DB.getConfig();
  zone.innerHTML = `
    <h2 class="section-titre" style="margin-top:0">Cycle et revenu</h2>
    <div class="carte">
      <div class="champ-groupe"><label>Jour de debut du cycle</label><input id="p-jour-cycle" type="number" min="1" max="28" value="${config.jourCycle}"></div>
      <div class="champ-groupe">
        <label>Date de demarrage du suivi</label>
        <input id="p-date-demarrage" type="date" value="${config.dateDemarrage}">
        <span style="font-size:.75rem;color:var(--ink-soft)">Rien avant cette date n'est compte ni a rattraper (semaines, cycle, objectifs).</span>
      </div>
      <div class="champ-groupe"><label>Revenu net mensuel</label><input id="p-revenu" type="number" step="0.01" value="${config.revenuNetMensuel}"></div>
      <div class="champ-groupe"><label>Decouvert autorise</label><input id="p-decouvert" type="number" step="0.01" value="${config.decouvertAutorise}"></div>
      <div class="champ-groupe"><label>Coussin cible</label><input id="p-coussin-cible" type="number" step="0.01" value="${config.coussinCible}"></div>
      <div class="champ-groupe"><label>Coussin actuel</label><input id="p-coussin-actuel" type="number" step="0.01" value="${config.coussinActuel}"></div>
      <div class="champ-groupe"><label>Epargne actuelle</label><input id="p-epargne" type="number" step="0.01" value="${config.epargneActuelle}"></div>
    </div>

    <h2 class="section-titre">Charges fixes (par cycle)</h2>
    <div class="carte" id="p-charges"></div>
    <div class="action-flottante">
      <input id="cf-libelle" type="text" placeholder="Libelle" style="flex:1;padding:8px;border-radius:8px;border:2px solid var(--border)">
      <input id="cf-montant" type="number" step="0.01" placeholder="Montant" style="width:120px;padding:8px;border-radius:8px;border:2px solid var(--border)">
      <button class="btn" id="cf-ajouter">Ajouter</button>
    </div>

    <h2 class="section-titre">Enveloppe carte</h2>
    <div class="carte">
      <div class="champ-groupe"><label>Km aller-retour</label><input id="p-km" type="number" step="0.1" value="${config.enveloppe.carburant.kmAR}"></div>
      <div class="champ-groupe"><label>Jours travailles/semaine</label><input id="p-jours-travail" type="number" step="0.1" value="${config.enveloppe.carburant.joursTravailles}"></div>
      <div class="champ-groupe"><label>Conso /100km (L)</label><input id="p-conso" type="number" step="0.1" value="${config.enveloppe.carburant.conso100}"></div>
      <div class="champ-groupe"><label>Prix/L</label><input id="p-prix-l" type="number" step="0.01" value="${config.enveloppe.carburant.prixL}"></div>
      <div class="champ-groupe"><label>Courses (mensuel)</label><input id="p-courses" type="number" step="0.01" value="${config.enveloppe.coursesMensuel}"></div>
      <div class="champ-groupe"><label>Tabac (mensuel, objectif)</label><input id="p-tabac" type="number" step="0.01" value="${config.enveloppe.tabacMensuel}"></div>
      <div class="champ-groupe"><label>Variable (mensuel)</label><input id="p-variable" type="number" step="0.01" value="${config.enveloppe.variableMensuel}"></div>
    </div>

    <h2 class="section-titre">Apparence et securite</h2>
    <div class="carte">
      <button class="btn" id="p-theme">Basculer theme clair/sombre</button>
      <button class="btn" id="p-changer-code" style="margin-left:8px">Changer le code d'acces</button>
    </div>

    <button class="btn" id="p-sauver" style="margin-top:16px">Enregistrer les parametres</button>
  `;

  const rafraichirCharges = () => {
    document.getElementById('p-charges').innerHTML = config.chargesFixes.map(c => `
      <div class="item-ligne">
        <span>${c.libelle}</span>
        <span><input type="number" step="0.01" value="${c.montant}" data-id="${c.id}" class="cf-montant-input" style="width:100px"> <a href="#" data-id="${c.id}" class="cf-supprimer">✕</a></span>
      </div>`).join('');
    zone.querySelectorAll('.cf-supprimer').forEach(a => a.addEventListener('click', (e) => {
      e.preventDefault();
      const i = config.chargesFixes.findIndex(c => c.id === a.dataset.id);
      if (i >= 0) config.chargesFixes.splice(i, 1);
      rafraichirCharges();
    }));
  };
  rafraichirCharges();

  document.getElementById('cf-ajouter').addEventListener('click', () => {
    const libelle = document.getElementById('cf-libelle').value;
    const montant = parseFloat(document.getElementById('cf-montant').value);
    if (!libelle || !montant) return;
    config.chargesFixes.push({ id: DB.nouvelId(), libelle, montant });
    document.getElementById('cf-libelle').value = '';
    document.getElementById('cf-montant').value = '';
    rafraichirCharges();
  });

  document.getElementById('p-theme').addEventListener('click', () => {
    document.body.classList.toggle('theme-sombre');
    localStorage.setItem(CLE_THEME, document.body.classList.contains('theme-sombre') ? 'sombre' : 'clair');
  });

  document.getElementById('p-changer-code').addEventListener('click', async () => {
    const nouveau = prompt('Nouveau code :');
    if (!nouveau) return;
    localStorage.setItem(CLE_PIN, await sha256(nouveau));
    alert('Code mis a jour.');
  });

  document.getElementById('p-sauver').addEventListener('click', async () => {
    config.jourCycle = parseInt(document.getElementById('p-jour-cycle').value, 10);
    config.dateDemarrage = document.getElementById('p-date-demarrage').value || config.dateDemarrage;
    config.revenuNetMensuel = parseFloat(document.getElementById('p-revenu').value);
    config.decouvertAutorise = parseFloat(document.getElementById('p-decouvert').value);
    config.seuilDecouvertAutorise = -Math.abs(config.decouvertAutorise);
    config.coussinCible = parseFloat(document.getElementById('p-coussin-cible').value);
    config.coussinActuel = parseFloat(document.getElementById('p-coussin-actuel').value);
    config.epargneActuelle = parseFloat(document.getElementById('p-epargne').value);
    config.enveloppe.carburant.kmAR = parseFloat(document.getElementById('p-km').value);
    config.enveloppe.carburant.joursTravailles = parseFloat(document.getElementById('p-jours-travail').value);
    config.enveloppe.carburant.conso100 = parseFloat(document.getElementById('p-conso').value);
    config.enveloppe.carburant.prixL = parseFloat(document.getElementById('p-prix-l').value);
    config.enveloppe.coursesMensuel = parseFloat(document.getElementById('p-courses').value);
    config.enveloppe.tabacMensuel = parseFloat(document.getElementById('p-tabac').value);
    config.enveloppe.variableMensuel = parseFloat(document.getElementById('p-variable').value);
    zone.querySelectorAll('.cf-montant-input').forEach(input => {
      const cf = config.chargesFixes.find(c => c.id === input.dataset.id);
      if (cf) cf.montant = parseFloat(input.value);
    });
    await DB.sauverConfig(config);
    alert('Parametres enregistres.');
  });
}

function parserCSV(texte) {
  const lignes = texte.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const delimiteur = texte.includes(';') ? ';' : ',';
  return lignes.map(l => {
    const parts = l.split(delimiteur).map(p => p.trim().replace(/^"|"$/g, ''));
    return parts;
  });
}

function estDateValide(s) {
  return /^\d{4}-\d{2}-\d{2}$/.test(s) || /^\d{2}\/\d{2}\/\d{4}$/.test(s);
}
function normaliserDate(s) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const [j, m, a] = s.split('/');
  return `${a}-${m}-${j}`;
}
function normaliserMontant(s) {
  return parseFloat(s.replace(/\s/g, '').replace(',', '.'));
}

async function renderDonnees(zone) {
  const config = await DB.getConfig();
  zone.innerHTML = `
    <h2 class="section-titre" style="margin-top:0">Import CSV bancaire</h2>
    <div class="carte">
      <p style="font-size:.85rem;color:var(--ink-soft)">Colle un export CSV (date;libelle;montant), une ligne par operation.</p>
      <textarea class="champ-import" id="import-texte" placeholder="2026-09-21;BURALISTE LE FLORE;-8.50"></textarea>
      <input type="file" id="import-fichier" accept=".csv,text/csv" style="margin-top:8px">
      <button class="btn" id="import-analyser" style="margin-top:8px">Analyser</button>
      <div id="import-apercu"></div>
    </div>

    <h2 class="section-titre">Regles libelle → categorie</h2>
    <div class="carte" id="liste-regles"></div>
    <div class="action-flottante">
      <input id="regle-motif" type="text" placeholder="Motif (regex, ex: LIDL|AUCHAN)" style="flex:1;padding:8px;border-radius:8px;border:2px solid var(--border)">
      <input id="regle-categorie" type="text" placeholder="Categorie" style="width:150px;padding:8px;border-radius:8px;border:2px solid var(--border)">
      <button class="btn" id="regle-ajouter">Ajouter</button>
    </div>

    <h2 class="section-titre">Export</h2>
    <div class="carte">
      <button class="btn" id="export-json">Exporter en JSON</button>
      <button class="btn" id="export-csv" style="margin-left:8px">Exporter en Excel (CSV)</button>
    </div>
  `;

  const rafraichirRegles = async () => {
    const r = await DB.getAll('reglesImport');
    document.getElementById('liste-regles').innerHTML = r.map(x => `
      <div class="item-ligne"><span>${x.motif}</span><span class="pastille-categorie">${x.categorie}</span></div>
    `).join('');
  };
  await rafraichirRegles();

  document.getElementById('regle-ajouter').addEventListener('click', async () => {
    const motif = document.getElementById('regle-motif').value;
    const categorie = document.getElementById('regle-categorie').value;
    if (!motif || !categorie) return;
    await DB.put('reglesImport', { id: DB.nouvelId(), motif, categorie });
    document.getElementById('regle-motif').value = '';
    document.getElementById('regle-categorie').value = '';
    await rafraichirRegles();
  });

  document.getElementById('import-fichier').addEventListener('change', async (e) => {
    const fichier = e.target.files[0];
    if (!fichier) return;
    document.getElementById('import-texte').value = await fichier.text();
  });

  document.getElementById('import-analyser').addEventListener('click', async () => {
    const regles = await DB.getAll('reglesImport');
    const lignes = parserCSV(document.getElementById('import-texte').value);
    const operations = lignes
      .filter(l => l.length >= 3 && estDateValide(l[0]))
      .map(l => {
        const date = normaliserDate(l[0]);
        const libelle = l[1];
        const montant = normaliserMontant(l[2]);
        const regle = regles.find(r => new RegExp(r.motif, 'i').test(libelle));
        return { date, libelle, montant, categorie: regle ? regle.categorie : 'autre' };
      });
    document.getElementById('import-apercu').innerHTML = `
      <table class="tableau-simple" style="margin-top:12px">
        <thead><tr><th>Date</th><th>Libelle</th><th>Categorie</th><th>Montant</th></tr></thead>
        <tbody>${operations.map((o, i) => `
          <tr><td>${dateFR(o.date)}</td><td>${o.libelle}</td><td>
            <select class="import-cat" data-i="${i}">
              ${config.categories.map(c => `<option value="${c.id}" ${c.id === o.categorie ? 'selected' : ''}>${c.libelle}</option>`).join('')}
            </select>
          </td><td>${eur(o.montant)}</td></tr>
        `).join('')}</tbody>
      </table>
      <button class="btn" id="import-confirmer" style="margin-top:10px">Importer ${operations.length} operation(s)</button>
    `;
    document.getElementById('import-confirmer')?.addEventListener('click', async () => {
      zone.querySelectorAll('.import-cat').forEach(sel => {
        operations[parseInt(sel.dataset.i, 10)].categorie = sel.value;
      });
      for (const o of operations) {
        await DB.put('transactions', { id: DB.nouvelId(), date: o.date, categorie: o.categorie, compte: 'principal', montant: o.montant, libelle: o.libelle });
      }
      alert(`${operations.length} operation(s) importee(s).`);
      document.getElementById('import-texte').value = '';
      document.getElementById('import-apercu').innerHTML = '';
    });
  });

  document.getElementById('export-json').addEventListener('click', async () => {
    const data = await DB.exporterTout();
    telecharger(JSON.stringify(data, null, 2), 'budget-perso.json', 'application/json');
  });

  document.getElementById('export-csv').addEventListener('click', async () => {
    const transactions = await DB.getAll('transactions');
    const lignes = ['Date;Categorie;Compte;Libelle;Montant'];
    for (const t of transactions.sort((a, b) => a.date.localeCompare(b.date))) {
      lignes.push([t.date, t.categorie, t.compte, t.libelle, String(t.montant).replace('.', ',')].join(';'));
    }
    telecharger('﻿' + lignes.join('\r\n'), 'budget-perso.csv', 'text/csv;charset=utf-8');
  });
}

function telecharger(contenu, nomFichier, type) {
  const blob = new Blob([contenu], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nomFichier;
  a.click();
  URL.revokeObjectURL(url);
}

document.addEventListener('DOMContentLoaded', () => {
  construireNav();
  document.getElementById('date-jour').textContent = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  document.getElementById('btn-menu-mobile').addEventListener('click', ouvrirMenuMobile);
  document.getElementById('voile-mobile').addEventListener('click', fermerMenuMobile);
  demarrerPortail();
  if ('serviceWorker' in navigator) {
    // sw.js est a la racine du site (pas dans assets/budget-perso/) : un service worker
    // ne peut jamais controler une page en dehors du dossier qui le contient, donc un SW
    // place ici ne controlerait jamais budget-perso.html lui-meme.
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
});
