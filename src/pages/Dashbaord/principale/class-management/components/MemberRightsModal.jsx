import React, { useEffect, useState } from "react";
import { Modal, Switch, Alert } from "antd";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faPenToSquare, faShield } from "@fortawesome/free-solid-svg-icons";
import ClassRightsBadges from "./ClassRightsBadges";

/**
 * Droits d'un membre dans la classe : deux interrupteurs INDÉPENDANTS « Publier » et « Modérer »,
 * pré-remplis avec ses droits effectifs. On peut donc retirer seulement « Modérer » et garder « Publier ».
 * onSave({ peutPublier, peutModerer }) choisit l'appel (POST sans ligne de droits, PUT sinon, DELETE quand
 * les deux sont décochés) ; s'il échoue, le message du serveur s'affiche ici et la fenêtre reste ouverte.
 */
const RightRow = ({ icon, title, description, checked, onChange, disabled }) => (
  <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-3">
    <div className="flex min-w-0 items-start gap-3">
      <div className="mt-0.5 flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg bg-indigo-100 text-indigo-600 dark:bg-indigo-900/40 dark:text-indigo-300">
        <FontAwesomeIcon icon={icon} style={{ fontSize: 14 }} />
      </div>
      <div className="min-w-0">
        <p className="m-0 text-sm font-semibold text-slate-800">{title}</p>
        <p className="m-0 text-xs text-slate-500">{description}</p>
      </div>
    </div>
    <Switch
      checked={checked}
      onChange={onChange}
      disabled={disabled}
      checkedChildren="Oui"
      unCheckedChildren="Non"
      aria-label={title}
    />
  </div>
);

const MemberRightsModal = ({ open, member, rights, classeNom, onSave, onCancel }) => {
  const [peutPublier, setPeutPublier] = useState(false);
  const [peutModerer, setPeutModerer] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (open) {
      setPeutPublier(!!rights?.peutPublier);
      setPeutModerer(!!rights?.peutModerer);
      setError(null);
      setSaving(false);
    }
    // `rights` est recalculé à chaque rendu du parent : on ne ré-initialise qu'à l'ouverture / au changement de membre.
  }, [open, member?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const name = `${member?.prenom || ""} ${member?.nom || ""}`.trim() || member?.email || "ce membre";
  const unchanged = peutPublier === !!rights?.peutPublier && peutModerer === !!rights?.peutModerer;
  const removesAll = !peutPublier && !peutModerer;

  const handleOk = async () => {
    if (saving) return;
    if (unchanged) {
      onCancel?.();
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await onSave?.({ peutPublier, peutModerer });
    } catch (err) {
      setError(err?.message || "Erreur lors de la mise à jour des droits.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      title="Droits dans la classe"
      okText={removesAll && !unchanged ? "Retirer les droits" : "Enregistrer"}
      cancelText="Annuler"
      okButtonProps={{ loading: saving, danger: removesAll && !unchanged, disabled: unchanged }}
      cancelButtonProps={{ disabled: saving }}
      onOk={handleOk}
      onCancel={saving ? undefined : onCancel}
      maskClosable={!saving}
      closable={!saving}
      centered
      destroyOnClose
    >
      <p className="mb-3 text-sm text-slate-600">
        Droits de <strong>{name}</strong>
        {classeNom ? (
          <>
            {" "}
            dans la classe <strong>{classeNom}</strong>
          </>
        ) : null}
        . Les deux droits se règlent séparément.
      </p>

      <div className="mb-3 flex flex-wrap items-center gap-2 text-xs text-slate-500">
        <span>Droits actuels :</span>
        <ClassRightsBadges rights={rights} />
      </div>

      <div className="space-y-2">
        <RightRow
          icon={faPenToSquare}
          title="Publier"
          description="Publier des cours, exercices, événements et publications dans la classe."
          checked={peutPublier}
          onChange={setPeutPublier}
          disabled={saving}
        />
        <RightRow
          icon={faShield}
          title="Modérer"
          description="Gérer la classe : demandes d'accès, membres et contenus."
          checked={peutModerer}
          onChange={setPeutModerer}
          disabled={saving}
        />
      </div>

      {removesAll && !unchanged && (
        <Alert
          type="warning"
          showIcon
          style={{ marginTop: 12 }}
          title="Sans aucun droit, ce membre passe en lecture seule dans la classe."
        />
      )}
      {error && <Alert type="error" showIcon style={{ marginTop: 12 }} title={error} />}
    </Modal>
  );
};

export default MemberRightsModal;
