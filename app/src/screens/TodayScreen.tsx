import type { LucideIcon } from "lucide-react";
import { Calendar, Check, Clock, Droplets, Snowflake, Sparkles, Sprout, Sun } from "lucide-react";
import type { Plant, TaskKind } from "../types";
import { daysOverdue, dueLabel, formatDateMk, todayISO } from "../lib/dates";

interface Props {
  plants: Plant[];
  doneToday: number;
  winterMode: boolean;
  onDone: (plantId: string, kind: TaskKind) => void;
  onSnooze: (plantId: string, kind: TaskKind) => void;
  onOpenPlant: (plantId: string) => void;
}

interface TaskItem {
  plant: Plant;
  kind: TaskKind;
  due: string;
}

const TASK_META: Record<
  TaskKind,
  { label: string; Icon: LucideIcon; badge: string; bar: string; hint: (p: Plant) => string }
> = {
  water: {
    label: "Полевање",
    Icon: Droplets,
    badge: "bg-sky-100 text-sky-700",
    bar: "border-l-sky-500",
    hint: (p) => p.careGuideMk.wateringDetail,
  },
  mist: {
    label: "Прскање листови",
    Icon: Sparkles,
    badge: "bg-teal-100 text-teal-700",
    bar: "border-l-teal-500",
    hint: (p) => p.careGuideMk.humidityAndLeaves,
  },
  fertilize: {
    label: "Прихрана",
    Icon: Sprout,
    badge: "bg-emerald-100 text-emerald-700",
    bar: "border-l-emerald-500",
    hint: (p) => p.careGuideMk.feedingAndSoil,
  },
  rotate: {
    label: "Вртење кон светлина",
    Icon: Sun,
    badge: "bg-amber-100 text-amber-700",
    bar: "border-l-amber-500",
    hint: (p) => p.careGuideMk.lightAndSpot,
  },
};

export default function TodayScreen({ plants, doneToday, winterMode, onDone, onSnooze, onOpenPlant }: Props) {
  const today = todayISO();
  const tasks: TaskItem[] = plants
    .flatMap((plant) => [
      ...(plant.nextWaterDate <= today
        ? [{ plant, kind: "water" as const, due: plant.nextWaterDate }]
        : []),
      ...(plant.nextMistDate !== null && plant.nextMistDate <= today
        ? [{ plant, kind: "mist" as const, due: plant.nextMistDate }]
        : []),
      // Зимски режим: прихраната е паузирана и не се прикажува како задача.
      ...(!winterMode && plant.nextFertilizeDate <= today
        ? [{ plant, kind: "fertilize" as const, due: plant.nextFertilizeDate }]
        : []),
      ...(plant.nextRotateDate <= today
        ? [{ plant, kind: "rotate" as const, due: plant.nextRotateDate }]
        : []),
    ])
    .sort((a, b) => a.due.localeCompare(b.due));

  const pausedFertilizeCount = winterMode
    ? plants.filter((p) => p.nextFertilizeDate <= today).length
    : 0;

  return (
    <section>
      <div className="mb-1 flex items-center gap-2 text-sm text-forest-light">
        <Calendar className="h-4 w-4" />
        {formatDateMk(today)}
      </div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold text-forest-dark">Задачи за денес</h2>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-forest-pale px-3 py-1.5 text-sm font-semibold text-forest">
          <Check className="h-4 w-4" />
          Денешна нега: {doneToday} од {doneToday + tasks.length} завршени
        </span>
      </div>

      {pausedFertilizeCount > 0 && (
        <p className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-forest-pale px-3 py-1.5 text-sm text-forest-light">
          <Snowflake className="h-4 w-4" />
          Паузирано во зима: {pausedFertilizeCount === 1 ? "1 прихрана" : `${pausedFertilizeCount} прихрани`} продолжува на пролет
        </p>
      )}

      {tasks.length === 0 ? (
        doneToday > 0 ? (
          <div className="rounded-2xl bg-gradient-to-br from-forest to-forest-light p-6 text-center text-cream shadow">
            <Sprout className="mx-auto h-10 w-10" />
            <p className="mt-3 text-lg font-bold">Сите денешни задачи се завршени!</p>
            <p className="mt-1 text-cream/90">
              Вашите растенија ви благодараат — уживајте во денешниот ден со нив.
            </p>
          </div>
        ) : (
          <div className="card text-center">
            <p className="text-forest-dark">
              Сè е напоено и свртено. Денес нема задачи — уживајте во вашите растенија!
            </p>
            <p className="mt-2 text-sm text-forest-light">
              Новите задачи ќе се појават кога ќе доиде времето за нега.
            </p>
          </div>
        )
      ) : (
        <ul className="space-y-3">
          {tasks.map(({ plant, kind, due }) => {
            const meta = TASK_META[kind];
            const Icon = meta.Icon;
            const overdue = daysOverdue(due) > 0;
            return (
              <li key={`${plant.id}-${kind}`} className={`card border-l-4 ${meta.bar}`}>
                <div className="flex items-start gap-3">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-forest-pale text-lg font-bold text-forest">
                    {plant.photos[0] ? (
                      <img
                        src={plant.photos[0].dataUrl}
                        alt=""
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      plant.commonNameMk.charAt(0)
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ${meta.badge}`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        {meta.label}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                          overdue ? "bg-terra-pale text-terra-dark" : "bg-forest-pale text-forest"
                        }`}
                      >
                        {dueLabel(due)}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenPlant(plant.id)}
                      className="mt-1 flex w-full min-w-0 items-center gap-1 text-left"
                    >
                      <span className="break-words font-bold text-forest-dark">{plant.nickname}</span>
                    </button>
                    <p className="mt-1 line-clamp-2 text-sm text-forest-light">
                      {meta.hint(plant)}
                    </p>
                  </div>
                </div>
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    onClick={() => onDone(plant.id, kind)}
                    className="btn-primary flex-1 gap-2"
                  >
                    <Check className="h-5 w-5" />
                    Готово
                  </button>
                  <button
                    type="button"
                    onClick={() => onSnooze(plant.id, kind)}
                    className="btn-secondary flex-1 gap-2"
                  >
                    <Clock className="h-5 w-5" />
                    Утре
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
