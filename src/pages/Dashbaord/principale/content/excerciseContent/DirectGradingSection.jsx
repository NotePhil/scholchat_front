import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button, Input, Spin, message } from "antd";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faArrowsRotate,
  faChevronDown,
  faChevronUp,
  faCircleCheck,
  faCircleExclamation,
  faFloppyDisk,
  faMagnifyingGlass,
  faPenToSquare,
  faUser,
  faUsers,
} from "@fortawesome/free-solid-svg-icons";
import { participationExerciseService } from "../../../../../services/exerciseService";

/**
 * « Saisie directe des notes » d'un exercice programmé : l'évaluation a été faite sur papier, le professeur
 * saisit la note et l'appréciation de chaque élève, sans questions en ligne.
 *   GET /participations-exercises/exercise/{id}/notation-directe → un élève par ligne (etatSoumission null =
 *       ni copie en ligne ni note) ;
 *   PUT /participations-exercises/notation-directe {utilisateurId, exerciseProgrammerId, note, appreciation}
 *       → participation créée / mise à jour à l'état CORRIGE, élève notifié.
 * La note est enregistrée au format « obtenu/barème » (ex. 14.5/20), celui des corrections en ligne et des
 * moyennes (utils/scolarite markOn20).
 */

const DEFAULT_BAREME = 20;
const APPRECIATION_MAX = 255;

const toNumber = (value) => {
  const raw = String(value ?? "").trim().replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(raw)) return NaN;
  return parseFloat(raw);
};

const fmtNum = (n) => String(Math.round(n * 100) / 100);

/** "14.5/20" → { earned: 14.5, max: 20 } ; "15" → { earned: 15, max: null } ; non numérique → null. */
const parseNote = (note) => {
  if (note === null || note === undefined) return null;
  const [a, b] = String(note).split("/");
  const earned = toNumber(a);
  if (Number.isNaN(earned)) return null;
  const max = b !== undefined ? toNumber(b) : NaN;
  return { earned, max: Number.isNaN(max) || max <= 0 ? null : max };
};

const GRADED = ["CORRIGE", "VALIDE"];
const ONLINE_PENDING = ["SOUMIS", "EN_ATTENTE_CORRECTION"];

/** NOTE (noté) | COPIE (copie en ligne à corriger) | NON_NOTE. */
const rowState = (row) => {
  const etat = String(row?.etatSoumission || "").toUpperCase();
  if (GRADED.includes(etat)) return "NOTE";
  if (ONLINE_PENDING.includes(etat)) return "COPIE";
  return "NON_NOTE";
};

const STATE_META = {
  NOTE: {
    label: "Noté",
    className:
      "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-300 dark:border-emerald-800",
  },
  NON_NOTE: {
    label: "Non noté",
    className: "bg-gray-100 text-gray-600 border-gray-200 dark:bg-gray-700 dark:text-gray-300 dark:border-gray-600",
  },
  COPIE: {
    label: "Copie en ligne à corriger",
    className:
      "bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-900/30 dark:text-orange-300 dark:border-orange-800",
  },
};

const FILTERS = [
  { key: "ALL", label: "Tous" },
  { key: "NON_NOTE", label: "Non notés" },
  { key: "NOTE", label: "Notés" },
  { key: "COPIE", label: "Copies à corriger" },
];

const studentName = (row) =>
  `${row?.utilisateurPrenom || ""} ${row?.utilisateurNom || ""}`.trim() || "Élève";

const DirectGradingSection = ({
  exerciseProgrammerId,
  maxPoints = null,
  hasQuestions,
  collapsible = true,
  defaultOpen = false,
  onSaved,
  className = "",
}) => {
  const [open, setOpen] = useState(!collapsible || defaultOpen);
  const [grid, setGrid] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [bareme, setBareme] = useState(String(maxPoints > 0 ? maxPoints : DEFAULT_BAREME));
  const baremeTouchedRef = useRef(false);
  // Saisies en cours : { [utilisateurId]: { note?, appreciation? } } (absent = valeur enregistrée)
  const [edits, setEdits] = useState({});
  const [rowErrors, setRowErrors] = useState({});
  const [savingId, setSavingId] = useState(null);
  const [bulkSaving, setBulkSaving] = useState(false);
  const [filter, setFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const ridRef = useRef(0);

  // L'ouverture par défaut peut n'être connue qu'après chargement des questions (exercice sans question).
  useEffect(() => {
    if (defaultOpen) setOpen(true);
  }, [defaultOpen]);

  useEffect(() => {
    if (!baremeTouchedRef.current && maxPoints > 0) setBareme(String(maxPoints));
  }, [maxPoints]);

  const load = useCallback(async () => {
    if (!exerciseProgrammerId) return;
    const rid = ++ridRef.current;
    setLoading(true);
    setLoadError("");
    try {
      const data = await participationExerciseService.getGrilleNotationDirecte(exerciseProgrammerId);
      if (rid !== ridRef.current) return;
      const rows = Array.isArray(data) ? data.filter((r) => r?.utilisateurId) : [];
      setGrid(rows);
      setLoaded(true);
      // Sans barème de questions : reprendre celui des notes déjà saisies (ex. « 7/10 » → 10).
      if (!baremeTouchedRef.current && !(maxPoints > 0)) {
        const counts = {};
        rows.forEach((r) => {
          const max = parseNote(r.note)?.max;
          if (max) counts[max] = (counts[max] || 0) + 1;
        });
        const best = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
        if (best) setBareme(String(best[0]));
      }
    } catch (err) {
      if (rid !== ridRef.current) return;
      setLoadError(err?.message || "Impossible de charger la liste des élèves.");
    } finally {
      if (rid === ridRef.current) setLoading(false);
    }
  }, [exerciseProgrammerId, maxPoints]);

  // Chargement à la première ouverture (et quand l'exercice programmé change).
  useEffect(() => {
    setGrid([]);
    setLoaded(false);
    setEdits({});
    setRowErrors({});
    setLoadError("");
  }, [exerciseProgrammerId]);
  useEffect(() => {
    if (open && !loaded && !loading && !loadError) load();
  }, [open, loaded, loading, loadError, load]);

  const baremeNum = toNumber(bareme);
  const baremeInvalid = Number.isNaN(baremeNum) || baremeNum <= 0 || baremeNum > 1000;

  /** Valeur enregistrée d'une ligne, ramenée au barème courant. */
  const savedNoteValue = useCallback(
    (row) => {
      const parsed = parseNote(row.note);
      if (!parsed) return "";
      if (parsed.max && !baremeInvalid && parsed.max !== baremeNum) {
        return fmtNum((parsed.earned / parsed.max) * baremeNum);
      }
      return fmtNum(parsed.earned);
    },
    [baremeNum, baremeInvalid],
  );

  const draftOf = useCallback(
    (row) => {
      const edit = edits[row.utilisateurId] || {};
      return {
        note: edit.note !== undefined ? edit.note : savedNoteValue(row),
        appreciation: edit.appreciation !== undefined ? edit.appreciation : row.appreciation || "",
      };
    },
    [edits, savedNoteValue],
  );

  const isDirty = useCallback(
    (row) => {
      const edit = edits[row.utilisateurId];
      if (!edit) return false;
      const noteChanged = edit.note !== undefined && edit.note.trim() !== savedNoteValue(row);
      const appChanged =
        edit.appreciation !== undefined && edit.appreciation.trim() !== String(row.appreciation || "").trim();
      return noteChanged || appChanged;
    },
    [edits, savedNoteValue],
  );

  const validateNote = (value) => {
    const raw = String(value ?? "").trim();
    if (!raw) return "La note est obligatoire.";
    const n = toNumber(raw);
    if (Number.isNaN(n)) return "La note doit être un nombre (ex. 14 ou 14,5).";
    if (n < 0 || n > baremeNum) return `La note doit être comprise entre 0 et ${fmtNum(baremeNum)}.`;
    return null;
  };

  const setEdit = (uid, field, value) => {
    setEdits((prev) => ({ ...prev, [uid]: { ...prev[uid], [field]: value } }));
    setRowErrors((prev) => {
      if (!prev[uid]) return prev;
      const next = { ...prev };
      delete next[uid];
      return next;
    });
  };

  /** Enregistre une ligne ; renvoie true en cas de succès. */
  const saveRow = async (row, { silent = false } = {}) => {
    const uid = row.utilisateurId;
    if (baremeInvalid) {
      if (!silent) message.error("Indiquez un barème valide (note sur…).");
      return false;
    }
    const draft = draftOf(row);
    const error = validateNote(draft.note);
    if (error) {
      setRowErrors((prev) => ({ ...prev, [uid]: error }));
      return false;
    }
    const note = `${fmtNum(toNumber(draft.note))}/${fmtNum(baremeNum)}`;
    const appreciation = String(draft.appreciation || "").trim();
    setSavingId(uid);
    try {
      const dto = await participationExerciseService.noterDirectement({
        utilisateurId: uid,
        exerciseProgrammerId,
        note,
        appreciation,
      });
      const updated = {
        ...row,
        etatSoumission: "CORRIGE",
        note,
        appreciation: appreciation || null,
        ...(dto && typeof dto === "object" ? dto : {}),
        utilisateurNom: dto?.utilisateurNom ?? row.utilisateurNom,
        utilisateurPrenom: dto?.utilisateurPrenom ?? row.utilisateurPrenom,
      };
      setGrid((prev) => prev.map((r) => (r.utilisateurId === uid ? updated : r)));
      setEdits((prev) => {
        const next = { ...prev };
        delete next[uid];
        return next;
      });
      setRowErrors((prev) => {
        const next = { ...prev };
        delete next[uid];
        return next;
      });
      if (!silent) message.success(`Note enregistrée pour ${studentName(row)}.`);
      onSaved?.(updated);
      return true;
    } catch (err) {
      setRowErrors((prev) => ({
        ...prev,
        [uid]: err?.message || "Erreur lors de l'enregistrement de la note.",
      }));
      return false;
    } finally {
      setSavingId(null);
    }
  };

  const dirtyRows = useMemo(() => grid.filter((row) => isDirty(row)), [grid, isDirty]);

  const saveAll = async () => {
    if (bulkSaving || dirtyRows.length === 0) return;
    setBulkSaving(true);
    let ok = 0;
    let ko = 0;
    for (const row of dirtyRows) {
      // Séquentiel : une notification par élève côté serveur, et des erreurs attribuées à la bonne ligne.
      // eslint-disable-next-line no-await-in-loop
      const success = await saveRow(row, { silent: true });
      if (success) ok += 1;
      else ko += 1;
    }
    setBulkSaving(false);
    if (ok > 0) message.success(`${ok} note${ok > 1 ? "s" : ""} enregistrée${ok > 1 ? "s" : ""}.`);
    if (ko > 0)
      message.error(
        `${ko} note${ko > 1 ? "s n'ont" : " n'a"} pas pu être enregistrée${ko > 1 ? "s" : ""} : voir le détail sur chaque ligne.`,
      );
  };

  const counts = useMemo(() => {
    const c = { ALL: grid.length, NOTE: 0, NON_NOTE: 0, COPIE: 0 };
    grid.forEach((row) => {
      c[rowState(row)] += 1;
    });
    return c;
  }, [grid]);

  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();
    return grid.filter((row) => {
      if (filter !== "ALL" && rowState(row) !== filter) return false;
      if (!term) return true;
      return `${row.utilisateurPrenom || ""} ${row.utilisateurNom || ""} ${row.utilisateurNom || ""} ${row.utilisateurPrenom || ""}`
        .toLowerCase()
        .includes(term);
    });
  }, [grid, filter, search]);

  const busy = bulkSaving || savingId !== null;

  const header = (
    <div className="flex items-start gap-3 px-4 py-3 bg-indigo-50 dark:bg-indigo-900/20">
      <div className="w-9 h-9 rounded-lg bg-indigo-100 dark:bg-indigo-900/40 flex items-center justify-center flex-shrink-0">
        <FontAwesomeIcon icon={faPenToSquare} className="text-indigo-600 dark:text-indigo-300" style={{ fontSize: 16 }} />
      </div>
      <div className="min-w-0 flex-1 text-left">
        <div className="flex items-center gap-2 flex-wrap">
          <h3 className="m-0 text-sm font-bold text-gray-900">Saisie directe des notes</h3>
          {hasQuestions === false && (
            <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold border bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-900/30 dark:text-amber-300 dark:border-amber-800">
              Exercice sans question
            </span>
          )}
          {loaded && counts.ALL > 0 && (
            <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold border bg-white text-indigo-700 border-indigo-200 dark:bg-indigo-900/40 dark:text-indigo-200 dark:border-indigo-800">
              {counts.NOTE}/{counts.ALL} noté{counts.NOTE > 1 ? "s" : ""}
            </span>
          )}
        </div>
        <p className="m-0 mt-0.5 text-xs text-gray-600">
          Évaluation faite sur papier : saisissez la note et l'appréciation de chaque élève, sans questions en
          ligne
        </p>
      </div>
      {collapsible && (
        <FontAwesomeIcon
          icon={open ? faChevronUp : faChevronDown}
          className="text-gray-400 mt-1.5 flex-shrink-0"
          style={{ fontSize: 14 }}
        />
      )}
    </div>
  );

  return (
    <section
      className={`rounded-xl border border-indigo-200 dark:border-indigo-800 bg-white overflow-hidden ${className}`}
      aria-label="Saisie directe des notes"
    >
      {collapsible ? (
        <div
          role="button"
          tabIndex={0}
          onClick={() => setOpen((v) => !v)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              setOpen((v) => !v);
            }
          }}
          aria-expanded={open}
          className="cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
        >
          {header}
        </div>
      ) : (
        header
      )}

      {open && (
        <div className="border-t border-indigo-100 dark:border-indigo-900">
          {loading && !loaded ? (
            <div className="flex flex-col items-center justify-center py-10 gap-2">
              <Spin />
              <p className="m-0 text-xs text-gray-500">Chargement des élèves…</p>
            </div>
          ) : loadError ? (
            <div className="p-4">
              <div
                className="flex items-start gap-2 p-3 rounded-lg border border-red-200 bg-red-50 text-red-700 dark:bg-red-900/20 dark:border-red-800 dark:text-red-300 text-sm"
                role="alert"
              >
                <FontAwesomeIcon icon={faCircleExclamation} className="mt-0.5 flex-shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="m-0">{loadError}</p>
                  <Button size="small" className="mt-2" onClick={load} icon={<FontAwesomeIcon icon={faArrowsRotate} />}>
                    Réessayer
                  </Button>
                </div>
              </div>
            </div>
          ) : grid.length === 0 ? (
            <div className="text-center py-10 px-4">
              <FontAwesomeIcon icon={faUsers} className="text-gray-300" style={{ fontSize: 32 }} />
              <p className="m-0 mt-2 text-sm font-medium text-gray-600">Aucun élève à noter</p>
              <p className="m-0 mt-1 text-xs text-gray-400">
                Aucun élève n'est inscrit dans les classes de cet exercice programmé.
              </p>
            </div>
          ) : (
            <>
              {/* Barème + filtres */}
              <div className="px-4 py-3 flex flex-col gap-3 border-b border-gray-100">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  <label className="flex items-center gap-2 text-xs font-semibold text-gray-700 m-0">
                    Note sur
                    <Input
                      size="small"
                      inputMode="decimal"
                      value={bareme}
                      onChange={(e) => {
                        baremeTouchedRef.current = true;
                        setBareme(e.target.value);
                      }}
                      status={baremeInvalid ? "error" : undefined}
                      disabled={busy}
                      aria-label="Barème : note maximale"
                      style={{ width: 72 }}
                    />
                  </label>
                  {baremeInvalid ? (
                    <span className="text-xs text-red-600 dark:text-red-400" role="alert">
                      Indiquez un barème valide (nombre supérieur à 0).
                    </span>
                  ) : (
                    <span className="text-xs text-gray-500">
                      Les notes sont enregistrées sur {fmtNum(baremeNum)}
                      {hasQuestions && maxPoints > 0 ? " (total des points des questions par défaut)" : ""}.
                    </span>
                  )}
                  <div className="flex items-center gap-2 ml-auto">
                    <Button
                      size="small"
                      onClick={load}
                      disabled={busy}
                      loading={loading}
                      icon={<FontAwesomeIcon icon={faArrowsRotate} />}
                    >
                      Actualiser
                    </Button>
                    <Button
                      size="small"
                      type="primary"
                      onClick={saveAll}
                      disabled={dirtyRows.length === 0 || busy || baremeInvalid}
                      loading={bulkSaving}
                      icon={<FontAwesomeIcon icon={faFloppyDisk} />}
                    >
                      Tout enregistrer{dirtyRows.length > 0 ? ` (${dirtyRows.length})` : ""}
                    </Button>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {FILTERS.map((f) => (
                    <button
                      key={f.key}
                      type="button"
                      onClick={() => setFilter(f.key)}
                      aria-pressed={filter === f.key}
                      className={`px-2.5 py-1 rounded-full text-xs font-semibold border transition-colors ${
                        filter === f.key
                          ? "bg-indigo-600 text-white border-indigo-600"
                          : "bg-white text-gray-600 border-gray-200 hover:bg-gray-50"
                      }`}
                    >
                      {f.label} · {counts[f.key]}
                    </button>
                  ))}
                  {grid.length > 6 && (
                    <Input
                      size="small"
                      allowClear
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Rechercher un élève…"
                      prefix={<FontAwesomeIcon icon={faMagnifyingGlass} className="text-gray-400" />}
                      aria-label="Rechercher un élève"
                      style={{ width: 200, marginLeft: "auto" }}
                    />
                  )}
                </div>
              </div>

              {/* Élèves */}
              {visible.length === 0 ? (
                <p className="m-0 text-center text-sm text-gray-500 py-8">Aucun élève ne correspond à ce filtre.</p>
              ) : (
                <ul className="list-none m-0 p-0 divide-y divide-gray-100">
                  {visible.map((row) => {
                    const uid = row.utilisateurId;
                    const state = rowState(row);
                    const meta = STATE_META[state];
                    const draft = draftOf(row);
                    const dirty = isDirty(row);
                    const error = rowErrors[uid];
                    const saving = savingId === uid;
                    const name = studentName(row);
                    const upToDate = state === "NOTE" && !dirty;
                    return (
                      <li key={uid} className="px-4 py-3">
                        <div className="flex flex-col lg:flex-row lg:items-start gap-2 lg:gap-3">
                          <div className="flex items-center gap-2.5 min-w-0 lg:w-64 flex-shrink-0">
                            <div className="w-8 h-8 rounded-full bg-blue-50 dark:bg-blue-900/30 flex items-center justify-center flex-shrink-0">
                              <FontAwesomeIcon icon={faUser} className="text-blue-600 dark:text-blue-300" style={{ fontSize: 14 }} />
                            </div>
                            <div className="min-w-0">
                              <p className="m-0 text-sm font-semibold text-gray-900 truncate">{name}</p>
                              <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                                <span
                                  className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border ${meta.className}`}
                                >
                                  {meta.label}
                                </span>
                                {state === "NOTE" && row.note && (
                                  <span className="text-[11px] font-semibold text-gray-600">{row.note}</span>
                                )}
                              </div>
                            </div>
                          </div>
                          <div className="flex flex-1 flex-col sm:flex-row sm:items-start gap-2 min-w-0">
                            <Input
                              inputMode="decimal"
                              value={draft.note}
                              onChange={(e) => setEdit(uid, "note", e.target.value)}
                              onPressEnter={() => !busy && dirty && saveRow(row)}
                              placeholder="Note"
                              suffix={<span className="text-xs text-gray-400">/{baremeInvalid ? "?" : fmtNum(baremeNum)}</span>}
                              status={error ? "error" : undefined}
                              disabled={saving || bulkSaving}
                              aria-label={`Note de ${name}`}
                              aria-invalid={!!error}
                              className="sm:w-32 flex-shrink-0"
                            />
                            <Input
                              value={draft.appreciation}
                              onChange={(e) => setEdit(uid, "appreciation", e.target.value)}
                              onPressEnter={() => !busy && dirty && saveRow(row)}
                              placeholder="Appréciation (facultatif)"
                              maxLength={APPRECIATION_MAX}
                              disabled={saving || bulkSaving}
                              aria-label={`Appréciation de ${name}`}
                              className="flex-1 min-w-0"
                            />
                            <Button
                              type={dirty ? "primary" : "default"}
                              onClick={() => saveRow(row)}
                              loading={saving}
                              disabled={!dirty || (busy && !saving) || baremeInvalid}
                              icon={
                                <FontAwesomeIcon
                                  icon={upToDate ? faCircleCheck : faFloppyDisk}
                                  style={{ fontSize: 12 }}
                                />
                              }
                              className="flex-shrink-0"
                            >
                              {upToDate ? "Enregistré" : "Enregistrer"}
                            </Button>
                          </div>
                        </div>
                        {error && (
                          <p className="m-0 mt-1.5 lg:ml-[16.75rem] text-xs text-red-600 dark:text-red-400" role="alert">
                            <FontAwesomeIcon icon={faCircleExclamation} className="mr-1" />
                            {error}
                          </p>
                        )}
                        {!error && state === "COPIE" && (
                          <p className="m-0 mt-1.5 lg:ml-[16.75rem] text-xs text-orange-700 dark:text-orange-300">
                            Cet élève a rendu une copie en ligne : la note saisie ici devient sa note globale et
                            marque la copie comme corrigée.
                          </p>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
};

export default DirectGradingSection;
