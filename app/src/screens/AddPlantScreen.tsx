import { useState } from "react";
import { Camera, Check, ChevronRight, Droplets, Sprout, Sun } from "lucide-react";
import type {
  CareGuideMk,
  CareGuideResponse,
  IdentifyCandidate,
  Plant,
  QuickBadgesMk,
  Schedules,
} from "../types";
import { fetchCareGuide, identifyPlant, isApiConfigured } from "../lib/api";
import { fileToScaledDataUrl } from "../lib/image";
import { newId } from "../lib/id";
import { addDaysISO, todayISO } from "../lib/dates";
import { wateringInterval } from "../lib/intervals";

interface Props {
  winterMode: boolean;
  onSave: (plant: Plant) => void;
}

interface PresetPlant {
  commonNameMk: string;
  shortSummaryMk: string;
  schedules: Schedules;
  quickBadgesMk: QuickBadgesMk;
  careGuideMk: CareGuideMk;
}

interface PendingPlant {
  commonNameMk: string;
  latinName: string;
}

const DEFAULT_NICKNAME = "Моето растение";

/** Рачни преспоставки — пополнуваат ЦЕЛОСЕН профил без ништо пишување. */
const PRESETS: { label: string; plant: PresetPlant }[] = [
  {
    label: "Често полевање (на 3 дена)",
    plant: {
      commonNameMk: "Зелено собно растение",
      shortSummaryMk: "Брзорастечко зелено растение што сака редовна вода и малку внимание секој ден.",
      schedules: { wateringDays: 3, mistingDays: 3, fertilizingDays: 14, rotatingDays: 3 },
      quickBadgesMk: {
        waterLevel: "Често",
        lightLevel: "Светло без директно сонце",
        humidityLevel: "Висока (сака прскање)",
        difficulty: "Лесно за нега",
      },
      careGuideMk: {
        wateringDetail:
          "Поливајте на секои три дена со млака вода; прво проверете со прст дали горниот слој е сув. Лете почесто, зиме поретко.",
        lightAndSpot:
          "Светло место без директно пладневно сонце, подалеку од промаи и радијатор.",
        humidityAndLeaves:
          "Прскајте ги лисјата на три дена со мека вода и бришете ја прашината со влажна крпа.",
        feedingAndSoil:
          "Ѓубрете на две недели со слаба течна прихрана; пресадувајте на пролет ако земјата е потрошена.",
        pruningAndCare:
          "Редовно отстранувајте жолти и суви лисја — растението веднаш насочува сила во нови изданоци.",
        commonMistake:
          "Почнувачите полеваат по календар, а не по состојба на почвата — секогаш проверете со прст пред поливање.",
        toxicityWarning: null,
      },
    },
  },
  {
    label: "Умерено полевање (на 6 дена)",
    plant: {
      commonNameMk: "Цвет со умерена нега",
      shortSummaryMk: "Спокоен собен цвет што не бара многу — идеален придружник за зафатени раце.",
      schedules: { wateringDays: 6, mistingDays: null, fertilizingDays: 21, rotatingDays: 4 },
      quickBadgesMk: {
        waterLevel: "Умерено",
        lightLevel: "Светло без директно сонце",
        humidityLevel: "Нормална",
        difficulty: "Лесно за нега",
      },
      careGuideMk: {
        wateringDetail:
          "Поливајте на околу шест дена, кога горниот слој земја ќе се исуши на допир; зиме дури и поретко.",
        lightAndSpot:
          "Светло до полуосончано место во соба; штетни му се и директното сонце и темниот агол.",
        humidityAndLeaves:
          "Не бара прскање — доволно е редовно да ја бришете прашината од лисјата.",
        feedingAndSoil:
          "Ѓубрете на три недели во сезоната на растење; пресадувајте на година-две во свежа земја.",
        pruningAndCare:
          "Кастрете ги долгите изданоци за погуст облик и чистете ги сувите лисја.",
        commonMistake:
          "Најчеста грешка е постојано влажна почва — подобро еднаш добро поливање отколку малку секој ден.",
        toxicityWarning: null,
      },
    },
  },
  {
    label: "Ретко / Сукулент (на 14 дена)",
    plant: {
      commonNameMk: "Сукулент",
      shortSummaryMk: "Независен сукулент што најдобро се снаоѓа кога ќе го заборавите малку.",
      schedules: { wateringDays: 14, mistingDays: null, fertilizingDays: 60, rotatingDays: 7 },
      quickBadgesMk: {
        waterLevel: "Ретко",
        lightLevel: "Директно сонце",
        humidityLevel: "Сув воздух",
        difficulty: "Лесно за нега",
      },
      careGuideMk: {
        wateringDetail:
          "Поливајте обилно, но ретко — на околу две недели; земјата мора целосно да се исуши меѓу поливањата. Зиме дури и поретко.",
        lightAndSpot:
          "Најсветлиот прозорец со директно сонце; промаите ги поднесува, но не и влажноста.",
        humidityAndLeaves:
          "Никогаш не прскајте — мокри лисја значат гниење. Прашина бришете со мека сувa четка.",
        feedingAndSoil:
          "Ѓубрете ретко, на два месеца, со специјална прихрана за кактуси; пресадувајте во песочна мешавина на пролет.",
        pruningAndCare:
          "Отстранувајте ги повехнатите лисја на дното — сукулентот сам се одржува.",
        commonMistake:
          "Најчеста грешка е премногу вода — сукулентот умира од прекумерна грижа, не од занемарување.",
        toxicityWarning: null,
      },
    },
  },
  {
    label: "Полусенка (на 7 дена)",
    plant: {
      commonNameMk: "Растение за полусенка",
      shortSummaryMk: "Елегантно растение за длабоки соби што цени мир и мека светлина.",
      schedules: { wateringDays: 7, mistingDays: 7, fertilizingDays: 21, rotatingDays: 3 },
      quickBadgesMk: {
        waterLevel: "Умерено",
        lightLevel: "Полусенка",
        humidityLevel: "Висока (сака прскање)",
        difficulty: "Средно",
      },
      careGuideMk: {
        wateringDetail:
          "Поливајте на секоја недела; земјата нека е малку влажна, но никогаш мочуриште.",
        lightAndSpot:
          "Полусенка — неколку метри од прозорецот; штетни му се и директното сонце и темниот агол.",
        humidityAndLeaves:
          "Прскајте на седум дена и редовно бришете ја прашината — големите лисја многу неа собираат.",
        feedingAndSoil:
          "Ѓубрете на три недели со слаб раствор; пресадувајте на две години во пухава земја.",
        pruningAndCare:
          "Кастрете ги долгите изданоци за погуст облик и отстранувајте ги сувите лисја.",
        commonMistake:
          "Најчеста грешка е преместување од место на место — ова растение сака стабилност.",
        toxicityWarning: null,
      },
    },
  },
];

function buildPlant(preset: PresetPlant, nickname: string, photo: string | null): Plant {
  const today = todayISO();
  const name = nickname.trim() || preset.commonNameMk;
  return {
    id: newId(),
    nickname: name,
    commonNameMk: preset.commonNameMk,
    latinName: "",
    shortSummaryMk: preset.shortSummaryMk,
    schedules: preset.schedules,
    nextWaterDate: addDaysISO(today, preset.schedules.wateringDays),
    nextMistDate:
      preset.schedules.mistingDays !== null
        ? addDaysISO(today, preset.schedules.mistingDays)
        : null,
    nextFertilizeDate: addDaysISO(today, preset.schedules.fertilizingDays),
    nextRotateDate: addDaysISO(today, preset.schedules.rotatingDays),
    quickBadgesMk: preset.quickBadgesMk,
    careGuideMk: preset.careGuideMk,
    photos: photo
      ? [{ id: newId(), dataUrl: photo, createdAt: new Date().toISOString(), note: "Додадена при креирање" }]
      : [],
    diagnoses: [],
  };
}

/** Го мапира одговорот од /care-guide во локален Plant (старата CareGuideMk форма). */
function guideToPlant(guide: CareGuideResponse, photo: string | null, winter: boolean): Plant {
  const today = todayISO();
  const s = guide.schedules;
  const mistingDays = typeof s.mistingDays === "number" ? s.mistingDays : null;
  const guideMk = guide.careGuideMk;
  // Основата е летниот интервал; сезонскиот одговор на серверот не се множи повторно.
  const watering = {
    wateringDays: s.wateringDaysSummer ?? s.wateringDays,
    ...(s.wateringDaysWinter !== undefined ? { wateringDaysWinter: s.wateringDaysWinter } : {}),
  };
  const careGuideMk: CareGuideMk = {
    wateringDetail: guideMk.wateringDetail,
    seasonalNote: guideMk.seasonalNote,
    lightAndSpot: guideMk.lightAndSpot,
    humidityAndLeaves: guideMk.humidityAndLeaves,
    feedingAndSoil: guideMk.feedingAndSoil,
    pruningAndCare:
      guideMk.pruningAndPropagation ??
      guideMk.pruningAndCare ??
      "Отстранувајте ги сувите лисја редовно за погуст раст.",
    commonMistake: guideMk.commonMistake,
    toxicityWarning: guideMk.toxicityWarning ?? null,
  };
  return {
    id: newId(),
    nickname: guide.commonNameMk,
    commonNameMk: guide.commonNameMk,
    latinName: guide.latinName,
    shortSummaryMk: guide.shortSummaryMk,
    schedules: {
      ...watering,
      mistingDays,
      fertilizingDays: s.fertilizingDays,
      rotatingDays: s.rotatingDays,
    },
    nextWaterDate: addDaysISO(today, wateringInterval({ ...watering, mistingDays, fertilizingDays: s.fertilizingDays, rotatingDays: s.rotatingDays }, winter)),
    nextMistDate: mistingDays !== null ? addDaysISO(today, mistingDays) : null,
    nextFertilizeDate: addDaysISO(today, s.fertilizingDays),
    nextRotateDate: addDaysISO(today, s.rotatingDays),
    quickBadgesMk: guide.quickBadgesMk,
    careGuideMk,
    photos: photo
      ? [{ id: newId(), dataUrl: photo, createdAt: new Date().toISOString(), note: "Додадена при креирање" }]
      : [],
    diagnoses: [],
  };
}

/** Карти со текст од водичот — pruningAndPropagation има предност пред старото поле. */
function pruningText(guide: CareGuideResponse): string {
  return (
    guide.careGuideMk.pruningAndPropagation ??
    guide.careGuideMk.pruningAndCare ??
    "Отстранувајте ги сувите лисја редовно."
  );
}

export default function AddPlantScreen({ winterMode, onSave }: Props) {
  const [photo, setPhoto] = useState<string | null>(null);
  const [candidates, setCandidates] = useState<IdentifyCandidate[] | null>(null);
  const [showManual, setShowManual] = useState(false);
  const [manualName, setManualName] = useState("");
  const [userNotes, setUserNotes] = useState("");
  const [pending, setPending] = useState<PendingPlant | null>(null);
  const [guide, setGuide] = useState<CareGuideResponse | null>(null);
  const [guideBusy, setGuideBusy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [guideError, setGuideError] = useState<string | null>(null);

  async function onPhotoSelected(file: File) {
    setError(null);
    setGuideError(null);
    setGuide(null);
    setPending(null);
    try {
      const dataUrl = await fileToScaledDataUrl(file);
      setPhoto(dataUrl);
      if (!isApiConfigured()) {
        setCandidates(null);
        setShowManual(true);
        return;
      }
      setBusy(true);
      const result = await identifyPlant(dataUrl);
      if (result.length === 0) {
        setCandidates(null);
        setShowManual(true);
        setError("Моделот не препозна растение на фотографијата. Изберете рачно долу.");
      } else {
        setCandidates(result);
        setShowManual(false);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Препознавањето не успеа. Изберете рачно долу.");
      setShowManual(true);
    } finally {
      setBusy(false);
    }
  }

  /** Чекор 2: за потврден кандидат или рачно внесено име → POST /care-guide. */
  async function confirmPlant(target: PendingPlant) {
    setError(null);
    setGuideError(null);
    setPending(target);
    setGuide(null);
    setGuideBusy(true);
    try {
      const result = await fetchCareGuide({
        commonNameMk: target.commonNameMk,
        latinName: target.latinName || undefined,
        userNotes: userNotes.trim() || undefined,
      });
      setGuide(result);
    } catch (err) {
      setGuideError(err instanceof Error ? err.message : "Генерирањето на водичот не успеа. Обидете се повторно.");
    } finally {
      setGuideBusy(false);
    }
  }

  function confirmManual() {
    const name = manualName.trim();
    if (!name) {
      setGuideError("Внесете го името на растението прво.");
      return;
    }
    void confirmPlant({ commonNameMk: name, latinName: "" });
  }

  function backToCandidates() {
    setGuide(null);
    setPending(null);
    setGuideError(null);
  }

  // ——— Чекор 2: вчитување и преглед на водичот за нега ———

  if (guideBusy && pending) {
    return (
      <section>
        <h2 className="mb-1 text-lg font-bold text-forest-dark">{pending.commonNameMk}</h2>
        <div className="card mb-4 flex items-center gap-3">
          <span className="inline-flex h-8 w-8 shrink-0 animate-pulse items-center justify-center rounded-full bg-forest-pale">
            <Sprout className="h-5 w-5 text-forest" />
          </span>
          <p className="font-semibold text-forest-dark">Подготвувам детален план за нега…</p>
        </div>
        {guideError && (
          <p className="mb-4 rounded-xl bg-terra-pale p-3 text-terra-dark" role="alert">
            {guideError}
          </p>
        )}
      </section>
    );
  }

  if (guide) {
    const s = guide.schedules;
    return (
      <section>
        <h2 className="mb-1 text-lg font-bold text-forest-dark">{guide.commonNameMk}</h2>
        {guide.latinName && <p className="mb-1 text-sm italic text-forest-light">{guide.latinName}</p>}
        <p className="mb-3 text-sm text-forest-dark">{guide.shortSummaryMk}</p>

        <div className="mb-4 grid grid-cols-2 gap-3">
          <div className="rounded-2xl bg-sky-50 p-3.5">
            <Droplets className="h-5 w-5 text-sky-600" />
            <p className="mt-1.5 text-sm font-bold text-forest-dark">Полевање</p>
            <p className="text-sm text-forest-dark">Сега: на {s.wateringDays} дена</p>
            {(s.wateringDaysSummer !== undefined || s.wateringDaysWinter !== undefined) && (
              <p className="mt-1 text-xs text-forest-light">
                Лете: {s.wateringDaysSummer ?? "?"} дена · Зиме: {s.wateringDaysWinter ?? "?"} дена
              </p>
            )}
          </div>
          <div className="rounded-2xl bg-amber-50 p-3.5">
            <Sun className="h-5 w-5 text-amber-600" />
            <p className="mt-1.5 text-sm font-bold text-forest-dark">Светлина</p>
            <p className="text-sm text-forest-dark">{guide.quickBadgesMk.lightLevel}</p>
            <p className="mt-1 text-xs text-forest-light">
              {s.mistingDays !== null ? `Прска на ${s.mistingDays} дена` : "Без прскање"}
            </p>
          </div>
        </div>

        {guide.quickBadgesMk.difficulty && (
          <p className="mb-3 inline-block rounded-full bg-forest-pale px-3 py-1 text-xs font-semibold text-forest">
            {guide.quickBadgesMk.difficulty}
          </p>
        )}

        <div className="card mb-3">
          <div className="mb-1.5 flex items-center gap-2">
            <Droplets className="h-5 w-5 shrink-0 text-forest" />
            <h4 className="font-bold text-forest-dark">Како и колку да се полева</h4>
          </div>
          <p className="text-sm text-forest-dark">{guide.careGuideMk.wateringDetail}</p>
        </div>

        {guide.careGuideMk.seasonalNote && (
          <div className="card mb-3">
            <h4 className="mb-1.5 font-bold text-forest-dark">Сезонски совет</h4>
            <p className="text-sm text-forest-dark">{guide.careGuideMk.seasonalNote}</p>
          </div>
        )}

        <div className="card mb-3">
          <div className="mb-1.5 flex items-center gap-2">
            <Sun className="h-5 w-5 shrink-0 text-forest" />
            <h4 className="font-bold text-forest-dark">Идеално место и светлина</h4>
          </div>
          <p className="text-sm text-forest-dark">{guide.careGuideMk.lightAndSpot}</p>
        </div>

        <div className="card mb-3">
          <h4 className="mb-1.5 font-bold text-forest-dark">Листови и влажност</h4>
          <p className="text-sm text-forest-dark">{guide.careGuideMk.humidityAndLeaves}</p>
        </div>

        <div className="card mb-3">
          <div className="mb-1.5 flex items-center gap-2">
            <Sprout className="h-5 w-5 shrink-0 text-forest" />
            <h4 className="font-bold text-forest-dark">Прихрана и почва</h4>
          </div>
          <p className="text-sm text-forest-dark">{guide.careGuideMk.feedingAndSoil}</p>
        </div>

        <div className="card mb-3">
          <h4 className="mb-1.5 font-bold text-forest-dark">Кроење и размножување</h4>
          <p className="text-sm text-forest-dark">{pruningText(guide)}</p>
        </div>

        <div className="mb-3 rounded-2xl bg-terra-pale p-4">
          <h4 className="mb-1.5 font-bold text-terra-dark">Најчеста грешка</h4>
          <p className="text-sm text-terra-dark">{guide.careGuideMk.commonMistake}</p>
        </div>

        {guide.careGuideMk.toxicityWarning ? (
          <div className="mb-4 rounded-2xl bg-terra-pale p-4">
            <h4 className="mb-1.5 font-bold text-terra-dark">Внимание — токсичност</h4>
            <p className="text-sm text-terra-dark">{guide.careGuideMk.toxicityWarning}</p>
          </div>
        ) : (
          <div className="mb-4 flex items-center gap-3 rounded-2xl bg-forest-pale p-4">
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-forest">
              <Check className="h-5 w-5 text-cream" />
            </span>
            <p className="font-semibold text-forest-dark">Безбедно за миленици и деца</p>
          </div>
        )}

        <button
          type="button"
          onClick={() => onSave(guideToPlant(guide, photo, winterMode))}
          className="btn-primary mb-2 w-full gap-2"
        >
          <Check className="h-5 w-5" />
          Зачувај во „Мои растенија“
        </button>
        <button type="button" onClick={backToCandidates} className="btn-secondary mb-4 w-full">
          ← Изберете друг кандидат
        </button>
      </section>
    );
  }

  // ——— Чекор 1: фотографија, кандидати и рачен избор ———

  return (
    <section>
      <h2 className="mb-1 text-lg font-bold text-forest-dark">Ново растение</h2>
      <p className="mb-3 text-sm text-forest-light">
        Сликајте, проверете кој кандидат се совпаѓа — и тоа е се.
      </p>

      <div className="card mb-4">
        <label htmlFor="add-photo" className="btn-primary w-full cursor-pointer gap-2">
          <Camera className="h-5 w-5" />
          {busy ? "Се препознава…" : photo ? "Смени фотографија" : "Фотографија и препознавање"}
        </label>
        <input
          id="add-photo"
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) void onPhotoSelected(file);
          }}
        />
        {photo && (
          <img
            src={photo}
            alt="Избрано растение"
            className="mt-3 h-44 w-full rounded-2xl object-cover"
          />
        )}
      </div>

      {candidates && candidates.length > 0 && (
        <div className="mb-4">
          <p className="field-label">
            Проверете ги визуелните црти и допрнете кандидат што најмногу личи:
          </p>
          <div className="flex flex-col gap-3">
            {candidates.map((candidate, i) => (
              <button
                key={`${candidate.latinName}-${i}`}
                type="button"
                onClick={() => void confirmPlant({ commonNameMk: candidate.commonNameMk, latinName: candidate.latinName })}
                className="card block w-full text-left transition-transform active:scale-[0.98]"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="break-words font-bold text-forest-dark">{candidate.commonNameMk}</p>
                    <p className="text-sm italic text-forest-light">{candidate.latinName}</p>
                  </div>
                  <span className="shrink-0 rounded-full bg-forest px-2.5 py-1 text-xs font-bold text-cream">
                    {candidate.confidence}% сигурност
                  </span>
                </div>
                <p className="mt-2 text-sm text-forest-dark">{candidate.shortSummaryMk}</p>
                {candidate.visualCluesMk.length > 0 && (
                  <ul className="mt-2 space-y-1">
                    {candidate.visualCluesMk.map((clue, j) => (
                      <li key={j} className="flex items-start gap-1.5 text-sm text-forest-dark">
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-forest" />
                        {clue}
                      </li>
                    ))}
                  </ul>
                )}
                <p className="mt-2 inline-flex items-center gap-0.5 text-sm font-semibold text-terra">
                  Ова е моето растение
                  <ChevronRight className="h-4 w-4" />
                </p>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Заедничка белешка за местоположбата — оди како userNotes во /care-guide. */}
      {(candidates || showManual) && (
        <div className="card mb-4">
          <label className="field-label" htmlFor="user-notes">
            Каде стои растението? (по желба)
          </label>
          <input
            id="user-notes"
            className="field-input"
            placeholder="Пр. на светол прозорец, во сенка, на тераса…"
            value={userNotes}
            onChange={(e) => setUserNotes(e.target.value)}
          />
        </div>
      )}

      {candidates && candidates.length > 0 && !showManual && (
        <button
          type="button"
          onClick={() => setShowManual(true)}
          className="btn-secondary mb-4 w-full"
        >
          Не е ниту едно — внеси име рачно
        </button>
      )}

      {showManual && (
        <div className="card mb-4">
          <label className="field-label" htmlFor="manual-name">
            Име на растението
          </label>
          <input
            id="manual-name"
            className="field-input"
            placeholder="Пр. Мушкатла, Бенџамин, Алое…"
            value={manualName}
            onChange={(e) => setManualName(e.target.value)}
          />
          <button
            type="button"
            onClick={confirmManual}
            disabled={guideBusy}
            className="btn-primary mt-3 w-full gap-2 disabled:opacity-60"
          >
            <Check className="h-5 w-5" />
            Потврди и подготви план за нега
          </button>

          {!isApiConfigured() && (
            <>
              <p className="field-label mt-4">Брз избор на нега — допрнете и сè се зачувува само:</p>
              <div className="mt-2 flex flex-col gap-2">
                {PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => onSave(buildPlant(preset.plant, manualName || DEFAULT_NICKNAME, photo))}
                    className="btn-secondary !justify-start text-left"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </>
          )}
          <p className="mt-3 text-sm text-forest-light">
            Името можете подоцна да го смените во деталите на растението.
          </p>
        </div>
      )}

      {!busy && !guideBusy && !isApiConfigured() && !showManual && (
        <p className="mb-4 text-sm text-forest-light">
          Нема врска со серверот за препознавање. Долу можете рачно да изберете тип на нега.
        </p>
      )}

      {error && (
        <p className="mb-4 rounded-xl bg-terra-pale p-3 text-terra-dark" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
