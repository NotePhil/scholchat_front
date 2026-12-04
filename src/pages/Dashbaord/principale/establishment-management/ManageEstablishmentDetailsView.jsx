import React, { useState, useEffect } from "react";
import {
  Card,
  Button,
  Descriptions,
  Tag,
  Space,
  Spin,
  Alert,
  Form,
  Input,
  Switch,
  Modal,
  Typography,
  Divider,
  Row,
  Col,
  Tabs,
  Table,
  Empty,
  Popconfirm,
  Tooltip,
  Badge,
  message,
} from "antd";
import EstablishmentService from "../../../../services/EstablishmentService";
import gestionnaireService from "../../../../services/GestionnaireService";
import { classService } from "../../../../services/ClassService";
import { scholchatService } from "../../../../services/ScholchatService";
import OffreInfoPanel from "../shared/OffreInfoPanel";
import {
  confirmClassAction,
  getClassActionTexts,
} from "../../../../utils/classActionConfirm";
import UserViewModal from "../modals/UserViewModal";
import ClassRejectModal from "../../../../components/common/ClassRejectModal";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faArrowLeft,
  faArrowsRotate,
  faBuildingColumns,
  faCheck,
  faCircleExclamation,
  faCircleInfo,
  faCopy,
  faEnvelope,
  faEye,
  faFloppyDisk,
  faGear,
  faGlobe,
  faLocationDot,
  faPause,
  faPenToSquare,
  faPlay,
  faPhone,
  faSchool,
  faStop,
  faTrash,
  faUser,
  faUserGroup,
  faXmark,
} from "@fortawesome/free-solid-svg-icons";
import { classEtatLabel } from "../../../../services/ClassService";
const { Title, Text } = Typography;
const { TabPane } = Tabs;
const { confirm } = Modal;
const ManageEstablishmentDetailsView = ({
  establishmentId,
  onBack,
  onRefresh,
  onError,
  onSuccess,
  onUpdate,
  onDelete,
  onEdit,
}) => {
  const [establishment, setEstablishment] = useState(null);
  const [gestionnaire, setGestionnaire] = useState(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [actionLoading, setActionLoading] = useState(null);
  const [error, setError] = useState(null);
  const [successMessage, setSuccessMessage] = useState(null);
  const [form] = Form.useForm();

  // New states for classes and professors
  const [classes, setClasses] = useState([]);
  const [professors, setProfessors] = useState([]);
  const [classesLoading, setClassesLoading] = useState(false);
  const [professorsLoading, setProfessorsLoading] = useState(false);

  // User selection states
  const [users, setUsers] = useState([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [showUserDropdown, setShowUserDropdown] = useState(false);
  const [selectedGestionnaire, setSelectedGestionnaire] = useState(null);

  // Modal states
  const [selectedProfessor, setSelectedProfessor] = useState(null);
  const [isProfessorModalOpen, setIsProfessorModalOpen] = useState(false);
  const [selectedClassView, setSelectedClassView] = useState(null);
  const [isClassViewModalOpen, setIsClassViewModalOpen] = useState(false);
  // Class being rejected (ClassRejectModal open) — null when closed.
  const [classToReject, setClassToReject] = useState(null);
  // Bumped after every action that changes the establishment's classes so the
  // offer panel silently re-reads its "Classes x / max" counter.
  const [offreRefreshKey, setOffreRefreshKey] = useState(0);
  const bumpOffreRefresh = () => setOffreRefreshKey((k) => k + 1);
  const [codeCopied, setCodeCopied] = useState(false);
  const handleCopyCode = async () => {
    const code = establishment?.codeUnique;
    if (!code) return;
    if (!navigator.clipboard?.writeText) {
      message.error("La copie n'est pas disponible sur ce navigateur.");
      return;
    }
    try {
      await navigator.clipboard.writeText(code);
      setCodeCopied(true);
      setTimeout(() => setCodeCopied(false), 2000);
    } catch (err) {
      message.error("Impossible de copier le code.");
    }
  };
  // Backend message first (e.g. QUOTA_CLASSES_ATTEINT), generic wording otherwise.
  const backendErrorMessage = (error, fallback) => {
    const msg = error?.response?.data?.message;
    return typeof msg === "string" && msg.trim() ? msg : fallback;
  };
  useEffect(() => {
    if (establishmentId) {
      fetchEstablishmentDetails();
      fetchEstablishmentGestionnaire();
      fetchEstablishmentClasses();
      fetchEstablishmentProfessors();
      fetchUsers();
    }
  }, [establishmentId]);
  const detailsRidRef = React.useRef(0);
  const fetchEstablishmentDetails = async () => {
    // Latest établissement wins when establishmentId changes quickly
    const rid = ++detailsRidRef.current;
    try {
      setLoading(true);
      setError(null);
      const data =
        await EstablishmentService.getEstablishmentById(establishmentId);
      if (rid !== detailsRidRef.current) return;
      if (!data) throw new Error("not found");
      setEstablishment(data);

      // Set form values
      form.setFieldsValue({
        nom: data.nom || "",
        localisation: data.localisation || "",
        pays: data.pays || "",
        email: data.email || "",
        telephone: data.telephone || "",
        optionEnvoiMailNewClasse: data.optionEnvoiMailNewClasse || false,
        optionTokenGeneral: data.optionTokenGeneral || false,
      });
    } catch (error) {
      if (rid !== detailsRidRef.current) return;
      console.error("Error fetching establishment details:", error);
      setEstablishment(null);
      setError(
        "Cet établissement n'existe plus ou ne vous est plus accessible.",
      );
    } finally {
      if (rid === detailsRidRef.current) setLoading(false);
    }
  };
  const fetchEstablishmentGestionnaire = async () => {
    try {
      const gestionnaireData =
        await EstablishmentService.getEstablishmentGestionnaire(
          establishmentId,
        );
      setGestionnaire(gestionnaireData);
      setSelectedGestionnaire(gestionnaireData);
    } catch (error) {
      console.error("Error fetching establishment gestionnaire:", error);
    }
  };
  const fetchUsers = async () => {
    try {
      setLoadingUsers(true);
      const usersData = await gestionnaireService.getAllGestionnaires();
      setUsers(usersData);
    } catch (error) {
      console.error("Error fetching gestionnaires:", error);
    } finally {
      setLoadingUsers(false);
    }
  };
  const fetchEstablishmentClasses = async () => {
    try {
      setClassesLoading(true);
      // Fetch all classes and filter by establishment
      const allClasses = await classService.obtenirToutesLesClasses();
      const establishmentClasses = allClasses.filter(
        (classe) =>
          classe.etablissement && classe.etablissement.id === establishmentId,
      );
      setClasses(establishmentClasses);
    } catch (error) {
      console.error("Error fetching establishment classes:", error);
      message.error("Erreur lors du chargement des classes");
    } finally {
      setClassesLoading(false);
    }
  };
  const fetchEstablishmentProfessors = async () => {
    try {
      setProfessorsLoading(true);
      // Fetch all professors and filter by those who moderate classes in this establishment
      const allClasses = await classService.obtenirToutesLesClasses();
      const establishmentClasses = allClasses.filter(
        (classe) =>
          classe.etablissement && classe.etablissement.id === establishmentId,
      );

      // Get unique professors who moderate classes in this establishment
      const professorIds = new Set();
      const professorsList = [];
      establishmentClasses.forEach((classe) => {
        if (
          classe.moderator &&
          classe.moderator.id &&
          !professorIds.has(classe.moderator.id)
        ) {
          professorIds.add(classe.moderator.id);
          professorsList.push({
            ...classe.moderator,
            moderatedClassesInEstablishment: establishmentClasses.filter(
              (c) => c.moderator && c.moderator.id === classe.moderator.id,
            ).length,
          });
        }
      });
      setProfessors(professorsList);
    } catch (error) {
      console.error("Error fetching establishment professors:", error);
      message.error("Erreur lors du chargement des professeurs");
    } finally {
      setProfessorsLoading(false);
    }
  };
  const handleRefresh = async () => {
    setRefreshing(true);
    await Promise.all([
      fetchEstablishmentDetails(),
      fetchEstablishmentGestionnaire(),
      fetchEstablishmentClasses(),
      fetchEstablishmentProfessors(),
    ]);
    bumpOffreRefresh();
    setRefreshing(false);
    setSuccessMessage("Données actualisées avec succès");
    setTimeout(() => setSuccessMessage(null), 3000);
  };
  const handleEdit = () => {
    if (onEdit) {
      onEdit(establishment);
    } else {
      setEditing(true);
      setError(null);
      setSuccessMessage(null);
      setSelectedGestionnaire(gestionnaire);
    }
  };
  const handleCancelEdit = () => {
    setEditing(false);
    setError(null);
    setShowUserDropdown(false);
    setSelectedGestionnaire(gestionnaire);
    // Reset form to original values
    form.setFieldsValue({
      nom: establishment.nom || "",
      localisation: establishment.localisation || "",
      pays: establishment.pays || "",
      email: establishment.email || "",
      telephone: establishment.telephone || "",
      optionEnvoiMailNewClasse: establishment.optionEnvoiMailNewClasse || false,
      optionTokenGeneral: establishment.optionTokenGeneral || false,
    });
  };
  const handleSave = async () => {
    try {
      setSaving(true);
      setActionLoading("save");
      setError(null);
      const values = await form.validateFields();
      if (!selectedGestionnaire) {
        setError("Un gestionnaire est requis");
        return;
      }

      // Validate data
      const validation = EstablishmentService.validateEstablishment(values);
      if (!validation.isValid) {
        setError(validation.errors.join(", "));
        return;
      }
      const updateData = {
        ...values,
        gestionnaire: {
          type: selectedGestionnaire.type,
          id: selectedGestionnaire.id,
        },
      };
      await onUpdate(establishmentId, updateData);
      setEstablishment({
        ...establishment,
        ...values,
      });
      setGestionnaire(selectedGestionnaire);
      setEditing(false);
      setSuccessMessage("Établissement mis à jour avec succès");
      setTimeout(() => setSuccessMessage(null), 3000);
    } catch (error) {
      console.error("Error saving establishment:", error);
      setError("Erreur lors de la sauvegarde");
    } finally {
      setSaving(false);
      setActionLoading(null);
    }
  };
  const handleDelete = () => {
    confirm({
      title: "Supprimer l'établissement",
      icon: <FontAwesomeIcon icon={faCircleExclamation} />,
      content: `Êtes-vous sûr de vouloir supprimer l'établissement "${establishment?.nom}" ? Cette action est irréversible.`,
      okText: "Supprimer",
      okType: "danger",
      cancelText: "Annuler",
      onOk: async () => {
        try {
          setActionLoading("delete");
          await onDelete(establishmentId);
          onBack(); // Go back to list after successful deletion
        } catch (error) {
          console.error("Error deleting establishment:", error);
          setError("Erreur lors de la suppression");
        } finally {
          setActionLoading(null);
        }
      },
    });
  };

  // Class actions — each one asks for confirmation first (shared wording
  // with mobile, see utils/classActionConfirm).
  const handleApproveClass = (cls) => {
    const texts = getClassActionTexts("approve", cls.nom);
    confirmClassAction({
      action: "approve",
      className: cls.nom,
      onConfirm: async () => {
        try {
          setActionLoading(`approve-${cls.id}`);
          await classService.approuverClasse(cls.id);
          message.success(texts.success);
          fetchEstablishmentClasses();
          bumpOffreRefresh();
        } catch (error) {
          console.error("Error approving class:", error);
          message.error(backendErrorMessage(error, texts.error));
        } finally {
          setActionLoading(null);
        }
      },
    });
  };
  // Activate / deactivate a class (same action as the mobile app). Activation is refused by the
  // server when the offer's class quota is reached: its message is shown.
  const handleToggleClassState = async (cls) => {
    const newEtat = cls.etat === "ACTIF" ? "INACTIF" : "ACTIF";
    try {
      setActionLoading(`toggle-${cls.id}`);
      await classService.modifierClasse(cls.id, { etat: newEtat });
      message.success(
        newEtat === "ACTIF" ? "Classe activée." : "Classe désactivée.",
      );
      fetchEstablishmentClasses();
      bumpOffreRefresh();
    } catch (error) {
      console.error("Error toggling class state:", error);
      message.error(
        backendErrorMessage(error, "Échec de la mise à jour de la classe."),
      );
    } finally {
      setActionLoading(null);
    }
  };
  // Rejet d'une classe en attente : le motif (libellé, ou « Autre : commentaire ») est choisi dans
  // ClassRejectModal puis envoyé au serveur, qui le reprend dans la notification du professeur.
  const handleRejectClass = (cls) => {
    setClassToReject(cls);
  };
  const confirmRejectClass = async (motif) => {
    const cls = classToReject;
    if (!cls) return;
    const texts = getClassActionTexts("reject", cls.nom);
    try {
      setActionLoading(`reject-${cls.id}`);
      await classService.rejeterClasse(cls.id, motif);
    } catch (error) {
      console.error("Error rejecting class:", error);
      // Rethrown: the modal stays open and shows the message inline.
      throw new Error(backendErrorMessage(error, texts.error));
    } finally {
      setActionLoading(null);
    }
    setClassToReject(null);
    message.success(texts.success);
    fetchEstablishmentClasses();
    bumpOffreRefresh();
  };
  const handleDeleteClass = (cls) => {
    const texts = getClassActionTexts("delete", cls.nom);
    confirmClassAction({
      action: "delete",
      className: cls.nom,
      onConfirm: async () => {
        try {
          setActionLoading(`delete-${cls.id}`);
          await classService.supprimerClasse(cls.id);
          message.success(texts.success);
          fetchEstablishmentClasses();
          bumpOffreRefresh();
        } catch (error) {
          console.error("Error deleting class:", error);
          message.error(backendErrorMessage(error, texts.error));
        } finally {
          setActionLoading(null);
        }
      },
    });
  };

  // Class actions
  const handleViewClass = async (classId) => {
    try {
      const classData = await classService.obtenirClasseParId(classId);
      setSelectedClassView(classData);
      setIsClassViewModalOpen(true);
    } catch (error) {
      console.error("Error fetching class details:", error);
      message.error("Erreur lors du chargement des détails de la classe");
    }
  };
  const handleCloseClassViewModal = () => {
    setIsClassViewModalOpen(false);
    setSelectedClassView(null);
  };

  // Professor actions
  const handleViewProfessor = async (professorId) => {
    try {
      // Fetch the complete professor data
      const professorData =
        await scholchatService.getProfessorById(professorId);
      setSelectedProfessor(professorData);
      setIsProfessorModalOpen(true);
    } catch (error) {
      console.error("Error fetching professor details:", error);
      message.error("Erreur lors du chargement des détails du professeur");
    }
  };
  const handleCloseProfessorModal = () => {
    setIsProfessorModalOpen(false);
    setSelectedProfessor(null);
  };
  const handleProfessorModalSuccess = () => {
    // Refresh the professors list after successful action
    fetchEstablishmentProfessors();
    handleCloseProfessorModal();
  };
  const handleDeleteProfessor = async (professorId) => {
    confirm({
      title: "Supprimer le professeur",
      content: "Êtes-vous sûr de vouloir supprimer ce professeur ?",
      okText: "Supprimer",
      okType: "danger",
      cancelText: "Annuler",
      onOk: async () => {
        try {
          setActionLoading(`delete-prof-${professorId}`);
          await scholchatService.deleteProfessor(professorId);
          message.success("Professeur supprimé avec succès");
          fetchEstablishmentProfessors();
        } catch (error) {
          console.error("Error deleting professor:", error);
          message.error("Erreur lors de la suppression du professeur");
        } finally {
          setActionLoading(null);
        }
      },
    });
  };
  const getStatusTag = (establishment) => {
    // Assuming we determine status based on data completeness
    const hasRequiredInfo =
      establishment.nom && establishment.localisation && establishment.pays;
    return (
      <Tag color={hasRequiredInfo ? "success" : "warning"}>
        {hasRequiredInfo ? "Actif" : "Incomplet"}
      </Tag>
    );
  };
  const getClassStatusTag = (status) => {
    switch (status) {
      case "ACTIF":
        return <Tag color="green">Actif</Tag>;
      case "EN_ATTENTE_APPROBATION":
        return <Tag color="orange">En attente</Tag>;
      case "INACTIF":
        return <Tag color="red">Inactif</Tag>;
      default:
        return <Tag color="default">{classEtatLabel(status)}</Tag>;
    }
  };
  const getProfessorStatusTag = (status) => {
    switch (status) {
      case "ACTIVE":
        return <Tag color="green">Actif</Tag>;
      case "AWAITING_VALIDATION":
        return <Tag color="orange">En attente</Tag>;
      case "INACTIVE":
        return <Tag color="red">Inactif</Tag>;
      default:
        return <Tag color="default">{status}</Tag>;
    }
  };

  // Table columns for classes
  const classColumns = [
    {
      title: "Nom",
      dataIndex: "nom",
      key: "nom",
      render: (text, record) => (
        <div>
          <Text strong>{text}</Text>
          {record.codeEtablissementUtilise != null && (
            <div>
              <Text
                type="secondary"
                style={{
                  fontSize: 12,
                }}
              >
                {record.codeEtablissementUtilise
                  ? `Créée avec le code établissement ${record.codeEtablissementUtilise}`
                  : "Créée sans code établissement"}
              </Text>
            </div>
          )}
        </div>
      ),
    },
    {
      title: "Niveau",
      dataIndex: "niveau",
      key: "niveau",
    },
    {
      title: "Code d'activation",
      dataIndex: "codeActivation",
      key: "codeActivation",
      render: (text) => <Text code>{text}</Text>,
    },
    {
      title: "Statut",
      dataIndex: "etat",
      key: "etat",
      render: (status) => getClassStatusTag(status),
    },
    {
      title: "Date de création",
      dataIndex: "dateCreation",
      key: "dateCreation",
      render: (date) => new Date(date).toLocaleDateString("fr-FR"),
    },
    {
      title: "Actions",
      key: "actions",
      render: (_, record) => (
        <Space size="small">
          <Tooltip title="Voir">
            <Button
              type="text"
              size="small"
              icon={<FontAwesomeIcon icon={faEye} />}
              onClick={() => handleViewClass(record.id)}
            />
          </Tooltip>
          {record.etat === "EN_ATTENTE_APPROBATION" && (
            <>
              <Tooltip title="Approuver">
                <Button
                  type="text"
                  size="small"
                  icon={<FontAwesomeIcon icon={faCheck} />}
                  loading={actionLoading === `approve-${record.id}`}
                  disabled={!!actionLoading}
                  onClick={() => handleApproveClass(record)}
                  style={{
                    color: "#52c41a",
                  }}
                />
              </Tooltip>
              <Tooltip title="Rejeter">
                <Button
                  type="text"
                  size="small"
                  icon={<FontAwesomeIcon icon={faStop} />}
                  loading={actionLoading === `reject-${record.id}`}
                  disabled={!!actionLoading}
                  onClick={() => handleRejectClass(record)}
                  style={{
                    color: "#ff4d4f",
                  }}
                />
              </Tooltip>
            </>
          )}
          {record.etat !== "EN_ATTENTE_APPROBATION" && (
            <Tooltip title={record.etat === "ACTIF" ? "Désactiver" : "Activer"}>
              <Button
                type="text"
                size="small"
                aria-label={record.etat === "ACTIF" ? "Désactiver" : "Activer"}
                icon={
                  <FontAwesomeIcon
                    icon={record.etat === "ACTIF" ? faPause : faPlay}
                  />
                }
                loading={actionLoading === `toggle-${record.id}`}
                disabled={!!actionLoading}
                onClick={() => handleToggleClassState(record)}
                style={{
                  color: record.etat === "ACTIF" ? "#d97706" : "#52c41a",
                }}
              />
            </Tooltip>
          )}
          <Tooltip title="Supprimer">
            <Button
              type="text"
              size="small"
              icon={<FontAwesomeIcon icon={faTrash} />}
              loading={actionLoading === `delete-${record.id}`}
              disabled={!!actionLoading}
              onClick={() => handleDeleteClass(record)}
              danger
            />
          </Tooltip>
        </Space>
      ),
    },
  ];

  // Table columns for professors
  const professorColumns = [
    {
      title: "Nom",
      key: "name",
      render: (_, record) => (
        <div>
          <Text strong>
            {record.nom} {record.prenom}
          </Text>
          <br />
          <Text
            type="secondary"
            style={{
              fontSize: "12px",
            }}
          >
            {record.email}
          </Text>
        </div>
      ),
    },
    {
      title: "Téléphone",
      dataIndex: "telephone",
      key: "telephone",
    },
    {
      title: "Classes modérées",
      dataIndex: "moderatedClassesInEstablishment",
      key: "moderatedClasses",
      render: (count) => (
        <Badge
          count={count}
          showZero
          style={{
            backgroundColor: "#1890ff",
          }}
        />
      ),
    },
    {
      title: "Statut",
      dataIndex: "etat",
      key: "etat",
      render: (status) => getProfessorStatusTag(status),
    },
    {
      title: "Actions",
      key: "actions",
      render: (_, record) => (
        <Space size="small">
          <Tooltip title="Voir">
            <Button
              type="text"
              size="small"
              icon={<FontAwesomeIcon icon={faEye} />}
              onClick={() => handleViewProfessor(record.id)}
            />
          </Tooltip>
          <Tooltip title="Supprimer">
            <Popconfirm
              title="Supprimer le professeur"
              description="Êtes-vous sûr de vouloir supprimer ce professeur ?"
              onConfirm={() => handleDeleteProfessor(record.id)}
              okText="Oui"
              cancelText="Non"
            >
              <Button
                type="text"
                size="small"
                icon={<FontAwesomeIcon icon={faTrash} />}
                loading={actionLoading === `delete-prof-${record.id}`}
                danger
              />
            </Popconfirm>
          </Tooltip>
        </Space>
      ),
    },
  ];
  if (loading) {
    return (
      <div className="flex justify-center items-center min-h-96">
        <Spin size="large" />
        <span className="ml-3">
          Chargement des détails de l'établissement...
        </span>
      </div>
    );
  }
  if (!establishment) {
    return (
      <div className="p-6">
        <Alert
          message="Impossible de charger les détails de l'établissement"
          description={error || "Une erreur est survenue lors du chargement"}
          type="error"
          showIcon
          action={
            <Space>
              <Button size="small" onClick={handleRefresh}>
                Réessayer
              </Button>
              <Button size="small" type="primary" onClick={onBack}>
                Retour à la liste
              </Button>
            </Space>
          }
        />
      </div>
    );
  }
  return (
    <div className="p-6 max-w-7xl mx-auto">
      {/* Header - Made Responsive */}
      <div className="mb-6">
        <div className="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-4">
          <div className="flex items-center gap-3">
            <Button
              icon={<FontAwesomeIcon icon={faArrowLeft} />}
              onClick={onBack}
              type="text"
            />
            <div>
              <h2 className="text-2xl font-bold m-0">
                Gestion de l'établissement
              </h2>
              <p className="text-gray-500 m-0">{establishment.nom}</p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              icon={<FontAwesomeIcon icon={faArrowsRotate} />}
              onClick={handleRefresh}
              loading={refreshing}
              type="default"
            >
              Actualiser
            </Button>

            {editing ? (
              <>
                <Button
                  icon={<FontAwesomeIcon icon={faXmark} />}
                  onClick={handleCancelEdit}
                  disabled={saving}
                >
                  Annuler
                </Button>
                <Button
                  type="primary"
                  icon={<FontAwesomeIcon icon={faFloppyDisk} />}
                  onClick={handleSave}
                  loading={saving}
                >
                  Sauvegarder
                </Button>
              </>
            ) : (
              <>
                <Button
                  icon={<FontAwesomeIcon icon={faPenToSquare} />}
                  onClick={handleEdit}
                  type="primary"
                >
                  Modifier
                </Button>
                {/* Admin only: onDelete is omitted for the gestionnaire. */}
                {onDelete && (
                <Popconfirm
                  title="Êtes-vous sûr de vouloir supprimer cet établissement ?"
                  description="Cette action est irréversible."
                  onConfirm={handleDelete}
                  okText="Oui"
                  cancelText="Non"
                  okButtonProps={{
                    danger: true,
                  }}
                >
                  <Button
                    danger
                    icon={<FontAwesomeIcon icon={faTrash} />}
                    loading={actionLoading === "delete"}
                  >
                    Supprimer
                  </Button>
                </Popconfirm>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      {/* Success Message */}
      {successMessage && (
        <Alert
          message={successMessage}
          type="success"
          showIcon
          closable
          className="mb-4"
        />
      )}

      {/* Error Message */}
      {error && (
        <Alert
          message={error}
          type="error"
          showIcon
          closable
          onClose={() => setError(null)}
          className="mb-4"
        />
      )}

      {/* Establishment Information */}
      <Card title="Informations de l'établissement" className="mb-6">
        <Row gutter={[24, 16]}>
          <Col xs={24} md={12}>
            <Descriptions
              column={1}
              size="small"
              labelStyle={{
                color: "#1a1a1a",
                fontWeight: "700",
              }}
            >
              <Descriptions.Item label="Nom">
                {establishment.nom || "N/A"}
              </Descriptions.Item>
              <Descriptions.Item label="Localisation">
                <Space>
                  <FontAwesomeIcon
                    icon={faLocationDot}
                    style={{
                      color: "#52c41a",
                    }}
                  />
                  <Text>{establishment.localisation || "N/A"}</Text>
                </Space>
              </Descriptions.Item>
              <Descriptions.Item label="Pays">
                <Space>
                  <FontAwesomeIcon
                    icon={faGlobe}
                    style={{
                      color: "#1890ff",
                    }}
                  />
                  <Text>{establishment.pays || "N/A"}</Text>
                </Space>
              </Descriptions.Item>
            </Descriptions>
          </Col>
          <Col xs={24} md={12}>
            <Descriptions
              column={1}
              size="small"
              labelStyle={{
                color: "#1a1a1a",
                fontWeight: "700",
              }}
            >
              <Descriptions.Item label="Email">
                {establishment.email ? (
                  <Space>
                    <FontAwesomeIcon
                      icon={faEnvelope}
                      style={{
                        color: "#faad14",
                      }}
                    />
                    <Text copyable>{establishment.email}</Text>
                  </Space>
                ) : (
                  <Text type="secondary">N/A</Text>
                )}
              </Descriptions.Item>
              <Descriptions.Item label="Téléphone">
                {establishment.telephone ? (
                  <Space>
                    <FontAwesomeIcon
                      icon={faPhone}
                      style={{
                        color: "#13c2c2",
                      }}
                    />
                    <Text copyable>{establishment.telephone}</Text>
                  </Space>
                ) : (
                  <Text type="secondary">N/A</Text>
                )}
              </Descriptions.Item>
              {establishment.codeUnique && (
                <Descriptions.Item label="Code Unique">
                  <div className="flex items-center gap-2">
                    <div className="px-3 py-1 bg-gradient-to-r from-purple-100 to-purple-200 border border-purple-300 rounded-lg">
                      <Text
                        strong
                        style={{
                          color: "#7c3aed",
                          fontSize: "16px",
                        }}
                      >
                        {establishment.codeUnique}
                      </Text>
                    </div>
                    <Button
                      size="small"
                      icon={
                        <FontAwesomeIcon icon={codeCopied ? faCheck : faCopy} />
                      }
                      onClick={handleCopyCode}
                    >
                      {codeCopied ? "Copié" : "Copier"}
                    </Button>
                  </div>
                </Descriptions.Item>
              )}
              <Descriptions.Item label="Statut">
                {getStatusTag(establishment)}
              </Descriptions.Item>
            </Descriptions>
          </Col>
        </Row>

        {/* Gestionnaire Information */}
        {gestionnaire && (
          <>
            <Divider orientation="left">
              <Space>
                <FontAwesomeIcon
                  icon={faUser}
                  style={{
                    color: "#1890ff",
                  }}
                />
                <Text strong>Gestionnaire</Text>
              </Space>
            </Divider>
            <Row gutter={[24, 16]}>
              <Col xs={24} md={12}>
                <Descriptions
                  column={1}
                  size="small"
                  labelStyle={{
                    color: "#1a1a1a",
                    fontWeight: "700",
                  }}
                >
                  <Descriptions.Item label="Nom">
                    <Text strong>
                      {gestionnaire.nom} {gestionnaire.prenom}
                    </Text>
                  </Descriptions.Item>
                  <Descriptions.Item label="Type">
                    <Tag color="blue">{gestionnaire.type}</Tag>
                  </Descriptions.Item>
                  <Descriptions.Item label="Email">
                    <Space>
                      <FontAwesomeIcon
                        icon={faEnvelope}
                        style={{
                          color: "#faad14",
                        }}
                      />
                      <Text copyable>{gestionnaire.email}</Text>
                    </Space>
                  </Descriptions.Item>
                </Descriptions>
              </Col>
              <Col xs={24} md={12}>
                <Descriptions
                  column={1}
                  size="small"
                  labelStyle={{
                    color: "#1a1a1a",
                    fontWeight: "700",
                  }}
                >
                  <Descriptions.Item label="Téléphone">
                    {gestionnaire.telephone ? (
                      <Space>
                        <FontAwesomeIcon
                          icon={faPhone}
                          style={{
                            color: "#13c2c2",
                          }}
                        />
                        <Text copyable>{gestionnaire.telephone}</Text>
                      </Space>
                    ) : (
                      <Text type="secondary">N/A</Text>
                    )}
                  </Descriptions.Item>
                  <Descriptions.Item label="Statut">
                    <Tag
                      color={
                        gestionnaire.etat === "ACTIVE" ? "green" : "orange"
                      }
                    >
                      {gestionnaire.etat}
                    </Tag>
                  </Descriptions.Item>
                  <Descriptions.Item label="Adresse">
                    {gestionnaire.adresse || <Text type="secondary">N/A</Text>}
                  </Descriptions.Item>
                </Descriptions>
              </Col>
            </Row>
          </>
        )}
      </Card>

      {/* Options de configuration — lecture seule, visibles sans passer par « Modifier » */}
      {!editing && (
        <Card
          title={
            <Space>
              <FontAwesomeIcon icon={faGear} style={{ color: "#1890ff" }} />
              <span>Options de configuration</span>
            </Space>
          }
          className="mb-6"
        >
          <Row gutter={[16, 16]}>
            {[
              {
                key: "validation",
                icon: faEnvelope,
                label: "Validation nouvelle classe",
                active: establishment.optionEnvoiMailNewClasse === true,
                hint: establishment.optionEnvoiMailNewClasse
                  ? "Chaque nouvelle classe doit être validée par l'établissement avant d'être active."
                  : "Les nouvelles classes sont actives dès leur création, sans validation.",
              },
              {
                key: "code",
                icon: faBuildingColumns,
                label: "Code unique",
                active: establishment.optionTokenGeneral === true,
                hint: establishment.optionTokenGeneral
                  ? "Le code unique de l'établissement est exigé pour y créer une classe."
                  : "Aucun code unique n'est exigé pour créer une classe dans l'établissement.",
              },
            ].map((option) => (
              <Col xs={24} md={12} key={option.key}>
                <div className="h-full p-4 bg-gray-50 border border-gray-200 rounded-lg">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2 min-w-0">
                      <FontAwesomeIcon
                        icon={option.icon}
                        className="text-gray-500 flex-shrink-0"
                      />
                      <span className="font-semibold text-gray-800">
                        {option.label}
                      </span>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold flex-shrink-0 ${
                        option.active
                          ? "bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300"
                          : "bg-gray-200 text-gray-600 dark:bg-gray-700 dark:text-gray-300"
                      }`}
                    >
                      <FontAwesomeIcon icon={option.active ? faCheck : faXmark} />
                      {option.active ? "Activée" : "Désactivée"}
                    </span>
                  </div>
                  <p className="text-xs text-gray-500 mt-2 mb-0">{option.hint}</p>
                </div>
              </Col>
            ))}
          </Row>
        </Card>
      )}

      {/* Offre / Forfait */}
      <div className="mb-6">
        <OffreInfoPanel
          type="ETABLISSEMENT"
          entityId={establishmentId}
          isDark={false}
          refreshKey={offreRefreshKey}
        />
      </div>

      {/* Edit Form */}
      {editing ? (
        <Card title="Modifier les informations" className="mb-6">
          <Form form={form} layout="vertical" onFinish={handleSave}>
            <Row gutter={[24, 24]}>
              <Col xs={24} lg={12}>
                <Card
                  title={
                    <Space>
                      <FontAwesomeIcon icon={faBuildingColumns} />
                      <span>Informations Générales</span>
                    </Space>
                  }
                  size="small"
                >
                  <Form.Item
                    name="nom"
                    label="Nom de l'établissement"
                    rules={[
                      {
                        required: true,
                        message: "Le nom est requis",
                      },
                      {
                        min: 2,
                        message: "Le nom doit contenir au moins 2 caractères",
                      },
                    ]}
                  >
                    <Input
                      prefix={<FontAwesomeIcon icon={faBuildingColumns} />}
                      placeholder="Nom de l'établissement"
                    />
                  </Form.Item>

                  <Form.Item
                    name="localisation"
                    label="Localisation"
                    rules={[
                      {
                        required: true,
                        message: "La localisation est requise",
                      },
                    ]}
                  >
                    <Input
                      prefix={<FontAwesomeIcon icon={faLocationDot} />}
                      placeholder="Adresse ou localisation"
                    />
                  </Form.Item>

                  <Form.Item
                    name="pays"
                    label="Pays"
                    rules={[
                      {
                        required: true,
                        message: "Le pays est requis",
                      },
                    ]}
                  >
                    <Input
                      prefix={<FontAwesomeIcon icon={faGlobe} />}
                      placeholder="Pays"
                    />
                  </Form.Item>
                </Card>
              </Col>

              <Col xs={24} lg={12}>
                <Card
                  title={
                    <Space>
                      <FontAwesomeIcon icon={faEnvelope} />
                      <span>Contact & Options</span>
                    </Space>
                  }
                  size="small"
                >
                  <Form.Item
                    name="email"
                    label="Email"
                    rules={[
                      {
                        type: "email",
                        message: "Format email invalide",
                      },
                    ]}
                  >
                    <Input
                      prefix={<FontAwesomeIcon icon={faEnvelope} />}
                      placeholder="contact@etablissement.com"
                    />
                  </Form.Item>

                  <Form.Item name="telephone" label="Téléphone">
                    <Input
                      prefix={<FontAwesomeIcon icon={faPhone} />}
                      placeholder="+33 1 23 45 67 89"
                    />
                  </Form.Item>

                  <Divider orientation="left">
                    <Space>
                      <FontAwesomeIcon icon={faGear} />
                      <span>Options</span>
                    </Space>
                  </Divider>

                  <Form.Item
                    name="optionEnvoiMailNewClasse"
                    valuePropName="checked"
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                      }}
                    >
                      <span>Validation nouvelle classe</span>
                      <Switch />
                    </div>
                  </Form.Item>

                  <Form.Item name="optionTokenGeneral" valuePropName="checked">
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                      }}
                    >
                      <span>Code unique</span>
                      <Switch />
                    </div>
                  </Form.Item>
                </Card>
              </Col>
            </Row>

            {/* Gestionnaire Selection */}
            <Row
              gutter={[24, 24]}
              style={{
                marginTop: 24,
              }}
            >
              <Col xs={24}>
                <Card
                  title={
                    <Space>
                      <FontAwesomeIcon icon={faUser} />
                      <span>Gestionnaire</span>
                    </Space>
                  }
                  size="small"
                >
                  <div
                    style={{
                      position: "relative",
                    }}
                  >
                    <Button
                      onClick={() => setShowUserDropdown(!showUserDropdown)}
                      style={{
                        width: "100%",
                        textAlign: "left",
                        height: "40px",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                      }}
                    >
                      <span>
                        {selectedGestionnaire
                          ? `${selectedGestionnaire.nom} ${selectedGestionnaire.prenom} (${selectedGestionnaire.email}) - ${selectedGestionnaire.type}`
                          : "Sélectionner un gestionnaire"}
                      </span>
                      <span>▼</span>
                    </Button>

                    {showUserDropdown && (
                      <div
                        style={{
                          position: "absolute",
                          top: "100%",
                          left: 0,
                          right: 0,
                          zIndex: 1000,
                          backgroundColor: "white",
                          border: "1px solid #d9d9d9",
                          borderRadius: "6px",
                          boxShadow: "0 2px 8px rgba(0,0,0,0.15)",
                          maxHeight: "200px",
                          overflowY: "auto",
                        }}
                      >
                        {loadingUsers ? (
                          <div
                            style={{
                              padding: "16px",
                              textAlign: "center",
                            }}
                          >
                            Chargement des utilisateurs...
                          </div>
                        ) : users.length === 0 ? (
                          <div
                            style={{
                              padding: "16px",
                              textAlign: "center",
                            }}
                          >
                            Aucun utilisateur disponible
                          </div>
                        ) : (
                          users.map((user) => (
                            <div
                              key={user.id}
                              onClick={() => {
                                setSelectedGestionnaire(user);
                                setShowUserDropdown(false);
                              }}
                              style={{
                                padding: "12px 16px",
                                cursor: "pointer",
                                borderBottom: "1px solid #f0f0f0",
                                ":hover": {
                                  backgroundColor: "#f5f5f5",
                                },
                              }}
                              onMouseEnter={(e) =>
                                (e.target.style.backgroundColor = "#f5f5f5")
                              }
                              onMouseLeave={(e) =>
                                (e.target.style.backgroundColor = "white")
                              }
                            >
                              <div
                                style={{
                                  fontWeight: "500",
                                }}
                              >
                                {user.nom} {user.prenom}
                              </div>
                              <div
                                style={{
                                  fontSize: "12px",
                                  color: "#666",
                                }}
                              >
                                {user.email}
                              </div>
                              <div
                                style={{
                                  fontSize: "11px",
                                  color: "#1890ff",
                                  fontWeight: "500",
                                }}
                              >
                                {user.type || "Type non défini"}
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                </Card>
              </Col>
            </Row>
          </Form>
        </Card>
      ) : null}

      {/* Data Tabs */}
      {!editing && (
        <Card>
          <Tabs defaultActiveKey="1">
            <TabPane
              tab={
                <span>
                  <FontAwesomeIcon icon={faUserGroup} />
                  Classes ({classes.length})
                </span>
              }
              key="1"
            >
              <Table
                columns={classColumns}
                dataSource={classes}
                rowKey="id"
                loading={classesLoading}
                pagination={{
                  pageSize: 10,
                  showSizeChanger: true,
                  showQuickJumper: true,
                  showTotal: (total, range) =>
                    `${range[0]}-${range[1]} sur ${total} classes`,
                }}
                scroll={{
                  x: 800,
                }}
                locale={{
                  emptyText: (
                    <Empty
                      description="Aucune classe dans cet établissement"
                      image={Empty.PRESENTED_IMAGE_SIMPLE}
                    />
                  ),
                }}
              />
            </TabPane>

            <TabPane
              tab={
                <span>
                  <FontAwesomeIcon icon={faUser} />
                  Professeurs ({professors.length})
                </span>
              }
              key="2"
            >
              <Table
                columns={professorColumns}
                dataSource={professors}
                rowKey="id"
                loading={professorsLoading}
                pagination={{
                  pageSize: 10,
                  showSizeChanger: true,
                  showQuickJumper: true,
                  showTotal: (total, range) =>
                    `${range[0]}-${range[1]} sur ${total} professeurs`,
                }}
                scroll={{
                  x: 800,
                }}
                locale={{
                  emptyText: (
                    <Empty
                      description="Aucun professeur dans cet établissement"
                      image={Empty.PRESENTED_IMAGE_SIMPLE}
                    />
                  ),
                }}
              />
            </TabPane>

            <TabPane
              tab={
                <span>
                  <FontAwesomeIcon icon={faCircleInfo} />
                  Informations Système
                </span>
              }
              key="3"
            >
              <Descriptions
                column={{
                  xs: 1,
                  sm: 2,
                  md: 3,
                }}
                bordered
                size="small"
              >
                <Descriptions.Item label="Date de création">
                  <Text>
                    {establishment.dateCreation
                      ? new Date(establishment.dateCreation).toLocaleDateString(
                          "fr-FR",
                          {
                            year: "numeric",
                            month: "long",
                            day: "numeric",
                          },
                        )
                      : establishment.creationDate
                        ? new Date(
                            establishment.creationDate,
                          ).toLocaleDateString("fr-FR", {
                            year: "numeric",
                            month: "long",
                            day: "numeric",
                          })
                        : "N/A"}
                  </Text>
                </Descriptions.Item>
                <Descriptions.Item label="Dernière modification">
                  <Text>
                    {establishment.dateModification
                      ? new Date(
                          establishment.dateModification,
                        ).toLocaleDateString("fr-FR", {
                          year: "numeric",
                          month: "long",
                          day: "numeric",
                        })
                      : establishment.lastModified
                        ? new Date(
                            establishment.lastModified,
                          ).toLocaleDateString("fr-FR", {
                            year: "numeric",
                            month: "long",
                            day: "numeric",
                          })
                        : "N/A"}
                  </Text>
                </Descriptions.Item>
                <Descriptions.Item label="Code Unique" span={3}>
                  <Text code>{establishment.codeUnique || "Non défini"}</Text>
                </Descriptions.Item>
                <Descriptions.Item label="Total Classes" span={1}>
                  <Badge
                    count={classes.length}
                    showZero
                    style={{
                      backgroundColor: "#52c41a",
                    }}
                  />
                </Descriptions.Item>
                <Descriptions.Item label="Classes Actives" span={1}>
                  <Badge
                    count={classes.filter((c) => c.etat === "ACTIF").length}
                    showZero
                    style={{
                      backgroundColor: "#1890ff",
                    }}
                  />
                </Descriptions.Item>
                <Descriptions.Item label="Classes en Attente" span={1}>
                  <Badge
                    count={
                      classes.filter((c) => c.etat === "EN_ATTENTE_APPROBATION")
                        .length
                    }
                    showZero
                    style={{
                      backgroundColor: "#faad14",
                    }}
                  />
                </Descriptions.Item>
                <Descriptions.Item label="Total Professeurs" span={3}>
                  <Badge
                    count={professors.length}
                    showZero
                    style={{
                      backgroundColor: "#13c2c2",
                    }}
                  />
                </Descriptions.Item>
              </Descriptions>
            </TabPane>
          </Tabs>
        </Card>
      )}

      {/* Professor Modal */}
      {isProfessorModalOpen && selectedProfessor && (
        <UserViewModal
          user={selectedProfessor}
          onClose={handleCloseProfessorModal}
          onSuccess={handleProfessorModalSuccess}
        />
      )}

      {/* Class View Modal */}
      <Modal
        title={
          <Space>
            <FontAwesomeIcon icon={faSchool} style={{ color: "#4f46e5" }} />
            <span>{selectedClassView?.nom || "Détails de la classe"}</span>
          </Space>
        }
        open={isClassViewModalOpen}
        onCancel={handleCloseClassViewModal}
        footer={
          <Button type="primary" onClick={handleCloseClassViewModal}>
            Fermer
          </Button>
        }
        width={560}
        centered
      >
        {selectedClassView && (
          <Descriptions column={1} bordered size="small">
            <Descriptions.Item label="Nom">
              {selectedClassView.nom}
            </Descriptions.Item>
            <Descriptions.Item label="Niveau">
              {selectedClassView.niveau || "-"}
            </Descriptions.Item>
            <Descriptions.Item label="Description">
              {selectedClassView.description || "-"}
            </Descriptions.Item>
            <Descriptions.Item label="Code d'activation">
              <Text code>{selectedClassView.codeActivation || "-"}</Text>
            </Descriptions.Item>
            <Descriptions.Item label="Statut">
              {getClassStatusTag(selectedClassView.etat)}
            </Descriptions.Item>
            <Descriptions.Item label="Date de création">
              {selectedClassView.dateCreation
                ? new Date(selectedClassView.dateCreation).toLocaleDateString(
                    "fr-FR",
                  )
                : "-"}
            </Descriptions.Item>
          </Descriptions>
        )}
      </Modal>

      {/* Rejet d'une classe : motif (libellé) ou « Autre » + commentaire obligatoire */}
      <ClassRejectModal
        open={!!classToReject}
        className={classToReject?.nom}
        onConfirm={confirmRejectClass}
        onCancel={() => setClassToReject(null)}
      />
    </div>
  );
};
export default ManageEstablishmentDetailsView;
