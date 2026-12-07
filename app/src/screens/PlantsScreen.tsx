import { useRef, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { Directory, Encoding, Filesystem } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";
import {
  Bell,
  BellOff,
  ChevronRight,
  Download,
  Droplets,
  Sprout,
  Trash2,
  Upload,
} from "lucide-react";
import type { NotificationSettings, Plant } from "../types";
import { normalizePlant } from "../lib/db";
import { NOTIFICATION_TIME_OPTIONS } from "../lib/notifications";
import { dueLabel, todayISO } from "../lib/dates";

interface Props {
  plants: Plant[];
  winterMode: boolean;
  onToggleWinter: () => void;
  notifSettings: NotificationSettings;
  onSetNotifications: (enabled: boolean) => Promise<boolean>;
  onSetNotificationTime: (time: string) => void;
  onOpenPlant: (plantId: string) => void;
  onClearDemo: () => void;
  onRestore: (plants: Plant[]) => void;
}

function extractPlants(parsed: unknown): unknown[] | null {
  if (Array.isArray(parsed)) return parsed;
  if (parsed && typeof parsed === "object") {
    const plants = (parsed as Record<string, unknown>).plants;
    if (Array.isArray(plants)) return plants;
  }
  return null;
}

export default function PlantsScreen({
  plants,
  winterMode,
  onToggleWinter,
  notifSettings,
  onSetNotifications,
  onSetNotificationTime,
  onOpenPlant,
  onClearDemo,
  onRestore,
}: Props) {
  const importInputRef = useRef<HTMLInputElement>(null);
  const [notifDeniedNote, setNotifDeniedNote] = useState(false);

  async function handleNotifToggle() {
    const enabled = !notifSettings.enabled;
    const ok = await onSetNotifications(enabled);
    setNotifDeniedNote(!ok && enabled);
  }

  async function exportBackup() {
    const payload = {
      app: "mojot-cvet",
      version: 1,
      exportedAt: new Date().toISOString(),
      plants,
    };
    const json = JSON.stringify(payload, null, 2);
    const fileName = `mojot-cvet-backup-${todayISO()}.json`;

    // На Android: запиши во Cache и отвори нативен Share sheet (Viber/WhatsApp/Fajlovi).
    if (Capacitor.isNativePlatform()) {
      try {
        const { uri } = await Filesystem.writeFile({
          path: fileName,
          data: json,
          directory: Directory.Cache,
          encoding: Encoding.UTF8,
        });
        await Share.share({
          title: "Растение — копија",
          url: uri,
          dialogTitle: "Сподели копија",
        });
      } catch {
        // корисникот го откажа споделувањето — ништо не правиме
      }
      return;
    }

    // Веб: класично преземање.
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  async function importBackup(file: File) {
    try {
      const parsed: unknown = JSON.parse(await file.text());
      const rawList = extractPlants(parsed);
      if (!rawList) {
        window.alert("Ова не е валидна копија на Растение. Изберете JSON датотека направена со „Зачувај копија“.");
        return;
      }
      const restored = rawList
        .map((raw) => normalizePlant(raw))
        .filter((p): p is Plant => p !== null);
      if (restored.length === 0) {
        window.alert("Копијата не содржи валидни растенија.");
        return;
      }
      if (
        !window.confirm(
          `Врати од копија? ${restored.length} растенија ќе ги заменат постојните (${plants.length}).`,
        )
      ) {
        return;
      }
      onRestore(restored);
    } catch {
      window.alert("Датотеката не може да се прочита. Обидете се со друга копија.");
    }
  }

  return (
    <section>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-lg font-bold text-forest-dark">
          Мои растенија ({plants.length})
        </h2>
      </div>

      {/* ——— Зимски режим ——— */}
      <div className="mb-3 flex items-center justify-between gap-3 rounded-2xl bg-forest-pale p-4">
        <div>
          <p className="font-bold text-forest-dark">Зимски режим</p>
          <p className="text-sm text-forest-light">Поретко полевање и без прихрана</p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={winterMode}
          aria-label="Зимски режим"
          onClick={onToggleWinter}
          className={`inline-flex h-12 w-20 shrink-0 items-center rounded-full px-1 transition-colors ${
            winterMode ? "justify-end bg-forest" : "justify-start bg-forest-light/40"
          }`}
        >
          <span className="h-8 w-8 rounded-full bg-white shadow" />
        </button>
      </div>

      {/* ——— Дневен потсетник (строго opt-in) ——— */}
      <div className="mb-3 rounded-2xl border border-forest-pale p-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            {notifSettings.enabled ? (
              <Bell className="h-6 w-6 shrink-0 text-forest" />
            ) : (
              <BellOff className="h-6 w-6 shrink-0 text-forest-light" />
            )}
            <div>
              <p className="font-bold text-forest-dark">Дневен потсетник</p>
              <p className="text-sm text-forest-light">
                {notifSettings.enabled
                  ? "Тивка порака само кога има работа"
                  : "Исклучено — без никакви известувања"}
              </p>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={notifSettings.enabled}
            aria-label="Дневен потсетник"
            onClick={() => void handleNotifToggle()}
            className={`inline-flex h-12 w-20 shrink-0 items-center rounded-full px-1 transition-colors ${
              notifSettings.enabled ? "justify-end bg-forest" : "justify-start bg-forest-light/40"
            }`}
          >
            <span className="h-8 w-8 rounded-full bg-white shadow" />
          </button>
        </div>

        {notifDeniedNote && (
          <p className="mt-2 text-sm text-terra-dark" role="alert">
            Дозволата за нотификации е одбиена. Вклучете ја од поставките на уредот, па пробајте повторно.
          </p>
        )}

        {notifSettings.enabled && (
          <div className="mt-3">
            <p className="mb-2 text-sm font-semibold text-forest">Кога да ве будиме?</p>
            <div className="flex flex-wrap gap-2">
              {NOTIFICATION_TIME_OPTIONS.map((time) => (
                <button
                  key={time}
                  type="button"
                  onClick={() => onSetNotificationTime(time)}
                  className={`min-h-[48px] rounded-xl px-4 font-semibold ${
                    notifSettings.time === time
                      ? "bg-forest text-cream"
                      : "bg-forest-pale text-forest-dark"
                  }`}
                >
                  {time}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {plants.length === 0 ? (
        <div className="card text-center">
          <Sprout className="mx-auto h-10 w-10 text-forest-light" />
          <p className="mt-3 text-forest-dark">
            Сè уште немате зачувано растенија. Отворете „Додај +“ за да го додадете првото.
          </p>
        </div>
      ) : (
        <ul className="grid grid-cols-2 gap-3">
          {plants.map((plant) => (
            <li key={plant.id}>
              <button
                type="button"
                onClick={() => onOpenPlant(plant.id)}
                className="card block w-full overflow-hidden !p-0 text-left transition-transform active:scale-[0.98]"
              >
                <div className="aspect-square w-full bg-forest-pale">
                  {plant.photos[0] ? (
                    <img
                      src={plant.photos[0].dataUrl}
                      alt={plant.nickname}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-4xl font-bold text-forest-light">
                      {plant.commonNameMk.charAt(0)}
                    </div>
                  )}
                </div>
                <div className="p-3">
                  <p className="flex items-start gap-1 font-bold text-forest-dark">
                    <span className="min-w-0 break-words">{plant.nickname}</span>
                    <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-forest-light" />
                  </p>
                  <p className="line-clamp-2 break-words text-sm text-forest-light">
                    {plant.commonNameMk}
                  </p>
                  <p className="mt-2 inline-flex items-center gap-1 rounded-full bg-sky-100 px-2.5 py-1 text-xs font-semibold text-sky-700">
                    <Droplets className="h-3.5 w-3.5" />
                    Вода: {dueLabel(plant.nextWaterDate)}
                  </p>
                </div>
              </button>
            </li>
          ))}
        </ul>
      )}

      {/* ——— Алатки: копија и чистење ——— */}
      <div className="mt-6 rounded-2xl border border-forest-pale p-3">
        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={() => void exportBackup()}
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold text-forest underline"
          >
            <Download className="h-4 w-4" />
            Зачувај копија
          </button>
          <button
            type="button"
            onClick={() => importInputRef.current?.click()}
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold text-forest underline"
          >
            <Upload className="h-4 w-4" />
            Врати од копија
          </button>
          <button
            type="button"
            onClick={onClearDemo}
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold text-terra-dark underline"
          >
            <Trash2 className="h-4 w-4" />
            Избриши демо податоци
          </button>
        </div>
        <input
          ref={importInputRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) void importBackup(file);
          }}
        />
      </div>
    </section>
  );
}
