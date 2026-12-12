"use client";

import { useEffect, useState } from "react";
import {
  Button,
  Column,
  Grid,
  Heading,
  InlineLoading,
  Section,
  Select,
  SelectItem,
  Stack,
  TextInput,
  Pagination,
} from "@carbon/react";
import { ApiNotification } from "@/components/ApiNotification/ApiNotification";
import { EventCard, type EventCardData } from "@/components/EventCard/EventCard";
import { responseError, useApi } from "@/app/providers";
import styles from "./EventCatalog.module.scss";

const PAGE_SIZE = 12;

interface EventsResponse {
  count: number;
  events: EventCardData[];
}

export function EventCatalog() {
  const { request } = useApi();
  const [events, setEvents] = useState<EventCardData[]>([]);
  const [locations, setLocations] = useState<string[]>([]);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [location, setLocation] = useState("");
  const [sort, setSort] = useState<"upcoming" | "completed">("upcoming");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loadedQuery, setLoadedQuery] = useState("");
  const [error, setError] = useState("");
  const [locationsError, setLocationsError] = useState("");
  const params = new URLSearchParams({
    page: String(page),
    limit: String(PAGE_SIZE),
    sort,
  });
  if (startDate) params.set("startDate", startDate);
  if (endDate) params.set("endDate", endDate);
  if (location) params.set("location", location);
  const queryString = params.toString();
  const loading = loadedQuery !== queryString;

  useEffect(() => {
    let active = true;
    request("/api/v1/events/locations")
      .then(async (response) => {
        if (!response.ok) throw new Error(await responseError(response));
        const body = await response.json();
        if (active) setLocations(body.locations);
      })
      .catch((reason: unknown) => {
        if (active) {
          setLocationsError(
            reason instanceof Error ? reason.message : "A helyszínek nem tölthetők be.",
          );
        }
      });
    return () => {
      active = false;
    };
  }, [request]);

  useEffect(() => {
    let active = true;
    request(`/api/v1/events?${queryString}`)
      .then(async (response) => {
        if (!response.ok) throw new Error(await responseError(response));
        const body: EventsResponse = await response.json();
        if (active) {
          setEvents(body.events);
          setTotal(body.count);
          setError("");
        }
      })
      .catch((reason: unknown) => {
        if (active)
          setError(reason instanceof Error ? reason.message : "Az események nem tölthetők be.");
      })
      .finally(() => {
        if (active) setLoadedQuery(queryString);
      });
    return () => {
      active = false;
    };
  }, [queryString, request]);

  function clearFilters() {
    setStartDate("");
    setEndDate("");
    setLocation("");
    setSort("upcoming");
    setPage(1);
  }

  function updateFilter(update: () => void) {
    update();
    setPage(1);
  }

  return (
    <Grid className={styles.catalogLayout}>
      <Column sm={4} md={8} lg={4} xlg={4} max={4}>
        <Section as="aside" className={styles.filterPanel}>
          <Heading>Szűrés és rendezés</Heading>
          <Stack gap={5}>
            <TextInput
              id="events-start-date"
              type="date"
              labelText="Kezdő dátum – ettől"
              value={startDate}
              max={endDate || undefined}
              onChange={(event) => updateFilter(() => setStartDate(event.currentTarget.value))}
            />
            <TextInput
              id="events-end-date"
              type="date"
              labelText="Kezdő dátum – eddig"
              value={endDate}
              min={startDate || undefined}
              onChange={(event) => updateFilter(() => setEndDate(event.currentTarget.value))}
            />
            <Select
              id="events-location"
              labelText="Helyszín"
              value={location}
              disabled={Boolean(locationsError)}
              onChange={(event) => updateFilter(() => setLocation(event.currentTarget.value))}
            >
              <SelectItem value="" text="Minden helyszín" />
              {locations.map((item) => (
                <SelectItem key={item} value={item} text={item} />
              ))}
            </Select>
            <Select
              id="events-sort"
              labelText="Rendezés"
              value={sort}
              onChange={(event) =>
                updateFilter(() =>
                  setSort(event.currentTarget.value === "completed" ? "completed" : "upcoming"),
                )
              }
            >
              <SelectItem value="upcoming" text="Közelgő események elöl" />
              <SelectItem value="completed" text="Lezárult események elöl" />
            </Select>
            <Button kind="tertiary" size="sm" onClick={clearFilters}>
              Szűrők törlése
            </Button>
          </Stack>
        </Section>
      </Column>
      <Column sm={4} md={8} lg={12} xlg={12} max={12}>
        <div className={styles.results}>
          <Stack className={styles.resultsHeader} orientation="horizontal" gap={4}>
            <Heading>Események</Heading>
            <span>{total} esemény</span>
          </Stack>
          {locationsError && (
            <ApiNotification
              kind="error"
              title="Nem sikerült betölteni a helyszíneket"
              message={locationsError}
            />
          )}
          {loading ? (
            <div className={styles.loading}>
              <InlineLoading description="Események betöltése" status="active" />
            </div>
          ) : error ? (
            <ApiNotification
              kind="error"
              title="Nem sikerült betölteni az eseményeket"
              message={error}
            />
          ) : events.length ? (
            <Grid className={styles.eventGrid}>
              {events.map((event) => (
                <Column key={event.id} sm={4} md={4} lg={4} xlg={4} max={4}>
                  <EventCard event={event} />
                </Column>
              ))}
            </Grid>
          ) : (
            <div className={styles.empty}>
              <strong>Nem találtunk eseményt.</strong>
              Módosítsd a szűrőket, vagy nézz vissza később.
            </div>
          )}
          {!loading && !error && total > PAGE_SIZE && (
            <Pagination
              className={styles.pagination}
              id="events-pagination"
              backwardText="Előző oldal"
              forwardText="Következő oldal"
              itemsPerPageText="Esemény oldalanként"
              itemRangeText={(min, max, count) => `${min}–${max} / ${count} esemény`}
              pageText={(currentPage) => `${currentPage}. oldal`}
              pageSelectLabelText={(pageCount) => `Oldal kiválasztása, összesen: ${pageCount}`}
              page={page}
              pageSize={PAGE_SIZE}
              pageSizes={[PAGE_SIZE]}
              totalItems={total}
              onChange={({ page: selectedPage }) => setPage(selectedPage)}
            />
          )}
        </div>
      </Column>
    </Grid>
  );
}
