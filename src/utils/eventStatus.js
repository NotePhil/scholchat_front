import { serverDateMillis } from "./dateUtils";

/**
 * Statut d'un événement calculé à partir de ses dates (instants UTC du serveur) — même règle que
 * le backend (EvenementStatut, renvoyé dans `statut`) : PLANIFIE avant le début, EN_COURS entre le
 * début et la fin, PASSE après la fin ; ANNULE reste ANNULE.
 * SANS date de fin, un événement commencé reste EN_COURS : il n'est jamais « Terminé » (PASSE), on ne
 * peut pas savoir quand il s'achève.
 * Recalculé côté client pour qu'une carte restée affichée (ou servie par le cache du fil) bascule à
 * l'heure. L'état stocké (toujours PLANIFIE à la création) ne sert qu'en l'absence de date de début.
 */
export const computeEventStatus = (e, now = Date.now()) => {
  if (!e) return undefined;
  if (e.etat === "ANNULE" || e.statut === "ANNULE") return "ANNULE";
  const start = serverDateMillis(e.heureDebut);
  if (Number.isNaN(start)) return e.statut || e.etat || undefined;
  if (now < start) return "PLANIFIE";
  const end = e.heureFin ? serverDateMillis(e.heureFin) : NaN;
  if (!Number.isNaN(end) && end >= start) return now > end ? "PASSE" : "EN_COURS";
  // Pas de date de fin (ou fin incohérente, antérieure au début) : en cours dès le début.
  return "EN_COURS";
};

/**
 * Date de fin d'un événement : OBLIGATOIRE à la création et à la modification, et postérieure au début
 * (mêmes messages que le serveur, qui répond 400 sinon). Renvoie "" quand la saisie est valide.
 * Les valeurs sont celles des champs datetime-local (heure locale).
 */
export const EVENT_END_REQUIRED = "La date de fin est obligatoire";
export const EVENT_END_AFTER_START = "La date de fin doit être postérieure à la date de début";
export const eventEndDateError = (heureDebut, heureFin) => {
  if (!heureFin || !String(heureFin).trim()) return EVENT_END_REQUIRED;
  const end = new Date(heureFin).getTime();
  if (Number.isNaN(end)) return EVENT_END_REQUIRED;
  if (!heureDebut) return "";
  const start = new Date(heureDebut).getTime();
  return !Number.isNaN(start) && end <= start ? EVENT_END_AFTER_START : "";
};

/** Libellé + classes Tailwind du badge de statut. */
export const EVENT_STATUS_META = {
  PLANIFIE: {
    label: "Planifié",
    className: "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300",
  },
  EN_COURS: {
    label: "En cours",
    className: "bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300",
  },
  PASSE: {
    label: "Terminé",
    className: "bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-300",
  },
  ANNULE: {
    label: "Annulé",
    className: "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300",
  },
};
