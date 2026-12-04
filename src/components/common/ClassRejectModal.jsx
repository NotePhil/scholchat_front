import React, { useEffect, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faCircleExclamation, faXmark } from "@fortawesome/free-solid-svg-icons";
import { rejectionServiceClass } from "../../services/RejectionServiceClass";
import { getClassActionTexts } from "../../utils/classActionConfirm";

/**
 * Rejet d'une classe (admin, gestionnaire d'établissement, créateur) : choix d'un motif.
 *  - seuls les LIBELLÉS des motifs (/motifsRejetClasses → `descriptif`) sont affichés, jamais leur code ;
 *  - un choix « Autre » exige un commentaire non vide (erreur affichée sous le champ sinon) ;
 *  - onConfirm(motif) reçoit le libellé choisi, ou « Autre : <commentaire> » — texte envoyé tel quel au
 *    serveur (PATCH /classes/{id}/reject?motif=) qui le reprend dans la notification du professeur.
 * onConfirm peut renvoyer une promesse : le bouton garde son spinner jusqu'à la fin ; en cas d'échec le
 * message du serveur est affiché dans la fenêtre, qui reste ouverte.
 */
export const CLASS_REJECT_OTHER = "__AUTRE__";

/** Libellé lisible d'un motif : son descriptif, sinon (vieux motif sans descriptif) son code humanisé. */
export const classRejectMotifLabel = (m) => {
  const label = String(m?.descriptif || m?.libelle || m?.description || "").trim();
  if (label) return label;
  const fromCode = String(m?.code || "")
    .replace(/[_-]+/g, " ")
    .trim()
    .toLowerCase();
  return fromCode ? fromCode.charAt(0).toUpperCase() + fromCode.slice(1) : "";
};

/** Texte envoyé comme `motif` : libellé du motif, ou « Autre : <commentaire> ». */
export const buildClassRejectMotif = (selected, motifs, comment) => {
  if (selected === CLASS_REJECT_OTHER) return `Autre : ${String(comment || "").trim()}`;
  const motif = (motifs || []).find((m) => String(m.id ?? m.code) === String(selected));
  return classRejectMotifLabel(motif);
};

const errorText = (err) =>
  err?.response?.data?.message || err?.message || "Erreur lors du rejet de la classe.";

const ClassRejectModal = ({ open, className, title, description, confirmLabel = "Confirmer", onConfirm, onCancel }) => {
  const [motifs, setMotifs] = useState([]);
  const [loadingMotifs, setLoadingMotifs] = useState(false);
  const [selected, setSelected] = useState("");
  const [comment, setComment] = useState("");
  const [touched, setTouched] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!open) return undefined;
    let alive = true;
    setSelected("");
    setComment("");
    setTouched(false);
    setError(null);
    setSubmitting(false);
    setLoadingMotifs(true);
    rejectionServiceClass
      .getAllClassRejectionMotifs()
      .then((data) => {
        if (alive) setMotifs((Array.isArray(data) ? data : []).filter((m) => classRejectMotifLabel(m)));
      })
      .catch(() => {
        if (alive) setMotifs([]);
      })
      .finally(() => {
        if (alive) setLoadingMotifs(false);
      });
    return () => {
      alive = false;
    };
  }, [open]);

  if (!open) return null;

  const texts = getClassActionTexts("reject", className);
  const isOther = selected === CLASS_REJECT_OTHER;
  const motifMissing = !selected;
  const commentMissing = isOther && !comment.trim();

  const handleConfirm = async () => {
    if (submitting) return;
    setTouched(true);
    if (motifMissing || commentMissing) return;
    setError(null);
    setSubmitting(true);
    try {
      await onConfirm?.(buildClassRejectMotif(selected, motifs, comment));
    } catch (err) {
      setError(errorText(err));
    } finally {
      setSubmitting(false);
    }
  };

  const optionClass = (active) =>
    `flex items-center gap-2.5 p-2.5 rounded-xl border cursor-pointer transition-all ${
      active
        ? "border-red-400 bg-red-50 dark:bg-red-900/20 dark:border-red-500"
        : "border-slate-200 hover:border-slate-300 hover:bg-slate-50"
    }`;

  return (
    <div
      className="fixed inset-0 z-[1100] flex items-center justify-center bg-black/40 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title || texts.title}
    >
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden flex flex-col max-h-[90vh]">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-red-50 dark:bg-red-900/20">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-red-100 dark:bg-red-900/40 flex items-center justify-center flex-shrink-0">
              <FontAwesomeIcon icon={faXmark} className="text-red-600 dark:text-red-300" style={{ fontSize: 16 }} />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-slate-800 m-0">{title || texts.title}</h3>
              {className && <p className="text-xs text-slate-500 m-0 truncate">{className}</p>}
            </div>
          </div>
          <button
            type="button"
            aria-label="Fermer"
            onClick={onCancel}
            disabled={submitting}
            className="p-1.5 rounded-lg hover:bg-slate-100 transition-colors text-slate-400 disabled:opacity-50"
          >
            <FontAwesomeIcon icon={faXmark} style={{ fontSize: 16 }} />
          </button>
        </div>

        <div className="px-5 py-4 space-y-4 overflow-y-auto">
          <p className="text-sm text-slate-700 m-0">{description || texts.message}</p>

          <div>
            <p className="block text-xs font-semibold text-slate-600 mb-1.5">
              Motif de rejet <span className="text-red-500">*</span>
            </p>
            {loadingMotifs ? (
              <div className="flex items-center gap-2 py-2 text-slate-400 text-sm">
                <div className="w-4 h-4 border-2 border-slate-200 border-t-slate-500 rounded-full animate-spin" />
                Chargement des motifs...
              </div>
            ) : (
              <div className="space-y-2" role="radiogroup" aria-label="Motif de rejet">
                {motifs.map((m) => {
                  const value = String(m.id ?? m.code);
                  return (
                    <label key={value} className={optionClass(selected === value)}>
                      <input
                        type="radio"
                        name="classRejectMotif"
                        checked={selected === value}
                        onChange={() => {
                          setSelected(value);
                          setError(null);
                        }}
                        disabled={submitting}
                        className="accent-red-600 flex-shrink-0"
                      />
                      <span className="text-sm font-medium text-slate-700 min-w-0 break-words">
                        {classRejectMotifLabel(m)}
                      </span>
                    </label>
                  );
                })}
                <label className={optionClass(isOther)}>
                  <input
                    type="radio"
                    name="classRejectMotif"
                    checked={isOther}
                    onChange={() => {
                      setSelected(CLASS_REJECT_OTHER);
                      setError(null);
                    }}
                    disabled={submitting}
                    className="accent-red-600 flex-shrink-0"
                  />
                  <span className="text-sm font-medium text-slate-700">Autre</span>
                </label>
              </div>
            )}
            {touched && motifMissing && !loadingMotifs && (
              <p className="text-xs text-red-600 dark:text-red-400 mt-1.5" role="alert">
                Veuillez choisir un motif de rejet.
              </p>
            )}
          </div>

          {isOther && (
            <div>
              <label htmlFor="class-reject-comment" className="block text-xs font-semibold text-slate-600 mb-1.5">
                Commentaire <span className="text-red-500">*</span>
              </label>
              <textarea
                id="class-reject-comment"
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                onBlur={() => setTouched(true)}
                placeholder="Précisez le motif du rejet..."
                rows={3}
                maxLength={500}
                disabled={submitting}
                autoFocus
                aria-invalid={touched && commentMissing}
                className={`w-full px-3 py-2 text-sm border rounded-xl bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-red-400 focus:border-red-400 resize-none transition-all ${
                  touched && commentMissing ? "border-red-400" : "border-slate-200"
                }`}
              />
              {touched && commentMissing && (
                <p className="text-xs text-red-600 dark:text-red-400 mt-1" role="alert">
                  Le commentaire est obligatoire pour le motif « Autre ».
                </p>
              )}
            </div>
          )}

          {error && (
            <div
              className="flex items-start gap-2 p-3 rounded-xl border border-red-200 bg-red-50 text-red-700 dark:bg-red-900/20 dark:border-red-800 dark:text-red-300 text-sm"
              role="alert"
            >
              <FontAwesomeIcon icon={faCircleExclamation} className="mt-0.5 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}
        </div>

        <div className="px-5 py-3 border-t border-slate-100 flex items-center justify-end gap-2 bg-slate-50/50">
          <button
            type="button"
            onClick={onCancel}
            disabled={submitting}
            className="px-4 py-2 text-sm font-medium text-slate-600 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-colors disabled:opacity-50"
          >
            Annuler
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={submitting || loadingMotifs}
            className="flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg transition-all disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {submitting ? (
              <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            ) : (
              <FontAwesomeIcon icon={faXmark} style={{ fontSize: 14 }} />
            )}
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};

export default ClassRejectModal;
