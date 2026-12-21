// El planisferio como dibujo de texto: cada letra es un país, "." es mar. De
// acá salen los contornos (map.ts) y un test compara qué países se tocan con
// la tabla de límites de las reglas: lo que no se toca se une con una línea
// punteada.
export const LEGEND: Record<string, string> = {
  A: "alaska", Y: "yukon", C: "canada", O: "oregon", N: "nuevayork", T: "terranova", L: "labrador", K: "california", M: "mexico", G: "groenlandia",
  c: "colombia", b: "brasil", p: "peru", a: "argentina", h: "chile", u: "uruguay",
  I: "islandia", B: "granbretana", S: "suecia", E: "espana", F: "francia", D: "alemania", t: "italia", P: "polonia", R: "rusia",
  s: "sahara", e: "egipto", i: "etiopia", z: "zaire", d: "sudafrica", m: "madagascar",
  r: "aral", W: "tartaria", X: "taimir", V: "siberia", H: "kamchatka", g: "mongolia", q: "iran", j: "gobi", n: "china", J: "japon",
  U: "turquia", l: "israel", Z: "arabia", v: "india", w: "malasia",
  1: "australia", 2: "sumatra", 3: "borneo", 4: "java",
};

export const GRID = [
  "..................................................",
  "..............GGGG............WWWXXXX.............",
  "..AAAYYYCCC.LLGGGG.....SSS....WWWWXXXVV..HHH......",
  ".AAAAYYYCCCC.LL.GGG....SSSRRRR.WWWVVXVVVVHHHHH....",
  ".AAAOYYYCCCTTLLL.G.II..SS.RRRRrrrrVVVVVVVHHHHH.JJ.",
  "..AOOOOCCCCTTTL....III.SS.RRRRRrrrrVVVVVVVHHHH.JJJ",
  "...OOOOOCNTTT............PRRRRRrrrggVVVVVnnnHH..JJ",
  "...OOOOONNNNT.......BB..PPPRRRRqrrgggggVnnnnn...JJ",
  "....KKKKNNNN.......BBB.DPPPPRRRqqqggggnnnnnnnn....",
  "....KKKKKNNN.......BBB.DDPPPURRqqqqjjjnnnnnnnn....",
  "....KKKKKN............DDDDP.UUUUqqqjjjnnnnnnn.....",
  ".....KKKK...........FFFDDD..UUUUqqqqjnnnnnnn......",
  ".....MMM............FFFFtt...UUUU.qqqqnnnnnn......",
  "......MMM..........EEEF.tt...lUUU..qqvvnnnwww.....",
  ".......MMMccc......EEE...tt..llZZZ..vvvvwwwww.....",
  "........Mccccc.....EE.........lZZZZ..vvvv.www.....",
  ".........ppccbbb.....sssseeeeelZZZZ..vvvv..ww.....",
  ".........pppcbbbbb..sssssseeeee.ZZZ...vv...w......",
  ".........pppbbbbbb..sssssseeeee........v..........",
  ".........ppppbbbbb..ssssziiiee............33......",
  "..........haaabbb....sszzziiii.........22.333.44..",
  "..........haaabuu......zzziiii.mm......222.33.444.",
  "..........hhaaauu......zzzziii.mm.......22.....44.",
  "..........hhaaau........zzddii.mm...........1.....",
  "..........hhaaa.........ddddd..m.........111111...",
  "...........haa..........dddd............11111111..",
  "...........hha..........ddd.............11111111..",
  "............hh...........................111..11..",
  "..................................................",
];
