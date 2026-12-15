import type { PanelActor } from "@/types/mandira";

/**
 * Panelde işlem yapabilecek kişiler.
 * Yeni bir kişi eklemek için buraya bir satır eklemek yeterlidir.
 */
export const PANEL_ACTORS: PanelActor[] = [
  { id: "mustafa", display_name: "Mustafa" },
  { id: "mehmet-onur", display_name: "Mehmet Onur" },
  { id: "serhat", display_name: "Serhat" },
];

export function findPanelActor(actorId: string): PanelActor | null {
  return PANEL_ACTORS.find((actor) => actor.id === actorId) ?? null;
}
