import React, { useState, useEffect } from "react";
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogContentText,
  DialogActions,
  Button,
  TextField,
  Box,
  Typography,
  List,
  ListItem,
  ListItemIcon,
  ListItemText,
  Divider,
  CircularProgress,
  Grid,
  Avatar,
  Paper,
  Alert,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
} from "@mui/material";
import {
  School as SchoolIcon,
  Groups as GroupsIcon,
  Person as PersonIcon,
  Email as EmailIcon,
  Phone as PhoneIcon,
  Home as HomeIcon,
  DateRange as DateRangeIcon,
  PersonAdd as PersonAddIcon,
  VpnKey as VpnKeyIcon,
  Info as InfoIcon,
  Lock as LockIcon,
  ChildCare as ChildCareIcon,
} from "@mui/icons-material";
import parentService from "../../../../services/parentService";
import ActiveProfileNotice from "../../../../components/common/ActiveProfileNotice";
import { getActiveAccessProfile } from "../../../../utils/roleRules";

const ParentClassManagementModal = ({
  open,
  onClose,
  classe,
  hasAccess,
  onRequestAccess,
  isRequestMode = false,
  activationCode: initialActivationCode = "",
  isCodeReadOnly = false,
  isParentView = false,
  parentId = null,
}) => {
  // All hooks must be called at the top level before any conditionals
  const [activationCode, setActivationCode] = useState(initialActivationCode);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [hasPendingRequest, setHasPendingRequest] = useState(false);
  const [children, setChildren] = useState([]);
  const [selectedChildId, setSelectedChildId] = useState("");
  const [childrenLoading, setChildrenLoading] = useState(false);

  useEffect(() => {
    if (initialActivationCode) {
      setActivationCode(initialActivationCode);
    }
  }, [initialActivationCode]);

  useEffect(() => {
    if (!open || !isParentView || !parentId) return;
    setChildrenLoading(true);
    parentService.getChildren(parentId)
      .then(data => {
        setChildren(data || []);
        if (data && data.length === 1) setSelectedChildId(data[0].id);
      })
      .catch(() => setChildren([]))
      .finally(() => setChildrenLoading(false));
  }, [open, isParentView, parentId]);

  // Early return after all hooks
  if (!classe) {
    return null;
  }

  const handleSubmit = async () => {
    if (!activationCode.trim()) {
      setError("Veuillez entrer un code d'activation");
      return;
    }
    if (isParentView && !selectedChildId) {
      setError("Veuillez sélectionner l'enfant à inscrire");
      return;
    }

    setLoading(true);
    setError("");

    try {
      await onRequestAccess(classe, activationCode, isParentView ? selectedChildId : null);
    } catch (err) {
      console.error("Error submitting access request:", err);
      const apiMessage =
        err?.response?.data?.message ||
        err?.response?.data?.error ||
        err?.message ||
        "Une erreur est survenue lors de la demande d'accès.";
      setError(apiMessage);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle sx={{ display: "flex", alignItems: "center", py: 2 }}>
        <SchoolIcon color="primary" sx={{ mr: 2, fontSize: 32 }} />
        <Box>
          <Typography variant="h5" component="div" sx={{ fontWeight: 600 }}>
            {isRequestMode ? "Demande d'accès" : "Détails de la classe"}
          </Typography>
          <Typography variant="subtitle1" color="text.secondary">
            {classe.nom}
          </Typography>
        </Box>
      </DialogTitle>

      <DialogContent dividers sx={{ py: 3 }}>
        {hasPendingRequest && (
          <Alert
            severity="info"
            icon={<InfoIcon />}
            sx={{ mb: 3, borderRadius: 2 }}
          >
            Une demande d'accès est déjà en attente pour cette classe
          </Alert>
        )}

        <Grid container spacing={3}>
          {/* Class Information Section */}
          <Grid item xs={12} md={6}>
            <Paper
              elevation={0}
              sx={{
                p: 3,
                height: "100%",
                border: 1,
                borderColor: "divider",
                borderRadius: 2,
              }}
            >
              <Typography
                variant="h6"
                gutterBottom
                sx={{ fontWeight: 600, display: "flex", alignItems: "center" }}
              >
                <SchoolIcon sx={{ mr: 1.5, color: "primary.main" }} />
                Informations de la classe
              </Typography>
              <Divider sx={{ mb: 2 }} />
              <List dense>
                <ListItem sx={{ px: 0 }}>
                  <ListItemIcon sx={{ minWidth: 40 }}>
                    <SchoolIcon color="primary" />
                  </ListItemIcon>
                  <ListItemText
                    primary="Nom"
                    secondary={classe.nom}
                    secondaryTypographyProps={{
                      color: "text.primary",
                      fontWeight: 500,
                    }}
                  />
                </ListItem>
                <ListItem sx={{ px: 0 }}>
                  <ListItemIcon sx={{ minWidth: 40 }}>
                    <SchoolIcon color="primary" />
                  </ListItemIcon>
                  <ListItemText
                    primary="Niveau"
                    secondary={classe.niveau}
                    secondaryTypographyProps={{
                      color: "text.primary",
                      fontWeight: 500,
                    }}
                  />
                </ListItem>
                <ListItem sx={{ px: 0 }}>
                  <ListItemIcon sx={{ minWidth: 40 }}>
                    <DateRangeIcon color="primary" />
                  </ListItemIcon>
                  <ListItemText
                    primary="Date de création"
                    secondary={
                      classe.dateCreation
                        ? new Date(classe.dateCreation).toLocaleDateString()
                        : "Non spécifiée"
                    }
                    secondaryTypographyProps={{
                      color: "text.primary",
                      fontWeight: 500,
                    }}
                  />
                </ListItem>
                <ListItem sx={{ px: 0 }}>
                  <ListItemIcon sx={{ minWidth: 40 }}>
                    <GroupsIcon color="primary" />
                  </ListItemIcon>
                  <ListItemText
                    primary="Nombre d'élèves"
                    secondary={classe.eleves?.length || 0}
                    secondaryTypographyProps={{
                      color: "text.primary",
                      fontWeight: 500,
                    }}
                  />
                </ListItem>
                {hasAccess && (
                  <ListItem sx={{ px: 0 }}>
                    <ListItemIcon sx={{ minWidth: 40 }}>
                      <VpnKeyIcon color="primary" />
                    </ListItemIcon>
                    <ListItemText
                      primary="Code d'activation"
                      secondary={classe.codeActivation}
                      secondaryTypographyProps={{
                        color: "text.primary",
                        fontWeight: 500,
                      }}
                    />
                  </ListItem>
                )}
              </List>
            </Paper>
          </Grid>

          {/* School Information Section */}
          <Grid item xs={12} md={6}>
            <Paper
              elevation={0}
              sx={{
                p: 3,
                height: "100%",
                border: 1,
                borderColor: "divider",
                borderRadius: 2,
              }}
            >
              <Typography
                variant="h6"
                gutterBottom
                sx={{ fontWeight: 600, display: "flex", alignItems: "center" }}
              >
                <SchoolIcon sx={{ mr: 1.5, color: "primary.main" }} />
                Établissement
              </Typography>
              <Divider sx={{ mb: 2 }} />
              <List dense>
                <ListItem sx={{ px: 0 }}>
                  <ListItemIcon sx={{ minWidth: 40 }}>
                    <SchoolIcon color="primary" />
                  </ListItemIcon>
                  <ListItemText
                    primary="Nom"
                    secondary={classe.etablissement?.nom || "Non spécifié"}
                    secondaryTypographyProps={{
                      color: "text.primary",
                      fontWeight: 500,
                    }}
                  />
                </ListItem>
                <ListItem sx={{ px: 0 }}>
                  <ListItemIcon sx={{ minWidth: 40 }}>
                    <HomeIcon color="primary" />
                  </ListItemIcon>
                  <ListItemText
                    primary="Localisation"
                    secondary={
                      classe.etablissement &&
                      (classe.etablissement.localisation || classe.etablissement.pays)
                        ? [classe.etablissement.localisation, classe.etablissement.pays]
                            .filter(Boolean)
                            .join(", ")
                        : "Non spécifié"
                    }
                    secondaryTypographyProps={{
                      color: "text.primary",
                      fontWeight: 500,
                    }}
                  />
                </ListItem>
                <ListItem sx={{ px: 0 }}>
                  <ListItemIcon sx={{ minWidth: 40 }}>
                    <EmailIcon color="primary" />
                  </ListItemIcon>
                  <ListItemText
                    primary="Email"
                    secondary={classe.etablissement?.email || "Non spécifié"}
                    secondaryTypographyProps={{
                      color: "text.primary",
                      fontWeight: 500,
                    }}
                  />
                </ListItem>
                <ListItem sx={{ px: 0 }}>
                  <ListItemIcon sx={{ minWidth: 40 }}>
                    <PhoneIcon color="primary" />
                  </ListItemIcon>
                  <ListItemText
                    primary="Téléphone"
                    secondary={
                      classe.etablissement?.telephone || "Non spécifié"
                    }
                    secondaryTypographyProps={{
                      color: "text.primary",
                      fontWeight: 500,
                    }}
                  />
                </ListItem>
              </List>
            </Paper>
          </Grid>

          {/* Moderator Information Section */}
          {classe.moderator && (
            <Grid item xs={12}>
              <Paper
                elevation={0}
                sx={{
                  p: 3,
                  border: 1,
                  borderColor: "divider",
                  borderRadius: 2,
                }}
              >
                <Typography
                  variant="h6"
                  gutterBottom
                  sx={{
                    fontWeight: 600,
                    display: "flex",
                    alignItems: "center",
                  }}
                >
                  <PersonIcon sx={{ mr: 1.5, color: "primary.main" }} />
                  Modérateur
                </Typography>
                <Divider sx={{ mb: 2 }} />
                <Box display="flex" alignItems="center" sx={{ mt: 1 }}>
                  <Avatar
                    sx={{
                      width: 60,
                      height: 60,
                      mr: 3,
                      bgcolor: "primary.main",
                      fontSize: 24,
                      fontWeight: 500,
                    }}
                  >
                    {classe.moderator.nom.charAt(0)}
                    {classe.moderator.prenom.charAt(0)}
                  </Avatar>
                  <Box>
                    <Typography
                      variant="subtitle1"
                      sx={{ fontWeight: 600, mb: 0.5 }}
                    >
                      {classe.moderator.prenom} {classe.moderator.nom}
                    </Typography>
                    <Box display="flex" alignItems="center" sx={{ mb: 0.5 }}>
                      <EmailIcon
                        fontSize="small"
                        sx={{ mr: 1, color: "text.secondary" }}
                      />
                      <Typography variant="body2" color="text.secondary">
                        {classe.moderator.email}
                      </Typography>
                    </Box>
                    {classe.moderator.telephone && (
                      <Box display="flex" alignItems="center">
                        <PhoneIcon
                          fontSize="small"
                          sx={{ mr: 1, color: "text.secondary" }}
                        />
                        <Typography variant="body2" color="text.secondary">
                          {classe.moderator.telephone}
                        </Typography>
                      </Box>
                    )}
                  </Box>
                </Box>
              </Paper>
            </Grid>
          )}
        </Grid>

        {/* Access Request Section - Only shown in request mode */}
        {isRequestMode && !hasAccess && (
          <Box mt={4}>
            <Divider sx={{ mb: 3 }} />
            <Typography
              variant="h6"
              gutterBottom
              sx={{ fontWeight: 600, display: "flex", alignItems: "center" }}
            >
              <PersonAddIcon sx={{ mr: 1.5, color: "primary.main" }} />
              Demande d'accès
            </Typography>
            <DialogContentText sx={{ mb: 3 }}>
              {isCodeReadOnly
                ? "Le code d'activation a été automatiquement rempli suite à votre recherche. Confirmez votre demande d'accès à cette classe."
                : "Pour demander l'accès à cette classe, veuillez entrer le code d'activation fourni par l'établissement ou le modérateur."}
            </DialogContentText>

            {/* Profil de la demande : lecture seule, c'est le profil actif (jamais redemandé) */}
            <ActiveProfileNotice
              className="mb-4"
              profile={
                isParentView
                  ? { profil: "PARENT", label: "Parent", estParent: true }
                  : getActiveAccessProfile()
              }
            />

            {/* Child selector — parent view only */}
            {isParentView && (
              <FormControl fullWidth sx={{ mb: 2 }}>
                <InputLabel id="child-select-label">
                  <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
                    <ChildCareIcon sx={{ fontSize: 16 }} />
                    Élève à inscrire
                  </Box>
                </InputLabel>
                <Select
                  labelId="child-select-label"
                  value={selectedChildId}
                  label="Élève à inscrire"
                  onChange={e => { setSelectedChildId(e.target.value); setError(""); }}
                  disabled={childrenLoading || hasPendingRequest}
                  error={!!error && !selectedChildId}
                >
                  {childrenLoading ? (
                    <MenuItem disabled>
                      <CircularProgress size={16} sx={{ mr: 1 }} /> Chargement…
                    </MenuItem>
                  ) : children.length === 0 ? (
                    <MenuItem disabled>Aucun enfant associé au compte</MenuItem>
                  ) : (
                    children.map(child => (
                      <MenuItem key={child.id} value={child.id}>
                        {child.prenom} {child.nom}
                      </MenuItem>
                    ))
                  )}
                </Select>
                {!!error && !selectedChildId && (
                  <Typography variant="caption" color="error" sx={{ mt: 0.5, ml: 1.5 }}>
                    Veuillez sélectionner l'enfant à inscrire
                  </Typography>
                )}
              </FormControl>
            )}

            <TextField
              autoFocus={!isCodeReadOnly}
              margin="dense"
              label="Code d'activation"
              type="text"
              fullWidth
              variant="outlined"
              value={activationCode}
              onChange={(e) =>
                !isCodeReadOnly && setActivationCode(e.target.value)
              }
              error={!!error}
              helperText={
                error || (isCodeReadOnly ? "Code automatiquement rempli" : "")
              }
              placeholder={isCodeReadOnly ? "" : "Entrez le code d'activation"}
              sx={{ mb: 2 }}
              disabled={hasPendingRequest || isCodeReadOnly}
              InputProps={{
                readOnly: isCodeReadOnly,
                endAdornment: isCodeReadOnly && (
                  <LockIcon sx={{ color: "text.secondary", mr: 1 }} />
                ),
                sx: {
                  backgroundColor: isCodeReadOnly ? "grey.50" : "inherit",
                  "& input": {
                    cursor: isCodeReadOnly ? "default" : "text",
                  },
                },
              }}
            />
            {isCodeReadOnly && (
              <Alert
                severity="info"
                sx={{ mt: 2, borderRadius: 2 }}
                icon={<InfoIcon />}
              >
                Ce code a été automatiquement rempli suite à votre recherche.
                Vous pouvez maintenant confirmer votre demande d'accès.
              </Alert>
            )}
          </Box>
        )}
      </DialogContent>

      <DialogActions
        sx={{ px: 3, py: 2, borderTop: 1, borderColor: "divider" }}
      >
        <Button
          onClick={onClose}
          variant="outlined"
          sx={{
            px: 3,
            py: 1,
            borderRadius: 1,
            textTransform: "none",
            fontWeight: 500,
          }}
        >
          Fermer
        </Button>
        {isRequestMode && !hasAccess && !hasPendingRequest && (
          <Button
            onClick={handleSubmit}
            variant="contained"
            color="primary"
            disabled={loading || hasPendingRequest}
            startIcon={
              loading ? <CircularProgress size={20} /> : <PersonAddIcon />
            }
            sx={{
              px: 3,
              py: 1,
              borderRadius: 1,
              textTransform: "none",
              fontWeight: 500,
            }}
          >
            {loading ? "Envoi en cours..." : "Demander l'accès"}
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
};

export default ParentClassManagementModal;
