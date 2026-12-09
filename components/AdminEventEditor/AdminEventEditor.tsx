"use client";

import styles from "./AdminEventEditor.module.scss";
import { useState } from "react";
import {
  Button,
  InlineLoading,
  InlineNotification,
  Modal,
  Select,
  SelectItem,
  TextInput,
} from "@carbon/react";
import { responseError, useApi } from "@/app/providers";
import {
  TicketTypesEditor,
  type TicketTypeDraft,
} from "@/components/TicketTypesEditor/TicketTypesEditor";

type EventSummary = { id: number | string; title: string };
type EventDraft = {
  title: string;
  location: string;
  startTime: string;
  endTime: string;
  status: string;
  description: string;
};

const emptyEvent: EventDraft = {
  title: "",
  location: "",
  startTime: "",
  endTime: "",
  status: "DRAFT",
  description: "",
};

function toLocalDateTime(value: string) {
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

export function AdminEventEditor() {
  const { request, ready } = useApi();
  const [open, setOpen] = useState(false);
  const [events, setEvents] = useState<EventSummary[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [event, setEvent] = useState<EventDraft>(emptyEvent);
  const [ticketTypes, setTicketTypes] = useState<TicketTypeDraft[]>([]);
  const [loadingEvents, setLoadingEvents] = useState(false);
  const [loadingEvent, setLoadingEvent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  function close() {
    setOpen(false);
    setSelectedId("");
    setEvent(emptyEvent);
    setTicketTypes([]);
    setError("");
  }

  async function showModal() {
    setOpen(true);
    setLoadingEvents(true);
    setError("");
    try {
      const response = await request("/api/v1/events", { cache: "no-store" });
      if (!response.ok) throw new Error(await responseError(response));
      const body = await response.json();
      setEvents(body.events || []);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Az események nem tölthetők be.");
    } finally {
      setLoadingEvents(false);
    }
  }

  async function selectEvent(id: string) {
    setSelectedId(id);
    setError("");
    setEvent(emptyEvent);
    setTicketTypes([]);
    if (!id) return;

    setLoadingEvent(true);
    try {
      const response = await request(`/api/v1/events/${id}`, { cache: "no-store" });
      if (!response.ok) throw new Error(await responseError(response));
      const data = await response.json();
      setEvent({
        title: data.title,
        location: data.location,
        startTime: toLocalDateTime(data.startTime),
        endTime: toLocalDateTime(data.endTime),
        status: data.status,
        description: data.description || "",
      });
      setTicketTypes(
        (data.ticketTypes || []).map(
          (ticket: {
            id: number | string;
            name: string;
            price: number | string;
            totalQuantity: number;
          }) => ({
            key: String(ticket.id),
            id: Number(ticket.id),
            name: ticket.name,
            price: String(ticket.price),
            totalQuantity: String(ticket.totalQuantity),
          }),
        ),
      );
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Az esemény adatai nem tölthetők be.");
    } finally {
      setLoadingEvent(false);
    }
  }

  async function save() {
    if (!ready || !selectedId) return;
    if (
      !event.title.trim() ||
      !event.location.trim() ||
      !event.startTime ||
      !event.endTime ||
      ticketTypes.some(
        (ticket) =>
          !ticket.name.trim() ||
          !ticket.price.trim() ||
          !ticket.totalQuantity.trim() ||
          !Number.isFinite(Number(ticket.price)) ||
          Number(ticket.price) < 0 ||
          !Number.isInteger(Number(ticket.totalQuantity)) ||
          Number(ticket.totalQuantity) < 1,
      )
    ) {
      setError("Tölts ki minden kötelező esemény- és jegyadatot érvényes értékkel.");
      return;
    }
    if (new Date(event.endTime) <= new Date(event.startTime)) {
      setError("Az esemény befejezési időpontjának a kezdés után kell lennie.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const response = await request(`/api/v1/events/${selectedId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/merge-patch+json" },
        body: JSON.stringify({
          title: event.title,
          location: event.location,
          startTime: new Date(event.startTime).toISOString(),
          endTime: new Date(event.endTime).toISOString(),
          status: event.status,
          description: event.description,
          ticketTypes: ticketTypes.map((ticket) => ({
            ...(ticket.id === undefined ? {} : { id: ticket.id }),
            name: ticket.name,
            price: Number(ticket.price),
            totalQuantity: Number(ticket.totalQuantity),
          })),
        }),
      });
      if (!response.ok) throw new Error(await responseError(response));
      close();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Az esemény mentése nem sikerült.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Button kind="tertiary" onClick={showModal} disabled={!ready}>
        Esemény szerkesztése
      </Button>
      <Modal
        open={open}
        onRequestClose={close}
        onRequestSubmit={save}
        modalLabel="Admin · események"
        modalHeading="Esemény szerkesztése"
        primaryButtonText={busy ? "Mentés…" : "Mentés"}
        secondaryButtonText="Mégse"
        primaryButtonDisabled={
          busy || !ready || !selectedId || loadingEvent || ticketTypes.length === 0
        }
        size="lg"
      >
        <div className={styles.content}>
          {loadingEvents ? (
            <InlineLoading description="Események betöltése" status="active" />
          ) : (
            <Select
              id="event-to-edit"
              labelText="Esemény"
              value={selectedId}
              disabled={loadingEvent}
              onChange={(change) => selectEvent(change.currentTarget.value)}
            >
              <SelectItem value="" text="Válassz eseményt" />
              {events.map((item) => (
                <SelectItem key={item.id} value={String(item.id)} text={item.title} />
              ))}
            </Select>
          )}

          {loadingEvent && (
            <InlineLoading description="Esemény adatainak betöltése" status="active" />
          )}
          {selectedId && !loadingEvent && (
            <>
              <div className={styles.formGrid}>
                <TextInput
                  id="edit-event-title"
                  labelText="Esemény címe"
                  value={event.title}
                  onChange={(change) => setEvent({ ...event, title: change.currentTarget.value })}
                  required
                  minLength={2}
                  maxLength={200}
                />
                <TextInput
                  id="edit-event-location"
                  labelText="Helyszín"
                  value={event.location}
                  onChange={(change) =>
                    setEvent({ ...event, location: change.currentTarget.value })
                  }
                  required
                  minLength={2}
                  maxLength={255}
                />
                <TextInput
                  id="edit-event-start"
                  labelText="Kezdés"
                  type="datetime-local"
                  value={event.startTime}
                  onChange={(change) =>
                    setEvent({ ...event, startTime: change.currentTarget.value })
                  }
                  required
                />
                <TextInput
                  id="edit-event-end"
                  labelText="Befejezés"
                  type="datetime-local"
                  value={event.endTime}
                  onChange={(change) => setEvent({ ...event, endTime: change.currentTarget.value })}
                  required
                />
                <Select
                  id="edit-event-status"
                  labelText="Állapot"
                  value={event.status}
                  onChange={(change) => setEvent({ ...event, status: change.currentTarget.value })}
                >
                  <SelectItem value="DRAFT" text="Piszkozat" />
                  <SelectItem value="PUBLISHED" text="Közzétéve" />
                  <SelectItem value="CANCELLED" text="Lemondva" />
                  <SelectItem value="COMPLETED" text="Lezárva" />
                </Select>
                <TextInput
                  id="edit-event-description"
                  labelText="Leírás"
                  value={event.description}
                  onChange={(change) =>
                    setEvent({ ...event, description: change.currentTarget.value })
                  }
                  maxLength={10000}
                />
              </div>
              <TicketTypesEditor ticketTypes={ticketTypes} onChange={setTicketTypes} />
            </>
          )}
          {error && (
            <InlineNotification
              kind="error"
              lowContrast
              hideCloseButton
              title="Nem sikerült betölteni vagy menteni az eseményt"
              subtitle={error}
            />
          )}
        </div>
      </Modal>
    </>
  );
}
