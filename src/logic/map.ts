// El mapa: 50 países, 6 continentes y sus límites (ver README). Los límites
// están escritos país por país como en el reglamento; un test controla que
// sean simétricos.
export type ContinentId = "ams" | "amn" | "eur" | "asi" | "afr" | "oce";

export const CONTINENTS: Readonly<Record<ContinentId, { name: string; bonus: number }>> = {
  ams: { name: "América del Sur", bonus: 3 },
  amn: { name: "América del Norte", bonus: 5 },
  eur: { name: "Europa", bonus: 5 },
  asi: { name: "Asia", bonus: 7 },
  afr: { name: "África", bonus: 3 },
  oce: { name: "Oceanía", bonus: 2 },
};
export const CONTINENT_IDS = Object.keys(CONTINENTS) as ContinentId[];

export interface Country {
  name: string;
  continent: ContinentId;
  borders: string[];
}

const c = (continent: ContinentId, name: string, borders: string): Country => ({ name, continent, borders: borders.split(" ") });

export const COUNTRIES: Readonly<Record<string, Country>> = {
  argentina: c("ams", "Argentina", "chile uruguay brasil peru"),
  brasil: c("ams", "Brasil", "argentina uruguay peru colombia sahara"),
  chile: c("ams", "Chile", "argentina peru australia"),
  colombia: c("ams", "Colombia", "brasil peru mexico"),
  peru: c("ams", "Perú", "argentina brasil chile colombia"),
  uruguay: c("ams", "Uruguay", "argentina brasil"),

  alaska: c("amn", "Alaska", "yukon oregon kamchatka"),
  california: c("amn", "California", "mexico oregon nuevayork"),
  canada: c("amn", "Canadá", "yukon oregon nuevayork terranova"),
  groenlandia: c("amn", "Groenlandia", "nuevayork labrador islandia"),
  labrador: c("amn", "Labrador", "terranova groenlandia"),
  mexico: c("amn", "México", "california colombia"),
  nuevayork: c("amn", "Nueva York", "california oregon canada terranova groenlandia"),
  oregon: c("amn", "Oregón", "alaska yukon canada nuevayork california"),
  terranova: c("amn", "Terranova", "canada nuevayork labrador"),
  yukon: c("amn", "Yukón", "alaska oregon canada"),

  alemania: c("eur", "Alemania", "granbretana francia italia polonia"),
  espana: c("eur", "España", "granbretana francia sahara"),
  francia: c("eur", "Francia", "espana alemania italia"),
  granbretana: c("eur", "Gran Bretaña", "islandia espana alemania"),
  islandia: c("eur", "Islandia", "granbretana suecia groenlandia"),
  italia: c("eur", "Italia", "francia alemania"),
  polonia: c("eur", "Polonia", "alemania rusia turquia egipto"),
  rusia: c("eur", "Rusia", "suecia polonia turquia iran aral"),
  suecia: c("eur", "Suecia", "islandia rusia"),

  arabia: c("asi", "Arabia", "turquia israel"),
  aral: c("asi", "Aral", "rusia iran mongolia siberia tartaria"),
  china: c("asi", "China", "gobi mongolia siberia kamchatka japon iran india malasia"),
  gobi: c("asi", "Gobi", "mongolia iran china"),
  india: c("asi", "India", "iran china malasia sumatra"),
  iran: c("asi", "Irán", "rusia turquia aral mongolia gobi china india"),
  israel: c("asi", "Israel", "turquia arabia egipto"),
  japon: c("asi", "Japón", "kamchatka china"),
  kamchatka: c("asi", "Kamchatka", "siberia china japon alaska"),
  malasia: c("asi", "Malasia", "china india borneo"),
  mongolia: c("asi", "Mongolia", "aral iran gobi china siberia"),
  siberia: c("asi", "Siberia", "aral tartaria taimir mongolia china kamchatka"),
  taimir: c("asi", "Taimir", "tartaria siberia"),
  tartaria: c("asi", "Tartaria", "aral siberia taimir"),
  turquia: c("asi", "Turquía", "polonia rusia iran israel arabia egipto"),

  egipto: c("afr", "Egipto", "sahara etiopia madagascar israel turquia polonia"),
  etiopia: c("afr", "Etiopía", "sahara egipto zaire sudafrica"),
  madagascar: c("afr", "Madagascar", "egipto zaire"),
  sahara: c("afr", "Sahara", "egipto etiopia zaire brasil espana"),
  sudafrica: c("afr", "Sudáfrica", "etiopia zaire"),
  zaire: c("afr", "Zaire", "sahara etiopia sudafrica madagascar"),

  australia: c("oce", "Australia", "sumatra borneo java chile"),
  borneo: c("oce", "Borneo", "australia malasia"),
  java: c("oce", "Java", "australia"),
  sumatra: c("oce", "Sumatra", "australia india"),
};
export const COUNTRY_IDS = Object.keys(COUNTRIES);

export const isCountry = (id: unknown): id is string => typeof id === "string" && Object.prototype.hasOwnProperty.call(COUNTRIES, id);
export const areNeighbors = (a: string, b: string): boolean => COUNTRIES[a]!.borders.indexOf(b) >= 0;
export const countriesOf = (k: ContinentId): string[] => COUNTRY_IDS.filter((id) => COUNTRIES[id]!.continent === k);
