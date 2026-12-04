import React from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faIdBadge } from "@fortawesome/free-solid-svg-icons";
import { getActiveAccessProfile } from "../../utils/roleRules";

/**
 * Ligne en lecture seule des fenêtres « Demande d'accès » à une classe : la demande part avec le profil
 * ACTIF de la session (celui de l'en-tête), il n'y a plus de choix « Demande en tant que ».
 * `profile` permet d'imposer le profil affiché (ex. vue parent) ; sinon celui de la session.
 */
const ActiveProfileNotice = ({ profile, className = "" }) => {
  const active = profile || getActiveAccessProfile();
  if (!active?.label) return null;
  return (
    <div
      className={`flex items-start gap-2.5 rounded-xl border border-indigo-100 bg-indigo-50 px-3 py-2.5 dark:border-indigo-800 dark:bg-indigo-900/20 ${className}`}
      role="note"
    >
      <FontAwesomeIcon
        icon={faIdBadge}
        className="mt-0.5 flex-shrink-0 text-indigo-600 dark:text-indigo-300"
        style={{ fontSize: 15 }}
      />
      <div className="min-w-0 text-left">
        <p className="m-0 text-sm text-indigo-900 dark:text-indigo-100">
          Demande envoyée avec votre profil actif : <strong>{active.label}</strong>
        </p>
        {active.profil === "PROFESSEUR" && (
          <p className="m-0 mt-0.5 text-xs text-indigo-700 dark:text-indigo-300">
            Une fois la demande approuvée, vous pourrez publier dans cette classe — y compris si vous en êtes
            déjà membre comme élève ou parent.
          </p>
        )}
      </div>
    </div>
  );
};

export default ActiveProfileNotice;
