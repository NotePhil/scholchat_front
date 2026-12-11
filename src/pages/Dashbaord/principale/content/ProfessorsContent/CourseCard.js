import React from "react";
import { useNavigate } from "react-router-dom";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faBoxArchive,
  faCalendarDays,
  faCalendarPlus,
  faCircleCheck,
  faCircleExclamation,
  faClock,
  faEye,
  faFileLines,
  faPen,
  faShareNodes,
  faTrashCan,
  faUsers,
} from "@fortawesome/free-solid-svg-icons";
const CourseCard = ({ course, onView, onEdit, onSchedule, getInitials }) => {
  const navigate = useNavigate();
  const handleSchedule = () => {
    if (onSchedule) {
      onSchedule(course);
      return;
    }
    navigate("/schoolchat/Principal/ProfessorDashboard/schedule-course", {
      state: {
        course,
      },
    });
  };
  const getStatusBadge = (status) => {
    const badges = {
      BROUILLON: "bg-yellow-50 text-yellow-700 border-yellow-200",
      EN_ATTENTE_VALIDATION: "bg-blue-50 text-blue-700 border-blue-200",
      PUBLIE: "bg-green-50 text-green-700 border-green-200",
      ARCHIVE: "bg-gray-50 text-gray-700 border-gray-200",
    };
    return badges[status] || "bg-gray-50 text-gray-700 border-gray-200";
  };
  const getStatusText = (status) => {
    const texts = {
      BROUILLON: "Brouillon",
      EN_ATTENTE_VALIDATION: "En attente",
      PUBLIE: "Publié",
      ARCHIVE: "Archivé",
    };
    return texts[status] || status;
  };
  const getStatusIcon = (status) => {
    switch (status) {
      case "BROUILLON":
        return (
          <FontAwesomeIcon
            icon={faFileLines}
            className="w-4 h-4 text-yellow-500"
          />
        );
      case "EN_ATTENTE_VALIDATION":
        return (
          <FontAwesomeIcon icon={faClock} className="w-4 h-4 text-blue-500" />
        );
      case "PUBLIE":
        return (
          <FontAwesomeIcon
            icon={faCircleCheck}
            className="w-4 h-4 text-green-500"
          />
        );
      case "ARCHIVE":
        return (
          <FontAwesomeIcon
            icon={faBoxArchive}
            className="w-4 h-4 text-gray-500"
          />
        );
      default:
        return (
          <FontAwesomeIcon
            icon={faCircleExclamation}
            className="w-4 h-4 text-gray-500"
          />
        );
    }
  };
  const formatDate = (dateString) => {
    if (!dateString) return "Non défini";
    return new Date(dateString).toLocaleDateString("fr-FR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };
  return (
    <div className="bg-white/70 backdrop-blur-sm border border-white/50 rounded-2xl p-6 shadow-lg hover:shadow-xl transition-all duration-300 group">
      <div className="flex items-start justify-between mb-4">
        <div className="flex items-center space-x-3">
          <div className="relative">
            <div className="w-12 h-12 bg-gradient-to-r from-indigo-500 to-purple-500 rounded-xl flex items-center justify-center shadow-lg">
              <span className="text-white font-bold text-sm">
                {getInitials(course.titre)}
              </span>
            </div>
            <div className="absolute -top-1 -right-1">
              {getStatusIcon(course.etat)}
            </div>
          </div>
          <div className="flex-1 min-w-0">
            <h3 className="font-semibold text-slate-900 text-sm leading-tight break-words">
              {course.titre}
            </h3>
            <p className="text-xs text-slate-600 truncate mt-1">
              {course.matiere?.nom ||
                course.matieres?.map((m) => m.nom).join(", ") ||
                "Matière non définie"}
            </p>
          </div>
        </div>
      </div>

      <div className="mb-4">
        <span
          className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium border ${getStatusBadge(course.etat)}`}
        >
          {getStatusText(course.etat)}
        </span>
      </div>

      <p className="text-sm text-slate-600 mb-4 line-clamp-2">
        {course.description || "Aucune description disponible"}
      </p>

      <div className="space-y-2 mb-4">
        <div className="flex items-center text-sm text-slate-600">
          <FontAwesomeIcon
            icon={faCalendarDays}
            className="mr-2 text-slate-400"
            style={{
              fontSize: 14,
            }}
          />
          <span>Début: {formatDate(course.dateHeureDebut)}</span>
        </div>
        <div className="flex items-center text-sm text-slate-600">
          <FontAwesomeIcon
            icon={faClock}
            className="mr-2 text-slate-400"
            style={{
              fontSize: 14,
            }}
          />
          <span>Fin: {formatDate(course.dateHeureFin)}</span>
        </div>
        {course.lieu && (
          <div className="flex items-center text-sm text-slate-600">
            <FontAwesomeIcon
              icon={faUsers}
              className="mr-2 text-slate-400"
              style={{
                fontSize: 14,
              }}
            />
            <span className="truncate">{course.lieu}</span>
          </div>
        )}
      </div>

      <div className="flex items-center justify-end space-x-2 pt-4 border-t border-slate-100">
        <button
          onClick={() => onView(course)}
          className="p-2 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-all duration-200"
          title="Voir les détails"
        >
          <FontAwesomeIcon
            icon={faEye}
            style={{
              fontSize: 16,
            }}
          />
        </button>
        <button
          onClick={() => onEdit(course)}
          className="p-2 text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition-all duration-200"
          title="Modifier"
        >
          <FontAwesomeIcon
            icon={faPen}
            style={{
              fontSize: 16,
            }}
          />
        </button>
        <button
          onClick={handleSchedule}
          className="p-2 text-slate-400 hover:text-purple-600 hover:bg-purple-50 rounded-lg transition-all duration-200"
          title="Programmer"
        >
          <FontAwesomeIcon
            icon={faCalendarPlus}
            style={{
              fontSize: 16,
            }}
          />
        </button>
        <button
          className="p-2 text-slate-400 hover:text-amber-600 hover:bg-amber-50 rounded-lg transition-all duration-200"
          title="Partager"
        >
          <FontAwesomeIcon
            icon={faShareNodes}
            style={{
              fontSize: 16,
            }}
          />
        </button>
        <button
          className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-all duration-200"
          title="Supprimer"
        >
          <FontAwesomeIcon
            icon={faTrashCan}
            style={{
              fontSize: 16,
            }}
          />
        </button>
      </div>
    </div>
  );
};
export default CourseCard;
