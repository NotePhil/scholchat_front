import React from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faEye, faPenToSquare, faShield } from "@fortawesome/free-solid-svg-icons";

/**
 * Droits EFFECTIFS d'un membre dans une classe (GET /acceder/classes/{id}/utilisateurs → peutPublier /
 * peutModerer) : « Peut publier », « Peut modérer », ou « Lecture seule » quand il n'a ni l'un ni l'autre.
 * Visible par tous les gestionnaires de la classe (créateur / modérateur, gestionnaire de l'établissement,
 * administrateur).
 */
const BADGE = "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-semibold whitespace-nowrap";

export const hasClassRights = (rights) => !!(rights && (rights.peutPublier || rights.peutModerer));

const ClassRightsBadges = ({ rights, className = "" }) => {
  const peutPublier = !!rights?.peutPublier;
  const peutModerer = !!rights?.peutModerer;
  return (
    <span className={`inline-flex flex-wrap items-center gap-1.5 ${className}`}>
      {peutPublier && (
        <span
          className={`${BADGE} border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300`}
        >
          <FontAwesomeIcon icon={faPenToSquare} style={{ fontSize: 10 }} />
          Peut publier
        </span>
      )}
      {peutModerer && (
        <span
          className={`${BADGE} border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-800 dark:bg-indigo-900/30 dark:text-indigo-300`}
        >
          <FontAwesomeIcon icon={faShield} style={{ fontSize: 10 }} />
          Peut modérer
        </span>
      )}
      {!peutPublier && !peutModerer && (
        <span
          className={`${BADGE} border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-600 dark:bg-slate-700 dark:text-slate-300`}
        >
          <FontAwesomeIcon icon={faEye} style={{ fontSize: 10 }} />
          Lecture seule
        </span>
      )}
    </span>
  );
};

export default ClassRightsBadges;
