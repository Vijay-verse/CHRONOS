import {
  Orbit,
  Fingerprint,
  BookOpen,
  Camera,
  TrendingUp,
  Compass,
  Telescope,
  Feather,
  Layers,
  Waypoints,
  ScanLine,
  LockKeyhole,
  ChartNoAxesColumn,
  CalendarDays,
  Inbox,
  Settings,
} from "lucide-react";
export const icons = {
  Universe: Orbit,
  Genesis: Fingerprint,
  Atlas: BookOpen,
  Archive: Camera,
  Timeline: CalendarDays,
  Ascend: TrendingUp,
  Compass,
  Nexus: Waypoints,
  Horizon: Telescope,
  Mirror: Feather,
  Oracle: ScanLine,
  Vault: LockKeyhole,
  Legacy: Layers,
  Observatory: ChartNoAxesColumn,
  Settings,
  Inbox,
};
export type Screen = keyof typeof icons;
export function Glyph({ name, size = 19 }: { name: Screen; size?: number }) {
  const Icon = icons[name];
  return <Icon size={size} strokeWidth={1.55} />;
}
