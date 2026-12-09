"use client";

import styles from "./PerformerApplicationEditor.module.scss";
import { useState } from "react";
import { Button, InlineNotification, Modal, TextArea, TextInput } from "@carbon/react";
import { responseError, useApi } from "@/app/providers";

type TechnicalRider = {
  soundSystem?: string;
  lighting?: string;
  stageDimensions?: string;
  specialRequests?: string;
};

type Application = {
  id: number;
  eventId: number;
  stageName: string;
  genre: string;
  requestedFee: number | string;
  technicalRider: TechnicalRider;
};

type ApplicationDraft = {
  stageName: string;
  genre: string;
  requestedFee: string;
  technicalRider: Required<TechnicalRider>;
};

type Props = {
  application: Application;
  onChanged: () => Promise<void>;
};

const emptyRider: Required<TechnicalRider> = {
  soundSystem: "",
  lighting: "",
  stageDimensions: "",
  specialRequests: "",
};

export function PerformerApplicationEditor({ application, onChanged }: Props) {
  const { request, ready } = useApi();
  const [open, setOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState<ApplicationDraft>({
    stageName: application.stageName,
    genre: application.genre,
    requestedFee: String(application.requestedFee),
    technicalRider: { ...emptyRider, ...application.technicalRider },
  });

  function showEditor() {
    setDraft({
      stageName: application.stageName,
      genre: application.genre,
      requestedFee: String(application.requestedFee),
      technicalRider: { ...emptyRider, ...application.technicalRider },
    });
    setConfirmDelete(false);
    setError("");
    setOpen(true);
  }

  function close() {
    if (confirmDelete) {
      setConfirmDelete(false);
      setError("");
      return;
    }
    setOpen(false);
  }

  async function save() {
    const requestedFee = Number(draft.requestedFee);
    if (
      !ready ||
      !draft.stageName.trim() ||
      !draft.genre.trim() ||
      !draft.requestedFee.trim() ||
      !Number.isFinite(requestedFee) ||
      requestedFee < 0
    ) {
      setError("Töltsd ki a kötelező mezőket érvényes értékkel.");
      return;
    }

    setBusy(true);
    setError("");
    try {
      const response = await request(
        `/api/v1/events/${application.eventId}/applications/${application.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/merge-patch+json" },
          body: JSON.stringify({
            stageName: draft.stageName,
            genre: draft.genre,
            requestedFee,
            technicalRider: draft.technicalRider,
          }),
        },
      );
      if (!response.ok) throw new Error(await responseError(response));
      setOpen(false);
      await onChanged();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "A jelentkezés mentése nem sikerült.");
    } finally {
      setBusy(false);
    }
  }

  async function deleteApplication() {
    if (!ready) return;
    setBusy(true);
    setError("");
    try {
      const response = await request(
        `/api/v1/events/${application.eventId}/applications/${application.id}`,
        { method: "DELETE" },
      );
      if (!response.ok) throw new Error(await responseError(response));
      setOpen(false);
      setConfirmDelete(false);
      await onChanged();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "A jelentkezés törlése nem sikerült.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Button kind="tertiary" size="sm" onClick={showEditor}>
        Szerkesztés
      </Button>
      <Modal
        open={open}
        onRequestClose={close}
        onRequestSubmit={confirmDelete ? deleteApplication : save}
        modalLabel="Előadói portál · jelentkezés"
        modalHeading={confirmDelete ? "Jelentkezés törlése" : "Jelentkezés szerkesztése"}
        primaryButtonText={confirmDelete ? "Törlés" : busy ? "Mentés…" : "Mentés"}
        secondaryButtonText={confirmDelete ? "Vissza" : "Mégse"}
        primaryButtonDisabled={busy || !ready}
        size="md"
      >
        {confirmDelete ? (
          <div className={styles.content}>
            <p>Biztosan törlöd ezt a jelentkezést? Ezt a műveletet nem lehet visszavonni.</p>
            {error && (
              <InlineNotification
                kind="error"
                lowContrast
                hideCloseButton
                title="A jelentkezés törlése nem sikerült"
                subtitle={error}
              />
            )}
          </div>
        ) : (
          <div className={styles.content}>
            <div className={styles.formGrid}>
              <TextInput
                id={`application-stage-name-${application.id}`}
                labelText="Művésznév / zenekar"
                value={draft.stageName}
                onChange={(event) => setDraft({ ...draft, stageName: event.currentTarget.value })}
                required
                minLength={2}
                maxLength={100}
              />
              <TextInput
                id={`application-genre-${application.id}`}
                labelText="Műfaj"
                value={draft.genre}
                onChange={(event) => setDraft({ ...draft, genre: event.currentTarget.value })}
                required
                minLength={2}
                maxLength={50}
              />
              <TextInput
                id={`application-fee-${application.id}`}
                labelText="Tiszteletdíj (Ft)"
                type="number"
                min="0"
                step="1000"
                value={draft.requestedFee}
                onChange={(event) =>
                  setDraft({ ...draft, requestedFee: event.currentTarget.value })
                }
                required
              />
              <TextInput
                id={`application-sound-${application.id}`}
                labelText="Hangtechnika"
                value={draft.technicalRider.soundSystem}
                onChange={(event) =>
                  setDraft({
                    ...draft,
                    technicalRider: {
                      ...draft.technicalRider,
                      soundSystem: event.currentTarget.value,
                    },
                  })
                }
                maxLength={500}
              />
              <TextInput
                id={`application-lighting-${application.id}`}
                labelText="Fénytechnika"
                value={draft.technicalRider.lighting}
                onChange={(event) =>
                  setDraft({
                    ...draft,
                    technicalRider: {
                      ...draft.technicalRider,
                      lighting: event.currentTarget.value,
                    },
                  })
                }
                maxLength={500}
              />
              <TextInput
                id={`application-stage-${application.id}`}
                labelText="Színpad mérete"
                value={draft.technicalRider.stageDimensions}
                onChange={(event) =>
                  setDraft({
                    ...draft,
                    technicalRider: {
                      ...draft.technicalRider,
                      stageDimensions: event.currentTarget.value,
                    },
                  })
                }
                maxLength={500}
              />
              <TextArea
                id={`application-requests-${application.id}`}
                labelText="Egyéb igény"
                value={draft.technicalRider.specialRequests}
                onChange={(event) =>
                  setDraft({
                    ...draft,
                    technicalRider: {
                      ...draft.technicalRider,
                      specialRequests: event.currentTarget.value,
                    },
                  })
                }
                maxLength={2000}
              />
            </div>
            {error && (
              <InlineNotification
                kind="error"
                lowContrast
                hideCloseButton
                title="A jelentkezés mentése nem sikerült"
                subtitle={error}
              />
            )}
            <Button
              type="button"
              kind="danger--tertiary"
              onClick={() => {
                setError("");
                setConfirmDelete(true);
              }}
              disabled={busy}
            >
              Jelentkezés törlése
            </Button>
          </div>
        )}
      </Modal>
    </>
  );
}
