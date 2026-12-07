import { Calendar, Plus, Sprout } from "lucide-react";

export type Tab = "today" | "plants" | "add";

const TABS: { key: Tab; label: string; Icon: typeof Calendar }[] = [
  { key: "today", label: "Денес", Icon: Calendar },
  { key: "plants", label: "Мои растенија", Icon: Sprout },
  { key: "add", label: "Додај +", Icon: Plus },
];

interface Props {
  tab: Tab;
  onTab: (tab: Tab) => void;
}

export default function BottomNav({ tab, onTab }: Props) {
  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-10 mx-auto max-w-md border-t border-forest-pale bg-white"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      aria-label="Главно мени"
    >
      <div className="grid grid-cols-3">
        {TABS.map(({ key, label, Icon }) => {
          const active = tab === key;
          const isAdd = key === "add";
          return (
            <button
              key={key}
              type="button"
              onClick={() => onTab(key)}
              aria-current={active ? "page" : undefined}
              className={`flex min-h-[60px] min-w-0 flex-col items-center justify-center gap-0.5 px-1 text-sm font-semibold ${
                active
                  ? isAdd
                    ? "text-terra"
                    : "text-forest"
                  : isAdd
                    ? "text-terra-dark"
                    : "text-forest-light"
              }`}
            >
              <Icon className="h-6 w-6" strokeWidth={active ? 2.4 : 2} />
              <span className="text-center leading-tight">{label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
