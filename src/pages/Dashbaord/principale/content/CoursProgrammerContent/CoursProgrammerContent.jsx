import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { useLocation } from "react-router-dom";
import { coursService } from "../../../../../services/CoursService";
import { classService } from "../../../../../services/ClassService";
import { coursProgrammerService } from "../../../../../services/coursProgrammerService";
import { userService } from "../../../../../services/userService";
import CoursProgrammerForm from "./CoursProgrammerForm/CoursProgrammerForm";
import CoursProgrammerViewModal from "../../modals/CoursProgrammerViewModal";
import SessionLauncher from "./LiveSession/SessionLauncher";
import LiveSession from "./LiveSession/LiveSession";
import liveSessionService from "../../../../../services/LiveSessionService";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faArrowLeft,
  faArrowsRotate,
  faBookOpen,
  faCalendarDays,
  faCalendarPlus,
  faChevronDown,
  faChevronRight,
  faCircleCheck,
  faCircleExclamation,
  faCirclePause,
  faCirclePlay,
  faCircleXmark,
  faClock,
  faEye,
  faFilter,
  faLayerGroup,
  faList,
  faLocationDot,
  faMagnifyingGlass,
  faPen,
  faPlus,
  faTableCells,
  faTrashCan,
  faUserCheck,
  faUsers,
  faXmark,
} from "@fortawesome/free-solid-svg-icons";

const PAGE_SIZE = 9;

const ETAT_CONFIG = {
  PLANIFIE: {
    label: "Planifié",
    color: "#1d4ed8",
    bg: "#eff6ff",
    border: "#bfdbfe",
    icon: faClock,
  },
  EN_COURS: {
    label: "En cours",
    color: "#15803d",
    bg: "#f0fdf4",
    border: "#bbf7d0",
    icon: faCirclePlay,
  },
  TERMINE: {
    label: "Terminé",
    color: "#4b5563",
    bg: "#f3f4f6",
    border: "#d1d5db",
    icon: faCircleCheck,
  },
  ANNULE: {
    label: "Annulé",
    color: "#b91c1c",
    bg: "#fef2f2",
    border: "#fecaca",
    icon: faCircleXmark,
  },
};

const STATUS_CHIPS = [
  { key: "all", label: "Tous" },
  { key: "PLANIFIE", label: "Planifiés" },
  { key: "EN_COURS", label: "En cours" },
  { key: "TERMINE", label: "Terminés" },
  { key: "ANNULE", label: "Annulés" },
];

const fmtDateTime = (d) =>
  d
    ? new Date(d).toLocaleString("fr-FR", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    })
    : "—";

const fmtTime = (d) =>
  d
    ? new Date(d).toLocaleTimeString("fr-FR", {
      hour: "2-digit",
      minute: "2-digit",
    })
    : "";

const getInitials = (title) =>
  title
    ?.split(" ")
    .map((word) => word.charAt(0))
    .join("")
    .substring(0, 2)
    .toUpperCase() || "CP";

const EtatBadge = ({ etat }) => {
  const cfg = ETAT_CONFIG[etat] || {
    label: etat || "Inconnu",
    color: "#4b5563",
    bg: "#f3f4f6",
    border: "#e5e7eb",
    icon: faClock,
  };
  return (
    <span
      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap"
      style={{
        color: cfg.color,
        background: cfg.bg,
        border: `1px solid ${cfg.border}`,
      }}
    >
      <FontAwesomeIcon icon={cfg.icon} style={{ fontSize: 10 }} />
      {cfg.label}
    </span>
  );
};

const CoursProgrammerContent = ({
  onBack,
  setActiveTab,
  embedded = false,
  initialCourse = null,
  onInitialCourseHandled,
  initialClassId = "",
  onCountChange,
}) => {
  const location = useLocation();
  const [scheduledCourses, setScheduledCourses] = useState([]);
  const [courses, setCourses] = useState([]);
  const [classes, setClasses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // Filters & view state
  const [searchTerm, setSearchTerm] = useState("");
  const [filterStatus, setFilterStatus] = useState("all");
  const [filterClassId, setFilterClassId] = useState(initialClassId || "");
  const [showPast, setShowPast] = useState(false);
  // "grouped" (par classe), "grid" (cartes), "list" (liste compacte)
  const [viewMode, setViewMode] = useState("grouped");
  const [collapsed, setCollapsed] = useState({});
  const [currentPage, setCurrentPage] = useState(1);

  // Form / detail / live session state
  const [view, setView] = useState("list"); // "list" | "form"
  const [showViewModal, setShowViewModal] = useState(false);
  const [selectedScheduledCourse, setSelectedScheduledCourse] = useState(null);
  const [modalMode, setModalMode] = useState("create");
  const [reprogrammeOfId, setReprogrammeOfId] = useState(null);
  const [professorId, setProfessorId] = useState("");
  const [showLauncher, setShowLauncher] = useState(false);
  const [launcherCourse, setLauncherCourse] = useState(null);
  const [launchLoading, setLaunchLoading] = useState(false);
  const [liveSession, setLiveSession] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [confirmCancelId, setConfirmCancelId] = useState(null);

  const didMountRef = useRef(false);
  const isAdminRole = (localStorage.getItem("userRole") || "")
    .toUpperCase()
    .includes("ADMIN");

  const handleBackNavigation = () => {
    if (onBack) {
      onBack();
    } else if (setActiveTab) {
      setActiveTab("courses");
    }
  };

  const loadData = useCallback(async (profId) => {
    if (!profId) return;
    try {
      setLoading(true);
      setError("");

      const [coursesRes, classesRes, accessibleRes, ownProgRes] =
        await Promise.allSettled([
          coursService.getCoursByProfesseur(profId),
          classService.obtenirClassesUtilisateur(profId),
          coursProgrammerService.obtenirProgrammationAccessible(profId),
          coursProgrammerService.obtenirProgrammationParProfesseur(profId),
        ]);

      const coursesData =
        coursesRes.status === "fulfilled" ? coursesRes.value || [] : [];
      const classesData =
        classesRes.status === "fulfilled" ? classesRes.value || [] : [];
      const accessibleRaw =
        accessibleRes.status === "fulfilled" ? accessibleRes.value || [] : [];
      const ownProgRaw =
        ownProgRes.status === "fulfilled" ? ownProgRes.value || [] : [];

      setCourses(coursesData);
      setClasses(classesData);

      // Merge & deduplicate accessible + professor's own scheduled courses
      const uniqueMap = new Map();
      [...accessibleRaw, ...ownProgRaw].forEach((sc) => {
        if (sc?.id) uniqueMap.set(String(sc.id), sc);
      });
      const deduped = Array.from(uniqueMap.values());

      // Course title lookup
      const coursesMap = new Map(coursesData.map((c) => [String(c.id), c]));
      const missingIds = [
        ...new Set(
          deduped
            .filter((sc) => sc.coursId && !coursesMap.has(String(sc.coursId)))
            .map((sc) => String(sc.coursId)),
        ),
      ];
      if (missingIds.length > 0) {
        try {
          const accessible = await coursService.getCoursAccessibles(profId);
          (accessible || []).forEach((c) => {
            if (c?.id) coursesMap.set(String(c.id), c);
          });
        } catch {
          /* non-blocking */
        }
      }

      // Resolve non-owner professor names (like ExerciseProgrammerContent)
      const nonOwnIds = [
        ...new Set(
          deduped
            .filter(
              (sc) =>
                sc.professeurId && String(sc.professeurId) !== String(profId),
            )
            .map((sc) => String(sc.professeurId)),
        ),
      ];
      const professorNames = {};
      if (nonOwnIds.length > 0) {
        await Promise.allSettled(
          nonOwnIds.map(async (pId) => {
            try {
              const user = await userService.getUserById(pId);
              if (user) {
                professorNames[pId] =
                  `${user.prenom || ""} ${user.nom || ""}`.trim() ||
                  user.email ||
                  pId;
              }
            } catch {
              /* ignore */
            }
          }),
        );
      }

      const enriched = deduped.map((sc) => {
        const isOwn = String(sc.professeurId) === String(profId);
        return {
          ...sc,
          isOwn,
          professeurNom:
            !isOwn && sc.professeurId
              ? professorNames[String(sc.professeurId)] || null
              : null,
          cours: sc.cours ||
            coursesMap.get(String(sc.coursId)) || {
            id: sc.coursId,
            titre: sc.description || "Cours sans titre",
            description: "",
          },
        };
      });

      const STATUS_ORDER = {
        EN_COURS: 0,
        PLANIFIE: 1,
        ANNULE: 2,
        TERMINE: 3,
      };
      const sorted = [...enriched].sort((a, b) => {
        const oa = STATUS_ORDER[a.etatCoursProgramme] ?? 4;
        const ob = STATUS_ORDER[b.etatCoursProgramme] ?? 4;
        return oa !== ob
          ? oa - ob
          : new Date(a.dateCoursPrevue || 0) - new Date(b.dateCoursPrevue || 0);
      });

      setScheduledCourses(sorted);
      onCountChange?.(sorted.length);
    } catch (err) {
      console.error("Erreur lors du chargement des données:", err);
      setError("Erreur lors du chargement des données: " + err.message);
    } finally {
      setLoading(false);
    }
  }, [onCountChange]);

  // Initial mount
  useEffect(() => {
    const userId = localStorage.getItem("userId");
    const searchParams = new URLSearchParams(location.search);
    const queryClassId = searchParams.get("classId");
    const preselectedClassId =
      initialClassId || queryClassId || localStorage.getItem("selectedClassId");
    if (!queryClassId && localStorage.getItem("selectedClassId")) {
      localStorage.removeItem("selectedClassId");
    }
    if (preselectedClassId) {
      setFilterClassId(String(preselectedClassId));
    }
    if (userId) {
      setProfessorId(userId);
      loadData(userId);
    } else {
      setError("ID du professeur non trouvé. Veuillez vous reconnecter.");
      setLoading(false);
    }
    didMountRef.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync URL ?classId changes
  useEffect(() => {
    if (!didMountRef.current) return;
    const searchParams = new URLSearchParams(location.search);
    const queryClassId = searchParams.get("classId");
    if (queryClassId && queryClassId !== filterClassId) {
      setFilterClassId(queryClassId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.search]);

  // Sync external initialClassId when embedded
  useEffect(() => {
    if (initialClassId !== undefined && initialClassId !== null && didMountRef.current) {
      setFilterClassId(String(initialClassId || ""));
    }
  }, [initialClassId]);

  // Auto-open form when course is passed via navigation state or prop
  useEffect(() => {
    const incomingCourse = initialCourse || location.state?.course;
    if (incomingCourse && !loading) {
      setModalMode("create");
      setReprogrammeOfId(null);
      setSelectedScheduledCourse({
        cours: incomingCourse,
        coursId: incomingCourse.id,
        classeId: filterClassId || "",
      });
      setView("form");
      if (initialCourse) {
        onInitialCourseHandled?.();
      } else if (location.state?.course) {
        window.history.replaceState({}, document.title);
      }
    }
  }, [initialCourse, location.state, loading, filterClassId, onInitialCourseHandled]);

  // Auto-clear messages
  useEffect(() => {
    if (!success) return undefined;
    const timer = setTimeout(() => setSuccess(""), 5000);
    return () => clearTimeout(timer);
  }, [success]);
  useEffect(() => {
    if (!error) return undefined;
    const timer = setTimeout(() => setError(""), 10000);
    return () => clearTimeout(timer);
  }, [error]);

  // Helpers
  const getClassLabel = useCallback(
    (cId, fallbackObj) => {
      const found = classes.find((c) => String(c.id) === String(cId));
      if (found) return found.nom || found.name || found.titre || `Classe ${found.id}`;
      if (fallbackObj?.nom) return fallbackObj.nom;
      return "";
    },
    [classes],
  );

  const getScheduledClasses = useCallback(
    (sc) => {
      if (Array.isArray(sc.classes) && sc.classes.length > 0) {
        return sc.classes.map((c) => ({
          id: String(c.id),
          nom: c.nom || getClassLabel(c.id) || "Classe",
        }));
      }
      const ids = Array.isArray(sc.classesIds) && sc.classesIds.length > 0
        ? sc.classesIds
        : sc.classeId
          ? [sc.classeId]
          : [];
      return ids.map((id) => ({
        id: String(id),
        nom: getClassLabel(id) || "Classe",
      }));
    },
    [getClassLabel],
  );

  const canManage = (sc) =>
    isAdminRole || String(sc.professeurId) === String(professorId);

  const canDelete = (sc) =>
    canManage(sc) &&
    (sc.etatCoursProgramme === "TERMINE" || sc.etatCoursProgramme === "ANNULE");

  // Filtering
  const filteredScheduledCourses = useMemo(() => {
    const now = new Date();
    const q = searchTerm.trim().toLowerCase();
    return scheduledCourses.filter((sc) => {
      if (!showPast) {
        const keepTiming =
          sc.etatCoursProgramme === "EN_COURS" ||
          !sc.dateCoursPrevue ||
          new Date(sc.dateCoursPrevue) >= now;
        if (!keepTiming) return false;
      }
      if (filterClassId) {
        const scClasses = getScheduledClasses(sc);
        const matchesClass = scClasses.some(
          (c) => String(c.id) === String(filterClassId),
        );
        if (!matchesClass) return false;
      }
      if (q) {
        const scClassNames = getScheduledClasses(sc)
          .map((c) => c.nom)
          .join(" ")
          .toLowerCase();
        const matchesSearch =
          (sc.cours?.titre || "").toLowerCase().includes(q) ||
          (sc.lieu || "").toLowerCase().includes(q) ||
          (sc.description || "").toLowerCase().includes(q) ||
          scClassNames.includes(q);
        if (!matchesSearch) return false;
      }
      if (filterStatus !== "all" && sc.etatCoursProgramme !== filterStatus) {
        return false;
      }
      return true;
    });
  }, [
    scheduledCourses,
    showPast,
    filterClassId,
    searchTerm,
    filterStatus,
    getScheduledClasses,
  ]);

  // Stats computed on full scheduledCourses
  const stats = useMemo(() => {
    const count = (etat) =>
      scheduledCourses.filter((c) => c.etatCoursProgramme === etat).length;
    return {
      all: scheduledCourses.length,
      PLANIFIE: count("PLANIFIE"),
      EN_COURS: count("EN_COURS"),
      TERMINE: count("TERMINE"),
      ANNULE: count("ANNULE"),
    };
  }, [scheduledCourses]);

  // Pagination
  const totalPages = Math.max(
    1,
    Math.ceil(filteredScheduledCourses.length / PAGE_SIZE),
  );
  const safePage = Math.min(currentPage, totalPages);
  const pagedCourses = filteredScheduledCourses.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE,
  );

  // Grouped by class (for "Par classe" mode, like ExerciseProgrammerContent)
  const groupedByClass = useMemo(() => {
    const byClass = new Map();
    filteredScheduledCourses.forEach((sc) => {
      const clsList = getScheduledClasses(sc);
      const targets =
        clsList.length > 0 ? clsList : [{ id: "__none__", nom: "Sans classe" }];
      targets
        .filter(
          (c) =>
            !filterClassId ||
            String(c.id) === String(filterClassId) ||
            c.id === "__none__",
        )
        .forEach((c) => {
          if (!byClass.has(c.id)) {
            byClass.set(c.id, { id: c.id, nom: c.nom, items: [] });
          }
          byClass.get(c.id).items.push(sc);
        });
    });
    return Array.from(byClass.values()).sort((a, b) =>
      a.nom.localeCompare(b.nom),
    );
  }, [filteredScheduledCourses, filterClassId, getScheduledClasses]);

  const toggleSection = (key) =>
    setCollapsed((prev) => ({ ...prev, [key]: !prev[key] }));

  // Actions
  const handleScheduleCourse = (preselectClassId = null) => {
    if (!professorId) {
      setError("ID du professeur non disponible. Veuillez vous reconnecter.");
      return;
    }
    setModalMode("create");
    setReprogrammeOfId(null);
    const targetClassId =
      typeof preselectClassId === "string" ? preselectClassId : filterClassId;
    setSelectedScheduledCourse(
      targetClassId ? { classeId: targetClassId, classesIds: [targetClassId] } : null,
    );
    setError("");
    setSuccess("");
    setView("form");
  };

  const handleEditSchedule = (scheduledCourse) => {
    if (!professorId) {
      setError("ID du professeur non disponible. Veuillez vous reconnecter.");
      return;
    }
    const isReprogramming =
      scheduledCourse.etatCoursProgramme === "TERMINE" ||
      scheduledCourse.etatCoursProgramme === "ANNULE" ||
      scheduledCourse.id === undefined;
    const originalId = scheduledCourse._originalId || scheduledCourse.id;

    if (isReprogramming) {
      setModalMode("create");
      setReprogrammeOfId(originalId || null);
      setSelectedScheduledCourse({
        ...scheduledCourse,
        id: undefined,
        etatCoursProgramme: "PLANIFIE",
        dateCoursPrevue: null,
        dateDebutEffectif: null,
        dateFinEffectif: null,
        description: scheduledCourse.description?.includes("Annulé:")
          ? null
          : scheduledCourse.description,
        coursId: scheduledCourse.coursId || scheduledCourse.cours?.id || "",
        classeId:
          scheduledCourse.classeId ||
          (scheduledCourse.classesIds && scheduledCourse.classesIds[0]) ||
          "",
      });
    } else {
      setReprogrammeOfId(null);
      setModalMode("edit");
      setSelectedScheduledCourse({
        ...scheduledCourse,
        coursId: scheduledCourse.coursId || scheduledCourse.cours?.id || "",
        classeId:
          scheduledCourse.classeId ||
          (scheduledCourse.classesIds && scheduledCourse.classesIds[0]) ||
          "",
      });
    }
    setShowViewModal(false);
    setError("");
    setSuccess("");
    setView("form");
  };

  const handleFormSubmit = async (scheduleData) => {
    if (!professorId) {
      throw new Error("ID du professeur non disponible");
    }
    setActionLoading(true);
    setError("");
    setSuccess("");
    try {
      const dataWithProfessor = {
        ...scheduleData,
        professeurId: professorId,
      };
      if (modalMode === "create") {
        await coursProgrammerService.programmerCours(dataWithProfessor);
        if (reprogrammeOfId) {
          try {
            await coursProgrammerService.supprimerCoursProgramme(reprogrammeOfId);
          } catch (e) {
            console.warn("Could not delete old scheduled course:", e);
          }
          setReprogrammeOfId(null);
        }
        setSuccess("Cours programmé avec succès !");
      } else {
        await coursProgrammerService.mettreAJourCoursProgramme(
          selectedScheduledCourse.id,
          dataWithProfessor,
        );
        setSuccess("Programmation modifiée avec succès !");
      }
      setView("list");
      setSelectedScheduledCourse(null);
      await loadData(professorId);
    } catch (err) {
      console.error("Erreur dans handleFormSubmit:", err);
      setError(err.message || "Erreur lors de l'enregistrement");
      throw err;
    } finally {
      setActionLoading(false);
    }
  };

  const handleViewSchedule = (scheduledCourse) => {
    setSelectedScheduledCourse(scheduledCourse);
    setShowViewModal(true);
  };

  const handleStartCourse = (scheduledId) => {
    const scheduled = scheduledCourses.find((s) => s.id === scheduledId);
    if (!scheduled) return;
    setLauncherCourse(scheduled);
    setShowLauncher(true);
  };

  const handleLaunchSession = async (mode) => {
    if (!launcherCourse) return;
    setLaunchLoading(true);
    try {
      const coursId = launcherCourse.cours?.id || launcherCourse.coursId;
      await coursProgrammerService.demarrerCours(launcherCourse.id);
      await liveSessionService.startSession(coursId, mode);
      setShowLauncher(false);
      setLauncherCourse(null);
      setLiveSession({
        scheduledCourse: launcherCourse,
        cours: launcherCourse.cours,
        isModerator: true,
      });
      await loadData(professorId);
    } catch (err) {
      setError(
        "Erreur lors du démarrage: " +
        (err.response?.data?.message || err.message),
      );
    } finally {
      setLaunchLoading(false);
    }
  };

  const handleJoinSession = (scheduledCourse) => {
    setLiveSession({
      scheduledCourse,
      cours: scheduledCourse.cours,
      isModerator: canManage(scheduledCourse),
    });
  };

  const handleEndCourse = async (scheduledId) => {
    try {
      setActionLoading(true);
      setError("");
      await coursProgrammerService.terminerCours(scheduledId);
      setSuccess("Cours terminé avec succès !");
      await loadData(professorId);
    } catch (err) {
      setError("Erreur lors de la fin: " + err.message);
    } finally {
      setActionLoading(false);
    }
  };

  const handleCancelCourse = async (scheduledId, reason = "") => {
    try {
      setActionLoading(true);
      setError("");
      await coursProgrammerService.annulerCours(scheduledId, reason);
      setSuccess("Cours annulé avec succès !");
      await loadData(professorId);
    } catch (err) {
      setError("Erreur lors de l'annulation: " + err.message);
    } finally {
      setActionLoading(false);
    }
  };

  const handleDeleteCourse = async (scheduledId) => {
    try {
      setActionLoading(true);
      setError("");
      await coursProgrammerService.supprimerCoursProgramme(scheduledId);
      setSuccess("Cours programmé supprimé avec succès !");
      setConfirmDeleteId(null);
      await loadData(professorId);
    } catch (err) {
      setError("Erreur lors de la suppression: " + err.message);
    } finally {
      setActionLoading(false);
    }
  };

  const handleRefresh = () => {
    const uid = professorId || localStorage.getItem("userId");
    if (uid) {
      setProfessorId(uid);
      loadData(uid);
    }
  };

  const selectedClassName = filterClassId
    ? getClassLabel(filterClassId) || filterClassId
    : "";
  const hasFilters = Boolean(
    filterClassId || filterStatus !== "all" || searchTerm,
  );

  // ── Action Buttons renderer (shared across grouped rows, cards, and list) ──
  const renderActionButtons = (sc, compact = false) => {
    const owner = canManage(sc);
    const deletable = canDelete(sc);
    const isReprog =
      sc.etatCoursProgramme === "TERMINE" || sc.etatCoursProgramme === "ANNULE";
    const btnBase = compact
      ? "px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors inline-flex items-center justify-center gap-1.5"
      : "px-3 py-1.5 rounded-lg text-xs font-medium transition-colors inline-flex items-center justify-center gap-1.5";

    return (
      <div className="flex flex-wrap items-center gap-1.5">
        {owner && sc.etatCoursProgramme === "PLANIFIE" && (
          <button
            type="button"
            onClick={() => handleStartCourse(sc.id)}
            className={`${btnBase} bg-green-100 hover:bg-green-200 text-green-700`}
            title="Démarrer le cours"
          >
            <FontAwesomeIcon icon={faCirclePlay} style={{ fontSize: 12 }} />
            <span>Démarrer</span>
          </button>
        )}
        {sc.etatCoursProgramme === "EN_COURS" && (
          <>
            <button
              type="button"
              onClick={() => handleJoinSession(sc)}
              className={`${btnBase} bg-indigo-600 hover:bg-indigo-700 text-white`}
              title="Rejoindre la session en direct"
            >
              <FontAwesomeIcon icon={faCirclePlay} style={{ fontSize: 12 }} />
              <span>Rejoindre</span>
            </button>
            {owner && (
              <button
                type="button"
                onClick={() => handleEndCourse(sc.id)}
                className={`${btnBase} bg-orange-100 hover:bg-orange-200 text-orange-700`}
                title="Terminer le cours"
              >
                <FontAwesomeIcon icon={faCirclePause} style={{ fontSize: 12 }} />
                <span>Terminer</span>
              </button>
            )}
          </>
        )}
        {owner &&
          (sc.etatCoursProgramme === "PLANIFIE" ||
            sc.etatCoursProgramme === "EN_COURS") && (
            <button
              type="button"
              onClick={() => setConfirmCancelId(sc.id)}
              className={`${btnBase} bg-red-50 hover:bg-red-100 text-red-600`}
              title="Annuler le cours"
            >
              <FontAwesomeIcon icon={faCircleXmark} style={{ fontSize: 12 }} />
              <span className="hidden sm:inline">Annuler</span>
            </button>
          )}
        <button
          type="button"
          onClick={() => handleViewSchedule(sc)}
          className={`${btnBase} bg-slate-100 hover:bg-slate-200 text-slate-700`}
          title="Voir les détails"
        >
          <FontAwesomeIcon icon={faEye} style={{ fontSize: 12 }} />
          <span>Voir</span>
        </button>
        {owner && (
          <button
            type="button"
            onClick={() => handleEditSchedule(sc)}
            className={`${btnBase} bg-indigo-50 hover:bg-indigo-100 text-indigo-700`}
            title={isReprog ? "Reprogrammer" : "Modifier"}
          >
            <FontAwesomeIcon
              icon={isReprog ? faCalendarPlus : faPen}
              style={{ fontSize: 12 }}
            />
            <span>{isReprog ? "Reprogrammer" : "Modifier"}</span>
          </button>
        )}
        {deletable && (
          <button
            type="button"
            onClick={() => setConfirmDeleteId(sc.id)}
            className={`${btnBase} bg-red-100 hover:bg-red-200 text-red-700`}
            title="Supprimer"
          >
            <FontAwesomeIcon icon={faTrashCan} style={{ fontSize: 12 }} />
            <span className="hidden sm:inline">Supprimer</span>
          </button>
        )}
      </div>
    );
  };

  // ── Row renderer (used in "Par classe" grouped mode AND "Liste" mode, matching ExerciseProgrammerContent) ──
  const renderRow = (sc, keyPrefix = "") => {
    const scClasses = getScheduledClasses(sc);
    const owner = canManage(sc);
    return (
      <div
        key={`${keyPrefix}${sc.id}`}
        className="px-4 py-3.5 hover:bg-slate-50/70 transition-colors"
      >
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0 flex-1">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-white font-bold text-xs flex-shrink-0 shadow-sm mt-0.5">
              {getInitials(sc.cours?.titre)}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap mb-1">
                <span className="font-semibold text-slate-900 text-sm break-words">
                  {sc.cours?.titre || sc.titre || "Cours sans titre"}
                </span>
                <EtatBadge etat={sc.etatCoursProgramme} />
                {owner ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-100">
                    <FontAwesomeIcon icon={faUserCheck} style={{ fontSize: 10 }} />
                    Votre cours
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-100">
                    <FontAwesomeIcon icon={faUsers} style={{ fontSize: 10 }} />
                    {sc.professeurNom || "Autre professeur"}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-x-4 gap-y-1 text-xs text-slate-500 flex-wrap">
                {sc.dateCoursPrevue && (
                  <span className="inline-flex items-center gap-1">
                    <FontAwesomeIcon icon={faCalendarDays} style={{ fontSize: 11 }} />
                    Prévu : {fmtDateTime(sc.dateCoursPrevue)}
                  </span>
                )}
                {sc.etatCoursProgramme !== "PLANIFIE" && sc.dateDebutEffectif && (
                  <span className="inline-flex items-center gap-1 text-emerald-600 font-medium">
                    <FontAwesomeIcon icon={faClock} style={{ fontSize: 11 }} />
                    Début : {fmtTime(sc.dateDebutEffectif)}
                  </span>
                )}
                {sc.etatCoursProgramme === "TERMINE" && sc.dateFinEffectif && (
                  <span className="inline-flex items-center gap-1 text-slate-500">
                    <FontAwesomeIcon icon={faClock} style={{ fontSize: 11 }} />
                    Fin : {fmtTime(sc.dateFinEffectif)}
                  </span>
                )}
                {sc.lieu && (
                  <span className="inline-flex items-center gap-1 text-slate-600">
                    <FontAwesomeIcon icon={faLocationDot} style={{ fontSize: 11 }} />
                    {sc.lieu}
                  </span>
                )}
              </div>

              {scClasses.length > 0 && (
                <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                  <FontAwesomeIcon
                    icon={faUsers}
                    className="text-slate-400"
                    style={{ fontSize: 11 }}
                  />
                  {scClasses.map((c) => (
                    <span
                      key={c.id}
                      className="px-2 py-0.5 rounded-md text-xs bg-cyan-50 text-cyan-700 border border-cyan-100 font-medium"
                    >
                      {c.nom}
                    </span>
                  ))}
                </div>
              )}

              {sc.description && (
                <p className="text-xs text-slate-500 mt-1.5 line-clamp-2 break-words">
                  {sc.description}
                </p>
              )}
            </div>
          </div>

          <div className="flex-shrink-0 md:pt-0.5">
            {renderActionButtons(sc, true)}
          </div>
        </div>
      </div>
    );
  };

  // ── Full-screen Live Session ──
  if (liveSession) {
    return (
      <LiveSession
        scheduledCourse={liveSession.scheduledCourse}
        cours={liveSession.cours}
        isModerator={liveSession.isModerator}
        onClose={() => {
          setLiveSession(null);
          loadData(professorId);
        }}
      />
    );
  }

  // ── Initial loading state ──
  if (loading && scheduledCourses.length === 0) {
    return (
      <div className="flex items-center justify-center py-16">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-4 border-indigo-200 border-t-indigo-600 rounded-full animate-spin" />
          <p className="text-slate-500 text-sm font-medium">
            Chargement des cours programmés…
          </p>
        </div>
      </div>
    );
  }

  // ── Form View (inline full-page with Retour button, matching ExerciseProgrammerContent) ──
  if (view === "form") {
    return (
      <CoursProgrammerForm
        isOpen={true}
        inline={true}
        onClose={() => {
          setView("list");
          setSelectedScheduledCourse(null);
          setReprogrammeOfId(null);
          setError("");
        }}
        onSubmit={handleFormSubmit}
        modalMode={modalMode}
        isReprogramme={!!reprogrammeOfId}
        selectedScheduledCourse={selectedScheduledCourse}
        courses={courses}
        classes={classes}
        loading={actionLoading}
      />
    );
  }

  return (
    <div className={embedded ? "w-full" : "full-bleed-page"}>
      <div className={embedded ? "w-full" : "w-full px-3 sm:px-6 py-3 sm:py-4"}>
        {/* ── Standalone Gradient Hero Header with Retour button (matching ExerciseProgrammerContent) ── */}
        {!embedded && (
          <div className="bg-white rounded-xl shadow overflow-hidden mb-3">
            <div className="relative bg-gradient-to-r from-blue-600 to-indigo-700 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center gap-3">
              <div
                className="absolute inset-0 opacity-10 pointer-events-none"
                style={{
                  backgroundImage:
                    "radial-gradient(circle at 20% 50%, white 1px, transparent 1px)",
                  backgroundSize: "30px 30px",
                }}
              />
              <div className="relative flex items-center gap-2.5 sm:gap-3 flex-1 min-w-0">
                <button
                  type="button"
                  onClick={handleBackNavigation}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/20 hover:bg-white/30 text-white text-xs sm:text-sm font-semibold transition-colors flex-shrink-0"
                  title="Retour à la gestion des cours"
                >
                  <FontAwesomeIcon icon={faArrowLeft} style={{ fontSize: 13 }} />
                  <span>Retour</span>
                </button>
                <div className="w-9 h-9 bg-white/20 rounded-lg flex items-center justify-center flex-shrink-0">
                  <FontAwesomeIcon
                    icon={faCalendarDays}
                    className="text-white"
                    style={{ fontSize: 18 }}
                  />
                </div>
                <div className="min-w-0">
                  <h1 className="text-base sm:text-lg font-bold text-white leading-tight truncate">
                    Cours Programmés
                  </h1>
                  <p className="text-blue-100 text-xs truncate">
                    {selectedClassName
                      ? `Classe : ${selectedClassName}`
                      : "Planifiez et gérez les sessions de vos cours"}
                  </p>
                </div>
              </div>
              <div className="relative flex items-center gap-3 sm:gap-5 flex-shrink-0 overflow-x-auto pb-0.5 sm:pb-0">
                {[
                  { label: "Total", value: stats.all, color: "#93c5fd", key: "all" },
                  { label: "Planifiés", value: stats.PLANIFIE, color: "#bfdbfe", key: "PLANIFIE" },
                  { label: "En cours", value: stats.EN_COURS, color: "#86efac", key: "EN_COURS" },
                  { label: "Terminés", value: stats.TERMINE, color: "#e2e8f0", key: "TERMINE" },
                  { label: "Annulés", value: stats.ANNULE, color: "#fca5a5", key: "ANNULE" },
                ].map((s) => (
                  <button
                    key={s.key}
                    type="button"
                    onClick={() => {
                      setFilterStatus(s.key);
                      setCurrentPage(1);
                    }}
                    className={`text-center px-1.5 py-0.5 rounded-lg transition-colors flex-shrink-0 ${filterStatus === s.key ? "bg-white/20" : "hover:bg-white/10"
                      }`}
                  >
                    <div
                      className="text-base sm:text-lg font-bold leading-tight"
                      style={{ color: s.color }}
                    >
                      {s.value}
                    </div>
                    <div className="text-[11px] text-blue-100">{s.label}</div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ── Status filter chips (responsive, matching mobile ProgrammedExercisesOverview) ── */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 mb-3">
          {STATUS_CHIPS.map((chip) => {
            const active = filterStatus === chip.key;
            const count = stats[chip.key] ?? 0;
            return (
              <button
                key={chip.key}
                type="button"
                onClick={() => {
                  setFilterStatus(chip.key);
                  setCurrentPage(1);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-all whitespace-nowrap flex-shrink-0 ${active
                    ? "bg-indigo-600 text-white border-indigo-600 shadow-sm"
                    : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                  }`}
              >
                <span>{chip.label}</span>
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[11px] font-bold ${active
                      ? "bg-white/25 text-white"
                      : "bg-slate-100 text-slate-600"
                    }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* ── Messages d'alerte ── */}
        {success && (
          <div className="mb-3 bg-green-50 border border-green-200 rounded-xl p-3 shadow-sm flex items-start justify-between gap-2">
            <div className="flex items-start gap-2 min-w-0 flex-1">
              <FontAwesomeIcon
                icon={faCircleCheck}
                className="w-4 h-4 text-green-500 mt-0.5 flex-shrink-0"
              />
              <p className="text-green-700 text-xs sm:text-sm break-words">
                {success}
              </p>
            </div>
            <button
              type="button"
              aria-label="Masquer le message"
              onClick={() => setSuccess("")}
              className="text-green-400 hover:text-green-600 flex-shrink-0"
            >
              <FontAwesomeIcon icon={faXmark} className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {error && (
          <div className="mb-3 bg-red-50 border border-red-200 rounded-xl p-3 shadow-sm flex items-start justify-between gap-2">
            <div className="flex items-start gap-2 min-w-0 flex-1">
              <FontAwesomeIcon
                icon={faCircleExclamation}
                className="w-4 h-4 text-red-500 mt-0.5 flex-shrink-0"
              />
              <p className="text-red-700 text-xs sm:text-sm break-words">
                {error}
              </p>
            </div>
            <button
              type="button"
              aria-label="Masquer le message"
              onClick={() => setError("")}
              className="text-red-400 hover:text-red-600 flex-shrink-0"
            >
              <FontAwesomeIcon icon={faXmark} className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* ── Filters + Action bar (matching ExerciseProgrammerContent) ── */}
        <div className="bg-white rounded-xl shadow-sm border border-slate-100 px-3 sm:px-4 py-3 mb-3 flex flex-col gap-2.5">
          {/* Row 1: Search + Refresh + Primary CTA */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <div className="relative flex-1 min-w-0">
              <FontAwesomeIcon
                icon={faMagnifyingGlass}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                style={{ fontSize: 13 }}
              />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Rechercher par cours, lieu, classe..."
                className="w-full pl-8 pr-8 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 focus:bg-white outline-none transition-all"
              />
              {searchTerm && (
                <button
                  type="button"
                  aria-label="Effacer la recherche"
                  onClick={() => {
                    setSearchTerm("");
                    setCurrentPage(1);
                  }}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <FontAwesomeIcon icon={faXmark} style={{ fontSize: 12 }} />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleRefresh}
                disabled={loading}
                className="p-2 rounded-lg border border-slate-200 hover:bg-slate-50 transition-colors text-slate-500 flex-shrink-0"
                title="Actualiser"
              >
                <FontAwesomeIcon
                  icon={faArrowsRotate}
                  className={loading ? "animate-spin" : ""}
                  style={{ fontSize: 14 }}
                />
              </button>

              <button
                type="button"
                onClick={() => handleScheduleCourse()}
                disabled={loading}
                className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold text-white transition-all hover:opacity-95 shadow-sm flex-shrink-0"
                style={{
                  background: "linear-gradient(135deg, #4f46e5, #7c3aed)",
                }}
              >
                <FontAwesomeIcon icon={faPlus} style={{ fontSize: 14 }} />
                <span>Programmer un cours</span>
              </button>
            </div>
          </div>

          {/* Row 2: Class filter + Status filter + Past toggle + Reset */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[150px] sm:flex-none sm:min-w-[180px]">
              <FontAwesomeIcon
                icon={faUsers}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                style={{ fontSize: 12 }}
              />
              <select
                value={filterClassId}
                onChange={(e) => {
                  setFilterClassId(e.target.value);
                  setCurrentPage(1);
                }}
                className="w-full pl-7 pr-7 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 appearance-none cursor-pointer"
              >
                <option value="">Toutes les classes</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nom || c.name || `Classe ${c.id}`}
                  </option>
                ))}
              </select>
              <FontAwesomeIcon
                icon={faFilter}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                style={{ fontSize: 11 }}
              />
            </div>

            <div className="relative flex-1 min-w-[140px] sm:flex-none sm:min-w-[160px]">
              <FontAwesomeIcon
                icon={faCircleCheck}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                style={{ fontSize: 12 }}
              />
              <select
                value={filterStatus}
                onChange={(e) => {
                  setFilterStatus(e.target.value);
                  setCurrentPage(1);
                }}
                className="w-full pl-7 pr-7 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 appearance-none cursor-pointer"
              >
                <option value="all">Tous les statuts</option>
                <option value="PLANIFIE">Planifié</option>
                <option value="EN_COURS">En cours</option>
                <option value="TERMINE">Terminé</option>
                <option value="ANNULE">Annulé</option>
              </select>
              <FontAwesomeIcon
                icon={faFilter}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                style={{ fontSize: 11 }}
              />
            </div>

            <label className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-2 text-xs text-slate-600 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={showPast}
                onChange={(e) => {
                  setShowPast(e.target.checked);
                  setCurrentPage(1);
                }}
                className="accent-indigo-600"
              />
              Inclure les passés
            </label>

            {hasFilters && (
              <button
                type="button"
                onClick={() => {
                  setFilterStatus("all");
                  setFilterClassId("");
                  setSearchTerm("");
                  setCurrentPage(1);
                }}
                className="flex items-center gap-1.5 px-3 py-2 text-xs rounded-lg bg-red-50 text-red-600 border border-red-100 hover:bg-red-100 transition-colors font-medium"
              >
                <FontAwesomeIcon icon={faCircleExclamation} style={{ fontSize: 12 }} />
                Réinitialiser
              </button>
            )}
          </div>
        </div>

        {/* ── Main Programmed Courses Card ── */}
        <div className="bg-white rounded-xl shadow border border-slate-100 overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2 flex-wrap min-w-0">
              <FontAwesomeIcon
                icon={faCalendarDays}
                className="text-indigo-600"
                style={{ fontSize: 15 }}
              />
              <h2 className="font-semibold text-slate-800 text-sm">
                Programmations
              </h2>
              <span className="inline-flex items-center justify-center px-2 py-0.5 rounded-full text-xs font-semibold bg-indigo-100 text-indigo-700">
                {filteredScheduledCourses.length}
              </span>
              {filteredScheduledCourses.length !== scheduledCourses.length && (
                <span className="text-xs text-slate-400">
                  sur {scheduledCourses.length}
                </span>
              )}
              {filterClassId && selectedClassName && (
                <span className="text-xs text-indigo-600 bg-indigo-50 border border-indigo-100 px-2 py-0.5 rounded-full font-medium">
                  {selectedClassName}
                </span>
              )}
              {filterStatus !== "all" && <EtatBadge etat={filterStatus} />}
            </div>

            {/* 3-way view mode switch: Par classe | Grille | Liste */}
            <div className="flex items-center rounded-lg border border-slate-200 overflow-hidden flex-shrink-0">
              {[
                { key: "grouped", icon: faLayerGroup, label: "Par classe" },
                { key: "grid", icon: faTableCells, label: "Grille" },
                { key: "list", icon: faList, label: "Liste" },
              ].map((m) => (
                <button
                  key={m.key}
                  type="button"
                  onClick={() => setViewMode(m.key)}
                  title={m.label}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium transition-colors ${viewMode === m.key
                      ? "bg-indigo-600 text-white"
                      : "bg-white text-slate-600 hover:bg-slate-50"
                    }`}
                >
                  <FontAwesomeIcon icon={m.icon} style={{ fontSize: 11 }} />
                  <span className="hidden sm:inline">{m.label}</span>
                </button>
              ))}
            </div>
          </div>

          {filteredScheduledCourses.length === 0 ? (
            <div className="text-center py-12 px-4">
              <div className="w-14 h-14 mx-auto mb-3 rounded-full bg-slate-100 flex items-center justify-center">
                <FontAwesomeIcon
                  icon={faCalendarPlus}
                  className="text-slate-400"
                  style={{ fontSize: 24 }}
                />
              </div>
              <p className="text-slate-700 font-semibold text-sm sm:text-base">
                {hasFilters
                  ? "Aucun cours programmé trouvé"
                  : !showPast && scheduledCourses.length > 0
                    ? "Aucun cours à venir"
                    : "Aucun cours programmé"}
              </p>
              <p className="text-slate-500 text-xs sm:text-sm mt-1 max-w-md mx-auto">
                {hasFilters
                  ? "Essayez de modifier vos filtres ou d'inclure les cours passés."
                  : !showPast && scheduledCourses.length > 0
                    ? "Activez « Inclure les passés » pour voir les sessions antérieures, ou programmez une nouvelle session."
                    : "Commencez par programmer votre premier cours pour vos classes."}
              </p>
              <div className="mt-4 flex items-center justify-center gap-2 flex-wrap">
                {!showPast && scheduledCourses.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowPast(true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 transition-colors"
                  >
                    <FontAwesomeIcon icon={faClock} style={{ fontSize: 12 }} />
                    Afficher les cours passés
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleScheduleCourse(filterClassId || null)}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold text-white hover:opacity-95 shadow-sm"
                  style={{
                    background: "linear-gradient(135deg, #4f46e5, #7c3aed)",
                  }}
                >
                  <FontAwesomeIcon icon={faPlus} style={{ fontSize: 13 }} />
                  {filterClassId
                    ? "Programmer un cours pour cette classe"
                    : "Programmer un cours"}
                </button>
              </div>
            </div>
          ) : viewMode === "grouped" ? (
            <div>
              {groupedByClass.map((cls) => {
                const clsKey = `cls-${cls.id}`;
                const isFolded = !!collapsed[clsKey];
                const liveCount = cls.items.filter(
                  (i) => i.etatCoursProgramme === "EN_COURS",
                ).length;
                return (
                  <div
                    key={clsKey}
                    className="border-b border-slate-100 last:border-0"
                  >
                    <div className="flex items-center gap-2 px-4 py-2.5 bg-slate-50 hover:bg-slate-100/80 transition-colors">
                      <button
                        type="button"
                        onClick={() => toggleSection(clsKey)}
                        className="flex items-center gap-2 flex-1 min-w-0 text-left"
                      >
                        <FontAwesomeIcon
                          icon={isFolded ? faChevronRight : faChevronDown}
                          className="text-slate-400 flex-shrink-0"
                          style={{ fontSize: 11 }}
                        />
                        <FontAwesomeIcon
                          icon={faUsers}
                          className="text-cyan-600 flex-shrink-0"
                          style={{ fontSize: 13 }}
                        />
                        <span className="font-semibold text-sm text-slate-800 truncate">
                          {cls.nom}
                        </span>
                        {liveCount > 0 && (
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-green-100 text-green-700 flex-shrink-0">
                            {liveCount} en cours
                          </span>
                        )}
                      </button>
                      <span className="text-xs text-slate-500 flex-shrink-0">
                        {cls.items.length} cours
                      </span>
                      {cls.id !== "__none__" && (
                        <button
                          type="button"
                          onClick={() => handleScheduleCourse(cls.id)}
                          className="ml-1 inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium text-indigo-600 hover:bg-indigo-50 transition-colors flex-shrink-0"
                          title={`Programmer un cours pour ${cls.nom}`}
                        >
                          <FontAwesomeIcon icon={faPlus} style={{ fontSize: 10 }} />
                          <span className="hidden sm:inline">Programmer</span>
                        </button>
                      )}
                    </div>
                    {!isFolded && (
                      <div className="divide-y divide-slate-100">
                        {cls.items.map((sc) => renderRow(sc, `${clsKey}-`))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : viewMode === "grid" ? (
            <div className="p-3 sm:p-4 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3 sm:gap-4">
              {pagedCourses.map((sc) => {
                const owner = canManage(sc);
                const scClasses = getScheduledClasses(sc);
                return (
                  <div
                    key={sc.id}
                    className="bg-white border border-slate-200/80 rounded-xl p-4 shadow-sm hover:shadow-md transition-all flex flex-col"
                  >
                    <div className="flex items-center justify-between gap-2 mb-3">
                      {owner ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-indigo-50 border border-indigo-100 rounded-full text-xs font-semibold text-indigo-700">
                          <FontAwesomeIcon icon={faUserCheck} style={{ fontSize: 10 }} />
                          Votre cours
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-amber-50 border border-amber-100 rounded-full text-xs font-semibold text-amber-700 truncate max-w-[180px]">
                          <FontAwesomeIcon icon={faUsers} style={{ fontSize: 10 }} />
                          <span className="truncate">
                            {sc.professeurNom || "Autre professeur"}
                          </span>
                        </span>
                      )}
                      <EtatBadge etat={sc.etatCoursProgramme} />
                    </div>

                    <div className="flex items-start gap-3 mb-3">
                      <div className="w-10 h-10 bg-gradient-to-br from-indigo-500 to-purple-600 rounded-xl flex items-center justify-center text-white font-bold text-xs flex-shrink-0">
                        {getInitials(sc.cours?.titre)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <h3 className="font-bold text-slate-900 text-sm leading-snug break-words">
                          {sc.cours?.titre || sc.titre || "Cours sans titre"}
                        </h3>
                        {scClasses.length > 0 && (
                          <p className="text-xs text-cyan-700 font-medium mt-0.5 truncate">
                            {scClasses.map((c) => c.nom).join(", ")}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="space-y-1.5 mb-3 flex-1 text-xs text-slate-600">
                      {sc.dateCoursPrevue && (
                        <div className="flex items-center gap-2">
                          <FontAwesomeIcon
                            icon={faCalendarDays}
                            className="text-slate-400 w-3.5"
                          />
                          <span>Prévu : {fmtDateTime(sc.dateCoursPrevue)}</span>
                        </div>
                      )}
                      {sc.etatCoursProgramme !== "PLANIFIE" &&
                        sc.dateDebutEffectif && (
                          <div className="flex items-center gap-2 text-emerald-600">
                            <FontAwesomeIcon icon={faClock} className="w-3.5" />
                            <span>Début : {fmtTime(sc.dateDebutEffectif)}</span>
                          </div>
                        )}
                      {sc.etatCoursProgramme === "TERMINE" &&
                        sc.dateFinEffectif && (
                          <div className="flex items-center gap-2 text-slate-500">
                            <FontAwesomeIcon icon={faClock} className="w-3.5" />
                            <span>Fin : {fmtTime(sc.dateFinEffectif)}</span>
                          </div>
                        )}
                      {sc.lieu && (
                        <div className="flex items-center gap-2">
                          <FontAwesomeIcon
                            icon={faLocationDot}
                            className="text-slate-400 w-3.5"
                          />
                          <span className="truncate">{sc.lieu}</span>
                        </div>
                      )}
                      {sc.description && (
                        <p className="text-slate-500 line-clamp-2 pt-1 break-words">
                          {sc.description}
                        </p>
                      )}
                    </div>

                    <div className="pt-3 border-t border-slate-100 mt-auto">
                      {renderActionButtons(sc)}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {pagedCourses.map((sc) => renderRow(sc))}
            </div>
          )}

          {/* ── Pagination (for Grille and Liste modes) ── */}
          {viewMode !== "grouped" &&
            filteredScheduledCourses.length > PAGE_SIZE && (
              <div className="flex items-center justify-between px-4 py-3 border-t border-slate-100 bg-slate-50/50 flex-wrap gap-2">
                <span className="text-xs text-slate-500">
                  {filteredScheduledCourses.length} résultat
                  {filteredScheduledCourses.length !== 1 ? "s" : ""} · page{" "}
                  {safePage}/{totalPages}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={safePage === 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 disabled:opacity-40 hover:bg-white hover:border-indigo-300 hover:text-indigo-600 transition-colors"
                  >
                    ‹ Préc.
                  </button>
                  {Array.from({ length: totalPages }, (_, i) => i + 1)
                    .filter(
                      (p) =>
                        p === 1 ||
                        p === totalPages ||
                        Math.abs(p - safePage) <= 1,
                    )
                    .reduce((acc, p, i, arr) => {
                      if (i > 0 && p - arr[i - 1] > 1) acc.push("…");
                      acc.push(p);
                      return acc;
                    }, [])
                    .map((p, i) =>
                      p === "…" ? (
                        <span
                          key={`e${i}`}
                          className="px-1.5 text-xs text-slate-400"
                        >
                          …
                        </span>
                      ) : (
                        <button
                          key={p}
                          type="button"
                          onClick={() => setCurrentPage(p)}
                          className={`px-2.5 py-1.5 text-xs rounded-lg border transition-colors ${p === safePage
                              ? "bg-indigo-600 text-white border-indigo-600"
                              : "border-slate-200 hover:bg-white hover:border-indigo-300 hover:text-indigo-600"
                            }`}
                        >
                          {p}
                        </button>
                      ),
                    )}
                  <button
                    type="button"
                    disabled={safePage === totalPages}
                    onClick={() =>
                      setCurrentPage((p) => Math.min(totalPages, p + 1))
                    }
                    className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 disabled:opacity-40 hover:bg-white hover:border-indigo-300 hover:text-indigo-600 transition-colors"
                  >
                    Suiv. ›
                  </button>
                </div>
              </div>
            )}
        </div>

        {/* ── Busy overlay ── */}
        {actionLoading && (
          <div className="fixed inset-0 bg-black/20 backdrop-blur-sm flex items-center justify-center z-50">
            <div className="bg-white rounded-xl p-4 shadow-2xl flex items-center gap-3">
              <div className="w-6 h-6 border-3 border-indigo-200 border-t-indigo-600 rounded-full animate-spin" />
              <p className="text-slate-700 font-medium text-sm">
                Traitement en cours…
              </p>
            </div>
          </div>
        )}

        {/* ── Session Launcher Modal ── */}
        {showLauncher && launcherCourse && (
          <SessionLauncher
            cours={launcherCourse.cours}
            loading={launchLoading}
            onStart={handleLaunchSession}
            onClose={() => {
              setShowLauncher(false);
              setLauncherCourse(null);
            }}
          />
        )}

        {/* ── Detail Modal ── */}
        {showViewModal && selectedScheduledCourse && (
          <CoursProgrammerViewModal
            scheduledCourse={selectedScheduledCourse}
            onClose={() => {
              setShowViewModal(false);
              setSelectedScheduledCourse(null);
            }}
            onEdit={handleEditSchedule}
            onStart={handleStartCourse}
            onEnd={handleEndCourse}
            onCancel={handleCancelCourse}
            classes={classes}
            currentUserId={professorId}
          />
        )}
      </div>

      {/* ── Delete Confirmation Modal ── */}
      {confirmDeleteId && (
        <div className="fixed inset-0 z-[1200] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-2xl p-6 w-full max-w-sm">
            <div className="w-12 h-12 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <FontAwesomeIcon
                icon={faTrashCan}
                className="w-6 h-6 text-red-600"
              />
            </div>
            <h3 className="text-lg font-bold text-gray-900 text-center mb-2">
              Supprimer le cours programmé
            </h3>
            <p className="text-sm text-gray-500 text-center mb-6">
              Cette action est irréversible. Le cours programmé sera
              définitivement supprimé.
            </p>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setConfirmDeleteId(null)}
                className="flex-1 py-2.5 text-gray-600 font-semibold text-sm bg-gray-100 hover:bg-gray-200 rounded-xl transition-all"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={() => handleDeleteCourse(confirmDeleteId)}
                disabled={actionLoading}
                className="flex-1 py-2.5 bg-red-600 hover:bg-red-700 text-white font-semibold text-sm rounded-xl transition-all disabled:opacity-50"
              >
                {actionLoading ? "Suppression..." : "Supprimer"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Cancel Confirmation Modal ── */}
      {confirmCancelId && (
        <div className="fixed inset-0 z-[1200] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-2xl p-6 w-full max-w-sm">
            <div className="w-12 h-12 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <FontAwesomeIcon
                icon={faCircleXmark}
                className="w-6 h-6 text-red-600"
              />
            </div>
            <h3 className="text-lg font-bold text-gray-900 text-center mb-2">
              Annuler le cours programmé
            </h3>
            <p className="text-sm text-gray-500 text-center mb-6">
              Êtes-vous sûr de vouloir annuler ce cours ? Cette action est
              irréversible.
            </p>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setConfirmCancelId(null)}
                className="flex-1 py-2.5 text-gray-600 font-semibold text-sm bg-gray-100 hover:bg-gray-200 rounded-xl transition-all"
              >
                Retour
              </button>
              <button
                type="button"
                onClick={() => {
                  handleCancelCourse(
                    confirmCancelId,
                    "Annulé par le professeur",
                  );
                  setConfirmCancelId(null);
                }}
                disabled={actionLoading}
                className="flex-1 py-2.5 bg-red-600 hover:bg-red-700 text-white font-semibold text-sm rounded-xl transition-all disabled:opacity-50"
              >
                {actionLoading ? "Annulation..." : "Confirmer"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CoursProgrammerContent;
