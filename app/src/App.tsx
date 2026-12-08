import { useEffect, useState } from "react";
import { App as CapApp } from "@capacitor/app";
import type { NotificationSettings, Plant, TaskKind } from "./types";
import {
  incrementDoneCount,
  loadDoneCount,
  loadNotificationSettings,
  loadPlants,
  loadWinterMode,
  saveNotificationEnabled,
  saveNotificationTime,
  savePlants,
  saveWinterMode,
} from "./lib/db";
import { makeSamplePlants } from "./sample";
import BottomNav, { type Tab } from "./components/BottomNav";
import TodayScreen from "./screens/TodayScreen";
import PlantsScreen from "./screens/PlantsScreen";
import PlantDetailScreen from "./screens/PlantDetailScreen";
import AddPlantScreen from "./screens/AddPlantScreen";
import { addDaysISO, isWinterSeason, todayISO } from "./lib/dates";
import {
  applyNotificationSchedule,
  requestNotificationPermission,
} from "./lib/notifications";
import { mistingInterval, wateringInterval } from "./lib/intervals";

export default function App() {
  const [tab, setTab] = useState<Tab>("today");
  const [plants, setPlants] = useState<Plant[]>([]);
  const [doneToday, setDoneToday] = useState(0);
  const [winterMode, setWinterMode] = useState(isWinterSeason());
  const [notifSettings, setNotifSettings] = useState<NotificationSettings>({
    enabled: false,
    time: "08:30",
  });
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      // БЕЗ автоматско барање дозвола — нотификациите се строго opt-in.
      const settings = await loadNotificationSettings();
      setNotifSettings(settings);
      const savedWinter = await loadWinterMode();
      const winter = savedWinter ?? isWinterSeason();
      setWinterMode(winter);
      let stored: Plant[] | null;
      try {
        stored = await loadPlants();
      } catch {
        // Не запишувај ништо: постојните податоци мора да останат недопрени.
        setLoadError(true);
        return;
      }
      let initial: Plant[];
      if (stored === null) {
        initial = makeSamplePlants();
        await savePlants(initial);
      } else {
        initial = stored;
      }
      setPlants(initial);
      setReady(true);
      if (settings.enabled) {
        void applyNotificationSchedule(initial, settings, winter);
      }
      void loadDoneCount(todayISO()).then(setDoneToday);
    })();
  }, []);

  // Android хардверско копче „Назад“: детаљ/додавач → претходна страна,
  // а само од „Денес“ излегува од апликацијата.
  useEffect(() => {
    const registration = CapApp.addListener("backButton", () => {
      if (selectedId !== null) {
        setSelectedId(null);
        return;
      }
      if (tab !== "today") {
        setTab("today");
        return;
      }
      void CapApp.exitApp();
    });
    return () => {
      void registration.then((handle) => handle.remove());
    };
  }, [selectedId, tab]);

  function updatePlants(next: Plant[]) {
    setPlants(next);
    void savePlants(next);
    if (notifSettings.enabled) {
      void applyNotificationSchedule(next, notifSettings, winterMode);
    }
  }

  function completeTask(plantId: string, kind: TaskKind) {
    const today = todayISO();
    const winter = winterMode;
    updatePlants(
      plants.map((p) => {
        if (p.id !== plantId) return p;
        switch (kind) {
          case "water":
            return {
              ...p,
              nextWaterDate: addDaysISO(today, wateringInterval(p.schedules, winter)),
            };
          case "mist":
            return {
              ...p,
              nextMistDate: addDaysISO(today, mistingInterval(p.schedules, winter)),
            };
          case "fertilize":
            return { ...p, nextFertilizeDate: addDaysISO(today, p.schedules.fertilizingDays) };
          case "rotate":
            return { ...p, nextRotateDate: addDaysISO(today, p.schedules.rotatingDays) };
        }
      }),
    );
    void incrementDoneCount(today).then(setDoneToday);
  }

  function snoozeTask(plantId: string, kind: TaskKind) {
    const today = todayISO();
    // Одложи за утре, дури и ако задачата веќе доцни.
    const later = (date: string) => addDaysISO(date > today ? date : today, 1);
    updatePlants(
      plants.map((p) => {
        if (p.id !== plantId) return p;
        switch (kind) {
          case "water":
            return { ...p, nextWaterDate: later(p.nextWaterDate) };
          case "mist":
            return { ...p, nextMistDate: later(p.nextMistDate ?? today) };
          case "fertilize":
            return { ...p, nextFertilizeDate: later(p.nextFertilizeDate) };
          case "rotate":
            return { ...p, nextRotateDate: later(p.nextRotateDate) };
        }
      }),
    );
  }

  function toggleWinterMode() {
    const next = !winterMode;
    setWinterMode(next);
    void saveWinterMode(next);
    void applyNotificationSchedule(plants, notifSettings, next);
  }

  /** Вклучува/исклучува потсетници; враќа дали е успешно (за одбивена дозвола). */
  async function setNotificationsEnabled(enabled: boolean): Promise<boolean> {
    if (enabled) {
      // Дозволата се бара САМО тука — со свесно допирање на вклучувачот.
      const granted = await requestNotificationPermission();
      if (!granted) return false;
    }
    const next = { ...notifSettings, enabled };
    setNotifSettings(next);
    void saveNotificationEnabled(enabled);
    void applyNotificationSchedule(plants, next, winterMode);
    return true;
  }

  function setNotificationTime(time: string) {
    const next = { ...notifSettings, time };
    setNotifSettings(next);
    void saveNotificationTime(time);
    void applyNotificationSchedule(plants, next, winterMode);
  }

  function addPlant(plant: Plant) {
    updatePlants([plant, ...plants]);
    setSelectedId(null);
    setTab("plants");
  }

  function updatePlant(next: Plant) {
    updatePlants(plants.map((p) => (p.id === next.id ? next : p)));
  }

  function deletePlant(plantId: string) {
    updatePlants(plants.filter((p) => p.id !== plantId));
    setSelectedId(null);
  }

  function restorePlants(next: Plant[]) {
    updatePlants(next);
    setSelectedId(null);
  }

  function clearDemoData() {
    if (!window.confirm("Дали сте сигурни? Сите зачувани растенија ќе се избришат.")) return;
    updatePlants([]);
    setSelectedId(null);
  }

  const selected = plants.find((p) => p.id === selectedId) ?? null;

  return (
    <div className="mx-auto flex min-h-screen max-w-md flex-col bg-cream">
      <header className="bg-forest px-4 pb-4 pt-5 text-cream">
        <h1 className="text-xl font-bold">Растение</h1>
        <p className="mt-0.5 text-sm text-forest-pale">Вашите растенија, без грижа</p>
      </header>

      <main className="flex-1 px-4 py-4 pb-28">
        {loadError ? (
          <p className="pt-8 text-center text-terra-dark" role="alert">
            Податоците не можат да се вчитаат. Затворете ја апликацијата и отворете ја повторно.
          </p>
        ) : !ready ? (
          <p className="pt-8 text-center text-forest">Се вчитува…</p>
        ) : selected ? (
          <PlantDetailScreen
            plant={selected}
            onBack={() => setSelectedId(null)}
            onUpdate={updatePlant}
            onDelete={deletePlant}
          />
        ) : tab === "today" ? (
          <TodayScreen
            plants={plants}
            doneToday={doneToday}
            winterMode={winterMode}
            onDone={completeTask}
            onSnooze={snoozeTask}
            onOpenPlant={setSelectedId}
          />
        ) : tab === "plants" ? (
          <PlantsScreen
            plants={plants}
            winterMode={winterMode}
            onToggleWinter={toggleWinterMode}
            notifSettings={notifSettings}
            onSetNotifications={setNotificationsEnabled}
            onSetNotificationTime={setNotificationTime}
            onOpenPlant={setSelectedId}
            onClearDemo={clearDemoData}
            onRestore={restorePlants}
          />
        ) : (
          <AddPlantScreen winterMode={winterMode} onSave={addPlant} />
        )}
      </main>

      <BottomNav tab={selected ? "plants" : tab} onTab={(t) => { setSelectedId(null); setTab(t); }} />
    </div>
  );
}
