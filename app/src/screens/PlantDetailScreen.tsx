import { useState } from "react";
import type { LucideIcon } from "lucide-react";
import {
  Camera,
  Check,
  Clock,
  CloudSun,
  Droplets,
  HeartPulse,
  Images,
  Minus,
  Pencil,
  Plus,
  Scissors,
  ShieldAlert,
  Sparkles,
  Sprout,
  Sun,
  Trash2,
  X,
} from "lucide-react";
import type { Diagnosis, Plant, PlantPhoto } from "../types";
import { diagnosePlant, isApiConfigured } from "../lib/api";
import { fileToScaledDataUrl } from "../lib/image";
import { newId } from "../lib/id";
import { addDaysISO, dueLabel, formatDateMk, todayISO } from "../lib/dates";

interface Props {
  plant: Plant;
  onBack: () => void;
  onUpdate: (plant: Plant) => void;
  onDelete: (plantId: string) => void;
}

const GUIDE_SECTIONS: { Icon: LucideIcon; title: string; field: keyof Plant["careGuideMk"] }[] = [
  { Icon: Droplets, title: "Како и колку да се полева", field: "wateringDetail" },
  { Icon: Sun, title: "Идеално место и светлина", field: "lightAndSpot" },
  { Icon: Sparkles, title: "Листови и влажност на воздух", field: "humidityAndLeaves" },
  { Icon: Sprout, title: "Прихрана и почва", field: "feedingAndSoil" },
  { Icon: Scissors, title: "Кастрење и одржување", field: "pruningAndCare" },
];

const SYMPTOM_OPTIONS = [
  "Жолти листови",
  "Суви/кафеави врвови",
  "Дамки на листовите",
  "Овенато/меко",
  "Ситни бубачки/пајажина",
];

function StepperRow({
  Icon,
  label,
  valueText,
  onDec,
  onInc,
}: {
  Icon: LucideIcon;
  label: string;
  valueText: string;
  onDec: () => void;
  onInc: () => void;
}) {
  return (
    <div className="flex items-center justify-between gap-2">
      <div className="flex min-w-0 items-center gap-2">
        <Icon className="h-5 w-5 shrink-0 text-forest" />
        <div className="min-w-0">
          <p className="text-sm font-bold text-forest-dark">{label}</p>
          <p className="text-xs text-forest-light">{valueText}</p>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <button
          type="button"
          aria-label={`${label}: поретко`}
          onClick={onDec}
          className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-forest-pale text-forest"
        >
          <Minus className="h-5 w-5" />
        </button>
        <button
          type="button"
          aria-label={`${label}: почесто`}
          onClick={onInc}
          className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-forest-pale text-forest"
        >
          <Plus className="h-5 w-5" />
        </button>
      </div>
    </div>
  );
}

export default function PlantDetailScreen({ plant, onBack, onUpdate, onDelete }: Props) {
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState("");
  const [viewPhotoId, setViewPhotoId] = useState<string | null>(null);
  const [showComparison, setShowComparison] = useState(false);
  const [selectedSymptoms, setSelectedSymptoms] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const guide = plant.careGuideMk;
  const viewPhoto = plant.photos.find((p) => p.id === viewPhotoId) ?? null;
  // Хронологијата е newcomer-first; за споредба се подредуваат по датум.
  const sortedPhotos = [...plant.photos].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const firstPhoto = sortedPhotos[0] ?? null;
  const lastPhoto = sortedPhotos[sortedPhotos.length - 1] ?? null;

  function toggleSymptom(symptom: string) {
    setSelectedSymptoms((prev) =>
      prev.includes(symptom) ? prev.filter((s) => s !== symptom) : [...prev, symptom],
    );
  }

  function startRename() {
    setNameDraft(plant.nickname);
    setEditingName(true);
  }

  function saveName() {
    const next = nameDraft.trim();
    onUpdate({ ...plant, nickname: next || plant.commonNameMk });
    setEditingName(false);
  }

  function changeInterval(field: "wateringDays" | "fertilizingDays", delta: number) {
    const current = plant.schedules[field];
    const next = Math.max(1, Math.min(90, current + delta));
    if (next === current) return;
    const today = todayISO();
    onUpdate({
      ...plant,
      // Рачна промена на полевањето го заменува и предложениот зимски интервал.
      schedules: {
        ...plant.schedules,
        [field]: next,
        ...(field === "wateringDays" ? { wateringDaysWinter: undefined } : {}),
      },
      ...(field === "wateringDays"
        ? { nextWaterDate: addDaysISO(today, next) }
        : { nextFertilizeDate: addDaysISO(today, next) }),
    });
  }

  function changeMisting(delta: number) {
    const current = plant.schedules.mistingDays ?? 3;
    const next = Math.max(1, Math.min(30, current + delta));
    onUpdate({
      ...plant,
      schedules: { ...plant.schedules, mistingDays: next },
      nextMistDate: addDaysISO(todayISO(), next),
    });
  }

  function toggleMisting() {
    const today = todayISO();
    if (plant.schedules.mistingDays === null) {
      // Вклучи прскање со стандардни 3 дена.
      onUpdate({
        ...plant,
        schedules: { ...plant.schedules, mistingDays: 3 },
        nextMistDate: addDaysISO(today, 3),
      });
    } else {
      onUpdate({
        ...plant,
        schedules: { ...plant.schedules, mistingDays: null },
        nextMistDate: null,
      });
    }
  }

  async function addPhoto(file: File) {
    setError(null);
    try {
      const dataUrl = await fileToScaledDataUrl(file);
      const photo: PlantPhoto = {
        id: newId(),
        dataUrl,
        createdAt: new Date().toISOString(),
        note: "Додадена фотографија",
      };
      onUpdate({ ...plant, photos: [photo, ...plant.photos] });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Фотографијата не може да се додаде.");
    }
  }

  async function runDiagnosis() {
    const photo = plant.photos[0];
    if (!photo) {
      setError("Прво додајте фотографија на растението, па обидете се повторно.");
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const causes = await diagnosePlant(photo.dataUrl, plant.commonNameMk, selectedSymptoms);
      const diagnosis: Diagnosis = { id: newId(), createdAt: new Date().toISOString(), causes };
      onUpdate({ ...plant, diagnoses: [diagnosis, ...plant.diagnoses] });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Прегледот не успеа. Обидете се повторно.");
    } finally {
      setBusy(false);
    }
  }

  function deleteViewPhoto() {
    if (!viewPhoto) return;
    onUpdate({ ...plant, photos: plant.photos.filter((p) => p.id !== viewPhoto.id) });
    setViewPhotoId(null);
  }

  function removePlant() {
    if (
      window.confirm(
        `Дали сте сигурни дека сакате трајно да го избришете „${plant.nickname}“ со сите фотографи? Ова не може да се врати.`,
      )
    ) {
      onDelete(plant.id);
    }
  }

  const heroPhoto = plant.photos[0];

  return (
    <section>
      {/* ——— Херо фотографија ——— */}
      <div className="relative -mx-4 -mt-4 mb-4">
        {heroPhoto ? (
          <img
            src={heroPhoto.dataUrl}
            alt={plant.nickname}
            className="h-60 w-full object-cover"
          />
        ) : (
          <div className="flex h-60 w-full items-center justify-center bg-gradient-to-br from-forest to-forest-light text-6xl font-bold text-cream">
            {plant.commonNameMk.charAt(0)}
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-black/10" />

        <button
          type="button"
          onClick={onBack}
          className="absolute left-3 top-3 inline-flex min-h-[48px] items-center rounded-full bg-black/45 px-4 font-semibold text-white"
        >
          ← Назад
        </button>

        <div className="absolute inset-x-4 bottom-3 text-white">
          <div className="flex items-start gap-2">
            <h2 className="min-w-0 flex-1 text-xl font-bold">{plant.nickname}</h2>
            <button
              type="button"
              onClick={startRename}
              aria-label="Промени име"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/25"
            >
              <Pencil className="h-4 w-4" />
            </button>
          </div>
          {plant.latinName && (
            <p className="text-sm italic text-white/85">{plant.latinName}</p>
          )}
          {plant.shortSummaryMk && (
            <p className="mt-1 line-clamp-2 text-sm text-white/95">{plant.shortSummaryMk}</p>
          )}
          <span className="mt-1.5 inline-block rounded-full bg-white/25 px-2.5 py-1 text-xs font-semibold">
            {plant.quickBadgesMk.difficulty}
          </span>
        </div>
      </div>

      {editingName && (
        <div className="mb-4 flex gap-2">
          <input
            className="field-input flex-1"
            value={nameDraft}
            autoFocus
            placeholder="Прекар (на пр. Големата кај балконот)"
            onChange={(e) => setNameDraft(e.target.value)}
          />
          <button
            type="button"
            onClick={saveName}
            aria-label="Зачувај име"
            className="btn-primary !min-w-[56px] !px-3"
          >
            <Check className="h-5 w-5" />
          </button>
        </div>
      )}

      {/* ——— Брз преглед ——— */}
      <h3 className="mb-2 text-base font-bold text-forest-dark">Брз преглед</h3>
      <div className="mb-4 grid grid-cols-2 gap-3">
        <div className="rounded-2xl bg-sky-50 p-3.5">
          <Droplets className="h-5 w-5 text-sky-600" />
          <p className="mt-1.5 text-sm font-bold text-forest-dark">Вода</p>
          <p className="text-sm text-forest-dark">На {plant.schedules.wateringDays} дена</p>
          <p className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-sky-700">
            <Clock className="h-3.5 w-3.5" />
            Следно: {dueLabel(plant.nextWaterDate)}
          </p>
        </div>
        <div className="rounded-2xl bg-amber-50 p-3.5">
          <Sun className="h-5 w-5 text-amber-600" />
          <p className="mt-1.5 text-sm font-bold text-forest-dark">Светлина</p>
          <p className="text-sm text-forest-dark">{plant.quickBadgesMk.lightLevel}</p>
          <p className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-amber-700">
            <Clock className="h-3.5 w-3.5" />
            Врти на {plant.schedules.rotatingDays} дена
          </p>
        </div>
        <div className="rounded-2xl bg-teal-50 p-3.5">
          <Sparkles className="h-5 w-5 text-teal-600" />
          <p className="mt-1.5 text-sm font-bold text-forest-dark">Влажност</p>
          <p className="text-sm text-forest-dark">{plant.quickBadgesMk.humidityLevel}</p>
          <p className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-teal-700">
            <Clock className="h-3.5 w-3.5" />
            {plant.schedules.mistingDays !== null
              ? `Прска на ${plant.schedules.mistingDays} дена`
              : "Без прскање"}
          </p>
        </div>
        <div className="rounded-2xl bg-emerald-50 p-3.5">
          <Sprout className="h-5 w-5 text-emerald-600" />
          <p className="mt-1.5 text-sm font-bold text-forest-dark">Прихрана</p>
          <p className="text-sm text-forest-dark">На {plant.schedules.fertilizingDays} дена</p>
          <p className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
            <Clock className="h-3.5 w-3.5" />
            Следно: {dueLabel(plant.nextFertilizeDate)}
          </p>
        </div>
      </div>

      {/* ——— Прилагоди потсетници (без пишување) ——— */}
      <h3 className="mb-2 text-base font-bold text-forest-dark">Прилагоди потсетници</h3>
      <div className="card mb-4 space-y-4">
        <StepperRow
          Icon={Droplets}
          label="Полевање"
          valueText={`На ${plant.schedules.wateringDays} дена`}
          onDec={() => changeInterval("wateringDays", -1)}
          onInc={() => changeInterval("wateringDays", 1)}
        />
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <Sparkles className="h-5 w-5 shrink-0 text-forest" />
            <div className="min-w-0">
              <p className="text-sm font-bold text-forest-dark">Прскање листови</p>
              <p className="text-xs text-forest-light">
                {plant.schedules.mistingDays !== null
                  ? `На ${plant.schedules.mistingDays} дена`
                  : "Исклучено — не го сака мокрото лисје"}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {plant.schedules.mistingDays !== null ? (
              <>
                <button
                  type="button"
                  aria-label="Прскање: поретко"
                  onClick={() => changeMisting(-1)}
                  className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-forest-pale text-forest"
                >
                  <Minus className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  aria-label="Прскање: почесто"
                  onClick={() => changeMisting(1)}
                  className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-forest-pale text-forest"
                >
                  <Plus className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  aria-label="Исклучи прскање"
                  onClick={toggleMisting}
                  className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-terra-pale text-terra-dark"
                >
                  <X className="h-5 w-5" />
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={toggleMisting}
                className="inline-flex min-h-[48px] items-center rounded-full bg-forest-pale px-4 text-sm font-semibold text-forest"
              >
                Вклучи
              </button>
            )}
          </div>
        </div>
        <StepperRow
          Icon={Sprout}
          label="Прихрана"
          valueText={`На ${plant.schedules.fertilizingDays} дена`}
          onDec={() => changeInterval("fertilizingDays", -1)}
          onInc={() => changeInterval("fertilizingDays", 1)}
        />
        <p className="text-xs text-forest-light">
          Со секоја промена следните датуми се пресметуваат веднаш.
        </p>
      </div>

      {/* ——— Безбедност ——— */}
      {guide.toxicityWarning ? (
        <div className="mb-4 flex items-start gap-3 rounded-2xl bg-terra-pale p-4">
          <ShieldAlert className="mt-0.5 h-6 w-6 shrink-0 text-terra-dark" />
          <div>
            <p className="font-bold text-terra-dark">Внимание — не е безбедно за миленици</p>
            <p className="mt-0.5 text-sm text-terra-dark">{guide.toxicityWarning}</p>
          </div>
        </div>
      ) : (
        <div className="mb-4 flex items-center gap-3 rounded-2xl bg-forest-pale p-4">
          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-forest">
            <Check className="h-5 w-5 text-cream" />
          </span>
          <p className="font-semibold text-forest-dark">Безбедно за миленици и деца</p>
        </div>
      )}

      {/* ——— Карта за нега ——— */}
      <h3 className="mb-2 text-base font-bold text-forest-dark">Карта за нега</h3>
      {guide.seasonalNote && (
        <div className="card mb-3">
          <div className="mb-1.5 flex items-center gap-2">
            <CloudSun className="h-5 w-5 shrink-0 text-forest" />
            <h4 className="font-bold text-forest-dark">Сезонски совет</h4>
          </div>
          <p className="text-sm text-forest-dark">{guide.seasonalNote}</p>
        </div>
      )}
      {GUIDE_SECTIONS.map(({ Icon, title, field }) => (
        <div key={title} className="card mb-3">
          <div className="mb-1.5 flex items-center gap-2">
            <Icon className="h-5 w-5 shrink-0 text-forest" />
            <h4 className="font-bold text-forest-dark">{title}</h4>
          </div>
          <p className="text-sm text-forest-dark">{guide[field]}</p>
        </div>
      ))}
      <div className="mb-4 rounded-2xl bg-terra-pale p-4">
        <div className="mb-1.5 flex items-center gap-2">
          <ShieldAlert className="h-5 w-5 shrink-0 text-terra-dark" />
          <h4 className="font-bold text-terra-dark">Најчеста грешка</h4>
        </div>
        <p className="text-sm text-terra-dark">{guide.commonMistake}</p>
      </div>

      {/* ——— Дејства ——— */}
      <div className="mb-3">
        <p className="mb-2 text-sm font-semibold text-forest">
          Изгледа болно? Штипнете што гледате (по желба):
        </p>
        <div className="flex flex-wrap gap-2">
          {SYMPTOM_OPTIONS.map((symptom) => {
            const active = selectedSymptoms.includes(symptom);
            return (
              <button
                key={symptom}
                type="button"
                aria-pressed={active}
                onClick={() => toggleSymptom(symptom)}
                className={`min-h-[48px] rounded-xl px-4 text-sm font-semibold ${
                  active ? "bg-terra text-white" : "bg-forest-pale text-forest-dark"
                }`}
              >
                {symptom}
              </button>
            );
          })}
        </div>
      </div>

      <button
        type="button"
        onClick={() => void runDiagnosis()}
        disabled={busy}
        className="btn-primary mb-3 w-full gap-2 disabled:opacity-60"
      >
        <HeartPulse className="h-5 w-5" />
        {busy ? "Се проверува…" : "Изгледа болно? AI преглед на листови"}
      </button>

      {!isApiConfigured() && (
        <p className="mb-4 text-sm text-terra-dark">
          AI прегледот бара поврзување со серверот (погледнете README).
        </p>
      )}

      {error && (
        <p className="mb-4 rounded-xl bg-terra-pale p-3 text-terra-dark" role="alert">
          {error}
        </p>
      )}

      {/* ——— Хронологија на фотографиите ——— */}
      {plant.photos.length >= 2 && firstPhoto && lastPhoto && (
        <button
          type="button"
          onClick={() => setShowComparison(true)}
          className="btn-secondary mb-2 w-full gap-2"
        >
          <Images className="h-5 w-5" />
          Спореди прва и последна
        </button>
      )}
      <h3 className="mb-2 text-base font-bold text-forest-dark">Хронологија на фотографиите</h3>
      <div className="mb-4 flex gap-3 overflow-x-auto pb-1">
        <label className="flex h-28 w-24 shrink-0 cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed border-forest-pale text-forest">
          <Camera className="h-5 w-5" />
          <span className="px-1 text-center text-xs font-semibold">Додај</span>
          <input
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) void addPhoto(file);
            }}
          />
        </label>
        {plant.photos.map((photo) => (
          <figure key={photo.id} className="w-28 shrink-0">
            <button
              type="button"
              onClick={() => setViewPhotoId(photo.id)}
              aria-label="Голема фотографија"
              className="block"
            >
              <img
                src={photo.dataUrl}
                alt={photo.note ?? plant.nickname}
                className="h-28 w-28 rounded-2xl object-cover"
              />
            </button>
            <figcaption className="mt-1 text-center text-xs text-forest-light">
              {formatDateMk(photo.createdAt.slice(0, 10))}
            </figcaption>
          </figure>
        ))}
      </div>

      {/* ——— Претходни AI прегледи ——— */}
      {plant.diagnoses.length > 0 && (
        <div className="space-y-3">
          <h3 className="flex items-center gap-2 text-base font-bold text-forest-dark">
            <HeartPulse className="h-5 w-5 text-terra" />
            Претходни прегледи
          </h3>
          {plant.diagnoses.map((diagnosis) => (
            <div key={diagnosis.id} className="card">
              <p className="mb-2 text-sm text-forest-light">
                {formatDateMk(diagnosis.createdAt.slice(0, 10))}
              </p>
              <ul className="space-y-3">
                {diagnosis.causes.map((cause) => (
                  <li key={cause.titleMk}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-forest-dark">{cause.titleMk}</span>
                      <span className="text-sm font-semibold text-terra-dark">
                        {cause.likelihoodPercent}%
                      </span>
                    </div>
                    <div className="mt-1 h-2 rounded-full bg-forest-pale">
                      <div
                        className="h-2 rounded-full bg-terra"
                        style={{
                          width: `${Math.min(100, Math.max(0, cause.likelihoodPercent))}%`,
                        }}
                      />
                    </div>
                    <p className="mt-1.5 text-sm text-forest-dark">
                      <span className="font-semibold">Проверете прво: </span>
                      {cause.checkFirstMk}
                    </p>
                    <p className="mt-1 text-sm text-forest-dark">
                      <span className="font-semibold">Што да направите: </span>
                      {cause.actionStepMk}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}

      {/* ——— Опасна зона ——— */}
      <button
        type="button"
        onClick={removePlant}
        className="mt-6 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-terra-dark/60 px-4 text-sm font-semibold text-terra-dark"
      >
        <Trash2 className="h-4 w-4" />
        Избриши растение
      </button>

      {/* ——— Модал: споредба прва/последна ——— */}
      {showComparison && firstPhoto && lastPhoto && (
        <div
          className="fixed inset-0 z-20 flex flex-col items-center justify-center bg-black/90 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Споредба на растот"
        >
          <p className="mb-3 text-lg font-bold text-white">Спореди прва и последна</p>
          <div className="grid w-full grid-cols-2 gap-3">
            <figure>
              <img
                src={firstPhoto.dataUrl}
                alt="Почетна фотографија"
                className="aspect-square w-full rounded-2xl object-cover"
              />
              <figcaption className="mt-1.5 text-center text-sm font-semibold text-white/90">
                Почеток
              </figcaption>
              <p className="text-center text-xs text-white/70">
                {formatDateMk(firstPhoto.createdAt.slice(0, 10))}
              </p>
            </figure>
            <figure>
              <img
                src={lastPhoto.dataUrl}
                alt="Најнова фотографија"
                className="aspect-square w-full rounded-2xl object-cover"
              />
              <figcaption className="mt-1.5 text-center text-sm font-semibold text-white/90">
                Сега
              </figcaption>
              <p className="text-center text-xs text-white/70">
                {formatDateMk(lastPhoto.createdAt.slice(0, 10))}
              </p>
            </figure>
          </div>
          <p className="mt-3 text-center text-sm text-white/85">
            Погледнете колку е пораснато — продолжете исто!
          </p>
          <button
            type="button"
            onClick={() => setShowComparison(false)}
            className="btn mt-4 gap-2 bg-white/20 text-white"
          >
            <X className="h-5 w-5" />
            Затвори
          </button>
        </div>
      )}

      {/* ——— Модал за фотографија ——— */}
      {viewPhoto && (
        <div
          className="fixed inset-0 z-20 flex flex-col items-center justify-center bg-black/90 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Голема фотографија"
        >
          <img
            src={viewPhoto.dataUrl}
            alt={viewPhoto.note ?? plant.nickname}
            className="max-h-[65vh] w-full rounded-2xl object-contain"
          />
          <p className="mt-2 text-sm text-white/80">
            {formatDateMk(viewPhoto.createdAt.slice(0, 10))}
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {plant.photos.length > 1 && (
              <button
                type="button"
                onClick={deleteViewPhoto}
                className="btn gap-2 bg-terra text-white"
              >
                <Trash2 className="h-5 w-5" />
                Избриши слика
              </button>
            )}
            <button
              type="button"
              onClick={() => setViewPhotoId(null)}
              className="btn gap-2 bg-white/20 text-white"
            >
              <X className="h-5 w-5" />
              Затвори
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
