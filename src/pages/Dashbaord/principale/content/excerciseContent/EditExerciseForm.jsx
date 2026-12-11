import React, { useState, useEffect } from "react";
import {
  Form,
  Input,
  Select,
  Button,
  Alert,
  Spin,
  Typography,
  message,
  Badge,
  Checkbox,
} from "antd";
import { matiereService } from "../../../../../services/MatiereService";
import {
  questionReponseService,
  exerciseService,
  exerciseProgrammerService,
} from "../../../../../services/exerciseService";
import { parseServerDate } from "../../../../../utils/dateUtils";
import QuestionBuilder from "./exerciseForm/QuestionBuilder";
import {
  NIVEAU_OPTIONS,
  emptyQuestion,
  validateQuestion,
  buildQuestionPayload,
} from "./exerciseForm/constants";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faArrowLeft,
  faBook,
  faCircleInfo,
  faEye,
  faFloppyDisk,
  faLock,
} from "@fortawesome/free-solid-svg-icons";
const { TextArea } = Input;
const { Option } = Select;
const { Text } = Typography;
const EditExerciseForm = ({
  exerciseId,
  onSubmit,
  onCancel,
  onError,
  onSuccess,
  onBackToDetails,
}) => {
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [matieres, setMatieres] = useState([]);
  const [loadingMatieres, setLoadingMatieres] = useState(false);
  const [originalMatiereIds, setOriginalMatiereIds] = useState([]);

  // Questions state — each item may have an `id` if it already exists in the backend
  const [questions, setQuestions] = useState([]);
  const [removedIds, setRemovedIds] = useState([]); // IDs of questions deleted by the user
  const [currentQuestion, setCurrentQuestion] = useState(emptyQuestion());
  const [editingIndex, setEditingIndex] = useState(null);
  // True while an attachment of the question being built is still uploading.
  const [filesUploading, setFilesUploading] = useState(false);
  // Active programmations for this base exercise (used to propose student update notifications)
  const [programmationsCount, setProgrammationsCount] = useState(0);
  const [activeProgrammationsCount, setActiveProgrammationsCount] = useState(0);
  const [notifierEleves, setNotifierEleves] = useState(true);

  // ── Load data ──────────────────────────────────────────────────────────────
  useEffect(() => {
    (async () => {
      setLoadingMatieres(true);
      try {
        setMatieres((await matiereService.getAllMatieres()) || []);
      } catch {
        message.warning("Impossible de charger les matières");
      } finally {
        setLoadingMatieres(false);
      }
    })();
    if (exerciseId) loadExercise();
  }, [exerciseId]);
  const loadExercise = async () => {
    setLoading(true);
    try {
      const [exo, qs, progs] = await Promise.all([
        exerciseService.getExerciseById(exerciseId),
        questionReponseService.getQuestionsByExercise(exerciseId),
        exerciseProgrammerService
          .getExercisesProgrammesParExerciseId(exerciseId)
          .catch(() => []),
      ]);
      const progList = Array.isArray(progs) ? progs : [];
      const now = Date.now();
      const actives = progList.filter((p) => {
        if (p.etat === "INACTIF") return false;
        const end = parseServerDate(p.dateFinExoEffectif);
        return !end || end.getTime() > now;
      });
      setProgrammationsCount(progList.length);
      setActiveProgrammationsCount(actives.length);
      setNotifierEleves(actives.length > 0);
      const matiereIds = (exo.matieres || []).map((m) => m.id);
      setOriginalMatiereIds(matiereIds);
      form.setFieldsValue({
        nom: exo.nom || "",
        description: exo.description || "",
        niveau: exo.niveau || "",
        restriction: exo.restriction || "PRIVE",
        matiereIds,
      });
      setQuestions(
        (qs || []).map((q) => ({
          ...q,
          choixReponses: q.choixReponses
            ? [...q.choixReponses].sort(
                (a, b) => a.ordreAffichage - b.ordreAffichage,
              )
            : [],
          reponse: q.reponse || "",
        })),
      );
    } catch {
      setError("Erreur lors du chargement de l'exercice");
    } finally {
      setLoading(false);
    }
  };

  // ── Question actions ───────────────────────────────────────────────────────
  const handleAddQuestion = () => {
    if (!validateQuestion(currentQuestion, message)) return;
    if (editingIndex !== null) {
      const updated = [...questions];
      updated[editingIndex] = {
        ...currentQuestion,
      };
      setQuestions(updated);
      setEditingIndex(null);
    } else {
      setQuestions((prev) => [
        ...prev,
        {
          ...currentQuestion,
        },
      ]);
    }
    setCurrentQuestion(emptyQuestion(currentQuestion.typeQuestion));
    message.success(
      editingIndex !== null ? "Question mise à jour" : "Question ajoutée",
    );
  };
  const handleEditQuestion = (index) => {
    setCurrentQuestion({
      ...questions[index],
    });
    setEditingIndex(index);
  };
  const handleRemoveQuestion = (index) => {
    const q = questions[index];
    if (q.id) setRemovedIds((prev) => [...prev, q.id]);
    setQuestions((prev) => prev.filter((_, i) => i !== index));
    if (editingIndex === index) {
      setCurrentQuestion(emptyQuestion());
      setEditingIndex(null);
    }
  };
  const handleCancelEdit = () => {
    setCurrentQuestion(emptyQuestion(currentQuestion.typeQuestion));
    setEditingIndex(null);
  };

  // ── Submit ─────────────────────────────────────────────────────────────────
  const handleSubmit = async (values) => {
    if (filesUploading) {
      message.warning("Envoi des fichiers en cours…");
      return;
    }

    // If the teacher typed a question in the builder and clicked "Enregistrer" without
    // clicking "Ajouter la question" first, validate and include it automatically so nothing is lost.
    let finalQuestions = [...questions];
    const hasDraftQuestion = Boolean(currentQuestion?.intitule?.trim());
    if (hasDraftQuestion) {
      if (!validateQuestion(currentQuestion, message)) return;
      if (editingIndex !== null) {
        finalQuestions[editingIndex] = { ...currentQuestion };
      } else {
        finalQuestions.push({ ...currentQuestion });
      }
      setQuestions(finalQuestions);
      setCurrentQuestion(emptyQuestion(currentQuestion.typeQuestion));
      setEditingIndex(null);
    }

    setSaving(true);
    setError("");
    try {
      const questionPayloads = finalQuestions.map((q) => ({
        ...(q.id ? { id: q.id } : {}),
        ...buildQuestionPayload(q),
      }));

      await exerciseService.updateExerciseComplet(exerciseId, {
        nom: values.nom,
        description: values.description,
        niveau: values.niveau,
        restriction: values.restriction || "PRIVE",
        matiereIds: values.matiereIds || [],
        questions: questionPayloads,
        notifierEleves: activeProgrammationsCount > 0 && notifierEleves,
      });

      const okMsg =
        activeProgrammationsCount > 0 && notifierEleves
          ? "Exercice mis à jour. Les élèves n'ayant pas encore soumis ont été notifiés pour actualiser l'exercice."
          : "Exercice mis à jour avec succès (les programmations existantes restent préservées).";
      message.success(okMsg);
      onSuccess?.(okMsg);
      // Let parent refresh the exercise list without double PUT
      if (onBackToDetails) onBackToDetails(exerciseId);
      else onCancel();
    } catch (err) {
      const msg = err.message || "Erreur lors de la mise à jour";
      setError(msg);
      onError?.(msg);
    } finally {
      setSaving(false);
    }
  };

  // ── Loading state ──────────────────────────────────────────────────────────
  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-96">
        <Spin size="large" />
        <Text className="mt-3 text-gray-500 text-sm">
          Chargement de l'exercice...
        </Text>
      </div>
    );
  }
  return (
    <div className="full-bleed-page">
      <div className="w-full px-3 sm:px-6 py-3 sm:py-4">
        {/* Header */}
        <div
          className="flex items-center gap-3 mb-6 px-6 py-5 rounded-2xl"
          style={{
            background: "var(--gradient-hero)",
          }}
        >
          <button
            aria-label="Retour"
            type="button"
            onClick={onCancel}
            style={{
              width: 38,
              height: 38,
              borderRadius: 10,
              background: "rgba(255,255,255,0.15)",
              color: "#fff",
              border: "none",
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
            }}
          >
            <FontAwesomeIcon
              icon={faArrowLeft}
              style={{
                fontSize: 16,
              }}
            />
          </button>
          <div
            style={{
              width: 40,
              height: 40,
              borderRadius: 10,
              background: "rgba(255,255,255,0.15)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
            }}
          >
            <FontAwesomeIcon
              icon={faBook}
              style={{
                fontSize: 20,
                color: "#fff",
              }}
            />
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-white font-bold text-xl leading-tight">
              Modifier l'exercice
            </div>
            <div className="text-blue-100 text-sm opacity-90">
              Modifiez les informations et les questions
            </div>
          </div>
          <Badge
            count={`${questions.length} Q`}
            style={{
              background: "rgba(255,255,255,0.2)",
              color: "#fff",
              fontWeight: 600,
              fontSize: 12,
            }}
          />
        </div>

        {error && (
          <Alert
            message={error}
            type="error"
            showIcon
            closable
            onClose={() => setError("")}
            className="mb-4"
            style={{
              borderRadius: 10,
            }}
          />
        )}

        <Form
          form={form}
          layout="vertical"
          onFinish={handleSubmit}
          scrollToFirstError
        >
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 mb-5">
            {/* ── Left: Informations ── */}
            <div
              className="rounded-xl border bg-white p-5"
              style={{
                borderColor: "#e4eaf4",
              }}
            >
              <div
                className="flex items-center gap-2.5 mb-5 pb-3 border-b"
                style={{
                  borderColor: "#f0f4fb",
                }}
              >
                <div
                  className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0"
                  style={{
                    background: "#dbeafe",
                  }}
                >
                  <FontAwesomeIcon
                    icon={faCircleInfo}
                    style={{
                      color: "#2d6a9f",
                      fontSize: 15,
                    }}
                  />
                </div>
                <div>
                  <div className="font-semibold text-gray-800 text-sm">
                    Informations générales
                  </div>
                  <div className="text-xs text-gray-400">
                    Titre, niveau et visibilité
                  </div>
                </div>
              </div>

              <Form.Item
                name="nom"
                label="Titre de l'exercice"
                rules={[
                  {
                    required: true,
                    message: "Le titre est requis",
                  },
                  {
                    min: 3,
                  },
                  {
                    max: 200,
                  },
                ]}
              >
                <Input
                  placeholder="Ex : Équations du 2ᵉ degré"
                  maxLength={200}
                  showCount
                  style={{
                    borderRadius: 8,
                  }}
                />
              </Form.Item>

              <div className="grid grid-cols-2 gap-3">
                <Form.Item
                  name="niveau"
                  label="Niveau"
                  rules={[
                    {
                      required: true,
                      message: "Requis",
                    },
                  ]}
                >
                  <Select
                    placeholder="Sélectionner"
                    style={{
                      width: "100%",
                    }}
                  >
                    {NIVEAU_OPTIONS.map((n) => (
                      <Option key={n.value} value={n.value}>
                        {n.label}
                      </Option>
                    ))}
                  </Select>
                </Form.Item>
                <Form.Item
                  name="restriction"
                  label="Visibilité"
                  rules={[
                    {
                      required: true,
                    },
                  ]}
                >
                  <Select
                    style={{
                      width: "100%",
                    }}
                  >
                    <Option value="PUBLIC">
                      <FontAwesomeIcon icon={faEye} className="mr-1" />
                      Public
                    </Option>
                    <Option value="PRIVE">
                      <FontAwesomeIcon icon={faLock} className="mr-1" />
                      Privé
                    </Option>
                  </Select>
                </Form.Item>
              </div>

              <Form.Item name="matiereIds" label="Matières associées">
                <Select
                  mode="multiple"
                  placeholder="Sélectionner les matières"
                  loading={loadingMatieres}
                  allowClear
                  showSearch
                  optionFilterProp="children"
                  notFoundContent={
                    loadingMatieres ? <Spin size="small" /> : "Aucune matière"
                  }
                >
                  {matieres.map((m) => (
                    <Option key={m.id} value={m.id}>
                      {m.nom}
                    </Option>
                  ))}
                </Select>
              </Form.Item>

              <Form.Item
                name="description"
                label="Description"
                rules={[
                  {
                    required: true,
                    message: "La description est requise",
                  },
                  {
                    min: 10,
                  },
                  {
                    max: 1000,
                  },
                ]}
                style={{
                  marginBottom: 0,
                }}
              >
                <TextArea
                  rows={6}
                  placeholder="Objectifs pédagogiques, consignes..."
                  showCount
                  maxLength={1000}
                  style={{
                    borderRadius: 8,
                    resize: "none",
                  }}
                />
              </Form.Item>
            </div>

            {/* ── Right: Questions ── */}
            <div
              className="rounded-xl border bg-white p-5"
              style={{
                borderColor: "#e4eaf4",
              }}
            >
              <div
                className="flex items-center gap-2.5 mb-5 pb-3 border-b"
                style={{
                  borderColor: "#f0f4fb",
                }}
              >
                <div
                  className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0"
                  style={{
                    background: "#ede9fe",
                  }}
                >
                  <span
                    style={{
                      color: "#6d28d9",
                      fontSize: 15,
                      fontWeight: 700,
                    }}
                  >
                    Q
                  </span>
                </div>
                <div>
                  <div className="font-semibold text-gray-800 text-sm">
                    Questions
                    {questions.length > 0 && (
                      <span
                        className="ml-2 px-2 py-0.5 rounded-full text-xs font-bold"
                        style={{
                          background: "#ede9fe",
                          color: "#6d28d9",
                        }}
                      >
                        {questions.length}
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-gray-400">
                    Modifiez, ajoutez ou supprimez des questions
                  </div>
                </div>
              </div>

              <QuestionBuilder
                questions={questions}
                currentQuestion={currentQuestion}
                editingIndex={editingIndex}
                onChange={setCurrentQuestion}
                onAdd={handleAddQuestion}
                onEdit={handleEditQuestion}
                onRemove={handleRemoveQuestion}
                onCancelEdit={handleCancelEdit}
                onUploadingChange={setFilesUploading}
              />
            </div>
          </div>

          {/* Existing programmations protection + optional student update notification */}
          {programmationsCount > 0 && (
            <div className="rounded-xl px-5 py-3.5 mb-5 border border-blue-200 bg-blue-50 text-blue-900 dark:bg-blue-900/20 dark:border-blue-800 dark:text-blue-100">
              <div className="flex items-start gap-2.5">
                <FontAwesomeIcon
                  icon={faCircleInfo}
                  className="mt-0.5 flex-shrink-0 text-blue-600 dark:text-blue-300"
                  style={{ fontSize: 15 }}
                />
                <div className="flex-1 text-xs space-y-2">
                  <p className="m-0">
                    <strong>
                      Cet exercice est déjà programmé ({programmationsCount}{" "}
                      programmation{programmationsCount > 1 ? "s" : ""}).
                    </strong>{" "}
                    Vos modifications (y compris l'ajout ou la modification de
                    questions) s'appliquent aux nouvelles programmations sans
                    jamais modifier les copies déjà rendues par les élèves.
                  </p>
                  {activeProgrammationsCount > 0 && (
                    <Checkbox
                      checked={notifierEleves}
                      onChange={(e) => setNotifierEleves(e.target.checked)}
                    >
                      <span className="text-xs text-blue-900 dark:text-blue-100 font-medium">
                        Notifier les élèves n'ayant pas encore soumis (
                        {activeProgrammationsCount} programmation
                        {activeProgrammationsCount > 1 ? "s" : ""} en cours) pour
                        qu'ils puissent cliquer sur « Accepter et actualiser »
                      </span>
                    </Checkbox>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* No question yet: paper evaluation, marks entered directly after programming */}
          {questions.length === 0 && (
            <div className="rounded-xl px-5 py-3 mb-5 flex items-start gap-2 border border-amber-200 bg-amber-50 text-amber-800 dark:bg-amber-900/20 dark:border-amber-800 dark:text-amber-200">
              <FontAwesomeIcon
                icon={faCircleInfo}
                className="mt-0.5 flex-shrink-0"
                style={{
                  fontSize: 14,
                }}
              />
              <span className="text-xs">
                <strong>Sans question : évaluation sur papier, notes saisies directement.</strong>{" "}
                Vous pouvez enregistrer l'exercice tel quel, le programmer pour vos classes, puis
                renseigner la note et l'appréciation de chaque élève dans{" "}
                <strong>Corrections › Saisie directe des notes</strong>.
              </span>
            </div>
          )}

          {/* Action bar */}
          <div
            className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-3 px-5 py-4 rounded-xl"
            style={{
              background: "#f8faff",
              border: "1px solid #e4eaf4",
            }}
          >
            <Text className="text-xs text-gray-400 sm:mr-auto hidden sm:block">
              {questions.length} question{questions.length !== 1 ? "s" : ""}
              {removedIds.length > 0 && ` · ${removedIds.length} à supprimer`}
            </Text>
            <Button
              onClick={onCancel}
              disabled={saving}
              size="large"
              className="w-full sm:w-auto"
              style={{
                borderRadius: 10,
                minWidth: 120,
              }}
            >
              Annuler
            </Button>
            <Button
              type="primary"
              htmlType="submit"
              loading={saving}
              disabled={filesUploading}
              data-testid="exercise-save-btn"
              icon={<FontAwesomeIcon icon={faFloppyDisk} />}
              size="large"
              className="w-full sm:w-auto"
              style={{
                borderRadius: 10,
                minWidth: 180,
                background: "#1a3a5c",
                borderColor: "#1a3a5c",
                fontWeight: 600,
                ...(filesUploading && { opacity: 0.6, color: "#fff" }),
              }}
            >
              {filesUploading ? (
                <span>Envoi des fichiers en cours…</span>
              ) : (
                <>
                  <span className="sm:hidden">Enregistrer</span>
                  <span className="hidden sm:inline">
                    Enregistrer les modifications
                  </span>
                </>
              )}
            </Button>
          </div>
        </Form>
      </div>
    </div>
  );
};
export default EditExerciseForm;
