"use client";

import Image from "next/image";
import {
  ChangeEvent,
  ClipboardEvent,
  FocusEvent,
  FormEvent,
  KeyboardEvent,
  useMemo,
  useRef,
  useState,
} from "react";
import TideChart from "@/components/TideChart";
import {
  TIDE_EVENT_LABELS,
  emptyTideEvent,
  formatTideEvent,
  hasStructuredTideInfo,
  normalizeTideInfo,
} from "@/lib/tide-info";
import type { FishingEntry, TideDirection, TideEvent } from "@/lib/types";

type FishingJournalProps = {
  initialEntries: FishingEntry[];
  today: string;
};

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

type SortKey = "date" | "location" | "seen" | "hits" | "on" | "landed";

type SortState = {
  key: SortKey;
  descending: boolean;
};

const ALL_SEASONS = "all";

const countFields = [
  ["fishSeenCaught", "Seen"],
  ["hits", "Hits"],
  ["fishOn", "On"],
  ["fishLanded", "Landed"],
] as const;

const countColumns: Array<{ key: SortKey; label: string }> = [
  { key: "seen", label: "Seen" },
  { key: "hits", label: "Hits" },
  { key: "on", label: "On" },
  { key: "landed", label: "Landed" },
];

const tideDirectionOptions: Array<{ label: string; value: TideDirection }> = [
  { label: "Change", value: "" },
  { label: "High", value: "high" },
  { label: "Low", value: "low" },
];

const weekdayFormat = new Intl.DateTimeFormat("en", { weekday: "short" });
const monthDayFormat = new Intl.DateTimeFormat("en", { month: "short", day: "numeric" });
const monthYearFormat = new Intl.DateTimeFormat("en", { month: "short", year: "numeric" });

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

function localDateString(date = new Date()) {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${date.getFullYear()}-${month}-${day}`;
}

function emptyFormValues(date: string, location: string): EntryFormValues {
  return {
    entryId: "",
    date,
    tideRawText: "",
    tideLocation: location,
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

function dateFromKey(date: string) {
  return new Date(`${date}T12:00:00`);
}

function shortDate(date: string, withYear: boolean) {
  if (!date) {
    return "Undated";
  }

  const value = dateFromKey(date);

  return withYear
    ? `${monthDayFormat.format(value)}, ${value.getFullYear()}`
    : `${weekdayFormat.format(value)} ${monthDayFormat.format(value)}`;
}

function longDate(date: string) {
  if (!date) {
    return "Undated";
  }

  const value = dateFromKey(date);

  return `${weekdayFormat.format(value)} ${monthDayFormat.format(value)}, ${value.getFullYear()}`;
}

function yearKey(date: string) {
  return date.slice(0, 4);
}

function timeRange(start: string, end: string) {
  if (!start && !end) {
    return "";
  }

  return `${start || "--:--"}–${end || "--:--"}`;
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

function newestFirst(a: FishingEntry, b: FishingEntry) {
  const dateCompare = b.date.localeCompare(a.date);
  return dateCompare || b.createdAt.localeCompare(a.createdAt);
}

function sortValue(entry: FishingEntry, key: SortKey) {
  switch (key) {
    case "location":
      return entry.tideLocation.toLowerCase();
    case "seen":
      return entry.fishSeenCaught;
    case "hits":
      return entry.hits;
    case "on":
      return entry.fishOn;
    case "landed":
      return entry.fishLanded;
    default:
      return entry.date;
  }
}

function compareValues(left: string | number, right: string | number) {
  if (typeof left === "number" && typeof right === "number") {
    return left - right;
  }

  return String(left).localeCompare(String(right));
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

function byFrequency(values: string[]) {
  const counts = new Map<string, number>();

  for (const value of values) {
    const trimmed = value.trim();

    if (trimmed) {
      counts.set(trimmed, (counts.get(trimmed) ?? 0) + 1);
    }
  }

  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([value]) => value);
}

function hasTideDetails(values: EntryFormValues) {
  return Boolean(
    values.fishingCycle ||
      compactTimes(values.majorFishingTimes).length > 0 ||
      compactTimes(values.minorFishingTimes).length > 0 ||
      compactTideEvents(values.tideEvents).length > 0,
  );
}

// Tide text saved without any tide times is only a restated location or
// cycle, which the panel already shows, so those lines are left out.
function looseTideNotes(entry: FishingEntry) {
  if (
    entry.tideEvents.length > 0 ||
    entry.majorFishingTimes.length > 0 ||
    entry.minorFishingTimes.length > 0
  ) {
    return [];
  }

  return (entry.tideInformation || entry.tideRawText)
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line && !/^(location|fishing cycle)\s*:/i.test(line));
}

function selectContents(event: FocusEvent<HTMLInputElement>) {
  event.currentTarget.select();
}

export default function FishingJournal({ initialEntries, today }: FishingJournalProps) {
  const [entries, setEntries] = useState(initialEntries);
  const [selectedEntryId, setSelectedEntryId] = useState(initialEntries[0]?.id ?? "");
  const [season, setSeason] = useState(
    initialEntries[0] ? yearKey(initialEntries[0].date) : ALL_SEASONS,
  );
  const [filter, setFilter] = useState("");
  const [sort, setSort] = useState<SortState>({ key: "date", descending: true });
  const [formValues, setFormValues] = useState<EntryFormValues>(() =>
    emptyFormValues(today, initialEntries[0]?.tideLocation ?? ""),
  );
  const [isTideOpen, setIsTideOpen] = useState(false);
  const [photoCount, setPhotoCount] = useState(0);
  const [fileInputKey, setFileInputKey] = useState(0);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [message, setMessage] = useState("");
  const formRef = useRef<HTMLFormElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const seasons = useMemo(
    () =>
      Array.from(new Set(entries.map((entry) => yearKey(entry.date)))).sort((a, b) =>
        b.localeCompare(a),
      ),
    [entries],
  );

  const knownLocations = useMemo(
    () => byFrequency(entries.map((entry) => entry.tideLocation)),
    [entries],
  );

  const knownLures = useMemo(
    () => byFrequency(entries.map((entry) => entry.bestLure)),
    [entries],
  );

  const firstLogged = useMemo(() => {
    const earliest = entries.reduce(
      (current, entry) => (entry.date && (!current || entry.date < current) ? entry.date : current),
      "",
    );

    return earliest ? monthYearFormat.format(dateFromKey(earliest)) : "";
  }, [entries]);

  const activeSeason =
    season === ALL_SEASONS || seasons.includes(season) ? season : (seasons[0] ?? ALL_SEASONS);

  const visibleEntries = useMemo(() => {
    const terms = filter.toLowerCase().split(/\s+/).filter(Boolean);
    const direction = sort.descending ? -1 : 1;

    return entries
      .filter((entry) => activeSeason === ALL_SEASONS || yearKey(entry.date) === activeSeason)
      .filter((entry) => {
        if (terms.length === 0) {
          return true;
        }

        const haystack = [
          longDate(entry.date),
          entry.tideLocation,
          entry.fishingCycle,
          entry.bestLure,
          entry.notes,
        ]
          .join(" ")
          .toLowerCase();

        return terms.every((term) => haystack.includes(term));
      })
      .sort((a, b) => {
        const order = compareValues(sortValue(a, sort.key), sortValue(b, sort.key));

        return order !== 0 ? order * direction : newestFirst(a, b);
      });
  }, [activeSeason, entries, filter, sort]);

  const totals = useMemo(() => entryTotals(visibleEntries), [visibleEntries]);

  const selectedEntry =
    visibleEntries.find((entry) => entry.id === selectedEntryId) ?? visibleEntries[0];
  const isEditingEntry = formValues.entryId.length > 0;
  const isBusy = isSaving || isDeleting;
  const showYearInRows = activeSeason === ALL_SEASONS;
  const tideCount = compactTideEvents(formValues.tideEvents).length;
  const seasonLabel = activeSeason === ALL_SEASONS ? "all seasons" : activeSeason;

  function resetFileInput() {
    setFileInputKey((current) => current + 1);
    setPhotoCount(0);
  }

  function startNewEntry() {
    setFormValues(emptyFormValues(localDateString(), entries[0]?.tideLocation ?? ""));
    setIsTideOpen(false);
    setMessage("");
    resetFileInput();
  }

  function startEditingEntry(entry: FishingEntry) {
    const nextValues = formValuesFromEntry(entry);

    setSelectedEntryId(entry.id);
    setFormValues(nextValues);
    setIsTideOpen(hasTideDetails(nextValues));
    setMessage("");
    resetFileInput();
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function toggleSort(key: SortKey) {
    setSort((current) =>
      current.key === key
        ? { key, descending: !current.descending }
        : { key, descending: key !== "location" },
    );
  }

  function sortDirection(key: SortKey) {
    if (sort.key !== key) {
      return "none" as const;
    }

    return sort.descending ? ("descending" as const) : ("ascending" as const);
  }

  function sortArrow(key: SortKey) {
    if (sort.key !== key) {
      return "";
    }

    return sort.descending ? " ↓" : " ↑";
  }

  function handleFieldChange(event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) {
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
      [key]: current[key].map((time, timeIndex) => (timeIndex === index ? value : time)),
    }));
  }

  function handleTideEventChange(index: number, key: keyof TideEvent, value: string) {
    setFormValues((current) => ({
      ...current,
      tideEvents: current.tideEvents.map((event, eventIndex) =>
        eventIndex === index
          ? {
              ...event,
              [key]: value,
              details: "",
            }
          : event,
      ),
    }));
  }

  function applyTideText(rawText: string) {
    if (!rawText.trim()) {
      setFormValues((current) => ({
        ...current,
        tideRawText: "",
        fishingCycle: "",
        majorFishingTimes: padTimes([]),
        minorFishingTimes: padTimes([]),
        tideEvents: defaultTideEvents(),
      }));
      setMessage("Cleared the tide details.");
      return;
    }

    const parsed = normalizeTideInfo({ tideRawText: rawText });
    const foundStructuredData = hasStructuredTideInfo(parsed);

    setFormValues((current) => ({
      ...current,
      tideRawText: rawText,
      tideLocation: parsed.tideLocation || current.tideLocation,
      fishingCycle: parsed.fishingCycle || current.fishingCycle,
      majorFishingTimes: foundStructuredData
        ? padTimes(parsed.majorFishingTimes)
        : current.majorFishingTimes,
      minorFishingTimes: foundStructuredData
        ? padTimes(parsed.minorFishingTimes)
        : current.minorFishingTimes,
      tideEvents: foundStructuredData ? padTideEvents(parsed.tideEvents) : current.tideEvents,
    }));
    setMessage(
      foundStructuredData
        ? "Filled the tide fields from the pasted block."
        : "No major, minor, or tide times were found in the pasted text.",
    );
  }

  function handleTidePaste(event: ClipboardEvent<HTMLTextAreaElement>) {
    const pasted = event.clipboardData.getData("text");

    if (!pasted) {
      return;
    }

    const { selectionStart, selectionEnd, value } = event.currentTarget;

    event.preventDefault();
    applyTideText(value.slice(0, selectionStart) + pasted + value.slice(selectionEnd));
  }

  function handleNotesKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      formRef.current?.requestSubmit();
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsSaving(true);
    setMessage("");

    const isUpdating = isEditingEntry;

    try {
      const formData = new FormData();

      formData.set("entryId", formValues.entryId);
      formData.set("date", formValues.date);
      formData.set("tideRawText", formValues.tideRawText);
      formData.set("tideLocation", formValues.tideLocation);
      formData.set("fishingCycle", formValues.fishingCycle);
      formData.set("fishingStart", formValues.fishingStart);
      formData.set("fishingEnd", formValues.fishingEnd);
      formData.set("biteWindowStart", formValues.biteWindowStart);
      formData.set("biteWindowEnd", formValues.biteWindowEnd);
      formData.set("fishSeenCaught", formValues.fishSeenCaught);
      formData.set("hits", formValues.hits);
      formData.set("fishOn", formValues.fishOn);
      formData.set("fishLanded", formValues.fishLanded);
      formData.set("bestLure", formValues.bestLure);
      formData.set("notes", formValues.notes);
      formData.set(
        "majorFishingTimes",
        JSON.stringify(compactTimes(formValues.majorFishingTimes)),
      );
      formData.set(
        "minorFishingTimes",
        JSON.stringify(compactTimes(formValues.minorFishingTimes)),
      );
      formData.set("tideEvents", JSON.stringify(compactTideEvents(formValues.tideEvents)));

      for (const file of Array.from(fileInputRef.current?.files ?? [])) {
        formData.append("photos", file);
      }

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
        (isUpdating
          ? current.map((entry) => (entry.id === savedEntry.id ? savedEntry : entry))
          : [savedEntry, ...current]
        ).sort(newestFirst),
      );
      setSelectedEntryId(savedEntry.id);
      setSeason((current) => (current === ALL_SEASONS ? current : yearKey(savedEntry.date)));

      if (!isUpdating) {
        setFilter("");
      }

      setFormValues(emptyFormValues(localDateString(), savedEntry.tideLocation));
      setIsTideOpen(false);
      resetFileInput();
      setMessage(
        `${isUpdating ? "Updated" : "Saved"} ${longDate(savedEntry.date)}.`,
      );
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The entry could not be saved.");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDeleteEntry(entry: FishingEntry) {
    if (isBusy) {
      return;
    }

    const confirmed = window.confirm(
      `Delete ${longDate(entry.date)}? This removes the saved day and its photos.`,
    );

    if (!confirmed) {
      return;
    }

    setIsDeleting(true);
    setMessage("");

    try {
      const response = await fetch(`/api/entries?entryId=${encodeURIComponent(entry.id)}`, {
        method: "DELETE",
      });
      const payload = await response.json();

      if (!response.ok) {
        throw new Error(payload.message ?? "The entry could not be deleted.");
      }

      const deletedEntry = payload.entry as FishingEntry;

      setEntries((current) => current.filter((item) => item.id !== deletedEntry.id));

      if (formValues.entryId === deletedEntry.id) {
        startNewEntry();
      }

      setMessage(`Deleted ${longDate(deletedEntry.date)}.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The entry could not be deleted.");
    } finally {
      setIsDeleting(false);
    }
  }

  const selectedTideNotes = selectedEntry ? looseTideNotes(selectedEntry) : [];

  return (
    <main className="journal">
      <header className="journal__header">
        <div className="journal__brand">
          <h1 className="journal__title">Reel Catch</h1>
          <p className="journal__caption">
            Fishing log · {entries.length} {entries.length === 1 ? "day" : "days"}
            {firstLogged ? ` since ${firstLogged}` : ""}
          </p>
        </div>
        <div className="journal__tools">
          <input
            aria-label="Filter the log"
            className="journal__filter"
            onChange={(event) => setFilter(event.currentTarget.value)}
            placeholder="Filter: lure, spot, note text"
            type="search"
            value={filter}
          />
          <div aria-label="Season" className="season-tabs" role="group">
            <button
              aria-pressed={activeSeason === ALL_SEASONS}
              className={`season-tabs__tab${
                activeSeason === ALL_SEASONS ? " season-tabs__tab--active" : ""
              }`}
              onClick={() => setSeason(ALL_SEASONS)}
              type="button"
            >
              All
            </button>
            {seasons.map((year) => (
              <button
                aria-pressed={activeSeason === year}
                className={`season-tabs__tab${
                  activeSeason === year ? " season-tabs__tab--active" : ""
                }`}
                key={year}
                onClick={() => setSeason(year)}
                type="button"
              >
                {year}
              </button>
            ))}
          </div>
        </div>
      </header>

      <section aria-label={`Totals for ${seasonLabel}`} className="totals">
        <div className="totals__cell">
          <span className="totals__label">Days</span>
          <span className="totals__value">{totals.days}</span>
        </div>
        <div className="totals__cell">
          <span className="totals__label">Seen</span>
          <span className="totals__value">{totals.seen}</span>
        </div>
        <div className="totals__cell">
          <span className="totals__label">Hits</span>
          <span className="totals__value">{totals.hits}</span>
        </div>
        <div className="totals__cell">
          <span className="totals__label">Fish on</span>
          <span className="totals__value">{totals.fishOn}</span>
        </div>
        <div className="totals__cell totals__cell--landed">
          <span className="totals__label">Landed</span>
          <span className="totals__value">{totals.landed}</span>
        </div>
        <div className="totals__cell">
          <span className="totals__label">Hookset</span>
          <span className="totals__value">{ratePercent(totals.fishOn, totals.hits)}</span>
        </div>
        <div className="totals__cell">
          <span className="totals__label">Landing</span>
          <span className="totals__value">{ratePercent(totals.landed, totals.fishOn)}</span>
        </div>
      </section>

      <form
        className={`entry-form${isEditingEntry ? " entry-form--editing" : ""}`}
        onSubmit={handleSubmit}
        ref={formRef}
      >
        <div className="entry-form__header">
          <h2 className="entry-form__title">
            {isEditingEntry ? `Editing ${longDate(formValues.date)}` : "New day"}
          </h2>
          <p aria-live="polite" className="entry-form__status">
            {message || "Tab between fields · Enter saves the day"}
          </p>
        </div>

        <div className="entry-form__row">
          <label className="entry-form__field entry-form__field--date">
            <span className="entry-form__label">Date</span>
            <input
              className="entry-form__input entry-form__input--mono"
              name="date"
              onChange={handleFieldChange}
              required
              type="date"
              value={formValues.date}
            />
          </label>

          <label className="entry-form__field entry-form__field--location">
            <span className="entry-form__label">Location</span>
            <input
              className="entry-form__input"
              list="known-locations"
              name="tideLocation"
              onChange={handleFieldChange}
              onFocus={selectContents}
              placeholder="Spot or pool"
              value={formValues.tideLocation}
            />
          </label>

          <div className="entry-form__field">
            <span className="entry-form__label">Fished</span>
            <div className="entry-form__pair">
              <input
                aria-label="Fishing start"
                className="entry-form__input entry-form__input--mono entry-form__input--time"
                name="fishingStart"
                onChange={handleFieldChange}
                type="time"
                value={formValues.fishingStart}
              />
              <input
                aria-label="Fishing end"
                className="entry-form__input entry-form__input--mono entry-form__input--time"
                name="fishingEnd"
                onChange={handleFieldChange}
                type="time"
                value={formValues.fishingEnd}
              />
            </div>
          </div>

          <div className="entry-form__field">
            <span className="entry-form__label">Bite</span>
            <div className="entry-form__pair">
              <input
                aria-label="Bite window start"
                className="entry-form__input entry-form__input--mono entry-form__input--time"
                name="biteWindowStart"
                onChange={handleFieldChange}
                type="time"
                value={formValues.biteWindowStart}
              />
              <input
                aria-label="Bite window end"
                className="entry-form__input entry-form__input--mono entry-form__input--time"
                name="biteWindowEnd"
                onChange={handleFieldChange}
                type="time"
                value={formValues.biteWindowEnd}
              />
            </div>
          </div>

          {countFields.map(([name, label]) => (
            <label
              className={`entry-form__field entry-form__field--count${
                name === "fishLanded" ? " entry-form__field--landed" : ""
              }`}
              key={name}
            >
              <span className="entry-form__label">{label}</span>
              <input
                className="entry-form__input entry-form__input--mono entry-form__input--count"
                min="0"
                name={name}
                onChange={handleFieldChange}
                onFocus={selectContents}
                type="number"
                value={formValues[name]}
              />
            </label>
          ))}

          <label className="entry-form__field entry-form__field--lure">
            <span className="entry-form__label">Best lure</span>
            <input
              className="entry-form__input"
              list="known-lures"
              name="bestLure"
              onChange={handleFieldChange}
              placeholder="Roe, spoons, fly"
              value={formValues.bestLure}
            />
          </label>
        </div>

        <div className="entry-form__row entry-form__row--notes">
          <textarea
            aria-label="Notes"
            className="entry-form__input entry-form__notes"
            name="notes"
            onChange={handleFieldChange}
            onKeyDown={handleNotesKeyDown}
            placeholder="Notes: what changed, what worked, what to try next time"
            rows={2}
            value={formValues.notes}
          />
          <div className="entry-form__actions">
            <button
              aria-expanded={isTideOpen}
              className="entry-form__button"
              onClick={() => setIsTideOpen((current) => !current)}
              type="button"
            >
              {tideCount > 0
                ? `Tide block · ${tideCount} ${tideCount === 1 ? "tide" : "tides"}`
                : "Paste tide block"}
            </button>
            <button
              className="entry-form__button"
              onClick={() => fileInputRef.current?.click()}
              type="button"
            >
              {photoCount > 0
                ? `${photoCount} ${photoCount === 1 ? "photo" : "photos"} ready`
                : "Add photos"}
            </button>
            {isEditingEntry ? (
              <button
                className="entry-form__button"
                disabled={isBusy}
                onClick={startNewEntry}
                type="button"
              >
                Cancel
              </button>
            ) : null}
            <button
              className="entry-form__button entry-form__button--primary"
              disabled={isBusy}
              type="submit"
            >
              {isSaving ? "Saving..." : isEditingEntry ? "Update day" : "Save day"}
            </button>
          </div>
          <input
            accept="image/*"
            className="entry-form__file"
            key={fileInputKey}
            multiple
            name="photos"
            onChange={(event) => setPhotoCount(event.currentTarget.files?.length ?? 0)}
            ref={fileInputRef}
            tabIndex={-1}
            type="file"
          />
        </div>

        {isTideOpen ? (
          <div className="tide-block">
            <div className="tide-block__paste">
              <label className="entry-form__field">
                <span className="entry-form__label">Raw tide paste</span>
                <textarea
                  className="entry-form__input entry-form__input--mono tide-block__raw"
                  name="tideRawText"
                  onChange={handleFieldChange}
                  onPaste={handleTidePaste}
                  placeholder="Paste the block with major, minor, and tide times. The fields fill in on paste."
                  rows={7}
                  value={formValues.tideRawText}
                />
              </label>
              <button
                className="entry-form__button"
                disabled={isBusy}
                onClick={() => applyTideText(formValues.tideRawText)}
                type="button"
              >
                Read the text again
              </button>
            </div>

            <div className="tide-block__fields">
              <label className="entry-form__field">
                <span className="entry-form__label">Fishing cycle</span>
                <input
                  className="entry-form__input"
                  name="fishingCycle"
                  onChange={handleFieldChange}
                  placeholder="1/3, 2/3, 3/3"
                  value={formValues.fishingCycle}
                />
              </label>

              <div className="entry-form__field">
                <span className="entry-form__label">Major fishing</span>
                <div className="entry-form__pair">
                  {formValues.majorFishingTimes.map((time, index) => (
                    <input
                      aria-label={index === 0 ? "First major time" : "Second major time"}
                      className="entry-form__input entry-form__input--mono"
                      key={`major-${index}`}
                      onChange={(event) =>
                        handleTimeGroupChange(
                          "majorFishingTimes",
                          index,
                          event.currentTarget.value,
                        )
                      }
                      placeholder="2:03 am"
                      type="text"
                      value={time}
                    />
                  ))}
                </div>
              </div>

              <div className="entry-form__field">
                <span className="entry-form__label">Minor fishing</span>
                <div className="entry-form__pair">
                  {formValues.minorFishingTimes.map((time, index) => (
                    <input
                      aria-label={index === 0 ? "First minor time" : "Second minor time"}
                      className="entry-form__input entry-form__input--mono"
                      key={`minor-${index}`}
                      onChange={(event) =>
                        handleTimeGroupChange(
                          "minorFishingTimes",
                          index,
                          event.currentTarget.value,
                        )
                      }
                      placeholder="10:54 am"
                      type="text"
                      value={time}
                    />
                  ))}
                </div>
              </div>

              <div className="entry-form__field tide-block__tides">
                <span className="entry-form__label">Tide changes</span>
                {formValues.tideEvents.map((event, index) => (
                  <div className="tide-block__tide" key={event.label}>
                    <span className="tide-block__tide-label">{event.label}</span>
                    <input
                      aria-label={`${event.label} time`}
                      className="entry-form__input entry-form__input--mono"
                      onChange={(currentEvent) =>
                        handleTideEventChange(index, "time", currentEvent.currentTarget.value)
                      }
                      placeholder="Time"
                      type="text"
                      value={event.time}
                    />
                    <select
                      aria-label={`${event.label} direction`}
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
                      aria-label={`${event.label} height`}
                      className="entry-form__input entry-form__input--mono"
                      onChange={(currentEvent) =>
                        handleTideEventChange(index, "height", currentEvent.currentTarget.value)
                      }
                      placeholder="Height"
                      type="text"
                      value={event.height}
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : null}

        <datalist id="known-locations">
          {knownLocations.map((location) => (
            <option key={location} value={location} />
          ))}
        </datalist>
        <datalist id="known-lures">
          {knownLures.map((lure) => (
            <option key={lure} value={lure} />
          ))}
        </datalist>
      </form>

      <div className="journal__body">
        <section aria-label="Logged days" className="log">
          {visibleEntries.length > 0 ? (
            <div className="log__scroll">
              <table className="log-table">
                <thead>
                  <tr>
                    <th aria-sort={sortDirection("date")} className="log-table__col--date" scope="col">
                      <button
                        className="log-table__sort"
                        onClick={() => toggleSort("date")}
                        type="button"
                      >
                        Date{sortArrow("date")}
                      </button>
                    </th>
                    <th
                      aria-sort={sortDirection("location")}
                      className="log-table__col--location"
                      scope="col"
                    >
                      <button
                        className="log-table__sort"
                        onClick={() => toggleSort("location")}
                        type="button"
                      >
                        Location{sortArrow("location")}
                      </button>
                    </th>
                    <th className="log-table__col--time" scope="col">
                      Fished
                    </th>
                    <th className="log-table__col--time" scope="col">
                      Bite
                    </th>
                    {countColumns.map((column) => (
                      <th
                        aria-sort={sortDirection(column.key)}
                        className={`log-table__col--count log-table__number${
                          column.key === "landed" ? " log-table__col--landed" : ""
                        }`}
                        key={column.key}
                        scope="col"
                      >
                        <button
                          className="log-table__sort"
                          onClick={() => toggleSort(column.key)}
                          type="button"
                        >
                          {column.label}
                          {sortArrow(column.key)}
                        </button>
                      </th>
                    ))}
                    <th className="log-table__col--lure" scope="col">
                      Best lure
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {visibleEntries.map((entry) => {
                    const isSelected = selectedEntry?.id === entry.id;
                    const counts = [
                      entry.fishSeenCaught,
                      entry.hits,
                      entry.fishOn,
                    ];

                    return (
                      <tr
                        className={`log-table__row${
                          isSelected ? " log-table__row--selected" : ""
                        }`}
                        key={entry.id}
                        onClick={() => setSelectedEntryId(entry.id)}
                      >
                        <th scope="row">
                          <button
                            aria-pressed={isSelected}
                            className="log-table__day"
                            type="button"
                          >
                            {shortDate(entry.date, showYearInRows)}
                          </button>
                        </th>
                        <td title={entry.tideLocation}>
                          {entry.tideLocation || <span className="log-table__empty">—</span>}
                        </td>
                        <td className="log-table__mono">
                          {timeRange(entry.fishingStart, entry.fishingEnd) || (
                            <span className="log-table__empty">—</span>
                          )}
                        </td>
                        <td className="log-table__mono">
                          {timeRange(entry.biteWindowStart, entry.biteWindowEnd) || (
                            <span className="log-table__empty">—</span>
                          )}
                        </td>
                        {counts.map((count, index) => (
                          <td
                            className={`log-table__mono log-table__number${
                              count === 0 ? " log-table__empty" : ""
                            }`}
                            key={index}
                          >
                            {count}
                          </td>
                        ))}
                        <td
                          className={`log-table__mono log-table__number${
                            entry.fishLanded > 0 ? " log-table__landed" : " log-table__empty"
                          }`}
                        >
                          {entry.fishLanded}
                        </td>
                        <td title={entry.bestLure}>
                          {entry.bestLure || <span className="log-table__empty">—</span>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="log__empty">
              {entries.length === 0
                ? "No days logged yet. Save your first day above."
                : filter
                  ? `No days in ${seasonLabel} match “${filter}”.`
                  : `No days logged in ${seasonLabel}.`}
            </p>
          )}
          <p className="log__count">
            {visibleEntries.length} {visibleEntries.length === 1 ? "day" : "days"} in{" "}
            {seasonLabel}
            {filter ? ` matching “${filter}”` : ""} · click a row to read it
          </p>
        </section>

        {selectedEntry ? (
          <aside aria-label="Selected day" className="day-panel">
            <div className="day-panel__header">
              <div className="day-panel__heading">
                <h2 className="day-panel__title">{longDate(selectedEntry.date)}</h2>
                <div className="day-panel__actions">
                  <button
                    className="entry-form__button"
                    disabled={isBusy}
                    onClick={() => startEditingEntry(selectedEntry)}
                    type="button"
                  >
                    Edit
                  </button>
                  <button
                    className="entry-form__button entry-form__button--danger"
                    disabled={isBusy}
                    onClick={() => handleDeleteEntry(selectedEntry)}
                    type="button"
                  >
                    {isDeleting ? "Deleting..." : "Delete"}
                  </button>
                </div>
              </div>
              <p className="day-panel__meta">
                {[
                  selectedEntry.tideLocation,
                  selectedEntry.fishingCycle ? `Cycle ${selectedEntry.fishingCycle}` : "",
                ]
                  .filter(Boolean)
                  .join(" · ") || "No location logged"}
              </p>
            </div>

            <TideChart entry={selectedEntry} />

            <dl className="day-panel__grid">
              <div className="day-panel__item">
                <dt>Fished</dt>
                <dd>
                  {timeRange(selectedEntry.fishingStart, selectedEntry.fishingEnd) || (
                    <span className="day-panel__missing">Not logged</span>
                  )}
                </dd>
              </div>
              <div className="day-panel__item">
                <dt>Bite</dt>
                <dd>
                  {timeRange(selectedEntry.biteWindowStart, selectedEntry.biteWindowEnd) || (
                    <span className="day-panel__missing">Not logged</span>
                  )}
                </dd>
              </div>
              {selectedEntry.majorFishingTimes.length > 0 ? (
                <div className="day-panel__item">
                  <dt>Major</dt>
                  <dd>{selectedEntry.majorFishingTimes.join(" · ")}</dd>
                </div>
              ) : null}
              {selectedEntry.minorFishingTimes.length > 0 ? (
                <div className="day-panel__item">
                  <dt>Minor</dt>
                  <dd>{selectedEntry.minorFishingTimes.join(" · ")}</dd>
                </div>
              ) : null}
              {selectedEntry.tideEvents.map((event) => (
                <div className="day-panel__item" key={`${event.label}-${event.time}-${event.height}`}>
                  <dt>{event.label}</dt>
                  <dd>{formatTideEvent(event) || "Not logged"}</dd>
                </div>
              ))}
            </dl>

            <dl className="day-panel__counts">
              <div className="day-panel__item">
                <dt>Seen</dt>
                <dd>{selectedEntry.fishSeenCaught}</dd>
              </div>
              <div className="day-panel__item">
                <dt>Hits</dt>
                <dd>{selectedEntry.hits}</dd>
              </div>
              <div className="day-panel__item">
                <dt>On</dt>
                <dd>{selectedEntry.fishOn}</dd>
              </div>
              <div
                className={`day-panel__item${
                  selectedEntry.fishLanded > 0 ? " day-panel__item--landed" : ""
                }`}
              >
                <dt>Landed</dt>
                <dd>{selectedEntry.fishLanded}</dd>
              </div>
            </dl>

            <div className="day-panel__section">
              <h3 className="day-panel__label">Best lure</h3>
              <p className="day-panel__text">
                {selectedEntry.bestLure || (
                  <span className="day-panel__missing">Not logged</span>
                )}
              </p>
            </div>

            {selectedTideNotes.length > 0 ? (
              <div className="day-panel__section">
                <h3 className="day-panel__label">Tide notes</h3>
                <p className="day-panel__text day-panel__text--mono">
                  {selectedTideNotes.join("\n")}
                </p>
              </div>
            ) : null}

            <div className="day-panel__section">
              <h3 className="day-panel__label">Notes</h3>
              <p className="day-panel__text">
                {selectedEntry.notes || <span className="day-panel__missing">No notes</span>}
              </p>
            </div>

            {selectedEntry.photos.length > 0 ? (
              <div className="day-panel__photos">
                {selectedEntry.photos.map((photo) => (
                  <a
                    className="day-panel__photo"
                    href={photo.url}
                    key={photo.id}
                    rel="noreferrer"
                    target="_blank"
                  >
                    <Image alt={photo.originalName} height={300} src={photo.url} width={420} />
                  </a>
                ))}
              </div>
            ) : null}
          </aside>
        ) : null}
      </div>
    </main>
  );
}
