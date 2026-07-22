"use client";

import Image from "next/image";
import { ChangeEvent, FormEvent, useMemo, useState } from "react";
import {
  hasStructuredTideInfo,
  TIDE_EVENT_LABELS,
  emptyTideEvent,
  formatTideEvent,
  normalizeTideInfo,
} from "@/lib/tide-info";
import type { FishingEntry, TideDirection, TideEvent } from "@/lib/types";

type FishingJournalProps = {
  initialEntries: FishingEntry[];
};

const numberFields = [
  ["fishSeenCaught", "Fish seen caught"],
  ["hits", "Hits"],
  ["fishOn", "Fish on"],
  ["fishLanded", "Fish landed"],
] as const;

const preferredYears = ["2025", "2024", "2023"];

type EntryFormValues = {
  entryId: string;
  date: string;
  tideRawText: string;
  tideLocation: string;
  fishingCycle: string;
  majorFishingTimes: string[];
  minorFishingTimes: string[];
  tideEvents: TideEvent[];
  fishingStart: string;
  fishingEnd: string;
  biteWindowStart: string;
  biteWindowEnd: string;
  fishSeenCaught: string;
  hits: string;
  fishOn: string;
  fishLanded: string;
  bestLure: string;
  notes: string;
};

const tideDirectionOptions: Array<{ label: string; value: TideDirection }> = [
  { label: "Change", value: "" },
  { label: "High", value: "high" },
  { label: "Low", value: "low" },
];

function defaultTideEvents() {
  return TIDE_EVENT_LABELS.map((_, index) => emptyTideEvent(index));
}

function padTimes(values: string[], count = 2) {
  return Array.from({ length: count }, (_, index) => values[index] ?? "");
}

function padTideEvents(values: TideEvent[], count = TIDE_EVENT_LABELS.length) {
  return Array.from({ length: count }, (_, index) => ({
    ...emptyTideEvent(index),
    ...(values[index] ?? {}),
    label: values[index]?.label || emptyTideEvent(index).label,
  }));
}

function emptyFormValues(): EntryFormValues {
  return {
    entryId: "",
    date: "",
    tideRawText: "",
    tideLocation: "",
    fishingCycle: "",
    majorFishingTimes: padTimes([]),
    minorFishingTimes: padTimes([]),
    tideEvents: defaultTideEvents(),
    fishingStart: "",
    fishingEnd: "",
    biteWindowStart: "",
    biteWindowEnd: "",
    fishSeenCaught: "0",
    hits: "0",
    fishOn: "0",
    fishLanded: "0",
    bestLure: "",
    notes: "",
  };
}

function formValuesFromEntry(entry: FishingEntry): EntryFormValues {
  return {
    entryId: entry.id,
    date: entry.date,
    tideRawText: entry.tideRawText,
    tideLocation: entry.tideLocation,
    fishingCycle: entry.fishingCycle,
    majorFishingTimes: padTimes(entry.majorFishingTimes),
    minorFishingTimes: padTimes(entry.minorFishingTimes),
    tideEvents: padTideEvents(entry.tideEvents),
    fishingStart: entry.fishingStart,
    fishingEnd: entry.fishingEnd,
    biteWindowStart: entry.biteWindowStart,
    biteWindowEnd: entry.biteWindowEnd,
    fishSeenCaught: String(entry.fishSeenCaught),
    hits: String(entry.hits),
    fishOn: String(entry.fishOn),
    fishLanded: String(entry.fishLanded),
    bestLure: entry.bestLure,
    notes: entry.notes,
  };
}

function formatDate(date: string) {
  if (!date) {
    return "Undated";
  }

  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(`${date}T12:00:00`));
}

function monthKey(date: string) {
  return date.slice(0, 7);
}

function yearKey(date: string) {
  return date.slice(0, 4);
}

function monthLabel(key: string) {
  if (!key) {
    return "Unscheduled";
  }

  return new Intl.DateTimeFormat("en", {
    month: "long",
    year: "numeric",
  }).format(new Date(`${key}-01T12:00:00`));
}

function entryTotals(entries: FishingEntry[]) {
  return entries.reduce(
    (totals, entry) => ({
      days: totals.days + 1,
      seen: totals.seen + entry.fishSeenCaught,
      hits: totals.hits + entry.hits,
      fishOn: totals.fishOn + entry.fishOn,
      landed: totals.landed + entry.fishLanded,
    }),
    { days: 0, seen: 0, hits: 0, fishOn: 0, landed: 0 },
  );
}

function ratePercent(numerator: number, denominator: number) {
  if (denominator <= 0) {
    return "0%";
  }

  return `${Math.round((numerator / denominator) * 100)}%`;
}

function sortEntries(entries: FishingEntry[]) {
  return [...entries].sort((a, b) => {
    const dateCompare = b.date.localeCompare(a.date);
    return dateCompare || b.createdAt.localeCompare(a.createdAt);
  });
}

function compactTimes(values: string[]) {
  return values.map((value) => value.trim()).filter(Boolean);
}

function compactTideEvents(values: TideEvent[]) {
  return values
    .map((event, index) => ({
      ...emptyTideEvent(index),
      ...event,
      label: event.label || emptyTideEvent(index).label,
      time: event.time.trim(),
      height: event.height.trim(),
      details: event.details.trim(),
    }))
    .filter((event) => event.time || event.height || event.details);
}

function formatTimeList(values: string[]) {
  return values.length > 0 ? values : ["Not logged"];
}

function hasTideData(entry: FishingEntry) {
  return Boolean(
    entry.tideLocation ||
      entry.fishingCycle ||
      entry.majorFishingTimes.length > 0 ||
      entry.minorFishingTimes.length > 0 ||
      entry.tideEvents.length > 0 ||
      entry.tideRawText,
  );
}

export default function FishingJournal({ initialEntries }: FishingJournalProps) {
  const [entries, setEntries] = useState(initialEntries);
  const initialYear = initialEntries[0]
    ? yearKey(initialEntries[0].date)
    : "2025";
  const [selectedEntryId, setSelectedEntryId] = useState(
    initialEntries[0]?.id ?? "",
  );
  const [activeYear, setActiveYear] = useState(initialYear);
  const [activeMonth, setActiveMonth] = useState(
    initialEntries[0] ? monthKey(initialEntries[0].date) : "",
  );
  const [formValues, setFormValues] = useState<EntryFormValues>(emptyFormValues);
  const [fileInputKey, setFileInputKey] = useState(0);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [message, setMessage] = useState("");

  const yearTabs = useMemo(() => {
    const years = new Set(preferredYears);

    for (const entry of entries) {
      years.add(yearKey(entry.date));
    }

    return Array.from(years).sort((a, b) => b.localeCompare(a));
  }, [entries]);

  const yearCounts = useMemo(() => {
    const counts = new Map<string, number>();

    for (const entry of entries) {
      const key = yearKey(entry.date);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }

    return counts;
  }, [entries]);

  const yearEntries = useMemo(
    () => entries.filter((entry) => yearKey(entry.date) === activeYear),
    [activeYear, entries],
  );

  const monthGroups = useMemo(() => {
    const groups = new Map<string, FishingEntry[]>();

    for (const entry of yearEntries) {
      const key = monthKey(entry.date);
      groups.set(key, [...(groups.get(key) ?? []), entry]);
    }

    return Array.from(groups.entries());
  }, [yearEntries]);

  const yearTotals = useMemo(() => entryTotals(yearEntries), [yearEntries]);

  const visibleEntries = useMemo(() => {
    if (!activeMonth) {
      return yearEntries;
    }

    return yearEntries.filter((entry) => monthKey(entry.date) === activeMonth);
  }, [activeMonth, yearEntries]);

  const selectedEntry =
    yearEntries.find((entry) => entry.id === selectedEntryId) ??
    visibleEntries[0] ??
    yearEntries[0];
  const isEditingEntry = formValues.entryId.length > 0;

  function selectYear(year: string) {
    const nextEntries = entries.filter((entry) => yearKey(entry.date) === year);
    const nextEntry = nextEntries[0];

    setActiveYear(year);
    setActiveMonth(nextEntry ? monthKey(nextEntry.date) : "");
    setSelectedEntryId(nextEntry?.id ?? "");
  }

  function resetFileInput() {
    setFileInputKey((current) => current + 1);
  }

  function startNewEntry() {
    setFormValues(emptyFormValues());
    setMessage("");
    resetFileInput();
  }

  function startEditingEntry(entry: FishingEntry) {
    setSelectedEntryId(entry.id);
    setFormValues(formValuesFromEntry(entry));
    setMessage("");
    resetFileInput();
  }

  function handleFieldChange(
    event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
  ) {
    const { name, value } = event.currentTarget;

    setFormValues((current) => ({
      ...current,
      [name]: value,
    }));
  }

  function handleTimeGroupChange(
    key: "majorFishingTimes" | "minorFishingTimes",
    index: number,
    value: string,
  ) {
    setFormValues((current) => ({
      ...current,
      [key]: current[key].map((time, timeIndex) =>
        timeIndex === index ? value : time,
      ),
    }));
  }

  function handleTideEventChange(
    index: number,
    key: keyof TideEvent,
    value: string,
  ) {
    setFormValues((current) => ({
      ...current,
      tideEvents: current.tideEvents.map((event, eventIndex) =>
        eventIndex === index
          ? {
              ...event,
              [key]: value,
            }
          : event,
      ),
    }));
  }

  function handleParseTideText() {
    if (!formValues.tideRawText.trim()) {
      setFormValues((current) => ({
        ...current,
        tideLocation: "",
        fishingCycle: "",
        majorFishingTimes: padTimes([]),
        minorFishingTimes: padTimes([]),
        tideEvents: defaultTideEvents(),
      }));
      setMessage("Cleared parsed tide details.");
      return;
    }

    const parsed = normalizeTideInfo({ tideRawText: formValues.tideRawText });
    const foundStructuredData = hasStructuredTideInfo(parsed);

    setFormValues((current) => ({
      ...current,
      tideLocation: parsed.tideLocation,
      fishingCycle: parsed.fishingCycle,
      majorFishingTimes: padTimes(parsed.majorFishingTimes),
      minorFishingTimes: padTimes(parsed.minorFishingTimes),
      tideEvents: padTideEvents(parsed.tideEvents),
    }));
    setMessage(
      foundStructuredData
        ? "Parsed tide text into major, minor, and tide change fields."
        : "No major, minor, or tide change values were detected in the pasted text.",
    );
  }

  function syncSelection(nextEntries: FishingEntry[], preferredYear?: string) {
    if (nextEntries.length === 0) {
      const fallbackYear = preferredYear ?? activeYear;
      setActiveYear(fallbackYear);
      setActiveMonth("");
      setSelectedEntryId("");
      return;
    }

    const nextYear =
      preferredYear &&
      nextEntries.some((entry) => yearKey(entry.date) === preferredYear)
        ? preferredYear
        : yearKey(nextEntries[0].date);
    const nextYearEntries = nextEntries.filter(
      (entry) => yearKey(entry.date) === nextYear,
    );
    const nextSelectedEntry = nextYearEntries[0];

    setActiveYear(nextYear);
    setActiveMonth(nextSelectedEntry ? monthKey(nextSelectedEntry.date) : "");
    setSelectedEntryId(nextSelectedEntry?.id ?? "");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsSaving(true);
    setMessage("");

    const isUpdating = isEditingEntry;

    try {
      const formData = new FormData(event.currentTarget);
      formData.set(
        "majorFishingTimes",
        JSON.stringify(compactTimes(formValues.majorFishingTimes)),
      );
      formData.set(
        "minorFishingTimes",
        JSON.stringify(compactTimes(formValues.minorFishingTimes)),
      );
      formData.set(
        "tideEvents",
        JSON.stringify(compactTideEvents(formValues.tideEvents)),
      );

      const response = await fetch("/api/entries", {
        method: isUpdating ? "PUT" : "POST",
        body: formData,
      });
      const payload = await response.json();

      if (!response.ok) {
        throw new Error(payload.message ?? "The entry could not be saved.");
      }

      const savedEntry = payload.entry as FishingEntry;
      setEntries((current) =>
        sortEntries(
          isUpdating
            ? current.map((entry) =>
                entry.id === savedEntry.id ? savedEntry : entry,
              )
            : [savedEntry, ...current],
        ),
      );
      setSelectedEntryId(savedEntry.id);
      setActiveYear(yearKey(savedEntry.date));
      setActiveMonth(monthKey(savedEntry.date));
      setFormValues(formValuesFromEntry(savedEntry));
      resetFileInput();
      setMessage(isUpdating ? "Entry updated locally." : "Entry saved locally.");
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "The entry could not be saved.",
      );
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDeleteEntry() {
    if (!selectedEntry || isDeleting) {
      return;
    }

    const confirmed = window.confirm(
      `Delete ${formatDate(selectedEntry.date)}? This removes the saved day and its photos.`,
    );

    if (!confirmed) {
      return;
    }

    setIsDeleting(true);
    setMessage("");

    try {
      const response = await fetch(
        `/api/entries?entryId=${encodeURIComponent(selectedEntry.id)}`,
        { method: "DELETE" },
      );
      const payload = await response.json();

      if (!response.ok) {
        throw new Error(payload.message ?? "The entry could not be deleted.");
      }

      const deletedEntry = payload.entry as FishingEntry;
      const nextEntries = entries.filter((entry) => entry.id !== deletedEntry.id);

      setEntries(nextEntries);
      syncSelection(nextEntries, yearKey(deletedEntry.date));

      if (formValues.entryId === deletedEntry.id) {
        startNewEntry();
      }

      setMessage("Entry deleted locally.");
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "The entry could not be deleted.",
      );
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <main className="journal">
      <section className="journal__header" aria-labelledby="journal-title">
        <div className="journal__header-copy">
          <h1 className="journal__title" id="journal-title">
            Reel Catch
          </h1>
          <p className="journal__subtitle">Fishing Journal</p>
        </div>
        <div className="journal__summary" aria-label="Journal summary">
          <span className="journal__summary-number">{entries.length}</span>
          <span className="journal__summary-label">days fished</span>
        </div>
      </section>

      <section className="journal__workspace">
        <aside className="calendar-panel" aria-label="Entry calendar">
          <div className="calendar-panel__header">
            <div>
              <p className="calendar-panel__eyebrow">Calendar</p>
              <h2 className="calendar-panel__title">Days on the Water 🎣</h2>
            </div>
            <div
              className="calendar-panel__count"
              aria-label={`${activeYear} entries`}
            >
              <span>{yearTotals.days}</span>
              <span>days</span>
              <span className="calendar-panel__count-stats">
                👀 {yearTotals.seen} / 🎯 {yearTotals.hits} / 🪝{" "}
                {yearTotals.fishOn} / 🐟 {yearTotals.landed}
              </span>
              <span className="calendar-panel__count-rates">
                Hookset {ratePercent(yearTotals.fishOn, yearTotals.hits)} /
                Landing {ratePercent(yearTotals.landed, yearTotals.fishOn)}
              </span>
            </div>
          </div>

          <div className="calendar-panel__years" aria-label="Fishing log year">
            {yearTabs.map((year) => (
              <button
                className={`calendar-panel__year${
                  activeYear === year ? " calendar-panel__year--active" : ""
                }`}
                key={year}
                onClick={() => selectYear(year)}
                type="button"
              >
                <span>{year}</span>
                <span>{yearCounts.get(year) ?? 0}</span>
              </button>
            ))}
          </div>

          {monthGroups.length > 0 ? (
            <div className="calendar-panel__body">
              <div className="calendar-panel__months">
                {monthGroups.map(([key, groupedEntries]) => {
                  const totals = entryTotals(groupedEntries);

                  return (
                    <button
                      className={`calendar-panel__month${
                        activeMonth === key
                          ? " calendar-panel__month--active"
                          : ""
                      }`}
                      key={key}
                      onClick={() => {
                        setActiveMonth(key);
                        setSelectedEntryId(groupedEntries[0]?.id ?? "");
                      }}
                      type="button"
                    >
                      <span className="calendar-panel__month-title">
                        {monthLabel(key)}
                      </span>
                      <span className="calendar-panel__month-stats">
                        {totals.days} days / 👀 {totals.seen} / 🎯{" "}
                        {totals.hits} / 🪝 {totals.fishOn} / 🐟{" "}
                        {totals.landed}
                      </span>
                      <span className="calendar-panel__month-rates">
                        Hookset {ratePercent(totals.fishOn, totals.hits)} /
                        Landing {ratePercent(totals.landed, totals.fishOn)}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="calendar-panel__entries">
                {visibleEntries.map((entry) => (
                  <button
                    className={`calendar-panel__entry${
                      selectedEntry?.id === entry.id
                        ? " calendar-panel__entry--active"
                        : ""
                    }`}
                    key={entry.id}
                    onClick={() => startEditingEntry(entry)}
                    type="button"
                  >
                    <span className="calendar-panel__entry-date">
                      {formatDate(entry.date)}
                    </span>
                    <span className="calendar-panel__entry-meta">
                      👀 {entry.fishSeenCaught} / 🎯 {entry.hits} / 🪝{" "}
                      {entry.fishOn} / 🐟 {entry.fishLanded}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <p className="calendar-panel__empty">
              Saved entries for {activeYear} will appear here by month.
            </p>
          )}
        </aside>

        <form className="entry-form" onSubmit={handleSubmit}>
          <div className="entry-form__header">
            <div>
              <p className="entry-form__eyebrow">
                {isEditingEntry ? "Edit entry" : "New entry"}
              </p>
              <h2 className="entry-form__title">Day on the water</h2>
              <p className="entry-form__status">
                {isEditingEntry
                  ? `Editing ${formatDate(formValues.date)}`
                  : "Select a saved day to load it here, or log a fresh day."}
              </p>
            </div>
            <div className="entry-form__actions">
              {selectedEntry ? (
                <button
                  className="entry-form__button entry-form__button--danger"
                  disabled={isSaving || isDeleting}
                  onClick={handleDeleteEntry}
                  type="button"
                >
                  {isDeleting ? "Deleting..." : "Delete day"}
                </button>
              ) : null}
              <button
                className="entry-form__button entry-form__button--secondary"
                disabled={isSaving || isDeleting}
                onClick={startNewEntry}
                type="button"
              >
                New day
              </button>
              <button
                className="entry-form__button"
                disabled={isSaving || isDeleting}
                type="submit"
              >
                {isSaving
                  ? isEditingEntry
                    ? "Updating..."
                    : "Saving..."
                  : isEditingEntry
                    ? "Update day"
                    : "Save day"}
              </button>
            </div>
          </div>

          <div className="entry-form__grid">
            <input name="entryId" type="hidden" value={formValues.entryId} />

            <label className="entry-form__field">
              <span className="entry-form__label">Date fished</span>
              <input
                className="entry-form__input"
                name="date"
                onChange={handleFieldChange}
                required
                type="date"
                value={formValues.date}
              />
            </label>

            <label className="entry-form__field">
              <span className="entry-form__label">Location</span>
              <input
                className="entry-form__input"
                name="tideLocation"
                onChange={handleFieldChange}
                placeholder="Ambleside, Capilano, Fraser, pool name..."
                value={formValues.tideLocation}
              />
            </label>

            <label className="entry-form__field">
              <span className="entry-form__label">Fishing cycle</span>
              <input
                className="entry-form__input"
                name="fishingCycle"
                onChange={handleFieldChange}
                placeholder="1/3, 2/3, Good fishing day..."
                value={formValues.fishingCycle}
              />
            </label>

            <label className="entry-form__field">
              <span className="entry-form__label">Fishing start</span>
              <input
                className="entry-form__input"
                name="fishingStart"
                onChange={handleFieldChange}
                type="time"
                value={formValues.fishingStart}
              />
            </label>

            <label className="entry-form__field">
              <span className="entry-form__label">Fishing end</span>
              <input
                className="entry-form__input"
                name="fishingEnd"
                onChange={handleFieldChange}
                type="time"
                value={formValues.fishingEnd}
              />
            </label>

            <label className="entry-form__field">
              <span className="entry-form__label">Bite window start</span>
              <input
                className="entry-form__input"
                name="biteWindowStart"
                onChange={handleFieldChange}
                type="time"
                value={formValues.biteWindowStart}
              />
            </label>

            <label className="entry-form__field">
              <span className="entry-form__label">Bite window end</span>
              <input
                className="entry-form__input"
                name="biteWindowEnd"
                onChange={handleFieldChange}
                type="time"
                value={formValues.biteWindowEnd}
              />
            </label>

            <div className="entry-form__field entry-form__field--wide">
              <div className="entry-form__section-header">
                <div>
                  <span className="entry-form__label">Raw tide paste</span>
                  <p className="entry-form__hint">
                    Paste the full block with major, minor, and tide times, then
                    parse it into the structured fields below.
                  </p>
                </div>
                <button
                  className="entry-form__button entry-form__button--secondary"
                  disabled={isSaving || isDeleting}
                  onClick={handleParseTideText}
                  type="button"
                >
                  Parse tide text
                </button>
              </div>
              <textarea
                className="entry-form__textarea"
                name="tideRawText"
                onChange={handleFieldChange}
                placeholder="Paste Major Fishing, Minor Fishing, and tide change times here."
                rows={6}
                value={formValues.tideRawText}
              />
            </div>

            <div className="entry-form__field">
              <span className="entry-form__label">Major fishing</span>
              <div className="entry-form__times">
                {formValues.majorFishingTimes.map((time, index) => (
                  <input
                    className="entry-form__input"
                    key={`major-${index}`}
                    onChange={(event) =>
                      handleTimeGroupChange(
                        "majorFishingTimes",
                        index,
                        event.currentTarget.value,
                      )
                    }
                    placeholder={index === 0 ? "First major time" : "Second major time"}
                    type="text"
                    value={time}
                  />
                ))}
              </div>
            </div>

            <div className="entry-form__field">
              <span className="entry-form__label">Minor fishing</span>
              <div className="entry-form__times">
                {formValues.minorFishingTimes.map((time, index) => (
                  <input
                    className="entry-form__input"
                    key={`minor-${index}`}
                    onChange={(event) =>
                      handleTimeGroupChange(
                        "minorFishingTimes",
                        index,
                        event.currentTarget.value,
                      )
                    }
                    placeholder={index === 0 ? "First minor time" : "Second minor time"}
                    type="text"
                    value={time}
                  />
                ))}
              </div>
            </div>

            <div className="entry-form__field entry-form__field--wide">
              <span className="entry-form__label">Tide changes</span>
              <div className="entry-form__tide-grid">
                {formValues.tideEvents.map((event, index) => (
                  <div className="entry-form__tide-row" key={event.label}>
                    <span className="entry-form__tide-label">{event.label}</span>
                    <input
                      className="entry-form__input"
                      onChange={(currentEvent) =>
                        handleTideEventChange(
                          index,
                          "time",
                          currentEvent.currentTarget.value,
                        )
                      }
                      placeholder="Time"
                      type="text"
                      value={event.time}
                    />
                    <select
                      className="entry-form__input"
                      onChange={(currentEvent) =>
                        handleTideEventChange(
                          index,
                          "direction",
                          currentEvent.currentTarget.value,
                        )
                      }
                      value={event.direction}
                    >
                      {tideDirectionOptions.map((option) => (
                        <option key={option.label} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                    <input
                      className="entry-form__input"
                      onChange={(currentEvent) =>
                        handleTideEventChange(
                          index,
                          "height",
                          currentEvent.currentTarget.value,
                        )
                      }
                      placeholder="Height"
                      type="text"
                      value={event.height}
                    />
                  </div>
                ))}
              </div>
              <input
                name="majorFishingTimes"
                type="hidden"
                value={JSON.stringify(compactTimes(formValues.majorFishingTimes))}
              />
              <input
                name="minorFishingTimes"
                type="hidden"
                value={JSON.stringify(compactTimes(formValues.minorFishingTimes))}
              />
              <input
                name="tideEvents"
                type="hidden"
                value={JSON.stringify(compactTideEvents(formValues.tideEvents))}
              />
            </div>

            {numberFields.map(([name, label]) => (
              <label className="entry-form__field" key={name}>
                <span className="entry-form__label">{label}</span>
                <input
                  className="entry-form__input"
                  min="0"
                  name={name}
                  onChange={handleFieldChange}
                  type="number"
                  value={formValues[name]}
                />
              </label>
            ))}

            <label className="entry-form__field entry-form__field--wide">
              <span className="entry-form__label">Best lure</span>
              <input
                className="entry-form__input"
                name="bestLure"
                onChange={handleFieldChange}
                placeholder="Color, size, leader, depth, or setup"
                value={formValues.bestLure}
              />
            </label>

            <label className="entry-form__field entry-form__field--wide">
              <span className="entry-form__label">Photos from the day</span>
              <input
                key={fileInputKey}
                className="entry-form__file"
                accept="image/*"
                multiple
                name="photos"
                type="file"
              />
              {isEditingEntry ? (
                <span className="entry-form__hint">
                  New uploads are added to the photos already saved for this day.
                </span>
              ) : null}
            </label>

            <label className="entry-form__field entry-form__field--wide">
              <span className="entry-form__label">Notes</span>
              <textarea
                className="entry-form__textarea"
                name="notes"
                onChange={handleFieldChange}
                placeholder="Weather, water clarity, pressure, people nearby, what changed, and anything worth testing next time."
                rows={6}
                value={formValues.notes}
              />
            </label>
          </div>

          {message ? <p className="entry-form__message">{message}</p> : null}
        </form>

        {selectedEntry ? (
          <section className="entry-detail" aria-label="Selected fishing entry">
            <div className="entry-detail__header">
              <div>
                <p className="entry-detail__eyebrow">Selected day</p>
                <h2 className="entry-detail__title">
                  {formatDate(selectedEntry.date)}
                </h2>
              </div>
              <div className="entry-detail__stat">
                <span className="entry-detail__stat-number">
                  {selectedEntry.fishLanded}
                </span>
                <span className="entry-detail__stat-label">landed</span>
              </div>
            </div>

            <div className="entry-detail__metrics">
              <div className="entry-detail__metric">
                <span>Fishing time</span>
                <strong>
                  {selectedEntry.fishingStart || "--"} to{" "}
                  {selectedEntry.fishingEnd || "--"}
                </strong>
              </div>
              <div className="entry-detail__metric">
                <span>Bite was on</span>
                <strong>
                  {selectedEntry.biteWindowStart || "--"} to{" "}
                  {selectedEntry.biteWindowEnd || "--"}
                </strong>
              </div>
              <div className="entry-detail__metric">
                <span>Location</span>
                <strong>{selectedEntry.tideLocation || "Not logged"}</strong>
              </div>
              <div className="entry-detail__metric">
                <span>Fishing cycle</span>
                <strong>{selectedEntry.fishingCycle || "Not logged"}</strong>
              </div>
              <div className="entry-detail__metric">
                <span>Major fishing</span>
                <strong className="entry-detail__stack">
                  {formatTimeList(selectedEntry.majorFishingTimes).map((time) => (
                    <span key={`major-${time}`}>{time}</span>
                  ))}
                </strong>
              </div>
              <div className="entry-detail__metric">
                <span>Minor fishing</span>
                <strong className="entry-detail__stack">
                  {formatTimeList(selectedEntry.minorFishingTimes).map((time) => (
                    <span key={`minor-${time}`}>{time}</span>
                  ))}
                </strong>
              </div>
              <div className="entry-detail__metric">
                <span>Best lure</span>
                <strong>{selectedEntry.bestLure || "Not logged"}</strong>
              </div>
              <div className="entry-detail__metric">
                <span>Hits / on / landed</span>
                <strong>
                  {selectedEntry.hits} / {selectedEntry.fishOn} /{" "}
                  {selectedEntry.fishLanded}
                </strong>
              </div>
            </div>

            {selectedEntry.tideEvents.length > 0 ? (
              <div className="entry-detail__tides">
                {selectedEntry.tideEvents.map((event) => (
                  <div className="entry-detail__tide" key={`${event.label}-${event.time}-${event.height}`}>
                    <span>{event.label}</span>
                    <strong>{formatTideEvent(event) || "Not logged"}</strong>
                  </div>
                ))}
              </div>
            ) : hasTideData(selectedEntry) ? (
              <div className="entry-detail__metric entry-detail__metric--wide">
                <span>Tide notes</span>
                <strong className="entry-detail__stack">
                  {(selectedEntry.tideInformation || selectedEntry.tideRawText)
                    .split("\n")
                    .filter(Boolean)
                    .map((line) => (
                      <span key={line}>{line}</span>
                    ))}
                </strong>
              </div>
            ) : null}

            {selectedEntry.notes ? (
              <p className="entry-detail__notes">{selectedEntry.notes}</p>
            ) : null}

            {selectedEntry.photos.length > 0 ? (
              <div className="entry-detail__photos">
                {selectedEntry.photos.map((photo) => (
                  <figure className="entry-detail__photo" key={photo.id}>
                    <Image
                      alt={photo.originalName}
                      src={photo.url}
                      width={420}
                      height={300}
                    />
                  </figure>
                ))}
              </div>
            ) : (
              <p className="entry-detail__empty">No photos saved for this day.</p>
            )}
          </section>
        ) : null}
      </section>
    </main>
  );
}
