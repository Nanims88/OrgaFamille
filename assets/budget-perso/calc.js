// Fonctions de calcul pures — pas de DOM, pas d'I/O. Testées dans tests/calc.test.js.

export function round2(n) {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function toISODate(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function parseISODate(s) {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

// Les n derniers jours (ISO), du plus ancien au plus recent, dateRef incluse. Sert a la grille
// du tracker d'habitudes : une colonne par jour, toujours ancree sur "aujourd'hui".
export function derniersJoursISO(n, dateRef = new Date()) {
  const jours = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(dateRef.getFullYear(), dateRef.getMonth(), dateRef.getDate() - i);
    jours.push(toISODate(d));
  }
  return jours;
}

// Matrice calendrier (semaines de 7 jours, lundi en premiere colonne) pour un mois "YYYY-MM" :
// les cases hors mois sont `null`. Sert au calendrier d'humeurs (une couleur par jour).
export function calendrierMois(anneeMois) {
  const [y, m] = anneeMois.split('-').map(Number);
  const premierJour = new Date(y, m - 1, 1);
  const nbJours = new Date(y, m, 0).getDate();
  const decalage = (premierJour.getDay() + 6) % 7; // 0 = lundi
  const jours = [];
  for (let i = 0; i < decalage; i++) jours.push(null);
  for (let j = 1; j <= nbJours; j++) jours.push(`${anneeMois}-${String(j).padStart(2, '0')}`);
  while (jours.length % 7 !== 0) jours.push(null);
  const semaines = [];
  for (let i = 0; i < jours.length; i += 7) semaines.push(jours.slice(i, i + 7));
  return semaines;
}

// Decale un mois "YYYY-MM" de `delta` mois (negatif pour reculer). Sert a la navigation
// mois precedent/suivant du calendrier d'humeurs.
export function moisDecale(anneeMois, delta) {
  const [y, m] = anneeMois.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function addDays(date, n) {
  const d = new Date(date);
  d.setDate(d.getDate() + n);
  return d;
}

// Lundi de la semaine contenant date (semaine ISO, lundi->dimanche).
export function lundiDeLaSemaine(date) {
  const d = new Date(date);
  const jour = d.getDay();
  const decalage = jour === 0 ? -6 : 1 - jour;
  d.setDate(d.getDate() + decalage);
  d.setHours(0, 0, 0, 0);
  return d;
}

// Cycle budgétaire : du jourCycle du mois M au (jourCycle - 1) du mois M+1.
// debut peut être une Date ou une string ISO.
export function finDeCycle(debut) {
  const d = new Date(debut);
  const fin = new Date(d);
  fin.setMonth(fin.getMonth() + 1);
  fin.setDate(fin.getDate() - 1);
  return fin;
}

// Retourne le cycle {debut, fin} auquel appartient refDate, pour un jour de cycle donné (ex: 25).
export function cycleContenant(refDate, jourCycle = 25) {
  const d = new Date(refDate);
  let debut;
  if (d.getDate() >= jourCycle) {
    debut = new Date(d.getFullYear(), d.getMonth(), jourCycle);
  } else {
    debut = new Date(d.getFullYear(), d.getMonth() - 1, jourCycle);
  }
  return { debut, fin: finDeCycle(debut) };
}

// Liste des lundis (Date) entre deux dates (inclusif).
export function listerLundis(debut, fin) {
  const lundis = [];
  const cur = new Date(debut);
  cur.setHours(0, 0, 0, 0);
  const fin2 = new Date(fin);
  fin2.setHours(0, 0, 0, 0);
  while (cur <= fin2) {
    if (cur.getDay() === 1) lundis.push(new Date(cur));
    cur.setDate(cur.getDate() + 1);
  }
  return lundis;
}

// Nombre de lundis entre deux dates (inclusif).
export function compterLundis(debut, fin) {
  return listerLundis(debut, fin).length;
}

export function enveloppeHebdomadaire(budgetCycle, nbLundis) {
  if (!nbLundis) return 0;
  return round2(budgetCycle / nbLundis);
}

// Carburant : km aller-retour x jours travaillés x conso/100km x prix/L.
export function carburantHebdo({ kmAR, joursTravailles, conso100, prixL }) {
  return round2(kmAR * joursTravailles * (conso100 / 100) * prixL);
}

export function enveloppeCycleTotal({ carburantHebdoMontant, nbLundis, courses, tabac, variable }) {
  return round2(carburantHebdoMontant * nbLundis + courses + tabac + variable);
}

// Report d'une semaine à l'autre : le reste (positif ou négatif) s'ajoute au budget de la semaine suivante.
export function soldeSemaine({ budgetSemaine, reportPrecedent = 0, depense = 0 }) {
  const disponible = round2(budgetSemaine + reportPrecedent);
  const reste = round2(disponible - depense);
  return { disponible, reste };
}

// Fin de cycle : le reste alimente le coussin jusqu'à la cible, puis va au prêt auto.
export function affectationFinDeCycle({ resteCycle, coussinActuel, coussinCible = 400 }) {
  let versementCoussin = 0;
  let versementPretAuto = 0;
  if (resteCycle <= 0) return { versementCoussin: 0, versementPretAuto: 0 };
  const manqueCoussin = Math.max(0, coussinCible - coussinActuel);
  versementCoussin = round2(Math.min(resteCycle, manqueCoussin));
  versementPretAuto = round2(resteCycle - versementCoussin);
  return { versementCoussin, versementPretAuto };
}

// Coeur commun de l'amortissement a mensualite fixe, avec un versement supplementaire optionnel
// a un mois donne : tableauAmortissement et simulerVersementSupplementaire n'en sont que des vues.
function simulerAmortissement({ capital, tauxAnnuel, mensualite, maxMois = 600, versementExtra = 0, moisApplication = null }) {
  const tauxMensuel = tauxAnnuel / 100 / 12;
  let restant = capital;
  const tableau = [];
  let interetsTotal = 0;
  let mois = 0;
  while (restant > 0.01 && mois < maxMois) {
    mois++;
    const interet = round2(restant * tauxMensuel);
    let paiement = mois === moisApplication ? round2(mensualite + versementExtra) : mensualite;
    let capitalRembourse = round2(paiement - interet);
    if (capitalRembourse >= restant) {
      capitalRembourse = restant;
      paiement = round2(restant + interet);
      restant = 0;
    } else {
      restant = round2(restant - capitalRembourse);
    }
    interetsTotal = round2(interetsTotal + interet);
    tableau.push({ mois, interet, capitalRembourse, paiement, restant });
  }
  return { tableau, nbMensualites: mois, interetsTotal: round2(interetsTotal) };
}

// Tableau d'amortissement d'un prêt à mensualité fixe.
export function tableauAmortissement({ capital, tauxAnnuel, mensualite, maxMois = 600 }) {
  return simulerAmortissement({ capital, tauxAnnuel, mensualite, maxMois });
}

// Simulateur "et si je verse X en plus" à un mois donné (défaut : dès le mois 1).
export function simulerVersementSupplementaire({ capital, tauxAnnuel, mensualite, versementExtra, moisApplication = 1 }) {
  const base = tableauAmortissement({ capital, tauxAnnuel, mensualite });
  const avecExtra = simulerAmortissement({ capital, tauxAnnuel, mensualite, versementExtra, moisApplication });
  return {
    nbMensualitesBase: base.nbMensualites,
    nbMensualitesAvecExtra: avecExtra.nbMensualites,
    moisGagnes: base.nbMensualites - avecExtra.nbMensualites,
    interetsEconomises: round2(base.interetsTotal - avecExtra.interetsTotal)
  };
}

// Projection de trésorerie : solde initial + mouvements datés -> chronologie + alertes de franchissement.
// mouvements: [{ date: 'YYYY-MM-DD', libelle, montant }] (montant négatif = dépense/échéance)
export function projectionTresorerie({ soldeInitial, dateDebut, mouvements, seuilDecouvert = -500 }) {
  const tries = [...mouvements].sort((a, b) => a.date.localeCompare(b.date));
  let solde = soldeInitial;
  const chronologie = [{ date: dateDebut, libelle: 'Solde de départ', montant: 0, solde }];
  let premierFranchissementZero = null;
  let premierFranchissementDecouvert = null;
  let soldeMinimum = solde;
  let dateSoldeMinimum = dateDebut;

  if (solde < 0 && !premierFranchissementZero) {
    premierFranchissementZero = { date: dateDebut, montantACouvrir: round2(-solde) };
  }
  if (solde < seuilDecouvert && !premierFranchissementDecouvert) {
    premierFranchissementDecouvert = { date: dateDebut, montantACouvrir: round2(seuilDecouvert - solde) };
  }

  for (const mvt of tries) {
    solde = round2(solde + mvt.montant);
    chronologie.push({ date: mvt.date, libelle: mvt.libelle, montant: mvt.montant, solde });
    if (solde < soldeMinimum) { soldeMinimum = solde; dateSoldeMinimum = mvt.date; }
    if (solde < 0 && !premierFranchissementZero) {
      premierFranchissementZero = { date: mvt.date, montantACouvrir: round2(-solde) };
    }
    if (solde < seuilDecouvert && !premierFranchissementDecouvert) {
      premierFranchissementDecouvert = { date: mvt.date, montantACouvrir: round2(seuilDecouvert - solde) };
    }
  }

  return {
    chronologie,
    soldeFinal: solde,
    soldeMinimum,
    dateSoldeMinimum,
    premierFranchissementZero,
    premierFranchissementDecouvert
  };
}

// Solde theorique = dernier solde saisi + toutes les transactions enregistrees depuis.
// Reste un calcul indicatif : seule une nouvelle saisie manuelle du solde reel fait foi.
export function soldeTheorique({ soldeInitial, transactions }) {
  return round2(transactions.reduce((s, t) => s + t.montant, soldeInitial));
}

// Moyenne mensuelle reelle des depenses par categorie, sur les N derniers mois COMPLETS avant
// dateRef (le mois en cours est exclu : encore incomplet, il fausserait la moyenne a la baisse).
// Un mois sans depense dans une categorie compte pour 0 (pas ignore) : une categorie occasionnelle
// doit bien ressortir avec une moyenne faible, pas gonflee comme si elle revenait tous les mois.
// dateDemarrageISO (optionnel) exclut du calcul -- cumul ET diviseur -- les mois entierement
// avant le debut du suivi : un mois sans donnee parce qu'il n'etait pas encore suivi n'est pas
// un "0€ depense ce mois-la", et ne doit pas diluer la moyenne comme s'il l'etait.
export function moyennesMensuellesParCategorie(transactions, nbMois, dateRef = new Date(), dateDemarrageISO = null) {
  const moisSuivi = dateDemarrageISO ? dateDemarrageISO.slice(0, 7) : null;
  const moisInclus = new Set();
  for (let i = 1; i <= nbMois; i++) {
    const d = new Date(dateRef.getFullYear(), dateRef.getMonth() - i, 1);
    const mois = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    if (moisSuivi && mois < moisSuivi) continue;
    moisInclus.add(mois);
  }
  const sommesParCategorie = {};
  for (const t of transactions) {
    if (t.montant >= 0 || !moisInclus.has(t.date.slice(0, 7))) continue;
    sommesParCategorie[t.categorie] = round2((sommesParCategorie[t.categorie] || 0) + Math.abs(t.montant));
  }
  const nbMoisInclus = moisInclus.size || 1;
  const moyennes = {};
  for (const cat of Object.keys(sommesParCategorie)) {
    moyennes[cat] = round2(sommesParCategorie[cat] / nbMoisInclus);
  }
  return { moyennes, nbMoisInclus };
}

// Répartition d'un revenu exceptionnel (bonus / rachat AV) selon les règles paramétrables.
export function affectationBonus({ bonusTotal, noel = 0, izicarteRestant = 0, partPretAuto = 0.6, partLivret = 0.4 }) {
  let reste = round2(bonusTotal);
  const versementNoel = round2(Math.min(reste, noel));
  reste = round2(reste - versementNoel);
  const versementIzicarte = round2(Math.min(reste, izicarteRestant));
  reste = round2(reste - versementIzicarte);
  const versementPretAuto = round2(reste * partPretAuto);
  const versementLivret = round2(reste - versementPretAuto);
  return { versementNoel, versementIzicarte, versementPretAuto, versementLivret };
}

export function progressionObjectif(valeurActuelle, cible) {
  if (!cible) return 0;
  return Math.max(0, Math.min(100, round2((valeurActuelle / cible) * 100)));
}
