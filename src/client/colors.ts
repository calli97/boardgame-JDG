import type { ContinentId } from "../logic/map.ts";

export const PLAYER_COLORS: Record<string, string> = {
  blanco: "#f7f4ec", negro: "#34373d", rojo: "#d0392f", azul: "#2f6fcf", amarillo: "#f2c230", verde: "#2c9a50",
};
/** Color del texto encima de cada uno. */
export const inkOn = (color: string): string => (color === "blanco" || color === "amarillo" ? "#1f2328" : "#fff");

export const CONTINENT_COLORS: Record<ContinentId, string> = {
  ams: "#3f7d2c", amn: "#b8860b", eur: "#5b4bb0", asi: "#b5482f", afr: "#8a5a2b", oce: "#a03a78",
};
