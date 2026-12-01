import React from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faPenToSquare, faTrophy } from "@fortawesome/free-solid-svg-icons";

/**
 * Évaluation « sur papier » : exercice programmé SANS question en ligne. L'élève n'a rien à faire dans
 * l'application ; le professeur saisit directement la note et l'appréciation (Corrections › Saisie directe
 * des notes). Les listes d'exercices programmés embarquent toujours `questions` (tableau, vide si aucune) ;
 * certaines vues n'ont que le nombre (`nombreQuestions` / `nbQuestions`).
 */
export const hasNoOnlineQuestions = (prog) => {
  if (!prog) return false;
  if (prog.nombreQuestions === 0 || prog.nbQuestions === 0) return true;
  return Array.isArray(prog.questions) && prog.questions.length === 0;
};

export const PAPER_EVALUATION_LABEL = "Évaluation notée par votre professeur";
export const PAPER_EVALUATION_LABEL_PARENT = "Évaluation notée par le professeur";

const GRADED_STATES = ["CORRIGE", "VALIDE"];

/** La participation porte-t-elle une note saisie par le professeur ? */
export const isPaperGraded = (participation) =>
  !!participation &&
  GRADED_STATES.includes(String(participation.etatSoumission || "").toUpperCase()) &&
  participation.note !== null &&
  participation.note !== undefined &&
  String(participation.note).trim() !== "";

/**
 * Encart élève / parent d'une évaluation sans question : libellé « Évaluation notée par votre professeur »,
 * puis la note et l'appréciation dès qu'elles sont saisies.
 */
export const PaperEvaluationNotice = ({ participation, parentView = false, compact = false, className = "" }) => {
  const graded = isPaperGraded(participation);
  const label = parentView ? PAPER_EVALUATION_LABEL_PARENT : PAPER_EVALUATION_LABEL;
  return (
    <div
      className={`rounded-xl border border-indigo-200 bg-indigo-50 dark:bg-indigo-900/20 dark:border-indigo-800 ${
        compact ? "px-3 py-2" : "px-4 py-3"
      } ${className}`}
    >
      <div className="flex items-start gap-2">
        <FontAwesomeIcon
          icon={faPenToSquare}
          className="text-indigo-600 dark:text-indigo-300 mt-0.5 flex-shrink-0"
          style={{ fontSize: compact ? 12 : 14 }}
        />
        <div className="min-w-0 flex-1">
          <p className={`m-0 font-semibold text-indigo-800 dark:text-indigo-200 ${compact ? "text-xs" : "text-sm"}`}>
            {label}
          </p>
          {!graded && (
            <p className="m-0 mt-0.5 text-xs text-indigo-700 dark:text-indigo-300">
              Aucune question à faire en ligne : la note et l'appréciation apparaîtront ici dès qu'elles
              seront saisies.
            </p>
          )}
          {graded && (
            <div className="mt-1.5">
              <div className="flex items-center gap-2 flex-wrap">
                <FontAwesomeIcon icon={faTrophy} className="text-purple-600 dark:text-purple-300" style={{ fontSize: 13 }} />
                <span className="text-xs text-purple-700 dark:text-purple-300">Note</span>
                <span
                  className={`font-bold text-purple-700 dark:text-purple-200 ${compact ? "text-sm" : "text-xl"}`}
                >
                  {participation.note}
                </span>
              </div>
              {participation.appreciation ? (
                <p className="m-0 mt-1 text-xs text-purple-700 dark:text-purple-300 italic whitespace-pre-line break-words">
                  “{participation.appreciation}”
                </p>
              ) : (
                <p className="m-0 mt-1 text-xs text-indigo-600 dark:text-indigo-300">Aucune appréciation saisie.</p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
