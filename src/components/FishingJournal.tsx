"use client";

import Image from "next/image";
import { FormEvent, useMemo, useRef, useState } from "react";
import type { FishingEntry } from "@/lib/types";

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
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState("");
  const formRef = useRef<HTMLFormElement>(null);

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

  function selectYear(year: string) {
    const nextEntries = entries.filter((entry) => yearKey(entry.date) === year);
    const nextEntry = nextEntries[0];

    setActiveYear(year);
    setActiveMonth(nextEntry ? monthKey(nextEntry.date) : "");
    setSelectedEntryId(nextEntry?.id ?? "");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsSaving(true);
    setMessage("");

    try {
      const formData = new FormData(event.currentTarget);
      const response = await fetch("/api/entries", {
        method: "POST",
        body: formData,
      });
      const payload = await response.json();

      if (!response.ok) {
        throw new Error(payload.message ?? "The entry could not be saved.");
      }

      const savedEntry = payload.entry as FishingEntry;
      setEntries((current) =>
        [savedEntry, ...current].sort((a, b) => b.date.localeCompare(a.date)),
      );
      setSelectedEntryId(savedEntry.id);
      setActiveYear(yearKey(savedEntry.date));
      setActiveMonth(monthKey(savedEntry.date));
      formRef.current?.reset();
      setMessage("Entry saved locally.");
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "The entry could not be saved.",
      );
    } finally {
      setIsSaving(false);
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
                    onClick={() => setSelectedEntryId(entry.id)}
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

        <form className="entry-form" ref={formRef} onSubmit={handleSubmit}>
          <div className="entry-form__header">
            <div>
              <p className="entry-form__eyebrow">New entry</p>
              <h2 className="entry-form__title">Day on the water</h2>
            </div>
            <button className="entry-form__button" disabled={isSaving}>
              {isSaving ? "Saving..." : "Save day"}
            </button>
          </div>

          <div className="entry-form__grid">
            <label className="entry-form__field">
              <span className="entry-form__label">Date fished</span>
              <input
                className="entry-form__input"
                name="date"
                type="date"
                required
              />
            </label>

            <label className="entry-form__field">
              <span className="entry-form__label">Tide information</span>
              <input
                className="entry-form__input"
                name="tideInformation"
                placeholder="Low at 7:10, incoming through noon"
              />
            </label>

            <label className="entry-form__field">
              <span className="entry-form__label">Fishing start</span>
              <input
                className="entry-form__input"
                name="fishingStart"
                type="time"
              />
            </label>

            <label className="entry-form__field">
              <span className="entry-form__label">Fishing end</span>
              <input
                className="entry-form__input"
                name="fishingEnd"
                type="time"
              />
            </label>

            <label className="entry-form__field">
              <span className="entry-form__label">Bite window start</span>
              <input
                className="entry-form__input"
                name="biteWindowStart"
                type="time"
              />
            </label>

            <label className="entry-form__field">
              <span className="entry-form__label">Bite window end</span>
              <input
                className="entry-form__input"
                name="biteWindowEnd"
                type="time"
              />
            </label>

            {numberFields.map(([name, label]) => (
              <label className="entry-form__field" key={name}>
                <span className="entry-form__label">{label}</span>
                <input
                  className="entry-form__input"
                  min="0"
                  name={name}
                  type="number"
                  defaultValue="0"
                />
              </label>
            ))}

            <label className="entry-form__field entry-form__field--wide">
              <span className="entry-form__label">Best lure</span>
              <input
                className="entry-form__input"
                name="bestLure"
                placeholder="Color, size, leader, depth, or setup"
              />
            </label>

            <label className="entry-form__field entry-form__field--wide">
              <span className="entry-form__label">Photos from the day</span>
              <input
                className="entry-form__file"
                accept="image/*"
                multiple
                name="photos"
                type="file"
              />
            </label>

            <label className="entry-form__field entry-form__field--wide">
              <span className="entry-form__label">Notes</span>
              <textarea
                className="entry-form__textarea"
                name="notes"
                placeholder="Weather, water clarity, pressure, people nearby, what changed, and anything worth testing next time."
                rows={6}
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
                <span>Tides</span>
                <strong>{selectedEntry.tideInformation || "Not logged"}</strong>
              </div>
              <div className="entry-detail__metric">
                <span>Best lure</span>
                <strong>{selectedEntry.bestLure || "Not logged"}</strong>
              </div>
              <div className="entry-detail__metric">
                <span>Seen caught</span>
                <strong>{selectedEntry.fishSeenCaught}</strong>
              </div>
              <div className="entry-detail__metric">
                <span>Hits / on / landed</span>
                <strong>
                  {selectedEntry.hits} / {selectedEntry.fishOn} /{" "}
                  {selectedEntry.fishLanded}
                </strong>
              </div>
            </div>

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
