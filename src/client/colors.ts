import type { ContinentId } from "../logic/map.ts";

export const PLAYER_COLORS: Record<string, string> = {
  blanco: "#f7f4ec", negro: "#34373d", rojo: "#d0392f", azul: "#2f6fcf", amarillo: "#f2c230", verde: "#2c9a50",
};
/** Color del texto encima de cada uno. */
export const inkOn = (color: string): string => (color === "blanco" || color === "amarillo" ? "#1f2328" : "#fff");

/** Los mismos, como tinta sobre el papel del mapa. */
export const MAP_COLORS: Record<string, string> = {
  blanco: "#f0e1bf", negro: "#463c2c", rojo: "#cb4a30", azul: "#4a7a9c", amarillo: "#dfa531", verde: "#578a42",
};

export const CONTINENT_COLORS: Record<ContinentId, string> = {
  ams: "#8f1f1f", amn: "#b3541e", eur: "#4b3a86", asi: "#4e6320", afr: "#7a4520", oce: "#1a6b66",
};
