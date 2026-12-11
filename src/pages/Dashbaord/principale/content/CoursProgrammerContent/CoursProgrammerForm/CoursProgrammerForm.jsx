import React, { useState, useEffect, useRef } from "react";
import { useForm } from "react-hook-form";
import { yupResolver } from "@hookform/resolvers/yup";
import * as yup from "yup";
import MultiSelectDropdown from "./MultiSelectDropdown";
import AccederService from "../../../../../../services/accederService";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faArrowLeft,
  faBookOpen,
  faCalendarDays,
  faCircleExclamation,
  faClock,
  faFileLines,
  faHashtag,
  faCirclePlay,
  faLocationDot,
  faPlus,
  faUserGroup,
  faXmark,
} from "@fortawesome/free-solid-svg-icons";
import { asIconComponent } from "../../../../../../utils/faIconAdapter";
import { toLocalInputValue, toServerDateTime } from "../../../../../../utils/dateUtils";
const Activity = asIconComponent(faCirclePlay);
const BookOpen = asIconComponent(faBookOpen);
const Calendar = asIconComponent(faCalendarDays);
const X = asIconComponent(faXmark);
const schedulingSchema = yup.object().shape({
  coursId: yup.string().required("Le cours est obligatoire"),
  classeId: yup.string().required("La classe est obligatoire"),
  dateCoursPrevue: yup.string().required("La date prevue est obligatoire"),
  // Note: Date validation will be handled in the form submit logic
  dateDebutEffectif: yup
    .string()
    .nullable()
    .optional()
    .test(
      "both-or-neither",
      "Si vous fournissez une date de début, vous devez aussi fournir une date de fin",
      function (value) {
        const { dateFinEffectif } = this.parent;
        if (value && !dateFinEffectif) return false;
        return true;
      },
    )
    .test(
      "after-planned",
      "La date de début ne peut pas être avant la date prévue",
      function (value) {
        const { dateCoursPrevue } = this.parent;
        if (!value || !dateCoursPrevue) return true;
        return new Date(value) >= new Date(dateCoursPrevue);
      },
    ),
  dateFinEffectif: yup
    .string()
    .nullable()
    .optional()
    .test(
      "both-or-neither",
      "Si vous fournissez une date de fin, vous devez aussi fournir une date de début",
      function (value) {
        const { dateDebutEffectif } = this.parent;
        if (value && !dateDebutEffectif) return false;
        return true;
      },
    )
    .test(
      "after-start",
      "La date de fin ne peut pas être avant la date de début",
      function (value) {
        const { dateDebutEffectif } = this.parent;
        if (!value || !dateDebutEffectif) return true;
        return new Date(value) >= new Date(dateDebutEffectif);
      },
    ),
  lieu: yup.string().required("Le lieu est obligatoire"),
  description: yup.string().nullable(),
  capaciteMax: yup
    .number()
    .nullable()
    .transform((value, originalValue) => {
      return originalValue === "" ? null : value;
    })
    .positive("La capacité doit être positive")
    .integer("La capacité doit être un nombre entier"),
  // Allow empty participants array - participants are optional
  participantsIds: yup.array().of(yup.string()).nullable().optional(),
  etatCoursProgramme: yup.string().required("L'état est obligatoire"),
});
const CoursProgrammerForm = ({
  isOpen,
  inline = false,
  onClose,
  onSubmit,
  modalMode = "create",
  isReprogramme = false,
  selectedScheduledCourse,
  courses = [],
  classes = [],
  loading = false,
}) => {
  const [selectedParticipants, setSelectedParticipants] = useState([]);
  const [classParticipants, setClassParticipants] = useState([]);
  const [loadingParticipants, setLoadingParticipants] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const keepParticipantsRef = useRef(false);
  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    clearErrors,
    formState: { errors },
  } = useForm({
    resolver: yupResolver(schedulingSchema),
    defaultValues: {
      participantsIds: [],
      etatCoursProgramme: "PLANIFIE",
      classeId: "",
      capaciteMax: "",
      description: "",
      dateDebutEffectif: "",
      dateFinEffectif: "",
    },
  });
  const watchedParticipants = watch("participantsIds");
  const watchedClassId = watch("classeId");
  const watchedEtat = watch("etatCoursProgramme");
  const watchedDatePrevue = watch("dateCoursPrevue");
  const watchedDateDebut = watch("dateDebutEffectif");

  // Update selected participants when form value changes
  useEffect(() => {
    if (Array.isArray(watchedParticipants)) {
      setSelectedParticipants(watchedParticipants);
    }
  }, [watchedParticipants]);

  // Fetch class participants when class changes - FIXED
  useEffect(() => {
    const fetchClassParticipants = async (classeId) => {
      if (!classeId) {
        setClassParticipants([]);
        setSelectedParticipants([]);
        setValue("participantsIds", []);
        return;
      }
      try {
        setLoadingParticipants(true);
        console.log("Fetching participants for class:", classeId);
        const participants =
          await AccederService.obtenirUtilisateursAvecAcces(classeId);
        console.log("Raw participants data:", participants);

        // Format users properly for the dropdown - only actual students can be
        // course participants (users with class access also include the
        // professor/gestionnaire who created the class, and parents).
        const approvedUsers = participants
          .filter((user) => {
            const userType = (
              user.typeUtilisateur ||
              user.type ||
              user.role ||
              ""
            ).toUpperCase();
            return (
              userType === "ELEVE" ||
              userType === "ÉLÈVE" ||
              userType === "STUDENT"
            );
          })
          .map((user) => {
            // Get the full name in a professional format
            const firstName = user.prenom || "";
            const lastName = user.nom || "";
            const fullName = `${firstName} ${lastName}`.trim();

            // Fallback to email or ID if no name is available
            const displayName = fullName || user.email || `User ${user.id}`;
            return {
              id: user.id,
              name: displayName,
              email: user.email || "",
              type: user.type || "MEMBER",
              // Keep original data for reference
              originalData: user,
            };
          })
          // Sort participants alphabetically by name for better UX
          .sort((a, b) => a.name.localeCompare(b.name));
        console.log("Processed participants:", approvedUsers);
        setClassParticipants(approvedUsers);

        // Preserve saved participants on initial edit load; clear when user switches class.
        if (keepParticipantsRef.current) {
          keepParticipantsRef.current = false;
        } else {
          setSelectedParticipants([]);
          setValue("participantsIds", []);
        }
      } catch (error) {
        console.error("Error fetching class participants:", error);
        setClassParticipants([]);
        setSubmitError(
          "Erreur lors du chargement des participants de la classe",
        );
      } finally {
        setLoadingParticipants(false);
      }
    };
    if (watchedClassId) {
      fetchClassParticipants(watchedClassId);
    } else {
      setClassParticipants([]);
      setSelectedParticipants([]);
      setValue("participantsIds", []);
    }
  }, [watchedClassId, setValue]);

  // Initialize form when modal opens
  useEffect(() => {
    if (isOpen) {
      setSubmitError("");
      if (selectedScheduledCourse) {
        const formatDateForInput = toLocalInputValue;
        const savedParticipants = isReprogramme
          ? []
          : selectedScheduledCourse.participantsIds || [];
        keepParticipantsRef.current = savedParticipants.length > 0;
        const initialValues = {
          coursId:
            selectedScheduledCourse.coursId ||
            selectedScheduledCourse.cours?.id ||
            "",
          classeId:
            selectedScheduledCourse.classeId ||
            (selectedScheduledCourse.classesIds &&
              selectedScheduledCourse.classesIds[0]) ||
            "",
          // For reprogramming, clear date fields so the user picks a new date
          dateCoursPrevue: isReprogramme
            ? ""
            : formatDateForInput(selectedScheduledCourse.dateCoursPrevue),
          dateDebutEffectif: isReprogramme
            ? ""
            : formatDateForInput(selectedScheduledCourse.dateDebutEffectif),
          dateFinEffectif: isReprogramme
            ? ""
            : formatDateForInput(selectedScheduledCourse.dateFinEffectif),
          lieu: selectedScheduledCourse.lieu || "",
          description: isReprogramme
            ? selectedScheduledCourse.description?.includes("Annulé:")
              ? ""
              : selectedScheduledCourse.description || ""
            : selectedScheduledCourse.description || "",
          capaciteMax: selectedScheduledCourse.capaciteMax?.toString() || "",
          participantsIds: savedParticipants,
          etatCoursProgramme: isReprogramme
            ? "PLANIFIE"
            : selectedScheduledCourse.etatCoursProgramme || "PLANIFIE",
        };
        reset(initialValues);
        setSelectedParticipants(initialValues.participantsIds);
      } else {
        resetForm();
      }
    }
  }, [isOpen, modalMode, selectedScheduledCourse, reset]);
  const resetForm = () => {
    reset({
      coursId: "",
      classeId: "",
      dateCoursPrevue: "",
      dateDebutEffectif: "",
      dateFinEffectif: "",
      lieu: "",
      description: "",
      capaciteMax: "",
      participantsIds: [],
      etatCoursProgramme: "PLANIFIE",
    });
    setSelectedParticipants([]);
    setClassParticipants([]);
    setSubmitError("");
  };
  const handleSelectAllParticipants = () => {
    if (selectedParticipants.length === classParticipants.length) {
      handleParticipantChange([]);
    } else {
      handleParticipantChange(classParticipants.map((user) => user.id));
    }
  };

  // FIXED: Handle participant change properly
  const handleParticipantChange = (newSelectedIds) => {
    console.log("Participant selection changed:", {
      previous: selectedParticipants,
      new: newSelectedIds,
      classParticipants: classParticipants.length,
    });
    setSelectedParticipants(newSelectedIds);
    setValue("participantsIds", newSelectedIds, {
      shouldValidate: true,
    });
  };
  const getCurrentDateTime = () => toLocalInputValue(new Date());
  const getMinDateDebutEffectif = () => {
    if (watchedDatePrevue) {
      return watchedDatePrevue;
    }
    return getCurrentDateTime();
  };
  const getMinDateFinEffectif = () => {
    if (watchedDateDebut) {
      return watchedDateDebut;
    }
    return getCurrentDateTime();
  };
  const handleFormSubmit = async (data) => {
    try {
      setSubmitError("");

      // Validate required fields
      if (!data.coursId) {
        setSubmitError("Veuillez sélectionner un cours");
        return;
      }
      if (!data.classeId) {
        setSubmitError("Veuillez sélectionner une classe");
        return;
      }
      if (!data.dateCoursPrevue) {
        setSubmitError("Veuillez définir une date prévue");
        return;
      }
      if (!data.lieu?.trim()) {
        setSubmitError("Veuillez définir un lieu");
        return;
      }

      // Validate date is not in the past for new courses
      if (modalMode === "create") {
        const selectedDate = new Date(data.dateCoursPrevue);
        const now = new Date();
        now.setMinutes(now.getMinutes() - 5); // 5 min buffer
        if (selectedDate <= now) {
          setSubmitError("La date ne peut pas être dans le passé");
          return;
        }
      }
      const formatDate = (dateString) => toServerDateTime(dateString) || null;
      const calculateEndDate = (startDate, hoursToAdd = 2) => {
        if (!startDate) return null;
        const date = new Date(startDate);
        date.setHours(date.getHours() + hoursToAdd);
        return date.toISOString();
      };
      const isPlanifie = data.etatCoursProgramme === "PLANIFIE";
      const scheduleData = {
        coursId: data.coursId,
        professeurId: localStorage.getItem("userId") || "",
        dateCoursPrevue: formatDate(data.dateCoursPrevue),
        dateDebutEffectif: isPlanifie
          ? null
          : formatDate(data.dateDebutEffectif) || null,
        dateFinEffectif: isPlanifie
          ? null
          : formatDate(data.dateFinEffectif) || null,
        lieu: data.lieu.trim(),
        description: data.description?.trim() || null,
        etatCoursProgramme: data.etatCoursProgramme,
        classesIds: data.classeId ? [data.classeId] : [],
        // Filter and validate participant IDs
        participantsIds: selectedParticipants
          .filter((id) => id && typeof id === "string" && id.trim())
          .map((id) => id.trim()),
      };
      console.log("Submitting schedule data:", {
        ...scheduleData,
        participantCount: scheduleData.participantsIds.length,
        participantIds: scheduleData.participantsIds,
      });
      await onSubmit(scheduleData);
    } catch (error) {
      console.error("Error submitting form:", error);
      setSubmitError(
        error.message || "Une erreur est survenue lors de l'enregistrement",
      );
    }
  };
  const handleClose = () => {
    resetForm();
    onClose();
  };
  const shouldDisableDateDebutEffectif = watchedEtat === "PLANIFIE";
  const shouldDisableDateFinEffectif = watchedEtat !== "TERMINE";
  const getStatusDisplay = (status) => {
    const statusMap = {
      PLANIFIE: {
        icon: Calendar,
        text: "Planifié",
        color: "text-blue-600",
      },
      EN_COURS: {
        icon: Activity,
        text: "En cours",
        color: "text-green-600",
      },
      TERMINE: {
        icon: BookOpen,
        text: "Terminé",
        color: "text-gray-600",
      },
      ANNULE: {
        icon: X,
        text: "Annulé",
        color: "text-red-600",
      },
    };
    return statusMap[status] || statusMap.PLANIFIE;
  };
  if (!isOpen) return null;
  const formTitle = isReprogramme
    ? "Reprogrammer le Cours"
    : modalMode === "create"
      ? "Programmer un Cours"
      : "Modifier la Programmation";
  const formTitleShort = isReprogramme
    ? "Reprogrammer"
    : modalMode === "create"
      ? "Programmer"
      : "Modifier";

  const wrapperClass = inline
    ? "w-full px-2 sm:px-4 py-3"
    : "fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-[9999] p-3 sm:p-4";
  const cardClass = inline
    ? "bg-white rounded-xl shadow border border-slate-100 w-full max-w-3xl mx-auto flex flex-col overflow-hidden"
    : "bg-white rounded-2xl shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col relative";

  return (
    <div className={wrapperClass}>
      {inline && (
        <div className="bg-white rounded-xl shadow overflow-hidden mb-4 max-w-3xl mx-auto">
          <div className="relative bg-gradient-to-r from-indigo-600 to-purple-600 px-4 py-3 flex items-center gap-3">
            <div
              className="absolute inset-0 opacity-10 pointer-events-none"
              style={{
                backgroundImage:
                  "radial-gradient(circle at 20% 50%, white 1px, transparent 1px)",
                backgroundSize: "30px 30px",
              }}
            />
            <button
              type="button"
              onClick={handleClose}
              className="relative flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/20 hover:bg-white/30 text-white text-sm font-medium transition-colors flex-shrink-0"
            >
              <FontAwesomeIcon icon={faArrowLeft} style={{ fontSize: 14 }} />
              Retour
            </button>
            <div className="relative flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 bg-white/20 rounded-lg flex items-center justify-center flex-shrink-0">
                <FontAwesomeIcon
                  icon={faCalendarDays}
                  className="text-white"
                  style={{ fontSize: 17 }}
                />
              </div>
              <div className="min-w-0">
                <h1 className="text-base font-bold text-white leading-tight truncate">
                  {formTitle}
                </h1>
                <p className="text-indigo-100 text-xs truncate">
                  Planifiez une session de cours pour votre classe
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
      <div className={cardClass}>
        {/* Header */}
        <div
          className={
            inline
              ? "px-4 sm:px-6 py-3.5 border-b border-slate-100 flex-shrink-0 bg-white"
              : "p-4 sm:p-6 border-b border-slate-200 flex-shrink-0 sticky top-0 bg-white rounded-t-2xl z-10"
          }
        >
          <div className="flex items-center justify-between">
            <h2
              className={
                inline
                  ? "text-sm sm:text-base font-semibold text-slate-800 flex items-center"
                  : "text-xl sm:text-2xl font-bold text-slate-900 flex items-center"
              }
            >
              <FontAwesomeIcon
                icon={faCalendarDays}
                className="mr-2 sm:mr-3 text-indigo-600"
                style={{
                  fontSize: inline ? 16 : 24,
                }}
              />
              <span className="hidden sm:inline">
                {inline ? "Détails de la programmation" : formTitle}
              </span>
              <span className="sm:hidden">
                {inline ? "Détails" : formTitleShort}
              </span>
            </h2>
            {!inline && (
              <button
                type="button"
                aria-label="Fermer"
                onClick={handleClose}
                className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
              >
                <FontAwesomeIcon
                  icon={faXmark}
                  style={{
                    fontSize: 20,
                  }}
                />
              </button>
            )}
          </div>

          {submitError && (
            <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded-lg flex items-start text-red-700">
              <FontAwesomeIcon
                icon={faCircleExclamation}
                className="mr-2 flex-shrink-0 mt-0.5"
                style={{
                  fontSize: 16,
                }}
              />
              <span className="text-sm">{submitError}</span>
            </div>
          )}
        </div>

        {/* FIXED: Scrollable Form Content with proper spacing */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          <form
            id="course-form"
            onSubmit={handleSubmit(handleFormSubmit)}
            className="space-y-4 sm:space-y-6"
          >
            {/* Course and State Selection */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
              <div>
                <label
                  htmlFor="coursId"
                  className="block text-sm font-semibold text-slate-700 mb-2 flex items-center"
                >
                  <FontAwesomeIcon
                    icon={faBookOpen}
                    className="mr-2 text-indigo-600"
                    style={{
                      fontSize: 16,
                    }}
                  />
                  Cours *
                </label>
                <select
                  id="coursId"
                  {...register("coursId")}
                  className={`w-full px-4 py-3 border rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all duration-200 bg-white ${errors.coursId ? "border-red-300 bg-red-50" : "border-slate-200"}`}
                  disabled={modalMode === "edit" || isReprogramme}
                >
                  <option value="">Sélectionnez un cours</option>
                  {courses.map((course) => (
                    <option key={course.id} value={course.id}>
                      {course.titre}
                    </option>
                  ))}
                </select>
                {errors.coursId && (
                  <p className="mt-1 text-sm text-red-600 flex items-center">
                    <FontAwesomeIcon
                      icon={faCircleExclamation}
                      className="mr-1"
                      style={{
                        fontSize: 14,
                      }}
                    />
                    {errors.coursId.message}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="etatCoursProgramme"
                  className="block text-sm font-semibold text-slate-700 mb-2 flex items-center"
                >
                  <FontAwesomeIcon
                    icon={faCirclePlay}
                    className="mr-2 text-indigo-600"
                    style={{
                      fontSize: 16,
                    }}
                  />
                  État *
                </label>
                <select
                  id="etatCoursProgramme"
                  {...register("etatCoursProgramme")}
                  className={`w-full px-4 py-3 border rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all duration-200 bg-white ${errors.etatCoursProgramme ? "border-red-300 bg-red-50" : "border-slate-200"}`}
                  onChange={(e) => {
                    setValue("etatCoursProgramme", e.target.value);
                    if (e.target.value === "PLANIFIE") {
                      setValue("dateDebutEffectif", "");
                      setValue("dateFinEffectif", "");
                    } else if (e.target.value === "EN_COURS") {
                      setValue("dateFinEffectif", "");
                    }
                    clearErrors(["dateDebutEffectif", "dateFinEffectif"]);
                  }}
                >
                  <option value="PLANIFIE">Planifié</option>
                  <option value="EN_COURS">En cours</option>
                  <option value="TERMINE">Terminé</option>
                  <option value="ANNULE">Annulé</option>
                </select>
                {errors.etatCoursProgramme && (
                  <p className="mt-1 text-sm text-red-600 flex items-center">
                    <FontAwesomeIcon
                      icon={faCircleExclamation}
                      className="mr-1"
                      style={{
                        fontSize: 14,
                      }}
                    />
                    {errors.etatCoursProgramme.message}
                  </p>
                )}
              </div>
            </div>

            {/* Class and Capacity */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
              <div>
                <label
                  htmlFor="classeId"
                  className="block text-sm font-semibold text-slate-700 mb-2 flex items-center"
                >
                  <FontAwesomeIcon
                    icon={faUserGroup}
                    className="mr-2 text-indigo-600"
                    style={{
                      fontSize: 16,
                    }}
                  />
                  Classe *
                </label>
                <select
                  id="classeId"
                  {...register("classeId")}
                  className={`w-full px-4 py-3 border rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all duration-200 bg-white ${errors.classeId ? "border-red-300 bg-red-50" : "border-slate-200"}`}
                >
                  <option value="">Sélectionnez une classe</option>
                  {classes.map((classe) => (
                    <option key={classe.id} value={classe.id}>
                      {classe.nom}
                    </option>
                  ))}
                </select>
                {errors.classeId && (
                  <p className="mt-1 text-sm text-red-600 flex items-center">
                    <FontAwesomeIcon
                      icon={faCircleExclamation}
                      className="mr-1"
                      style={{
                        fontSize: 14,
                      }}
                    />
                    {errors.classeId.message}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="capaciteMax"
                  className="block text-sm font-semibold text-slate-700 mb-2 flex items-center"
                >
                  <FontAwesomeIcon
                    icon={faHashtag}
                    className="mr-2 text-indigo-600"
                    style={{
                      fontSize: 16,
                    }}
                  />
                  Capacité maximale
                </label>
                <input
                  id="capaciteMax"
                  type="number"
                  min="1"
                  {...register("capaciteMax")}
                  className={`w-full px-4 py-3 border rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all duration-200 bg-white ${errors.capaciteMax ? "border-red-300 bg-red-50" : "border-slate-200"}`}
                  placeholder="30 (optionnel)"
                />
                {errors.capaciteMax && (
                  <p className="mt-1 text-sm text-red-600 flex items-center">
                    <FontAwesomeIcon
                      icon={faCircleExclamation}
                      className="mr-1"
                      style={{
                        fontSize: 14,
                      }}
                    />
                    {errors.capaciteMax.message}
                  </p>
                )}
              </div>
            </div>

            {/* FIXED: Date Controls with better responsive layout */}
            <div className="bg-slate-50 p-4 sm:p-6 rounded-xl">
              <h3 className="text-lg font-semibold text-slate-800 mb-4 sm:mb-6 flex items-center">
                <FontAwesomeIcon
                  icon={faClock}
                  className="mr-2 text-indigo-600"
                  style={{
                    fontSize: 20,
                  }}
                />
                Planning des dates
              </h3>

              <div className="space-y-4 sm:space-y-6">
                {/* Planned Date */}
                <div>
                  <label
                    htmlFor="dateCoursPrevue"
                    className="block text-sm font-semibold text-slate-700 mb-2 sm:mb-3 flex items-center"
                  >
                    <FontAwesomeIcon
                      icon={faCalendarDays}
                      className="mr-2 text-blue-600"
                      style={{
                        fontSize: 16,
                      }}
                    />
                    Date prévue *
                  </label>
                  <input
                    id="dateCoursPrevue"
                    type="datetime-local"
                    {...register("dateCoursPrevue")}
                    className={`w-full px-4 py-3 border rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all duration-200 bg-white text-base ${errors.dateCoursPrevue ? "border-red-300 bg-red-50" : "border-slate-200"}`}
                    style={{
                      minHeight: "48px",
                    }}
                  />
                  {errors.dateCoursPrevue && (
                    <p className="mt-2 text-sm text-red-600 flex items-start">
                      <FontAwesomeIcon
                        icon={faCircleExclamation}
                        className="mr-1 flex-shrink-0 mt-0.5"
                        style={{
                          fontSize: 14,
                        }}
                      />
                      {errors.dateCoursPrevue.message}
                    </p>
                  )}
                </div>

                {/* Effective Dates - Only show when NOT planifié */}
                {watchedEtat !== "PLANIFIE" && (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
                    <div>
                      <label
                        htmlFor="dateDebutEffectif"
                        className="block text-sm font-semibold text-slate-700 mb-2 sm:mb-3 flex items-center"
                      >
                        <FontAwesomeIcon
                          icon={faCirclePlay}
                          className="mr-2 text-green-600"
                          style={{
                            fontSize: 16,
                          }}
                        />
                        Date début effectif
                      </label>
                      <input
                        id="dateDebutEffectif"
                        type="datetime-local"
                        min={getMinDateDebutEffectif()}
                        {...register("dateDebutEffectif")}
                        className={`w-full px-4 py-3 border rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all duration-200 text-base ${errors.dateDebutEffectif ? "border-red-300 bg-red-50" : "border-slate-200"}`}
                        style={{
                          minHeight: "48px",
                        }}
                      />
                      {errors.dateDebutEffectif && (
                        <p className="mt-2 text-sm text-red-600 flex items-start">
                          <FontAwesomeIcon
                            icon={faCircleExclamation}
                            className="mr-1 flex-shrink-0 mt-0.5"
                            style={{
                              fontSize: 14,
                            }}
                          />
                          {errors.dateDebutEffectif.message}
                        </p>
                      )}
                    </div>

                    <div>
                      <label
                        htmlFor="dateFinEffectif"
                        className="block text-sm font-semibold text-slate-700 mb-2 sm:mb-3 flex items-center"
                      >
                        <FontAwesomeIcon
                          icon={faBookOpen}
                          className="mr-2 text-gray-600"
                          style={{
                            fontSize: 16,
                          }}
                        />
                        Date fin effectif
                      </label>
                      <input
                        id="dateFinEffectif"
                        type="datetime-local"
                        min={getMinDateFinEffectif()}
                        {...register("dateFinEffectif")}
                        className={`w-full px-4 py-3 border rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all duration-200 text-base ${errors.dateFinEffectif ? "border-red-300 bg-red-50" : "border-slate-200"}`}
                        style={{
                          minHeight: "48px",
                        }}
                      />
                      {errors.dateFinEffectif && (
                        <p className="mt-2 text-sm text-red-600 flex items-start">
                          <FontAwesomeIcon
                            icon={faCircleExclamation}
                            className="mr-1 flex-shrink-0 mt-0.5"
                            style={{
                              fontSize: 14,
                            }}
                          />
                          {errors.dateFinEffectif.message}
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Location */}
            <div>
              <label
                htmlFor="lieu"
                className="block text-sm font-semibold text-slate-700 mb-2 flex items-center"
              >
                <FontAwesomeIcon
                  icon={faLocationDot}
                  className="mr-2 text-indigo-600"
                  style={{
                    fontSize: 16,
                  }}
                />
                Lieu *
              </label>
              <input
                id="lieu"
                type="text"
                {...register("lieu")}
                className={`w-full px-4 py-3 border rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all duration-200 bg-white ${errors.lieu ? "border-red-300 bg-red-50" : "border-slate-200"}`}
                placeholder="Salle 203, Bâtiment A"
              />
              {errors.lieu && (
                <p className="mt-1 text-sm text-red-600 flex items-center">
                  <FontAwesomeIcon
                    icon={faCircleExclamation}
                    className="mr-1"
                    style={{
                      fontSize: 14,
                    }}
                  />
                  {errors.lieu.message}
                </p>
              )}
            </div>

            {/* Description */}
            <div>
              <label
                htmlFor="description"
                className="block text-sm font-semibold text-slate-700 mb-2 flex items-center"
              >
                <FontAwesomeIcon
                  icon={faFileLines}
                  className="mr-2 text-indigo-600"
                  style={{
                    fontSize: 16,
                  }}
                />
                Description / Notes
              </label>
              <textarea
                id="description"
                {...register("description")}
                rows={3}
                className="w-full px-4 py-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all duration-200 bg-white resize-none"
                placeholder="Notes spéciales pour cette session..."
              />
            </div>

            {/* FIXED: Participants - Enhanced Section */}
            <div className="bg-slate-50 p-4 sm:p-6 rounded-xl">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-4 gap-2">
                <div className="flex-1">
                  <label className="block text-sm font-semibold text-slate-700">
                    <div className="flex items-center">
                      <FontAwesomeIcon
                        icon={faUserGroup}
                        className="mr-2 text-indigo-600"
                        style={{
                          fontSize: 16,
                        }}
                      />
                      Participants (optionnel)
                    </div>
                    {!watchedClassId ? (
                      <span className="block text-xs text-amber-600 font-medium mt-1 flex items-center">
                        <FontAwesomeIcon
                          icon={faCircleExclamation}
                          className="mr-1"
                          style={{
                            fontSize: 12,
                          }}
                        />
                        Sélectionnez d'abord une classe
                      </span>
                    ) : (
                      <span className="block text-xs text-slate-500 mt-1">
                        <strong>Aucune sélection :</strong> Tous les étudiants
                        de la classe peuvent participer
                        <br />
                        <strong>Sélection spécifique :</strong> Seuls les
                        participants sélectionnés peuvent participer
                      </span>
                    )}
                  </label>
                </div>

                {/* Participant count display */}
                {classParticipants.length > 0 && (
                  <div className="text-sm text-slate-600 bg-white px-3 py-1 rounded-full border flex-shrink-0">
                    {selectedParticipants.length} / {classParticipants.length}{" "}
                    sélectionnés
                  </div>
                )}
              </div>

              <MultiSelectDropdown
                options={classParticipants}
                selected={selectedParticipants}
                onChange={handleParticipantChange}
                placeholder="Sélectionnez un ou plusieurs participants..."
                error={errors.participantsIds}
                onSelectAll={handleSelectAllParticipants}
                disabled={!watchedClassId || loadingParticipants}
                loading={loadingParticipants}
              />

              {/* Show loading state for participants */}
              {loadingParticipants && (
                <div className="mt-2 text-sm text-indigo-600 flex items-center">
                  <svg
                    className="animate-spin -ml-1 mr-2 h-4 w-4 text-indigo-600"
                    xmlns="http://www.w3.org/2000/svg"
                    fill="none"
                    viewBox="0 0 24 24"
                  >
                    <circle
                      className="opacity-25"
                      cx="12"
                      cy="12"
                      r="10"
                      stroke="currentColor"
                      strokeWidth="4"
                    ></circle>
                    <path
                      className="opacity-75"
                      fill="currentColor"
                      d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                    ></path>
                  </svg>
                  Chargement des participants...
                </div>
              )}

              {/* Show selected participants preview */}
              {selectedParticipants.length > 0 &&
                classParticipants.length > 0 && (
                  <div className="mt-4">
                    <div className="text-sm font-medium text-slate-700 mb-2">
                      Participants sélectionnés :
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {selectedParticipants
                        .map((id) => classParticipants.find((p) => p.id === id))
                        .filter(Boolean)
                        .slice(0, 10)
                        .map((participant) => (
                          <span
                            key={participant.id}
                            className="inline-flex items-center px-3 py-1 rounded-full text-xs font-medium bg-indigo-100 text-indigo-800 border border-indigo-200"
                          >
                            {participant.name}
                            {participant.email && (
                              <span className="ml-1 text-indigo-600">
                                ({participant.email.split("@")[0]})
                              </span>
                            )}
                          </span>
                        ))}
                      {selectedParticipants.length > 10 && (
                        <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-medium bg-slate-100 text-slate-600 border border-slate-200">
                          +{selectedParticipants.length - 10} autres
                        </span>
                      )}
                    </div>
                  </div>
                )}

              {/* Show info about participant selection */}
              {watchedClassId && classParticipants.length > 0 && (
                <div className="mt-4">
                  {selectedParticipants.length === 0 ? (
                    <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg">
                      <div className="flex items-start">
                        <FontAwesomeIcon
                          icon={faUserGroup}
                          className="w-4 h-4 text-blue-600 mt-0.5 mr-2 flex-shrink-0"
                        />
                        <div className="text-sm text-blue-700">
                          <div className="font-medium mb-1">
                            Cours ouvert à tous les étudiants de la classe
                          </div>
                          <div className="text-xs text-blue-600">
                            Tous les {classParticipants.length} étudiants de la
                            classe pourront rejoindre ce cours. Leur présence
                            sera suivie automatiquement.
                          </div>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg">
                      <div className="flex items-start">
                        <FontAwesomeIcon
                          icon={faCircleExclamation}
                          className="w-4 h-4 text-amber-600 mt-0.5 mr-2 flex-shrink-0"
                        />
                        <div className="text-sm text-amber-700">
                          <div className="font-medium mb-1">
                            Cours réservé aux participants sélectionnés
                          </div>
                          <div className="text-xs text-amber-600">
                            Seuls les {selectedParticipants.length} participants
                            sélectionnés pourront rejoindre ce cours. Les autres
                            étudiants de la classe n'y auront pas accès.
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {errors.participantsIds && (
                <p className="mt-1 text-sm text-red-600 flex items-center">
                  <FontAwesomeIcon
                    icon={faCircleExclamation}
                    className="mr-1"
                    style={{
                      fontSize: 14,
                    }}
                  />
                  {errors.participantsIds.message}
                </p>
              )}
            </div>
          </form>
        </div>

        {/* FIXED: Footer with Action Buttons - Better responsive design */}
        <div className="p-4 sm:p-6 bg-slate-50 border-t border-slate-200 flex-shrink-0 sticky bottom-0 rounded-b-2xl">
          <div className="flex flex-col sm:flex-row justify-end space-y-3 sm:space-y-0 sm:space-x-4">
            <button
              type="button"
              onClick={handleClose}
              className="px-6 py-3 text-slate-600 hover:text-slate-800 font-medium transition-colors rounded-lg hover:bg-slate-200 flex items-center justify-center order-2 sm:order-1"
            >
              <FontAwesomeIcon
                icon={faXmark}
                className="mr-2"
                style={{
                  fontSize: 16,
                }}
              />
              Annuler
            </button>
            <button
              type="submit"
              form="course-form"
              disabled={loading}
              className="px-6 sm:px-8 py-3 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 text-white rounded-lg font-semibold transition-all duration-200 disabled:opacity-70 disabled:cursor-not-allowed shadow-lg hover:shadow-xl transform hover:-translate-y-0.5 flex items-center justify-center order-1 sm:order-2"
            >
              {loading ? (
                <>
                  <svg
                    className="animate-spin -ml-1 mr-3 h-5 w-5 text-white"
                    xmlns="http://www.w3.org/2000/svg"
                    fill="none"
                    viewBox="0 0 24 24"
                  >
                    <circle
                      className="opacity-25"
                      cx="12"
                      cy="12"
                      r="10"
                      stroke="currentColor"
                      strokeWidth="4"
                    ></circle>
                    <path
                      className="opacity-75"
                      fill="currentColor"
                      d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                    ></path>
                  </svg>
                  <span className="hidden sm:inline">
                    {modalMode === "create"
                      ? "Programmation..."
                      : "Sauvegarde..."}
                  </span>
                  <span className="sm:hidden">
                    {modalMode === "create" ? "En cours..." : "Sauvegarde..."}
                  </span>
                </>
              ) : modalMode === "create" ? (
                <>
                  <FontAwesomeIcon
                    icon={faPlus}
                    className="mr-2"
                    style={{
                      fontSize: 16,
                    }}
                  />
                  <span className="hidden sm:inline">Programmer</span>
                  <span className="sm:hidden">Créer</span>
                </>
              ) : (
                <>
                  <FontAwesomeIcon
                    icon={faBookOpen}
                    className="mr-2"
                    style={{
                      fontSize: 16,
                    }}
                  />
                  Sauvegarder
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
export default CoursProgrammerForm;
